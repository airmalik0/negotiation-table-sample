import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import type {
  ClientToServerEvents,
  CreatedTable,
  Handshake,
  Move,
  MoveResult,
  ServerToClientEvents,
  TableView,
} from '@negotiation/shared/protocol';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import { createTable } from '../src/domain/table.ts';
import type { Briefs } from '../src/domain/briefs.ts';
import { attachGateway } from '../src/gateway.ts';
import type { TableServer } from '../src/gateway.ts';
import { hostApi } from '../src/host-api.ts';
import { MemoryTableStore } from '../src/table-store.ts';

export class TestServer {
  readonly url: string;
  readonly #io: TableServer;
  readonly #store: MemoryTableStore;

  private constructor(url: string, io: TableServer, store: MemoryTableStore) {
    this.url = url;
    this.#io = io;
    this.#store = store;
  }

  static async start(capacity?: number): Promise<TestServer> {
    const store = new MemoryTableStore(capacity);
    const httpServer = createServer(hostApi(store));
    const io: TableServer = new Server(httpServer);
    attachGateway(io, store);
    httpServer.listen(0, '127.0.0.1');
    await once(httpServer, 'listening');
    const { port } = httpServer.address() as AddressInfo;
    return new TestServer(`http://127.0.0.1:${String(port)}`, io, store);
  }

  /** Sets up a table the way a host does. */
  async host(): Promise<CreatedTable> {
    const response = await fetch(`${this.url}/api/tables`, { method: 'POST' });
    return (await response.json()) as CreatedTable;
  }

  /** Sets up a table with known briefs, which the host API never allows. */
  async hostWith(briefs: Briefs): Promise<CreatedTable> {
    const tableId = randomUUID();
    const invites = { buyer: randomUUID(), seller: randomUUID() };
    await this.#store.create(tableId, createTable(briefs, invites));
    return { tableId, invites };
  }

  async stop(): Promise<void> {
    await this.#io.close();
  }
}

const PATIENCE_MS = 2000;

/** A client that keeps every byte of application data the server has ever sent it. */
export class Player {
  readonly socket: Socket<ServerToClientEvents, ClientToServerEvents>;
  readonly received: unknown[] = [];
  readonly #waiting = new Set<() => void>();
  #view: TableView | undefined;
  #refusal: string | undefined;

  constructor(url: string, auth: Handshake) {
    this.socket = connect(url, { auth, transports: ['websocket'], forceNew: true });
    this.socket.onAny((...packet: unknown[]) => this.received.push(packet));
    this.socket.on('view', (view) => {
      this.#view = view;
      this.#recheck();
    });
    this.socket.on('connect_error', ({ message }) => {
      this.received.push(message);
      this.#refusal = message;
      this.#recheck();
    });
  }

  /** Resolves with the first view, current or future, that satisfies the condition. */
  async sees(condition: (view: TableView) => boolean): Promise<TableView> {
    return this.#until(`a view where ${String(condition)}`, () =>
      this.#view && condition(this.#view) ? this.#view : undefined,
    );
  }

  async refusal(): Promise<string> {
    return this.#until('a refusal', () => {
      if (this.#view) throw new Error(`expected a refusal, got the seat of the ${this.#view.you}`);
      return this.#refusal;
    });
  }

  async play(move: Move, id: string = randomUUID()): Promise<MoveResult> {
    const result = (await this.socket
      .timeout(PATIENCE_MS)
      .emitWithAck('move', { id, move })) as MoveResult;
    this.received.push(result);
    return result;
  }

  leave(): void {
    this.socket.disconnect();
  }

  #recheck(): void {
    this.#waiting.forEach((attempt) => {
      attempt();
    });
  }

  /** Looks again whenever something arrives; gives up with an account of what did. */
  async #until<Found>(expected: string, look: () => Found | undefined): Promise<Found> {
    return new Promise((resolve, reject) => {
      const stop = (): void => {
        clearTimeout(timer);
        this.#waiting.delete(attempt);
      };
      const attempt = (): void => {
        try {
          const found = look();
          if (found === undefined) return;
          resolve(found);
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
        stop();
      };
      const timer = setTimeout(() => {
        stop();
        reject(new Error(`expected ${expected}, received ${JSON.stringify(this.received)}`));
      }, PATIENCE_MS);

      this.#waiting.add(attempt);
      attempt();
    });
  }
}
