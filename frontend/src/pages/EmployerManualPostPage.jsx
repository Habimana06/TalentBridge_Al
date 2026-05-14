import { useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import { Input, Label, Textarea } from "../components/ui/Field";
import { useToast } from "../components/ui/Toast.jsx";
import EmployerPageFrame from "../components/employer/EmployerPageFrame";

export default function EmployerManualPostPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    title: "",
    company: "",
    companyIntro: "",
    location: "",
    type: "Full-time",
    description: "",
    tagsCsv: "Java, Spring"
  });

  const postManual = async () => {
    try {
      setLoading(true);
      setError("");
      const tags = form.tagsCsv.split(",").map((x) => x.trim()).filter(Boolean);
      await api.post("/catalog/opportunities", {
        title: form.title,
        company: form.company,
        companyIntro: form.companyIntro,
        location: form.location,
        type: form.type,
        description: form.description,
        postMode: "manual",
        tags
      });
      toast.push({ variant: "success", title: "Manual job posted" });
      setForm((f) => ({ ...f, title: "", location: "", description: "" }));
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to post manual job");
    } finally {
      setLoading(false);
    }
  };

  return (
    <EmployerPageFrame
      title="Manual job post"
      description="Publish roles with full control over details, requirements, and tags."
      badge="Manual Posting"
      stats={[
        { label: "Mode", value: "Manual" },
        { label: "Description", value: form.description.trim() ? "Provided" : "Empty" },
        { label: "Tag count", value: form.tagsCsv.split(",").map((x) => x.trim()).filter(Boolean).length }
      ]}
    >
      <Card className="p-5 shadow-sm ring-1 ring-slate-100">
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          Use structured descriptions for better candidate AI matching and cleaner screening pipelines.
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label htmlFor="title">Title</Label>
            <div className="mt-2">
              <Input id="title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
            </div>
          </div>
          <div>
            <Label htmlFor="company">Company</Label>
            <div className="mt-2">
              <Input id="company" value={form.company} onChange={(e) => setForm((f) => ({ ...f, company: e.target.value }))} />
            </div>
          </div>
          <div>
            <Label htmlFor="location">Location</Label>
            <div className="mt-2">
              <Input id="location" value={form.location} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} />
            </div>
          </div>
          <div className="md:col-span-2">
            <Label htmlFor="companyIntro">Company introduction</Label>
            <div className="mt-2">
              <Textarea
                id="companyIntro"
                rows={3}
                placeholder="Introduce your company, mission, and team culture."
                value={form.companyIntro}
                onChange={(e) => setForm((f) => ({ ...f, companyIntro: e.target.value }))}
              />
            </div>
          </div>
          <div>
            <Label htmlFor="type">Type</Label>
            <div className="mt-2">
              <Input id="type" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))} />
            </div>
          </div>
          <div className="md:col-span-2">
            <Label htmlFor="description">Job description</Label>
            <div className="mt-2">
              <Textarea
                id="description"
                rows={6}
                placeholder="Write responsibilities, requirements, salary range, benefits, and any other details."
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
          </div>
          <div className="md:col-span-2">
            <Label htmlFor="tags">Skills/Tags</Label>
            <div className="mt-2">
              <Input id="tags" value={form.tagsCsv} onChange={(e) => setForm((f) => ({ ...f, tagsCsv: e.target.value }))} />
            </div>
          </div>
        </div>
        {error ? <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div> : null}
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <div className="font-semibold text-slate-900">Screening tip</div>
            Add 5-8 core skills in tags for stronger AI pre-screening.
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <div className="font-semibold text-slate-900">Quality tip</div>
            Mention responsibilities, requirements, and benefits clearly.
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <div className="font-semibold text-slate-900">Trust tip</div>
            Add company intro to improve candidate response quality.
          </div>
        </div>
        <div className="mt-4">
          <Button onClick={postManual} disabled={loading || !form.title.trim()}>
            {loading ? (
              <>
                <Spinner size="sm" />
                Posting...
              </>
            ) : (
              "Post manually"
            )}
          </Button>
        </div>
      </Card>
    </EmployerPageFrame>
  );
}
