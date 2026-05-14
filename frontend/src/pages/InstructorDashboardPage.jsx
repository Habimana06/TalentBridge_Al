import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import Spinner from "../components/ui/Spinner";

/* ══════════════════════════════════════════════════════════════════
   STATIC CONFIG
══════════════════════════════════════════════════════════════════ */
const TOOLS = [
  {
    title: "Lesson AI",
    desc: "Generate structured lesson plans with title, topic, and difficulty level.",
    to: "/instructor/ai-content",
    icon: "✏️",
    tag: "AI",
    tagColor: "#9a7209",
    tagBg: "rgba(212,170,80,0.14)",
    accent: "#d4aa50",
    isNew: true,
    tips: ["Use specific topics for better output", "Set difficulty to match your learners", "Add a learning objective for richer content"],
  },
  {
    title: "Quiz AI",
    desc: "Build timed quizzes with custom question count, formats, and difficulty.",
    to: "/instructor/ai-quiz",
    icon: "🧠",
    tag: "AI",
    tagColor: "#9a7209",
    tagBg: "rgba(212,170,80,0.14)",
    accent: "#8b5cf6",
    tips: ["Specify question count for best results", "Mix difficulty levels for engagement", "Add topic keywords for focused questions"],
  },
  {
    title: "My Tracks",
    desc: "Manage, update, and publish your learning tracks.",
    to: "/instructor/my-tracks",
    icon: "📚",
    tag: "Content",
    tagColor: "#5b21b6",
    tagBg: "rgba(139,92,246,0.12)",
    accent: "#6d28d9",
  },
  {
    title: "Content Library",
    desc: "Browse, search, and reuse all your generated lessons and quizzes.",
    to: "/instructor/library",
    icon: "🗂️",
    tag: "Library",
    tagColor: "#475569",
    tagBg: "rgba(15,23,42,0.07)",
    accent: "#475569",
  },
  {
    title: "Certificates Approval",
    desc: "Review learner completion, pass score, and approve certificates instantly.",
    to: "/instructor/certificates",
    icon: "🎓",
    tag: "Governance",
    tagColor: "#065f46",
    tagBg: "rgba(16,185,129,0.12)",
    accent: "#10b981",
    isNew: true,
  },
  {
    title: "Browse Tracks",
    desc: "Explore all published tracks across the platform for reference.",
    to: "/tracks",
    icon: "🗺️",
    tag: "Explore",
    tagColor: "#475569",
    tagBg: "rgba(15,23,42,0.06)",
    accent: "#3b82f6",
  },
];

const QUICK_TIPS = [
  { icon: "💡", text: "Start with a clear learning objective before generating a lesson." },
  { icon: "🎯", text: "Quizzes with 5–10 questions work best for retention." },
  { icon: "📈", text: "Publishing tracks regularly improves learner enrollment." },
  { icon: "🔁", text: "Reuse content from the library to save time on new tracks." },
];

const ACTIVITY = [
  { icon: "✏️", text: "Lesson 'JWT Auth Basics' generated",         time: "1h ago",    color: "#d4aa50" },
  { icon: "🧠", text: "Quiz on React Hooks created (10 questions)",  time: "3h ago",    color: "#8b5cf6" },
  { icon: "📚", text: "Track 'Node.js Fundamentals' published",      time: "Yesterday", color: "#10b981" },
  { icon: "👥", text: "12 new learners enrolled in your track",      time: "2 days ago", color: "#3b82f6" },
  { icon: "🗂️", text: "Saved lesson to Content Library",            time: "3 days ago", color: "#475569" },
];

/* ══════════════════════════════════════════════════════════════════
   HOOKS
══════════════════════════════════════════════════════════════════ */
function useCounter(target, duration = 950, delay = 0) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!target) return;
    let raf, start = null;
    const step = (ts) => {
      if (!start) start = ts + delay;
      const elapsed = ts - start;
      if (elapsed < 0) { raf = requestAnimationFrame(step); return; }
      const p = Math.min(elapsed / duration, 1);
      setVal(Math.round((1 - Math.pow(1 - p, 3)) * target));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, delay]);
  return val;
}

