import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const dataDir = path.resolve(process.cwd(), '.pgdata');
const port = Number(process.env.LOCAL_PG_PORT || 5432);
const host = '127.0.0.1';

async function main() {
  const db = new PGlite(dataDir);
  await db.waitReady;

  const server = new PGLiteSocketServer({
    db,
    host,
    port,
    maxConnections: 25,
  });

  await server.start();
  console.log(`Embedded PGlite PostgreSQL listening on ${host}:${port} (data: ${dataDir})`);

  const shutdown = async () => {
    await server.stop();
    await db.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start embedded PGlite server:', err);
  process.exit(1);
});
