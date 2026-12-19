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

export function attachGateway(io: TableServer, store: TableStore): void {
  io.use((socket, next) => {
    // One answer for every reason, so that a refusal does not tell a wrong secret from a table
    // that does not exist.
    const refuse = (): void => {
      next(new Error('refused'));
    };
    seat(socket).then(
      (seated) => {
        if (seated) next();
        else refuse();
      },
      (error: unknown) => {
        console.error('seating failed', error);
        refuse();
      },
    );
  });

  io.on('connection', (socket) => {
    const { tableId, party } = socket.data;

    // The payload and the callback come from the network, whatever the event types promise.
    socket.on('move', (request: unknown, answer: unknown) => {
      if (!isCallback(answer)) return;
      handleMove(socket.data, request).then(
        (result) => {
          if (result) answer(result);
          else socket.disconnect();
        },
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

  async function seat(socket: TableSocket): Promise<boolean> {
    const handshake = handshakeSchema.safeParse(socket.handshake.auth);
    if (!handshake.success) return false;

    const { tableId, ...credentials } = handshake.data;
    const party = await store.update(tableId, (table) => {
      const taken = takeSeat(table, credentials);
      return { table: taken?.table ?? table, result: taken?.party };
    });
    if (!party) return false;
    socket.data = { tableId, party };
    return true;
  }

  /** Null if the table has expired under the player. */
  async function handleMove(
    { tableId, party }: Seat,
    request: unknown,
  ): Promise<MoveResult | null> {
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
    if (!outcome) return null;
    if (!outcome.ok) return { ok: false, reason: outcome.reason };
    await publish(tableId);
    return { ok: true };
  }

  /** Each side gets its own projection in its own room. There is no table-wide broadcast. */
  async function publish(tableId: string): Promise<void> {
    const table = await store.read(tableId);
    if (!table) return;
    for (const party of PARTIES) {
      const counterpartOnline = io.of('/').adapter.rooms.has(room(tableId, otherParty(party)));
      io.to(room(tableId, party)).emit('view', viewFor(party, table, counterpartOnline));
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
