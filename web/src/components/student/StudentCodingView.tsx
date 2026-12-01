import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import {
  Badge,
  Button,
  Card,
  Input,
  KpiGrid,
  KpiTile,
  ProgressBar,
  ProgressRing,
  Table,
  Tabs,
} from '../../design-kit';
import styles from '../../pages/PortalViews.module.css';

export interface CodingProfileData {
  username: string;
  trackingStatus: string;
  programStartDate: string;
  totalSolved: number;
  easySolved: number;
  mediumSolved: number;
  hardSolved: number;
  solvedThisWeek: number;
  weeklyTarget: number;
  topicStats: Array<{
    topicName: string;
    easy: number;
    medium: number;
    hard: number;
    total: number;
    targetCount: number;
    isStrong: boolean;
  }>;
  solvedProblems: Array<{
    id: string;
    title: string;
    leetcodeUrl: string;
    difficulty: string;
    topics: string[];
    solvedAt: string;
  }>;
  postedQuestions: Array<{
    id: string;
    title: string;
    difficulty: string;
    leetcodeUrl: string;
    postedDate: string;
    dueDate: string;
    isSolved: boolean;
    solvedByCount: number;
    totalStudents: number;
  }>;
  weeklyReports: Array<{
    id: number;
    weekEnding: string;
    weekNumber: number;
    easy: number;
    medium: number;
    hard: number;
    solvedThisWeek: number;
    targetMet: boolean;
  }>;
}

