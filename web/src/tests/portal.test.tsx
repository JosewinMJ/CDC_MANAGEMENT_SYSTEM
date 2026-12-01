import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GoogleOAuthProvider } from '@react-oauth/google';
import axe from 'axe-core';
import { PortalGatewayPage } from '../pages/PortalGatewayPage';
import { StudentPortalPage } from '../pages/StudentPortalPage';
import { GuidePortalPage } from '../pages/GuidePortalPage';
import { AdminPortalPage } from '../pages/AdminPortalPage';

const mockUserState = {
  user: {
    id: '1',
    name: 'Aarav Sharma',
    email: 'user@vitstudent.ac.in',
    role: 'STUDENT',
    department: 'CSE',
    avatarUrl: null,
    resolvedPortal: 'student',
  },
  loading: false,
  loginDirect: vi.fn(),
  loginWithGoogle: vi.fn(),
  logout: vi.fn(),
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUserState,
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

function renderWithProviders(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <GoogleOAuthProvider clientId="test-client-id">
      <QueryClientProvider client={qc}>
        <MemoryRouter>{ui}</MemoryRouter>
      </QueryClientProvider>
    </GoogleOAuthProvider>
  );
}

describe('@cdc/web portals + axe-core accessibility', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        let payload: unknown = [];
        if (url.includes('/students/me')) {
          payload = {
            id: 1,
            regNumber: '22BCE0145',
            fullName: 'Aarav Sharma',
            email: 'user@vitstudent.ac.in',
            phone: '+91 9876543210',
            address: 'Chennai',
            assignedGuideName: 'Dr. K. Ramanathan',
            assignedGuideEmail: 'k.ramanathan@vit.ac.in',
            academicRecord: {
              degree: 'B.Tech',
              branch: 'CSE',
              graduationYear: 2026,
              currentCgpa: 8.92,
              tenthMarks: 93,
              twelfthMarks: 91,
              activeBacklogs: 0,
              verificationStatus: 'VERIFIED',
            },
            documents: [],
            corrections: [],
          };
        } else if (url.includes('/coding-challenge/profile')) {
          payload = {
            username: 'aarav_codes',
            trackingStatus: 'OK',
            programStartDate: '2026-11-19',
            totalSolved: 120,
            easySolved: 50,
            mediumSolved: 55,
            hardSolved: 15,
            solvedThisWeek: 5,
            weeklyTarget: 7,
            postedQuestions: [],
            solvedProblems: [],
            weeklyReports: [],
            topicStats: [],
          };
        } else if (url.includes('/guide/dashboard')) {
          payload = { mentees: [], documents: [] };
        } else if (url.includes('/coding-challenge/tracker')) {
          payload = {
            settings: { startDate: '2026-11-19', weeklyTarget: 10, abnormalJump: 20 },
            hodView: [],
            abnormalActivities: [],
            weeklyReports: [],
            dailyLogs: [],
          };
        } else if (url.includes('/admin/dashboard')) {
          payload = {
            totalStudents: 25,
            placedStudents: 19,
            totalFaculty: 6,
            activeDrives: 4,
            pendingInternships: 2,
            pendingCorrections: 1,
            pendingDocuments: 3,
            highestLpa: 32,
            avgLpa: 11.4,
          };
        } else if (url.includes('/chat/messages')) {
          payload = { guide: null, messages: [] };
        } else if (url.includes('/admin/reports')) {
          payload = {
            academicYear: 'ALL',
            placementSummary: {
              totalStudents: 25,
              uniquePlaced: 19,
              totalOffers: 21,
              highestLpa: 32,
              avgLpa: 11.4,
            },
            internshipSummary: { total: 10, approved: 8, completed: 6, ppoConversions: 3 },
            companyStats: [],
          };
        } else if (url.includes('/admin/audit-logs')) {
          payload = { audits: [] };
        }
        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      })
    );
  });

  it('renders PortalGatewayPage with all 3 direct portal selectors and zero critical axe violations', async () => {
    const { container } = renderWithProviders(<PortalGatewayPage />);
    expect(screen.getByText(/Student Placement & Internship Portal/i)).toBeInTheDocument();
    expect(screen.getByText(/Faculty Guide & HOD DSA Portal/i)).toBeInTheDocument();
    expect(screen.getByText(/CDC Admin Command & Control/i)).toBeInTheDocument();

    const results = await axe.run(container);
    const critical = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(critical).toEqual([]);
  });

  it('renders StudentPortalPage KPI tiles and zero critical axe violations', async () => {
    const { container } = renderWithProviders(<StudentPortalPage />);
    await waitFor(() => expect(screen.getByText('8.92')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /Download Dossier PDF/i })).toBeInTheDocument();

    const results = await axe.run(container);
    const critical = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(critical).toEqual([]);
  });

  it('renders GuidePortalPage cleanly', async () => {
    mockUserState.user = {
      ...mockUserState.user,
      role: 'GUIDE',
      resolvedPortal: 'guide',
      name: 'Dr. K. Ramanathan',
    };
    renderWithProviders(<GuidePortalPage />);
    await waitFor(() => expect(screen.getByText(/Assigned Mentees/i)).toBeInTheDocument());
  });

  it('renders AdminPortalPage executive dashboard cleanly', async () => {
    mockUserState.user = {
      ...mockUserState.user,
      role: 'ADMIN_SUPER',
      resolvedPortal: 'admin',
      name: 'Dr. Meera Nair',
    };
    renderWithProviders(<AdminPortalPage />);
    await waitFor(() => expect(screen.getByText('25')).toBeInTheDocument());
  });
});
