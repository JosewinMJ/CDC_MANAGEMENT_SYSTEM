import { Router, type Response } from 'express';
import {
  DirectSessionSchema,
  GoogleLoginSchema,
  type PortalScope,
  type Role,
} from '@cdc/shared-types';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { logAudit, validateBody } from '../lib/audit.js';
import {
  requireAuth,
  signJwt,
  verifyGoogleIdToken,
  type AuthedRequest,
} from '../middleware/auth.js';

export const authRouter = Router();

function portalFromRole(role: string): PortalScope {
  if (role.startsWith('ADMIN')) return 'admin';
  return role === 'GUIDE' ? 'guide' : 'student';
}

function buildAuthPayload(user: {
  id: number;
  name: string;
  email: string;
  role: string;
  department: string | null;
  avatarUrl: string | null;
}) {
  const payloadUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role as Role,
    department: user.department,
    avatarUrl: user.avatarUrl,
  };
  const resolvedPortal = portalFromRole(user.role);
  return {
    token: signJwt(payloadUser),
    resolvedPortal,
    redirectTo: `/${resolvedPortal}/dashboard`,
    user: { ...payloadUser, id: String(user.id) },
  };
}

authRouter.post('/google', async (req, res: Response): Promise<void> => {
  const data = validateBody(GoogleLoginSchema, req.body, res);
  if (!data) return;

  let email = data.email?.toLowerCase();
  let googleId: string | undefined;
  let picture: string | undefined;

  if (data.idToken && env.googleClientId) {
    try {
      const verified = await verifyGoogleIdToken(data.idToken);
      if (!verified) {
        res.status(401).json({ message: 'Invalid Google ID token.' });
        return;
      }
      email = verified.email;
      googleId = verified.sub;
      picture = verified.picture;
    } catch {
      res.status(401).json({ message: 'Google token verification failed.' });
      return;
    }
  } else if (!email && data.portal) {
    const emailMap: Record<PortalScope, string> = {
      student: 'user@vitstudent.ac.in',
      guide: 'k.ramanathan@vit.ac.in',
      admin: 'cdc.admin@vit.ac.in',
    };
    email = emailMap[data.portal];
  }

  if (!email) {
    res.status(400).json({ message: 'Google idToken or registered email is required.' });
    return;
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive) {
    res.status(403).json({ message: 'Account not found or inactive in institutional directory.' });
    return;
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      lastLoginAt: new Date(),
      ...(googleId ? { googleId } : {}),
      ...(picture && !user.avatarUrl ? { avatarUrl: picture } : {}),
    },
  });

  await logAudit(
    updated.id,
    updated.name,
    'GOOGLE_LOGIN',
    'Auth',
    String(updated.id),
    updated.email
  );
  res.json(buildAuthPayload(updated));
});

authRouter.post('/direct-session', async (req, res: Response): Promise<void> => {
  if (!env.portalDirectAccess) {
    res.status(403).json({ message: 'Direct portal gateway is disabled. Sign in with Google.' });
    return;
  }

  const data = validateBody(DirectSessionSchema, req.body, res);
  if (!data) return;

  const emailMap: Record<PortalScope, string> = {
    student: 'user@vitstudent.ac.in',
    guide: 'k.ramanathan@vit.ac.in',
    admin: 'cdc.admin@vit.ac.in',
  };

  let user = await prisma.user.findFirst({
    where: { email: emailMap[data.portal], isActive: true },
  });

  if (!user) {
    user = await prisma.user.findFirst({
      where: {
        isActive: true,
        ...(data.portal === 'admin'
          ? { role: { startsWith: 'ADMIN' } }
          : { role: data.portal === 'guide' ? 'GUIDE' : 'STUDENT' }),
      },
    });
  }

  if (!user) {
    res.status(404).json({ message: 'No active account found for this portal.' });
    return;
  }

  res.json(buildAuthPayload(user));
});

authRouter.get('/me', requireAuth, (req: AuthedRequest, res: Response): void => {
  const user = req.user!;
  res.json({
    ...user,
    id: String(user.id),
    resolvedPortal: portalFromRole(user.role),
  });
});

authRouter.post(
  '/logout',
  requireAuth,
  async (req: AuthedRequest, res: Response): Promise<void> => {
    await logAudit(
      req.user?.id,
      req.user?.name,
      'USER_LOGOUT',
      'Auth',
      String(req.user?.id || ''),
      'Signed out'
    );
    res.json({ message: 'Logged out.' });
  }
);