function useClock() {
  const [t, setT] = useState(new Date());
  useEffect(() => { const id = setInterval(() => setT(new Date()), 1000); return () => clearInterval(id); }, []);
  return t;
}

/* ══════════════════════════════════════════════════════════════════
   SUB-COMPONENTS
══════════════════════════════════════════════════════════════════ */
function StatCard({ icon, label, value, color, bg, delay, extra }) {
  const animated = useCounter(value, 900, delay);
  const [hov, setHov] = useState(false);

  // Donut mini ring
  const r = 16, circ = 2 * Math.PI * r;
  const pct = Math.min(value / (extra?.max || Math.max(value, 1)), 1);
  const dash = pct * circ;

  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        borderRadius: "16px",
        border: `1px solid ${hov ? `${color}44` : "rgba(15,23,42,0.09)"}`,
        background: "rgba(255,255,255,0.82)",
        backdropFilter: "blur(10px)",
        padding: "20px",
        display: "flex", flexDirection: "column",
        transform: hov ? "translateY(-2px)" : "translateY(0)",
        boxShadow: hov ? `0 8px 28px rgba(15,23,42,0.10)` : "0 2px 12px rgba(15,23,42,0.04)",
        transition: "all 0.22s ease",
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "14px" }}>
        <div style={{
          width: "40px", height: "40px", borderRadius: "11px",
          background: bg, display: "flex", alignItems: "center",
          justifyContent: "center", fontSize: "19px",
          transform: hov ? "scale(1.1)" : "scale(1)", transition: "transform 0.2s",
        }}>{icon}</div>

        {/* Mini ring */}
        <svg width="38" height="38" style={{ transform: "rotate(-90deg)" }}>
          <circle cx="19" cy="19" r={r} fill="none" stroke="rgba(15,23,42,0.07)" strokeWidth="4" />
          <circle cx="19" cy="19" r={r} fill="none" stroke={color} strokeWidth="4"
            strokeDasharray={`${dash} ${circ}`} strokeLinecap="round"
            style={{ transition: "stroke-dasharray 1.1s cubic-bezier(.4,0,.2,1)" }} />
        </svg>
      </div>

      <div style={{ fontSize: "32px", fontWeight: 800, color: "#0f172a", letterSpacing: "-0.03em", lineHeight: 1, fontFamily: "'Playfair Display',serif" }}>
        {animated}
      </div>
      <div style={{ fontSize: "12px", fontWeight: 600, color: "rgba(71,85,105,0.65)", marginTop: "5px", textTransform: "uppercase", letterSpacing: "0.07em" }}>
        {label}
      </div>
      {extra?.note && (
        <div style={{ marginTop: "10px", fontSize: "11px", color: color, fontWeight: 600, background: bg, padding: "3px 9px", borderRadius: "999px", alignSelf: "flex-start" }}>
          {extra.note}
        </div>
      )}
    </div>
  );
}

