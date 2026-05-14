import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useState, useEffect, useRef, useCallback } from "react";
import api from "../services/api";
import { fetchLearnerInsights } from "../services/learnerInsights";

/* ══════════════════════════════════════════════════════════════════════════
   STATIC DATA
══════════════════════════════════════════════════════════════════════════ */
const roleMeta = {
  learner:    { label: "Learner",    color: "#3b82f6", bg: "rgba(59,130,246,0.10)",  icon: "🎓" },
  instructor: { label: "Instructor", color: "#8b5cf6", bg: "rgba(139,92,246,0.10)",  icon: "🏫" },
  employer:   { label: "Employer",   color: "#f59e0b", bg: "rgba(245,158,11,0.10)",  icon: "🏢" },
  admin:      { label: "Admin",      color: "#ef4444", bg: "rgba(239,68,68,0.10)",   icon: "⚙️" },
};

const roleStats = {
  learner:    [{ label: "Tracks Enrolled",    value: 4,   icon: "📚" }, { label: "Certificates",     value: 2,   icon: "🏆" }, { label: "AI Sessions",     value: 17,  icon: "🤖" }, { label: "Days Streak", value: 5,  icon: "🔥" }],
  instructor: [{ label: "Active Tracks",      value: 6,   icon: "📘" }, { label: "Lessons Created",  value: 34,  icon: "✏️" }, { label: "Quizzes Made",    value: 12,  icon: "🧠" }, { label: "Learners",    value: 118, icon: "👥" }],
  employer:   [{ label: "Open Roles",         value: 5,   icon: "💼" }, { label: "Applicants",       value: 43,  icon: "👤" }, { label: "JDs Generated",   value: 8,   icon: "📝" }, { label: "Shortlisted", value: 11, icon: "⭐" }],
  admin:      [{ label: "Total Users",        value: 312, icon: "👥" }, { label: "AI Calls Today",   value: 87,  icon: "🤖" }, { label: "Pending Reviews", value: 14,  icon: "⏳" }, { label: "System Health", value: 99, icon: "💚", suffix: "%" }],
};

const roleCards = {
  learner: [
    { title: "Resume Analyzer",         desc: "Get AI feedback and improvement tips for your resume.",           to: "/learner/resume-analysis",  icon: "📄", tag: "AI",           isNew: true },
    { title: "My Learning",             desc: "See enrolled tracks and update your completion progress.",        to: "/learner/my-learning",      icon: "📚", tag: "Progress" },
    { title: "Profile",                 desc: "Update your learner profile for better recommendations.",        to: "/learner/profile",          icon: "👤", tag: "Profile" },
    { title: "Learning Progress",       desc: "See your current learner progress and achievements at a glance.",to: "/learner/progress",         icon: "📈", tag: "Progress" },
    { title: "My Certificates",         desc: "Download, share, and manage your earned certificates.",          to: "/learner/certificates",     icon: "🎖️", tag: "Certificates" },
    { title: "Browse Tracks",           desc: "Explore all available learning tracks by topic and difficulty.", to: "/tracks",                   icon: "🗺️", tag: "Explore" },
    { title: "Opportunities",           desc: "Browse internships and jobs posted by partner employers.",       to: "/opportunities",            icon: "🤝", tag: "Jobs" },
    { title: "Q&A and Messages",        desc: "Open Q&A tickets and chat directly with admin.",                 to: "/learner/support",          icon: "💬", tag: "Support", isNew: true },
  ],
  instructor: [
    { title: "Lesson Generator",   desc: "Generate structured lessons from any topic using AI.",         to: "/instructor/ai-content",  icon: "✏️", tag: "AI",      isNew: true },
    { title: "Quiz Generator",     desc: "Build quizzes in seconds — questions, answers, and scoring.",  to: "/instructor/ai-quiz",     icon: "🧠", tag: "AI" },
    { title: "Code Review AI",     desc: "Analyze project repos and produce structured feedback.",        to: "/instructor/ai-code-review", icon: "🔍", tag: "AI" },
    { title: "Review Queue",       desc: "Manage learner review requests and feedback.",                  to: "/instructor/reviews",     icon: "📋", tag: "Reviews" },
    { title: "Project Grades",     desc: "Submit and manage project scores and recommendations.",         to: "/instructor/grades",      icon: "🎯", tag: "Grades" },
    { title: "My Tracks",          desc: "Manage and publish your learning tracks.",                     to: "/instructor/my-tracks",   icon: "📚", tag: "Content" },
    { title: "Content Library",    desc: "Browse and reuse your saved lesson assets.",                   to: "/instructor/library",     icon: "🗂️", tag: "Library" },
    { title: "Browse Tracks",      desc: "See all published tracks across instructors.",                  to: "/tracks",                 icon: "🗺️", tag: "Explore" },
    { title: "Q&A and Messages",   desc: "Use Q&A tickets or direct message admin for platform help.",     to: "/instructor/support",     icon: "💬", tag: "Support" },
  ],
  employer: [
    { title: "Employer Profile",   desc: "Manage company profile and hiring focus.",                      to: "/employer/profile",            icon: "🏢", tag: "Profile" },
    { title: "AI Job Post",        desc: "Generate job posts with AI assistance.",                       to: "/employer/ai-post",            icon: "🤖", tag: "Hiring", isNew: true },
    { title: "Manual Job Post",    desc: "Post jobs directly without AI workflow.",                      to: "/employer/manual-post",        icon: "📝", tag: "Hiring", isNew: true },
    { title: "Candidates",         desc: "Review applicants, run AI match, and reply.",                 to: "/employer/candidates",         icon: "🧑‍💼", tag: "Hiring", isNew: true },
    { title: "Job History",        desc: "Track posted jobs, views, and total applications.",            to: "/employer/job-history",        icon: "📊", tag: "Analytics" },
    { title: "Dashboard",          desc: "See employer hiring metrics in one place.",                    to: "/employer/dashboard",          icon: "💼", tag: "Overview" },
    { title: "Q&A and Messages",   desc: "Contact admin via tickets and direct messages.",                to: "/employer/support",            icon: "💬", tag: "Support" },
  ],
  admin: [
    { title: "AI Oversight",       desc: "Inspect usage logs, model calls, and governance metrics.",    to: "/admin/ai-monitoring",    icon: "🛡️", tag: "Governance", isNew: true },
    { title: "Platform Analytics", desc: "KPIs, daily AI call counts, and platform health.",            to: "/admin/analytics",        icon: "📊", tag: "Analytics" },
    { title: "Manage Tracks",      desc: "Review tracks by instructor and progress.",                    to: "/admin/tracks",           icon: "🗺️", tag: "Content" },
    { title: "Opportunities",      desc: "Approve jobs and monitor candidates.",                         to: "/admin/opportunities",    icon: "💼", tag: "Hiring" },
    { title: "Users",              desc: "Approve new users before access is granted.",                  to: "/admin/users",            icon: "👥", tag: "Governance" },
    { title: "Reports",            desc: "Generate and download platform reports.",                      to: "/admin/reports",          icon: "📄", tag: "Insights" },
    { title: "Q&A and Messages",   desc: "Answer Q&A tickets and manage direct admin conversations.",     to: "/admin/support",          icon: "💬", tag: "Governance" },
  ],
};

