import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HostPage } from './host-page';

describe('HostPage', () => {
  it('turns a new table into one private link per side', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(HostPage);
    const element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();

    element.querySelector('button')?.click();
    TestBed.inject(HttpTestingController)
      .expectOne({ method: 'POST', url: '/api/tables' })
      .flush({ tableId: 't1', invites: { buyer: 'b-secret', seller: 's-secret' } });
    await fixture.whenStable();

    const links = [...element.querySelectorAll('a')].map((link) => link.getAttribute('href'));
    expect(links).toEqual(['/table/t1#b-secret', '/table/t1#s-secret']);
  });
});
