import { Router, type Response } from 'express';
import multer from 'multer';
import {
  ChatMessageSchema,
  CorrectionRequestSchema,
  evaluateStudentEligibility,
  InternshipSubmitSchema,
  UpdateSkillsSchema,
  UpdateStudentPersonalSchema,
} from '@cdc/shared-types';
import { prisma } from '../lib/prisma.js';
import { logAudit, validateBody } from '../lib/audit.js';
import { buildStudentDossierPdf } from '../lib/pdf.js';
import {
  deletePrivateCertificate,
  downloadPrivateCertificate,
  uploadPrivateCertificate,
} from '../lib/storage.js';
import { requireAuth, requireRole, type AuthedRequest } from '../middleware/auth.js';

export const studentRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

studentRouter.use(requireAuth);

// Shared read endpoints across portals
studentRouter.get('/companies', async (_req: AuthedRequest, res: Response): Promise<void> => {
  const companies = await prisma.company.findMany({
    include: { roles: true },
    orderBy: { applicationDeadline: 'asc' },
  });
  res.json(companies);
});

studentRouter.get('/companies/:id', async (req: AuthedRequest, res: Response): Promise<void> => {
  const company = await prisma.company.findUnique({
    where: { id: Number(req.params.id) },
    include: { roles: true },
  });
  if (!company) {
    res.status(404).json({ message: 'Company not found.' });
    return;
  }
  res.json(company);
});

studentRouter.get('/notices', async (req: AuthedRequest, res: Response): Promise<void> => {
  const user = req.user!;
  const scope =
    user.role === 'STUDENT'
      ? ['all', 'student']
      : user.role === 'GUIDE'
        ? ['all', 'guide']
        : ['all', 'student', 'guide'];

  const list = await prisma.notice.findMany({
    where: { targetPortal: { in: scope } },
    orderBy: { id: 'desc' },
  });

  if (user.role === 'STUDENT') {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: user.id } });
    if (profile) {
      const filtered = list.filter((n) => {
        if (n.targetStudentProfileId && n.targetStudentProfileId !== profile.id) return false;
        if (n.targetGuideUserId && n.targetGuideUserId !== profile.assignedGuideId) return false;
        const branches = (n.targetBranches as string[] | null) || [];
        return (
          branches.length === 0 || branches.includes('ALL') || branches.includes(profile.branch)
        );
      });
      res.json(filtered);
      return;
    }
  }

  res.json(list);
});

studentRouter.post(
  '/notices/:id/read',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const notice = await prisma.notice.findUnique({ where: { id: Number(req.params.id) } });
    if (!notice) {
      res.status(404).json({ message: 'Notice not found.' });
      return;
    }
    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    const key = String(profile?.id ?? req.user!.id);
    const readers = Array.isArray(notice.readByStudentIds)
      ? [...(notice.readByStudentIds as string[])]
      : [];
    if (!readers.includes(key)) {
      readers.push(key);
      const updated = await prisma.notice.update({
        where: { id: notice.id },
        data: { readByStudentIds: readers },
      });
      res.json(updated);
      return;
    }
    res.json(notice);
  }
);

studentRouter.get('/calendar/events', async (_req: AuthedRequest, res: Response): Promise<void> => {
  const events = await prisma.calendarEvent.findMany({ orderBy: { date: 'asc' } });
  res.json(events);
});

studentRouter.get(
  '/documents/:id/file',
  requireRole('STUDENT', 'GUIDE', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const doc = await prisma.studentDocument.findUnique({
      where: { id: Number(req.params.id) },
      include: { studentProfile: true },
    });
    if (!doc) {
      res.status(404).json({ message: 'Document not found.' });
      return;
    }
    const user = req.user!;
    if (user.role === 'STUDENT' && doc.studentProfile.userId !== user.id) {
      res.status(403).json({ message: 'Cannot access another student certificate.' });
      return;
    }
    if (user.role === 'GUIDE' && doc.studentProfile.assignedGuideId !== user.id) {
      res.status(403).json({ message: 'Not assigned to this student.' });
      return;
    }

    try {
      const { buffer } = await downloadPrivateCertificate(doc.storagePath, doc.storageBucket);
      res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${doc.name}"`);
      res.send(buffer);
    } catch {
      res.status(404).json({ message: 'Certificate file unavailable.' });
    }
  }
);

// Student-scoped endpoints
studentRouter.use('/students/me', requireRole('STUDENT', 'ADMIN'));

