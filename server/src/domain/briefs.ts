import type { Party } from '@negotiation/shared/protocol';
import type { Brief } from '@negotiation/shared/terms';

export type Briefs = Readonly<Record<Party, Brief>>;

/** A whole number from `min` up to but not including `max`. */
export type RandomInt = (min: number, max: number) => number;

/**
 * Draws the confidential briefs of a supply contract. The buyer mostly needs the goods soon, the
 * seller mostly needs the price, so trading one for the other beats splitting every difference.
 *
 * The sides are drawn independently: nothing in a brief hints at the other one. The bounds are
 * narrow enough for an acceptable deal to exist whatever comes up (see the test).
 */
export function drawBriefs(randomInt: RandomInt): Briefs {
  const buyer = { price: randomInt(25, 36), delivery: randomInt(40, 51) };
  const seller = { price: randomInt(50, 61), warranty: randomInt(15, 26) };
  return {
    buyer: {
      weights: { ...buyer, warranty: 100 - buyer.price - buyer.delivery },
      prefers: { price: 'min', delivery: 'min', warranty: 'max' },
      reservation: randomInt(38, 51),
    },
    seller: {
      weights: { ...seller, delivery: 100 - seller.price - seller.warranty },
      prefers: { price: 'max', delivery: 'max', warranty: 'min' },
      reservation: randomInt(36, 49),
    },
  };
}
