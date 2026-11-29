import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  RefreshCw,
  Rocket,
  Save,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { apiRequest, PortalScope } from '../../services/apiClient';
import { formatDateTime } from '../../shared/utils';

interface HodRow {
  studentProfileId: number;
  regNumber: string;
  name: string;
  email: string;
  section: string;
  leetcodeUsername: string;
  status: string;
  statusDetail?: string | null;
  easy: number;
  medium: number;
  hard: number;
  total: number;
  thisWeek: number;
  belowTarget: boolean;
  postedDone: number;
  postedTotal: number;
  lastSolvedOn?: string | null;
  lastCheckedAt?: string | null;
  currentTotal: number;
}

interface AbnormalRow {
  id: number;
  date: string;
  regNumber: string;
  name: string;
  section: string;
  jumpCount: number;
  easyDelta: number;
  mediumDelta: number;
  hardDelta: number;
  previousCheckedAt?: string | null;
  reviewerNote: string;
}

interface WeeklyRow {
  id: number;
  weekEnding: string;
  weekNumber: number;
  regNumber: string;
  name: string;
  section: string;
  easy: number;
  medium: number;
  hard: number;
  solvedThisWeek: number;
  totalSinceStart: number;
  postedDone: number;
  targetMet: boolean;
  flag: string;
}

interface DailyRow {
  id: number;
  date: string;
  regNumber: string;
  name: string;
  easy: number;
  medium: number;
  hard: number;
  total: number;
}

interface TrackerResponse {
  settings: {
    startDate: string;
    weeklyTarget: number;
    abnormalJump: number;
    lastCompletedAt?: string | null;
    lastMode?: string | null;
  };
  hodView: HodRow[];
  abnormalActivities: AbnormalRow[];
  weeklyReports: WeeklyRow[];
  dailyLogs: DailyRow[];
}

