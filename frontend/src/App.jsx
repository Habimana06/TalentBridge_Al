import { Navigate, Route, Routes } from "react-router-dom";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import DashboardPage from "./pages/DashboardPage";
import AiToolsPage from "./pages/AiToolsPage";
import ProtectedRoute from "./components/ProtectedRoute";
import AppShell from "./components/AppShell";
import TracksPage from "./pages/TracksPage";
import OpportunitiesPage from "./pages/OpportunitiesPage";
import AdminAnalyticsPage from "./pages/AdminAnalyticsPage";
import AdminOversightPage from "./pages/AdminOversightPage";
import LearnerCertificatesPage from "./pages/LearnerCertificatesPage";
import LearnerProfilePage from "./pages/LearnerProfilePage";
import LearnerResumePage from "./pages/LearnerResumePage";
import LearnerProgressPage from "./pages/LearnerProgressPage";
import LearnerMyLearningPage from "./pages/LearnerMyLearningPage";
import InstructorMyTracksPage from "./pages/InstructorMyTracksPage";
import InstructorContentLibraryPage from "./pages/InstructorContentLibraryPage";
import InstructorDashboardPage from "./pages/InstructorDashboardPage";
import InstructorProfilePage from "./pages/InstructorProfilePage";
import InstructorLessonAIPage from "./pages/InstructorLessonAIPage";
import InstructorQuizAIPage from "./pages/InstructorQuizAIPage";
import InstructorCertificatesPage from "./pages/InstructorCertificatesPage";
import MentorReviewsPage from "./pages/MentorReviewsPage";
import MentorGradesPage from "./pages/MentorGradesPage";
import EmployerDashboardPage from "./pages/EmployerDashboardPage";
import EmployerProfilePage from "./pages/EmployerProfilePage";
import EmployerJobHistoryPage from "./pages/EmployerJobHistoryPage";
import EmployerAIPostPage from "./pages/EmployerAIPostPage";
import EmployerManualPostPage from "./pages/EmployerManualPostPage";
import EmployerCandidatesPage from "./pages/EmployerCandidatesPage";
import AdminDashboardPage from "./pages/AdminDashboardPage";
import AdminProfilePage from "./pages/AdminProfilePage";
import AdminTracksPage from "./pages/AdminTracksPage";
import AdminOpportunitiesPage from "./pages/AdminOpportunitiesPage";
import AdminUsersPage from "./pages/AdminUsersPage";
import AdminReportsPage from "./pages/AdminReportsPage";
import RoleSupportPage from "./pages/RoleSupportPage";
import AdminSupportCenterPage from "./pages/AdminSupportCenterPage";
import { useAuth } from "./context/AuthContext";

function dashboardPathByRole(role) {
  if (role === "admin") return "/admin/dashboard";
  if (role === "instructor") return "/instructor/dashboard";
  if (role === "employer") return "/employer/dashboard";
  return "/dashboard";
}

function RoleDashboardPage() {
  const { session } = useAuth();
  const role = session?.user?.role;
  if (!role) return <DashboardPage />;
  if (role === "instructor" || role === "employer" || role === "admin") return <Navigate to={dashboardPathByRole(role)} replace />;
  return <DashboardPage />;
}

