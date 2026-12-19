import { PARTIES } from '@negotiation/shared/protocol';
import type { CreatedTable, Handshake, Party, TableView } from '@negotiation/shared/protocol';
import type { Brief } from '@negotiation/shared/terms';
import type { Briefs } from './briefs.ts';
import { openNegotiation } from './negotiation.ts';
import type { Negotiation } from './negotiation.ts';

interface Seat {
  readonly brief: Brief;
  readonly invite: string;
  /** Token of the client that came in first. The seat is theirs from then on. */
  readonly holder?: string;
}

export interface Table {
  readonly seats: Readonly<Record<Party, Seat>>;
  readonly negotiation: Negotiation;
}

export function createTable(briefs: Briefs, invites: CreatedTable['invites']): Table {
  return {
    seats: {
      buyer: { brief: briefs.buyer, invite: invites.buyer },
      seller: { brief: briefs.seller, invite: invites.seller },
    },
    negotiation: openNegotiation(),
  };
}

/** Seats a client by invitation. Null if the invitation is wrong or already used by another. */
export function takeSeat(
  table: Table,
  { invite, seatToken }: Pick<Handshake, 'invite' | 'seatToken'>,
): { table: Table; party: Party } | null {
  const party = PARTIES.find((candidate) => table.seats[candidate].invite === invite);
  if (!party) return null;

  const seat = table.seats[party];
  if (seat.holder === seatToken) return { table, party };
  if (seat.holder !== undefined) return null;
  return {
    table: { ...table, seats: { ...table.seats, [party]: { ...seat, holder: seatToken } } },
    party,
  };
}

/**
 * The only way table state leaves the server. Fields are listed one by one on purpose: spreading
 * the table or a seat here would send out invitations, tokens or the brief of the other side.
 */
export function viewFor(party: Party, table: Table, counterpartOnline: boolean): TableView {
  return {
    you: party,
    brief: table.seats[party].brief,
    counterpartOnline,
    offers: table.negotiation.offers,
    status: table.negotiation.status,
  };
}
