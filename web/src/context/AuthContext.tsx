import React, { createContext, useContext, useEffect, useState } from 'react';
import type { PortalScope, Role } from '@cdc/shared-types';
import { apiRequest, getAuthToken, setAuthToken } from '../lib/api';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  department: string | null;
  avatarUrl: string | null;
  resolvedPortal: PortalScope;
}

interface AuthResponse {
  token: string;
  resolvedPortal: PortalScope;
  redirectTo: string;
  user: Omit<AuthUser, 'resolvedPortal'>;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  loginDirect: (portal: PortalScope) => Promise<AuthUser>;
  loginWithGoogle: (payload: {
    idToken?: string;
    email?: string;
    portal?: PortalScope;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(getAuthToken()));

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setLoading(false);
      return;
    }
    apiRequest<AuthUser>('/auth/me')
      .then(setUser)
      .catch(() => {
        setAuthToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  async function applyAuth(res: AuthResponse): Promise<AuthUser> {
    setAuthToken(res.token);
    const fullUser: AuthUser = { ...res.user, resolvedPortal: res.resolvedPortal };
    setUser(fullUser);
    return fullUser;
  }

  async function loginDirect(portal: PortalScope): Promise<AuthUser> {
    const res = await apiRequest<AuthResponse>('/auth/direct-session', {
      method: 'POST',
      body: JSON.stringify({ portal }),
    });
    return applyAuth(res);
  }

  async function loginWithGoogle(payload: {
    idToken?: string;
    email?: string;
    portal?: PortalScope;
  }): Promise<AuthUser> {
    const res = await apiRequest<AuthResponse>('/auth/google', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return applyAuth(res);
  }

  async function logout(): Promise<void> {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors when tearing down client session
    } finally {
      setAuthToken(null);
      setUser(null);
    }
  }

  return (
    <AuthContext.Provider value={{ user, loading, loginDirect, loginWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
