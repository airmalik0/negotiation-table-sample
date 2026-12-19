import { inputBinding, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Party } from '@negotiation/shared/protocol';
import { ConcessionChart } from './concession-chart';
import type { ScoredOffer } from './scored-offer';

const offer = (round: number, by: Party, score: number): ScoredOffer => ({
  round,
  by,
  score,
  terms: { price: 100_000, delivery: 8, warranty: 24 },
});

describe('ConcessionChart', () => {
  it('plots offers as they arrive, higher when they are worth more', async () => {
    const offers = signal([offer(1, 'buyer', 90), offer(2, 'seller', 30)]);
    const fixture = TestBed.createComponent(ConcessionChart, {
      bindings: [
        inputBinding('offers', offers),
        inputBinding('reservation', () => 45),
        inputBinding('you', () => 'buyer'),
        inputBinding('counterpart', () => 'seller'),
      ],
    });
    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg');
    const dots = (): SVGCircleElement[] => [...(svg?.querySelectorAll('circle') ?? [])];
    const height = (dot?: SVGCircleElement): number => -Number(dot?.getAttribute('cy'));

    await fixture.whenStable();
    expect(dots().map((dot) => dot.dataset.party)).toEqual(['buyer', 'seller']);
    expect(height(dots()[0])).toBeGreaterThan(height(dots()[1]));

    offers.update((current) => [...current, offer(3, 'buyer', 70)]);
    await fixture.whenStable();
    expect(dots()).toHaveLength(3);
    expect(svg?.querySelectorAll('.series path')).toHaveLength(2);
    expect(svg?.querySelectorAll('.walk-away line')).toHaveLength(1);
    expect(svg?.getAttribute('aria-label')).toBe(
      'Line chart of 3 offers. Worth to you: your latest 70, their latest 30, walk-away score 45.',
    );
  });
});
