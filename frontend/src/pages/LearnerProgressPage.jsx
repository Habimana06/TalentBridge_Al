import { useEffect, useState } from "react";
import Card from "../components/ui/Card";
import Spinner from "../components/ui/Spinner";
import { fetchLearnerInsights } from "../services/learnerInsights";

export default function LearnerProgressPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [insights, setInsights] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const data = await fetchLearnerInsights();
        if (!alive) return;
        setInsights(data);
      } catch (e) {
        if (!alive) return;
        setError(e?.response?.data?.message || e.message || "Failed to load progress");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-emerald-900/25 bg-gradient-to-r from-emerald-800 via-green-700 to-emerald-800 px-5 py-5 text-white shadow-lg shadow-emerald-900/20">
        <h1 className="text-2xl font-bold tracking-tight">Learning progress</h1>
        <p className="mt-1 max-w-3xl text-sm text-emerald-50/95">
          Compact snapshot of your current track performance and completion pace.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <Spinner />
          Loading progress…
        </div>
      ) : error ? (
        <Card className="p-4">
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div>
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Tracks</div>
              <div className="mt-2 text-2xl font-bold text-slate-900">{insights?.stats?.enrolledTracks || 0}</div>
              <div className="mt-1 text-xs text-slate-400">Enrolled</div>
            </Card>
            <Card className="p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Average</div>
              <div className="mt-2 text-2xl font-bold text-slate-900">{insights?.stats?.avgProgress || 0}%</div>
              <div className="mt-1 text-xs text-slate-400">Progress</div>
            </Card>
            <Card className="p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Topics</div>
              <div className="mt-2 text-2xl font-bold text-slate-900">
                {insights?.stats?.completedTopics || 0}/{insights?.stats?.totalTopics || 0}
              </div>
              <div className="mt-1 text-xs text-slate-400">Completed</div>
            </Card>
            <Card className="p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Certificates</div>
              <div className="mt-2 text-2xl font-bold text-slate-900">{insights?.stats?.certificates || 0}</div>
              <div className="mt-1 text-xs text-slate-400">Earned</div>
            </Card>
          </div>

          <Card className="p-5">
            <div className="mb-3 text-sm font-semibold text-slate-900">Track progress breakdown</div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {(insights?.enrollments || []).map((track) => (
                <div key={track.enrollmentId} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{track.title}</div>
                      <div className="mt-0.5 text-xs text-slate-500 capitalize">
                        {track.level || "beginner"} · {track.category || "general"}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white px-2 py-1 text-sm font-bold text-emerald-700 ring-1 ring-emerald-100">
                      {Math.round(Number(track.progressPercent || 0))}%
                    </div>
                  </div>
                  <div className="mt-3 h-2.5 rounded-full bg-slate-200">
                    <div
                      className="h-2.5 rounded-full bg-gradient-to-r from-emerald-600 to-green-500 transition-all"
                      style={{ width: `${Math.round(Number(track.progressPercent || 0))}%` }}
                    />
                  </div>
                  <div className="mt-2 text-[11px] font-medium text-slate-500">
                    Enrollment #{track.enrollmentId}
                  </div>
                </div>
              ))}
              {!insights?.enrollments?.length ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
                  No enrolled tracks yet. Start a track to see progress cards here.
                </div>
              ) : null}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
