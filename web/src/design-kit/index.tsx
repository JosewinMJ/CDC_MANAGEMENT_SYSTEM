import React from 'react';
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
  onSwitchPortal: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}) {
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
          {headerActions}
        </header>
        <main className={styles.content}>{children}</main>
      </div>
    </div>
  );
}
