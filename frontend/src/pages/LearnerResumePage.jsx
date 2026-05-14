import { useEffect, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import { Textarea } from "../components/ui/Field";

const SUPPORTED_RESUME_EXTENSIONS = ["txt", "pdf", "doc", "docx", "rtf", "md"];

function readTextFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsText(file);
  });
}

function readBinaryAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const buffer = reader.result;
        const bytes = new Uint8Array(buffer);
        const txt = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
        resolve(String(txt || ""));
      } catch {
        reject(new Error("Failed to decode file"));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsArrayBuffer(file);
  });
}

function sanitizeExtractedText(raw) {
  return String(raw || "")
    .replace(/\\par[d]?/gi, "\n")
    .replace(/\\[a-z]+\d* ?/gi, " ")
    .replace(/[{}]/g, " ")
    .replace(/\0/g, " ")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u024F]/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extensionOf(name) {
  const parts = String(name || "").toLowerCase().split(".");
  return parts.length > 1 ? parts.pop() : "";
}

export default function LearnerResumePage() {
  const [resumeText, setResumeText] = useState("");
  const [resumeFile, setResumeFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState("");
  const [selectedHistoryId, setSelectedHistoryId] = useState(null);

  const loadHistory = async () => {
    try {
      setHistoryLoading(true);
      const { data } = await api.get("/me/resume-analyses", { params: { page: 1, limit: 5 } });
      setHistory(data?.items || []);
    } catch {
      setHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const onFileChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const ext = extensionOf(file.name);
    if (!SUPPORTED_RESUME_EXTENSIONS.includes(ext)) {
      setError("Unsupported format. Use: .txt, .pdf, .doc, .docx, .rtf, .md");
      return;
    }
    setResumeFile(file);
    try {
      setError("");
      let txt = "";
      if (ext === "txt" || ext === "md" || ext === "rtf") {
        txt = await readTextFile(file);
      } else {
        txt = await readBinaryAsText(file);
      }
      const cleaned = sanitizeExtractedText(txt);
      if (!cleaned) {
        setError("Could not preview readable text from this file. You can still click Analyze and backend parser will process it.");
        return;
      }
      if ((ext === "pdf" || ext === "doc" || ext === "docx") && cleaned.length < 120) {
        setError("Partial text extracted. Please review/edit text below before analysis.");
      }
      setResumeText(cleaned);
    } catch (e) {
      setError(e.message || "Could not read file");
    }
  };

  const analyze = async () => {
    if (!resumeText.trim() && !resumeFile) {
      setError("Please upload or paste resume text first.");
      return;
    }
    try {
      setLoading(true);
      setError("");
      let data;
      if (resumeFile) {
        const formData = new FormData();
        formData.append("resume", resumeFile);
        const res = await api.post("/ai/resume-analysis-upload", formData, {
          headers: { "Content-Type": "multipart/form-data" }
        });
        data = res.data;
      } else {
        const res = await api.post("/ai/resume-analysis", { resumeText: resumeText.trim() });
        data = res.data;
      }
      setResult(data?.payload || data);
      await loadHistory();
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Resume analysis failed");
    } finally {
      setLoading(false);
    }
  };

  const latest = history[0] || null;
  const selectedFromHistory = history.find((x) => Number(x.id) === Number(selectedHistoryId)) || null;
  const outcome = result || selectedFromHistory || latest || null;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-emerald-900/25 bg-gradient-to-r from-emerald-800 via-green-700 to-emerald-800 px-5 py-5 text-white shadow-lg shadow-emerald-900/20">
        <h1 className="text-2xl font-bold tracking-tight">Resume AI</h1>
        <p className="mt-1 max-w-3xl text-sm text-emerald-50/95">
          Upload your resume text, run AI analysis, and get outcome details: skills, level, best track, and recommendations.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5 shadow-md shadow-slate-200/60 ring-1 ring-slate-900/[0.04]">
          <div className="text-sm font-semibold text-slate-900">Resume input</div>
          <div className="mt-3">
            <input type="file" accept=".txt,.pdf,.doc,.docx,.rtf,.md" onChange={onFileChange} className="text-sm" />
            <div className="mt-2 text-xs text-slate-500">
              Accepted upload: `.txt`, `.pdf`, `.doc`, `.docx`, `.rtf`, `.md`. You can also paste resume text below.
            </div>
          </div>
          <div className="mt-4">
            <Textarea
              rows={14}
              value={resumeText}
              onChange={(e) => {
                setResumeFile(null);
                setResumeText(e.target.value);
              }}
              placeholder="Paste your resume text here..."
            />
          </div>
          {error ? <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div> : null}
          <div className="mt-4">
            <Button onClick={analyze} disabled={loading}>
              {loading ? (
                <>
                  <Spinner size="sm" />
                  Analyzing…
                </>
              ) : (
                "Analyze resume"
              )}
            </Button>
          </div>
        </Card>

        <Card className="p-5 shadow-md shadow-slate-200/60 ring-1 ring-slate-900/[0.04]">
          <div className="text-sm font-semibold text-slate-900">Analysis outcome</div>
          {!outcome ? (
            <div className="mt-4 text-sm text-slate-600">Run analysis to see outcome.</div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
                <div>
                  <span className="font-semibold">Experience level:</span> {outcome.experienceLevel || "-"}
                </div>
                <div className="mt-1">
                  <span className="font-semibold">Best track:</span> {outcome.bestTrack || "-"}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Skills</div>
                  <div className="mt-2 text-2xl font-bold text-slate-900">{(outcome.skills || []).length}</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Missing</div>
                  <div className="mt-2 text-2xl font-bold text-slate-900">{(outcome.missingSkills || []).length}</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Opportunities</div>
                  <div className="mt-2 text-2xl font-bold text-slate-900">
                    {(outcome.opportunities || outcome.recommendedOpportunities || []).length}
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs font-semibold text-slate-700">Detected skills</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(outcome.skills || []).map((s) => (
                    <span key={s} className="rounded-full bg-white px-2 py-1 text-[11px] text-slate-700 ring-1 ring-slate-200">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs font-semibold text-slate-700">Missing skills</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(outcome.missingSkills || []).map((s) => (
                    <span key={s} className="rounded-full bg-white px-2 py-1 text-[11px] text-slate-700 ring-1 ring-slate-200">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs font-semibold text-slate-700">Recommended opportunities</div>
                <ul className="mt-2 list-disc pl-5 text-sm text-slate-700">
                  {(outcome.opportunities || outcome.recommendedOpportunities || []).map((x, idx) => (
                    <li key={idx}>{String(x)}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </Card>
      </div>

      <Card className="p-5 shadow-md shadow-slate-200/60 ring-1 ring-slate-900/[0.04]">
        <div className="text-sm font-semibold text-slate-900">Recent analyses</div>
        {historyLoading ? (
          <div className="mt-3 flex items-center gap-3 text-sm text-slate-600">
            <Spinner />
            Loading history…
          </div>
        ) : history.length ? (
          <div className="mt-3 space-y-2">
            {history.map((h) => (
              <button
                type="button"
                key={h.id}
                onClick={() => setSelectedHistoryId(h.id)}
                className={`w-full rounded-xl border p-3 text-left text-sm transition-all duration-200 hover:-translate-y-0.5 ${
                  Number(selectedHistoryId) === Number(h.id)
                    ? "border-sky-300 bg-sky-50 shadow-sm"
                    : "border-slate-200 bg-slate-50 hover:border-slate-300 hover:shadow-sm"
                }`}
              >
                <div className="font-semibold">{h.bestTrack || "-"}</div>
                <div className="text-xs text-slate-500">{new Date(h.createdAt).toLocaleString()}</div>
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
            No analyses yet. Run your first resume analysis to get AI guidance.
          </div>
        )}
      </Card>
    </div>
  );
}
