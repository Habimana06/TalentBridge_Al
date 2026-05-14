import { useEffect, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import AdminPageFrame from "../components/admin/AdminPageFrame";

function maxCount(items) {
  return Math.max(1, ...items.map((x) => Number(x.count || 0)));
}

function buildTrendRows(userTrend = [], jobTrend = []) {
  const allDates = Array.from(new Set([...userTrend.map((x) => String(x.date)), ...jobTrend.map((x) => String(x.date))])).sort();
  const userMap = new Map(userTrend.map((x) => [String(x.date), Number(x.count || 0)]));
  const jobMap = new Map(jobTrend.map((x) => [String(x.date), Number(x.count || 0)]));
  return allDates.map((date) => ({
    date,
    users: userMap.get(date) || 0,
    jobs: jobMap.get(date) || 0
  }));
}

export default function AdminAnalyticsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);
  const trendRows = buildTrendRows(data?.userTrend || [], data?.jobTrend || []);
  const trendMax = Math.max(1, ...trendRows.map((r) => Math.max(r.users, r.jobs)));
  const roleTotal = (data?.roleBreakdown || []).reduce((sum, r) => sum + Number(r.count || 0), 0);

  const load = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await api.get("/admin/analytics");
      setData(res.data);
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <AdminPageFrame
      title="Admin Analytics"
      description="Track platform growth, role distribution, and weekly user/job trends from live backend analytics."
      badge="Analytics"
      stats={[
        { label: "Total users", value: data?.totalUsers ?? "-" },
        { label: "Active learners", value: data?.activeLearners ?? "-" },
        { label: "Certificates", value: data?.certificatesIssued ?? "-" },
        { label: "AI calls today", value: data?.aiCallsToday ?? "-" },
        { label: "Pending users", value: data?.pendingUsers ?? "-" },
        { label: "Pending jobs", value: data?.pendingJobs ?? "-" }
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
            Loading analytics…
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm">{error}</div>
        ) : data ? (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "Total users", value: data.totalUsers },
                { label: "Active learners", value: data.activeLearners },
                { label: "Certificates issued", value: data.certificatesIssued },
                { label: "AI calls today", value: data.aiCallsToday }
              ].map((k) => (
                <div key={k.label} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs text-slate-500">{k.label}</div>
                  <div className="mt-1 text-2xl font-semibold tracking-tight">{k.value ?? "-"}</div>
                </div>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs text-slate-500">Pending users</div>
                <div className="mt-1 text-2xl font-semibold tracking-tight">{data.pendingUsers ?? 0}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs text-slate-500">Pending jobs</div>
                <div className="mt-1 text-2xl font-semibold tracking-tight">{data.pendingJobs ?? 0}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs text-slate-500">Role spread</div>
                <div className="mt-1 text-2xl font-semibold tracking-tight">{roleTotal ? `${(data.roleBreakdown || []).length} roles` : "No roles"}</div>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="mb-3 text-sm font-semibold">Users by role</div>
                <div className="mb-2 text-[11px] text-slate-500">Relative distribution across platform roles</div>
                <div className="space-y-2">
                  {(data.roleBreakdown || []).map((r) => {
                    const pct = Math.round((Number(r.count || 0) / maxCount(data.roleBreakdown || [])) * 100);
                    const share = roleTotal ? Math.round((Number(r.count || 0) / roleTotal) * 100) : 0;
                    return (
                      <div key={r.role}>
                        <div className="flex justify-between text-xs text-slate-600">
                          <span>{r.role}</span>
                          <span>{r.count} ({share}%)</span>
                        </div>
                        <div className="mt-1 h-2 rounded bg-slate-200">
                          <div className="h-2 rounded bg-amber-500" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="mb-3 text-sm font-semibold">Last 7 days</div>
                <div className="mb-2 flex items-center gap-3 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded bg-sky-500" />Users</span>
                  <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded bg-emerald-500" />Jobs</span>
                </div>
                <div className="space-y-2">
                  {trendRows.map((d) => {
                    const jobs = d.jobs;
                    const users = d.users;
                    const usersPct = Math.round((users / trendMax) * 100);
                    const jobsPct = Math.round((jobs / trendMax) * 100);
                    return (
                      <div key={d.date} className="text-xs">
                        <div className="mb-1 flex justify-between text-slate-600">
                          <span>{d.date}</span>
                          <span>users {users} · jobs {jobs}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="h-2 rounded bg-slate-200">
                            <div className="h-2 rounded bg-sky-500" style={{ width: `${usersPct}%` }} />
                          </div>
                          <div className="h-2 rounded bg-slate-200">
                            <div className="h-2 rounded bg-emerald-500" style={{ width: `${jobsPct}%` }} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {!trendRows.length ? <div className="text-xs text-slate-500">No trend data yet.</div> : null}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-sm text-slate-600">No analytics available.</div>
        )}
      </Card>
    </AdminPageFrame>
  );
}

