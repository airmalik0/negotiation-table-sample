import type { Briefs } from './table.ts';

/**
 * The sides disagree on every issue but not on what matters most: the buyer needs the goods soon,
 * the seller needs the price. Trading one for the other beats splitting every difference.
 */
export const SUPPLY_CONTRACT: Briefs = {
  buyer: {
    weights: { price: 35, delivery: 45, warranty: 20 },
    prefers: { price: 'min', delivery: 'min', warranty: 'max' },
    reservation: 48,
  },
  seller: {
    weights: { price: 60, delivery: 15, warranty: 25 },
    prefers: { price: 'max', delivery: 'max', warranty: 'min' },
    reservation: 42,
  },
};
