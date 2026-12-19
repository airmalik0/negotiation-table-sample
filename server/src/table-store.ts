import type { Table } from './domain/table.ts';

export interface Change<Result> {
  readonly table: Table;
  readonly result: Result;
}

export interface TableStore {
  /** False if there is no room for another table. */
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

export class MemoryTableStore implements TableStore {
  readonly #tables = new Map<string, Table>();
  readonly #capacity: number;

  constructor(capacity = 1000) {
    this.#capacity = capacity;
  }

  create(tableId: string, table: Table): Promise<boolean> {
    const hasRoom = this.#tables.size < this.#capacity;
    if (hasRoom) this.#tables.set(tableId, table);
    return Promise.resolve(hasRoom);
  }

  read(tableId: string): Promise<Table | undefined> {
    return Promise.resolve(this.#tables.get(tableId));
  }

  // `change` is synchronous, so on a single thread nothing can run between the read and the write.
  update<Result>(
    tableId: string,
    change: (table: Table) => Change<Result>,
  ): Promise<Result | undefined> {
    const current = this.#tables.get(tableId);
    if (!current) return Promise.resolve(undefined);

    const { table, result } = change(current);
    this.#tables.set(tableId, table);
    return Promise.resolve(result);
  }
}
