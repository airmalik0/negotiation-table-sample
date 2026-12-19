import { emptyTable } from './domain/table.ts';
import type { Table } from './domain/table.ts';

export interface Change<Result> {
  readonly table: Table;
  readonly result: Result;
}

/** Tables come into being on first use: an unknown id is an empty table. */
export interface TableStore {
  read(tableId: string): Promise<Table>;
  /** Applies `change` as one atomic step: concurrent updates of a table must not interleave. */
  update<Result>(tableId: string, change: (table: Table) => Change<Result>): Promise<Result>;
}

export class MemoryTableStore implements TableStore {
  readonly #tables = new Map<string, Table>();

  read(tableId: string): Promise<Table> {
    return Promise.resolve(this.#tables.get(tableId) ?? emptyTable());
  }

  // `change` is synchronous, so on a single thread nothing can run between the read and the write.
  update<Result>(tableId: string, change: (table: Table) => Change<Result>): Promise<Result> {
    const { table, result } = change(this.#tables.get(tableId) ?? emptyTable());
    this.#tables.set(tableId, table);
    return Promise.resolve(result);
  }
}
