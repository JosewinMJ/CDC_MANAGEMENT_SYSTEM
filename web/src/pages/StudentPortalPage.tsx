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
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, downloadProtectedFile } from '../lib/api';
import {
  Badge,
  Button,
  Card,
  FeedbackBanner,
  Input,
  KpiGrid,
  KpiTile,
  PortalShell,
  ProgressBar,
  ProgressRing,
  Table,
  type NavItemConfig,
} from '../design-kit';
import {
  StudentProfileView,
  type StudentProfileData,
} from '../components/student/StudentProfileView';
import { StudentCodingView, type CodingProfileData } from '../components/student/StudentCodingView';
import {
  StudentDrivesView,
  type CompanyDriveItem,
  type StudentApplicationItem,
} from '../components/student/StudentDrivesView';
import {
  StudentInternshipsView,
  type StudentInternshipItem,
} from '../components/student/StudentInternshipsView';
import styles from './PortalViews.module.css';

interface NoticeRecord {
  id: number;
  title: string;
  content: string;
  publisherName: string;
  priority: string;
  category?: string;
  readByStudentIds?: string[];
}

interface ParentAlertRecord {
  id: number;
  title: string;
  message: string;
  sentToEmail: string;
  status: string;
  createdAt?: string;
}

interface ChatResponse {
  guide: { id: number; name: string; email: string } | null;
  messages: Array<{
    id: number;
    senderRole: string;
    senderName: string;
    message: string;
    createdAt: string;
  }>;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={17} /> },
  { id: 'profile', label: 'Profile & Dossier', icon: <UserCheck size={17} /> },
  { id: 'drives', label: 'Drives & Eligibility', icon: <Building2 size={17} /> },
  { id: 'internships', label: 'Internships', icon: <Briefcase size={17} /> },
  { id: 'schedule', label: 'Interviews & Calendar', icon: <Calendar size={17} /> },
  { id: 'coding', label: 'Daily Coding DSA', icon: <Code2 size={17} /> },
  { id: 'chat', label: 'Mentor Chat', icon: <MessageSquare size={17} /> },
  { id: 'notices', label: 'Notices', icon: <Bell size={17} /> },
  { id: 'alerts', label: 'Parent Alerts', icon: <ShieldAlert size={17} /> },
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
  const [chatText, setChatText] = useState('');

  const meQ = useQuery({
    queryKey: ['student-me'],
    queryFn: () => apiRequest<StudentProfileData>('/students/me'),
  });
  const companiesQ = useQuery({
    queryKey: ['companies'],
    queryFn: () => apiRequest<CompanyDriveItem[]>('/companies'),
  });
  const appsQ = useQuery({
    queryKey: ['student-apps'],
    queryFn: () => apiRequest<StudentApplicationItem[]>('/applications/my-applications'),
  });
  const internshipsQ = useQuery({
    queryKey: ['student-internships'],
    queryFn: () => apiRequest<StudentInternshipItem[]>('/internships/my-internships'),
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
  const parentAlertsQ = useQuery({
    queryKey: ['parent-alerts'],
    queryFn: () => apiRequest<ParentAlertRecord[]>('/parent-alerts'),
  });
  const codingQ = useQuery({
    queryKey: ['coding-profile'],
    queryFn: () => apiRequest<CodingProfileData>('/coding-challenge/profile'),
  });
  const chatQ = useQuery({
    queryKey: ['student-chat'],
    queryFn: () => apiRequest<ChatResponse>('/chat/messages'),
  });

  const markNoticeReadMut = useMutation({
    mutationFn: (id: number) => apiRequest(`/notices/${id}/read`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notices'] }),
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
  const companies = companiesQ.data ?? [];
  const apps = appsQ.data ?? [];
  const internships = internshipsQ.data ?? [];
  const notices = noticesQ.data ?? [];
  const unreadNotices = notices.filter(
    (n) => !(Array.isArray(n.readByStudentIds) && me && n.readByStudentIds.includes(String(me.id)))
  );

  const checklist = me
    ? [
        { label: 'Phone number added', done: Boolean(me.phone) },
        { label: 'Residential address added', done: Boolean(me.address) },
        { label: 'Skills profile updated', done: (me.skills?.technicalSkills?.length ?? 0) > 0 },
        { label: 'Resume / documents uploaded', done: me.documents.length > 0 },
        { label: 'LeetCode handle linked', done: Boolean(codingQ.data?.username) },
      ]
    : [];
  const completionPct = checklist.length
    ? Math.round((checklist.filter((c) => c.done).length / checklist.length) * 100)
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
      notifications={unreadNotices.map((n) => ({
        id: String(n.id),
        title: n.title,
        detail: n.content,
      }))}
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
        <div className={styles.stack}>
          <KpiGrid>
            <KpiTile
              label="Current CGPA"
              value={me?.academicRecord.currentCgpa ?? '—'}
              hint={`Backlogs: ${me?.academicRecord.activeBacklogs ?? 0} · ${me?.academicRecord.verificationStatus ?? ''}`}
            />
            <KpiTile
              label="Active Recruiters"
              value={companies.length}
              hint={`${apps.length} drives applied`}
            />
            <KpiTile
              label="Internships"
              value={internships.length}
              hint={internships[0] ? `Latest: ${internships[0].status}` : 'None submitted'}
            />
            <KpiTile
              label="LeetCode Solved"
              value={codingQ.data?.totalSolved ?? 0}
              hint={`Weekly: ${codingQ.data?.solvedThisWeek ?? 0}/${codingQ.data?.weeklyTarget ?? 10}`}
            />
          </KpiGrid>

          <div className={styles.splitGrid}>
            <Card
              title="Profile Readiness & Checklist"
              action={
                <Button variant="secondary" onClick={() => setActiveNav('profile')}>
                  Update Profile
                </Button>
              }
            >
              <div className={styles.row}>
                <ProgressRing percentage={completionPct} label="Profile" />
                <div className={styles.stack} style={{ flex: 1 }}>
                  <ProgressBar value={completionPct} max={100} />
                  {checklist.map((item) => (
                    <div key={item.label} className={styles.row}>
                      <Badge tone={item.done ? 'success' : 'warning'}>
                        {item.done ? 'Done' : 'Pending'}
                      </Badge>
                      <span>{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            <Card
              title="Unread CDC & Mentor Notices"
              action={
                <Button variant="secondary" onClick={() => setActiveNav('notices')}>
                  View All
                </Button>
              }
            >
              <div className={styles.stack}>
                {unreadNotices.slice(0, 4).map((n) => (
                  <div key={n.id} className={styles.subListItem}>
                    <div>
                      <strong>{n.title}</strong>
                      <p className={styles.muted}>{n.content}</p>
                    </div>
                    <Badge tone={n.priority === 'Urgent' ? 'danger' : 'info'}>{n.priority}</Badge>
                  </div>
                ))}
                {unreadNotices.length === 0 && <p className={styles.muted}>No unread notices.</p>}
              </div>
            </Card>
          </div>
        </div>
      )}

      {activeNav === 'profile' && me && (
        <StudentProfileView
          me={me}
          internships={internships}
          applications={apps}
          onNotify={(tone, message) => setBanner({ tone, message })}
        />
      )}

      {activeNav === 'drives' && (
        <StudentDrivesView
          me={me}
          companies={companies}
          applications={apps}
          codingTotal={codingQ.data?.totalSolved ?? 0}
          onNotify={(tone, message) => setBanner({ tone, message })}
        />
      )}

      {activeNav === 'internships' && (
        <StudentInternshipsView
          internships={internships}
          companies={companies}
          onNotify={(tone, message) => setBanner({ tone, message })}
        />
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
                  <th>Category</th>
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
        <StudentCodingView
          coding={codingQ.data}
          onNotify={(tone, message) => setBanner({ tone, message })}
        />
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
            {notices.map((n) => {
              const isRead =
                Array.isArray(n.readByStudentIds) && me
                  ? n.readByStudentIds.includes(String(me.id))
                  : false;
              return (
                <div key={n.id} className={styles.subListItem}>
                  <div>
                    <strong>{n.title}</strong>
                    <p className={styles.muted}>
                      {n.category || 'General'} · Published by {n.publisherName} — {n.content}
                    </p>
                  </div>
                  <div className={styles.row}>
                    <Badge tone={n.priority === 'Urgent' ? 'danger' : 'info'}>{n.priority}</Badge>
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

      {activeNav === 'alerts' && (
        <Card title="Parent Alerts & Compliance Log">
          <Table>
            <thead>
              <tr>
                <th>Alert</th>
                <th>Details</th>
                <th>Parent Email</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(parentAlertsQ.data ?? []).map((a) => (
                <tr key={a.id}>
                  <td>{a.title}</td>
                  <td>{a.message}</td>
                  <td>{a.sentToEmail}</td>
                  <td>
                    <Badge tone="info">{a.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
    </PortalShell>
  );
}
