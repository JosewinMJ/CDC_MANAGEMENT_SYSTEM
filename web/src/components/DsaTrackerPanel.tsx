import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Rocket } from 'lucide-react';
import { PostCodingQuestionSchema, TrackerLaunchSchema } from '@cdc/shared-types';
import { apiRequest } from '../lib/api';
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
  Select,
  Table,
  Tabs,
} from '../design-kit';
import styles from '../pages/PortalViews.module.css';

interface TrackerResponse {
  settings: {
    startDate: string;
    weeklyTarget: number;
    abnormalJump: number;
    lastCompletedAt?: string | null;
  };
  hodView: Array<{
    studentProfileId: number;
    regNumber: string;
    name: string;
    section: string;
    leetcodeUsername: string;
    status: string;
    easy: number;
    medium: number;
    hard: number;
    total: number;
    thisWeek: number;
    belowTarget: boolean;
    postedDone: number;
    postedTotal: number;
  }>;
  abnormalActivities: Array<{
    id: number;
    date: string;
    regNumber: string;
    name: string;
    jumpCount: number;
    easyDelta: number;
    mediumDelta: number;
    hardDelta: number;
    reviewerNote: string;
  }>;
  weeklyReports: Array<{
    id: number;
    weekEnding: string;
    weekNumber: number;
    regNumber: string;
    name: string;
    easy: number;
    medium: number;
    hard: number;
    solvedThisWeek: number;
    totalSinceStart: number;
    targetMet: boolean;
    flag: string;
  }>;
  dailyLogs: Array<{
    id: number;
    date: string;
    regNumber: string;
    name: string;
    easy: number;
    medium: number;
    hard: number;
    total: number;
  }>;
}

