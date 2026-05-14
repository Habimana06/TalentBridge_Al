import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Button from "./ui/Button";
import SidebarShell from "./SidebarShell";

const roleNav = {
  learner: [
    { to: "/dashboard", label: "Dashboard" },
    { to: "/learner/resume-analysis", label: "Resume AI" },
    { to: "/learner/profile", label: "Profile" }
  ],
  instructor: [
    { to: "/instructor/dashboard", label: "Dashboard" },
    { to: "/instructor/profile", label: "Profile" },
    { to: "/instructor/ai-content", label: "Lesson AI" },
    { to: "/instructor/ai-quiz", label: "Quiz AI" }
  ],
  employer: [
    { to: "/employer/dashboard", label: "Dashboard" },
    { to: "/employer/profile", label: "Profile" },
    { to: "/employer/ai-post", label: "AI job post" },
    { to: "/employer/manual-post", label: "Manual job post" },
    { to: "/employer/candidates", label: "Candidates" }
  ],
  admin: [
    { to: "/admin/dashboard", label: "Dashboard" },
    { to: "/admin/profile", label: "Profile" },
    { to: "/admin/analytics", label: "Analytics" },
    { to: "/admin/ai-monitoring", label: "AI Oversight" },
    { to: "/admin/users", label: "Users" }
  ]
};

function TopNav() {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const role = session?.user?.role;

  const items = role ? roleNav[role] || [] : [];

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-slate-950/70 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <div className="flex items-center gap-6">
          <Link to="/" className="font-semibold tracking-tight text-white">
            TalentBridge
            <span className="ml-2 rounded-lg bg-sky-500/15 px-2 py-1 text-xs font-semibold text-sky-300">AI</span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {role !== "admin" ? (
              <>
                <NavLink
                  to="/tracks"
                  className={({ isActive }) =>
                    `rounded-xl px-3 py-2 text-sm ${isActive ? "bg-white/10 text-white" : "text-white/70 hover:text-white"}`
                  }
                >
                  Tracks
                </NavLink>
                <NavLink
                  to="/opportunities"
                  className={({ isActive }) =>
                    `rounded-xl px-3 py-2 text-sm ${isActive ? "bg-white/10 text-white" : "text-white/70 hover:text-white"}`
                  }
                >
                  Opportunities
                </NavLink>
              </>
            ) : null}
            {items.length ? <div className="mx-2 h-6 w-px bg-white/10" /> : null}
            {items.map((it) => (
              <NavLink
                key={it.to}
                to={it.to}
                className={({ isActive }) =>
                  `rounded-xl px-3 py-2 text-sm ${isActive ? "bg-white/10 text-white" : "text-white/70 hover:text-white"}`
                }
              >
                {it.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {session ? (
            <>
              <div className="hidden text-right text-xs text-white/70 sm:block">
                <div className="font-medium text-white/90">{session.user?.name || "User"}</div>
                <div className="uppercase tracking-wide">{session.user?.role || "-"}</div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  logout();
                  if (location.pathname !== "/") navigate("/");
                }}
              >
                Logout
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" onClick={() => navigate("/login")}>
                Login
              </Button>
              <Button size="sm" onClick={() => navigate("/register")}>
                Register
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

/** Matches AuthSplitLayout right panel: warm white + 40px gold line grid (global app canvas). */
const systemBackgroundStyle = {
  grid: {
    position: "absolute",
    inset: 0,
    backgroundImage: `
      linear-gradient(rgba(212,170,80,0.085) 1px, transparent 1px),
      linear-gradient(90deg, rgba(212,170,80,0.085) 1px, transparent 1px)
    `,
    backgroundSize: "40px 40px",
  },
};

function SystemBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      <div
        className="absolute inset-0"
        style={{ background: "linear-gradient(180deg, #ffffff 0%, #faf8f4 100%)" }}
      />
      <div style={systemBackgroundStyle.grid} />
      <div
        className="absolute -right-20 -top-24 h-[380px] w-[380px] rounded-full"
        style={{
          background: "radial-gradient(circle, rgba(212,170,80,0.11) 0%, transparent 70%)",
        }}
      />
      <div
        className="absolute -bottom-28 -left-20 h-[360px] w-[360px] rounded-full"
        style={{
          background: "radial-gradient(circle, rgba(212,170,80,0.07) 0%, transparent 70%)",
        }}
      />
    </div>
  );
}

export default function AppShell({ children }) {
  const location = useLocation();
  const isAuthPage = location.pathname === "/login" || location.pathname === "/register";
  const isHomePage = location.pathname === "/";
  const hideSidebar = isAuthPage || isHomePage;

  return (
    <div className="min-h-dvh text-slate-900">
      <SystemBackground />

      {hideSidebar ? (
        <main className="relative z-[1] w-full min-h-dvh p-0">{children}</main>
      ) : (
        <SidebarShell>{children}</SidebarShell>
      )}

    </div>
  );
}

