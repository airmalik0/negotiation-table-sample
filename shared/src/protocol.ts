import type { Brief, Terms } from './terms.ts';

export const PARTIES = ['buyer', 'seller'] as const;
export type Party = (typeof PARTIES)[number];

export interface Offer {
  readonly by: Party;
  readonly terms: Terms;
}

export type Status =
  | { readonly kind: 'open'; readonly turn: Party }
  | { readonly kind: 'agreed'; readonly terms: Terms }
  | { readonly kind: 'walked_away'; readonly by: Party };

/** Everything one side may know. Always a full snapshot, so a missed one costs nothing. */
export interface TableView {
  readonly you: Party;
  readonly brief: Brief;
  readonly counterpartOnline: boolean;
  readonly offers: readonly Offer[];
  readonly status: Status;
}

export type Move =
  | { readonly type: 'propose'; readonly terms: Terms }
  | { readonly type: 'accept' }
  | { readonly type: 'walk_away' };

/** Delivery is at-least-once: the client resends under the same id until it gets an answer. */
export interface MoveRequest {
  readonly id: string;
  readonly move: Move;
}

export type Rejection =
  'malformed' | 'closed' | 'not_your_turn' | 'nothing_to_accept' | 'terms_out_of_range';

export type MoveResult = { readonly ok: true } | { readonly ok: false; readonly reason: Rejection };

/** What the host gets back from `POST /api/tables`: one invitation per side. */
export interface CreatedTable {
  readonly tableId: string;
  readonly invites: Readonly<Record<Party, string>>;
}

/** Sent in the Socket.io handshake, so a seat is settled before any event can arrive. */
export interface Handshake {
  readonly tableId: string;
  /** Opens one particular seat, for whoever presents it first. */
  readonly invite: string;
  /** Chosen by the client and bound to the seat on first entry; only its owner gets back in. */
  readonly seatToken: string;
}

export interface ServerToClientEvents {
  view: (view: TableView) => void;
}

export interface ClientToServerEvents {
  move: (request: MoveRequest, answer: (result: MoveResult) => void) => void;
}