const roleActivity = {
  learner:    [
    { icon: "🏆", text: "Certificate eligibility check passed",    time: "2h ago",     color: "#d4aa50" },
    { icon: "📄", text: "Resume analyzed — 3 suggestions given",   time: "Yesterday",  color: "#3b82f6" },
    { icon: "📚", text: "Enrolled in Java Spring Boot track",       time: "3 days ago", color: "#10b981" },
    { icon: "✅", text: "Completed Module 4 — REST APIs",           time: "4 days ago", color: "#8b5cf6" },
    { icon: "🤖", text: "AI session started for resume review",    time: "1 week ago", color: "#f59e0b" },
  ],
  instructor: [
    { icon: "✏️", text: "Lesson 'JWT Auth' generated via AI",      time: "1h ago",     color: "#d4aa50" },
    { icon: "🧠", text: "Quiz on React Hooks created",             time: "3h ago",     color: "#8b5cf6" },
    { icon: "📘", text: "Track 'Node.js Fundamentals' published",  time: "Yesterday",  color: "#10b981" },
    { icon: "👥", text: "12 new learners enrolled in your track",  time: "2 days ago", color: "#3b82f6" },
  ],
  employer: [
    { icon: "📣", text: "Opportunity 'Full Stack Dev' published",   time: "1h ago",     color: "#d4aa50" },
    { icon: "💼", text: "JD for 'Backend Engineer' generated",      time: "4h ago",     color: "#3b82f6" },
    { icon: "⭐", text: "5 candidates shortlisted for current role", time: "Yesterday", color: "#10b981" },
    { icon: "🤝", text: "Candidate matching run — 11 ranked",       time: "3 days ago", color: "#8b5cf6" },
  ],
  admin: [
    { icon: "🛡️", text: "AI usage spike flagged — reviewed",       time: "15m ago",    color: "#ef4444" },
    { icon: "👥", text: "14 new users registered today",           time: "1h ago",     color: "#3b82f6" },
    { icon: "📊", text: "Analytics report for April generated",    time: "3h ago",     color: "#d4aa50" },
    { icon: "⚙️", text: "System health check passed (99% uptime)", time: "Yesterday",  color: "#10b981" },
  ],
};

const roleAnnouncement = {
  learner:    { icon: "💡", title: "Tip",      text: "Complete your learner profile to unlock personalized track recommendations." },
  instructor: { icon: "🚀", title: "New",      text: "AI Lesson Generator now supports multi-module outlines. Try it on your next track." },
  employer:   { icon: "📣", title: "Reminder", text: "2 of your opportunities are expiring in 7 days. Consider renewing them." },
  admin:      { icon: "🔔", title: "Alert",    text: "AI call volume is 18% above the 7-day average. Check AI Oversight for details." },
};

const tagColors = {
  AI:           { bg: "rgba(212,170,80,0.14)",  color: "#9a7209" },
  Track:        { bg: "rgba(59,130,246,0.12)",  color: "#1d4ed8" },
  Progress:     { bg: "rgba(16,185,129,0.12)",  color: "#065f46" },
  Certificates: { bg: "rgba(139,92,246,0.12)",  color: "#5b21b6" },
  Content:      { bg: "rgba(139,92,246,0.12)",  color: "#5b21b6" },
  Library:      { bg: "rgba(15,23,42,0.07)",    color: "#475569" },
  Reviews:      { bg: "rgba(239,68,68,0.10)",   color: "#b91c1c" },
  Grades:       { bg: "rgba(245,158,11,0.12)",  color: "#92400e" },
  Hiring:       { bg: "rgba(59,130,246,0.12)",  color: "#1e40af" },
  Governance:   { bg: "rgba(239,68,68,0.10)",   color: "#b91c1c" },
  Analytics:    { bg: "rgba(16,185,129,0.12)",  color: "#065f46" },
  Explore:      { bg: "rgba(15,23,42,0.06)",    color: "#475569" },
  Jobs:         { bg: "rgba(245,158,11,0.12)",  color: "#92400e" },
  Trust:        { bg: "rgba(16,185,129,0.12)",  color: "#065f46" },
  Support:      { bg: "rgba(14,116,144,0.12)",  color: "#0e7490" },
};

/* ══════════════════════════════════════════════════════════════════════════
   HOOKS
══════════════════════════════════════════════════════════════════════════ */
function useClock() {
  const [time, setTime] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return time;
}

function useAnimatedCounter(target, duration = 1100, delay = 0) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    let start = null;
    let raf;
    const step = (ts) => {
      if (!start) start = ts + delay;
      const elapsed = ts - start;
      if (elapsed < 0) { raf = requestAnimationFrame(step); return; }
      const p = Math.min(elapsed / duration, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(ease * target));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, delay]);
  return val;
}

function greeting(name) {
  const h = new Date().getHours();
  const g = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  return `${g}, ${name}`;
}

/* ══════════════════════════════════════════════════════════════════════════
   SUB-COMPONENTS
══════════════════════════════════════════════════════════════════════════ */

