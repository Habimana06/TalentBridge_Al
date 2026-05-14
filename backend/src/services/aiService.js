const GROQ_API_KEY = process.env.GROQ_API_KEY;
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

// ── Groq model pool ───────────────────────────────────────────────────────────
// All models are on the Groq free tier. Limits are per-organisation and reset
// daily (TPD) or per-minute (TPM). Source: Groq official docs, May 2026.
// Each model has its own independent TPD bucket — exhausting one does NOT
// exhaust the others.
//
// Pool order (lesson / JSON tasks):
//   1. llama-3.3-70b-versatile                   — best quality,  100K TPD, 12K TPM, 1K RPD
//   2. meta-llama/llama-4-scout-17b-16e-instruct  — large context, 500K TPD, 30K TPM, 1K RPD
//   3. moonshotai/kimi-k2-instruct                — strong reasoning, 300K TPD, 10K TPM, 1K RPD
//   4. qwen/qwen3-32b                            — deep fallback,   500K TPD,  6K TPM, 1K RPD (60 RPM)
//   5. llama-3.1-8b-instant                      — speed fallback,  500K TPD,  6K TPM, 14.4K RPD
//
// Removed (decommissioned as of May 2026):
//   ✗ gemma2-9b-it                              — model_decommissioned
//   ✗ deepseek-r1-distill-llama-70b             — model_decommissioned
//   ✗ meta-llama/llama-4-maverick-17b-128e-instruct — decommissioned (confirmed dead May 2026)
//
// For non-lesson (small) tasks we use llama-3.1-8b-instant first (14.4K RPD),
// then fall through the pool if it fails.
const GROQ_MODEL_SMALL = process.env.GROQ_MODEL_SMALL || "llama-3.1-8b-instant";

// Ordered list of models tried for lesson / JSON tasks.
// Override via env: GROQ_LESSON_POOL="model-a,model-b,model-c"
const GROQ_LESSON_POOL = process.env.GROQ_LESSON_POOL
  ? process.env.GROQ_LESSON_POOL.split(",").map(s => s.trim()).filter(Boolean)
  : [
      "llama-3.3-70b-versatile",
      "meta-llama/llama-4-scout-17b-16e-instruct",
      "moonshotai/kimi-k2-instruct",
      "qwen/qwen3-32b",
      "llama-3.1-8b-instant"
    ];

// Per-model TPD exhaustion flags — keyed by model name.
// Set to true when a 429 tokens-per-day error is received for that model.
const _groqModelTPDExhausted = {};

// Returns true if every model in the pool is TPD-exhausted.
function _allGroqModelsExhausted() {
  return GROQ_LESSON_POOL.every(m => _groqModelTPDExhausted[m]);
}
// ─────────────────────────────────────────────────────────────────────────────

// ── Simple TPM rate-limiter ───────────────────────────────────────────────────
// Tracks outgoing token estimates in a 60-second sliding window.
// Prevents 429 bursts by waiting before a request would exceed the cap.
// Conservative shared TPM guard. Free-tier limits vary by model (70b: 12K,
// scout: 30K, kimi-k2: 10K, qwen3-32b/8b: 6K). We use 5,500 as a floor so
// the window limiter is safe for every model in the pool.
const GROQ_TPM_LIMIT = 5500;
const _groqWindow = []; // [{ts, tokens}]
function _groqWindowUsed() {
  const cutoff = Date.now() - 60_000;
  while (_groqWindow.length && _groqWindow[0].ts < cutoff) _groqWindow.shift();
  return _groqWindow.reduce((s, e) => s + e.tokens, 0);
}
function _groqRecordTokens(tokens) {
  _groqWindow.push({ ts: Date.now(), tokens });
}
async function _groqWaitIfNeeded(estimatedTokens) {
  const used = _groqWindowUsed();
  if (used + estimatedTokens > GROQ_TPM_LIMIT) {
    const waitMs = 62_000 - (Date.now() - (_groqWindow[0]?.ts ?? Date.now()));
    const secs = Math.ceil(Math.max(waitMs, 1000) / 1000);
    console.log(`[aiService] Groq TPM near limit (${used}/${GROQ_TPM_LIMIT}). Waiting ${secs}s...`);
    await new Promise(r => setTimeout(r, Math.max(waitMs, 1000)));
  }
}
// ─────────────────────────────────────────────────────────────────────────────

// Rough token estimator: ~1 token per 3.5 chars (conservative for code-heavy prompts)
function _estimateTokens(text) {
  return Math.ceil(String(text || "").length / 3.5);
}

// Truncate a JSON-serialised input object to stay under a character budget.
// Drops the longest string fields first to preserve structure.
function _trimInput(input, maxChars) {
  let str = JSON.stringify(input);
  if (str.length <= maxChars) return str;
  const obj = JSON.parse(str);
  // Trim large but non-critical keys first — NEVER touch WHAT_TO_TEACH or RULES
  // as they are the core instructions that determine lesson quality.
  const SAFE_TO_TRIM = [
    "previousLessonContext",
    "lessonBody",
    "constraints",
    "SYSTEM_ROLE",
    "curriculumDigest",
    "trackDescription",
    "TRACK_SYNOPSIS",
    "quizRules"
  ];
  for (const key of SAFE_TO_TRIM) {
    if (typeof obj[key] !== "string") continue;
    const lim = key === "curriculumDigest" ? 2500 : key === "quizRules" ? 4500 : 400;
    if (obj[key].length > lim) obj[key] = obj[key].slice(0, lim) + "…";
    str = JSON.stringify(obj);
    if (str.length <= maxChars) return str;
  }
  // Only if still too large, trim RULES last and only down to 400 chars (not 200)
  if (typeof obj["RULES"] === "string" && obj["RULES"].length > 400) {
    obj["RULES"] = obj["RULES"].slice(0, 400) + "…";
    str = JSON.stringify(obj);
  }
  return str.slice(0, maxChars);
}

function serviceEnvelope(name, payload, meta = {}) {
  return {
    service: name,
    timestamp: new Date().toISOString(),
    provider: meta.provider || "mock",
    model: meta.model || null,
    usedFallback: Boolean(meta.usedFallback),
    payload
  };
}

function stripJsonFences(raw) {
  const s = String(raw || "").trim();
  const fenceMatch = s.match(/```(?:json)?[\r\n]+([\s\S]*?)```/i);
  if (fenceMatch) return fenceMatch[1].trim();
  const firstBrace = s.indexOf("{");
  const lastBrace = s.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) return s.slice(firstBrace, lastBrace + 1).trim();
  return s;
}

/** Detect primary language for quiz coding items (shared with lesson heuristics). */
function detectQuizCodingLanguage(name) {
  const n = String(name || "").toLowerCase();
  if (n.includes("java") && !n.includes("javascript") && !n.includes("typescript")) return "java";
  if (n.includes("python") || n.includes("django") || n.includes("flask") || n.includes("pandas") || n.includes("numpy") || n.includes("fastapi")) return "python";
  if (n.includes("typescript") || /\bts\b/.test(n)) return "typescript";
  if (n.includes("javascript") || n.includes("node") || n.includes("express") || n.includes("react") || n.includes("frontend") || n.includes("next.js")) return "javascript";
  if (n.includes("sql") || n.includes("database") || n.includes("mysql") || n.includes("postgres") || n.includes("sqlite")) return "sql";
  if (n.includes("html") || n.includes("css") || n.includes("tailwind") || n.includes("bootstrap")) return "html";
  if (n.includes("docker") || n.includes("kubernetes") || n.includes("k8s") || n.includes("devops") || n.includes("linux") || n.includes("bash") || n.includes("shell")) return "bash";
  if (n.includes("c#") || n.includes("dotnet") || n.includes(".net") || n.includes("csharp")) return "csharp";
  if (n.includes("php") || n.includes("laravel")) return "php";
  if (n.includes("ruby") || n.includes("rails")) return "ruby";
  if (n.includes("go ") || n.includes("golang")) return "go";
  if (n.includes("rust")) return "rust";
  if (n.includes("swift") || n.includes("ios")) return "swift";
  if (n.includes("kotlin") || n.includes("android")) return "kotlin";
  return null;
}

// (Per-model TPD flags are declared above in _groqModelTPDExhausted)

// Salvage useful fields out of a malformed JSON string returned by the model.
// Groq's json_validate_failed often produces nearly-valid JSON with one broken
// key name (e.g. "learningOutcomes>" instead of "learningOutcomes"). We try
// three progressively more aggressive recovery strategies before giving up.
function _salvagePartialJSON(raw) {
  if (!raw || typeof raw !== "string") return null;

  // Strategy 1: fix the most common Groq corruption patterns then parse
  const patched = raw
    .replace(/"learningOutcomes>[^"]*"/g, '"learningOutcomes"')   // broken key
    .replace(/>\[/g, ":[")                                          // > instead of :
    .replace(/,\s*}/g, "}")                                         // trailing comma before }
    .replace(/,\s*]/g, "]");                                        // trailing comma before ]
  try { return JSON.parse(patched); } catch { /* fall through */ }

  // Strategy 2: extract the outermost {...} block and try again
  const first = patched.indexOf("{");
  const last  = patched.lastIndexOf("}");
  if (first !== -1 && last > first) {
    try { return JSON.parse(patched.slice(first, last + 1)); } catch { /* fall through */ }
  }

  // Strategy 3: pull individual string fields out of the wreckage with regex
  // so we can at least return whatIs/whyUse/lessonBody even if the array
  // fields are corrupt.
  const grab = (key) => {
    const m = raw.match(new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`));
    return m ? m[1].replace(/\\n/g, "\n").replace(/\\"/g, '"') : null;
  };
  const partial = {};
  for (const k of ["lessonBody","whatIs","whyUse","analogy","summary"]) {
    const v = grab(k); if (v) partial[k] = v;
  }
  // lessonBody alone is enough — it's the primary content field.
  // For other tasks, require at least 2 fields to avoid returning garbage.
  const hasLesson = Boolean(partial.lessonBody);
  return hasLesson || Object.keys(partial).length >= 2 ? partial : null;
}

async function callAIJSON(taskName, input, schemaHint, fallbackBuilder) {
  const isLessonTask = taskName === "generateLessonContent";
  const isQuizTask = taskName === "generateQuiz";

  const maxOutputTok = isLessonTask ? 3800 : isQuizTask ? 8000 : 1200;
  const maxInputChars = isLessonTask ? 5500 : isQuizTask ? 14000 : 2800;

  const systemMsg = "Return ONLY a valid JSON object. No markdown, no fences, no explanation.";
  const trimmedInput = _trimInput(input, maxInputChars);
  const userMsg = [
    `Task: ${taskName}`,
    `Schema: ${schemaHint}`,
    `Input: ${trimmedInput}`
  ].join("\n");

  const estimatedInputTokens = _estimateTokens(systemMsg + userMsg);
  const estimatedTotalTokens = estimatedInputTokens + maxOutputTok;

  if (GROQ_API_KEY) {
    // Build the ordered list of models to try.
    // For lesson + quiz: try the full quality pool in order.
    // For other small tasks: try GROQ_MODEL_SMALL first, then pool models as fallback.
    const modelsToTry =
      isLessonTask || isQuizTask
        ? GROQ_LESSON_POOL.filter((m) => !_groqModelTPDExhausted[m])
        : [GROQ_MODEL_SMALL, ...GROQ_LESSON_POOL.filter((m) => m !== GROQ_MODEL_SMALL && !_groqModelTPDExhausted[m])];

    for (const groqModel of modelsToTry) {
      if (_groqModelTPDExhausted[groqModel]) continue;

      try {
        await _groqWaitIfNeeded(estimatedTotalTokens);

        // Models that reliably fail Groq's json_object validator on large lesson
        // schemas — use text mode + manual parse to avoid json_validate_failed 400s.
        const useTextMode =
          (isLessonTask || isQuizTask) &&
          ["meta-llama/llama-4-scout-17b-16e-instruct", "moonshotai/kimi-k2-instruct"].includes(groqModel);

        const response = await fetch(GROQ_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${GROQ_API_KEY}`
          },
          body: JSON.stringify({
            model: groqModel,
            messages: [
              { role: "system", content: systemMsg },
              { role: "user",   content: userMsg   }
            ],
            temperature: isLessonTask ? 0.65 : isQuizTask ? 0.42 : 0.3,
            max_tokens: maxOutputTok,
            ...(useTextMode ? {} : { response_format: { type: "json_object" } })
          })
        });

        let bodyText = "";
        let body = null;
        try {
          bodyText = await response.text();
          body = JSON.parse(bodyText);
        } catch { /* bodyText stays as raw string */ }

        const actualTokens = body?.usage?.total_tokens || estimatedTotalTokens;
        _groqRecordTokens(actualTokens);

        if (!response.ok) {
          // TPD exhausted for this specific model — mark it and try the next one
          const isTPD = bodyText.includes("tokens per day") || bodyText.includes("TPD");
          if (isTPD) {
            _groqModelTPDExhausted[groqModel] = true;
            console.warn(`[aiService] Groq TPD exhausted for model: ${groqModel}. Trying next model in pool...`);
            continue; // move to next model
          }

          // Model decommissioned or not found — permanently skip to avoid future waits
          const isDeadModel =
            bodyText.includes("model_decommissioned") ||
            bodyText.includes("model_not_found") ||
            (response.status === 404 && bodyText.includes("does not exist"));
          if (isDeadModel) {
            _groqModelTPDExhausted[groqModel] = true; // reuse skip flag
            console.warn(`[aiService] Groq model ${groqModel} is unavailable (decommissioned/not found). Permanently skipping.`);
            continue;
          }

          // json_validate_failed (400): try to salvage before skipping
          const isBadJSON = response.status === 400 && bodyText.includes("json_validate_failed");
          if (isBadJSON) {
            const failedGen = body?.error?.failed_generation;
            if (failedGen) {
              const salvaged = _salvagePartialJSON(failedGen);
              if (salvaged && (salvaged.lessonBody || salvaged.whatIs)) {
                console.log(`[aiService] Salvaged partial JSON from failed_generation (${groqModel}).`);
                return serviceEnvelope(taskName, salvaged, { provider: "groq", model: groqModel, usedFallback: false });
              }
            }
            // Salvage failed — skip to next model without an error log
            console.warn(`[aiService] Groq model ${groqModel} json_validate_failed for ${taskName}. Trying next model...`);
            continue;
          }

          // Any other HTTP error (500, unexpected 429, etc.) — log and try next model
          throw new Error(`Groq request failed (${response.status}): ${bodyText.slice(0, 300)}`);
        }

        const rawText = body?.choices?.[0]?.message?.content;
        if (!rawText) throw new Error("Groq returned empty response");

        // Primary parse
        try {
          const parsed = JSON.parse(stripJsonFences(rawText));
          return serviceEnvelope(taskName, parsed, { provider: "groq", model: groqModel, usedFallback: false });
        } catch {
          const salvaged = _salvagePartialJSON(rawText);
          if (salvaged && (salvaged.lessonBody || salvaged.whatIs)) {
            console.log(`[aiService] Salvaged partial JSON from successful response (${groqModel}).`);
            return serviceEnvelope(taskName, salvaged, { provider: "groq", model: groqModel, usedFallback: false });
          }
          throw new Error("JSON parse failed and salvage found nothing useful");
        }
      } catch (err) {
        console.error(`[aiService] Groq model ${groqModel} failed for ${taskName}:`, err?.message || String(err));
        // Loop continues to next model in pool
      }
    }

    if (_allGroqModelsExhausted()) {
      console.warn("[aiService] All Groq models have hit their daily token limit. Using mock fallback until process restarts.");
    }
  }

  return serviceEnvelope(taskName, fallbackBuilder(input), { provider: "mock", usedFallback: true });
}

