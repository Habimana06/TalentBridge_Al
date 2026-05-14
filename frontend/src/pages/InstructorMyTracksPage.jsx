import { useEffect, useMemo, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import Pagination from "../components/ui/Pagination";
import { Input, Label, Textarea } from "../components/ui/Field";
import { useToast } from "../components/ui/Toast.jsx";
import InstructorPageFrame from "../components/instructor/InstructorPageFrame";

function makeTrackCoverImageUrl(trackId, title, category = "General", seedOverride = null) {
  const safeTitle = encodeURIComponent(String(title || "Software Engineering course"));
  const safeCategory = encodeURIComponent(String(category || "General"));
  const seedBase = `${String(title || "")}:${String(category || "")}:${Number.isFinite(Number(trackId)) ? Number(trackId) : ""}`;
  let computedSeed = 1;
  for (let i = 0; i < seedBase.length; i += 1) computedSeed = (computedSeed * 31 + seedBase.charCodeAt(i)) >>> 0;
  const seed = Number.isFinite(Number(seedOverride))
    ? Number(seedOverride)
    : Math.max(1, computedSeed);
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

function inferTrackDefaults(trackTitle = "") {
  const t = String(trackTitle || "").toLowerCase();
  const base = {
    level: "beginner",
    durationWeeks: 8,
    requiredLessonsCount: 8,
    category: "General",
    skillsCsv: "Problem Solving, Fundamentals"
  };
  if (!t.trim()) return base;
  if (/(linux|bash|shell|terminal|devops|docker|kubernetes|cloud|aws)/.test(t)) return { ...base, level: "intermediate", category: "DevOps", durationWeeks: 10, requiredLessonsCount: 10, skillsCsv: "Linux, Bash, Shell Scripting, CLI Tools, Process Management, Networking Basics" };
  if (/(python|django|flask|fastapi|pandas|numpy|ml|machine learning|data science)/.test(t)) return { ...base, category: "Backend", durationWeeks: 10, requiredLessonsCount: 10, skillsCsv: "Python, OOP, Flask/Django, APIs, Testing, Virtual Environments" };
  if (/(java|spring|oop|jvm)/.test(t)) return { ...base, category: "Backend", durationWeeks: 10, requiredLessonsCount: 10, skillsCsv: "Java, OOP, Collections, Spring Boot, APIs" };
  if (/(react|frontend|ui|ux|javascript|typescript)/.test(t)) return { ...base, category: "Frontend", durationWeeks: 8, requiredLessonsCount: 8, skillsCsv: "JavaScript, React, UI Components, State Management, APIs" };
  if (/(node|backend|api|express)/.test(t)) return { ...base, category: "Backend", durationWeeks: 9, requiredLessonsCount: 9, skillsCsv: "Node.js, Express, REST APIs, Auth, SQL" };
  if (/(sql|database|data|analytics)/.test(t)) return { ...base, category: "Data", durationWeeks: 9, requiredLessonsCount: 9, skillsCsv: "SQL, Data Modeling, Queries, Reporting" };
  return base;
}

function certificateActionToastMessage(res, approve) {
  if (!approve) return "Certificate rejected.";
  if (!res || typeof res !== "object") return "Certificate approved.";
  if (res.overallForCertificate == null) return "Certificate approved.";
  const overall = Number(res.overallForCertificate);
  const pass = Number(res.passMark ?? 70);
  const quiz = Number(res.bestQuizScore ?? 0);
  const proj = Number(res.bestProjectScore ?? 0);
  return `Overall ${overall.toFixed(0)}% (pass ${pass}%). Quiz ${quiz.toFixed(1)}/100 · project ${proj.toFixed(0)}%.`;
}

function certificateReviewErrorExtra(data) {
  if (!data || typeof data !== "object") return "";
  if (!Number.isFinite(Number(data.overallForCertificate))) return "";
  const overall = Number(data.overallForCertificate);
  const pass = Number(data.passMark ?? 70);
  const quiz = Number(data.bestQuizScore ?? 0);
  const proj = Number(data.bestProjectScore ?? 0);
  return ` (${overall.toFixed(0)}% vs pass ${pass}%; quiz ${quiz.toFixed(1)}, project ${proj.toFixed(0)}).`;
}

export default function InstructorMyTracksPage() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [completionRequests, setCompletionRequests] = useState({});
  const [quizSubmissions, setQuizSubmissions] = useState({});
  const [quizSubmissionDetails, setQuizSubmissionDetails] = useState({});
  const [loadingQuizDetailId, setLoadingQuizDetailId] = useState(null);
  const [reviewingKey, setReviewingKey] = useState("");
  const [normalizingMeta, setNormalizingMeta] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    level: "beginner",
    durationWeeks: 8,
    requiredLessonsCount: 1,
    category: "General",
    skillsCsv: "Problem Solving, Fundamentals"
  });
  const planSuggestion = inferTrackDefaults(form.title);
  const createCoverUrl = useMemo(() => {
    const title = form.title?.trim() || "Track Cover";
    return makeTrackCoverImageUrl(null, title, form.category);
  }, [form.category, form.title]);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/catalog/my-tracks", { params: { page, limit: 8 } });
      setData(res.data);
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to load tracks");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const create = async () => {
    setCreating(true);
    setError("");
    try {
      const skills = form.skillsCsv
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      await api.post("/catalog/tracks", {
        title: form.title,
        description: form.description,
        level: form.level,
        durationWeeks: Number(form.durationWeeks),
        requiredLessonsCount: Number(form.requiredLessonsCount || 1),
        category: form.category,
        skills,
        coverImageUrl: createCoverUrl
      });
      toast.push({ variant: "success", title: "Track created" });
      setForm((f) => ({ ...f, title: "", description: "" }));
      setPage(1);
      await load();
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Create failed");
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (t) => {
    setEditingId(t.id);
    setDraft({
      title: t.title || "",
      description: t.description || "",
      level: t.level || "beginner",
      durationWeeks: t.durationWeeks || 8,
      requiredLessonsCount: t.requiredLessonsCount || (Array.isArray(t.curriculum) ? t.curriculum.length : 1),
      category: t.category || "General",
      skillsCsv: (t.skills || []).join(", ")
    });
  };

  const loadCompletionRequests = async (trackId) => {
    try {
      const { data: res } = await api.get(`/catalog/tracks/${trackId}/completions`);
      setCompletionRequests((prev) => ({ ...prev, [trackId]: res?.items || [] }));
    } catch {
      setCompletionRequests((prev) => ({ ...prev, [trackId]: [] }));
    }
  };

  const reviewCertificate = async (trackId, enrollmentId, approve) => {
    const key = `${trackId}-${enrollmentId}`;
    setReviewingKey(key);
    try {
      const { data: res } = await api.put(`/catalog/tracks/${trackId}/enrollments/${enrollmentId}/certificate`, { approve });
      toast.push({
        variant: "success",
        title: approve ? "Certificate approved" : "Certificate rejected",
        message: certificateActionToastMessage(res, approve)
      });
      await loadCompletionRequests(trackId);
      await load();
    } catch (e) {
      const d = e?.response?.data;
      toast.push({
        variant: "error",
        title: "Review failed",
        message: (d?.message || e.message || "Review failed") + certificateReviewErrorExtra(d)
      });
    } finally {
      setReviewingKey("");
    }
  };

  const loadQuizSubmissions = async (trackId) => {
    try {
      const { data: res } = await api.get(`/catalog/tracks/${trackId}/quiz-submissions`);
      setQuizSubmissions((prev) => ({ ...prev, [trackId]: res?.items || [] }));
    } catch {
      setQuizSubmissions((prev) => ({ ...prev, [trackId]: [] }));
    }
  };

  const loadQuizSubmissionDetail = async (trackId, attemptId) => {
    const key = `${trackId}-${attemptId}`;
    setLoadingQuizDetailId(key);
    try {
      const { data: res } = await api.get(`/catalog/tracks/${trackId}/quiz-submissions/${attemptId}`);
      setQuizSubmissionDetails((prev) => ({ ...prev, [key]: res }));
    } catch (e) {
      toast.push({ variant: "error", title: "Failed to load attempt detail", message: e?.response?.data?.message || e.message });
    } finally {
      setLoadingQuizDetailId(null);
    }
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(null);
  };

  const save = async () => {
    if (!editingId || !draft) return;
    setSaving(true);
    try {
      const skills = draft.skillsCsv
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      await api.put(`/catalog/tracks/${editingId}`, {
        title: draft.title,
        description: draft.description,
        level: draft.level,
        durationWeeks: Number(draft.durationWeeks),
        requiredLessonsCount: Number(draft.requiredLessonsCount || 1),
        category: draft.category,
        skills
      });
      toast.push({ variant: "success", title: "Track updated" });
      cancelEdit();
      await load();
    } catch (e) {
      toast.push({ variant: "error", title: "Update failed", message: e?.response?.data?.message || e.message });
    } finally {
      setSaving(false);
    }
  };

  const del = async (id) => {
    const ok = window.confirm("Delete this track? This removes the selected track only.");
    if (!ok) return;
    setDeletingId(id);
    try {
      await api.delete(`/catalog/tracks/${id}`);
      toast.push({ variant: "success", title: "Track deleted" });
      await load();
    } catch (e) {
      toast.push({ variant: "error", title: "Delete failed", message: e?.response?.data?.message || e.message });
    } finally {
      setDeletingId(null);
    }
  };

  const normalizeAllTrackMetadata = async () => {
    setNormalizingMeta(true);
    try {
      const { data: res } = await api.post("/catalog/tracks/normalize-metadata");
      toast.push({
        variant: "success",
        title: "Track metadata normalized",
        message: `Scanned ${Number(res?.scanned || 0)} tracks, updated ${Number(res?.updated || 0)}.`
      });
      await load();
    } catch (e) {
      toast.push({
        variant: "error",
        title: "Normalization failed",
        message: e?.response?.data?.message || e.message
      });
    } finally {
      setNormalizingMeta(false);
    }
  };

  return (
    <InstructorPageFrame
      title="My tracks"
      description="Create, refine, and review instructor tracks with a modern management workspace."
      badge="Tracks"
      stats={[
        { label: "Total tracks", value: data?.pagination?.totalItems ?? data.items.length },
        { label: "Current page", value: page }
      ]}
    >
      <Card className="p-5 shadow-sm ring-1 ring-slate-100">
        <div className="rounded-xl border border-sky-100 bg-gradient-to-r from-sky-50 to-indigo-50 p-3">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm font-semibold text-slate-900">Create a new track</div>
            <Button size="sm" variant="secondary" onClick={normalizeAllTrackMetadata} disabled={normalizingMeta}>
              {normalizingMeta ? "Normalizing..." : "Normalize old track data"}
            </Button>
          </div>
          <div className="mt-1 text-xs text-slate-600">
            Smart planner auto-fills weeks, lessons, level, category, and skills from track title. Use normalize to fix old tracks globally.
          </div>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <Label htmlFor="t-title">Title</Label>
            <div className="mt-2">
              <Input
                id="t-title"
                value={form.title}
                onChange={(e) => {
                  const nextTitle = e.target.value;
                  const auto = inferTrackDefaults(nextTitle);
                  setForm((f) => ({
                    ...f,
                    title: nextTitle,
                    level: auto.level,
                    durationWeeks: auto.durationWeeks,
                    requiredLessonsCount: auto.requiredLessonsCount,
                    category: auto.category,
                    skillsCsv: auto.skillsCsv
                  }));
                }}
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">Level: {planSuggestion.level}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">Weeks: {planSuggestion.durationWeeks}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">Lessons: {planSuggestion.requiredLessonsCount}</span>
            </div>
          </div>
          <div>
            <Label htmlFor="t-category">Category</Label>
            <div className="mt-2">
              <Input id="t-category" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} />
            </div>
          </div>
          <div>
            <Label htmlFor="t-level">Level</Label>
            <div className="mt-2">
              <Input id="t-level" value={form.level} onChange={(e) => setForm((f) => ({ ...f, level: e.target.value }))} />
            </div>
          </div>
          <div>
            <Label htmlFor="t-duration">Duration (weeks)</Label>
            <div className="mt-2">
              <Input
                id="t-duration"
                type="number"
                value={form.durationWeeks}
                onChange={(e) => setForm((f) => ({ ...f, durationWeeks: e.target.value }))}
              />
            </div>
          </div>
          <div>
            <Label htmlFor="t-required-lessons">Required lessons to complete track</Label>
            <div className="mt-2">
              <Input
                id="t-required-lessons"
                type="number"
                min={1}
                value={form.requiredLessonsCount}
                onChange={(e) => setForm((f) => ({ ...f, requiredLessonsCount: e.target.value }))}
              />
            </div>
          </div>
          <div className="md:col-span-2">
            <Label htmlFor="t-skills">Skills (comma separated)</Label>
            <div className="mt-2">
              <Input id="t-skills" value={form.skillsCsv} onChange={(e) => setForm((f) => ({ ...f, skillsCsv: e.target.value }))} />
            </div>
          </div>
          <div className="md:col-span-2">
            <Label htmlFor="t-desc">Description</Label>
            <div className="mt-2">
              <Textarea id="t-desc" rows={4} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            </div>
          </div>
        </div>
        {error ? <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div> : null}
        <div className="mt-4">
          <Button onClick={create} disabled={creating || !form.title.trim()}>
            {creating ? (
              <>
                <Spinner size="sm" />
                Creating…
              </>
            ) : (
              "Create"
            )}
          </Button>
        </div>
      </Card>

      <Card className="p-5 shadow-sm ring-1 ring-slate-100">
        <div className="text-sm font-semibold">Your tracks</div>
        <div className="mt-4">
          {loading ? (
            <div className="flex items-center gap-3 text-sm text-slate-600">
              <Spinner />
              Loading…
            </div>
          ) : data.items.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {data.items.map((t) => (
                <div key={t.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
                  {editingId === t.id && draft ? (
                    <div className="space-y-3 p-4">
                      <div>
                        <Label htmlFor={`et-title-${t.id}`}>Title</Label>
                        <div className="mt-2">
                          <Input
                            id={`et-title-${t.id}`}
                            value={draft.title}
                            onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                          />
                        </div>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <Label htmlFor={`et-category-${t.id}`}>Category</Label>
                          <div className="mt-2">
                            <Input
                              id={`et-category-${t.id}`}
                              value={draft.category}
                              onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))}
                            />
                          </div>
                        </div>
                        <div>
                          <Label htmlFor={`et-level-${t.id}`}>Level</Label>
                          <div className="mt-2">
                            <Input
                              id={`et-level-${t.id}`}
                              value={draft.level}
                              onChange={(e) => setDraft((d) => ({ ...d, level: e.target.value }))}
                            />
                          </div>
                        </div>
                      </div>
                      <div>
                        <Label htmlFor={`et-duration-${t.id}`}>Duration (weeks)</Label>
                        <div className="mt-2">
                          <Input
                            id={`et-duration-${t.id}`}
                            type="number"
                            value={draft.durationWeeks}
                            onChange={(e) => setDraft((d) => ({ ...d, durationWeeks: e.target.value }))}
                          />
                        </div>
                      </div>
                      <div>
                        <Label htmlFor={`et-required-lessons-${t.id}`}>Required lessons</Label>
                        <div className="mt-2">
                          <Input
                            id={`et-required-lessons-${t.id}`}
                            type="number"
                            min={1}
                            value={draft.requiredLessonsCount}
                            onChange={(e) => setDraft((d) => ({ ...d, requiredLessonsCount: e.target.value }))}
                          />
                        </div>
                      </div>
                      <div>
                        <Label htmlFor={`et-skills-${t.id}`}>Skills</Label>
                        <div className="mt-2">
                          <Input
                            id={`et-skills-${t.id}`}
                            value={draft.skillsCsv}
                            onChange={(e) => setDraft((d) => ({ ...d, skillsCsv: e.target.value }))}
                          />
                        </div>
                      </div>
                      <div>
                        <Label htmlFor={`et-desc-${t.id}`}>Description</Label>
                        <div className="mt-2">
                          <Textarea
                            id={`et-desc-${t.id}`}
                            rows={3}
                            value={draft.description}
                            onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                          />
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <Button onClick={save} disabled={saving}>
                          {saving ? (
                            <>
                              <Spinner size="sm" />
                              Saving…
                            </>
                          ) : (
                            "Save"
                          )}
                        </Button>
                        <Button variant="secondary" onClick={cancelEdit} disabled={saving}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="relative">
                        <img
                          src={makeTrackCoverImageUrl(t.id, t.title, t.category)}
                          alt={`${t.title} cover`}
                          className="h-44 w-full object-cover"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = makeTrackCoverImageUrl(t.id, t.title, t.category, Number(t.id) + 997);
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
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="mt-1 text-xs text-slate-500">
                            Required lessons: {Number(t.requiredLessonsCount || 0) || (Array.isArray(t.curriculum) ? t.curriculum.length : 0)}
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">Level: {t.level}</span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">Weeks: {t.durationWeeks}</span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">Lessons: {Number(t.requiredLessonsCount || 0) || (Array.isArray(t.curriculum) ? t.curriculum.length : 0)}</span>
                            <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] text-teal-700">AI lessons: {Number(t.generatedLessonsCount || 0)}</span>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => startEdit(t)}>
                            Edit
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => del(t.id)} disabled={deletingId === t.id}>
                            {deletingId === t.id ? "Deleting…" : "Delete"}
                          </Button>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {(t.skills || []).slice(0, 8).map((s) => (
                          <span key={s} className="rounded-full bg-white px-2 py-1 text-[11px] text-slate-700 ring-1 ring-slate-200">
                            {s}
                          </span>
                        ))}
                      </div>
                      <div className="mt-4 grid gap-2 sm:grid-cols-2">
                        <div className="rounded-xl border border-slate-200 bg-white p-3">
                          <div className="text-[11px] uppercase tracking-wide text-slate-500">Learners enrolled</div>
                          <div className="mt-1 text-sm font-semibold text-slate-900">{Number(t.studentsEnrolled || 0)}</div>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-white p-3">
                          <div className="text-[11px] uppercase tracking-wide text-slate-500">Completion</div>
                          <div className="mt-1 text-sm font-semibold text-slate-900">{Number(t.completionRate || 0)}%</div>
                        </div>
                      </div>
                      <div className="mt-3">
                        <div className="text-xs text-slate-600">Pending certificate approvals: {Number(t.pendingCertificates || 0)}</div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Button size="sm" variant="secondary" onClick={() => loadCompletionRequests(t.id)}>
                            Load completion requests
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => loadQuizSubmissions(t.id)}>
                            Load quiz submissions
                          </Button>
                        </div>
                        {(completionRequests[t.id] || []).length ? (
                          <div className="mt-3 space-y-2">
                            {(completionRequests[t.id] || []).map((r) => (
                              <div key={r.enrollmentId} className="rounded-xl border border-slate-200 bg-white p-3">
                                <div className="text-xs font-semibold text-slate-800">{r.learnerName} ({r.learnerEmail})</div>
                                <div className="mt-1 text-xs text-slate-600">
                                  Progress: {Math.round(Number(r.progressPercent || 0))}% · Certificate: {r.certificateStatus || "pending"}
                                </div>
                                <div className="mt-2 flex gap-2">
                                  <Button
                                    size="sm"
                                    onClick={() => reviewCertificate(t.id, r.enrollmentId, true)}
                                    disabled={reviewingKey === `${t.id}-${r.enrollmentId}`}
                                  >
                                    Approve certificate
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => reviewCertificate(t.id, r.enrollmentId, false)}
                                    disabled={reviewingKey === `${t.id}-${r.enrollmentId}`}
                                  >
                                    Reject
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : null}
                        {(quizSubmissions[t.id] || []).length ? (
                          <div className="mt-3 space-y-2">
                            {(quizSubmissions[t.id] || []).map((q) => (
                              <div key={q.id} className="rounded-xl border border-slate-200 bg-white p-3">
                                <div className="text-xs font-semibold text-slate-800">{q.learnerName} ({q.learnerEmail})</div>
                                <div className="mt-1 text-xs text-slate-600">
                                  Status: {q.status} · Quiz score: {Number(q.quizScore || 0)} · Total: {Number(q.totalScore || 0)}
                                </div>
                                <div className="mt-2">
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => loadQuizSubmissionDetail(t.id, q.id)}
                                    disabled={loadingQuizDetailId === `${t.id}-${q.id}`}
                                  >
                                    {loadingQuizDetailId === `${t.id}-${q.id}` ? "Loading..." : "Review attempt"}
                                  </Button>
                                </div>
                                {quizSubmissionDetails[`${t.id}-${q.id}`] ? (
                                  <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                                    {(quizSubmissionDetails[`${t.id}-${q.id}`]?.sections || []).map((sec, secIdx) => (
                                      <div key={`${q.id}-sec-${secIdx}`} className="rounded-lg border border-slate-200 bg-white p-2">
                                        <div className="text-xs font-semibold text-slate-800">
                                          {sec.title || `Section ${secIdx + 1}`} · {Number(sec.earned || 0)}/{Number(sec.max || 0)}
                                        </div>
                                        <div className="mt-2 space-y-2">
                                          {(sec.questions || []).map((qq, qIdx) => (
                                            <div key={`${q.id}-q-${qIdx}`} className="rounded border border-slate-100 p-2 text-xs">
                                              <div className="font-medium text-slate-800">{qq.question}</div>
                                              <div className="mt-1 text-slate-600">
                                                Learner answer: {String(qq.learnerAnswer || "-")}
                                              </div>
                                              {qq.type === "mcq" ? (
                                                <div className="mt-1 text-slate-500">Correct: {String(qq.correctAnswer || "-")}</div>
                                              ) : (
                                                <div className="mt-1 text-slate-500">Expected: {String(qq.expectedAnswer || "-")}</div>
                                              )}
                                              <div className="mt-1 text-slate-700">
                                                Marks: {Number(qq.earned || 0)} / {Number(qq.marks || 0)}
                                              </div>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-slate-600">No tracks yet.</div>
          )}
        </div>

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
    </InstructorPageFrame>
  );
}

