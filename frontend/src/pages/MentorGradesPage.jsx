import { useEffect, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import Pagination from "../components/ui/Pagination";
import InstructorPageFrame from "../components/instructor/InstructorPageFrame";

export default function MentorGradesPage() {
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1 } });
  const [assessingKey, setAssessingKey] = useState("");
  const [assessments, setAssessments] = useState({});

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const res = await api.get("/catalog/instructor/project-submissions", { params: { page, limit: 10 } });
        if (!alive) return;
        setData(res.data);
      } catch (e) {
        if (!alive) return;
        setError(e?.response?.data?.message || e.message || "Failed to load project grades");
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [page]);

  const runAssessment = async (item) => {
    const key = `${item.trackId}-${item.enrollmentId}-${item.topicIndex}`;
    try {
      setAssessingKey(key);
      const { data: res } = await api.post(
        `/catalog/tracks/${item.trackId}/enrollments/${item.enrollmentId}/topics/${item.topicIndex}/project-assess`
      );
      setAssessments((prev) => ({ ...prev, [key]: res }));
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Assessment failed");
    } finally {
      setAssessingKey("");
    }
  };

  return (
    <InstructorPageFrame
      title="Project grades"
      description="View project grade cards per learner and topic with AI scoring breakdown, submission link, and final marks."
      badge="Grades"
      stats={[
        { label: "Project records", value: data?.pagination?.totalItems ?? data.items.length },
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
            {data.items.map((x) => {
              const key = `${x.trackId}-${x.enrollmentId}-${x.topicIndex}`;
              const ai = assessments[key] || x.projectAssessment || null;
              const grade = ai?.grade || ai?.projectAssessment?.grade || null;
              return (
                <div key={key} className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{x.learnerName} - {x.topicTitle}</div>
                      <div className="text-xs text-slate-500">{x.trackTitle}</div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <div className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                        Overall {Number(grade?.overallPercent || x.projectScore || 0)}%
                      </div>
                      <div className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                        Progress {Math.round(Number(x.progressPercent || 0))}%
                      </div>
                    </div>
                  </div>
                <div className="mt-2 text-xs text-slate-600">
                  <span className="font-medium text-slate-700">Submission link</span>
                  {x.projectUrl ? (
                    <div className="mt-1 break-all rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-mono text-[11px] text-slate-800">
                      <a
                        href={String(x.projectUrl)}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-emerald-700 underline hover:text-emerald-800"
                        title={String(x.projectUrl)}
                      >
                        {String(x.projectUrl).length > 72 ? `${String(x.projectUrl).slice(0, 72)}…` : String(x.projectUrl)}
                      </a>
                    </div>
                  ) : (
                    <span className="ml-1 text-slate-500"> — not provided</span>
                  )}
                </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg border border-slate-200 bg-white px-2 py-1">Quiz best: {Number(x.bestQuizScore || 0)}%</div>
                    <div className="rounded-lg border border-slate-200 bg-white px-2 py-1">Project: {Number(grade?.overallPercent || x.projectScore || 0)}%</div>
                    <div className="rounded-lg border border-slate-200 bg-white px-2 py-1">Overall: {Number(x.overallScore || 0)}%</div>
                    <div className="rounded-lg border border-slate-200 bg-white px-2 py-1">Pass mark: {Number(x.passMark || 70)}%</div>
                  </div>
                  {grade ? (
                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-slate-100 px-2 py-1">Technical: {Number(grade.technicalScore || 0)}%</div>
                      <div className="rounded-lg bg-slate-100 px-2 py-1">Clean code: {Number(grade.cleanCodeScore || 0)}%</div>
                      <div className="rounded-lg bg-slate-100 px-2 py-1">Docs: {Number(grade.documentationScore || 0)}%</div>
                      <div className="rounded-lg bg-slate-100 px-2 py-1">Innovation: {Number(grade.innovationScore || 0)}%</div>
                    </div>
                  ) : null}
                {grade?.recommendation ? (
                  <div className="mt-2 text-xs font-semibold text-slate-700">
                    Recommendation: <span className="font-bold text-slate-900">{String(grade.recommendation)}</span>
                  </div>
                ) : null}
                {String(ai?.aiComment || grade?.comment || "").trim() ? (
                  <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                    <div className="font-semibold">AI comment</div>
                    <div className="mt-1 whitespace-pre-wrap">{String(ai?.aiComment || grade?.comment)}</div>
                  </div>
                ) : null}
                  <div className="mt-3">
                    <Button size="sm" variant="secondary" onClick={() => runAssessment(x)} disabled={assessingKey === key}>
                      {assessingKey === key ? "Analyzing..." : "Run AI review & grade"}
                    </Button>
                  </div>
                </div>
              );
            })}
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

