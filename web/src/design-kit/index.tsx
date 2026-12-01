import React, { useState } from 'react';
import { Bell, CheckCircle2, Clock, XCircle } from 'lucide-react';
import styles from './primitives.module.css';

export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
}) {
  const variantMap = {
    primary: styles.btnPrimary,
    secondary: styles.btnSecondary,
    danger: styles.btnDanger,
    ghost: styles.btnGhost,
  } as const;

  return (
    <button type={type} className={`${styles.btn} ${variantMap[variant]} ${className}`} {...rest} />
  );
}

export function Card({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`${styles.card} ${className}`}>
      {(title || action) && (
        <header className={styles.cardHeader}>
          <div>
            {title && <h2 className={styles.cardTitle}>{title}</h2>}
            {subtitle && <p className={styles.cardSubtitle}>{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Badge({
  tone = 'neutral',
  children,
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
}) {
  const toneMap: Record<BadgeTone, string> = {
    neutral: styles.badgeNeutral,
    info: styles.badgeInfo,
    success: styles.badgeSuccess,
    warning: styles.badgeWarning,
    danger: styles.badgeDanger,
  };
  return <span className={`${styles.badge} ${toneMap[tone]}`}>{children}</span>;
}

export function KpiGrid({ children }: { children: React.ReactNode }) {
  return <div className={styles.kpiGrid}>{children}</div>;
}

export function KpiTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className={styles.kpiTile}>
      <div className={styles.kpiLabel}>{label}</div>
      <div className={styles.kpiValue}>{value}</div>
      {hint && <div className={styles.kpiHint}>{hint}</div>}
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={styles.field} htmlFor={htmlFor}>
      <span className={styles.fieldLabel}>{label}</span>
      {children}
    </label>
  );
}

export function Input({ className = '', ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${styles.input} ${className}`} {...props} />;
}

export function Select({
  className = '',
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`${styles.select} ${className}`} {...props} />;
}

export function Textarea({
  className = '',
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${styles.textarea} ${className}`} {...props} />;
}

export function Table({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>{children}</table>
    </div>
  );
}

export function FeedbackBanner({
  tone = 'info',
  message,
  onClose,
}: {
  tone?: 'success' | 'error' | 'info';
  message: string;
  onClose?: () => void;
}) {
  const toneMap = {
    success: styles.bannerSuccess,
    error: styles.bannerError,
    info: styles.bannerInfo,
  };
  return (
    <div role="status" className={`${styles.banner} ${toneMap[tone]}`}>
      <span>{message}</span>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Dismiss message" className={styles.btn}>
          ×
        </button>
      )}
    </div>
  );
}

export function Tabs({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ id: string; label: string }>;
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className={styles.tabs} role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={active === t.id}
          onClick={() => onChange(t.id)}
          className={`${styles.tabBtn} ${active === t.id ? styles.tabBtnActive : ''}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function ProgressRing({
  percentage,
  size = 86,
  stroke = 8,
  color = 'var(--cdc-blue)',
  label = 'Complete',
}: {
  percentage: number;
  size?: number;
  stroke?: number;
  color?: string;
  label?: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(percentage)));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  return (
    <div className={styles.ringWrap} style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#e2e8f0"
          strokeWidth={stroke}
          fill="none"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          fill="none"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className={styles.ringText}>
        <span>{pct}%</span>
        <span className={styles.ringSub}>{label}</span>
      </div>
    </div>
  );
}

export function ProgressBar({ value, max = 100 }: { value: number; max?: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      className={styles.barTrack}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`${pct}%`}
    >
      <div className={styles.barFill} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function StepperTimeline({
  steps,
}: {
  steps: Array<{ label: string; state: 'done' | 'pending' | 'rejected' }>;
}) {
  return (
    <div className={styles.stepper}>
      {steps.map((s, idx) => (
        <span
          key={`${s.label}-${idx}`}
          className={`${styles.stepItem} ${
            s.state === 'done' ? styles.stepDone : s.state === 'rejected' ? styles.stepRejected : ''
          }`}
        >
          {s.state === 'done' ? (
            <CheckCircle2 size={14} />
          ) : s.state === 'rejected' ? (
            <XCircle size={14} />
          ) : (
            <Clock size={14} />
          )}
          <span>{s.label}</span>
        </span>
      ))}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-label={title}>
      <div className={styles.modalBox}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>{title}</h2>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  priority?: string;
}

export interface NavItemConfig {
  id: string;
  label: string;
  icon?: React.ReactNode;
}

export function PortalShell({
  portalTitle,
  portalSubtitle,
  userName,
  userDetail,
  navItems,
  activeNav,
  onSelectNav,
  headerActions,
  notifications = [],
  onSwitchPortal,
  onSignOut,
  children,
}: {
  portalTitle: string;
  portalSubtitle: string;
  userName: string;
  userDetail: string;
  navItems: NavItemConfig[];
  activeNav: string;
  onSelectNav: (id: string) => void;
  headerActions?: React.ReactNode;
  notifications?: NotificationItem[];
  onSwitchPortal: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar} aria-label={`${portalTitle} navigation`}>
        <div className={styles.brandBox}>
          <img src="/christ-logo.png" alt="Institution Emblem" className={styles.brandLogo} />
          <div>
            <div className={styles.brandTitle}>{portalTitle}</div>
            <div className={styles.brandSub}>{portalSubtitle}</div>
          </div>
        </div>

        <nav className={styles.navList}>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectNav(item.id)}
              className={`${styles.navItem} ${activeNav === item.id ? styles.navItemActive : ''}`}
              aria-current={activeNav === item.id ? 'page' : undefined}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.userName}>{userName}</div>
          <div className={styles.userMeta}>{userDetail}</div>
          <Button variant="ghost" onClick={onSwitchPortal}>
            Switch Portal
          </Button>
          <Button variant="ghost" onClick={onSignOut}>
            Sign Out
          </Button>
        </div>
      </aside>

      <div className={styles.mainArea}>
        <header className={styles.topbar}>
          <div>
            <h1 className={styles.pageHeading}>
              {navItems.find((item) => item.id === activeNav)?.label ?? portalTitle}
            </h1>
            <p className={styles.pageSub}>
              Career Development Centre — TypeScript Monorepo Platform
            </p>
          </div>
          <div className={styles.topbarActions}>
            <button
              type="button"
              className={styles.bellBtn}
              aria-label="Notifications"
              onClick={() => setDrawerOpen(true)}
            >
              <Bell size={18} />
              {notifications.length > 0 && (
                <span className={styles.bellBadge}>{notifications.length}</span>
              )}
            </button>
            {headerActions}
          </div>
        </header>
        <main className={styles.content}>{children}</main>
      </div>

      {drawerOpen && (
        <div className={styles.drawerBackdrop} role="dialog" aria-label="Notifications Drawer">
          <div className={styles.drawerPanel}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>Notifications ({notifications.length})</h2>
              <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
                Close
              </Button>
            </div>
            {notifications.length === 0 ? (
              <p className={styles.cardSubtitle}>All caught up — no unread notifications.</p>
            ) : (
              notifications.map((n) => (
                <div key={n.id} className={styles.card}>
                  <strong>{n.title}</strong>
                  <p className={styles.cardSubtitle}>{n.detail}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
