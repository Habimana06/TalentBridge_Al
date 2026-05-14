import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import { loginUrlForPath } from "../utils/authLinks";

/* ─────────────────────────────────────────── Injected styles ── */
const STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,700;0,900;1,700&family=DM+Sans:wght@300;400;500;600&family=DM+Mono:wght@400;500&display=swap');

  .tb-root { font-family: 'DM Sans', sans-serif; }
  .tb-serif { font-family: 'Playfair Display', serif; }
  .tb-mono  { font-family: 'DM Mono', monospace; }

  @keyframes tb-fade-up {
    from { opacity: 0; transform: translateY(24px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes tb-glow-pulse {
    0%, 100% { opacity: .55; }
    50%       { opacity: 1; }
  }
  @keyframes tb-ticker {
    from { transform: translateX(0); }
    to   { transform: translateX(-50%); }
  }
  @keyframes tb-float {
    0%, 100% { transform: translateY(0px); }
    50%       { transform: translateY(-8px); }
  }
  @keyframes tb-spin-slow {
    from { transform: rotate(0deg); }
    to   { transform: rotate(360deg); }
  }
  @keyframes tb-counter {
    from { opacity: 0; transform: scale(.8); }
    to   { opacity: 1; transform: scale(1); }
  }

  .tb-fade-up-1 { animation: tb-fade-up .6s ease both; }
  .tb-fade-up-2 { animation: tb-fade-up .6s .12s ease both; }
  .tb-fade-up-3 { animation: tb-fade-up .6s .24s ease both; }
  .tb-fade-up-4 { animation: tb-fade-up .6s .36s ease both; }

  .tb-glow { animation: tb-glow-pulse 3s ease-in-out infinite; }
  .tb-float { animation: tb-float 4s ease-in-out infinite; }
  .tb-spin-slow { animation: tb-spin-slow 24s linear infinite; }
  .tb-counter { animation: tb-counter .5s ease both; }

  .tb-ticker-track { animation: tb-ticker 30s linear infinite; }
  .tb-ticker-track:hover { animation-play-state: paused; }

  .tb-card-hover {
    transition: transform .25s ease, box-shadow .25s ease, border-color .25s ease;
  }
  .tb-card-hover:hover {
    transform: translateY(-4px);
    box-shadow: 0 20px 48px -12px rgba(0,0,0,.18);
  }

  .tb-role-card {
    transition: transform .3s ease, box-shadow .3s ease;
    transform-style: preserve-3d;
  }
  .tb-role-card:hover { transform: translateY(-6px) scale(1.015); }

  .tb-feature-icon {
    transition: transform .3s ease;
  }
  .tb-card-hover:hover .tb-feature-icon { transform: scale(1.12) rotate(-4deg); }

  .tb-step-line::after {
    content: '';
    position: absolute;
    top: 24px; right: -50%;
    width: 100%; height: 1px;
    background: linear-gradient(90deg, #e4bc5c44, transparent);
  }

  .tb-gradient-text {
    background: linear-gradient(135deg, #e4bc5c 0%, #f0d080 50%, #b8902a 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
  }

  .tb-shine {
    position: relative;
    overflow: hidden;
  }
  .tb-shine::after {
    content: '';
    position: absolute;
    top: 0; left: -100%;
    width: 60%; height: 100%;
    background: linear-gradient(90deg, transparent, rgba(255,255,255,.08), transparent);
    transition: left .5s ease;
  }
  .tb-shine:hover::after { left: 150%; }

  .tb-quote-mark {
    font-family: 'Playfair Display', serif;
    font-size: 5rem;
    line-height: 1;
    color: #e4bc5c22;
    position: absolute;
    top: -8px; left: 16px;
  }
`;

/* ─────────────────────────────────────────── SVG Icons ── */
const Icon = {
  Spark: () => (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden>
      <path d="M12 2l2.2 5.2L20 9l-5.8 1.8L12 22l-2.2-11.2L4 9l5.8-1.8L12 2z" />
    </svg>
  ),
  Zap: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden>
      <path d="M13 2L3 14h9l-1 7 9-11h-9l1-8z" />
    </svg>
  ),
  Book: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden>
      <path d="M4 19.5A2.5 2.5 0 016.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z" />
    </svg>
  ),
  Shield: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  ),
  Users: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden>
      <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
    </svg>
  ),
  Chart: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden>
      <path d="M18 20V10M12 20V4M6 20v-6" />
    </svg>
  ),
  Code: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden>
      <polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" />
    </svg>
  ),
  Check: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  ),
  X: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden>
      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  ),
  Star: () => (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden>
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
    </svg>
  ),
  Interview: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden>
      <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
    </svg>
  ),
  Target: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden>
      <circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" />
    </svg>
  ),
  Globe: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden>
      <circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" /><path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z" />
    </svg>
  ),
  Arrow: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden>
      <line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />
    </svg>
  ),
};

/* ─────────────────────────────────────────── Sub-components ── */

function Pill({ children }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-amber-100/90 backdrop-blur-sm">
      <span className="tb-glow h-1.5 w-1.5 rounded-full bg-amber-400" style={{ boxShadow: "0 0 8px rgba(251,191,36,.9)" }} />
      {children}
    </span>
  );
}

function SectionLabel({ children }) {
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-amber-200/60 bg-amber-50 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-amber-700">
      <span className="h-1 w-4 rounded-full bg-amber-400" />
      {children}
    </div>
  );
}

function FeatureIcon({ children, color = "amber" }) {
  const map = {
    amber: "from-amber-100 to-amber-50 text-amber-700 ring-amber-200/60",
    sky:   "from-sky-100 to-sky-50 text-sky-700 ring-sky-200/60",
    violet:"from-violet-100 to-violet-50 text-violet-700 ring-violet-200/60",
    emerald:"from-emerald-100 to-emerald-50 text-emerald-700 ring-emerald-200/60",
    rose:  "from-rose-100 to-rose-50 text-rose-700 ring-rose-200/60",
    teal:  "from-teal-100 to-teal-50 text-teal-700 ring-teal-200/60",
    indigo:"from-indigo-100 to-indigo-50 text-indigo-700 ring-indigo-200/60",
    orange:"from-orange-100 to-orange-50 text-orange-700 ring-orange-200/60",
  };
  return (
    <div className={`tb-feature-icon flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br shadow-sm ring-1 ${map[color]}`}>
      {children}
    </div>
  );
}

/* ─────────────────────────────────────────── Main Page ── */
export default function HomePage() {
  const { session } = useAuth();
  const to = (path) => (session ? path : loginUrlForPath(path));

  /* ── Data ── */
  const tickerItems = [
    "AI Resume Scoring", "Smart Job Matching", "Certificate Verification",
    "Structured Learning Tracks", "Peer Code Review", "Interview Prep",
    "Progress Analytics", "Cohort Learning", "Employer Dashboards",
    "AI Content Generation",
  ];

  const features = [
    { icon: <Icon.Zap />, color: "amber",   title: "Role-aware AI",        copy: "Every tool adapts dynamically to learner, instructor, or employer context — with appropriate guardrails." },
    { icon: <Icon.Book />, color: "sky",    title: "Structured Tracks",    copy: "Curated learning paths with milestones, prerequisites, and measurable outcomes toward job-ready skills." },
    { icon: <Icon.Shield />, color: "emerald", title: "Tamper-proof Certificates", copy: "Hash-verified credentials with a public verification endpoint. Employers can validate authenticity in seconds." },
    { icon: <Icon.Code />, color: "violet",  title: "AI Code Review",       copy: "Mentors get AI-assisted code analysis with line-level feedback — speed up reviews without sacrificing quality." },
    { icon: <Icon.Target />, color: "rose",  title: "Smart Job Matching",   copy: "Candidates ranked by skill signals, not just keywords. Employers see who actually fits the role." },
    { icon: <Icon.Interview />, color: "teal", title: "Interview Prep AI",  copy: "Simulate real interviews with role-specific questions, instant feedback, and improvement suggestions." },
    { icon: <Icon.Chart />, color: "indigo",  title: "Live Analytics",      copy: "Admins and employers track engagement, completion rates, and hiring pipeline metrics in real time." },
    { icon: <Icon.Globe />, color: "orange",  title: "Public Verification", copy: "Share certificates anywhere — a public URL lets anyone confirm credential integrity without an account." },
  ];

  const platformFeatureCards = [
    {
      title: "Smart Learning Planner",
      emoji: "🧭",
      desc: "Build weekly plans automatically from your goals, current level, and available study time.",
      accent: "from-emerald-500/20 to-teal-600/10",
      border: "hover:border-emerald-300/60",
      to: "/learner/my-learning",
      tag: "Planning · Milestones · Focus",
    },
    {
      title: "AI Mock Interviews",
      emoji: "🎤",
      desc: "Practice role-specific interviews and get instant feedback on clarity, confidence, and structure.",
      accent: "from-sky-500/20 to-indigo-600/10",
      border: "hover:border-sky-300/60",
      to: "/learner/resume-analysis",
      tag: "Interview · Feedback · Confidence",
    },
    {
      title: "Mentor Feedback Loop",
      emoji: "🧠",
      desc: "Combine AI suggestions with mentor scoring so learners improve faster with guided corrections.",
      accent: "from-violet-500/20 to-purple-600/10",
      border: "hover:border-violet-300/60",
      to: "/instructor/reviews",
      tag: "Mentor · Review · Improvement",
    },
    {
      title: "Hiring Pipeline Insights",
      emoji: "📌",
      desc: "Track candidate conversion from view to application and identify bottlenecks in hiring flow.",
      accent: "from-amber-500/25 to-orange-600/15",
      border: "hover:border-amber-300/60",
      to: "/employer/dashboard",
      tag: "Pipeline · Conversion · Decisions",
    },
    {
      title: "Certificate Trust Layer",
      emoji: "🔐",
      desc: "Issue and verify credentials instantly with tamper-resistant certificate IDs and public checks.",
      accent: "from-cyan-500/20 to-blue-600/10",
      border: "hover:border-cyan-300/60",
      to: "/learner/certificates",
      tag: "Verification · Integrity · Sharing",
    },
    {
      title: "Admin Command Center",
      emoji: "🛡️",
      desc: "Monitor approvals, AI usage, and ecosystem health with live operational dashboards.",
      accent: "from-rose-500/20 to-pink-600/10",
      border: "hover:border-rose-300/60",
      to: "/admin/dashboard",
      tag: "Approvals · Oversight · Health",
    },
  ];

  const steps = [
    { n: "01", title: "Create account",       icon: "👤", copy: "Pick the role that matches how you'll use TalentBridge — each role unlocks a different toolkit." },
    { n: "02", title: "Follow your workspace",icon: "🗂️", copy: "Your dashboard surfaces exactly the tools and pages relevant to your role — nothing extra." },
    { n: "03", title: "Use AI where it helps",icon: "✨", copy: "Generate content, analyze resumes, prep for interviews, or draft job posts with built-in guardrails." },
    { n: "04", title: "Prove & connect",      icon: "🔗", copy: "Earn verified certificates, share public proof, and engage employer hiring workflows directly." },
  ];

  const testimonials = [
    { name: "Aisha M.",    role: "Learner → Hired",         stars: 5, text: "I went from a blank resume to a verified certificate in 6 weeks. The AI feedback was brutally honest — exactly what I needed." },
    { name: "James O.",    role: "Instructor",               stars: 5, text: "Generating a full quiz from a topic takes under 30 seconds now. I spend my time actually teaching, not writing questions." },
    { name: "Priya K.",    role: "Employer, Tech Startup",   stars: 5, text: "The candidate ranking saved us hours every hiring cycle. We finally see signal over noise." },
    { name: "David L.",    role: "Mentor, Senior Engineer",  stars: 5, text: "AI-assisted code review doesn't replace my judgment — it amplifies it. My mentees get better feedback faster." },
  ];

  const comparison = [
    { topic: "Resume feedback",         old: "Manual, days-long waits",          neww: "AI analysis in seconds with scoring" },
    { topic: "Certificate integrity",   old: "Paper docs, easy to fake",          neww: "Hash-verified, publicly checkable" },
    { topic: "Job matching",            old: "Keyword guessing, high noise",      neww: "Skill-signal ranking, low friction" },
    { topic: "Content creation",        old: "Hours per lesson or quiz",          neww: "AI-generated drafts in under 1 min" },
    { topic: "Code review",             old: "Instructor time bottleneck",         neww: "AI pre-review + instructor refinement" },
    { topic: "Platform oversight",      old: "Spreadsheets and manual reporting", neww: "Live analytics with AI usage audit" },
  ];

  const stats = [
    { k: "4",    label: "Self-serve roles",  desc: "Learner to Employer" },
    { k: "8+",   label: "AI tools",         desc: "Built for your context" },
    { k: "100%", label: "Verified certs",   desc: "Hash-checked integrity" },
    { k: "∞",    label: "Learning paths",   desc: "Structured & outcome-led" },
  ];

  /* ── Render ── */
  return (
    <>
      <style>{STYLES}</style>
      <div className="tb-root mx-auto w-full max-w-[1680px] space-y-16 px-3 pb-12 pt-4 sm:px-4 md:pt-6 lg:px-6">

        {/* ─── Hero ──────────────────────────────────────── */}
        <section className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#0a0a0a] px-6 py-14 text-white shadow-2xl sm:px-10 sm:py-20 lg:px-16">
          {/* Grid overlay */}
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.15]"
            style={{
              backgroundImage: `linear-gradient(rgba(212,170,80,0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(212,170,80,0.14) 1px, transparent 1px)`,
              backgroundSize: "40px 40px"
            }}
            aria-hidden
          />
          {/* Glow orbs */}
          <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full opacity-40" style={{ background: "radial-gradient(circle, rgba(212,170,80,.25) 0%, transparent 65%)" }} aria-hidden />
          <div className="pointer-events-none absolute -left-20 bottom-0 h-72 w-72 rounded-full opacity-20" style={{ background: "radial-gradient(circle, rgba(99,179,237,.2) 0%, transparent 65%)" }} aria-hidden />

          {/* Decorative rotating ring */}
          <div className="tb-spin-slow pointer-events-none absolute right-12 top-1/2 -translate-y-1/2 h-64 w-64 rounded-full border border-amber-400/10 hidden lg:block" aria-hidden />
          <div className="tb-spin-slow pointer-events-none absolute right-12 top-1/2 -translate-y-1/2 h-48 w-48 rounded-full border border-amber-400/10 hidden lg:block" style={{ animationDirection: "reverse", animationDuration: "18s" }} aria-hidden />

          <div className="relative z-10 max-w-3xl">
            <div className="tb-fade-up-1">
              <Pill>Learning · Certification · Hiring — one platform</Pill>
            </div>

            <h1 className="tb-serif tb-fade-up-2 mt-7 text-5xl font-bold leading-[1.07] tracking-tight sm:text-6xl lg:text-[3.75rem]">
              TalentBridge{" "}
              <span className="tb-gradient-text">AI</span>
              <span className="mt-4 block text-xl font-normal leading-snug text-slate-300 sm:text-2xl" style={{ fontFamily: "'DM Sans', sans-serif", fontWeight: 300 }}>
                From skills practice to verified credentials<br className="hidden sm:block" /> to employer-ready signals.
              </span>
            </h1>

            <p className="tb-fade-up-3 mt-6 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base">
              Three self-serve account types — learners, instructors, and employers — with AI tools that adapt to your role. Platform admins are provisioned separately.
            </p>

            <div className="tb-fade-up-4 mt-9 flex flex-wrap items-center gap-3">
              {session ? (
                <Button as={Link} to="/dashboard" size="lg">Open dashboard</Button>
              ) : (
                <>
                  <Button as={Link} to="/register" size="lg">Create account</Button>
                  <Button variant="secondary" as={Link} to="/login" size="lg" className="!border-white/25 !bg-white/10 !text-white hover:!bg-white/18">Sign in</Button>
                </>
              )}
              <Button variant="ghost" as={Link} to={to("/tracks")} size="lg" className="!text-amber-200/90 hover:!bg-white/10">
                Explore tracks →
              </Button>
            </div>

            {!session && (
              <p className="mt-4 text-xs text-slate-500">Tracks, tools, and opportunities require an account — you'll be redirected to sign in first.</p>
            )}

            {/* Trust badges */}
            <div className="tb-fade-up-4 mt-10 flex flex-wrap items-center gap-4">
              {["Hash-verified certs", "Role-gated tools", "No-fluff AI"].map((b) => (
                <div key={b} className="flex items-center gap-1.5 text-xs text-slate-400">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-amber-500/20 text-amber-400"><Icon.Check /></span>
                  {b}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ─── Ticker ──────────────────────────────────────── */}
        <div className="relative overflow-hidden rounded-2xl border border-slate-200/70 bg-slate-50 py-3">
          <div className="tb-ticker-track flex w-max gap-0">
            {[...tickerItems, ...tickerItems].map((item, i) => (
              <span key={i} className="tb-mono whitespace-nowrap px-6 text-xs font-medium text-slate-500">
                <span className="mr-3 text-amber-400">◆</span>{item}
              </span>
            ))}
          </div>
        </div>

        {/* ─── Stats strip ──────────────────────────────────── */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((s, i) => (
            <div
              key={s.label}
              className="tb-card-hover relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm"
              style={{ animationDelay: `${i * 80}ms` }}
            >
              <div className="pointer-events-none absolute right-4 top-4 h-16 w-16 rounded-full opacity-60" style={{ background: "radial-gradient(circle, rgba(212,170,80,.15), transparent 70%)" }} />
              <div className="tb-serif tb-counter text-4xl font-black text-slate-900">{s.k}</div>
              <div className="mt-1 text-xs font-bold uppercase tracking-wider text-amber-700">{s.label}</div>
              <div className="mt-1.5 text-xs text-slate-500">{s.desc}</div>
            </div>
          ))}
        </section>

        {/* ─── Features grid ──────────────────────────────── */}
        <section>
          <div className="mb-2 flex justify-start">
            <SectionLabel>Platform capabilities</SectionLabel>
          </div>
          <div className="mt-5 mb-7 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <h2 className="tb-serif text-3xl font-bold text-slate-900 sm:text-4xl">Eight tools that change<br className="hidden sm:block" /> how outcomes happen</h2>
            <p className="max-w-xs text-sm text-slate-500 sm:text-right">Every capability is gated by your role — your workspace stays focused and noise-free.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f) => (
              <div key={f.title} className="tb-card-hover group relative rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <FeatureIcon color={f.color}>{f.icon}</FeatureIcon>
                <div className="mt-4 text-sm font-semibold text-slate-900">{f.title}</div>
                <p className="mt-2 text-xs leading-relaxed text-slate-500">{f.copy}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ─── How it works ─────────────────────────────── */}
        <section className="relative overflow-hidden rounded-3xl border border-amber-100 bg-gradient-to-b from-amber-50/60 to-white px-6 py-12 sm:px-10">
          <div className="pointer-events-none absolute inset-0 opacity-20" style={{ background: "radial-gradient(ellipse at 70% 20%, rgba(212,170,80,.3), transparent 60%)" }} aria-hidden />
          <div className="relative z-10">
            <div className="mb-2"><SectionLabel>How it works</SectionLabel></div>
            <h2 className="tb-serif mt-5 text-3xl font-bold text-slate-900 sm:text-4xl">From sign-up to outcome<br className="hidden sm:block" /> in four clear steps</h2>
            <div className="mt-10 grid gap-6 md:grid-cols-4">
              {steps.map((x, i) => (
                <div key={x.n} className="relative">
                  {i < steps.length - 1 && (
                    <div className="absolute left-full top-6 hidden h-px w-full -translate-x-1/2 bg-gradient-to-r from-amber-200 to-transparent md:block" style={{ width: "calc(100% - 24px)", left: "calc(100% - 12px)" }} />
                  )}
                  <div className="relative rounded-2xl border border-slate-100 bg-white p-5 shadow-sm transition hover:border-amber-200/80 hover:shadow-md">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-200/60 bg-amber-50 text-lg shadow-sm">{x.icon}</div>
                      <span className="tb-mono text-xs font-bold text-amber-600">{x.n}</span>
                    </div>
                    <div className="mt-3 text-sm font-semibold text-slate-900">{x.title}</div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-500">{x.copy}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ─── Comparison table ─────────────────────────── */}
        <section>
          <div className="mb-2"><SectionLabel>Before vs after</SectionLabel></div>
          <div className="mt-5 mb-7 max-w-xl">
            <h2 className="tb-serif text-3xl font-bold text-slate-900 sm:text-4xl">What changes when AI is<br className="hidden sm:block" /> actually embedded</h2>
          </div>
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
            <div className="grid grid-cols-3 border-b border-slate-100 bg-slate-50 px-6 py-3 text-xs font-bold uppercase tracking-wider text-slate-500">
              <span>Workflow</span>
              <span className="flex items-center gap-1.5"><span className="flex h-4 w-4 items-center justify-center rounded-full bg-red-100 text-red-500"><Icon.X /></span>Without TalentBridge</span>
              <span className="flex items-center gap-1.5"><span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100 text-emerald-500"><Icon.Check /></span>With TalentBridge</span>
            </div>
            {comparison.map((r, i) => (
              <div key={r.topic} className={`grid grid-cols-3 px-6 py-4 text-sm ${i % 2 === 0 ? "bg-white" : "bg-slate-50/60"} border-b border-slate-100 last:border-0`}>
                <span className="font-semibold text-slate-900 text-xs">{r.topic}</span>
                <span className="pr-4 text-xs text-slate-500 leading-snug">{r.old}</span>
                <span className="text-xs text-emerald-700 font-medium leading-snug">{r.neww}</span>
              </div>
            ))}
          </div>
        </section>

        {/* ─── More Platform Features ───────────────────── */}
        <section>
          <div className="mb-2"><SectionLabel>More platform features</SectionLabel></div>
          <div className="mt-5 mb-7 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <h2 className="tb-serif text-3xl font-bold text-slate-900 sm:text-4xl">Explore deeper capabilities<br className="hidden sm:block" /> across the platform.</h2>
            <p className="max-w-xs text-sm text-slate-500">Advanced tools for planning, mentoring, verification, and hiring performance.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {platformFeatureCards.map((r) => (
              <Link
                key={r.title}
                to={to(r.to)}
                className={`tb-role-card tb-shine group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-gradient-to-br p-1 shadow-sm ${r.accent} ${r.border}`}
              >
                <div className="h-full rounded-xl bg-white/95 p-5 backdrop-blur-sm ring-1 ring-slate-200/60">
                  <div className="flex items-start justify-between">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50 text-2xl shadow-sm ring-1 ring-slate-100">
                      {r.emoji}
                    </div>
                    <span className="flex items-center gap-1 text-xs font-semibold text-amber-700 opacity-0 transition-opacity group-hover:opacity-100">
                      Open <Icon.Arrow />
                    </span>
                  </div>
                  <div className="mt-4 text-sm font-bold text-slate-900">{r.title}</div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{r.desc}</p>
                  <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-slate-100 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-500">
                    {r.tag}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* ─── Testimonials ─────────────────────────────── */}
        <section>
          <div className="mb-2"><SectionLabel>What people say</SectionLabel></div>
          <h2 className="tb-serif mt-5 mb-8 text-3xl font-bold text-slate-900 sm:text-4xl">Outcomes, not anecdotes</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {testimonials.map((t) => (
              <div key={t.name} className="tb-card-hover relative rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
                <span className="tb-quote-mark" aria-hidden>"</span>
                <div className="relative">
                  <div className="mb-3 flex gap-0.5 text-amber-400">
                    {Array.from({ length: t.stars }).map((_, i) => <Icon.Star key={i} />)}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600">"{t.text}"</p>
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <div className="text-xs font-semibold text-slate-900">{t.name}</div>
                    <div className="text-xs text-amber-700">{t.role}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ─── Quick links row ──────────────────────────── */}
        <section className="grid gap-4 lg:grid-cols-3">
          {[
            { title: "Browse tracks",        desc: "Structured curricula with clear outcomes — available after sign-in.", to: to("/tracks"),               cta: "Go to tracks" },
            { title: "View opportunities",   desc: "Internships and roles posted by employers on the platform.",          to: to("/opportunities"),         cta: "See all roles" },
            { title: "Learner profile",     desc: "Keep profile details updated to improve recommendations.",            to: to("/learner/profile"),       cta: "Open profile" },
          ].map((q) => (
            <div key={q.title} className="tb-card-hover flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <div>
                <div className="text-sm font-semibold text-slate-900">{q.title}</div>
                <p className="mt-2 text-xs leading-relaxed text-slate-500">{q.desc}</p>
              </div>
              <div className="mt-5">
                <Button as={Link} to={q.to} variant="secondary" size="sm">{q.cta}</Button>
              </div>
            </div>
          ))}
        </section>

        {/* ─── Bottom CTA ───────────────────────────────── */}
        <section className="relative overflow-hidden rounded-3xl border border-amber-200/60 bg-gradient-to-br from-[#0f172a] via-[#1a2538] to-[#0a0a0a] px-6 py-14 text-center shadow-xl sm:px-10">
          <div className="pointer-events-none absolute inset-0 opacity-[0.12]" style={{ backgroundImage: `linear-gradient(rgba(212,170,80,.15) 1px, transparent 1px), linear-gradient(90deg, rgba(212,170,80,.15) 1px, transparent 1px)`, backgroundSize: "36px 36px" }} aria-hidden />
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-30" style={{ background: "radial-gradient(circle, rgba(212,170,80,.3), transparent 65%)" }} aria-hidden />
          <div className="relative z-10 mx-auto max-w-2xl">
            <Pill>No fluff. No checkbox training.</Pill>
            <h2 className="tb-serif mt-6 text-3xl font-bold text-white sm:text-4xl">
              Bridge learning and hiring.<br />
              <span className="tb-gradient-text">Start today.</span>
            </h2>
            <p className="mt-4 text-sm text-slate-400">
              Create a free account, choose your role, and open the dashboard built for you.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              {session ? (
                <Button as={Link} to="/dashboard" size="lg">Go to dashboard</Button>
              ) : (
                <>
                  <Button as={Link} to="/register" size="lg">Get started — it's free</Button>
                  <Button variant="secondary" as={Link} to="/login" size="lg" className="!border-white/25 !bg-white/10 !text-white hover:!bg-white/18">
                    I already have an account
                  </Button>
                </>
              )}
            </div>
            <p className="mt-5 flex flex-wrap justify-center gap-4 text-xs text-slate-500">
              {["No credit card required", "Role-based access from day one", "AI-powered from signup"].map((b) => (
                <span key={b} className="flex items-center gap-1"><span className="text-amber-500">✓</span>{b}</span>
              ))}
            </p>
          </div>
        </section>

      </div>
    </>
  );
}