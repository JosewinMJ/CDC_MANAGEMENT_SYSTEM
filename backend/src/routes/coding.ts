import { Router, type Response } from 'express';
import {
  CodingVerifySchema,
  PostCodingQuestionSchema,
  TrackerLaunchSchema,
} from '@cdc/shared-types';
import { prisma } from '../lib/prisma.js';
import { logAudit, validateBody } from '../lib/audit.js';
import {
  fetchQuestionMeta,
  fetchStudentFromLeetCode,
  getTrackerSettings,
  launchProgram,
  parseUsername,
  programTopicNames,
  runTrackerPass,
  slugFromLink,
  syncSingleProfile,
} from '../lib/dsaTracker.js';
import { requireAuth, requireRole, type AuthedRequest } from '../middleware/auth.js';

export const codingRouter = Router();
codingRouter.use(requireAuth);

async function buildCodingPayload(userId: number) {
  const settings = await getTrackerSettings();
  const profile = await prisma.studentProfile.findUnique({
    where: { userId },
    include: { user: true, codingTracker: true },
  });
  if (!profile) return null;

  const solves = await prisma.studentCodingSolve.findMany({
    where: { studentProfileId: profile.id },
    orderBy: { solvedAt: 'desc' },
  });
  const questions = await prisma.codingQuestion.findMany({
    where: { isActive: true },
    include: { _count: { select: { solves: true } } },
    orderBy: { postedDate: 'desc' },
  });
  const totalStudents = Math.max(1, await prisma.studentProfile.count());

  const solvedMap = new Map<number, (typeof solves)[number]>();
  for (const s of solves) {
    if (s.codingQuestionId) solvedMap.set(s.codingQuestionId, s);
  }

  const topicStats = programTopicNames().map((topicName) => {
    const lower = topicName.toLowerCase();
    const matches = solves.filter(
      (s) =>
        Array.isArray(s.topics) && (s.topics as string[]).some((t) => t.toLowerCase() === lower)
    );
    return {
      topicName,
      easy: matches.filter((m) => m.difficulty === 'Easy').length,
      medium: matches.filter((m) => m.difficulty === 'Medium').length,
      hard: matches.filter((m) => m.difficulty === 'Hard').length,
      total: matches.length,
      targetCount: 10,
      isStrong: matches.length >= 2,
    };
  });

  const easy = solves.filter((s) => s.difficulty === 'Easy').length;
  const medium = solves.filter((s) => s.difficulty === 'Medium').length;
  const hard = solves.filter((s) => s.difficulty === 'Hard').length;

  const reports = await prisma.codingWeeklyReport.findMany({
    where: { studentProfileId: profile.id },
    orderBy: { weekEnding: 'desc' },
  });

  return {
    username: profile.leetcodeUsername || '',
    fullName: profile.user.name,
    regNumber: profile.regNumber,
    classSection: `${profile.branch} · Batch ${profile.graduationYear}`,
    trackingStatus:
      profile.codingTracker?.trackingStatus ||
      (profile.leetcodeUsername ? 'OK' : 'NO_USERNAME_GIVEN'),
    programStartDate: settings.startDate,
    totalSolved: solves.length,
    easySolved: easy,
    mediumSolved: medium,
    hardSolved: hard,
    solvedThisWeek: profile.codingTracker?.solvedThisWeek ?? solves.length,
    weeklyTarget: settings.weeklyTarget,
    topicStats,
    solvedProblems: solves.map((s) => ({
      id: String(s.id),
      title: s.title,
      leetcodeUrl: s.leetcodeUrl || 'https://leetcode.com/problemset/',
      difficulty: s.difficulty,
      topics: s.topics,
      solvedAt: s.solvedAt.toISOString(),
    })),
    postedQuestions: questions.map((q) => {
      const s = solvedMap.get(q.id);
      return {
        id: String(q.id),
        title: q.title,
        leetcodeUrl: q.leetcodeUrl,
        difficulty: q.difficulty,
        postedDate: q.postedDate,
        dueDate: q.dueDate,
        isSolved: Boolean(s),
        solvedAt: s?.solvedAt.toISOString() ?? null,
        solvedByCount: q._count.solves,
        totalStudents,
      };
    }),
    weeklyReports: reports,
  };
}

