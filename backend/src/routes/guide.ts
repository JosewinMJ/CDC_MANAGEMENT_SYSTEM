import { Router, type Response } from 'express';
import {
  BroadcastChatSchema,
  ChatMessageSchema,
  InternshipReviewSchema,
  NoticeSchema,
} from '@cdc/shared-types';
import { prisma } from '../lib/prisma.js';
import { logAudit, validateBody } from '../lib/audit.js';
import { requireAuth, requireRole, type AuthedRequest } from '../middleware/auth.js';

export const guideRouter = Router();
guideRouter.use(requireAuth, requireRole('GUIDE', 'ADMIN'));

guideRouter.get('/guide/dashboard', async (req: AuthedRequest, res: Response): Promise<void> => {
  const user = req.user!;
  const isAdmin = user.role.startsWith('ADMIN');
  const mentees = await prisma.studentProfile.findMany({
    where: isAdmin ? {} : { assignedGuideId: user.id },
    include: { user: { select: { id: true, name: true, email: true } }, documents: true },
    orderBy: { regNumber: 'asc' },
  });
  const menteeIds = mentees.map((m) => m.id);
  const documents = await prisma.studentDocument.findMany({
    where: { studentProfileId: { in: menteeIds }, verificationStatus: 'PENDING_VERIFICATION' },
    include: { studentProfile: { include: { user: { select: { name: true } } } } },
  });

  res.json({
    mentees,
    documents: documents.map((d) => ({ ...d, fileUrl: `/api/v1/documents/${d.id}/file` })),
  });
});

guideRouter.get('/guide/students/:id', async (req: AuthedRequest, res: Response): Promise<void> => {
  const user = req.user!;
  const isAdmin = user.role.startsWith('ADMIN');
  const student = await prisma.studentProfile.findFirst({
    where: { id: Number(req.params.id), ...(isAdmin ? {} : { assignedGuideId: user.id }) },
    include: {
      user: { select: { id: true, name: true, email: true, department: true } },
      documents: true,
      internships: true,
      applications: { include: { company: true, jobRole: true } },
      mentoringRemarks: { orderBy: { id: 'desc' } },
    },
  });
  if (!student) {
    res.status(404).json({ message: 'Assigned student not found.' });
    return;
  }
  res.json({ student, eligibility: [] });
});

guideRouter.post(
  '/guide/students/:id/remarks',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const user = req.user!;
    const isAdmin = user.role.startsWith('ADMIN');
    const student = await prisma.studentProfile.findFirst({
      where: { id: Number(req.params.id), ...(isAdmin ? {} : { assignedGuideId: user.id }) },
    });
    if (!student) {
      res.status(404).json({ message: 'Assigned student not found.' });
      return;
    }
    const remark = String(req.body?.remark || '').trim();
    if (!remark) {
      res.status(422).json({ message: 'Remark is required.' });
      return;
    }

    const created = await prisma.mentoringRemark.create({
      data: {
        studentProfileId: student.id,
        authorUserId: user.id,
        authorName: user.name,
        authorRole: user.role,
        category: String(req.body?.category || 'mentoring'),
        remark,
        isConfidential: Boolean(req.body?.isConfidential ?? true),
      },
    });
    res.status(201).json(created);
  }
);

guideRouter.get('/guide/internships', async (req: AuthedRequest, res: Response): Promise<void> => {
  const user = req.user!;
  const isAdmin = user.role.startsWith('ADMIN');
  const internships = await prisma.internship.findMany({
    where: isAdmin ? {} : { studentProfile: { assignedGuideId: user.id } },
    include: { studentProfile: { include: { user: { select: { name: true, email: true } } } } },
    orderBy: { id: 'desc' },
  });
  res.json(internships);
});

