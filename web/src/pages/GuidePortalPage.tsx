import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  BellRing,
  Briefcase,
  Code2,
  FileCheck2,
  LayoutDashboard,
  MessageSquare,
  Users,
} from 'lucide-react';
import { NoticeSchema } from '@cdc/shared-types';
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
  PortalShell,
  Select,
  StepperTimeline,
  Table,
  Textarea,
  type NavItemConfig,
} from '../design-kit';
import styles from './PortalViews.module.css';

interface GuideDashboardResponse {
  mentees: Array<{
    id: number;
    regNumber: string;
    branch: string;
    currentCgpa: number;
    activeBacklogs: number;
    verificationStatus: string;
    placementStatus: string;
    user: { id: number; name: string; email: string };
    documents: Array<{ id: number; verificationStatus: string }>;
  }>;
  documents: Array<{
    id: number;
    name: string;
    category: string;
    verificationStatus: string;
    studentProfile?: { regNumber: string; user?: { name: string } };
  }>;
}

interface GuideInternship {
  id: number;
  companyName: string;
  roleTitle: string;
  workProfile?: string;
  durationWeeks?: number;
  track: string;
  status: string;
  studentProfile?: { regNumber: string; user?: { name: string } };
}

interface ChatThread {
  studentProfileId: number;
  regNumber: string;
  name: string;
  branch: string;
  unreadCount: number;
  lastMessage: string | null;
}

interface GuideStudentChatResponse {
  messages: Array<{ id: number; senderRole: string; senderName: string; message: string }>;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Mentor Overview', icon: <LayoutDashboard size={17} /> },
  { id: 'mentees', label: 'Mentee Profiles & Dossier', icon: <Users size={17} /> },
  { id: 'documents', label: 'Doc Verification', icon: <FileCheck2 size={17} /> },
  { id: 'internships', label: 'Internship Reviews', icon: <Briefcase size={17} /> },
  { id: 'chat', label: 'Mentor Chat & Broadcast', icon: <MessageSquare size={17} /> },
  { id: 'notices', label: 'Broadcast Notices', icon: <BellRing size={17} /> },
  { id: 'tracker', label: 'HOD DSA Tracker', icon: <Code2 size={17} /> },
];

