import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Button from "./ui/Button";

/** Logged-out users only see Home; all other routes require sign-in first. */
const publicNav = [{ to: "/", label: "Home" }];

const navByRole = {
  learner: [
    { to: "/dashboard", label: "Dashboard" },
    { to: "/learner/resume-analysis", label: "Resume AI" },
    { to: "/learner/my-learning", label: "My learning" },
    { to: "/learner/profile", label: "Profile" },
    { to: "/learner/progress", label: "Learning progress" },
    { to: "/learner/certificates", label: "My certificates" },
    { to: "/learner/support", label: "Q&A and Messages" },
    { to: "/tracks", label: "Tracks" },
    { to: "/opportunities", label: "Opportunities" }
  ],
  instructor: [
    { to: "/instructor/dashboard", label: "Dashboard" },
    { to: "/instructor/profile", label: "Profile" },
    { to: "/instructor/ai-content", label: "Lesson AI" },
    { to: "/instructor/ai-quiz", label: "Quiz AI" },
    { to: "/instructor/ai-code-review", label: "Code Review AI" },
    { to: "/instructor/reviews", label: "Reviews" },
    { to: "/instructor/grades", label: "Project grades" },
    { to: "/instructor/certificates", label: "Certificates" },
    { to: "/instructor/library", label: "Content library" },
    { to: "/instructor/my-tracks", label: "My tracks" },
    { to: "/instructor/support", label: "Q&A and Messages" },
    { to: "/tracks", label: "Tracks" }
  ],
  employer: [
    { to: "/employer/dashboard", label: "Dashboard" },
    { to: "/employer/profile", label: "Profile" },
    { to: "/employer/ai-post", label: "AI job post" },
    { to: "/employer/manual-post", label: "Manual job post" },
    { to: "/employer/candidates", label: "Candidates" },
    { to: "/employer/job-history", label: "Job history" },
    { to: "/employer/support", label: "Q&A and Messages" }
  ],
  admin: [
    { to: "/admin/dashboard", label: "Dashboard" },
    { to: "/admin/profile", label: "Profile" },
    { to: "/admin/analytics", label: "Analytics" },
    { to: "/admin/ai-monitoring", label: "AI Oversight" },
    { to: "/admin/tracks", label: "Manage tracks" },
    { to: "/admin/opportunities", label: "Opportunities" },
    { to: "/admin/users", label: "Users approvals" },
    { to: "/admin/reports", label: "Reports" },
    { to: "/admin/support", label: "Q&A and Messages" }
  ]
};

/** Subtle blueprint grid on charcoal (matches TalentBridge marketing panel). */
const sidebarGridStyle = {
  backgroundImage: `
    linear-gradient(rgba(255,255,255,0.055) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255,255,255,0.055) 1px, transparent 1px)
  `,
  backgroundSize: "32px 32px",
};

const btnDarkGhost =
  "!border !border-white/20 !bg-white/[0.06] !text-white hover:!bg-white/12 !shadow-none";

const btnGoldOutline =
  "!border !border-[#d4aa50]/55 !bg-transparent !text-[#f3dfa0] hover:!bg-[#d4aa50]/12 !shadow-none";

/** Sidebar width (desktop): pinned column; main uses matching margin. */
const SIDEBAR_W = "312px";

export default function SidebarShell({ children }) {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const role = session?.user?.role;
  const nav = role ? navByRole[role] || [] : publicNav;

  const shellStyle = { ["--sidebar-w"]: SIDEBAR_W };

  return (
    <div className="min-h-dvh" style={shellStyle}>
      <div className="flex min-h-dvh flex-col lg:flex-row lg:items-start">
      <aside
        className="relative z-30 flex w-full shrink-0 flex-col overflow-hidden border-b border-white/[0.07] bg-[#0a0a0a] lg:sticky lg:top-0 lg:h-[100dvh] lg:max-h-[100dvh] lg:w-[var(--sidebar-w)] lg:overflow-hidden lg:border-b-0 lg:border-r lg:border-white/[0.07]"
      >
          <div className="pointer-events-none absolute inset-0" style={sidebarGridStyle} aria-hidden />
          <div
            className="pointer-events-none absolute -bottom-32 -left-24 h-[280px] w-[280px] rounded-full opacity-40"
            style={{
              background: "radial-gradient(circle, rgba(212,170,80,0.12) 0%, transparent 70%)"
            }}
            aria-hidden
          />

          <div className="relative z-10 flex h-full min-h-0 flex-1 flex-col">
            <div className="flex items-center justify-between px-5 py-5 lg:justify-start lg:gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#e4bc5c] to-[#b8902a] shadow-sm">
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
                    <path d="M9 2L11.5 7H16L12 10.5L13.5 16L9 13L4.5 16L6 10.5L2 7H6.5L9 2Z" fill="#1a1408" />
                  </svg>
                </div>
                <div className="text-[15px] font-semibold tracking-tight text-white">
                  TalentBridge
                  <span className="ml-1.5 text-[#d4aa50]">AI</span>
                </div>
              </div>
              <div className="lg:hidden">
                <Button
                  variant="secondary"
                  size="sm"
                  className={btnDarkGhost}
                  onClick={() => navigate(role ? "/dashboard" : "/")}
                >
                  {role ? "Dashboard" : "Home"}
                </Button>
              </div>
            </div>

            <div className="px-5 pb-5">
              {session ? (
                <div className="rounded-2xl border border-white/[0.09] bg-white/[0.04] p-4 backdrop-blur-[2px]">
                  <div className="text-sm font-semibold text-white">{session?.user?.name || "User"}</div>
                  <div className="mt-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#d4aa50]">
                    {role}
                  </div>
                  <div className="mt-4">
                    <Button
                      variant="secondary"
                      size="sm"
                      className={`${btnDarkGhost} !font-semibold`}
                      onClick={() => {
                        logout();
                        navigate("/");
                      }}
                    >
                      Logout
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-white/[0.09] bg-white/[0.04] p-4 backdrop-blur-[2px]">
                  <div className="text-sm font-semibold text-white">Welcome</div>
                  <div className="mt-1 text-xs leading-relaxed text-white/55">Sign in to unlock role tools.</div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => navigate("/login")}>
                      Login
                    </Button>
                    <Button variant="secondary" size="sm" className={btnGoldOutline} onClick={() => navigate("/register")}>
                      Register
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <nav className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-3 pb-8 [scrollbar-width:thin]">
              {nav.map((it) => (
                <NavLink
                  key={it.to}
                  to={it.to}
                  className={({ isActive }) =>
                    `mx-2 mb-0.5 flex items-center justify-between rounded-xl border-l-2 px-4 py-3 text-sm transition-colors duration-150 ${
                      isActive
                        ? "border-[#d4aa50] bg-white/[0.06] font-semibold text-white"
                        : "border-transparent font-medium text-white/60 hover:bg-white/[0.04] hover:text-white"
                    }`
                  }
                >
                  <span>{it.label}</span>
                </NavLink>
              ))}
            </nav>
          </div>
      </aside>

      <main className="min-h-dvh min-w-0 flex-1 px-4 py-10 lg:min-h-[100dvh] lg:px-10">{children}</main>
      </div>
    </div>
  );
}
