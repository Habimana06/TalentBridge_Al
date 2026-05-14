import { useEffect, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import { Input, Textarea } from "../components/ui/Field";
import Spinner from "../components/ui/Spinner";
import Pagination from "../components/ui/Pagination";
import EmployerPageFrame from "../components/employer/EmployerPageFrame";

export default function EmployerJobHistoryPage() {
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1 } });
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const [aiId, setAiId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const totalViews = (data.items || []).reduce((s, j) => s + Number(j.viewCount || 0), 0);
  const totalApplied = (data.items || []).reduce((s, j) => s + Number(j.appliedCount || 0), 0);

  const load = async (currentPage = page) => {
    const { data: res } = await api.get("/catalog/my-opportunities", { params: { page: currentPage, limit: 8 } });
    setData(res);
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const { data: res } = await api.get("/catalog/my-opportunities", { params: { page, limit: 8 } });
        if (!alive) return;
        setData(res);
      } catch (e) {
        if (!alive) return;
        setError(e?.response?.data?.message || e.message || "Failed to load job history");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [page]);

  const startEdit = (job) => {
    setEditingId(job.id);
    setDraft({
      id: job.id,
      title: job.title || "",
      company: job.company || "",
      companyIntro: job.companyIntro || "",
      location: job.location || "",
      type: job.type || "",
      description: job.description || "",
      tagsCsv: Array.isArray(job.tags) ? job.tags.join(", ") : ""
    });
  };

  const saveEdit = async () => {
    if (!draft?.id) return;
    try {
      setSavingId(draft.id);
      await api.put(`/catalog/opportunities/${draft.id}`, {
        title: draft.title,
        company: draft.company,
        companyIntro: draft.companyIntro,
        location: draft.location,
        type: draft.type,
        description: draft.description,
        tags: String(draft.tagsCsv || "")
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean)
      });
      setEditingId(null);
      setDraft(null);
      await load();
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to save edits");
    } finally {
      setSavingId(null);
    }
  };

  const enhanceWithAi = async () => {
    if (!draft?.id) return;
    try {
      setAiId(draft.id);
      const skills = String(draft.tagsCsv || "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      const { data } = await api.post("/ai/job-description", {
        title: draft.title,
        skills,
        experienceLevel: "2-4 years"
      });
      const payload = data?.payload || data || {};
      const responsibilities = Array.isArray(payload.responsibilities) ? payload.responsibilities : [];
      const qualifications = Array.isArray(payload.qualifications) ? payload.qualifications : [];
      const niceToHave = Array.isArray(payload.niceToHave) ? payload.niceToHave : [];
      const generatedDescription = [
        "Responsibilities:",
        ...responsibilities.map((x) => `- ${x}`),
        "",
        "Qualifications:",
        ...qualifications.map((x) => `- ${x}`),
        ...(niceToHave.length ? ["", "Nice to Have:", ...niceToHave.map((x) => `- ${x}`)] : [])
      ].join("\n");
      setDraft((prev) => ({
        ...prev,
        description: generatedDescription.trim() || prev.description
      }));
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "AI enhancement failed");
    } finally {
      setAiId(null);
    }
  };

  const deleteJob = async (id) => {
    try {
      setDeletingId(id);
      await api.delete(`/catalog/opportunities/${id}`);
      if (editingId === id) {
        setEditingId(null);
        setDraft(null);
      }
      await load();
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to delete job");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <EmployerPageFrame
      title="Job history"
      description="Track role performance, edit job details, request AI improvements, and delete postings."
      badge="History"
      stats={[
        { label: "Total jobs", value: data?.pagination?.totalItems ?? data.items?.length ?? 0 },
        { label: "Page views", value: totalViews },
        { label: "Applications", value: totalApplied },
        { label: "Editing", value: editingId ? "Yes" : "No" }
      ]}
    >
      <Card className="p-5 shadow-sm ring-1 ring-slate-100">
        {loading ? (
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <Spinner />
            Loading history...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div>
        ) : data.items?.length ? (
          <div className="grid gap-3">
            {data.items.map((j) => (
              <div key={j.id} className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-4 shadow-sm">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="text-sm font-semibold">{j.title}</div>
                    <div className="mt-1 text-xs text-slate-600">
                      {j.company} · {j.location} · {j.type}
                    </div>
                    <div className="mt-2">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                        String(j.status || "pending") === "approved"
                          ? "bg-emerald-100 text-emerald-700"
                          : String(j.status || "pending") === "rejected"
                            ? "bg-rose-100 text-rose-700"
                            : "bg-amber-100 text-amber-700"
                      }`}>
                        {j.status || "pending"}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500">{new Date(j.createdAt).toLocaleString()}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-white px-2 py-1 text-slate-700">Views: {Number(j.viewCount || 0)}</div>
                    <div className="rounded-lg bg-white px-2 py-1 text-slate-700">Applied: {Number(j.appliedCount || 0)}</div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onClick={() => startEdit(j)}>
                    Edit
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => deleteJob(j.id)} disabled={deletingId === j.id}>
                    {deletingId === j.id ? "Deleting..." : "Delete"}
                  </Button>
                </div>
                {editingId === j.id && draft ? (
                  <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
                    <div className="mb-3 rounded-lg border border-indigo-200 bg-indigo-50 p-2 text-xs text-indigo-900">
                      AI enhancement rewrites structured sections to improve screening quality.
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">Title</label>
                        <Input value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">Company</label>
                        <Input value={draft.company} onChange={(e) => setDraft((d) => ({ ...d, company: e.target.value }))} />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">Location</label>
                        <Input value={draft.location} onChange={(e) => setDraft((d) => ({ ...d, location: e.target.value }))} />
                      </div>
                      <div className="md:col-span-2">
                        <label className="mb-1 block text-xs font-medium text-slate-700">Company introduction</label>
                        <Textarea rows={3} value={draft.companyIntro} onChange={(e) => setDraft((d) => ({ ...d, companyIntro: e.target.value }))} />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">Type</label>
                        <Input value={draft.type} onChange={(e) => setDraft((d) => ({ ...d, type: e.target.value }))} />
                      </div>
                      <div className="md:col-span-2">
                        <label className="mb-1 block text-xs font-medium text-slate-700">Tags (comma separated)</label>
                        <Input value={draft.tagsCsv} onChange={(e) => setDraft((d) => ({ ...d, tagsCsv: e.target.value }))} />
                      </div>
                      <div className="md:col-span-2">
                        <label className="mb-1 block text-xs font-medium text-slate-700">Description</label>
                        <Textarea rows={6} value={draft.description} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} />
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="secondary" onClick={enhanceWithAi} disabled={aiId === j.id}>
                        {aiId === j.id ? "Enhancing..." : "Enhance with AI"}
                      </Button>
                      <Button size="sm" onClick={saveEdit} disabled={savingId === j.id}>
                        {savingId === j.id ? "Saving..." : "Save (send for re-approval)"}
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => { setEditingId(null); setDraft(null); }}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-sm text-slate-600">No jobs posted yet.</div>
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
    </EmployerPageFrame>
  );
}
