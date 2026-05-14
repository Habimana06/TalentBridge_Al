import { useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import { Input, Label } from "../components/ui/Field";
import { useToast } from "../components/ui/Toast.jsx";

export default function EmployerPostOpportunityPage() {
  const toast = useToast();
  const [form, setForm] = useState({
    title: "",
    company: "",
    location: "",
    type: "Internship",
    tagsCsv: "React, Node"
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setLoading(true);
    setError("");
    try {
      const tags = form.tagsCsv
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      await api.post("/catalog/opportunities", {
        title: form.title,
        company: form.company,
        location: form.location,
        type: form.type,
        tags
      });
      toast.push({ variant: "success", title: "Opportunity posted" });
      setForm((f) => ({ ...f, title: "", company: "", location: "" }));
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Post failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Post an opportunity</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">Create an opportunity listing (employer/admin).</p>
      </div>

      <Card className="p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label htmlFor="o-title">Title</Label>
            <div className="mt-2">
              <Input id="o-title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
            </div>
          </div>
          <div>
            <Label htmlFor="o-company">Company</Label>
            <div className="mt-2">
              <Input id="o-company" value={form.company} onChange={(e) => setForm((f) => ({ ...f, company: e.target.value }))} />
            </div>
          </div>
          <div>
            <Label htmlFor="o-location">Location</Label>
            <div className="mt-2">
              <Input id="o-location" value={form.location} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} />
            </div>
          </div>
          <div>
            <Label htmlFor="o-type">Type</Label>
            <div className="mt-2">
              <Input id="o-type" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))} />
            </div>
          </div>
          <div className="md:col-span-2">
            <Label htmlFor="o-tags">Tags (comma separated)</Label>
            <div className="mt-2">
              <Input id="o-tags" value={form.tagsCsv} onChange={(e) => setForm((f) => ({ ...f, tagsCsv: e.target.value }))} />
            </div>
          </div>
        </div>

        {error ? <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div> : null}

        <div className="mt-4">
          <Button onClick={submit} disabled={loading || !form.title.trim() || !form.company.trim() || !form.location.trim()}>
            {loading ? (
              <>
                <Spinner size="sm" />
                Posting…
              </>
            ) : (
              "Post"
            )}
          </Button>
        </div>
      </Card>
    </div>
  );
}