function StatCard({ stat, delay }) {
  const v = useAnimatedCounter(stat.value, 1000, delay);
  return (
    <div style={{
      flex: "1 1 120px", minWidth: 0,
      padding: "16px 18px", borderRadius: "14px",
      background: "rgba(255,255,255,0.75)",
      border: "1px solid rgba(15,23,42,0.08)",
      backdropFilter: "blur(10px)",
      boxShadow: "0 2px 12px rgba(15,23,42,0.05)",
    }}>
      <div style={{ fontSize: "22px", marginBottom: "8px" }}>{stat.icon}</div>
      <div style={{ fontSize: "26px", fontWeight: 800, color: "#0f172a", letterSpacing: "-0.03em", fontFamily: "'Playfair Display', serif" }}>
        {v}{stat.suffix || ""}
      </div>
      <div style={{ fontSize: "11px", fontWeight: 600, color: "rgba(71,85,105,0.7)", textTransform: "uppercase", letterSpacing: "0.07em", marginTop: "3px" }}>
        {stat.label}
      </div>
    </div>
  );
}

function ProfileRing({ pct = 72, color = "#d4aa50" }) {
  const r = 30, circ = 2 * Math.PI * r;
  const [animated, setAnimated] = useState(0);
  useEffect(() => { const t = setTimeout(() => setAnimated(pct), 200); return () => clearTimeout(t); }, [pct]);
  const dash = (animated / 100) * circ;
  return (
    <div style={{ position: "relative", width: 80, height: 80, flexShrink: 0 }}>
      <svg width="80" height="80" style={{ transform: "rotate(-90deg)" }}>
        <circle cx="40" cy="40" r={r} fill="none" stroke="rgba(15,23,42,0.08)" strokeWidth="6" />
        <circle cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth="6"
          strokeDasharray={`${dash} ${circ}`} strokeLinecap="round"
          style={{ transition: "stroke-dasharray 1.3s cubic-bezier(.4,0,.2,1)" }} />
      </svg>
      <div style={{
        position: "absolute", inset: 0, display: "flex", alignItems: "center",
        justifyContent: "center", fontSize: "14px", fontWeight: 800, color: "#0f172a",
      }}>{pct}%</div>
    </div>
  );
}