codingRouter.get(
  '/coding-challenge/profile',
  requireRole('STUDENT', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const payload = await buildCodingPayload(req.user!.id);
    if (!payload) {
      res.status(404).json({ message: 'Student profile not found.' });
      return;
    }
    res.json(payload);
  }
);

codingRouter.post(
  '/coding-challenge/verify-username',
  requireRole('STUDENT', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const data = validateBody(CodingVerifySchema, req.body, res);
    if (!data) return;

    const cleaned = parseUsername(data.username);
    if (!cleaned) {
      res.json({
        status: 'NO_USERNAME_GIVEN',
        message: 'Please provide a valid LeetCode handle or URL.',
      });
      return;
    }

    const dup = await prisma.studentProfile.findFirst({
      where: {
        leetcodeUsername: { equals: cleaned, mode: 'insensitive' },
        userId: { not: req.user!.id },
      },
    });
    if (dup) {
      res.json({
        status: 'DUPLICATE_USERNAME',
        message: `This LeetCode handle is already linked to ${dup.regNumber}.`,
      });
      return;
    }

    const remote = await fetchStudentFromLeetCode(cleaned);
    if (remote.state === 'not_found') {
      res.json({ status: 'USERNAME_NOT_FOUND', message: 'LeetCode profile not found or private.' });
      return;
    }
    if (remote.state === 'ok') {
      const total = (remote.easy || 0) + (remote.medium || 0) + (remote.hard || 0);
      res.json({
        status: 'OK',
        username: cleaned,
        easy: remote.easy,
        medium: remote.medium,
        hard: remote.hard,
        total,
        message: `LeetCode verified live — Easy ${remote.easy} · Medium ${remote.medium} · Hard ${remote.hard} (Total ${total})`,
      });
      return;
    }

    res.json({
      status: 'OK',
      username: cleaned,
      message: `Handle '@${cleaned}' validated for CDC tracking.`,
    });
  }
);

codingRouter.post(
  '/coding-challenge/register-username',
  requireRole('STUDENT', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const data = validateBody(CodingVerifySchema, req.body, res);
    if (!data) return;

    const cleaned = parseUsername(data.username);
    if (!cleaned) {
      res.status(422).json({ message: 'Invalid LeetCode handle.' });
      return;
    }

    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    if (!profile) {
      res.status(404).json({ message: 'Profile not found.' });
      return;
    }

    await prisma.studentProfile.update({
      where: { id: profile.id },
      data: { leetcodeUsername: cleaned },
    });
    const syncRes = await syncSingleProfile(profile.id, 'manual');
    await logAudit(
      req.user!.id,
      req.user!.name,
      'LEETCODE_REGISTERED',
      'StudentProfile',
      String(profile.id),
      `@${cleaned}`
    );
    const payload = await buildCodingPayload(req.user!.id);
    res.json({ ...payload, syncedNewCount: syncRes.newSolves });
  }
);

codingRouter.post(
  '/coding-challenge/sync-leetcode',
  requireRole('STUDENT', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    if (!profile?.leetcodeUsername) {
      res.status(422).json({ message: 'Register your LeetCode handle first.' });
      return;
    }
    const syncRes = await syncSingleProfile(profile.id, 'manual');
    const payload = await buildCodingPayload(req.user!.id);
    res.json({ ...payload, syncedNewCount: syncRes.newSolves });
  }
);

