import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, afterEach, before, describe, it } from 'node:test';
import type { Terms } from '@negotiation/shared/terms';
import type { Briefs } from '../src/domain/table.ts';
import { TestServer } from './harness.ts';
import type { Player } from './harness.ts';

// Values that cannot occur in the traffic by chance, so finding one means a leak.
const BRIEFS: Briefs = {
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
const secretsOf = ({ weights, reservation }: Briefs['buyer']): string[] =>
  [...Object.values(weights), reservation].map(String);

const OPENING: Terms = { price: 85_000, delivery: 4, warranty: 36 };
const COUNTER: Terms = { price: 115_000, delivery: 6, warranty: 18 };
const FINAL: Terms = { price: 110_000, delivery: 4, warranty: 24 };

describe('the gateway', () => {
  let server: TestServer;
  let tableId: string;
  let players: Player[] = [];

  before(async () => {
    server = await TestServer.start(BRIEFS);
  });
  after(() => server.stop());
  afterEach(() => {
    players.forEach((player) => {
      player.leave();
    });
    players = [];
  });

  function join(seatToken?: string): Player {
    const player = server.player(tableId, seatToken);
    players.push(player);
    return player;
  }

  async function seatBoth(): Promise<{ buyer: Player; seller: Player }> {
    tableId = randomUUID();
    const buyer = join();
    await buyer.sees((view) => view.you === 'buyer');
    const seller = join();
    await seller.sees((view) => view.you === 'seller');
    return { buyer, seller };
  }

  it('carries a game to agreement without showing either side the secrets of the other', async () => {
    const { buyer, seller } = await seatBoth();

    assert.deepEqual(await buyer.play({ type: 'propose', terms: OPENING }), { ok: true });
    await seller.sees((view) => view.offers.length === 1);
    assert.deepEqual(await seller.play({ type: 'propose', terms: COUNTER }), { ok: true });
    await buyer.sees((view) => view.offers.length === 2);
    assert.deepEqual(await buyer.play({ type: 'propose', terms: FINAL }), { ok: true });
    await seller.sees((view) => view.offers.length === 3);
    assert.deepEqual(await seller.play({ type: 'accept' }), { ok: true });

    const closing = { kind: 'agreed', terms: FINAL };
    const buyerView = await buyer.sees((view) => view.status.kind === 'agreed');
    const sellerView = await seller.sees((view) => view.status.kind === 'agreed');
    assert.deepEqual(buyerView.status, closing);
    assert.deepEqual(sellerView.status, closing);

    const buyerTraffic = JSON.stringify(buyer.received);
    const sellerTraffic = JSON.stringify(seller.received);
    for (const secret of secretsOf(BRIEFS.buyer)) {
      assert.ok(buyerTraffic.includes(secret), 'the buyer knows its own brief');
      assert.ok(!sellerTraffic.includes(secret), `the seller received ${secret}`);
    }
    for (const secret of secretsOf(BRIEFS.seller)) {
      assert.ok(sellerTraffic.includes(secret), 'the seller knows its own brief');
      assert.ok(!buyerTraffic.includes(secret), `the buyer received ${secret}`);
    }
  });

  it('never sends a seat token to anyone', async () => {
    tableId = randomUUID();
    const tokens = [randomUUID(), randomUUID()];
    const [buyer, seller] = [join(tokens[0]), join(tokens[1])];
    await Promise.all([buyer, seller].map((side) => side.sees((view) => view.counterpartOnline)));

    const traffic = JSON.stringify([buyer.received, seller.received]);
    for (const token of tokens) assert.ok(!traffic.includes(token));
  });

  it('plays a resent move once', async () => {
    const { buyer, seller } = await seatBoth();
    const id = randomUUID();

    assert.deepEqual(await buyer.play({ type: 'propose', terms: OPENING }, id), { ok: true });
    assert.deepEqual(await buyer.play({ type: 'propose', terms: OPENING }, id), { ok: true });

    const view = await seller.sees(({ offers }) => offers.length > 0);
    assert.equal(view.offers.length, 1);
  });

  it('gives a returning player the same seat and the current state', async () => {
    tableId = randomUUID();
    const token = randomUUID();
    const buyer = join(token);
    await buyer.sees((view) => view.you === 'buyer');
    const seller = join();
    await buyer.play({ type: 'propose', terms: OPENING });

    buyer.leave();
    await seller.sees((view) => !view.counterpartOnline);
    const returned = await join(token).sees((view) => view.counterpartOnline);

    assert.equal(returned.you, 'buyer');
    assert.deepEqual(returned.offers, [{ by: 'buyer', terms: OPENING }]);
  });

  it('turns away a third player and a malformed handshake', async () => {
    await seatBoth();
    assert.equal(await join().refusal(), 'table_full');
    assert.equal(await join('not-a-uuid').refusal(), 'invalid_handshake');
  });

  it('answers malformed moves and survives a missing callback', async () => {
    const { buyer } = await seatBoth();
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