function CalendarStrip() {
  const today = new Date();
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today); d.setDate(today.getDate() - 3 + i);
    return d;
  });
  const labels = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  return (
    <div style={{ display: "flex", gap: "6px" }}>
      {days.map((d, i) => {
        const isToday = i === 3;
        return (
          <div key={i} style={{
            flex: "1 1 0", display: "flex", flexDirection: "column", alignItems: "center",
            padding: "8px 4px", borderRadius: "10px",
            background: isToday ? "linear-gradient(135deg,#d4aa50,#b8902a)" : "rgba(15,23,42,0.04)",
            border: isToday ? "none" : "1px solid rgba(15,23,42,0.07)",
          }}>
            <div style={{ fontSize: "9px", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: isToday ? "#1a1408" : "rgba(71,85,105,0.6)", marginBottom: "4px" }}>
              {labels[d.getDay()]}
            </div>
            <div style={{ fontSize: "16px", fontWeight: 800, color: isToday ? "#1a1408" : "#0f172a", fontFamily: "'Playfair Display', serif" }}>
              {d.getDate()}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ToolCard({ c, isPinned, onPin }) {
  const [hovered, setHovered] = useState(false);
  const tagStyle = tagColors[c.tag] || tagColors.Library;
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        borderRadius: "16px",
        border: `1px solid ${hovered ? "rgba(212,170,80,0.35)" : "rgba(15,23,42,0.09)"}`,
        background: "rgba(255,255,255,0.80)",
        backdropFilter: "blur(10px)",
        boxShadow: hovered ? "0 12px 40px rgba(15,23,42,0.12)" : "0 2px 16px rgba(15,23,42,0.05)",
        padding: "20px",
        display: "flex", flexDirection: "column",
        transform: hovered ? "translateY(-3px)" : "translateY(0)",
        transition: "all 0.22s ease",
        position: "relative", overflow: "hidden",
      }}
    >
      {/* NEW ribbon */}
      {c.isNew && (
        <div style={{
          position: "absolute", top: "14px", right: "-22px",
          background: "linear-gradient(135deg,#d4aa50,#b8902a)",
          color: "#1a1408", fontSize: "9px", fontWeight: 800,
          padding: "3px 28px", transform: "rotate(35deg)",
          letterSpacing: "0.08em", textTransform: "uppercase",
        }}>NEW</div>
      )}

      {/* Pin button */}
      <button
        onClick={(e) => { e.preventDefault(); onPin(c.to); }}
        title={isPinned ? "Unpin" : "Pin"}
        style={{
          position: "absolute", top: "12px", left: "12px",
          background: "none", border: "none", cursor: "pointer",
          fontSize: "13px", opacity: hovered || isPinned ? 1 : 0,
          transition: "opacity 0.2s", padding: "2px",
          filter: isPinned ? "none" : "grayscale(1)",
        }}
      >📌</button>

      {/* Icon + tag */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "12px", paddingTop: "4px" }}>
        <div style={{
          width: "44px", height: "44px", borderRadius: "12px",
          background: "rgba(212,170,80,0.10)", border: "1px solid rgba(212,170,80,0.20)",
          display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px",
          transform: hovered ? "scale(1.12)" : "scale(1)", transition: "transform 0.2s ease",
        }}>{c.icon}</div>
        <span style={{
          padding: "3px 10px", borderRadius: "999px", fontSize: "10px",
          fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase",
          background: tagStyle.bg, color: tagStyle.color,
        }}>{c.tag}</span>
      </div>

      <div style={{ fontSize: "15px", fontWeight: 700, color: "#0f172a", letterSpacing: "-0.01em", marginBottom: "6px" }}>
        {c.title}
      </div>
      <div style={{ fontSize: "13px", color: "rgba(71,85,105,0.85)", lineHeight: "1.55", flex: 1, marginBottom: "18px" }}>
        {c.desc}
      </div>

      <Link to={c.to} style={{
        display: "inline-flex", alignItems: "center", gap: "6px",
        padding: "9px 16px", borderRadius: "9px",
        background: hovered ? "linear-gradient(135deg,#d4aa50,#b8902a)" : "rgba(15,23,42,0.05)",
        border: `1px solid ${hovered ? "transparent" : "rgba(15,23,42,0.10)"}`,
        fontSize: "13px", fontWeight: 600, color: hovered ? "#1a1408" : "#0f172a",
        textDecoration: "none", transition: "all 0.2s", alignSelf: "flex-start",
      }}>Open →</Link>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   MAIN PAGE
══════════════════════════════════════════════════════════════════════════ */
export default function DashboardPage() {
  const { session } = useAuth();
  const role     = session.user.role;
  const allCards = roleCards[role]       || [];
  const stats    = roleStats[role]       || [];
  const activity = roleActivity[role]    || [];
  const announce = roleAnnouncement[role];
  const meta     = roleMeta[role]        || { label: role, color: "#d4aa50", bg: "rgba(212,170,80,0.10)", icon: "👤" };

  const clock = useClock();

  const [visible,       setVisible]       = useState(false);
  const [search,        setSearch]        = useState("");
  const [activeTag,     setActiveTag]     = useState("All");
  const [pins,          setPins]          = useState(() => {
    try { return JSON.parse(localStorage.getItem("tb_pins") || "[]"); } catch { return []; }
  });
  const [notifOpen,     setNotifOpen]     = useState(false);
  const [notifications, setNotifications] = useState([
    { id: 1, text: "Your resume analysis is ready",        time: "2h ago",     read: false },
    { id: 2, text: "New track published: Java Spring Boot", time: "Yesterday",  read: false },
    { id: 3, text: "Certificate eligibility: approved ✅",  time: "3 days ago", read: true  },
  ]);
  const [activityOpen,  setActivityOpen]  = useState(true);
  const [announceOpen,  setAnnounceOpen]  = useState(true);
  const [viewMode,      setViewMode]      = useState("grid"); // "grid" | "list"
  const [continueLearning, setContinueLearning] = useState(null);
  const [learnerInsights, setLearnerInsights] = useState(null);
  const notifRef = useRef(null);

  useEffect(() => { const t = setTimeout(() => setVisible(true), 40); return () => clearTimeout(t); }, []);

  useEffect(() => {
    const handler = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    let alive = true;
    if (role !== "learner") return undefined;
    (async () => {
      try {
        const { data } = await api.get("/catalog/my-enrollments");
        if (!alive) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        const inProgress = items.find((x) => x.status !== "completed") || items[0] || null;
        setContinueLearning(inProgress);
      } catch {
        if (!alive) return;
        setContinueLearning(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [role]);

  useEffect(() => {
    if (role !== "learner" || !learnerInsights) return;
    const generated = [
      learnerInsights.currentTrack
        ? {
            id: 1,
            text: `Continue "${learnerInsights.currentTrack.title}" at ${Math.round(Number(learnerInsights.currentTrack.progressPercent || 0))}%`,
            time: "Today",
            read: false
          }
        : null,
      learnerInsights.analyses?.[0]
        ? {
            id: 2,
            text: `Latest resume result suggests ${learnerInsights.analyses[0].bestTrack || "a new learning track"}`,
            time: "Recent",
            read: false
          }
        : null,
      learnerInsights.certificates?.[0]
        ? {
            id: 3,
            text: `Certificate available: ${learnerInsights.certificates[0].trackTitle || learnerInsights.certificates[0].certificateId}`,
            time: "Recent",
            read: true
          }
        : null
    ].filter(Boolean);
    if (generated.length) setNotifications(generated);
  }, [role, learnerInsights]);

  useEffect(() => {
    let alive = true;
    if (role !== "learner") return undefined;
    (async () => {
      try {
        const insight = await fetchLearnerInsights();
        if (!alive) return;
        setLearnerInsights(insight);
      } catch {
        if (!alive) return;
        setLearnerInsights(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [role]);

  const togglePin = useCallback((to) => {
    setPins(prev => {
      const next = prev.includes(to) ? prev.filter(p => p !== to) : [...prev, to];
      try { localStorage.setItem("tb_pins", JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  const markAllRead = () => setNotifications(n => n.map(x => ({ ...x, read: true })));
  const unread = notifications.filter(n => !n.read).length;

  const allTags = ["All", ...Array.from(new Set(allCards.map(c => c.tag)))];

  const effectiveStats = role === "learner" && learnerInsights
    ? [
        { label: "Tracks Enrolled", value: learnerInsights.stats.enrolledTracks, icon: "📚" },
        { label: "Completed Tracks", value: learnerInsights.stats.completedTracks, icon: "✅" },
        { label: "Certificates", value: learnerInsights.stats.certificates, icon: "🏆" },
        { label: "Avg Progress", value: learnerInsights.stats.avgProgress, icon: "📈", suffix: "%" }
      ]
    : stats;

  const effectiveActivity = role === "learner" && learnerInsights?.activity?.length
    ? learnerInsights.activity.map((item) => ({
        ...item,
        time: item.time ? new Date(item.time).toLocaleDateString() : "Recent"
      }))
    : activity;

  const effectiveProfilePct = role === "learner" && learnerInsights
    ? learnerInsights.profileCompletion
    : role === "instructor"
      ? 85
      : role === "employer"
        ? 60
        : role === "admin"
          ? 95
          : 72;

  const effectiveAnnouncement = role === "learner" && learnerInsights
    ? {
        icon: "🚀",
        title: "Momentum",
        text: learnerInsights.currentTrack
          ? `You are currently at ${Math.round(Number(learnerInsights.currentTrack.progressPercent || 0))}% in ${learnerInsights.currentTrack.title}. Keep going for your next certificate.`
          : "Enroll in your first track to unlock personalized learner insights."
      }
    : announce;

  const filtered = allCards.filter(c => {
    const q = search.toLowerCase();
    const matchSearch = c.title.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q);
    const matchTag    = activeTag === "All" || c.tag === activeTag;
    return matchSearch && matchTag;
  });
  const pinned   = filtered.filter(c => pins.includes(c.to));
  const unpinned = filtered.filter(c => !pins.includes(c.to));
  const sorted   = [...pinned, ...unpinned];

  if (!visible) return null;

  return (
    <div style={{ fontFamily: "'DM Sans', sans-serif" }}>
      <style>{`
        @keyframes fadeUp {
          from { opacity:0; transform:translateY(16px); }
          to   { opacity:1; transform:translateY(0); }
        }
        @keyframes slideDown {
          from { opacity:0; transform:translateY(-8px); }
          to   { opacity:1; transform:translateY(0); }
        }
        .fa0  { animation: fadeUp 0.42s 0.00s ease both; }
        .fa1  { animation: fadeUp 0.42s 0.07s ease both; }
        .fa2  { animation: fadeUp 0.42s 0.13s ease both; }
        .fa3  { animation: fadeUp 0.42s 0.19s ease both; }
        .fa4  { animation: fadeUp 0.42s 0.25s ease both; }
        .fa5  { animation: fadeUp 0.42s 0.31s ease both; }
        .fa6  { animation: fadeUp 0.42s 0.37s ease both; }
        input[type=text]:focus { outline:none; border-color:rgba(212,170,80,0.55)!important; box-shadow:0 0 0 3px rgba(212,170,80,0.12)!important; }
        .qlink { transition: background 0.15s, border-color 0.15s; }
        .qlink:hover { background:rgba(212,170,80,0.08)!important; border-color:rgba(212,170,80,0.3)!important; }
        .tag-btn { transition: all 0.15s; cursor:pointer; }
        .tag-btn:hover { opacity:0.8; }
        .notif-item:hover { background:rgba(212,170,80,0.06); }
        .view-btn { transition: all 0.15s; cursor:pointer; }
        .view-btn:hover { background:rgba(212,170,80,0.08)!important; }
      `}</style>

      {/* ══ HEADER ═══════════════════════════════════════════════════════ */}
      <div className="fa0" style={{ display:"flex", flexWrap:"wrap", gap:"14px", alignItems:"flex-start", justifyContent:"space-between", marginBottom:"1.6rem" }}>
        <div>
          <div style={{ display:"flex", alignItems:"center", gap:"8px", marginBottom:"5px" }}>
            <span style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", color:"rgba(15,23,42,0.35)" }}>Dashboard</span>
            <span style={{ color:"rgba(15,23,42,0.2)" }}>·</span>
            <span style={{ fontSize:"10px", color:"rgba(15,23,42,0.35)", fontVariantNumeric:"tabular-nums" }}>
              {clock.toLocaleTimeString([], { hour:"2-digit", minute:"2-digit", second:"2-digit" })}
            </span>
          </div>
          <h1 style={{ fontFamily:"'Playfair Display',serif", fontSize:"clamp(22px,4vw,30px)", fontWeight:700, color:"#0f172a", letterSpacing:"-0.02em", margin:0, lineHeight:1.2 }}>
            {greeting(session.user?.name || "User")} 👋
          </h1>
          <div style={{ fontSize:"12px", color:"rgba(71,85,105,0.55)", marginTop:"5px" }}>
            {clock.toLocaleDateString([], { weekday:"long", month:"long", day:"numeric" })}
          </div>
          <div style={{ display:"flex", alignItems:"center", gap:"8px", marginTop:"10px", flexWrap:"wrap" }}>
            <span style={{
              display:"inline-flex", alignItems:"center", gap:"5px",
              padding:"4px 12px", borderRadius:"999px",
              background:meta.bg, border:`1px solid ${meta.color}33`,
              fontSize:"12px", fontWeight:700, color:meta.color,
            }}>{meta.icon} {meta.label}</span>
            <span style={{ fontSize:"11px", color:"rgba(15,23,42,0.3)" }}>JWT role-scoped · {allCards.length} tools</span>
          </div>
        </div>

        {/* Right actions */}
        <div style={{ display:"flex", gap:"8px", alignItems:"center", flexWrap:"wrap" }}>
          {/* Notification bell */}
          <div ref={notifRef} style={{ position:"relative" }}>
            <button
              onClick={() => setNotifOpen(o => !o)}
              style={{
                position:"relative", background:"rgba(255,255,255,0.85)",
                border:`1px solid ${notifOpen ? "rgba(212,170,80,0.45)" : "rgba(15,23,42,0.12)"}`,
                borderRadius:"10px", width:"40px", height:"40px",
                display:"flex", alignItems:"center", justifyContent:"center",
                cursor:"pointer", fontSize:"17px",
                backdropFilter:"blur(8px)",
                boxShadow: notifOpen ? "0 0 0 3px rgba(212,170,80,0.15)" : "0 2px 8px rgba(15,23,42,0.06)",
                transition:"all 0.2s",
              }}
            >
              🔔
              {unread > 0 && (
                <span style={{ position:"absolute", top:"7px", right:"7px", width:"7px", height:"7px", borderRadius:"50%", background:"#ef4444", border:"2px solid white" }} />
              )}
            </button>

            {notifOpen && (
              <div style={{
                position:"absolute", top:"48px", right:0, width:"300px", zIndex:999,
                background:"rgba(255,255,255,0.97)", backdropFilter:"blur(16px)",
                border:"1px solid rgba(15,23,42,0.10)", borderRadius:"14px",
                boxShadow:"0 16px 48px rgba(15,23,42,0.14)",
                animation:"slideDown 0.2s ease both", overflow:"hidden",
              }}>
                <div style={{ padding:"13px 16px 10px", display:"flex", alignItems:"center", justifyContent:"space-between", borderBottom:"1px solid rgba(15,23,42,0.06)" }}>
                  <span style={{ fontSize:"13px", fontWeight:700, color:"#0f172a" }}>Notifications {unread > 0 && <span style={{ fontSize:"11px", background:"rgba(239,68,68,0.12)", color:"#b91c1c", padding:"1px 7px", borderRadius:"999px", marginLeft:"4px" }}>{unread}</span>}</span>
                  <button onClick={markAllRead} style={{ background:"none", border:"none", fontSize:"11px", color:"#9a7209", fontWeight:600, cursor:"pointer", padding:0 }}>Mark all read</button>
                </div>
                {notifications.map(n => (
                  <div key={n.id} className="notif-item" style={{ padding:"10px 16px", display:"flex", gap:"10px", alignItems:"flex-start", background:n.read ? "transparent" : "rgba(212,170,80,0.05)", borderBottom:"1px solid rgba(15,23,42,0.04)" }}>
                    <div style={{ width:"6px", height:"6px", borderRadius:"50%", background:n.read ? "rgba(15,23,42,0.15)" : "#d4aa50", marginTop:"5px", flexShrink:0 }} />
                    <div>
                      <div style={{ fontSize:"12px", color:"#0f172a", lineHeight:"1.45", fontWeight: n.read ? 400 : 500 }}>{n.text}</div>
                      <div style={{ fontSize:"11px", color:"rgba(71,85,105,0.5)", marginTop:"2px" }}>{n.time}</div>
                    </div>
                  </div>
                ))}
                <div style={{ padding:"10px 16px", borderTop:"1px solid rgba(15,23,42,0.06)", fontSize:"11px", color:"rgba(71,85,105,0.5)", textAlign:"center" }}>
                  Notifications are role-specific
                </div>
              </div>
            )}
          </div>

          {/* Quick learner profile access */}
          <Link to={role === "learner" ? "/learner/profile" : "/dashboard"} style={{
            display:"inline-flex", alignItems:"center", gap:"6px",
            padding:"9px 16px", borderRadius:"10px",
            border:"1px solid rgba(15,23,42,0.12)",
            background:"rgba(255,255,255,0.85)", backdropFilter:"blur(8px)",
            fontSize:"13px", fontWeight:600, color:"#0f172a", textDecoration:"none",
            boxShadow:"0 2px 8px rgba(15,23,42,0.06)", transition:"all 0.2s",
          }}>{role === "learner" ? "👤 My Profile" : "↗ Dashboard Home"}</Link>
        </div>
      </div>

      {/* Gold divider */}
      <div className="fa0" style={{ height:"2px", borderRadius:"2px", background:"linear-gradient(90deg,#d4aa50,rgba(212,170,80,0.25),transparent)", marginBottom:"1.6rem" }} />

      {/* ══ STATS ════════════════════════════════════════════════════════ */}
      <div className="fa1" style={{ display:"flex", gap:"12px", flexWrap:"wrap", marginBottom:"1.5rem" }}>
        {effectiveStats.map((s, i) => <StatCard key={s.label} stat={s} delay={i * 110} />)}
      </div>

      {/* ══ MIDDLE PANELS ════════════════════════════════════════════════ */}
      <div className="fa2" style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))", gap:"14px", marginBottom:"1.5rem" }}>

        {/* Profile completion */}
        <div style={{ padding:"18px 20px", borderRadius:"16px", background:"rgba(255,255,255,0.78)", border:"1px solid rgba(15,23,42,0.08)", backdropFilter:"blur(10px)", boxShadow:"0 2px 12px rgba(15,23,42,0.05)" }}>
          <div style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.09em", textTransform:"uppercase", color:"rgba(15,23,42,0.35)", marginBottom:"12px" }}>Profile Completion</div>
          <div style={{ display:"flex", alignItems:"center", gap:"16px" }}>
            <ProfileRing pct={effectiveProfilePct} color={meta.color} />
            <div>
              <div style={{ fontSize:"15px", fontWeight:700, color:"#0f172a" }}>{effectiveProfilePct}% complete</div>
              <div style={{ fontSize:"12px", color:"rgba(71,85,105,0.65)", marginTop:"4px", lineHeight:"1.5" }}>
                {effectiveProfilePct < 80 ? "Add details to improve visibility." : "Your profile is looking great!"}
              </div>
              <div style={{ marginTop:"10px", height:"4px", borderRadius:"99px", background:"rgba(15,23,42,0.06)", overflow:"hidden" }}>
                <div style={{ height:"100%", width:`${effectiveProfilePct}%`, borderRadius:"99px", background:`linear-gradient(90deg,${meta.color},${meta.color}88)`, transition:"width 1.3s ease" }} />
              </div>
            </div>
          </div>
        </div>

        {/* Calendar */}
        <div style={{ padding:"18px 20px", borderRadius:"16px", background:"rgba(255,255,255,0.78)", border:"1px solid rgba(15,23,42,0.08)", backdropFilter:"blur(10px)", boxShadow:"0 2px 12px rgba(15,23,42,0.05)" }}>
          <div style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.09em", textTransform:"uppercase", color:"rgba(15,23,42,0.35)", marginBottom:"12px" }}>This Week</div>
          <CalendarStrip />
          <div style={{ fontSize:"11px", color:"rgba(71,85,105,0.45)", marginTop:"10px" }}>
            {clock.toLocaleDateString([], { month:"long", day:"numeric", year:"numeric" })}
          </div>
        </div>

        {/* Announcement */}
        {effectiveAnnouncement && announceOpen && (
          <div style={{ padding:"18px 20px", borderRadius:"16px", background:"rgba(212,170,80,0.07)", border:"1px solid rgba(212,170,80,0.22)", backdropFilter:"blur(10px)", position:"relative" }}>
            <button onClick={() => setAnnounceOpen(false)} style={{ position:"absolute", top:"11px", right:"13px", background:"none", border:"none", cursor:"pointer", fontSize:"13px", color:"rgba(15,23,42,0.3)", padding:0 }}>✕</button>
            <div style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.09em", textTransform:"uppercase", color:"#9a7209", marginBottom:"8px" }}>{effectiveAnnouncement.icon} {effectiveAnnouncement.title}</div>
            <div style={{ fontSize:"13px", color:"rgba(15,23,42,0.72)", lineHeight:"1.6" }}>{effectiveAnnouncement.text}</div>
          </div>
        )}

        {role === "learner" && continueLearning ? (
          <div
            style={{
              padding:"18px 20px",
              borderRadius:"16px",
              background:"rgba(16,185,129,0.08)",
              border:"1px solid rgba(16,185,129,0.24)",
              backdropFilter:"blur(10px)"
            }}
          >
            <div style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.09em", textTransform:"uppercase", color:"#047857", marginBottom:"8px" }}>
              ▶ Continue learning
            </div>
            <div style={{ fontSize:"14px", fontWeight:700, color:"#0f172a" }}>{continueLearning.title || "Your track"}</div>
            <div style={{ fontSize:"12px", color:"rgba(71,85,105,0.72)", marginTop:"4px" }}>
              Progress: {Math.round(Number(continueLearning.progressPercent || 0))}% · {continueLearning.level || "beginner"}
            </div>
            <div style={{ marginTop:"10px" }}>
              <Link
                to={`/learner/my-learning?trackId=${encodeURIComponent(String(continueLearning.trackId || ""))}`}
                style={{
                  display:"inline-flex",
                  alignItems:"center",
                  gap:"6px",
                  padding:"7px 12px",
                  borderRadius:"9px",
                  textDecoration:"none",
                  fontSize:"12px",
                  fontWeight:700,
                  color:"#065f46",
                  background:"rgba(255,255,255,0.82)",
                  border:"1px solid rgba(16,185,129,0.25)"
                }}
              >
                Open My Learning →
              </Link>
            </div>
          </div>
        ) : null}
      </div>

      {/* ══ SEARCH + FILTER + VIEW TOGGLE ════════════════════════════════ */}
      <div className="fa3" style={{ display:"flex", gap:"10px", flexWrap:"wrap", alignItems:"center", marginBottom:"1rem" }}>
        {/* Search */}
        <div style={{ position:"relative", flex:"1 1 180px", minWidth:0 }}>
          <span style={{ position:"absolute", left:"12px", top:"50%", transform:"translateY(-50%)", fontSize:"13px", pointerEvents:"none" }}>🔎</span>
          <input
            type="text"
            placeholder="Search tools…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              width:"100%", padding:"9px 14px 9px 34px",
              borderRadius:"10px", border:"1px solid rgba(15,23,42,0.12)",
              background:"rgba(255,255,255,0.85)", backdropFilter:"blur(8px)",
              fontSize:"13px", color:"#0f172a", fontFamily:"'DM Sans',sans-serif",
              boxSizing:"border-box", transition:"border-color 0.2s, box-shadow 0.2s",
            }}
          />
          {search && (
            <button onClick={() => setSearch("")} style={{ position:"absolute", right:"10px", top:"50%", transform:"translateY(-50%)", background:"none", border:"none", cursor:"pointer", fontSize:"13px", color:"rgba(15,23,42,0.35)", padding:0 }}>✕</button>
          )}
        </div>

        {/* Tag pills */}
        <div style={{ display:"flex", gap:"5px", flexWrap:"wrap" }}>
          {allTags.map(tag => (
            <button key={tag} className="tag-btn" onClick={() => setActiveTag(tag)} style={{
              padding:"6px 11px", borderRadius:"999px", fontSize:"11px", fontWeight:700,
              letterSpacing:"0.05em", textTransform:"uppercase", border:"none", cursor:"pointer",
              background: activeTag === tag ? "linear-gradient(135deg,#d4aa50,#b8902a)" : "rgba(15,23,42,0.06)",
              color: activeTag === tag ? "#1a1408" : "rgba(71,85,105,0.7)",
              boxShadow: activeTag === tag ? "0 2px 8px rgba(184,134,11,0.22)" : "none",
            }}>{tag}</button>
          ))}
        </div>

        {/* View mode toggle */}
        <div style={{ display:"flex", borderRadius:"9px", border:"1px solid rgba(15,23,42,0.10)", overflow:"hidden", flexShrink:0 }}>
          {[["grid","⊞"],["list","☰"]].map(([mode, icon]) => (
            <button key={mode} className="view-btn" onClick={() => setViewMode(mode)} style={{
              padding:"7px 12px", fontSize:"15px", border:"none", cursor:"pointer",
              background: viewMode === mode ? "rgba(212,170,80,0.14)" : "rgba(255,255,255,0.7)",
              color: viewMode === mode ? "#9a7209" : "rgba(71,85,105,0.6)",
              transition:"all 0.15s",
            }}>{icon}</button>
          ))}
        </div>
      </div>

      {/* Count + pin hint */}
      <div className="fa3" style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:"1rem" }}>
        <div style={{ fontSize:"11px", fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", color:"rgba(15,23,42,0.32)" }}>
          {sorted.length === 0 ? "No tools match" : `${sorted.length} tool${sorted.length !== 1 ? "s" : ""}${pins.length > 0 ? ` · ${pins.length} pinned` : ""}`}
        </div>
        <div style={{ fontSize:"11px", color:"rgba(15,23,42,0.28)" }}>📌 Hover a card to pin</div>
      </div>

      {/* ══ TOOLS ════════════════════════════════════════════════════════ */}
      {sorted.length === 0 ? (
        <div className="fa4" style={{ textAlign:"center", padding:"3rem 1rem", color:"rgba(71,85,105,0.5)", fontSize:"14px" }}>
          No tools match.{" "}
          <button onClick={() => { setSearch(""); setActiveTag("All"); }} style={{ background:"none", border:"none", color:"#9a7209", fontWeight:600, cursor:"pointer", fontFamily:"inherit", fontSize:"inherit" }}>Clear filters</button>
        </div>
      ) : viewMode === "grid" ? (
        <div className="fa4" style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(260px,1fr))", gap:"14px", marginBottom:"2rem" }}>
          {sorted.map(c => <ToolCard key={c.to} c={c} isPinned={pins.includes(c.to)} onPin={togglePin} />)}
        </div>
      ) : (
        <div className="fa4" style={{ display:"flex", flexDirection:"column", gap:"8px", marginBottom:"2rem" }}>
          {sorted.map(c => {
            const tagStyle = tagColors[c.tag] || tagColors.Library;
            return (
              <div key={c.to} style={{
                display:"flex", alignItems:"center", gap:"14px",
                padding:"14px 18px", borderRadius:"12px",
                background:"rgba(255,255,255,0.80)", border:"1px solid rgba(15,23,42,0.08)",
                backdropFilter:"blur(10px)", boxShadow:"0 2px 8px rgba(15,23,42,0.04)",
                transition:"all 0.2s",
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor="rgba(212,170,80,0.35)"; e.currentTarget.style.boxShadow="0 4px 20px rgba(15,23,42,0.10)"; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor="rgba(15,23,42,0.08)"; e.currentTarget.style.boxShadow="0 2px 8px rgba(15,23,42,0.04)"; }}
              >
                <div style={{ width:"38px", height:"38px", borderRadius:"10px", background:"rgba(212,170,80,0.10)", border:"1px solid rgba(212,170,80,0.18)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:"18px", flexShrink:0 }}>{c.icon}</div>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:"14px", fontWeight:700, color:"#0f172a" }}>{c.title}</div>
                  <div style={{ fontSize:"12px", color:"rgba(71,85,105,0.75)", marginTop:"2px" }}>{c.desc}</div>
                </div>
                <span style={{ padding:"2px 9px", borderRadius:"999px", fontSize:"10px", fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase", background:tagStyle.bg, color:tagStyle.color, flexShrink:0 }}>{c.tag}</span>
                <Link to={c.to} style={{ padding:"7px 14px", borderRadius:"8px", background:"rgba(15,23,42,0.05)", border:"1px solid rgba(15,23,42,0.10)", fontSize:"12px", fontWeight:600, color:"#0f172a", textDecoration:"none", flexShrink:0, whiteSpace:"nowrap", transition:"all 0.2s" }}>Open →</Link>
                <button onClick={() => togglePin(c.to)} style={{ background:"none", border:"none", cursor:"pointer", fontSize:"14px", padding:"4px", filter:pins.includes(c.to) ? "none" : "grayscale(1)", flexShrink:0 }}>📌</button>
              </div>
            );
          })}
        </div>
      )}

      {/* ══ BOTTOM: activity + quick links ═══════════════════════════════ */}
      <div className="fa5" style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(270px,1fr))", gap:"14px", marginBottom:"1.5rem" }}>

        {/* Activity feed */}
        <div style={{ padding:"18px 20px", borderRadius:"16px", background:"rgba(255,255,255,0.78)", border:"1px solid rgba(15,23,42,0.08)", backdropFilter:"blur(10px)", boxShadow:"0 2px 12px rgba(15,23,42,0.05)" }}>
          <button onClick={() => setActivityOpen(o => !o)} style={{ display:"flex", width:"100%", alignItems:"center", justifyContent:"space-between", background:"none", border:"none", cursor:"pointer", padding:0, marginBottom: activityOpen ? "14px" : 0 }}>
            <span style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.09em", textTransform:"uppercase", color:"rgba(15,23,42,0.35)" }}>Recent Activity</span>
            <span style={{ fontSize:"11px", color:"rgba(15,23,42,0.3)" }}>{activityOpen ? "▲" : "▼"}</span>
          </button>
          {activityOpen && effectiveActivity.map((a, i) => (
            <div key={i} style={{ display:"flex", gap:"10px", alignItems:"flex-start", padding:"9px 0", borderBottom: i < activity.length - 1 ? "1px solid rgba(15,23,42,0.05)" : "none" }}>
              <div style={{ width:"30px", height:"30px", borderRadius:"8px", background:`${a.color}18`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:"14px", flexShrink:0 }}>{a.icon}</div>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:"12px", color:"#0f172a", fontWeight:500, lineHeight:"1.4" }}>{a.text}</div>
                <div style={{ fontSize:"11px", color:"rgba(71,85,105,0.45)", marginTop:"2px" }}>{a.time}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Quick links */}
        <div style={{ padding:"18px 20px", borderRadius:"16px", background:"rgba(255,255,255,0.78)", border:"1px solid rgba(15,23,42,0.08)", backdropFilter:"blur(10px)", boxShadow:"0 2px 12px rgba(15,23,42,0.05)" }}>
          <div style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.09em", textTransform:"uppercase", color:"rgba(15,23,42,0.35)", marginBottom:"12px" }}>Quick Links</div>
          <div style={{ display:"flex", flexDirection:"column", gap:"7px" }}>
            {[
              { icon:"🗺️", label:"Browse All Tracks",   sub:"Explore learning paths",          to:"/tracks" },
              { icon:"💼", label:"View Opportunities",  sub:"Jobs & internships",              to:"/opportunities" },
              { icon:"👤", label:"My Profile",          sub:"Update learner profile details",  to:"/learner/profile" },
            ].map(l => (
              <Link key={l.to} to={l.to} className="qlink" style={{
                display:"flex", alignItems:"center", gap:"10px",
                padding:"10px 12px", borderRadius:"10px",
                background:"rgba(15,23,42,0.03)", border:"1px solid rgba(15,23,42,0.07)",
                fontSize:"13px", textDecoration:"none", transition:"all 0.15s",
              }}>
                <span style={{ fontSize:"16px" }}>{l.icon}</span>
                <div style={{ flex:1 }}>
                  <div style={{ fontWeight:600, color:"#0f172a", fontSize:"13px" }}>{l.label}</div>
                  <div style={{ fontSize:"11px", color:"rgba(71,85,105,0.55)", marginTop:"1px" }}>{l.sub}</div>
                </div>
                <span style={{ fontSize:"12px", color:"rgba(15,23,42,0.28)" }}>→</span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* ══ FOOTER NOTE ══════════════════════════════════════════════════ */}
      <div className="fa6" style={{ padding:"13px 18px", borderRadius:"12px", background:"rgba(15,23,42,0.03)", border:"1px solid rgba(15,23,42,0.06)", fontSize:"12px", color:"rgba(71,85,105,0.6)", lineHeight:"1.6" }}>
        🔒 <strong style={{ color:"#475569" }}>Access is role-scoped.</strong> Every route and API endpoint is protected by your JWT role claim. Reaching another role's resource returns a 403.
      </div>
    </div>
  );
}