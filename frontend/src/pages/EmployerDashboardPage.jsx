import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import EmployerPageFrame from "../components/employer/EmployerPageFrame";

export default function EmployerDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [stats, setStats] = useState({ jobs: 0, views: 0, applied: 0, aiPosts: 0, manualPosts: 0 });
  const [items, setItems] = useState([]);
  const [refresh, setRefresh] = useState(0);
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState("All");
  const [activityOpen, setActivityOpen] = useState(true);

  const TOOLS = [
    { title: "AI Job Post", desc: "Generate and publish a role using AI in seconds.", to: "/employer/ai-post", icon: "🤖", tag: "Posting", accent: "#3b82f6" },
    { title: "Manual Job Post", desc: "Create detailed posts manually with full control.", to: "/employer/manual-post", icon: "📝", tag: "Posting", accent: "#0ea5e9" },
    { title: "Candidates", desc: "Review applicants, run AI match, and update status.", to: "/employer/candidates", icon: "🧑‍💼", tag: "Hiring", accent: "#8b5cf6" },
    { title: "Job History", desc: "Track views and applications across all roles.", to: "/employer/job-history", icon: "📊", tag: "Analytics", accent: "#10b981" },
    { title: "Employer Profile", desc: "Update company profile and hiring preferences.", to: "/employer/profile", icon: "🏢", tag: "Profile", accent: "#f59e0b" },
    { title: "Q&A and Messages", desc: "Contact admin for support tickets and direct messages.", to: "/employer/support", icon: "💬", tag: "Support", accent: "#6366f1" }
  ];

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const { data } = await api.get("/catalog/my-opportunities", { params: { page: 1, limit: 100 } });
        if (!alive) return;
        const items = data?.items || [];
        setItems(items);
        setStats({
          jobs: items.length,
          views: items.reduce((s, x) => s + Number(x.viewCount || 0), 0),
          applied: items.reduce((s, x) => s + Number(x.appliedCount || 0), 0),
          aiPosts: items.filter((x) => x.postMode === "ai").length,
          manualPosts: items.filter((x) => x.postMode !== "ai").length
        });
      } catch (e) {
        if (!alive) return;
        setError(e?.response?.data?.message || e.message || "Failed to load employer dashboard");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [refresh]);

  const allTags = ["All", ...Array.from(new Set(TOOLS.map((t) => t.tag)))];
  const filteredTools = TOOLS.filter((t) => {
    const q = search.trim().toLowerCase();
    const okSearch = !q || t.title.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q);
    const okTag = activeTag === "All" || t.tag === activeTag;
    return okSearch && okTag;
  });
  const recentActivity = useMemo(
    () =>
      items.slice(0, 5).map((job, idx) => ({
        icon: job.postMode === "ai" ? "🤖" : "📝",
        text: `${job.title} · ${Number(job.appliedCount || 0)} applicants · ${Number(job.viewCount || 0)} views`,
        time: job.createdAt ? new Date(job.createdAt).toLocaleDateString() : "Recent",
        color: ["#3b82f6", "#10b981", "#8b5cf6", "#f59e0b", "#0ea5e9"][idx % 5]
      })),
    [items]
  );
  const conversion = stats.views ? Math.round((stats.applied / stats.views) * 100) : 0;

  return (
    <EmployerPageFrame
      title="Employer dashboard"
      description="Manage posting, AI creation, candidate screening, and hiring performance in one place."
      badge="Hiring Hub"
      stats={[
        { label: "Jobs posted", value: stats.jobs },
        { label: "Applications", value: stats.applied },
        { label: "Conversion", value: `${conversion}%` },
        { label: "AI posts", value: stats.aiPosts }
      ]}
      actions={<Button size="sm" variant="secondary" onClick={() => setRefresh((r) => r + 1)}>{loading ? "Refreshing..." : "Refresh"}</Button>}
    >
      {error ? <Card className="p-3 text-sm text-rose-800 border border-rose-200 bg-rose-50">{error}</Card> : null}
      <Card className="p-4">
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employer tools..."
            className="h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm"
          />
          {allTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setActiveTag(tag)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${activeTag === tag ? "bg-emerald-700 text-white" : "bg-slate-100 text-slate-700"}`}
            >
              {tag}
            </button>
          ))}
        </div>
      </Card>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filteredTools.map((tool) => (
          <Card key={tool.to} className="p-4">
            <div className="text-sm font-semibold text-slate-900">{tool.title}</div>
            <div className="mt-1 text-xs text-slate-500">{tool.desc}</div>
            <div className="mt-3">
              <Link to={tool.to} className="text-xs font-semibold text-emerald-700 hover:text-emerald-800">
                Open tool →
              </Link>
            </div>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <button
            type="button"
            onClick={() => setActivityOpen((o) => !o)}
            className="mb-2 flex w-full items-center justify-between text-left"
          >
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Recent activity</span>
            <span className="text-xs text-slate-500">{activityOpen ? "Hide" : "Show"}</span>
          </button>
          {activityOpen ? (
            <div className="space-y-2">
              {(recentActivity.length ? recentActivity : [{ text: "No jobs posted yet.", time: "Now" }]).map((a, i) => (
                <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                  <div>{a.text}</div>
                  <div className="mt-1 text-[11px] text-slate-500">{a.time}</div>
                </div>
              ))}
            </div>
          ) : null}
        </Card>
        <Card className="p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Hiring mix</div>
          <div className="mt-3 space-y-3">
            {[
              { label: "AI posts", value: stats.aiPosts, total: Math.max(1, stats.jobs) },
              { label: "Manual posts", value: stats.manualPosts, total: Math.max(1, stats.jobs) },
              { label: "Applications", value: stats.applied, total: Math.max(1, stats.views || stats.applied || 1) }
            ].map((row) => (
              <div key={row.label}>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">{row.label}</span>
                  <span className="font-semibold text-slate-900">{row.value}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-slate-100">
                  <div className="h-2 rounded-full bg-emerald-500" style={{ width: `${Math.min(100, Math.round((row.value / row.total) * 100))}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </EmployerPageFrame>
  );
}