guideRouter.post(
  '/internships/:id/review',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const data = validateBody(InternshipReviewSchema, req.body, res);
    if (!data) return;

    const user = req.user!;
    const isAdmin = user.role.startsWith('ADMIN');
    const internship = await prisma.internship.findFirst({
      where: {
        id: Number(req.params.id),
        ...(isAdmin ? {} : { studentProfile: { assignedGuideId: user.id } }),
      },
    });
    if (!internship) {
      res.status(404).json({ message: 'Internship not found.' });
      return;
    }

    const nextStatus =
      data.decision === 'APPROVED'
        ? isAdmin
          ? 'APPROVED'
          : 'PENDING_CDC_APPROVAL'
        : data.decision === 'REJECTED'
          ? 'REJECTED'
          : 'CHANGES_REQUESTED';

    const steps = Array.isArray(internship.steps) ? [...(internship.steps as any[])] : [];
    steps.push({
      stepName: isAdmin ? 'CDC Approval' : 'Guide Review',
      decision: data.decision,
      responsibleUserName: user.name,
      remarks: data.remarks || '',
      decisionDate: new Date().toISOString(),
    });

    const updated = await prisma.internship.update({
      where: { id: internship.id },
      data: { status: nextStatus, steps },
    });
    await logAudit(
      user.id,
      user.name,
      'INTERNSHIP_REVIEWED',
      'Internship',
      String(internship.id),
      nextStatus
    );
    res.json(updated);
  }
);

guideRouter.patch(
  '/documents/:id/verification',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const user = req.user!;
    const isAdmin = user.role.startsWith('ADMIN');
    const doc = await prisma.studentDocument.findFirst({
      where: {
        id: Number(req.params.id),
        ...(isAdmin ? {} : { studentProfile: { assignedGuideId: user.id } }),
      },
    });
    if (!doc) {
      res.status(404).json({ message: 'Document not found for your mentees.' });
      return;
    }

    const status = req.body?.status === 'REJECTED' ? 'REJECTED' : 'VERIFIED';
    const updated = await prisma.studentDocument.update({
      where: { id: doc.id },
      data: {
        verificationStatus: status,
        verifiedBy: user.name,
        rejectionReason: req.body?.reason ? String(req.body.reason) : null,
      },
    });
    res.json(updated);
  }
);

guideRouter.get('/guide/notices', async (req: AuthedRequest, res: Response): Promise<void> => {
  const user = req.user!;
  const assignedCount = await prisma.studentProfile.count({ where: { assignedGuideId: user.id } });
  const list = await prisma.notice.findMany({
    where: { publisherName: user.name },
    orderBy: { id: 'desc' },
  });
  res.json(
    list.map((n) => ({
      ...n,
      readCount: Array.isArray(n.readByStudentIds) ? n.readByStudentIds.length : 0,
      targetCount: n.targetStudentProfileId ? 1 : assignedCount,
    }))
  );
});

guideRouter.post('/guide/notices', async (req: AuthedRequest, res: Response): Promise<void> => {
  const data = validateBody(NoticeSchema, req.body, res);
  if (!data) return;

  const user = req.user!;
  const isAdmin = user.role.startsWith('ADMIN');
  if (data.targetStudentProfileId && !isAdmin) {
    const owned = await prisma.studentProfile.findFirst({
      where: { id: data.targetStudentProfileId, assignedGuideId: user.id },
    });
    if (!owned) {
      res.status(404).json({ message: 'Selected student not assigned to you.' });
      return;
    }
  }

  const notice = await prisma.notice.create({
    data: {
      title: data.title,
      content: data.content,
      publisherName: user.name,
      publisherRole: 'Faculty Guide',
      category: 'Guide Instructions',
      priority: data.priority,
      targetPortal: 'student',
      targetStudentProfileId: data.targetStudentProfileId ?? null,
      targetGuideUserId: !data.targetStudentProfileId && !isAdmin ? user.id : null,
      readByStudentIds: [],
    },
  });
  res.status(201).json(notice);
});

