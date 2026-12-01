import { prisma } from './prisma.js';

export const TOPIC_MAP: Record<string, string[]> = {
  Arrays: ['Array', 'Matrix', 'Prefix Sum'],
  Strings: ['String', 'String Matching'],
  Hashing: ['Hash Table', 'Hash Function', 'Counting'],
  'Sorting & searching': [
    'Sorting',
    'Binary Search',
    'Counting Sort',
    'Bucket Sort',
    'Merge Sort',
    'Quickselect',
    'Radix Sort',
  ],
  'Two pointers & sliding window': ['Two Pointers', 'Sliding Window'],
  'Recursion & backtracking': ['Recursion', 'Backtracking'],
  'Linked lists': ['Linked List', 'Doubly-Linked List'],
  'Stacks & queues': ['Stack', 'Queue', 'Monotonic Stack', 'Monotonic Queue'],
  'Trees including BST': ['Tree', 'Binary Tree', 'Binary Search Tree'],
  'Heaps / priority queue': ['Heap (Priority Queue)'],
  Graphs: [
    'Graph',
    'Union Find',
    'Topological Sort',
    'Shortest Path',
    'Minimum Spanning Tree',
    'Strongly Connected Component',
    'Eulerian Circuit',
    'Biconnected Component',
  ],
  Greedy: ['Greedy'],
  'Dynamic programming': ['Dynamic Programming', 'Memoization'],
  'Bit manipulation': ['Bit Manipulation', 'Bitmask'],
  Tries: ['Trie'],
  'Segment / Fenwick trees': ['Segment Tree', 'Binary Indexed Tree'],
  'SQL / Database': ['Database'],
};

export const TOPIC_OTHER = 'Other';
const TREE_TAGS = ['Tree', 'Binary Tree', 'Binary Search Tree'];
const LC_URL = 'https://leetcode.com/graphql';

export function programTopicNames(): string[] {
  return [...Object.keys(TOPIC_MAP), TOPIC_OTHER];
}

export function programTopics(tags: string[]): string[] {
  const hasTree = tags.some((t) => TREE_TAGS.includes(t));
  const graphSearch =
    !hasTree && (tags.includes('Depth-First Search') || tags.includes('Breadth-First Search'));

  const out: string[] = [];
  for (const [topic, lcTags] of Object.entries(TOPIC_MAP)) {
    if (tags.some((t) => lcTags.includes(t)) || (topic === 'Graphs' && graphSearch)) {
      out.push(topic);
    }
  }
  return out.length > 0 ? out : [TOPIC_OTHER];
}