export function DsaTrackerPanel({ isAdmin = false }: { isAdmin?: boolean }) {
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState('leaderboard');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [qUrl, setQUrl] = useState('');
  const [qTitle, setQTitle] = useState('');
  const [qDue, setQDue] = useState('2026-12-31');
  const [launchModalOpen, setLaunchModalOpen] = useState(false);
  const [startDate, setStartDate] = useState('2026-11-19');
  const [weeklyTarget, setWeeklyTarget] = useState('10');
  const [abnormalJump, setAbnormalJump] = useState('20');
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const trackerQ = useQuery({
    queryKey: ['coding-tracker'],
    queryFn: () => apiRequest<TrackerResponse>('/coding-challenge/tracker'),
  });

  const syncMut = useMutation({
    mutationFn: (mode: 'pending' | 'all') =>
      apiRequest(`/coding-challenge/tracker/${mode === 'all' ? 'sync-all' : 'sync-pending'}`, {
        method: 'POST',
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['coding-tracker'] });
      setMsg({ tone: 'success', text: 'LeetCode sync pass completed.' });
    },
    onError: (err) => setMsg({ tone: 'error', text: err.message }),
  });

  const postQuestionMut = useMutation({
    mutationFn: (payload: unknown) =>
      apiRequest('/coding-challenge/questions', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setQUrl('');
      setQTitle('');
      qc.invalidateQueries({ queryKey: ['coding-tracker'] });
      setMsg({ tone: 'success', text: 'Assigned coding problem to students.' });
    },
    onError: (err) => setMsg({ tone: 'error', text: err.message }),
  });

  const saveAbnormalNoteMut = useMutation({
    mutationFn: (payload: { id: number; note: string }) =>
      apiRequest(`/coding-challenge/tracker/abnormal/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ note: payload.note }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['coding-tracker'] });
      setMsg({ tone: 'success', text: 'Reviewer note saved.' });
    },
    onError: (err) => setMsg({ tone: 'error', text: err.message }),
  });

  const launchMut = useMutation({
    mutationFn: (payload: unknown) =>
      apiRequest('/admin/coding-challenge/tracker/launch', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setLaunchModalOpen(false);
      qc.invalidateQueries({ queryKey: ['coding-tracker'] });
      setMsg({ tone: 'success', text: 'DSA tracker baseline launched and updated.' });
    },
    onError: (err) => setMsg({ tone: 'error', text: err.message }),
  });

  const rows = trackerQ.data?.hodView ?? [];
  const filteredRows = rows.filter((r) => {
    const q = search.trim().toLowerCase();
    const matchText =
      !q ||
      r.regNumber.toLowerCase().includes(q) ||
      r.name.toLowerCase().includes(q) ||
      r.leetcodeUsername.toLowerCase().includes(q);
    const matchStatus =
      statusFilter === 'ALL'
        ? true
        : statusFilter === 'BELOW_TARGET'
          ? r.belowTarget
          : r.status === statusFilter;
    return matchText && matchStatus;
  });

  const onTrackCount = rows.filter((r) => r.status === 'OK' && !r.belowTarget).length;
  const belowTargetCount = rows.filter((r) => r.belowTarget).length;
  const unverifiedCount = rows.filter((r) => r.status !== 'OK').length;

  return (
    <div className={styles.stack}>
      {msg && <FeedbackBanner tone={msg.tone} message={msg.text} onClose={() => setMsg(null)} />}

      <KpiGrid>
        <KpiTile
          label="Tracked Cohort"
          value={rows.length}
          hint={`Target: ${trackerQ.data?.settings?.weeklyTarget ?? 10}/week`}
        />
        <KpiTile label="Meeting Weekly Goal" value={onTrackCount} />
        <KpiTile label="Below Weekly Target" value={belowTargetCount} />
        <KpiTile
          label="Pending / Unlinked"
          value={unverifiedCount}
          hint={`Flags: ${trackerQ.data?.abnormalActivities.length ?? 0}`}
        />
      </KpiGrid>

      <Card
        title="HOD & Faculty Daily DSA Controls"
        subtitle={
          trackerQ.data?.settings
            ? `Program Start: ${trackerQ.data.settings.startDate} · Weekly Target: ${trackerQ.data.settings.weeklyTarget} · Abnormal Jump Alert: ≥ ${trackerQ.data.settings.abnormalJump}`
            : undefined
        }
        action={
          <div className={styles.row}>
            <Button
              variant="secondary"
              onClick={() => syncMut.mutate('pending')}
              disabled={syncMut.isPending}
            >
              <RefreshCw size={15} />
              <span>Sync Pending</span>
            </Button>
            <Button
              variant="secondary"
              onClick={() => syncMut.mutate('all')}
              disabled={syncMut.isPending}
            >
              Sync All
            </Button>
            {isAdmin && (
              <Button onClick={() => setLaunchModalOpen(true)}>
                <Rocket size={15} />
                <span>Configure / Launch</span>
              </Button>
            )}
          </div>
        }
      >
        <form
          className={styles.formGrid}
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = PostCodingQuestionSchema.safeParse({
              leetcodeUrl: qUrl,
              title: qTitle || undefined,
              dueDate: qDue,
            });
            if (!parsed.success) {
              setMsg({
                tone: 'error',
                text: parsed.error.issues[0]?.message || 'Provide a valid LeetCode problem URL.',
              });
              return;
            }
            postQuestionMut.mutate(parsed.data);
          }}
        >
          <Input
            value={qUrl}
            onChange={(e) => setQUrl(e.target.value)}
            placeholder="https://leetcode.com/problems/two-sum/"
            required
          />
          <Input
            value={qTitle}
            onChange={(e) => setQTitle(e.target.value)}
            placeholder="Optional Title Override"
          />
          <Input type="date" value={qDue} onChange={(e) => setQDue(e.target.value)} />
          <Button type="submit" disabled={postQuestionMut.isPending}>
            Assign Daily Problem
          </Button>
        </form>
      </Card>

      <Tabs
        active={subTab}
        onChange={setSubTab}
        tabs={[
          { id: 'leaderboard', label: `Leaderboard (${rows.length})` },
          { id: 'weekly', label: `Weekly Reports (${trackerQ.data?.weeklyReports.length ?? 0})` },
          { id: 'daily', label: `Daily Activity Logs (${trackerQ.data?.dailyLogs.length ?? 0})` },
          {
            id: 'abnormal',
            label: `Abnormal Flags (${trackerQ.data?.abnormalActivities.length ?? 0})`,
          },
        ]}
      />

      {subTab === 'leaderboard' && (
        <Card
          title="Student LeetCode Performance Leaderboard"
          action={
            <div className={styles.row}>
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student or handle..."
              />
              <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="ALL">All Statuses</option>
                <option value="OK">Verified OK</option>
                <option value="BELOW_TARGET">Below Target</option>
                <option value="PENDING_CHECK">Pending Check</option>
                <option value="NO_USERNAME_GIVEN">No Handle</option>
              </Select>
            </div>
          }
        >
          <Table>
            <thead>
              <tr>
                <th>Reg No</th>
                <th>Student</th>
                <th>LeetCode Handle</th>
                <th>Status</th>
                <th>E / M / H (Total)</th>
                <th>This Week</th>
                <th>Assigned Solved</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((r) => (
                <tr key={r.studentProfileId}>
                  <td>{r.regNumber}</td>
                  <td>{r.name}</td>
                  <td>{r.leetcodeUsername || 'Not linked'}</td>
                  <td>
                    <Badge
                      tone={r.status === 'OK' ? (r.belowTarget ? 'warning' : 'success') : 'neutral'}
                    >
                      {r.belowTarget ? 'BELOW TARGET' : r.status}
                    </Badge>
                  </td>
                  <td>
                    {r.easy} / {r.medium} / {r.hard} (<strong>{r.total}</strong>)
                  </td>
                  <td>{r.thisWeek}</td>
                  <td>
                    {r.postedDone} / {r.postedTotal}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      {subTab === 'weekly' && (
        <Card title="Weekly Progress Snapshots">
          <Table>
            <thead>
              <tr>
                <th>Week #</th>
                <th>Ending</th>
                <th>Student</th>
                <th>This Week</th>
                <th>Total</th>
                <th>Target Met</th>
              </tr>
            </thead>
            <tbody>
              {(trackerQ.data?.weeklyReports ?? []).map((w) => (
                <tr key={w.id}>
                  <td>W{w.weekNumber}</td>
                  <td>{w.weekEnding}</td>
                  <td>
                    {w.regNumber} — {w.name}
                  </td>
                  <td>{w.solvedThisWeek}</td>
                  <td>{w.totalSinceStart}</td>
                  <td>
                    <Badge tone={w.targetMet ? 'success' : 'warning'}>
                      {w.targetMet ? 'Yes' : w.flag || 'Missed'}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      {subTab === 'daily' && (
        <Card title="Daily Solve Deltas">
          <Table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Student</th>
                <th>Easy</th>
                <th>Medium</th>
                <th>Hard</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {(trackerQ.data?.dailyLogs ?? []).map((d) => (
                <tr key={d.id}>
                  <td>{d.date}</td>
                  <td>
                    {d.regNumber} — {d.name}
                  </td>
                  <td>{d.easy}</td>
                  <td>{d.medium}</td>
                  <td>{d.hard}</td>
                  <td>{d.total}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      {subTab === 'abnormal' && (
        <Card title="Abnormal Submission Spike Review">
          <Table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Student</th>
                <th>Jump Count</th>
                <th>Reviewer Note</th>
                <th>Save</th>
              </tr>
            </thead>
            <tbody>
              {(trackerQ.data?.abnormalActivities ?? []).map((a) => (
                <tr key={a.id}>
                  <td>{a.date}</td>
                  <td>
                    {a.regNumber} — {a.name}
                  </td>
                  <td>
                    +{a.jumpCount} (E:{a.easyDelta} M:{a.mediumDelta} H:{a.hardDelta})
                  </td>
                  <td>
                    <Input
                      value={noteDrafts[a.id] ?? a.reviewerNote}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [a.id]: e.target.value }))
                      }
                      placeholder="Verify or flag reason..."
                    />
                  </td>
                  <td>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        saveAbnormalNoteMut.mutate({
                          id: a.id,
                          note: noteDrafts[a.id] ?? a.reviewerNote,
                        })
                      }
                    >
                      Save Note
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      <Modal
        open={launchModalOpen}
        title="Configure & Launch DSA Program"
        onClose={() => setLaunchModalOpen(false)}
      >
        <form
          className={styles.stack}
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = TrackerLaunchSchema.safeParse({
              startDate,
              weeklyTarget: Number(weeklyTarget),
              abnormalJump: Number(abnormalJump),
            });
            if (!parsed.success) {
              setMsg({
                tone: 'error',
                text: parsed.error.issues[0]?.message || 'Check launch settings',
              });
              return;
            }
            launchMut.mutate(parsed.data);
          }}
        >
          <Field label="Program Start Date (YYYY-MM-DD)">
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </Field>
          <Field label="Weekly Solve Target">
            <Input
              type="number"
              value={weeklyTarget}
              onChange={(e) => setWeeklyTarget(e.target.value)}
            />
          </Field>
          <Field label="Abnormal Daily Jump Threshold">
            <Input
              type="number"
              value={abnormalJump}
              onChange={(e) => setAbnormalJump(e.target.value)}
            />
          </Field>
          <Button type="submit" disabled={launchMut.isPending}>
            Save & Launch Baseline
          </Button>
        </form>
      </Modal>
    </div>
  );
}