export function GuidePortalPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [activeNav, setActiveNav] = useState('dashboard');
  const [banner, setBanner] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [menteeSearch, setMenteeSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [remarkText, setRemarkText] = useState('');
  const [remarkConfidential, setRemarkConfidential] = useState(true);
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [chatMessage, setChatMessage] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeContent, setNoticeContent] = useState('');
  const [noticePriority, setNoticePriority] = useState<'Normal' | 'High' | 'Urgent'>('High');
  const [noticeTargetStudent, setNoticeTargetStudent] = useState('');

  const dashQ = useQuery({
    queryKey: ['guide-dashboard'],
    queryFn: () => apiRequest<GuideDashboardResponse>('/guide/dashboard'),
  });
  const internshipsQ = useQuery({
    queryKey: ['guide-internships'],
    queryFn: () => apiRequest<GuideInternship[]>('/guide/internships'),
  });
  const threadsQ = useQuery({
    queryKey: ['guide-threads'],
    queryFn: () => apiRequest<ChatThread[]>('/guide/chat/threads'),
  });
  const noticesQ = useQuery({
    queryKey: ['guide-notices'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: number;
          title: string;
          priority: string;
          readCount: number;
          targetCount: number;
        }>
      >('/guide/notices'),
  });

  const mentees = dashQ.data?.mentees ?? [];
  const selectedMenteeId =
    selectedStudentId ?? mentees[0]?.id ?? threadsQ.data?.[0]?.studentProfileId ?? null;

  const menteeDetailQ = useQuery({
    queryKey: ['guide-mentee-detail', selectedMenteeId],
    enabled: Boolean(selectedMenteeId) && activeNav === 'mentees',
    queryFn: () =>
      apiRequest<{
        student: {
          regNumber: string;
          branch: string;
          currentCgpa: number;
          tenthPercentage?: number;
          twelfthPercentage?: number;
          activeBacklogs: number;
          skills?: { technicalSkills?: string[]; programmingLanguages?: string[] };
          user: { name: string; email: string };
          documents: Array<{
            id: number;
            name: string;
            category: string;
            verificationStatus: string;
          }>;
          applications: Array<{
            id: number;
            status: string;
            company: { name: string };
            jobRole?: { roleTitle: string };
          }>;
          internships: Array<{
            id: number;
            companyName: string;
            roleTitle: string;
            status: string;
          }>;
          mentoringRemarks: Array<{
            id: number;
            remark: string;
            isConfidential: boolean;
            authorName: string;
          }>;
        };
      }>(`/guide/students/${selectedMenteeId}`),
  });

  const studentChatQ = useQuery({
    queryKey: ['guide-chat', selectedMenteeId],
    enabled: Boolean(selectedMenteeId) && activeNav === 'chat',
    queryFn: () => apiRequest<GuideStudentChatResponse>(`/guide/students/${selectedMenteeId}/chat`),
  });

  const verifyDocMut = useMutation({
    mutationFn: (payload: { docId: number; status: 'VERIFIED' | 'REJECTED' }) =>
      apiRequest(`/documents/${payload.docId}/verification`, {
        method: 'PATCH',
        body: JSON.stringify({ status: payload.status }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['guide-dashboard'] });
      setBanner({ tone: 'success', message: 'Document verification status updated.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const reviewInternMut = useMutation({
    mutationFn: (payload: {
      id: number;
      decision: 'APPROVED' | 'REJECTED' | 'CHANGES_REQUESTED';
    }) =>
      apiRequest(`/internships/${payload.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision: payload.decision, remarks: reviewRemarks || undefined }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['guide-internships'] });
      setReviewRemarks('');
      setBanner({ tone: 'success', message: 'Internship review recorded.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const remarkMut = useMutation({
    mutationFn: (payload: { studentId: number; remark: string }) =>
      apiRequest(`/guide/students/${payload.studentId}/remarks`, {
        method: 'POST',
        body: JSON.stringify({ remark: payload.remark, isConfidential: remarkConfidential }),
      }),
    onSuccess: () => {
      setRemarkText('');
      qc.invalidateQueries({ queryKey: ['guide-mentee-detail', selectedMenteeId] });
      setBanner({ tone: 'success', message: 'Mentoring remark saved.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const sendDirectChatMut = useMutation({
    mutationFn: (payload: { studentId: number; message: string }) =>
      apiRequest(`/guide/students/${payload.studentId}/chat`, {
        method: 'POST',
        body: JSON.stringify({ message: payload.message }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['guide-chat', selectedMenteeId] });
      qc.invalidateQueries({ queryKey: ['guide-threads'] });
      setChatMessage('');
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const broadcastChatMut = useMutation({
    mutationFn: (message: string) =>
      apiRequest<{ sentCount: number }>('/guide/chat/broadcast', {
        method: 'POST',
        body: JSON.stringify({ message }),
      }),
    onSuccess: (data) => {
      setBroadcastMessage('');
      qc.invalidateQueries({ queryKey: ['guide-threads'] });
      setBanner({
        tone: 'success',
        message: `Broadcast delivered to ${data.sentCount} assigned mentees.`,
      });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const publishNoticeMut = useMutation({
    mutationFn: (payload: unknown) =>
      apiRequest('/guide/notices', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setNoticeTitle('');
      setNoticeContent('');
      qc.invalidateQueries({ queryKey: ['guide-notices'] });
      setBanner({ tone: 'success', message: 'Notice published to assigned mentee(s).' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const pendingDocs = dashQ.data?.documents ?? [];
  const verifiedMentees = mentees.filter((m) => m.verificationStatus === 'VERIFIED').length;
  const filteredMentees = mentees.filter((m) => {
    const q = menteeSearch.trim().toLowerCase();
    return !q || m.regNumber.toLowerCase().includes(q) || m.user.name.toLowerCase().includes(q);
  });

  return (
    <PortalShell
      portalTitle="Faculty Guide Portal"
      portalSubtitle={user?.department ? `${user.department} Department` : 'Academic Mentoring'}
      userName={user?.name || 'Faculty Guide'}
      userDetail={user?.email || ''}
      navItems={NAV_ITEMS}
      activeNav={activeNav}
      onSelectNav={setActiveNav}
      notifications={pendingDocs.map((d) => ({
        id: String(d.id),
        title: `Pending Doc: ${d.name}`,
        detail: `${d.studentProfile?.user?.name || 'Mentee'} · ${d.category}`,
      }))}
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
              label="Assigned Mentees"
              value={mentees.length}
              hint={`${verifiedMentees} verified profiles`}
            />
            <KpiTile label="Pending Documents" value={pendingDocs.length} />
            <KpiTile
              label="Internship Queue"
              value={
                (internshipsQ.data ?? []).filter((i) => i.status === 'PENDING_GUIDE_REVIEW').length
              }
              hint={`${internshipsQ.data?.length ?? 0} total submissions`}
            />
            <KpiTile
              label="Unread Student Messages"
              value={(threadsQ.data ?? []).reduce((s, t) => s + t.unreadCount, 0)}
            />
          </KpiGrid>

          <Card title="Mentee Readiness Summary">
            <Table>
              <thead>
                <tr>
                  <th>Reg No</th>
                  <th>Name</th>
                  <th>CGPA / Backlogs</th>
                  <th>Verification</th>
                  <th>Placement</th>
                </tr>
              </thead>
              <tbody>
                {mentees.map((m) => (
                  <tr key={m.id}>
                    <td>{m.regNumber}</td>
                    <td>{m.user.name}</td>
                    <td>
                      {m.currentCgpa} / {m.activeBacklogs}
                    </td>
                    <td>
                      <Badge tone={m.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}>
                        {m.verificationStatus}
                      </Badge>
                    </td>
                    <td>{m.placementStatus}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>
      )}

      {activeNav === 'mentees' && (
        <div className={styles.splitGrid}>
          <Card
            title="Assigned Student Mentees"
            action={
              <Input
                value={menteeSearch}
                onChange={(e) => setMenteeSearch(e.target.value)}
                placeholder="Search reg no or name..."
              />
            }
          >
            <Table>
              <thead>
                <tr>
                  <th>Reg No</th>
                  <th>Name</th>
                  <th>CGPA</th>
                  <th>Inspect</th>
                </tr>
              </thead>
              <tbody>
                {filteredMentees.map((m) => (
                  <tr key={m.id}>
                    <td>{m.regNumber}</td>
                    <td>{m.user.name}</td>
                    <td>{m.currentCgpa}</td>
                    <td>
                      <Button variant="secondary" onClick={() => setSelectedStudentId(m.id)}>
                        View Dossier
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          <Card title="Mentee Dossier & Confidential Remarks">
            <div className={styles.stack}>
              {menteeDetailQ.data?.student && (
                <>
                  <div className={styles.subListItem}>
                    <div>
                      <strong>
                        {menteeDetailQ.data.student.user.name} (
                        {menteeDetailQ.data.student.regNumber})
                      </strong>
                      <p className={styles.muted}>
                        {menteeDetailQ.data.student.branch} · CGPA{' '}
                        {menteeDetailQ.data.student.currentCgpa} · Backlogs{' '}
                        {menteeDetailQ.data.student.activeBacklogs}
                      </p>
                      <p className={styles.muted}>
                        Skills:{' '}
                        {(menteeDetailQ.data.student.skills?.technicalSkills ?? []).join(', ') ||
                          'None added'}
                      </p>
                      <p className={styles.muted}>
                        Applications: {menteeDetailQ.data.student.applications.length} ·
                        Internships: {menteeDetailQ.data.student.internships.length} · Documents:{' '}
                        {menteeDetailQ.data.student.documents.length}
                      </p>
                    </div>
                  </div>
                  {menteeDetailQ.data.student.mentoringRemarks.map((rm) => (
                    <div key={rm.id} className={styles.subListItem}>
                      <span>{rm.remark}</span>
                      <Badge tone={rm.isConfidential ? 'warning' : 'info'}>
                        {rm.isConfidential ? 'Confidential' : 'Shared'}
                      </Badge>
                    </div>
                  ))}
                </>
              )}
              <Field label="Visibility">
                <Select
                  value={remarkConfidential ? 'confidential' : 'student'}
                  onChange={(e) => setRemarkConfidential(e.target.value === 'confidential')}
                >
                  <option value="confidential">Confidential (Faculty & CDC Admin Only)</option>
                  <option value="student">Shared with Student</option>
                </Select>
              </Field>
              <Field label="Add Mentoring Remark">
                <Textarea
                  value={remarkText}
                  onChange={(e) => setRemarkText(e.target.value)}
                  rows={2}
                />
              </Field>
              <Button
                onClick={() =>
                  selectedMenteeId &&
                  remarkMut.mutate({ studentId: selectedMenteeId, remark: remarkText })
                }
                disabled={!selectedMenteeId || !remarkText.trim()}
              >
                Save Remark
              </Button>
            </div>
          </Card>
        </div>
      )}

      {activeNav === 'documents' && (
        <Card title="Pending Student Certificate Verifications">
          <Table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Document</th>
                <th>Category</th>
                <th>Decision</th>
              </tr>
            </thead>
            <tbody>
              {pendingDocs.map((d) => (
                <tr key={d.id}>
                  <td>
                    {d.studentProfile?.user?.name || d.studentProfile?.regNumber || 'Student'}
                  </td>
                  <td>{d.name}</td>
                  <td>{d.category}</td>
                  <td className={styles.row}>
                    <Button
                      variant="secondary"
                      onClick={() => downloadProtectedFile(`/documents/${d.id}/file`, d.name)}
                    >
                      Inspect
                    </Button>
                    <Button
                      onClick={() => verifyDocMut.mutate({ docId: d.id, status: 'VERIFIED' })}
                    >
                      Verify
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => verifyDocMut.mutate({ docId: d.id, status: 'REJECTED' })}
                    >
                      Reject
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      {activeNav === 'internships' && (
        <Card title="Internship Track Approvals">
          <div className={styles.stack}>
            <Field label="Review Remarks (included on next decision)">
              <Input
                value={reviewRemarks}
                onChange={(e) => setReviewRemarks(e.target.value)}
                placeholder="Note for student / CDC coordinator..."
              />
            </Field>
            {(internshipsQ.data ?? []).map((item) => (
              <div key={item.id} className={styles.subListItem}>
                <div className={styles.stack}>
                  <strong>
                    {item.studentProfile?.user?.name || item.studentProfile?.regNumber} —{' '}
                    {item.companyName} ({item.roleTitle})
                  </strong>
                  <p className={styles.muted}>{item.workProfile}</p>
                  <StepperTimeline
                    steps={[
                      { label: 'Submitted', state: 'done' },
                      {
                        label: 'Guide Review',
                        state: ['PENDING_CDC_APPROVAL', 'APPROVED', 'COMPLETED'].includes(
                          item.status
                        )
                          ? 'done'
                          : item.status === 'REJECTED'
                            ? 'rejected'
                            : 'pending',
                      },
                      {
                        label: 'CDC Approval',
                        state: ['APPROVED', 'COMPLETED'].includes(item.status) ? 'done' : 'pending',
                      },
                    ]}
                  />
                </div>
                <div className={styles.row}>
                  <Button
                    onClick={() => reviewInternMut.mutate({ id: item.id, decision: 'APPROVED' })}
                  >
                    Approve
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      reviewInternMut.mutate({ id: item.id, decision: 'CHANGES_REQUESTED' })
                    }
                  >
                    Request Info
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => reviewInternMut.mutate({ id: item.id, decision: 'REJECTED' })}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {activeNav === 'chat' && (
        <div className={styles.splitGrid}>
          <Card title="1-to-1 Mentee Thread">
            <div className={styles.stack}>
              <Select
                value={selectedMenteeId ?? ''}
                onChange={(e) => setSelectedStudentId(Number(e.target.value))}
              >
                {(threadsQ.data ?? []).map((t) => (
                  <option key={t.studentProfileId} value={t.studentProfileId}>
                    {t.regNumber} — {t.name} ({t.unreadCount} unread)
                  </option>
                ))}
              </Select>
              <div className={styles.chatBox}>
                {(studentChatQ.data?.messages ?? []).map((msg) => (
                  <div
                    key={msg.id}
                    className={`${styles.bubble} ${msg.senderRole === 'GUIDE' ? styles.bubbleSelf : styles.bubblePeer}`}
                  >
                    <div className={styles.bubbleMeta}>{msg.senderName}</div>
                    <div>{msg.message}</div>
                  </div>
                ))}
              </div>
              <div className={styles.row}>
                <Input
                  value={chatMessage}
                  onChange={(e) => setChatMessage(e.target.value)}
                  placeholder="Message selected student..."
                />
                <Button
                  onClick={() =>
                    selectedMenteeId &&
                    chatMessage.trim() &&
                    sendDirectChatMut.mutate({
                      studentId: selectedMenteeId,
                      message: chatMessage.trim(),
                    })
                  }
                >
                  Send
                </Button>
              </div>
            </div>
          </Card>

          <Card title="Broadcast Chat to All Assigned Students">
            <div className={styles.stack}>
              <Textarea
                value={broadcastMessage}
                onChange={(e) => setBroadcastMessage(e.target.value)}
                rows={4}
                placeholder="Send a direct message to all assigned mentees..."
              />
              <Button
                onClick={() =>
                  broadcastMessage.trim() && broadcastChatMut.mutate(broadcastMessage.trim())
                }
                disabled={!broadcastMessage.trim() || broadcastChatMut.isPending}
              >
                Broadcast to All Mentees
              </Button>
            </div>
          </Card>
        </div>
      )}

      {activeNav === 'notices' && (
        <div className={styles.splitGrid}>
          <Card title="Publish Notice to Assigned Mentees">
            <form
              className={styles.stack}
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = NoticeSchema.safeParse({
                  title: noticeTitle,
                  content: noticeContent,
                  priority: noticePriority,
                  targetPortal: 'student',
                  targetStudentProfileId: noticeTargetStudent ? Number(noticeTargetStudent) : null,
                });
                if (!parsed.success) {
                  setBanner({
                    tone: 'error',
                    message: parsed.error.issues[0]?.message || 'Check notice inputs.',
                  });
                  return;
                }
                publishNoticeMut.mutate(parsed.data);
              }}
            >
              <Field label="Recipient Scope">
                <Select
                  value={noticeTargetStudent}
                  onChange={(e) => setNoticeTargetStudent(e.target.value)}
                >
                  <option value="">All Assigned Mentees</option>
                  {mentees.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.regNumber} — {m.user.name}
                    </option>
                  ))}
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
              <Field label="Notice Title">
                <Input
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  required
                />
              </Field>
              <Field label="Notice Details">
                <Textarea
                  value={noticeContent}
                  onChange={(e) => setNoticeContent(e.target.value)}
                  rows={4}
                  required
                />
              </Field>
              <Button type="submit" disabled={publishNoticeMut.isPending}>
                Publish Broadcast Notice
              </Button>
            </form>
          </Card>

          <Card title="Published Notice History & Read Status">
            <Table>
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Priority</th>
                  <th>Read Status</th>
                </tr>
              </thead>
              <tbody>
                {(noticesQ.data ?? []).map((n) => (
                  <tr key={n.id}>
                    <td>{n.title}</td>
                    <td>{n.priority}</td>
                    <td>
                      {n.readCount}/{n.targetCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>
      )}

      {activeNav === 'tracker' && <DsaTrackerPanel isAdmin={false} />}
    </PortalShell>
  );
}
