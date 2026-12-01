import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Building2,
  ClipboardCheck,
  Code2,
  FileDown,
  FileSpreadsheet,
  Handshake,
  LayoutDashboard,
  Users,
} from 'lucide-react';
import { CreateCompanySchema, ConsultancySchema, MouSchema } from '@cdc/shared-types';
import { useAuth } from '../context/AuthContext';
import { apiRequest, downloadProtectedFile } from '../lib/api';
import {
  Badge,
  Button,
  Card,
  FeedbackBanner,
  Field,
  Input,
  KpiGrid,
  KpiTile,
  PortalShell,
  Table,
  type NavItemConfig,
} from '../design-kit';
import styles from './PortalViews.module.css';

interface AdminDashboardResponse {
  totalStudents: number;
  placedStudents: number;
  totalFaculty: number;
  activeDrives: number;
  pendingInternships: number;
  pendingCorrections: number;
  pendingDocuments: number;
  highestLpa: number;
  avgLpa: number;
}

interface AdminStudentRow {
  id: number;
  regNumber: string;
  branch: string;
  currentCgpa: number;
  activeBacklogs: number;
  verificationStatus: string;
  placementStatus: string;
  user: { name: string; email: string };
}

interface AdminApplicationRow {
  id: number;
  status: string;
  studentProfile?: { regNumber: string; user?: { name: string } };
  company?: { name: string };
  jobRole?: { roleTitle: string; packageLpa: number };
}

interface AdminCorrectionRow {
  id: number;
  field: string;
  currentValue: string;
  requestedValue: string;
  status: string;
  studentProfile?: { regNumber: string; user?: { name: string } };
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Executive Dashboard', icon: <LayoutDashboard size={17} /> },
  { id: 'students', label: 'Student Directory', icon: <Users size={17} /> },
  { id: 'drives', label: 'Placement Drives', icon: <Building2 size={17} /> },
  { id: 'stages', label: 'Applications & Tickets', icon: <ClipboardCheck size={17} /> },
  { id: 'reports', label: 'Reports & SheetJS', icon: <FileSpreadsheet size={17} /> },
  { id: 'mous', label: 'MOUs & Consultancies', icon: <Handshake size={17} /> },
  { id: 'audit', label: 'Audit & DSA Program', icon: <Activity size={17} /> },
];

