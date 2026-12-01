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

interface GuideDashboardResponse {
  mentees: Array<{
    id: number;
    regNumber: string;
    branch: string;
    currentCgpa: number;
    verificationStatus: string;
    placementStatus: string;
    user: { id: number; name: string; email: string };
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

interface TrackerResponse {
  hodView: Array<{
    studentProfileId: number;
    regNumber: string;
    name: string;
    leetcodeUsername: string;
    status: string;
    total: number;
    thisWeek: number;
    postedDone: number;
    postedTotal: number;
  }>;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Mentor Overview', icon: <LayoutDashboard size={17} /> },
  { id: 'mentees', label: 'Mentee Roster', icon: <Users size={17} /> },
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

  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [remarkText, setRemarkText] = useState('');
  const [remarkConfidential, setRemarkConfidential] = useState(true);
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [chatMessage, setChatMessage] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeContent, setNoticeContent] = useState('');
  const [noticeTargetStudent, setNoticeTargetStudent] = useState('');
  const [qUrl, setQUrl] = useState('');
  const [qDue, setQDue] = useState('2026-12-31');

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
  const trackerQ = useQuery({
    queryKey: ['guide-tracker'],
    queryFn: () => apiRequest<TrackerResponse>('/coding-challenge/tracker'),
  });

  const selectedChatId = selectedStudentId ?? threadsQ.data?.[0]?.studentProfileId ?? null;

  const menteeDetailQ = useQuery({
    queryKey: ['guide-mentee-detail', selectedChatId],
    enabled: Boolean(selectedChatId) && activeNav === 'mentees',
    queryFn: () =>
      apiRequest<{
        student: {
          regNumber: string;
          branch: string;
          currentCgpa: number;
          activeBacklogs: number;
          user: { name: string; email: string };
          applications: Array<{ id: number; status: string; company: { name: string } }>;
          mentoringRemarks: Array<{
            id: number;
            remark: string;
            isConfidential: boolean;
            authorName: string;
          }>;
        };
      }>(`/guide/students/${selectedChatId}`),
  });

  const studentChatQ = useQuery({
    queryKey: ['guide-chat', selectedChatId],
    enabled: Boolean(selectedChatId),
    queryFn: () => apiRequest<GuideStudentChatResponse>(`/guide/students/${selectedChatId}/chat`),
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
      qc.invalidateQueries({ queryKey: ['guide-mentee-detail', selectedChatId] });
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
      qc.invalidateQueries({ queryKey: ['guide-chat', selectedChatId] });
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
    mutationFn: () =>
      apiRequest('/guide/notices', {
        method: 'POST',
        body: JSON.stringify({
          title: noticeTitle,
          content: noticeContent,
          priority: 'HIGH',
          targetPortal: 'student',
          ...(noticeTargetStudent ? { targetStudentProfileId: Number(noticeTargetStudent) } : {}),
        }),
      }),
    onSuccess: () => {
      setNoticeTitle('');
      setNoticeContent('');
      qc.invalidateQueries({ queryKey: ['guide-notices'] });
      setBanner({ tone: 'success', message: 'Notice broadcasted to assigned mentee(s).' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const postQuestionMut = useMutation({
    mutationFn: () =>
      apiRequest('/coding-challenge/questions', {
        method: 'POST',
        body: JSON.stringify({ leetcodeUrl: qUrl, dueDate: qDue }),
      }),
    onSuccess: () => {
      setQUrl('');
      qc.invalidateQueries({ queryKey: ['guide-tracker'] });
      setBanner({ tone: 'success', message: 'Coding question assigned cleanly.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const syncPendingMut = useMutation({
    mutationFn: () => apiRequest('/coding-challenge/tracker/sync-pending', { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['guide-tracker'] });
      setBanner({ tone: 'success', message: 'LeetCode sync pass completed.' });
    },
    onError: (err) => setBanner({ tone: 'error', message: err.message }),
  });

  const mentees = dashQ.data?.mentees ?? [];
  const pendingDocs = dashQ.data?.documents ?? [];

  return (
    <PortalShell
      portalTitle="Faculty Guide Portal"
      portalSubtitle={user?.department ? `${user.department} Department` : 'Academic Mentoring'}
      userName={user?.name || 'Faculty Guide'}
      userDetail={user?.email || ''}
      navItems={NAV_ITEMS}
      activeNav={activeNav}
      onSelectNav={setActiveNav}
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
          <KpiTile label="Assigned Mentees" value={mentees.length} />
          <KpiTile label="Pending Documents" value={pendingDocs.length} />
          <KpiTile label="Internship Requests" value={internshipsQ.data?.length ?? 0} />
          <KpiTile label="Tracked DSA Students" value={trackerQ.data?.hodView.length ?? 0} />
        </KpiGrid>
      )}

      {activeNav === 'mentees' && (
        <div className={styles.splitGrid}>
          <Card title="Assigned Student Mentees">
            <Table>
              <thead>
                <tr>
                  <th>Reg No</th>
                  <th>Name</th>
                  <th>CGPA</th>
                  <th>Status</th>
                  <th>Inspect</th>
                </tr>
              </thead>
              <tbody>
                {mentees.map((m) => (
                  <tr key={m.id}>
                    <td>{m.regNumber}</td>
                    <td>{m.user.name}</td>
                    <td>{m.currentCgpa}</td>
                    <td>
                      <Badge tone={m.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}>
                        {m.verificationStatus}
                      </Badge>
                    </td>
                    <td>
                      <Button variant="secondary" onClick={() => setSelectedStudentId(m.id)}>
                        View Detail
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          <Card title="Mentee Detail & Mentoring Remark">
            <div className={styles.stack}>
              {menteeDetailQ.data?.student && (
                <div className={styles.subListItem}>
                  <div>
                    <strong>
                      {menteeDetailQ.data.student.user.name} ({menteeDetailQ.data.student.regNumber}
                      )
                    </strong>
                    <p className={styles.muted}>
                      Branch: {menteeDetailQ.data.student.branch} · CGPA:{' '}
                      {menteeDetailQ.data.student.currentCgpa} · Backlogs:{' '}
                      {menteeDetailQ.data.student.activeBacklogs} · Applications:{' '}
                      {menteeDetailQ.data.student.applications.length}
                    </p>
                  </div>
                </div>
              )}
              <Field label="Student">
                <Select
                  value={selectedChatId ?? ''}
                  onChange={(e) => setSelectedStudentId(Number(e.target.value))}
                >
                  {mentees.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.regNumber} — {m.user.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Visibility">
                <Select
                  value={remarkConfidential ? 'confidential' : 'student'}
                  onChange={(e) => setRemarkConfidential(e.target.value === 'confidential')}
                >
                  <option value="confidential">Confidential (Faculty & CDC Admin Only)</option>
                  <option value="student">Shared with Student</option>
                </Select>
              </Field>
              <Field label="Remark">
                <Textarea
                  value={remarkText}
                  onChange={(e) => setRemarkText(e.target.value)}
                  rows={3}
                />
              </Field>
              <Button
                onClick={() =>
                  selectedChatId &&
                  remarkMut.mutate({ studentId: selectedChatId, remark: remarkText })
                }
                disabled={!selectedChatId || !remarkText.trim()}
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
            <Field label="Review Remarks (attached to next decision)">
              <Input
                value={reviewRemarks}
                onChange={(e) => setReviewRemarks(e.target.value)}
                placeholder="Optional note for student / CDC coordinator..."
              />
            </Field>
            <Table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Company & Role</th>
                  <th>Status</th>
                  <th>Decision</th>
                </tr>
              </thead>
              <tbody>
                {(internshipsQ.data ?? []).map((item) => (
                  <tr key={item.id}>
                    <td>{item.studentProfile?.user?.name || item.studentProfile?.regNumber}</td>
                    <td>
                      {item.companyName} — {item.roleTitle}
                    </td>
                    <td>
                      <Badge tone={item.status === 'APPROVED' ? 'success' : 'warning'}>
                        {item.status}
                      </Badge>
                    </td>
                    <td className={styles.row}>
                      <Button
                        onClick={() =>
                          reviewInternMut.mutate({ id: item.id, decision: 'APPROVED' })
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          reviewInternMut.mutate({ id: item.id, decision: 'CHANGES_REQUESTED' })
                        }
                      >
                        Request Changes
                      </Button>
                      <Button
                        variant="danger"
                        onClick={() =>
                          reviewInternMut.mutate({ id: item.id, decision: 'REJECTED' })
                        }
                      >
                        Reject
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        </Card>
      )}

      {activeNav === 'chat' && (
        <div className={styles.splitGrid}>
          <Card title="1-to-1 Mentee Thread">
            <div className={styles.stack}>
              <Select
                value={selectedChatId ?? ''}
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
                    selectedChatId &&
                    chatMessage.trim() &&
                    sendDirectChatMut.mutate({
                      studentId: selectedChatId,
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
                placeholder="Send an announcement to every mentee inbox at once..."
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
            <div className={styles.stack}>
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
              <Field label="Notice Title">
                <Input value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value)} />
              </Field>
              <Field label="Notice Details">
                <Textarea
                  value={noticeContent}
                  onChange={(e) => setNoticeContent(e.target.value)}
                  rows={4}
                />
              </Field>
              <Button
                onClick={() => publishNoticeMut.mutate()}
                disabled={!noticeTitle.trim() || !noticeContent.trim()}
              >
                Publish Broadcast Notice
              </Button>
            </div>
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

      {activeNav === 'tracker' && (
        <div className={styles.stack}>
          <Card
            title="HOD Daily Coding & LeetCode Tracker"
            action={
              <Button
                variant="secondary"
                onClick={() => syncPendingMut.mutate()}
                disabled={syncPendingMut.isPending}
              >
                Sync Pending Profiles
              </Button>
            }
          >
            <div className={styles.row} style={{ marginBottom: 14 }}>
              <Input
                value={qUrl}
                onChange={(e) => setQUrl(e.target.value)}
                placeholder="https://leetcode.com/problems/two-sum/"
              />
              <Input type="date" value={qDue} onChange={(e) => setQDue(e.target.value)} />
              <Button onClick={() => qUrl.trim() && postQuestionMut.mutate()}>
                Assign Problem
              </Button>
            </div>

            <Table>
              <thead>
                <tr>
                  <th>Reg No</th>
                  <th>Student</th>
                  <th>LeetCode</th>
                  <th>Status</th>
                  <th>Total</th>
                  <th>This Week</th>
                </tr>
              </thead>
              <tbody>
                {(trackerQ.data?.hodView ?? []).map((row) => (
                  <tr key={row.studentProfileId}>
                    <td>{row.regNumber}</td>
                    <td>{row.name}</td>
                    <td>{row.leetcodeUsername || 'Not linked'}</td>
                    <td>
                      <Badge tone={row.status === 'OK' ? 'success' : 'warning'}>{row.status}</Badge>
                    </td>
                    <td>{row.total}</td>
                    <td>{row.thisWeek}</td>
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