guideRouter.get('/guide/chat/threads', async (req: AuthedRequest, res: Response): Promise<void> => {
  const user = req.user!;
  const isAdmin = user.role.startsWith('ADMIN');
  const mentees = await prisma.studentProfile.findMany({
    where: isAdmin ? {} : { assignedGuideId: user.id },
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { regNumber: 'asc' },
  });

  const threads = await Promise.all(
    mentees.map(async (m) => {
      const guideId = m.assignedGuideId || user.id;
      const last = await prisma.mentorMessage.findFirst({
        where: { studentProfileId: m.id, guideUserId: guideId },
        orderBy: { id: 'desc' },
      });
      const unreadCount = await prisma.mentorMessage.count({
        where: {
          studentProfileId: m.id,
          guideUserId: guideId,
          senderRole: 'STUDENT',
          readAt: null,
        },
      });
      return {
        studentProfileId: m.id,
        regNumber: m.regNumber,
        name: m.user.name,
        email: m.user.email,
        branch: m.branch,
        unreadCount,
        lastMessage: last?.message || null,
        lastSenderRole: last?.senderRole || null,
        lastMessageAt: last?.createdAt?.toISOString() || null,
      };
    })
  );
  res.json(threads);
});

guideRouter.post(
  '/guide/chat/broadcast',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const data = validateBody(BroadcastChatSchema, req.body, res);
    if (!data) return;

    const user = req.user!;
    const isAdmin = user.role.startsWith('ADMIN');
    const profiles = await prisma.studentProfile.findMany({
      where: {
        ...(isAdmin ? {} : { assignedGuideId: user.id }),
        ...(data.studentProfileIds?.length ? { id: { in: data.studentProfileIds } } : {}),
      },
    });
    if (profiles.length === 0) {
      res.status(422).json({ message: 'No assigned students matched.' });
      return;
    }

    await prisma.$transaction(
      profiles.map((p) =>
        prisma.mentorMessage.create({
          data: {
            studentProfileId: p.id,
            guideUserId: p.assignedGuideId || user.id,
            senderUserId: user.id,
            senderRole: 'GUIDE',
            senderName: user.name,
            message: data.message,
          },
        })
      )
    );
    res
      .status(201)
      .json({ sentCount: profiles.length, studentProfileIds: profiles.map((p) => p.id) });
  }
);

guideRouter.get(
  '/guide/students/:id/chat',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const user = req.user!;
    const isAdmin = user.role.startsWith('ADMIN');
    const student = await prisma.studentProfile.findFirst({
      where: { id: Number(req.params.id), ...(isAdmin ? {} : { assignedGuideId: user.id }) },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    if (!student) {
      res.status(404).json({ message: 'Student not found.' });
      return;
    }

    const guideId = student.assignedGuideId || user.id;
    await prisma.mentorMessage.updateMany({
      where: {
        studentProfileId: student.id,
        guideUserId: guideId,
        senderRole: 'STUDENT',
        readAt: null,
      },
      data: { readAt: new Date() },
    });
    const messages = await prisma.mentorMessage.findMany({
      where: { studentProfileId: student.id, guideUserId: guideId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    res.json({ student, messages });
  }
);

guideRouter.post(
  '/guide/students/:id/chat',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const data = validateBody(ChatMessageSchema, req.body, res);
    if (!data) return;

    const user = req.user!;
    const isAdmin = user.role.startsWith('ADMIN');
    const student = await prisma.studentProfile.findFirst({
      where: { id: Number(req.params.id), ...(isAdmin ? {} : { assignedGuideId: user.id }) },
    });
    if (!student) {
      res.status(404).json({ message: 'Student not found.' });
      return;
    }

    const msg = await prisma.mentorMessage.create({
      data: {
        studentProfileId: student.id,
        guideUserId: student.assignedGuideId || user.id,
        senderUserId: user.id,
        senderRole: 'GUIDE',
        senderName: user.name,
        message: data.message,
      },
    });
    res.status(201).json(msg);
  }
);