async function callAIText(prompt, fallbackText = "") {
  if (GROQ_API_KEY) {
    const trimmed = String(prompt || "").slice(0, 3000);
    const estimatedTokens = _estimateTokens(trimmed) + 1000;

    // Try GROQ_MODEL_SMALL first, then any non-exhausted pool model
    const modelsToTry = [
      GROQ_MODEL_SMALL,
      ...GROQ_LESSON_POOL.filter(m => m !== GROQ_MODEL_SMALL && !_groqModelTPDExhausted[m])
    ];

    for (const model of modelsToTry) {
      if (_groqModelTPDExhausted[model]) continue;
      try {
        await _groqWaitIfNeeded(estimatedTokens);

        const response = await fetch(GROQ_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${GROQ_API_KEY}`
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: "You are TalentBridge AI." },
              { role: "user",   content: trimmed }
            ],
            temperature: 0.3,
            max_tokens: 1000
          })
        });

        if (response.ok) {
          const body = await response.json();
          _groqRecordTokens(body?.usage?.total_tokens || estimatedTokens);
          const text = body?.choices?.[0]?.message?.content;
          if (text) return String(text);
        } else {
          const bodyText = await response.text();
          const isTPD = bodyText.includes("tokens per day") || bodyText.includes("TPD");
          if (isTPD) {
            _groqModelTPDExhausted[model] = true;
            console.warn(`[aiService] Groq TPD exhausted for model: ${model} (callAIText). Trying next...`);
            continue;
          }
          const isDeadModel =
            bodyText.includes("model_decommissioned") ||
            bodyText.includes("model_not_found") ||
            (response.status === 404 && bodyText.includes("does not exist"));
          if (isDeadModel) {
            _groqModelTPDExhausted[model] = true;
            console.warn(`[aiService] Groq model ${model} is unavailable (callAIText). Permanently skipping.`);
            continue;
          }
        }
      } catch {
        // try next model
      }
    }
  }

  return String(fallbackText || "");
}

export async function generateApplicationStatusEmail({
  applicantName,
  companyName,
  opportunityTitle,
  status,
  startDate,
  nextStep,
  customNote
}) {
  const normalizedStatus = String(status || "reviewed").toLowerCase();
  return callAIJSON(
    "generateApplicationStatusEmail",
    {
      applicantName: String(applicantName || "").trim(),
      companyName: String(companyName || "").trim(),
      opportunityTitle: String(opportunityTitle || "").trim(),
      status: normalizedStatus,
      startDate: startDate ? String(startDate).trim() : "",
      nextStep: nextStep ? String(nextStep).trim() : "",
      customNote: String(customNote || "").trim(),
      constraints: [
        "Write a professional, warm email message body only (plain text).",
        "No markdown, no HTML, no signature blocks with addresses.",
        "Include companyName and opportunityTitle naturally.",
        "Mention the status clearly.",
        "If status=hired: include startDate if provided; if missing, ask the candidate to confirm availability and propose start date.",
        "If status=shortlisted: include nextStep if provided; if missing, propose a next step (interview / assessment) and ask for availability.",
        "If status=rejected: be respectful and encouraging.",
        "If customNote provided: incorporate it as the employer's note."
      ].join("\n")
    },
    "{subject:string,text:string}",
    ({ applicantName: n, companyName: c, opportunityTitle: t, status: s, startDate: sd, nextStep: ns, customNote: note }) => {
      const safeName = n || "there";
      const subjectBase = t ? `${t}` : "your application";
      const subject =
        s === "hired"
          ? `Congratulations — offer update for ${subjectBase}`
          : s === "shortlisted"
            ? `Next steps — ${subjectBase}`
            : s === "rejected"
              ? `Update on ${subjectBase}`
              : `Update on ${subjectBase}`;

      const lines = [];
      lines.push(`Hi ${safeName},`, "");
      if (s === "hired") {
        lines.push(`Congratulations — ${c || "our team"} would like to move forward with you for the ${t || "role"}.`);
        if (sd) {
          lines.push(`Proposed start date: ${sd}.`);
        } else {
          lines.push("We’d like to confirm your availability and agree on a start date. When could you start?");
        }
        lines.push("");
        lines.push("Please reply to confirm, and we will share the next onboarding steps.");
      } else if (s === "shortlisted") {
        lines.push(`Good news — you have been shortlisted for the ${t || "role"} at ${c || "our company"}.`);
        if (ns) {
          lines.push(`Next step: ${ns}.`);
        } else {
          lines.push("Next step: a short interview to discuss your experience and role fit. Please share your availability for the next few days.");
        }
      } else if (s === "rejected") {
        lines.push(`Thank you for applying for the ${t || "role"} at ${c || "our company"}.`);
        lines.push("After review, we will not be moving forward at this time.");
        lines.push("");
        lines.push("We appreciate your time and encourage you to apply again for future opportunities.");
      } else {
        lines.push(`We’re writing with an update on your application for the ${t || "role"} at ${c || "our company"}.`);
        lines.push(`Current status: ${s || "reviewed"}.`);
      }
      if (note) {
        lines.push("", note);
      }
      lines.push("", "Best regards,");
      lines.push(c || "Hiring Team");
      return { subject, text: lines.join("\n") };
    }
  );
}

export async function generateLessonContent({
  title,
  difficulty,
  topic,
  durationMinutes = 60,
  targetOutcomes = [],
  continuationMode = "single",
  previousLessonContext = "",
  seriesLength = 1,
  endGoal = "",
  includeProject = false,
  projectBrief = "",
  curriculumTopics = [],
  targetTopicIndex = 0,
  targetTopicTitle = ""
}) {
  const cleanLabel = (raw, fallback = "Untitled") => {
    const s = String(raw || "").replace(/\s+/g, " ").trim();
    return s || fallback;
  };
  const uniquifyByLabel = (arr = []) => {
    const used = new Map();
    return arr.map((name, idx) => {
      const base = cleanLabel(name, `Topic ${idx + 1}`);
      const seen = used.get(base) || 0;
      used.set(base, seen + 1);
      return seen === 0 ? base : `${base} (${seen + 1})`;
    });
  };
  const pickSeriesTopics = () => {
    const list = Array.isArray(curriculumTopics) ? curriculumTopics.map((x) => String(x || "")).filter(Boolean) : [];
    const start = Number.isFinite(Number(targetTopicIndex)) ? Number(targetTopicIndex) : 0;
    const desired = Math.max(1, Number(seriesLength || 1));
    if (list.length) {
      const sliced = list.slice(start, start + desired);
      if (sliced.length >= desired) return uniquifyByLabel(sliced);
      const seeds = [
        ...sliced,
        ...Array.from({ length: desired - sliced.length }).map((_, idx) => `Topic ${sliced.length + idx + 1} - ${title}`)
      ];
      return uniquifyByLabel(seeds);
    }
    const seeds = Array.from({ length: desired }).map((_, idx) => (idx === 0 ? topic : `Topic ${idx + 1} after ${topic}`));
    return uniquifyByLabel(seeds);
  };
  const detectLanguage = (name) => {
    const n = String(name || "").toLowerCase();
    if (n.includes("java") && !n.includes("javascript") && !n.includes("typescript")) return "java";
    if (n.includes("python") || n.includes("django") || n.includes("flask") || n.includes("pandas") || n.includes("numpy") || n.includes("fastapi")) return "python";
    if (n.includes("typescript") || n.includes("ts ")) return "typescript";
    if (n.includes("javascript") || n.includes("node") || n.includes("express") || n.includes("react") || n.includes("frontend") || n.includes("next.js")) return "javascript";
    if (n.includes("sql") || n.includes("database") || n.includes("mysql") || n.includes("postgres") || n.includes("sqlite")) return "sql";
    if (n.includes("html") || n.includes("css") || n.includes("tailwind") || n.includes("bootstrap")) return "html";
    if (n.includes("docker") || n.includes("container") || n.includes("kubernetes") || n.includes("k8s")) return "bash";
    if (n.includes("git") || n.includes("github") || n.includes("ci/cd") || n.includes("devops") || n.includes("linux") || n.includes("bash") || n.includes("shell")) return "bash";
    if (n.includes("c#") || n.includes("dotnet") || n.includes(".net") || n.includes("csharp")) return "csharp";
    if (n.includes("php") || n.includes("laravel") || n.includes("symfony")) return "php";
    if (n.includes("ruby") || n.includes("rails")) return "ruby";
    if (n.includes("go ") || n.includes("golang")) return "go";
    if (n.includes("rust")) return "rust";
    if (n.includes("swift") || n.includes("ios")) return "swift";
    if (n.includes("kotlin") || n.includes("android")) return "kotlin";
    return null; // non-technical topic
  };

  const codeExamplesFor = (topicName) => {
    const lang = detectLanguage(topicName);
    if (!lang) return []; // not a technical topic
    const safe = String(topicName || "").replace(/"/g, "").replace(/[<>]/g, "");
    const topicLower = String(topicName || "").toLowerCase();
    const linuxLike = /(linux|bash|shell|terminal|command line)/i.test(topicLower);
    const sqlLike = /(sql|database|query)/i.test(topicLower);
    const fnName = safe.replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_]/g, "") || "example";

    const snippets = {
      java: (() => {
        // Pick a snippet based on what the topic is actually about
        if (/(if|else|condition|switch)/i.test(topicLower)) return {
          code: [
            "public class Main {",
            "  public static void main(String[] args) {",
            "    int score = 85;",
            "    String grade;",
            "    if (score >= 90) { grade = \"A\"; }",
            "    else if (score >= 80) { grade = \"B\"; }",
            "    else if (score >= 70) { grade = \"C\"; }",
            "    else { grade = \"F\"; }",
            "    System.out.println(\"Score: \" + score + \" -> Grade: \" + grade);",
            "",
            "    // Switch example",
            "    int day = 3;",
            "    switch (day) {",
            "      case 1: System.out.println(\"Monday\"); break;",
            "      case 2: System.out.println(\"Tuesday\"); break;",
            "      case 3: System.out.println(\"Wednesday\"); break;",
            "      default: System.out.println(\"Other day\");",
            "    }",
            "  }",
            "}"
          ].join("\n"),
          output: "Score: 85 -> Grade: B\nWednesday",
          explanation: "Grade classifier with if/else if/else. Switch maps an integer to a day name. The first matching case runs; break exits the switch."
        };
        if (/(loop|for|while|do.while)/i.test(topicLower)) return {
          code: [
            "public class Main {",
            "  public static void main(String[] args) {",
            "    // for loop — sum of array",
            "    int[] marks = {72, 88, 91, 65, 78};",
            "    int total = 0;",
            "    for (int i = 0; i < marks.length; i++) { total += marks[i]; }",
            "    System.out.println(\"Sum: \" + total);",
            "    System.out.printf(\"Average: %.1f%n\", (double) total / marks.length);",
            "",
            "    // for-each loop",
            "    for (int m : marks) { System.out.print(m + \" \"); }",
            "    System.out.println();",
            "",
            "    // while loop — countdown",
            "    int count = 5;",
            "    while (count > 0) { System.out.print(count-- + \" \"); }",
            "    System.out.println(\"Go!\");",
            "  }",
            "}"
          ].join("\n"),
          output: "Sum: 394\nAverage: 78.8\n72 88 91 65 78 \n5 4 3 2 1 Go!",
          explanation: "Three loop types in one program: indexed for, for-each, and while. Note the post-decrement (count--) in the while condition."
        };
        if (/(array|arraylist|list|collection)/i.test(topicLower)) return {
          code: [
            "import java.util.ArrayList;",
            "import java.util.Collections;",
            "",
            "public class Main {",
            "  public static void main(String[] args) {",
            "    ArrayList<Integer> grades = new ArrayList<>();",
            "    grades.add(85); grades.add(92); grades.add(67); grades.add(78); grades.add(95);",
            "    System.out.println(\"Grades: \" + grades);",
            "    System.out.println(\"Highest: \" + Collections.max(grades));",
            "    System.out.println(\"Lowest: \" + Collections.min(grades));",
            "    grades.remove(Integer.valueOf(67));  // remove by value",
            "    System.out.println(\"After remove: \" + grades);",
            "    int sum = 0;",
            "    for (int g : grades) { sum += g; }",
            "    System.out.printf(\"Average: %.1f%n\", (double) sum / grades.size());",
            "  }",
            "}"
          ].join("\n"),
          output: "Grades: [85, 92, 67, 78, 95]\nHighest: 95\nLowest: 67\nAfter remove: [85, 92, 78, 95]\nAverage: 87.5",
          explanation: "ArrayList of Integer grades. Collections.max/min find extremes. Remove by value (not index). for-each loop computes average."
        };
        if (/(class|object|oop|encapsulation)/i.test(topicLower)) return {
          code: [
            "public class BankAccount {",
            "  private String owner;",
            "  private double balance;",
            "",
            "  public BankAccount(String owner, double initial) {",
            "    this.owner = owner;",
            "    this.balance = initial;",
            "  }",
            "  public void deposit(double amount) { balance += amount; }",
            "  public void withdraw(double amount) {",
            "    if (amount > balance) System.out.println(\"Insufficient funds\");",
            "    else balance -= amount;",
            "  }",
            "  public String toString() { return owner + \": $\" + balance; }",
            "",
            "  public static void main(String[] args) {",
            "    BankAccount acc = new BankAccount(\"Alice\", 500.0);",
            "    acc.deposit(200);",
            "    acc.withdraw(100);",
            "    acc.withdraw(700);  // should fail",
            "    System.out.println(acc);",
            "  }",
            "}"
          ].join("\n"),
          output: "Insufficient funds\nAlice: $600.0",
          explanation: "BankAccount class: private fields, constructor, deposit/withdraw with validation, and toString override. 'this' refers to the current object."
        };
        if (/(method|function|return|overload)/i.test(topicLower)) return {
          code: [
            "public class Calculator {",
            "  // Method overloading — same name, different params",
            "  static int add(int a, int b) { return a + b; }",
            "  static double add(double a, double b) { return a + b; }",
            "  static int add(int a, int b, int c) { return a + b + c; }",
            "",
            "  static boolean isEven(int n) { return n % 2 == 0; }",
            "",
            "  public static void main(String[] args) {",
            "    System.out.println(add(3, 4));          // 7",
            "    System.out.println(add(1.5, 2.5));      // 4.0",
            "    System.out.println(add(1, 2, 3));       // 6",
            "    System.out.println(isEven(8));           // true",
            "    System.out.println(isEven(7));           // false",
            "  }",
            "}"
          ].join("\n"),
          output: "7\n4.0\n6\ntrue\nfalse",
          explanation: "Three overloaded add() methods: Java picks the right one based on argument types. isEven() returns boolean using modulo."
        };
        if (/(string|substring|split|replace)/i.test(topicLower)) return {
          code: [
            "public class Main {",
            "  public static void main(String[] args) {",
            "    String sentence = \"Java programming is fun and powerful\";",
            "    System.out.println(\"Length: \" + sentence.length());",
            "    System.out.println(\"Upper: \" + sentence.toUpperCase());",
            "    System.out.println(\"Sub: \" + sentence.substring(0, 4));",
            "    System.out.println(\"Contains Java: \" + sentence.contains(\"Java\"));",
            "    System.out.println(\"Replace: \" + sentence.replace(\"fun\", \"great\"));",
            "    String[] words = sentence.split(\" \");",
            "    System.out.println(\"Word count: \" + words.length);",
            "    System.out.println(\"First word: \" + words[0]);",
            "  }",
            "}"
          ].join("\n"),
          output: "Length: 36\nUpper: JAVA PROGRAMMING IS FUN AND POWERFUL\nSub: Java\nContains Java: true\nReplace: Java programming is great and powerful\nWord count: 6\nFirst word: Java",
          explanation: "Demonstrates the most-used String methods. split() returns a String array. substring(0,4) returns characters at index 0,1,2,3."
        };
        // Default intro / variables fallback
        return {
          code: [
            "public class Main {",
            "  public static void main(String[] args) {",
            "    // Java data types",
            "    String name = \"Alice\";",
            "    int age = 25;",
            "    double gpa = 3.85;",
            "    boolean enrolled = true;",
            "    char grade = \'A\';",
            "",
            "    System.out.println(\"Name:     \" + name);",
            "    System.out.println(\"Age:      \" + age);",
            "    System.out.printf(\"GPA:      %.2f%n\", gpa);",
            "    System.out.println(\"Enrolled: \" + enrolled);",
            "    System.out.println(\"Grade:    \" + grade);",
            "",
            "    // Arithmetic",
            "    int a = 10, b = 3;",
            "    System.out.println(a + \" + \" + b + \" = \" + (a + b));",
            "    System.out.println(a + \" % \" + b + \" = \" + (a % b));",
            "  }",
            "}"
          ].join("\n"),
          output: "Name:     Alice\nAge:      25\nGPA:      3.85\nEnrolled: true\nGrade:    A\n10 + 3 = 13\n10 % 3 = 1",
          explanation: "Java fundamentals: five data types (String, int, double, boolean, char), printf formatting, and basic arithmetic including modulo."
        };
      })(),
      python: {
        code: [
          `# ${safe} example`,
          `def ${fnName}(value):`,
          `    """Demonstrates ${safe}."""`,
          `    print(f"Input: {value}")`,
          `    result = str(value).upper()  # replace with actual logic`,
          `    print(f"Output: {result}")`,
          `    return result`,
          ``,
          `# Run it`,
          `${fnName}("hello world")`
        ].join("\n"),
        output: `Input: hello world\nOutput: HELLO WORLD`,
        explanation: `Python example for ${safe}. Replace the function body with your actual implementation.`
      },
      typescript: {
        code: [
          `// ${safe} example`,
          `function ${fnName}(input: string): string {`,
          `  console.log("Input:", input);`,
          `  const result: string = input.toUpperCase(); // replace with logic`,
          `  console.log("Output:", result);`,
          `  return result;`,
          `}`,
          ``,
          `${fnName}("hello world");`
        ].join("\n"),
        output: `Input: hello world\nOutput: HELLO WORLD`,
        explanation: `TypeScript example for ${safe} with typed function signature.`
      },
      javascript: {
        code: [
          `// ${safe} example`,
          `function ${fnName}(input) {`,
          `  console.log("Input:", input);`,
          `  const result = String(input).toUpperCase(); // replace with actual logic`,
          `  console.log("Output:", result);`,
          `  return result;`,
          `}`,
          ``,
          `${fnName}("hello world");`
        ].join("\n"),
        output: `Input: hello world\nOutput: HELLO WORLD`,
        explanation: `JavaScript example for ${safe}. Swap the function body with your real implementation.`
      },
      sql: {
        code: sqlLike
          ? [
              "-- Find customers with at least 2 orders",
              "SELECT customer_id, COUNT(*) AS total_orders",
              "FROM orders",
              "WHERE order_date >= '2026-01-01'",
              "GROUP BY customer_id",
              "HAVING COUNT(*) >= 2",
              "ORDER BY total_orders DESC;"
            ].join("\n")
          : [
              `-- ${safe} example`,
              `SELECT id, name, created_at`,
              `FROM users`,
              `WHERE active = 1`,
              `ORDER BY created_at DESC`,
              `LIMIT 10;`
            ].join("\n"),
        output: sqlLike ? "customer_id | total_orders (aggregated rows)" : `Returns up to 10 active users, newest first.`,
        explanation: `SQL query example relevant to ${safe}.`
      },
      html: {
        code: [
          `<!-- ${safe} example -->`,
          `<!DOCTYPE html>`,
          `<html lang="en">`,
          `<head>`,
          `  <meta charset="UTF-8">`,
          `  <title>${safe}</title>`,
          `  <style>`,
          `    body { font-family: sans-serif; padding: 1rem; }`,
          `    .box { background: #e0f7fa; padding: 1rem; border-radius: 6px; }`,
          `  </style>`,
          `</head>`,
          `<body>`,
          `  <div class="box">`,
          `    <h1>${safe}</h1>`,
          `    <p>Replace this content with your practice output.</p>`,
          `  </div>`,
          `</body>`,
          `</html>`
        ].join("\n"),
        output: `Renders a styled page with a heading: "${safe}"`,
        explanation: `Minimal HTML/CSS template for ${safe}. Edit the style and content blocks to practice.`
      },
      bash: {
        code: linuxLike
          ? [
              "#!/usr/bin/env bash",
              "# Linux basics: list files, count lines, search keyword",
              "set -e",
              "ls -la",
              "wc -l /etc/passwd",
              "grep -n \"root\" /etc/passwd || true"
            ].join("\n")
          : [
              `#!/bin/bash`,
              `# ${safe} example`,
              `echo "Starting: ${safe}"`,
              ``,
              `# Step 1: check environment`,
              `echo "Current directory: $(pwd)"`,
              ``,
              `# Step 2: perform the task`,
              `echo "Task complete."`,
              ``
            ].join("\n"),
        output: linuxLike ? "Directory listing + passwd count + grep matches" : `Starting: ${safe}\nCurrent directory: /home/user\nTask complete.`,
        explanation: `Shell script example for ${safe}.`
      },
      csharp: {
        code: [
          `// ${safe} example`,
          `using System;`,
          ``,
          `class Program {`,
          `    static void Main(string[] args) {`,
          `        Console.WriteLine("Learning: ${safe}");`,
          `        string input = "hello world";`,
          `        string result = input.ToUpper();`,
          `        Console.WriteLine("Output: " + result);`,
          `    }`,
          `}`
        ].join("\n"),
        output: `Learning: ${safe}\nOutput: HELLO WORLD`,
        explanation: `C# example for ${safe}. Modify the logic inside Main to practice.`
      },
      php: {
        code: [
          `<?php`,
          `// ${safe} example`,
          `function ${fnName}($input) {`,
          `    echo "Input: " . $input . PHP_EOL;`,
          `    $result = strtoupper($input);`,
          `    echo "Output: " . $result . PHP_EOL;`,
          `    return $result;`,
          `}`,
          ``,
          `${fnName}("hello world");`
        ].join("\n"),
        output: `Input: hello world\nOutput: HELLO WORLD`,
        explanation: `PHP example for ${safe}.`
      },
      ruby: {
        code: [
          `# ${safe} example`,
          `def ${fnName}(input)`,
          `  puts "Input: #{input}"`,
          `  result = input.upcase`,
          `  puts "Output: #{result}"`,
          `  result`,
          `end`,
          ``,
          `${fnName}("hello world")`
        ].join("\n"),
        output: `Input: hello world\nOutput: HELLO WORLD`,
        explanation: `Ruby example for ${safe}.`
      },
      go: {
        code: [
          `// ${safe} example`,
          `package main`,
          ``,
          `import (`,
          `    "fmt"`,
          `    "strings"`,
          `)`,
          ``,
          `func ${fnName}(input string) string {`,
          `    fmt.Println("Input:", input)`,
          `    result := strings.ToUpper(input)`,
          `    fmt.Println("Output:", result)`,
          `    return result`,
          `}`,
          ``,
          `func main() {`,
          `    ${fnName}("hello world")`,
          `}`
        ].join("\n"),
        output: `Input: hello world\nOutput: HELLO WORLD`,
        explanation: `Go example for ${safe}.`
      },
      rust: {
        code: [
          `// ${safe} example`,
          `fn ${fnName}(input: &str) -> String {`,
          `    println!("Input: {}", input);`,
          `    let result = input.to_uppercase();`,
          `    println!("Output: {}", result);`,
          `    result`,
          `}`,
          ``,
          `fn main() {`,
          `    ${fnName}("hello world");`,
          `}`
        ].join("\n"),
        output: `Input: hello world\nOutput: HELLO WORLD`,
        explanation: `Rust example for ${safe}.`
      },
      swift: {
        code: [
          `// ${safe} example`,
          `import Foundation`,
          ``,
          `func ${fnName}(_ input: String) -> String {`,
          `    print("Input: \\(input)")`,
          `    let result = input.uppercased()`,
          `    print("Output: \\(result)")`,
          `    return result`,
          `}`,
          ``,
          `${fnName}("hello world")`
        ].join("\n"),
        output: `Input: hello world\nOutput: HELLO WORLD`,
        explanation: `Swift example for ${safe}.`
      },
      kotlin: {
        code: [
          `// ${safe} example`,
          `fun ${fnName}(input: String): String {`,
          `    println("Input: $input")`,
          `    val result = input.uppercase()`,
          `    println("Output: $result")`,
          `    return result`,
          `}`,
          ``,
          `fun main() {`,
          `    ${fnName}("hello world")`,
          `}`
        ].join("\n"),
        output: `Input: hello world\nOutput: HELLO WORLD`,
        explanation: `Kotlin example for ${safe}.`
      }
    };

    const s = snippets[lang] || snippets.javascript;
    return [
      {
        language: lang,
        title: `${topicName} — ${lang} example`,
        code: s.code,
        output: s.output,
        explanation: s.explanation
      }
    ];
  };
  // ─── Lesson JSON schema ──────────────────────────────────────────────────────
  const LESSON_JSON_SCHEMA = `{
    "lessonBody": "string (full formatted lesson — MUST follow the 9-section tutor structure: Hook/Analogy → What Is It → Why It Matters → Full Explanation → Step-by-Step → Code/Examples → Common Mistakes → Practice → Mini Project. Write each section as full teaching paragraphs, never bullet outlines. Minimum 600 words.)",
    "analogy": "string (a relatable real-world analogy that explains the concept before any technical language — e.g. 'A for loop is like a chef repeating the same chopping motion for each vegetable in the bowl.')",
    "whatIs": "string (2-3 sentence plain-English definition of the topic — written for a complete beginner)",
    "whyUse": "string (why this topic matters in real jobs/projects — mention specific companies, roles, or tools that use it)",
    "visualDiagram": {
      "needed": "boolean (true if a diagram/chart/flowchart would significantly help understanding — e.g. for loops, data pipelines, business models, network diagrams, statistical distributions)",
      "type": "string (one of: flowchart | bar_chart | pie_chart | line_chart | table | network_diagram | funnel | none)",
      "description": "string (describe exactly what the diagram shows — e.g. 'A flowchart of the for loop execution: initialise → check condition → execute body → increment → repeat or exit')",
      "data": "object or null (structured data for the diagram if type is a chart — e.g. {labels:[], values:[]} for bar/pie charts)"
    },
    "learningOutcomes": ["string (actionable outcome starting with a verb — e.g. 'Write a Python function that accepts two arguments and returns their sum')"],
    "stepByStep": ["string (concrete numbered step the learner takes — specific enough to follow without guessing)"],
    "codeExamples": [
      {
        "language": "string",
        "title": "string (short descriptive title that states what this example demonstrates)",
        "code": "string — MUST be multi-line using newline characters; proper indentation (2 or 4 spaces); never one long horizontal line; real logic not placeholders",
        "output": "string (exact expected output when code is run)",
        "explanation": "string (6-8 sentences: explain what each key line does, trace the execution, explain WHY the output looks the way it does — written as if talking to a learner who has never seen this before)"
      }
    ],
    "practice": [
      {
        "task": "string (specific exercise — state exactly what to write, what input to use, and what output to expect)",
        "hint": "string (one-line hint if the learner gets stuck)",
        "expectedOutput": "string (exact or example output they should produce)"
      }
    ],
    "commonMistakes": [
      {
        "mistake": "string (specific beginner mistake for THIS topic — include the broken code snippet)",
        "fix": "string (concrete fix — show the corrected code and explain why it works)"
      }
    ],
    "troubleshooting": ["string (actionable step to debug or fix the most common issues with this topic)"],
    "keyTerms": [{"term": "string", "definition": "string (one plain-English sentence)"}],
    "summary": "string (3-5 complete sentences summarising what was covered and what the learner can now do)",
    "project": {
      "brief": "string (mini-project description specific to this topic)",
      "requirements": ["string (one requirement per item)"],
      "expectedOutput": "string (what the finished project should do)",
      "submissionHint": "string"
    }
  }`;

  const buildLessonInput = (topicName, order, total) => {
    const detectedLang = detectLanguage(topicName) || detectLanguage(String(title || "")) || null;
    const langRule = detectedLang
      ? `ALL code examples MUST use ${detectedLang}. Do NOT use any other language.`
      : `Choose the most appropriate language for "${topicName}" and use it consistently.`;

    const courseTitle = String(title || "Course").trim();
    const topicLower = String(topicName).toLowerCase();

    // Build a precise content guide so the AI knows exactly what to teach for this topic
    const topicContentGuide = (() => {
      if (detectedLang === "java") {
        if (/(intro|introduction|what is java|getting started|setup|environment)/i.test(topicLower))
          return "Teach: what Java is, JVM vs JDK vs JRE, first program: public class Main + main method + System.out.println. Show a Hello World program that declares String/int/double/boolean variables and prints them with labels. Include how to compile (javac) and run (java) from terminal.";
        if (/(variable|data type|primitive|int|double|boolean|char)/i.test(topicLower))
          return "Teach: all 8 Java primitives (byte/short/int/long/float/double/char/boolean), String (non-primitive), variable declaration syntax, assignments, type casting, and printing. Show 3 examples: numeric arithmetic, String concatenation, boolean logic.";
        if (/(if|else|condition|comparison|switch)/i.test(topicLower))
          return "Teach: if/else if/else, comparison operators (==, !=, <, >, <=, >=), logical operators (&&, ||, !), switch statement with break/default. Show a grade calculator (score to A/B/C/F) and a switch mapping integer to day name.";
        if (/(loop|for|while|do.while|iteration)/i.test(topicLower))
          return "Teach: indexed for loop, for-each loop, while loop, do-while loop, break and continue. Show: sum of array with indexed for, for-each printing elements, while countdown, nested loops for multiplication table.";
        if (/(array|arraylist|list|collection)/i.test(topicLower))
          return "Teach: array declaration/initialisation/access, ArrayList (add/remove/get/size), iterating with for-each, Collections.sort/max/min. Show a student grade list: add grades, sort, find max/min, compute average, remove lowest.";
        if (/(method|function|return|parameter|overload)/i.test(topicLower))
          return "Teach: method declaration, parameters, return types, void vs returning value, method overloading (same name different params), scope. Show a Calculator class with 3 overloaded add() methods and a boolean helper method.";
        if (/(class|object|oop|encapsulation|field|constructor)/i.test(topicLower))
          return "Teach: class definition, private fields, constructor, getters/setters, new keyword, this keyword. Show a BankAccount class with owner/balance fields, deposit/withdraw methods with validation, toString override, and 2 object instances.";
        if (/(inheritance|extends|super|override|polymorphism)/i.test(topicLower))
          return "Teach: extends, super() call, @Override, polymorphism (parent reference to child). Show Animal parent with speak(), Dog and Cat subclasses overriding speak(), loop over Animal[] demonstrating polymorphism.";
        if (/(interface|abstract|implements)/i.test(topicLower))
          return "Teach: interface definition (abstract methods), implements keyword, abstract class with partial implementation. Show Drawable interface implemented by Circle and Rectangle; compare to abstract Shape.";
        if (/(exception|try|catch|finally|throw|error handling)/i.test(topicLower))
          return "Teach: try-catch-finally, multiple catch blocks, throwing exceptions, custom exception class extending RuntimeException. Show: division-by-zero handler, NumberFormatException from parseInt, custom InsufficientFundsException.";
        if (/(string|substring|split|replace|stringbuilder)/i.test(topicLower))
          return "Teach: String methods (length, charAt, substring, indexOf, contains, split, replace, trim, toUpperCase), String immutability, StringBuilder for efficient concatenation. Show parsing a CSV line, reversing words, building a sentence with StringBuilder.";
      }
      if (detectedLang === "python") {
        if (/(intro|introduction|what is|getting started)/i.test(topicLower))
          return "Teach: Python interpreter, print(), variables (no type declaration), input(), f-strings, basic arithmetic. Show a program that asks for name and age and prints a personalised message with a calculation.";
        if (/(list|array)/i.test(topicLower))
          return "Teach: list creation, indexing, slicing, append/remove/pop, list comprehensions, sorted(). Show student grade list: add grades, find max/min/average, filter passing grades with comprehension.";
        if (/(dict|dictionary)/i.test(topicLower))
          return "Teach: dict creation/access/update/delete, .items()/.keys()/.values(), nested dicts. Show word frequency counter for a paragraph.";
        if (/(function|def|lambda)/i.test(topicLower))
          return "Teach: def, parameters, defaults, *args, **kwargs, return, lambda, scope (local vs global). Show temperature converter with multiple unit options.";
        if (/(class|oop|object)/i.test(topicLower))
          return "Teach: class, __init__, self, methods, class vs instance variables, inheritance, __str__. Show BankAccount with deposit/withdraw/balance.";
      }
      // ── Data analytics topics ──────────────────────────────────────────────
      if (/(data.?analytic|data.?science|pandas|numpy|matplotlib|seaborn|statistic|distribution|correlation|regression|hypothesis|visualization)/i.test(topicLower))
        return `Teach "${topicName}" as a complete data analytics lesson. Include: (1) Conceptual explanation with a real-world data scenario. (2) Python code using pandas/numpy/matplotlib/seaborn — real data manipulation, not string examples. (3) Visualisation code that produces an actual chart. (4) Statistical interpretation of results. (5) Set visualDiagram.needed=true and describe the most useful chart type for this topic.`;
      // ── Entrepreneurship / business topics ────────────────────────────────
      if (/(entrepren|startup|business.?model|revenue|customer|market|pitch|mvp|validate|canvas|brand|pricing|funding)/i.test(topicLower))
        return `Teach "${topicName}" as a practical entrepreneurship lesson. Include: (1) The concept explained with a real startup example. (2) A step-by-step framework the learner can apply today. (3) Real-world case studies (name actual companies). (4) A template or worksheet the learner fills in for their own idea. (5) Common founder mistakes with specific examples. NO code examples — use frameworks, calculations, and templates instead.`;
      return `Teach the EXACT concept of "${topicName}" within "${courseTitle}". Use REAL data and algorithms — not placeholder logic. Show 3 distinct working code examples that each cover a different aspect of this topic.`;
    })();

    // Detect if this topic benefits from a visual diagram
    const visualNote = /(loop|flow|pipeline|funnel|distribution|chart|model|canvas|hierarchy|process|cycle|workflow|algorithm|sort|search|recursion|data.?flow|business.?model|marketing|statistic|regression)/i.test(topicLower)
      ? "IMPORTANT: Set visualDiagram.needed=true and describe the diagram clearly."
      : "";

    return {
      SYSTEM_ROLE: "You are a senior instructor at a world-class coding bootcamp and business school. Write lessons that feel like a patient, expert tutor sitting next to the learner — never a textbook. Use analogies, real examples, and full walkthroughs.",
      trackTitle: courseTitle,
      topicName: String(topicName || "").trim(),
      lessonPosition: `Lesson ${order} of ${total}`,
      difficulty,
      durationMinutes,
      primaryLanguage: detectedLang || "auto-detect",
      LANGUAGE_RULE: langRule,
      VISUAL_NOTE: visualNote,
      WHAT_TO_TEACH: topicContentGuide,
      RULES: [
        `RULE 1 — TUTOR STRUCTURE: Write lessonBody as a tutor teaching face-to-face. Use this exact progression: (1) Hook — start with a relatable analogy or real-world problem. (2) Concept — explain what "${topicName}" is in plain English. (3) Why it matters — name specific jobs/tools that use it. (4) Full explanation — go deep with syntax, mechanics, examples. (5) Step-by-step — numbered steps the learner follows. (6) Code walkthroughs — explain EVERY line. (7) Common mistakes — show broken code then fixed code. (8) Practice — 6 exercises with expected outputs. (9) Mini project. MINIMUM 600 words in lessonBody.`,
        `RULE 2 — CODE EXAMPLES: Write exactly 3 DIFFERENT working programs. Example 1: the simplest possible demonstration. Example 2: a realistic use case. Example 3: a harder variation or combination. Use WHAT_TO_TEACH as blueprint. FORBIDDEN: toUpperCase() as main logic on non-string topics, "replace with logic" comments, hello world on non-intro topics.`,
        `RULE 3 — EXPLANATIONS: Each codeExamples[].explanation must be 6-8 sentences. Trace execution line by line. Explain WHY each line is needed. Explain what happens in memory or on screen. Write for someone who has never coded before.`,
        `RULE 4 — PRACTICE: 6 exercises. Each must state: (a) exactly what to write, (b) what input to use, (c) the exact expected output. Include a one-line hint per exercise.`,
        `RULE 5 — COMMON MISTAKES: 3 mistakes. Each must include the BROKEN code snippet and the FIXED code snippet with explanation of why the fix works.`,
        `RULE 6 — VISUALS: Set visualDiagram.needed=true if a diagram/chart/flowchart would genuinely help (loops, data flow, business models, statistics, pipelines, hierarchies, comparisons). Set the correct type and write a precise description of what the diagram shows.`,
        `RULE 7 — KEY TERMS: Include 4-6 key terms with plain-English definitions (1 sentence each).`,
        `RULE 8 — ANALOGY: Always provide an analogy field. Make it concrete and funny/memorable if possible.`,
        `RULE 9 — PROJECT: Build something REAL that uses "${topicName}" as its core mechanic. Include 4-5 specific requirements and state exactly what the finished project should produce.`,
        `RULE 10 — NO GENERIC CONTENT: Every sentence must specifically explain "${topicName}" in the context of "${courseTitle}". Zero filler text.`
      ].join(" | ")
    };
  };

  const buildLessonFallback = (topicName) => {
    const lang = detectLanguage(topicName) || detectLanguage(String(title || "")) || null;
    const safe = String(topicName || "").replace(/"/g, "").replace(/[<>]/g, "");
    const tl = topicName.toLowerCase();
    const courseTitle = String(title || "Course").trim();

    // ── Topic-aware content lookup ──────────────────────────────────────────────
    // Returns { whatIs, whyUse, explanation, steps, outcomes, mistakes, tips, exercises, projectBrief }
    // keyed on the detected topic. Covers Java, Linux, Python, and generic fallback.
    const topicContent = (() => {
      // ── LINUX / BASH topics ────────────────────────────────────────────────
      if (/(linux|bash|shell|terminal|command.?line|environment|setup)/i.test(tl)) {
        if (/(setup|environment|install|getting.?started|intro)/i.test(tl)) return {
          whatIs: "Setting up a Linux environment means installing Linux, configuring the shell, and installing the core tools you need to write, run, and debug code. It is the foundation every developer needs before writing a single line of production code.",
          whyUse: "Linux powers over 90% of the world's servers. Knowing how to set up and navigate a Linux environment is a non-negotiable skill for backend developers, DevOps engineers, and data scientists.",
          explanation: `A Linux environment consists of three layers:\n\n1. The Kernel — the core of the OS that talks to hardware.\n2. The Shell — your command-line interface (bash, zsh). You type commands here.\n3. User Space — your text editor, package manager, and installed tools.\n\nCommon Linux distributions for developers: Ubuntu (easiest to start), Debian (stable), and Arch (full control). Most cloud servers run Ubuntu or Amazon Linux.\n\nKey commands to know immediately:\n  ls -la          — list files with permissions\n  cd /path/to/dir — change directory\n  pwd             — print current directory\n  mkdir mydir     — create a folder\n  touch file.txt  — create an empty file\n  cat file.txt    — display file contents\n  sudo apt update — update package list (Ubuntu)\n  sudo apt install <package> — install software`,
          steps: [
            "Install Ubuntu (dual boot, VM via VirtualBox, or WSL2 on Windows).",
            "Open a terminal: Ctrl+Alt+T on Ubuntu desktop.",
            "Run: sudo apt update && sudo apt upgrade to update all packages.",
            "Install essentials: sudo apt install git curl wget build-essential",
            "Configure git: git config --global user.name 'Your Name' && git config --global user.email 'you@email.com'",
            "Learn your editor: install VS Code (snap install code) or use nano for quick edits.",
            "Practice: create a folder, write a bash script, and run it with bash script.sh"
          ],
          outcomes: [
            "Install and boot into a Linux environment (native, VM, or WSL2)",
            "Navigate the file system using ls, cd, pwd, mkdir, and rm",
            "Install packages using apt and verify installations",
            "Write and execute a simple bash script"
          ],
          mistakes: [
            { mistake: "Running commands as root (sudo su) all the time.", fix: "Use sudo only for specific commands. Running everything as root can permanently delete system files with no warning." },
            { mistake: "Forgetting sudo before apt install, causing 'Permission denied' errors.", fix: "Package management always requires elevated privileges. Use: sudo apt install <name>" },
            { mistake: "Using Windows-style paths (C:\\Users\\...) in Linux terminal.", fix: "Linux uses forward slashes and starts at /. Your home directory is /home/yourname or shorthand ~" }
          ],
          tips: ["Use Tab to autocomplete file names — saves typos.", "Use Ctrl+C to cancel a running command.", "man <command> shows the full manual for any command.", "Use history to see your last 500 commands."],
          exercises: [
            { task: "Open a terminal and run: ls /etc | head -20. List what you see and explain what /etc stores.", expectedOutput: "A list of config files. /etc stores system-wide configuration files." },
            { task: "Create a directory called myproject, enter it, and create 3 empty files: main.sh, README.md, config.txt", expectedOutput: "ls inside myproject shows all 3 files." },
            { task: "Write a bash script hello.sh that prints 'Hello from Linux!' and run it with bash hello.sh", expectedOutput: "Hello from Linux!" },
            { task: "Install tree using sudo apt install tree, then run tree ~ to see your home directory structure.", expectedOutput: "A tree diagram of your home folder." },
            { task: "Use grep to search for the word 'root' in /etc/passwd: grep 'root' /etc/passwd", expectedOutput: "Lines from /etc/passwd that contain the word root, including the root user entry." },
            { task: "Check how much disk space you have with df -h and how much RAM with free -h", expectedOutput: "Human-readable disk and memory usage summary." }
          ],
          projectBrief: "Build a bash setup script (setup.sh) that: (1) Updates packages, (2) Installs git, curl, and tree, (3) Creates a ~/workspace folder, (4) Prints 'Environment ready!' when done. Run it on a fresh terminal and verify each step."
        };

        if (/(file.?system|navigate|directory|path|permission)/i.test(tl)) return {
          whatIs: "The Linux file system is a hierarchical tree of directories starting at / (root). Every file, device, and process is represented as a path within this tree.",
          whyUse: "Understanding the file system lets you find config files, manage logs, set permissions, and deploy applications confidently on any Linux server.",
          explanation: `Key directories every developer must know:\n  /         — root of the entire file system\n  /home     — user home directories (/home/alice, /home/bob)\n  /etc      — system configuration files (nginx.conf, ssh/sshd_config)\n  /var/log  — application and system logs\n  /tmp      — temporary files (cleared on reboot)\n  /usr/bin  — user-installed programs\n  /opt      — third-party software installs\n\nFile permissions — every file has 3 sets of rwx for owner/group/others:\n  -rw-r--r-- 1 alice users 1234 May 8 10:00 file.txt\n   ^owner ^group ^others\n  chmod 755 file.sh  — make a script executable\n  chown alice:users file.txt — change owner`,
          steps: [
            "Run pwd to see where you are. Then ls -la to see all files including hidden ones.",
            "Navigate: cd /var/log and list log files with ls -lh",
            "Read a file: cat /etc/hostname to see your machine name.",
            "Check permissions: ls -la /etc/passwd — note who can read/write it.",
            "Change permissions: create a file, chmod 600 file.txt, then try reading as another user.",
            "Find files: find /home -name '*.txt' to search for all text files."
          ],
          outcomes: [
            "Explain the purpose of /, /etc, /var, /home, /tmp",
            "Read and interpret file permission strings like -rwxr-xr--",
            "Use chmod and chown to change permissions and ownership",
            "Use find and grep to locate files by name or content"
          ],
          mistakes: [
            { mistake: "Running rm -rf without checking the path first.", fix: "Always run ls on the path before deleting. rm -rf /home/user/logs is safe. rm -rf / is catastrophic." },
            { mistake: "Confusing relative paths (docs/file.txt) with absolute paths (/home/user/docs/file.txt).", fix: "Relative paths start from your current directory. Absolute paths start from /. Use pwd to know where you are." },
            { mistake: "Setting chmod 777 on files 'to fix permissions'.", fix: "777 gives everyone full read/write/execute access — a security risk. Use 755 for executables and 644 for regular files." }
          ],
          tips: ["ls -lh shows file sizes in human-readable format (KB, MB).", "~ is a shortcut for your home directory.", "Hidden files start with a dot: .bashrc, .gitconfig"],
          exercises: [
            { task: "Navigate to /var/log and list the 5 largest log files using: ls -lhS | head -5", expectedOutput: "Top 5 log files sorted by size descending." },
            { task: "Create a file secret.txt, write 'password=1234' into it, set permissions to 600, verify with ls -la", expectedOutput: "-rw------- 1 yourname yourname ... secret.txt" },
            { task: "Find all .conf files in /etc: find /etc -name '*.conf' 2>/dev/null | head -10", expectedOutput: "A list of 10 .conf files from /etc." },
            { task: "Use grep -r 'PORT' /etc to search for any config containing the word PORT", expectedOutput: "Lines from config files that mention PORT with their file paths." },
            { task: "Create a script run.sh, write echo 'Running', set it executable with chmod +x run.sh, and run ./run.sh", expectedOutput: "Running" },
            { task: "Check disk usage of your home folder: du -sh ~", expectedOutput: "Human-readable size of your home directory, e.g. '4.2G /home/yourname'" }
          ],
          projectBrief: "Write a bash script audit.sh that: (1) Lists all files in /etc modified in the last 7 days (find /etc -mtime -7), (2) Counts them, (3) Checks if /var/log/syslog exists and prints its size, (4) Outputs a summary report to ~/audit-report.txt"
        };
      }

      // ── JAVA topics ────────────────────────────────────────────────────────
      if (lang === "java") {
        if (/(intro|what is java|getting.?started|setup|jvm|jdk)/i.test(tl)) return {
          whatIs: "Java is a compiled, statically-typed, object-oriented programming language that runs on the Java Virtual Machine (JVM). Write once, run anywhere — the same .class file runs on Windows, Mac, or Linux.",
          whyUse: "Java is one of the most in-demand languages in enterprise software, Android development, and backend systems. Companies like Google, Amazon, and Netflix run Java at massive scale.",
          explanation: `Java program execution:\n  1. You write code in a .java file\n  2. javac compiles it to bytecode (.class file)\n  3. The JVM executes the bytecode on any platform\n\nJava vs JDK vs JRE:\n  JRE (Java Runtime Environment) — runs Java programs\n  JDK (Java Development Kit)     — JRE + compiler + tools (use this for dev)\n  JVM (Java Virtual Machine)     — the engine that executes bytecode\n\nEvery Java program must have:\n  public class ClassName { }        — class name must match filename\n  public static void main(String[] args) { }  — entry point`,
          steps: [
            "Install JDK 21: sudo apt install openjdk-21-jdk (Linux) or download from adoptium.net",
            "Verify: java --version and javac --version should both print version numbers.",
            "Create Main.java with your text editor.",
            "Write the Hello World program (see code example below).",
            "Compile: javac Main.java — creates Main.class",
            "Run: java Main — JVM executes Main.class",
            "See your output in the terminal."
          ],
          outcomes: [
            "Explain the difference between JDK, JRE, and JVM",
            "Write, compile, and run a Java program from the terminal",
            "Declare variables of type String, int, double, and boolean",
            "Print formatted output using System.out.println and printf"
          ],
          mistakes: [
            { mistake: "Class name does not match filename (class Hello in file Main.java).", fix: "The class name and filename MUST be identical. If your class is 'Main', the file must be 'Main.java'." },
            { mistake: "Forgetting to compile before running: java Main.java instead of javac Main.java first.", fix: "Step 1: javac Main.java (compiles). Step 2: java Main (runs). Never skip step 1." },
            { mistake: "Missing semicolons at end of statements.", fix: "Every Java statement ends with ;. The compiler will tell you exactly which line is missing it." }
          ],
          tips: ["Use System.out.println() to print with a newline, System.out.print() without.", "String is not a primitive — it's a class. It starts with a capital S.", "Java is case-sensitive: main ≠ Main ≠ MAIN"],
          exercises: [
            { task: "Write a Java program that prints your name, age, and favourite language on 3 separate lines.", expectedOutput: "Name: Alice\\nAge: 22\\nLanguage: Java" },
            { task: "Declare an int, double, boolean, and char variable. Print each with a label using System.out.println.", expectedOutput: "Four lines, one per variable type with its value." },
            { task: "Use System.out.printf to print a double to exactly 2 decimal places: printf('%.2f', 3.14159)", expectedOutput: "3.14" },
            { task: "Calculate and print: 17 % 5, 2 * 8, 100 / 3 (integer division), 100.0 / 3 (double division)", expectedOutput: "2\\n16\\n33\\n33.333333333333336" },
            { task: "Fix this broken program: public class main { public static void Main() { System.out.println('Hi') } }", expectedOutput: "Hi — after fixing: class name capitalised, args added to main, semicolon added, double quotes." },
            { task: "Write a program that concatenates firstName + ' ' + lastName and prints the full name.", expectedOutput: "Full name printed as one string." }
          ],
          projectBrief: "Build a PersonProfile.java program that declares variables for name (String), age (int), height (double), and isStudent (boolean). Print a formatted profile card using printf. Then calculate and print: years until retirement (65 - age) and height in cm (height * 100)."
        };

        if (/(variable|data.?type|primitive|int|double|boolean|char)/i.test(tl)) return {
          whatIs: "Java has 8 primitive data types (byte, short, int, long, float, double, char, boolean) that store simple values directly in memory. Everything else — including String — is an object.",
          whyUse: "Choosing the right data type prevents bugs, saves memory, and makes your code readable. Using int when you need long causes silent overflow. Using double for money causes rounding errors.",
          explanation: `The 8 Java primitives:\n  byte    — 8-bit integer,  range: -128 to 127\n  short   — 16-bit integer, range: -32,768 to 32,767\n  int     — 32-bit integer, range: -2 billion to 2 billion  ← most common\n  long    — 64-bit integer, suffix L: long x = 9_000_000_000L\n  float   — 32-bit decimal, suffix f: float x = 3.14f\n  double  — 64-bit decimal ← most common for decimals\n  char    — single character in single quotes: char c = 'A'\n  boolean — true or false only\n\nType casting:\n  int x = (int) 3.99;    // x = 3 (truncates, not rounds)\n  double d = (double) 5; // d = 5.0 (widening, safe)`,
          steps: [
            "Declare each primitive: int age = 25;",
            "Try arithmetic: int sum = 10 + 3; double ratio = 10.0 / 3;",
            "Try overflow: byte b = 127; b++; — what happens?",
            "Cast types: int x = (int) 9.99; print x to see truncation.",
            "Use long for large numbers: long bigNum = 9_000_000_000L;",
            "Compare with ==: boolean isAdult = age >= 18;"
          ],
          outcomes: [
            "Name all 8 Java primitive types and their size in bits",
            "Choose the correct type for a given value (age→int, price→double, grade→char)",
            "Perform type casting (widening and narrowing) correctly",
            "Avoid integer overflow by choosing the right type"
          ],
          mistakes: [
            { mistake: "Using float for money calculations (float price = 9.99f causes rounding errors).", fix: "Always use double or BigDecimal for financial values. float has only 6-7 significant digits." },
            { mistake: "Forgetting the L suffix on large long literals (long x = 9000000000 causes compile error).", fix: "Any integer literal over 2,147,483,647 needs the L suffix: long x = 9_000_000_000L" },
            { mistake: "Comparing Strings with == instead of .equals().", fix: "== checks if two variables point to the same object. .equals() checks if the content is the same. Always use str1.equals(str2) for Strings." }
          ],
          tips: ["Use underscores in large numbers for readability: 1_000_000", "char stores a single character in single quotes. String stores text in double quotes.", "boolean variables read like English: boolean isLoggedIn = true;"],
          exercises: [
            { task: "Declare variables for: a student's name, GPA, year (1-4), and whether they passed. Print all four.", expectedOutput: "Name: Alice, GPA: 3.75, Year: 2, Passed: true" },
            { task: "Demonstrate byte overflow: byte b = 127; b++; print b. Explain what happens.", expectedOutput: "-128 — byte wraps around from max to min." },
            { task: "Calculate and print: 10 / 3 (int division) and 10.0 / 3 (double division). Explain the difference.", expectedOutput: "3 and 3.3333333333333335" },
            { task: "Cast double to int: int x = (int) 9.99; int y = (int) -3.1; print both and explain.", expectedOutput: "9 and -3 — casting truncates toward zero, does not round." },
            { task: "Declare a char for the first letter of your name. Print it and print its ASCII value by casting to int.", expectedOutput: "A and 65 (for example)" },
            { task: "Create a long variable storing the current world population (~8,100,000,000). Print it.", expectedOutput: "8100000000" }
          ],
          projectBrief: "Write a BankAccount.java program (not a class yet — just a main method) that stores: accountHolder (String), balance (double), accountNumber (long), isActive (boolean). Print a formatted bank statement. Then simulate: deposit 500.00, withdraw 200.00, print new balance. Handle the case where withdrawal > balance."
        };

        if (/(loop|for|while|do.while|iteration)/i.test(tl)) return {
          whatIs: "Loops let your program repeat a block of code multiple times without rewriting it. Java has three loop types: for (when you know the count), while (when you don't), and do-while (runs at least once).",
          whyUse: "Loops are fundamental to almost every program. Processing a list of users, reading lines from a file, retrying a failed request — all of these require loops.",
          explanation: `Three loop types:\n\n1. for loop — use when you know exactly how many times to repeat:\n   for (int i = 0; i < 5; i++) { System.out.println(i); }\n   // Prints: 0 1 2 3 4\n\n2. while loop — use when you repeat until a condition becomes false:\n   int n = 1;\n   while (n <= 100) { n *= 2; }  // doubles n until it exceeds 100\n\n3. do-while loop — like while but ALWAYS runs the body at least once:\n   do { input = scanner.nextLine(); } while (input.isEmpty());\n\n4. for-each loop — cleaner syntax when iterating arrays/collections:\n   int[] scores = {85, 92, 78};\n   for (int s : scores) { System.out.println(s); }\n\nLoop control:\n  break    — exit the loop immediately\n  continue — skip current iteration, go to next`,
          steps: [
            "Write a for loop that prints 1 to 10.",
            "Write a while loop that prints powers of 2: 1, 2, 4, 8, 16, ... up to 1024.",
            "Write a for-each loop over an array of 5 student names.",
            "Add break to exit a loop early when a condition is met.",
            "Add continue to skip even numbers in a loop.",
            "Nest two loops to print a 5×5 multiplication table."
          ],
          outcomes: [
            "Write for, while, do-while, and for-each loops correctly",
            "Choose the right loop type for a given problem",
            "Use break and continue to control loop flow",
            "Avoid infinite loops by ensuring the condition eventually becomes false"
          ],
          mistakes: [
            { mistake: "Off-by-one error: for (int i = 0; i <= arr.length; i++) causes ArrayIndexOutOfBoundsException.", fix: "Use i < arr.length (strictly less than). Arrays are 0-indexed, so valid indices are 0 to length-1." },
            { mistake: "Infinite while loop because the condition never becomes false.", fix: "Always check: does your loop variable change inside the loop body? while (true) must always have a break condition." },
            { mistake: "Modifying the loop variable inside a for loop: for (int i = 0; i < 10; i++) { i += 2; }", fix: "Never modify i inside the loop body if the for statement already increments it. Use a while loop instead for custom step sizes." }
          ],
          tips: ["for (int i = n-1; i >= 0; i--) iterates backwards.", "Enhanced for-each cannot give you the index — use a regular for loop if you need i.", "Label nested loops to break the outer loop: outer: for(...) { for(...) { break outer; } }"],
          exercises: [
            { task: "Print the sum of all integers from 1 to 100 using a for loop.", expectedOutput: "Sum: 5050" },
            { task: "Print only odd numbers from 1 to 20 using continue to skip even numbers.", expectedOutput: "1 3 5 7 9 11 13 15 17 19" },
            { task: "Find the first number divisible by both 7 and 11 between 1 and 1000. Use break when found.", expectedOutput: "77" },
            { task: "Iterate an array {5, 3, 8, 1, 9, 2, 7} with for-each. Print max and min.", expectedOutput: "Max: 9, Min: 1" },
            { task: "Print a right-angle triangle of stars using nested loops. 5 rows.", expectedOutput: "*\\n**\\n***\\n****\\n*****" },
            { task: "Write a do-while loop that keeps asking (simulated with a counter) until a valid input (>0) is entered. Start with -5 and increment by 3.", expectedOutput: "Loop runs until value > 0, showing do-while executes at least once." }
          ],
          projectBrief: "Write a GradeAnalyser.java program: (1) Declare an array of 10 student scores (mix of values 40-100). (2) Use a for loop to compute total, average, highest, and lowest. (3) Use a for-each to count how many students passed (≥50). (4) Print a report. (5) Use a while loop to find the first score above 90."
        };
      }

      // ── PYTHON topics ─────────────────────────────────────────────────────
      if (lang === "python") {
        if (/(intro|what is python|getting.?started|setup)/i.test(tl)) return {
          whatIs: "Python is an interpreted, dynamically-typed, high-level language known for its clean syntax. It reads almost like English, making it the best first language for beginners and one of the most used languages in data science, automation, and web backends.",
          whyUse: "Python is the #1 language for data science, machine learning (TensorFlow, PyTorch), scripting, and backend APIs (Django, FastAPI). It's often the fastest path from idea to working prototype.",
          explanation: `Python key features:\n  No semicolons — newlines end statements\n  No braces — indentation (4 spaces) defines blocks\n  No type declarations — variables are dynamically typed\n  print() for output, input() for user input\n  f-strings for string formatting: f"Hello {name}"\n\nPython types:\n  str   — "hello"\n  int   — 42\n  float — 3.14\n  bool  — True / False  (capital T and F)\n  list  — [1, 2, 3]\n  dict  — {"key": "value"}\n  None  — like null in other languages`,
          steps: [
            "Install Python 3.12: sudo apt install python3 python3-pip (Linux) or python.org/downloads",
            "Verify: python3 --version",
            "Write hello.py: print('Hello, Python!')",
            "Run: python3 hello.py",
            "Try the interactive REPL: type python3 and experiment directly.",
            "Install VS Code + Python extension for syntax highlighting and debugging.",
            "Create a virtual environment: python3 -m venv venv && source venv/bin/activate"
          ],
          outcomes: [
            "Install Python and run a .py script from the terminal",
            "Use print() with f-strings for formatted output",
            "Declare variables of different types without type annotations",
            "Accept user input with input() and convert types with int() and float()"
          ],
          mistakes: [
            { mistake: "IndentationError: mixing tabs and spaces in the same file.", fix: "Use 4 spaces consistently. Never mix. Enable 'show whitespace' in your editor to spot the difference." },
            { mistake: "TypeError: input() always returns a string. Doing 5 + input('Enter number: ') crashes.", fix: "Convert input to the right type: age = int(input('Enter age: '))" },
            { mistake: "Using = instead of == in conditions: if x = 5 is a SyntaxError in Python.", fix: "= assigns a value. == compares. Conditions always use ==: if x == 5:" }
          ],
          tips: ["type(variable) tells you the type of any variable.", "Python list indexing starts at 0. my_list[-1] gets the last element.", "None is Python's null. Check for it with: if x is None:"],
          exercises: [
            { task: "Write a program that asks for your name and age, then prints: 'Hello Alice, you will be 30 next year!'", expectedOutput: "Hello [name], you will be [age+1] next year!" },
            { task: "Calculate and print the area of a circle. Ask the user for the radius. Use math.pi.", expectedOutput: "Area: 78.54 (for radius=5)" },
            { task: "Demonstrate 5 different Python types: str, int, float, bool, None. Print each with type().", expectedOutput: "Five lines showing value and <class 'type'>" },
            { task: "Convert '42.5' (a string) to float, add 7.5, print the result.", expectedOutput: "50.0" },
            { task: "Use an f-string to print a formatted receipt: item name, price (2 decimal places), and quantity.", expectedOutput: "Item: Coffee | Price: $3.50 | Qty: 2 | Total: $7.00" },
            { task: "Ask the user for two numbers and print their sum, difference, product, and quotient.", expectedOutput: "Four lines of arithmetic results." }
          ],
          projectBrief: "Build a BMI Calculator in Python: (1) Ask for name, weight (kg), and height (m). (2) Calculate BMI = weight / height². (3) Print the BMI to 2 decimal places. (4) Print the category: Underweight (<18.5), Normal (18.5-24.9), Overweight (25-29.9), Obese (≥30). (5) Handle invalid input (non-numeric) with try/except."
        };
      }

      // ── DATA ANALYTICS / DATA SCIENCE topics ──────────────────────────────
      if (/(data.?analytic|data.?science|statistic|pandas|numpy|visualization|matplotlib|seaborn|tableau|power.?bi|excel|pivot|regression|correlation|hypothesis|distribution|mean|median|mode|variance|sql.?analytic)/i.test(tl)) {
        const isIntro = /(intro|what is|getting.?started|overview)/i.test(tl);
        const isViz = /(visualiz|chart|plot|graph|matplotlib|seaborn|tableau|power.?bi)/i.test(tl);
        const isStats = /(statistic|mean|median|mode|variance|std|distribution|hypothesis|regression|correlation)/i.test(tl);
        const isPandas = /(pandas|dataframe|csv|clean|wrangl)/i.test(tl);

        if (isIntro) return {
          whatIs: "Data analytics is the process of collecting, cleaning, exploring, and interpreting data to answer real business questions and support decision-making. It combines statistics, programming, and domain knowledge.",
          whyUse: "Every company — from startups to governments — makes decisions based on data. Data analysts are among the most in-demand professionals globally, with roles in finance, health, retail, tech, and agriculture.",
          explanation: `The Data Analytics process (5 stages):\n\n1. Define the Question — 'Which product has the highest return rate?'\n2. Collect Data — databases, CSV files, APIs, surveys\n3. Clean Data — handle missing values, duplicates, wrong types\n4. Explore & Analyse — summary stats, group by, correlations\n5. Communicate — charts, dashboards, written insights\n\nCore tools:\n  Python (Pandas, NumPy, Matplotlib, Seaborn) — code-based analysis\n  SQL — query databases (SELECT, GROUP BY, JOIN, HAVING)\n  Excel / Google Sheets — quick analysis and pivot tables\n  Tableau / Power BI — interactive dashboards\n\nKey data types you will encounter:\n  Numeric (continuous)   — age, salary, temperature\n  Categorical (discrete) — country, product category, gender\n  Time series            — daily sales, monthly users\n  Text                   — customer reviews, support tickets`,
          steps: [
            "Install Python and Pandas: pip install pandas numpy matplotlib seaborn",
            "Load a dataset: import pandas as pd; df = pd.read_csv('sales.csv')",
            "Inspect: df.head(), df.shape, df.dtypes, df.describe()",
            "Check for missing values: df.isnull().sum()",
            "Create a summary: df.groupby('region')['sales'].sum()",
            "Plot a chart: df['sales'].plot(kind='bar'); plt.show()"
          ],
          outcomes: [
            "Explain the 5-stage data analytics process",
            "Load and inspect a CSV dataset using Pandas",
            "Compute summary statistics (mean, median, count, std)",
            "Create a basic bar chart or line chart from data"
          ],
          mistakes: [
            { mistake: "Analysing data before cleaning it. Missing values cause wrong averages (NaN propagates).", fix: "Always run df.isnull().sum() first. Fill or drop: df.fillna(0) or df.dropna()." },
            { mistake: "Confusing correlation with causation. High correlation ≠ one causes the other.", fix: "State: 'X and Y move together' — never 'X causes Y' without a controlled experiment." },
            { mistake: "Using the wrong chart type. A pie chart with 12 slices is unreadable.", fix: "Bar chart: comparisons. Line chart: trends over time. Scatter: relationships. Histogram: distribution." }
          ],
          tips: ["df.describe() gives count, mean, std, min, 25%, 50%, 75%, max in one call.", "df['col'].value_counts() shows frequency of each category.", "Always label your chart axes — unlabelled charts are meaningless."],
          exercises: [
            { task: "Load any CSV (use pd.read_csv). Print the shape, column names, and first 5 rows.", expectedOutput: "Shape: (rows, cols), column list, first 5 rows." },
            { task: "Compute mean, median, and std of a numeric column. Are mean and median close? What does the difference tell you?", expectedOutput: "Three numbers and a one-sentence interpretation." },
            { task: "Find the top 5 rows where sales > 1000, sorted descending.", expectedOutput: "5 rows with the highest sales values." },
            { task: "Group by a category column and compute the sum of a numeric column. Which category contributes most?", expectedOutput: "A series showing totals per category, highest identified." },
            { task: "Plot a line chart of a time-based column. Label x-axis 'Date', y-axis 'Value', add a title.", expectedOutput: "A labelled line chart displayed on screen." },
            { task: "Count missing values per column. Drop rows where the target column is null.", expectedOutput: "Missing value counts and the new row count after dropping." }
          ],
          projectBrief: "Download the Titanic dataset (or any CSV with at least 200 rows). (1) Load and inspect. (2) Clean: fill or drop missing values. (3) Compute survival rate by passenger class. (4) Create a bar chart showing survival rate per class. (5) Write 3 bullet-point insights about what the data tells you."
        };

        if (isViz) return {
          whatIs: "Data visualisation is the art of representing data as charts, graphs, and dashboards so that patterns, trends, and outliers become immediately visible to the human eye.",
          whyUse: "A table of 10,000 numbers tells you nothing at a glance. A well-designed chart reveals the same insight in 3 seconds. Every data analyst, data scientist, and business manager needs to communicate with visuals.",
          explanation: `Chart type selection guide:\n\n  Bar chart     — compare categories (sales per region, votes per candidate)\n  Line chart    — show trends over time (monthly revenue, daily active users)\n  Scatter plot  — show relationship between two numeric variables\n  Histogram     — show distribution (how are salaries spread? are they skewed?)\n  Box plot      — show median, quartiles, and outliers for groups\n  Pie chart     — show proportions (use only if ≤5 categories, totalling 100%)\n  Heatmap       — show a matrix of values (correlation matrix, sales by day/hour)\n\nMatplotlib basics:\n  import matplotlib.pyplot as plt\n  plt.figure(figsize=(10, 5))    — set canvas size\n  plt.plot(x, y)                 — line chart\n  plt.bar(categories, values)    — bar chart\n  plt.scatter(x, y, c=colors)    — scatter plot\n  plt.xlabel('label'); plt.ylabel('label'); plt.title('title')\n  plt.tight_layout(); plt.show()\n\nSeaborn (higher-level):\n  import seaborn as sns\n  sns.barplot(x='region', y='sales', data=df)\n  sns.heatmap(df.corr(), annot=True, cmap='coolwarm')`,
          steps: [
            "Import: import matplotlib.pyplot as plt; import seaborn as sns",
            "Prepare data: ensure your x and y arrays/series have the same length.",
            "Choose chart type based on your data (see guide above).",
            "Add labels: plt.xlabel(), plt.ylabel(), plt.title()",
            "Customise: plt.xticks(rotation=45), colours, markers.",
            "Save or display: plt.savefig('chart.png', dpi=150) or plt.show()"
          ],
          outcomes: [
            "Choose the correct chart type for a given data question",
            "Create bar, line, scatter, and histogram charts with Matplotlib",
            "Use Seaborn for styled heatmaps and category plots",
            "Label, title, and format charts for a professional audience"
          ],
          mistakes: [
            { mistake: "Plotting without labels or a title. No one knows what the axes represent.", fix: "Always: plt.xlabel('X label'); plt.ylabel('Y label'); plt.title('Chart Title')" },
            { mistake: "Using a pie chart with many categories — becomes impossible to read.", fix: "If you have more than 5 categories, use a bar chart sorted by value instead." },
            { mistake: "Not calling plt.tight_layout() — labels get cut off.", fix: "Call plt.tight_layout() just before plt.show() or plt.savefig() to fix overlapping text." }
          ],
          tips: ["sns.set_theme() applies a clean default style in one line.", "figsize=(12, 5) makes wide charts that don't crowd the x-axis labels.", "plt.subplot(1, 2, 1) lets you show two charts side by side."],
          exercises: [
            { task: "Create a bar chart of 5 countries and their GDP. Sort by GDP descending. Add all labels.", expectedOutput: "A sorted, labelled bar chart." },
            { task: "Load daily temperature data (or fabricate 30 days of data). Plot a line chart with a horizontal dashed line at the mean.", expectedOutput: "Line chart with mean reference line." },
            { task: "Create a scatter plot of height vs weight for 50 people. Add colour by gender.", expectedOutput: "Scatter with two-colour groups." },
            { task: "Plot a histogram of 1000 random salary values (use np.random.normal(50000, 15000, 1000)). Add a vertical line at the mean.", expectedOutput: "Bell-shaped histogram with mean line." },
            { task: "Create a 4×4 correlation heatmap using sns.heatmap. Use a dataset with at least 4 numeric columns.", expectedOutput: "Colour-coded correlation matrix with numbers annotated." },
            { task: "Create a dashboard of 4 subplots (bar, line, scatter, histogram) from the same dataset.", expectedOutput: "2×2 grid of charts, each with its own title and labels." }
          ],
          projectBrief: "Using a real dataset (e.g. world happiness index, COVID stats, or e-commerce sales): (1) Create a dashboard with 4 charts in a 2×2 grid. (2) Each chart must answer a different question. (3) Use both Matplotlib and Seaborn. (4) Save the dashboard as 'dashboard.png'. (5) Write a 5-sentence paragraph below the code interpreting what the charts reveal."
        };

        if (isStats) return {
          whatIs: "Statistics is the science of collecting, summarising, and drawing conclusions from data. Descriptive statistics summarise what data looks like; inferential statistics let you draw conclusions about a larger population from a sample.",
          whyUse: "Every A/B test, clinical trial, machine learning model, and business report relies on statistics. A data analyst who cannot interpret p-values, confidence intervals, or distributions will draw wrong conclusions from correct data.",
          explanation: `Descriptive statistics:\n  Mean    — average: sum(values) / count. Sensitive to outliers.\n  Median  — middle value when sorted. Robust to outliers.\n  Mode    — most frequent value.\n  Std Dev — average distance from the mean. Low = data clustered; High = spread out.\n  Range   — max - min.\n  IQR     — 75th percentile - 25th percentile. Measures middle spread.\n\nDistributions:\n  Normal (bell curve)    — most values near the mean, symmetric (e.g. heights)\n  Right-skewed           — long tail to the right (e.g. incomes, house prices)\n  Left-skewed            — long tail to the left (e.g. age at retirement)\n  Uniform                — every value equally likely (e.g. rolling a fair die)\n\nHypothesis testing (in plain English):\n  Null hypothesis (H0)  — 'There is NO difference' (your default assumption)\n  Alt hypothesis  (H1)  — 'There IS a difference' (what you want to prove)\n  p-value               — probability of seeing your result if H0 is true\n  If p < 0.05: reject H0 (significant result)\n  If p ≥ 0.05: fail to reject H0 (not significant)\n\nCorrelation:\n  r = 1.0   — perfect positive correlation\n  r = 0.0   — no linear relationship\n  r = -1.0  — perfect negative correlation\n  r > 0.7 or r < -0.7 is considered strong`,
          steps: [
            "Compute descriptive stats: import numpy as np; np.mean(data), np.median(data), np.std(data)",
            "Plot the distribution: plt.hist(data, bins=20); plt.show()",
            "Identify skew: if mean > median → right skewed; if mean < median → left skewed.",
            "Check correlation: df.corr() for all numeric columns; sns.heatmap(df.corr()) to visualise.",
            "Run a t-test: from scipy import stats; stats.ttest_ind(group_a, group_b)",
            "Interpret: if p < 0.05, the groups are significantly different."
          ],
          outcomes: [
            "Calculate and interpret mean, median, std, and IQR",
            "Identify whether a distribution is normal, right-skewed, or left-skewed",
            "Interpret a correlation coefficient (r value)",
            "Set up and interpret a simple hypothesis test (t-test)"
          ],
          mistakes: [
            { mistake: "Using mean for skewed data (e.g. average salary). Outliers pull the mean high, making it misleading.", fix: "Report the median for skewed distributions. If mean = $85k but median = $52k, the median is more representative." },
            { mistake: "Confusing statistical significance with practical significance. A p=0.001 result might mean a 0.5% improvement.", fix: "Always report effect size, not just p-value. A tiny p-value with huge sample size can mean a tiny real-world effect." },
            { mistake: "Concluding correlation = causation. Ice cream sales correlate with drowning rates (confounding variable: summer).", fix: "Correlation measures co-movement, not cause. Look for confounding variables and design experiments to establish causation." }
          ],
          tips: ["df.describe() gives all key stats in one call.", "sns.boxplot() shows median, IQR, and outliers visually.", "A p-value is NOT the probability that the null hypothesis is true — it is the probability of your data given H0."],
          exercises: [
            { task: "Generate 100 random normal values (mean=70, std=10). Print mean, median, std, min, max, and IQR.", expectedOutput: "Five numbers close to: mean≈70, median≈70, std≈10." },
            { task: "Load a dataset with salary data. Compare mean vs median. Which is higher? What does that tell you about the distribution?", expectedOutput: "Two numbers and a one-sentence interpretation of skew." },
            { task: "Compute the correlation between two numeric columns. Interpret the r value (weak/moderate/strong, positive/negative).", expectedOutput: "r value and a sentence interpretation." },
            { task: "Plot the salary distribution as a histogram. Is it normally distributed? Where does it skew?", expectedOutput: "A histogram and a sentence describing the shape." },
            { task: "Conduct a t-test between two groups. Report p-value and whether the difference is statistically significant.", expectedOutput: "p-value and a conclusion sentence." },
            { task: "Find and remove outliers using the IQR method (below Q1-1.5*IQR or above Q3+1.5*IQR). How many rows were removed?", expectedOutput: "Count of outliers removed and new dataset shape." }
          ],
          projectBrief: "Using a dataset with at least 3 numeric columns: (1) Compute full descriptive stats for each column. (2) Plot 3 histograms showing their distributions. (3) Compute and visualise the correlation matrix. (4) Identify the two most correlated columns. (5) Test whether two groups in the dataset (e.g. male vs female salary) are significantly different. (6) Write a 200-word summary interpreting all findings."
        };

        // Generic data analytics fallback
        return {
          whatIs: `${safe} is a data analytics concept that helps you extract meaningful insights from raw data. It is part of the standard toolkit used by data analysts and data scientists worldwide.`,
          whyUse: `Understanding ${safe} is essential for anyone working with data. It appears in job descriptions for Data Analyst, Business Analyst, Data Scientist, and BI Developer roles.`,
          explanation: `${safe} in the context of data analytics involves:\n\n1. Understanding the concept: what it measures or transforms.\n2. Applying it to a dataset: using Python (Pandas/NumPy), SQL, or Excel.\n3. Interpreting results: what do the numbers or charts tell you?\n4. Communicating findings: turning analysis into clear business recommendations.\n\nThe best way to learn ${safe} is to apply it to a real dataset — download a CSV from Kaggle or data.world and work through it step by step.`,
          steps: ["Define what question you want to answer with this technique.", "Prepare your dataset (clean nulls, fix types).", "Apply the technique using Python or SQL.", "Visualise the result.", "Interpret: what does the output tell you?", "Write one insight sentence for a non-technical audience."],
          outcomes: [`Explain what ${safe} does in plain English`, `Apply ${safe} to a real dataset in Python or SQL`, `Interpret the results and identify at least one insight`, `Visualise the output with an appropriate chart type`],
          mistakes: [
            { mistake: "Applying the technique before cleaning the data — missing values or wrong types corrupt results.", fix: "Always: df.isnull().sum() and df.dtypes before any analysis." },
            { mistake: "Reporting numbers without context — '45%' means nothing without a baseline.", fix: "Always compare: '45% vs 38% last quarter' or '45% compared to the industry average of 30%'." },
            { mistake: "Over-engineering with complex methods when a simple groupby or average answers the question.", fix: "Start simple. A df.groupby().mean() often answers 80% of business questions." }
          ],
          tips: ["Kaggle.com has hundreds of free datasets to practise on.", "The pandas cheat sheet (one Google search away) covers 90% of daily operations.", "Pair every number with a chart — humans process visuals 60,000× faster than text."],
          exercises: [
            { task: `Load a CSV and apply ${safe} to a numeric column. Print the result.`, expectedOutput: "Computed result with the column name and value." },
            { task: `Visualise the result of ${safe} with the most appropriate chart type.`, expectedOutput: "A labelled chart that clearly communicates the finding." },
            { task: `Apply ${safe} to two different groups (e.g. by region or category). Which group scores higher?`, expectedOutput: "A comparison table or chart with one insight sentence." },
            { task: `Find one outlier or anomaly in the data using ${safe}. Describe it.`, expectedOutput: "The outlier value, its row, and a sentence explaining why it is unusual." },
            { task: `Write a 3-sentence business insight based on your analysis.`, expectedOutput: "Three sentences: what you found, what it means, what action it suggests." },
            { task: `Export your analysis to a report: save charts as PNG and write results to a text file.`, expectedOutput: "Two files saved: chart.png and insights.txt." }
          ],
          projectBrief: `Using a dataset of your choice: (1) Apply ${safe} to answer a specific business question. (2) Create two visualisations. (3) Compute at least 3 statistics. (4) Write a 150-word business report summarising your findings and recommendations.`
        };
      }

      // ── ENTREPRENEURSHIP / BUSINESS topics ────────────────────────────────
      if (/(entrepren|startup|business|idea|market|revenue|profit|customer|pitch|investor|lean|mvp|canvas|brand|pricing|funding|product.?market|growth.?hack|scale|franchise|b2b|b2c|saas|e.?commerce|supply.?chain|cash.?flow|break.?even|valuation)/i.test(tl)) {
        const isBizModel = /(business.?model|revenue.?model|canvas|monetiz)/i.test(tl);
        const isIdea = /(idea|validate|problem|solution|mvp|prototype)/i.test(tl);
        const isMarketing = /(market|brand|customer|audience|segment|persona|go.?to.?market|growth|acquisition|retention)/i.test(tl);
        const isFinance = /(financ|revenue|profit|cost|cash.?flow|break.?even|valuation|funding|investor|pitch)/i.test(tl);

        if (isIdea) return {
          whatIs: "Business idea validation is the process of testing whether a problem is real, whether people will pay to solve it, and whether your proposed solution fits the market — before you spend money building anything.",
          whyUse: "90% of startups fail. The #1 reason: they built something nobody wanted. Validation lets you fail fast and cheaply — with customer conversations instead of wasted months of development.",
          explanation: `The Validation Framework (5 stages):\n\n1. IDENTIFY THE PROBLEM\n   Ask: Who has this problem? How painful is it (1-10)? How often? How do they solve it today?\n   Danger sign: You are solving a problem for yourself but no one else has it.\n\n2. CUSTOMER DISCOVERY\n   Talk to 10-20 potential customers BEFORE building anything.\n   Ask: "Walk me through the last time you faced this problem." NOT "Would you buy my product?"\n   Key insight: People are polite — 'I'd use it' ≠ 'I'll pay for it.'\n\n3. BUILD AN MVP (Minimum Viable Product)\n   The SMALLEST thing that delivers value and lets you learn.\n   Examples: a Google Form instead of an app. A WhatsApp group instead of a platform. A landing page with a signup button.\n\n4. TEST AND MEASURE\n   Define your success metric BEFORE the test: 10 signups? 3 paying customers? 50% retention after 2 weeks?\n   Run the test. Measure honestly.\n\n5. PIVOT OR PERSEVERE\n   If metrics pass → continue building.\n   If metrics fail → change the customer, problem, solution, or revenue model. NOT the success threshold.`,
          steps: [
            "Write down the problem in one sentence: 'People who [situation] struggle to [pain point] because [root cause].'",
            "Identify 3 specific types of people who have this problem (customer segments).",
            "Find 10 of them and ask for a 15-minute conversation.",
            "Run the customer discovery interview: listen, don't pitch.",
            "Build the simplest MVP that tests your core assumption.",
            "Set your success metric. Run the test for 2-4 weeks. Measure."
          ],
          outcomes: [
            "Write a clear problem statement in the 'who/pain/cause' format",
            "Conduct a 15-minute customer discovery interview",
            "Build an MVP that tests one core assumption",
            "Define measurable success criteria and interpret results"
          ],
          mistakes: [
            { mistake: "Asking 'Would you use this?' in interviews. Everyone says yes to be polite.", fix: "Ask about past behaviour: 'How do you currently solve this?' and 'How much time/money do you spend on it?' Behaviour reveals truth." },
            { mistake: "Building a full product as your MVP — months of work wasted if the idea fails.", fix: "The 'Wizard of Oz' MVP: manually deliver the service while pretending it's automated. Validate demand before you automate." },
            { mistake: "Changing your success metric after the test because results were disappointing.", fix: "Define success criteria before the test. Changing the goalposts after is lying to yourself. Bad results are valuable — pivot based on them." }
          ],
          tips: ["'No' from customers is more valuable than 'yes'. It tells you exactly where your assumption was wrong.", "The Lean Startup (Eric Ries) and The Mom Test (Rob Fitzpatrick) are the two best books on validation.", "Your first customers should be people you know — don't start with cold outreach."],
          exercises: [
            { task: "Write a problem statement: 'People who [type of person] struggle to [specific pain] because [root cause].' Make it as specific as possible.", expectedOutput: "A one-sentence problem statement with all three parts filled in specifically." },
            { task: "List 3 customer segments who experience this problem. For each, describe their situation in 2 sentences.", expectedOutput: "Three distinct customer descriptions with context." },
            { task: "Write 5 customer interview questions that reveal pain without asking 'would you buy this?'", expectedOutput: "Five questions focused on past behaviour, frequency, and current solutions." },
            { task: "Design an MVP that can be built in under 2 weeks with no code. Describe what it is and what assumption it tests.", expectedOutput: "MVP description, the assumption it tests, and success metric." },
            { task: "Find one competitor or substitute product. How are customers solving this problem today? What's missing?", expectedOutput: "Competitor name, price, key features, and one gap your idea addresses." },
            { task: "Write a one-paragraph description of your business idea for a friend who knows nothing about your industry.", expectedOutput: "A clear, jargon-free description that a 12-year-old could understand." }
          ],
          projectBrief: "Choose a real problem you or someone you know experiences. (1) Write the problem statement. (2) Interview 3 real people (friends, family, colleagues) using your 5 interview questions. (3) Summarise what you learned — was your assumption correct? (4) Design an MVP. (5) Write a 1-page validation report: problem, interviews summary, MVP design, success metric, and next step."
        };

        if (isBizModel) return {
          whatIs: "A business model describes how your company creates value for customers, delivers that value, and captures a portion of it as revenue. It answers: who is the customer, what do we offer, how do we deliver it, and how do we get paid.",
          whyUse: "Two companies can solve the same problem with completely different business models and have wildly different outcomes. Uber and traditional taxis both move people — but one is worth $70 billion. Your business model IS your strategy.",
          explanation: `The Business Model Canvas (9 building blocks):\n\n1. VALUE PROPOSITION   — What specific problem do you solve? What's unique?\n2. CUSTOMER SEGMENTS   — Who exactly are your customers? B2B, B2C, niche, mass market?\n3. CHANNELS            — How do you reach and deliver to customers? Online, retail, direct sales?\n4. CUSTOMER RELATIONS  — How do you acquire, keep, and grow customers? Self-service, account managers?\n5. REVENUE STREAMS     — How do you get paid? Subscription, one-time, freemium, transaction fee?\n6. KEY RESOURCES       — What assets are critical? Platform, talent, brand, patents?\n7. KEY ACTIVITIES      — What must you do well? Software dev, logistics, content creation?\n8. KEY PARTNERS        — Who do you rely on? Suppliers, distributors, technology partners?\n9. COST STRUCTURE      — What are the biggest costs? Fixed (rent, salaries) vs variable (COGS, ads)?\n\nCommon Revenue Models:\n  Subscription (SaaS) — Netflix, Spotify: predictable recurring revenue\n  Marketplace         — Airbnb, Uber: take a % of each transaction\n  Freemium            — Slack, Dropbox: free tier converts to paid\n  One-time purchase   — traditional software, physical products\n  Advertising         — Google, Facebook: sell audience attention\n  Licensing           — charge others to use your IP`,
          steps: [
            "Download or draw the Business Model Canvas (9-block template).",
            "Start with Customer Segments: who are you building for, specifically?",
            "Define your Value Proposition: what problem do you solve better than anyone else?",
            "Fill Revenue Streams: how will you charge? How much? How often?",
            "Fill Channels and Customer Relations.",
            "Complete Cost Structure: list your top 5 costs and classify as fixed or variable."
          ],
          outcomes: [
            "Fill in all 9 blocks of the Business Model Canvas for any business idea",
            "Name and explain 5 different revenue models with real examples",
            "Calculate a basic break-even point given fixed costs and gross margin",
            "Identify the riskiest assumption in a business model"
          ],
          mistakes: [
            { mistake: "Starting with the product/solution before understanding the customer. Building something nobody wants.", fix: "Start with Customer Segments, then Value Proposition. Who are you serving, and what do they desperately need?" },
            { mistake: "Choosing a revenue model because it sounds impressive ('we'll use a subscription model') without testing it.", fix: "Test revenue model assumptions early. Offer 3 people the chance to pay. Payment behaviour is the only real validation." },
            { mistake: "Ignoring the Cost Structure. Many founders don't calculate unit economics until they're already losing money.", fix: "Calculate: Unit Economics = Revenue per customer - Cost to acquire and serve that customer. Must be positive to be viable." }
          ],
          tips: ["The most dangerous box on the Canvas is the Value Proposition — be brutally specific about what is unique.", "A business with the same product but a different revenue model can be 10x more successful (compare Microsoft Office one-time vs Microsoft 365 subscription).", "Test your riskiest assumption first — the one that, if wrong, kills the whole model."],
          exercises: [
            { task: "Pick any successful company (Airbnb, Safaricom, Amazon). Fill in all 9 BMC blocks based on public information.", expectedOutput: "9 completed blocks with specific, accurate information." },
            { task: "Describe 3 different revenue models for the same product (e.g. a language learning app). What are the pros and cons of each?", expectedOutput: "3 models with at least 2 pros and 2 cons each." },
            { task: "Calculate break-even: Fixed costs = $5,000/month. Product price = $50. COGS per unit = $20. How many units must you sell to break even?", expectedOutput: "Break-even = 167 units/month (5000 / (50-20) = 167)." },
            { task: "Fill in the BMC for your own business idea. Identify the ONE riskiest assumption.", expectedOutput: "Completed canvas and a one-sentence statement of the riskiest assumption." },
            { task: "Research two companies in the same industry with different business models (e.g. Airbnb vs Hilton). List 3 key differences in their canvases.", expectedOutput: "A comparison table with 3 rows showing the model differences." },
            { task: "Design a freemium model for a product. What's free? What triggers upgrade? What's the paid price? What's your estimated free-to-paid conversion rate?", expectedOutput: "Freemium tier description, upgrade trigger, price, and conversion rate estimate with reasoning." }
          ],
          projectBrief: "Choose a business idea (real or hypothetical). (1) Complete all 9 blocks of the Business Model Canvas. (2) Calculate the break-even point. (3) Describe the riskiest assumption and how you would test it. (4) Propose 2 alternative revenue models and explain which you'd choose and why. (5) Write a 200-word executive summary of the business model for a potential investor."
        };

        if (isMarketing) return {
          whatIs: "Marketing is the process of understanding your customers deeply, crafting a message that resonates with them, and distributing that message through the right channels at the right time — so that the right people discover, trust, and buy from you.",
          whyUse: "You can have the best product in the world and fail without marketing. Conversely, great marketing of an average product can dominate a market. Every entrepreneur, founder, and product manager must understand marketing fundamentals.",
          explanation: `The Marketing Framework:\n\n1. CUSTOMER PERSONA — your ideal customer in detail:\n   Demographics: age, location, income, education\n   Psychographics: values, goals, fears, habits\n   Pain points: what problem do they lose sleep over?\n   Where they spend time: Instagram, LinkedIn, TikTok, Google?\n\n2. POSITIONING — how you want your brand to be perceived:\n   Template: "For [target customer] who [pain], [Product] is the [category] that [key benefit] unlike [competitor]."\n   Example: "For freelancers who struggle to track income, FreshBooks is the accounting app that requires zero accounting knowledge, unlike QuickBooks."\n\n3. THE MARKETING FUNNEL:\n   Awareness  → 'I've heard of this brand'\n   Interest   → 'This looks interesting, tell me more'\n   Desire     → 'I want this'\n   Action     → 'I'm buying'\n   Retention  → 'I'm coming back'\n   Advocacy   → 'I'm telling my friends'\n\n4. CHANNELS (choose 1-2 to master first):\n   SEO        — free, long-term, content-based\n   Paid Ads   — fast, scalable, expensive\n   Social     — community, trust-building\n   Email      — highest ROI ($42 per $1 spent)\n   Word of mouth — most trusted, hardest to engineer`,
          steps: ["Write your customer persona (name them, give them a job and a problem).", "Write your positioning statement using the template above.", "Choose ONE primary marketing channel for the first 90 days.", "Set a clear goal: 100 email subscribers, 50 trial signups, 10 sales.", "Create 10 pieces of content for that channel in one week.", "Measure: clicks, conversions, cost per acquisition. Iterate."],
          outcomes: [
            "Create a detailed customer persona with demographics and psychographics",
            "Write a positioning statement using the standard template",
            "Name the 6 stages of the marketing funnel and the right tactic for each stage",
            "Choose the best marketing channel for a given business and audience"
          ],
          mistakes: [
            { mistake: "Trying to market to 'everyone'. Your message becomes generic and reaches no one.", fix: "Narrow your audience until it feels uncomfortable. 'Women aged 25-35 in Nairobi earning $500-2000/month who freelance online' is a target. 'Working women in Africa' is not." },
            { mistake: "Posting randomly on all channels. Burning time with zero results.", fix: "Go deep on one channel for 90 days before adding another. Consistency beats variety." },
            { mistake: "Measuring vanity metrics (likes, followers) instead of business metrics (leads, sales, revenue).", fix: "Measure: conversion rate, cost per lead, customer acquisition cost (CAC), and customer lifetime value (LTV)." }
          ],
          tips: ["Email marketing has the highest ROI of any digital channel — build your list from day one.", "The best marketing is a product so good that customers tell others. Engineering word-of-mouth is the ultimate goal.", "Content marketing (blogs, videos, podcasts) builds trust slowly but compounds over time — it's the long game."],
          exercises: [
            { task: "Create a customer persona for a business idea. Give them a name, age, job, income, top 3 goals, top 3 fears, and the platforms they use daily.", expectedOutput: "A detailed 200-word persona description." },
            { task: "Write a positioning statement using the template: 'For [who] who [pain], [Product] is the [category] that [benefit], unlike [competitor].'", expectedOutput: "A completed one-sentence positioning statement." },
            { task: "Map the buyer journey for your product: what does the customer see/do/feel at each of the 6 funnel stages?", expectedOutput: "6-row table with stage, customer action, and your tactic." },
            { task: "Write 5 email subject lines for a product launch. Test two tones: urgency and curiosity.", expectedOutput: "5 subject lines (3 urgency, 2 curiosity) with a note on which you'd test first." },
            { task: "Choose one social media platform for your business. Create a 30-day content calendar with 3 posts per week.", expectedOutput: "A table: date, post topic, content type (video/image/text), goal (awareness/engagement/conversion)." },
            { task: "Calculate CAC: You spent $500 on ads and got 25 customers. Calculate CAC. If each customer spends $80/year, what is the LTV? Is LTV > CAC?", expectedOutput: "CAC = $20. LTV = $80 (or more if retention is factored). LTV/CAC = 4 — healthy." }
          ],
          projectBrief: "Create a Marketing Plan for a business idea: (1) Customer persona (full details). (2) Positioning statement. (3) Primary channel choice and 90-day content calendar (at least 12 posts). (4) Funnel map — one tactic per stage. (5) KPIs: list 5 metrics you'll track and your targets for month 1. (6) Budget: how will you spend $200 in the first 30 days?"
        };

        // Generic business/entrepreneur fallback
        return {
          whatIs: `${safe} is a core entrepreneurship concept that every business founder, product manager, and startup team must understand to build and grow a successful venture.`,
          whyUse: `Whether you are starting a business, managing a product, or working in a startup, ${safe} determines whether you make smart decisions or expensive mistakes.`,
          explanation: `${safe} in the context of entrepreneurship involves:\n\n1. Understanding the concept — what it is, why it exists, and who uses it.\n2. Applying it to a real business — how do you actually implement this?\n3. Measuring success — what does good look like? What numbers confirm it's working?\n4. Learning from failure — what mistakes do first-time founders make with ${safe}?\n\nThe most important skill in entrepreneurship is not intelligence — it is the ability to learn fast, test cheaply, and adjust quickly based on evidence from the market.`,
          steps: [`Define what ${safe} means for YOUR specific business idea.`, "Research 2-3 companies that have done this well and 1 that failed.", "Apply the concept to your own idea on paper before spending any money.", "Identify the one assumption that, if wrong, would invalidate everything.", "Design the cheapest possible test to validate that assumption.", "Run the test. Measure. Decide: continue, pivot, or stop."],
          outcomes: [`Explain ${safe} in plain English to someone with no business background`, `Apply ${safe} to a real or hypothetical business idea`, `Identify and test the riskiest assumption related to ${safe}`, `Make a go/no-go decision based on test results`],
          mistakes: [
            { mistake: "Planning in theory without testing in reality. A perfect business plan means nothing until a real customer pays.", fix: "Every assumption in your plan needs a test. Find the cheapest way to test the riskiest assumption first." },
            { mistake: "Spending money before validating demand. Building the product, the brand, the website — before 1 person has paid.", fix: "Get 3 paying customers before you build anything. Payment is the only real validation." },
            { mistake: "Ignoring cash flow. Profitable on paper but running out of cash in practice is how businesses die.", fix: "Track cash flow weekly. Revenue is vanity, profit is sanity, cash is reality." }
          ],
          tips: ["Read 'The Lean Startup' by Eric Ries for the fastest path from idea to validated business.", "The best entrepreneurs are obsessed with customers, not products.", "Fail fast and cheaply: test in weeks, not months; with $100, not $10,000."],
          exercises: [
            { task: `Apply ${safe} to a business idea you care about. Write 3 sentences explaining how you would use it.`, expectedOutput: "Three specific, concrete sentences — not generic statements." },
            { task: `Find a company that uses ${safe} well. Describe what they do and why it works.`, expectedOutput: "Company name, what they do, and a 2-sentence explanation of their approach." },
            { task: `Identify 2 risks associated with ${safe} in a startup context. How would you mitigate each?`, expectedOutput: "Two risks with specific mitigation strategies." },
            { task: `Design a 2-week experiment to test the most important assumption about ${safe} for your business.`, expectedOutput: "Experiment description, success metric, and time/cost budget." },
            { task: `Write a 100-word pitch for a business that uses ${safe} as a core advantage.`, expectedOutput: "A clear, compelling 100-word pitch." },
            { task: `Calculate one financial metric related to ${safe} using realistic numbers (e.g. break-even, ROI, CAC).`, expectedOutput: "Calculation shown step by step with the result and interpretation." }
          ],
          projectBrief: `Create a business brief around ${safe}: (1) Define the concept and why it matters for your idea. (2) Apply it to a specific business scenario. (3) Identify the top 3 risks and mitigation strategies. (4) Design a validation experiment. (5) Write a 200-word executive summary.`
        };
      }


      return {
        whatIs: `${safe} is a concept in ${courseTitle} that you will apply directly in real projects and professional work.`,
        whyUse: `Employers and collaborators expect you to understand ${safe} thoroughly. It appears regularly in code reviews, technical interviews, and production systems.`,
        explanation: `${safe} is studied in the context of ${courseTitle}. The key ideas are:\n\n1. Core concept — understand what ${safe} is and what problem it solves.\n2. Syntax / structure — learn the pattern or syntax used to express it.\n3. Real examples — see it applied in at least two different contexts.\n4. Edge cases — understand what happens at the boundaries (empty input, large values, errors).\n\nThe best way to learn ${safe} is to write code, break it, read the error, fix it, and repeat.`,
        steps: [
          `Read the definition of ${safe} and write it in your own words.`,
          `Study the code example line by line before running it.`,
          `Run the example and verify the output matches exactly.`,
          `Change one value in the code and predict the output before running.`,
          `Try to break it: pass invalid input and observe the error.`,
          `Fix the error and add one guard or validation.`
        ],
        outcomes: [
          `Define ${safe} accurately in one or two sentences`,
          `Write a working code example that demonstrates ${safe}`,
          `Identify and explain 2 common mistakes beginners make with ${safe}`,
          `Apply ${safe} in a mini-project with at least one input and one output`
        ],
        mistakes: [
          { mistake: `Copying code for ${safe} without reading it line by line.`, fix: "Type every example by hand. Your fingers remember what your eyes skim." },
          { mistake: "Not reading the full error message before changing the code.", fix: "The first line of any error message tells you exactly what went wrong and on which line. Read it completely." },
          { mistake: "Changing multiple things at once when debugging.", fix: "Change one thing, run, observe. Change one thing, run, observe. This is the debugging loop." }
        ],
        tips: [
          `Search '${safe} example ${lang || "code"}' on MDN, W3Schools, or the official docs for more context.`,
          "Keep a personal cheat sheet: one concept per card with an example and the key gotcha.",
          "Teach it to someone else — if you can explain it clearly, you understand it."
        ],
        exercises: [
          { task: `Write the minimal working example for ${safe} with a comment on each line.`, expectedOutput: "Code runs without errors and output is explained by the comments." },
          { task: `Find one real-world scenario where ${safe} is used and describe it in 2 sentences.`, expectedOutput: "A concrete, specific scenario (not 'it is used in many places')." },
          { task: `Intentionally break your ${safe} example (remove a keyword, pass wrong type). Read and explain the error.`, expectedOutput: "Error name, line number, and plain-English explanation of what went wrong." },
          { task: `Fix your broken code and add one guard for an edge case (empty input, zero, null).`, expectedOutput: "Code handles the edge case without crashing." },
          { task: `Write 3 assertions / print statements that verify ${safe} works correctly for 3 different inputs.`, expectedOutput: "Three test cases with expected vs actual output." },
          { task: `Extend your example: add a second input, process both, and print a combined result.`, expectedOutput: "A working program that takes two inputs and produces a meaningful output." }
        ],
        projectBrief: `Build a small program that uses ${safe} as its core mechanic: (1) Accept at least one user input. (2) Process it using ${safe}. (3) Print a clear, formatted result. (4) Handle at least one error case. (5) Include a comment block at the top explaining what the program does.`
      };
    })();

    // ── Assemble the rich lessonBody from topicContent ──────────────────────
    const codeExamples = lang ? codeExamplesFor(topicName) : [];
    const tc = topicContent;

    // Determine if a visual diagram is suggested for this topic
    const needsVisual = /(loop|for|while|condition|flow|pipeline|funnel|distribution|histogram|chart|model|canvas|hierarchy|tree|network|architecture|process|cycle|workflow|algorithm|sort|search|recursion|data.?flow|business.?model|marketing.?funnel|statistic|regression)/i.test(tl);
    const visualHint = needsVisual
      ? `\n\n> 📊 **Visual Aid:** This topic benefits from a diagram. Your learning platform will display a visual illustration of ${safe} here to reinforce the explanation above.\n`
      : "";

    // Format tips as a block
    const tipLines = (tc.tips || []).map(t => `💡 ${t}`).join("\n");

    const lessonBody = [
      `# ${safe}`,
      ``,
      `## 🎯 Learning Outcomes`,
      `By the end of this lesson you will be able to:`,
      tc.outcomes.map(o => `- ${o}`).join("\n"),
      ``,
      `---`,
      ``,
      `## 🔗 Real-World Analogy`,
      tc.analogy || `Think of ${safe} like a recipe: you follow the same steps every time to get a predictable, reliable result. The more you practise the steps, the more automatic they become.`,
      ``,
      `---`,
      ``,
      `## 📖 What Is ${safe}?`,
      tc.whatIs,
      ``,
      `## 💼 Why Does This Matter?`,
      tc.whyUse,
      ``,
      `---`,
      ``,
      `## 🧠 Full Explanation`,
      tc.explanation,
      visualHint,
      ``,
      `---`,
      ``,
      `## 👣 Step-by-Step Guide`,
      tc.steps.map((s, i) => `**Step ${i + 1}:** ${s}`).join("\n\n"),
      ``,
      `---`,
      ``,
      `## 🔑 Key Terms`,
      (tc.keyTerms || tc.outcomes.map(o => ({ term: o.split(" ").slice(0,3).join(" "), definition: o }))).slice(0, 5).map(kt => `**${kt.term || kt}:** ${kt.definition || kt}`).join("\n\n"),
      ``,
      `---`,
      ``,
      `## ❌ Common Mistakes to Avoid`,
      tc.mistakes.map(m => `### ❌ Mistake\n${m.mistake}\n\n### ✅ Fix\n${m.fix}`).join("\n\n---\n\n"),
      ``,
      `---`,
      ``,
      `## 💡 Pro Tips`,
      tipLines || `Practice daily. The fastest way to master ${safe} is to apply it to a real project, not just exercises.`,
      ``,
      `---`,
      ``,
      `## ✏️ Practice Exercises`,
      tc.exercises.map((e, i) =>
        `### Exercise ${i + 1}\n**Task:** ${e.task}\n\n**Hint:** ${e.hint || "Re-read the step-by-step section above."}\n\n**Expected Output:** \`${e.expectedOutput}\``
      ).join("\n\n"),
      ``,
      `---`,
      ``,
      `## 🏗️ Mini Project`,
      tc.projectBrief,
      ``,
      `---`,
      ``,
      `## ✅ Summary`,
      `You have completed the lesson on **${safe}**. Here's what you covered:`,
      tc.outcomes.map(o => `✓ ${o}`).join("\n")
    ].join("\n");

    return {
      lessonBody,
      whatIs: tc.whatIs,
      whyUse: tc.whyUse,
      analogy: tc.analogy || `Think of ${safe} like a recipe: the same steps, followed in order, produce a reliable and repeatable result.`,
      learningOutcomes: tc.outcomes,
      stepByStep: tc.steps,
      keyTerms: tc.keyTerms || [],
      visualDiagram: {
        needed: needsVisual,
        type: "flowchart",
        description: needsVisual ? `A diagram illustrating the key steps and flow of ${safe}` : "",
        data: null
      },
      codeExamples,
      practice: tc.exercises.map(e => ({
        task: e.task,
        hint: e.hint || "Re-read the full explanation section and try line by line.",
        expectedOutput: e.expectedOutput
      })),
      commonMistakes: tc.mistakes,
      troubleshooting: tc.tips || [
        `Search the exact error message in quotes on Google or Stack Overflow.`,
        `Add print/log statements before and after the line that fails.`,
        `Comment out half the code to isolate which section causes the problem.`
      ],
      summary: `Covered: ${safe} — definition, why it matters, step-by-step walkthrough, ${codeExamples.length} code example(s), ${tc.exercises.length} exercises, 3 common mistakes and fixes.`,
      project: {
        brief: tc.projectBrief,
        requirements: [
          `Use ${safe} as the core mechanic — visible directly in the code or output.`,
          "Accept at least one input and produce a clear, verifiable output.",
          "Handle at least one error case gracefully.",
          "Include comments or annotations explaining each key step."
        ],
        expectedOutput: `A working, runnable program or deliverable that demonstrates ${safe} end-to-end.`,
        submissionHint: "Submit as a GitHub repository or document with a README/cover sheet that explains how to run or review the work."
      }
    };
  };

  const topics = pickSeriesTopics();
  const topicLessons = [];
  const usedLessonTitles = new Map();
  const shouldRequireProject = (idx, total, topicName) => {
    const lang = detectLanguage(topicName);
    const isLast = idx === total - 1;
    if (Boolean(includeProject)) return isLast;
    // Auto-require a capstone project on final topic for technical courses.
    return Boolean(isLast && lang);
  };
  const makeUniqueLessonTitle = (topicName, index) => {
    const base = cleanLabel(topicName, `Topic ${index + 1}`);
    const preferred = `${base} - Lesson ${index + 1}`;
    const seen = usedLessonTitles.get(preferred) || 0;
    usedLessonTitles.set(preferred, seen + 1);
    return seen === 0 ? preferred : `${preferred} (${seen + 1})`;
  };
  for (let i = 0; i < topics.length; i += 1) {
    const topicName = String(topics[i] || "");
    const lessonTitle = makeUniqueLessonTitle(topicName, i);

    // Call AI for a fully structured JSON lesson — ALL fields come from AI, nothing hardcoded
    const lessonEnvelope = await callAIJSON(
      "generateLessonContent",
      buildLessonInput(topicName, i + 1, topics.length),
      LESSON_JSON_SCHEMA,
      () => buildLessonFallback(topicName)
    );

    const ai = (lessonEnvelope?.payload && typeof lessonEnvelope.payload === "object")
      ? lessonEnvelope.payload
      : buildLessonFallback(topicName);

    // Safely extract and validate each AI field, falling back to the structured fallback
    const fallback = buildLessonFallback(topicName);

    const lessonBody = String(ai.lessonBody || fallback.lessonBody);
    const whatIs = String(ai.whatIs || fallback.whatIs);
    const whyUse = String(ai.whyUse || fallback.whyUse);
    const analogy = String(ai.analogy || fallback.analogy || "");

    const keyTerms = (Array.isArray(ai.keyTerms) && ai.keyTerms.length)
      ? ai.keyTerms.map(kt => ({ term: String(kt?.term || ""), definition: String(kt?.definition || "") })).filter(kt => kt.term)
      : (fallback.keyTerms || []);

    const visualDiagram = (ai.visualDiagram && typeof ai.visualDiagram === "object")
      ? {
          needed: Boolean(ai.visualDiagram.needed),
          type: String(ai.visualDiagram.type || "none"),
          description: String(ai.visualDiagram.description || ""),
          data: ai.visualDiagram.data || null
        }
      : (fallback.visualDiagram || { needed: false, type: "none", description: "", data: null });

    const learningOutcomes = (Array.isArray(ai.learningOutcomes) && ai.learningOutcomes.length)
      ? ai.learningOutcomes.map((x) => String(x || "")).filter(Boolean)
      : fallback.learningOutcomes;

    const stepByStep = (Array.isArray(ai.stepByStep) && ai.stepByStep.length)
      ? ai.stepByStep.map((x) => String(x || "")).filter(Boolean)
      : fallback.stepByStep;

    // Validate code examples: reject any that still use placeholder patterns
    const isPlaceholderCode = (code) => {
      const c = String(code || "").toLowerCase();
      return (
        (c.includes("touppercase()") && !topicName.toLowerCase().includes("string")) ||
        (c.includes("return input") && c.length < 80) ||
        c === "" ||
        c.includes("// replace with actual logic") ||
        c.includes("// replace with logic") ||
        c.includes("do something here")
      );
    };

    const aiCodeExamples = Array.isArray(ai.codeExamples) ? ai.codeExamples : [];
    const validAiCodeExamples = aiCodeExamples
      .filter((ex) => ex && typeof ex === "object" && String(ex.code || "").trim().length > 20)
      .filter((ex) => !isPlaceholderCode(ex.code))
      .map((ex) => ({
        language: String(ex.language || ""),
        title: String(ex.title || ""),
        code: String(ex.code || ""),
        output: String(ex.output || ""),
        explanation: String(ex.explanation || "")
      }));
    const codeExamples = validAiCodeExamples.length ? validAiCodeExamples : fallback.codeExamples;

    const aiPractice = Array.isArray(ai.practice) ? ai.practice : [];
    const practice = aiPractice.filter((p) => p && typeof p === "object" && String(p.task || "").trim()).length
      ? aiPractice.map((p) => ({ task: String(p.task || ""), hint: String(p.hint || "Re-read the full explanation and try line by line."), expectedOutput: String(p.expectedOutput || "") }))
      : fallback.practice;

    const aiMistakes = Array.isArray(ai.commonMistakes) ? ai.commonMistakes : [];
    const commonMistakes = aiMistakes.filter((m) => m && typeof m === "object" && String(m.mistake || "").trim()).length
      ? aiMistakes.map((m) => ({ mistake: String(m.mistake || ""), fix: String(m.fix || "") }))
      : fallback.commonMistakes.map((m) => (typeof m === "string" ? { mistake: m, fix: "" } : m));

    const troubleshooting = (Array.isArray(ai.troubleshooting) && ai.troubleshooting.length)
      ? ai.troubleshooting.map((x) => String(x || "")).filter(Boolean)
      : fallback.troubleshooting;

    const summary = String(ai.summary || fallback.summary);

    const aiProject = ai.project && typeof ai.project === "object" ? ai.project : {};
    const project = {
      required: shouldRequireProject(i, topics.length, topicName),
      brief: String(aiProject.brief || fallback.project.brief),
      requirements: Array.isArray(aiProject.requirements) && aiProject.requirements.length
        ? aiProject.requirements.map((x) => String(x || "")).filter(Boolean)
        : fallback.project.requirements,
      expectedOutput: String(aiProject.expectedOutput || fallback.project.expectedOutput),
      submissionHint: String(aiProject.submissionHint || fallback.project.submissionHint)
    };

    topicLessons.push({
      order: i + 1,
      title: lessonTitle,
      targetTopicIndex: (Number.isFinite(Number(targetTopicIndex)) ? Number(targetTopicIndex) : 0) + i,
      targetTopicTitle: String(curriculumTopics?.[(Number.isFinite(Number(targetTopicIndex)) ? Number(targetTopicIndex) : 0) + i] || topicName),
      topic: topicName,
      lessonBody,
      analogy,
      keyTerms,
      visualDiagram,
      learningOutcomes,
      whatIs,
      whyUse,
      stepByStep,
      codeExamples,
      practice,
      commonMistakes,
      troubleshooting,
      summary,
      project,
      useCases: [
        `Applying ${topicName} in real projects`,
        `Understanding when and why ${topicName} is needed`,
        `Building practical skills related to ${title}`
      ],
      transitionToNext: i < topics.length - 1 ? `Continue to topic ${i + 2}.` : "Series complete."
    });
  }

  const first = topicLessons[0] || {};
  const includeTopicLessons =
    String(continuationMode || "single") === "continue_series" || topics.length > 1;
  const payload = {
    title: String(first.title || cleanLabel(title, "Generated Lesson")),
    difficulty,
    topic,
    targetTopicIndex: Number.isFinite(Number(targetTopicIndex)) ? Number(targetTopicIndex) : 0,
    targetTopicTitle: String(targetTopicTitle || ""),
    lessonBody: String(first.lessonBody || ""),
    analogy: String(first.analogy || ""),
    keyTerms: Array.isArray(first.keyTerms) ? first.keyTerms : [],
    visualDiagram: first.visualDiagram || { needed: false, type: "none", description: "", data: null },
    learningOutcomes: Array.isArray(first.learningOutcomes) ? first.learningOutcomes : [],
    whatIs: String(first.whatIs || ""),
    whyUse: String(first.whyUse || ""),
    useCases: Array.isArray(first.useCases) ? first.useCases : [
      `Applying ${topic} in real projects`,
      `Understanding when and why ${topic} is needed`,
      `Building practical skills related to ${title}`
    ],
    stepByStep: Array.isArray(first.stepByStep) ? first.stepByStep : [],
    codeExamples: Array.isArray(first.codeExamples) ? first.codeExamples : [],
    practice: Array.isArray(first.practice) ? first.practice : [],
    commonMistakes: Array.isArray(first.commonMistakes) ? first.commonMistakes : [],
    troubleshooting: Array.isArray(first.troubleshooting) ? first.troubleshooting : [],
    summary: String(first.summary || ""),
    project: first.project || {
      required: shouldRequireProject(0, Math.max(1, topics.length), String(first.topic || topic)),
      brief: String(projectBrief || ""),
      requirements: [],
      expectedOutput: "",
      submissionHint: ""
    },
    nextTopicSuggestion: topics.length > 1 ? `Continue to ${topics[1]}` : "Choose any next topic",
    seriesPlan: topics.map((tp, idx) => ({
      order: idx + 1,
      topic: tp,
      level: difficulty,
      outcome: endGoal || `Understand ${tp}`
    })),
    ...(includeTopicLessons ? { topicLessons } : {})
  };
  return serviceEnvelope("generateLessonContent", payload, {
    provider: GROQ_API_KEY ? "groq" : "mock",
    model: GROQ_API_KEY ? GROQ_LESSON_POOL[0] : null,
    usedFallback: !GROQ_API_KEY
  });
}

export async function generateQuiz({
  topic,
  difficulty = "intermediate",
  questionCount = 10,
  timeLimitMinutes = 20,
  questionTypes = ["mcq"],
  assessmentScope = "topic",
  passMark = 70,
  includeProjectScore = false,
  projectMaxScore = 100,
  projectWeightPercent = 0,
  quizWeightPercent = 100,
  mcqMarks = 5,
  openMarks = 10,
  codingMarks = 20,
  codingPassThresholdPercent = 60,
  mcqChoiceCount = 3,
  questionCountByType = {},
  includeProjectTask = false,
  projectBrief = "",
  constraints = [],
  trackTitle = "",
  trackDescription = "",
  trackLevel = "",
  curriculumDigest = "",
  skillsSummary = "",
  codingLanguage = "auto"
}) {
  const difficultyProfile = (() => {
    const d = String(difficulty || "intermediate").toLowerCase();
    if (d === "beginner") {
      return { bloom: "remember and understand", stem: "fundamentals and definitions", complexity: "simple direct scenarios" };
    }
    if (d === "advanced") {
      return { bloom: "analyze and evaluate", stem: "trade-offs, edge cases, and architecture decisions", complexity: "multi-step real-world scenarios" };
    }
    return { bloom: "apply and analyze", stem: "practical implementation and debugging", complexity: "moderate real-world scenarios" };
  })();
  const scopeHint = (() => {
    const s = String(assessmentScope || "topic");
    if (s === "end_of_lesson") return "Cover all concepts in the selected lesson only.";
    if (s === "end_of_course") return "Cover the whole track comprehensively across lessons.";
    return "Cover only the selected topic deeply.";
  })();
  const normalizeTopicSeed = (raw) => {
    const text = String(raw || "").trim();
    const withoutQuizWord = text.replace(/\bquiz\b/gi, "").replace(/\s{2,}/g, " ").trim();
    const paren = withoutQuizWord.match(/\(([^)]+)\)/);
    const parenConcepts = paren
      ? paren[1]
          .split(/[,/]/)
          .map((x) => x.trim())
          .filter(Boolean)
      : [];
    const label = withoutQuizWord.replace(/\([^)]*\)/g, "").trim() || "Java fundamentals";
    const concepts = Array.from(
      new Set(
        (parenConcepts.length ? parenConcepts : label.split(/[-:,]/))
          .map((x) => String(x).trim())
          .filter(Boolean)
      )
    );
    return { label, concepts: concepts.length ? concepts : ["Classes", "Methods", "Variables"] };
  };

  const courseTitle = String(trackTitle || "").trim() || "Course";
  const hintBlob = [topic, trackTitle, curriculumDigest, skillsSummary, trackDescription].join("\n");
  const detectedCoding = detectQuizCodingLanguage(hintBlob) || "java";
  const primaryCodingLang =
    codingLanguage && String(codingLanguage).toLowerCase() !== "auto" ? String(codingLanguage).toLowerCase() : detectedCoding;

  const buildConceptPoolFromInput = (primaryTopic, inp) => {
    const seed = normalizeTopicSeed(primaryTopic);
    const fromSkills = String(inp.skillsSummary || "")
      .split(/[,;|]/)
      .map((s) => s.trim())
      .filter((s) => s.length > 2 && s.length < 120);
    const fromDigest = String(inp.curriculumDigest || "")
      .split(/[\n\r•]+/)
      .map((line) => line.replace(/^[-*\d.\s]+/, "").trim())
      .filter((line) => line.length > 5 && line.length < 180 && !/^FOCUS MODULE/i.test(line));
    const trackWords = String(inp.trackTitle || "")
      .split(/[\s/&,-]+/)
      .map((w) => w.trim())
      .filter((w) => w.length > 3);
    const merged = [...new Set([...seed.concepts, ...fromSkills, ...fromDigest.slice(0, 55), ...trackWords])];
    return merged.length >= 5 ? merged : [...merged, "Design trade-offs", "Testing and quality", "Security basics", "Performance", "Debugging"];
  };

  const buildMcqFromConcept = (concept, topicLabel, idx, choices, lev) => {
    const stems = [
      {
        q: `(${lev}) In "${topicLabel}" (${courseTitle}), which description of **${concept}** is most accurate for production software?`,
        correct: `${concept} is applied deliberately to keep behavior predictable, testable, and aligned with requirements.`,
        distractors: [
          `${concept} exists only to satisfy documentation templates and is ignored at runtime.`,
          `${concept} is a marketing term with no technical meaning in codebases.`,
          `${concept} automatically removes the need for code review or automated tests.`
        ]
      },
      {
        q: `(${lev}) You are reviewing a change that touches **${concept}** in "${topicLabel}". Which action best reflects professional practice?`,
        correct: `Validate behavior with targeted tests or checks, document assumptions, and roll out incrementally.`,
        distractors: [
          `Ship to production immediately because the change is small.`,
          `Disable monitoring for components related to ${concept} to reduce noise.`,
          `Copy a snippet from the web into production without adapting it to your context.`
        ]
      },
      {
        q: `(${lev}) A teammate misunderstands **${concept}** in "${topicLabel}". Which explanation should you give?`,
        correct: `Explain how ${concept} fits the architecture, show one concrete example, and point to official or team references.`,
        distractors: [
          `Tell them to memorize keywords without tying them to behavior.`,
          `Suggest they avoid ${concept} entirely because it is deprecated everywhere.`,
          `Assume they already know it because they passed a previous quiz.`
        ]
      },
      {
        q: `(${lev}) Which risk is most realistic when **${concept}** is misused in "${topicLabel}"?`,
        correct: `Subtle bugs, inconsistent state, or hard-to-debug failures under edge cases or load.`,
        distractors: [
          `The compiler will always refuse to build the project.`,
          `Users will only see cosmetic font changes.`,
          `The database silently doubles all monetary values.`
        ]
      },
      {
        q: `(${lev}) For "${topicLabel}", which design choice shows mature use of **${concept}**?`,
        correct: `Choose clear boundaries, explicit contracts between modules, and measurable acceptance criteria.`,
        distractors: [
          `Hide all errors from users to simplify the UI.`,
          `Use global mutable state everywhere for speed.`,
          `Avoid naming things so the code stays shorter.`
        ]
      },
      {
        q: `(${lev}) What is printed when the following runs?\n\n\`\`\`python\na = ${(idx % 5) + 2}\nb = ${(idx % 3) + 3}\nprint(a * b + ${idx % 2})\n\`\`\``,
        correct: String(((idx % 5) + 2) * ((idx % 3) + 3) + (idx % 2)),
        distractors: [
          String(((idx % 5) + 2) * ((idx % 3) + 3) + (idx % 2) + 2),
          String(((idx % 5) + 2) + ((idx % 3) + 3)),
          "None of these values (not the exact output)"
        ]
      },
      {
        q: `(${lev}) Compare two approaches involving **${concept}** in "${topicLabel}". Which statement is best supported?`,
        correct: `The approach that keeps coupling low and makes failures observable is preferable for maintainability.`,
        distractors: [
          `The approach that maximizes clever one-liners regardless of readability.`,
          `The approach that avoids writing tests because they slow delivery.`,
          `The approach that duplicates logic in five places for "performance".`
        ]
      },
      {
        q: `(${lev}) Which misconception about **${concept}** in "${topicLabel}" should an instructor correct first?`,
        correct: `That ${concept} has precise semantics and failure modes learners must practice, not just vocabulary.`,
        distractors: [
          `That ${concept} is unrelated to the rest of the track.`,
          `That ${concept} can be mastered without writing or reading code.`,
          `That ${concept} is identical in every programming language without differences.`
        ]
      },
      {
        q: `(${lev}) Assessment item #${idx + 1}: apply **${concept}** to a scenario in "${topicLabel}". Which option is strongest?`,
        correct: `A solution that names inputs/outputs, handles an edge case, and states how you would verify it.`,
        distractors: [
          `A solution that omits edge cases but sounds confident.`,
          `A solution that relies on unspecified external services.`,
          `A solution that cannot be tested or reproduced.`
        ]
      }
    ];
    const pick = stems[idx % stems.length];
    const opts = [pick.correct, ...pick.distractors].slice(0, Math.max(2, Number(choices || 4)));
    return { question: `${pick.q}\n_Reference: ${courseTitle} · focus ${topicLabel} · item ${idx + 1}_`, options: opts, correctAnswer: pick.correct };
  };

  const buildOpenQuestion = (concept, topicLabel, idx) => ({
    question: `[${difficulty}] (${courseTitle} / ${topicLabel}) Question ${idx + 1}: Explain **${concept}** in context: when to use it, one failure mode teams hit, and how you would validate a fix before release.`,
    expectedAnswer: `Rubric: defines ${concept}; ties to ${topicLabel}; names one realistic mistake; gives verification steps (tests, logs, or metrics).`
  });

  const buildCodingMock = (concept, idx, lev, lang) => {
    const d = String(lev || "intermediate").toLowerCase();
    const tag = String(concept || "logic").replace(/"/g, "").slice(0, 60);
    if (lang === "python") {
      if (d === "beginner") {
        return {
          question: `[${lev}] Python — ${tag}: Implement \`double(n: int) -> int\` returning \`2 * n\`.`,
          starterCode: `def double(n: int) -> int:\n    # TODO\n    return 0\n`,
          testCases: ["Input: n=3 -> Expected: 6", "Input: n=0 -> Expected: 0", "Input: n=-4 -> Expected: -8"]
        };
      }
      if (d === "advanced") {
        return {
          question: `[${lev}] Python — ${tag}: Implement \`merge_unique(a: list[int], b: list[int]) -> list[int]\` returning sorted unique integers from both lists.`,
          starterCode: `def merge_unique(a: list[int], b: list[int]) -> list[int]:\n    # TODO\n    return []\n`,
          testCases: [
            "Input: a=[3,1,2], b=[2,4,3] -> Expected: [1, 2, 3, 4]",
            "Input: a=[], b=[5] -> Expected: [5]",
            "Input: a=[1,1,1], b=[1] -> Expected: [1]"
          ]
        };
      }
      return {
        question: `[${lev}] Python — ${tag}: Implement \`clamp(x: float, lo: float, hi: float) -> float\` (below lo → lo, above hi → hi).`,
        starterCode: `def clamp(x: float, lo: float, hi: float) -> float:\n    # TODO\n    return 0.0\n`,
        testCases: ["Input: x=5, lo=0, hi=10 -> Expected: 5", "Input: x=-2, lo=0, hi=10 -> Expected: 0", "Input: x=99, lo=0, hi=10 -> Expected: 10"]
      };
    }
    if (d === "beginner") {
      return {
        question: `[${lev}] Java — ${tag}: Write class \`Main\` with \`public static void main(String[] args)\` that prints the sum of two integers parsed from \`args[0]\` and \`args[1]\`.`,
        starterCode: `public class Main {\n  public static void main(String[] args) {\n    // TODO parse args[0], args[1] as int and print sum\n  }\n}\n`,
        testCases: ["Input: args 2 3 -> Expected: 5", "Input: args 10 -4 -> Expected: 6", "Input: args 0 0 -> Expected: 0"]
      };
    }
    if (d === "advanced") {
      return {
        question: `[${lev}] Java — ${tag}: Write \`public class Main\` with \`public static int countWords(String s)\` returning the number of whitespace-separated words (multiple spaces count as one gap).`,
        starterCode: `public class Main {\n  public static int countWords(String s) {\n    // TODO\n    return 0;\n  }\n  public static void main(String[] args) {\n    System.out.println(countWords("  hello   world  "));\n  }\n}\n`,
        testCases: ['Input: s="  hello   world  " -> Expected: 2', 'Input: s="one" -> Expected: 1', 'Input: s="" -> Expected: 0']
      };
    }
    return {
      question: `[${lev}] Java — ${tag}: Write \`public class Main\` reading two ints from \`args\`, print sum, then print line \`OK\`.`,
      starterCode: `public class Main {\n  public static void main(String[] args) {\n    // TODO\n  }\n}\n`,
      testCases: ["Input: args 2 3 -> Expected: 5", "Input: args 1 1 -> Expected: 2", "Input: args -1 4 -> Expected: 3"]
    };
  };

  const instructionRules = [
    `You are designing a high-stakes assessment for "${String(topic || "").trim()}" inside track "${courseTitle}".`,
    `Ground every item in curriculumDigest and skillsSummary — if a fact is not supported there, do not invent framework-specific claims.`,
    `Return EXACTLY the counts in questionCountByType when any value is >0; otherwise spread questionCount across questionTypes evenly.`,
    `Each question MUST have unique stem text (no copy-paste repeats). Include "marks": MCQ=${Number(mcqMarks || 5)}, open=${Number(openMarks || 10)}, coding=${Number(codingMarks || 20)} per type.`,
    `MCQ: full-sentence options (8+ chars), mutually exclusive, one clearly best answer. No "Option A/B".`,
    `If asking for program output, embed exact code in a fenced block (\`\`\`python or \`\`\`java) and make options concrete values; include one plausible wrong numeric/string distractor.`,
    `Coding: concrete spec tied to topic; starterCode with TODO; ≥3 testCases with "Expected:". Prefer language=${primaryCodingLang} unless topic clearly implies another.`,
    `Open: require reasoning + example; expectedAnswer is an instructor rubric (what a top answer includes).`,
    `Difficulty: ${difficultyProfile.bloom}; stems: ${difficultyProfile.stem}; scenarios: ${difficultyProfile.complexity}.`,
    `Scope: ${scopeHint}`,
    `Add a short "explanation" per item (why the correct answer holds).`,
    ...(Array.isArray(constraints) ? constraints.map((c) => String(c || "")).filter(Boolean) : [])
  ];

  const quizPayloadForModel = {
    SYSTEM_ROLE:
      "You are a principal engineer and assessment lead. Produce audit-ready quiz JSON: precise stems, defensible keys, realistic distractors, zero fluff.",
    trackTitle: courseTitle,
    trackLevel: String(trackLevel || "").trim(),
    trackDescription: String(trackDescription || "").trim().slice(0, 2000),
    curriculumDigest: String(curriculumDigest || "").trim(),
    skillsSummary: String(skillsSummary || "").trim().slice(0, 2000),
    primaryTopic: String(topic || "").trim(),
    codingLanguageHint: primaryCodingLang,
    difficulty,
    questionCount,
    timeLimitMinutes,
    questionTypes,
    assessmentScope,
    passMark,
    includeProjectScore,
    projectMaxScore,
    projectWeightPercent,
    quizWeightPercent,
    mcqMarks,
    openMarks,
    codingMarks,
    codingPassThresholdPercent,
    mcqChoiceCount,
    questionCountByType,
    includeProjectTask,
    projectBrief,
    constraints,
    quizRules: instructionRules.join(" | ")
  };

  const quizSchemaHint =
    "{topic:string,difficulty:string,assessmentScope:string,questions:[{type:string,question:string,options:string[],correctAnswer:string,expectedAnswer:string,starterCode:string,testCases:string[],marks:number,explanation:string}],sections?:[{sectionId:number,type:string,title:string,questions:same as questions items}],scoring:{quizMax:number,projectMax:number,quizWeightPercent:number,projectWeightPercent:number,totalMax:number,passMark:number,formula:string}} — use questions[] OR sections[]; if both, questions must match flattened sections.";

  return callAIJSON("generateQuiz", quizPayloadForModel, quizSchemaHint, (inp) => {
    const t = String(inp.primaryTopic || inp.topic || "").trim() || "Topic";
    const d = String(inp.difficulty || "intermediate");
    const types = Array.from(new Set((inp.questionTypes || []).length ? inp.questionTypes : ["mcq"]));
    const count = Math.max(1, Number(inp.questionCount || 10));
    const countByType = inp.questionCountByType && typeof inp.questionCountByType === "object" ? inp.questionCountByType : {};
    const choiceCount = Math.max(2, Number(inp.mcqChoiceCount || 4));
    const markByType = {
      mcq: Number(inp.mcqMarks || 5),
      open: Number(inp.openMarks || 10),
      coding: Number(inp.codingMarks || 20)
    };
    const pool = buildConceptPoolFromInput(t, inp);
    const lang = inp.codingLanguageHint || primaryCodingLang;
    const sectionQuestionCount = (type) => {
      const explicit = Number(countByType?.[type]);
      if (Number.isFinite(explicit) && explicit > 0) return explicit;
      return Math.max(1, Math.ceil(count / Math.max(1, types.length)));
    };
    const sections = types.map((type, sectionIndex) => ({
      sectionId: sectionIndex + 1,
      title: type === "mcq" ? "Section - Multiple Choice" : type === "open" ? "Section - Open Answer" : "Section - Coding",
      type,
      questions: Array.from({ length: sectionQuestionCount(type) }).map((_, idx) => {
        const globalIdx = sectionIndex * 97 + idx;
        const concept = pool[globalIdx % pool.length] || t;
        if (type === "mcq") {
          const mcq = buildMcqFromConcept(concept, t, globalIdx, choiceCount, d);
          return {
            type: "mcq",
            question: mcq.question,
            options: mcq.options,
            correctAnswer: mcq.correctAnswer,
            expectedAnswer: "",
            starterCode: "",
            testCases: [],
            marks: markByType.mcq,
            explanation: `Aligned to ${courseTitle} — ${concept}.`
          };
        }
        if (type === "open") {
          const open = buildOpenQuestion(concept, t, globalIdx);
          return {
            type: "open",
            question: open.question,
            options: [],
            correctAnswer: "",
            expectedAnswer: open.expectedAnswer,
            starterCode: "",
            testCases: [],
            marks: markByType.open,
            explanation: `Rubric-based open question on ${concept}.`
          };
        }
        const coding = buildCodingMock(concept, globalIdx, d, lang);
        return {
          type: "coding",
          question: coding.question,
          options: [],
          correctAnswer: "",
          expectedAnswer: "",
          starterCode: coding.starterCode,
          testCases: coding.testCases,
          marks: markByType.coding,
          explanation: `Hands-on task for ${concept} at ${d} level.`
        };
      })
    }));
    const questions = sections.flatMap((s) => s.questions || []);
    const quizMax = questions.reduce((sum, q) => sum + Number(q?.marks || 0), 0);
    return {
      topic: t,
      difficulty: d,
      assessmentScope: String(inp.assessmentScope || "topic"),
      questions,
      sections,
      timeLimitMinutes: Number(inp.timeLimitMinutes || 20),
      scoring: {
        quizMax,
        projectMax: inp.includeProjectScore ? Number(inp.projectMaxScore || 100) : 0,
        quizWeightPercent: Number(inp.quizWeightPercent || 100),
        projectWeightPercent: inp.includeProjectScore ? Number(inp.projectWeightPercent || 0) : 0,
        totalMax: 100,
        passMark: Number(inp.passMark || 70),
        codingPassThresholdPercent: Number(inp.codingPassThresholdPercent || 60),
        markPerType: markByType,
        formula: "total = (quizScore/quizMax)*quizWeight + (projectScore/projectMax)*projectWeight"
      },
      projectTask: {
        required: Boolean(inp.includeProjectTask),
        brief: String(inp.projectBrief || "")
      }
    };
  });
}

