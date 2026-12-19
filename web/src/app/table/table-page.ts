import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { Move, Rejection } from '@negotiation/shared/protocol';
import type { Terms } from '@negotiation/shared/terms';
import { scoreTerms } from '@negotiation/shared/terms';
import { shareReplay, startWith, switchMap } from 'rxjs';
import { ConcessionChart } from './concession-chart';
import { OfferForm } from './offer-form';
import { OfferLog } from './offer-log';
import { scoreOffers } from './scored-offer';
import type { LinkState } from './table-gateway';
import { TableGateway } from './table-gateway';
import { formatTerms } from './term-format';

const LINK_LABELS: Record<LinkState, string> = {
  connecting: 'Connecting',
  online: 'Connected',
  reconnecting: 'Connection lost. Trying again',
  refused: 'Not connected',
};

const REJECTIONS: Record<Rejection, string> = {
  malformed: 'The server could not read that move. Reload the page and try again.',
  closed: 'This negotiation is already over.',
  not_your_turn: 'It is not your turn yet.',
  nothing_to_accept: 'There is no offer to accept yet.',
  terms_out_of_range: 'One of the values is outside its range.',
};

@Component({
  selector: 'app-table-page',
  imports: [ConcessionChart, OfferForm, OfferLog, RouterLink],
  templateUrl: './table-page.html',
  styleUrl: './table-page.css',
})
export class TablePage {
  /** Bound from the route. */
  readonly tableId = input.required<string>();

  // The secret sits in the fragment because browsers never send that part to a server or a log.
  private readonly invite = toSignal(inject(ActivatedRoute).fragment);
  private readonly invitation = computed(() => ({
    tableId: this.tableId(),
    invite: this.invite() ?? '',
  }));

  private readonly gateway = inject(TableGateway);
  private readonly connection$ = toObservable(this.invitation).pipe(
    switchMap((invitation) => this.gateway.connect(invitation)),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  private readonly connection = toSignal(this.connection$);

  protected readonly view = toSignal(
    this.connection$.pipe(switchMap(({ view$ }) => view$.pipe(startWith(undefined)))),
  );
  protected readonly link = toSignal(
    this.connection$.pipe(switchMap(({ link$ }) => link$.pipe(startWith('connecting' as const)))),
    { initialValue: 'connecting' },
  );
  protected readonly linkLabel = computed(() => LINK_LABELS[this.link()]);

  protected readonly pending = signal(false);
  protected readonly notice = signal('');
  protected readonly confirmingExit = signal(false);

  protected readonly counterpart = computed(() =>
    this.view()?.you === 'buyer' ? 'seller' : 'buyer',
  );
  protected readonly offers = computed(() => {
    const view = this.view();
    return view ? scoreOffers(view) : [];
  });
  protected readonly yourLast = computed(
    () => this.offers().findLast(({ by }) => by !== this.counterpart())?.terms,
  );
  protected readonly theirLast = computed(
    () => this.offers().findLast(({ by }) => by === this.counterpart())?.terms,
  );
  protected readonly isOpen = computed(() => this.view()?.status.kind === 'open');
  protected readonly canPlay = computed(() => {
    const view = this.view();
    return view?.status.kind === 'open' && view.status.turn === view.you && !this.pending();
  });

  /** The state of the table in one sentence; also what a screen reader hears when it changes. */
  protected readonly headline = computed(() => {
    const view = this.view();
    if (!view) return '';

    const { status, you, brief } = view;
    const worth = (terms: Terms): string => scoreTerms(terms, brief).toFixed(0);

    switch (status.kind) {
      case 'agreed':
        return `Deal: ${formatTerms(status.terms)}. It is worth ${worth(status.terms)} to you.`;
      case 'walked_away':
        return status.by === you
          ? 'You walked away. There is no deal.'
          : `The ${this.counterpart()} walked away. There is no deal.`;
      case 'open': {
        const standing = this.offers().at(-1);
        if (status.turn !== you) {
          return standing
            ? `Your offer is on the table. The ${this.counterpart()} decides.`
            : `The ${this.counterpart()} makes the first offer.`;
        }
        return standing
          ? `The ${this.counterpart()} offers ${formatTerms(standing.terms)}. It is worth ${worth(standing.terms)} to you.`
          : 'You open. Make the first offer.';
      }
    }
  });

  protected async play(move: Move): Promise<void> {
    const connection = this.connection();
    if (!connection) return;

    this.pending.set(true);
    this.notice.set('');
    try {
      const result = await connection.send(move);
      if (!result.ok) this.notice.set(REJECTIONS[result.reason]);
    } catch {
      this.notice.set('The server did not answer. Check the connection and try again.');
    } finally {
      this.pending.set(false);
    }
  }
}
