import { useEffect, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import Pagination from "../components/ui/Pagination";
import { Input, Select } from "../components/ui/Field";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../components/ui/Toast.jsx";

function normalizeFormFields(opportunity) {
  const fields = Array.isArray(opportunity?.applicationForm) ? opportunity.applicationForm : [];
  if (fields.length) return fields;
  return [
    {
      key: "motivation",
      label: "Why do you want this role?",
      type: "textarea",
      required: true,
      placeholder: "Share your motivation and fit."
    }
  ];
}

export default function OpportunitiesPage() {
  const { session } = useAuth();
  const toast = useToast();
  const role = session?.user?.role;
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1 } });
  const [applyingId, setApplyingId] = useState(null);
  const [appliedIds, setAppliedIds] = useState([]);
  const [openApplyId, setOpenApplyId] = useState(null);
  const [openDetailsId, setOpenDetailsId] = useState(null);
  const [applicationDrafts, setApplicationDrafts] = useState({});
  const [myApps, setMyApps] = useState([]);
  const [selectedAppId, setSelectedAppId] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const { data: res } = await api.get("/catalog/opportunities", { params: { page, limit: 6, q, type } });
        if (!alive) return;
        setData(res);
        if (role === "learner") {
          try {
            const { data: my } = await api.get("/catalog/my-opportunity-applications");
            if (!alive) return;
            const items = Array.isArray(my?.items) ? my.items : [];
            setMyApps(items);
            if (!selectedAppId && items.length) setSelectedAppId(items[0].applicationId);
            const appOppIds = items.map((x) => Number(x.opportunityId)).filter((n) => Number.isFinite(n));
            setAppliedIds(appOppIds);
          } catch {
            // ignore
          }
        }
      } catch (e) {
        if (!alive) return;
        setError(e?.response?.data?.message || e.message || "Failed to load opportunities");
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [page, q, type, role]);

  const apply = async (opportunity) => {
    const id = Number(opportunity.id);
    const draft = applicationDrafts[id] || {};
    const fields = normalizeFormFields(opportunity);
    for (const field of fields) {
      if (!field?.required) continue;
      const value = draft[field.key];
      if (value == null || String(value).trim() === "") {
        toast.push({ variant: "error", title: "Missing answer", message: `${field.label || field.key} is required.` });
        return;
      }
    }
    try {
      setApplyingId(id);
      const fd = new FormData();
      fd.append("coverLetter", String(draft.coverLetter || "").trim());
      fd.append(
        "answers",
        JSON.stringify(
          fields.reduce((acc, field) => {
            acc[field.key] = String(draft[field.key] || "");
            return acc;
          }, {})
        )
      );
      if (draft.cvFile) fd.append("cv", draft.cvFile);
      if (draft.coverLetterFile) fd.append("coverLetterFile", draft.coverLetterFile);
      await api.post(`/catalog/opportunities/${id}/apply`, fd, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      setAppliedIds((prev) => Array.from(new Set([...prev, Number(id)])));
      setOpenApplyId(null);
      try {
        const { data: my } = await api.get("/catalog/my-opportunity-applications");
        const items = Array.isArray(my?.items) ? my.items : [];
        setMyApps(items);
        if (!selectedAppId && items.length) setSelectedAppId(items[0].applicationId);
      } catch {}
      toast.push({ variant: "success", title: "Applied successfully" });
    } catch (e) {
      toast.push({ variant: "error", title: "Apply failed", message: e?.response?.data?.message || e.message });
    } finally {
      setApplyingId(null);
    }
  };

  const trackView = async (id) => {
    if (role !== "learner") return;
    try {
      await api.post(`/catalog/opportunities/${id}/view`);
    } catch {}
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Opportunities</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">Browse internships and jobs with filters and pagination.</p>
      </div>

      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_220px_auto]">
          <Input
            placeholder="Search title, company, location, tag..."
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
          />
          <Select
            value={type}
            onChange={(e) => {
              setPage(1);
              setType(e.target.value);
            }}
          >
            <option value="">All types</option>
            <option value="internship">Internship</option>
            <option value="full-time">Full-time</option>
            <option value="contract">Contract</option>
            <option value="apprenticeship">Apprenticeship</option>
          </Select>
          <Button
            variant="secondary"
            onClick={() => {
              setQ("");
              setType("");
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
          Loading opportunities...
        </div>
      ) : error ? (
        <Card className="p-4">
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm">{error}</div>
        </Card>
      ) : (
        <div className="grid gap-4">
          {data.items.map((o) => (
          <Card key={o.id} className="p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="text-sm font-semibold">{o.title}</div>
                <div className="mt-1 text-xs text-slate-500">
                  {o.company} · {o.location} · {o.type}
                </div>
                {o.description ? <div className="mt-2 text-xs text-slate-600">{o.description}</div> : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {o.tags.map((t) => (
                  <span
                    key={t}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>
            {role === "learner" ? (
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    trackView(o.id);
                    setOpenDetailsId((prev) => (prev === o.id ? null : o.id));
                  }}
                >
                  {openDetailsId === o.id ? "Close details" : "Open"}
                </Button>
                {Boolean(o.myApplicationStatus) || appliedIds.includes(Number(o.id)) ? (
                  <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700">
                    {o.myApplicationStatus ? String(o.myApplicationStatus).replace("_", " ") : "Applied"}
                  </span>
                ) : (
                  <Button size="sm" onClick={() => setOpenApplyId((prev) => (prev === o.id ? null : o.id))} disabled={applyingId === o.id}>
                    {openApplyId === o.id ? "Hide form" : "Apply"}
                  </Button>
                )}
              </div>
            ) : null}
            {openDetailsId === o.id ? (
              <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
                <div className="mb-3 text-sm font-semibold text-slate-900">{o.title}</div>
                <div className="space-y-3 text-sm text-slate-700">
                  <section>
                    <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Introduction to {o.company}</div>
                    <p>{o.companyIntro || `${o.company} is hiring for this role and looking for motivated candidates.`}</p>
                  </section>
                  <section>
                    <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">What you will be doing</div>
                    <p>{o.description || "Role responsibilities and expected impact will be shared by employer."}</p>
                  </section>
                  <section>
                    <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Qualifications</div>
                    <ul className="list-disc space-y-1 pl-5">
                      {(Array.isArray(o.tags) && o.tags.length ? o.tags : ["Strong communication", "Relevant experience"]).map((tag) => (
                        <li key={`${o.id}-${tag}`}>{tag}</li>
                      ))}
                    </ul>
                  </section>
                </div>
              </div>
            ) : null}
            {role === "learner" && openApplyId === o.id && !appliedIds.includes(Number(o.id)) ? (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-600">Application Form</div>
                <div className="grid gap-3">
                  {normalizeFormFields(o).map((field) => (
                    <div key={field.key}>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        {field.label} {field.required ? <span className="text-rose-600">*</span> : null}
                      </label>
                      {String(field.type) === "textarea" ? (
                        <textarea
                          rows={3}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-400"
                          placeholder={field.placeholder || ""}
                          value={applicationDrafts[o.id]?.[field.key] || ""}
                          onChange={(e) =>
                            setApplicationDrafts((prev) => ({
                              ...prev,
                              [o.id]: { ...(prev[o.id] || {}), [field.key]: e.target.value }
                            }))
                          }
                        />
                      ) : (
                        <input
                          type={field.type === "number" ? "number" : field.type === "date" ? "date" : "text"}
                          min={field.min}
                          max={field.max}
                          className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-amber-400"
                          placeholder={field.placeholder || ""}
                          value={applicationDrafts[o.id]?.[field.key] || ""}
                          onChange={(e) =>
                            setApplicationDrafts((prev) => ({
                              ...prev,
                              [o.id]: { ...(prev[o.id] || {}), [field.key]: e.target.value }
                            }))
                          }
                        />
                      )}
                    </div>
                  ))}
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Cover letter (optional)</label>
                    <textarea
                      rows={3}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-400"
                      placeholder="Any extra information for employer..."
                      value={applicationDrafts[o.id]?.coverLetter || ""}
                      onChange={(e) =>
                        setApplicationDrafts((prev) => ({
                          ...prev,
                          [o.id]: { ...(prev[o.id] || {}), coverLetter: e.target.value }
                        }))
                      }
                    />
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">Upload CV / Resume</label>
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,.txt"
                        className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                        onChange={(e) =>
                          setApplicationDrafts((prev) => ({
                            ...prev,
                            [o.id]: { ...(prev[o.id] || {}), cvFile: e.target.files?.[0] || null }
                          }))
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">Upload cover letter document</label>
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,.txt"
                        className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                        onChange={(e) =>
                          setApplicationDrafts((prev) => ({
                            ...prev,
                            [o.id]: { ...(prev[o.id] || {}), coverLetterFile: e.target.files?.[0] || null }
                          }))
                        }
                      />
                    </div>
                  </div>
                  <div>
                    <Button size="sm" onClick={() => apply(o)} disabled={applyingId === o.id}>
                      {applyingId === o.id ? "Applying..." : "Submit application"}
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}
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

      {role === "learner" ? (
        <Card className="p-5">
          <div className="mb-3 text-sm font-semibold text-slate-900">My applications</div>
          {!myApps.length ? (
            <div className="text-sm text-slate-600">You haven’t applied to any jobs yet.</div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
              <div className="space-y-2">
                {myApps.map((a) => (
                  <button
                    key={a.applicationId}
                    type="button"
                    onClick={() => setSelectedAppId(a.applicationId)}
                    className={`w-full rounded-xl border px-3 py-2 text-left transition ${
                      Number(selectedAppId) === Number(a.applicationId)
                        ? "border-amber-300 bg-amber-50"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900">{a.title}</div>
                    <div className="text-xs text-slate-500">{a.company} · {a.location} · {a.type}</div>
                    <div className="mt-1 text-xs font-semibold text-slate-700">Status: {String(a.status || "applied")}</div>
                  </button>
                ))}
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                {(() => {
                  const active = myApps.find((x) => Number(x.applicationId) === Number(selectedAppId)) || myApps[0];
                  if (!active) return null;
                  return (
                    <div className="space-y-2">
                      <div className="text-sm font-semibold text-slate-900">{active.title}</div>
                      <div className="text-xs text-slate-600">{active.company} · {active.location} · {active.type}</div>
                      <div className="mt-2 rounded-xl border border-slate-200 bg-white p-3 text-sm">
                        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current status</div>
                        <div className="mt-1 font-semibold text-slate-900">{String(active.status || "applied")}</div>
                        {active.employerReply ? (
                          <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 whitespace-pre-wrap">
                            {String(active.employerReply)}
                          </div>
                        ) : (
                          <div className="mt-1 text-xs text-slate-600">No message from employer yet.</div>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </Card>
      ) : null}
    </div>
  );
}

