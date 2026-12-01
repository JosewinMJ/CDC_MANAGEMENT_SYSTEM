import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CorrectionRequestSchema,
  UpdateSkillsSchema,
  UpdateStudentPersonalSchema,
} from '@cdc/shared-types';
import { apiRequest, downloadProtectedFile } from '../../lib/api';
import { Badge, Button, Card, Field, Input, Select, Table, Tabs, Textarea } from '../../design-kit';
import styles from '../../pages/PortalViews.module.css';

export interface StudentProfileData {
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
    projects?: Array<{
      id: string;
      title: string;
      description: string;
      technologies: string[];
      githubUrl?: string;
    }>;
    certifications?: Array<{
      id: string;
      title: string;
      issuer: string;
      date?: string;
    }>;
    achievements?: string[];
  };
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
    currentValue: string;
    requestedValue: string;
    status: string;
  }>;
}

export function StudentProfileView({
  me,
  internships,
  applications,
  onNotify,
}: {
  me: StudentProfileData;
  internships: Array<{
    id: number;
    companyName: string;
    roleTitle: string;
    track: string;
    durationWeeks: number;
    status: string;
  }>;
  applications: Array<{
    id: number;
    status: string;
    company?: { name: string };
    jobRole?: { roleTitle: string; packageLpa: number };
  }>;
  onNotify: (tone: 'success' | 'error', message: string) => void;
}) {
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState('personal');

  const [phone, setPhone] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('');
  const [address, setAddress] = useState('');

  const [corrField, setCorrField] = useState('currentCgpa');
  const [corrValue, setCorrValue] = useState('');
  const [corrReason, setCorrReason] = useState('');

  const [techCsv, setTechCsv] = useState('');
  const [nonTechCsv, setNonTechCsv] = useState('');
  const [langsCsv, setLangsCsv] = useState('');
  const [toolsCsv, setToolsCsv] = useState('');
  const [achCsv, setAchCsv] = useState('');
  const [projTitle, setProjTitle] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projTech, setProjTech] = useState('');
  const [projUrl, setProjUrl] = useState('');
  const [certTitle, setCertTitle] = useState('');
  const [certIssuer, setCertIssuer] = useState('');
  const [certDate, setCertDate] = useState('');

  const [docCategory, setDocCategory] = useState('Resume');
  const [docFile, setDocFile] = useState<File | null>(null);

  const personalMut = useMutation({
    mutationFn: (payload: unknown) =>
      apiRequest('/students/me/personal', { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-me'] });
      onNotify('success', 'Personal contact details updated.');
    },
    onError: (err) => onNotify('error', err.message),
  });

  const skillsMut = useMutation({
    mutationFn: (payload: unknown) =>
      apiRequest('/students/me/skills', { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-me'] });
      onNotify('success', 'Professional profile updated.');
    },
    onError: (err) => onNotify('error', err.message),
  });

  const corrMut = useMutation({
    mutationFn: (payload: unknown) =>
      apiRequest('/students/me/academic-correction', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setCorrValue('');
      setCorrReason('');
      qc.invalidateQueries({ queryKey: ['student-me'] });
      onNotify('success', 'Correction ticket submitted for CDC Admin verification.');
    },
    onError: (err) => onNotify('error', err.message),
  });

  const uploadDocMut = useMutation({
    mutationFn: async () => {
      if (!docFile) throw new Error('Choose a file first.');
      const fd = new FormData();
      fd.append('file', docFile);
      fd.append('category', docCategory);
      return apiRequest('/students/me/documents', { method: 'POST', body: fd });
    },
    onSuccess: () => {
      setDocFile(null);
      qc.invalidateQueries({ queryKey: ['student-me'] });
      onNotify('success', 'Certificate uploaded to private vault.');
    },
    onError: (err) => onNotify('error', err.message),
  });

  const deleteDocMut = useMutation({
    mutationFn: (id: number) => apiRequest(`/students/me/documents/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-me'] });
      onNotify('success', 'Document removed.');
    },
    onError: (err) => onNotify('error', err.message),
  });

  const splitCsv = (raw: string, fallback: string[]) =>
    raw
      ? raw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : fallback;

  function currentSkillsPayload() {
    return {
      technicalSkills: splitCsv(techCsv, me.skills?.technicalSkills ?? []),
      nonTechnicalSkills: splitCsv(nonTechCsv, me.skills?.nonTechnicalSkills ?? []),
      programmingLanguages: splitCsv(langsCsv, me.skills?.programmingLanguages ?? []),
      toolsAndTechnologies: splitCsv(toolsCsv, me.skills?.toolsAndTechnologies ?? []),
      projects: me.skills?.projects ?? [],
      certifications: me.skills?.certifications ?? [],
      achievements: splitCsv(achCsv, me.skills?.achievements ?? []),
    };
  }

  return (
    <div className={styles.stack}>
      <Tabs
        active={subTab}
        onChange={setSubTab}
        tabs={[
          { id: 'personal', label: '1. Personal Info' },
          { id: 'academic', label: '2. Academic Records' },
          { id: 'skills', label: '3. Skills, Projects & Certs' },
          { id: 'documents', label: `4. Document Vault (${me.documents.length})` },
          { id: 'internships', label: `5. Internship History (${internships.length})` },
          { id: 'placements', label: `6. Placement History (${applications.length})` },
        ]}
      />

      {subTab === 'personal' && (
        <div className={styles.splitGrid}>
          <Card title="Institutional Identity" subtitle="Verified from university directory">
            <div className={styles.stack}>
              <div>
                <strong>Full Name:</strong> {me.fullName}
              </div>
              <div>
                <strong>Registration Number:</strong> {me.regNumber}
              </div>
              <div>
                <strong>Institutional Email:</strong> {me.email}
              </div>
              <div>
                <strong>Academic Year:</strong> {me.academicYear}
              </div>
              <div>
                <strong>Assigned Faculty Guide:</strong> {me.assignedGuideName || 'Unassigned'} (
                {me.assignedGuideEmail || '—'})
              </div>
            </div>
          </Card>

          <Card title="Editable Personal Details">
            <form
              className={styles.stack}
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = UpdateStudentPersonalSchema.safeParse({
                  phone: phone || me.phone || undefined,
                  dob: dob || me.dob || undefined,
                  gender: gender || me.gender || undefined,
                  address: address || me.address || undefined,
                });
                if (!parsed.success) {
                  onNotify('error', parsed.error.issues[0]?.message || 'Check personal fields.');
                  return;
                }
                personalMut.mutate(parsed.data);
              }}
            >
              <div className={styles.formGrid}>
                <Field label="Phone">
                  <Input value={phone || me.phone} onChange={(e) => setPhone(e.target.value)} />
                </Field>
                <Field label="Date of Birth">
                  <Input
                    type="date"
                    value={dob || me.dob}
                    onChange={(e) => setDob(e.target.value)}
                  />
                </Field>
                <Field label="Gender">
                  <Input
                    value={gender || me.gender}
                    onChange={(e) => setGender(e.target.value)}
                    placeholder="e.g. Male / Female"
                  />
                </Field>
              </div>
              <Field label="Address">
                <Textarea
                  value={address || me.address}
                  onChange={(e) => setAddress(e.target.value)}
                  rows={2}
                />
              </Field>
              <Button type="submit" disabled={personalMut.isPending}>
                Save Personal Information
              </Button>
            </form>
          </Card>
        </div>
      )}

      {subTab === 'academic' && (
        <div className={styles.splitGrid}>
          <Card
            title="Academic Transcript Summary"
            action={
              <Badge
                tone={me.academicRecord.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}
              >
                {me.academicRecord.verificationStatus}
              </Badge>
            }
          >
            <div className={styles.stack}>
              <p className={styles.muted}>
                {me.academicRecord.degree} ({me.academicRecord.branch}) · Batch{' '}
                {me.academicRecord.graduationYear} · Sem {me.academicRecord.semester}
              </p>
              <p>
                <strong>CGPA:</strong> {me.academicRecord.currentCgpa} · <strong>10th:</strong>{' '}
                {me.academicRecord.tenthMarks}% · <strong>12th:</strong>{' '}
                {me.academicRecord.twelfthMarks}% · <strong>Active Backlogs:</strong>{' '}
                {me.academicRecord.activeBacklogs}
              </p>
              {Array.isArray(me.academicRecord.semesterResults) &&
                me.academicRecord.semesterResults.length > 0 && (
                  <Table>
                    <thead>
                      <tr>
                        <th>Semester</th>
                        <th>SGPA</th>
                        <th>Credits</th>
                      </tr>
                    </thead>
                    <tbody>
                      {me.academicRecord.semesterResults.map((s) => (
                        <tr key={s.semester}>
                          <td>Semester {s.semester}</td>
                          <td>{s.gpa}</td>
                          <td>{s.credits ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
            </div>
          </Card>

          <Card title="Request Official Academic Correction">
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
                  onNotify('error', parsed.error.issues[0]?.message || 'Check correction fields.');
                  return;
                }
                corrMut.mutate(parsed.data);
              }}
            >
              <Field label="Field">
                <Select value={corrField} onChange={(e) => setCorrField(e.target.value)}>
                  <option value="currentCgpa">Current CGPA</option>
                  <option value="activeBacklogs">Active Backlogs</option>
                  <option value="tenthMarks">10th Percentage</option>
                  <option value="twelfthMarks">12th Percentage</option>
                </Select>
              </Field>
              <Field label="Requested Value">
                <Input value={corrValue} onChange={(e) => setCorrValue(e.target.value)} />
              </Field>
              <Field label="Justification">
                <Textarea
                  value={corrReason}
                  onChange={(e) => setCorrReason(e.target.value)}
                  rows={2}
                />
              </Field>
              <Button type="submit" disabled={corrMut.isPending}>
                Submit Correction Request
              </Button>
            </form>
          </Card>
        </div>
      )}

      {subTab === 'skills' && (
        <div className={styles.stack}>
          <Card title="Technical, Non-Technical Skills & Languages">
            <form
              className={styles.formGrid}
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = UpdateSkillsSchema.safeParse(currentSkillsPayload());
                if (!parsed.success) {
                  onNotify('error', 'Check skills fields.');
                  return;
                }
                skillsMut.mutate(parsed.data);
              }}
            >
              <Field label="Technical Skills (CSV)">
                <Input
                  value={techCsv || (me.skills?.technicalSkills ?? []).join(', ')}
                  onChange={(e) => setTechCsv(e.target.value)}
                  placeholder="React, Node.js, PostgreSQL"
                />
              </Field>
              <Field label="Programming Languages (CSV)">
                <Input
                  value={langsCsv || (me.skills?.programmingLanguages ?? []).join(', ')}
                  onChange={(e) => setLangsCsv(e.target.value)}
                  placeholder="TypeScript, Python, Java"
                />
              </Field>
              <Field label="Tools & Cloud (CSV)">
                <Input
                  value={toolsCsv || (me.skills?.toolsAndTechnologies ?? []).join(', ')}
                  onChange={(e) => setToolsCsv(e.target.value)}
                  placeholder="Docker, Prisma, Git"
                />
              </Field>
              <Field label="Non-Technical Skills (CSV)">
                <Input
                  value={nonTechCsv || (me.skills?.nonTechnicalSkills ?? []).join(', ')}
                  onChange={(e) => setNonTechCsv(e.target.value)}
                  placeholder="Leadership, Technical Writing"
                />
              </Field>
              <Field label="Achievements (CSV)">
                <Input
                  value={achCsv || (me.skills?.achievements ?? []).join(', ')}
                  onChange={(e) => setAchCsv(e.target.value)}
                  placeholder="SIH Finalist, ICPC Regionalist"
                />
              </Field>
              <div style={{ alignSelf: 'end' }}>
                <Button type="submit" disabled={skillsMut.isPending}>
                  Save All Skills
                </Button>
              </div>
            </form>
          </Card>

          <div className={styles.splitGrid}>
            <Card title="Academic & Personal Projects">
              <div className={styles.stack}>
                {(me.skills?.projects ?? []).map((p) => (
                  <div key={p.id} className={styles.subListItem}>
                    <div>
                      <strong>{p.title}</strong>
                      <p className={styles.muted}>{p.description}</p>
                      <small>{p.technologies.join(', ')}</small>
                    </div>
                    <Button
                      variant="danger"
                      onClick={() => {
                        const base = currentSkillsPayload();
                        base.projects = base.projects.filter((item) => item.id !== p.id);
                        skillsMut.mutate(base);
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
                <Input
                  value={projTitle}
                  onChange={(e) => setProjTitle(e.target.value)}
                  placeholder="Project Title"
                />
                <Textarea
                  value={projDesc}
                  onChange={(e) => setProjDesc(e.target.value)}
                  rows={2}
                  placeholder="Description"
                />
                <Input
                  value={projTech}
                  onChange={(e) => setProjTech(e.target.value)}
                  placeholder="Tech stack (CSV)"
                />
                <Input
                  value={projUrl}
                  onChange={(e) => setProjUrl(e.target.value)}
                  placeholder="GitHub URL (optional)"
                />
                <Button
                  onClick={() => {
                    if (!projTitle.trim()) return;
                    const base = currentSkillsPayload();
                    base.projects = [
                      ...base.projects,
                      {
                        id: String(Date.now()),
                        title: projTitle.trim(),
                        description: projDesc.trim(),
                        technologies: splitCsv(projTech, []),
                        githubUrl: projUrl.trim() || undefined,
                      },
                    ];
                    skillsMut.mutate(base);
                    setProjTitle('');
                    setProjDesc('');
                    setProjTech('');
                    setProjUrl('');
                  }}
                >
                  Add Project
                </Button>
              </div>
            </Card>

            <Card title="Certifications">
              <div className={styles.stack}>
                {(me.skills?.certifications ?? []).map((c) => (
                  <div key={c.id} className={styles.subListItem}>
                    <div>
                      <strong>{c.title}</strong>
                      <p className={styles.muted}>
                        {c.issuer} {c.date ? `· ${c.date}` : ''}
                      </p>
                    </div>
                    <Button
                      variant="danger"
                      onClick={() => {
                        const base = currentSkillsPayload();
                        base.certifications = base.certifications.filter(
                          (item) => item.id !== c.id
                        );
                        skillsMut.mutate(base);
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
                <Input
                  value={certTitle}
                  onChange={(e) => setCertTitle(e.target.value)}
                  placeholder="Certification Title"
                />
                <Input
                  value={certIssuer}
                  onChange={(e) => setCertIssuer(e.target.value)}
                  placeholder="Issuing Body (AWS, Coursera)"
                />
                <Input type="date" value={certDate} onChange={(e) => setCertDate(e.target.value)} />
                <Button
                  onClick={() => {
                    if (!certTitle.trim() || !certIssuer.trim()) return;
                    const base = currentSkillsPayload();
                    base.certifications = [
                      ...base.certifications,
                      {
                        id: String(Date.now()),
                        title: certTitle.trim(),
                        issuer: certIssuer.trim(),
                        date: certDate || undefined,
                      },
                    ];
                    skillsMut.mutate(base);
                    setCertTitle('');
                    setCertIssuer('');
                    setCertDate('');
                  }}
                >
                  Add Certification
                </Button>
              </div>
            </Card>
          </div>
        </div>
      )}

      {subTab === 'documents' && (
        <Card title="Certificates & Private Document Vault">
          <div className={styles.stack}>
            <div className={styles.row}>
              <Select value={docCategory} onChange={(e) => setDocCategory(e.target.value)}>
                <option value="Resume">Resume / CV</option>
                <option value="Semester Marksheet">Semester Marksheet</option>
                <option value="Internship Offer Letter">Internship Offer Letter</option>
                <option value="Internship Certificate">Internship Completion Certificate</option>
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
                Upload Document
              </Button>
            </div>
            <Table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Category</th>
                  <th>Size</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {me.documents.map((doc) => (
                  <tr key={doc.id}>
                    <td>{doc.name}</td>
                    <td>{doc.category}</td>
                    <td>{doc.fileSize}</td>
                    <td>
                      <Badge tone={doc.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}>
                        {doc.verificationStatus}
                      </Badge>
                    </td>
                    <td className={styles.row}>
                      <Button
                        variant="secondary"
                        onClick={() => downloadProtectedFile(`/documents/${doc.id}/file`, doc.name)}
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
      )}

      {subTab === 'internships' && (
        <Card title="Verified Internship History">
          <Table>
            <thead>
              <tr>
                <th>Company</th>
                <th>Role</th>
                <th>Track</th>
                <th>Weeks</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {internships.map((i) => (
                <tr key={i.id}>
                  <td>{i.companyName}</td>
                  <td>{i.roleTitle}</td>
                  <td>{i.track}</td>
                  <td>{i.durationWeeks}</td>
                  <td>
                    <Badge
                      tone={
                        i.status === 'APPROVED' || i.status === 'COMPLETED' ? 'success' : 'info'
                      }
                    >
                      {i.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      {subTab === 'placements' && (
        <Card title="Placement Application & Offer History">
          <Table>
            <thead>
              <tr>
                <th>Company</th>
                <th>Role</th>
                <th>Package</th>
                <th>Stage / Outcome</th>
              </tr>
            </thead>
            <tbody>
              {applications.map((a) => (
                <tr key={a.id}>
                  <td>{a.company?.name || 'Company'}</td>
                  <td>{a.jobRole?.roleTitle || 'Role'}</td>
                  <td>{a.jobRole?.packageLpa ?? '—'} LPA</td>
                  <td>
                    <Badge tone={a.status === 'SELECTED' ? 'success' : 'info'}>{a.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
    </div>
  );
}
