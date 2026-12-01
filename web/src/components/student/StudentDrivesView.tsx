import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { evaluateStudentEligibility, type EligibilityEvaluation } from '@cdc/shared-types';
import { apiRequest } from '../../lib/api';
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Select,
  StepperTimeline,
  Table,
  Tabs,
} from '../../design-kit';
import styles from '../../pages/PortalViews.module.css';
import type { StudentProfileData } from './StudentProfileView';

export interface CompanyDriveItem {
  id: number;
  name: string;
  industry: string;
  tier: string;
  workLocation: string;
  applicationDeadline: string;
  roles: Array<{
    id: number;
    roleTitle: string;
    jobType?: string;
    packageCtc?: string;
    packageLpa: number;
    minCgpa: number;
    minTenth?: number;
    minTwelfth?: number;
    maxActiveBacklogs?: number;
    allowedBranches?: string[];
    minCodingSolved?: number;
    status?: string;
  }>;
}

export interface StudentApplicationItem {
  id: number;
  status: string;
  nextStage?: string | null;
  appliedAt?: string;
  company?: { name: string; tier?: string };
  jobRole?: { id: number; roleTitle: string; packageLpa: number };
}

export function StudentDrivesView({
  me,
  companies,
  applications,
  codingTotal,
  onNotify,
}: {
  me?: StudentProfileData;
  companies: CompanyDriveItem[];
  applications: StudentApplicationItem[];
  codingTotal: number;
  onNotify: (tone: 'success' | 'error', message: string) => void;
}) {
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState('companies');
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState('ALL');
  const [selectedCompany, setSelectedCompany] = useState<CompanyDriveItem | null>(null);
  const [serverEval, setServerEval] = useState<EligibilityEvaluation | null>(null);

  const applyMut = useMutation({
    mutationFn: (roleId: number) =>
      apiRequest('/applications', { method: 'POST', body: JSON.stringify({ roleId }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-apps'] });
      onNotify('success', 'Application submitted successfully.');
    },
    onError: (err) => onNotify('error', err.message),
  });

  const evalMut = useMutation({
    mutationFn: (roleId: number) =>
      apiRequest<EligibilityEvaluation>('/eligibility/evaluate', {
        method: 'POST',
        body: JSON.stringify({ roleId }),
      }),
    onSuccess: (data) => setServerEval(data),
    onError: (err) => onNotify('error', err.message),
  });

  function checkLocalEligibility(
    role: CompanyDriveItem['roles'][number]
  ): EligibilityEvaluation | null {
    if (!me) return null;
    return evaluateStudentEligibility(
      {
        branch: me.academicRecord.branch,
        degree: me.academicRecord.degree,
        graduationYear: me.academicRecord.graduationYear,
        currentCgpa: me.academicRecord.currentCgpa,
        tenthPercentage: me.academicRecord.tenthMarks,
        twelfthPercentage: me.academicRecord.twelfthMarks,
        activeBacklogs: me.academicRecord.activeBacklogs,
        historicalBacklogs: me.academicRecord.historicalBacklogs,
        verificationStatus: me.academicRecord.verificationStatus as
          'VERIFIED' | 'PENDING_VERIFICATION' | 'REJECTED',
        codingSolvedTotal: codingTotal,
      },
      {
        minCgpa: role.minCgpa,
        minTenthMarks: role.minTenth ?? 70,
        minTwelfthMarks: role.minTwelfth ?? 70,
        maxActiveBacklogs: role.maxActiveBacklogs ?? 0,
        maxHistoricalBacklogs: 0,
        allowedBranches: role.allowedBranches ?? ['ALL'],
        allowedDegrees: ['B.Tech', 'M.Tech'],
        allowedGraduationYears: [me.academicRecord.graduationYear],
        minCodingProblemsSolved: role.minCodingSolved ?? 0,
      }
    );
  }

  const filteredCompanies = companies.filter((c) => {
    const q = search.trim().toLowerCase();
    const matchText =
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.industry.toLowerCase().includes(q) ||
      c.roles.some((r) => r.roleTitle.toLowerCase().includes(q));
    const matchTier = tierFilter === 'ALL' || c.tier === tierFilter;
    return matchText && matchTier;
  });

  const appliedRoleIds = new Set(applications.map((a) => a.jobRole?.id).filter(Boolean));

  return (
    <div className={styles.stack}>
      <Tabs
        active={subTab}
        onChange={setSubTab}
        tabs={[
          { id: 'companies', label: `1. Upcoming Drives (${companies.length})` },
          { id: 'eligibility', label: '2. Eligibility Checker Matrix' },
          { id: 'applications', label: `3. My Applications (${applications.length})` },
        ]}
      />

      {serverEval && (
        <Card title={`Verified Server Eligibility: ${serverEval.overallStatus}`}>
          <div className={styles.stack}>
            <div className={styles.row}>
              <Badge tone={serverEval.overallStatus === 'ELIGIBLE' ? 'success' : 'danger'}>
                {serverEval.overallStatus}
              </Badge>
              {serverEval.summaryReason && (
                <span className={styles.muted}>{serverEval.summaryReason}</span>
              )}
            </div>
            <div className={styles.pillList}>
              {Object.entries(serverEval.criteria).map(([k, c]) => (
                <span key={k} className={styles.pill}>
                  {c.label}: {c.passed ? 'Pass' : 'Fail'} ({c.studentValue} / {c.requiredValue})
                </span>
              ))}
            </div>
          </div>
        </Card>
      )}

      {subTab === 'companies' && (
        <div className={styles.stack}>
          <div className={styles.row}>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, industry, or role..."
            />
            <Select value={tierFilter} onChange={(e) => setTierFilter(e.target.value)}>
              <option value="ALL">All Tiers</option>
              <option value="marquee">Marquee</option>
              <option value="super_dream">Super Dream</option>
              <option value="dream">Dream</option>
              <option value="core">Core</option>
            </Select>
          </div>

          {filteredCompanies.map((company) => (
            <Card
              key={company.id}
              title={`${company.name} — ${company.industry}`}
              subtitle={`Tier: ${company.tier.toUpperCase()} · Location: ${company.workLocation} · Deadline: ${company.applicationDeadline}`}
              action={
                <Button variant="secondary" onClick={() => setSelectedCompany(company)}>
                  Company Details
                </Button>
              }
            >
              <Table>
                <thead>
                  <tr>
                    <th>Role</th>
                    <th>Package</th>
                    <th>Min CGPA</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {company.roles.map((role) => {
                    const localElig = checkLocalEligibility(role);
                    const applied = appliedRoleIds.has(role.id);
                    return (
                      <tr key={role.id}>
                        <td>{role.roleTitle}</td>
                        <td>{role.packageLpa} LPA</td>
                        <td>{role.minCgpa}</td>
                        <td>
                          {localElig && (
                            <Badge
                              tone={localElig.overallStatus === 'ELIGIBLE' ? 'success' : 'warning'}
                            >
                              {localElig.overallStatus}
                            </Badge>
                          )}
                        </td>
                        <td className={styles.row}>
                          <Button variant="secondary" onClick={() => evalMut.mutate(role.id)}>
                            Check Details
                          </Button>
                          <Button
                            onClick={() => applyMut.mutate(role.id)}
                            disabled={applied || role.status === 'closed'}
                          >
                            {applied ? 'Applied ✓' : 'Apply'}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </Card>
          ))}
        </div>
      )}

      {subTab === 'eligibility' && (
        <Card
          title="All-Drives Academic Eligibility Matrix"
          subtitle="Computed live from your dossier via @cdc/shared-types"
        >
          <Table>
            <thead>
              <tr>
                <th>Company & Role</th>
                <th>Branches</th>
                <th>Min CGPA / Backlogs</th>
                <th>Status</th>
                <th>Explanation</th>
              </tr>
            </thead>
            <tbody>
              {companies.flatMap((c) =>
                c.roles.map((r) => {
                  const res = checkLocalEligibility(r);
                  return (
                    <tr key={`${c.id}-${r.id}`}>
                      <td>
                        <strong>{c.name}</strong> — {r.roleTitle}
                      </td>
                      <td>{(r.allowedBranches ?? ['ALL']).join(', ')}</td>
                      <td>
                        {r.minCgpa} CGPA / ≤ {r.maxActiveBacklogs ?? 0} backlogs
                      </td>
                      <td>
                        <Badge tone={res?.overallStatus === 'ELIGIBLE' ? 'success' : 'danger'}>
                          {res?.overallStatus ?? '—'}
                        </Badge>
                      </td>
                      <td>{res?.summaryReason || 'Satisfies all mandatory criteria'}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </Table>
        </Card>
      )}

      {subTab === 'applications' && (
        <Card title="Placement Application Timeline & Outcomes">
          <div className={styles.stack}>
            {applications.length === 0 ? (
              <p className={styles.muted}>No applications submitted yet.</p>
            ) : (
              applications.map((a) => {
                const st = a.status;
                const rejected = st === 'REJECTED' || st === 'NOT_SELECTED';
                const steps: Array<{ label: string; state: 'done' | 'pending' | 'rejected' }> = [
                  { label: 'Applied', state: 'done' },
                  {
                    label: 'Shortlisted',
                    state: ['SHORTLISTED', 'INTERVIEW', 'SELECTED'].includes(st)
                      ? 'done'
                      : rejected
                        ? 'rejected'
                        : 'pending',
                  },
                  {
                    label: 'Interview',
                    state: ['INTERVIEW', 'SELECTED'].includes(st)
                      ? 'done'
                      : rejected
                        ? 'rejected'
                        : 'pending',
                  },
                  {
                    label: st === 'SELECTED' ? 'Selected 🎉' : 'Final Offer',
                    state: st === 'SELECTED' ? 'done' : rejected ? 'rejected' : 'pending',
                  },
                ];
                return (
                  <div key={a.id} className={styles.subListItem}>
                    <div className={styles.stack}>
                      <div>
                        <strong>{a.company?.name || 'Company'}</strong> —{' '}
                        {a.jobRole?.roleTitle || 'Role'} ({a.jobRole?.packageLpa ?? '—'} LPA)
                        {a.nextStage ? ` · Next: ${a.nextStage}` : ''}
                      </div>
                      <StepperTimeline steps={steps} />
                    </div>
                    <Badge tone={st === 'SELECTED' ? 'success' : rejected ? 'danger' : 'info'}>
                      {st}
                    </Badge>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(selectedCompany)}
        title={selectedCompany?.name || ''}
        onClose={() => setSelectedCompany(null)}
      >
        {selectedCompany && (
          <div className={styles.stack}>
            <p>
              <strong>Industry:</strong> {selectedCompany.industry} · <strong>Tier:</strong>{' '}
              {selectedCompany.tier.toUpperCase()}
            </p>
            <p>
              <strong>Location:</strong> {selectedCompany.workLocation} · <strong>Deadline:</strong>{' '}
              {selectedCompany.applicationDeadline}
            </p>
            {selectedCompany.roles.map((r) => (
              <div key={r.id} className={styles.card}>
                <strong>{r.roleTitle}</strong> ({r.jobType || 'Full-time'} ·{' '}
                {r.packageCtc || `${r.packageLpa} LPA`})
                <p className={styles.muted}>
                  Min CGPA: {r.minCgpa} · 10th: {r.minTenth ?? 70}% · 12th: {r.minTwelfth ?? 70}% ·
                  Eligible Branches: {(r.allowedBranches ?? ['ALL']).join(', ')}
                </p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
