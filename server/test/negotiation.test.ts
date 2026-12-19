import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Move, Party } from '@negotiation/shared/protocol';
import type { Terms } from '@negotiation/shared/terms';
import { openNegotiation, play } from '../src/domain/negotiation.ts';
import type { Negotiation } from '../src/domain/negotiation.ts';

const OPENING: Terms = { price: 85_000, delivery: 4, warranty: 36 };
const COUNTER: Terms = { price: 115_000, delivery: 12, warranty: 12 };

const propose = (terms: Terms): Move => ({ type: 'propose', terms });
const ACCEPT: Move = { type: 'accept' };
const WALK_AWAY: Move = { type: 'walk_away' };

/** Plays a script of legal moves; move ids are the positions in the script. */
function after(...script: [Party, Move][]): Negotiation {
  return script.reduce((negotiation, [party, move], index) => {
    const outcome = play(negotiation, party, String(index), move);
    assert.ok(outcome.ok, `move ${String(index)} should be legal`);
    return outcome.negotiation;
  }, openNegotiation());
}

describe('turns', () => {
  it('lets the buyer open and alternates from there', () => {
    const negotiation = after(['buyer', propose(OPENING)], ['seller', propose(COUNTER)]);

    assert.deepEqual(negotiation.status, { kind: 'open', turn: 'buyer' });
    assert.deepEqual(negotiation.offers, [
      { by: 'buyer', terms: OPENING },
      { by: 'seller', terms: COUNTER },
    ]);
  });

  it('refuses offers and acceptance out of turn', () => {
    const negotiation = after(['buyer', propose(OPENING)]);
    const refused = { ok: false, reason: 'not_your_turn' };

    assert.deepEqual(play(negotiation, 'buyer', 'x', propose(COUNTER)), refused);
    assert.deepEqual(play(negotiation, 'buyer', 'x', ACCEPT), refused);
  });
});

describe('offers', () => {
  const illegal: [string, Terms][] = [
    ['below the range', { ...OPENING, price: 79_500 }],
    ['above the range', { ...OPENING, delivery: 17 }],
    ['off the step', { ...OPENING, warranty: 13 }],
    ['not a number', { ...OPENING, price: NaN }],
  ];
  for (const [name, terms] of illegal) {
    it(`refuses a value ${name}`, () => {
      assert.deepEqual(play(openNegotiation(), 'buyer', 'x', propose(terms)), {
        ok: false,
        reason: 'terms_out_of_range',
      });
    });
  }
});

describe('closing', () => {
  it('settles on the standing offer when it is accepted', () => {
    const negotiation = after(
      ['buyer', propose(OPENING)],
      ['seller', propose(COUNTER)],
      ['buyer', ACCEPT],
    );
    assert.deepEqual(negotiation.status, { kind: 'agreed', terms: COUNTER });
  });

  it('has nothing to accept before the first offer', () => {
    assert.deepEqual(play(openNegotiation(), 'buyer', 'x', ACCEPT), {
      ok: false,
      reason: 'nothing_to_accept',
    });
  });

  it('lets either side walk away, even out of turn', () => {
    assert.deepEqual(after(['seller', WALK_AWAY]).status, { kind: 'walked_away', by: 'seller' });
  });

  it('takes no further moves once closed', () => {
    const negotiation = after(['buyer', propose(OPENING)], ['seller', ACCEPT]);
    for (const move of [propose(COUNTER), ACCEPT, WALK_AWAY]) {
      assert.deepEqual(play(negotiation, 'buyer', 'x', move), { ok: false, reason: 'closed' });
    }
  });
});

describe('resent moves', () => {
  it('succeed again without effect, even after the negotiation has moved on', () => {
    const negotiation = after(
      ['buyer', propose(OPENING)],
      ['seller', propose(COUNTER)],
      ['buyer', ACCEPT],
    );
    assert.deepEqual(play(negotiation, 'buyer', '0', propose(OPENING)), { ok: true, negotiation });
  });

  it('are matched per party, so one side cannot use up the id of the other', () => {
    const negotiation = after(['buyer', propose(OPENING)]);
    const outcome = play(negotiation, 'seller', '0', propose(COUNTER));

    assert.ok(outcome.ok);
    assert.equal(outcome.negotiation.offers.length, 2);
  });

  it('are judged afresh if they were rejected the first time', () => {
    const tooEarly = play(openNegotiation(), 'seller', 's1', propose(COUNTER));
    const inTurn = play(after(['buyer', propose(OPENING)]), 'seller', 's1', propose(COUNTER));

    assert.equal(tooEarly.ok, false);
    assert.equal(inTurn.ok, true);
  });
});
