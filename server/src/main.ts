import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { SUPPLY_CONTRACT } from './domain/briefs.ts';
import { attachGateway } from './gateway.ts';
import type { TableServer } from './gateway.ts';
import { MemoryTableStore } from './table-store.ts';

const port = Number(process.env.PORT ?? 3000);
const httpServer = createServer();
const io: TableServer = new Server(httpServer, { maxHttpBufferSize: 10_000, serveClient: false });

attachGateway(io, new MemoryTableStore(), SUPPLY_CONTRACT);
httpServer.listen(port, () => {
  console.log(`Negotiation server listening on port ${String(port)}`);
});
