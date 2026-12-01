import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Briefcase,
  Building2,
  Calendar,
  Code2,
  FileDown,
  LayoutDashboard,
  MessageSquare,
  UserCheck,
} from 'lucide-react';
import {
  CorrectionRequestSchema,
  InternshipSubmitSchema,
  UpdateSkillsSchema,
  UpdateStudentPersonalSchema,
  type EligibilityEvaluation,
} from '@cdc/shared-types';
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
  Select,
  Table,
  Textarea,
  type NavItemConfig,
} from '../design-kit';
import styles from './PortalViews.module.css';

interface StudentMeResponse {
  id: number;
  regNumber: string;
  fullName: string;
  email: string;
  phone: string;
  dob: string;
  gender: string;
  address: string;
  academicYear: string;
  assignedGuideName: string;
  assignedGuideEmail: string;
  academicRecord: {
    degree: string;
    programme: string;
    branch: string;
    graduationYear: number;
    semester: number;
    currentCgpa: number;
    tenthMarks: number;
    twelfthMarks: number;
    activeBacklogs: number;
    historicalBacklogs: number;
    semesterResults?: Array<{ semester: number; gpa: number; credits?: number }>;
    verificationStatus: string;
  };
  skills?: {
    technicalSkills?: string[];
    nonTechnicalSkills?: string[];
    programmingLanguages?: string[];
    toolsAndTechnologies?: string[];
    achievements?: string[];
  };
  leetcodeUsername?: string;
  documents: Array<{
    id: number;
    name: string;
    category: string;
    fileSize: string;
    verificationStatus: string;
  }>;
  corrections: Array<{
    id: number;
    field: string;
    requestedValue: string;
    status: string;
  }>;
  mentoringRemarks?: Array<{
    id: number;
    authorName: string;
    category: string;
    remark: string;
  }>;
}

interface CompanyRecord {
  id: number;
  name: string;
  industry: string;
  tier: string;
  workLocation: string;
  applicationDeadline: string;
  roles: Array<{
    id: number;
    roleTitle: string;
    packageLpa: number;
    minCgpa: number;
    minTenth?: number;
    minTwelfth?: number;
    maxActiveBacklogs?: number;
    allowedBranches?: string[];
  }>;
}

interface ApplicationRecord {
  id: number;
  status: string;
  nextStage?: string | null;
  company?: { name: string };
  jobRole?: { roleTitle: string; packageLpa: number };
}

interface InternshipRecord {
  id: number;
  track: string;
  companyName: string;
  roleTitle: string;
  durationWeeks: number;
  status: string;
  completionDocName?: string | null;
}

interface NoticeRecord {
  id: number;
  title: string;
  content: string;
  publisherName: string;
  priority: string;
  readByStudentIds?: string[];
}

interface CodingProfileResponse {
  username: string;
  trackingStatus: string;
  totalSolved: number;
  easySolved: number;
  mediumSolved: number;
  hardSolved: number;
  solvedThisWeek: number;
  weeklyTarget: number;
  postedQuestions: Array<{
    id: string;
    title: string;
    difficulty: string;
    leetcodeUrl: string;
    dueDate: string;
    isSolved: boolean;
  }>;
}

interface ChatMsg {
  id: number;
  senderRole: string;
  senderName: string;
  message: string;
  createdAt: string;
}

interface ChatResponse {
  guide: { id: number; name: string; email: string } | null;
  messages: ChatMsg[];
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={17} /> },
  { id: 'profile', label: 'Profile & Dossier', icon: <UserCheck size={17} /> },
  { id: 'drives', label: 'Drives & Eligibility', icon: <Building2 size={17} /> },
  { id: 'internships', label: 'Internships', icon: <Briefcase size={17} /> },
  { id: 'schedule', label: 'Interviews & Calendar', icon: <Calendar size={17} /> },
  { id: 'coding', label: 'Daily Coding DSA', icon: <Code2 size={17} /> },
  { id: 'chat', label: 'Mentor Chat', icon: <MessageSquare size={17} /> },
  { id: 'notices', label: 'Notices & Alerts', icon: <Bell size={17} /> },
];

