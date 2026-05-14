import { useState, useRef, useEffect, useMemo } from "react";
import api from "../services/api";
import { useToast } from "../components/ui/Toast.jsx";

/* ══════════════════════════════════════════════════════════════════
   STATIC CONFIG
══════════════════════════════════════════════════════════════════ */
const DIFFICULTY_META = {
  beginner:     { label: "Beginner",     color: "#10b981", bg: "rgba(16,185,129,0.10)",  icon: "🌱", desc: "No prior knowledge needed" },
  intermediate: { label: "Intermediate", color: "#f59e0b", bg: "rgba(245,158,11,0.10)",  icon: "⚡", desc: "Some familiarity expected" },
  advanced:     { label: "Advanced",     color: "#ef4444", bg: "rgba(239,68,68,0.10)",   icon: "🔥", desc: "Strong prior knowledge required" },
};

const DURATION_PRESETS = [15, 30, 45, 60, 90, 120];

const OUTCOME_SUGGESTIONS = [
  "Understand core concepts",
  "Build a working prototype",
  "Write unit tests",
  "Deploy to production",
  "Implement authentication",
  "Design RESTful endpoints",
  "Handle error boundaries",
  "Optimize query performance",
];

const TOPIC_SUGGESTIONS = [
  "JWT Authentication", "React Hooks", "REST API Design",
  "SQL Joins", "Docker Basics", "CI/CD Pipelines",
  "GraphQL Queries", "TypeScript Generics", "CSS Grid",
];

/* ══════════════════════════════════════════════════════════════════
   HELPERS
══════════════════════════════════════════════════════════════════ */
function OutcomeTag({ label, onRemove }) {
  return (
    <span className="outcome-tag">
      {label}
      <button onClick={onRemove} className="outcome-tag-remove">✕</button>
    </span>
  );
}

function StepDot({ n, done }) {
  return (
    <div className={`step-dot ${done ? "step-dot--done" : ""}`}>
      {done ? "✓" : n}
    </div>
  );
}

