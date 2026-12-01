import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, GraduationCap, ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PortalScope } from '../../services/apiClient';

interface PortalOption {
  scope: PortalScope;
  label: string;
  description: string;
  to: string;
  accent: string;
  badgeBg: string;
  icon: React.FC<{ className?: string }>;
}

const PORTALS: PortalOption[] = [
  {
    scope: 'student',
    label: 'Student Portal',
    description: 'Placement drives, eligibility, internships, Daily Coding & mentor chat',
    to: '/student/dashboard',
    accent: 'hover:border-[#2855A6] hover:bg-[#EAF2FF]/50',
    badgeBg: 'bg-[#EAF2FF] text-[#2855A6]',
    icon: GraduationCap,
  },
  {
    scope: 'guide',
    label: 'Guide Portal',
    description: 'Mentee progress, internship reviews, broadcast notices, chat & DSA tracker',
    to: '/guide/dashboard',
    accent: 'hover:border-emerald-600 hover:bg-emerald-50/50',
    badgeBg: 'bg-emerald-50 text-emerald-700',
    icon: UserCheck,
  },
  {
    scope: 'admin',
    label: 'Admin Portal',
    description: 'Master database, CSV/Excel import & export, drives, HOD view & audit logs',
    to: '/admin/dashboard',
    accent: 'hover:border-slate-900 hover:bg-slate-100/70',
    badgeBg: 'bg-slate-100 text-slate-900',
    icon: ShieldCheck,
  },
];

export const PortalLoginPage: React.FC = () => {
  const { ensureDirectSession } = useAuth();
  const navigate = useNavigate();
  const [entering, setEntering] = useState<PortalScope | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleEnterPortal = async (option: PortalOption) => {
    setError(null);
    setEntering(option.scope);
    try {
      await ensureDirectSession(option.scope);
      navigate(option.to);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Unable to open ${option.label}.`);
    } finally {
      setEntering(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="bg-gradient-to-r from-[#142B4A] via-[#1E3F73] to-[#2855A6] px-6 py-6 text-white">
          <div className="flex items-center gap-3.5">
            <img
              src="/christ-logo.png"
              alt="Christ University Logo"
              className="w-13 h-13 rounded-xl bg-white p-1 object-contain shadow-sm shrink-0"
            />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
                Career Development Centre
              </p>
              <h1 className="text-xl font-bold mt-0.5">CDC Portal Access</h1>
            </div>
          </div>
          <p className="text-xs text-blue-100 mt-3">
            Select a portal below to continue directly to its dashboard.
          </p>
        </div>

        <div className="p-6 space-y-3">
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-2.5 text-xs font-semibold">
              {error}
            </div>
          )}

          {PORTALS.map(option => {
            const Icon = option.icon;
            const busy = entering === option.scope;
            return (
              <button
                key={option.scope}
                type="button"
                disabled={entering !== null}
                onClick={() => handleEnterPortal(option)}
                className={`w-full text-left flex items-center justify-between gap-4 p-4 rounded-xl border border-slate-200 bg-white transition cursor-pointer disabled:opacity-60 ${option.accent}`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className={`size-11 rounded-xl flex items-center justify-center shrink-0 ${option.badgeBg}`}>
                    <Icon className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#142B4A]">
                      {busy ? `Opening ${option.label}...` : option.label}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{option.description}</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
