import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { AppShell } from './components/layout/AppShell';
import { RequirePortalAuth } from './components/auth/RequirePortalAuth';
import { PortalLoginPage } from './features/auth/PortalLoginPage';

// Lazy-loaded Features & Portals for fast initial page load
const StudentDashboard = lazy(() => import('./features/dashboard/StudentDashboard').then(m => ({ default: m.StudentDashboard })));
const UnifiedCalendarPage = lazy(() => import('./features/calendar/UnifiedCalendarPage').then(m => ({ default: m.UnifiedCalendarPage })));
const ProfileLayout = lazy(() => import('./features/profile/ProfileLayout').then(m => ({ default: m.ProfileLayout })));
const CompanyListPage = lazy(() => import('./features/companies/CompanyListPage').then(m => ({ default: m.CompanyListPage })));
const CompanyDetailPage = lazy(() => import('./features/companies/CompanyDetailPage').then(m => ({ default: m.CompanyDetailPage })));
const EligibilityCheckerPage = lazy(() => import('./features/eligibility/EligibilityCheckerPage').then(m => ({ default: m.EligibilityCheckerPage })));
const MyApplicationsPage = lazy(() => import('./features/applications/MyApplicationsPage').then(m => ({ default: m.MyApplicationsPage })));
const InterviewSchedulesPage = lazy(() => import('./features/interviews/InterviewSchedulesPage').then(m => ({ default: m.InterviewSchedulesPage })));

const InternshipLayout = lazy(() => import('./features/internships/InternshipLayout').then(m => ({ default: m.InternshipLayout })));
const MyInternshipsPage = lazy(() => import('./features/internships/MyInternshipsPage').then(m => ({ default: m.MyInternshipsPage })));
const RegisterInternshipPage = lazy(() => import('./features/internships/RegisterInternshipPage').then(m => ({ default: m.RegisterInternshipPage })));
const InternshipOpportunitiesPage = lazy(() => import('./features/internships/InternshipOpportunitiesPage').then(m => ({ default: m.InternshipOpportunitiesPage })));

const DailyCodingDashboard = lazy(() => import('./features/daily-coding/DailyCodingDashboard').then(m => ({ default: m.DailyCodingDashboard })));
const TopicProgressPage = lazy(() => import('./features/daily-coding/TopicProgressPage').then(m => ({ default: m.TopicProgressPage })));
const SolvedProblemsPage = lazy(() => import('./features/daily-coding/SolvedProblemsPage').then(m => ({ default: m.SolvedProblemsPage })));
const PostedQuestionsPage = lazy(() => import('./features/daily-coding/PostedQuestionsPage').then(m => ({ default: m.PostedQuestionsPage })));
const WeeklyReportsPage = lazy(() => import('./features/daily-coding/WeeklyReportsPage').then(m => ({ default: m.WeeklyReportsPage })));
const RegisterLeetCodePage = lazy(() => import('./features/daily-coding/RegisterLeetCodePage').then(m => ({ default: m.RegisterLeetCodePage })));

const NoticesPage = lazy(() => import('./features/notices/NoticesPage').then(m => ({ default: m.NoticesPage })));
const MentorChatPage = lazy(() => import('./features/chat/MentorChatPage').then(m => ({ default: m.MentorChatPage })));
const ParentAlertsPage = lazy(() => import('./features/parent-alerts/ParentAlertsPage').then(m => ({ default: m.ParentAlertsPage })));
const ChangePatternCard = lazy(() => import('./components/auth/ChangePatternCard').then(m => ({ default: m.ChangePatternCard })));

// Integrated Guide & Admin Portals (Laravel 12 Industrial Backend)
const GuidePortal = lazy(() => import('./features/guide/GuidePortal').then(m => ({ default: m.GuidePortal })));
const AdminPortal = lazy(() => import('./features/admin/AdminPortal').then(m => ({ default: m.AdminPortal })));

