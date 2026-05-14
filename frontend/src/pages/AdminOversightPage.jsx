import { useEffect, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import AdminPageFrame from "../components/admin/AdminPageFrame";

export default function AdminOversightPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);
  const [q, setQ] = useState("");
  const filteredLogs = (data?.aiUsageLogs || []).filter((row) => {
    const s = q.trim().toLowerCase();
    if (!s) return true;
    return String(row.type || "").toLowerCase().includes(s) || String(row.actorId || "").toLowerCase().includes(s);
  });
  const totalTokens = filteredLogs.reduce((sum, row) => sum + Number(row.tokens || 0), 0);
  const totalCost = filteredLogs.reduce((sum, row) => sum + Number(row.costUSD || 0), 0);

  const load = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await api.get("/admin/ai-oversight");
      setData(res.data);
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to load AI oversight");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <AdminPageFrame
      title="AI Oversight"
      description="Monitor AI usage volume, governance cost signals, and detailed request logs."
      badge="Governance"
      stats={[
        { label: "Lessons", value: data?.generatedLessons ?? "-" },
        { label: "Quizzes", value: data?.generatedQuizzes ?? "-" },
        { label: "Job posts", value: data?.generatedJobPosts ?? "-" },
        { label: "Resume analyses", value: data?.resumeAnalyses ?? "-" },
        { label: "Log tokens", value: totalTokens.toLocaleString() },
        { label: "Log cost", value: `$${totalCost.toFixed(4)}` }
      ]}
      actions={
        <Button size="sm" variant="secondary" onClick={load} disabled={loading} className="bg-white text-slate-900">
          {loading ? "Refreshing..." : "Refresh"}
        </Button>
      }
    >
      <Card className="p-5">
        {loading ? (
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <Spinner />
            Loading oversight…
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm">{error}</div>
        ) : data ? (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {[
                { label: "Lessons", value: data.generatedLessons },
                { label: "Quizzes", value: data.generatedQuizzes },
                { label: "Job posts", value: data.generatedJobPosts },
                { label: "Grading logs", value: data.gradingLogs },
                { label: "Resume analyses", value: data.resumeAnalyses }
              ].map((k) => (
                <div key={k.label} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs text-slate-500">{k.label}</div>
                  <div className="mt-1 text-2xl font-semibold tracking-tight">{k.value ?? "-"}</div>
                </div>
              ))}
            </div>

            <div>
              <div className="text-sm font-semibold text-slate-900">Usage logs</div>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Filter by action or actor..."
                  className="h-10 min-w-[260px] rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                />
                <div className="text-xs text-slate-500">
                  Showing {filteredLogs.length} logs · {totalTokens.toLocaleString()} tokens · ${totalCost.toFixed(4)}
                </div>
              </div>
              <div className="mt-3 overflow-auto rounded-2xl border border-slate-200">
                <table className="min-w-[720px] w-full border-collapse text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Actor</th>
                      <th className="px-4 py-3">Tokens</th>
                      <th className="px-4 py-3">Cost (USD)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredLogs.map((row, idx) => (
                      <tr key={`${row.type}-${idx}`} className="hover:bg-slate-50">
                        <td className="px-4 py-3">{row.type}</td>
                        <td className="px-4 py-3">{row.actorId}</td>
                        <td className="px-4 py-3">{row.tokens}</td>
                        <td className="px-4 py-3">${Number(row.costUSD || 0).toFixed(4)}</td>
                      </tr>
                    ))}
                    {!filteredLogs.length ? (
                      <tr>
                        <td className="px-4 py-4 text-slate-500" colSpan={4}>
                          No usage logs available.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-sm text-slate-600">No data available.</div>
        )}
      </Card>
    </AdminPageFrame>
  );
}

