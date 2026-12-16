import { MapPin, Plus } from "lucide-react";
import { Link, NavLink, Navigate, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import HomePage from "./pages/HomePage";
import ExplorePage from "./pages/ExplorePage";
import ReportIncidentPage from "./pages/ReportIncidentPage";
import IncidentDetailPage from "./pages/IncidentDetailPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import DashboardPage from "./pages/DashboardPage";
import AdminPage from "./pages/AdminPage";
import VerifyEmailPage from "./pages/VerifyEmailPage";
import { useAuth } from "./auth/AuthContext";
import SignOutButton from "./components/SignOutButton";

function ProtectedRoute({
  children,
  admin = false,
}: {
  children: ReactNode;
  admin?: boolean;
}) {
  const { user, loading } = useAuth();
  if (loading) return <p role="status">Loading account…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (admin && user.role !== "admin") {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

function App() {
  const { user } = useAuth();
  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? "bg-teal-50/80 text-teal-900 ring-1 ring-inset ring-teal-200/70 shadow-[inset_0_1px_2px_rgba(15,118,110,0.10)]"
        : "text-slate-700 hover:bg-slate-100"
    }`;

  return (
    <div className="min-h-screen bg-[var(--color-surface-muted)]">
      <header className="border-b border-[var(--color-border)] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-2 text-lg font-semibold text-[var(--color-ink)]"
          >
            <MapPin aria-hidden="true" className="h-5 w-5 text-teal-700" />
            <span>Nepal Community Status</span>
          </Link>
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-2"
          >
            <NavLink to="/incidents" className={navLinkClass}>
              Explore
            </NavLink>
            <NavLink
              to="/report"
              className={({ isActive }) =>
                `flex items-center gap-2 rounded px-3 py-2 text-sm font-semibold text-white transition-colors ${
                  isActive
                    ? "bg-teal-800 ring-2 ring-teal-200/80 ring-offset-1 shadow-[inset_0_1px_3px_rgba(15,23,42,0.16)]"
                    : "bg-teal-700 hover:bg-teal-800"
                }`
              }
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              Report
            </NavLink>
            {user ? (
              <>
                <NavLink to="/dashboard" end className={navLinkClass}>
                  Dashboard
                </NavLink>
                {user.role === "admin" && (
                  <NavLink to="/admin" end className={navLinkClass}>
                    Admin
                  </NavLink>
                )}
                <SignOutButton />
              </>
            ) : (
              <NavLink to="/login" className={navLinkClass}>
                Sign in
              </NavLink>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/incidents" element={<ExplorePage />} />
          <Route
            path="/incidents/:incidentId"
            element={<IncidentDetailPage />}
          />
          <Route path="/report" element={<ReportIncidentPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute admin>
                <AdminPage />
              </ProtectedRoute>
            }
          />
        </Routes>
      </main>
    </div>
  );
}

export default App;
