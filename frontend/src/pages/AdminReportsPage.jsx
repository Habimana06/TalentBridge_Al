import { useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import AdminPageFrame from "../components/admin/AdminPageFrame";

function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadCsv(filename, summary) {
  const lines = [];
  const pushSection = (title, headers, rows) => {
    lines.push(title);
    lines.push(headers.join(","));
    for (const row of rows) {
      lines.push(
        row
          .map((v) => `"${String(v ?? "").replaceAll('"', '""')}"`)
          .join(",")
      );
    }
    lines.push("");
  };

  const summaryRows = Object.entries(summary?.summary || {}).map(([k, v]) => [k, v]);
  pushSection("SUMMARY", ["metric", "value"], summaryRows);

  const roles = summary?.details?.roleBreakdown || [];
  if (roles.length) pushSection("ROLE BREAKDOWN", ["role", "count"], roles.map((r) => [r.role, r.count]));

  const users = summary?.details?.recentUsers || [];
  if (users.length) {
    pushSection(
      "RECENT USERS",
      ["id", "name", "email", "role", "createdAt"],
      users.map((u) => [u.id, u.name, u.email, u.role, u.createdAt])
    );
  }

  const tracks = summary?.details?.recentTracks || [];
  if (tracks.length) {
    pushSection(
      "RECENT TRACKS",
      ["id", "title", "level", "category", "instructorName"],
      tracks.map((t) => [t.id, t.title, t.level, t.category, t.instructorName])
    );
  }

  const opps = summary?.details?.recentOpportunities || [];
  if (opps.length) {
    pushSection(
      "RECENT OPPORTUNITIES",
      ["id", "title", "company", "status", "createdAt", "employerName"],
      opps.map((o) => [o.id, o.title, o.company, o.status, o.createdAt, o.employerName])
    );
  }

  const actions = summary?.details?.topAiActions || [];
  if (actions.length) {
    pushSection(
      "TOP AI ACTIONS",
      ["action", "count", "costUsd"],
      actions.map((a) => [a.action, a.count, a.costUsd])
    );
  }

  const csv = lines.join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminReportsPage() {
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");

  const generate = async () => {
    try {
      setLoading(true);
      setError("");
      const { data } = await api.get("/admin/reports/summary");
      setReport(data);
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to generate report");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminPageFrame
      title="Reports Center"
      description="Generate platform summary reports and download them in JSON or CSV."
      badge="Reporting"
      stats={[
        { label: "Report status", value: loading ? "Generating" : report ? "Ready" : "Idle" },
        { label: "Metrics in report", value: report?.summary ? Object.keys(report.summary).length : 0 },
        { label: "Last generated", value: report?.generatedAt ? new Date(report.generatedAt).toLocaleTimeString() : "-" },
        { label: "Error", value: error ? "Yes" : "No" }
      ]}
      actions={
        <Button size="sm" variant="secondary" onClick={generate} disabled={loading} className="bg-white text-slate-900">
          {loading ? "Generating..." : "Generate now"}
        </Button>
      }
    >
      <Card className="p-5 space-y-4">
        <Button onClick={generate} disabled={loading}>{loading ? "Generating..." : "Generate summary report"}</Button>
        {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div> : null}
        {report ? (
          <div className="space-y-3">
            <div className="text-sm text-slate-700">Generated: {new Date(report.generatedAt).toLocaleString()}</div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(report.summary || {}).map(([k, v]) => (
                <div key={k} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-xs text-slate-500">{k}</div>
                  <div className="text-xl font-semibold">{v}</div>
                </div>
              ))}
            </div>
            {report.details?.recentUsers?.length ? (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Recent users</div>
                <div className="mt-2 space-y-1 text-sm text-slate-700">
                  {report.details.recentUsers.slice(0, 5).map((u) => (
                    <div key={u.id} className="flex items-center justify-between gap-3">
                      <span className="truncate">{u.name} ({u.role})</span>
                      <span className="text-xs text-slate-500">{u.email}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Insights</div>
              <ul className="mt-2 list-disc pl-5 text-sm text-slate-700 space-y-1">
                <li>Users per track: {Number(report.summary?.tracks || 0) ? (Number(report.summary?.users || 0) / Math.max(1, Number(report.summary?.tracks || 0))).toFixed(2) : "0.00"}</li>
                <li>Applications per opportunity: {Number(report.summary?.opportunities || 0) ? (Number(report.summary?.applications || 0) / Math.max(1, Number(report.summary?.opportunities || 0))).toFixed(2) : "0.00"}</li>
                <li>Average learner progress: {Number(report.summary?.avgProgress || 0).toFixed(1)}%</li>
                <li>AI cost total: ${Number(report.summary?.aiTotalCost || 0).toFixed(4)} · tokens: {Number(report.summary?.aiTotalTokens || 0).toLocaleString()}</li>
              </ul>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => downloadJson(`admin-report-${Date.now()}.json`, report)}>Download JSON</Button>
              <Button variant="secondary" onClick={() => downloadCsv(`admin-report-${Date.now()}.csv`, report)}>Download CSV</Button>
            </div>
          </div>
        ) : null}
      </Card>
    </AdminPageFrame>
  );
}