function ToolCard({ tool, searchQuery }) {
  const [hov, setHov] = useState(false);
  const [tipIdx, setTipIdx] = useState(0);

  useEffect(() => {
    if (!tool.tips) return;
    const id = setInterval(() => setTipIdx(i => (i + 1) % tool.tips.length), 3500);
    return () => clearInterval(id);
  }, [tool.tips]);

  const highlight = (text) => {
    if (!searchQuery) return text;
    const idx = text.toLowerCase().indexOf(searchQuery.toLowerCase());
    if (idx === -1) return text;
    return <>{text.slice(0, idx)}<mark style={{ background: "rgba(212,170,80,0.3)", borderRadius: "2px", padding: "0 1px" }}>{text.slice(idx, idx + searchQuery.length)}</mark>{text.slice(idx + searchQuery.length)}</>;
  };

  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        borderRadius: "16px",
        border: `1px solid ${hov ? `${tool.accent}44` : "rgba(15,23,42,0.09)"}`,
        background: "rgba(255,255,255,0.80)",
        backdropFilter: "blur(10px)",
        padding: "20px",
        display: "flex", flexDirection: "column",
        transform: hov ? "translateY(-3px)" : "translateY(0)",
        boxShadow: hov ? "0 12px 36px rgba(15,23,42,0.11)" : "0 2px 14px rgba(15,23,42,0.05)",
        transition: "all 0.22s ease",
        position: "relative", overflow: "hidden",
      }}
    >
      {tool.isNew && (
        <div style={{
          position: "absolute", top: "14px", right: "-22px",
          background: "linear-gradient(135deg,#d4aa50,#b8902a)",
          color: "#1a1408", fontSize: "9px", fontWeight: 800,
          padding: "3px 28px", transform: "rotate(35deg)",
          letterSpacing: "0.08em", textTransform: "uppercase",
        }}>NEW</div>
      )}

      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "12px" }}>
        <div style={{
          width: "44px", height: "44px", borderRadius: "12px",
          background: `${tool.accent}18`, border: `1px solid ${tool.accent}33`,
          display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px",
          transform: hov ? "scale(1.1)" : "scale(1)", transition: "transform 0.2s ease",
        }}>{tool.icon}</div>
        <span style={{
          padding: "3px 10px", borderRadius: "999px", fontSize: "10px",
          fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase",
          background: tool.tagBg, color: tool.tagColor,
        }}>{tool.tag}</span>
      </div>

      <div style={{ fontSize: "15px", fontWeight: 700, color: "#0f172a", letterSpacing: "-0.01em", marginBottom: "6px" }}>
        {highlight(tool.title)}
      </div>
      <div style={{ fontSize: "13px", color: "rgba(71,85,105,0.82)", lineHeight: "1.55", flex: 1, marginBottom: "14px" }}>
        {highlight(tool.desc)}
      </div>

      {/* Rotating tip for AI tools */}
      {tool.tips && hov && (
        <div style={{
          marginBottom: "12px", padding: "8px 11px", borderRadius: "9px",
          background: "rgba(212,170,80,0.07)", border: "1px solid rgba(212,170,80,0.18)",
          fontSize: "11px", color: "#9a7209", lineHeight: "1.5", fontStyle: "italic",
          animation: "fadeUp 0.3s ease both",
        }}>
          💡 {tool.tips[tipIdx]}
        </div>
      )}

      <Link to={tool.to} style={{
        display: "inline-flex", alignItems: "center", gap: "6px",
        padding: "9px 16px", borderRadius: "9px",
        background: hov ? `linear-gradient(135deg,${tool.accent},${tool.accent}bb)` : "rgba(15,23,42,0.05)",
        border: `1px solid ${hov ? "transparent" : "rgba(15,23,42,0.10)"}`,
        fontSize: "13px", fontWeight: 600,
        color: hov ? "#fff" : "#0f172a",
        textDecoration: "none", transition: "all 0.2s", alignSelf: "flex-start",
      }}>Open →</Link>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   MAIN PAGE  — unchanged API calls
