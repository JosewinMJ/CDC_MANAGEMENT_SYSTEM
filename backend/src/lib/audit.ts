import type { Response } from 'express';
import type { z } from 'zod';
import { prisma } from './prisma.js';

export async function logAudit(
  actorId: number | null | undefined,
  actorName: string | null | undefined,
  action: string,
  entity: string,
  entityId: string,
  details?: string | null
): Promise<void> {
  await prisma.auditLog
    .create({
      data: {
        actorId: actorId ?? null,
        actorName: actorName ?? null,
        action,
        entity,
        entityId,
        details: details ?? null,
      },
    })
    .catch(() => {});
}

export function validateBody<T extends z.ZodTypeAny>(
  schema: T,
  body: unknown,
  res: Response
): z.infer<T> | null {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    res.status(422).json({
      message: parsed.error.issues[0]?.message || 'Validation failed.',
      issues: parsed.error.issues,
    });
    return null;
  }
  return parsed.data;
}
