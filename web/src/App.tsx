import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PortalGatewayPage } from './pages/PortalGatewayPage';
import { StudentPortalPage } from './pages/StudentPortalPage';
import { GuidePortalPage } from './pages/GuidePortalPage';
import { AdminPortalPage } from './pages/AdminPortalPage';

function PortalGuard({
  scope,
  children,
}: {
  scope: 'student' | 'guide' | 'admin';
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  if (loading) {
    return <div style={{ padding: 32 }}>Restoring session...</div>;
  }
  if (!user) {
    return <Navigate to="/" replace />;
  }
  if (scope === 'admin' && !user.role.startsWith('ADMIN')) {
    return <Navigate to={`/${user.resolvedPortal}/dashboard`} replace />;
  }
  if (scope === 'guide' && user.role !== 'GUIDE' && !user.role.startsWith('ADMIN')) {
    return <Navigate to={`/${user.resolvedPortal}/dashboard`} replace />;
  }
  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<PortalGatewayPage />} />
      <Route path="/login" element={<PortalGatewayPage />} />
      <Route
        path="/student/*"
        element={
          <PortalGuard scope="student">
            <StudentPortalPage />
          </PortalGuard>
        }
      />
      <Route
        path="/guide/*"
        element={
          <PortalGuard scope="guide">
            <GuidePortalPage />
          </PortalGuard>
        }
      />
      <Route
        path="/admin/*"
        element={
          <PortalGuard scope="admin">
            <AdminPortalPage />
          </PortalGuard>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