export function StudentCodingView({
  coding,
  onNotify,
}: {
  coding: CodingProfileData;
  onNotify: (tone: 'success' | 'error' | 'info', message: string) => void;
}) {
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState('overview');
  const [handleInput, setHandleInput] = useState('');
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  const toggleMut = useMutation({
    mutationFn: (qId: string) =>
      apiRequest(`/coding-challenge/posted-questions/${qId}/toggle`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['coding-profile'] }),
    onError: (err) => onNotify('error', err.message),
  });

  const verifyMut = useMutation({
    mutationFn: (username: string) =>
      apiRequest<{ status: string; message: string }>('/coding-challenge/verify-username', {
        method: 'POST',
        body: JSON.stringify({ username }),
      }),
    onSuccess: (res) => setVerifyMsg(res.message),
    onError: (err) => onNotify('error', err.message),
  });

  const registerMut = useMutation({
    mutationFn: (username: string) =>
      apiRequest('/coding-challenge/register-username', {
        method: 'POST',
        body: JSON.stringify({ username }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['coding-profile'] });
      qc.invalidateQueries({ queryKey: ['student-me'] });
      onNotify('success', 'LeetCode handle verified and saved.');
    },
    onError: (err) => onNotify('error', err.message),
  });

  const syncMut = useMutation({
    mutationFn: () => apiRequest('/coding-challenge/sync-leetcode', { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['coding-profile'] });
      onNotify('success', 'Live LeetCode stats synchronized.');
    },
    onError: (err) => onNotify('error', err.message),
  });

  const weeklyPct =
    coding.weeklyTarget > 0
      ? Math.min(100, (coding.solvedThisWeek / coding.weeklyTarget) * 100)
      : 0;

  return (
    <div className={styles.stack}>
      <Tabs
        active={subTab}
        onChange={setSubTab}
        tabs={[
          { id: 'overview', label: '1. DSA Overview' },
          { id: 'posted', label: `2. Assigned Problems (${coding.postedQuestions.length})` },
          { id: 'topics', label: '3. Topic Progress (18)' },
          { id: 'solved', label: `4. Solved History (${coding.solvedProblems.length})` },
          { id: 'reports', label: `5. Weekly Reports (${coding.weeklyReports.length})` },
          { id: 'handle', label: '6. Link LeetCode' },
        ]}
      />

      {subTab === 'overview' && (
        <div className={styles.stack}>
          <KpiGrid>
            <KpiTile
              label="Total Solved"
              value={coding.totalSolved}
              hint={`Handle: @${coding.username || 'Not linked'}`}
            />
            <KpiTile label="Easy" value={coding.easySolved} />
            <KpiTile label="Medium" value={coding.mediumSolved} />
            <KpiTile label="Hard" value={coding.hardSolved} />
          </KpiGrid>

          <Card
            title="Weekly DSA Readiness Goal"
            subtitle={`Solved ${coding.solvedThisWeek} of ${coding.weeklyTarget} problems this week (Program Start: ${coding.programStartDate})`}
            action={
              <Button
                variant="secondary"
                onClick={() => syncMut.mutate()}
                disabled={syncMut.isPending}
              >
                Sync Live LeetCode
              </Button>
            }
          >
            <div className={styles.row}>
              <ProgressRing percentage={weeklyPct} label="Weekly" />
              <div style={{ flex: 1 }}>
                <ProgressBar value={coding.solvedThisWeek} max={coding.weeklyTarget} />
                <p className={styles.muted}>
                  Strong Topics:{' '}
                  {coding.topicStats
                    .filter((t) => t.isStrong)
                    .map((t) => t.topicName)
                    .join(', ') || 'Keep solving to unlock badges'}
                </p>
              </div>
            </div>
          </Card>
        </div>
      )}

      {subTab === 'posted' && (
        <Card title="CDC & Faculty Posted Coding Problems">
          <Table>
            <thead>
              <tr>
                <th>Title</th>
                <th>Difficulty</th>
                <th>Due Date</th>
                <th>Cohort Solvers</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {coding.postedQuestions.map((q) => (
                <tr key={q.id}>
                  <td>
                    <a href={q.leetcodeUrl} target="_blank" rel="noreferrer">
                      {q.title}
                    </a>
                  </td>
                  <td>{q.difficulty}</td>
                  <td>{q.dueDate}</td>
                  <td>
                    {q.solvedByCount}/{q.totalStudents}
                  </td>
                  <td>
                    <Button
                      variant={q.isSolved ? 'secondary' : 'primary'}
                      onClick={() => toggleMut.mutate(q.id)}
                    >
                      {q.isSolved ? 'Solved ✓' : 'Mark Solved'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      {subTab === 'topics' && (
        <Card title="18-Topic DSA Competency Breakdown">
          <Table>
            <thead>
              <tr>
                <th>Topic</th>
                <th>Easy</th>
                <th>Medium</th>
                <th>Hard</th>
                <th>Total / Target</th>
                <th>Readiness</th>
              </tr>
            </thead>
            <tbody>
              {coding.topicStats.map((t) => (
                <tr key={t.topicName}>
                  <td>{t.topicName}</td>
                  <td>{t.easy}</td>
                  <td>{t.medium}</td>
                  <td>{t.hard}</td>
                  <td>
                    {t.total} / {t.targetCount}
                  </td>
                  <td>
                    <Badge tone={t.isStrong ? 'success' : 'neutral'}>
                      {t.isStrong ? 'Strong' : 'Practicing'}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      {subTab === 'solved' && (
        <Card title="Verified Solved Problems Log">
          <Table>
            <thead>
              <tr>
                <th>Problem</th>
                <th>Difficulty</th>
                <th>Topics</th>
                <th>Solved On</th>
              </tr>
            </thead>
            <tbody>
              {coding.solvedProblems.map((s) => (
                <tr key={s.id}>
                  <td>
                    <a href={s.leetcodeUrl} target="_blank" rel="noreferrer">
                      {s.title}
                    </a>
                  </td>
                  <td>{s.difficulty}</td>
                  <td>{(s.topics || []).join(', ')}</td>
                  <td>{s.solvedAt.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      {subTab === 'reports' && (
        <Card title="Weekly DSA Performance Reports">
          <Table>
            <thead>
              <tr>
                <th>Week #</th>
                <th>Ending</th>
                <th>Easy / Med / Hard</th>
                <th>Solved</th>
                <th>Target</th>
              </tr>
            </thead>
            <tbody>
              {coding.weeklyReports.map((r) => (
                <tr key={r.id}>
                  <td>W{r.weekNumber}</td>
                  <td>{r.weekEnding}</td>
                  <td>
                    {r.easy} / {r.medium} / {r.hard}
                  </td>
                  <td>{r.solvedThisWeek}</td>
                  <td>
                    <Badge tone={r.targetMet ? 'success' : 'warning'}>
                      {r.targetMet ? 'Target Met' : 'Below'}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      {subTab === 'handle' && (
        <Card
          title="Register & Verify LeetCode Username"
          subtitle={`Current status: ${coding.trackingStatus}`}
        >
          <div className={styles.stack}>
            <div className={styles.row}>
              <Input
                value={handleInput || coding.username}
                onChange={(e) => setHandleInput(e.target.value)}
                placeholder="LeetCode handle or profile URL"
              />
              <Button
                variant="secondary"
                onClick={() => verifyMut.mutate(handleInput || coding.username)}
              >
                Live Preview Check
              </Button>
              <Button onClick={() => registerMut.mutate(handleInput || coding.username)}>
                Save Handle
              </Button>
            </div>
            {verifyMsg && <p className={styles.muted}>{verifyMsg}</p>}
          </div>
        </Card>
      )}
    </div>
  );
}
