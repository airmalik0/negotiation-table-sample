import type { Table } from './domain/table.ts';

export interface Change<Result> {
  readonly table: Table;
  readonly result: Result;
}

export interface TableStore {
  /** False if there is no room for another table, even after dropping the abandoned ones. */
  create(tableId: string, table: Table): Promise<boolean>;
  read(tableId: string): Promise<Table | undefined>;
  /**
   * Applies `change` as one atomic step: concurrent updates of a table must not interleave.
   * Resolves with undefined, without calling `change`, if the table does not exist.
   */
  update<Result>(
    tableId: string,
    change: (table: Table) => Change<Result>,
  ): Promise<Result | undefined>;
}

interface Entry {
  readonly table: Table;
  readonly touchedAt: number;
}

interface Limits {
  readonly capacity: number;
  /** How long a table may sit without a move or an arrival before it can be dropped. */
  readonly idleMs: number;
  readonly now: () => number;
}

const DEFAULTS: Limits = { capacity: 1000, idleMs: 2 * 60 * 60 * 1000, now: Date.now };

export class MemoryTableStore implements TableStore {
  readonly #entries = new Map<string, Entry>();
  readonly #limits: Limits;

  constructor(limits: Partial<Limits> = {}) {
    this.#limits = { ...DEFAULTS, ...limits };
  }

  create(tableId: string, table: Table): Promise<boolean> {
    this.#dropAbandoned();
    const hasRoom = this.#entries.size < this.#limits.capacity;
    if (hasRoom) this.#save(tableId, table);
    return Promise.resolve(hasRoom);
  }

  read(tableId: string): Promise<Table | undefined> {
    return Promise.resolve(this.#entries.get(tableId)?.table);
  }

  // `change` is synchronous, so on a single thread nothing can run between the read and the write.
  update<Result>(
    tableId: string,
    change: (table: Table) => Change<Result>,
  ): Promise<Result | undefined> {
    const entry = this.#entries.get(tableId);
    if (!entry) return Promise.resolve(undefined);

    const { table, result } = change(entry.table);
    this.#save(tableId, table);
    return Promise.resolve(result);
  }

  #save(tableId: string, table: Table): void {
    this.#entries.set(tableId, { table, touchedAt: this.#limits.now() });
  }

  #dropAbandoned(): void {
    const oldest = this.#limits.now() - this.#limits.idleMs;
    for (const [tableId, { touchedAt }] of this.#entries) {
      if (touchedAt < oldest) this.#entries.delete(tableId);
    }
  }
}
