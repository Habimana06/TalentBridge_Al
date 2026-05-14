import { useEffect, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Pagination from "../components/ui/Pagination";
import { Input } from "../components/ui/Field";
import AdminPageFrame from "../components/admin/AdminPageFrame";

export default function AdminTracksPage() {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const { data: res } = await api.get("/admin/tracks", { params: { page, limit: 12, q } });
      setData(res);
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to load tracks");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await load();
      } finally {
        if (!alive) return;
      }
    })();
    return () => {
      alive = false;
    };
  }, [page, q]);

  const deleteTrack = async (trackId, title) => {
    const confirmed = window.confirm(`Delete track "${title || "Untitled track"}"? This cannot be undone.`);
    if (!confirmed) return;
    try {
      setDeletingId(trackId);
      setError("");
      await api.delete(`/admin/tracks/${trackId}`);
      await load();
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to delete track");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <AdminPageFrame
      title="Tracks Monitoring"
      description="Supervise published tracks and remove obsolete or invalid tracks."
      badge="Content Governance"
      stats={[
        { label: "Tracks on this page", value: data.items?.length || 0 },
        { label: "Current page", value: data.pagination?.page || 1 },
        { label: "Total pages", value: data.pagination?.totalPages || 1 },
        { label: "Search", value: q || "All tracks" }
      ]}
      actions={
        <Button size="sm" variant="secondary" onClick={load} disabled={loading} className="bg-white text-slate-900">
          {loading ? "Refreshing..." : "Refresh"}
        </Button>
      }
    >
      <Card className="p-4">
        <Input value={q} onChange={(e) => { setPage(1); setQ(e.target.value); }} placeholder="Search track or instructor..." />
      </Card>
      {error ? <Card className="p-4"><div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div></Card> : null}
      <div className="grid gap-4 md:grid-cols-2">
        {(data.items || []).map((t) => (
          <Card key={t.id} className="overflow-hidden p-0 shadow-sm ring-1 ring-slate-900/[0.04]">
            <div className="h-1.5 bg-gradient-to-r from-emerald-600 via-green-500 to-emerald-700" />
            <div className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-base font-bold text-slate-900">{t.title}</div>
                  <div className="mt-1 text-xs text-slate-500">
                    Instructor: {t.instructorName || "-"} · {t.level || "beginner"} · {t.category || "General"}
                  </div>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">#{t.id}</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-[11px] uppercase tracking-wide text-slate-500">Learners</div>
                  <div className="mt-1 text-lg font-bold text-slate-900">{t.learners || 0}</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-[11px] uppercase tracking-wide text-slate-500">Avg progress</div>
                  <div className="mt-1 text-lg font-bold text-slate-900">{Number(t.progressAvg || 0)}%</div>
                </div>
              </div>
              <div className="mt-4 flex justify-end">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => deleteTrack(Number(t.id), t.title)}
                  disabled={deletingId === Number(t.id)}
                  className="border-rose-200 text-rose-700 hover:bg-rose-50"
                >
                  {deletingId === Number(t.id) ? "Deleting..." : "Delete track"}
                </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>
      {loading ? <div className="text-sm text-slate-600">Loading tracks...</div> : null}
      <Card className="p-4">
        <Pagination
          page={data.pagination.page}
          totalPages={data.pagination.totalPages}
          hasPrev={data.pagination.hasPrev}
          hasNext={data.pagination.hasNext}
          onPrev={() => setPage((p) => Math.max(1, p - 1))}
          onNext={() => setPage((p) => p + 1)}
        />
      </Card>
    </AdminPageFrame>
  );
}
