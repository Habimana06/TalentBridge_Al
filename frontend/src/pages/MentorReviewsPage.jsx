import { useEffect, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import Pagination from "../components/ui/Pagination";
import InstructorPageFrame from "../components/instructor/InstructorPageFrame";
import { Input } from "../components/ui/Field";

export default function MentorReviewsPage() {
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1 } });
  const [assessingKey, setAssessingKey] = useState("");
  const [assessments, setAssessments] = useState({});
  const [scoreSavingKey, setScoreSavingKey] = useState("");
  const [manualInputs, setManualInputs] = useState({});

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const res = await api.get("/catalog/instructor/project-submissions", { params: { page, limit: 8 } });
        if (!alive) return;
        setData(res.data);
      } catch (e) {
        if (!alive) return;
        setError(e?.response?.data?.message || e.message || "Failed to load project submissions");
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [page]);

  const reloadSubmissions = async () => {
    const res = await api.get("/catalog/instructor/project-submissions", { params: { page, limit: 8 } });
    setData(res.data);
  };

  const runAssessment = async (item) => {
    const key = `${item.trackId}-${item.enrollmentId}-${item.topicIndex}`;
    try {
      setAssessingKey(key);
      const { data: res } = await api.post(
        `/catalog/tracks/${item.trackId}/enrollments/${item.enrollmentId}/topics/${item.topicIndex}/project-assess`
      );
      setAssessments((prev) => ({ ...prev, [key]: res }));
      await reloadSubmissions();
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Assessment failed");
    } finally {
      setAssessingKey("");
    }
  };

  const saveManualProjectScore = async (r) => {
    const key = `${r.trackId}-${r.enrollmentId}-${r.topicIndex}`;
    const raw = manualInputs[key];
    const num = raw === "" || raw == null ? NaN : Number(raw);
    if (!Number.isFinite(num) || num < 0 || num > 100) {
      setError("Enter a manual project score between 0 and 100.");
      return;
    }
    try {
      setScoreSavingKey(key);
      setError("");
      await api.put(
        `/catalog/tracks/${r.trackId}/enrollments/${r.enrollmentId}/topics/${r.topicIndex}/project-score`,
        { manualPercent: num }
      );
      await reloadSubmissions();
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Could not save manual score");
    } finally {
      setScoreSavingKey("");
    }
  };

  const useAiProjectScore = async (r) => {
    const key = `${r.trackId}-${r.enrollmentId}-${r.topicIndex}`;
    try {
      setScoreSavingKey(key);
      setError("");
      await api.put(
        `/catalog/tracks/${r.trackId}/enrollments/${r.enrollmentId}/topics/${r.topicIndex}/project-score`,
        { useAiScore: true }
      );
      await reloadSubmissions();
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Could not switch to AI score");
    } finally {
      setScoreSavingKey("");
    }
  };

  return (
    <InstructorPageFrame
      title="My code reviews"
      description="Run AI review, then optionally set a manual project score or revert to the AI score. Combined quiz + project feeds certificate eligibility using each track's pass mark (edit under My tracks)."
      badge="Reviews"
      stats={[
        { label: "Project submissions", value: data?.pagination?.totalItems ?? data.items.length },
        { label: "Page", value: page }
      ]}
    >

      <Card className="p-5 shadow-sm ring-1 ring-slate-100">
        {loading ? (
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <Spinner />
            Loading…
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div>
        ) : data.items.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {data.items.map((r) => {
              const key = `${r.trackId}-${r.enrollmentId}-${r.topicIndex}`;
              const ai = assessments[key] || null;
              const paList = r.projectAssessment || {};
              const grade = ai?.grade || paList.grade || null;
              const manual =
                String(paList.scoreSource || "") === "manual" && Number.isFinite(Number(paList.instructorProjectPercent))
                  ? Number(paList.instructorProjectPercent)
                  : null;
              const overall = Number.isFinite(manual) ? manual : Number(grade?.overallPercent || r.projectScore || 0);
              const scoreSourceLabel = String(paList.scoreSource || "") === "manual" ? "Manual" : "AI";
              const passMark = Number(r.passMark || 70);
              const review = ai?.review || paList.review || null;
              const tone =
                overall >= passMark ? "good" : overall >= 50 ? "warn" : "bad";
              const toneClass =
                tone === "good"
                  ? "bg-emerald-100 text-emerald-700 border-emerald-200"
                  : tone === "warn"
                    ? "bg-amber-100 text-amber-700 border-amber-200"
                    : "bg-rose-100 text-rose-700 border-rose-200";
              return (
              <div key={key} className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{r.learnerName} - {r.topicTitle}</div>
                    <div className="text-xs text-slate-500">{r.trackTitle}</div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${toneClass}`}
                    >
                      Project score {overall}% ({scoreSourceLabel})
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      Progress {Math.round(Number(r.progressPercent || 0))}%
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      Quiz best {Number(r.bestQuizScore || 0)}%
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      Project {Number(r.projectScore || 0)}%
                    </span>
                  </div>
                </div>
                <div className="mt-2 text-xs text-slate-600">
                  <span className="font-medium text-slate-700">Project link</span>
                  {r.projectUrl ? (
                    <div className="mt-1 break-all rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-mono text-[11px] text-slate-800">
                      <a
                        href={String(r.projectUrl)}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-emerald-700 underline hover:text-emerald-800"
                        title={String(r.projectUrl)}
                      >
                        {String(r.projectUrl).length > 72 ? `${String(r.projectUrl).slice(0, 72)}…` : String(r.projectUrl)}
                      </a>
                    </div>
                  ) : (
                    <span className="ml-1 text-slate-500"> — not provided (learner must submit a URL on the project step)</span>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <Button size="sm" variant="secondary" onClick={() => runAssessment(r)} disabled={assessingKey === key}>
                    {assessingKey === key ? "Analyzing..." : "Run AI review & grade"}
                  </Button>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      className="w-24 text-sm"
                      placeholder="0–100"
                      value={manualInputs[key] ?? (Number.isFinite(manual) ? String(manual) : "")}
                      onChange={(e) => setManualInputs((m) => ({ ...m, [key]: e.target.value }))}
                    />
                    <Button
                      size="sm"
                      onClick={() => saveManualProjectScore(r)}
                      disabled={scoreSavingKey === key || assessingKey === key}
                    >
                      {scoreSavingKey === key ? "Saving…" : "Save manual mark"}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => useAiProjectScore(r)}
                      disabled={scoreSavingKey === key || assessingKey === key}
                    >
                      Use AI score
                    </Button>
                  </div>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-700">Strengths</div>
                    <ul className="mt-1 list-disc pl-5 text-xs text-slate-700">
                      {(review?.strengths || []).slice(0, 6).map((x, idx) => (
                        <li key={idx}>{String(x)}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-700">Weaknesses</div>
                    <ul className="mt-1 list-disc pl-5 text-xs text-slate-700">
                      {(review?.weaknesses || []).slice(0, 6).map((x, idx) => (
                        <li key={idx}>{String(x)}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-700">Improvements</div>
                    <ul className="mt-1 list-disc pl-5 text-xs text-slate-700">
                      {(review?.improvements || []).slice(0, 6).map((x, idx) => (
                        <li key={idx}>{String(x)}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {grade ? (
                  <div className="mt-3 grid gap-2 sm:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-2 text-[11px]">
                      <div className="font-semibold text-slate-700">Technical</div>
                      <div className="mt-0.5 font-bold text-slate-900">{Number(grade?.technicalScore || 0)}%</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-2 text-[11px]">
                      <div className="font-semibold text-slate-700">Clean code</div>
                      <div className="mt-0.5 font-bold text-slate-900">{Number(grade?.cleanCodeScore || 0)}%</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-2 text-[11px]">
                      <div className="font-semibold text-slate-700">Docs</div>
                      <div className="mt-0.5 font-bold text-slate-900">{Number(grade?.documentationScore || 0)}%</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-2 text-[11px]">
                      <div className="font-semibold text-slate-700">Innovation</div>
                      <div className="mt-0.5 font-bold text-slate-900">{Number(grade?.innovationScore || 0)}%</div>
                    </div>
                  </div>
                ) : null}

                {review?.finalSummary ? (
                  <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700">
                    <div className="font-semibold text-slate-900">Final summary</div>
                    <div className="mt-1 whitespace-pre-wrap">{String(review.finalSummary)}</div>
                  </div>
                ) : null}

                {String(ai?.aiComment || grade?.comment || "").trim() ? (
                  <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                    <div className="font-semibold">AI suggested comment</div>
                    <div className="mt-1 whitespace-pre-wrap">{String(ai?.aiComment || grade?.comment)}</div>
                  </div>
                ) : null}

                {r.codeSnippet ? (
                  <details className="mt-3 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700">
                    <summary className="cursor-pointer font-semibold text-slate-900">View submitted code snippet</summary>
                    <pre className="mt-2 max-h-64 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-2 text-[11px] text-slate-700">
                      {String(r.codeSnippet || "")}
                    </pre>
                  </details>
                ) : null}

                {Array.isArray(review?.stepByStepExplanation) && review.stepByStepExplanation.length ? (
                  <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900">
                    <div className="font-semibold">Step-by-step AI analysis</div>
                    <ol className="mt-1 list-decimal pl-4">
                      {review.stepByStepExplanation.slice(0, 10).map((s, idx) => <li key={idx}>{String(s)}</li>)}
                    </ol>
                  </div>
                ) : null}
              </div>
            )})}
          </div>
        ) : (
          <div className="text-sm text-slate-600">No project submissions yet.</div>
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

