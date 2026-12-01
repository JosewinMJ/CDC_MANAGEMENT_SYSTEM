import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { ShieldCheck, GraduationCap, BriefcaseBusiness } from 'lucide-react';
import type { PortalScope } from '@cdc/shared-types';
import { useAuth } from '../context/AuthContext';
import { Button, FeedbackBanner, Input } from '../design-kit';
import styles from './PortalGatewayPage.module.css';

const PORTALS: Array<{
  scope: PortalScope;
  tag: string;
  title: string;
  desc: string;
  sampleEmail: string;
  icon: React.ReactNode;
}> = [
  {
    scope: 'student',
    tag: 'Student Workspace',
    title: 'Student Placement & Internship Portal',
    desc: 'Track CGPA dossier verification, drive eligibility checks, internship completion certificates, LeetCode DSA milestones, and mentor chat.',
    sampleEmail: 'user@vitstudent.ac.in',
    icon: <GraduationCap size={20} />,
  },
  {
    scope: 'guide',
    tag: 'Faculty Mentor',
    title: 'Faculty Guide & HOD DSA Portal',
    desc: 'Verify academic marksheets, approve student internship tracks, review daily coding tracker syncs, and message mentees directly or in bulk.',
    sampleEmail: 'k.ramanathan@vit.ac.in',
    icon: <BriefcaseBusiness size={20} />,
  },
  {
    scope: 'admin',
    tag: 'Placement Cell',
    title: 'CDC Admin Command & Control',
    desc: 'Manage placement drives, advance application stages, export PDFKit reports, import/export Excel sheets, MOUs, consultancies, and audit logs.',
    sampleEmail: 'cdc.admin@vit.ac.in',
    icon: <ShieldCheck size={20} />,
  },
];

export function PortalGatewayPage() {
  const navigate = useNavigate();
  const { loginDirect, loginWithGoogle } = useAuth();
  const [busyPortal, setBusyPortal] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const googleClientConfigured = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);

  async function enterDirect(scope: PortalScope) {
    setErrorMsg(null);
    setBusyPortal(scope);
    try {
      const user = await loginDirect(scope);
      navigate(`/${user.resolvedPortal}/dashboard`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start portal session.');
    } finally {
      setBusyPortal(null);
    }
  }

  async function handleInstitutionalEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!emailInput.trim()) return;
    setErrorMsg(null);
    setBusyPortal('email');
    try {
      const user = await loginWithGoogle({ email: emailInput.trim() });
      navigate(`/${user.resolvedPortal}/dashboard`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Email lookup failed.');
    } finally {
      setBusyPortal(null);
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <div className={styles.brandRow}>
          <img src="/christ-logo.png" alt="Institution Logo" className={styles.logo} />
          <div>
            <h1 className={styles.title}>Career Development Centre</h1>
            <p className={styles.subtitle}>
              Unified Placement, Internship & DSA Readiness Platform
            </p>
          </div>
        </div>
        <span>React 19 · Express 5 · Prisma 7 · Supabase Ready</span>
      </header>

      <main className={styles.container}>
        <section className={styles.hero}>
          <div>
            <h2 className={styles.heroHeading}>
              Single Institutional Gateway for Students, Guides & CDC
            </h2>
            <p className={styles.heroLead}>
              Sign in with Google Workspace or launch any portal workspace directly for presentation
              and offline-first development. Every route, schema validation rule, and PDF/XLSX
              export is shared end-to-end in TypeScript.
            </p>
          </div>

          <div className={styles.ssoCard}>
            <h3 className={styles.ssoTitle}>Institutional Sign-In</h3>
            <p className={styles.ssoHint}>
              Google OAuth verifies institutional accounts automatically, or enter a seeded email
              below.
            </p>
            {googleClientConfigured ? (
              <GoogleLogin
                onSuccess={async (cred) => {
                  if (!cred.credential) return;
                  try {
                    const user = await loginWithGoogle({ idToken: cred.credential });
                    navigate(`/${user.resolvedPortal}/dashboard`);
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Google sign-in rejected.');
                  }
                }}
                onError={() => setErrorMsg('Google sign-in dialog was cancelled or blocked.')}
              />
            ) : (
              <p className={styles.ssoHint}>
                Tip: Set <code>VITE_GOOGLE_CLIENT_ID</code> to enable the interactive Google OAuth
                button.
              </p>
            )}

            <form className={styles.emailForm} onSubmit={handleInstitutionalEmail}>
              <Input
                type="email"
                aria-label="Institutional Email"
                placeholder="e.g. user@vitstudent.ac.in"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
              />
              <Button type="submit" disabled={busyPortal === 'email'}>
                {busyPortal === 'email' ? 'Signing in...' : 'Sign In'}
              </Button>
            </form>
          </div>
        </section>

        {errorMsg && (
          <FeedbackBanner tone="error" message={errorMsg} onClose={() => setErrorMsg(null)} />
        )}

        <section className={styles.portalGrid} aria-label="Direct Portal Selectors">
          {PORTALS.map((item) => (
            <article key={item.scope} className={styles.portalCard}>
              <div className={styles.portalTag}>{item.tag}</div>
              <h3 className={styles.portalTitle}>{item.title}</h3>
              <p className={styles.portalDesc}>{item.desc}</p>
              <div className={styles.orRow}>
                <Button
                  variant="primary"
                  onClick={() => enterDirect(item.scope)}
                  disabled={busyPortal !== null}
                >
                  {item.icon}
                  <span>
                    {busyPortal === item.scope ? 'Entering Portal...' : `Open ${item.tag}`}
                  </span>
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setEmailInput(item.sampleEmail)}
                  disabled={busyPortal !== null}
                >
                  Use {item.sampleEmail}
                </Button>
              </div>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