codingRouter.post(
  '/coding-challenge/posted-questions/:id/toggle',
  requireRole('STUDENT', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const question = await prisma.codingQuestion.findUnique({
      where: { id: Number(req.params.id) },
    });
    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    if (!question || !profile) {
      res.status(404).json({ message: 'Question or student profile not found.' });
      return;
    }

    const existing = await prisma.studentCodingSolve.findFirst({
      where: { studentProfileId: profile.id, codingQuestionId: question.id },
    });
    let isSolved = false;
    if (existing) {
      await prisma.studentCodingSolve.delete({ where: { id: existing.id } });
    } else {
      await prisma.studentCodingSolve.create({
        data: {
          studentProfileId: profile.id,
          codingQuestionId: question.id,
          title: question.title,
          problemSlug: slugFromLink(question.leetcodeUrl) || null,
          leetcodeUrl: question.leetcodeUrl,
          difficulty: question.difficulty,
          topics: question.topics as any,
        },
      });
      isSolved = true;
    }

    res.json({ id: String(question.id), title: question.title, isSolved });
  }
);

codingRouter.get(
  '/coding-challenge/questions',
  requireRole('GUIDE', 'ADMIN'),
  async (_req: AuthedRequest, res: Response): Promise<void> => {
    const totalStudents = Math.max(1, await prisma.studentProfile.count());
    const questions = await prisma.codingQuestion.findMany({
      include: { _count: { select: { solves: true } } },
      orderBy: { postedDate: 'desc' },
    });
    res.json(
      questions.map((q) => ({
        id: String(q.id),
        title: q.title,
        leetcodeUrl: q.leetcodeUrl,
        difficulty: q.difficulty,
        topics: q.topics,
        postedDate: q.postedDate,
        dueDate: q.dueDate,
        solvedByCount: q._count.solves,
        totalStudents,
      }))
    );
  }
);

codingRouter.post(
  '/coding-challenge/questions',
  requireRole('GUIDE', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const data = validateBody(PostCodingQuestionSchema, req.body, res);
    if (!data) return;

    const slug = slugFromLink(data.leetcodeUrl);
    let title = (data.title || '').trim();
    let difficulty = data.difficulty;
    let topics = data.topics;

    if ((!title || !difficulty) && slug) {
      const meta = await fetchQuestionMeta(slug);
      if (meta) {
        title = title || meta.title;
        difficulty = difficulty || meta.difficulty;
        topics = topics?.length ? topics : meta.topics;
      }
    }

    const created = await prisma.codingQuestion.create({
      data: {
        title: title || slug || 'LeetCode Problem',
        leetcodeUrl: data.leetcodeUrl,
        difficulty: difficulty || 'Medium',
        topics: topics?.length ? topics : ['Arrays'],
        postedDate: new Date().toISOString().slice(0, 10),
        dueDate: data.dueDate,
        postedById: req.user!.id,
      },
    });
    res.status(201).json(created);
  }
);

