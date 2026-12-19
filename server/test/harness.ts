import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import type {
  ClientToServerEvents,
  Handshake,
  Move,
  MoveResult,
  ServerToClientEvents,
  TableView,
} from '@negotiation/shared/protocol';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import type { Briefs } from '../src/domain/table.ts';
import { attachGateway } from '../src/gateway.ts';
import type { TableServer } from '../src/gateway.ts';
import { MemoryTableStore } from '../src/table-store.ts';

export class TestServer {
  readonly #io: TableServer;
  readonly #url: string;

  private constructor(io: TableServer, url: string) {
    this.#io = io;
    this.#url = url;
  }

  static async start(briefs: Briefs): Promise<TestServer> {
    const httpServer = createServer();
    const io: TableServer = new Server(httpServer);
    attachGateway(io, new MemoryTableStore(), briefs);
    httpServer.listen(0, '127.0.0.1');
    await once(httpServer, 'listening');
    return new TestServer(
      io,
      `http://127.0.0.1:${String((httpServer.address() as AddressInfo).port)}`,
    );
  }

  player(tableId: string, seatToken: string = randomUUID()): Player {
    return new Player(this.#url, { tableId, seatToken });
  }

  async stop(): Promise<void> {
    await this.#io.close();
  }
}

/** A client that keeps every byte of application data the server has ever sent it. */
export class Player {
  readonly socket: Socket<ServerToClientEvents, ClientToServerEvents>;
  readonly received: unknown[] = [];
  readonly #waiting = new Set<() => void>();
  #view: TableView | undefined;

  constructor(url: string, auth: Handshake | Record<string, unknown>) {
    this.socket = connect(url, { auth, transports: ['websocket'], forceNew: true });
    this.socket.onAny((...packet: unknown[]) => this.received.push(packet));
    this.socket.on('view', (view) => {
      this.#view = view;
      this.#waiting.forEach((check) => {
        check();
      });
    });
  }

  /** Resolves with the first view, current or future, that satisfies the condition. */
  async sees(condition: (view: TableView) => boolean): Promise<TableView> {
    return new Promise((resolve) => {
      const check = (): void => {
        if (!this.#view || !condition(this.#view)) return;
        this.#waiting.delete(check);
        resolve(this.#view);
      };
      this.#waiting.add(check);
      check();
    });
  }

  async play(move: Move, id: string = randomUUID()): Promise<MoveResult> {
    const result = (await this.socket
      .timeout(2000)
      .emitWithAck('move', { id, move })) as MoveResult;
    this.received.push(result);
    return result;
  }

  async refusal(): Promise<string> {
    return new Promise((resolve) => {
      this.socket.once('connect_error', (error) => {
        this.received.push(error.message);
        resolve(error.message);
      });
    });
  }

  leave(): void {
    this.socket.disconnect();
  }
}
