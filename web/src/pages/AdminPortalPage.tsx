import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BellRing,
  Briefcase,
  Building2,
  ClipboardCheck,
  Code2,
  FileDown,
  FileSpreadsheet,
  Handshake,
  LayoutDashboard,
  UserCog,
  Users,
} from 'lucide-react';
import { CreateCompanySchema, ConsultancySchema, MouSchema, NoticeSchema } from '@cdc/shared-types';
import { useAuth } from '../context/AuthContext';
import { apiRequest, downloadProtectedFile } from '../lib/api';
import { DsaTrackerPanel } from '../components/DsaTrackerPanel';
import {
  Badge,
  Button,
  Card,
  FeedbackBanner,
  Field,
  Input,
  KpiGrid,
  KpiTile,
  Modal,
  PortalShell,
  ProgressBar,
  Select,
  StepperTimeline,
  Table,
  Textarea,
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
  assignedGuide?: { id: number; name: string } | null;
  user: { name: string; email: string };
}

interface AdminFacultyRow {
  id: number;
  employeeId: string;
  designation: string;
  coordinatorRole: string;
  canManageDrives: boolean;
  canVerifyStudents: boolean;
  portalActive: boolean;
  user: {
    id: number;
    name: string;
    email: string;
    department: string | null;
    mentoredStudents: Array<{ id: number }>;
  };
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
  { id: 'faculty', label: 'Faculty & Guides', icon: <UserCog size={17} /> },
  { id: 'drives', label: 'Placement Drives', icon: <Building2 size={17} /> },
  { id: 'internships', label: 'Internship Approvals', icon: <Briefcase size={17} /> },
  { id: 'stages', label: 'Applications & Tickets', icon: <ClipboardCheck size={17} /> },
  { id: 'notices', label: 'Notice Management', icon: <BellRing size={17} /> },
  { id: 'reports', label: 'Reports & SheetJS', icon: <FileSpreadsheet size={17} /> },
  { id: 'mous', label: 'MOUs & Consultancies', icon: <Handshake size={17} /> },
  { id: 'tracker', label: 'DSA Tracker & Launch', icon: <Code2 size={17} /> },
  { id: 'audit', label: 'Audit Logs', icon: <Activity size={17} /> },
];