const RouteFallback = () => (
  <div className="min-h-[40vh] flex items-center justify-center p-6 text-xs font-semibold text-slate-500">
    Loading view...
  </div>
);

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <NotificationProvider>
          <Suspense fallback={<RouteFallback />}>
          <Routes>
            {/* Portal Selector Landing Screen (3 direct portal options, no credentials) */}
            <Route path="/" element={<PortalLoginPage />} />
            <Route path="/login" element={<PortalLoginPage />} />
            <Route path="/student/login" element={<Navigate to="/" replace />} />
            <Route path="/guide/login" element={<Navigate to="/" replace />} />
            <Route path="/admin/login" element={<Navigate to="/" replace />} />
            <Route path="/guide" element={<Navigate to="/guide/dashboard" replace />} />
            <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />

            {/* Protected Student Portal */}
            <Route
              path="/student"
              element={
                <RequirePortalAuth portal="student">
                  <AppShell />
                </RequirePortalAuth>
              }
            >
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<StudentDashboard />} />
              <Route path="calendar" element={<UnifiedCalendarPage />} />
              <Route path="profile/*" element={<ProfileLayout />} />
              
              <Route path="companies" element={<CompanyListPage />} />
              <Route path="companies/:id" element={<CompanyDetailPage />} />
              <Route path="eligibility" element={<EligibilityCheckerPage />} />
              
              <Route path="applications" element={<MyApplicationsPage />} />
              <Route path="interviews" element={<InterviewSchedulesPage />} />
              
              {/* Internships with nested layout */}
              <Route path="internships" element={<InternshipLayout />}>
                <Route index element={<Navigate to="my-internships" replace />} />
                <Route path="my-internships" element={<MyInternshipsPage />} />
                <Route path="register" element={<RegisterInternshipPage />} />
                <Route path="opportunities" element={<InternshipOpportunitiesPage />} />
              </Route>

              {/* Daily Coding Challenge (LeetCode Tracker) */}
              <Route path="daily-coding">
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<DailyCodingDashboard />} />
                <Route path="topics" element={<TopicProgressPage />} />
                <Route path="solved" element={<SolvedProblemsPage />} />
                <Route path="posted" element={<PostedQuestionsPage />} />
                <Route path="weekly" element={<WeeklyReportsPage />} />
                <Route path="register" element={<RegisterLeetCodePage />} />
              </Route>

              <Route path="notices" element={<NoticesPage />} />
              <Route path="chat" element={<MentorChatPage />} />
              <Route path="parent-alerts" element={<ParentAlertsPage />} />

              {/* Help & Support Info View */}
              <Route
                path="help"
                element={
                  <div className="bg-white rounded-2xl border border-slate-200 p-8 max-w-3xl mx-auto space-y-4">
                    <h1 className="text-xl font-bold text-[#142B4A]">CDC Placement Help & FAQ</h1>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      For placement queries, contact the CDC Helpdesk at <code>cdc.helpdesk@vit.ac.in</code> or visit the Placement Block Room 201 during office hours (9:00 AM – 5:00 PM IST).
                    </p>
                  </div>
                }
              />

              {/* Settings Info View */}
              <Route
                path="settings"
                element={
                  <div className="max-w-3xl mx-auto space-y-6">
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-2">
                      <h1 className="text-xl font-bold text-[#142B4A]">Account & Security Settings</h1>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Notification preferences for WhatsApp, SMS, and Email are active. Parent alert contact can be adjusted in Profile → Personal Information.
                      </p>
                    </div>
                    <ChangePatternCard portal="student" />
                  </div>
                }
              />
            </Route>

            {/* Protected Guide Portal Routes */}
            <Route
              path="/guide/*"
              element={
                <RequirePortalAuth portal="guide">
                  <GuidePortal />
                </RequirePortalAuth>
              }
            />

            {/* Protected Admin Portal Routes */}
            <Route
              path="/admin/*"
              element={
                <RequirePortalAuth portal="admin">
                  <AdminPortal />
                </RequirePortalAuth>
              }
            />

            {/* Catch-all Redirect to Portal Selector */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </NotificationProvider>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
