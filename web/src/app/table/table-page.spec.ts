import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Move, MoveResult, TableView } from '@negotiation/shared/protocol';
import { Subject, of } from 'rxjs';
import type { Invitation, LinkState, TableConnection } from './table-gateway';
import { TableGateway } from './table-gateway';
import { TablePage } from './table-page';

const VIEW: TableView = {
  you: 'buyer',
  brief: {
    weights: { price: 40, delivery: 40, warranty: 20 },
    prefers: { price: 'min', delivery: 'min', warranty: 'max' },
    reservation: 50,
  },
  counterpartOnline: true,
  offers: [
    { by: 'buyer', terms: { price: 80_000, delivery: 4, warranty: 36 } },
    { by: 'seller', terms: { price: 100_000, delivery: 4, warranty: 24 } },
  ],
  status: { kind: 'open', turn: 'buyer' },
};

class FakeGateway {
  readonly view$ = new Subject<TableView>();
  readonly link$ = new Subject<LinkState>();
  readonly invitations: Invitation[] = [];
  readonly sent: Move[] = [];
  answer: Promise<MoveResult> = Promise.resolve({ ok: true });

  connect(invitation: Invitation) {
    this.invitations.push(invitation);
    const connection: TableConnection = {
      view$: this.view$,
      link$: this.link$,
      send: (move) => {
        this.sent.push(move);
        return this.answer;
      },
    };
    return of(connection);
  }
}

describe('TablePage', () => {
  let gateway: FakeGateway;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    gateway = new FakeGateway();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [{ path: 'table/:tableId', component: TablePage }],
          withComponentInputBinding(),
        ),
        { provide: TableGateway, useValue: gateway },
      ],
    });
    harness = await RouterTestingHarness.create('/table/t1#secret');
    await harness.fixture.whenStable();
  });

  const page = (): HTMLElement => {
    if (!harness.routeNativeElement) throw new Error('the route rendered nothing');
    return harness.routeNativeElement;
  };
  const headline = (): string | undefined => page().querySelector('.headline')?.textContent;
  const button = (label: string): HTMLButtonElement | undefined =>
    [...page().querySelectorAll('button')].find(({ textContent }) => textContent.trim() === label);
  const show = async (view: Partial<TableView>): Promise<void> => {
    gateway.view$.next({ ...VIEW, ...view });
    await harness.fixture.whenStable();
  };

  it('takes the seat named in the address', () => {
    expect(gateway.invitations).toEqual([{ tableId: 't1', invite: 'secret' }]);
  });

  it('announces the standing offer and what it is worth to this side', async () => {
    await show({});

    expect(headline()).toBe(
      'The seller offers 100,000 EUR, 4 weeks, 24 months. It is worth 70 to you.',
    );
    expect(page().querySelector('.headline')?.getAttribute('aria-live')).toBe('polite');
  });

  it('accepts the standing offer', async () => {
    await show({});
    button('Accept their offer')?.click();

    expect(gateway.sent).toEqual([{ type: 'accept' }]);
  });

  it('offers no way to play out of turn', async () => {
    await show({ status: { kind: 'open', turn: 'seller' } });

    expect(button('Accept their offer')).toBeUndefined();
    expect(button('Send offer')?.disabled).toBe(true);
  });

  it('asks before walking away', async () => {
    await show({});
    button('Walk away')?.click();
    await harness.fixture.whenStable();
    expect(gateway.sent).toEqual([]);

    button('Walk away')?.click();
    expect(gateway.sent).toEqual([{ type: 'walk_away' }]);
  });

  it.each([
    ['a rejection', Promise.resolve<MoveResult>({ ok: false, reason: 'closed' }), 'already over'],
    ['silence', () => Promise.reject(new Error('timeout')), 'did not answer'],
  ])('tells the player about %s', async (_, answer, message) => {
    await show({});
    gateway.answer = typeof answer === 'function' ? answer() : answer;
    button('Accept their offer')?.click();
    await harness.fixture.whenStable();

    expect(page().querySelector('[role=alert]')?.textContent).toContain(message);
    expect(button('Accept their offer')?.disabled).toBe(false);
  });

  it('puts the form away once there is a deal', async () => {
    const terms = { price: 100_000, delivery: 4, warranty: 24 };
    await show({ status: { kind: 'agreed', terms } });

    expect(headline()).toContain('Deal: 100,000 EUR, 4 weeks, 24 months.');
    expect(page().querySelector('form')).toBeNull();
  });

  it('says how an absent counterpart gets to the table', async () => {
    await show({ counterpartOnline: false });
    expect(page().querySelector('.hint')?.textContent).toContain('with their own invitation');

    await show({ counterpartOnline: true });
    expect(page().querySelector('.hint')).toBeNull();
  });

  it('names every reason a refusal can have, since the server does not tell which', async () => {
    gateway.link$.next('refused');
    await harness.fixture.whenStable();

    const text = page().querySelector('main')?.textContent.replace(/\s+/g, ' ');
    expect(text).toContain('This invitation does not open a seat.');
    expect(text).toContain(
      'The link is incomplete, someone else has used it, or the table has expired',
    );
  });
});
