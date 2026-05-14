import { useState } from "react";
import api from "../services/api";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import { Textarea } from "../components/ui/Field";
import Spinner from "../components/ui/Spinner";
import { useToast } from "../components/ui/Toast.jsx";

export default function AiToolsPage({ title, endpoint, samplePayload, method = "post" }) {
  const toast = useToast();
  const [payload, setPayload] = useState(JSON.stringify(samplePayload, null, 2));
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [meta, setMeta] = useState(null);

  const run = async () => {
    setError("");
    setLoading(true);
    setResult("");
    setMeta(null);
    try {
      const parsed = method.toLowerCase() === "get" ? null : JSON.parse(payload);
      const request = method.toLowerCase() === "get" ? api.get(endpoint) : api.post(endpoint, parsed);
      const { data } = await request;
      setMeta({ provider: data?.provider, model: data?.model, usedFallback: data?.usedFallback });
      setResult(JSON.stringify(data, null, 2));
      toast.push({
        variant: "success",
        title: "Request complete",
        message: data?.provider ? `Provider: ${data.provider}${data.model ? ` (${data.model})` : ""}` : "Success"
      });
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Request failed");
      toast.push({ variant: "error", title: "Request failed", message: e?.response?.data?.message || e.message });
    } finally {
      setLoading(false);
    }
  };

  const copy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.push({ variant: "success", title: "Copied", message: label });
    } catch {
      toast.push({ variant: "error", title: "Copy failed", message: "Clipboard permission denied." });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="text-sm text-slate-500">Endpoint: {endpoint}</div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Paste or edit the JSON payload, run the action, and review results. Errors are shown clearly so you can debug
          quickly.
        </p>
        {meta?.provider ? (
          <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-600">
            Provider: <span className="font-semibold text-slate-900">{meta.provider}</span>
            {meta.model ? <span className="text-slate-400">·</span> : null}
            {meta.model ? <span className="font-semibold text-slate-900">{meta.model}</span> : null}
            {meta.usedFallback ? <span className="text-amber-700">· fallback</span> : null}
          </div>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm font-medium text-slate-900">Request payload</div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => copy(payload, "Payload JSON")} disabled={!payload}>
                Copy
              </Button>
              <Button onClick={run} disabled={loading}>
                {loading ? (
                  <>
                    <Spinner size="sm" />
                    Running…
                  </>
                ) : (
                  "Run"
                )}
              </Button>
            </div>
          </div>
          <div className="mt-4">
            <Textarea rows={14} value={payload} onChange={(e) => setPayload(e.target.value)} spellCheck={false} />
          </div>
          {error ? <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm">{error}</div> : null}
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm font-medium text-slate-900">Result</div>
            <Button variant="secondary" onClick={() => copy(result, "Result JSON")} disabled={!result}>
              Copy
            </Button>
          </div>
          <pre className="mt-4 max-h-[520px] overflow-auto rounded-xl border border-slate-700 bg-slate-900 p-4 text-xs leading-relaxed text-slate-100">
            {result || (loading ? "Waiting for response…" : "Results will appear here.")}
          </pre>
        </Card>
      </div>
    </div>
  );
}
