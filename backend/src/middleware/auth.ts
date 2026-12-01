import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import Redis from 'ioredis';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import type { Role } from '@cdc/shared-types';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  department: string | null;
  avatarUrl: string | null;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

const googleClient = env.googleClientId ? new OAuth2Client(env.googleClientId) : null;

export async function verifyGoogleIdToken(
  idToken: string
): Promise<{ email: string; name: string; sub: string; picture?: string } | null> {
  if (!googleClient || !env.googleClientId) {
    return null;
  }
  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: env.googleClientId,
  });
  const payload = ticket.getPayload();
  if (!payload?.email) return null;
  return {
    email: payload.email.toLowerCase(),
    name: payload.name || payload.email,
    sub: payload.sub,
    picture: payload.picture,
  };
}

export function signJwt(user: AuthUser): string {
  return jwt.sign({ sub: user.id, email: user.email, role: user.role }, env.jwtSecret, {
    expiresIn: '12h',
  });
}

export async function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    res.status(401).json({ message: 'Unauthenticated.' });
    return;
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret) as unknown as { sub: number };
    const user = await prisma.user.findUnique({ where: { id: Number(decoded.sub) } });
    if (!user || !user.isActive) {
      res.status(401).json({ message: 'Unauthenticated or inactive account.' });
      return;
    }
    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role as Role,
      department: user.department,
      avatarUrl: user.avatarUrl,
    };
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired token.' });
  }
}

export function requireRole(...allowed: string[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const role = req.user?.role;
    if (!role) {
      res.status(401).json({ message: 'Unauthenticated.' });
      return;
    }
    const ok = allowed.some((a) => (a === 'ADMIN' ? role.startsWith('ADMIN') : role === a));
    if (!ok) {
      res.status(403).json({ message: 'Forbidden for your portal role.' });
      return;
    }
    next();
  };
}

let sharedRedis: Redis | null = null;

export function createApiRateLimiter() {
  if (env.redisUrl && env.nodeEnv !== 'test') {
    try {
      sharedRedis = new Redis(env.redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true });
      return rateLimit({
        windowMs: 60 * 1000,
        limit: 200,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        store: new RedisStore({
          sendCommand: (...args: string[]) =>
            (sharedRedis as Redis).call(...(args as [string, ...string[]])) as any,
        }),
      });
    } catch {
      // Fall back to in-memory limiter if Redis cannot initialize
    }
  }
  return rateLimit({
    windowMs: 60 * 1000,
    limit: 500,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  });
}

export async function closeRedis(): Promise<void> {
  if (sharedRedis) {
    await sharedRedis.quit().catch(() => {});
    sharedRedis = null;
  }
}
