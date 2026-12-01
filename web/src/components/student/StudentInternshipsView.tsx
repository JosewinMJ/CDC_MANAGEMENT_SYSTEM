import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { InternshipSubmitSchema } from '@cdc/shared-types';
import { apiRequest } from '../../lib/api';
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Select,
  StepperTimeline,
  Tabs,
  Textarea,
} from '../../design-kit';
import styles from '../../pages/PortalViews.module.css';
import type { CompanyDriveItem } from './StudentDrivesView';

export interface StudentInternshipItem {
  id: number;
  track: string;
  companyName: string;
  roleTitle: string;
  workProfile?: string;
  durationWeeks: number;
  stipend?: string | null;
  status: string;
  completionDocName?: string | null;
}

export function StudentInternshipsView({
  internships,
  companies,
  onNotify,
}: {
  internships: StudentInternshipItem[];
  companies: CompanyDriveItem[];
  onNotify: (tone: 'success' | 'error', message: string) => void;
}) {
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState('my');
  const [track, setTrack] = useState<
    'summer_internship' | 'hybrid_internship' | 'semester_internship'
  >('summer_internship');
  const [companyName, setCompanyName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [workProfile, setWorkProfile] = useState('');
  const [durationWeeks, setDurationWeeks] = useState('8');
  const [stipend, setStipend] = useState('');
  const [mode, setMode] = useState<'Onsite' | 'Remote' | 'Hybrid'>('Hybrid');
  const [startDate, setStartDate] = useState('2026-05-01');
  const [endDate, setEndDate] = useState('2026-07-01');

  const submitMut = useMutation({
    mutationFn: (payload: unknown) =>
      apiRequest('/internships/register', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setCompanyName('');
      setRoleTitle('');
      setWorkProfile('');
      setSubTab('my');
      qc.invalidateQueries({ queryKey: ['student-internships'] });
      onNotify('success', 'Internship submitted to Faculty Guide review.');
    },
    onError: (err) => onNotify('error', err.message),
  });

  const completeMut = useMutation({
    mutationFn: (id: number) =>
      apiRequest(`/internships/${id}/completion`, {
        method: 'POST',
        body: JSON.stringify({ completionDocName: 'Internship_Completion_Certificate.pdf' }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-internships'] });
      onNotify('success', 'Completion certificate logged cleanly.');
    },
    onError: (err) => onNotify('error', err.message),
  });

  const applyRoleMut = useMutation({
    mutationFn: (roleId: number) =>
      apiRequest('/applications', { method: 'POST', body: JSON.stringify({ roleId }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-apps'] });
      onNotify('success', 'Applied to CDC internship opportunity.');
    },
    onError: (err) => onNotify('error', err.message),
  });

  const internshipDrives = companies.filter((c) =>
    c.roles.some((r) => (r.jobType || '').toLowerCase().includes('intern'))
  );

  return (
    <div className={styles.stack}>
      <Tabs
        active={subTab}
        onChange={setSubTab}
        tabs={[
          { id: 'my', label: `1. My Internships & Workflow (${internships.length})` },
          { id: 'register', label: '2. Register Independent Internship' },
          { id: 'opportunities', label: `3. CDC Internship Drives (${internshipDrives.length})` },
        ]}
      />

      {subTab === 'my' && (
        <div className={styles.stack}>
          {internships.length === 0 ? (
            <Card title="No Internship Submissions">
              <p className={styles.muted}>
                Register an external internship or apply to CDC internship opportunities.
              </p>
            </Card>
          ) : (
            internships.map((i) => {
              const st = i.status;
              const rejected = st === 'REJECTED';
              const steps: Array<{ label: string; state: 'done' | 'pending' | 'rejected' }> = [
                { label: 'Submitted', state: 'done' },
                {
                  label: 'Guide Review',
                  state: ['PENDING_CDC_APPROVAL', 'APPROVED', 'COMPLETED'].includes(st)
                    ? 'done'
                    : rejected
                      ? 'rejected'
                      : 'pending',
                },
                {
                  label: 'CDC Approval',
                  state: ['APPROVED', 'COMPLETED'].includes(st)
                    ? 'done'
                    : rejected
                      ? 'rejected'
                      : 'pending',
                },
                {
                  label: 'Completion Evidence',
                  state: st === 'COMPLETED' ? 'done' : 'pending',
                },
              ];

              return (
                <Card
                  key={i.id}
                  title={`${i.companyName} — ${i.roleTitle}`}
                  subtitle={`Track: ${i.track.replace('_', ' ')} · ${i.durationWeeks} weeks ${i.stipend ? `· ${i.stipend}` : ''}`}
                  action={
                    <div className={styles.row}>
                      <Badge
                        tone={
                          st === 'APPROVED' || st === 'COMPLETED'
                            ? 'success'
                            : rejected
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {st}
                      </Badge>
                      {st === 'APPROVED' && (
                        <Button variant="secondary" onClick={() => completeMut.mutate(i.id)}>
                          Submit Completion Certificate
                        </Button>
                      )}
                    </div>
                  }
                >
                  <div className={styles.stack}>
                    {i.workProfile && <p className={styles.muted}>{i.workProfile}</p>}
                    <StepperTimeline steps={steps} />
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}

      {subTab === 'register' && (
        <Card title="Register Independent / Industry Internship">
          <form
            className={styles.stack}
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = InternshipSubmitSchema.safeParse({
                track,
                companyName,
                roleTitle,
                workProfile,
                durationWeeks: Number(durationWeeks),
                stipend: stipend || undefined,
                mode,
                startDate,
                endDate,
              });
              if (!parsed.success) {
                onNotify('error', parsed.error.issues[0]?.message || 'Check internship inputs.');
                return;
              }
              submitMut.mutate(parsed.data);
            }}
          >
            <div className={styles.formGrid}>
              <Field label="Internship Track">
                <Select value={track} onChange={(e) => setTrack(e.target.value as typeof track)}>
                  <option value="summer_internship">Summer Internship</option>
                  <option value="hybrid_internship">Hybrid Internship</option>
                  <option value="semester_internship">Semester Long Internship</option>
                </Select>
              </Field>
              <Field label="Work Mode">
                <Select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
                  <option value="Hybrid">Hybrid</option>
                  <option value="Onsite">Onsite</option>
                  <option value="Remote">Remote</option>
                </Select>
              </Field>
              <Field label="Company Name">
                <Input
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  required
                />
              </Field>
              <Field label="Role Title">
                <Input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} required />
              </Field>
              <Field label="Duration (Weeks)">
                <Input
                  type="number"
                  value={durationWeeks}
                  onChange={(e) => setDurationWeeks(e.target.value)}
                />
              </Field>
              <Field label="Stipend">
                <Input
                  value={stipend}
                  onChange={(e) => setStipend(e.target.value)}
                  placeholder="INR 30,000 / month"
                />
              </Field>
              <Field label="Start Date">
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </Field>
              <Field label="End Date">
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </Field>
            </div>
            <Field label="Work Profile & Responsibilities">
              <Textarea
                value={workProfile}
                onChange={(e) => setWorkProfile(e.target.value)}
                rows={3}
                required
              />
            </Field>
            <Button type="submit" disabled={submitMut.isPending}>
              Submit for Guide & CDC Approval
            </Button>
          </form>
        </Card>
      )}

      {subTab === 'opportunities' && (
        <Card title="CDC-Published Internship Opportunities">
          {internshipDrives.length === 0 ? (
            <p className={styles.muted}>
              No internship-specific CDC drives open right now — check Placement Drives or register
              your own.
            </p>
          ) : (
            internshipDrives.map((c) => (
              <div key={c.id} className={styles.subListItem}>
                <div>
                  <strong>{c.name}</strong> — {c.workLocation} (Deadline {c.applicationDeadline})
                </div>
                <div className={styles.row}>
                  {c.roles.map((r) => (
                    <Button key={r.id} onClick={() => applyRoleMut.mutate(r.id)}>
                      Apply {r.roleTitle}
                    </Button>
                  ))}
                </div>
              </div>
            ))
          )}
        </Card>
      )}
    </div>
  );
}