export function AdminPortalPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [activeNav, setActiveNav] = useState('dashboard');
  const [banner, setBanner] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [studentSearch, setStudentSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [newStuReg, setNewStuReg] = useState('');
  const [newStuName, setNewStuName] = useState('');
  const [newStuEmail, setNewStuEmail] = useState('');
  const [newStuBranch, setNewStuBranch] = useState('CSE');
  const [newStuCgpa, setNewStuCgpa] = useState('8.5');
  const [editingStudent, setEditingStudent] = useState<AdminStudentRow | null>(null);
  const [editCgpa, setEditCgpa] = useState('');
  const [editBacklogs, setEditBacklogs] = useState('');
  const [editPlacement, setEditPlacement] = useState('');

  const [newFacEmpId, setNewFacEmpId] = useState('');
  const [newFacName, setNewFacName] = useState('');
  const [newFacEmail, setNewFacEmail] = useState('');

  const [compName, setCompName] = useState('');
  const [compIndustry, setCompIndustry] = useState('Software & Cloud');
  const [compTier, setCompTier] = useState<'marquee' | 'super_dream' | 'dream' | 'core'>('dream');
  const [compRole, setCompRole] = useState('');
  const [compJobType, setCompJobType] = useState<
    'Full-time' | 'Internship' | 'Internship + Full-time'
  >('Full-time');
  const [compLpa, setCompLpa] = useState('12');
  const [compMinCgpa, setCompMinCgpa] = useState('7.0');
  const [compMaxBacklogs, setCompMaxBacklogs] = useState('0');
  const [compBranches, setCompBranches] = useState('CSE, IT, AIML, ECE');
  const [compDeadline, setCompDeadline] = useState('2026-12-30');
  const [eligSummary, setEligSummary] = useState<{
    companyName: string;
    roleTitle: string;
    students: Array<{ regNumber: string; name: string; status: string; reason: string | null }>;
  } | null>(null);

  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeContent, setNoticeContent] = useState('');
  const [noticePriority, setNoticePriority] = useState<'Normal' | 'High' | 'Urgent'>('High');
  const [noticePortal, setNoticePortal] = useState<'all' | 'student' | 'guide'>('all');
  const [reportYear, setReportYear] = useState('ALL');
  const [sheetFile, setSheetFile] = useState<File | null>(null);

  const [mouOrg, setMouOrg] = useState('');
  const [mouAgree, setMouAgree] = useState('2026-07-01');
  const [mouExpiry, setMouExpiry] = useState('2029-06-30');
  const [mouPerson, setMouPerson] = useState('');
  const [mouEmail, setMouEmail] = useState('');
  const [mouType, setMouType] = useState('Placement & Training');

  const [conPartner, setConPartner] = useState('');
  const [conTitle, setConTitle] = useState('');
  const [conCoord, setConCoord] = useState('');
  const [conDuration, setConDuration] = useState('6 Months');
  const [conBudget, setConBudget] = useState('₹5,00,000');

  const dashQ = useQuery({
    queryKey: ['admin-dash'],
    queryFn: () => apiRequest<AdminDashboardResponse>('/admin/dashboard'),
  });
  const studentsQ = useQuery({
    queryKey: ['admin-students', studentSearch, branchFilter],
    queryFn: () =>
      apiRequest<AdminStudentRow[]>(
        `/admin/students?q=${encodeURIComponent(studentSearch)}&branch=${encodeURIComponent(branchFilter)}`
      ),
  });
  const facultyQ = useQuery({
    queryKey: ['admin-faculty'],
    queryFn: () => apiRequest<AdminFacultyRow[]>('/admin/faculty'),
  });
  const companiesQ = useQuery({
    queryKey: ['companies'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: number;
          name: string;
          tier: string;
          roles: Array<{ id: number; roleTitle: string; status: string; packageLpa: number }>;
        }>
      >('/companies'),
  });
  const internshipsQ = useQuery({
    queryKey: ['admin-internships'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: number;
          companyName: string;
          roleTitle: string;
          status: string;
          studentProfile?: { regNumber: string; user?: { name: string } };
        }>
      >('/guide/internships'),
  });
  const appsQ = useQuery({
    queryKey: ['admin-apps'],
    queryFn: () => apiRequest<AdminApplicationRow[]>('/admin/applications'),
  });
  const corrQ = useQuery({
    queryKey: ['admin-corr'],
    queryFn: () => apiRequest<AdminCorrectionRow[]>('/admin/corrections'),
  });
  const noticesQ = useQuery({
    queryKey: ['admin-notices'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: number;
          title: string;
          targetPortal: string;
          priority: string;
          readCount: number;
        }>
      >('/admin/notices'),
  });
  const reportsQ = useQuery({
    queryKey: ['admin-reports', reportYear],
    queryFn: () =>
      apiRequest<{
        academicYear: string;
        placementSummary: {
          totalStudents: number;
          uniquePlaced: number;
          totalOffers: number;
          highestLpa: number;
          avgLpa: number;
        };
        internshipSummary: {
          total: number;
          approved: number;
          completed: number;
          ppoConversions: number;
        };
        companyStats: Array<{
          id: number;
          name: string;
          tier: string;
          applicants: number;
          shortlisted: number;
          selected: number;
        }>;
      }>(`/admin/reports?academic_year=${encodeURIComponent(reportYear)}`),
  });
  const mousQ = useQuery({
    queryKey: ['admin-mous'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: number;
          organizationName: string;
          agreementDate: string;
          expiryDate: string;
          collaborationType: string;
          status: string;
        }>
      >('/admin/mous'),
  });
  const conQ = useQuery({
    queryKey: ['admin-cons'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: number;
          industryPartner: string;
          projectTitle: string;
          facultyCoordinator: string;
          budget: string;
          status: string;
        }>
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

  const addStudentMut = useMutation({
    mutationFn: () =>
      apiRequest('/admin/students', {
        method: 'POST',
        body: JSON.stringify({
          regNumber: newStuReg,
          name: newStuName,
          email: newStuEmail,
          branch: newStuBranch,
          currentCgpa: Number(newStuCgpa),
        }),
      }),
    onSuccess: () => {
      setNewStuReg('');
      setNewStuName('');
      setNewStuEmail('');
      qc.invalidateQueries({ queryKey: ['admin-students'] });
      qc.invalidateQueries({ queryKey: ['admin-dash'] });
      setBanner({ tone: 'success', message: 'Student profile created cleanly.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const patchStudentMut = useMutation({
    mutationFn: (payload: {
      id: number;
      verificationStatus?: string;
      assignedGuideId?: number | null;
      currentCgpa?: number;
      activeBacklogs?: number;
      placementStatus?: string;
    }) =>
      apiRequest(`/admin/students/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setEditingStudent(null);
      qc.invalidateQueries({ queryKey: ['admin-students'] });
      qc.invalidateQueries({ queryKey: ['admin-dash'] });
      setBanner({ tone: 'success', message: 'Student record updated.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const deleteStudentMut = useMutation({
    mutationFn: (id: number) => apiRequest(`/admin/students/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-students'] });
      qc.invalidateQueries({ queryKey: ['admin-dash'] });
      setBanner({ tone: 'success', message: 'Student removed.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const addFacultyMut = useMutation({
    mutationFn: () =>
      apiRequest('/admin/faculty', {
        method: 'POST',
        body: JSON.stringify({ employeeId: newFacEmpId, name: newFacName, email: newFacEmail }),
      }),
    onSuccess: () => {
      setNewFacEmpId('');
      setNewFacName('');
      setNewFacEmail('');
      qc.invalidateQueries({ queryKey: ['admin-faculty'] });
      setBanner({ tone: 'success', message: 'Faculty guide record added.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const toggleFacultyPermMut = useMutation({
    mutationFn: (payload: {
      id: number;
      canManageDrives?: boolean;
      canVerifyStudents?: boolean;
      portalActive?: boolean;
    }) =>
      apiRequest(`/admin/faculty/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-faculty'] }),
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const createCompanyMut = useMutation({
    mutationFn: (payload: unknown) =>
      apiRequest('/admin/companies', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setCompName('');
      setCompRole('');
      qc.invalidateQueries({ queryKey: ['admin-dash'] });
      qc.invalidateQueries({ queryKey: ['companies'] });
      setBanner({ tone: 'success', message: 'Placement drive created cleanly.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const toggleRoleStatusMut = useMutation({
    mutationFn: (payload: { roleId: number; status: string }) =>
      apiRequest(`/admin/job-roles/${payload.roleId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: payload.status }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['companies'] }),
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const reviewInternMut = useMutation({
    mutationFn: (payload: { id: number; decision: 'APPROVED' | 'REJECTED' }) =>
      apiRequest(`/internships/${payload.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision: payload.decision }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-internships'] });
      qc.invalidateQueries({ queryKey: ['admin-dash'] });
      setBanner({ tone: 'success', message: 'Final CDC internship decision recorded.' });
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

  const publishNoticeMut = useMutation({
    mutationFn: (payload: unknown) =>
      apiRequest('/admin/notices', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setNoticeTitle('');
      setNoticeContent('');
      qc.invalidateQueries({ queryKey: ['admin-notices'] });
      setBanner({ tone: 'success', message: 'Official CDC notice published.' });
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
      setMouPerson('');
      setMouEmail('');
      qc.invalidateQueries({ queryKey: ['admin-mous'] });
      setBanner({ tone: 'success', message: 'MOU record added.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const deleteMouMut = useMutation({
    mutationFn: (id: number) => apiRequest(`/admin/mous/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-mous'] }),
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const addConMut = useMutation({
    mutationFn: (payload: unknown) =>
      apiRequest('/admin/consultancies', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setConPartner('');
      setConTitle('');
      setConCoord('');
      qc.invalidateQueries({ queryKey: ['admin-cons'] });
      setBanner({ tone: 'success', message: 'Consultancy project added.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const deleteConMut = useMutation({
    mutationFn: (id: number) => apiRequest(`/admin/consultancies/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-cons'] }),
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const dash = dashQ.data;
  const placedPct =
    dash && dash.totalStudents > 0
      ? Math.round((dash.placedStudents / dash.totalStudents) * 100)
      : 0;

  return (
    <PortalShell
      portalTitle="CDC Admin Command"
      portalSubtitle={user?.role || 'Placement Cell'}
      userName={user?.name || 'CDC Admin'}
      userDetail={user?.email || ''}
      navItems={NAV_ITEMS}
      activeNav={activeNav}
      onSelectNav={setActiveNav}
      notifications={[
        ...((dash?.pendingInternships ?? 0) > 0
          ? [
              {
                id: 'pend-int',
                title: `${dash?.pendingInternships} Pending Internships`,
                detail: 'Awaiting CDC final approval',
              },
            ]
          : []),
        ...((dash?.pendingCorrections ?? 0) > 0
          ? [
              {
                id: 'pend-corr',
                title: `${dash?.pendingCorrections} Academic Correction Tickets`,
                detail: 'Student CGPA/marks ticket queue',
              },
            ]
          : []),
      ]}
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
        <div className={styles.stack}>
          <KpiGrid>
            <KpiTile
              label="Total Students"
              value={dash?.totalStudents ?? 0}
              hint={`${dash?.totalFaculty ?? 0} faculty guides`}
            />
            <KpiTile
              label="Placed Students"
              value={dash?.placedStudents ?? 0}
              hint={`Rate: ${placedPct}% · Highest: ${dash?.highestLpa ?? 0} LPA`}
            />
            <KpiTile
              label="Active Drives"
              value={dash?.activeDrives ?? 0}
              hint={`Avg Package: ${dash?.avgLpa ?? 0} LPA`}
            />
            <KpiTile
              label="Pending Actions"
              value={
                (dash?.pendingInternships ?? 0) +
                (dash?.pendingCorrections ?? 0) +
                (dash?.pendingDocuments ?? 0)
              }
              hint="Internships, Docs & Tickets"
            />
          </KpiGrid>

          {reportsQ.data && (
            <Card title="Placement Progress & Company Funnel">
              <div className={styles.stack}>
                <div>
                  <div className={styles.row} style={{ justifyContent: 'space-between' }}>
                    <strong>Overall Placement Coverage ({placedPct}%)</strong>
                    <span>
                      {dash?.placedStudents ?? 0} / {dash?.totalStudents ?? 0} students placed
                    </span>
                  </div>
                  <ProgressBar
                    value={dash?.placedStudents ?? 0}
                    max={Math.max(1, dash?.totalStudents ?? 1)}
                  />
                </div>
                <Table>
                  <thead>
                    <tr>
                      <th>Recruiter</th>
                      <th>Tier</th>
                      <th>Applicants</th>
                      <th>Shortlisted</th>
                      <th>Selected</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportsQ.data.companyStats.map((c) => (
                      <tr key={c.id}>
                        <td>{c.name}</td>
                        <td>{c.tier.toUpperCase()}</td>
                        <td>{c.applicants}</td>
                        <td>{c.shortlisted}</td>
                        <td>{c.selected}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            </Card>
          )}
        </div>
      )}

      {activeNav === 'students' && (
        <div className={styles.stack}>
          <Card title="Add Student Profile">
            <div className={styles.formGrid}>
              <Input
                value={newStuReg}
                onChange={(e) => setNewStuReg(e.target.value)}
                placeholder="Reg No (e.g. 22BCE0999)"
              />
              <Input
                value={newStuName}
                onChange={(e) => setNewStuName(e.target.value)}
                placeholder="Full Name"
              />
              <Input
                value={newStuEmail}
                onChange={(e) => setNewStuEmail(e.target.value)}
                placeholder="Institutional Email"
              />
              <Input
                value={newStuBranch}
                onChange={(e) => setNewStuBranch(e.target.value)}
                placeholder="Branch (CSE)"
              />
              <Input
                value={newStuCgpa}
                onChange={(e) => setNewStuCgpa(e.target.value)}
                placeholder="CGPA"
              />
              <Button
                onClick={() => addStudentMut.mutate()}
                disabled={!newStuReg || !newStuName || !newStuEmail}
              >
                Add Student
              </Button>
            </div>
          </Card>

          <Card
            title="Institutional Student Roster"
            action={
              <div className={styles.row}>
                <Select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
                  <option value="ALL">All Branches</option>
                  <option value="CSE">CSE</option>
                  <option value="IT">IT</option>
                  <option value="AIML">AIML</option>
                  <option value="ECE">ECE</option>
                </Select>
                <Input
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search reg no, name..."
                />
              </div>
            }
          >
            <Table>
              <thead>
                <tr>
                  <th>Reg No</th>
                  <th>Name</th>
                  <th>Branch</th>
                  <th>CGPA</th>
                  <th>Assigned Guide</th>
                  <th>Verification</th>
                  <th>Actions</th>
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
                      <Select
                        aria-label={`Assign guide for ${s.regNumber}`}
                        value={s.assignedGuide?.id ?? ''}
                        onChange={(e) =>
                          patchStudentMut.mutate({
                            id: s.id,
                            assignedGuideId: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                      >
                        <option value="">Unassigned</option>
                        {(facultyQ.data ?? []).map((f) => (
                          <option key={f.user.id} value={f.user.id}>
                            {f.user.name}
                          </option>
                        ))}
                      </Select>
                    </td>
                    <td>
                      <Badge tone={s.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}>
                        {s.verificationStatus}
                      </Badge>
                    </td>
                    <td className={styles.row}>
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setEditingStudent(s);
                          setEditCgpa(String(s.currentCgpa));
                          setEditBacklogs(String(s.activeBacklogs));
                          setEditPlacement(s.placementStatus);
                        }}
                      >
                        Edit
                      </Button>
                      {s.verificationStatus !== 'VERIFIED' && (
                        <Button
                          variant="secondary"
                          onClick={() =>
                            patchStudentMut.mutate({ id: s.id, verificationStatus: 'VERIFIED' })
                          }
                        >
                          Verify
                        </Button>
                      )}
                      <Button variant="danger" onClick={() => deleteStudentMut.mutate(s.id)}>
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          <Modal
            open={Boolean(editingStudent)}
            title={
              editingStudent ? `Edit ${editingStudent.user.name} (${editingStudent.regNumber})` : ''
            }
            onClose={() => setEditingStudent(null)}
          >
            {editingStudent && (
              <form
                className={styles.stack}
                onSubmit={(e) => {
                  e.preventDefault();
                  patchStudentMut.mutate({
                    id: editingStudent.id,
                    currentCgpa: Number(editCgpa),
                    activeBacklogs: Number(editBacklogs),
                    placementStatus: editPlacement,
                  });
                }}
              >
                <Field label="Current CGPA">
                  <Input
                    type="number"
                    step="0.01"
                    value={editCgpa}
                    onChange={(e) => setEditCgpa(e.target.value)}
                  />
                </Field>
                <Field label="Active Backlogs">
                  <Input
                    type="number"
                    value={editBacklogs}
                    onChange={(e) => setEditBacklogs(e.target.value)}
                  />
                </Field>
                <Field label="Placement Status">
                  <Select value={editPlacement} onChange={(e) => setEditPlacement(e.target.value)}>
                    <option value="eligible">eligible</option>
                    <option value="placed">placed</option>
                    <option value="higher_studies">higher_studies</option>
                  </Select>
                </Field>
                <Button type="submit" disabled={patchStudentMut.isPending}>
                  Save Changes
                </Button>
              </form>
            )}
          </Modal>
        </div>
      )}

      {activeNav === 'faculty' && (
        <div className={styles.stack}>
          <Card title="Add Faculty Mentor">
            <div className={styles.formGrid}>
              <Input
                value={newFacEmpId}
                onChange={(e) => setNewFacEmpId(e.target.value)}
                placeholder="Employee ID"
              />
              <Input
                value={newFacName}
                onChange={(e) => setNewFacName(e.target.value)}
                placeholder="Full Name"
              />
              <Input
                value={newFacEmail}
                onChange={(e) => setNewFacEmail(e.target.value)}
                placeholder="Faculty Email"
              />
              <Button
                onClick={() => addFacultyMut.mutate()}
                disabled={!newFacEmpId || !newFacName || !newFacEmail}
              >
                Add Faculty Guide
              </Button>
            </div>
          </Card>

          <Card title="Faculty Mentors & Governance Permissions">
            <Table>
              <thead>
                <tr>
                  <th>Emp ID</th>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Mentees</th>
                  <th>Permissions</th>
                </tr>
              </thead>
              <tbody>
                {(facultyQ.data ?? []).map((f) => (
                  <tr key={f.id}>
                    <td>{f.employeeId}</td>
                    <td>{f.user.name}</td>
                    <td>{f.coordinatorRole}</td>
                    <td>{f.user.mentoredStudents.length}</td>
                    <td className={styles.row}>
                      <Button
                        variant={f.canVerifyStudents ? 'primary' : 'secondary'}
                        onClick={() =>
                          toggleFacultyPermMut.mutate({
                            id: f.id,
                            canVerifyStudents: !f.canVerifyStudents,
                          })
                        }
                      >
                        Verify: {f.canVerifyStudents ? 'ON' : 'OFF'}
                      </Button>
                      <Button
                        variant={f.canManageDrives ? 'primary' : 'secondary'}
                        onClick={() =>
                          toggleFacultyPermMut.mutate({
                            id: f.id,
                            canManageDrives: !f.canManageDrives,
                          })
                        }
                      >
                        Drives: {f.canManageDrives ? 'ON' : 'OFF'}
                      </Button>
                      <Button
                        variant={f.portalActive ? 'secondary' : 'danger'}
                        onClick={() =>
                          toggleFacultyPermMut.mutate({ id: f.id, portalActive: !f.portalActive })
                        }
                      >
                        {f.portalActive ? 'Portal Active' : 'Suspended'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>
      )}

      {activeNav === 'drives' && (
        <div className={styles.stack}>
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
                  industry: compIndustry,
                  tier: compTier,
                  roleTitle: compRole,
                  jobType: compJobType,
                  packageLpa: Number(compLpa),
                  minCgpa: Number(compMinCgpa),
                  maxActiveBacklogs: Number(compMaxBacklogs),
                  allowedBranches: compBranches
                    .split(',')
                    .map((s) => s.trim().toUpperCase())
                    .filter(Boolean),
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
                <Field label="Industry">
                  <Input value={compIndustry} onChange={(e) => setCompIndustry(e.target.value)} />
                </Field>
                <Field label="Tier">
                  <Select
                    value={compTier}
                    onChange={(e) => setCompTier(e.target.value as typeof compTier)}
                  >
                    <option value="marquee">Marquee</option>
                    <option value="super_dream">Super Dream</option>
                    <option value="dream">Dream</option>
                    <option value="core">Core</option>
                  </Select>
                </Field>
                <Field label="Opportunity Type">
                  <Select
                    value={compJobType}
                    onChange={(e) => setCompJobType(e.target.value as typeof compJobType)}
                  >
                    <option value="Full-time">Full-time</option>
                    <option value="Internship">Internship</option>
                    <option value="Internship + Full-time">Internship + Full-time</option>
                  </Select>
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
                <Field label="Max Active Backlogs">
                  <Input
                    type="number"
                    value={compMaxBacklogs}
                    onChange={(e) => setCompMaxBacklogs(e.target.value)}
                  />
                </Field>
                <Field label="Allowed Branches (CSV)">
                  <Input value={compBranches} onChange={(e) => setCompBranches(e.target.value)} />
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

          <Card title="Active Recruitment Drives & Eligibility Summaries">
            <Table>
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Roles & Package</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {(companiesQ.data ?? []).map((c) => (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    <td>
                      {c.roles.map((r) => (
                        <div key={r.id} className={styles.row}>
                          <span>
                            {r.roleTitle} ({r.packageLpa} LPA) — {r.status}
                          </span>
                          <Button
                            variant="secondary"
                            onClick={() =>
                              toggleRoleStatusMut.mutate({
                                roleId: r.id,
                                status: r.status === 'open' ? 'closed' : 'open',
                              })
                            }
                          >
                            {r.status === 'open' ? 'Close Role' : 'Reopen Role'}
                          </Button>
                        </div>
                      ))}
                    </td>
                    <td>
                      <Button
                        variant="secondary"
                        onClick={async () => {
                          const summary = await apiRequest<{
                            companyName: string;
                            roleTitle: string;
                            students: Array<{
                              regNumber: string;
                              name: string;
                              status: string;
                              reason: string | null;
                            }>;
                          }>(`/admin/companies/${c.id}/eligibility-summary`);
                          setEligSummary(summary);
                        }}
                      >
                        Check Cohort Eligibility
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          {eligSummary && (
            <Card
              title={`Eligibility Summary: ${eligSummary.companyName} — ${eligSummary.roleTitle}`}
            >
              <Table>
                <thead>
                  <tr>
                    <th>Reg No</th>
                    <th>Student</th>
                    <th>Status</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {eligSummary.students.map((s) => (
                    <tr key={s.regNumber}>
                      <td>{s.regNumber}</td>
                      <td>{s.name}</td>
                      <td>{s.status}</td>
                      <td>{s.reason || 'All criteria satisfied'}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          )}
        </div>
      )}

      {activeNav === 'internships' && (
        <Card title="CDC Internship Coordination & Final Approval">
          <div className={styles.stack}>
            {(internshipsQ.data ?? []).map((i) => (
              <div key={i.id} className={styles.subListItem}>
                <div className={styles.stack}>
                  <strong>
                    {i.studentProfile?.user?.name || i.studentProfile?.regNumber} — {i.companyName}{' '}
                    ({i.roleTitle})
                  </strong>
                  <StepperTimeline
                    steps={[
                      { label: 'Submitted', state: 'done' },
                      {
                        label: 'Guide Review',
                        state: ['PENDING_CDC_APPROVAL', 'APPROVED', 'COMPLETED'].includes(i.status)
                          ? 'done'
                          : i.status === 'REJECTED'
                            ? 'rejected'
                            : 'pending',
                      },
                      {
                        label: 'CDC Final Approval',
                        state: ['APPROVED', 'COMPLETED'].includes(i.status)
                          ? 'done'
                          : i.status === 'REJECTED'
                            ? 'rejected'
                            : 'pending',
                      },
                    ]}
                  />
                </div>
                <div className={styles.row}>
                  <Badge
                    tone={
                      i.status === 'APPROVED' || i.status === 'COMPLETED' ? 'success' : 'warning'
                    }
                  >
                    {i.status}
                  </Badge>
                  <Button
                    onClick={() => reviewInternMut.mutate({ id: i.id, decision: 'APPROVED' })}
                  >
                    Final Approve
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => reviewInternMut.mutate({ id: i.id, decision: 'REJECTED' })}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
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
                  <th>Update Stage</th>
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
                    <td>
                      <Select
                        aria-label={`Stage for application ${a.id}`}
                        value={a.status}
                        onChange={(e) =>
                          updateStageMut.mutate({ id: a.id, status: e.target.value })
                        }
                      >
                        <option value="APPLIED">APPLIED</option>
                        <option value="ASSESSMENT">ASSESSMENT</option>
                        <option value="SHORTLISTED">SHORTLISTED</option>
                        <option value="INTERVIEW">INTERVIEW</option>
                        <option value="SELECTED">SELECTED</option>
                        <option value="REJECTED">REJECTED</option>
                      </Select>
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

      {activeNav === 'notices' && (
        <div className={styles.splitGrid}>
          <Card title="Publish Official CDC Notice">
            <form
              className={styles.stack}
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = NoticeSchema.safeParse({
                  title: noticeTitle,
                  content: noticeContent,
                  targetPortal: noticePortal,
                  priority: noticePriority,
                });
                if (!parsed.success) {
                  setBanner({
                    tone: 'error',
                    message: parsed.error.issues[0]?.message || 'Check notice inputs',
                  });
                  return;
                }
                publishNoticeMut.mutate(parsed.data);
              }}
            >
              <Field label="Target Audience">
                <Select
                  value={noticePortal}
                  onChange={(e) => setNoticePortal(e.target.value as typeof noticePortal)}
                >
                  <option value="all">All Portals (Students & Guides)</option>
                  <option value="student">Students Only</option>
                  <option value="guide">Faculty Guides Only</option>
                </Select>
              </Field>
              <Field label="Priority">
                <Select
                  value={noticePriority}
                  onChange={(e) => setNoticePriority(e.target.value as typeof noticePriority)}
                >
                  <option value="Normal">Normal</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent</option>
                </Select>
              </Field>
              <Field label="Title">
                <Input
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  required
                />
              </Field>
              <Field label="Message">
                <Textarea
                  value={noticeContent}
                  onChange={(e) => setNoticeContent(e.target.value)}
                  rows={4}
                  required
                />
              </Field>
              <Button type="submit" disabled={publishNoticeMut.isPending}>
                Publish Notice
              </Button>
            </form>
          </Card>

          <Card title="Published Notices & Read Receipts">
            <Table>
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Scope</th>
                  <th>Priority</th>
                  <th>Readers</th>
                </tr>
              </thead>
              <tbody>
                {(noticesQ.data ?? []).map((n) => (
                  <tr key={n.id}>
                    <td>{n.title}</td>
                    <td>{n.targetPortal}</td>
                    <td>{n.priority}</td>
                    <td>{n.readCount}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>
      )}

      {activeNav === 'reports' && (
        <div className={styles.stack}>
          <Card
            title="Academic-Year Analytics & Exports"
            action={
              <Select value={reportYear} onChange={(e) => setReportYear(e.target.value)}>
                <option value="ALL">All Academic Years</option>
                <option value="2024-2025">2024-2025</option>
                <option value="2025-2026">2025-2026</option>
                <option value="2026-2027">2026-2027</option>
              </Select>
            }
          >
            {reportsQ.data && (
              <KpiGrid>
                <KpiTile label="Placed" value={reportsQ.data.placementSummary.uniquePlaced} />
                <KpiTile label="Total Offers" value={reportsQ.data.placementSummary.totalOffers} />
                <KpiTile
                  label="Highest CTC"
                  value={`${reportsQ.data.placementSummary.highestLpa} LPA`}
                />
                <KpiTile
                  label="PPO Conversions"
                  value={reportsQ.data.internshipSummary.ppoConversions}
                />
              </KpiGrid>
            )}
          </Card>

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
                  agreementDate: mouAgree,
                  expiryDate: mouExpiry,
                  contactPerson: mouPerson,
                  contactEmail: mouEmail,
                  collaborationType: mouType,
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
              <div className={styles.formGrid}>
                <Input
                  value={mouOrg}
                  onChange={(e) => setMouOrg(e.target.value)}
                  placeholder="Partner Organization"
                  required
                />
                <Input
                  value={mouPerson}
                  onChange={(e) => setMouPerson(e.target.value)}
                  placeholder="Contact Person"
                  required
                />
                <Input
                  type="email"
                  value={mouEmail}
                  onChange={(e) => setMouEmail(e.target.value)}
                  placeholder="Contact Email"
                  required
                />
                <Input
                  value={mouType}
                  onChange={(e) => setMouType(e.target.value)}
                  placeholder="Collaboration Type"
                  required
                />
                <Input type="date" value={mouAgree} onChange={(e) => setMouAgree(e.target.value)} />
                <Input
                  type="date"
                  value={mouExpiry}
                  onChange={(e) => setMouExpiry(e.target.value)}
                />
              </div>
              <Button type="submit">Add MOU</Button>
            </form>
            <Table>
              <thead>
                <tr>
                  <th>Organization</th>
                  <th>Period</th>
                  <th>Type</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {(mousQ.data ?? []).map((m) => (
                  <tr key={m.id}>
                    <td>{m.organizationName}</td>
                    <td>
                      {m.agreementDate} → {m.expiryDate}
                    </td>
                    <td>{m.collaborationType}</td>
                    <td>
                      <Button variant="danger" onClick={() => deleteMouMut.mutate(m.id)}>
                        Delete
                      </Button>
                    </td>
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
                  industryPartner: conPartner,
                  projectTitle: conTitle,
                  facultyCoordinator: conCoord,
                  duration: conDuration,
                  budget: conBudget,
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
                  value={conPartner}
                  onChange={(e) => setConPartner(e.target.value)}
                  placeholder="Industry Partner"
                  required
                />
                <Input
                  value={conTitle}
                  onChange={(e) => setConTitle(e.target.value)}
                  placeholder="Project Title"
                  required
                />
                <Input
                  value={conCoord}
                  onChange={(e) => setConCoord(e.target.value)}
                  placeholder="Faculty Coordinator"
                  required
                />
                <Input
                  value={conDuration}
                  onChange={(e) => setConDuration(e.target.value)}
                  placeholder="Duration"
                />
                <Input
                  value={conBudget}
                  onChange={(e) => setConBudget(e.target.value)}
                  placeholder="Budget"
                />
              </div>
              <Button type="submit">Add Consultancy</Button>
            </form>
            <Table>
              <thead>
                <tr>
                  <th>Partner</th>
                  <th>Project</th>
                  <th>Budget</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {(conQ.data ?? []).map((c) => (
                  <tr key={c.id}>
                    <td>{c.industryPartner}</td>
                    <td>{c.projectTitle}</td>
                    <td>{c.budget}</td>
                    <td>
                      <Button variant="danger" onClick={() => deleteConMut.mutate(c.id)}>
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>
      )}

      {activeNav === 'tracker' && <DsaTrackerPanel isAdmin={true} />}

      {activeNav === 'audit' && (
        <Card title="Immutable Institutional Audit Logs">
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
      )}
    </PortalShell>
  );
}
