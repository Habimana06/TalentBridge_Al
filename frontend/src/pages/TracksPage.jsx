import { useEffect, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import Pagination from "../components/ui/Pagination";
import { Input, Select } from "../components/ui/Field";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../components/ui/Toast.jsx";

function makeTrackCoverImageUrl(trackId, title, category = "General") {
  const safeTitle = encodeURIComponent(String(title || "Software Engineering course"));
  const safeCategory = encodeURIComponent(String(category || "General"));
  const seedBase = `${String(title || "")}:${String(category || "")}:${Number.isFinite(Number(trackId)) ? Number(trackId) : ""}`;
  let seed = 1;
  for (let i = 0; i < seedBase.length; i += 1) seed = (seed * 31 + seedBase.charCodeAt(i)) >>> 0;
  seed = Math.max(1, seed);
  const categoryStyleCue = (() => {
    const c = String(category || "").toLowerCase();
    if (/(backend|api|server|java|spring)/.test(c)) return "java backend engineering scene, laptop with readable code editor, software architecture diagram";
    if (/(frontend|ui|ux|design|web)/.test(c)) return "modern UI design workspace, product interface mockups, frontend development scene";
    if (/(data|analytics|sql|bi)/.test(c)) return "data analytics dashboard, charts, SQL and business intelligence visuals";
    if (/(devops|cloud|linux|infra|kubernetes|docker)/.test(c)) return "cloud infrastructure and linux terminal scene, devops pipelines, container orchestration";
    if (/(mobile|android|ios)/.test(c)) return "mobile app development scene, smartphone UI screens, polished studio lighting";
    return "professional software learning scene with relevant tools and realistic educational setting";
  })();
  const prompt = encodeURIComponent(
    `Ultra detailed cinematic course cover for "${decodeURIComponent(safeTitle)}" in "${decodeURIComponent(safeCategory)}". Show a real subject-specific learning scene: ${categoryStyleCue}. Rich colors, dramatic but clean lighting, high contrast, depth, professional hero banner composition, no plain gradient background, no abstract-only background, no watermark, no logo, no text artifacts.`
  );
  return `https://image.pollinations.ai/prompt/${prompt}?width=960&height=540&seed=${seed}&model=flux&enhance=true&nologo=true&format=webp&quality=75`;
}

export default function TracksPage() {
  const { session } = useAuth();
  const toast = useToast();
  const role = session?.user?.role;
  const [q, setQ] = useState("");
  const [level, setLevel] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1 } });
  const [enrollingId, setEnrollingId] = useState(null);
  const [enrolledTrackIds, setEnrolledTrackIds] = useState([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const { data: res } = await api.get("/catalog/tracks", { params: { page, limit: 6, q, level } });
        if (!alive) return;
        setData(res);
      } catch (e) {
        if (!alive) return;
        setError(e?.response?.data?.message || e.message || "Failed to load tracks");
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [page, q, level]);

  useEffect(() => {
    let alive = true;
    if (role !== "learner") return undefined;
    (async () => {
      try {
        const { data: res } = await api.get("/catalog/my-enrollments");
        if (!alive) return;
        setEnrolledTrackIds((res.items || []).map((x) => Number(x.trackId)));
      } catch {
        if (!alive) return;
        setEnrolledTrackIds([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, [role]);

  const enroll = async (trackId) => {
    try {
      setEnrollingId(trackId);
      await api.post(`/catalog/tracks/${trackId}/enroll`);
      setEnrolledTrackIds((prev) => Array.from(new Set([...prev, Number(trackId)])));
      toast.push({ variant: "success", title: "Enrolled", message: "Track added to your learning journey." });
    } catch (e) {
      toast.push({
        variant: "error",
        title: "Enroll failed",
        message: e?.response?.data?.message || e.message || "Could not enroll in track"
      });
    } finally {
      setEnrollingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Tracks</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Discover learning tracks aligned with your career path.
        </p>
      </div>

      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_200px_auto]">
          <Input
            placeholder="Search track title, skill, or category..."
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
          />
          <Select
            value={level}
            onChange={(e) => {
              setPage(1);
              setLevel(e.target.value);
            }}
          >
            <option value="">All levels</option>
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </Select>
          <Button
            variant="secondary"
            onClick={() => {
              setQ("");
              setLevel("");
              setPage(1);
            }}
          >
            Reset
          </Button>
        </div>
      </Card>

      {loading ? (
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <Spinner />
          Loading tracks...
        </div>
      ) : error ? (
        <Card className="p-4">
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm">{error}</div>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {data.items.map((t) => (
          <Card key={t.id || t.title} className="overflow-hidden border border-slate-200/80 bg-white p-0 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
            <div className="relative">
              <img
                src={makeTrackCoverImageUrl(t.id, t.title, t.category)}
                alt={`${t.title} cover`}
                className="h-36 w-full object-cover"
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = makeTrackCoverImageUrl((Number(t.id) || 0) + 991, t.title, t.category);
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-900/70 via-slate-900/20 to-transparent" />
              <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-white">{t.title}</div>
                  <div className="mt-0.5 text-[11px] text-slate-200">{t.level} · {t.durationWeeks} weeks</div>
                </div>
                <div className="rounded-full border border-white/30 bg-white/15 px-2 py-0.5 text-[11px] text-white backdrop-blur">
                  {t.category}
                </div>
              </div>
            </div>

            <div className="p-4">
            <div className="mb-2 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">Level: {t.level}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">Weeks: {t.durationWeeks}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">Lessons: {Number(t.requiredLessonsCount || 0) || (Array.isArray(t.curriculum) ? t.curriculum.length : 0)}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {t.skills.map((s) => (
                <span
                  key={s}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700"
                >
                  {s}
                </span>
              ))}
            </div>
            {role === "learner" ? (
              <div className="mt-4 flex items-center justify-between">
                {enrolledTrackIds.includes(Number(t.id)) ? (
                  <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                    Enrolled
                  </span>
                ) : (
                  <Button size="sm" onClick={() => enroll(t.id)} disabled={enrollingId === t.id}>
                    {enrollingId === t.id ? "Enrolling..." : "Enroll"}
                  </Button>
                )}
              </div>
            ) : null}
            </div>
          </Card>
          ))}
        </div>
      )}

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
    </div>
  );
}

