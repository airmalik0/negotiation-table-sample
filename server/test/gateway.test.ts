import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, afterEach, before, describe, it } from 'node:test';
import type { CreatedTable, Handshake, Party } from '@negotiation/shared/protocol';
import type { Terms } from '@negotiation/shared/terms';
import type { Briefs } from '../src/domain/briefs.ts';
import { MemoryTableStore } from '../src/table-store.ts';
import { Player, TestServer } from './harness.ts';

// Values that cannot occur in the traffic by chance, so finding one means a leak.
const MARKED: Briefs = {
  buyer: {
    weights: { price: 31.4159, delivery: 47.1234, warranty: 21.4607 },
    prefers: { price: 'min', delivery: 'min', warranty: 'max' },
    reservation: 48.8642,
  },
  seller: {
    weights: { price: 57.7215, delivery: 16.1803, warranty: 26.0982 },
    prefers: { price: 'max', delivery: 'max', warranty: 'min' },
    reservation: 42.4242,
  },
};
const secretsOf = ({ weights, reservation }: Briefs[Party]): string[] =>
  [...Object.values(weights), reservation].map(String);

const OPENING: Terms = { price: 85_000, delivery: 4, warranty: 36 };
const COUNTER: Terms = { price: 115_000, delivery: 6, warranty: 18 };
const FINAL: Terms = { price: 110_000, delivery: 4, warranty: 24 };

