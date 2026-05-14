import { useEffect, useMemo, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import { Input, Textarea } from "../components/ui/Field";
import { useToast } from "../components/ui/Toast.jsx";
import EmployerPageFrame from "../components/employer/EmployerPageFrame";

export default function EmployerCandidatesPage() {
  const toast = useToast();
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [candidateFilter, setCandidateFilter] = useState({ q: "", status: "", minScore: 0 });

  const selectedJob = useMemo(() => jobs.find((x) => x.id === selectedJobId) || null, [jobs, selectedJobId]);
  const filteredCandidates = useMemo(() => {
    const q = candidateFilter.q.trim().toLowerCase();
    return candidates.filter((c) => {
      const nameEmail = `${c.name || ""} ${c.email || ""}`.toLowerCase();
      const statusOk = !candidateFilter.status || String(c.status || "applied") === candidateFilter.status;
      const scoreOk = Number(c.aiMatchScore || 0) >= Number(candidateFilter.minScore || 0);
      const qOk = !q || nameEmail.includes(q);
      return statusOk && scoreOk && qOk;
    });
  }, [candidates, candidateFilter]);
  const avgScore = filteredCandidates.length
    ? Math.round(filteredCandidates.reduce((s, c) => s + Number(c.aiMatchScore || 0), 0) / filteredCandidates.length)
    : 0;
  const shortlistedCount = filteredCandidates.filter((c) => String(c.status || "applied") === "shortlisted").length;

  const loadJobs = async () => {
    try {
      setLoadingJobs(true);
      const { data } = await api.get("/catalog/my-opportunities", { params: { page: 1, limit: 50 } });
      const items = data?.items || [];
      setJobs(items);
      if (!selectedJobId && items.length) setSelectedJobId(items[0].id);
    } catch (e) {
      toast.push({ variant: "error", title: "Jobs load failed", message: e?.response?.data?.message || e.message });
    } finally {
      setLoadingJobs(false);
    }
  };

  const loadCandidates = async (jobId) => {
    if (!jobId) return;
    try {
      setLoadingCandidates(true);
      const { data } = await api.get(`/catalog/opportunities/${jobId}/candidates`);
      setCandidates(data?.items || []);
    } catch (e) {
      toast.push({ variant: "error", title: "Candidates load failed", message: e?.response?.data?.message || e.message });
      setCandidates([]);
    } finally {
      setLoadingCandidates(false);
    }
  };

  useEffect(() => {
    loadJobs();
  }, []);

  useEffect(() => {
    if (selectedJobId) loadCandidates(selectedJobId);
  }, [selectedJobId]);

  const aiMatch = async (applicationId) => {
    if (!selectedJobId) return;
    try {
      const { data } = await api.post(`/catalog/opportunities/${selectedJobId}/candidates/${applicationId}/ai-match`);
      setCandidates((prev) =>
        prev.map((c) =>
          c.id === applicationId
            ? { ...c, aiMatchScore: Number(data.score || 0), aiAnalysis: data.analysis || c.aiAnalysis || null }
            : c
        )
      );
      toast.push({ variant: "success", title: "Candidate analyzed" });
    } catch (e) {
      toast.push({ variant: "error", title: "AI match failed", message: e?.response?.data?.message || e.message });
    }
  };

  const reply = async (applicationId, status, employerReply, opts = {}) => {
    if (!selectedJobId) return;
    try {
      await api.put(`/catalog/opportunities/${selectedJobId}/candidates/${applicationId}/reply`, {
        status,
        employerReply,
        useAiEmail: opts.useAiEmail !== false,
        startDate: opts.startDate || "",
        nextStep: opts.nextStep || ""
      });
      toast.push({ variant: "success", title: "Reply saved" });
      await loadCandidates(selectedJobId);
    } catch (e) {
      toast.push({ variant: "error", title: "Reply failed", message: e?.response?.data?.message || e.message });
    }
  };

  return (
    <EmployerPageFrame
      title="Candidates"
      description="Review applicants, run AI match scoring, and manage responses in a single modern panel."
      badge="Candidates"
      stats={[
        { label: "Posted jobs", value: jobs.length },
        { label: "Visible candidates", value: filteredCandidates.length },
        { label: "Avg AI match", value: `${avgScore}%` },
        { label: "Shortlisted", value: shortlistedCount }
      ]}
    >
      <div className="grid gap-6 xl:grid-cols-[1fr_2fr]">
        <Card className="p-5 shadow-sm ring-1 ring-slate-100">
          <div className="text-sm font-semibold">Posted jobs</div>
          <div className="mt-3 space-y-2">
            {loadingJobs ? (
              <div className="flex items-center gap-3 text-sm text-slate-600">
                <Spinner />
                Loading jobs...
              </div>
            ) : jobs.length ? (
              jobs.map((j) => (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => setSelectedJobId(j.id)}
                  className={`w-full rounded-xl border px-3 py-2 text-left text-sm ${
                    j.id === selectedJobId ? "border-amber-400 bg-amber-50" : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div className="font-semibold">{j.title}</div>
                  <div className="text-xs text-slate-500">
                    {j.appliedCount || 0} applied · {j.viewCount || 0} views
                  </div>
                </button>
              ))
            ) : (
              <div className="text-sm text-slate-600">No jobs posted yet.</div>
            )}
          </div>
        </Card>
        <Card className="p-5 shadow-sm ring-1 ring-slate-100">
          <div className="text-sm font-semibold">Candidates {selectedJob ? `for ${selectedJob.title}` : ""}</div>
          <div className="mt-3 grid gap-3 md:grid-cols-[1fr_180px_180px_auto]">
            <Input placeholder="Search name/email" value={candidateFilter.q} onChange={(e) => setCandidateFilter((f) => ({ ...f, q: e.target.value }))} />
            <select className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm" value={candidateFilter.status} onChange={(e) => setCandidateFilter((f) => ({ ...f, status: e.target.value }))}>
              <option value="">All statuses</option>
              <option value="applied">Applied</option>
              <option value="reviewed">Reviewed</option>
              <option value="shortlisted">Shortlisted</option>
              <option value="rejected">Rejected</option>
              <option value="hired">Hired</option>
            </select>
            <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3">
              <span className="text-xs text-slate-500">Min AI</span>
              <input type="number" min={0} max={100} value={candidateFilter.minScore} onChange={(e) => setCandidateFilter((f) => ({ ...f, minScore: Number(e.target.value || 0) }))} className="h-8 w-full border-0 bg-transparent text-sm outline-none" />
            </div>
            <Button variant="secondary" onClick={() => setCandidateFilter({ q: "", status: "", minScore: 0 })}>Reset</Button>
          </div>
          <div className="mt-4">
            {!selectedJob ? (
              <div className="text-sm text-slate-600">Select a posted job to view candidates.</div>
            ) : loadingCandidates ? (
              <div className="flex items-center gap-3 text-sm text-slate-600">
                <Spinner />
                Loading candidates...
              </div>
            ) : filteredCandidates.length ? (
              <div className="grid gap-3">
                {filteredCandidates.map((c) => (
                  <div key={c.id} className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-4 shadow-sm">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="text-sm font-semibold">{c.name}</div>
                        <div className="text-xs text-slate-500">{c.email}</div>
                        <div className="mt-1 text-xs text-slate-600">Status: {c.status || "applied"}</div>
                      </div>
                  <div className={`rounded-full px-2 py-1 text-xs font-semibold ${Number(c.aiMatchScore || 0) >= 75 ? "bg-emerald-100 text-emerald-700" : Number(c.aiMatchScore || 0) >= 50 ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-700"}`}>
                    AI Match: {Math.round(Number(c.aiMatchScore || 0))}%
                  </div>
                    </div>
                    {c.coverLetter ? <div className="mt-3 text-xs text-slate-700">{c.coverLetter}</div> : null}
                    {c.applicationAnswers && Object.keys(c.applicationAnswers).length ? (
                      <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
                        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Application answers</div>
                        <div className="grid gap-2">
                          {Object.entries(c.applicationAnswers).map(([k, v]) => (
                            <div key={k} className="text-xs">
                              <span className="font-semibold text-slate-700">{k}:</span>{" "}
                              <span className="text-slate-600 whitespace-pre-wrap">{String(v || "-")}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600">
                      {c.cvFileName ? <span>CV: <span className="font-semibold text-slate-700">{c.cvFileName}</span></span> : <span>CV: not uploaded</span>}
                      {c.coverLetterFileName ? <span>Cover Letter File: <span className="font-semibold text-slate-700">{c.coverLetterFileName}</span></span> : null}
                    </div>
                    {c.aiAnalysis ? (
                      <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50 p-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700">AI analysis</div>
                        <div className="mt-1 text-xs text-indigo-900">
                          <strong>Score:</strong> {Math.round(Number(c.aiAnalysis.score || c.aiMatchScore || 0))}%
                        </div>
                        <div className="mt-1 text-xs text-indigo-900">
                          <strong>Suggestion:</strong> {c.aiAnalysis.suggestion || "-"}
                        </div>
                        <div className="mt-1 text-xs text-indigo-900">
                          <strong>Candidate expected salary:</strong>{" "}
                          {c.aiAnalysis.candidateExpectedSalary ? Number(c.aiAnalysis.candidateExpectedSalary).toLocaleString() : "-"}
                        </div>
                        <div className="mt-1 text-xs text-indigo-900">
                          <strong>Recommended salary range:</strong>{" "}
                          {c.aiAnalysis.recommendedSalaryRange
                            ? `${Number(c.aiAnalysis.recommendedSalaryRange.min || 0).toLocaleString()} - ${Number(c.aiAnalysis.recommendedSalaryRange.max || 0).toLocaleString()}`
                            : "-"}
                        </div>
                        <div className="mt-1 text-xs text-indigo-900">
                          <strong>Tag match:</strong> {Number(c.aiAnalysis.tagsMatched?.length || 0)}/{Number(c.aiAnalysis.tagsTotal || 0)}
                        </div>
                        <div className="mt-1 text-xs text-indigo-900">
                          <strong>Strengths:</strong> {(c.aiAnalysis.strengths || []).join(", ") || "-"}
                        </div>
                        <div className="mt-1 text-xs text-indigo-900">
                          <strong>Improvement areas:</strong> {(c.aiAnalysis.improvementAreas || []).join(", ") || "-"}
                        </div>
                      </div>
                    ) : null}
                    <div className="mt-3 grid gap-2 md:grid-cols-[auto_auto_1fr_auto]">
                      <Button size="sm" variant="secondary" onClick={() => aiMatch(c.id)}>Run full AI analysis</Button>
                      <select className="h-9 rounded-xl border border-slate-300 bg-white px-2 text-sm" defaultValue={c.status || "reviewed"} onChange={(e) => setCandidates((prev) => prev.map((x) => (x.id === c.id ? { ...x, status: e.target.value } : x)))}>
                        <option value="reviewed">Reviewed</option>
                        <option value="shortlisted">Shortlisted</option>
                        <option value="rejected">Rejected</option>
                        <option value="hired">Hired</option>
                      </select>
                      <Textarea rows={1} placeholder="Reply to candidate..." defaultValue={c.employerReply || ""} onChange={(e) => setCandidates((prev) => prev.map((x) => (x.id === c.id ? { ...x, employerReply: e.target.value } : x)))} />
                      <Button
                        size="sm"
                        onClick={() =>
                          reply(c.id, c.status || "reviewed", c.employerReply || "", {
                            useAiEmail: c.useAiEmail !== false,
                            startDate: c.startDate || "",
                            nextStep: c.nextStep || ""
                          })
                        }
                      >
                        Save + notify
                      </Button>
                    </div>
                    <div className="mt-2 grid gap-2 md:grid-cols-[220px_1fr]">
                      <label className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={c.useAiEmail !== false}
                          onChange={(e) =>
                            setCandidates((prev) => prev.map((x) => (x.id === c.id ? { ...x, useAiEmail: e.target.checked } : x)))
                          }
                        />
                        Use AI email template
                      </label>
                      {String(c.status || "reviewed") === "hired" ? (
                        <Input
                          placeholder="Start date (e.g., 2026-06-01)"
                          value={c.startDate || ""}
                          onChange={(e) =>
                            setCandidates((prev) => prev.map((x) => (x.id === c.id ? { ...x, startDate: e.target.value } : x)))
                          }
                        />
                      ) : String(c.status || "reviewed") === "shortlisted" ? (
                        <Input
                          placeholder="Next step (e.g., Interview on Monday 10:00 AM)"
                          value={c.nextStep || ""}
                          onChange={(e) =>
                            setCandidates((prev) => prev.map((x) => (x.id === c.id ? { ...x, nextStep: e.target.value } : x)))
                          }
                        />
                      ) : (
                        <div className="text-xs text-slate-500">
                          Tip: choose <span className="font-semibold">Hired</span> to add start date, or <span className="font-semibold">Shortlisted</span> to add next step.
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-sm text-slate-600">{candidates.length ? "No candidates match current filters." : "No candidates applied yet."}</div>
            )}
          </div>
        </Card>
      </div>
    </EmployerPageFrame>
  );
}