export async function analyzeResume({ resumeText }) {
  return callAIJSON(
    "analyzeResume",
    { resumeText },
    "{skills:string[], experienceLevel:string, bestTrack:string, missingSkills:string[], opportunities:string[]}",
    ({ resumeText: text }) => ({
      skills: ["JavaScript", "React", "Node.js"],
      experienceLevel: "Intermediate",
      bestTrack: "Full Stack Engineering",
      missingSkills: ["System Design", "Testing"],
      opportunities: ["Frontend Intern", "Junior Full Stack Developer"],
      sourceLength: text?.length || 0
    })
  );
}

export async function reviewProjectCode({ githubUrl, description, requirement = "", topic = "" }) {
  return callAIJSON(
    "reviewProjectCode",
    {
      githubUrl,
      description,
      requirement,
      topic,
      instruction:
        "Analyze against the provided topic requirement. Return concrete strengths/weaknesses, percentage score, stepByStepExplanation, and finalSummary."
    },
    "{score:number,strengths:string[],weaknesses:string[],improvements:string[],stepByStepExplanation:string[],finalSummary:string}",
    ({ githubUrl: url, description: desc, requirement: req, topic: tp }) => ({
      githubUrl: url,
      description: desc,
      topic: tp,
      requirement: req,
      score: 82,
      strengths: ["Good modularization", "Readable docs", "Core requirement mostly implemented"],
      weaknesses: ["Missing tests", "No edge-case handling", "Limited validation"],
      improvements: ["Add test suite", "Handle invalid inputs", "Add clearer architecture notes"],
      stepByStepExplanation: [
        "Checked submitted implementation against the topic requirement.",
        "Verified core flow and expected behavior from description.",
        "Identified code quality gaps (tests, error handling, validation).",
        "Scored by requirement coverage, correctness, and maintainability."
      ],
      finalSummary: "Project is functional with good structure, but needs stronger validation and testing for production readiness."
    })
  );
}