describe('the gateway', () => {
  let server: TestServer;
  let players: Player[] = [];

  before(async () => {
    server = await TestServer.start();
  });
  after(() => server.stop());
  afterEach(() => {
    players.forEach((player) => {
      player.leave();
    });
    players = [];
  });

  function enter(handshake: Handshake): Player {
    const player = new Player(server.url, handshake);
    players.push(player);
    return player;
  }

  function join(table: CreatedTable, party: Party, seatToken: string = randomUUID()): Player {
    return enter({ tableId: table.tableId, invite: table.invites[party], seatToken });
  }

  async function seatBoth(table: CreatedTable): Promise<Record<Party, Player>> {
    const sides = { buyer: join(table, 'buyer'), seller: join(table, 'seller') };
    await sides.buyer.sees((view) => view.counterpartOnline);
    await sides.seller.sees((view) => view.counterpartOnline);
    return sides;
  }

  describe('during play', () => {
    it('carries a game to agreement and shows neither side the brief of the other', async () => {
      const { buyer, seller } = await seatBoth(await server.hostWith(MARKED));

      assert.deepEqual(await buyer.play({ type: 'propose', terms: OPENING }), { ok: true });
      await seller.sees((view) => view.offers.length === 1);
      assert.deepEqual(await seller.play({ type: 'propose', terms: COUNTER }), { ok: true });
      await buyer.sees((view) => view.offers.length === 2);
      assert.deepEqual(await buyer.play({ type: 'propose', terms: FINAL }), { ok: true });
      await seller.sees((view) => view.offers.length === 3);
      assert.deepEqual(await seller.play({ type: 'accept' }), { ok: true });

      for (const side of [buyer, seller]) {
        const { status } = await side.sees((view) => view.status.kind !== 'open');
        assert.deepEqual(status, { kind: 'agreed', terms: FINAL });
      }

      const buyerTraffic = JSON.stringify(buyer.received);
      const sellerTraffic = JSON.stringify(seller.received);
      for (const secret of secretsOf(MARKED.buyer)) {
        assert.ok(buyerTraffic.includes(secret), 'the buyer knows its own brief');
        assert.ok(!sellerTraffic.includes(secret), `the seller received ${secret}`);
      }
      for (const secret of secretsOf(MARKED.seller)) {
        assert.ok(sellerTraffic.includes(secret), 'the seller knows its own brief');
        assert.ok(!buyerTraffic.includes(secret), `the buyer received ${secret}`);
      }
    });

    it('plays a resent move once', async () => {
      const { buyer, seller } = await seatBoth(await server.host());
      const id = randomUUID();

      assert.deepEqual(await buyer.play({ type: 'propose', terms: OPENING }, id), { ok: true });
      assert.deepEqual(await buyer.play({ type: 'propose', terms: OPENING }, id), { ok: true });

      const view = await seller.sees(({ offers }) => offers.length > 0);
      assert.equal(view.offers.length, 1);
    });

    it('answers malformed moves and survives a missing callback', async () => {
      const { buyer } = await seatBoth(await server.host());
      const send = buyer.socket as unknown as {
        emit(event: 'move', ...args: unknown[]): void;
        emitWithAck(event: 'move', request: unknown): Promise<unknown>;
      };
      const id = randomUUID();
      const malformed = [
        null,
        { id, move: { type: 'resign' } },
        { id: 'short', move: { type: 'accept' } },
        { id, move: { type: 'propose', terms: { price: 100_000, delivery: 8 } } },
        { id, move: { type: 'propose', terms: { ...OPENING, bonus: 1 } } },
        { id, move: { type: 'propose', terms: { ...OPENING, price: '85000' } } },
      ];

      send.emit('move', { id, move: { type: 'walk_away' } });
      for (const request of malformed) {
        assert.deepEqual(await send.emitWithAck('move', request), {
          ok: false,
          reason: 'malformed',
        });
      }
      assert.deepEqual(await buyer.play({ type: 'propose', terms: OPENING }), { ok: true });
    });
  });

  describe('at the door', () => {
    it('gives every table briefs of its own', async () => {
      const briefs = await Promise.all(
        [await server.host(), await server.host()].map(async (table) => {
          const { buyer, seller } = await seatBoth(table);
          return [(await buyer.sees(() => true)).brief, (await seller.sees(() => true)).brief];
        }),
      );
      assert.notDeepEqual(briefs[0], briefs[1]);
    });

    it('opens only the seat the invitation is for, and only to the first client', async () => {
      const table = await server.host();
      const buyer = join(table, 'buyer');
      assert.equal((await buyer.sees(() => true)).you, 'buyer');

      assert.equal(await join(table, 'buyer').refusal(), 'refused');

      const seller = join(table, 'seller');
      assert.equal((await seller.sees(() => true)).you, 'seller');
    });

    it('lets a client back into its own seat, with the current state', async () => {
      const table = await server.host();
      const token = randomUUID();
      const buyer = join(table, 'buyer', token);
      const seller = join(table, 'seller');
      await buyer.sees((view) => view.counterpartOnline);
      await buyer.play({ type: 'propose', terms: OPENING });

      buyer.leave();
      await seller.sees((view) => !view.counterpartOnline);
      const view = await join(table, 'buyer', token).sees(() => true);

      assert.equal(view.you, 'buyer');
      assert.deepEqual(view.offers, [{ by: 'buyer', terms: OPENING }]);
    });

    it('refuses wrong secrets, unknown tables and bad input in the same words', async () => {
      const table = await server.host();
      const valid = {
        tableId: table.tableId,
        invite: table.invites.buyer,
        seatToken: randomUUID(),
      };
      const strangers: Handshake[] = [
        { ...valid, invite: randomUUID() },
        { ...valid, invite: (await server.host()).invites.buyer },
        { ...valid, tableId: randomUUID() },
        { ...valid, tableId: 'scratch' },
        { ...valid, seatToken: '' },
      ];
      for (const handshake of strangers) {
        const stranger = enter(handshake);
        assert.equal(await stranger.refusal(), 'refused');
        assert.deepEqual(stranger.received, ['refused']);
      }
      assert.equal((await enter(valid).sees(() => true)).you, 'buyer', 'the seat is still free');
    });

    it('sends players away from a table that has expired', async (test) => {
      let time = 0;
      const expiring = await TestServer.start(
        new MemoryTableStore({ idleMs: 1000, now: () => time }),
      );
      test.after(() => expiring.stop());
      const table = await expiring.host();
      const handshake = {
        tableId: table.tableId,
        invite: table.invites.buyer,
        seatToken: randomUUID(),
      };
      const buyer = new Player(expiring.url, handshake);
      await buyer.sees(() => true);

      time = 1001;
      await expiring.host();
      const farewell = new Promise((resolve) => buyer.socket.once('disconnect', resolve));
      buyer.socket.emit('move', { id: randomUUID(), move: { type: 'accept' } }, () => undefined);
      assert.equal(await farewell, 'io server disconnect');

      const returning = new Player(expiring.url, handshake);
      assert.equal(await returning.refusal(), 'refused');
    });

    it('never repeats an invitation or a seat token to anyone', async () => {
      const table = await server.host();
      const tokens = [randomUUID(), randomUUID()];
      const sides = [join(table, 'buyer', tokens[0]), join(table, 'seller', tokens[1])];
      await Promise.all(sides.map((side) => side.sees((view) => view.counterpartOnline)));

      const traffic = JSON.stringify(sides.map((side) => side.received));
      for (const secret of [...tokens, ...Object.values(table.invites)]) {
        assert.ok(!traffic.includes(secret));
      }
    });
  });
});

describe('the host API', () => {
  it('creates tables until the server is full, and nothing else', async () => {
    const server = await TestServer.start(new MemoryTableStore({ capacity: 1 }));
    const call = async (path: string, method: string): Promise<number> =>
      (await fetch(server.url + path, { method })).status;

    assert.equal(await call('/api/tables', 'GET'), 404);
    assert.equal(await call('/api/tables', 'POST'), 201);
    assert.equal(await call('/api/tables', 'POST'), 503);
    await server.stop();
  });

  it('shows the host the invitations but not the briefs', async () => {
    const server = await TestServer.start();
    const created = await server.host();

    assert.deepEqual(Object.keys(created), ['tableId', 'invites']);
    assert.notEqual(created.invites.buyer, created.invites.seller);
    await server.stop();
  });
});