export const DsaTrackerPanel: React.FC<{
  portal: PortalScope;
  canLaunch?: boolean;
  onSynced?: () => void;
}> = ({ portal, canLaunch = false, onSynced }) => {
  const [data, setData] = useState<TrackerResponse | null>(null);
  const [tab, setTab] = useState<'hod' | 'abnormal' | 'weekly' | 'daily'>('hod');
  const [syncing, setSyncing] = useState<'pending' | 'all' | 'launch' | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [showLaunch, setShowLaunch] = useState(false);
  const [launchDate, setLaunchDate] = useState('');
  const [launchTarget, setLaunchTarget] = useState('10');
  const [launchJump, setLaunchJump] = useState('20');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadTracker = async () => {
    try {
      const res = await apiRequest<TrackerResponse>('/coding-challenge/tracker', { portal });
      setData(res);
      setLaunchDate(prev => prev || res.settings.startDate);
      setLaunchTarget(String(res.settings.weeklyTarget));
      setLaunchJump(String(res.settings.abnormalJump));
      const drafts: Record<number, string> = {};
      res.abnormalActivities.forEach(a => {
        drafts[a.id] = a.reviewerNote || '';
      });
      setNoteDrafts(drafts);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to load DSA Tracker.' });
    }
  };

  useEffect(() => {
    loadTracker();
  }, [portal]);

  const handleBatchSync = async (kind: 'pending' | 'all') => {
    setSyncing(kind);
    setFeedback(null);
    try {
      const endpoint = kind === 'pending' ? '/coding-challenge/tracker/sync-pending' : '/coding-challenge/tracker/sync-all';
      const res = await apiRequest<{ checked: number; ok: number; failed: number; newSolves: number; abnormalCount: number }>(endpoint, {
        method: 'POST',
        portal,
      });
      setFeedback({
        type: 'ok',
        text: `Checked ${res.checked} student(s): ${res.ok} OK, ${res.failed} failed/unlinked, +${res.newSolves} solves, ${res.abnormalCount} abnormal jump(s).`,
      });
      await loadTracker();
      onSynced?.();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Batch sync failed.' });
    } finally {
      setSyncing(null);
    }
  };

  const handleLaunchProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canLaunch) return;
    setSyncing('launch');
    setFeedback(null);
    try {
      await apiRequest('/admin/coding-challenge/tracker/launch', {
        method: 'POST',
        portal: 'admin',
        body: JSON.stringify({
          startDate: launchDate,
          weeklyTarget: Number(launchTarget) || 10,
          abnormalJump: Number(launchJump) || 20,
        }),
      });
      setShowLaunch(false);
      setFeedback({
        type: 'ok',
        text: `Program launched for ${launchDate}. Test logs cleared and fresh baselines captured.`,
      });
      await loadTracker();
      onSynced?.();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Launch failed.' });
    } finally {
      setSyncing(null);
    }
  };

  const saveAbnormalNote = async (id: number) => {
    try {
      await apiRequest(`/coding-challenge/tracker/abnormal/${id}`, {
        method: 'PATCH',
        portal,
        body: JSON.stringify({ note: noteDrafts[id] || '' }),
      });
      setFeedback({ type: 'ok', text: `Saved note on abnormal activity #${id}.` });
      await loadTracker();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to save note.' });
    }
  };

  if (!data) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 text-xs text-slate-500">
        Loading DSA LeetCode Cohort Tracker...
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4 text-xs shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#142B4A]">
            DSA LeetCode Cohort Tracker (HOD View, Weekly &amp; Abnormal Audits)
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Start Date: <strong>{data.settings.startDate}</strong> &middot; Weekly Target:{' '}
            <strong>{data.settings.weeklyTarget}/wk</strong> &middot; Abnormal Jump:{' '}
            <strong>&ge;{data.settings.abnormalJump}</strong>
            {data.settings.lastCompletedAt && (
              <> &middot; Last Check: <strong>{formatDateTime(data.settings.lastCompletedAt)}</strong> ({data.settings.lastMode})</>
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={syncing !== null}
            onClick={() => handleBatchSync('pending')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-semibold disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing === 'pending' ? 'animate-spin' : ''}`} />
            {syncing === 'pending' ? 'Checking Pending...' : 'Check Pending / New'}
          </button>
          <button
            type="button"
            disabled={syncing !== null}
            onClick={() => handleBatchSync('all')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#2855A6] hover:bg-[#142B4A] text-white font-semibold disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing === 'all' ? 'animate-spin' : ''}`} />
            {syncing === 'all' ? 'Updating All...' : 'Update All Students Now'}
          </button>
          {canLaunch && (
            <button
              type="button"
              onClick={() => setShowLaunch(v => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold"
            >
              <Rocket className="w-3.5 h-3.5" />
              Launch / Reset
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-3.5 py-2.5 font-semibold border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {showLaunch && canLaunch && (
        <form onSubmit={handleLaunchProgram} className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 space-y-3">
          <div className="font-bold text-amber-950">
            Launch Program: Clear Test Logs &amp; Capture Fresh Baselines
          </div>
          <p className="text-[11px] text-amber-900">
            Keeps all student LeetCode handles and Posted Questions, clears Daily Logs / Weekly Reports / Abnormal Activity / Test Solves, and restarts every student&apos;s count from 0 on the chosen date.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <label className="block space-y-1 font-semibold text-slate-700">
              Start Date
              <input
                type="date"
                required
                value={launchDate}
                onChange={e => setLaunchDate(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
              />
            </label>
            <label className="block space-y-1 font-semibold text-slate-700">
              Weekly Target
              <input
                type="number"
                min={1}
                max={200}
                value={launchTarget}
                onChange={e => setLaunchTarget(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
              />
            </label>
            <label className="block space-y-1 font-semibold text-slate-700">
              Abnormal Jump Threshold
              <input
                type="number"
                min={2}
                max={500}
                value={launchJump}
                onChange={e => setLaunchJump(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
              />
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={syncing !== null}
                className="px-3 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold"
              >
                {syncing === 'launch' ? 'Resetting...' : 'Confirm Launch'}
              </button>
              <button
                type="button"
                onClick={() => setShowLaunch(false)}
                className="px-3 py-2 rounded-lg bg-white border border-slate-300 font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Sub-navigation Tabs mirroring Google Sheet Views */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2.5">
        {[
          { key: 'hod', label: `HOD View (${data.hodView.length})`, icon: Users },
          { key: 'abnormal', label: `Abnormal Activity (${data.abnormalActivities.length})`, icon: ShieldAlert },
          { key: 'weekly', label: `Weekly Report Archive (${data.weeklyReports.length})`, icon: CalendarDays },
          { key: 'daily', label: `Daily Log (${data.dailyLogs.length})`, icon: CheckCircle2 },
        ].map(item => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key as any)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition ${
                active ? 'bg-[#EAF2FF] text-[#142B4A] border border-blue-200' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'hod' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-[#F5F7FA] text-slate-600 text-[11px] uppercase">
                <th className="py-2.5 px-3">Reg No</th>
                <th className="py-2.5 px-3">Student</th>
                <th className="py-2.5 px-3">LeetCode</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-center">E / M / H</th>
                <th className="py-2.5 px-3 text-center">Total Since Start</th>
                <th className="py-2.5 px-3 text-center">This Week</th>
                <th className="py-2.5 px-3 text-center">Posted Qs</th>
                <th className="py-2.5 px-3">Last Solved / Checked</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.hodView.map(r => {
                const statusNotOk = r.status !== 'OK';
                return (
                  <tr key={r.studentProfileId} className={statusNotOk ? 'bg-[#FCE8B2]/70' : 'hover:bg-slate-50'}>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#142B4A]">{r.regNumber}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-[#142B4A]">{r.name}</div>
                      <div className="text-[11px] text-slate-500">{r.section}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      {r.leetcodeUsername ? (
                        <a
                          href={`https://leetcode.com/u/${r.leetcodeUsername}/`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#2855A6] hover:underline"
                        >
                          @{r.leetcodeUsername}
                        </a>
                      ) : (
                        <span className="text-slate-400">Not linked</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        title={r.statusDetail || ''}
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          r.status === 'OK'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-200 text-amber-950'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <span className="text-emerald-700 font-semibold">{r.easy}</span> /{' '}
                      <span className="text-amber-700 font-semibold">{r.medium}</span> /{' '}
                      <span className="text-rose-700 font-semibold">{r.hard}</span>
                    </td>
                    <td className="py-2.5 px-3 text-center font-extrabold text-[#142B4A]">{r.total}</td>
                    <td className={`py-2.5 px-3 text-center font-bold ${r.belowTarget ? 'bg-[#F4C7C3] text-rose-900' : 'text-[#2855A6]'}`}>
                      {r.thisWeek}
                    </td>
                    <td className="py-2.5 px-3 text-center font-semibold">
                      {r.postedTotal > 0 ? `${r.postedDone} of ${r.postedTotal}` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-slate-600">
                      <div>Solved: {r.lastSolvedOn || '—'}</div>
                      <div className="text-slate-400">{r.lastCheckedAt ? formatDateTime(r.lastCheckedAt) : 'Not checked'}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'abnormal' && (
        <div className="space-y-2">
          {data.abnormalActivities.length === 0 ? (
            <p className="text-slate-500 py-4 text-center">No abnormal single-interval jumps (&ge;{data.settings.abnormalJump}) detected.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F5F7FA] text-slate-600 text-[11px] uppercase">
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-3">Student</th>
                    <th className="py-2 px-3 text-center">Jump</th>
                    <th className="py-2 px-3 text-center">E / M / H Delta</th>
                    <th className="py-2 px-3">Reviewer Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.abnormalActivities.map(a => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3">{a.date}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[#142B4A]">{a.name} ({a.regNumber})</div>
                        <div className="text-[11px] text-slate-500">{a.section}</div>
                      </td>
                      <td className="py-2.5 px-3 text-center font-extrabold text-rose-700">
                        <span className="inline-flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" />+{a.jumpCount}</span>
                      </td>
                      <td className="py-2.5 px-3 text-center">+{a.easyDelta} / +{a.mediumDelta} / +{a.hardDelta}</td>
                      <td className="py-2.5 px-3">
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={noteDrafts[a.id] ?? ''}
                            onChange={e => setNoteDrafts(prev => ({ ...prev, [a.id]: e.target.value }))}
                            placeholder="Add verification note..."
                            className="flex-1 px-2.5 py-1 rounded-lg border border-slate-300"
                          />
                          <button
                            type="button"
                            onClick={() => saveAbnormalNote(a.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2855A6] text-white font-semibold"
                          >
                            <Save className="w-3 h-3" /> Save
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'weekly' && (
        <div className="overflow-x-auto">
          {data.weeklyReports.length === 0 ? (
            <p className="text-slate-500 py-4 text-center">Sunday weekly snapshot rows will appear here after the first Sunday nightly run.</p>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F5F7FA] text-slate-600 text-[11px] uppercase">
                  <th className="py-2 px-3">Week Ending</th>
                  <th className="py-2 px-3">Student</th>
                  <th className="py-2 px-3 text-center">E / M / H</th>
                  <th className="py-2 px-3 text-center">This Week</th>
                  <th className="py-2 px-3 text-center">Total Since Start</th>
                  <th className="py-2 px-3">Flag</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.weeklyReports.map(w => (
                  <tr key={w.id}>
                    <td className="py-2 px-3 font-semibold">{w.weekEnding} (Wk {w.weekNumber})</td>
                    <td className="py-2 px-3">{w.name} ({w.regNumber})</td>
                    <td className="py-2 px-3 text-center">{w.easy} / {w.medium} / {w.hard}</td>
                    <td className="py-2 px-3 text-center font-bold">{w.solvedThisWeek}</td>
                    <td className="py-2 px-3 text-center font-bold">{w.totalSinceStart}</td>
                    <td className="py-2 px-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${w.targetMet ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                        {w.flag || 'Target met'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'daily' && (
        <div className="overflow-x-auto">
          {data.dailyLogs.length === 0 ? (
            <p className="text-slate-500 py-4 text-center">No daily log snapshots yet.</p>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F5F7FA] text-slate-600 text-[11px] uppercase">
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 px-3">Student</th>
                  <th className="py-2 px-3 text-center">Easy</th>
                  <th className="py-2 px-3 text-center">Medium</th>
                  <th className="py-2 px-3 text-center">Hard</th>
                  <th className="py-2 px-3 text-center">LeetCode Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.dailyLogs.map(d => (
                  <tr key={d.id}>
                    <td className="py-2 px-3 font-mono">{d.date}</td>
                    <td className="py-2 px-3">{d.name} ({d.regNumber})</td>
                    <td className="py-2 px-3 text-center text-emerald-700 font-semibold">{d.easy}</td>
                    <td className="py-2 px-3 text-center text-amber-700 font-semibold">{d.medium}</td>
                    <td className="py-2 px-3 text-center text-rose-700 font-semibold">{d.hard}</td>
                    <td className="py-2 px-3 text-center font-bold text-[#142B4A]">{d.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};
