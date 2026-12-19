import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PARTIES } from '@negotiation/shared/protocol';
import { scoreTerms } from '@negotiation/shared/terms';
import type { Terms } from '@negotiation/shared/terms';
import { drawBriefs } from '../src/domain/briefs.ts';
import type { Briefs } from '../src/domain/briefs.ts';

const SPLIT_THE_DIFFERENCE: Terms = { price: 100_000, delivery: 10, warranty: 24 };
const FAST_BUT_EXPENSIVE: Terms = { price: 115_000, delivery: 4, warranty: 24 };
const DRAWS = 6;

/** Scores are linear in the draws, so what holds at every extreme holds for everything between. */
function* extremeBriefs(): Generator<Briefs> {
  for (let corner = 0; corner < 2 ** DRAWS; corner++) {
    let draw = 0;
    yield drawBriefs((min, max) => ((corner >> draw++) & 1 ? max - 1 : min));
    assert.equal(draw, DRAWS);
  }
}

describe('randomly drawn briefs', () => {
  it('always put 100 points at stake, with something on every issue', () => {
    for (const briefs of extremeBriefs()) {
      for (const party of PARTIES) {
        const weights = Object.values(briefs[party].weights);
        assert.equal(
          weights.reduce((sum, weight) => sum + weight),
          100,
        );
        assert.ok(weights.every((weight) => weight > 0));
      }
    }
  });

  it('always make delivery matter most to the buyer and price to the seller', () => {
    for (const { buyer, seller } of extremeBriefs()) {
      assert.equal(Math.max(...Object.values(buyer.weights)), buyer.weights.delivery);
      assert.equal(Math.max(...Object.values(seller.weights)), seller.weights.price);
    }
  });

  it('always leave a deal that both sides prefer to walking away and to splitting', () => {
    for (const briefs of extremeBriefs()) {
      for (const party of PARTIES) {
        const traded = scoreTerms(FAST_BUT_EXPENSIVE, briefs[party]);
        assert.ok(traded > briefs[party].reservation);
        assert.ok(traded > scoreTerms(SPLIT_THE_DIFFERENCE, briefs[party]));
      }
    }
  });
});
