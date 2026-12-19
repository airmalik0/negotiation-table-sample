import { env } from 'node:process';

const target = `http://localhost:${env.SERVER_PORT ?? 3000}`;

export default {
  '/api': { target },
  '/socket.io': { target, ws: true },
};
