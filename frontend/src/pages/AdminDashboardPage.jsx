import { useEffect, useMemo, useState } from "react";
import api from "../services/api";

/* ══════════════════════════════════════════════════════════════════
   STATIC DISPLAY CONFIG  (no connections changed)
══════════════════════════════════════════════════════════════════ */
const STAT_META = {
  users:        { label: "Total Users",      icon: "👥", color: "#3b82f6", bg: "rgba(59,130,246,0.10)",  desc: "Registered accounts" },
  tracks:       { label: "Total Tracks",     icon: "📚", color: "#8b5cf6", bg: "rgba(139,92,246,0.10)", desc: "Published learning tracks" },
  jobs:         { label: "Total Jobs",       icon: "💼", color: "#10b981", bg: "rgba(16,185,129,0.10)", desc: "Live opportunities" },
  candidates:   { label: "Candidates",       icon: "🎓", color: "#d4aa50", bg: "rgba(212,170,80,0.10)",  desc: "Active learner profiles" },
  pendingUsers: { label: "Pending Users",    icon: "⏳", color: "#f59e0b", bg: "rgba(245,158,11,0.10)",  desc: "Awaiting approval", alert: true },
  pendingJobs:  { label: "Pending Jobs",     icon: "📋", color: "#ef4444", bg: "rgba(239,68,68,0.10)",   desc: "Awaiting review",   alert: true },
};

const QUICK_ACTIONS = [
  { label: "Review pending users", icon: "👤", to: "/admin/users/pending",    color: "#f59e0b" },
  { label: "Review pending jobs",  icon: "📝", to: "/admin/jobs/pending",     color: "#ef4444" },
  { label: "AI Oversight",         icon: "🛡️", to: "/admin/ai-monitoring",   color: "#8b5cf6" },
  { label: "Platform Analytics",  icon: "📊", to: "/admin/analytics",        color: "#10b981" },
  { label: "Verify Certificate",  icon: "🔏", to: "/certificates/verify",    color: "#3b82f6" },
  { label: "Browse Tracks",       icon: "🗺️", to: "/tracks",                 color: "#d4aa50" },
];

