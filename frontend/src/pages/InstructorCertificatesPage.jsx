import { useEffect, useMemo, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import Pagination from "../components/ui/Pagination";
import { Input, Select } from "../components/ui/Field";
import { useToast } from "../components/ui/Toast.jsx";
import InstructorPageFrame from "../components/instructor/InstructorPageFrame";

function statusTone(status) {
  if (status === "approved") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "rejected") return "bg-rose-50 text-rose-700 border-rose-200";
  if (status === "pending") return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-slate-100 text-slate-700 border-slate-200";
}

function weightingLabel(w) {
  const q = Number(w?.quizPercent ?? 70);
  const p = Number(w?.projectPercent ?? 30);
  return `Quiz ${q}% + project ${p}%`;
}

function approvalToastMessage(res, approve) {
  if (!approve) return "Certificate rejected.";
  if (!res || typeof res !== "object") return "Certificate approved.";
  if (res.overallForCertificate == null && res.bestQuizScore == null) return "Certificate approved.";
  const overall = Number(res.overallForCertificate ?? 0);
  const pass = Number(res.passMark ?? 70);
  const quiz = Number(res.bestQuizScore ?? 0);
  const proj = Number(res.bestProjectScore ?? 0);
  return `Approved: overall ${overall.toFixed(0)}% (pass mark ${pass}%). Best quiz total ${quiz.toFixed(1)}/100 · best project ${proj.toFixed(0)}%.`;
}

function errorToastExtra(data) {
  if (!data || typeof data !== "object") return "";
  if (!Number.isFinite(Number(data.overallForCertificate))) return "";
  const overall = Number(data.overallForCertificate);
  const pass = Number(data.passMark ?? 70);
  const quiz = Number(data.bestQuizScore ?? 0);
  const proj = Number(data.bestProjectScore ?? 0);
  return ` Scores: overall ${overall.toFixed(0)}% vs pass ${pass}%. Quiz ${quiz.toFixed(1)}/100 · project ${proj.toFixed(0)}%.`;
}

