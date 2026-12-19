import { randomInt, randomUUID } from 'node:crypto';
import type { RequestListener } from 'node:http';
import type { CreatedTable } from '@negotiation/shared/protocol';
import { drawBriefs } from './domain/briefs.ts';
import { createTable } from './domain/table.ts';
import type { TableStore } from './table-store.ts';

/**
 * `POST /api/tables` sets up a table and returns its two invitations. It takes no input, and the
 * caller learns no brief, but it is open to anyone: only the capacity of the store and the
 * lifetime of idle tables bound it. A real service needs a host login and a rate limit here.
 */
export function hostApi(store: TableStore): RequestListener {
  return (request, response) => {
    if (request.url !== '/api/tables' || request.method !== 'POST') {
      response.writeHead(404).end();
      return;
    }
    setUpTable(store).then(
      (created) => {
        if (!created) {
          response.writeHead(503).end();
          return;
        }
        response
          .writeHead(201, { 'content-type': 'application/json', 'cache-control': 'no-store' })
          .end(JSON.stringify(created));
      },
      (error: unknown) => {
        console.error('creating a table failed', error);
        response.writeHead(500).end();
      },
    );
  };
}

async function setUpTable(store: TableStore): Promise<CreatedTable | null> {
  const tableId = randomUUID();
  const invites = { buyer: randomUUID(), seller: randomUUID() };
  // The system generator: from its own brief a side must not be able to predict the next draw.
  const table = createTable(drawBriefs(randomInt), invites);
  return (await store.create(tableId, table)) ? { tableId, invites } : null;
}
