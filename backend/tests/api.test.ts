import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { buildExecutiveReportPdf, buildStudentDossierPdf } from '../src/lib/pdf.js';
import { buildSpreadsheetBuffer, parseSpreadsheetBuffer } from '../src/lib/sheets.js';
import {
  parseUsername,
  programTopics,
  programTopicNames,
  slugFromLink,
} from '../src/lib/dsaTracker.js';
import { signJwt } from '../src/middleware/auth.js';

const mockUsers = [
  {
    id: 1,
    name: 'Aarav Sharma',
    email: 'user@vitstudent.ac.in',
    role: 'STUDENT',
    department: 'CSE',
    avatarUrl: null,
    isActive: true,
    googleId: null,
  },
  {
    id: 2,
    name: 'Dr. K. Ramanathan',
    email: 'k.ramanathan@vit.ac.in',
    role: 'GUIDE',
    department: 'CSE',
    avatarUrl: null,
    isActive: true,
    googleId: null,
  },
  {
    id: 3,
    name: 'Dr. Meera Nair',
    email: 'cdc.admin@vit.ac.in',
    role: 'ADMIN_SUPER',
    department: 'CDC',
    avatarUrl: null,
    isActive: true,
    googleId: null,
  },
];

vi.mock('../src/lib/prisma.js', () => {
  return {
    prisma: {
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
      user: {
        findUnique: vi.fn(async ({ where }: { where: { id?: number; email?: string } }) => {
          return (
            mockUsers.find((u) => (where.id ? u.id === where.id : u.email === where.email)) ?? null
          );
        }),
        findFirst: vi.fn(async ({ where }: { where: { email?: string; role?: string } }) => {
          return (
            mockUsers.find((u) =>
              where.email ? u.email === where.email : u.role === where.role
            ) ?? null
          );
        }),
        update: vi.fn(async ({ where }: { where: { id: number } }) => {
          return mockUsers.find((u) => u.id === where.id) ?? mockUsers[0];
        }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 1 }),
      },
      company: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(4),
      },
      studentProfile: {
        findMany: vi.fn().mockResolvedValue([{ packageLpa: 24 }, { packageLpa: 12 }]),
        count: vi.fn().mockResolvedValue(3),
      },
      facultyProfile: {
        count: vi.fn().mockResolvedValue(2),
      },
      internship: {
        count: vi.fn().mockResolvedValue(1),
      },
      academicCorrection: {
        count: vi.fn().mockResolvedValue(0),
      },
      studentDocument: {
        count: vi.fn().mockResolvedValue(2),
      },
    },
  };
});

import { createApp } from '../src/app.js';

describe('@cdc/backend pure utilities & Express 5 API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('normalizes LeetCode usernames, slugs, and DSA topic mappings', () => {
    expect(parseUsername('https://leetcode.com/u/aarav_codes/')).toBe('aarav_codes');
    expect(parseUsername('@meera_dev')).toBe('meera_dev');
    expect(slugFromLink('https://leetcode.com/problems/two-sum/description/')).toBe('two-sum');
    expect(programTopics(['Array', 'Prefix Sum'])).toEqual(['Arrays']);
    expect(programTopics(['Depth-First Search'])).toEqual(['Graphs']);
    expect(programTopicNames()).toContain('Other');
  });

  it('generates valid PDFKit buffers for student dossiers and executive reports', async () => {
    const dossier = await buildStudentDossierPdf({
      name: 'Aarav Sharma',
      regNumber: '22BCE0145',
      email: 'user@vitstudent.ac.in',
      branch: 'CSE',
      degree: 'B.Tech',
      graduationYear: 2026,
      currentCgpa: 8.92,
      tenthPercentage: 93,
      twelfthPercentage: 91,
      activeBacklogs: 0,
      verificationStatus: 'VERIFIED',
      placementStatus: 'Eligible',
      leetcodeUsername: 'aarav_codes',
    });
    expect(dossier.subarray(0, 4).toString()).toBe('%PDF');

    const report = await buildExecutiveReportPdf({
      academicYear: '2025-2026',
      generatedAt: '2026-12-01',
      placementSummary: {
        totalStudents: 120,
        uniquePlaced: 84,
        totalOffers: 96,
        highestLpa: 32,
        avgLpa: 10.5,
      },
      internshipSummary: {
        total: 60,
        approved: 52,
        completed: 44,
        ppoConversions: 18,
      },
      companyStats: [
        { name: 'CloudPeak', tier: 'super_dream', applicants: 40, shortlisted: 12, selected: 5 },
      ],
    });
    expect(report.subarray(0, 4).toString()).toBe('%PDF');
  });

  it('round-trips SheetJS XLSX and CSV buffers with header alias normalization', () => {
    const xlsxBuf = buildSpreadsheetBuffer(
      [{ 'Reg No': '22BCE0145', 'Full Name': 'Aarav Sharma', CGPA: 8.9 }],
      'Students',
      'xlsx'
    );
    const parsedXlsx = parseSpreadsheetBuffer(xlsxBuf);
    expect(parsedXlsx[0]).toEqual({
      reg_number: '22BCE0145',
      full_name: 'Aarav Sharma',
      current_cgpa: '8.9',
    });

    const csvBuf = buildSpreadsheetBuffer(
      [{ reg_no: '22BCE0145', email: 'user@vitstudent.ac.in' }],
      'Students',
      'csv'
    );
    const parsedCsv = parseSpreadsheetBuffer(csvBuf);
    expect(parsedCsv[0].reg_number).toBe('22BCE0145');
  });

  it('serves /health and direct credential-free portal sessions cleanly', async () => {
    const app = createApp();

    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');
    expect(health.body.runtime).toBe('express-5-prisma-7');

    const login = await request(app).post('/api/v1/auth/direct-session').send({ portal: 'guide' });
    expect(login.status).toBe(200);
    expect(login.body.resolvedPortal).toBe('guide');
    expect(login.body.token).toBeTypeOf('string');
  });

  it('enforces JWT authentication and role-based access control on admin endpoints', async () => {
    const app = createApp();
    const unauthed = await request(app).get('/api/v1/admin/dashboard');
    expect(unauthed.status).toBe(401);

    const studentToken = signJwt({
      id: 1,
      name: 'Aarav Sharma',
      email: 'user@vitstudent.ac.in',
      role: 'STUDENT',
      department: 'CSE',
      avatarUrl: null,
    });
    const forbidden = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(forbidden.status).toBe(403);

    const adminToken = signJwt({
      id: 3,
      name: 'Dr. Meera Nair',
      email: 'cdc.admin@vit.ac.in',
      role: 'ADMIN_SUPER',
      department: 'CDC',
      avatarUrl: null,
    });
    const allowed = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(allowed.status).toBe(200);
    expect(allowed.body.totalStudents).toBe(3);
    expect(allowed.body.highestLpa).toBe(24);
  });
});