/* Renders any section from the result JSON */
function LessonSection({ title, content, index }) {
  const [open, setOpen] = useState(true);
  const [runnerOutput, setRunnerOutput] = useState("");
  const [runnerLoading, setRunnerLoading] = useState(false);
  const [editableCodeByKey, setEditableCodeByKey] = useState({});
  const isArray = Array.isArray(content);
  const isObj   = typeof content === "object" && content !== null && !isArray;

  const looksLikeCode = (v) =>
    typeof v === "string" &&
    (v.includes("class ") || v.includes("public static void main") ||
      v.includes("function ") || v.includes("const ") || v.includes("import "));

  const runCode = async (codeText) => {
    try {
      setRunnerLoading(true);
      setRunnerOutput("");
      const code = String(codeText || "").trim();
      if (!code) return;
      const { data } = await api.post("/ai/run-code", { language: "java", code });
      setRunnerOutput(String(data?.output || ""));
    } catch (e) {
      setRunnerOutput(e?.response?.data?.message || e.message || "Run failed");
    } finally {
      setRunnerLoading(false);
    }
  };

  const getCodeDraft = (key, source) => {
    if (Object.prototype.hasOwnProperty.call(editableCodeByKey, key)) return editableCodeByKey[key];
    return String(source || "");
  };

  const sectionTitle = title.replace(/([A-Z])/g, " $1").replace(/_/g, " ");

  return (
    <div className="lesson-section" style={{ animationDelay: `${index * 0.06}s` }}>
      <button onClick={() => setOpen(o => !o)} className="lesson-section-header">
        <span className="lesson-section-title">{sectionTitle}</span>
        <span className={`lesson-section-chevron ${open ? "lesson-section-chevron--open" : ""}`}>▾</span>
      </button>

      {open && (
        <div className="lesson-section-body">
          {isArray ? (
            <ul className="section-list">
              {content.map((item, i) => (
                <li key={i} className="section-list-item">
                  {typeof item === "object" ? (
                    <div>
                      {Object.entries(item).map(([k, v]) => (
                        <div key={k} style={{ marginBottom: "6px" }}>
                          <span className="field-key">{k.replace(/([A-Z])/g, " $1")}: </span>
                          {looksLikeCode(v) ? (
                            <div className="code-block-wrap">
                              <pre className="code-pre">{String(v)}</pre>
                              <textarea
                                value={getCodeDraft(`${title}-${k}-${i}`, v)}
                                onChange={(e) => setEditableCodeByKey((prev) => ({ ...prev, [`${title}-${k}-${i}`]: e.target.value }))}
                                rows={6}
                                className="code-editor"
                              />
                              <button className="run-btn" onClick={() => runCode(getCodeDraft(`${title}-${k}-${i}`, v))}>
                                {runnerLoading ? "⏳ Running..." : "▶ Try it yourself"}
                              </button>
                              {runnerOutput && <pre className="run-output">{runnerOutput}</pre>}
                            </div>
                          ) : <span>{String(v)}</span>}
                        </div>
                      ))}
                    </div>
                  ) : looksLikeCode(item) ? (
                    <div className="code-block-wrap">
                      <pre className="code-pre">{String(item)}</pre>
                      <textarea
                        value={getCodeDraft(`${title}-item-${i}`, item)}
                        onChange={(e) => setEditableCodeByKey((prev) => ({ ...prev, [`${title}-item-${i}`]: e.target.value }))}
                        rows={6}
                        className="code-editor"
                      />
                      <button className="run-btn" onClick={() => runCode(getCodeDraft(`${title}-item-${i}`, item))}>
                        {runnerLoading ? "⏳ Running..." : "▶ Try it yourself"}
                      </button>
                      {runnerOutput && <pre className="run-output">{runnerOutput}</pre>}
                    </div>
                  ) : String(item)}
                </li>
              ))}
            </ul>
          ) : isObj ? (
            <div className="obj-grid">
              {Object.entries(content).map(([k, v]) => (
                <div key={k} className="obj-row">
                  <span className="field-key">{k.replace(/([A-Z])/g, " $1").replace(/_/g, " ")}: </span>
                  <span>{Array.isArray(v) ? v.join(", ") : String(v)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ margin: 0 }}>{String(content)}</p>
          )}
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   MAIN PAGE — unchanged API call: POST /ai/lesson
══════════════════════════════════════════════════════════════════ */
export default function InstructorLessonAIPage() {
  const toast = useToast();
  const [loading,       setLoading]       = useState(false);
  const [error,         setError]         = useState("");
  const [result,        setResult]        = useState(null);
  const [rawView,       setRawView]       = useState(false);
  const [copied,        setCopied]        = useState(false);
  const [progress,      setProgress]      = useState(0);
  const [outcomeInput,  setOutcomeInput]  = useState("");
  const [showSuggest,   setShowSuggest]   = useState(false);
  const [showTopicSugg, setShowTopicSugg] = useState(false);
  const [activeTopicLessonTab, setActiveTopicLessonTab] = useState(0);
  const [charCount,     setCharCount]     = useState({ title: 0, topic: 0 });
  const [tracks, setTracks] = useState([]);
  const [loadingTracks, setLoadingTracks] = useState(true);

  const [form, setForm] = useState({
    trackId: "",
    title: "",
    topic: "",
    difficulty: "beginner",
    durationMinutes: 60,
    targetOutcomes: []
  });

  const progressRef  = useRef(null);
  const resultRef    = useRef(null);
  const outcomeRef   = useRef(null);

  const diffMeta = DIFFICULTY_META[form.difficulty];
  const canSubmit = !loading && form.trackId && form.title.trim() && form.topic.trim();
  const selectedTrack = useMemo(
    () => tracks.find((t) => Number(t.id) === Number(form.trackId)) || null,
    [form.trackId, tracks]
  );
  const selectedTrackLessonTarget = useMemo(() => {
    const required = Number(selectedTrack?.requiredLessonsCount || 0);
    const curriculumLen = Array.isArray(selectedTrack?.curriculum) ? selectedTrack.curriculum.length : 0;
    return Math.max(1, required || curriculumLen || 1);
  }, [selectedTrack]);
  useEffect(() => {
    if (!selectedTrack) return;
    const curriculum = Array.isArray(selectedTrack.curriculum) ? selectedTrack.curriculum : [];
    const firstTopic = String(curriculum?.[0]?.title || "").trim();
    const suggestedOutcomes = curriculum
      .slice(0, 4)
      .map((t) => String(t?.title || "").trim())
      .filter(Boolean)
      .map((x) => `Understand ${x}`);
    setForm((prev) => ({
      ...prev,
      title: prev.title?.trim() ? prev.title : String(selectedTrack.title || ""),
      topic: prev.topic?.trim() ? prev.topic : (firstTopic || String(selectedTrack.title || "")),
      targetOutcomes: prev.targetOutcomes.length ? prev.targetOutcomes : suggestedOutcomes
    }));
    if (!charCount.title) {
      setCharCount((c) => ({ ...c, title: String(selectedTrack.title || "").length }));
    }
    if (!charCount.topic) {
      setCharCount((c) => ({ ...c, topic: (firstTopic || String(selectedTrack.title || "")).length }));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTrack]);

  // Form completion indicator
  const completionSteps = [
    { label: "Track", done: !!form.trackId },
    { label: "Title", done: !!form.title.trim() },
    { label: "Topic", done: !!form.topic.trim() },
    { label: "Outcomes", done: form.targetOutcomes.length > 0 },
  ];
  const completionPct = Math.round((completionSteps.filter(s => s.done).length / completionSteps.length) * 100);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoadingTracks(true);
        const { data } = await api.get("/catalog/my-tracks", { params: { page: 1, limit: 100 } });
        if (!alive) return;
        setTracks(data?.items || []);
      } catch {
        if (!alive) return;
        setTracks([]);
      } finally {
        if (!alive) return;
        setLoadingTracks(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (loading) {
      setProgress(0);
      let p = 0;
      progressRef.current = setInterval(() => {
        p += Math.random() * 6;
        setProgress(Math.min(p, 88));
      }, 300);
    } else {
      clearInterval(progressRef.current);
      setProgress(result ? 100 : 0);
    }
    return () => clearInterval(progressRef.current);
  }, [loading]);

  useEffect(() => {
    if (result && resultRef.current) {
      resultRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [result]);

  useEffect(() => {
    const h = () => { setShowSuggest(false); setShowTopicSugg(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const addOutcome = (val) => {
    const trimmed = val.trim();
    if (!trimmed || form.targetOutcomes.includes(trimmed)) return;
    setForm(f => ({ ...f, targetOutcomes: [...f.targetOutcomes, trimmed] }));
    setOutcomeInput("");
  };
  const removeOutcome = (idx) => setForm(f => ({ ...f, targetOutcomes: f.targetOutcomes.filter((_, i) => i !== idx) }));
  const handleOutcomeKey = (e) => {
    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addOutcome(outcomeInput); }
    if (e.key === "Backspace" && !outcomeInput && form.targetOutcomes.length) removeOutcome(form.targetOutcomes.length - 1);
  };

  const copyResult = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(result, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const reset = () => {
    setResult(null);
    setError("");
    setProgress(0);
    setActiveTopicLessonTab(0);
  };

  const deleteGeneratedLesson = async () => {
    const lessonId = Number(result?.generatedContentId);
    if (!Number.isFinite(lessonId)) { reset(); return; }
    try {
      await api.delete(`/ai/lesson/${lessonId}`);
      toast?.success?.("Lesson deleted");
      reset();
    } catch (e) {
      toast?.error?.(e?.response?.data?.message || "Delete failed");
    }
  };

  /* ── Unchanged API call ────────────────────────────────────────── */
  const generate = async () => {
    try {
      setLoading(true);
      setError("");
      setResult(null);
      setActiveTopicLessonTab(0);
      const payload = {
        trackId: Number(form.trackId),
        title: form.title.trim(),
        topic: form.topic.trim(),
        difficulty: form.difficulty,
        durationMinutes: Number(form.durationMinutes || 60),
        targetOutcomes: form.targetOutcomes
      };
      const { data } = await api.post("/ai/lesson", payload);
      setResult(data?.payload || data);
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to generate lesson");
    } finally {
      setLoading(false);
    }
  };

  const resultKeys = result ? Object.keys(result) : [];
  const topicLessons = Array.isArray(result?.topicLessons) ? result.topicLessons : [];

  return (
    <div className="ai-page">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap');

        .ai-page { font-family: 'Sora', sans-serif; max-width: 1280px; }
        @keyframes fadeUp    { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        @keyframes spin      { to{transform:rotate(360deg)} }
        @keyframes pulse     { 0%,100%{opacity:1} 50%{opacity:.4} }
        @keyframes shimmer   { 0%{background-position:-400% center} 100%{background-position:400% center} }
        @keyframes glow-in   { from{opacity:0;transform:scale(0.97)} to{opacity:1;transform:scale(1)} }

        /* Page header */
        .page-header { animation: fadeUp .4s ease both; margin-bottom: 2rem; }
        .page-breadcrumb { font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: rgba(15,23,42,0.35); margin-bottom: 8px; display: flex; align-items: center; gap: 6px; }
        .page-breadcrumb-sep { opacity: 0.3; }
        .page-title { font-size: clamp(22px,3.5vw,32px); font-weight: 800; color: #0f172a; letter-spacing: -0.03em; margin: 0 0 6px; line-height: 1.1; }
        .page-desc { font-size: 13.5px; color: rgba(71,85,105,0.7); max-width: 520px; line-height: 1.6; margin: 0; }
        .gold-bar { height: 3px; border-radius: 3px; background: linear-gradient(90deg, #d4aa50 0%, rgba(212,170,80,0.3) 60%, transparent 100%); margin-bottom: 2rem; animation: fadeUp .4s .05s ease both; }

        /* Two-col layout */
        .ai-layout { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 24px; align-items: start; }

        /* Cards */
        .ai-card { border-radius: 20px; border: 1px solid rgba(15,23,42,0.09); background: rgba(255,255,255,0.88); backdrop-filter: blur(12px); box-shadow: 0 4px 24px rgba(15,23,42,0.06); overflow: hidden; }
        .ai-card-header { padding: 20px 24px; border-bottom: 1px solid rgba(15,23,42,0.07); display: flex; align-items: center; gap: 12px; }
        .ai-card-icon { width: 40px; height: 40px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0; }
        .ai-card-icon--gold { background: rgba(212,170,80,0.12); border: 1px solid rgba(212,170,80,0.25); }
        .ai-card-icon--green { background: rgba(16,185,129,0.10); border: 1px solid rgba(16,185,129,0.22); }
        .ai-card-icon--slate { background: rgba(15,23,42,0.04); border: 1px solid rgba(15,23,42,0.08); }
        .ai-card-label { font-size: 15px; font-weight: 700; color: #0f172a; }
        .ai-card-sublabel { font-size: 11.5px; color: rgba(71,85,105,0.5); margin-top: 2px; }
        .ai-card-body { padding: 24px; display: flex; flex-direction: column; gap: 20px; }

        /* Completion strip */
        .completion-strip { margin-left: auto; display: flex; align-items: center; gap: 10px; }
        .completion-steps { display: flex; gap: 6px; }
        .step-dot { width: 22px; height: 22px; border-radius: 50%; border: 2px solid rgba(15,23,42,0.15); display: flex; align-items: center; justify-content: center; font-size: 9px; font-weight: 700; color: rgba(15,23,42,0.3); transition: all .25s; }
        .step-dot--done { border-color: #10b981; background: #10b981; color: white; }
        .completion-pct { font-size: 11px; font-weight: 800; color: rgba(71,85,105,0.5); }

        /* Form fields */
        .field-group { display: flex; flex-direction: column; gap: 7px; }
        .field-label { font-size: 12px; font-weight: 700; color: #0f172a; letter-spacing: 0.02em; display: flex; align-items: center; justify-content: space-between; }
        .field-required { color: #ef4444; }
        .field-counter { font-size: 11px; font-weight: 500; color: rgba(71,85,105,0.4); }
        .field-input {
          width: 100%; padding: 10px 14px; border-radius: 11px;
          border: 1.5px solid rgba(15,23,42,0.12);
          background: rgba(255,255,255,0.9);
          font-size: 13px; color: #0f172a; font-family: 'Sora', sans-serif;
          box-sizing: border-box; transition: border-color .2s, box-shadow .2s;
          outline: none;
        }
        .field-input:focus { border-color: rgba(212,170,80,0.7)!important; box-shadow: 0 0 0 3px rgba(212,170,80,0.12)!important; }
        .field-input::placeholder { color: rgba(71,85,105,0.38); }
        .field-hint { font-size: 11px; color: rgba(71,85,105,0.45); }

        /* Track link */
        .track-link { font-size: 11px; font-weight: 700; color: #9a7209; background: none; border: none; cursor: pointer; padding: 0; }
        .track-link:hover { text-decoration: underline; }

        /* Difficulty buttons */
        .diff-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
        .diff-btn { padding: 12px 8px; border-radius: 12px; border: 1.5px solid rgba(15,23,42,0.10); background: rgba(15,23,42,0.03); cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 5px; transition: all .18s; }
        .diff-btn:hover { transform: translateY(-1px); }
        .diff-btn-icon { font-size: 20px; }
        .diff-btn-label { font-size: 11px; font-weight: 700; }
        .diff-btn-desc { font-size: 9.5px; color: rgba(71,85,105,0.45); text-align: center; line-height: 1.4; }

        /* Duration presets */
        .preset-row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
        .preset-btn { padding: 5px 13px; border-radius: 999px; font-size: 12px; font-weight: 600; cursor: pointer; border: 1.5px solid rgba(15,23,42,0.12); background: rgba(15,23,42,0.04); color: rgba(71,85,105,0.75); transition: all .15s; }
        .preset-btn:hover { border-color: rgba(212,170,80,0.4); background: rgba(212,170,80,0.08); }
        .preset-btn--active { background: linear-gradient(135deg,#d4aa50,#b8902a)!important; border-color: transparent!important; color: #1a1408!important; box-shadow: 0 2px 10px rgba(184,144,42,0.25); }

        /* Outcomes */
        .outcomes-well { min-height: 40px; display: flex; flex-wrap: wrap; gap: 6px; padding: 8px; border-radius: 10px; border: 1.5px dashed rgba(212,170,80,0.3); background: rgba(212,170,80,0.03); }
        .outcome-tag { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 999px; background: rgba(212,170,80,0.12); border: 1px solid rgba(212,170,80,0.30); font-size: 12px; font-weight: 600; color: #9a7209; animation: fadeUp .2s ease both; }
        .outcome-tag-remove { background: none; border: none; cursor: pointer; font-size: 11px; color: rgba(154,114,9,0.6); padding: 0; line-height: 1; transition: color .1s; }
        .outcome-tag-remove:hover { color: #ef4444; }
        .outcome-input-wrap { position: relative; }
        .outcome-add-btn { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); background: rgba(212,170,80,0.15); border: none; border-radius: 6px; font-size: 11px; font-weight: 700; color: #9a7209; padding: 3px 8px; cursor: pointer; }

        /* Suggestion dropdown */
        .sugg-dropdown { position: absolute; left: 0; right: 0; z-index: 50; margin-top: 5px; background: rgba(255,255,255,0.98); backdrop-filter: blur(14px); border: 1.5px solid rgba(15,23,42,0.10); border-radius: 13px; box-shadow: 0 12px 36px rgba(15,23,42,0.12); overflow: hidden; animation: fadeUp .18s ease both; }
        .sugg-header { padding: 8px 14px; font-size: 10px; font-weight: 700; letter-spacing: 0.09em; text-transform: uppercase; color: rgba(15,23,42,0.35); border-bottom: 1px solid rgba(15,23,42,0.06); }
        .sugg-item { padding: 10px 14px; font-size: 13px; color: #0f172a; cursor: pointer; transition: background .1s; }
        .sugg-item:hover { background: rgba(212,170,80,0.08); }

        /* Flow panel */
        .flow-panel { border-radius: 13px; border: 1.5px solid rgba(15,23,42,0.09); background: rgba(248,250,252,0.7); padding: 14px; display: flex; flex-direction: column; gap: 10px; }
        .flow-toggle-row { display: flex; gap: 8px; }
        .flow-btn { flex: 1; padding: 8px 12px; border-radius: 10px; border: 1.5px solid rgba(15,23,42,0.10); background: rgba(15,23,42,0.03); cursor: pointer; font-size: 12px; font-weight: 600; color: rgba(71,85,105,0.7); transition: all .15s; }
        .flow-btn--active { background: rgba(212,170,80,0.12)!important; border-color: rgba(212,170,80,0.35)!important; color: #9a7209!important; }
        .flow-inputs { display: flex; flex-direction: column; gap: 8px; }
        .flow-row2 { display: grid; grid-template-columns: 120px 1fr; gap: 8px; }
        .flow-number-label { font-size: 10px; font-weight: 700; color: rgba(71,85,105,0.5); letter-spacing: 0.04em; text-transform: uppercase; margin-bottom: 3px; }

        /* Project toggle */
        .project-panel { border-radius: 13px; border: 1.5px solid rgba(15,23,42,0.09); background: rgba(248,250,252,0.7); padding: 14px; }
        .project-toggle-label { display: flex; align-items: center; gap: 9px; cursor: pointer; font-size: 13px; font-weight: 600; color: #0f172a; }
        .project-checkbox { width: 17px; height: 17px; accent-color: #d4aa50; cursor: pointer; }

        /* Error banner */
        .error-banner { padding: 13px 16px; border-radius: 12px; background: rgba(239,68,68,0.06); border: 1.5px solid rgba(239,68,68,0.22); font-size: 13px; color: #b91c1c; display: flex; align-items: flex-start; gap: 9px; animation: fadeUp .2s ease both; }

        /* Generate button */
        .gen-btn { width: 100%; padding: 14px; border-radius: 12px; border: none; cursor: pointer; font-family: 'Sora', sans-serif; font-size: 14px; font-weight: 800; letter-spacing: 0.02em; display: flex; align-items: center; justify-content: center; gap: 9px; transition: all .22s; position: relative; overflow: hidden; }
        .gen-btn--active { background: linear-gradient(135deg,#d4aa50,#b8902a); color: #1a1408; box-shadow: 0 6px 22px rgba(184,144,42,0.32); }
        .gen-btn--active:hover { transform: translateY(-1px); box-shadow: 0 8px 28px rgba(184,144,42,0.40); }
        .gen-btn--disabled { background: rgba(15,23,42,0.07); color: rgba(71,85,105,0.38); cursor: not-allowed; }
        .spin-dot { width: 15px; height: 15px; border-radius: 50%; border: 2.5px solid rgba(26,20,8,0.25); border-top-color: #1a1408; display: inline-block; animation: spin .7s linear infinite; }

        /* Progress bar */
        .progress-area { display: flex; flex-direction: column; gap: 5px; }
        .progress-labels { display: flex; justify-content: space-between; align-items: center; }
        .progress-label { font-size: 11px; color: rgba(71,85,105,0.6); }
        .progress-pct { font-size: 11px; font-weight: 800; color: #9a7209; }
        .progress-track { height: 6px; border-radius: 99px; background: rgba(15,23,42,0.07); overflow: hidden; }
        .progress-fill { height: 100%; border-radius: 99px; transition: width .4s ease; }
        .progress-fill--loading { background: linear-gradient(90deg,#d4aa50,#b8902a); }
        .progress-fill--done { background: linear-gradient(90deg,#10b981,#059669); }

        /* Result panel */
        .result-header-actions { margin-left: auto; display: flex; gap: 7px; align-items: center; flex-wrap: wrap; }
        .view-toggle { display: flex; border-radius: 9px; border: 1.5px solid rgba(15,23,42,0.10); overflow: hidden; }
        .view-btn { padding: 5px 12px; font-size: 11px; font-weight: 600; cursor: pointer; border: none; transition: all .15s; }
        .view-btn--active { background: rgba(212,170,80,0.14); color: #9a7209; }
        .view-btn--inactive { background: rgba(255,255,255,0.7); color: rgba(71,85,105,0.6); }
        .action-btn { padding: 5px 12px; border-radius: 9px; border: 1.5px solid rgba(15,23,42,0.10); background: rgba(255,255,255,0.7); font-size: 11px; font-weight: 600; color: rgba(71,85,105,0.6); cursor: pointer; transition: all .15s; display: flex; align-items: center; gap: 4px; }
        .action-btn:hover { border-color: rgba(212,170,80,0.4); background: rgba(212,170,80,0.08); }
        .action-btn--danger { border-color: rgba(239,68,68,0.2); background: rgba(254,242,242,0.9); color: #b91c1c; }
        .action-btn--danger:hover { border-color: rgba(239,68,68,0.4); background: rgba(254,242,242,1); }

        /* Empty / loading state */
        .result-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 5rem 1.5rem; text-align: center; }
        .result-empty-icon { font-size: 52px; line-height: 1; }
        .result-empty-title { font-size: 15px; font-weight: 700; color: #0f172a; }
        .result-empty-desc { font-size: 13px; color: rgba(71,85,105,0.5); max-width: 260px; line-height: 1.6; }
        .result-loading-pulse { animation: pulse 1.2s infinite; }

        /* Lesson meta strip */
        .lesson-meta { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; padding: 14px 16px; border-radius: 13px; background: rgba(212,170,80,0.05); border: 1.5px solid rgba(212,170,80,0.18); }
        .meta-badge { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 600; color: #0f172a; }
        .meta-sep { color: rgba(15,23,42,0.18); margin-left: 4px; }

        /* Topic tabs */
        .topic-tabs { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 12px; }
        .topic-tab { padding: 7px 13px; border-radius: 999px; border: 1.5px solid rgba(15,23,42,0.10); cursor: pointer; font-size: 11.5px; font-weight: 700; transition: all .15s; }
        .topic-tab--active { background: rgba(212,170,80,0.15); border-color: rgba(212,170,80,0.4); color: #9a7209; }
        .topic-tab--inactive { background: rgba(15,23,42,0.03); color: rgba(71,85,105,0.65); }
        .topic-tab--inactive:hover { background: rgba(212,170,80,0.07); }
        .topic-tab-title { font-size: 13.5px; font-weight: 700; color: #0f172a; margin-bottom: 10px; }

        /* Lesson sections */
        .lesson-section { border-radius: 13px; border: 1.5px solid rgba(15,23,42,0.08); overflow: hidden; margin-bottom: 10px; animation: fadeUp .3s ease both; }
        .lesson-section-header { width: 100%; display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; background: rgba(15,23,42,0.025); border: none; cursor: pointer; transition: background .15s; }
        .lesson-section-header:hover { background: rgba(15,23,42,0.045); }
        .lesson-section-title { font-size: 12px; font-weight: 700; color: #0f172a; text-transform: capitalize; letter-spacing: 0.02em; }
        .lesson-section-chevron { font-size: 12px; color: rgba(15,23,42,0.3); transition: transform .2s; display: inline-block; }
        .lesson-section-chevron--open { transform: rotate(180deg); }
        .lesson-section-body { padding: 13px 17px; font-size: 13px; color: rgba(15,23,42,0.72); line-height: 1.7; border-top: 1px solid rgba(15,23,42,0.07); }
        .section-list { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 5px; }
        .section-list-item { font-size: 13px; }
        .field-key { font-weight: 700; color: #0f172a; text-transform: capitalize; }
        .obj-grid { display: flex; flex-direction: column; gap: 6px; }
        .obj-row {}

        /* Code blocks */
        .code-block-wrap { margin-top: 6px; }
        .code-pre { overflow-x: auto; border-radius: 10px; background: #0f172a; color: #e2e8f0; padding: 12px; font-size: 11.5px; line-height: 1.6; margin: 0; font-family: 'JetBrains Mono', monospace; }
        .code-editor { margin-top: 7px; width: 100%; border-radius: 10px; border: 1.5px solid rgba(15,23,42,0.10); padding: 9px; font-size: 11.5px; font-family: 'JetBrains Mono', monospace; resize: vertical; box-sizing: border-box; outline: none; transition: border-color .2s; }
        .code-editor:focus { border-color: rgba(212,170,80,0.5); }
        .run-btn { margin-top: 7px; padding: 6px 12px; border-radius: 9px; border: 1.5px solid rgba(15,23,42,0.10); background: rgba(255,255,255,0.75); font-size: 11.5px; font-weight: 700; cursor: pointer; transition: all .15s; }
        .run-btn:hover { background: rgba(212,170,80,0.10); border-color: rgba(212,170,80,0.4); }
        .run-output { margin-top: 7px; border-radius: 9px; background: rgba(15,23,42,0.04); padding: 10px; font-size: 11.5px; white-space: pre-wrap; border: 1px solid rgba(15,23,42,0.07); }

        /* Auto-save hint */
        .save-hint { margin-top: 16px; padding: 12px 16px; border-radius: 12px; background: rgba(16,185,129,0.06); border: 1.5px solid rgba(16,185,129,0.18); font-size: 12.5px; color: #065f46; display: flex; align-items: center; gap: 9px; }

        /* Raw JSON view */
        .raw-view { max-height: 600px; overflow-y: auto; border-radius: 13px; border: 1.5px solid rgba(15,23,42,0.12); background: #0f172a; padding: 18px; font-size: 11.5px; line-height: 1.7; color: #e2e8f0; font-family: 'JetBrains Mono', monospace; margin: 0; }

        /* Footer */
        .page-footer { margin-top: 1.5rem; padding: 14px 20px; border-radius: 13px; background: rgba(15,23,42,0.03); border: 1.5px solid rgba(15,23,42,0.06); font-size: 12px; color: rgba(71,85,105,0.6); line-height: 1.6; animation: fadeUp .4s .28s ease both; }
        .footer-code { font-size: 11px; background: rgba(15,23,42,0.06); padding: 1px 6px; border-radius: 5px; font-family: 'JetBrains Mono', monospace; }
      `}</style>

      {/* ── PAGE HEADER ─────────────────────────────────────────────── */}
      <div className="page-header">
        <div className="page-breadcrumb">
          <span>Instructor</span>
          <span className="page-breadcrumb-sep">›</span>
          <span>AI Tools</span>
          <span className="page-breadcrumb-sep">›</span>
          <span style={{ color: "#9a7209" }}>Lesson Generator</span>
        </div>
        <h1 className="page-title">Lesson AI ✏️</h1>
        <p className="page-desc">
          Generate fully structured lesson plans with outcomes, sections, and duration planning — powered by AI.
        </p>
      </div>
      <div className="gold-bar" />

      <div className="ai-layout">

        {/* ══ LEFT — FORM ══════════════════════════════════════════════ */}
        <div className="ai-card" style={{ animation: "fadeUp .4s .07s ease both" }}>
          <div className="ai-card-header">
            <div className="ai-card-icon ai-card-icon--gold">✏️</div>
            <div>
              <div className="ai-card-label">Lesson Details</div>
              <div className="ai-card-sublabel">Fill in the fields below to generate</div>
            </div>
            <div className="completion-strip">
              <div className="completion-steps">
                {completionSteps.map((s, i) => (
                  <StepDot key={i} n={i + 1} done={s.done} />
                ))}
              </div>
              <span className="completion-pct">{completionPct}%</span>
            </div>
          </div>

          <div className="ai-card-body">

            {/* Track */}
            <div className="field-group">
              <label className="field-label">
                <span>Track <span className="field-required">*</span></span>
                <button onClick={() => (window.location.href = "/instructor/my-tracks")} className="track-link">
                  + Create track first
                </button>
              </label>
              <select className="field-input" value={form.trackId} onChange={(e) => setForm((f) => ({ ...f, trackId: e.target.value }))}>
                <option value="">{loadingTracks ? "Loading tracks…" : "Select a track"}</option>
                {tracks.map((t) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>
            </div>

            {/* Title */}
            <div className="field-group">
              <label className="field-label">
                <span>Lesson Title <span className="field-required">*</span></span>
                <span className="field-counter" style={{ color: charCount.title > 80 ? "#ef4444" : undefined }}>{charCount.title}/100</span>
              </label>
              <input className="field-input" placeholder="e.g. Introduction to JWT Authentication"
                value={form.title}
                onChange={e => {
                  setForm(f => ({ ...f, title: e.target.value.slice(0, 100) }));
                  setCharCount(c => ({ ...c, title: e.target.value.length }));
                }}
              />
            </div>

            {/* Topic */}
            <div className="field-group" style={{ position: "relative" }}>
              <label className="field-label">
                <span>Topic <span className="field-required">*</span></span>
                <span className="field-counter" style={{ color: charCount.topic > 80 ? "#ef4444" : undefined }}>{charCount.topic}/100</span>
              </label>
              <input className="field-input" placeholder="e.g. JWT + RBAC middleware"
                value={form.topic}
                onFocus={() => setShowTopicSugg(true)}
                onChange={e => {
                  setForm(f => ({ ...f, topic: e.target.value.slice(0, 100) }));
                  setCharCount(c => ({ ...c, topic: e.target.value.length }));
                  setShowTopicSugg(true);
                }}
              />
              {showTopicSugg && (
                <div className="sugg-dropdown" onMouseDown={e => e.preventDefault()}>
                  <div className="sugg-header">Suggestions</div>
                  {TOPIC_SUGGESTIONS.filter(s => !form.topic || s.toLowerCase().includes(form.topic.toLowerCase())).slice(0, 6).map(s => (
                    <div key={s} className="sugg-item" onClick={() => { setForm(f => ({ ...f, topic: s })); setShowTopicSugg(false); setCharCount(c => ({ ...c, topic: s.length })); }}>
                      {s}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Difficulty */}
            <div className="field-group">
              <label className="field-label">Difficulty</label>
              <div className="diff-grid">
                {Object.entries(DIFFICULTY_META).map(([key, m]) => (
                  <button key={key} className="diff-btn" onClick={() => setForm(f => ({ ...f, difficulty: key }))}
                    style={{
                      border: `1.5px solid ${form.difficulty === key ? m.color + "55" : "rgba(15,23,42,0.10)"}`,
                      background: form.difficulty === key ? m.bg : "rgba(15,23,42,0.03)",
                      boxShadow: form.difficulty === key ? `0 2px 12px ${m.color}22` : "none",
                    }}>
                    <span className="diff-btn-icon">{m.icon}</span>
                    <span className="diff-btn-label" style={{ color: form.difficulty === key ? m.color : "rgba(71,85,105,0.7)" }}>{m.label}</span>
                    <span className="diff-btn-desc">{m.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Duration */}
            <div className="field-group">
              <label className="field-label">Duration (minutes)</label>
              <div className="preset-row">
                {DURATION_PRESETS.map(p => (
                  <button key={p} className={`preset-btn ${form.durationMinutes === p ? "preset-btn--active" : ""}`}
                    onClick={() => setForm(f => ({ ...f, durationMinutes: p }))}>
                    {p}m
                  </button>
                ))}
              </div>
              <input className="field-input" type="number" min={5} max={480} placeholder="Custom minutes"
                value={form.durationMinutes}
                onChange={e => setForm(f => ({ ...f, durationMinutes: e.target.value }))}
                style={{ width: "140px" }}
              />
            </div>

            {/* Target Outcomes */}
            <div className="field-group" style={{ position: "relative" }}>
              <label className="field-label">
                <span>Target Outcomes</span>
                <span style={{ fontSize: "11px", fontWeight: 500, color: "rgba(71,85,105,0.4)" }}>
                  {form.targetOutcomes.length} added
                </span>
              </label>
              <div className="outcomes-well">
                {form.targetOutcomes.map((o, i) => (
                  <OutcomeTag key={i} label={o} onRemove={() => removeOutcome(i)} />
                ))}
              </div>
              <div className="outcome-input-wrap" style={{ marginTop: "8px" }}>
                <input ref={outcomeRef} className="field-input" placeholder="Type outcome, press Enter or comma…"
                  value={outcomeInput}
                  onFocus={() => setShowSuggest(true)}
                  onChange={e => { setOutcomeInput(e.target.value); setShowSuggest(true); }}
                  onKeyDown={handleOutcomeKey}
                />
                {outcomeInput && (
                  <button className="outcome-add-btn" onMouseDown={e => { e.preventDefault(); addOutcome(outcomeInput); }}>Add</button>
                )}
              </div>
              {showSuggest && (
                <div className="sugg-dropdown" onMouseDown={e => e.preventDefault()}>
                  <div className="sugg-header">Quick add</div>
                  {OUTCOME_SUGGESTIONS
                    .filter(s => !form.targetOutcomes.includes(s) && (!outcomeInput || s.toLowerCase().includes(outcomeInput.toLowerCase())))
                    .slice(0, 5)
                    .map(s => (
                      <div key={s} className="sugg-item" onClick={() => { addOutcome(s); setShowSuggest(false); }}>
                        + {s}
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="flow-panel">
              <label className="field-label" style={{ marginBottom: 0 }}>AI Auto Mode</label>
              <div style={{ marginTop: 8, fontSize: 13, color: "rgba(71,85,105,0.9)" }}>
                The AI now automatically generates single or full-series lessons based on the selected track curriculum,
                and auto-adds a final project when appropriate.
              </div>
              <div style={{ marginTop: 8, fontSize: 13, fontWeight: 700, color: "#0f766e" }}>
                {selectedTrack
                  ? `This track is configured for ${selectedTrackLessonTarget} lessons, and AI will generate to that full count.`
                  : "Select a track to auto-generate all required lessons."}
              </div>
            </div>

            {/* Error */}
            {error && (
              <div className="error-banner">
                <span style={{ fontSize: "18px", flexShrink: 0 }}>⚠️</span>
                <span>{error}</span>
              </div>
            )}

            {/* Submit */}
            <button onClick={generate} disabled={!canSubmit}
              className={`gen-btn ${canSubmit ? "gen-btn--active" : "gen-btn--disabled"}`}>
              {loading ? (
                <><span className="spin-dot" /> Generating lesson…</>
              ) : "✨ Generate Lesson"}
            </button>

            {/* Progress */}
            {(loading || progress === 100) && (
              <div className="progress-area">
                <div className="progress-labels">
                  <span className="progress-label">
                    {loading ? "AI is structuring your lesson…" : "✅ Lesson ready!"}
                  </span>
                  <span className="progress-pct">{Math.round(progress)}%</span>
                </div>
                <div className="progress-track">
                  <div className={`progress-fill ${progress === 100 ? "progress-fill--done" : "progress-fill--loading"}`}
                    style={{ width: `${progress}%` }} />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ══ RIGHT — RESULT ══════════════════════════════════════════ */}
        <div ref={resultRef} className="ai-card" style={{ animation: "fadeUp .4s .14s ease both" }}>
          <div className="ai-card-header">
            <div className={`ai-card-icon ${result ? "ai-card-icon--green" : "ai-card-icon--slate"}`} style={{ transition: "all .3s" }}>
              {result ? "📄" : loading ? "⏳" : "💤"}
            </div>
            <div>
              <div className="ai-card-label">Generated Lesson</div>
              <div className="ai-card-sublabel">
                {result ? `${resultKeys.length} sections generated` : loading ? "AI is working…" : "Waiting for input…"}
              </div>
            </div>

            {result && (
              <div className="result-header-actions">
                <div className="view-toggle">
                  {[["Rendered", false], ["Raw JSON", true]].map(([label, val]) => (
                    <button key={String(label)} className={`view-btn ${rawView === val ? "view-btn--active" : "view-btn--inactive"}`}
                      onClick={() => setRawView(val)}>{label}</button>
                  ))}
                </div>
                <button className="action-btn" onClick={copyResult}>
                  {copied ? "✅ Copied" : "📋 Copy"}
                </button>
                <button className="action-btn" onClick={reset}>✕ Clear</button>
                <button className="action-btn action-btn--danger" onClick={deleteGeneratedLesson}>🗑 Delete</button>
              </div>
            )}
          </div>

          <div style={{ padding: "22px" }}>
            {!result && !loading && (
              <div className="result-empty">
                <div className="result-empty-icon">✏️</div>
                <div className="result-empty-title">No lesson generated yet</div>
                <div className="result-empty-desc">
                  Fill in the title and topic on the left, then click Generate Lesson.
                </div>
              </div>
            )}

            {loading && (
              <div className="result-empty">
                <div className="result-empty-icon result-loading-pulse">🤖</div>
                <div className="result-empty-title">AI is building your lesson…</div>
                <div className="result-empty-desc">Structuring sections, outcomes, and timings</div>
              </div>
            )}

            {result && !loading && (
              rawView ? (
                <pre className="raw-view">{JSON.stringify(result, null, 2)}</pre>
              ) : (
                <div>
                  {/* Lesson meta */}
                  <div className="lesson-meta">
                    {[
                      { icon: "📌", label: result.title || form.title },
                      { icon: "🧭", label: result.trackTitle || selectedTrack?.title || "Track not set" },
                      { icon: "🗂️", label: result.targetTopicTitle || "Auto topic target" },
                      { icon: diffMeta.icon, label: diffMeta.label, color: diffMeta.color },
                      { icon: "⏱️", label: `${form.durationMinutes} min` },
                      { icon: "🎯", label: `${form.targetOutcomes.length || (result.outcomes?.length ?? 0)} outcomes` },
                    ].map((m, i) => (
                      <span key={i} className="meta-badge" style={{ color: m.color }}>
                        {m.icon} {m.label}
                        {i < 5 && <span className="meta-sep">·</span>}
                      </span>
                    ))}
                  </div>

                  {/* Topic-by-topic tabs */}
                  {topicLessons.length > 0 && (
                    <div style={{ marginBottom: "18px" }}>
                      <div style={{ marginBottom: "10px", fontSize: "12px", fontWeight: 700, color: "#0f172a" }}>
                        Topic-by-topic continuation
                      </div>
                      <div className="topic-tabs">
                        {topicLessons.map((tl, idx) => (
                          <button key={`tab-${idx}`} className={`topic-tab ${activeTopicLessonTab === idx ? "topic-tab--active" : "topic-tab--inactive"}`}
                            onClick={() => setActiveTopicLessonTab(idx)}>
                            Topic {tl.order || idx + 1}
                          </button>
                        ))}
                      </div>
                      <div className="topic-tab-title">
                        {(topicLessons[activeTopicLessonTab]?.topic) || `Topic ${activeTopicLessonTab + 1}`}
                      </div>
                      {Object.keys(topicLessons[activeTopicLessonTab] || {}).map((key, i) => (
                        <LessonSection key={`tl-${activeTopicLessonTab}-${key}`} title={key} content={topicLessons[activeTopicLessonTab][key]} index={i} />
                      ))}
                    </div>
                  )}

                  {/* All sections */}
                  {resultKeys.filter((key) => key !== "topicLessons").map((key, i) => (
                    <LessonSection key={key} title={key} content={result[key]} index={i} />
                  ))}

                  {/* Auto-save hint */}
                  <div className="save-hint">
                    <span style={{ fontSize: "18px" }}>💾</span>
                    <span>This lesson was auto-saved to your <strong>Content Library</strong>. Access it any time from the sidebar.</span>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      </div>

      {/* ── FOOTER ─────────────────────────────────────────────────── */}
      <div className="page-footer">
        🔒 <strong style={{ color: "#475569" }}>Instructor only.</strong>{" "}
        Submits to <code className="footer-code">POST /ai/lesson</code>. Results are auto-saved via the API. No connection logic was changed.
      </div>

      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}