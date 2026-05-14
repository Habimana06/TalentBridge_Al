import { useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import { Input, Label } from "../components/ui/Field";
import { useToast } from "../components/ui/Toast.jsx";
import EmployerPageFrame from "../components/employer/EmployerPageFrame";

export default function EmployerAIPostPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [aiResult, setAiResult] = useState(null);
  const [form, setForm] = useState({
    title: "",
    company: "",
    companyIntro: "",
    location: "",
    type: "Full-time",
    tagsCsv: "React, Node.js"
  });

  const postWithAi = async () => {
    try {
      setLoading(true);
      setError("");
      const tags = form.tagsCsv.split(",").map((x) => x.trim()).filter(Boolean);
      const { data } = await api.post("/ai/job-description", {
        title: form.title,
        skills: tags,
        experienceLevel: "2-4 years"
      });
      setAiResult(data?.payload || data);
      const generated = data?.payload || data || {};
      const generatedDescription = [
        "Responsibilities:",
        ...(generated.responsibilities || []).map((x) => `- ${x}`),
        "",
        "Qualifications:",
        ...(generated.qualifications || []).map((x) => `- ${x}`),
        ...(Array.isArray(generated.niceToHave) && generated.niceToHave.length
          ? ["", "Nice to have:", ...generated.niceToHave.map((x) => `- ${x}`)]
          : [])
      ].join("\n");
      await api.post("/catalog/opportunities", {
        title: form.title,
        company: form.company,
        companyIntro: form.companyIntro,
        location: form.location,
        type: form.type,
        description: generatedDescription.trim(),
        postMode: "ai",
        tags
      });
      toast.push({ variant: "success", title: "AI job posted" });
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to post AI job");
    } finally {
      setLoading(false);
    }
  };

  return (
    <EmployerPageFrame
      title="AI job post"
      description="Use AI to draft stronger role descriptions and publish them in one guided workflow."
      badge="AI Posting"
      stats={[
        { label: "Mode", value: "AI assisted" },
        { label: "Last generation", value: aiResult ? "Ready" : "Not generated" },
        { label: "Screening quality", value: aiResult ? "Enhanced" : "Baseline" }
      ]}
    >
      <Card className="p-5 shadow-sm ring-1 ring-slate-100">
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          AI generates structured responsibilities and qualifications to improve candidate matching and screening relevance.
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
              <Input id="companyIntro" value={form.companyIntro} onChange={(e) => setForm((f) => ({ ...f, companyIntro: e.target.value }))} />
            </div>
          </div>
          <div>
            <Label htmlFor="type">Type</Label>
            <div className="mt-2">
              <Input id="type" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))} />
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
        <div className="mt-4">
          <Button onClick={postWithAi} disabled={loading || !form.title.trim()}>
            {loading ? (
              <>
                <Spinner size="sm" />
                Posting...
              </>
            ) : (
              "Generate and post"
            )}
          </Button>
        </div>
        {aiResult ? (
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Responsibilities</div>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                {(aiResult?.responsibilities || []).slice(0, 6).map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Qualifications</div>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                {(aiResult?.qualifications || []).slice(0, 6).map((q, i) => <li key={i}>{q}</li>)}
              </ul>
            </div>
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700">Screening hints</div>
              <div className="mt-2 text-xs text-indigo-900">
                Skills coverage: {String(form.tagsCsv || "").split(",").map((x) => x.trim()).filter(Boolean).length} tags
              </div>
              <div className="mt-1 text-xs text-indigo-900">
                Nice-to-have signals: {(aiResult?.niceToHave || []).length}
              </div>
              <div className="mt-1 text-xs text-indigo-900">
                Use these as filter criteria in candidate screening.
              </div>
            </div>
          </div>
        ) : null}
      </Card>
    </EmployerPageFrame>
  );
}