export async function autoGradeProject({ rubric, projectMeta, topic = "", requirement = "" }) {
  return callAIJSON(
    "autoGradeProject",
    {
      rubric,
      projectMeta,
      topic,
      requirement,
      instruction:
        "Grade based on requirement fit for the topic. Return percentage scores and a concise recommendation with comments."
    },
    "{technicalScore:number,cleanCodeScore:number,documentationScore:number,innovationScore:number,recommendation:string,overallPercent:number,comment:string}",
    ({ rubric: r, projectMeta: m, topic: tp, requirement: req }) => ({
      rubric: r,
      projectMeta: m,
      topic: tp,
      requirement: req,
      technicalScore: 78,
      cleanCodeScore: 80,
      documentationScore: 72,
      innovationScore: 84,
      recommendation: "Pass",
      overallPercent: 79,
      comment: "Meets most topic requirements with acceptable quality. Improve documentation and test coverage."
    })
  );
}

export async function generateJobDescription({ title, skills, experienceLevel }) {
  return callAIJSON(
    "generateJobDescription",
    { title, skills, experienceLevel },
    "{responsibilities:string[], qualifications:string[], niceToHave:string[], salarySuggestion:string, interviewQuestions:string[]}",
    ({ title: t, skills: s, experienceLevel: lvl }) => ({
      title: t,
      skills: s,
      experienceLevel: lvl,
      responsibilities: ["Build features", "Collaborate with team"],
      qualifications: ["Relevant portfolio", "Communication skills"],
      niceToHave: ["Cloud exposure", "CI/CD basics"],
      salarySuggestion: "Market competitive",
      interviewQuestions: ["Describe a scaling challenge you solved."]
    })
  );
}

