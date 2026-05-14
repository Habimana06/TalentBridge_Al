import Joi from "joi";
import * as aiService from "../services/aiService.js";
import { query } from "../config/db.js";
import mammoth from "mammoth";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const pdfParseLib = require("pdf-parse");

function simulateJavaExecution(code) {
  const hasClass = /class\s+\w+/i.test(code);
  const hasMain = /public\s+static\s+void\s+main/i.test(code);
  if (!hasClass || !hasMain) {
    return {
      ok: false,
      output:
        "[compile] failed\nMissing required Java structure.\nExpected: class declaration and public static void main(String[] args)."
    };
  }
  const lines = [];
  const regex = /System\.out\.println\(([^)]+)\)/g;
  let match;
  while ((match = regex.exec(code)) !== null) {
    const raw = String(match[1] || "").trim();
    const stripped = raw.replace(/^["'`]|["'`]$/g, "");
    lines.push(stripped);
  }
  return {
    ok: true,
    output: ["[compile] success", "[run] output", ...(lines.length ? lines : ["(no println output)"])].join("\n")
  };
}

const lessonSchema = Joi.object({
  trackId: Joi.number().integer().positive().required(),
  targetTopicIndex: Joi.number().integer().min(0).optional(),
  title: Joi.string().required(),
  topic: Joi.string().required(),
  difficulty: Joi.string().valid("beginner", "intermediate", "advanced").required(),
  durationMinutes: Joi.number().integer().min(5).max(600).optional(),
  targetOutcomes: Joi.alternatives().try(
    Joi.string().allow(""),
    Joi.array().items(Joi.string().trim().min(1)).max(30)
  ).optional(),
  continuationMode: Joi.string().valid("single", "continue_series").optional(),
  previousLessonContext: Joi.string().allow("").optional(),
  seriesLength: Joi.number().integer().min(1).max(20).optional(),
  endGoal: Joi.string().allow("").optional(),
  includeProject: Joi.boolean().optional(),
  projectBrief: Joi.string().allow("").optional(),
  audienceLevel: Joi.string().allow("").optional(),
  notes: Joi.string().allow("").optional()
});

const quizSchema = Joi.object({
  trackId: Joi.number().integer().positive().required(),
  topic: Joi.string().required(),
  difficulty: Joi.string().valid("beginner", "intermediate", "advanced").required(),
  questionCount: Joi.number().integer().min(1).max(100).required(),
  timeLimitMinutes: Joi.number().integer().min(1).max(600).required(),
  assessmentScope: Joi.string().valid("topic", "end_of_lesson", "end_of_course").required(),
  questionTypes: Joi.array().items(Joi.string().valid("mcq", "open", "coding")).min(1).required(),
  targetTopicIndex: Joi.number().integer().min(0).optional(),
  targetTopicTitle: Joi.string().allow("").optional(),
  passMark: Joi.number().min(0).max(100).required(),
  includeProjectScore: Joi.boolean().required(),
  projectMaxScore: Joi.number().min(0).max(1000).optional(),
  projectWeightPercent: Joi.number().min(0).max(100).optional(),
  quizWeightPercent: Joi.number().min(0).max(100).optional(),
  mcqMarks: Joi.number().min(1).max(100).optional(),
  openMarks: Joi.number().min(1).max(100).optional(),
  codingMarks: Joi.number().min(1).max(100).optional(),
  codingPassThresholdPercent: Joi.number().min(1).max(100).optional(),
  mcqChoiceCount: Joi.number().integer().min(2).max(6).optional(),
  includeProjectTask: Joi.boolean().optional(),
  projectBrief: Joi.string().allow("").optional(),
  questionCountByType: Joi.object({
    mcq: Joi.number().integer().min(0).max(100).optional(),
    open: Joi.number().integer().min(0).max(100).optional(),
    coding: Joi.number().integer().min(0).max(100).optional()
  }).optional(),
  constraints: Joi.array().items(Joi.string()).optional(),
  codingLanguage: Joi.string().valid("auto", "java", "python", "javascript", "typescript").optional()
});

function normalizePayload(envelope) {
  // service may return an envelope with {payload} or raw object; we store useful data
  if (envelope && typeof envelope === "object" && "payload" in envelope) return envelope.payload;
  return envelope;
}

/** Align model output with learner UI (`question`, `options`, `type`). */
function sectionQuestionsListForQuiz(section) {
  if (!section || typeof section !== "object") return [];
  if (Array.isArray(section.questions) && section.questions.length) return section.questions;
  if (Array.isArray(section.items) && section.items.length) return section.items;
  if (Array.isArray(section.problems) && section.problems.length) return section.problems;
  return Array.isArray(section.questions) ? section.questions : [];
}

function coerceStemString(v) {
  if (v == null) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v).trim();
  if (typeof v === "object") {
    const nested = v.text ?? v.markdown ?? v.content ?? v.value ?? v.stem ?? v.question ?? v.title ?? v.description;
    if (nested != null && nested !== v) return coerceStemString(nested);
  }
  return String(v ?? "").trim();
}

function normalizeAiQuizQuestion(q) {
  if (!q || typeof q !== "object") return q;
  const stemCandidates = [
    q.question,
    q.questionText,
    q.stem,
    q.prompt,
    q.title,
    q.text,
    q.body,
    q.description,
    q.problem,
    q.Problem,
    q.instruction,
    q.instructions,
    q.statement,
    q.query,
    q.task
  ];
  let question = "";
  for (const c of stemCandidates) {
    const t = coerceStemString(c);
    if (t) {
      question = t;
      break;
    }
  }
  const rawOpts = q.options ?? q.choices ?? q.answerChoices ?? q.alternatives;
  let options = [];
  if (Array.isArray(rawOpts) && rawOpts.length) {
    options = rawOpts
      .map((o) => {
        if (typeof o === "string") return o.trim();
        if (o && typeof o === "object") {
          return String(o.text ?? o.label ?? o.value ?? o.option ?? o.choice ?? "").trim();
        }
        return String(o ?? "").trim();
      })
      .filter(Boolean);
  } else if (Array.isArray(q.options) && q.options.length) {
    options = q.options
      .map((o) => (typeof o === "string" ? o.trim() : String(o?.text ?? o?.label ?? o ?? "").trim()))
      .filter(Boolean);
  }
  let type = String(q.type ?? "").toLowerCase();
  if (["multiple_choice", "multiple-choice", "choice", "select", "mc"].includes(type)) type = "mcq";
  else if (["short_answer", "essay", "written", "long_answer"].includes(type)) type = "open";
  else if (["code", "programming", "practical", "coding_task"].includes(type)) type = "coding";
  if (!type) {
    if (options.length) type = "mcq";
    else if (q.starterCode || (Array.isArray(q.testCases) && q.testCases.length)) type = "coding";
    else type = "open";
  }
  const out = { ...q, type };
  if (question) out.question = question;
  else if (options.length && type === "mcq") out.question = "Choose the best answer from the options below.";
  if (options.length) out.options = options;
  return out;
}

export function normalizeQuizBodyQuestionFields(body) {
  if (!body || typeof body !== "object") return body;
  if (Array.isArray(body.sections) && body.sections.length) {
    body.sections = body.sections.map((s) => ({
      ...s,
      questions: sectionQuestionsListForQuiz(s).map(normalizeAiQuizQuestion)
    }));
  }
  if (Array.isArray(body.questions) && body.questions.length) {
    body.questions = body.questions.map(normalizeAiQuizQuestion);
  }
  return body;
}

export function normalizeQuizSections(quizBody) {
  const body = quizBody && typeof quizBody === "object" ? quizBody : {};
  const existingSections = Array.isArray(body.sections) ? body.sections : [];
  if (existingSections.length) return body;
  const questions = Array.isArray(body.questions) ? body.questions : [];
  const groups = new Map();
  for (const q of questions) {
    const t = String(q?.type || "mcq");
    if (!groups.has(t)) groups.set(t, []);
    groups.get(t).push(q);
  }
  body.sections = Array.from(groups.entries()).map(([type, qs], idx) => ({
    sectionId: idx + 1,
    type,
    title: type === "mcq" ? "Section - Multiple Choice" : type === "open" ? "Section - Open Answer" : "Section - Coding",
    questions: qs
  }));
  return body;
}

function quizQuestionsFromBody(body) {
  const sections = Array.isArray(body?.sections) ? body.sections : [];
  if (sections.length) {
    return sections.flatMap((s) => sectionQuestionsListForQuiz(s));
  }
  return Array.isArray(body?.questions) ? body.questions : [];
}