studentRouter.get('/students/me', async (req: AuthedRequest, res: Response): Promise<void> => {
  const profile = await prisma.studentProfile.findUnique({
    where: { userId: req.user!.id },
    include: {
      user: true,
      assignedGuide: true,
      documents: true,
      corrections: { orderBy: { id: 'desc' } },
      mentoringRemarks: { where: { isConfidential: false }, orderBy: { id: 'desc' } },
    },
  });
  if (!profile) {
    res.status(404).json({ message: 'Student profile not found.' });
    return;
  }
  res.json({
    id: profile.id,
    regNumber: profile.regNumber,
    fullName: profile.user.name,
    email: profile.user.email,
    phone: profile.user.phone || '',
    dob: profile.dob || '',
    gender: profile.gender || '',
    address: profile.address || '',
    avatarUrl: profile.user.avatarUrl || '',
    academicYear: profile.academicYear,
    assignedGuideName: profile.assignedGuide?.name || '',
    assignedGuideEmail: profile.assignedGuide?.email || '',
    academicRecord: {
      degree: profile.degree,
      programme: profile.programme || '',
      branch: profile.branch,
      graduationYear: profile.graduationYear,
      semester: profile.semester,
      tenthMarks: profile.tenthPercentage || 0,
      twelfthMarks: profile.twelfthPercentage || 0,
      currentCgpa: profile.currentCgpa,
      activeBacklogs: profile.activeBacklogs,
      historicalBacklogs: profile.historicalBacklogs,
      semesterResults: profile.semesterResults,
      verificationStatus: profile.verificationStatus,
    },
    skills: profile.skills,
    parentContact: profile.parentContact,
    leetcodeUsername: profile.leetcodeUsername,
    codingStats: profile.codingStats,
    documents: profile.documents.map((d) => ({
      id: d.id,
      name: d.name,
      category: d.category,
      fileSize: d.fileSize,
      verificationStatus: d.verificationStatus,
      verifiedBy: d.verifiedBy,
      fileUrl: `/api/v1/documents/${d.id}/file`,
    })),
    mentoringRequests: profile.mentoringRemarks,
  });
});

