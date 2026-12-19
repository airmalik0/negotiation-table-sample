import type { ElementRef } from '@angular/core';
import {
  Component,
  DestroyRef,
  ViewEncapsulation,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { Party } from '@negotiation/shared/protocol';
import { drawConcessionChart } from './draw-concession-chart';
import type { ScoredOffer } from './scored-offer';

/**
 * Plots every offer by what it is worth to the viewer. Angular owns the svg element and decides
 * when to draw; everything inside the element belongs to D3.
 */
@Component({
  selector: 'app-concession-chart',
  template: `
    <h2>What each offer is worth to you</h2>
    <ul>
      <li [attr.data-party]="you()">Your offers</li>
      <li [attr.data-party]="counterpart()">Their offers</li>
    </ul>
    <svg #canvas role="img" [attr.aria-label]="summary()"></svg>
  `,
  styleUrl: './concession-chart.css',
  // Emulated encapsulation would not reach the nodes D3 creates.
  encapsulation: ViewEncapsulation.None,
})
export class ConcessionChart {
  readonly offers = input.required<readonly ScoredOffer[]>();
  readonly reservation = input.required<number>();
  readonly you = input.required<Party>();
  readonly counterpart = input.required<Party>();

  private readonly canvas = viewChild.required<ElementRef<SVGSVGElement>>('canvas');
  private readonly width = signal(0);

  protected readonly summary = computed(() => {
    const offers = this.offers();
    const latest = (by: Party): string =>
      offers.findLast((offer) => offer.by === by)?.score.toFixed(0) ?? 'nothing yet';
    return (
      `Line chart of ${String(offers.length)} offers. Worth to you: your latest ` +
      `${latest(this.you())}, their latest ${latest(this.counterpart())}, ` +
      `walk-away score ${String(this.reservation())}.`
    );
  });

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const observer = new ResizeObserver(([entry]) => {
        if (entry) this.width.set(entry.contentRect.width);
      });
      observer.observe(this.canvas().nativeElement);
      destroyRef.onDestroy(() => {
        observer.disconnect();
      });
    });

    afterRenderEffect({
      write: () => {
        drawConcessionChart(this.canvas().nativeElement, {
          offers: this.offers(),
          reservation: this.reservation(),
          width: this.width(),
        });
      },
    });
  }
}
