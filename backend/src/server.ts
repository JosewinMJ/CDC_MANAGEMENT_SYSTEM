import { env } from './config/env.js';
import { createApp } from './app.js';
import { disconnectDb } from './lib/prisma.js';
import { closeRedis } from './middleware/auth.js';

const app = createApp();

const server = app.listen(env.port, '0.0.0.0', () => {
  console.log(`CDC Express 5 + Prisma 7 API listening on http://0.0.0.0:${env.port}`);
});

async function shutdown() {
  server.close(async () => {
    await closeRedis();
    await disconnectDb();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
