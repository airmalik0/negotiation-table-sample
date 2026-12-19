import type { Offer, TableView } from '@negotiation/shared/protocol';
import { scoreTerms } from '@negotiation/shared/terms';

/** An offer as one side sees it: `score` is what it is worth to the viewer, never to the other. */
export interface ScoredOffer extends Offer {
  readonly round: number;
  readonly score: number;
}

export function scoreOffers({ offers, brief }: TableView): ScoredOffer[] {
  return offers.map((offer, index) => ({
    ...offer,
    round: index + 1,
    score: scoreTerms(offer.terms, brief),
  }));
}
