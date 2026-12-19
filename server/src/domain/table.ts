import { PARTIES } from '@negotiation/shared/protocol';
import type { Party, TableView } from '@negotiation/shared/protocol';
import type { Brief } from '@negotiation/shared/terms';
import { openNegotiation } from './negotiation.ts';
import type { Negotiation } from './negotiation.ts';

export type Briefs = Readonly<Record<Party, Brief>>;

export interface Table {
  readonly seatTokens: Readonly<Partial<Record<Party, string>>>;
  readonly negotiation: Negotiation;
}

export function emptyTable(): Table {
  return { seatTokens: {}, negotiation: openNegotiation() };
}

/** Returns the seat this token already holds, or the first free one, or null when both are taken. */
export function takeSeat(table: Table, token: string): { table: Table; party: Party } | null {
  const held = PARTIES.find((party) => table.seatTokens[party] === token);
  if (held) return { table, party: held };

  const free = PARTIES.find((party) => table.seatTokens[party] === undefined);
  if (!free) return null;
  return {
    table: { ...table, seatTokens: { ...table.seatTokens, [free]: token } },
    party: free,
  };
}

/**
 * The only way table state leaves the server. Fields are listed one by one on purpose: spreading
 * `negotiation` or `briefs` here would send one side's secrets to the other.
 */
export function viewFor(
  party: Party,
  { negotiation }: Table,
  briefs: Briefs,
  counterpartOnline: boolean,
): TableView {
  return {
    you: party,
    brief: briefs[party],
    counterpartOnline,
    offers: negotiation.offers,
    status: negotiation.status,
  };
}