codingRouter.get(
  '/coding-challenge/tracker',
  requireRole('GUIDE', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const user = req.user!;
    const isAdmin = user.role.startsWith('ADMIN');
    const settings = await getTrackerSettings();
    const postedTotal = await prisma.codingQuestion.count({ where: { isActive: true } });

    const profiles = await prisma.studentProfile.findMany({
      where: isAdmin ? {} : { assignedGuideId: user.id },
      include: { user: { select: { name: true, email: true } }, codingTracker: true },
    });
    const ids = profiles.map((p) => p.id);

    const hodView = await Promise.all(
      profiles.map(async (s) => {
        const postedDone = await prisma.studentCodingSolve.count({
          where: { studentProfileId: s.id, codingQuestionId: { not: null } },
        });
        const t = s.codingTracker;
        const status =
          t?.trackingStatus || (s.leetcodeUsername ? 'PENDING_CHECK' : 'NO_USERNAME_GIVEN');
        const total = t?.sinceStartTotal ?? 0;
        const thisWeek = t?.solvedThisWeek ?? 0;
        return {
          studentProfileId: s.id,
          regNumber: s.regNumber,
          name: s.user.name,
          email: s.user.email,
          section: `${s.branch} · ${s.graduationYear}`,
          leetcodeUsername: s.leetcodeUsername || '',
          status,
          statusDetail: t?.statusDetail,
          easy: t?.sinceStartEasy ?? 0,
          medium: t?.sinceStartMedium ?? 0,
          hard: t?.sinceStartHard ?? 0,
          total,
          thisWeek,
          belowTarget: status === 'OK' && thisWeek < settings.weeklyTarget,
          postedDone,
          postedTotal,
          lastSolvedOn: t?.lastSolvedOn,
          lastCheckedAt: t?.lastCheckedAt?.toISOString() ?? null,
        };
      })
    );

    hodView.sort((a, b) => b.total - a.total);

    const abnormalActivities = await prisma.codingAbnormalActivity.findMany({
      where: { studentProfileId: { in: ids } },
      include: { studentProfile: { include: { user: { select: { name: true } } } } },
      orderBy: { id: 'desc' },
      take: 100,
    });

    const weeklyReports = await prisma.codingWeeklyReport.findMany({
      where: { studentProfileId: { in: ids } },
      include: { studentProfile: { include: { user: { select: { name: true } } } } },
      orderBy: { weekEnding: 'desc' },
      take: 150,
    });

    const dailyLogs = await prisma.codingDailyLog.findMany({
      where: { studentProfileId: { in: ids } },
      include: { studentProfile: { include: { user: { select: { name: true } } } } },
      orderBy: { logDate: 'desc' },
      take: 120,
    });

    res.json({
      settings,
      hodView,
      abnormalActivities: abnormalActivities.map((a) => ({
        id: a.id,
        date: a.detectedDate,
        regNumber: a.studentProfile.regNumber,
        name: a.studentProfile.user.name,
        jumpCount: a.jumpCount,
        easyDelta: a.easyDelta,
        mediumDelta: a.mediumDelta,
        hardDelta: a.hardDelta,
        reviewerNote: a.reviewerNote || '',
      })),
      weeklyReports: weeklyReports.map((w) => ({
        id: w.id,
        weekEnding: w.weekEnding,
        weekNumber: w.weekNumber,
        regNumber: w.studentProfile.regNumber,
        name: w.studentProfile.user.name,
        easy: w.easy,
        medium: w.medium,
        hard: w.hard,
        solvedThisWeek: w.solvedThisWeek,
        totalSinceStart: w.totalSinceStart,
        targetMet: w.targetMet,
        flag: w.flag || '',
      })),
      dailyLogs: dailyLogs.map((d) => ({
        id: d.id,
        date: d.logDate,
        regNumber: d.studentProfile.regNumber,
        name: d.studentProfile.user.name,
        easy: d.easy,
        medium: d.medium,
        hard: d.hard,
        total: d.total,
      })),
    });
  }
);

codingRouter.post(
  '/coding-challenge/tracker/sync-pending',
  requireRole('GUIDE', 'ADMIN'),
  async (_req, res): Promise<void> => {
    res.json(await runTrackerPass('pending'));
  }
);

codingRouter.post(
  '/coding-challenge/tracker/sync-all',
  requireRole('GUIDE', 'ADMIN'),
  async (_req, res): Promise<void> => {
    res.json(await runTrackerPass('manual'));
  }
);

codingRouter.patch(
  '/coding-challenge/tracker/abnormal/:id',
  requireRole('GUIDE', 'ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const user = req.user!;
    const isAdmin = user.role.startsWith('ADMIN');
    const item = await prisma.codingAbnormalActivity.findFirst({
      where: {
        id: Number(req.params.id),
        ...(isAdmin ? {} : { studentProfile: { assignedGuideId: user.id } }),
      },
    });
    if (!item) {
      res.status(404).json({ message: 'Abnormal activity record not found.' });
      return;
    }
    const updated = await prisma.codingAbnormalActivity.update({
      where: { id: item.id },
      data: { reviewerNote: String(req.body?.note || '').trim() },
    });
    res.json({ id: updated.id, reviewerNote: updated.reviewerNote || '' });
  }
);

codingRouter.post(
  '/admin/coding-challenge/tracker/launch',
  requireRole('ADMIN'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const data = validateBody(TrackerLaunchSchema, req.body, res);
    if (!data) return;
    const summary = await launchProgram(data.startDate, data.weeklyTarget, data.abnormalJump);
    res.json(summary);
  }
);