export function AdminPortalPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [activeNav, setActiveNav] = useState('dashboard');
  const [banner, setBanner] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [compName, setCompName] = useState('');
  const [compRole, setCompRole] = useState('');
  const [compLpa, setCompLpa] = useState('12');
  const [compMinCgpa, setCompMinCgpa] = useState('7.0');
  const [compDeadline, setCompDeadline] = useState('2026-12-30');
  const [sheetFile, setSheetFile] = useState<File | null>(null);

  const [mouOrg, setMouOrg] = useState('');
  const [mouDate, setMouDate] = useState('2026-01-15');
  const [conClient, setConClient] = useState('');
  const [conTitle, setConTitle] = useState('');
  const [conAmount, setConAmount] = useState('150000');

  const dashQ = useQuery({
    queryKey: ['admin-dash'],
    queryFn: () => apiRequest<AdminDashboardResponse>('/admin/dashboard'),
  });
  const studentsQ = useQuery({
    queryKey: ['admin-students'],
    queryFn: () => apiRequest<AdminStudentRow[]>('/admin/students'),
  });
  const appsQ = useQuery({
    queryKey: ['admin-apps'],
    queryFn: () => apiRequest<AdminApplicationRow[]>('/admin/applications'),
  });
  const corrQ = useQuery({
    queryKey: ['admin-corr'],
    queryFn: () => apiRequest<AdminCorrectionRow[]>('/admin/corrections'),
  });
  const mousQ = useQuery({
    queryKey: ['admin-mous'],
    queryFn: () =>
      apiRequest<
        Array<{ id: number; organizationName: string; signedDate: string; status: string }>
      >('/admin/mous'),
  });
  const conQ = useQuery({
    queryKey: ['admin-cons'],
    queryFn: () =>
      apiRequest<
        Array<{ id: number; clientName: string; projectTitle: string; amountInr: number }>
      >('/admin/consultancies'),
  });
  const auditQ = useQuery({
    queryKey: ['admin-audits'],
    queryFn: () =>
      apiRequest<{
        audits: Array<{
          id: number;
          actorName: string;
          action: string;
          resourceType: string;
          summary: string;
        }>;
      }>('/admin/audit-logs'),
  });

  const createCompanyMut = useMutation({
    mutationFn: (payload: unknown) =>
      apiRequest('/admin/companies', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setCompName('');
      setCompRole('');
      qc.invalidateQueries({ queryKey: ['admin-dash'] });
      setBanner({ tone: 'success', message: 'Placement drive created cleanly.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const updateStageMut = useMutation({
    mutationFn: (payload: { id: number; status: string }) =>
      apiRequest(`/admin/applications/${payload.id}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ status: payload.status }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-apps'] });
      qc.invalidateQueries({ queryKey: ['admin-dash'] });
      setBanner({ tone: 'success', message: 'Application stage updated.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const resolveCorrectionMut = useMutation({
    mutationFn: (payload: { id: number; status: 'APPROVED' | 'REJECTED' }) =>
      apiRequest(`/admin/corrections/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: payload.status }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-corr'] });
      qc.invalidateQueries({ queryKey: ['admin-students'] });
      setBanner({ tone: 'success', message: 'Correction request processed.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const importSheetMut = useMutation({
    mutationFn: async () => {
      if (!sheetFile) throw new Error('Select a .xlsx or .csv file first.');
      const fd = new FormData();
      fd.append('file', sheetFile);
      return apiRequest<{ totalRows: number; inserted: number; updated: number }>(
        '/admin/data-exchange/import',
        {
          method: 'POST',
          body: fd,
        }
      );
    },
    onSuccess: (res) => {
      setSheetFile(null);
      qc.invalidateQueries({ queryKey: ['admin-students'] });
      setBanner({
        tone: 'success',
        message: `SheetJS import processed ${res.totalRows} row(s): inserted ${res.inserted}, updated ${res.updated}.`,
      });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const addMouMut = useMutation({
    mutationFn: (payload: unknown) =>
      apiRequest('/admin/mous', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setMouOrg('');
      qc.invalidateQueries({ queryKey: ['admin-mous'] });
      setBanner({ tone: 'success', message: 'MOU record added.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const addConMut = useMutation({
    mutationFn: (payload: unknown) =>
      apiRequest('/admin/consultancies', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setConClient('');
      setConTitle('');
      qc.invalidateQueries({ queryKey: ['admin-cons'] });
      setBanner({ tone: 'success', message: 'Consultancy project added.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const launchDsaMut = useMutation({
    mutationFn: () =>
      apiRequest('/admin/coding-challenge/tracker/launch', {
        method: 'POST',
        body: JSON.stringify({ weeklyTarget: 7, startDate: '2026-12-01', fetchHistory: false }),
      }),
    onSuccess: () =>
      setBanner({ tone: 'success', message: 'DSA tracker baseline program launched.' }),
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const dash = dashQ.data;

  return (
    <PortalShell
      portalTitle="CDC Admin Command"
      portalSubtitle={user?.role || 'Placement Cell'}
      userName={user?.name || 'CDC Admin'}
      userDetail={user?.email || ''}
      navItems={NAV_ITEMS}
      activeNav={activeNav}
      onSelectNav={setActiveNav}
      headerActions={
        <Button
          variant="secondary"
          onClick={() => downloadProtectedFile('/admin/reports/pdf', 'cdc-executive-report.pdf')}
        >
          <FileDown size={16} />
          <span>Executive PDF Report</span>
        </Button>
      }
      onSwitchPortal={() => navigate('/')}
      onSignOut={async () => {
        await logout();
        navigate('/');
      }}
    >
      {banner && (
        <FeedbackBanner
          tone={banner.tone}
          message={banner.message}
          onClose={() => setBanner(null)}
        />
      )}

      {activeNav === 'dashboard' && (
        <KpiGrid>
          <KpiTile label="Total Students" value={dash?.totalStudents ?? 0} />
          <KpiTile
            label="Placed Students"
            value={dash?.placedStudents ?? 0}
            hint={`Highest: ${dash?.highestLpa ?? 0} LPA`}
          />
          <KpiTile
            label="Active Drives"
            value={dash?.activeDrives ?? 0}
            hint={`Avg Package: ${dash?.avgLpa ?? 0} LPA`}
          />
          <KpiTile
            label="Pending Reviews"
            value={
              (dash?.pendingInternships ?? 0) +
              (dash?.pendingCorrections ?? 0) +
              (dash?.pendingDocuments ?? 0)
            }
            hint="Internships, Docs & Tickets"
          />
        </KpiGrid>
      )}

      {activeNav === 'students' && (
        <Card title="Institutional Student Roster">
          <Table>
            <thead>
              <tr>
                <th>Reg No</th>
                <th>Name</th>
                <th>Branch</th>
                <th>CGPA</th>
                <th>Verification</th>
                <th>Placement</th>
              </tr>
            </thead>
            <tbody>
              {(studentsQ.data ?? []).map((s) => (
                <tr key={s.id}>
                  <td>{s.regNumber}</td>
                  <td>{s.user.name}</td>
                  <td>{s.branch}</td>
                  <td>{s.currentCgpa}</td>
                  <td>
                    <Badge tone={s.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}>
                      {s.verificationStatus}
                    </Badge>
                  </td>
                  <td>{s.placementStatus}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      {activeNav === 'drives' && (
        <Card
          title="Launch Placement Drive"
          subtitle="Validated with CreateCompanySchema from @cdc/shared-types"
        >
          <form
            className={styles.stack}
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = CreateCompanySchema.safeParse({
                name: compName,
                roleTitle: compRole,
                packageLpa: Number(compLpa),
                minCgpa: Number(compMinCgpa),
                applicationDeadline: compDeadline,
              });
              if (!parsed.success) {
                setBanner({
                  tone: 'error',
                  message: parsed.error.issues[0]?.message || 'Check drive inputs',
                });
                return;
              }
              createCompanyMut.mutate(parsed.data);
            }}
          >
            <div className={styles.formGrid}>
              <Field label="Company Name">
                <Input value={compName} onChange={(e) => setCompName(e.target.value)} required />
              </Field>
              <Field label="Role Title">
                <Input value={compRole} onChange={(e) => setCompRole(e.target.value)} required />
              </Field>
              <Field label="Package (LPA)">
                <Input
                  type="number"
                  step="0.1"
                  value={compLpa}
                  onChange={(e) => setCompLpa(e.target.value)}
                />
              </Field>
              <Field label="Minimum CGPA">
                <Input
                  type="number"
                  step="0.1"
                  value={compMinCgpa}
                  onChange={(e) => setCompMinCgpa(e.target.value)}
                />
              </Field>
              <Field label="Application Deadline">
                <Input
                  type="date"
                  value={compDeadline}
                  onChange={(e) => setCompDeadline(e.target.value)}
                />
              </Field>
            </div>
            <Button type="submit" disabled={createCompanyMut.isPending}>
              Create Placement Drive
            </Button>
          </form>
        </Card>
      )}

      {activeNav === 'stages' && (
        <div className={styles.stack}>
          <Card title="Application Stage Progression">
            <Table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Company & Role</th>
                  <th>Stage</th>
                  <th>Advance</th>
                </tr>
              </thead>
              <tbody>
                {(appsQ.data ?? []).map((a) => (
                  <tr key={a.id}>
                    <td>{a.studentProfile?.user?.name || a.studentProfile?.regNumber}</td>
                    <td>
                      {a.company?.name} — {a.jobRole?.roleTitle}
                    </td>
                    <td>
                      <Badge tone={a.status === 'SELECTED' ? 'success' : 'info'}>{a.status}</Badge>
                    </td>
                    <td className={styles.row}>
                      <Button
                        variant="secondary"
                        onClick={() => updateStageMut.mutate({ id: a.id, status: 'SHORTLISTED' })}
                      >
                        Shortlist
                      </Button>
                      <Button
                        onClick={() => updateStageMut.mutate({ id: a.id, status: 'SELECTED' })}
                      >
                        Mark Selected
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          <Card title="Academic Correction Requests">
            <Table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Field</th>
                  <th>Requested</th>
                  <th>Status</th>
                  <th>Decision</th>
                </tr>
              </thead>
              <tbody>
                {(corrQ.data ?? []).map((c) => (
                  <tr key={c.id}>
                    <td>{c.studentProfile?.user?.name || c.studentProfile?.regNumber}</td>
                    <td>{c.field}</td>
                    <td>{c.requestedValue}</td>
                    <td>{c.status}</td>
                    <td className={styles.row}>
                      <Button
                        onClick={() =>
                          resolveCorrectionMut.mutate({ id: c.id, status: 'APPROVED' })
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        variant="danger"
                        onClick={() =>
                          resolveCorrectionMut.mutate({ id: c.id, status: 'REJECTED' })
                        }
                      >
                        Reject
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>
      )}

      {activeNav === 'reports' && (
        <div className={styles.splitGrid}>
          <Card
            title="PDFKit & SheetJS Exports"
            subtitle="Download institutional placement metrics and student rosters"
          >
            <div className={styles.row}>
              <Button
                onClick={() =>
                  downloadProtectedFile('/admin/reports/pdf', 'cdc-executive-report.pdf')
                }
              >
                <BarChart3 size={16} />
                <span>Download PDFKit Report</span>
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  downloadProtectedFile(
                    '/admin/data-exchange/export?format=xlsx',
                    'cdc_students.xlsx'
                  )
                }
              >
                Export .XLSX
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  downloadProtectedFile(
                    '/admin/data-exchange/export?format=csv',
                    'cdc_students.csv'
                  )
                }
              >
                Export .CSV
              </Button>
            </div>
          </Card>

          <Card
            title="SheetJS Bulk Student Import"
            subtitle="Upload .xlsx or .csv roster with Reg No, Full Name, Email, CGPA"
          >
            <div className={styles.row}>
              <Input
                type="file"
                accept=".xlsx,.csv"
                aria-label="Spreadsheet file"
                onChange={(e) => setSheetFile(e.target.files?.[0] ?? null)}
              />
              <Button
                onClick={() => importSheetMut.mutate()}
                disabled={!sheetFile || importSheetMut.isPending}
              >
                Import Roster
              </Button>
            </div>
          </Card>
        </div>
      )}

      {activeNav === 'mous' && (
        <div className={styles.splitGrid}>
          <Card title="Industry MOUs">
            <form
              className={styles.stack}
              style={{ marginBottom: 14 }}
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = MouSchema.safeParse({
                  organizationName: mouOrg,
                  signedDate: mouDate,
                  status: 'ACTIVE',
                });
                if (!parsed.success) {
                  setBanner({
                    tone: 'error',
                    message: parsed.error.issues[0]?.message || 'Check MOU fields',
                  });
                  return;
                }
                addMouMut.mutate(parsed.data);
              }}
            >
              <div className={styles.row}>
                <Input
                  value={mouOrg}
                  onChange={(e) => setMouOrg(e.target.value)}
                  placeholder="Partner organization name"
                />
                <Input type="date" value={mouDate} onChange={(e) => setMouDate(e.target.value)} />
                <Button type="submit">Add MOU</Button>
              </div>
            </form>
            <Table>
              <thead>
                <tr>
                  <th>Organization</th>
                  <th>Signed</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(mousQ.data ?? []).map((m) => (
                  <tr key={m.id}>
                    <td>{m.organizationName}</td>
                    <td>{m.signedDate}</td>
                    <td>{m.status}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          <Card title="Faculty & Industry Consultancies">
            <form
              className={styles.stack}
              style={{ marginBottom: 14 }}
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = ConsultancySchema.safeParse({
                  clientName: conClient,
                  projectTitle: conTitle,
                  amountInr: Number(conAmount),
                });
                if (!parsed.success) {
                  setBanner({
                    tone: 'error',
                    message: parsed.error.issues[0]?.message || 'Check consultancy fields',
                  });
                  return;
                }
                addConMut.mutate(parsed.data);
              }}
            >
              <div className={styles.formGrid}>
                <Input
                  value={conClient}
                  onChange={(e) => setConClient(e.target.value)}
                  placeholder="Client name"
                />
                <Input
                  value={conTitle}
                  onChange={(e) => setConTitle(e.target.value)}
                  placeholder="Project title"
                />
                <Input
                  type="number"
                  value={conAmount}
                  onChange={(e) => setConAmount(e.target.value)}
                  placeholder="INR amount"
                />
              </div>
              <Button type="submit">Add Consultancy</Button>
            </form>
            <Table>
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Project</th>
                  <th>Amount (INR)</th>
                </tr>
              </thead>
              <tbody>
                {(conQ.data ?? []).map((c) => (
                  <tr key={c.id}>
                    <td>{c.clientName}</td>
                    <td>{c.projectTitle}</td>
                    <td>{c.amountInr}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>
      )}

      {activeNav === 'audit' && (
        <div className={styles.stack}>
          <Card
            title="Institute Daily DSA Program Control"
            action={
              <Button onClick={() => launchDsaMut.mutate()} disabled={launchDsaMut.isPending}>
                <Code2 size={16} />
                <span>Launch DSA Tracker Baseline</span>
              </Button>
            }
          >
            <p className={styles.muted}>
              Initialize or reset weekly target checkpoints across enrolled cohorts.
            </p>
          </Card>

          <Card title="Recent Immutable Audit Logs">
            <Table>
              <thead>
                <tr>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Resource</th>
                  <th>Summary</th>
                </tr>
              </thead>
              <tbody>
                {(auditQ.data?.audits ?? []).map((log) => (
                  <tr key={log.id}>
                    <td>{log.actorName}</td>
                    <td>{log.action}</td>
                    <td>{log.resourceType}</td>
                    <td>{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>
      )}
    </PortalShell>
  );
}