export function parseUsername(raw: string): string {
  const s = String(raw || '')
    .trim()
    .replace(/^@/, '');
  if (!s) return '';
  const m = s.match(/leetcode\.(?:com|cn)\/(.*)$/i);
  if (m) {
    const parts = m[1].split(/[/?#]/).filter(Boolean);
    if (parts[0] === 'u') return parts[1] || '';
    return parts[0] || '';
  }
  return s.split(/[/?#\s]/)[0] || '';
}

export function slugFromLink(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const m = s.match(/\/problems\/([a-z0-9-]+)/i);
  if (m) return m[1].toLowerCase();
  return /^[a-z0-9-]+$/i.test(s) ? s.toLowerCase() : '';
}

export interface RemoteFetchResult {
  state: 'ok' | 'not_found' | 'failed';
  detail?: string;
  easy?: number;
  medium?: number;
  hard?: number;
  recent?: Array<{
    title: string;
    slug: string;
    ts: number;
    difficulty?: string;
    topics?: string[];
    tags?: string[];
  }>;
}

export async function fetchStudentFromLeetCode(username: string): Promise<RemoteFetchResult> {
  if (!username) return { state: 'not_found', detail: 'Empty username' };
  const query =
    'query tracker($u: String!) { matchedUser(username: $u) { username submitStatsGlobal { acSubmissionNum { difficulty count } } } recentAcSubmissionList(username: $u, limit: 20) { id title titleSlug timestamp } }';

  try {
    const resp = await fetch(LC_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Referer: 'https://leetcode.com/',
        'User-Agent': 'Mozilla/5.0',
      },
      body: JSON.stringify({ query, variables: { u: username } }),
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) {
      return { state: 'failed', detail: `HTTP ${resp.status}` };
    }
    const body = (await resp.json()) as any;
    const matched = body?.data?.matchedUser;
    if (!matched) {
      return { state: 'not_found', detail: 'LeetCode profile not found or private' };
    }

    const counts: Record<string, number> = { Easy: 0, Medium: 0, Hard: 0 };
    for (const row of matched?.submitStatsGlobal?.acSubmissionNum || []) {
      if (row.difficulty in counts) {
        counts[row.difficulty] = Number(row.count) || 0;
      }
    }

    const recent = (body?.data?.recentAcSubmissionList || [])
      .map((s: any) => ({
        title: String(s.title || '').trim(),
        slug: String(s.titleSlug || '').trim(),
        ts: Number(s.timestamp) || 0,
      }))
      .filter((s: any) => s.slug !== '');

    return { state: 'ok', easy: counts.Easy, medium: counts.Medium, hard: counts.Hard, recent };
  } catch (err) {
    return { state: 'failed', detail: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function fetchQuestionMeta(slug: string): Promise<{
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  tags: string[];
  topics: string[];
} | null> {
  if (!slug) return null;
  const query =
    'query q($s: String!) { question(titleSlug: $s) { title difficulty topicTags { name } } }';
  try {
    const resp = await fetch(LC_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Referer: 'https://leetcode.com/',
        'User-Agent': 'Mozilla/5.0',
      },
      body: JSON.stringify({ query, variables: { s: slug } }),
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return null;
    const body = (await resp.json()) as any;
    const q = body?.data?.question;
    if (!q?.title) return null;
    const tags: string[] = (q.topicTags || []).map((t: any) => String(t.name)).filter(Boolean);
    const diff = ['Easy', 'Medium', 'Hard'].includes(q.difficulty) ? q.difficulty : 'Medium';
    return { title: String(q.title), difficulty: diff, tags, topics: programTopics(tags) };
  } catch {
    return null;
  }
}

export async function getTrackerSettings() {
  const existing = await prisma.codingTrackerSetting.findFirst();
  if (existing) return existing;
  return prisma.codingTrackerSetting.create({
    data: { startDate: '2026-11-19', weeklyTarget: 10, abnormalJump: 20 },
  });
}

function isoDateIst(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date);
}

export async function syncSingleProfile(
  profileId: number,
  mode: 'manual' | 'nightly' | 'pending' = 'manual',
  overrideFetch?: RemoteFetchResult
): Promise<{ newSolves: number; abnormal: boolean }> {
  const settings = await getTrackerSettings();
  const profile = await prisma.studentProfile.findUnique({
    where: { id: profileId },
    include: { codingTracker: true },
  });
  if (!profile) return { newSolves: 0, abnormal: false };

  const tracker =
    profile.codingTracker ||
    (await prisma.studentCodingTracker.create({
      data: {
        studentProfileId: profile.id,
        trackingStatus: profile.leetcodeUsername ? 'PENDING_CHECK' : 'NO_USERNAME_GIVEN',
      },
    }));

  const handle = (profile.leetcodeUsername || '').trim();
  if (!handle) {
    await prisma.studentCodingTracker.update({
      where: { id: tracker.id },
      data: { trackingStatus: 'NO_USERNAME_GIVEN', statusDetail: 'No LeetCode username linked' },
    });
    return { newSolves: 0, abnormal: false };
  }

  const r = overrideFetch ?? (await fetchStudentFromLeetCode(handle));
  const now = new Date();
  const today = isoDateIst(now);

  if (r.state === 'not_found') {
    await prisma.studentCodingTracker.update({
      where: { id: tracker.id },
      data: { trackingStatus: 'USERNAME_NOT_FOUND', statusDetail: r.detail, lastCheckedAt: now },
    });
    return { newSolves: 0, abnormal: false };
  }
  if (r.state !== 'ok') {
    await prisma.studentCodingTracker.update({
      where: { id: tracker.id },
      data: { trackingStatus: 'FETCH_FAILED', statusDetail: r.detail },
    });
    return { newSolves: 0, abnormal: false };
  }

  const prevTotal =
    tracker.curEasy !== null && tracker.curMedium !== null && tracker.curHard !== null
      ? tracker.curEasy + tracker.curMedium + tracker.curHard
      : null;
  const easy = r.easy ?? 0;
  const medium = r.medium ?? 0;
  const hard = r.hard ?? 0;
  const curTotal = easy + medium + hard;
  const beforeStart = today < settings.startDate;

  const baseEasy = beforeStart || tracker.baseEasy === null ? easy : tracker.baseEasy;
  const baseMedium = beforeStart || tracker.baseMedium === null ? medium : tracker.baseMedium;
  const baseHard = beforeStart || tracker.baseHard === null ? hard : tracker.baseHard;
  const wkEasy = beforeStart || tracker.wkEasy === null ? easy : tracker.wkEasy;
  const wkMedium = beforeStart || tracker.wkMedium === null ? medium : tracker.wkMedium;
  const wkHard = beforeStart || tracker.wkHard === null ? hard : tracker.wkHard;

  let abnormal = false;
  if (!beforeStart && prevTotal !== null && curTotal - prevTotal >= settings.abnormalJump) {
    await prisma.codingAbnormalActivity.create({
      data: {
        detectedDate: today,
        studentProfileId: profile.id,
        jumpCount: curTotal - prevTotal,
        easyDelta: easy - (tracker.curEasy ?? 0),
        mediumDelta: medium - (tracker.curMedium ?? 0),
        hardDelta: hard - (tracker.curHard ?? 0),
        previousCheckedAt: tracker.lastCheckedAt,
      },
    });
    abnormal = true;
  }

  const startEpoch = Math.floor(Date.parse(`${settings.startDate}T00:00:00+05:30`) / 1000);
  const postedQuestions = await prisma.codingQuestion.findMany({ where: { isActive: true } });
  const postedBySlug = new Map(
    postedQuestions
      .map((q) => [slugFromLink(q.leetcodeUrl), q] as const)
      .filter(([slug]) => slug !== '')
  );

  const existingSolves = await prisma.studentCodingSolve.findMany({
    where: { studentProfileId: profile.id },
    select: { problemSlug: true, title: true },
  });
  const seenSlugs = new Set(
    existingSolves.map((s) => (s.problemSlug || '').toLowerCase()).filter(Boolean)
  );
  const seenTitles = new Set(existingSolves.map((s) => s.title.toLowerCase()));

  let newSolves = 0;
  for (const item of [...(r.recent || [])].reverse()) {
    const slug = item.slug.toLowerCase();
    if (!slug || (item.ts > 0 && item.ts < startEpoch) || seenSlugs.has(slug)) continue;
    const postedQ = postedBySlug.get(slug);
    const title = postedQ?.title || item.title || slug.replace(/-/g, ' ');
    if (seenTitles.has(title.toLowerCase())) continue;

    await prisma.studentCodingSolve.create({
      data: {
        studentProfileId: profile.id,
        codingQuestionId: postedQ?.id ?? null,
        title,
        problemSlug: slug,
        leetcodeUrl: `https://leetcode.com/problems/${slug}/`,
        difficulty: postedQ?.difficulty || item.difficulty || 'Medium',
        topics: (postedQ?.topics as any) ?? item.topics ?? [TOPIC_OTHER],
        leetcodeTags: item.tags ?? [],
        solvedAt: item.ts > 0 ? new Date(item.ts * 1000) : now,
      },
    });
    seenSlugs.add(slug);
    seenTitles.add(title.toLowerCase());
    newSolves++;
  }

  const postedDone = await prisma.studentCodingSolve.count({
    where: { studentProfileId: profile.id, codingQuestionId: { not: null } },
  });

  const sinceEasy = Math.max(0, easy - baseEasy);
  const sinceMedium = Math.max(0, medium - baseMedium);
  const sinceHard = Math.max(0, hard - baseHard);
  const sinceTotal = sinceEasy + sinceMedium + sinceHard;
  const solvedThisWeek = Math.max(0, curTotal - (wkEasy + wkMedium + wkHard));

  await prisma.studentCodingTracker.update({
    where: { id: tracker.id },
    data: {
      trackingStatus: 'OK',
      statusDetail: null,
      curEasy: easy,
      curMedium: medium,
      curHard: hard,
      baseEasy,
      baseMedium,
      baseHard,
      wkEasy,
      wkMedium,
      wkHard,
      sinceStartEasy: sinceEasy,
      sinceStartMedium: sinceMedium,
      sinceStartHard: sinceHard,
      sinceStartTotal: sinceTotal,
      solvedThisWeek,
      postedDone,
      lastSolvedOn:
        !beforeStart && prevTotal !== null && curTotal > prevTotal ? today : tracker.lastSolvedOn,
      lastCheckedAt: now,
    },
  });

  if (mode === 'nightly' && !beforeStart) {
    await prisma.codingDailyLog.upsert({
      where: { logDate_studentProfileId: { logDate: today, studentProfileId: profile.id } },
      update: { easy, medium, hard, total: curTotal },
      create: { logDate: today, studentProfileId: profile.id, easy, medium, hard, total: curTotal },
    });
  }

  return { newSolves, abnormal };
}

export async function runTrackerPass(mode: 'manual' | 'pending' | 'nightly' = 'manual') {
  const settings = await getTrackerSettings();
  const profiles = await prisma.studentProfile.findMany({
    include: { codingTracker: true },
    orderBy: { id: 'asc' },
  });

  let checked = 0;
  let ok = 0;
  let failed = 0;
  let newSolves = 0;
  let abnormalCount = 0;

  for (const p of profiles) {
    if (mode === 'pending' && p.codingTracker?.trackingStatus === 'OK') continue;
    const res = await syncSingleProfile(p.id, mode);
    checked++;
    const fresh = await prisma.studentCodingTracker.findUnique({
      where: { studentProfileId: p.id },
    });
    if (fresh?.trackingStatus === 'OK') ok++;
    else failed++;
    newSolves += res.newSolves;
    if (res.abnormal) abnormalCount++;
  }

  await prisma.codingTrackerSetting.update({
    where: { id: settings.id },
    data: { lastCompletedAt: new Date(), lastMode: mode },
  });

  return { mode, checked, ok, failed, newSolves, abnormalCount };
}

export async function launchProgram(
  startDate: string,
  weeklyTarget?: number,
  abnormalJump?: number
) {
  const settings = await getTrackerSettings();
  await prisma.$transaction(async (tx) => {
    await tx.codingTrackerSetting.update({
      where: { id: settings.id },
      data: {
        startDate,
        weeklyTarget: weeklyTarget ?? settings.weeklyTarget,
        abnormalJump: abnormalJump ?? settings.abnormalJump,
      },
    });
    await tx.codingDailyLog.deleteMany();
    await tx.codingWeeklyReport.deleteMany();
    await tx.codingAbnormalActivity.deleteMany();
    await tx.studentCodingSolve.deleteMany();
    await tx.studentCodingTracker.updateMany({
      data: {
        baseEasy: null,
        baseMedium: null,
        baseHard: null,
        wkEasy: null,
        wkMedium: null,
        wkHard: null,
        sinceStartEasy: 0,
        sinceStartMedium: 0,
        sinceStartHard: 0,
        sinceStartTotal: 0,
        solvedThisWeek: 0,
        postedDone: 0,
        lastSolvedOn: null,
        trackingStatus: 'PENDING_CHECK',
      },
    });
  });

  return runTrackerPass('manual');
}