══════════════════════════════════════════════════════════════════ */
export default function InstructorDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState("");
  const [stats,   setStats]   = useState({ tracks: 0, lessons: 0, quizzes: 0 });
  const [refresh, setRefresh] = useState(0);

  const [search,       setSearch]       = useState("");
  const [activeTag,    setActiveTag]    = useState("All");
  const [activityOpen, setActivityOpen] = useState(true);
  const [tipsOpen,     setTipsOpen]     = useState(true);
  const [tipIdx,       setTipIdx]       = useState(0);

  const clock = useClock();

  // ── Unchanged API calls ──────────────────────────────────────
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const [tracksRes, contentRes] = await Promise.all([
          api.get("/catalog/my-tracks", { params: { page: 1, limit: 30 } }),
          api.get("/me/generated",      { params: { page: 1, limit: 50 } }),
        ]);
        if (!alive) return;
        const items = contentRes.data?.items || [];
        setStats({
          tracks:  Number(tracksRes.data?.pagination?.totalItems || tracksRes.data?.items?.length || 0),
          lessons: items.filter(x => x.contentType === "lesson").length,
          quizzes: items.filter(x => x.contentType === "quiz").length,
        });
      } catch (e) {
        if (!alive) return;
        setError(e?.response?.data?.message || e.message || "Failed to load instructor dashboard");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [refresh]);

  // Rotate quick tips
  useEffect(() => {
    const id = setInterval(() => setTipIdx(i => (i + 1) % QUICK_TIPS.length), 4500);
    return () => clearInterval(id);
  }, []);

  const allTags = ["All", ...Array.from(new Set(TOOLS.map(t => t.tag)))];

  const filtered = TOOLS.filter(t => {
    const q = search.toLowerCase();
    const matchSearch = !q || t.title.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q);
    const matchTag    = activeTag === "All" || t.tag === activeTag;
    return matchSearch && matchTag;
  });

  const total = stats.tracks + stats.lessons + stats.quizzes;

  return (
    <div style={{ fontFamily: "'DM Sans',sans-serif" }}>
      <style>{`
        @keyframes fadeUp  { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        @keyframes spin    { to{transform:rotate(360deg)} }
        @keyframes tipIn   { from{opacity:0;transform:translateX(-6px)} to{opacity:1;transform:translateX(0)} }
        .fa0{animation:fadeUp .4s 0s    ease both}
        .fa1{animation:fadeUp .4s .07s  ease both}
        .fa2{animation:fadeUp .4s .14s  ease both}
        .fa3{animation:fadeUp .4s .21s  ease both}
        .fa4{animation:fadeUp .4s .28s  ease both}
        .fa5{animation:fadeUp .4s .35s  ease both}
        .tag-btn{transition:all .15s;cursor:pointer;border:none}
        .tag-btn:hover{opacity:.8}
        .refresh-btn{transition:all .18s;cursor:pointer}
        .refresh-btn:hover{background:rgba(212,170,80,0.12)!important;border-color:rgba(212,170,80,0.4)!important}
        .section-hd{cursor:pointer;user-select:none;background:none;border:none;padding:0;width:100%}
        .section-hd:hover{opacity:.75}
        input[type=text]:focus{outline:none;border-color:rgba(212,170,80,0.55)!important;box-shadow:0 0 0 3px rgba(212,170,80,0.12)!important}
      `}</style>

      {/* ── HEADER ─────────────────────────────────────────────── */}
      <div className="fa0" style={{ display:"flex", flexWrap:"wrap", gap:"14px", alignItems:"flex-start", justifyContent:"space-between", marginBottom:"1.5rem" }}>
        <div>
          <div style={{ display:"flex", alignItems:"center", gap:"8px", marginBottom:"5px" }}>
            <span style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", color:"rgba(15,23,42,0.35)" }}>Instructor</span>
            <span style={{ color:"rgba(15,23,42,0.2)" }}>·</span>
            <span style={{ fontSize:"10px", color:"rgba(15,23,42,0.35)", fontVariantNumeric:"tabular-nums" }}>
              {clock.toLocaleTimeString([], { hour:"2-digit", minute:"2-digit", second:"2-digit" })}
            </span>
          </div>
          <h1 style={{ fontFamily:"'Playfair Display',serif", fontSize:"clamp(22px,4vw,30px)", fontWeight:700, color:"#0f172a", letterSpacing:"-0.02em", margin:0, lineHeight:1.2 }}>
            Instructor Workspace 🏫
          </h1>
          <p style={{ margin:"6px 0 0", fontSize:"13px", color:"rgba(71,85,105,0.65)", maxWidth:"520px", lineHeight:"1.55" }}>
            Create lessons, build quizzes, manage tracks, and grow your learner base — all in one place.
          </p>
          <div style={{ display:"flex", alignItems:"center", gap:"8px", marginTop:"10px", flexWrap:"wrap" }}>
            <span style={{ display:"inline-flex", alignItems:"center", gap:"5px", padding:"4px 12px", borderRadius:"999px", background:"rgba(139,92,246,0.10)", border:"1px solid rgba(139,92,246,0.22)", fontSize:"12px", fontWeight:700, color:"#7c3aed" }}>
              🏫 Instructor
            </span>
            <span style={{ fontSize:"11px", color:"rgba(15,23,42,0.3)" }}>JWT role-scoped · {TOOLS.length} tools available</span>
          </div>
        </div>

        <button
          className="refresh-btn"
          onClick={() => setRefresh(r => r + 1)}
          disabled={loading}
          style={{
            display:"inline-flex", alignItems:"center", gap:"7px",
            padding:"9px 18px", borderRadius:"10px",
            border:"1px solid rgba(15,23,42,0.12)",
            background:"rgba(255,255,255,0.85)", backdropFilter:"blur(8px)",
            fontSize:"13px", fontWeight:600, color:"#0f172a",
            boxShadow:"0 2px 8px rgba(15,23,42,0.06)",
            opacity: loading ? 0.6 : 1, cursor: loading ? "not-allowed" : "pointer",
          }}
        >
          <span style={{ display:"inline-block", animation: loading ? "spin 1s linear infinite" : "none" }}>↻</span>
          {loading ? "Loading…" : "Refresh"}
        </button>
      </div>

      {/* Gold divider */}
      <div className="fa0" style={{ height:"2px", borderRadius:"2px", background:"linear-gradient(90deg,#d4aa50,rgba(212,170,80,0.25),transparent)", marginBottom:"1.5rem" }} />

      {/* ── ERROR ──────────────────────────────────────────────── */}
      {error && (
        <div className="fa1" style={{ padding:"14px 18px", borderRadius:"12px", background:"rgba(239,68,68,0.06)", border:"1px solid rgba(239,68,68,0.22)", fontSize:"13px", color:"#b91c1c", marginBottom:"1.5rem", display:"flex", alignItems:"center", gap:"10px" }}>
          <span style={{ fontSize:"18px" }}>⚠️</span>
          <div style={{ flex:1 }}>{error}</div>
          <button onClick={() => setRefresh(r => r + 1)} style={{ background:"none", border:"none", cursor:"pointer", fontSize:"13px", fontWeight:600, color:"#b91c1c", padding:0 }}>Retry →</button>
        </div>
      )}

      {/* ── LOADING SKELETON ───────────────────────────────────── */}
      {loading && (
        <div className="fa1" style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))", gap:"14px", marginBottom:"1.5rem" }}>
          {[0,1,2].map(i => (
            <div key={i} style={{ height:"130px", borderRadius:"16px", background:"rgba(15,23,42,0.04)", border:"1px solid rgba(15,23,42,0.07)", position:"relative", overflow:"hidden" }}>
              <div style={{ position:"absolute", inset:0, background:"linear-gradient(90deg,transparent,rgba(255,255,255,0.55),transparent)", animation:"shimmer 1.3s infinite", backgroundSize:"200% 100%" }} />
            </div>
          ))}
        </div>
      )}

      {/* ── STAT CARDS ─────────────────────────────────────────── */}
      {!loading && !error && (
        <>
          <div className="fa1" style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))", gap:"14px", marginBottom:"1.5rem" }}>
            <StatCard icon="📚" label="My Tracks"         value={stats.tracks}  color="#8b5cf6" bg="rgba(139,92,246,0.10)" delay={0}   extra={{ max: Math.max(stats.tracks, 10),  note: stats.tracks > 0 ? "Published" : "None yet" }} />
            <StatCard icon="✏️" label="Generated Lessons" value={stats.lessons} color="#d4aa50" bg="rgba(212,170,80,0.10)" delay={100} extra={{ max: Math.max(stats.lessons, 20), note: stats.lessons > 0 ? "In library" : "Generate one" }} />
            <StatCard icon="🧠" label="Generated Quizzes" value={stats.quizzes} color="#3b82f6" bg="rgba(59,130,246,0.10)" delay={200} extra={{ max: Math.max(stats.quizzes, 20), note: stats.quizzes > 0 ? "In library" : "Generate one" }} />

            {/* Total summary card */}
            <div style={{
              borderRadius:"16px", border:"1px solid rgba(212,170,80,0.25)",
              background:"linear-gradient(135deg,rgba(212,170,80,0.08),rgba(212,170,80,0.03))",
              backdropFilter:"blur(10px)", padding:"20px",
              display:"flex", flexDirection:"column", justifyContent:"space-between",
            }}>
              <div style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.09em", textTransform:"uppercase", color:"#9a7209", marginBottom:"10px" }}>Total Content</div>
              <div style={{ fontSize:"32px", fontWeight:800, color:"#0f172a", letterSpacing:"-0.03em", fontFamily:"'Playfair Display',serif" }}>{total}</div>
              <div style={{ marginTop:"10px" }}>
                {[
                  { label:"Tracks",  v:stats.tracks,  color:"#8b5cf6" },
                  { label:"Lessons", v:stats.lessons, color:"#d4aa50" },
                  { label:"Quizzes", v:stats.quizzes, color:"#3b82f6" },
                ].map(x => (
                  <div key={x.label} style={{ display:"flex", alignItems:"center", gap:"7px", marginBottom:"4px" }}>
                    <div style={{ width:"6px", height:"6px", borderRadius:"50%", background:x.color, flexShrink:0 }} />
                    <div style={{ fontSize:"11px", color:"rgba(71,85,105,0.7)", flex:1 }}>{x.label}</div>
                    <div style={{ fontSize:"11px", fontWeight:700, color:"#0f172a" }}>{x.v}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ── QUICK TIP BANNER ─────────────────────────────── */}
          <div className="fa2" style={{ padding:"14px 18px", borderRadius:"14px", background:"rgba(212,170,80,0.07)", border:"1px solid rgba(212,170,80,0.22)", marginBottom:"1.5rem", display:"flex", alignItems:"flex-start", gap:"12px", position:"relative" }}>
            <button className="section-hd" onClick={() => setTipsOpen(o => !o)} style={{ display:"flex", alignItems:"center", gap:"12px", textAlign:"left" }}>
              <span style={{ fontSize:"20px", flexShrink:0 }}>{QUICK_TIPS[tipIdx].icon}</span>
              {tipsOpen && (
                <div style={{ animation:"tipIn 0.35s ease both" }}>
                  <div style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.09em", textTransform:"uppercase", color:"#9a7209", marginBottom:"3px" }}>Instructor Tip</div>
                  <div style={{ fontSize:"13px", color:"rgba(15,23,42,0.72)", lineHeight:"1.55" }}>{QUICK_TIPS[tipIdx].text}</div>
                </div>
              )}
            </button>
            <div style={{ marginLeft:"auto", display:"flex", gap:"5px", alignItems:"center", flexShrink:0 }}>
              {QUICK_TIPS.map((_, i) => (
                <button key={i} onClick={() => setTipIdx(i)} style={{ width: i === tipIdx ? "18px" : "6px", height:"6px", borderRadius:"99px", background: i === tipIdx ? "#d4aa50" : "rgba(212,170,80,0.3)", border:"none", cursor:"pointer", padding:0, transition:"all 0.3s" }} />
              ))}
            </div>
          </div>

          {/* ── SEARCH + FILTER ──────────────────────────────── */}
          <div className="fa3" style={{ display:"flex", gap:"10px", flexWrap:"wrap", alignItems:"center", marginBottom:"1rem" }}>
            <div style={{ position:"relative", flex:"1 1 180px", minWidth:0 }}>
              <span style={{ position:"absolute", left:"12px", top:"50%", transform:"translateY(-50%)", fontSize:"13px", pointerEvents:"none" }}>🔎</span>
              <input type="text" placeholder="Search tools…" value={search} onChange={e => setSearch(e.target.value)}
                style={{ width:"100%", padding:"9px 32px 9px 34px", borderRadius:"10px", border:"1px solid rgba(15,23,42,0.12)", background:"rgba(255,255,255,0.85)", backdropFilter:"blur(8px)", fontSize:"13px", color:"#0f172a", fontFamily:"'DM Sans',sans-serif", boxSizing:"border-box", transition:"border-color 0.2s, box-shadow 0.2s" }}
              />
              {search && <button onClick={() => setSearch("")} style={{ position:"absolute", right:"10px", top:"50%", transform:"translateY(-50%)", background:"none", border:"none", cursor:"pointer", fontSize:"13px", color:"rgba(15,23,42,0.35)", padding:0 }}>✕</button>}
            </div>
            <div style={{ display:"flex", gap:"5px", flexWrap:"wrap" }}>
              {allTags.map(tag => (
                <button key={tag} className="tag-btn" onClick={() => setActiveTag(tag)} style={{
                  padding:"6px 12px", borderRadius:"999px", fontSize:"11px", fontWeight:700,
                  letterSpacing:"0.05em", textTransform:"uppercase", cursor:"pointer",
                  background: activeTag === tag ? "linear-gradient(135deg,#d4aa50,#b8902a)" : "rgba(15,23,42,0.06)",
                  color: activeTag === tag ? "#1a1408" : "rgba(71,85,105,0.7)",
                  boxShadow: activeTag === tag ? "0 2px 8px rgba(184,134,11,0.22)" : "none",
                }}>{tag}</button>
              ))}
            </div>
            <div style={{ fontSize:"11px", color:"rgba(15,23,42,0.3)", flexShrink:0 }}>
              {filtered.length} of {TOOLS.length} tools
            </div>
          </div>

          {/* ── TOOL CARDS ──────────────────────────────────── */}
          {filtered.length === 0 ? (
            <div className="fa4" style={{ textAlign:"center", padding:"3rem 1rem", color:"rgba(71,85,105,0.5)", fontSize:"14px" }}>
              No tools match.{" "}<button onClick={() => { setSearch(""); setActiveTag("All"); }} style={{ background:"none", border:"none", color:"#9a7209", fontWeight:600, cursor:"pointer", fontFamily:"inherit", fontSize:"inherit" }}>Clear filters</button>
            </div>
          ) : (
            <div className="fa3" style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(260px,1fr))", gap:"14px", marginBottom:"2rem" }}>
              {filtered.map(tool => <ToolCard key={tool.to} tool={tool} searchQuery={search} />)}
            </div>
          )}

          {/* ── BOTTOM ROW ──────────────────────────────────── */}
          <div className="fa4" style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(270px,1fr))", gap:"14px", marginBottom:"1.5rem" }}>

            {/* Activity feed */}
            <div style={{ padding:"20px", borderRadius:"16px", background:"rgba(255,255,255,0.78)", border:"1px solid rgba(15,23,42,0.08)", backdropFilter:"blur(10px)", boxShadow:"0 2px 12px rgba(15,23,42,0.05)" }}>
              <button className="section-hd" onClick={() => setActivityOpen(o => !o)} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom: activityOpen ? "14px" : 0 }}>
                <span style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.09em", textTransform:"uppercase", color:"rgba(15,23,42,0.35)" }}>Recent Activity</span>
                <span style={{ fontSize:"11px", color:"rgba(15,23,42,0.3)" }}>{activityOpen ? "▲" : "▼"}</span>
              </button>
              {activityOpen && ACTIVITY.map((a, i) => (
                <div key={i} style={{ display:"flex", gap:"10px", alignItems:"flex-start", padding:"9px 0", borderBottom: i < ACTIVITY.length - 1 ? "1px solid rgba(15,23,42,0.05)" : "none" }}>
                  <div style={{ width:"30px", height:"30px", borderRadius:"8px", background:`${a.color}18`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:"14px", flexShrink:0 }}>{a.icon}</div>
                  <div>
                    <div style={{ fontSize:"12px", color:"#0f172a", fontWeight:500, lineHeight:"1.4" }}>{a.text}</div>
                    <div style={{ fontSize:"11px", color:"rgba(71,85,105,0.45)", marginTop:"2px" }}>{a.time}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Content breakdown bar */}
            <div style={{ padding:"20px", borderRadius:"16px", background:"rgba(255,255,255,0.78)", border:"1px solid rgba(15,23,42,0.08)", backdropFilter:"blur(10px)", boxShadow:"0 2px 12px rgba(15,23,42,0.05)" }}>
              <div style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.09em", textTransform:"uppercase", color:"rgba(15,23,42,0.35)", marginBottom:"14px" }}>Content Breakdown</div>
              {total === 0 ? (
                <div style={{ fontSize:"13px", color:"rgba(71,85,105,0.5)", textAlign:"center", padding:"24px 0" }}>No content yet — start generating!</div>
              ) : (
                <>
                  {/* Stacked bar */}
                  <div style={{ display:"flex", height:"10px", borderRadius:"99px", overflow:"hidden", marginBottom:"16px", gap:"2px" }}>
                    {[
                      { v:stats.tracks,  color:"#8b5cf6" },
                      { v:stats.lessons, color:"#d4aa50" },
                      { v:stats.quizzes, color:"#3b82f6" },
                    ].filter(x => x.v > 0).map((x, i) => (
                      <div key={i} style={{ flex:x.v, background:x.color, borderRadius:"99px", transition:"flex 1s ease" }} />
                    ))}
                  </div>
                  {[
                    { label:"Tracks",  value:stats.tracks,  color:"#8b5cf6", pct: total ? Math.round(stats.tracks/total*100) : 0 },
                    { label:"Lessons", value:stats.lessons, color:"#d4aa50", pct: total ? Math.round(stats.lessons/total*100) : 0 },
                    { label:"Quizzes", value:stats.quizzes, color:"#3b82f6", pct: total ? Math.round(stats.quizzes/total*100) : 0 },
                  ].map(x => (
                    <div key={x.label} style={{ marginBottom:"10px" }}>
                      <div style={{ display:"flex", justifyContent:"space-between", marginBottom:"4px" }}>
                        <span style={{ fontSize:"12px", fontWeight:600, color:"rgba(71,85,105,0.75)" }}>{x.label}</span>
                        <span style={{ fontSize:"12px", fontWeight:700, color:x.color }}>{x.value} <span style={{ fontWeight:400, color:"rgba(71,85,105,0.5)" }}>({x.pct}%)</span></span>
                      </div>
                      <div style={{ height:"5px", borderRadius:"99px", background:"rgba(15,23,42,0.06)", overflow:"hidden" }}>
                        <div style={{ height:"100%", width:`${x.pct}%`, borderRadius:"99px", background:x.color, transition:"width 1s ease" }} />
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </>
      )}

      {/* ── FOOTER ─────────────────────────────────────────────── */}
      <div className="fa5" style={{ padding:"13px 18px", borderRadius:"12px", background:"rgba(15,23,42,0.03)", border:"1px solid rgba(15,23,42,0.06)", fontSize:"12px", color:"rgba(71,85,105,0.6)", lineHeight:"1.6" }}>
        🔒 <strong style={{ color:"#475569" }}>Instructor access only.</strong> Stats loaded from{" "}
        <code style={{ fontSize:"11px", background:"rgba(15,23,42,0.06)", padding:"1px 5px", borderRadius:"4px" }}>/catalog/my-tracks</code> and{" "}
        <code style={{ fontSize:"11px", background:"rgba(15,23,42,0.06)", padding:"1px 5px", borderRadius:"4px" }}>/me/generated</code>. All routes are JWT role-scoped.
      </div>
    </div>
  );
}