export async function generateTrackMetadataFromTitle({ title = "" }) {
  const cleanTitle = String(title || "").trim();
  const inferFallback = (rawTitle) => {
    const t = String(rawTitle || "").toLowerCase();
    if (/(python|django|flask|fastapi|pandas|numpy|ml|machine learning|data science)/.test(t)) {
      return {
        category: "Backend",
        skills: ["Python", "OOP", "Flask/Django", "REST APIs", "Testing", "Virtual Environments"]
      };
    }
    if (/(linux|bash|shell|terminal|devops|docker|kubernetes|cloud|aws)/.test(t)) {
      return {
        category: "DevOps",
        skills: ["Linux", "Bash", "Shell Scripting", "CLI Tools", "Process Management", "Networking Basics"]
      };
    }
    if (/(java|spring|oop|jvm)/.test(t)) {
      return {
        category: "Backend",
        skills: ["Java", "OOP", "Collections", "Spring Boot", "REST APIs"]
      };
    }
    if (/(react|frontend|ui|ux|javascript|typescript|web)/.test(t)) {
      return {
        category: "Frontend",
        skills: ["JavaScript", "React", "UI Components", "State Management", "APIs"]
      };
    }
    if (/(node|backend|api|express)/.test(t)) {
      return {
        category: "Backend",
        skills: ["Node.js", "Express", "REST APIs", "Auth", "SQL"]
      };
    }
    if (/(sql|database|data|analytics|bi)/.test(t)) {
      return {
        category: "Data",
        skills: ["SQL", "Data Modeling", "Queries", "Reporting"]
      };
    }
    return {
      category: "General",
      skills: ["Problem Solving", "Fundamentals"]
    };
  };

  const env = await callAIJSON(
    "generateTrackMetadataFromTitle",
    {
      title: cleanTitle,
      instruction:
        "Generate category and 5-8 practical, job-relevant skills based strictly on the title. Do not return generic skills if title indicates a specific stack."
    },
    "{category:string,skills:string[]}",
    ({ title: t }) => inferFallback(t)
  );
  const payload = env?.payload && typeof env.payload === "object" ? env.payload : inferFallback(cleanTitle);
  const category = String(payload?.category || "").trim() || inferFallback(cleanTitle).category;
  const skills = Array.isArray(payload?.skills)
    ? payload.skills.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 8)
    : [];
  return {
    category,
    skills: skills.length ? skills : inferFallback(cleanTitle).skills
  };
}

