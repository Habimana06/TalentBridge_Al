import { useEffect, useMemo, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import Pagination from "../components/ui/Pagination";
import { Input, Label } from "../components/ui/Field";
import { useToast } from "../components/ui/Toast.jsx";

export default function EmployerMyOpportunitiesPage() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1 } });
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/catalog/my-opportunities", { params: { page, limit: 8 } });
      setData(res.data);
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to load opportunities");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const startEdit = (o) => {
    setEditingId(o.id);
    setDraft({
      title: o.title || "",
      company: o.company || "",
      location: o.location || "",
      type: o.type || "",
      tagsCsv: (o.tags || []).join(", ")
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(null);
  };

  const save = async () => {
    if (!editingId || !draft) return;
    setSaving(true);
    try {
      const tags = draft.tagsCsv
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      await api.put(`/catalog/opportunities/${editingId}`, {
        title: draft.title,
        company: draft.company,
        location: draft.location,
        type: draft.type,
        tags
      });
      toast.push({ variant: "success", title: "Updated" });
      cancelEdit();
      await load();
    } catch (e) {
      toast.push({ variant: "error", title: "Update failed", message: e?.response?.data?.message || e.message });
    } finally {
      setSaving(false);
    }
  };

  const del = async (id) => {
    setDeletingId(id);
    try {
      await api.delete(`/catalog/opportunities/${id}`);
      toast.push({ variant: "success", title: "Deleted" });
      await load();
    } catch (e) {
      toast.push({ variant: "error", title: "Delete failed", message: e?.response?.data?.message || e.message });
    } finally {
      setDeletingId(null);
    }
  };

  const items = useMemo(() => data.items || [], [data.items]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">My opportunities</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">Edit and delete opportunities you posted.</p>
      </div>

      <Card className="p-5">
        {loading ? (
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <Spinner />
            Loading…
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div>
        ) : items.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {items.map((o) => (
              <div key={o.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                {editingId === o.id && draft ? (
                  <div className="space-y-3">
                    <div>
                      <Label htmlFor={`t-${o.id}`}>Title</Label>
                      <div className="mt-2">
                        <Input id={`t-${o.id}`} value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} />
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <Label htmlFor={`c-${o.id}`}>Company</Label>
                        <div className="mt-2">
                          <Input id={`c-${o.id}`} value={draft.company} onChange={(e) => setDraft((d) => ({ ...d, company: e.target.value }))} />
                        </div>
                      </div>
                      <div>
                        <Label htmlFor={`l-${o.id}`}>Location</Label>
                        <div className="mt-2">
                          <Input id={`l-${o.id}`} value={draft.location} onChange={(e) => setDraft((d) => ({ ...d, location: e.target.value }))} />
                        </div>
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <Label htmlFor={`ty-${o.id}`}>Type</Label>
                        <div className="mt-2">
                          <Input id={`ty-${o.id}`} value={draft.type} onChange={(e) => setDraft((d) => ({ ...d, type: e.target.value }))} />
                        </div>
                      </div>
                      <div>
                        <Label htmlFor={`tg-${o.id}`}>Tags</Label>
                        <div className="mt-2">
                          <Input id={`tg-${o.id}`} value={draft.tagsCsv} onChange={(e) => setDraft((d) => ({ ...d, tagsCsv: e.target.value }))} />
                        </div>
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
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold">{o.title}</div>
                        <div className="mt-1 text-xs text-slate-600">
                          {o.company} · {o.location} · {o.type}
                        </div>
                      </div>
                      <div className="text-xs text-slate-500">{o.createdAt ? new Date(o.createdAt).toLocaleDateString() : ""}</div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {(o.tags || []).slice(0, 8).map((t) => (
                        <span key={t} className="rounded-full bg-white px-2 py-1 text-[11px] text-slate-700 ring-1 ring-slate-200">
                          {t}
                        </span>
                      ))}
                    </div>
                    <div className="mt-4 flex gap-2">
                      <Button size="sm" onClick={() => startEdit(o)}>
                        Edit
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => del(o.id)} disabled={deletingId === o.id}>
                        {deletingId === o.id ? "Deleting…" : "Delete"}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-sm text-slate-600">No opportunities yet. Use “Post opportunity”.</div>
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
    </div>
  );
}

