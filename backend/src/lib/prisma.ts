import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/index.js';
import { env } from '../config/env.js';

const isRemote = !env.databaseUrl.includes('127.0.0.1') && !env.databaseUrl.includes('localhost');

const pool = new Pool({
  connectionString: env.databaseUrl,
  ...(isRemote ? { ssl: { rejectUnauthorized: false } } : {}),
});

const adapter = new PrismaPg(pool);

export const prisma = new PrismaClient({ adapter });

export async function disconnectDb(): Promise<void> {
  await prisma.$disconnect();
  await pool.end();
}