export async function generateCurriculumTopicsFromTitle({ title = "", lessonCount = 8 }) {
  const cleanTitle = String(title || "").trim();
  const count = Math.max(1, Math.min(30, Number(lessonCount || 8)));
  const fallback = ({ title: t, lessonCount: c }) => {
    const rawBase = String(t || "Course").trim() || "Course";
    // Strip leading "Introduction to/of" to prevent "Introduction to Introduction To X" duplication
    const base = rawBase.replace(/^introduction\s+(to|of)\s+/i, "").trim() || rawBase;
    const bl = base.toLowerCase();
    const desiredCount = Math.max(1, Number(c || 8));

    // Use proper language-specific curriculum for well-known courses
    const isJava = bl.includes("java") && !bl.includes("javascript");
    const isPython = bl.includes("python");
    const isJS = bl.includes("javascript") || bl.includes("node") || bl.includes("react");

    if (isJava) return { topics: [
      "What is Java & Setting Up Your Environment",
      "Variables and Data Types",
      "Operators and Expressions",
      "Control Flow: if / else if / else",
      "Switch Statements",
      "Loops: for, while, do-while",
      "Methods and Return Values",
      "Arrays",
      "ArrayLists and Collections",
      "Object-Oriented Programming: Classes & Objects",
      "Inheritance and Polymorphism",
      "Interfaces and Abstract Classes",
      "Exception Handling",
      "String Methods and StringBuilder",
      "Final Project: Java Console Application"
    ].slice(0, desiredCount) };

    if (isPython) return { topics: [
      "What is Python & Setting Up",
      "Variables, Types & Input",
      "Operators & Expressions",
      "Control Flow: if / elif / else",
      "Loops: for & while",
      "Functions and Scope",
      "Lists and Tuples",
      "Dictionaries and Sets",
      "File I/O",
      "OOP: Classes & Objects",
      "Modules & pip Packages",
      "Final Project: Python Application"
    ].slice(0, desiredCount) };

    if (isJS) return { topics: [
      "What is JavaScript & Setup",
      "Variables: let, const, var",
      "Data Types & Operators",
      "Control Flow: if / else / switch",
      "Functions & Arrow Functions",
      "Arrays & Array Methods",
      "Objects & Destructuring",
      "DOM Manipulation",
      "Events & Event Listeners",
      "Async JS: Promises & fetch",
      "ES6+ Modern Features",
      "Final Project: Web Application"
    ].slice(0, desiredCount) };

    return {
      topics: Array.from({ length: desiredCount }).map((_, i) => {
        if (i === 0) return `Introduction to ${base}`;
        if (i === 1) return `${base} Core Concepts`;
        if (i === 2) return `${base} in Practice`;
        return `${base} — Module ${i + 1}`;
      })
    };
  };
  const env = await callAIJSON(
    "generateCurriculumTopicsFromTitle",
    {
      title: cleanTitle,
      lessonCount: count,
      instruction:
        "Return exactly lessonCount concise topic titles for a complete beginner-to-practical curriculum. Titles must be unique, ordered, and specific to the course title. No numbering prefixes."
    },
    "{topics:string[]}",
    fallback
  );
  const payload = env?.payload && typeof env.payload === "object" ? env.payload : fallback({ title: cleanTitle, lessonCount: count });
  const topics = Array.isArray(payload?.topics)
    ? payload.topics.map((x) => String(x || "").trim()).filter(Boolean)
    : [];
  const normalized = (topics.length ? topics : fallback({ title: cleanTitle, lessonCount: count }).topics).slice(0, count);
  while (normalized.length < count) {
    normalized.push(`${cleanTitle || "Course"} Practical Module ${normalized.length + 1}`);
  }
  return normalized;
}

export async function matchCandidates({ applicants = [] }) {
  return callAIJSON(
    "matchCandidates",
    { applicants },
    "{ranked:{name:string, compatibilityScore:number, rationale:string}[]}",
    ({ applicants: raw = [] }) => ({
      ranked: raw
        .map((applicant, index) => ({
          ...applicant,
          compatibilityScore: Math.max(55, 95 - index * 6),
          rationale: "Strong technical alignment and role-fit signals."
        }))
        .sort((a, b) => b.compatibilityScore - a.compatibilityScore)
    })
  );
}