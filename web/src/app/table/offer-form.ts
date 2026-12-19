import type { OnInit } from '@angular/core';
import { Component, computed, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import type { Party } from '@negotiation/shared/protocol';
import type { Brief, IssueId, Terms } from '@negotiation/shared/terms';
import { ISSUE_IDS, ISSUES, isLegalPackage, isOnGrid, scoreTerms } from '@negotiation/shared/terms';
import { map } from 'rxjs';
import { TermPipe } from './term-format';

@Component({
  selector: 'app-offer-form',
  imports: [ReactiveFormsModule, TermPipe],
  templateUrl: './offer-form.html',
  styleUrl: './offer-form.css',
})
export class OfferForm implements OnInit {
  readonly you = input.required<Party>();
  readonly counterpart = input.required<Party>();
  readonly brief = input.required<Brief>();
  readonly yourLast = input<Terms>();
  readonly theirLast = input<Terms>();
  readonly canSend = input(false);

  readonly propose = output<Terms>();

  protected readonly issueIds = ISSUE_IDS;
  protected readonly issues = ISSUES;

  protected readonly form = new FormGroup({
    price: termControl('price'),
    delivery: termControl('delivery'),
    warranty: termControl('warranty'),
  });

  /** The package in the form, or null while any field is empty or out of range. */
  protected readonly draft = toSignal(
    this.form.valueChanges.pipe(
      map(() => this.form.getRawValue()),
      map((value) => (isLegalPackage(value) ? value : null)),
    ),
    { initialValue: null },
  );
  protected readonly score = computed(() => {
    const draft = this.draft();
    return draft && scoreTerms(draft, this.brief());
  });
  protected readonly isBelowWalkAway = computed(() => {
    const score = this.score();
    return score !== null && score < this.brief().reservation;
  });

  ngOnInit(): void {
    this.form.setValue(this.yourLast() ?? idealFor(this.brief()));
  }

  protected submit(): void {
    const draft = this.draft();
    if (draft && this.canSend()) this.propose.emit(draft);
  }

  /** Where a value sits on its track, in percent. */
  protected position(issue: IssueId, value: number): number {
    const { min, max } = ISSUES[issue];
    return ((value - min) / (max - min)) * 100;
  }
}

function termControl(issue: IssueId): FormControl<number | null> {
  return new FormControl<number | null>(null, ({ value }: { value: number | null }) =>
    value !== null && isOnGrid(ISSUES[issue], value) ? null : { offGrid: true },
  );
}

function idealFor({ prefers }: Brief): Terms {
  return {
    price: ISSUES.price[prefers.price],
    delivery: ISSUES.delivery[prefers.delivery],
    warranty: ISSUES.warranty[prefers.warranty],
  };
}