export function StudentPortalPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [activeNav, setActiveNav] = useState('dashboard');
  const [banner, setBanner] = useState<{
    tone: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [eligibilityResult, setEligibilityResult] = useState<EligibilityEvaluation | null>(null);

  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [techSkillsCsv, setTechSkillsCsv] = useState('');
  const [langsCsv, setLangsCsv] = useState('');
  const [achievementsCsv, setAchievementsCsv] = useState('');
  const [corrField, setCorrField] = useState('currentCgpa');
  const [corrValue, setCorrValue] = useState('');
  const [corrReason, setCorrReason] = useState('');
  const [leetcodeInput, setLeetcodeInput] = useState('');
  const [chatText, setChatText] = useState('');
  const [docCategory, setDocCategory] = useState('Resume');
  const [docFile, setDocFile] = useState<File | null>(null);

  const [intTrack, setIntTrack] = useState<
    'summer_internship' | 'hybrid_internship' | 'semester_internship'
  >('summer_internship');
  const [intCompany, setIntCompany] = useState('');
  const [intRole, setIntRole] = useState('');
  const [intProfile, setIntProfile] = useState('');
  const [intWeeks, setIntWeeks] = useState('8');
  const [intStipend, setIntStipend] = useState('');
  const [intStart, setIntStart] = useState('2026-05-01');
  const [intEnd, setIntEnd] = useState('2026-07-01');

  const meQ = useQuery({
    queryKey: ['student-me'],
    queryFn: () => apiRequest<StudentMeResponse>('/students/me'),
  });
  const companiesQ = useQuery({
    queryKey: ['companies'],
    queryFn: () => apiRequest<CompanyRecord[]>('/companies'),
  });
  const appsQ = useQuery({
    queryKey: ['student-apps'],
    queryFn: () => apiRequest<ApplicationRecord[]>('/applications/my-applications'),
  });
  const internshipsQ = useQuery({
    queryKey: ['student-internships'],
    queryFn: () => apiRequest<InternshipRecord[]>('/internships/my-internships'),
  });
  const noticesQ = useQuery({
    queryKey: ['notices'],
    queryFn: () => apiRequest<NoticeRecord[]>('/notices'),
  });
  const interviewsQ = useQuery({
    queryKey: ['student-interviews'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: number;
          companyName: string;
          roundName: string;
          scheduledDate: string;
          mode: string;
          status: string;
        }>
      >('/interviews'),
  });
  const calendarQ = useQuery({
    queryKey: ['calendar-events'],
    queryFn: () =>
      apiRequest<Array<{ id: number; title: string; date: string; category: string }>>(
        '/calendar/events'
      ),
  });
  const codingQ = useQuery({
    queryKey: ['coding-profile'],
    queryFn: () => apiRequest<CodingProfileResponse>('/coding-challenge/profile'),
  });
  const chatQ = useQuery({
    queryKey: ['student-chat'],
    queryFn: () => apiRequest<ChatResponse>('/chat/messages'),
  });

  const updatePersonalMut = useMutation({
    mutationFn: (payload: { phone?: string; address?: string }) =>
      apiRequest('/students/me/personal', { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-me'] });
      setBanner({ tone: 'success', message: 'Personal contact details updated.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const updateSkillsMut = useMutation({
    mutationFn: (payload: unknown) =>
      apiRequest('/students/me/skills', { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-me'] });
      setBanner({ tone: 'success', message: 'Skills and achievements updated.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const correctionMut = useMutation({
    mutationFn: (payload: {
      field: string;
      currentValue: string;
      requestedValue: string;
      reason: string;
    }) =>
      apiRequest('/students/me/academic-correction', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-me'] });
      setCorrValue('');
      setCorrReason('');
      setBanner({
        tone: 'success',
        message: 'Academic correction request submitted to CDC Admin.',
      });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const uploadDocMut = useMutation({
    mutationFn: async () => {
      if (!docFile) throw new Error('Choose a PDF or image certificate first.');
      const fd = new FormData();
      fd.append('file', docFile);
      fd.append('category', docCategory);
      return apiRequest('/students/me/documents', { method: 'POST', body: fd });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-me'] });
      setDocFile(null);
      setBanner({
        tone: 'success',
        message: 'Certificate uploaded to private storage and queued for Guide review.',
      });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const deleteDocMut = useMutation({
    mutationFn: (id: number) => apiRequest(`/students/me/documents/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-me'] });
      setBanner({ tone: 'success', message: 'Document removed.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const applyDriveMut = useMutation({
    mutationFn: (roleId: number) =>
      apiRequest('/applications', { method: 'POST', body: JSON.stringify({ roleId }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-apps'] });
      setBanner({ tone: 'success', message: 'Application submitted successfully.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const evalEligMut = useMutation({
    mutationFn: (roleId: number) =>
      apiRequest<EligibilityEvaluation>('/eligibility/evaluate', {
        method: 'POST',
        body: JSON.stringify({ roleId }),
      }),
    onSuccess: (data) => setEligibilityResult(data),
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const submitInternMut = useMutation({
    mutationFn: (payload: unknown) =>
      apiRequest('/internships/register', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-internships'] });
      setIntCompany('');
      setIntRole('');
      setIntProfile('');
      setBanner({ tone: 'success', message: 'Internship record submitted to your Faculty Guide.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const completeInternMut = useMutation({
    mutationFn: (id: number) =>
      apiRequest(`/internships/${id}/completion`, {
        method: 'POST',
        body: JSON.stringify({ completionDocName: 'Internship_Completion_Certificate.pdf' }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-internships'] });
      setBanner({
        tone: 'success',
        message: 'Internship marked completed with certificate reference.',
      });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const markNoticeReadMut = useMutation({
    mutationFn: (id: number) => apiRequest(`/notices/${id}/read`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notices'] }),
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const toggleQuestionMut = useMutation({
    mutationFn: (questionId: string) =>
      apiRequest(`/coding-challenge/posted-questions/${questionId}/toggle`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['coding-profile'] }),
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const registerLeetCodeMut = useMutation({
    mutationFn: (username: string) =>
      apiRequest('/coding-challenge/register-username', {
        method: 'POST',
        body: JSON.stringify({ username }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['coding-profile'] });
      qc.invalidateQueries({ queryKey: ['student-me'] });
      setBanner({ tone: 'success', message: 'LeetCode handle verified and saved.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const sendChatMut = useMutation({
    mutationFn: (message: string) =>
      apiRequest('/chat/messages', { method: 'POST', body: JSON.stringify({ message }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-chat'] });
      setChatText('');
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const me = meQ.data;
  const completionPct = me
    ? Math.round(
        ([
          Boolean(me.phone),
          Boolean(me.address),
          me.documents.length > 0,
          Boolean(me.leetcodeUsername),
          (me.skills?.technicalSkills?.length ?? 0) > 0,
        ].filter(Boolean).length /
          5) *
          100
      )
    : 0;

  return (
    <PortalShell
      portalTitle="Student Portal"
      portalSubtitle={me ? `${me.regNumber} · ${me.academicRecord.branch}` : 'Placement Workspace'}
      userName={user?.name || me?.fullName || 'Student'}
      userDetail={me ? `Guide: ${me.assignedGuideName || 'Unassigned'}` : user?.email || ''}
      navItems={NAV_ITEMS}
      activeNav={activeNav}
      onSelectNav={setActiveNav}
      headerActions={
        <Button
          variant="secondary"
          onClick={() =>
            downloadProtectedFile('/students/me/report/pdf', 'cdc-student-dossier.pdf')
          }
        >
          <FileDown size={16} />
          <span>Download Dossier PDF</span>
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
        <>
          <KpiGrid>
            <KpiTile
              label="Current CGPA"
              value={me?.academicRecord.currentCgpa ?? '—'}
              hint={`Completion: ${completionPct}% · Backlogs: ${me?.academicRecord.activeBacklogs ?? 0}`}
            />
            <KpiTile
              label="Verification"
              value={me?.academicRecord.verificationStatus ?? 'Loading'}
              hint={
                me?.assignedGuideName ? `Mentor: ${me.assignedGuideName}` : 'Pending assignment'
              }
            />
            <KpiTile
              label="Drives Applied"
              value={appsQ.data?.length ?? 0}
              hint={`${companiesQ.data?.length ?? 0} active recruiters`}
            />
            <KpiTile
              label="LeetCode Solved"
              value={codingQ.data?.totalSolved ?? 0}
              hint={`Weekly target: ${codingQ.data?.solvedThisWeek ?? 0}/${codingQ.data?.weeklyTarget ?? 7}`}
            />
          </KpiGrid>

          <div className={styles.splitGrid}>
            <Card title="Recent Applications">
              {appsQ.data?.length ? (
                <Table>
                  <thead>
                    <tr>
                      <th>Company</th>
                      <th>Role</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {appsQ.data.map((app) => (
                      <tr key={app.id}>
                        <td>{app.company?.name || 'Company'}</td>
                        <td>{app.jobRole?.roleTitle || 'Role'}</td>
                        <td>
                          <Badge tone={app.status === 'SELECTED' ? 'success' : 'info'}>
                            {app.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              ) : (
                <p className={styles.muted}>No drive applications submitted yet.</p>
              )}
            </Card>

            <Card title="Latest CDC & Guide Notices">
              <div className={styles.stack}>
                {(noticesQ.data ?? []).slice(0, 4).map((n) => (
                  <div key={n.id} className={styles.subListItem}>
                    <div>
                      <strong>{n.title}</strong>
                      <p className={styles.muted}>{n.content}</p>
                    </div>
                    <Badge tone={n.priority === 'URGENT' ? 'danger' : 'info'}>{n.priority}</Badge>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}

      {activeNav === 'profile' && me && (
        <div className={styles.splitGrid}>
          <Card
            title="Personal Contact Information"
            subtitle="Validated via shared @cdc/shared-types Zod schemas"
          >
            <form
              className={styles.stack}
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = UpdateStudentPersonalSchema.safeParse({
                  phone: phone || me.phone,
                  address: address || me.address,
                });
                if (!parsed.success) {
                  setBanner({
                    tone: 'error',
                    message: parsed.error.issues[0]?.message || 'Invalid personal fields',
                  });
                  return;
                }
                updatePersonalMut.mutate(parsed.data);
              }}
            >
              <Field label="Phone Number">
                <Input
                  value={phone || me.phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 9876543210"
                />
              </Field>
              <Field label="Residential Address">
                <Textarea
                  value={address || me.address}
                  onChange={(e) => setAddress(e.target.value)}
                  rows={3}
                />
              </Field>
              <Button type="submit" disabled={updatePersonalMut.isPending}>
                Save Personal Info
              </Button>
            </form>
          </Card>

          <Card
            title="Skills & Professional Summary"
            subtitle="Comma-separated technical skills & languages"
          >
            <form
              className={styles.stack}
              onSubmit={(e) => {
                e.preventDefault();
                const splitCsv = (raw: string, fallback: string[]) =>
                  raw
                    ? raw
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean)
                    : fallback;
                const parsed = UpdateSkillsSchema.safeParse({
                  technicalSkills: splitCsv(techSkillsCsv, me.skills?.technicalSkills ?? []),
                  nonTechnicalSkills: me.skills?.nonTechnicalSkills ?? [],
                  programmingLanguages: splitCsv(langsCsv, me.skills?.programmingLanguages ?? []),
                  toolsAndTechnologies: me.skills?.toolsAndTechnologies ?? [],
                  achievements: splitCsv(achievementsCsv, me.skills?.achievements ?? []),
                });
                if (!parsed.success) {
                  setBanner({ tone: 'error', message: 'Check skills fields' });
                  return;
                }
                updateSkillsMut.mutate(parsed.data);
              }}
            >
              <Field label="Technical Skills">
                <Input
                  value={techSkillsCsv || (me.skills?.technicalSkills ?? []).join(', ')}
                  onChange={(e) => setTechSkillsCsv(e.target.value)}
                  placeholder="React, Node.js, PostgreSQL"
                />
              </Field>
              <Field label="Programming Languages">
                <Input
                  value={langsCsv || (me.skills?.programmingLanguages ?? []).join(', ')}
                  onChange={(e) => setLangsCsv(e.target.value)}
                  placeholder="TypeScript, Python, Java"
                />
              </Field>
              <Field label="Achievements">
                <Input
                  value={achievementsCsv || (me.skills?.achievements ?? []).join(', ')}
                  onChange={(e) => setAchievementsCsv(e.target.value)}
                  placeholder="Smart India Hackathon Finalist"
                />
              </Field>
              <Button type="submit" disabled={updateSkillsMut.isPending}>
                Save Skills Profile
              </Button>
            </form>
          </Card>

          <Card
            title="Academic Dossier & Correction Ticket"
            subtitle="Request CGPA or marksheet correction"
          >
            <p className={styles.muted}>
              10th: {me.academicRecord.tenthMarks}% · 12th: {me.academicRecord.twelfthMarks}% ·
              CGPA: {me.academicRecord.currentCgpa}
            </p>
            <form
              className={styles.stack}
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = CorrectionRequestSchema.safeParse({
                  field: corrField,
                  currentValue: String(me.academicRecord.currentCgpa),
                  requestedValue: corrValue,
                  reason: corrReason,
                });
                if (!parsed.success) {
                  setBanner({
                    tone: 'error',
                    message: parsed.error.issues[0]?.message || 'Check correction fields',
                  });
                  return;
                }
                correctionMut.mutate(parsed.data);
              }}
            >
              <Field label="Field">
                <Select value={corrField} onChange={(e) => setCorrField(e.target.value)}>
                  <option value="currentCgpa">Current CGPA</option>
                  <option value="activeBacklogs">Active Backlogs</option>
                  <option value="tenthMarks">10th Percentage</option>
                </Select>
              </Field>
              <Field label="Requested Value">
                <Input
                  value={corrValue}
                  onChange={(e) => setCorrValue(e.target.value)}
                  placeholder="e.g. 9.05"
                />
              </Field>
              <Field label="Reason & Supporting Note">
                <Textarea
                  value={corrReason}
                  onChange={(e) => setCorrReason(e.target.value)}
                  rows={2}
                />
              </Field>
              <Button type="submit" disabled={correctionMut.isPending}>
                Submit Correction Ticket
              </Button>
            </form>
          </Card>

          <Card
            title="Certificates & Private Document Vault"
            subtitle="Stored in Supabase private bucket or local encrypted vault"
          >
            <div className={styles.stack}>
              <div className={styles.row}>
                <Select value={docCategory} onChange={(e) => setDocCategory(e.target.value)}>
                  <option value="Resume">Resume / CV</option>
                  <option value="Semester Marksheet">Semester Marksheet</option>
                  <option value="Internship Certificate">Internship Certificate</option>
                </Select>
                <Input
                  type="file"
                  aria-label="Certificate file"
                  onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                />
                <Button
                  onClick={() => uploadDocMut.mutate()}
                  disabled={uploadDocMut.isPending || !docFile}
                >
                  Upload Certificate
                </Button>
              </div>
              <Table>
                <thead>
                  <tr>
                    <th>Document</th>
                    <th>Category</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {me.documents.map((doc) => (
                    <tr key={doc.id}>
                      <td>{doc.name}</td>
                      <td>{doc.category}</td>
                      <td>
                        <Badge tone={doc.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}>
                          {doc.verificationStatus}
                        </Badge>
                      </td>
                      <td className={styles.row}>
                        <Button
                          variant="secondary"
                          onClick={() =>
                            downloadProtectedFile(`/documents/${doc.id}/file`, doc.name)
                          }
                        >
                          Download
                        </Button>
                        <Button variant="danger" onClick={() => deleteDocMut.mutate(doc.id)}>
                          Delete
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          </Card>
        </div>
      )}

      {activeNav === 'drives' && (
        <div className={styles.stack}>
          {eligibilityResult && (
            <Card title={`Eligibility Evaluation: ${eligibilityResult.overallStatus}`}>
              <div className={styles.stack}>
                <div className={styles.row}>
                  <Badge
                    tone={eligibilityResult.overallStatus === 'ELIGIBLE' ? 'success' : 'danger'}
                  >
                    {eligibilityResult.overallStatus}
                  </Badge>
                  {eligibilityResult.summaryReason && (
                    <span className={styles.muted}>{eligibilityResult.summaryReason}</span>
                  )}
                </div>
                <div className={styles.pillList}>
                  {Object.entries(eligibilityResult.criteria).map(([key, c]) => (
                    <span key={key} className={styles.pill}>
                      {c.label}: {c.passed ? 'Pass' : 'Fail'} ({c.studentValue} vs {c.requiredValue}
                      )
                    </span>
                  ))}
                </div>
              </div>
            </Card>
          )}

          {(companiesQ.data ?? []).map((company) => (
            <Card
              key={company.id}
              title={`${company.name} — ${company.industry}`}
              subtitle={`Tier: ${company.tier.toUpperCase()} · Location: ${company.workLocation} · Deadline: ${company.applicationDeadline}`}
            >
              <Table>
                <thead>
                  <tr>
                    <th>Role</th>
                    <th>Package (LPA)</th>
                    <th>Min CGPA</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {company.roles.map((role) => (
                    <tr key={role.id}>
                      <td>{role.roleTitle}</td>
                      <td>{role.packageLpa} LPA</td>
                      <td>{role.minCgpa}</td>
                      <td className={styles.row}>
                        <Button variant="secondary" onClick={() => evalEligMut.mutate(role.id)}>
                          Check Eligibility
                        </Button>
                        <Button onClick={() => applyDriveMut.mutate(role.id)}>Apply</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          ))}
        </div>
      )}

      {activeNav === 'internships' && (
        <div className={styles.splitGrid}>
          <Card title="Register Internship Track">
            <form
              className={styles.stack}
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = InternshipSubmitSchema.safeParse({
                  track: intTrack,
                  companyName: intCompany,
                  roleTitle: intRole,
                  workProfile: intProfile,
                  durationWeeks: Number(intWeeks),
                  stipend: intStipend || undefined,
                  mode: 'Hybrid',
                  startDate: intStart,
                  endDate: intEnd,
                });
                if (!parsed.success) {
                  setBanner({
                    tone: 'error',
                    message: parsed.error.issues[0]?.message || 'Check internship form',
                  });
                  return;
                }
                submitInternMut.mutate(parsed.data);
              }}
            >
              <Field label="Track">
                <Select
                  value={intTrack}
                  onChange={(e) => setIntTrack(e.target.value as typeof intTrack)}
                >
                  <option value="summer_internship">Summer Internship</option>
                  <option value="hybrid_internship">Hybrid Internship</option>
                  <option value="semester_internship">Semester Long Internship</option>
                </Select>
              </Field>
              <Field label="Company Name">
                <Input
                  value={intCompany}
                  onChange={(e) => setIntCompany(e.target.value)}
                  required
                />
              </Field>
              <Field label="Role Title">
                <Input value={intRole} onChange={(e) => setIntRole(e.target.value)} required />
              </Field>
              <Field label="Work Profile">
                <Textarea
                  value={intProfile}
                  onChange={(e) => setIntProfile(e.target.value)}
                  rows={2}
                  required
                />
              </Field>
              <div className={styles.formGrid}>
                <Field label="Duration (Weeks)">
                  <Input
                    type="number"
                    value={intWeeks}
                    onChange={(e) => setIntWeeks(e.target.value)}
                  />
                </Field>
                <Field label="Stipend">
                  <Input
                    value={intStipend}
                    onChange={(e) => setIntStipend(e.target.value)}
                    placeholder="INR 35,000/mo"
                  />
                </Field>
                <Field label="Start Date">
                  <Input
                    type="date"
                    value={intStart}
                    onChange={(e) => setIntStart(e.target.value)}
                  />
                </Field>
                <Field label="End Date">
                  <Input type="date" value={intEnd} onChange={(e) => setIntEnd(e.target.value)} />
                </Field>
              </div>
              <Button type="submit" disabled={submitInternMut.isPending}>
                Submit Internship Registration
              </Button>
            </form>
          </Card>

          <Card title="My Internship Submissions">
            <Table>
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {(internshipsQ.data ?? []).map((i) => (
                  <tr key={i.id}>
                    <td>{i.companyName}</td>
                    <td>{i.roleTitle}</td>
                    <td>
                      <Badge
                        tone={
                          i.status === 'APPROVED' || i.status === 'COMPLETED'
                            ? 'success'
                            : 'warning'
                        }
                      >
                        {i.status}
                      </Badge>
                    </td>
                    <td>
                      {i.status === 'APPROVED' && (
                        <Button variant="secondary" onClick={() => completeInternMut.mutate(i.id)}>
                          Mark Completed
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>
      )}

      {activeNav === 'schedule' && (
        <div className={styles.splitGrid}>
          <Card title="Scheduled Interviews">
            <Table>
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Round</th>
                  <th>Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(interviewsQ.data ?? []).map((iv) => (
                  <tr key={iv.id}>
                    <td>{iv.companyName}</td>
                    <td>{iv.roundName}</td>
                    <td>{iv.scheduledDate}</td>
                    <td>
                      <Badge tone="info">{iv.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          <Card title="CDC Recruitment Calendar">
            <Table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Date</th>
                  <th>Type</th>
                </tr>
              </thead>
              <tbody>
                {(calendarQ.data ?? []).map((ev) => (
                  <tr key={ev.id}>
                    <td>{ev.title}</td>
                    <td>{ev.date}</td>
                    <td>{ev.category}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>
      )}

      {activeNav === 'coding' && codingQ.data && (
        <div className={styles.stack}>
          <Card
            title="LeetCode Handle & Verification"
            subtitle={`Tracking status: ${codingQ.data.trackingStatus}`}
          >
            <div className={styles.row}>
              <Input
                value={leetcodeInput || codingQ.data.username}
                onChange={(e) => setLeetcodeInput(e.target.value)}
                placeholder="LeetCode handle or profile URL"
              />
              <Button
                onClick={() => registerLeetCodeMut.mutate(leetcodeInput || codingQ.data.username)}
                disabled={registerLeetCodeMut.isPending}
              >
                Verify & Save Handle
              </Button>
            </div>
          </Card>

          <Card title="Assigned DSA Challenge Questions">
            <Table>
              <thead>
                <tr>
                  <th>Problem</th>
                  <th>Difficulty</th>
                  <th>Due</th>
                  <th>Progress</th>
                </tr>
              </thead>
              <tbody>
                {codingQ.data.postedQuestions.map((q) => (
                  <tr key={q.id}>
                    <td>
                      <a href={q.leetcodeUrl} target="_blank" rel="noreferrer">
                        {q.title}
                      </a>
                    </td>
                    <td>{q.difficulty}</td>
                    <td>{q.dueDate}</td>
                    <td>
                      <Button
                        variant={q.isSolved ? 'secondary' : 'primary'}
                        onClick={() => toggleQuestionMut.mutate(q.id)}
                      >
                        {q.isSolved ? 'Solved ✓' : 'Mark Solved'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>
      )}

      {activeNav === 'chat' && (
        <Card
          title="1-to-1 Faculty Mentor Conversation"
          subtitle={chatQ.data?.guide ? `Mentor: ${chatQ.data.guide.name}` : undefined}
        >
          <div className={styles.stack}>
            <div className={styles.chatBox}>
              {(chatQ.data?.messages ?? []).map((m) => (
                <div
                  key={m.id}
                  className={`${styles.bubble} ${m.senderRole === 'STUDENT' ? styles.bubbleSelf : styles.bubblePeer}`}
                >
                  <div className={styles.bubbleMeta}>{m.senderName}</div>
                  <div>{m.message}</div>
                </div>
              ))}
            </div>
            <form
              className={styles.row}
              onSubmit={(e) => {
                e.preventDefault();
                if (!chatText.trim()) return;
                sendChatMut.mutate(chatText.trim());
              }}
            >
              <Input
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Write a message to your faculty mentor..."
              />
              <Button type="submit" disabled={sendChatMut.isPending}>
                Send Message
              </Button>
            </form>
          </div>
        </Card>
      )}

      {activeNav === 'notices' && (
        <Card title="CDC Announcements & Mentor Instructions">
          <div className={styles.stack}>
            {(noticesQ.data ?? []).map((n) => {
              const isRead =
                Array.isArray(n.readByStudentIds) && me
                  ? n.readByStudentIds.includes(String(me.id))
                  : false;
              return (
                <div key={n.id} className={styles.subListItem}>
                  <div>
                    <strong>{n.title}</strong>
                    <p className={styles.muted}>
                      Published by {n.publisherName} — {n.content}
                    </p>
                  </div>
                  <div className={styles.row}>
                    <Badge tone={n.priority === 'URGENT' ? 'danger' : 'info'}>{n.priority}</Badge>
                    {!isRead && (
                      <Button variant="secondary" onClick={() => markNoticeReadMut.mutate(n.id)}>
                        Mark Read
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </PortalShell>
  );
}
