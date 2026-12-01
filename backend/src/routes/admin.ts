import { Router, type Response } from 'express';
import multer from 'multer';
import {
  ConsultancySchema,
  CreateCompanySchema,
  evaluateStudentEligibility,
  MouSchema,
  NoticeSchema,
} from '@cdc/shared-types';
import { prisma } from '../lib/prisma.js';
import { logAudit, validateBody } from '../lib/audit.js';
import { buildExecutiveReportPdf } from '../lib/pdf.js';
import { buildSpreadsheetBuffer, parseSpreadsheetBuffer } from '../lib/sheets.js';
import { requireAuth, requireRole, type AuthedRequest } from '../middleware/auth.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('ADMIN'));
const upload = multer({ storage: multer.memoryStorage() });

adminRouter.get('/admin/dashboard', async (_req: AuthedRequest, res: Response): Promise<void> => {
  const [
    totalStudents,
    placedStudents,
    totalFaculty,
    activeDrives,
    pendingInternships,
    pendingCorrections,
    pendingDocuments,
  ] = await Promise.all([
    prisma.studentProfile.count(),
    prisma.studentProfile.count({ where: { placementStatus: 'placed' } }),
    prisma.facultyProfile.count(),
    prisma.company.count(),
    prisma.internship.count({
      where: { status: { in: ['PENDING_GUIDE_REVIEW', 'PENDING_CDC_APPROVAL'] } },
    }),
    prisma.academicCorrection.count({ where: { status: 'PENDING' } }),
    prisma.studentDocument.count({ where: { verificationStatus: 'PENDING_VERIFICATION' } }),
  ]);

  const placedRows = await prisma.studentProfile.findMany({
    where: { packageLpa: { gt: 0 } },
    select: { packageLpa: true },
  });
  const highestLpa = placedRows.reduce((m, r) => Math.max(m, r.packageLpa || 0), 0);
  const avgLpa = placedRows.length
    ? Number(
        (placedRows.reduce((s, r) => s + (r.packageLpa || 0), 0) / placedRows.length).toFixed(2)
      )
    : 0;

  res.json({
    totalStudents,
    placedStudents,
    totalFaculty,
    activeDrives,
    pendingInternships,
    pendingCorrections,
    pendingDocuments,
    highestLpa,
    avgLpa,
  });
});

adminRouter.get('/admin/reports', async (req: AuthedRequest, res: Response): Promise<void> => {
  const year = String(req.query.academic_year || 'ALL');
  const students = await prisma.studentProfile.findMany({
    where: year !== 'ALL' ? { academicYear: year } : {},
  });
  const companies = await prisma.company.findMany({
    include: { roles: true, applications: true },
  });
  const internships = await prisma.internship.findMany();

  const placedPackages = students.map((s) => s.packageLpa || 0).filter((p) => p > 0);
  const highestLpa = placedPackages.reduce((m, v) => Math.max(m, v), 0);
  const avgLpa = placedPackages.length
    ? Number((placedPackages.reduce((a, b) => a + b, 0) / placedPackages.length).toFixed(2))
    : 0;

  res.json({
    academicYear: year,
    placementSummary: {
      totalStudents: students.length,
      uniquePlaced: students.filter((s) => s.placementStatus === 'placed').length,
      totalOffers: await prisma.application.count({ where: { status: 'SELECTED' } }),
      highestLpa,
      avgLpa,
    },
    internshipSummary: {
      total: internships.length,
      approved: internships.filter((i) => i.status === 'APPROVED').length,
      completed: internships.filter((i) => i.status === 'COMPLETED').length,
      ppoConversions: internships.filter((i) => i.convertedToPpo).length,
    },
    companyStats: companies.map((c) => ({
      id: c.id,
      name: c.name,
      tier: c.tier,
      rolesCount: c.roles.length,
      applicants: c.applications.length,
      shortlisted: c.applications.filter((a) => a.status === 'SHORTLISTED').length,
      selected: c.applications.filter((a) => a.status === 'SELECTED').length,
    })),
  });
});

