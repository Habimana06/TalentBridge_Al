import { useEffect, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Spinner from "../components/ui/Spinner";
import Pagination from "../components/ui/Pagination";

export default function EmployerJobDescriptionsPage() {
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1 } });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const res = await api.get("/me/job-descriptions", { params: { page, limit: 8 } });
        if (!alive) return;
        setData(res.data);
      } catch (e) {
        if (!alive) return;
        setError(e?.response?.data?.message || e.message || "Failed to load job descriptions");
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [page]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">My job descriptions</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">History of generated job descriptions (saved to DB).</p>
      </div>

      <Card className="p-5">
        {loading ? (
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <Spinner />
            Loading…
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div>
        ) : data.items.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {data.items.map((x) => (
              <div key={x.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="text-sm font-semibold">{x.title || "Job description"}</div>
                  <div className="text-xs text-slate-500">{new Date(x.createdAt).toLocaleString()}</div>
                </div>
                <pre className="mt-3 max-h-64 overflow-auto rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-800">
                  {JSON.stringify(x.payload, null, 2)}
                </pre>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-sm text-slate-600">No job descriptions yet. Use “Job Post AI”.</div>
        )}

        <div className="mt-4">
          <Pagination
            page={data.pagination.page}
            totalPages={data.pagination.totalPages}
            hasPrev={data.pagination.hasPrev}
            hasNext={data.pagination.hasNext}
            onPrev={() => setPage((p) => Math.max(1, p - 1))}
            onNext={() => setPage((p) => p + 1)}
          />
        </div>
      </Card>
    </div>
  );
}