export default function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route
          path="/tracks"
          element={
            <ProtectedRoute>
              <TracksPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/opportunities"
          element={
            <ProtectedRoute roles={["learner", "instructor"]}>
              <OpportunitiesPage />
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <RoleDashboardPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/learner/resume-analysis"
          element={
            <ProtectedRoute roles={["learner"]}>
              <LearnerResumePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/learner/profile"
          element={
            <ProtectedRoute roles={["learner"]}>
              <LearnerProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/learner/my-learning"
          element={
            <ProtectedRoute roles={["learner"]}>
              <LearnerMyLearningPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/learner/progress"
          element={
            <ProtectedRoute roles={["learner"]}>
              <LearnerProgressPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/learner/certificates"
          element={
            <ProtectedRoute roles={["learner"]}>
              <LearnerCertificatesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/learner/support"
          element={
            <ProtectedRoute roles={["learner"]}>
              <RoleSupportPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/instructor/dashboard"
          element={
            <ProtectedRoute roles={["instructor"]}>
              <InstructorDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/instructor/profile"
          element={
            <ProtectedRoute roles={["instructor"]}>
              <InstructorProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/instructor/ai-content"
          element={
            <ProtectedRoute roles={["instructor"]}>
              <InstructorLessonAIPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/instructor/ai-quiz"
          element={
            <ProtectedRoute roles={["instructor"]}>
              <InstructorQuizAIPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/instructor/my-tracks"
          element={
            <ProtectedRoute roles={["instructor"]}>
              <InstructorMyTracksPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/instructor/certificates"
          element={
            <ProtectedRoute roles={["instructor"]}>
              <InstructorCertificatesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/instructor/library"
          element={
            <ProtectedRoute roles={["instructor"]}>
              <InstructorContentLibraryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/instructor/ai-code-review"
          element={
            <ProtectedRoute roles={["instructor"]}>
              <AiToolsPage
                title="AI Project Code Analyzer"
                endpoint="/ai/project-review"
                samplePayload={{ githubUrl: "https://github.com/example/repo", description: "LMS Capstone project" }}
              />
            </ProtectedRoute>
          }
        />
        <Route
          path="/instructor/reviews"
          element={
            <ProtectedRoute roles={["instructor"]}>
              <MentorReviewsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/instructor/grades"
          element={
            <ProtectedRoute roles={["instructor"]}>
              <MentorGradesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/instructor/support"
          element={
            <ProtectedRoute roles={["instructor"]}>
              <RoleSupportPage />
            </ProtectedRoute>
          }
        />
        <Route path="/mentor/ai-code-review" element={<Navigate to="/instructor/ai-code-review" replace />} />
        <Route path="/mentor/reviews" element={<Navigate to="/instructor/reviews" replace />} />
        <Route path="/mentor/grades" element={<Navigate to="/instructor/grades" replace />} />
        <Route
          path="/employer/dashboard"
          element={
            <ProtectedRoute roles={["employer"]}>
              <EmployerDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/employer/profile"
          element={
            <ProtectedRoute roles={["employer"]}>
              <EmployerProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/employer/ai-post"
          element={
            <ProtectedRoute roles={["employer"]}>
              <EmployerAIPostPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/employer/manual-post"
          element={
            <ProtectedRoute roles={["employer"]}>
              <EmployerManualPostPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/employer/candidates"
          element={
            <ProtectedRoute roles={["employer"]}>
              <EmployerCandidatesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/employer/job-history"
          element={
            <ProtectedRoute roles={["employer"]}>
              <EmployerJobHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/employer/support"
          element={
            <ProtectedRoute roles={["employer"]}>
              <RoleSupportPage />
            </ProtectedRoute>
          }
        />
        <Route path="/employer/hiring" element={<Navigate to="/employer/ai-post" replace />} />
        <Route path="/employer/ai-job-post" element={<Navigate to="/employer/ai-post" replace />} />
        <Route path="/employer/candidate-ranking" element={<Navigate to="/employer/candidates" replace />} />
        <Route path="/employer/post-opportunity" element={<Navigate to="/employer/manual-post" replace />} />
        <Route path="/employer/my-opportunities" element={<Navigate to="/employer/job-history" replace />} />
        <Route path="/employer/job-descriptions" element={<Navigate to="/employer/job-history" replace />} />
        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute roles={["admin"]}>
              <AdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/profile"
          element={
            <ProtectedRoute roles={["admin"]}>
              <AdminProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/tracks"
          element={
            <ProtectedRoute roles={["admin"]}>
              <AdminTracksPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/opportunities"
          element={
            <ProtectedRoute roles={["admin"]}>
              <AdminOpportunitiesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/users"
          element={
            <ProtectedRoute roles={["admin"]}>
              <AdminUsersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/reports"
          element={
            <ProtectedRoute roles={["admin"]}>
              <AdminReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/support"
          element={
            <ProtectedRoute roles={["admin"]}>
              <AdminSupportCenterPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/ai-monitoring"
          element={
            <ProtectedRoute roles={["admin"]}>
              <AdminOversightPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/analytics"
          element={
            <ProtectedRoute roles={["admin"]}>
              <AdminAnalyticsPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}