export default function InstructorCertificatesPage() {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [reviewingKey, setReviewingKey] = useState("");
  const [error, setError] = useState("");
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1 } });
  const [reviewBanner, setReviewBanner] = useState(null);

  const load = async () => {
    try {
      setLoading(true);
      setError("");
      const { data: res } = await api.get("/catalog/instructor/certificate-requests", {
        params: { page, limit: 10, q, status }
      });
      setData(res);
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to load certificate requests.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [page, q, status]);

  const reviewCertificate = async (item, approve) => {
    const key = `${item.trackId}-${item.enrollmentId}`;
    try {
      setReviewingKey(key);
      const { data: res } = await api.put(`/catalog/tracks/${item.trackId}/enrollments/${item.enrollmentId}/certificate`, { approve });
      toast.push({
        variant: "success",
        title: approve ? "Certificate approved" : "Certificate rejected",
        message: approvalToastMessage(res, approve)
      });
      setReviewBanner({
        approve,
        trackTitle: item.trackTitle,
        learnerName: item.learnerName,
        learnerEmail: item.learnerEmail,
        enrollmentId: item.enrollmentId,
        ...res
      });
      await load();
    } catch (e) {
      const d = e?.response?.data;
      const msg = d?.message || e.message || "Review failed";
      toast.push({
        variant: "error",
        title: "Review failed",
        message: msg + errorToastExtra(d)
      });
    } finally {
      setReviewingKey("");
    }
  };

  const stats = useMemo(() => {
    const items = Array.isArray(data?.items) ? data.items : [];
    return {
      total: data?.pagination?.totalItems ?? items.length,
      pending: items.filter((x) => x.certificateStatus === "pending").length,
      approved: items.filter((x) => x.certificateStatus === "approved").length,
      eligible: items.filter((x) => x.eligibleByScore).length
    };
  }, [data]);

  return (
    <InstructorPageFrame
      title="Certificates approval"
      description="Review learner completion and score details, then approve certificates that become instantly available in learner certificates."
      badge="Certificates"
      stats={[
        { label: "Total requests", value: stats.total },
        { label: "Pending", value: stats.pending },
        { label: "Approved", value: stats.approved },
        { label: "Eligible by score", value: stats.eligible }
      ]}
    >
      <Card className="p-4 shadow-sm ring-1 ring-slate-100">
        <div className="grid gap-3 md:grid-cols-3">
          <Input value={q} onChange={(e) => { setPage(1); setQ(e.target.value); }} placeholder="Search learner, email, or track..." />
          <Select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}>
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="not_required">Not required</option>
          </Select>
          <Button variant="secondary" onClick={load}>Refresh</Button>
        </div>
      </Card>

      {reviewBanner ? (
        <Card className="border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 p-4 shadow-sm ring-1 ring-emerald-100">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                Last action · {reviewBanner.approve ? "Approved" : "Rejected"}
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-900">{reviewBanner.trackTitle}</div>
              <div className="text-xs text-slate-600">
                {reviewBanner.learnerName} · {reviewBanner.learnerEmail} · Enrollment #{reviewBanner.enrollmentId}
              </div>
              {reviewBanner.approve && reviewBanner.overallForCertificate != null ? (
                <dl className="mt-3 grid max-w-xl grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">Overall</dt>
                    <dd className="font-semibold text-emerald-950">{Number(reviewBanner.overallForCertificate).toFixed(1)}%</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">Pass mark</dt>
                    <dd className="font-semibold text-emerald-950">{Number(reviewBanner.passMark ?? 70)}%</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">Best quiz</dt>
                    <dd className="font-semibold text-emerald-950">{Number(reviewBanner.bestQuizScore ?? 0).toFixed(1)} / 100</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">Best project</dt>
                    <dd className="font-semibold text-emerald-950">{Number(reviewBanner.bestProjectScore ?? 0).toFixed(1)}%</dd>
                  </div>
                </dl>
              ) : null}
              {reviewBanner.scoreWeighting ? (
                <p className="mt-2 text-xs text-emerald-900/90">
                  Weighting used: {weightingLabel(reviewBanner.scoreWeighting)}.
                </p>
              ) : null}
            </div>
            <Button size="sm" variant="secondary" onClick={() => setReviewBanner(null)}>
              Dismiss
            </Button>
          </div>
        </Card>
      ) : null}

      <Card className="p-5 shadow-sm ring-1 ring-slate-100">
        {loading ? (
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <Spinner />
            Loading certificate requests...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div>
        ) : data.items.length ? (
          <div className="space-y-3">
            {data.items.map((item) => {
              const key = `${item.trackId}-${item.enrollmentId}`;
              const isBusy = reviewingKey === key;
              const w = item.scoreWeighting || { quizPercent: 70, projectPercent: 30 };
              return (
                <div key={key} className="overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 shadow-sm ring-1 ring-slate-900/[0.03]">
                  <div className="h-1 bg-gradient-to-r from-emerald-700 via-amber-400 to-teal-700" aria-hidden />
                  <div className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{item.trackTitle}</div>
                      <div className="mt-1 text-xs text-slate-500">
                        {item.learnerName} · {item.learnerEmail}
                      </div>
                    </div>
                    <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${statusTone(item.certificateStatus)}`}>
                      {item.certificateStatus}
                    </span>
                  </div>

                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <div className="text-[11px] uppercase tracking-wide text-slate-500">Progress</div>
                      <div className="mt-1 text-sm font-semibold text-slate-900">{Math.round(Number(item.progressPercent || 0))}%</div>
                      <div className="text-xs text-slate-500">{item.completedTopics}/{item.totalTopics} topics done</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <div className="text-[11px] uppercase tracking-wide text-slate-500">Best quiz total</div>
                      <div className="mt-1 text-sm font-semibold text-slate-900">{Number(item.bestQuizScore || 0).toFixed(1)} / 100</div>
                      <div className="text-xs text-slate-500">Highest attempt combined score</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <div className="text-[11px] uppercase tracking-wide text-slate-500">Best project score</div>
                      <div className="mt-1 text-sm font-semibold text-slate-900">{Number(item.bestProjectScore || 0).toFixed(1)}%</div>
                      <div className="text-xs text-slate-500">Best topic (AI or manual)</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <div className="text-[11px] uppercase tracking-wide text-slate-500">Quiz attempts</div>
                      <div className="mt-1 text-sm font-semibold text-slate-900">{item.quizAttempts}</div>
                      <div className="text-xs text-slate-500">
                        {item.eligibleByScore ? "Meets score for approval" : "Below track pass mark"}
                      </div>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                      <div className="text-[11px] uppercase tracking-wide text-emerald-700">Overall (certificate)</div>
                      <div className="mt-1 text-sm font-semibold text-emerald-900">{Number(item.overallForCertificate || 0).toFixed(1)}%</div>
                      <div className="text-xs text-emerald-800">{weightingLabel(w)}</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <div className="text-[11px] uppercase tracking-wide text-slate-500">Track pass mark</div>
                      <div className="mt-1 text-sm font-semibold text-slate-900">{Number(item.passMark || 70)}%</div>
                      <div className="text-xs text-slate-500">Edit under My tracks if needed</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3 sm:col-span-2 lg:col-span-1">
                      <div className="text-[11px] uppercase tracking-wide text-slate-500">Completed at</div>
                      <div className="mt-1 text-sm font-semibold text-slate-900">
                        {item.completedAt ? new Date(item.completedAt).toLocaleDateString() : "-"}
                      </div>
                      <div className="text-xs text-slate-500">Enrollment #{item.enrollmentId}</div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button onClick={() => reviewCertificate(item, true)} disabled={isBusy}>
                      {isBusy ? "Saving..." : "Approve certificate"}
                    </Button>
                    <Button variant="secondary" onClick={() => reviewCertificate(item, false)} disabled={isBusy}>
                      Reject
                    </Button>
                  </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-sm text-slate-600">No certificate requests found.</div>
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
