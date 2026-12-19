import { inputBinding, outputBinding, signal } from '@angular/core';
import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import type { Brief, Terms } from '@negotiation/shared/terms';
import { OfferForm } from './offer-form';

const BRIEF: Brief = {
  weights: { price: 40, delivery: 40, warranty: 20 },
  prefers: { price: 'min', delivery: 'min', warranty: 'max' },
  reservation: 50,
};
const THEIR_OFFER: Terms = { price: 110_000, delivery: 10, warranty: 24 };

describe('OfferForm', () => {
  const theirLast = signal<Terms | undefined>(undefined);
  const canSend = signal(true);
  let fixture: ComponentFixture<OfferForm>;
  let element: HTMLElement;
  let proposed: Terms[];

  beforeEach(async () => {
    theirLast.set(undefined);
    canSend.set(true);
    proposed = [];
    fixture = TestBed.createComponent(OfferForm, {
      bindings: [
        inputBinding('you', () => 'buyer'),
        inputBinding('counterpart', () => 'seller'),
        inputBinding('brief', () => BRIEF),
        inputBinding('theirLast', theirLast),
        inputBinding('canSend', canSend),
        outputBinding<Terms>('propose', (terms) => proposed.push(terms)),
      ],
    });
    element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  const field = (id: string): HTMLInputElement => {
    const input = element.querySelector<HTMLInputElement>(`input#${id}`);
    if (!input) throw new Error(`no field ${id}`);
    return input;
  };
  const button = (label: string): HTMLButtonElement => {
    const match = [...element.querySelectorAll('button')].find((candidate) =>
      candidate.textContent.includes(label),
    );
    if (!match) throw new Error(`no button ${label}`);
    return match;
  };
  const type = async (id: string, value: string): Promise<void> => {
    field(id).value = value;
    field(id).dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  it('opens at the best package for this side', () => {
    expect(field('price').valueAsNumber).toBe(80_000);
    expect(field('delivery').valueAsNumber).toBe(4);
    expect(field('warranty').valueAsNumber).toBe(36);
    expect(element.textContent).toContain('Worth 100 of 100 to you.');
  });

  it('proposes the package in the form', async () => {
    await type('price', '90000');
    button('Send offer').click();

    expect(proposed).toEqual([{ price: 90_000, delivery: 4, warranty: 36 }]);
  });

  it.each(['', '79500', '90100'])('explains and blocks the price "%s"', async (price) => {
    await type('price', price);

    const help = element.querySelector('#price-help');
    expect(help?.textContent).toContain('Enter 80,000 EUR to 120,000 EUR, in steps of 500.');
    expect(field('price').getAttribute('aria-invalid')).toBe('true');
    expect(field('price').getAttribute('aria-describedby')).toContain('price-help');
    expect(button('Send offer').disabled).toBe(true);
  });

  it('warns about a package below the walk-away score but still lets it through', async () => {
    await type('price', '120000');
    await type('delivery', '16');

    expect(element.textContent).toContain(
      'Walking away would serve you better: your walk-away score is 50.',
    );
    expect(button('Send offer').disabled).toBe(false);
  });

  it('cannot be sent out of turn, not even with the Enter key', async () => {
    canSend.set(false);
    await fixture.whenStable();
    element.querySelector('form')?.dispatchEvent(new Event('submit'));

    expect(button('Send offer').disabled).toBe(true);
    expect(proposed).toEqual([]);
  });

  it('can start from the offer of the other side', async () => {
    theirLast.set(THEIR_OFFER);
    await fixture.whenStable();
    button('Start from their offer').click();
    await fixture.whenStable();

    expect(field('price').valueAsNumber).toBe(110_000);
    expect(field('delivery').valueAsNumber).toBe(10);
  });
});
