import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { attachGateway } from './gateway.ts';
import type { TableServer } from './gateway.ts';
import { hostApi } from './host-api.ts';
import { MemoryTableStore } from './table-store.ts';

const port = Number(process.env.SERVER_PORT ?? 3000);
const store = new MemoryTableStore();
const httpServer = createServer(hostApi(store));
const io: TableServer = new Server(httpServer, { maxHttpBufferSize: 10_000, serveClient: false });

attachGateway(io, store);
httpServer.listen(port, () => {
  console.log(`Negotiation server listening on port ${String(port)}`);
});