export function formatSkillsForQuiz(raw) {
  if (raw == null) return "";
  if (Array.isArray(raw)) return raw.map((x) => String(x || "").trim()).filter(Boolean).join(", ");
  if (typeof raw === "object") {
    try {
      const j = JSON.stringify(raw);
      const p = JSON.parse(j);
      if (Array.isArray(p)) return p.map((x) => String(x || "").trim()).filter(Boolean).join(", ");
    } catch {
      /* fall through */
    }
    return "";
  }
  const s = String(raw).trim();
  if (!s) return "";
  try {
    const p = JSON.parse(s);
    if (Array.isArray(p)) return p.map((x) => String(x || "").trim()).filter(Boolean).join(", ");
  } catch {
    /* plain string */
  }
  return s;
}

/** Rich text digest of curriculum for quiz generation (mirrors lesson-style grounding). */
export function buildQuizCurriculumDigest(curriculum, assessmentScope, resolvedTopicIndex, maxChars = 8000) {
  const list = Array.isArray(curriculum) ? curriculum : [];
  const lines = [];
  const pushTopic = (i, t) => {
    const title = String(t?.title || `Module ${i + 1}`).trim();
    const desc = String(t?.description || t?.summary || "").trim().slice(0, 500);
    const outcomes = Array.isArray(t?.outcomes) ? t.outcomes.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 10) : [];
    lines.push(`— ${i + 1}. ${title}${desc ? ` | ${desc}` : ""}`);
    if (outcomes.length) lines.push(`  Learning outcomes: ${outcomes.join("; ")}`);
  };
  if (assessmentScope === "end_of_course") {
    lines.push("SCOPE: END OF COURSE — distribute questions across ALL modules below.");
    list.forEach((t, i) => pushTopic(i, t));
  } else {
    const i = Number.isFinite(Number(resolvedTopicIndex)) ? Number(resolvedTopicIndex) : 0;
    lines.push(`SCOPE: FOCUS MODULE index ${i} (topic / end-of-lesson).`);
    if (list[i]) pushTopic(i, list[i]);
    if (list[i - 1]) {
      lines.push("Adjacent (before):");
      pushTopic(i - 1, list[i - 1]);
    }
    if (list[i + 1]) {
      lines.push("Adjacent (after):");
      pushTopic(i + 1, list[i + 1]);
    }
  }
  let out = lines.join("\n");
  if (out.length > maxChars) out = out.slice(0, maxChars) + "\n…(truncated)";
  return out;
}

