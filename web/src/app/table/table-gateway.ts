import { Service } from '@angular/core';
import type {
  ClientToServerEvents,
  Handshake,
  Move,
  MoveResult,
  ServerToClientEvents,
  TableView,
} from '@negotiation/shared/protocol';
import { Observable, fromEventPattern, map, merge } from 'rxjs';
import type { Socket } from 'socket.io-client';
import { io } from 'socket.io-client';

export type LinkState = 'connecting' | 'online' | 'reconnecting' | 'refused';

export type Invitation = Pick<Handshake, 'tableId' | 'invite'>;

export interface TableConnection {
  readonly view$: Observable<TableView>;
  readonly link$: Observable<LinkState>;
  /** Rejects only if the server stayed silent through every retry. */
  send(move: Move): Promise<MoveResult>;
}

@Service()
export class TableGateway {
  /** Holds one socket open per subscription and closes it on unsubscribe. */
  connect({ tableId, invite }: Invitation): Observable<TableConnection> {
    return new Observable((subscriber) => {
      const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
        auth: { tableId, invite, seatToken: seatTokenFor(invite) } satisfies Handshake,
        transports: ['websocket'],
        // With retries on, socket.io queues moves while offline and repeats them until they are
        // answered. Each repeat carries the same move id, so the server plays it once.
        retries: 3,
        ackTimeout: 4000,
      });
      const on = (event: 'connect' | 'disconnect' | 'connect_error'): Observable<unknown> =>
        fromEventPattern(
          (handler) => socket.on(event, handler),
          (handler) => socket.off(event, handler),
        );

      subscriber.next({
        view$: fromEventPattern<TableView>(
          (handler) => socket.on('view', handler),
          (handler) => socket.off('view', handler),
        ),
        link$: merge(
          on('connect').pipe(map(() => 'online' as const)),
          // `active` is false when the server itself turned the client away, at the door or later.
          // The socket makes no further attempts then.
          merge(on('disconnect'), on('connect_error')).pipe(
            map(() => (socket.active ? 'reconnecting' : 'refused')),
          ),
        ),
        send: (move) => socket.emitWithAck('move', { id: crypto.randomUUID(), move }),
      });

      return () => socket.disconnect();
    });
  }
}

/** Kept per invitation, so a closed tab can come back to its seat. */
function seatTokenFor(invite: string): string {
  const key = `seat:${invite}`;
  const token = localStorage.getItem(key) ?? crypto.randomUUID();
  localStorage.setItem(key, token);
  return token;
}
