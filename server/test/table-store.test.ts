import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import { drawBriefs } from '../src/domain/briefs.ts';
import { createTable } from '../src/domain/table.ts';
import { MemoryTableStore } from '../src/table-store.ts';

const IDLE_MS = 1000;

describe('a full store', () => {
  const table = createTable(drawBriefs(randomInt), { buyer: 'b', seller: 's' });
  let time: number;
  let store: MemoryTableStore;

  beforeEach(async () => {
    time = 0;
    store = new MemoryTableStore({ capacity: 2, idleMs: IDLE_MS, now: () => time });
    await store.create('first', table);
    await store.create('second', table);
  });

  it('turns new tables away while its own are alive', async () => {
    time = IDLE_MS;

    assert.equal(await store.create('third', table), false);
    assert.ok(await store.read('first'));
  });

  it('gives the place of an abandoned table to a new one, but keeps the one in use', async () => {
    time = IDLE_MS;
    await store.update('second', (current) => ({ table: current, result: null }));
    time = IDLE_MS + 1;

    assert.equal(await store.create('third', table), true);
    assert.equal(await store.read('first'), undefined);
    assert.ok(await store.read('second'));
  });
});
