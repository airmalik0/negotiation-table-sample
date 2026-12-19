import { PARTIES } from '@negotiation/shared/protocol';
import type {
  ClientToServerEvents,
  MoveResult,
  Party,
  ServerToClientEvents,
} from '@negotiation/shared/protocol';
import type { DefaultEventsMap, Server, Socket } from 'socket.io';
import { otherParty, play } from './domain/negotiation.ts';
import { takeSeat, viewFor } from './domain/table.ts';
import type { Briefs } from './domain/table.ts';
import type { TableStore } from './table-store.ts';
import { handshakeSchema, moveRequestSchema } from './validation.ts';

interface Seat {
  tableId: string;
  party: Party;
}

export type TableServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  Seat
>;
type TableSocket = Socket<ClientToServerEvents, ServerToClientEvents, DefaultEventsMap, Seat>;

export function attachGateway(io: TableServer, store: TableStore, briefs: Briefs): void {
  io.use((socket, next) => {
    seat(socket).then(
      (refusal) => {
        next(refusal && new Error(refusal));
      },
      (error: unknown) => {
        console.error('seating failed', error);
        next(new Error('unavailable'));
      },
    );
  });

  io.on('connection', (socket) => {
    const { tableId, party } = socket.data;

    // The payload and the callback come from the network, whatever the event types promise.
    socket.on('move', (request: unknown, answer: unknown) => {
      if (!isCallback(answer)) return;
      handleMove(socket.data, request).then(
        answer,
        // No answer: the client will resend, and the move id makes that safe.
        (error: unknown) => {
          console.error('move failed', error);
        },
      );
    });
    socket.on('disconnect', () => {
      publish(tableId).catch(logPublishFailure);
    });

    void socket.join(room(tableId, party));
    publish(tableId).catch(logPublishFailure);
  });

  async function seat(
    socket: TableSocket,
  ): Promise<'invalid_handshake' | 'table_full' | undefined> {
    const handshake = handshakeSchema.safeParse(socket.handshake.auth);
    if (!handshake.success) return 'invalid_handshake';

    const { tableId, seatToken } = handshake.data;
    const party = await store.update(tableId, (table) => {
      const taken = takeSeat(table, seatToken);
      return { table: taken?.table ?? table, result: taken?.party };
    });
    if (!party) return 'table_full';
    socket.data = { tableId, party };
    return undefined;
  }

  async function handleMove({ tableId, party }: Seat, request: unknown): Promise<MoveResult> {
    const parsed = moveRequestSchema.safeParse(request);
    if (!parsed.success) return { ok: false, reason: 'malformed' };

    const { id, move } = parsed.data;
    const outcome = await store.update(tableId, (table) => {
      const played = play(table.negotiation, party, id, move);
      return {
        table: played.ok ? { ...table, negotiation: played.negotiation } : table,
        result: played,
      };
    });
    if (!outcome.ok) return { ok: false, reason: outcome.reason };
    await publish(tableId);
    return { ok: true };
  }

  /** Each side gets its own projection in its own room. There is no table-wide broadcast. */
  async function publish(tableId: string): Promise<void> {
    const table = await store.read(tableId);
    for (const party of PARTIES) {
      const counterpartOnline = io.of('/').adapter.rooms.has(room(tableId, otherParty(party)));
      io.to(room(tableId, party)).emit('view', viewFor(party, table, briefs, counterpartOnline));
    }
  }
}

function isCallback(value: unknown): value is (result: MoveResult) => void {
  return typeof value === 'function';
}

function logPublishFailure(error: unknown): void {
  console.error('publish failed', error);
}

function room(tableId: string, party: Party): string {
  return `${tableId}:${party}`;
}