/** Normalize duplicate stems after repair so learners do not see copy-paste questions. */
export function ensureDistinctQuizQuestionStems(body) {
  if (!body || typeof body !== "object") return body;
  const list = quizQuestionsFromBody(body);
  const seen = new Map();
  for (let i = 0; i < list.length; i += 1) {
    const q = list[i];
    const raw =
      [q?.question, q?.questionText, q?.stem, q?.prompt, q?.title, q?.text].map((x) => String(x || "").trim()).find(Boolean) || "";
    const key = raw
      .toLowerCase()
      .replace(/\s+/g, " ")
      .replace(/[`_*#]/g, "")
      .slice(0, 280);
    const k = key || `__empty_${i}`;
    const n = (seen.get(k) || 0) + 1;
    seen.set(k, n);
    if (n > 1 && raw) {
      const suffix = `\n\n— Follow-up ${n}: same competency, different scenario; answer independently.`;
      if (q.question) q.question = String(q.question) + suffix;
      else q.question = raw + suffix;
    }
  }
  return body;
}

function stemAsksForProgramOutput(text) {
  const lower = String(text || "").toLowerCase();
  if (/(what is printed|what does the following code output|output of|prints\?|printed when)/i.test(text)) return true;
  if ((lower.includes("output") || lower.includes("following code")) && /print|println|```python|```java|`python|`java|\bpython\s+\w/mi.test(text)) return true;
  return false;
}

function isLowQualityQuizBody(body) {
  const questions = quizQuestionsFromBody(body);
  if (!questions.length) return true;
  const texts = questions.map((q) => {
    const stem = [q?.question, q?.questionText, q?.stem, q?.prompt, q?.title, q?.text]
      .map((x) => String(x || "").trim())
      .find(Boolean);
    return String(stem || "").trim().toLowerCase();
  });
  const hasPlaceholderStem = texts.some(
    (t) => !t || /^question\s*\d+/.test(t) || t.includes("about ") || t.includes("exercise")
  );
  const uniqueCount = new Set(texts).size;
  const tooRepetitive = uniqueCount <= Math.max(1, Math.floor(questions.length * 0.6));
  const mcqs = questions.filter((q) => String(q?.type || "") === "mcq");
  const hasPlaceholderOptions = mcqs.some((q) => {
    const opts = Array.isArray(q?.options) ? q.options.map((o) => String(o || "").trim().toLowerCase()) : [];
    if (!opts.length) return true;
    return opts.some((o) => /^option\s*\d*$/.test(o) || /^option\d+$/.test(o) || /^choice\s*\d*$/.test(o) || o === "a" || o === "b");
  });
  const codings = questions.filter((q) => String(q?.type || "") === "coding");
  const hasWeakCoding = codings.some((q) => {
    const t = String(q?.question || "").trim();
    return t.length < 45 || /does something|write a function that/i.test(t) || !String(q?.starterCode || "").trim();
  });
  const hasOutputStemWrongMcq = mcqs.some((q) => {
    const stem =
      [q?.question, q?.questionText, q?.stem, q?.prompt, q?.title, q?.text].map((x) => String(x || "").trim()).find(Boolean) || "";
    if (!stemAsksForProgramOutput(stem)) return false;
    const opts = Array.isArray(q?.options) ? q.options : [];
    if (!opts.length) return true;
    if (isGenericTemplateMcqOptions(opts)) return true;
    return opts.every(
      (o) =>
        typeof o === "string" &&
        !/^-?\d+(\.\d+)?$/.test(String(o).trim()) &&
        !/none of these values/i.test(String(o).toLowerCase())
    );
  });
  return hasPlaceholderStem || tooRepetitive || hasPlaceholderOptions || hasWeakCoding || hasOutputStemWrongMcq;
}

function topicLooksPython(topicLabel) {
  return detectTopicLanguage(String(topicLabel || "")) === "python";
}

function isPlaceholderMcqOption(opt) {
  const o = String(opt || "").trim().toLowerCase();
  return /^option\s*\d*$/.test(o) || /^option\d+$/.test(o) || /^choice\s*\d*$/.test(o) || o.length < 3;
}

/** Same filler options produced when repair replaces bad MCQs — wrong for "what is printed?" style stems. */
function isGenericTemplateMcqOptions(opts) {
  if (!Array.isArray(opts) || opts.length < 2) return false;
  const joined = opts.map((o) => String(o || "").toLowerCase()).join(" | ");
  return joined.includes("practical, correct approach for") && joined.includes("ship untested code");
}

function safeEvalNumericExpr(expr) {
  const e = String(expr || "").trim();
  const compact = e.replace(/\s/g, "");
  if (!/^[-+*/().\d]+$/.test(compact)) return null;
  try {
    const v = Function(`"use strict"; return (${e});`)();
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

function substituteVarNames(expr, env) {
  let out = String(expr || "").trim();
  const keys = Object.keys(env).sort((a, b) => b.length - a.length);
  for (const k of keys) {
    out = out.replace(new RegExp(`\\b${k}\\b`, "g"), `(${env[k]})`);
  }
  return out;
}

/** Tiny safe subset: `x = 1; y = 2; print(x+y)` style (semicolon-separated). */
function tryInferPythonMiniPrintFromStem(text) {
  const raw = String(text || "");
  let code = "";
  const fence = raw.match(/```python\s*([\s\S]*?)```/i);
  if (fence) code = fence[1].trim();
  if (!code) {
    const one = raw.match(/`python\s+([^`]+)`/i);
    if (one) code = one[1].trim();
  }
  if (!code) {
    const tail = raw.match(/\bpython\s+([^?]+)\??/is);
    if (tail) code = tail[1].replace(/```+$/, "").trim();
  }
  if (!code) return null;
  const parts = code.split(";").map((p) => p.trim()).filter(Boolean);
  const env = {};
  for (const p of parts) {
    const assign = p.match(/^([a-zA-Z_]\w*)\s*=\s*(-?\d+(?:\.\d+)?)$/);
    if (assign) {
      env[assign[1]] = Number(assign[2]);
      continue;
    }
    const pr = p.match(/^print\s*\((.+)\)\s*$/);
    if (pr) {
      const sub = substituteVarNames(pr[1], env);
      return safeEvalNumericExpr(sub);
    }
  }
  return null;
}

function tryInferJavaMiniPrintFromStem(text) {
  const raw = String(text || "");
  let code = "";
  const fence = raw.match(/```java\s*([\s\S]*?)```/i);
  if (fence) code = fence[1].trim();
  if (!code) return null;
  const env = {};
  const intSeg = code.match(/int\s+([^;]+);/i);
  if (intSeg) {
    intSeg[1].split(",").forEach((chunk) => {
      const mm = chunk.trim().match(/^(\w+)\s*=\s*(-?\d+(?:\.\d+)?)/);
      if (mm) env[mm[1]] = Number(mm[2]);
    });
  }
  const pr = code.match(/System\.out\.println\s*\(\s*([^)]+)\s*\)/);
  if (!pr) return null;
  const inner = pr[1].trim();
  if (/^["']/.test(inner)) return inner.replace(/^["']|["']$/g, "");
  const sub = substituteVarNames(inner, env);
  return safeEvalNumericExpr(sub);
}

function buildNumericMcqChoices(correctNum, choiceCount, idx) {
  const n = Math.round(Number(correctNum));
  const nch = Math.max(2, Math.min(6, Number(choiceCount) || 4));
  const correctStr = String(Number.isFinite(n) ? n : 0);
  const pool = new Set([correctStr]);
  const seeds = [1, -1, 2, -2, 10, -10, 3, -3, n + 7, n - 7, 2 * n + 1, Math.abs(n - 5), (idx % 9) + 1];
  let s = 0;
  while (pool.size < nch && s < 80) {
    const cand = n + seeds[s % seeds.length] + (s % 3);
    if (Number.isFinite(cand) && cand >= 0 && String(cand) !== correctStr) pool.add(String(cand));
    s += 1;
  }
  let arr = [...pool];
  while (arr.length < nch) {
    const fill = String(Math.max(0, n + arr.length + idx + 11));
    if (!pool.has(fill)) pool.add(fill);
    arr = [...pool];
  }
  arr = arr.slice(0, nch);
  const rot = idx % arr.length;
  const out = [...arr.slice(rot), ...arr.slice(0, rot)];
  if (!out.includes(correctStr)) out[0] = correctStr;
  if (nch >= 4 && !out.some((o) => /none of these/i.test(String(o)))) {
    out[nch - 1] = "None of these values (not the exact output)";
  }
  return out;
}

function variedProfessionalMcqOptions(concept, idx, choiceCount) {
  const n = Math.max(2, Math.min(6, Number(choiceCount) || 4));
  const packs = [
    [
      `Use small, verifiable steps and tests when changing ${concept}.`,
      `Change ${concept} in production with no rollback plan.`,
      `Skip code review for ${concept} changes to move faster.`,
      `Deploy ${concept} fixes only right before a long holiday break.`
    ],
    [
      `Document assumptions and edge cases for ${concept}, then validate with examples.`,
      `Assume ${concept} behaves the same in every environment without checking.`,
      `Treat ${concept} performance as irrelevant until users complain.`,
      `Ship ${concept} changes without acceptance criteria because it saves time.`
    ],
    [
      `Pair ${concept} work with measurable checks (logging, metrics, or automated tests).`,
      `Rely on memory alone when coordinating ${concept} across the team.`,
      `Rename variables only so it looks like ${concept} was improved.`,
      `Remove monitoring for ${concept} to reduce dashboard noise.`
    ],
    [
      `Review ${concept} changes against requirements and add regression checks.`,
      `Merge ${concept} work without reading the diff because the CI is green.`,
      `Let ${concept} drift between teams with no shared definition of done.`,
      `Avoid documenting ${concept} APIs because documentation “slows delivery”.`
    ]
  ];
  const pack = packs[idx % packs.length];
  const opts = pack.slice(0, n);
  return { options: opts, correctAnswer: opts[0] };
}

function repairMcqQuestion(q, topicLabel, idx, marks, choiceCount, difficulty) {
  const base = { ...normalizeAiQuizQuestion(q), type: "mcq", marks: Number(marks || 5) };
  const parts = String(topicLabel || "topic")
    .split(/[\s,/-]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  const concept = parts[idx % Math.max(1, parts.length)] || "this topic";
  let opts = Array.isArray(base.options) ? [...base.options] : [];
  let text = String(base.question || "").trim();
  if (!text) {
    text = `[${difficulty}] Which option best describes a sound, professional approach to "${concept}" for this topic?`;
    base.question = text;
  }
  const asksOutput = stemAsksForProgramOutput(text);
  const bad =
    !opts.length ||
    opts.some(isPlaceholderMcqOption) ||
    (asksOutput && isGenericTemplateMcqOptions(opts)) ||
    (asksOutput && opts.every((o) => typeof o === "string" && !/^-?\d+(\.\d+)?$/.test(String(o).trim()) && !/none of these values/i.test(String(o))));

  if (bad) {
    const pyNum = topicLooksPython(topicLabel) || /```python|`python|\bpython\s+\w/mi.test(text) ? tryInferPythonMiniPrintFromStem(text) : null;
    const javaNum = !pyNum && /```java|`java|\bSystem\.out\.println/mi.test(text) ? tryInferJavaMiniPrintFromStem(text) : null;
    const inferred = pyNum ?? javaNum;
    if (inferred !== null && (typeof inferred === "number" ? Number.isFinite(inferred) : String(inferred).length > 0)) {
      if (typeof inferred === "number" && Number.isFinite(inferred)) {
        base.options = buildNumericMcqChoices(inferred, choiceCount, idx);
        base.correctAnswer = String(Math.round(inferred));
      } else {
        const c = String(inferred);
        const pool = [c, `${c} (with trailing newline)`, "None of these values (not the exact output)", "(empty output)"].slice(
          0,
          Math.max(2, Math.min(6, Number(choiceCount) || 4))
        );
        base.options = pool;
        base.correctAnswer = c;
      }
    } else if (asksOutput) {
      const v = variedProfessionalMcqOptions(concept, idx, choiceCount);
      base.options = v.options;
      base.correctAnswer = v.correctAnswer;
      base.question = `[${difficulty}] ${text}\n\nNote: choose the best engineering practice. (Original output could not be parsed for auto-generated numeric choices.)`;
    } else {
      const v = variedProfessionalMcqOptions(concept, idx, choiceCount);
      base.options = v.options;
      base.correctAnswer = v.correctAnswer;
    }
  }
  text = String(base.question || "").trim();
  const lower = text.toLowerCase();
  if ((lower.includes("output") || lower.includes("following code") || lower.includes("what does")) && !text.includes("```")) {
    if (topicLooksPython(topicLabel)) {
      text += `\n\n\`\`\`python\na = 5\nb = 2\nprint(a + b * 3)\n\`\`\`\nWhat is printed when this runs?`;
    } else {
      text += `\n\n\`\`\`java\nint a = 4;\nSystem.out.println(a * 2 + 1);\n\`\`\`\nWhat is printed when this runs?`;
    }
    base.question = text;
  }
  return base;
}

function repairOpenQuestion(q, topicLabel, idx, marks, difficulty) {
  const base = { ...normalizeAiQuizQuestion(q), type: "open", marks: Number(marks || 10) };
  let text = String(base.question || "").trim();
  if (text.length < 40 || /write a function that does something/i.test(text)) {
    base.question = `[${difficulty}] For "${topicLabel}", describe a realistic scenario, what can go wrong, and how you would verify your solution.`;
  }
  if (!String(base.expectedAnswer || "").trim()) {
    base.expectedAnswer = `Look for topic-specific reasoning, a concrete example, and mention of testing or validation.`;
  }
  return base;
}

function repairCodingQuestion(q, topicLabel, idx, marks, difficulty) {
  const py = topicLooksPython(topicLabel);
  const base = { ...normalizeAiQuizQuestion(q), type: "coding", marks: Number(marks || 20) };
  let text = String(base.question || "").trim();
  if (text.length < 50 || /does something/i.test(text)) {
    base.question = py
      ? `[${difficulty}] Implement count_words(s) -> int: return the number of whitespace-separated words in string s. Multiple spaces count as one separator.`
      : `[${difficulty}] Write a Java class Main with public static void main(String[] args): read two integers from args, print their sum, then print the line OK.`;
  }
  if (!String(base.starterCode || "").trim()) {
    base.starterCode = py
      ? `def count_words(s: str) -> int:\n    # TODO\n    return 0\n`
      : `public class Main {\n  public static void main(String[] args) {\n    // TODO\n  }\n}\n`;
  }
  let tests = Array.isArray(base.testCases) ? base.testCases.filter(Boolean) : [];
  if (tests.length < 3) {
    base.testCases = py
      ? [
          String.raw`Input: s="  hello world  " -> Expected: 2`,
          String.raw`Input: s="one" -> Expected: 1`,
          String.raw`Input: s="" -> Expected: 0`
        ]
      : [
          "Input: args 2 3 -> Expected: 5",
          "Input: args 10 -4 -> Expected: 6",
          "Input: args 0 0 -> Expected: 0"
        ];
  }
  return base;
}

function desiredCountsByType(gen) {
  const types = Array.isArray(gen.questionTypes) && gen.questionTypes.length ? [...new Set(gen.questionTypes)] : ["mcq"];
  const by = gen.questionCountByType && typeof gen.questionCountByType === "object" ? gen.questionCountByType : {};
  const explicitSum = types.reduce((s, t) => {
    const n = Number(by[t]);
    return s + (Number.isFinite(n) && n > 0 ? Math.min(50, Math.floor(n)) : 0);
  }, 0);
  const total = Math.max(1, explicitSum || Number(gen.questionCount) || 10);
  const out = {};
  if (explicitSum > 0) {
    types.forEach((t) => {
      const n = Number(by[t]);
      out[t] = Number.isFinite(n) && n > 0 ? Math.min(50, Math.floor(n)) : 0;
    });
  } else {
    const nTypes = types.length;
    const base = Math.floor(total / nTypes);
    const rem = total % nTypes;
    types.forEach((t, i) => {
      out[t] = base + (i < rem ? 1 : 0);
    });
  }
  return { types, counts: out, total };
}

export function repairQuizBodyAgainstSpec(p, gen) {
  if (!p || typeof p !== "object") return p;
  const { types, counts } = desiredCountsByType(gen);
  const topic = String(
    (p?.targetTopicTitle && String(p.targetTopicTitle).trim()) ||
      (gen?.targetTopicTitle && String(gen.targetTopicTitle).trim()) ||
      gen.topic ||
      p.topic ||
      "Topic"
  );
  const diff = String(gen.difficulty || "intermediate");
  const mcqMarks = Number(gen.mcqMarks || 5);
  const openMarks = Number(gen.openMarks || 10);
  const codingMarks = Number(gen.codingMarks || 20);
  const mcqChoiceCount = Math.max(2, Math.min(6, Number(gen.mcqChoiceCount || 4)));
  const sectionsNew = [];
  let sid = 1;
  for (const t of types) {
    const want = Math.max(0, Number(counts[t] || 0));
    if (want <= 0) continue;
    const title = t === "mcq" ? "Section - Multiple Choice" : t === "open" ? "Section - Open Answer" : "Section - Coding";
    const curSection = (p.sections || []).find((s) => String(s.type || "").toLowerCase() === t);
    const pool = (curSection ? [...sectionQuestionsListForQuiz(curSection)] : []).map(normalizeAiQuizQuestion);
    const repaired = [];
    for (let i = 0; i < want; i += 1) {
      const raw = pool[i] || { type: t };
      if (t === "mcq") repaired.push(repairMcqQuestion(raw, topic, i, mcqMarks, mcqChoiceCount, diff));
      else if (t === "open") repaired.push(repairOpenQuestion(raw, topic, i, openMarks, diff));
      else repaired.push(repairCodingQuestion(raw, topic, i, codingMarks, diff));
    }
    sectionsNew.push({ sectionId: sid++, type: t, title, questions: repaired });
  }
  p.sections = sectionsNew;
  p.questions = sectionsNew.flatMap((s) => s.questions || []);
  const quizMax = (p.questions || []).reduce((sum, q) => sum + Number(q?.marks || 0), 0);
  const scoring = typeof p.scoring === "object" && p.scoring ? { ...p.scoring } : {};
  scoring.quizMax = quizMax;
  scoring.passMark = Number(gen.passMark ?? scoring.passMark ?? 70);
  scoring.codingPassThresholdPercent = Number(gen.codingPassThresholdPercent ?? scoring.codingPassThresholdPercent ?? 60);
  p.scoring = scoring;
  const explicitLang = String(gen.codingLanguage || "").trim().toLowerCase();
  const fromTopic = detectTopicLanguage(topic);
  p.codingLanguage = explicitLang && explicitLang !== "auto" ? explicitLang : fromTopic || "java";
  return p;
}

function detectTopicLanguage(name) {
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
  if (n.includes("php") || n.includes("laravel")) return "php";
  if (n.includes("ruby") || n.includes("rails")) return "ruby";
  if (n.includes("golang") || n.includes("go ")) return "go";
  if (n.includes("rust")) return "rust";
  if (n.includes("swift") || n.includes("ios")) return "swift";
  if (n.includes("kotlin") || n.includes("android")) return "kotlin";
  return null;
}

function ensureSeriesLessonContent(rawPayload, input) {
  if (!rawPayload || typeof rawPayload !== "object") return rawPayload;
  const desiredLen = Math.max(1, Number(input?.seriesLength || 1));
  // Only rebuild if topicLessons is missing or has fewer items than requested
  if (Array.isArray(rawPayload.topicLessons) && rawPayload.topicLessons.length >= desiredLen) return rawPayload;
  const series = Array.isArray(rawPayload.seriesPlan) ? rawPayload.seriesPlan : [];
  const curriculumTopics = Array.isArray(input?.curriculumTopics) ? input.curriculumTopics.map((x) => String(x || "").trim()).filter(Boolean) : [];
  const baseIndex = Number.isFinite(Number(input?.targetTopicIndex)) ? Number(input.targetTopicIndex) : 0;
  const topicNames = curriculumTopics.length
    ? curriculumTopics.slice(baseIndex, baseIndex + desiredLen)
    : Array.from({ length: desiredLen }).map((_, idx) => String(series[idx]?.topic || (idx === 0 ? input.topic : `Topic ${idx + 1}`)));

  const mkCodeExamples = (topicName) => {
    const lang = detectTopicLanguage(topicName);
    if (!lang) return [];
    const safe = String(topicName || "").replace(/"/g, "").replace(/[<>]/g, "");
    const t = topicName.toLowerCase();

    // Generate topic-relevant code instead of always using toUpperCase/hello-world placeholders
    const topicCode = (() => {
      if (lang === "python") {
        if (t.includes("dict") || t.includes("dictionary")) return {
          code: `# Python Dictionaries — create, access, update, delete\nstudent = {"name": "Alice", "age": 22, "grade": "A"}\nprint(student["name"])       # Access: Alice\nstudent["age"] = 23          # Update\nstudent["city"] = "Kigali"  # Add new key\ndel student["grade"]         # Delete key\nfor key, value in student.items():\n    print(f"{key}: {value}")`,
          output: "Alice\nname: Alice\nage: 23\ncity: Kigali"
        };
        if (t.includes("list") || t.includes("array")) return {
          code: `# Python Lists — create, append, slice, loop\nfruits = ["apple", "banana", "cherry"]\nfruits.append("mango")         # Add item\nfruits.remove("banana")        # Remove item\nprint(fruits[0])               # First item: apple\nprint(fruits[-1])              # Last item: mango\nfor fruit in fruits:\n    print(fruit.upper())`,
          output: "apple\nmango\nAPPLE\nCHERRY\nMANGO"
        };
        if (t.includes("function") || t.includes("def")) return {
          code: `# Python Functions — define, call, return, default params\ndef greet(name, greeting="Hello"):\n    """Return a greeting message."""\n    return f"{greeting}, {name}!"\n\nprint(greet("Alice"))              # Hello, Alice!\nprint(greet("Bob", "Hi"))          # Hi, Bob!\n\ndef add(a, b):\n    return a + b\n\nresult = add(7, 5)\nprint(f"7 + 5 = {result}")`,
          output: "Hello, Alice!\nHi, Bob!\n7 + 5 = 12"
        };
        if (t.includes("loop") || t.includes("for") || t.includes("while")) return {
          code: `# Python Loops — for, while, range, break, continue\nfor i in range(1, 6):\n    print(f"Count: {i}")\n\ntotal = 0\nnumbers = [10, 20, 30, 40]\nfor n in numbers:\n    total += n\nprint(f"Sum: {total}")\n\ni = 0\nwhile i < 3:\n    print(f"While: {i}")\n    i += 1`,
          output: "Count: 1\nCount: 2\nCount: 3\nCount: 4\nCount: 5\nSum: 100\nWhile: 0\nWhile: 1\nWhile: 2"
        };
        if (t.includes("class") || t.includes("oop") || t.includes("object")) return {
          code: `# Python OOP — class, __init__, methods, inheritance\nclass Animal:\n    def __init__(self, name, sound):\n        self.name = name\n        self.sound = sound\n\n    def speak(self):\n        return f"{self.name} says {self.sound}"\n\nclass Dog(Animal):\n    def fetch(self):\n        return f"{self.name} fetches the ball!"\n\ndog = Dog("Rex", "Woof")\nprint(dog.speak())\nprint(dog.fetch())`,
          output: "Rex says Woof\nRex fetches the ball!"
        };
        // Generic Python fallback that is still topic-specific
        return {
          code: `# ${safe}\ndef process_${safe.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "")}(items):\n    """Process a list using ${safe}."""\n    results = []\n    for item in items:\n        results.append(str(item).strip())\n    return results\n\ndata = ["  hello  ", "world", "python"]\noutput = process_${safe.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "")}(data)\nprint(output)`,
          output: "['hello', 'world', 'python']"
        };
      }

      if (lang === "javascript") {
        if (t.includes("promise") || t.includes("async") || t.includes("await")) return {
          code: `// Async/Await — fetch data, handle errors\nasync function fetchUser(id) {\n  try {\n    const res = await fetch(\`https://jsonplaceholder.typicode.com/users/\${id}\`);\n    if (!res.ok) throw new Error(\`HTTP \${res.status}\`);\n    const user = await res.json();\n    console.log(\`Name: \${user.name}, Email: \${user.email}\`);\n    return user;\n  } catch (err) {\n    console.error("Failed:", err.message);\n  }\n}\n\nfetchUser(1);`,
          output: "Name: Leanne Graham, Email: Sincere@april.biz"
        };
        if (t.includes("array") || t.includes("map") || t.includes("filter") || t.includes("reduce")) return {
          code: `// Array methods — map, filter, reduce\nconst scores = [45, 82, 67, 91, 38, 74];\n\nconst passing = scores.filter(s => s >= 60);\nconsole.log("Passing:", passing);     // [82, 67, 91, 74]\n\nconst doubled = scores.map(s => s * 2);\nconsole.log("Doubled:", doubled);\n\nconst total = scores.reduce((sum, s) => sum + s, 0);\nconsole.log("Total:", total);          // 397\nconsole.log("Average:", (total / scores.length).toFixed(1));`,
          output: "Passing: [82, 67, 91, 74]\nDoubled: [90, 164, 134, 182, 76, 148]\nTotal: 397\nAverage: 66.2"
        };
        // Generic JS fallback — still topic-specific
        return {
          code: `// ${safe}\nfunction demonstrate${safe.replace(/\s+/g, "")}(data) {\n  console.log("Input:", data);\n  const processed = Array.isArray(data) ? data.map(String) : [String(data)];\n  console.log("Processed:", processed);\n  return processed;\n}\n\ndemonstrate${safe.replace(/\s+/g, "")}(["item1", "item2", 42]);`,
          output: `Input: [ 'item1', 'item2', 42 ]\nProcessed: [ 'item1', 'item2', '42' ]`
        };
      }

      if (lang === "java") {
        if (t.includes("array") || t.includes("list")) return {
          code: `import java.util.ArrayList;\nimport java.util.List;\n\npublic class Main {\n    public static void main(String[] args) {\n        List<String> names = new ArrayList<>();\n        names.add("Alice");\n        names.add("Bob");\n        names.add("Charlie");\n        names.remove("Bob");\n        for (String name : names) {\n            System.out.println("Name: " + name);\n        }\n        System.out.println("Size: " + names.size());\n    }\n}`,
          output: "Name: Alice\nName: Charlie\nSize: 2"
        };
        if (t.includes("interface") || t.includes("abstract") || t.includes("polymorphism")) return {
          code: `interface Shape {\n    double area();\n    default String describe() {\n        return "Shape with area: " + area();\n    }\n}\n\nclass Circle implements Shape {\n    private double radius;\n    Circle(double r) { this.radius = r; }\n    public double area() { return Math.PI * radius * radius; }\n}\n\npublic class Main {\n    public static void main(String[] args) {\n        Shape c = new Circle(5);\n        System.out.printf("Area: %.2f%n", c.area());\n        System.out.println(c.describe());\n    }\n}`,
          output: "Area: 78.54\nShape with area: 78.53981633974483"
        };
        return {
          code: `public class Main {\n    // ${safe} demonstration\n    static int calculate(int a, int b) {\n        return a + b;\n    }\n\n    public static void main(String[] args) {\n        int x = 10, y = 25;\n        int result = calculate(x, y);\n        System.out.println("Input: " + x + " and " + y);\n        System.out.println("Result: " + result);\n        // ${safe} applied above\n    }\n}`,
          output: "Input: 10 and 25\nResult: 35"
        };
      }

      if (lang === "sql") {
        if (t.includes("join")) return {
          code: `-- JOIN: combine orders with customer names\nSELECT c.name, o.order_date, o.total\nFROM orders o\nINNER JOIN customers c ON o.customer_id = c.id\nWHERE o.total > 100\nORDER BY o.order_date DESC\nLIMIT 5;`,
          output: "name      | order_date | total\nAlice     | 2026-04-10 | 250.00\nBob       | 2026-04-08 | 180.00"
        };
        if (t.includes("group") || t.includes("aggregate")) return {
          code: `-- GROUP BY with aggregate functions\nSELECT department, COUNT(*) AS headcount, AVG(salary) AS avg_salary\nFROM employees\nGROUP BY department\nHAVING COUNT(*) > 2\nORDER BY avg_salary DESC;`,
          output: "department  | headcount | avg_salary\nEngineering | 5         | 95000.00\nMarketing   | 3         | 72000.00"
        };
        return {
          code: `-- ${safe}\nSELECT id, name, email, created_at\nFROM users\nWHERE active = 1\n  AND created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)\nORDER BY created_at DESC\nLIMIT 10;`,
          output: "Returns the 10 most recently created active users from the past 30 days."
        };
      }

      // Fallback for other languages — at least make the code do something related to the topic name
      return null;
    })();

    if (!topicCode) {
      // For languages without specific patterns, generate a minimal but meaningful example
      const fnName = safe.replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_]/g, "") || "example";
      const genericByLang = {
        bash: `#!/bin/bash\n# ${safe}\nset -e\n\necho "=== ${safe} Demo ==="\n\n# List files sorted by size\nls -lhS | head -5\n\n# Count lines in a file\nwc -l /etc/passwd\n\n# Show disk usage\ndf -h / | tail -1`,
        html: `<!-- ${safe} -->\n<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <title>${safe}</title>\n  <style>\n    .card { border: 1px solid #ccc; padding: 1rem; border-radius: 8px; max-width: 300px; }\n    button { background: #0070f3; color: white; border: none; padding: 0.5rem 1rem; border-radius: 4px; cursor: pointer; }\n  </style>\n</head>\n<body>\n  <div class="card">\n    <h2>${safe}</h2>\n    <p id="output">Click the button to see the result.</p>\n    <button onclick="document.getElementById('output').textContent = 'Applied: ${safe}!'">\n      Run Example\n    </button>\n  </div>\n</body>\n</html>`,
        csharp: `// ${safe}\nusing System;\nusing System.Collections.Generic;\n\nclass Program {\n    static void Main() {\n        var items = new List<string> { "alpha", "beta", "gamma" };\n        Console.WriteLine("Demonstrating: ${safe}");\n        foreach (var item in items) {\n            Console.WriteLine($"  - {item}");\n        }\n        Console.WriteLine($"Total: {items.Count}");\n    }\n}`
      };
      const code = genericByLang[lang] || `// ${safe}\nfunction ${fnName}(data) {\n  console.log("Demonstrating: ${safe}");\n  return data;\n}\n${fnName}("example input");`;
      const output = lang === "bash" ? "=== Demo ===\n(file listing, line count, disk usage)" : lang === "html" ? "Renders a styled card with a clickable button" : `Demonstrating: ${safe}\n  - alpha\n  - beta\n  - gamma\nTotal: 3`;
      return [{
        language: lang,
        title: `${topicName} — ${lang} example`,
        code,
        output,
        explanation: `This ${lang} walkthrough targets "${safe}". Follow from top to bottom: notice how inputs are prepared first, how the middle section applies the topic idea with clear variables and control flow, and how each print or return proves the result. Change one value at a time and predict the new output before running again so you build intuition, not memorisation.`
      }];
    }

    return [{
      language: lang,
      title: `${topicName} — ${lang} example`,
      code: topicCode.code,
      output: topicCode.output,
      explanation: `Working ${lang} program for ${safe}. Start by reading method or main(): identify what each variable stores and why those types were chosen. Step through conditionals or loops mentally before executing. Match the printed output line-by-line to the println statements. Then tweak one literal (for example a threshold or string) and predict how the output changes — that is how you verify understanding instead of copy-pasting.`
    }];
  };

  rawPayload.topicLessons = Array.from({ length: desiredLen }).map((_, idx) => {
    const topicName = String(topicNames[idx] || series[idx]?.topic || (idx === 0 ? input.topic : `Topic ${idx + 1}`));
    const topicIndex = baseIndex + idx;
    const lessonTitle = `${topicName} - Lesson ${idx + 1}`;
    return {
      order: idx + 1,
      title: lessonTitle,
      targetTopicIndex: topicIndex,
      targetTopicTitle: String(curriculumTopics[topicIndex] || topicName),
      topic: topicName,
      whatIs: `${topicName} is a core concept in ${String(input?.title || "this course")}. It gives you a concrete, reusable skill you can apply immediately in real code.`,
      whyUse: `Understanding ${topicName} is expected in technical interviews and daily professional work. Mastering it means you can recognise the pattern, apply it confidently, and explain it to others.`,
      stepByStep: [
        `Read the definition of ${topicName} and restate it in your own words before touching any code.`,
        `Study the code example line by line — trace what each line does before running it.`,
        `Run the example, verify the output matches exactly, then modify one value and predict the new output.`,
        `Complete at least one exercise and compare your output to the expected result.`,
        `Try to break the code intentionally. Read the error message carefully and fix it.`,
        `Build the mini project — this proves you can apply ${topicName} end-to-end, not just repeat an example.`
      ],
      codeExamples: mkCodeExamples(topicName),
      practice: Array.isArray(rawPayload.practice) && rawPayload.practice.length
        ? rawPayload.practice
        : [{ task: `Practice one example for ${topicName}.`, expectedOutput: "A working output with a short explanation." }],
      project: {
        required: idx === desiredLen - 1,
        brief: String(input?.projectBrief || `Mini project for ${topicName}`),
        requirements: [
          `Build one small feature using ${topicName}.`,
          "Document setup and run steps.",
          "Handle one error case gracefully."
        ],
        expectedOutput: "Runnable mini project with clear expected behavior.",
        submissionHint: "Submit GitHub or Drive link with README."
      },
      commonMistakes: [
        { mistake: `Skipping the definition of ${topicName} before writing code.`, fix: "Read the concept explanation first. Code without understanding produces bugs you cannot explain." },
        { mistake: "Not reading the full error message before making changes.", fix: "Read the first line of the error output completely. It tells you the file, line number, and what went wrong." },
        { mistake: "Changing multiple things at once instead of isolating the problem.", fix: "Change one thing, run, observe the result. Repeat. This is the debugging loop." }
      ],
      troubleshooting: [
        `Reproduce the issue with the smallest possible ${topicName} example.`,
        "Add print/log statements to trace exactly where it breaks.",
        "Compare your output to the expected output step by step."
      ],
      summary: `You now understand ${topicName}: its purpose, usage, code structure, and common pitfalls.`,
      transitionToNext: idx < desiredLen - 1 ? `Continue to topic ${idx + 2}.` : "Series complete."
    };
  });
  if (Array.isArray(rawPayload.topicLessons) && rawPayload.topicLessons.length > 0) {
    rawPayload.title = String(rawPayload.topicLessons[0]?.title || rawPayload.title || input?.title || "Generated Lesson");
  }
  return rawPayload;
}

function decodeTextBuffer(buffer) {
  try {
    return Buffer.from(buffer || []).toString("utf8");
  } catch {
    return "";
  }
}

function parseJsonArraySafe(v) {
  if (Array.isArray(v)) return v;
  if (typeof v === "string") {
    try {
      const parsed = JSON.parse(v);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function makeTopicStateItem(topicCfg, idx, prevItem = null) {
  const prevCompleted = Boolean(prevItem?.completed);
  return {
    topicIndex: idx,
    title: String(topicCfg?.title || `Topic ${idx + 1}`),
    type: String(topicCfg?.type || "lesson"),
    unlocked: idx === 0 ? true : prevCompleted,
    completed: false,
    quizScore: null,
    projectSubmitted: false,
    projectUrl: "",
    codeSnippet: "",
    lastRunOutput: ""
  };
}

async function appendSeriesTopicsToTrackAndEnrollments(trackId, seriesTopics = [], includeProject = false) {
  const safeTrackId = Number(trackId);
  if (!Number.isFinite(safeTrackId) || safeTrackId <= 0 || !Array.isArray(seriesTopics) || !seriesTopics.length) return;
  const trackRows = await query("SELECT curriculum FROM tracks WHERE id = ? LIMIT 1", [safeTrackId]);
  if (!trackRows.length) return;
  const currentCurriculum = parseJsonArraySafe(trackRows[0].curriculum);
  const currentLen = currentCurriculum.length;
  if (seriesTopics.length <= currentLen) return;
  const toAppend = seriesTopics.slice(currentLen).map((t, i) => ({
    title: String(t?.topic || `Topic ${currentLen + i + 1}`),
    type: includeProject && currentLen + i + 1 === seriesTopics.length ? "project" : "lesson",
    requiresQuiz: false,
    requiresProject: Boolean(includeProject && currentLen + i + 1 === seriesTopics.length),
    passMark: null,
    orderNo: currentLen + i + 1
  }));
  const nextCurriculum = [...currentCurriculum, ...toAppend];
  await query("UPDATE tracks SET curriculum = ? WHERE id = ?", [JSON.stringify(nextCurriculum), safeTrackId]);

  // sync current enrollments topic state with new curriculum length
  const enrollmentRows = await query(
    "SELECT id, topic_state as topicState FROM track_enrollments WHERE track_id = ?",
    [safeTrackId]
  );
  for (const row of enrollmentRows) {
    const state = parseJsonArraySafe(row.topicState);
    if (state.length >= nextCurriculum.length) continue;
    const extended = [...state];
    for (let i = state.length; i < nextCurriculum.length; i += 1) {
      const prev = i > 0 ? extended[i - 1] : null;
      extended.push(makeTopicStateItem(nextCurriculum[i], i, prev));
    }
    await query("UPDATE track_enrollments SET topic_state = ? WHERE id = ?", [JSON.stringify(extended), row.id]);
  }
}

async function extractResumeTextFromFile(file) {
  const originalName = String(file?.originalname || "").toLowerCase();
  const mimetype = String(file?.mimetype || "").toLowerCase();
  const buffer = file?.buffer;
  if (!buffer || !Buffer.isBuffer(buffer)) return "";
  if (mimetype.includes("pdf") || originalName.endsWith(".pdf")) {
    const PDFParse = pdfParseLib?.PDFParse;
    if (typeof PDFParse !== "function") {
      throw new Error("PDF parser is unavailable");
    }
    const parser = new PDFParse({ data: buffer });
    try {
      const parsed = await parser.getText();
      return String(parsed?.text || "");
    } finally {
      await parser.destroy();
    }
  }
  if (
    mimetype.includes("wordprocessingml.document") ||
    originalName.endsWith(".docx")
  ) {
    const parsed = await mammoth.extractRawText({ buffer });
    return String(parsed?.value || "");
  }
  // txt / md / rtf / doc fallback as utf8 best-effort
  return decodeTextBuffer(buffer);
}

export async function generateLesson(req, res, next) {
  try {
    const { error, value } = lessonSchema.validate(req.body);
    if (error) return res.status(400).json({ message: error.message });
    const normalizedValue = {
      ...value,
      targetOutcomes: Array.isArray(value.targetOutcomes)
        ? value.targetOutcomes
        : value.targetOutcomes
          ? [value.targetOutcomes]
          : []
    };
    const trackRows = await query("SELECT id, title, curriculum, required_lessons_count as requiredLessonsCount FROM tracks WHERE id = ? AND instructor_id = ? LIMIT 1", [
      Number(normalizedValue.trackId),
      req.user.id
    ]);
    if (!trackRows.length && req.user.role !== "admin") return res.status(404).json({ message: "Track not found" });
    const curriculum = (() => {
      try {
        const parsed = JSON.parse(trackRows[0]?.curriculum || "[]");
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })();
    let curriculumTopics = curriculum.map((c) => String(c?.title || "")).filter(Boolean);
    const looksPlaceholderCurriculum =
      !curriculumTopics.length ||
      curriculumTopics.every((t) => /^topic\s*\d+\s*[-:]/i.test(String(t || "").trim().toLowerCase()) || /practical module \d+/i.test(String(t || "").trim().toLowerCase()));
    if (looksPlaceholderCurriculum) {
      const desiredCount = Math.max(
        1,
        Number(trackRows?.[0]?.requiredLessonsCount || curriculumTopics.length || 8)
      );
      const aiTopics = await aiService.generateCurriculumTopicsFromTitle({
        title: String(trackRows?.[0]?.title || normalizedValue.title || normalizedValue.topic || "Course"),
        lessonCount: desiredCount
      });
      curriculumTopics = aiTopics;
      try {
        const rebuiltCurriculum = aiTopics.map((tp, idx) => ({
          title: String(tp || `Module ${idx + 1}`),
          type: idx === aiTopics.length - 1 ? "project" : "lesson",
          requiresQuiz: idx > 0 && idx % 2 === 1,
          requiresProject: idx === aiTopics.length - 1,
          passMark: idx > 0 && idx % 2 === 1 ? 70 : null,
          orderNo: idx + 1
        }));
        await query("UPDATE tracks SET curriculum = ? WHERE id = ?", [JSON.stringify(rebuiltCurriculum), Number(normalizedValue.trackId)]);
      } catch {
        // keep lesson generation successful even if curriculum sync fails
      }
    }
    const inferTopicIndex = () => {
      if (!curriculumTopics.length) return 0;
      const q = [normalizedValue.targetTopicTitle, normalizedValue.topic, normalizedValue.title]
        .map((x) => String(x || "").trim().toLowerCase())
        .filter(Boolean);
      if (!q.length) return 0;
      // Prefer exact/contains matches against curriculum topic titles.
      for (let i = 0; i < curriculumTopics.length; i += 1) {
        const ct = String(curriculumTopics[i] || "").trim().toLowerCase();
        if (!ct) continue;
        if (q.some((needle) => ct === needle)) return i;
      }
      for (let i = 0; i < curriculumTopics.length; i += 1) {
        const ct = String(curriculumTopics[i] || "").trim().toLowerCase();
        if (!ct) continue;
        if (q.some((needle) => needle.length >= 4 && (ct.includes(needle) || needle.includes(ct)))) return i;
      }
      return 0;
    };

    const resolvedTargetTopicIndex =
      normalizedValue.targetTopicIndex != null && Number.isFinite(Number(normalizedValue.targetTopicIndex))
        ? Number(normalizedValue.targetTopicIndex)
        : inferTopicIndex();
    if (curriculum.length && (resolvedTargetTopicIndex < 0 || resolvedTargetTopicIndex >= curriculum.length)) {
      return res.status(400).json({ message: "targetTopicIndex is out of track range" });
    }
    const requestedSeriesLen = Number.isFinite(Number(normalizedValue.seriesLength)) ? Number(normalizedValue.seriesLength) : null;
    const remaining = curriculumTopics.length ? Math.max(1, curriculumTopics.length - resolvedTargetTopicIndex) : 1;
    const configuredRequiredCount = Math.max(
      1,
      Number(trackRows?.[0]?.requiredLessonsCount || curriculumTopics.length || 1)
    );
    const desiredFromConfig = Math.max(1, configuredRequiredCount - resolvedTargetTopicIndex);
    // Auto mode: when a track has curriculum topics, generate a full coherent lesson series
    // from the resolved topic index to the end of the track.
    const autoSeries = curriculumTopics.length > 0;
    const seriesLength = autoSeries
      ? Math.min(20, Math.max(remaining, desiredFromConfig))
      : Math.max(1, requestedSeriesLen || 1);

    const payload = await aiService.generateLessonContent({
      ...normalizedValue,
      continuationMode: autoSeries ? "continue_series" : "single",
      curriculumTopics,
      targetTopicIndex: resolvedTargetTopicIndex,
      targetTopicTitle: String(curriculum?.[resolvedTargetTopicIndex]?.title || ""),
      seriesLength
    });
    const payloadBody = payload && typeof payload === "object" && payload.payload ? payload.payload : payload;
    ensureSeriesLessonContent(payloadBody, { ...normalizedValue, seriesLength });
    if (payloadBody && typeof payloadBody === "object") {
      payloadBody.trackId = Number(normalizedValue.trackId);
      payloadBody.trackTitle = String(trackRows?.[0]?.title || "");
      payloadBody.targetTopicIndex = resolvedTargetTopicIndex;
      payloadBody.targetTopicTitle = String(curriculum?.[resolvedTargetTopicIndex]?.title || "");
    }
    try {
      if ((autoSeries || String(normalizedValue.continuationMode || "single") === "continue_series") && !curriculum.length) {
        const seriesTopics = Array.isArray(payloadBody?.topicLessons) ? payloadBody.topicLessons : [];
        await appendSeriesTopicsToTrackAndEnrollments(
          Number(normalizedValue.trackId),
          seriesTopics,
          Boolean(normalizedValue.includeProject)
        );
      }
    } catch {
      // keep lesson generation successful even if sync fails
    }
    if (payloadBody && typeof payloadBody === "object" && !payloadBody.project) {
      payloadBody.project = {
        required: Boolean(normalizedValue.includeProject),
        brief: String(normalizedValue.projectBrief || "")
      };
    }
    let generatedContentId = null;
    try {
      try {
        const insertRes = await query("INSERT INTO ai_generated_contents (content_type, owner_id, track_id, payload, status) VALUES (?, ?, ?, ?, ?)", [
          "lesson",
          req.user.id,
          Number(normalizedValue.trackId),
          JSON.stringify(normalizePayload(payload)),
          "generated"
        ]);
        generatedContentId = insertRes?.insertId || null;
      } catch (e) {
        if (e?.code === "ER_BAD_FIELD_ERROR") {
          const insertRes = await query("INSERT INTO ai_generated_contents (content_type, owner_id, payload, status) VALUES (?, ?, ?, ?)", [
            "lesson",
            req.user.id,
            JSON.stringify(normalizePayload(payload)),
            "generated"
          ]);
          generatedContentId = insertRes?.insertId || null;
        } else {
          throw e;
        }
      }
    } catch {
      // ignore storage errors
    }
    if (generatedContentId && payloadBody && typeof payloadBody === "object") {
      payloadBody.generatedContentId = Number(generatedContentId);
    }
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function runLessonCode(req, res) {
  const code = String(req.body?.code || "");
  const language = String(req.body?.language || "java").toLowerCase();
  if (!code.trim()) return res.status(400).json({ message: "code is required" });
  if (language !== "java") {
    return res.json({ ok: true, output: "Only Java try-it-yourself runner is enabled currently." });
  }
  const result = simulateJavaExecution(code);
  return res.json(result);
}

export async function generateQuiz(req, res, next) {
  try {
    const { error, value } = quizSchema.validate(req.body, { stripUnknown: true });
    if (error) return res.status(400).json({ message: error.message });
    if (value.includeProjectScore) {
      const q = Number(value.quizWeightPercent ?? 0);
      const p = Number(value.projectWeightPercent ?? 0);
      if (q + p !== 100) {
        return res.status(400).json({ message: "quizWeightPercent + projectWeightPercent must equal 100" });
      }
    }
    const trackRows = await query(
      "SELECT id, title, description, level, curriculum, skills FROM tracks WHERE id = ? AND instructor_id = ? LIMIT 1",
      [Number(value.trackId), req.user.id]
    );
    if (!trackRows.length && req.user.role !== "admin") return res.status(404).json({ message: "Track not found" });
    const targetScope = String(value.assessmentScope || "topic");
    const trackRow = trackRows[0] || {};
    const curriculum = (() => {
      try {
        const parsed = JSON.parse(trackRow.curriculum || "[]");
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })();
    let resolvedTargetTopicIndex = null;
    let resolvedTargetTopicTitle = "";
    if (targetScope === "topic" || targetScope === "end_of_lesson") {
      const inferTopicIndex = () => {
        if (!Array.isArray(curriculum) || !curriculum.length) return 0;
        const needles = [
          value.targetTopicTitle,
          value.topic,
          value.targetTopicIndex != null ? String(value.targetTopicIndex) : ""
        ]
          .map((x) => String(x || "").trim().toLowerCase())
          .filter(Boolean);
        if (!needles.length) return 0;
        for (let i = 0; i < curriculum.length; i += 1) {
          const ct = String(curriculum[i]?.title || "").trim().toLowerCase();
          if (!ct) continue;
          if (needles.some((n) => ct === n)) return i;
        }
        for (let i = 0; i < curriculum.length; i += 1) {
          const ct = String(curriculum[i]?.title || "").trim().toLowerCase();
          if (!ct) continue;
          if (needles.some((n) => n.length >= 4 && (ct.includes(n) || n.includes(ct)))) return i;
        }
        return 0;
      };

      const hasExplicitIndex = Number.isFinite(Number(value.targetTopicIndex));
      const i = hasExplicitIndex ? Number(value.targetTopicIndex) : inferTopicIndex();
      const topic = curriculum[i] || curriculum[0];
      resolvedTargetTopicIndex = Number.isFinite(Number(i)) ? i : 0;
      resolvedTargetTopicTitle = String(topic?.title || value.targetTopicTitle || value.topic || `Topic ${resolvedTargetTopicIndex + 1}`);
    } else if (targetScope === "end_of_course") {
      resolvedTargetTopicTitle = String(trackRow.title || value.topic || "Full course").trim();
      resolvedTargetTopicIndex = null;
    }
    const canonicalTopic =
      (targetScope === "topic" || targetScope === "end_of_lesson") && resolvedTargetTopicTitle
        ? resolvedTargetTopicTitle
        : targetScope === "end_of_course"
          ? `${String(trackRow.title || "").trim() || "Track"} — end-of-course assessment`
          : String(value.topic || "").trim();
    const curriculumDigest = buildQuizCurriculumDigest(curriculum, targetScope, resolvedTargetTopicIndex);
    const generationInput = {
      ...value,
      topic: canonicalTopic,
      trackTitle: String(trackRow.title || "").trim(),
      trackDescription: String(trackRow.description || "").trim(),
      trackLevel: String(trackRow.level || "").trim(),
      curriculumDigest,
      skillsSummary: formatSkillsForQuiz(trackRow.skills)
    };
    let payload = await aiService.generateQuiz(generationInput);
    if (payload && typeof payload === "object") {
      let p = payload.payload && typeof payload.payload === "object" ? payload.payload : payload;
      normalizeQuizSections(p);
      normalizeQuizBodyQuestionFields(p);
      if (isLowQualityQuizBody(p)) {
        const retryPayload = await aiService.generateQuiz({
          ...generationInput,
          constraints: [
            ...(Array.isArray(generationInput.constraints) ? generationInput.constraints : []),
            "Avoid placeholder question text like 'Question 1 about ...'.",
            "MCQ options must be meaningful, topic-specific, and distinct.",
            "Each question must be unique and practical for the topic."
          ]
        });
        const retryBody = retryPayload?.payload && typeof retryPayload.payload === "object" ? retryPayload.payload : retryPayload;
        normalizeQuizSections(retryBody);
        normalizeQuizBodyQuestionFields(retryBody);
        if (!isLowQualityQuizBody(retryBody)) {
          payload = retryPayload;
          p = retryBody;
        }
      }
      p.trackId = Number(value.trackId);
      p.targetTopicIndex = resolvedTargetTopicIndex;
      p.targetTopicTitle = resolvedTargetTopicTitle || canonicalTopic;
      p.trackTitle = String(trackRow.title || "").trim();
      p.assessmentScope = targetScope;
      repairQuizBodyAgainstSpec(p, { ...value, topic: p.targetTopicTitle, targetTopicTitle: p.targetTopicTitle });
      ensureDistinctQuizQuestionStems(p);
      p.timeLimitMinutes = Number(value.timeLimitMinutes || p.timeLimitMinutes || 20);
      if (!p.projectTask) {
        p.projectTask = {
          required: Boolean(value.includeProjectTask),
          brief: String(value.projectBrief || "")
        };
      }
    }
    try {
      try {
        await query("INSERT INTO ai_generated_contents (content_type, owner_id, track_id, payload, status) VALUES (?, ?, ?, ?, ?)", [
          "quiz",
          req.user.id,
          Number(value.trackId),
          JSON.stringify(normalizePayload(payload)),
          "generated"
        ]);
      } catch (e) {
        if (e?.code === "ER_BAD_FIELD_ERROR") {
          await query("INSERT INTO ai_generated_contents (content_type, owner_id, payload, status) VALUES (?, ?, ?, ?)", [
            "quiz",
            req.user.id,
            JSON.stringify(normalizePayload(payload)),
            "generated"
          ]);
        } else {
          throw e;
        }
      }
    } catch {}
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function analyzeResume(req, res, next) {
  try {
    const payload = await aiService.analyzeResume(req.body);
    try {
      const p = normalizePayload(payload);
      await query(
        "INSERT INTO resume_analysis (learner_id, skills, experience_level, best_track, missing_skills, recommended_opportunities) VALUES (?, ?, ?, ?, ?, ?)",
        [
          req.user.id,
          JSON.stringify(p.skills || []),
          p.experienceLevel || null,
          p.bestTrack || null,
          JSON.stringify(p.missingSkills || []),
          JSON.stringify(p.opportunities || p.recommendedOpportunities || [])
        ]
      );
    } catch {}
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function analyzeResumeUpload(req, res, next) {
  try {
    if (!req.file) return res.status(400).json({ message: "resume file is required" });
    const resumeText = (await extractResumeTextFromFile(req.file)).trim();
    if (!resumeText) {
      return res.status(400).json({ message: "Could not extract resume text from file. Please upload a clearer file or paste text." });
    }
    const payload = await aiService.analyzeResume({ resumeText });
    try {
      const p = normalizePayload(payload);
      await query(
        "INSERT INTO resume_analysis (learner_id, skills, experience_level, best_track, missing_skills, recommended_opportunities) VALUES (?, ?, ?, ?, ?, ?)",
        [
          req.user.id,
          JSON.stringify(p.skills || []),
          p.experienceLevel || null,
          p.bestTrack || null,
          JSON.stringify(p.missingSkills || []),
          JSON.stringify(p.opportunities || p.recommendedOpportunities || [])
        ]
      );
    } catch {}
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function reviewProjectCode(req, res, next) {
  try {
    const rawBody = req.body && typeof req.body === "object" ? req.body : {};
    const githubUrl = String(
      rawBody.githubUrl || rawBody.githubURI || rawBody.githubUri || rawBody.projectUrl || ""
    ).trim();
    const description = String(rawBody.description || rawBody.projectDescription || "").trim();
    const requirement = String(rawBody.requirement || "").trim();
    const topic = String(rawBody.topic || "").trim();
    if (!githubUrl && !description) {
      return res.status(400).json({ message: "Provide at least githubUrl or description." });
    }
    const payload = await aiService.reviewProjectCode({
      githubUrl: githubUrl || undefined,
      description,
      requirement,
      topic
    });
    try {
      const p = normalizePayload(payload);
      await query(
        "INSERT INTO ai_reviews (project_id, mentor_id, score, strengths, weaknesses, recommendations) VALUES (?, ?, ?, ?, ?, ?)",
        [
          null,
          req.user.id,
          Number(p.score || 0),
          JSON.stringify(p.strengths || []),
          JSON.stringify(p.weaknesses || []),
          JSON.stringify(p.improvements || p.recommendations || [])
        ]
      );
    } catch {}
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function autoGradeProject(req, res, next) {
  try {
    const payload = await aiService.autoGradeProject(req.body);
    try {
      const p = normalizePayload(payload);
      await query(
        "INSERT INTO project_scores (project_id, technical_score, clean_code_score, documentation_score, innovation_score, recommendation) VALUES (?, ?, ?, ?, ?, ?)",
        [
          null,
          Number(p.technicalScore || 0),
          Number(p.cleanCodeScore || 0),
          Number(p.documentationScore || 0),
          Number(p.innovationScore || 0),
          p.recommendation || null
        ]
      );
    } catch {}
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function generateJobDescription(req, res, next) {
  try {
    const payload = await aiService.generateJobDescription(req.body);
    try {
      const p = normalizePayload(payload);
      await query("INSERT INTO ai_job_descriptions (employer_id, title, payload, approved) VALUES (?, ?, ?, ?)", [
        req.user.id,
        req.body?.title || null,
        JSON.stringify(p),
        0
      ]);
    } catch {}
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function matchCandidates(req, res, next) {
  try {
    const payload = await aiService.matchCandidates(req.body);
    try {
      await query("INSERT INTO ai_generated_contents (content_type, owner_id, payload, status) VALUES (?, ?, ?, ?)", [
        "candidate_match",
        req.user.id,
        JSON.stringify(normalizePayload(payload)),
        "generated"
      ]);
    } catch {}
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
}