studentRouter.get(
  '/students/me/report/pdf',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const profile = await prisma.studentProfile.findUnique({
      where: { userId: req.user!.id },
      include: { user: true },
    });
    if (!profile) {
      res.status(404).json({ message: 'Student profile not found.' });
      return;
    }

    const pdfBuffer = await buildStudentDossierPdf({
      name: profile.user.name,
      regNumber: profile.regNumber,
      email: profile.user.email,
      branch: profile.branch,
      degree: profile.degree,
      graduationYear: profile.graduationYear,
      currentCgpa: profile.currentCgpa,
      tenthPercentage: profile.tenthPercentage,
      twelfthPercentage: profile.twelfthPercentage,
      activeBacklogs: profile.activeBacklogs,
      verificationStatus: profile.verificationStatus,
      placementStatus: profile.placementStatus,
      leetcodeUsername: profile.leetcodeUsername,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="CDC_Profile_${profile.regNumber}.pdf"`
    );
    res.send(pdfBuffer);
  }
);

studentRouter.patch(
  '/students/me/personal',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const data = validateBody(UpdateStudentPersonalSchema, req.body, res);
    if (!data) return;

    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    if (!profile) {
      res.status(404).json({ message: 'Student profile not found.' });
      return;
    }

    if (data.phone !== undefined) {
      await prisma.user.update({ where: { id: req.user!.id }, data: { phone: data.phone } });
    }
    const updated = await prisma.studentProfile.update({
      where: { id: profile.id },
      data: {
        ...(data.address !== undefined ? { address: data.address } : {}),
        ...(data.dob !== undefined ? { dob: data.dob } : {}),
        ...(data.gender !== undefined ? { gender: data.gender } : {}),
      },
    });
    await logAudit(
      req.user!.id,
      req.user!.name,
      'UPDATED_PERSONAL_INFO',
      'StudentProfile',
      String(profile.id)
    );
    res.json(updated);
  }
);

studentRouter.patch(
  '/students/me/skills',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const data = validateBody(UpdateSkillsSchema, req.body, res);
    if (!data) return;

    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    if (!profile) {
      res.status(404).json({ message: 'Student profile not found.' });
      return;
    }

    const updated = await prisma.studentProfile.update({
      where: { id: profile.id },
      data: { skills: data as any },
    });
    res.json(updated.skills);
  }
);

studentRouter.post(
  '/students/me/academic-correction',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const data = validateBody(CorrectionRequestSchema, req.body, res);
    if (!data) return;

    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    if (!profile) {
      res.status(404).json({ message: 'Student profile not found.' });
      return;
    }

    const created = await prisma.academicCorrection.create({
      data: {
        studentProfileId: profile.id,
        field: data.field,
        currentValue: data.currentValue,
        requestedValue: data.requestedValue,
        reason: data.reason,
      },
    });
    res.status(201).json(created);
  }
);

studentRouter.get(
  '/students/me/academic-correction',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    if (!profile) {
      res.status(404).json({ message: 'Student profile not found.' });
      return;
    }
    const list = await prisma.academicCorrection.findMany({
      where: { studentProfileId: profile.id },
      orderBy: { id: 'desc' },
    });
    res.json(list);
  }
);

studentRouter.post(
  '/students/me/documents',
  upload.single('file'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    if (!profile) {
      res.status(404).json({ message: 'Student profile not found.' });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ message: 'Certificate/document file is required.' });
      return;
    }

    const category = String(req.body?.category || 'Resume');
    const cleanName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const keyPath = `students/${profile.regNumber}/${Date.now()}_${cleanName}`;
    const stored = await uploadPrivateCertificate(keyPath, file.buffer, file.mimetype);

    const doc = await prisma.studentDocument.create({
      data: {
        studentProfileId: profile.id,
        name: file.originalname,
        category,
        storagePath: stored.storagePath,
        storageBucket: stored.storageBucket,
        mimeType: file.mimetype,
        fileSize: `${Math.max(1, Math.round(file.size / 1024))} KB`,
        verificationStatus: 'PENDING_VERIFICATION',
      },
    });
    await logAudit(
      req.user!.id,
      req.user!.name,
      'UPLOADED_DOCUMENT',
      'StudentDocument',
      String(doc.id),
      doc.name
    );
    res.status(201).json({ ...doc, fileUrl: `/api/v1/documents/${doc.id}/file` });
  }
);

studentRouter.delete(
  '/students/me/documents/:id',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    const doc = await prisma.studentDocument.findFirst({
      where: { id: Number(req.params.id), studentProfileId: profile?.id },
    });
    if (!doc) {
      res.status(404).json({ message: 'Document not found.' });
      return;
    }
    await deletePrivateCertificate(doc.storagePath, doc.storageBucket);
    await prisma.studentDocument.delete({ where: { id: doc.id } });
    res.json({ ok: true });
  }
);

studentRouter.post(
  '/eligibility/evaluate',
  requireRole('STUDENT', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const roleId = Number(req.body?.roleId);
    const role = await prisma.jobRole.findUnique({ where: { id: roleId } });
    const profile = await prisma.studentProfile.findUnique({
      where: { userId: req.user!.id },
      include: { _count: { select: { codingSolves: true } } },
    });
    if (!role || !profile) {
      res.status(404).json({ message: 'Job role or student profile not found.' });
      return;
    }

    const evaluation = evaluateStudentEligibility(
      {
        branch: profile.branch,
        degree: profile.degree,
        graduationYear: profile.graduationYear,
        currentCgpa: profile.currentCgpa,
        tenthPercentage: profile.tenthPercentage ?? 0,
        twelfthPercentage: profile.twelfthPercentage ?? 0,
        activeBacklogs: profile.activeBacklogs,
        historicalBacklogs: profile.historicalBacklogs,
        verificationStatus: profile.verificationStatus as any,
        codingSolvedTotal: profile._count.codingSolves,
      },
      {
        minCgpa: role.minCgpa,
        minTenthMarks: role.minTenth,
        minTwelfthMarks: role.minTwelfth,
        maxActiveBacklogs: role.maxActiveBacklogs,
        maxHistoricalBacklogs: 0,
        allowedBranches: (role.allowedBranches as string[]) || ['ALL'],
        allowedDegrees: ['B.Tech', 'M.Tech'],
        allowedGraduationYears: [profile.graduationYear],
        minCodingProblemsSolved: role.minCodingSolved,
      }
    );
    res.json(evaluation);
  }
);

studentRouter.get(
  '/applications/my-applications',
  requireRole('STUDENT', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    if (!profile) {
      res.status(404).json({ message: 'Student profile not found.' });
      return;
    }
    const apps = await prisma.application.findMany({
      where: { studentProfileId: profile.id },
      include: { company: true, jobRole: true },
      orderBy: { appliedAt: 'desc' },
    });
    res.json(apps);
  }
);

studentRouter.post(
  '/applications',
  requireRole('STUDENT', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    const role = await prisma.jobRole.findUnique({ where: { id: Number(req.body?.roleId) } });
    if (!profile || !role) {
      res.status(404).json({ message: 'Role or profile not found.' });
      return;
    }
    const existing = await prisma.application.findFirst({
      where: { studentProfileId: profile.id, jobRoleId: role.id },
    });
    if (existing) {
      res.status(409).json({ message: 'Already applied to this role.' });
      return;
    }
    const app = await prisma.application.create({
      data: {
        studentProfileId: profile.id,
        companyId: role.companyId,
        jobRoleId: role.id,
        status: 'APPLIED',
        nextStage: 'Online Assessment / Shortlist',
      },
    });
    res.status(201).json(app);
  }
);

studentRouter.get(
  '/internships/my-internships',
  requireRole('STUDENT', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    if (!profile) {
      res.status(404).json({ message: 'Profile not found.' });
      return;
    }
    const list = await prisma.internship.findMany({
      where: { studentProfileId: profile.id },
      orderBy: { id: 'desc' },
    });
    res.json(list);
  }
);

studentRouter.post(
  '/internships/register',
  requireRole('STUDENT', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const data = validateBody(InternshipSubmitSchema, req.body, res);
    if (!data) return;

    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    if (!profile) {
      res.status(404).json({ message: 'Profile not found.' });
      return;
    }
    const created = await prisma.internship.create({
      data: {
        ...data,
        studentProfileId: profile.id,
        facultyGuideId: profile.assignedGuideId,
        status: 'PENDING_GUIDE_REVIEW',
        steps: [
          {
            stepNumber: 1,
            stepName: 'Student Submission',
            assignedRole: 'STUDENT',
            decision: 'SUBMITTED',
          },
          {
            stepNumber: 2,
            stepName: 'Faculty Guide Review',
            assignedRole: 'GUIDE',
            decision: 'PENDING',
          },
          {
            stepNumber: 3,
            stepName: 'CDC Coordinator Approval',
            assignedRole: 'ADMIN',
            decision: 'PENDING',
          },
        ],
      },
    });
    res.status(201).json(created);
  }
);

studentRouter.post(
  '/internships/:id/completion',
  requireRole('STUDENT', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    const internship = await prisma.internship.findFirst({
      where: { id: Number(req.params.id), studentProfileId: profile?.id },
    });
    if (!internship) {
      res.status(404).json({ message: 'Internship not found.' });
      return;
    }
    const updated = await prisma.internship.update({
      where: { id: internship.id },
      data: {
        status: 'COMPLETED',
        completionDocName: String(req.body?.completionDocName || 'Completion_Certificate.pdf'),
      },
    });
    res.json(updated);
  }
);

studentRouter.get(
  '/interviews',
  requireRole('STUDENT', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    const rows = await prisma.interview.findMany({
      where: { studentProfileId: profile?.id ?? -1 },
      orderBy: { scheduledDate: 'asc' },
    });
    res.json(rows);
  }
);

studentRouter.get(
  '/parent-alerts',
  requireRole('STUDENT', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    const rows = await prisma.parentAlert.findMany({
      where: { studentProfileId: profile?.id ?? -1 },
      orderBy: { id: 'desc' },
    });
    res.json(rows);
  }
);

studentRouter.get(
  '/chat/messages',
  requireRole('STUDENT', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const profile = await prisma.studentProfile.findUnique({
      where: { userId: req.user!.id },
      include: {
        assignedGuide: { select: { id: true, name: true, email: true, department: true } },
      },
    });
    if (!profile || !profile.assignedGuideId) {
      res.json({ guide: null, messages: [] });
      return;
    }

    await prisma.mentorMessage.updateMany({
      where: {
        studentProfileId: profile.id,
        guideUserId: profile.assignedGuideId,
        senderRole: 'GUIDE',
        readAt: null,
      },
      data: { readAt: new Date() },
    });

    const messages = await prisma.mentorMessage.findMany({
      where: { studentProfileId: profile.id, guideUserId: profile.assignedGuideId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    res.json({ guide: profile.assignedGuide, messages });
  }
);

studentRouter.post(
  '/chat/messages',
  requireRole('STUDENT', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const data = validateBody(ChatMessageSchema, req.body, res);
    if (!data) return;

    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    if (!profile?.assignedGuideId) {
      res.status(422).json({ message: 'No faculty guide assigned.' });
      return;
    }

    const msg = await prisma.mentorMessage.create({
      data: {
        studentProfileId: profile.id,
        guideUserId: profile.assignedGuideId,
        senderUserId: req.user!.id,
        senderRole: 'STUDENT',
        senderName: req.user!.name,
        message: data.message,
      },
    });
    res.status(201).json(msg);
  }
);
