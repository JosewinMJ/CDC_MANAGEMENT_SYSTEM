import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import { createApiRateLimiter } from './middleware/auth.js';
import { authRouter } from './routes/auth.js';
import { studentRouter } from './routes/student.js';
import { guideRouter } from './routes/guide.js';
import { adminRouter } from './routes/admin.js';
import { codingRouter } from './routes/coding.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(','),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use('/api/v1', createApiRateLimiter());

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', runtime: 'express-5-prisma-7' });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1', studentRouter);
  app.use('/api/v1', guideRouter);
  app.use('/api/v1', codingRouter);
  app.use('/api/v1', adminRouter);

  // Serve built Vite SPA when deployed on single domain or Render static fallback
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const webDist = path.resolve(__dirname, '../../web/dist');
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get(/^(?!\/api|\/health).*/, (_req, res) => {
      res.sendFile(path.join(webDist, 'index.html'));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const msg = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ message: msg });
  });

  return app;
}