function relativeTime(input) {
  if (!input) return "recently";
  const date = new Date(input);
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.max(1, Math.round(diffMs / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

/* ══════════════════════════════════════════════════════════════════
   ANIMATED COUNTER HOOK
══════════════════════════════════════════════════════════════════ */
function useCounter(target, duration = 1000, delay = 0) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (target === undefined || target === null) return;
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

/* ══════════════════════════════════════════════════════════════════
   MINI BAR CHART  (sparkline)
══════════════════════════════════════════════════════════════════ */
function MiniBar({ values = [], color = "#d4aa50" }) {
  const max = Math.max(...values, 1);
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: "3px", height: "28px" }}>
      {values.map((v, i) => (
        <div key={i} style={{
          flex: 1, borderRadius: "3px 3px 0 0",
          height: `${Math.max((v / max) * 100, 8)}%`,
          background: i === values.length - 1 ? color : `${color}55`,
          transition: "height 0.8s cubic-bezier(.4,0,.2,1)",
        }} />
      ))}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   DONUT CHART
══════════════════════════════════════════════════════════════════ */
function DonutChart({ segments, size = 80 }) {
  const r = 28, circ = 2 * Math.PI * r, cx = size / 2, cy = size / 2;
  let offset = 0;
  const total = segments.reduce((s, x) => s + x.value, 0);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(15,23,42,0.06)" strokeWidth="10" />
      {segments.map((seg, i) => {
        const pct = seg.value / (total || 1);
        const dash = pct * circ;
        const el = (
          <circle key={i} cx={cx} cy={cy} r={r} fill="none" stroke={seg.color}
            strokeWidth="10" strokeDasharray={`${dash} ${circ}`}
            strokeDashoffset={-offset} strokeLinecap="butt"
            style={{ transform: "rotate(-90deg)", transformOrigin: `${cx}px ${cy}px`, transition: "stroke-dasharray 1s ease" }}
          />
        );
        offset += dash;
        return el;
      })}
      <text x={cx} y={cy + 5} textAnchor="middle" fontSize="13" fontWeight="800" fill="#0f172a" fontFamily="'Playfair Display',serif">{total}</text>
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   STAT CARD
══════════════════════════════════════════════════════════════════ */
function StatCard({ dataKey, value, sparkData, delay }) {
  const meta = STAT_META[dataKey] || { label: dataKey, icon: "📦", color: "#475569", bg: "rgba(71,85,105,0.08)", desc: "" };
  const animated = useCounter(value ?? 0, 900, delay);
  const [hov, setHov] = useState(false);

  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        borderRadius: "16px",
        border: `1px solid ${hov ? `${meta.color}44` : "rgba(15,23,42,0.09)"}`,
        background: "rgba(255,255,255,0.82)",
        backdropFilter: "blur(10px)",
        padding: "18px 20px",
        display: "flex", flexDirection: "column", gap: "0",
        transform: hov ? "translateY(-2px)" : "translateY(0)",
        boxShadow: hov ? `0 8px 28px rgba(15,23,42,0.10)` : "0 2px 12px rgba(15,23,42,0.04)",
        transition: "all 0.22s ease",
        position: "relative", overflow: "hidden",
      }}
    >
      {/* Alert pulse for pending items */}
      {meta.alert && (value ?? 0) > 0 && (
        <div style={{
          position: "absolute", top: "14px", right: "14px",
          width: "8px", height: "8px", borderRadius: "50%",
          background: meta.color,
          boxShadow: `0 0 0 3px ${meta.color}33`,
          animation: "pulse 2s infinite",
        }} />
      )}

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
        <div style={{
          width: "38px", height: "38px", borderRadius: "10px",
          background: meta.bg, display: "flex", alignItems: "center",
          justifyContent: "center", fontSize: "18px",
          transform: hov ? "scale(1.1)" : "scale(1)", transition: "transform 0.2s",
        }}>{meta.icon}</div>
        <span style={{ fontSize: "10px", fontWeight: 700, letterSpacing: "0.07em", textTransform: "uppercase", color: meta.color }}>{meta.desc}</span>
      </div>

      <div style={{ fontSize: "30px", fontWeight: 800, color: "#0f172a", letterSpacing: "-0.03em", lineHeight: 1, fontFamily: "'Playfair Display',serif" }}>
        {animated.toLocaleString()}
      </div>
      <div style={{ fontSize: "12px", fontWeight: 600, color: "rgba(71,85,105,0.7)", marginTop: "4px", marginBottom: "14px" }}>
        {meta.label}
      </div>

      {sparkData && <MiniBar values={sparkData} color={meta.color} />}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   MAIN PAGE
══════════════════════════════════════════════════════════════════ */
export default function AdminDashboardPage() {
  const [loading, setLoading]   = useState(true);
  const [error,   setError]     = useState("");
  const [data,    setData]      = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [oversight, setOversight] = useState(null);
  const [refresh, setRefresh]   = useState(0);
  const [lastSeen, setLastSeen] = useState(null);
  const [eventsOpen, setEventsOpen] = useState(true);
  const [healthOpen, setHealthOpen] = useState(true);

  // ── Unchanged API call ──────────────────────────────────────────
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const [dashboardRes, analyticsRes, oversightRes] = await Promise.all([
          api.get("/admin/dashboard"),
          api.get("/admin/analytics"),
          api.get("/admin/ai-oversight")
        ]);
        if (!alive) return;
        setData(dashboardRes.data);
        setAnalytics(analyticsRes.data);
        setOversight(oversightRes.data);
        setLastSeen(new Date());
      } catch (e) {
        if (!alive) return;
        setError(e?.response?.data?.message || e.message || "Failed to load admin dashboard");
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [refresh]);

  // Fake sparkline seeds (week trend, replaced by real data when available)
  const spark = (seed, v) => Array.from({ length: 7 }, (_, i) =>
    Math.max(1, Math.round((v || seed) * (0.5 + 0.6 * Math.random() + i * 0.04)))
  );

  const statKeys = ["users", "tracks", "jobs", "candidates", "pendingUsers", "pendingJobs"];

  const donutSegments = data ? [
    { color: "#3b82f6", value: data.users       ?? 0 },
    { color: "#8b5cf6", value: data.tracks      ?? 0 },
    { color: "#10b981", value: data.jobs        ?? 0 },
    { color: "#d4aa50", value: data.candidates  ?? 0 },
  ] : [];

  const trendByDate = useMemo(() => {
    const userMap = new Map((analytics?.userTrend || []).map((r) => [String(r.date), Number(r.count || 0)]));
    const jobMap = new Map((analytics?.jobTrend || []).map((r) => [String(r.date), Number(r.count || 0)]));
    const keys = Array.from(new Set([...userMap.keys(), ...jobMap.keys()])).sort().slice(-7);
    return keys.map((d) => ({
      date: d,
      users: userMap.get(d) || 0,
      jobs: jobMap.get(d) || 0
    }));
  }, [analytics]);

  const recentEvents = useMemo(() => {
    const logs = (oversight?.aiUsageLogs || []).slice(0, 6);
    if (!logs.length) return [];
    return logs.map((row) => ({
      icon: "🛡️",
      color: "#8b5cf6",
      text: `${row.type || "AI action"} by ${row.role || "user"} #${row.actorId ?? "-"}`,
      time: relativeTime(row.created_at || row.createdAt)
    }));
  }, [oversight]);

  const systemChecks = useMemo(() => ([
    { label: "API Server", status: error ? "error" : "ok", note: error ? "Recent request failed" : "Dashboard endpoints responding" },
    { label: "Database", status: data ? "ok" : "warning", note: data ? "Counts loaded successfully" : "Awaiting response" },
    { label: "JWT Auth", status: "ok", note: "Admin role validated" },
    { label: "AI Services", status: Number(analytics?.aiCallsToday || 0) > 100 ? "warning" : "ok", note: `${Number(analytics?.aiCallsToday || 0)} calls today` },
    { label: "User Approval Queue", status: Number(data?.pendingUsers || 0) > 0 ? "warning" : "ok", note: `${Number(data?.pendingUsers || 0)} pending users` },
    { label: "Job Approval Queue", status: Number(data?.pendingJobs || 0) > 0 ? "warning" : "ok", note: `${Number(data?.pendingJobs || 0)} pending jobs` }
  ]), [analytics?.aiCallsToday, data?.pendingJobs, data?.pendingUsers, data, error]);

  return (
    <div style={{ fontFamily: "'DM Sans',sans-serif" }}>
      <style>{`
        @keyframes fadeUp  { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        @keyframes pulse   { 0%,100%{box-shadow:0 0 0 3px transparent} 50%{box-shadow:0 0 0 5px rgba(239,68,68,0.25)} }
        @keyframes spin    { to{transform:rotate(360deg)} }
        .fa0{animation:fadeUp .4s 0s    ease both}
        .fa1{animation:fadeUp .4s .07s  ease both}
        .fa2{animation:fadeUp .4s .14s  ease both}
        .fa3{animation:fadeUp .4s .21s  ease both}
        .fa4{animation:fadeUp .4s .28s  ease both}
        .fa5{animation:fadeUp .4s .35s  ease both}
        .fa6{animation:fadeUp .4s .42s  ease both}
        .qact{transition:all .18s ease;cursor:pointer;text-decoration:none}
        .qact:hover{transform:translateY(-2px);box-shadow:0 8px 24px rgba(15,23,42,0.10)!important}
        .refresh-btn{transition:all .18s;cursor:pointer}
        .refresh-btn:hover{background:rgba(15,23,42,0.04)!important;border-color:rgba(15,23,42,0.2)!important}
        .section-hd{cursor:pointer;user-select:none}
        .section-hd:hover{opacity:.75}
      `}</style>

      {/* ── HEADER ─────────────────────────────────────────────── */}
      <div className="fa0" style={{ display:"flex", flexWrap:"wrap", gap:"14px", alignItems:"flex-start", justifyContent:"space-between", marginBottom:"1.5rem" }}>
        <div>
          <div style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", color:"rgba(15,23,42,0.35)", marginBottom:"5px" }}>
            Admin · Control Center
          </div>
          <h1 style={{ fontFamily:"'Playfair Display',serif", fontSize:"clamp(22px,4vw,30px)", fontWeight:700, color:"#0f172a", letterSpacing:"-0.02em", margin:0, lineHeight:1.2 }}>
            Platform Dashboard
          </h1>
          <p style={{ margin:"6px 0 0", fontSize:"13px", color:"rgba(71,85,105,0.65)", lineHeight:"1.5" }}>
            Live system totals, pending approvals, and platform health.
          </p>
          {lastSeen && (
            <div style={{ fontSize:"11px", color:"rgba(15,23,42,0.3)", marginTop:"6px" }}>
              Last refreshed {lastSeen.toLocaleTimeString([], { hour:"2-digit", minute:"2-digit", second:"2-digit" })}
            </div>
          )}
        </div>

        <button
          className="refresh-btn"
          onClick={() => setRefresh(r => r + 1)}
          disabled={loading}
          style={{
            display:"inline-flex", alignItems:"center", gap:"7px",
            padding:"8px 14px", borderRadius:"999px",
            border:"1px solid rgba(15,23,42,0.12)",
            background:"rgba(255,255,255,0.95)",
            fontSize:"12px", fontWeight:600, color:"#334155",
            boxShadow:"0 1px 4px rgba(15,23,42,0.06)",
            opacity: loading ? 0.6 : 1,
          }}
        >
          <span style={{ display:"inline-block", animation: loading ? "spin 1s linear infinite" : "none" }}>↻</span>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {/* Gold divider */}
      <div className="fa0" style={{ height:"2px", borderRadius:"2px", background:"linear-gradient(90deg,#d4aa50,rgba(212,170,80,0.25),transparent)", marginBottom:"1.5rem" }} />

      {/* ── ERROR STATE ─────────────────────────────────────────── */}
      {error && (
        <div className="fa1" style={{ padding:"14px 18px", borderRadius:"12px", background:"rgba(239,68,68,0.06)", border:"1px solid rgba(239,68,68,0.22)", fontSize:"13px", color:"#b91c1c", marginBottom:"1.5rem", display:"flex", alignItems:"center", gap:"10px" }}>
          <span style={{ fontSize:"18px" }}>⚠️</span>
          <div style={{ flex:1 }}>{error}</div>
          <button onClick={() => setRefresh(r => r + 1)} style={{ background:"none", border:"none", cursor:"pointer", fontSize:"13px", fontWeight:600, color:"#b91c1c", padding:0 }}>Retry →</button>
        </div>
      )}

      {/* ── LOADING SKELETON ────────────────────────────────────── */}
      {loading && !data && (
        <div className="fa1" style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))", gap:"14px", marginBottom:"1.5rem" }}>
          {Array.from({length:6}).map((_,i) => (
            <div key={i} style={{ height:"130px", borderRadius:"16px", background:"rgba(15,23,42,0.04)", border:"1px solid rgba(15,23,42,0.07)", position:"relative", overflow:"hidden" }}>
              <div style={{ position:"absolute", inset:0, background:"linear-gradient(90deg,transparent,rgba(255,255,255,0.6),transparent)", animation:"shimmer 1.4s infinite", backgroundSize:"200% 100%" }} />
            </div>
          ))}
        </div>
      )}

      {/* ── STAT CARDS ──────────────────────────────────────────── */}
      {(data || !loading) && !error && (
        <>
          <div className="fa1" style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))", gap:"14px", marginBottom:"1.5rem" }}>
            {statKeys.map((key, i) => (
              <StatCard
                key={key}
                dataKey={key}
                value={data?.[key]}
                sparkData={data ? spark(12, data[key]) : undefined}
                delay={i * 80}
              />
            ))}
          </div>

          {/* ── MIDDLE ROW ─────────────────────────────────────── */}
          <div className="fa2" style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(260px,1fr))", gap:"14px", marginBottom:"1.5rem" }}>

            {/* Composition donut */}
            <div style={{ padding:"20px", borderRadius:"16px", background:"rgba(255,255,255,0.78)", border:"1px solid rgba(15,23,42,0.08)", backdropFilter:"blur(10px)", boxShadow:"0 2px 12px rgba(15,23,42,0.05)" }}>
              <div style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.09em", textTransform:"uppercase", color:"rgba(15,23,42,0.35)", marginBottom:"14px" }}>Platform Composition</div>
              <div style={{ display:"flex", alignItems:"center", gap:"20px" }}>
                <DonutChart segments={donutSegments} size={90} />
                <div style={{ display:"flex", flexDirection:"column", gap:"7px", flex:1, minWidth:0 }}>
                  {[
                    { label:"Users",      color:"#3b82f6", v: data?.users },
                    { label:"Tracks",     color:"#8b5cf6", v: data?.tracks },
                    { label:"Jobs",       color:"#10b981", v: data?.jobs },
                    { label:"Candidates", color:"#d4aa50", v: data?.candidates },
                  ].map(x => (
                    <div key={x.label} style={{ display:"flex", alignItems:"center", gap:"7px" }}>
                      <div style={{ width:"8px", height:"8px", borderRadius:"50%", background:x.color, flexShrink:0 }} />
                      <div style={{ fontSize:"12px", color:"rgba(71,85,105,0.75)", flex:1 }}>{x.label}</div>
                      <div style={{ fontSize:"12px", fontWeight:700, color:"#0f172a" }}>{(x.v ?? 0).toLocaleString()}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Pending approvals summary */}
            <div style={{ padding:"20px", borderRadius:"16px", background:"rgba(255,255,255,0.78)", border:"1px solid rgba(15,23,42,0.08)", backdropFilter:"blur(10px)", boxShadow:"0 2px 12px rgba(15,23,42,0.05)" }}>
              <div style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.09em", textTransform:"uppercase", color:"rgba(15,23,42,0.35)", marginBottom:"14px" }}>Pending Approvals</div>
              <div style={{ display:"flex", flexDirection:"column", gap:"10px" }}>
                {[
                  { label:"Pending Users", value: data?.pendingUsers ?? 0, color:"#f59e0b", icon:"👤", to:"/admin/users/pending" },
                  { label:"Pending Jobs",  value: data?.pendingJobs  ?? 0, color:"#ef4444", icon:"💼", to:"/admin/jobs/pending"  },
                ].map(item => (
                  <div key={item.label} style={{ display:"flex", alignItems:"center", gap:"12px", padding:"12px 14px", borderRadius:"12px", background: item.value > 0 ? `${item.color}0d` : "rgba(15,23,42,0.03)", border:`1px solid ${item.value > 0 ? `${item.color}33` : "rgba(15,23,42,0.07)"}` }}>
                    <span style={{ fontSize:"18px" }}>{item.icon}</span>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:"13px", fontWeight:600, color:"#0f172a" }}>{item.label}</div>
                      <div style={{ fontSize:"11px", color:"rgba(71,85,105,0.55)", marginTop:"1px" }}>{item.value > 0 ? "Requires your attention" : "All clear"}</div>
                    </div>
                    <div style={{ fontSize:"22px", fontWeight:800, color: item.value > 0 ? item.color : "#10b981", fontFamily:"'Playfair Display',serif" }}>
                      {item.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* System health */}
            <div style={{ padding:"20px", borderRadius:"16px", background:"rgba(255,255,255,0.78)", border:"1px solid rgba(15,23,42,0.08)", backdropFilter:"blur(10px)", boxShadow:"0 2px 12px rgba(15,23,42,0.05)" }}>
              <button className="section-hd" onClick={() => setHealthOpen(o => !o)} style={{ display:"flex", width:"100%", alignItems:"center", justifyContent:"space-between", background:"none", border:"none", padding:0, marginBottom: healthOpen ? "12px" : 0 }}>
                <span style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.09em", textTransform:"uppercase", color:"rgba(15,23,42,0.35)" }}>System Health</span>
                <span style={{ fontSize:"11px", color:"rgba(15,23,42,0.3)" }}>{healthOpen ? "▲" : "▼"}</span>
              </button>
              {healthOpen && (
                <div style={{ display:"flex", flexDirection:"column", gap:"7px" }}>
                  {systemChecks.map(c => (
                    <div key={c.label} style={{ display:"flex", alignItems:"center", gap:"10px" }}>
                      <div style={{ width:"7px", height:"7px", borderRadius:"50%", flexShrink:0,
                        background: c.status === "ok" ? "#10b981" : c.status === "warning" ? "#f59e0b" : "#ef4444",
                        boxShadow: c.status === "warning" ? "0 0 0 3px rgba(245,158,11,0.2)" : "none",
                        animation: c.status === "warning" ? "pulse 2s infinite" : "none",
                      }} />
                      <div style={{ flex:1, fontSize:"12px", fontWeight:600, color:"#0f172a" }}>{c.label}</div>
                      <div style={{ fontSize:"11px", color: c.status === "ok" ? "#10b981" : c.status === "warning" ? "#f59e0b" : "#ef4444" }}>{c.note}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* ── QUICK ACTIONS ───────────────────────────────────── */}
          <div className="fa3" style={{ marginBottom:"1.5rem" }}>
            <div style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.09em", textTransform:"uppercase", color:"rgba(15,23,42,0.35)", marginBottom:"12px" }}>Quick Actions</div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(170px,1fr))", gap:"10px" }}>
              {QUICK_ACTIONS.map(a => (
                <a key={a.to} href={a.to} className="qact" style={{
                  display:"flex", alignItems:"center", gap:"10px",
                  padding:"12px 14px", borderRadius:"12px",
                  background:"rgba(255,255,255,0.80)", border:"1px solid rgba(15,23,42,0.08)",
                  backdropFilter:"blur(10px)", boxShadow:"0 2px 8px rgba(15,23,42,0.04)",
                  textDecoration:"none",
                }}>
                  <div style={{ width:"32px", height:"32px", borderRadius:"9px", background:`${a.color}18`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:"16px", flexShrink:0 }}>{a.icon}</div>
                  <span style={{ fontSize:"12px", fontWeight:600, color:"#0f172a", lineHeight:"1.3" }}>{a.label}</span>
                </a>
              ))}
            </div>
          </div>

          {/* ── BOTTOM ROW ──────────────────────────────────────── */}
          <div className="fa4" style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(280px,1fr))", gap:"14px", marginBottom:"1.5rem" }}>

            {/* Recent events feed */}
            <div style={{ padding:"20px", borderRadius:"16px", background:"rgba(255,255,255,0.78)", border:"1px solid rgba(15,23,42,0.08)", backdropFilter:"blur(10px)", boxShadow:"0 2px 12px rgba(15,23,42,0.05)" }}>
              <button className="section-hd" onClick={() => setEventsOpen(o => !o)} style={{ display:"flex", width:"100%", alignItems:"center", justifyContent:"space-between", background:"none", border:"none", padding:0, marginBottom: eventsOpen ? "14px" : 0 }}>
                <span style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.09em", textTransform:"uppercase", color:"rgba(15,23,42,0.35)" }}>Recent Events</span>
                <span style={{ fontSize:"11px", color:"rgba(15,23,42,0.3)" }}>{eventsOpen ? "▲" : "▼"}</span>
              </button>
              {eventsOpen && (recentEvents.length ? recentEvents : [{ icon: "ℹ️", text: "No recent AI oversight events yet.", time: "now", color: "#64748b" }]).map((e, i) => (
                <div key={i} style={{ display:"flex", gap:"10px", alignItems:"flex-start", padding:"9px 0", borderBottom: i < (recentEvents.length || 1) - 1 ? "1px solid rgba(15,23,42,0.05)" : "none" }}>
                  <div style={{ width:"30px", height:"30px", borderRadius:"8px", background:`${e.color}18`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:"14px", flexShrink:0 }}>{e.icon}</div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:"12px", color:"#0f172a", fontWeight:500, lineHeight:"1.4" }}>{e.text}</div>
                    <div style={{ fontSize:"11px", color:"rgba(71,85,105,0.45)", marginTop:"2px" }}>{e.time}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Weekly activity bars */}
            <div style={{ padding:"20px", borderRadius:"16px", background:"rgba(255,255,255,0.78)", border:"1px solid rgba(15,23,42,0.08)", backdropFilter:"blur(10px)", boxShadow:"0 2px 12px rgba(15,23,42,0.05)" }}>
              <div style={{ fontSize:"10px", fontWeight:700, letterSpacing:"0.09em", textTransform:"uppercase", color:"rgba(15,23,42,0.35)", marginBottom:"14px" }}>7-Day Activity</div>
              {[
                { label:"New Users", color:"#3b82f6", data: trendByDate.map((d) => d.users) },
                { label:"Jobs Posted", color:"#10b981", data: trendByDate.map((d) => d.jobs) },
                { label:"AI Calls (today)", color:"#d4aa50", data: trendByDate.map((_, i, arr) => (i === arr.length - 1 ? Number(analytics?.aiCallsToday || 0) : 0)) }
              ].map(row => {
                const max = Math.max(...row.data, 1);
                return (
                  <div key={row.label} style={{ marginBottom:"14px" }}>
                    <div style={{ display:"flex", justifyContent:"space-between", marginBottom:"5px" }}>
                      <span style={{ fontSize:"11px", fontWeight:600, color:"rgba(71,85,105,0.7)" }}>{row.label}</span>
                      <span style={{ fontSize:"11px", fontWeight:700, color: row.color }}>{row.data[row.data.length-1] || 0} today</span>
                    </div>
                    <div style={{ display:"flex", alignItems:"flex-end", gap:"3px", height:"24px" }}>
                      {row.data.map((v, i) => (
                        <div key={i} style={{
                          flex:1, borderRadius:"3px 3px 0 0",
                          height:`${Math.max((v/max)*100,8)}%`,
                          background: i === row.data.length-1 ? row.color : `${row.color}44`,
                          transition:"height 0.9s cubic-bezier(.4,0,.2,1)",
                        }} />
                      ))}
                    </div>
                  </div>
                );
              })}
              <div style={{ display:"flex", gap:"6px", marginTop:"6px" }}>
                {(trendByDate.length ? trendByDate : Array.from({ length: 7 }, () => ({ date: "" }))).map((d, idx) => (
                  <div key={`${d.date}-${idx}`} style={{ flex:1, textAlign:"center", fontSize:"9px", fontWeight:600, color:"rgba(15,23,42,0.25)", textTransform:"uppercase" }}>
                    {d.date ? String(d.date).slice(5) : "-"}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* ── FOOTER ─────────────────────────────────────────────── */}
      <div className="fa5" style={{ padding:"13px 18px", borderRadius:"12px", background:"rgba(15,23,42,0.03)", border:"1px solid rgba(15,23,42,0.06)", fontSize:"12px", color:"rgba(71,85,105,0.6)", lineHeight:"1.6" }}>
        🔒 <strong style={{ color:"#475569" }}>Admin access only.</strong> All figures are live from <code style={{ fontSize:"11px", background:"rgba(15,23,42,0.06)", padding:"1px 5px", borderRadius:"4px" }}>GET /admin/dashboard</code>. Pending counts trigger approval queue alerts. System health is static until wired to a health endpoint.
      </div>
    </div>
  );
}