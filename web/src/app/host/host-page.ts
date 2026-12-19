import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PARTIES } from '@negotiation/shared/protocol';
import type { CreatedTable } from '@negotiation/shared/protocol';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-host-page',
  imports: [RouterLink],
  templateUrl: './host-page.html',
  styleUrl: './host-page.css',
})
export class HostPage {
  private readonly http = inject(HttpClient);

  protected readonly parties = PARTIES;
  protected readonly table = signal<CreatedTable | null>(null);
  protected readonly pending = signal(false);
  protected readonly failed = signal(false);

  protected async setUpTable(): Promise<void> {
    this.pending.set(true);
    this.failed.set(false);
    try {
      this.table.set(await firstValueFrom(this.http.post<CreatedTable>('/api/tables', null)));
    } catch {
      this.failed.set(true);
    } finally {
      this.pending.set(false);
    }
  }
}
