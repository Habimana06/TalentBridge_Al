import { useEffect, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Spinner from "../components/ui/Spinner";
import Pagination from "../components/ui/Pagination";
import Button from "../components/ui/Button";
import { Input, Select, Textarea } from "../components/ui/Field";
import { useToast } from "../components/ui/Toast.jsx";
import InstructorPageFrame from "../components/instructor/InstructorPageFrame";

export default function InstructorContentLibraryPage() {
  const toast = useToast();
  const [type, setType] = useState("");
  const [trackId, setTrackId] = useState("");
  const [tracks, setTracks] = useState([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1 } });
  const [editingId, setEditingId] = useState(null);
  const [editingLesson, setEditingLesson] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [expandedLessonIds, setExpandedLessonIds] = useState({});

  const load = async (aliveRef = { current: true }) => {
    try {
      setLoading(true);
      setError("");
      const res = await api.get("/me/generated", {
        params: { page, limit: 8, type, trackId: trackId ? Number(trackId) : undefined }
      });
      if (!aliveRef.current) return;
      setData(res.data);
    } catch (e) {
      if (!aliveRef.current) return;
      setError(e?.response?.data?.message || e.message || "Failed to load content");
    } finally {
      if (!aliveRef.current) return;
      setLoading(false);
    }
  };

  useEffect(() => {
    const aliveRef = { current: true };
    void load(aliveRef);
    return () => {
      aliveRef.current = false;
    };
  }, [page, type, trackId]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await api.get("/catalog/my-tracks", { params: { page: 1, limit: 100 } });
        if (!alive) return;
        setTracks(res.data?.items || []);
      } catch {
        if (!alive) return;
        setTracks([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const lessons = (data.items || []).filter((x) => x.contentType === "lesson");
  const quizzes = (data.items || []).filter((x) => x.contentType === "quiz");

  const startEditLesson = (item) => {
    const p = item?.payload || {};
    setEditingId(item.id);
    setEditingLesson({
      title: p.title || "",
      topic: p.topic || "",
      whatIs: p.whatIs || "",
      whyUse: p.whyUse || "",
      summary: p.summary || ""
    });
  };

  const saveLesson = async (item) => {
    if (!editingLesson) return;
    try {
      setSavingId(item.id);
      const nextPayload = {
        ...(item.payload || {}),
        title: editingLesson.title,
        topic: editingLesson.topic,
        whatIs: editingLesson.whatIs,
        whyUse: editingLesson.whyUse,
        summary: editingLesson.summary
      };
      await api.put(`/me/generated/${item.id}`, { payload: nextPayload });
      toast.push({ variant: "success", title: "Lesson updated" });
      setEditingId(null);
      setEditingLesson(null);
      await load({ current: true });
    } catch (e) {
      toast.push({ variant: "error", title: "Update failed", message: e?.response?.data?.message || e.message });
    } finally {
      setSavingId(null);
    }
  };

  const deleteContent = async (id, kind = "content") => {
    const ok = window.confirm(`Delete this ${kind} only?`);
    if (!ok) return;
    try {
      setDeletingId(id);
      await api.delete(`/me/generated/${id}`);
      toast.push({ variant: "success", title: `${kind === "lesson" ? "Lesson" : kind === "quiz" ? "Quiz" : "Content"} deleted` });
      await load({ current: true });
    } catch (e) {
      toast.push({ variant: "error", title: "Delete failed", message: e?.response?.data?.message || e.message });
    } finally {
      setDeletingId(null);
    }
  };

  const toggleLessonExpanded = (id) => {
    setExpandedLessonIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <InstructorPageFrame
      title="Content library"
      description="Browse, refine, and manage all generated lesson and quiz assets in one polished workspace."
      badge="Library"
      stats={[
        { label: "Total assets", value: data?.pagination?.totalItems ?? data.items.length },
        { label: "Lessons in view", value: lessons.length },
        { label: "Quizzes in view", value: quizzes.length }
      ]}
    >
      <Card className="p-4 shadow-sm ring-1 ring-slate-100">
        <div className="grid w-full gap-2 sm:w-[420px] sm:grid-cols-2">
          <Select
            value={trackId}
            onChange={(e) => {
              setPage(1);
              setTrackId(e.target.value);
            }}
          >
            <option value="">All tracks</option>
            {tracks.map((t) => (
              <option key={t.id} value={t.id}>{t.title}</option>
            ))}
          </Select>
          <Select
            value={type}
            onChange={(e) => {
              setPage(1);
              setType(e.target.value);
            }}
          >
            <option value="">All types</option>
            <option value="lesson">Lessons</option>
            <option value="quiz">Quizzes</option>
          </Select>
        </div>
      </Card>

      <Card className="p-5 shadow-sm ring-1 ring-slate-100">
        {loading ? (
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <Spinner />
            Loading…
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div>
        ) : data.items.length ? (
          <div className="space-y-5">
            <div>
              <div className="mb-3 text-sm font-semibold text-slate-800">Lessons</div>
              {lessons.length ? (
                <div className="grid gap-3 md:grid-cols-2">
                  {lessons.map((x) => (
                    <div key={x.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <div className="text-xs text-slate-500">{new Date(x.createdAt).toLocaleString()}</div>
                      <div className="mt-1 text-xs text-slate-500">Track ID: {x.trackId || "-"}</div>
                      {editingId === x.id && editingLesson ? (
                        <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-white p-3">
                          <Input value={editingLesson.title} onChange={(e) => setEditingLesson((d) => ({ ...d, title: e.target.value }))} placeholder="Title" />
                          <Input value={editingLesson.topic} onChange={(e) => setEditingLesson((d) => ({ ...d, topic: e.target.value }))} placeholder="Topic" />
                          <Textarea rows={3} value={editingLesson.whatIs} onChange={(e) => setEditingLesson((d) => ({ ...d, whatIs: e.target.value }))} placeholder="What is" />
                          <Textarea rows={3} value={editingLesson.whyUse} onChange={(e) => setEditingLesson((d) => ({ ...d, whyUse: e.target.value }))} placeholder="Why use" />
                          <Textarea rows={3} value={editingLesson.summary} onChange={(e) => setEditingLesson((d) => ({ ...d, summary: e.target.value }))} placeholder="Summary" />
                          <div className="flex gap-2">
                            <Button size="sm" onClick={() => saveLesson(x)} disabled={savingId === x.id}>
                              {savingId === x.id ? "Saving..." : "Save"}
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => { setEditingId(null); setEditingLesson(null); }}>
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700">
                          <div><span className="font-semibold text-slate-900">Title:</span> {x.payload?.title || "-"}</div>
                          <div><span className="font-semibold text-slate-900">Topic:</span> {x.payload?.topic || "-"}</div>
                          <div><span className="font-semibold text-slate-900">What is:</span> {x.payload?.whatIs || "-"}</div>
                          <div><span className="font-semibold text-slate-900">Why use:</span> {x.payload?.whyUse || "-"}</div>
                          <div><span className="font-semibold text-slate-900">Summary:</span> {x.payload?.summary || "-"}</div>
                          {Array.isArray(x.payload?.topicLessons) && x.payload.topicLessons.length ? (
                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs text-slate-600">
                              Series topics: {x.payload.topicLessons.length}
                            </div>
                          ) : null}
                          {expandedLessonIds[x.id] ? (
                            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs text-slate-700">
                              {Array.isArray(x.payload?.stepByStep) && x.payload.stepByStep.length ? (
                                <div>
                                  <div className="font-semibold text-slate-900">Step by step</div>
                                  <ul className="mt-1 list-disc pl-4">
                                    {x.payload.stepByStep.map((s, i) => (
                                      <li key={`step-${x.id}-${i}`}>{String(s)}</li>
                                    ))}
                                  </ul>
                                </div>
                              ) : null}
                              {Array.isArray(x.payload?.codeExamples) && x.payload.codeExamples.length ? (
                                <div>
                                  <div className="font-semibold text-slate-900">Code examples</div>
                                  <div className="mt-1 space-y-2">
                                    {x.payload.codeExamples.map((ce, i) => (
                                      <div key={`code-${x.id}-${i}`} className="rounded border border-slate-200 bg-white p-2">
                                        <div className="font-semibold text-slate-800">{ce?.title || `Example ${i + 1}`}</div>
                                        <div className="mt-1 text-slate-600">Language: {ce?.language || "-"}</div>
                                        <pre className="mt-1 max-h-36 overflow-auto rounded border border-slate-200 bg-slate-50 p-2 text-[11px] text-slate-800">
                                          {String(ce?.code || "")}
                                        </pre>
                                        <div className="mt-1 text-slate-600">Output: {String(ce?.output || "-")}</div>
                                        <div className="mt-1 text-slate-600">Explanation: {String(ce?.explanation || "-")}</div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ) : null}
                              {Array.isArray(x.payload?.topicLessons) && x.payload.topicLessons.length ? (
                                <div>
                                  <div className="font-semibold text-slate-900">Topic lessons</div>
                                  <div className="mt-1 space-y-2">
                                    {x.payload.topicLessons.map((tl, i) => (
                                      <div key={`topic-lesson-${x.id}-${i}`} className="rounded border border-slate-200 bg-white p-2">
                                        <div className="font-semibold text-slate-800">
                                          Topic {tl?.order || i + 1}: {tl?.topic || "-"}
                                        </div>
                                        <div className="mt-1 text-slate-600">What is: {String(tl?.whatIs || "-")}</div>
                                        <div className="mt-1 text-slate-600">Why use: {String(tl?.whyUse || "-")}</div>
                                        <div className="mt-1 text-slate-600">Summary: {String(tl?.summary || "-")}</div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                          <div className="flex gap-2">
                            <Button size="sm" variant="secondary" onClick={() => toggleLessonExpanded(x.id)}>
                              {expandedLessonIds[x.id] ? "Hide full lesson" : "Expand full lesson"}
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => startEditLesson(x)}>
                              Edit lesson
                            </Button>
                            <Button size="sm" variant="danger" onClick={() => deleteContent(x.id, "lesson")} disabled={deletingId === x.id}>
                              {deletingId === x.id ? "Deleting..." : "Delete lesson"}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-sm text-slate-500">No lesson content in this view.</div>
              )}
            </div>
            <div>
              <div className="mb-3 text-sm font-semibold text-slate-800">Quizzes</div>
              {quizzes.length ? (
                <div className="grid gap-3 md:grid-cols-2">
                  {quizzes.map((x) => (
                    <div key={x.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <div className="text-xs text-slate-500">{new Date(x.createdAt).toLocaleString()}</div>
                      <div className="mt-1 text-xs text-slate-500">Track ID: {x.trackId || "-"}</div>
                      <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700">
                        <div><span className="font-semibold text-slate-900">Topic:</span> {x.payload?.topic || "-"}</div>
                        <div><span className="font-semibold text-slate-900">Scope:</span> {x.payload?.assessmentScope || "-"}</div>
                        <div><span className="font-semibold text-slate-900">Questions:</span> {Array.isArray(x.payload?.questions) ? x.payload.questions.length : 0}</div>
                        <div><span className="font-semibold text-slate-900">Pass mark:</span> {x.payload?.scoring?.passMark ?? "-"}</div>
                        <div className="flex gap-2">
                          <Button size="sm" variant="danger" onClick={() => deleteContent(x.id, "quiz")} disabled={deletingId === x.id}>
                            {deletingId === x.id ? "Deleting..." : "Delete quiz"}
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-sm text-slate-500">No quiz content in this view.</div>
              )}
            </div>
          </div>
        ) : (
          <div className="text-sm text-slate-600">No generated content yet. Use Lesson AI / Quiz AI.</div>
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
    </InstructorPageFrame>
  );
}