adminRouter.get('/admin/reports/pdf', async (req: AuthedRequest, res: Response): Promise<void> => {
  const year = String(req.query.academic_year || '2026-2027');
  const [students, companies, internships, selectedCount] = await Promise.all([
    prisma.studentProfile.findMany(),
    prisma.company.findMany({ include: { applications: true } }),
    prisma.internship.findMany(),
    prisma.application.count({ where: { status: 'SELECTED' } }),
  ]);

  const pkgs = students.map((s) => s.packageLpa || 0).filter((p) => p > 0);
  const pdf = await buildExecutiveReportPdf({
    academicYear: year,
    generatedAt: new Date().toISOString().slice(0, 10),
    placementSummary: {
      totalStudents: students.length,
      uniquePlaced: students.filter((s) => s.placementStatus === 'placed').length,
      totalOffers: selectedCount,
      highestLpa: pkgs.reduce((m, v) => Math.max(m, v), 0),
      avgLpa: pkgs.length ? Number((pkgs.reduce((a, b) => a + b, 0) / pkgs.length).toFixed(2)) : 0,
    },
    internshipSummary: {
      total: internships.length,
      approved: internships.filter((i) => i.status === 'APPROVED').length,
      completed: internships.filter((i) => i.status === 'COMPLETED').length,
      ppoConversions: internships.filter((i) => i.convertedToPpo).length,
    },
    companyStats: companies.map((c) => ({
      name: c.name,
      tier: c.tier,
      applicants: c.applications.length,
      shortlisted: c.applications.filter((a) => a.status === 'SHORTLISTED').length,
      selected: c.applications.filter((a) => a.status === 'SELECTED').length,
    })),
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="CDC_Executive_Report_${year}.pdf"`);
  res.send(pdf);
});

adminRouter.get('/admin/students', async (req: AuthedRequest, res: Response): Promise<void> => {
  const q = String(req.query.q || '')
    .trim()
    .toLowerCase();
  const branch = String(req.query.branch || 'ALL');
  const rows = await prisma.studentProfile.findMany({
    where: branch !== 'ALL' ? { branch } : {},
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      assignedGuide: { select: { id: true, name: true, email: true } },
    },
    orderBy: { regNumber: 'asc' },
  });
  const filtered = q
    ? rows.filter(
        (s) =>
          s.regNumber.toLowerCase().includes(q) ||
          s.user.name.toLowerCase().includes(q) ||
          s.user.email.toLowerCase().includes(q)
      )
    : rows;
  res.json(filtered);
});

adminRouter.post('/admin/students', async (req: AuthedRequest, res: Response): Promise<void> => {
  const { regNumber, name, email, branch, currentCgpa, activeBacklogs, assignedGuideId } =
    req.body || {};
  if (!regNumber || !name || !email || !branch) {
    res.status(422).json({ message: 'regNumber, name, email, and branch are required.' });
    return;
  }
  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: String(name),
        email: String(email).toLowerCase(),
        role: 'STUDENT',
        department: String(branch).toUpperCase(),
      },
    });
    return tx.studentProfile.create({
      data: {
        userId: user.id,
        regNumber: String(regNumber),
        branch: String(branch).toUpperCase(),
        currentCgpa: Number(currentCgpa || 0),
        activeBacklogs: Number(activeBacklogs || 0),
        assignedGuideId: assignedGuideId ? Number(assignedGuideId) : null,
      },
      include: { user: true },
    });
  });
  res.status(201).json(created);
});

adminRouter.patch(
  '/admin/students/:id',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const updated = await prisma.studentProfile.update({
      where: { id: Number(req.params.id) },
      data: {
        ...(req.body?.currentCgpa !== undefined
          ? { currentCgpa: Number(req.body.currentCgpa) }
          : {}),
        ...(req.body?.activeBacklogs !== undefined
          ? { activeBacklogs: Number(req.body.activeBacklogs) }
          : {}),
        ...(req.body?.assignedGuideId !== undefined
          ? { assignedGuideId: req.body.assignedGuideId ? Number(req.body.assignedGuideId) : null }
          : {}),
        ...(req.body?.placementStatus !== undefined
          ? { placementStatus: String(req.body.placementStatus) }
          : {}),
        ...(req.body?.verificationStatus !== undefined
          ? { verificationStatus: String(req.body.verificationStatus) }
          : {}),
      },
      include: { user: true },
    });
    res.json(updated);
  }
);

adminRouter.delete(
  '/admin/students/:id',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const profile = await prisma.studentProfile.findUnique({
      where: { id: Number(req.params.id) },
    });
    if (!profile) {
      res.status(404).json({ message: 'Student not found.' });
      return;
    }
    await prisma.user.delete({ where: { id: profile.userId } });
    res.json({ ok: true });
  }
);

adminRouter.get('/admin/faculty', async (_req: AuthedRequest, res: Response): Promise<void> => {
  const faculty = await prisma.facultyProfile.findMany({
    include: {
      user: {
        include: { mentoredStudents: { select: { id: true, regNumber: true } } },
      },
    },
    orderBy: { employeeId: 'asc' },
  });
  res.json(faculty);
});

adminRouter.post('/admin/faculty', async (req: AuthedRequest, res: Response): Promise<void> => {
  const { employeeId, name, email, department, designation, coordinatorRole } = req.body || {};
  if (!employeeId || !name || !email) {
    res.status(422).json({ message: 'employeeId, name, and email are required.' });
    return;
  }
  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: String(name),
        email: String(email).toLowerCase(),
        role: 'GUIDE',
        department: String(department || 'CSE').toUpperCase(),
      },
    });
    return tx.facultyProfile.create({
      data: {
        userId: user.id,
        employeeId: String(employeeId),
        designation: String(designation || 'Assistant Professor'),
        coordinatorRole: String(coordinatorRole || 'faculty_guide'),
      },
      include: { user: true },
    });
  });
  res.status(201).json(created);
});

adminRouter.patch(
  '/admin/faculty/:id',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const updated = await prisma.facultyProfile.update({
      where: { id: Number(req.params.id) },
      data: {
        ...(req.body?.canManageDrives !== undefined
          ? { canManageDrives: Boolean(req.body.canManageDrives) }
          : {}),
        ...(req.body?.canVerifyStudents !== undefined
          ? { canVerifyStudents: Boolean(req.body.canVerifyStudents) }
          : {}),
        ...(req.body?.portalActive !== undefined
          ? { portalActive: Boolean(req.body.portalActive) }
          : {}),
      },
    });
    res.json(updated);
  }
);

adminRouter.post('/admin/companies', async (req: AuthedRequest, res: Response): Promise<void> => {
  const data = validateBody(CreateCompanySchema, req.body, res);
  if (!data) return;

  const created = await prisma.company.create({
    data: {
      name: data.name,
      industry: data.industry,
      tier: data.tier,
      workLocation: data.workLocation,
      applicationDeadline: data.applicationDeadline,
      roles: {
        create: {
          roleCode: `role-${Date.now()}`,
          roleTitle: data.roleTitle,
          jobType: data.jobType,
          packageCtc: data.stipend || `${data.packageLpa} LPA`,
          packageLpa: data.packageLpa,
          stipend: data.stipend,
          minCgpa: data.minCgpa,
          minTenth: data.minTenth,
          minTwelfth: data.minTwelfth,
          maxActiveBacklogs: data.maxActiveBacklogs,
          allowedBranches: data.allowedBranches,
          minCodingSolved: data.minCodingSolved,
        },
      },
    },
    include: { roles: true },
  });
  res.status(201).json(created);
});

adminRouter.patch(
  '/admin/job-roles/:id',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const updated = await prisma.jobRole.update({
      where: { id: Number(req.params.id) },
      data: { status: String(req.body?.status || 'open') },
    });
    res.json(updated);
  }
);

adminRouter.get(
  '/admin/companies/:id/eligibility-summary',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const company = await prisma.company.findUnique({
      where: { id: Number(req.params.id) },
      include: { roles: true },
    });
    if (!company || company.roles.length === 0) {
      res.status(404).json({ message: 'Company/roles not found.' });
      return;
    }
    const role = company.roles[0];
    const students = await prisma.studentProfile.findMany({
      include: { user: { select: { name: true } }, _count: { select: { codingSolves: true } } },
    });

    const evaluated = students.map((s) => {
      const r = evaluateStudentEligibility(
        {
          branch: s.branch,
          degree: s.degree,
          graduationYear: s.graduationYear,
          currentCgpa: s.currentCgpa,
          tenthPercentage: s.tenthPercentage ?? 0,
          twelfthPercentage: s.twelfthPercentage ?? 0,
          activeBacklogs: s.activeBacklogs,
          historicalBacklogs: s.historicalBacklogs,
          verificationStatus: s.verificationStatus as any,
          codingSolvedTotal: s._count.codingSolves,
        },
        {
          minCgpa: role.minCgpa,
          minTenthMarks: role.minTenth,
          minTwelfthMarks: role.minTwelfth,
          maxActiveBacklogs: role.maxActiveBacklogs,
          maxHistoricalBacklogs: 0,
          allowedBranches: (role.allowedBranches as string[]) || ['ALL'],
          allowedDegrees: ['B.Tech', 'M.Tech'],
          allowedGraduationYears: [s.graduationYear],
          minCodingProblemsSolved: role.minCodingSolved,
        }
      );
      return {
        regNumber: s.regNumber,
        name: s.user.name,
        branch: s.branch,
        cgpa: s.currentCgpa,
        status: r.overallStatus,
        reason: r.summaryReason,
      };
    });

    res.json({ companyName: company.name, roleTitle: role.roleTitle, students: evaluated });
  }
);

adminRouter.get(
  '/admin/applications',
  async (_req: AuthedRequest, res: Response): Promise<void> => {
    const list = await prisma.application.findMany({
      include: {
        studentProfile: { include: { user: { select: { name: true } } } },
        company: true,
        jobRole: true,
      },
      orderBy: { id: 'desc' },
    });
    res.json(list);
  }
);

adminRouter.patch(
  '/admin/applications/:id/stage',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const status = String(req.body?.status || 'SHORTLISTED');
    const updated = await prisma.application.update({
      where: { id: Number(req.params.id) },
      data: { status, remarks: req.body?.remarks ? String(req.body.remarks) : null },
    });
    if (status === 'SELECTED') {
      const role = await prisma.jobRole.findUnique({
        where: { id: updated.jobRoleId },
        include: { company: true },
      });
      await prisma.studentProfile.update({
        where: { id: updated.studentProfileId },
        data: {
          placementStatus: 'placed',
          placedCompany: role?.company.name,
          packageLpa: role?.packageLpa,
        },
      });
    }
    res.json(updated);
  }
);

adminRouter.get('/admin/corrections', async (_req, res): Promise<void> => {
  res.json(
    await prisma.academicCorrection.findMany({
      include: { studentProfile: { include: { user: { select: { name: true } } } } },
      orderBy: { id: 'desc' },
    })
  );
});

adminRouter.patch(
  '/admin/corrections/:id',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const status = req.body?.status === 'REJECTED' ? 'REJECTED' : 'APPROVED';
    const ticket = await prisma.academicCorrection.update({
      where: { id: Number(req.params.id) },
      data: { status, adminRemarks: req.body?.remarks ? String(req.body.remarks) : null },
    });
    if (status === 'APPROVED' && ticket.field === 'currentCgpa') {
      await prisma.studentProfile.update({
        where: { id: ticket.studentProfileId },
        data: { currentCgpa: Number(ticket.requestedValue) || 0 },
      });
    }
    res.json(ticket);
  }
);

adminRouter.get('/admin/notices', async (_req, res): Promise<void> => {
  const list = await prisma.notice.findMany({ orderBy: { id: 'desc' } });
  res.json(
    list.map((n) => ({
      ...n,
      readCount: Array.isArray(n.readByStudentIds) ? n.readByStudentIds.length : 0,
    }))
  );
});

adminRouter.post('/admin/notices', async (req: AuthedRequest, res: Response): Promise<void> => {
  const data = validateBody(NoticeSchema, req.body, res);
  if (!data) return;

  const created = await prisma.notice.create({
    data: {
      title: data.title,
      content: data.content,
      publisherName: req.user!.name,
      publisherRole: 'CDC Administrator',
      category: data.category,
      priority: data.priority,
      targetPortal: data.targetPortal,
      targetStudentProfileId: data.targetStudentProfileId ?? null,
      targetBranches: data.targetBranches ?? undefined,
      expiryDate: data.expiryDate ?? null,
      readByStudentIds: [],
    },
  });
  res.status(201).json(created);
});

// MOU & Consultancy + Admin RBAC
adminRouter.get('/admin/mous', async (_req, res): Promise<void> => {
  res.json(await prisma.mou.findMany({ orderBy: { id: 'desc' } }));
});

adminRouter.post('/admin/mous', async (req: AuthedRequest, res: Response): Promise<void> => {
  const data = validateBody(MouSchema, req.body, res);
  if (!data) return;
  res.status(201).json(await prisma.mou.create({ data }));
});

adminRouter.delete('/admin/mous/:id', async (req: AuthedRequest, res: Response): Promise<void> => {
  await prisma.mou.delete({ where: { id: Number(req.params.id) } });
  res.json({ ok: true });
});

adminRouter.get('/admin/consultancies', async (_req, res): Promise<void> => {
  res.json(await prisma.consultancyRecord.findMany({ orderBy: { id: 'desc' } }));
});

adminRouter.post(
  '/admin/consultancies',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const data = validateBody(ConsultancySchema, req.body, res);
    if (!data) return;
    res.status(201).json(await prisma.consultancyRecord.create({ data }));
  }
);

adminRouter.delete(
  '/admin/consultancies/:id',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    await prisma.consultancyRecord.delete({ where: { id: Number(req.params.id) } });
    res.json({ ok: true });
  }
);

adminRouter.get('/admin/audit-logs', async (_req, res): Promise<void> => {
  res.json({
    audits: await prisma.auditLog.findMany({ orderBy: { id: 'desc' }, take: 100 }),
  });
});

// SheetJS (.xlsx / .csv) Bulk Import & Export
adminRouter.post(
  '/admin/data-exchange/import',
  upload.single('file'),
  async (req: AuthedRequest, res: Response): Promise<void> => {
    if (!req.file) {
      res.status(400).json({ message: 'Excel (.xlsx) or CSV file is required.' });
      return;
    }
    const rows = parseSpreadsheetBuffer(req.file.buffer);
    let inserted = 0;
    let updated = 0;

    for (const r of rows) {
      const reg = r.reg_number;
      const name = r.full_name;
      const email = r.email?.toLowerCase();
      if (!reg || !name || !email) continue;

      const existing = await prisma.studentProfile.findUnique({ where: { regNumber: reg } });
      if (existing) {
        await prisma.studentProfile.update({
          where: { id: existing.id },
          data: {
            branch: (r.branch || existing.branch).toUpperCase(),
            currentCgpa: r.current_cgpa ? Number(r.current_cgpa) : existing.currentCgpa,
            activeBacklogs: r.active_backlogs ? Number(r.active_backlogs) : existing.activeBacklogs,
          },
        });
        updated++;
      } else {
        const user = await prisma.user.create({
          data: { name, email, role: 'STUDENT', department: (r.branch || 'CSE').toUpperCase() },
        });
        await prisma.studentProfile.create({
          data: {
            userId: user.id,
            regNumber: reg,
            branch: (r.branch || 'CSE').toUpperCase(),
            currentCgpa: Number(r.current_cgpa || 0),
            activeBacklogs: Number(r.active_backlogs || 0),
          },
        });
        inserted++;
      }
    }

    await logAudit(
      req.user!.id,
      req.user!.name,
      'SHEETJS_IMPORT',
      'Spreadsheet',
      'students',
      `inserted=${inserted}, updated=${updated}`
    );
    res.json({ totalRows: rows.length, inserted, updated });
  }
);

adminRouter.get(
  '/admin/data-exchange/export',
  async (req: AuthedRequest, res: Response): Promise<void> => {
    const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
    const students = await prisma.studentProfile.findMany({
      include: { user: { select: { name: true, email: true } } },
      orderBy: { regNumber: 'asc' },
    });
    const rows = students.map((s) => ({
      RegNumber: s.regNumber,
      FullName: s.user.name,
      Email: s.user.email,
      Branch: s.branch,
      CGPA: s.currentCgpa,
      Backlogs: s.activeBacklogs,
      PlacementStatus: s.placementStatus,
      PlacedCompany: s.placedCompany || '',
      PackageLPA: s.packageLpa || '',
      LeetCode: s.leetcodeUsername || '',
    }));

    const buf = buildSpreadsheetBuffer(rows, 'CDC_Students', format);
    res.setHeader(
      'Content-Type',
      format === 'csv'
        ? 'text/csv; charset=utf-8'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="cdc_students_export.${format}"`);
    res.send(buf);
  }
);
