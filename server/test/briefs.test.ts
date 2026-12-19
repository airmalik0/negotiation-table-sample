import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PARTIES } from '@negotiation/shared/protocol';
import { scoreTerms } from '@negotiation/shared/terms';
import type { Terms } from '@negotiation/shared/terms';
import { SUPPLY_CONTRACT } from '../src/domain/briefs.ts';

const SPLIT_THE_DIFFERENCE: Terms = { price: 100_000, delivery: 10, warranty: 24 };
const FAST_BUT_EXPENSIVE: Terms = { price: 110_000, delivery: 4, warranty: 24 };

describe('the supply contract scenario', () => {
  for (const party of PARTIES) {
    const brief = SUPPLY_CONTRACT[party];

    it(`puts 100 points at stake for the ${party}`, () => {
      const { price, delivery, warranty } = brief.weights;
      assert.equal(price + delivery + warranty, 100);
    });

    it(`has a deal that clears the walk-away score of the ${party}`, () => {
      assert.ok(scoreTerms(FAST_BUT_EXPENSIVE, brief) > brief.reservation);
    });

    it(`pays the ${party} more for trading issues than for splitting them`, () => {
      assert.ok(scoreTerms(FAST_BUT_EXPENSIVE, brief) > scoreTerms(SPLIT_THE_DIFFERENCE, brief));
    });
  }
});
