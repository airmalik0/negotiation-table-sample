import type { Move, Offer, Party, Rejection, Status } from '@negotiation/shared/protocol';
import { ISSUE_IDS, ISSUES, isOnGrid } from '@negotiation/shared/terms';
import type { Terms } from '@negotiation/shared/terms';

export interface Negotiation {
  readonly offers: readonly Offer[];
  readonly status: Status;
  /** Ids of the moves already played, scoped by party so that neither can burn the other's ids. */
  readonly played: readonly string[];
}

export type Outcome =
  | { readonly ok: true; readonly negotiation: Negotiation }
  | { readonly ok: false; readonly reason: Rejection };

export function openNegotiation(): Negotiation {
  return { offers: [], status: { kind: 'open', turn: 'buyer' }, played: [] };
}

export function otherParty(party: Party): Party {
  return party === 'buyer' ? 'seller' : 'buyer';
}

/**
 * Plays one move. A move that was already played succeeds again without effect, whatever has
 * happened since. A rejected move leaves no trace, so a retry of it is judged afresh.
 */
export function play(negotiation: Negotiation, party: Party, moveId: string, move: Move): Outcome {
  const playedId = `${party}:${moveId}`;
  if (negotiation.played.includes(playedId)) return { ok: true, negotiation };

  const { offers, status } = negotiation;
  if (status.kind !== 'open') return reject('closed');

  const advance = (change: Partial<Negotiation>): Outcome => ({
    ok: true,
    negotiation: { ...negotiation, ...change, played: [...negotiation.played, playedId] },
  });

  if (move.type === 'walk_away') return advance({ status: { kind: 'walked_away', by: party } });
  if (status.turn !== party) return reject('not_your_turn');

  if (move.type === 'accept') {
    // Turns alternate, so on your turn the last offer is always the counterpart's.
    const standing = offers.at(-1);
    if (!standing) return reject('nothing_to_accept');
    return advance({ status: { kind: 'agreed', terms: standing.terms } });
  }

  if (!isLegalPackage(move.terms)) return reject('terms_out_of_range');
  return advance({
    offers: [...offers, { by: party, terms: move.terms }],
    status: { kind: 'open', turn: otherParty(party) },
  });
}

function isLegalPackage(terms: Terms): boolean {
  return ISSUE_IDS.every((id) => isOnGrid(ISSUES[id], terms[id]));
}

function reject(reason: Rejection): Outcome {
  return { ok: false, reason };
}
