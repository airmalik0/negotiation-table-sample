import { Component, computed, input } from '@angular/core';
import { ISSUE_IDS, ISSUES } from '@negotiation/shared/terms';
import type { ScoredOffer } from './scored-offer';
import { TermPipe } from './term-format';

@Component({
  selector: 'app-offer-log',
  imports: [TermPipe],
  template: `
    <table>
      <caption>
        Offers so far, newest first
      </caption>
      <thead>
        <tr>
          <th scope="col">From</th>
          @for (id of issueIds; track id) {
            <th scope="col">{{ issues[id].label }}</th>
          }
          <th scope="col">Worth to you</th>
        </tr>
      </thead>
      <tbody>
        @for (offer of newestFirst(); track offer.round) {
          <tr>
            <th scope="row" [attr.data-party]="offer.by">{{ offer.round }}. {{ offer.by }}</th>
            @for (id of issueIds; track id) {
              <td>{{ offer.terms[id] | term: id }}</td>
            }
            <td>{{ offer.score.toFixed(0) }}</td>
          </tr>
        } @empty {
          <tr>
            <td [attr.colspan]="issueIds.length + 2">No offers yet. The buyer opens.</td>
          </tr>
        }
      </tbody>
    </table>
  `,
  styleUrl: './offer-log.css',
})
export class OfferLog {
  readonly offers = input.required<readonly ScoredOffer[]>();

  protected readonly newestFirst = computed(() => this.offers().toReversed());
  protected readonly issueIds = ISSUE_IDS;
  protected readonly issues = ISSUES;
}
