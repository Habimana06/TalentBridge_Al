import { query } from "../config/db.js";
import * as aiService from "../services/aiService.js";
import {
  normalizeQuizSections,
  normalizeQuizBodyQuestionFields,
  repairQuizBodyAgainstSpec,
  ensureDistinctQuizQuestionStems,
  buildQuizCurriculumDigest,
  formatSkillsForQuiz
} from "./aiController.js";
import { sendEmailSafe } from "../services/emailService.js";
import mammoth from "mammoth";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const pdfParseLib = require("pdf-parse");

/** Avoid 500 if DB has invalid JSON in skills/tags columns. */
function parseJsonArray(value) {
  if (value == null) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function parseJsonObject(value) {
  if (value == null) return null;
  if (typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

function parseJsonMaybe(value, fallback) {
  try {
    if (value == null) return fallback;
    if (typeof value === "string") return JSON.parse(value);
    return value;
  } catch {
    return fallback;
  }
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleQuizPresentation(body, seedStr) {
  if (!body || typeof body !== "object") return body;
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) h = Math.imul(h ^ seedStr.charCodeAt(i), 16777619);
  const rnd = mulberry32(h >>> 0);
  const shuffleInPlace = (arr) => {
    if (!Array.isArray(arr) || arr.length < 2) return;
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rnd() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  };
  if (Array.isArray(body.sections) && body.sections.length) {
    for (const sec of body.sections) {
      const qs = sec.questions;
      if (!Array.isArray(qs)) continue;
      shuffleInPlace(qs);
      for (const q of qs) {
        if (String(q?.type || "").toLowerCase() === "mcq" && Array.isArray(q.options) && q.options.length > 1) {
          const correct = String(q.correctAnswer ?? q.answer ?? "").trim();
          const opts = [...q.options];
          shuffleInPlace(opts);
          q.options = opts;
          if (correct) q.correctAnswer = correct;
        }
      }
    }
    body.questions = body.sections.flatMap((s) => s.questions || []);
  } else if (Array.isArray(body.questions) && body.questions.length) {
    shuffleInPlace(body.questions);
    for (const q of body.questions) {
      if (String(q?.type || "").toLowerCase() === "mcq" && Array.isArray(q.options) && q.options.length > 1) {
        const correct = String(q.correctAnswer ?? q.answer ?? "").trim();
        const opts = [...q.options];
        shuffleInPlace(opts);
        q.options = opts;
        if (correct) q.correctAnswer = correct;
      }
    }
  }
  return body;
}

function inferMcqChoiceCountFromQuiz(rawQuiz) {
  const flat = Array.isArray(rawQuiz?.questions) ? rawQuiz.questions : [];
  const mcq = flat.find((q) => String(q?.type || "").toLowerCase() === "mcq" && Array.isArray(q?.options));
  if (mcq?.options?.length) return Math.min(6, Math.max(2, mcq.options.length));
  const secs = Array.isArray(rawQuiz?.sections) ? rawQuiz.sections : [];
  for (const s of secs) {
    const qs = Array.isArray(s?.questions) ? s.questions : [];
    const m = qs.find((q) => String(q?.type || "").toLowerCase() === "mcq" && Array.isArray(q?.options));
    if (m?.options?.length) return Math.min(6, Math.max(2, m.options.length));
  }
  return 4;
}

function buildQuestionCountByTypeFromStoredQuiz(rawQuiz) {
  const out = { mcq: 0, open: 0, coding: 0 };
  if (Array.isArray(rawQuiz?.sections) && rawQuiz.sections.length) {
    for (const s of rawQuiz.sections) {
      const t = String(s?.type || "mcq").toLowerCase();
      const n = Array.isArray(s?.questions) ? s.questions.length : 0;
      if (t === "open") out.open += n;
      else if (t === "coding") out.coding += n;
      else out.mcq += n;
    }
    return out;
  }
  const qs = Array.isArray(rawQuiz?.questions) ? rawQuiz.questions : [];
  for (const q of qs) {
    const t = String(q?.type || "mcq").toLowerCase();
    if (t === "open") out.open += 1;
    else if (t === "coding") out.coding += 1;
    else out.mcq += 1;
  }
  return out;
}

function buildQuestionTypesFromStoredQuiz(rawQuiz) {
  const counts = buildQuestionCountByTypeFromStoredQuiz(rawQuiz);
  const types = [];
  if (counts.mcq > 0) types.push("mcq");
  if (counts.open > 0) types.push("open");
  if (counts.coding > 0) types.push("coding");
  return types.length ? types : ["mcq"];
}

async function buildRetakeVariantQuizBody(rawQuiz, trackRow, learnerId, quizContentId) {
  const curriculum = (() => {
    try {
      const p = JSON.parse(trackRow.curriculum || "[]");
      return Array.isArray(p) ? p : [];
    } catch {
      return [];
    }
  })();
  const scope = String(rawQuiz.assessmentScope || "topic");
  const targetIdx = rawQuiz.targetTopicIndex != null && Number.isFinite(Number(rawQuiz.targetTopicIndex)) ? Number(rawQuiz.targetTopicIndex) : 0;
  const digest = buildQuizCurriculumDigest(curriculum, scope, scope === "end_of_course" ? 0 : targetIdx);
  const countByType = buildQuestionCountByTypeFromStoredQuiz(rawQuiz);
  const types = buildQuestionTypesFromStoredQuiz(rawQuiz);
  const totalQ = Object.values(countByType).reduce((a, b) => a + (Number(b) || 0), 0);
  const scoring = parseJsonObject(rawQuiz.scoring) || {};
  const topic =
    String(rawQuiz.topic || rawQuiz.targetTopicTitle || trackRow.title || "Assessment").trim() ||
    String(trackRow.title || "Assessment").trim();
  const genInput = {
    topic,
    difficulty: String(rawQuiz.difficulty || "intermediate"),
    questionCount: Math.max(1, totalQ || 10),
    timeLimitMinutes: Number(rawQuiz.timeLimitMinutes || 20),
    assessmentScope: scope,
    questionTypes: types,
    questionCountByType: countByType,
    passMark: Number(scoring.passMark ?? rawQuiz.passMark ?? 70),
    includeProjectScore: Boolean(scoring.projectWeightPercent > 0),
    projectMaxScore: Number(scoring.projectMax || 100),
    projectWeightPercent: Number(scoring.projectWeightPercent || 0),
    quizWeightPercent: Number(scoring.quizWeightPercent ?? 100),
    mcqMarks: Number(scoring.markPerType?.mcq ?? 5),
    openMarks: Number(scoring.markPerType?.open ?? 10),
    codingMarks: Number(scoring.markPerType?.coding ?? 20),
    codingPassThresholdPercent: Number(scoring.codingPassThresholdPercent || 60),
    mcqChoiceCount: inferMcqChoiceCountFromQuiz(rawQuiz),
    includeProjectTask: Boolean(rawQuiz.projectTask?.required),
    projectBrief: String(rawQuiz.projectTask?.brief || ""),
    constraints: [
      "This is a RETAKE variant: generate a fresh item bank — do not reuse stems or code snippets from typical canned templates.",
      "Preserve total marks budget implied by marks per question and counts."
    ],
    trackTitle: String(trackRow.title || "").trim(),
    trackDescription: String(trackRow.description || "").trim(),
    trackLevel: String(trackRow.level || "").trim(),
    curriculumDigest: digest,
    skillsSummary: formatSkillsForQuiz(trackRow.skills),
    codingLanguage: String(rawQuiz.codingLanguage || "auto")
  };
  const envelope = await aiService.generateQuiz(genInput);
  const raw = envelope?.payload && typeof envelope.payload === "object" ? envelope.payload : envelope;
  const p = parseJsonObject(raw) || {};
  normalizeQuizSections(p);
  normalizeQuizBodyQuestionFields(p);
  const repairGen = {
    topic: String(rawQuiz.targetTopicTitle || rawQuiz.topic || topic),
    targetTopicTitle: String(rawQuiz.targetTopicTitle || rawQuiz.topic || topic),
    difficulty: genInput.difficulty,
    questionTypes: types,
    questionCountByType: countByType,
    questionCount: genInput.questionCount,
    passMark: genInput.passMark,
    mcqMarks: genInput.mcqMarks,
    openMarks: genInput.openMarks,
    codingMarks: genInput.codingMarks,
    mcqChoiceCount: genInput.mcqChoiceCount,
    codingPassThresholdPercent: genInput.codingPassThresholdPercent,
    codingLanguage: genInput.codingLanguage
  };
  repairQuizBodyAgainstSpec(p, repairGen);
  ensureDistinctQuizQuestionStems(p);
  shuffleQuizPresentation(p, `retake:${learnerId}:${quizContentId}:${Date.now()}`);
  p.trackId = Number(rawQuiz.trackId || trackRow.id);
  p.targetTopicIndex = rawQuiz.targetTopicIndex;
  p.targetTopicTitle = String(rawQuiz.targetTopicTitle || "");
  p.assessmentScope = scope;
  p.timeLimitMinutes = genInput.timeLimitMinutes;
  if (!p.projectTask && rawQuiz.projectTask) p.projectTask = rawQuiz.projectTask;
  return p;
}

function mergeQuizWithVariant(baseQuiz, variant) {
  if (!variant || typeof variant !== "object") return baseQuiz;
  if (!Array.isArray(variant.sections) && !Array.isArray(variant.questions)) return baseQuiz;
  const merged = { ...baseQuiz };
  if (Array.isArray(variant.sections)) merged.sections = variant.sections;
  if (Array.isArray(variant.questions)) merged.questions = variant.questions;
  if (variant.scoring && typeof variant.scoring === "object") merged.scoring = variant.scoring;
  if (variant.codingLanguage) merged.codingLanguage = variant.codingLanguage;
  return merged;
}

/** Parse JSON strings; pass objects through (same as meController). Used for AI envelopes. */
function normalizeJson(v) {
  if (v == null) return null;
  if (typeof v === "string") {
    try {
      return JSON.parse(v);
    } catch {
      return v;
    }
  }
  return v;
}

function buildTrackCoverImageUrl(trackId, title, category = "General") {
  const safeTitle = encodeURIComponent(String(title || "Software Engineering course"));
  const safeCategory = encodeURIComponent(String(category || "General"));
  const seedBase = `${String(title || "")}:${String(category || "")}:${Number.isFinite(Number(trackId)) ? Number(trackId) : ""}`;
  let seed = 1;
  for (let i = 0; i < seedBase.length; i += 1) seed = (seed * 31 + seedBase.charCodeAt(i)) >>> 0;
  seed = Math.max(1, seed);
  const categoryStyleCue = (() => {
    const c = String(category || "").toLowerCase();
    if (/(backend|api|server|java|spring)/.test(c)) return "java backend engineering scene, laptop with readable code editor, software architecture diagram";
    if (/(frontend|ui|ux|design|web)/.test(c)) return "modern UI design workspace, product interface mockups, frontend development scene";
    if (/(data|analytics|sql|bi)/.test(c)) return "data analytics dashboard, charts, SQL and business intelligence visuals";
    if (/(devops|cloud|linux|infra|kubernetes|docker)/.test(c)) return "cloud infrastructure and linux terminal scene, devops pipelines, container orchestration";
    if (/(mobile|android|ios)/.test(c)) return "mobile app development scene, smartphone UI screens, polished studio lighting";
    return "professional software learning scene with relevant tools and realistic educational setting";
  })();
  const prompt = encodeURIComponent(
    `Ultra detailed cinematic course cover for "${decodeURIComponent(safeTitle)}" in "${decodeURIComponent(safeCategory)}". Show a real subject-specific learning scene: ${categoryStyleCue}. Rich colors, dramatic but clean lighting, high contrast, depth, professional hero banner composition, no plain gradient background, no abstract-only background, no watermark, no logo, no text artifacts.`
  );
  return `https://image.pollinations.ai/prompt/${prompt}?width=960&height=540&seed=${seed}&model=flux&enhance=true&nologo=true&format=webp&quality=75`;
}

function decodeTextBuffer(buffer) {
  try {
    return Buffer.from(buffer || []).toString("utf8");
  } catch {
    return "";
  }
}

async function extractUploadText(file) {
  if (!file?.buffer) return "";
  const originalName = String(file.originalname || "").toLowerCase();
  const mimetype = String(file.mimetype || "").toLowerCase();
  if (mimetype.includes("pdf") || originalName.endsWith(".pdf")) {
    const PDFParse = pdfParseLib?.PDFParse;
    if (typeof PDFParse !== "function") return "";
    const parser = new PDFParse({ data: file.buffer });
    try {
      const parsed = await parser.getText();
      return String(parsed?.text || "");
    } finally {
      await parser.destroy();
    }
  }
  if (mimetype.includes("wordprocessingml.document") || originalName.endsWith(".docx")) {
    const parsed = await mammoth.extractRawText({ buffer: file.buffer });
    return String(parsed?.value || "");
  }
  return decodeTextBuffer(file.buffer);
}

function buildApplicationFormFromOpportunity({ title = "", description = "", tags = [] }) {
  const cleanTags = Array.isArray(tags) ? tags.filter(Boolean).slice(0, 6) : [];
  const normalizedTitle = String(title || "").trim().toLowerCase();
  const normalizedDesc = String(description || "").toLowerCase();
  const codingRole =
    /developer|engineer|software|frontend|backend|full[- ]?stack|data|java|react|node|python/.test(normalizedTitle) ||
    /code|program|api|framework|database/.test(normalizedDesc);

  const fields = [
    {
      key: "fullName",
      label: "Full name",
      type: "text",
      required: true,
      placeholder: "Enter your full name"
    },
    {
      key: "dateOfBirth",
      label: "Date of birth",
      type: "date",
      required: true
    },
    {
      key: "salaryExpectation",
      label: "Salary expectation",
      type: "number",
      required: true,
      min: 0,
      placeholder: "Expected monthly or annual salary amount"
    },
    {
      key: "motivation",
      label: "Why do you want this role?",
      type: "textarea",
      required: true,
      placeholder: "Share your motivation and fit for this role."
    },
    {
      key: "experienceSummary",
      label: "Relevant experience summary",
      type: "textarea",
      required: true,
      placeholder: "Highlight projects, internships, or work experience."
    },
    {
      key: "skillConfidence",
      label: "Confidence level (1-10)",
      type: "number",
      required: true,
      min: 1,
      max: 10
    }
  ];

  if (cleanTags.length) {
    fields.push({
      key: "coreSkills",
      label: `How do you match these skills: ${cleanTags.join(", ")}?`,
      type: "textarea",
      required: true,
      placeholder: "Describe your experience with each required skill."
    });
  }

  if (codingRole) {
    fields.push({
      key: "portfolioUrl",
      label: "Portfolio / GitHub URL",
      type: "url",
      required: false,
      placeholder: "https://github.com/yourname"
    });
    fields.push({
      key: "codingChallenge",
      label: "Describe a technical challenge you solved recently",
      type: "textarea",
      required: true,
      placeholder: "Explain the problem, your approach, and the result."
    });
  }

  return fields;
}

/** Questions may live under `questions`, `items`, or `problems` depending on the model. */
function sectionQuestionsList(section) {
  if (!section || typeof section !== "object") return [];
  if (Array.isArray(section.questions) && section.questions.length) return section.questions;
  if (Array.isArray(section.items) && section.items.length) return section.items;
  if (Array.isArray(section.problems) && section.problems.length) return section.problems;
  return Array.isArray(section.questions) ? section.questions : [];
}

function coerceQuizStemString(v) {
  if (v == null) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v).trim();
  if (typeof v === "object") {
    const nested = v.text ?? v.markdown ?? v.content ?? v.value ?? v.stem ?? v.question ?? v.title ?? v.description;
    if (nested != null && nested !== v) return coerceQuizStemString(nested);
  }
  return String(v ?? "").trim();
}

/**
 * LLMs often return stem/prompt/choices instead of question/options.
 * Learner UI expects `question` (string) and `options` (string[]) plus `type`.
 */
function normalizeQuizQuestionShape(q) {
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
    const t = coerceQuizStemString(c);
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

  if (!question) {
    if (options.length) {
      question = "Read each option carefully and select the one that best fits the topic.";
    } else {
      question = "Question text was not returned correctly — tell your instructor to re-generate this quiz.";
    }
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

  return { ...q, question, options, type };
}

function normalizeQuizQuestions(payload) {
  const sections = Array.isArray(payload?.sections) ? payload.sections : [];
  if (sections.length) {
    return sections.flatMap((s) => sectionQuestionsList(s).map(normalizeQuizQuestionShape));
  }
  const qs = Array.isArray(payload?.questions) ? payload.questions : [];
  return qs.map(normalizeQuizQuestionShape);
}

function detectCodingLanguageFromTopicString(name) {
  const n = String(name || "").toLowerCase();
  if (n.includes("java") && !n.includes("javascript") && !n.includes("typescript")) return "java";
  if (n.includes("python") || n.includes("django") || n.includes("flask")) return "python";
  if (n.includes("typescript") || /\bts\b/.test(n)) return "typescript";
  if (n.includes("javascript") || n.includes("node") || n.includes("react")) return "javascript";
  return null;
}

function resolveCodingRuntimeLanguage(quiz, question, requested) {
  const req = String(requested || "").trim().toLowerCase();
  if (["java", "python", "javascript", "typescript"].includes(req)) return req;
  const qLang = String(question?.language || question?.runtime || "").trim().toLowerCase();
  if (qLang === "js") return "javascript";
  if (qLang === "ts") return "typescript";
  if (["java", "python", "javascript", "typescript"].includes(qLang)) return qLang;
  const quizLang = String(quiz?.codingLanguage || "").trim().toLowerCase();
  if (quizLang === "js") return "javascript";
  if (quizLang === "ts") return "typescript";
  if (["java", "python", "javascript", "typescript"].includes(quizLang)) return quizLang;
  const starter = String(question?.starterCode || "");
  if (/\bdef\s+\w+\s*\(/m.test(starter)) return "python";
  if (/\b(public\s+)?class\s+\w+/i.test(starter) && /public\s+static\s+void\s+main/i.test(starter)) return "java";
  if (/\bfunction\b/.test(starter) || /=>\s*{/.test(starter)) return "javascript";
  const topic = String(quiz?.topic || quiz?.targetTopicTitle || "");
  return detectCodingLanguageFromTopicString(topic) || "java";
}

function pythonReturnMatchesTestCase(code, testLine) {
  if (!/\bdef\s+\w+/i.test(code)) return false;
  const line = String(testLine);
  let wantStr = "";
  let inputBody = "";
  const arrow = line.split(/\s*->\s*expected:\s*/i);
  if (arrow.length >= 2) {
    inputBody = arrow[0].replace(/^input:\s*/i, "").trim();
    wantStr = arrow[1].trim();
  } else {
    const exm = line.match(/expected:\s*([^\n]+)/i);
    const im = line.match(/input:\s*(.+?)(?:\s+expected:|\s*$)/i);
    if (!exm) return false;
    wantStr = String(exm[1]).trim();
    inputBody = im ? String(im[1]).trim() : "";
  }
  const want = Number(wantStr);
  if (!Number.isFinite(want) || !inputBody) return false;
  const pairs = {};
  inputBody
    .split(/[,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((part) => {
      const p = part.match(/^(\w+)\s*=\s*(-?\d+(?:\.\d+)?)$/);
      if (p) pairs[p[1]] = Number(p[2]);
    });
  if (!Object.keys(pairs).length) return false;
  const rm = code.match(/return\s+(.+?)(?:\s*#|\s*$)/m);
  if (!rm) return false;
  let expr = rm[1].trim().replace(/;+\s*$/, "");
  const keys = Object.keys(pairs).sort((a, b) => b.length - a.length);
  for (const k of keys) {
    expr = expr.replace(new RegExp(`\\b${k}\\b`, "g"), String(pairs[k]));
  }
  const compact = expr.replace(/\s/g, "");
  if (!/^[-+*/().\d]+$/.test(compact)) return false;
  try {
    const v = Function(`"use strict"; return (${expr});`)();
    return Number.isFinite(v) && Math.abs(v - want) < 1e-6;
  } catch {
    return false;
  }
}

function evaluateCodingStatic(code, tests, lang) {
  const safeTests = Array.isArray(tests) ? tests : [];
  const total = Math.max(1, safeTests.length);
  let passed = 0;
  for (const tc of safeTests) {
    const line = String(tc);
    const m = line.match(/expected:\s*([^\n]+)/i);
    if (!m || !String(m[1]).trim()) {
      passed += 1;
      continue;
    }
    const exp = String(m[1]).trim();
    const low = code.toLowerCase();
    if (low.includes(exp.toLowerCase())) {
      passed += 1;
      continue;
    }
    if (lang !== "java" && /^-?\d+(\.\d+)?$/.test(exp)) {
      const re = new RegExp(`\\b${exp.replace(/\./g, "\\.")}\\b`);
      if (re.test(low)) {
        passed += 1;
        continue;
      }
    }
    if (lang === "python" && pythonReturnMatchesTestCase(code, line)) {
      passed += 1;
    }
  }
  const structural =
    lang === "java"
      ? /class\s+\w+/i.test(code) && /public\s+static\s+void\s+main/i.test(code)
      : lang === "python"
        ? /\bdef\s+\w+/i.test(code)
        : lang === "javascript" || lang === "typescript"
          ? /\bfunction\s*\(|function\s+\w+|\(.*\)\s*=>/.test(code)
          : /class\s+\w+/i.test(code) && /public\s+static\s+void\s+main/i.test(code);
  return { passed, total, structural };
}

function sanitizeQuizForLearner(rawQuiz) {
  const quiz = parseJsonMaybe(rawQuiz, {}) || {};
  const stripQuestion = (q) => {
    const normalized = normalizeQuizQuestionShape(q);
    const next = { ...normalized };
    delete next.correctAnswer;
    delete next.expectedAnswer;
    delete next.sampleAnswer;
    delete next.answer;
    delete next.solution;
    return next;
  };

  if (Array.isArray(quiz.sections) && quiz.sections.length) {
    const sectionsOut = quiz.sections.map((s) => ({
      ...s,
      questions: sectionQuestionsList(s).map(stripQuestion)
    }));
    const totalMapped = sectionsOut.reduce((n, s) => n + (Array.isArray(s.questions) ? s.questions.length : 0), 0);
    if (totalMapped === 0 && Array.isArray(quiz.questions) && quiz.questions.length) {
      return {
        ...quiz,
        sections: [{ sectionId: 1, title: "Quiz", questions: quiz.questions.map(stripQuestion) }]
      };
    }
    return { ...quiz, sections: sectionsOut };
  }

  if (Array.isArray(quiz.questions)) {
    return { ...quiz, questions: quiz.questions.map(stripQuestion) };
  }

  return quiz;
}

function toPositiveInt(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

function makePagination(page, limit, totalItems) {
  const totalPages = Math.max(1, Math.ceil(totalItems / limit));
  const safePage = Math.min(page, totalPages);
  return {
    page: safePage,
    limit,
    totalItems,
    totalPages,
    hasNext: safePage < totalPages,
    hasPrev: safePage > 1
  };
}

function computeCandidateMatchScore(opportunityTags, candidateProfile, coverLetter) {
  const tags = (opportunityTags || []).map((x) => String(x).toLowerCase());
  const profileText = JSON.stringify(candidateProfile || {}).toLowerCase();
  const cover = String(coverLetter || "").toLowerCase();
  if (!tags.length) return 50;
  let matched = 0;
  for (const t of tags) {
    if (t && (profileText.includes(t) || cover.includes(t))) matched += 1;
  }
  return Math.round((matched / tags.length) * 100);
}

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
  const outputs = [];
  const regex = /System\.out\.println\(([^)]+)\)/g;
  let match;
  while ((match = regex.exec(code)) !== null) {
    const raw = String(match[1] || "").trim();
    outputs.push(raw.replace(/^["'`]|["'`]$/g, ""));
  }
  return {
    ok: true,
    output: ["[compile] success", "[run] output", ...(outputs.length ? outputs : ["(no println output)"])].join("\n")
  };
}

function normalizeCurriculum(raw, skills = []) {
  const input = Array.isArray(raw) ? raw : [];
  const mapped = input
    .map((t, idx) => ({
      title: String(t?.title || "").trim(),
      type: String(t?.type || "lesson").toLowerCase(),
      requiresQuiz: Boolean(t?.requiresQuiz),
      requiresProject: Boolean(t?.requiresProject),
      passMark: Number.isFinite(Number(t?.passMark)) ? Number(t.passMark) : null,
      orderNo: idx + 1
    }))
    .filter((t) => t.title);
  if (mapped.length) return mapped;
  const fallbackSkills = (skills || []).slice(0, 5);
  if (!fallbackSkills.length) {
    return [
      { title: "Introduction", type: "lesson", requiresQuiz: false, requiresProject: false, passMark: null, orderNo: 1 },
      { title: "Core Concepts", type: "lesson", requiresQuiz: false, requiresProject: false, passMark: null, orderNo: 2 },
      { title: "Hands-on Practice", type: "project", requiresQuiz: false, requiresProject: true, passMark: null, orderNo: 3 }
    ];
  }
  return fallbackSkills.map((s, idx) => ({
    title: String(s || `Module ${idx + 1}`),
    type: idx === fallbackSkills.length - 1 ? "project" : "lesson",
    requiresQuiz: idx > 0 && idx % 2 === 1,
    requiresProject: idx === fallbackSkills.length - 1,
    passMark: idx > 0 && idx % 2 === 1 ? 70 : null,
    orderNo: idx + 1
  }));
}

function hasPlaceholderCurriculumTitles(curriculum = []) {
  if (!Array.isArray(curriculum) || !curriculum.length) return true;
  return curriculum.every((it) => {
    const t = String(it?.title || "").trim().toLowerCase();
    if (!t) return true;
    return /^topic\s*\d+\s*[-:]/i.test(t) || /(fundamentals|practice quiz|final project submission)/i.test(t);
  });
}

async function ensureCurriculumFromTitleAI({
  curriculum = [],
  title = "",
  requiredCount = null
} = {}) {
  const normalized = Array.isArray(curriculum) ? curriculum : [];
  const count = Number.isFinite(Number(requiredCount)) && Number(requiredCount) > 0
    ? Math.max(1, Number(requiredCount))
    : Math.max(1, normalized.length || 8);
  const shouldGenerate = !normalized.length || hasPlaceholderCurriculumTitles(normalized) || normalized.length < count;
  if (!shouldGenerate) return normalized;
  const topics = await aiService.generateCurriculumTopicsFromTitle({ title, lessonCount: count });
  return topics.map((tp, idx) => ({
    title: String(tp || `Module ${idx + 1}`),
    type: idx === count - 1 ? "project" : "lesson",
    requiresQuiz: idx > 0 && idx % 2 === 1,
    requiresProject: idx === count - 1,
    passMark: idx > 0 && idx % 2 === 1 ? 70 : null,
    orderNo: idx + 1
  }));
}

function inferTrackMetaByTitle(title = "") {
  const t = String(title || "").toLowerCase();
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
}

async function inferTrackMetaByTitleAI(title = "") {
  const fallback = inferTrackMetaByTitle(title);
  try {
    const aiMeta = await aiService.generateTrackMetadataFromTitle({ title });
    const category = String(aiMeta?.category || "").trim() || fallback.category;
    const skills = Array.isArray(aiMeta?.skills)
      ? aiMeta.skills.map((x) => String(x || "").trim()).filter(Boolean)
      : [];
    return {
      category,
      skills: skills.length ? skills : fallback.skills
    };
  } catch {
    return fallback;
  }
}

function normalizeTrackMetaForResponse(trackLike = {}) {
  const title = String(trackLike.title || "").trim();
  const inferred = inferTrackMetaByTitle(title);
  const currentCategory = String(trackLike.category || "").trim();
  const currentSkills = Array.isArray(trackLike.skills)
    ? trackLike.skills.map((x) => String(x || "").trim()).filter(Boolean)
    : [];
  const titleLower = title.toLowerCase();
  const isLinuxTrack = /(linux|bash|shell|terminal|devops|docker|kubernetes|cloud|aws)/.test(titleLower);
  const isPythonTrack = /(python|django|flask|fastapi|pandas|numpy|ml|machine learning|data science)/.test(titleLower);
  const isSpecificTrack = isLinuxTrack || isPythonTrack || /(java|spring|oop|jvm|react|frontend|ui|ux|javascript|typescript|web|node|backend|api|express|sql|database|data|analytics|bi)/.test(titleLower);
  const looksLegacyReactSet =
    currentSkills.length > 0 &&
    currentSkills.some((s) => /^react$/i.test(s)) &&
    currentSkills.some((s) => /^apis?$/i.test(s));
  const looksGenericSkillsOnly =
    currentSkills.length > 0 &&
    currentSkills.every((s) => /(problem solving|fundamentals|general|basic)/i.test(s));
  const needsCategoryFix =
    !currentCategory ||
    currentCategory.toLowerCase() === "general" ||
    (isLinuxTrack && /(frontend|web|ui)/i.test(currentCategory)) ||
    (isPythonTrack && /(frontend|web|ui|general)/i.test(currentCategory));
  const needsSkillsFix =
    !currentSkills.length ||
    looksLegacyReactSet ||
    (isLinuxTrack && currentSkills.some((s) => /(react|javascript|ui component|state management)/i.test(s))) ||
    (isPythonTrack && currentSkills.some((s) => /(react|javascript|ui component|state management)/i.test(s))) ||
    (isSpecificTrack && looksGenericSkillsOnly);
  return {
    ...trackLike,
    category: needsCategoryFix ? inferred.category : currentCategory,
    skills: needsSkillsFix ? inferred.skills : currentSkills
  };
}

function expandCurriculumToRequiredCount(curriculum, requiredCount, trackTitle = "") {
  const list = Array.isArray(curriculum) ? [...curriculum] : [];
  const count = Number(requiredCount);
  if (!Number.isFinite(count) || count <= 0 || list.length >= count) return list;
  const safeTrackTitle = String(trackTitle || "Course").trim() || "Course";
  for (let i = list.length; i < count; i += 1) {
    list.push({
      title: `${safeTrackTitle} Practical Module ${i + 1}`,
      type: i === count - 1 ? "project" : "lesson",
      requiresQuiz: i > 0 && i % 2 === 1,
      requiresProject: i === count - 1,
      passMark: i > 0 && i % 2 === 1 ? 70 : null,
      orderNo: i + 1
    });
  }
  return list;
}

function initTopicState(curriculum) {
  return (curriculum || []).map((t, idx) => ({
    topicIndex: idx,
    title: t.title,
    type: t.type || "lesson",
    unlocked: idx === 0,
    completed: false,
    quizScore: null,
    projectSubmitted: false,
    projectUrl: "",
    codeSnippet: "",
    lastRunOutput: ""
  }));
}

export async function listTracks(req, res, next) {
  const page = toPositiveInt(req.query.page, 1);
  const limit = Math.min(toPositiveInt(req.query.limit, 6), 24);
  const q = (req.query.q || "").trim();
  const category = (req.query.category || "").trim().toLowerCase();
  const level = (req.query.level || "").trim().toLowerCase();

  try {
    const where = [];
    const params = [];
    if (q) {
      where.push("(title LIKE ? OR description LIKE ?)");
      params.push(`%${q}%`, `%${q}%`);
    }
    if (category) {
      where.push("LOWER(category) = ?");
      params.push(category);
    }
    if (level) {
      where.push("LOWER(level) = ?");
      params.push(level);
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const countRows = await query(`SELECT COUNT(*) as c FROM tracks ${whereSql}`, params);
    const totalItems = Number(countRows?.[0]?.c || 0);
    const pagination = makePagination(page, limit, totalItems);
    const offset = (pagination.page - 1) * limit;

    let items;
    try {
      items = await query(
        `SELECT id, title, description, cover_image_url as coverImageUrl, level, duration_weeks as durationWeeks, category, skills, curriculum, pass_mark as passMark, certificate_required as certificateRequired, required_lessons_count as requiredLessonsCount
         FROM tracks ${whereSql}
         ORDER BY id DESC
         LIMIT ${limit} OFFSET ${offset}`,
        params
      );
    } catch (err) {
      // Compatibility fallback for older tracks schemas without level/duration/category/skills.
      if (err?.code === "ER_BAD_FIELD_ERROR") {
        items = await query(
          `SELECT id, title, description
           FROM tracks ${whereSql}
           ORDER BY id DESC
           LIMIT ${limit} OFFSET ${offset}`,
          params
        );
      } else {
        throw err;
      }
    }

    const normalized = items.map((t) => {
      const base = {
        ...t,
      coverImageUrl: String(t.coverImageUrl || ""),
      level: t.level ?? "beginner",
      durationWeeks: t.durationWeeks ?? 8,
      category: t.category ?? "General",
      skills: parseJsonArray(t.skills),
      curriculum: parseJsonArray(t.curriculum),
      passMark: Number(t.passMark || 70),
      certificateRequired: Number(t.certificateRequired ?? 1) === 1,
      requiredLessonsCount: Number(t.requiredLessonsCount || 0)
      };
      return normalizeTrackMetaForResponse(base);
    });

    return res.json({ items: normalized, pagination, filters: { q, category, level } });
  } catch (err) {
    return next(err);
  }
}

export async function listOpportunities(req, res, next) {
  const page = toPositiveInt(req.query.page, 1);
  const limit = Math.min(toPositiveInt(req.query.limit, 6), 24);
  const q = (req.query.q || "").trim();
  const type = (req.query.type || "").trim().toLowerCase();
  const location = (req.query.location || "").trim().toLowerCase();
  const role = req.user?.role || "";

  try {
    const where = [];
    const params = [];
    if (q) {
      where.push("(title LIKE ? OR company LIKE ? OR location LIKE ?)");
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (type) {
      where.push("LOWER(type) = ?");
      params.push(type);
    }
    if (location) {
      where.push("LOWER(location) = ?");
      params.push(location);
    }
    if (role !== "admin" && role !== "employer") {
      where.push("status = 'approved'");
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const countRows = await query(`SELECT COUNT(*) as c FROM opportunities ${whereSql}`, params);
    const totalItems = Number(countRows?.[0]?.c || 0);
    const pagination = makePagination(page, limit, totalItems);
    const offset = (pagination.page - 1) * limit;

    let items;
    try {
      items = await query(
        `SELECT id, title, company, company_intro as companyIntro, location, type, description, post_mode as postMode, status, tags, application_form as applicationForm
         FROM opportunities ${whereSql}
         ORDER BY id DESC
         LIMIT ${limit} OFFSET ${offset}`,
        params
      );
    } catch (err) {
      if (err?.code === "ER_BAD_FIELD_ERROR") {
        items = await query(
          `SELECT id, title, company, location, type, tags
           FROM opportunities ${whereSql}
           ORDER BY id DESC
           LIMIT ${limit} OFFSET ${offset}`,
          params
        );
      } else {
        throw err;
      }
    }

    const normalized = items.map((o) => ({
      ...o,
      tags: parseJsonArray(o.tags),
      applicationForm: parseJsonArray(o.applicationForm),
      companyIntro: String(o.companyIntro || "")
    }));

    if (role === "learner" && normalized.length) {
      const ids = normalized.map((x) => Number(x.id)).filter((n) => Number.isFinite(n));
      if (ids.length) {
        const placeholders = ids.map(() => "?").join(", ");
        const appRows = await query(
          `SELECT opportunity_id as opportunityId, status
           FROM opportunity_applications
           WHERE applicant_id = ? AND opportunity_id IN (${placeholders})`,
          [req.user.id, ...ids]
        );
        const appMap = new Map(appRows.map((r) => [Number(r.opportunityId), String(r.status || "applied")]));
        normalized.forEach((row) => {
          row.myApplicationStatus = appMap.get(Number(row.id)) || null;
        });
      }
    }

    return res.json({ items: normalized, pagination, filters: { q, type, location } });
  } catch (err) {
    return next(err);
  }
}

export async function listMyOpportunityApplications(req, res, next) {
  try {
    const rows = await query(
      `SELECT oa.id as applicationId, oa.opportunity_id as opportunityId, oa.status, oa.employer_reply as employerReply, oa.created_at as createdAt,
              o.title, o.company, o.location, o.type
       FROM opportunity_applications oa
       JOIN opportunities o ON o.id = oa.opportunity_id
       WHERE oa.applicant_id = ?
       ORDER BY oa.created_at DESC`,
      [req.user.id]
    );
    return res.json({
      items: rows.map((r) => ({
        ...r,
        status: String(r.status || "applied")
      }))
    });
  } catch (e) {
    if (e?.code === "ER_NO_SUCH_TABLE") return res.json({ items: [] });
    return next(e);
  }
}

export async function createTrack(req, res, next) {
  const { title, description = "", coverImageUrl = "", level = "beginner", durationWeeks = 8, category = "General", skills = [], curriculum = [], passMark = 70, certificateRequired = true, requiredLessonsCount = null } = req.body || {};
  if (!title || String(title).trim().length < 3) return res.status(400).json({ message: "Title is required" });
  try {
    const inferred = await inferTrackMetaByTitleAI(title);
    const incomingSkills = Array.isArray(skills) ? skills.map((x) => String(x || "").trim()).filter(Boolean) : [];
    const looksDefaultReactSkills =
      incomingSkills.length === 2 &&
      incomingSkills.some((s) => /^react$/i.test(s)) &&
      incomingSkills.some((s) => /^apis?$/i.test(s));
    const safeSkills = incomingSkills.length && !looksDefaultReactSkills ? incomingSkills : inferred.skills;
    const normalizedCategory = String(category || "").trim();
    const safeCategory = normalizedCategory && normalizedCategory.toLowerCase() !== "general"
      ? normalizedCategory
      : inferred.category;
    const requestedLessons = Number.isFinite(Number(requiredLessonsCount)) && Number(requiredLessonsCount) > 0
      ? Math.max(1, Number(requiredLessonsCount))
      : null;
    const baseCurriculum = normalizeCurriculum(curriculum, safeSkills);
    const aiCurriculum = await ensureCurriculumFromTitleAI({
      curriculum: baseCurriculum,
      title,
      requiredCount: requestedLessons
    });
    const safeCurriculum = expandCurriculumToRequiredCount(aiCurriculum, requestedLessons, title);
    const result = await query(
      "INSERT INTO tracks (title, description, cover_image_url, instructor_id, level, duration_weeks, category, skills, curriculum, pass_mark, certificate_required, required_lessons_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [
        String(title).trim(),
        String(description || "").trim(),
        String(coverImageUrl || "").trim() || buildTrackCoverImageUrl(null, title, safeCategory),
        req.user.id,
        String(level || "beginner"),
        Number(durationWeeks || 8),
        safeCategory,
        JSON.stringify(safeSkills),
        JSON.stringify(safeCurriculum),
        Number(passMark || 70),
        certificateRequired ? 1 : 0,
        requestedLessons
      ]
    );
    return res.status(201).json({ id: result.insertId });
  } catch (e) {
    return next(e);
  }
}

export async function myTracks(req, res, next) {
  const page = toPositiveInt(req.query.page, 1);
  const limit = Math.min(toPositiveInt(req.query.limit, 10), 50);
  try {
    const countRows = await query("SELECT COUNT(*) as c FROM tracks WHERE instructor_id = ?", [req.user.id]);
    const totalItems = Number(countRows?.[0]?.c || 0);
    const pagination = makePagination(page, limit, totalItems);
    const offset = (pagination.page - 1) * limit;
    let items;
    try {
      items = await query(
        `SELECT t.id, t.title, t.description, t.cover_image_url as coverImageUrl, t.level, t.duration_weeks as durationWeeks, t.category, t.skills, t.curriculum, t.pass_mark as passMark, t.certificate_required as certificateRequired, t.required_lessons_count as requiredLessonsCount,
                COUNT(te.id) as studentsEnrolled,
                ROUND(COALESCE(AVG(te.progress_percent), 0), 1) as completionRate,
                SUM(CASE WHEN te.certificate_status = 'pending' THEN 1 ELSE 0 END) as pendingCertificates,
                (
                  SELECT COUNT(*)
                  FROM ai_generated_contents agc
                  WHERE agc.track_id = t.id AND agc.content_type = 'lesson'
                ) as generatedLessonsCount
         FROM tracks t
         LEFT JOIN track_enrollments te ON te.track_id = t.id
         WHERE t.instructor_id = ?
         GROUP BY t.id, t.title, t.description, t.cover_image_url, t.level, t.duration_weeks, t.category, t.skills, t.curriculum, t.pass_mark, t.certificate_required, t.required_lessons_count
         ORDER BY t.id DESC
         LIMIT ${limit} OFFSET ${offset}`,
        [req.user.id]
      );
    } catch (err) {
      if (err?.code === "ER_BAD_FIELD_ERROR" || err?.code === "ER_NO_SUCH_TABLE") {
        items = await query(
          `SELECT id, title, description
           FROM tracks
           WHERE instructor_id = ?
           ORDER BY id DESC
           LIMIT ${limit} OFFSET ${offset}`,
          [req.user.id]
        );
      } else {
        throw err;
      }
    }
    const normalized = items.map((t) => {
      const base = {
        ...t,
      coverImageUrl: String(t.coverImageUrl || ""),
      level: t.level ?? "beginner",
      durationWeeks: t.durationWeeks ?? 8,
      category: t.category ?? "General",
      studentsEnrolled: Number(t.studentsEnrolled || 0),
      completionRate: Number(t.completionRate || 0),
      pendingCertificates: Number(t.pendingCertificates || 0),
      generatedLessonsCount: Number(t.generatedLessonsCount || 0),
      skills: parseJsonArray(t.skills),
      curriculum: parseJsonArray(t.curriculum),
      passMark: Number(t.passMark || 70),
      certificateRequired: Number(t.certificateRequired ?? 1) === 1,
      requiredLessonsCount: Number(t.requiredLessonsCount || 0)
      };
      return normalizeTrackMetaForResponse(base);
    });
    return res.json({ items: normalized, pagination });
  } catch (e) {
    return next(e);
  }
}

export async function enrollTrack(req, res, next) {
  const trackId = Number(req.params.id);
  if (!Number.isFinite(trackId)) return res.status(400).json({ message: "Invalid track id" });
  try {
    const exists = await query("SELECT id FROM tracks WHERE id = ? LIMIT 1", [trackId]);
    if (!exists.length) return res.status(404).json({ message: "Track not found" });
    const trackRows = await query("SELECT skills, curriculum FROM tracks WHERE id = ? LIMIT 1", [trackId]);
    const track = trackRows[0] || {};
    const curriculum = normalizeCurriculum(parseJsonArray(track.curriculum), parseJsonArray(track.skills));
    const topicState = initTopicState(curriculum);
    await query(
      "INSERT INTO track_enrollments (track_id, learner_id, progress_percent, status, topic_state, current_topic_index, certificate_status) VALUES (?, ?, 0, 'in_progress', ?, 0, 'not_required')",
      [trackId, req.user.id, JSON.stringify(topicState)]
    );
    return res.status(201).json({ ok: true });
  } catch (e) {
    if (e?.code === "ER_DUP_ENTRY") return res.status(409).json({ message: "Already enrolled" });
    return next(e);
  }
}

export async function myEnrollments(req, res, next) {
  try {
    const rows = await query(
      `SELECT te.id as enrollmentId, te.track_id as trackId, te.progress_percent as progressPercent, te.status, te.enrolled_at as enrolledAt,
              te.current_topic_index as currentTopicIndex, te.topic_state as topicState, te.certificate_status as certificateStatus,
              t.title, t.cover_image_url as coverImageUrl, t.level, t.category, t.duration_weeks as durationWeeks, t.curriculum, t.skills, t.pass_mark as passMark, t.certificate_required as certificateRequired, t.required_lessons_count as requiredLessonsCount,
              t.instructor_id as instructorId,
              DATE_ADD(te.enrolled_at, INTERVAL t.duration_weeks WEEK) as expectedEndAt
       FROM track_enrollments te
       JOIN tracks t ON t.id = te.track_id
       WHERE te.learner_id = ?
       ORDER BY te.enrolled_at DESC`,
      [req.user.id]
    );
    const items = rows.map((r) => ({
      ...r,
      progressPercent: Number(r.progressPercent || 0),
      durationWeeks: Number(r.durationWeeks || 8),
      currentTopicIndex: Number(r.currentTopicIndex || 0),
      passMark: Number(r.passMark || 70),
      certificateRequired: Number(r.certificateRequired ?? 1) === 1,
      requiredLessonsCount: Number(r.requiredLessonsCount || 0),
      curriculum: normalizeCurriculum(parseJsonArray(r.curriculum), parseJsonArray(r.skills)),
      topicState: parseJsonArray(r.topicState).map((topic, idx) => {
        const cfg = normalizeCurriculum(parseJsonArray(r.curriculum), parseJsonArray(r.skills))[idx] || {};
        const cfgType = String(cfg.type || topic?.type || "lesson").toLowerCase();
        return {
          ...topic,
          type: cfgType,
          requiresQuiz: cfgType === "quiz",
          requiresProject: cfgType === "project",
          passMark: Number(cfg.passMark || r.passMark || 70)
        };
      }),
      certificateStatus: r.certificateStatus || "not_required"
    })).map((item) => {
      const normalizedItem = normalizeTrackMetaForResponse(item);
      const totalTopics = Array.isArray(item.curriculum) ? item.curriculum.length : 0;
      const requiredLessonsCount = Number(item.requiredLessonsCount || 0) > 0
        ? Number(item.requiredLessonsCount)
        : totalTopics;
      return { ...normalizedItem, requiredLessonsCount, totalTopics };
    });
    const trackIds = Array.from(new Set(items.map((x) => Number(x.trackId)).filter((n) => Number.isFinite(n) && n > 0)));
    const trackInstructorMap = new Map(
      items.map((x) => [Number(x.trackId), Number(x.instructorId)])
    );
    const quizMap = new Map();
    const lessonMap = new Map();
    if (trackIds.length) {
      const placeholders = trackIds.map(() => "?").join(", ");
      let quizRows = [];
      let lessonRows = [];
      try {
        quizRows = await query(
          `SELECT id, track_id as trackId, owner_id as ownerId, payload, created_at as createdAt
           FROM ai_generated_contents
           WHERE content_type = 'quiz' AND track_id IN (${placeholders})
           ORDER BY id ASC`,
          trackIds
        );
      } catch (e) {
        if (e?.code !== "ER_BAD_FIELD_ERROR" && e?.code !== "ER_NO_SUCH_TABLE") throw e;
      }
      try {
        lessonRows = await query(
          `SELECT id, track_id as trackId, owner_id as ownerId, payload, created_at as createdAt
           FROM ai_generated_contents
           WHERE content_type = 'lesson' AND track_id IN (${placeholders})
           ORDER BY id ASC`,
          trackIds
        );
      } catch (e) {
        if (e?.code !== "ER_BAD_FIELD_ERROR" && e?.code !== "ER_NO_SUCH_TABLE") throw e;
      }
      let latestQuizStatuses = [];
      try {
        latestQuizStatuses = await query(
          `SELECT quiz_content_id as quizContentId, status FROM quiz_attempts
           WHERE id IN (
             SELECT MAX(id) FROM quiz_attempts
             WHERE learner_id = ? AND track_id IN (${placeholders})
               AND status IN ('passed','failed','timed_out')
             GROUP BY quiz_content_id
           )`,
          [req.user.id, ...trackIds]
        );
      } catch {
        latestQuizStatuses = [];
      }
      const latestQuizAttemptByContentId = new Map(
        latestQuizStatuses.map((r) => [Number(r.quizContentId), String(r.status || "")])
      );
      for (const q of quizRows) {
        const trackOwnerId = trackInstructorMap.get(Number(q.trackId));
        if (Number.isFinite(trackOwnerId) && Number(q.ownerId) !== trackOwnerId) continue;
        const parsed = parseJsonObject(q.payload);
        const body = parseJsonObject(parsed?.payload) || parsed || {};
        const scope = String(body.assessmentScope || "topic");
        const topicIndex =
          body.targetTopicIndex != null && Number.isFinite(Number(body.targetTopicIndex))
            ? Number(body.targetTopicIndex)
            : null;
        const normalizedQuiz = {
          id: Number(q.id),
          createdAt: q.createdAt,
          topic: String(body.topic || ""),
          difficulty: String(body.difficulty || ""),
          targetTopicIndex: topicIndex,
          targetTopicTitle: String(body.targetTopicTitle || ""),
          scoring: parseJsonObject(body.scoring) || null,
          questionCount: (() => {
            if (Array.isArray(body.questions) && body.questions.length) return body.questions.length;
            if (Array.isArray(body.sections)) {
              return body.sections.reduce((n, s) => n + (Array.isArray(s?.questions) ? s.questions.length : 0), 0);
            }
            return 0;
          })(),
          projectTask: parseJsonObject(body.projectTask) || { required: false, brief: "" },
          lastAttemptStatus: latestQuizAttemptByContentId.get(Number(q.id)) || null
        };
        const key = `${Number(q.trackId)}:${scope}:${topicIndex == null ? "na" : topicIndex}`;
        if (!quizMap.has(key)) quizMap.set(key, []);
        quizMap.get(key).push(normalizedQuiz);
      }
      for (const l of lessonRows) {
        const trackOwnerId = trackInstructorMap.get(Number(l.trackId));
        if (Number.isFinite(trackOwnerId) && Number(l.ownerId) !== trackOwnerId) continue;
        const parsed = parseJsonObject(l.payload);
        const body = parseJsonObject(parsed?.payload) || parsed || {};
        const topicLessons = Array.isArray(body.topicLessons) ? body.topicLessons : [];
        const baseTopicIndex =
          body.targetTopicIndex != null && Number.isFinite(Number(body.targetTopicIndex))
            ? Number(body.targetTopicIndex)
            : 0;
        const genericLesson = {
          id: Number(l.id),
          uid: `${Number(l.id)}:${baseTopicIndex}:single`,
          createdAt: l.createdAt,
          title: String(body.title || ""),
          topic: String(body.topic || ""),
          targetTopicIndex: baseTopicIndex,
          targetTopicTitle: String(body.targetTopicTitle || ""),
          lessonBody: String(body.lessonBody || ""),
          whatIs: String(body.whatIs || ""),
          whyUse: String(body.whyUse || ""),
          learningOutcomes: parseJsonArray(body.learningOutcomes),
          commonMistakes: parseJsonArray(body.commonMistakes),
          troubleshooting: parseJsonArray(body.troubleshooting),
          stepByStep: parseJsonArray(body.stepByStep),
          codeExamples: parseJsonArray(body.codeExamples),
          practice: parseJsonArray(body.practice),
          summary: String(body.summary || ""),
          project: parseJsonObject(body.project) || { required: false, brief: "" }
        };
        if (topicLessons.length) {
          topicLessons.forEach((tl, idx) => {
            const explicitTopicIndex = Number(
              tl?.targetTopicIndex ?? tl?.topicIndex ?? tl?.moduleIndex
            );
            // If lesson doesn't explicitly declare its topic index, assume topicLessons
            // is ordered starting at targetTopicIndex (baseTopicIndex).
            const topicIndex = Number.isFinite(explicitTopicIndex)
              ? explicitTopicIndex
              : (baseTopicIndex + idx);
            const key = `${Number(l.trackId)}:${topicIndex}`;
            const mapped = {
              id: Number(l.id),
              uid: `${Number(l.id)}:${topicIndex}:${idx}`,
              createdAt: l.createdAt,
              title: String(tl?.topic || genericLesson.title || `Topic ${idx + 1}`),
              topic: String(tl?.topic || ""),
              targetTopicIndex: topicIndex,
              targetTopicTitle: String(tl?.targetTopicTitle || body.targetTopicTitle || ""),
              lessonBody: String(tl?.lessonBody || genericLesson.lessonBody || ""),
              whatIs: String(tl?.whatIs || genericLesson.whatIs || ""),
              whyUse: String(tl?.whyUse || genericLesson.whyUse || ""),
              learningOutcomes: parseJsonArray(tl?.learningOutcomes || genericLesson.learningOutcomes),
              commonMistakes: parseJsonArray(tl?.commonMistakes || genericLesson.commonMistakes),
              troubleshooting: parseJsonArray(tl?.troubleshooting || genericLesson.troubleshooting),
              stepByStep: parseJsonArray(tl?.stepByStep),
              codeExamples: parseJsonArray(tl?.codeExamples),
              practice: parseJsonArray(tl?.practice),
              summary: String(tl?.summary || genericLesson.summary || ""),
              project: parseJsonObject(tl?.project) || genericLesson.project || { required: false, brief: "" }
            };
            if (!lessonMap.has(key)) lessonMap.set(key, []);
            lessonMap.get(key).push(mapped);
          });
        } else {
          const key = `${Number(l.trackId)}:${baseTopicIndex}`;
          if (!lessonMap.has(key)) lessonMap.set(key, []);
          lessonMap.get(key).push(genericLesson);
        }
      }
    }
    const withQuizzes = items.map((item) => {
      const trackId = Number(item.trackId);
      const quizByTopic = {};
      const endOfLessonQuizByTopic = {};
      const lessonByTopic = {};
      const extraGeneratedLessons = [];
      for (let i = 0; i < (item.topicState || []).length; i += 1) {
        const quizKey = `${trackId}:topic:${i}`;
        const lessonQuizKey = `${trackId}:end_of_lesson:${i}`;
        const lessonKey = `${trackId}:${i}`;
        quizByTopic[i] = quizMap.get(quizKey) || [];
        endOfLessonQuizByTopic[i] = quizMap.get(lessonQuizKey) || [];
        const existingLessons = lessonMap.get(lessonKey) || [];
        lessonByTopic[i] = Array.isArray(existingLessons) ? existingLessons : [];
      }
      for (const [k, lessons] of lessonMap.entries()) {
        const [kTrackId, rawTopicIndex] = String(k).split(":");
        if (Number(kTrackId) !== trackId) continue;
        const topicIndex = Number(rawTopicIndex);
        if (topicIndex >= (item.topicState || []).length) {
          extraGeneratedLessons.push({ topicIndex, lessons: lessons || [] });
        }
      }
      extraGeneratedLessons.sort((a, b) => a.topicIndex - b.topicIndex);
      const endOfCourseQuizzes = quizMap.get(`${trackId}:end_of_course:na`) || [];
      const totalLessons = Object.values(lessonByTopic).reduce((sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0), 0);
      const generatedLessonsCount = Array.from(lessonMap.entries())
        .filter(([k]) => Number(String(k).split(":")[0]) === trackId)
        .reduce((sum, [, lessons]) => sum + (Array.isArray(lessons) ? lessons.length : 0), 0);
      return {
        ...item,
        quizByTopic,
        endOfLessonQuizByTopic,
        lessonByTopic,
        extraGeneratedLessons,
        endOfCourseQuizzes,
        totalLessons,
        generatedLessonsCount
      };
    });
    return res.json({ items: withQuizzes });
  } catch (e) {
    if (e?.code === "ER_NO_SUCH_TABLE") return res.json({ items: [] });
    return next(e);
  }
}

export async function updateMyTrackProgress(req, res, next) {
  const trackId = Number(req.params.id);
  const progress = Number(req.body?.progressPercent);
  if (!Number.isFinite(trackId)) return res.status(400).json({ message: "Invalid track id" });
  if (!Number.isFinite(progress) || progress < 0 || progress > 100) {
    return res.status(400).json({ message: "progressPercent must be between 0 and 100" });
  }
  try {
    const status = progress >= 100 ? "completed" : "in_progress";
    await query(
      `UPDATE track_enrollments
       SET progress_percent = ?, status = ?, completed_at = CASE WHEN ? >= 100 THEN NOW() ELSE completed_at END
       WHERE track_id = ? AND learner_id = ?`,
      [progress, status, progress, trackId, req.user.id]
    );
    return res.json({ ok: true });
  } catch (e) {
    return next(e);
  }
}

export async function completeTopic(req, res, next) {
  const trackId = Number(req.params.id);
  const topicIndex = Number(req.params.topicIndex);
  const quizScore = req.body?.quizScore != null ? Number(req.body.quizScore) : null;
  const projectUrl = String(req.body?.projectUrl || "").trim();
  const codeSnippet = String(req.body?.codeSnippet || "");
  if (!Number.isFinite(trackId) || !Number.isFinite(topicIndex)) return res.status(400).json({ message: "Invalid ids" });
  try {
    const rows = await query(
      `SELECT te.id as enrollmentId, te.topic_state as topicState, te.current_topic_index as currentTopicIndex,
              t.curriculum, t.skills, t.pass_mark as passMark, t.certificate_required as certificateRequired, t.required_lessons_count as requiredLessonsCount
       FROM track_enrollments te
       JOIN tracks t ON t.id = te.track_id
       WHERE te.track_id = ? AND te.learner_id = ? LIMIT 1`,
      [trackId, req.user.id]
    );
    if (!rows.length) return res.status(404).json({ message: "Enrollment not found" });
    const row = rows[0];
    const curriculum = normalizeCurriculum(parseJsonArray(row.curriculum), parseJsonArray(row.skills));
    const topicState = parseJsonArray(row.topicState);
    const state = topicState.length ? topicState : initTopicState(curriculum);
    const topic = state[topicIndex];
    if (!topic) return res.status(404).json({ message: "Topic not found" });
    if (!topic.unlocked) return res.status(400).json({ message: "Complete previous topic first" });
    if (topic.completed) return res.json({ ok: true });
    const topicCfg = curriculum[topicIndex] || {};
    const topicType = String(topic.type || topicCfg.type || "lesson").toLowerCase();
    const requiresQuiz = topicType === "quiz" || (Boolean(topicCfg.requiresQuiz) && String(topicCfg.type || "").toLowerCase() === "quiz");
    const requiresProject =
      topicType === "project" || (Boolean(topicCfg.requiresProject) && String(topicCfg.type || "").toLowerCase() === "project");
    const effectivePassMark = Number(topicCfg.passMark || row.passMark || 70);
    if (requiresQuiz) {
      if (!Number.isFinite(quizScore)) return res.status(400).json({ message: "quizScore is required for quiz topic" });
      if (quizScore < effectivePassMark) return res.status(400).json({ message: `Pass mark is ${effectivePassMark}` });
      topic.quizScore = quizScore;
    }
    if (requiresProject) {
      if (!projectUrl) return res.status(400).json({ message: "projectUrl is required for project topic" });
      topic.projectSubmitted = true;
      topic.projectUrl = projectUrl;
    }
    // Enforce generated quiz gates:
    // - topic quiz must be passed before topic can be completed
    // - end_of_lesson quiz (targeted to this lesson/topic index) must be passed before moving on
    const quizRows = await query(
      "SELECT id, payload FROM ai_generated_contents WHERE content_type = 'quiz' AND track_id = ?",
      [trackId]
    );
    const topicQuizIds = [];
    const lessonQuizIds = [];
    for (const q of quizRows) {
      const parsed = parseJsonObject(q.payload) || {};
      const body = parseJsonObject(parsed?.payload) || parsed || {};
      const scope = String(body.assessmentScope || "topic");
      const targetIdx = body.targetTopicIndex != null && Number.isFinite(Number(body.targetTopicIndex))
        ? Number(body.targetTopicIndex)
        : null;
      if (targetIdx !== topicIndex) continue;
      if (scope === "topic") topicQuizIds.push(Number(q.id));
      if (scope === "end_of_lesson") lessonQuizIds.push(Number(q.id));
    }
    const hasPassedAny = async (quizIds = []) => {
      const validIds = (quizIds || []).filter((id) => Number.isFinite(Number(id)));
      if (!validIds.length) return false;
      const placeholders = validIds.map(() => "?").join(", ");
      const rowsPassed = await query(
        `SELECT id FROM quiz_attempts
         WHERE learner_id = ? AND quiz_content_id IN (${placeholders}) AND status = 'passed'
         ORDER BY id DESC LIMIT 1`,
        [req.user.id, ...validIds]
      );
      return rowsPassed.length > 0;
    };
    if (topicQuizIds.length && !(await hasPassedAny(topicQuizIds))) {
      return res.status(400).json({ message: "Pass the topic quiz before completing this topic" });
    }
    if (lessonQuizIds.length && !(await hasPassedAny(lessonQuizIds))) {
      return res.status(400).json({ message: "Pass the lesson quiz before moving to the next lesson" });
    }
    if (codeSnippet) topic.codeSnippet = codeSnippet;
    topic.completed = true;
    if (state[topicIndex + 1]) state[topicIndex + 1].unlocked = true;
    const completedCount = state.filter((x) => x.completed).length;
    // Learner completion should require finishing all topics in the track.
    // Some tracks may have required_lessons_count configured too low (e.g. 1),
    // which incorrectly marks the whole track as completed after one topic.
    const requiredLessons = state.length;
    const progress = Math.round((Math.min(completedCount, requiredLessons) / Math.max(1, requiredLessons)) * 100);
    let completed = completedCount >= requiredLessons;
    // If track has end-of-course quiz, learner must pass it before final completion.
    if (completed) {
      const endQuizIds = [];
      for (const q of quizRows) {
        const parsed = parseJsonObject(q.payload) || {};
        const body = parseJsonObject(parsed?.payload) || parsed || {};
        const scope = String(body.assessmentScope || "topic");
        if (scope === "end_of_course") endQuizIds.push(Number(q.id));
      }
      if (endQuizIds.length && !(await hasPassedAny(endQuizIds))) {
        completed = false;
      }
    }
    const certRequired = Number(row.certificateRequired ?? 1) === 1;
    const certificateStatus = completed ? (certRequired ? "pending" : "not_required") : "not_required";
    await query(
      `UPDATE track_enrollments
       SET topic_state = ?, current_topic_index = ?, progress_percent = ?, status = ?, certificate_status = ?,
           completed_at = CASE WHEN ? = 'completed' THEN NOW() ELSE completed_at END
       WHERE id = ?`,
      [
        JSON.stringify(state),
        Math.min(topicIndex + 1, state.length - 1),
        progress,
        completed ? "completed" : "in_progress",
        certificateStatus,
        completed ? "completed" : "in_progress",
        row.enrollmentId
      ]
    );
    return res.json({
      ok: true,
      progressPercent: progress,
      status: completed ? "completed" : "in_progress",
      certificateStatus,
      requiresEndOfCourseQuiz: completedCount >= requiredLessons && !completed
    });
  } catch (e) {
    return next(e);
  }
}

export async function runTopicCode(req, res) {
  const code = String(req.body?.code || "");
  const language = String(req.body?.language || "java").toLowerCase();
  if (!code.trim()) return res.status(400).json({ message: "code is required" });
  if (language !== "java") return res.json({ ok: true, output: "Only Java practice runner is enabled in this version." });
  const result = simulateJavaExecution(code);
  return res.json(result);
}

export async function startQuizAttempt(req, res, next) {
  const quizId = Number(req.params.quizId);
  if (!Number.isFinite(quizId)) return res.status(400).json({ message: "Invalid quiz id" });
  try {
    const quizRows = await query(
      "SELECT id, track_id as trackId, payload FROM ai_generated_contents WHERE id = ? AND content_type = 'quiz' LIMIT 1",
      [quizId]
    );
    if (!quizRows.length) return res.status(404).json({ message: "Quiz not found" });
    const quiz = quizRows[0];
    const payload = parseJsonObject(quiz.payload) || {};
    const rawQuiz = parseJsonObject(payload.payload) || payload;
    const trackId = Number(quiz.trackId || rawQuiz.trackId);
    const topicIndex = Number(rawQuiz.targetTopicIndex);
    const enrollmentRows = await query(
      "SELECT id, topic_state as topicState FROM track_enrollments WHERE track_id = ? AND learner_id = ? LIMIT 1",
      [trackId, req.user.id]
    );
    if (!enrollmentRows.length) return res.status(403).json({ message: "Enroll in track first" });
    const enrollment = enrollmentRows[0];
    const topicState = parseJsonMaybe(enrollment.topicState, []);
    if (Number.isFinite(topicIndex) && topicState[topicIndex] && !topicState[topicIndex].unlocked) {
      return res.status(400).json({ message: "Quiz is locked until topic is unlocked" });
    }
    const scope = String(rawQuiz.assessmentScope || "topic");
    // end_of_lesson quizzes are intended as a gate before marking the target topic complete.
    // They should be available once the target topic is unlocked (handled above), not only after completion.
    if (scope === "end_of_course") {
      const allTopicsCompleted = (topicState || []).length > 0 && topicState.every((t) => Boolean(t?.completed));
      if (!allTopicsCompleted) {
        return res.status(400).json({ message: "Complete all lessons/topics first to unlock end-of-course quiz" });
      }
    }
    const existing = await query(
      "SELECT id, status, started_at as startedAt, time_limit_minutes as timeLimitMinutes FROM quiz_attempts WHERE quiz_content_id = ? AND learner_id = ? AND status = 'started' ORDER BY id DESC LIMIT 1",
      [quizId, req.user.id]
    );
    const completedExisting = await query(
      "SELECT id, status, submitted_at as submittedAt FROM quiz_attempts WHERE quiz_content_id = ? AND learner_id = ? AND status IN ('passed','failed','timed_out') ORDER BY id DESC LIMIT 1",
      [quizId, req.user.id]
    );
    const lastTerminal = completedExisting[0] || null;
    if (lastTerminal && String(lastTerminal.status) === "passed") {
      return res.status(409).json({
        message: "You already passed this quiz."
      });
    }
    const isRetake = lastTerminal && (String(lastTerminal.status) === "failed" || String(lastTerminal.status) === "timed_out");

    let quizBodyForLearner = rawQuiz;
    if (existing.length) {
      const running = existing[0];
      const deadlineMs = new Date(running.startedAt).getTime() + Number(running.timeLimitMinutes || 20) * 60 * 1000;
      if (Date.now() <= deadlineMs) {
        try {
          const attRows = await query("SELECT variant_payload as variantPayload FROM quiz_attempts WHERE id = ? LIMIT 1", [running.id]);
          const vp = parseJsonObject(attRows[0]?.variantPayload);
          if (vp && (Array.isArray(vp.sections) || Array.isArray(vp.questions))) {
            quizBodyForLearner = { ...rawQuiz, ...vp, trackId };
          }
        } catch {
          /* ignore */
        }
        return res.json({ attempt: running, quiz: sanitizeQuizForLearner(quizBodyForLearner) });
      }
      await query("UPDATE quiz_attempts SET status = 'timed_out', submitted_at = NOW() WHERE id = ?", [running.id]);
    }

    const timeLimitMinutes = Number(rawQuiz.timeLimitMinutes || 20);
    let variantFull = null;
    if (isRetake) {
      const trackRowsForRegen = await query(
        "SELECT id, title, description, level, curriculum, skills FROM tracks WHERE id = ? LIMIT 1",
        [trackId]
      );
      const trackRow = trackRowsForRegen[0] || { id: trackId };
      try {
        variantFull = await buildRetakeVariantQuizBody({ ...rawQuiz, trackId }, trackRow, req.user.id, quizId);
        quizBodyForLearner = variantFull;
      } catch (err) {
        console.error("[catalog] retake variant AI failed, using shuffle-only", err?.message || err);
        variantFull = JSON.parse(JSON.stringify(rawQuiz));
        shuffleQuizPresentation(variantFull, `shuffle-fallback:${req.user.id}:${quizId}:${Date.now()}`);
        quizBodyForLearner = variantFull;
      }
    }

    const learnerQuiz = sanitizeQuizForLearner(quizBodyForLearner);
    let insertId = null;
    try {
      const ins = await query(
        "INSERT INTO quiz_attempts (quiz_content_id, track_id, enrollment_id, learner_id, answers, status, time_limit_minutes, variant_payload) VALUES (?, ?, ?, ?, ?, 'started', ?, ?)",
        [quizId, trackId, enrollment.id, req.user.id, JSON.stringify({}), timeLimitMinutes, variantFull ? JSON.stringify(variantFull) : null]
      );
      insertId = ins?.insertId || null;
    } catch (insErr) {
      if (insErr?.code === "ER_BAD_FIELD_ERROR") {
        const ins2 = await query(
          "INSERT INTO quiz_attempts (quiz_content_id, track_id, enrollment_id, learner_id, answers, status, time_limit_minutes) VALUES (?, ?, ?, ?, ?, 'started', ?)",
          [quizId, trackId, enrollment.id, req.user.id, JSON.stringify({}), timeLimitMinutes]
        );
        insertId = ins2?.insertId || null;
      } else {
        throw insErr;
      }
    }
    return res.status(201).json({
      attempt: { id: insertId, status: "started", startedAt: new Date().toISOString(), timeLimitMinutes },
      quiz: learnerQuiz
    });
  } catch (e) {
    if (e?.code === "ER_NO_SUCH_TABLE") return res.status(500).json({ message: "Quiz attempts table not ready. Restart server once." });
    return next(e);
  }
}

export async function runQuizQuestionCode(req, res, next) {
  const quizId = Number(req.params.quizId);
  const questionIndex = Number(req.params.questionIndex);
  const code = String(req.body?.code || "");
  if (!Number.isFinite(quizId) || !Number.isFinite(questionIndex)) return res.status(400).json({ message: "Invalid ids" });
  if (!code.trim()) return res.status(400).json({ message: "code is required" });
  try {
    const quizRows = await query("SELECT payload FROM ai_generated_contents WHERE id = ? AND content_type = 'quiz' LIMIT 1", [quizId]);
    if (!quizRows.length) return res.status(404).json({ message: "Quiz not found" });
    const payload = parseJsonObject(quizRows[0].payload) || {};
    let quiz = parseJsonObject(payload.payload) || payload;
    const attemptId = Number(req.body?.attemptId);
    if (Number.isFinite(attemptId)) {
      const att = await query(
        "SELECT variant_payload as variantPayload FROM quiz_attempts WHERE id = ? AND learner_id = ? AND quiz_content_id = ? LIMIT 1",
        [attemptId, req.user.id, quizId]
      );
      if (att.length) {
        const variant = parseJsonObject(att[0].variantPayload);
        quiz = mergeQuizWithVariant(quiz, variant);
      }
    }
    const questions = normalizeQuizQuestions(quiz);
    const question = questions[questionIndex];
    if (!question) return res.status(404).json({ message: "Question not found" });
    const lang = resolveCodingRuntimeLanguage(quiz, question, req.body?.language);
    const tests = Array.isArray(question.testCases) ? question.testCases : [];
    const { passed, total, structural } = evaluateCodingStatic(code, tests, lang);
    let ok;
    let output;
    if (lang === "java") {
      ok = structural && passed >= 1;
      output = ok
        ? `Java check passed (${passed}/${total} hints matched in your source).`
        : !structural
          ? "Add a public class and public static void main(String[] args), then align literals from each test case's Expected line."
          : `Match more keywords from the test cases (${passed}/${total} matched).`;
    } else {
      ok = structural;
      output = structural
        ? `Structure OK for ${lang}. ${passed}/${total} static hints matched in source (no full sandbox). Submit still counts toward your score.`
        : lang === "python"
          ? "Write at least one Python function with def name(...) as required by the prompt."
          : "Add a function or use () => { ... } so the checker can recognize your script.";
    }
    return res.json({
      ok,
      passedTests: passed,
      totalTests: total,
      output,
      language: lang
    });
  } catch (e) {
    return next(e);
  }
}

export async function submitQuizAttempt(req, res, next) {
  const quizId = Number(req.params.quizId);
  const attemptId = Number(req.body?.attemptId);
  const answers = req.body?.answers && typeof req.body.answers === "object" ? req.body.answers : {};
  const projectScore = Number(req.body?.projectScore || 0);
  if (!Number.isFinite(quizId) || !Number.isFinite(attemptId)) return res.status(400).json({ message: "Invalid ids" });
  try {
    const attemptRows = await query(
      `SELECT id, learner_id as learnerId, started_at as startedAt, time_limit_minutes as timeLimitMinutes, status,
              variant_payload as variantPayload
       FROM quiz_attempts WHERE id = ? AND quiz_content_id = ? LIMIT 1`,
      [attemptId, quizId]
    );
    if (!attemptRows.length) return res.status(404).json({ message: "Quiz attempt not found" });
    const attempt = attemptRows[0];
    if (Number(attempt.learnerId) !== Number(req.user.id)) return res.status(403).json({ message: "Forbidden" });
    if (attempt.status !== "started") return res.status(400).json({ message: "Quiz already submitted" });
    const deadlineMs = new Date(attempt.startedAt).getTime() + Number(attempt.timeLimitMinutes || 20) * 60 * 1000;
    const isLate = Date.now() > deadlineMs;
    const quizRows = await query("SELECT payload FROM ai_generated_contents WHERE id = ? AND content_type = 'quiz' LIMIT 1", [quizId]);
    if (!quizRows.length) return res.status(404).json({ message: "Quiz not found" });
    const payload = parseJsonObject(quizRows[0].payload) || {};
    const baseQuiz = parseJsonObject(payload.payload) || payload;
    const variant = parseJsonObject(attempt.variantPayload);
    const quiz = mergeQuizWithVariant(baseQuiz, variant);
    const questions = normalizeQuizQuestions(quiz);
    let earnedQuiz = 0;
    let quizMax = 0;
    questions.forEach((q, idx) => {
      const marks = Number(q?.marks || 10);
      quizMax += marks;
      const ans = answers[String(idx)];
      if (q?.type === "mcq") {
        const correctMcq = String(q.correctAnswer ?? q.answer ?? q.correct ?? "").trim();
        if (String(ans || "").trim() && String(ans).trim() === correctMcq) earnedQuiz += marks;
      } else if (q?.type === "open") {
        if (String(ans || "").trim()) earnedQuiz += marks * 0.7;
      } else if (q?.type === "coding") {
        const code = String(ans || "");
        const lang = resolveCodingRuntimeLanguage(quiz, q, null);
        const tests = Array.isArray(q?.testCases) ? q.testCases : [];
        const { passed, total, structural } = evaluateCodingStatic(code, tests, lang);
        const passPercent = (passed / total) * 100;
        const threshold = Number((parseJsonObject(quiz.scoring) || {}).codingPassThresholdPercent || 60);
        if (structural) {
          if (passed > 0) {
            const ratioScore = marks * (passed / total);
            earnedQuiz += passPercent >= threshold ? marks : ratioScore;
          } else if (lang !== "java") {
            earnedQuiz += marks * 0.35;
          }
        }
      }
    });
    const scoring = parseJsonObject(quiz.scoring) || {};
    const quizWeight = Number(scoring.quizWeightPercent || 100);
    const projectWeight = Number(scoring.projectWeightPercent || 0);
    const projectMax = Math.max(1, Number(scoring.projectMax || 100));
    const totalScore = Math.max(
      0,
      Math.min(
        100,
        (quizMax > 0 ? (earnedQuiz / quizMax) * quizWeight : 0) +
          (projectWeight > 0 ? (Math.max(0, projectScore) / projectMax) * projectWeight : 0)
      )
    );
    const passMark = Number(scoring.passMark || 70);
    const status = isLate ? "timed_out" : totalScore >= passMark ? "passed" : "failed";
    await query(
      "UPDATE quiz_attempts SET answers = ?, quiz_score = ?, project_score = ?, total_score = ?, status = ?, submitted_at = NOW() WHERE id = ?",
      [JSON.stringify(answers), earnedQuiz, projectScore, totalScore, status, attemptId]
    );
    // Reflect passed quiz into learner topic/track progression state.
    if (status === "passed") {
      try {
        const trackId = Number(quiz.trackId || 0);
        const scope = String(quiz.assessmentScope || "topic");
        const targetTopicIndex = Number(quiz.targetTopicIndex);
        const enrollmentRows = await query(
          `SELECT te.id as enrollmentId, te.topic_state as topicState,
                  t.certificate_required as certificateRequired
           FROM track_enrollments te
           JOIN tracks t ON t.id = te.track_id
           WHERE te.track_id = ? AND te.learner_id = ? LIMIT 1`,
          [trackId, req.user.id]
        );
        if (enrollmentRows.length) {
          const enrollment = enrollmentRows[0];
          const topicState = parseJsonMaybe(enrollment.topicState, []);
          if ((scope === "topic" || scope === "end_of_lesson") && Number.isFinite(targetTopicIndex) && topicState[targetTopicIndex]) {
            topicState[targetTopicIndex].quizScore = Math.max(
              Number(topicState[targetTopicIndex].quizScore || 0),
              Number(totalScore || 0)
            );
            await query("UPDATE track_enrollments SET topic_state = ? WHERE id = ?", [JSON.stringify(topicState), enrollment.enrollmentId]);
          }
          if (scope === "end_of_course") {
            const allDone = (topicState || []).length > 0 && topicState.every((t) => Boolean(t?.completed));
            if (allDone) {
              const certRequired = Number(enrollment.certificateRequired ?? 1) === 1;
              await query(
                `UPDATE track_enrollments
                 SET status = 'completed', progress_percent = 100,
                     certificate_status = ?, completed_at = COALESCE(completed_at, NOW())
                 WHERE id = ?`,
                [certRequired ? "pending" : "not_required", enrollment.enrollmentId]
              );
            }
          }
        }
      } catch {}
    }
    return res.json({
      ok: true,
      status,
      timedOut: isLate,
      marks: { quizScore: earnedQuiz, quizMax, projectScore, totalScore, passMark }
    });
  } catch (e) {
    return next(e);
  }
}

export async function listTrackQuizSubmissions(req, res, next) {
  const trackId = Number(req.params.id);
  if (!Number.isFinite(trackId)) return res.status(400).json({ message: "Invalid track id" });
  try {
    const owns = await query("SELECT id FROM tracks WHERE id = ? AND instructor_id = ? LIMIT 1", [trackId, req.user.id]);
    if (!owns.length && req.user.role !== "admin") return res.status(404).json({ message: "Track not found" });
    const rows = await query(
      `SELECT qa.id, qa.quiz_content_id as quizContentId, qa.status, qa.quiz_score as quizScore, qa.total_score as totalScore,
              qa.started_at as startedAt, qa.submitted_at as submittedAt, u.name as learnerName, u.email as learnerEmail
       FROM quiz_attempts qa
       JOIN users u ON u.id = qa.learner_id
       WHERE qa.track_id = ?
       ORDER BY qa.id DESC`,
      [trackId]
    );
    return res.json({ items: rows });
  } catch (e) {
    if (e?.code === "ER_NO_SUCH_TABLE") return res.json({ items: [] });
    return next(e);
  }
}

/** Project score for certificates / instructor views: manual override or AI grade. */
function effectiveProjectPercentFromTopic(ts) {
  if (!ts || typeof ts !== "object") return 0;
  const pa = ts.projectAssessment;
  if (!pa || typeof pa !== "object") return 0;
  if (String(pa.scoreSource || "") === "manual") {
    const m = Number(pa.instructorProjectPercent);
    if (Number.isFinite(m) && m >= 0 && m <= 100) return Math.round(m);
  }
  return Math.round(Number(pa.grade?.overallPercent || pa.overallPercent || 0));
}

export async function listInstructorProjectSubmissions(req, res, next) {
  const page = toPositiveInt(req.query.page, 1);
  const limit = Math.min(toPositiveInt(req.query.limit, 12), 100);
  const q = String(req.query.q || "").trim().toLowerCase();
  try {
    const whereInstructor = req.user.role === "admin" ? "" : "WHERE t.instructor_id = ?";
    const rows = await query(
      `SELECT te.id as enrollmentId, te.track_id as trackId, te.learner_id as learnerId, te.progress_percent as progressPercent,
              te.topic_state as topicState,
              t.title as trackTitle, t.curriculum, t.pass_mark as passMark,
              u.name as learnerName, u.email as learnerEmail
       FROM track_enrollments te
       JOIN tracks t ON t.id = te.track_id
       JOIN users u ON u.id = te.learner_id
       ${whereInstructor}
       ORDER BY te.id DESC`,
      req.user.role === "admin" ? [] : [req.user.id]
    );
    const flattened = [];
    for (const row of rows) {
      const topicState = parseJsonMaybe(row.topicState, []);
      const curriculum = normalizeCurriculum(parseJsonArray(row.curriculum), []);
      const bestQuizRows = await query(
        "SELECT COALESCE(MAX(total_score),0) as bestQuiz FROM quiz_attempts WHERE track_id = ? AND learner_id = ?",
        [row.trackId, row.learnerId]
      );
      const bestQuiz = Number(bestQuizRows?.[0]?.bestQuiz || 0);
      for (let i = 0; i < topicState.length; i += 1) {
        const ts = topicState[i] || {};
        const hasProject = Boolean(ts.projectSubmitted) || Boolean(String(ts.projectUrl || "").trim()) || Boolean(String(ts.codeSnippet || "").trim());
        if (!hasProject) continue;
        const topicTitle = String(curriculum?.[i]?.title || ts.title || `Topic ${i + 1}`);
        const assessedProject = effectiveProjectPercentFromTopic(ts);
        const projectProgress = Math.max(0, assessedProject);
        const overall = Math.round(bestQuiz * 0.7 + projectProgress * 0.3);
        flattened.push({
          enrollmentId: Number(row.enrollmentId),
          trackId: Number(row.trackId),
          learnerId: Number(row.learnerId),
          learnerName: String(row.learnerName || ""),
          learnerEmail: String(row.learnerEmail || ""),
          trackTitle: String(row.trackTitle || ""),
          topicIndex: i,
          topicTitle,
          projectUrl: String(ts.projectUrl || ""),
          codeSnippet: String(ts.codeSnippet || ""),
          projectSubmitted: Boolean(ts.projectSubmitted),
          progressPercent: Number(row.progressPercent || 0),
          bestQuizScore: bestQuiz,
          projectScore: projectProgress,
          overallScore: overall,
          passMark: Number(row.passMark || 70),
          projectAssessment: ts?.projectAssessment || null
        });
      }
    }
    const filtered = q
      ? flattened.filter((x) =>
          `${x.learnerName} ${x.learnerEmail} ${x.trackTitle} ${x.topicTitle}`.toLowerCase().includes(q)
        )
      : flattened;
    const totalItems = filtered.length;
    const pagination = makePagination(page, limit, totalItems);
    const offset = (pagination.page - 1) * limit;
    const items = filtered.slice(offset, offset + limit);
    return res.json({ items, pagination });
  } catch (e) {
    if (e?.code === "ER_NO_SUCH_TABLE") return res.json({ items: [], pagination: makePagination(page, limit, 0) });
    return next(e);
  }
}

export async function assessInstructorProjectSubmission(req, res, next) {
  const trackId = Number(req.params.id);
  const enrollmentId = Number(req.params.enrollmentId);
  const topicIndex = Number(req.params.topicIndex);
  if (!Number.isFinite(trackId) || !Number.isFinite(enrollmentId) || !Number.isFinite(topicIndex)) {
    return res.status(400).json({ message: "Invalid ids" });
  }
  try {
    const ownRows = await query(
      `SELECT te.id as enrollmentId, te.learner_id as learnerId, te.topic_state as topicState,
              t.id as trackId, t.title as trackTitle, t.curriculum, t.instructor_id as instructorId
       FROM track_enrollments te
       JOIN tracks t ON t.id = te.track_id
       WHERE te.id = ? AND te.track_id = ? LIMIT 1`,
      [enrollmentId, trackId]
    );
    if (!ownRows.length) return res.status(404).json({ message: "Submission not found" });
    const row = ownRows[0];
    if (req.user.role !== "admin" && Number(row.instructorId) !== Number(req.user.id)) return res.status(403).json({ message: "Forbidden" });
    const topicState = parseJsonMaybe(row.topicState, []);
    const curriculum = normalizeCurriculum(parseJsonArray(row.curriculum), []);
    const topic = topicState[topicIndex];
    if (!topic) return res.status(404).json({ message: "Topic submission not found" });
    const topicTitle = String(curriculum?.[topicIndex]?.title || topic.title || `Topic ${topicIndex + 1}`);
    const requirement = String(curriculum?.[topicIndex]?.projectBrief || curriculum?.[topicIndex]?.title || topicTitle);
    const submissionText = [
      `Track: ${row.trackTitle}`,
      `Topic: ${topicTitle}`,
      `Requirement: ${requirement}`,
      `Project URL: ${String(topic.projectUrl || "")}`,
      `Code Snippet:\n${String(topic.codeSnippet || "")}`
    ].join("\n");

    const submittedProjectUrl = String(topic.projectUrl || "").trim();
    let review = null;
    try {
      review = await aiService.reviewProjectCode({
        githubUrl: submittedProjectUrl || undefined,
        description: submissionText,
        requirement,
        topic: topicTitle
      });
    } catch (reviewErr) {
      // Keep project assessment functional even when repository URL fetch/review fails.
      review = await aiService.reviewProjectCode({
        description: submissionText,
        requirement,
        topic: topicTitle
      });
    }
    const grade = await aiService.autoGradeProject({
      rubric: [
        "Requirement fit",
        "Technical correctness",
        "Code quality",
        "Documentation",
        "Project completeness"
      ],
      projectMeta: {
        trackId,
        enrollmentId,
        topicIndex,
        topicTitle,
        projectUrl: String(topic.projectUrl || "")
      },
      topic: topicTitle,
      requirement
    });
    const reviewPayload = normalizeJson(review?.payload || review) || {};
    const gradePayload = normalizeJson(grade?.payload || grade) || {};
    const overallPercent =
      Number(gradePayload?.overallPercent || 0) ||
      Math.round(
        (Number(gradePayload?.technicalScore || 0) +
          Number(gradePayload?.cleanCodeScore || 0) +
          Number(gradePayload?.documentationScore || 0) +
          Number(gradePayload?.innovationScore || 0)) / 4
      );
    try {
      await query(
        "INSERT INTO project_scores (project_id, technical_score, clean_code_score, documentation_score, innovation_score, recommendation) VALUES (?, ?, ?, ?, ?, ?)",
        [
          null,
          Number(gradePayload?.technicalScore || 0),
          Number(gradePayload?.cleanCodeScore || 0),
          Number(gradePayload?.documentationScore || 0),
          Number(gradePayload?.innovationScore || 0),
          String(gradePayload?.recommendation || "")
        ]
      );
    } catch {}

    // Persist AI assessment inside topic state so certificate and instructor views can use project score later.
    const nextTopicState = Array.isArray(topicState) ? [...topicState] : [];
    const prevPa = topic.projectAssessment && typeof topic.projectAssessment === "object" ? { ...topic.projectAssessment } : {};
    const keepManual =
      String(prevPa.scoreSource || "") === "manual" &&
      Number.isFinite(Number(prevPa.instructorProjectPercent)) &&
      Number(prevPa.instructorProjectPercent) >= 0 &&
      Number(prevPa.instructorProjectPercent) <= 100;
    const merged = {
      assessedAt: new Date().toISOString(),
      review: reviewPayload,
      grade: { ...gradePayload, overallPercent },
      overallPercent,
      aiComment:
        String(gradePayload?.comment || "").trim() ||
        String(reviewPayload?.finalSummary || "").trim() ||
        "Project analyzed successfully."
    };
    if (keepManual) {
      merged.scoreSource = "manual";
      merged.instructorProjectPercent = Math.round(Number(prevPa.instructorProjectPercent));
      merged.instructorMarkedAt = prevPa.instructorMarkedAt || new Date().toISOString();
    } else {
      merged.scoreSource = "ai";
    }
    const nextPa = { ...prevPa, ...merged };
    if (!keepManual) {
      delete nextPa.instructorProjectPercent;
      delete nextPa.instructorMarkedAt;
    }
    nextTopicState[topicIndex] = {
      ...(nextTopicState[topicIndex] || {}),
      projectAssessment: nextPa
    };
    await query("UPDATE track_enrollments SET topic_state = ? WHERE id = ?", [JSON.stringify(nextTopicState), enrollmentId]);

    return res.json({
      trackId,
      enrollmentId,
      topicIndex,
      topicTitle,
      projectUrl: String(topic.projectUrl || ""),
      codeSnippet: String(topic.codeSnippet || ""),
      review: reviewPayload,
      grade: { ...gradePayload, overallPercent },
      aiComment:
        String(gradePayload?.comment || "").trim() ||
        String(reviewPayload?.finalSummary || "").trim() ||
        "Project analyzed successfully."
    });
  } catch (e) {
    return next(e);
  }
}

export async function setInstructorProjectScoreOverride(req, res, next) {
  const trackId = Number(req.params.id);
  const enrollmentId = Number(req.params.enrollmentId);
  const topicIndex = Number(req.params.topicIndex);
  const useAiScore = req.body?.useAiScore === true;
  const manualPercent = req.body?.manualPercent;
  if (!Number.isFinite(trackId) || !Number.isFinite(enrollmentId) || !Number.isFinite(topicIndex)) {
    return res.status(400).json({ message: "Invalid ids" });
  }
  try {
    const rows = await query(
      `SELECT te.id as enrollmentId, te.topic_state as topicState, t.instructor_id as instructorId
       FROM track_enrollments te
       JOIN tracks t ON t.id = te.track_id
       WHERE te.id = ? AND te.track_id = ? LIMIT 1`,
      [enrollmentId, trackId]
    );
    if (!rows.length) return res.status(404).json({ message: "Enrollment not found" });
    if (req.user.role !== "admin" && Number(rows[0].instructorId) !== Number(req.user.id)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    const topicState = parseJsonMaybe(rows[0].topicState, []);
    const topic = topicState[topicIndex];
    if (!topic) return res.status(404).json({ message: "Topic not found" });
    const prev = topic.projectAssessment && typeof topic.projectAssessment === "object" ? topic.projectAssessment : {};
    let nextPa = { ...prev };
    if (useAiScore) {
      delete nextPa.instructorProjectPercent;
      delete nextPa.instructorMarkedAt;
      nextPa.scoreSource = "ai";
    } else {
      const v = Number(manualPercent);
      if (!Number.isFinite(v) || v < 0 || v > 100) {
        return res.status(400).json({ message: "manualPercent must be a number from 0 to 100 (or send useAiScore: true)" });
      }
      nextPa.instructorProjectPercent = Math.round(v);
      nextPa.scoreSource = "manual";
      nextPa.instructorMarkedAt = new Date().toISOString();
    }
    const nextTopicState = Array.isArray(topicState) ? [...topicState] : [];
    nextTopicState[topicIndex] = { ...(nextTopicState[topicIndex] || {}), projectAssessment: nextPa };
    await query("UPDATE track_enrollments SET topic_state = ? WHERE id = ?", [JSON.stringify(nextTopicState), enrollmentId]);
    const eff = effectiveProjectPercentFromTopic(nextTopicState[topicIndex]);
    return res.json({
      ok: true,
      scoreSource: nextPa.scoreSource || "ai",
      effectiveProjectPercent: eff,
      projectAssessment: nextPa
    });
  } catch (e) {
    return next(e);
  }
}

export async function getTrackQuizSubmissionDetail(req, res, next) {
  const trackId = Number(req.params.id);
  const attemptId = Number(req.params.attemptId);
  if (!Number.isFinite(trackId) || !Number.isFinite(attemptId)) return res.status(400).json({ message: "Invalid ids" });
  try {
    const owns = await query("SELECT id FROM tracks WHERE id = ? AND instructor_id = ? LIMIT 1", [trackId, req.user.id]);
    if (!owns.length && req.user.role !== "admin") return res.status(404).json({ message: "Track not found" });
    const rows = await query(
      `SELECT qa.id, qa.quiz_content_id as quizContentId, qa.answers, qa.status, qa.quiz_score as quizScore, qa.project_score as projectScore,
              qa.total_score as totalScore, qa.started_at as startedAt, qa.submitted_at as submittedAt,
              q.payload as quizPayload, u.name as learnerName, u.email as learnerEmail
       FROM quiz_attempts qa
       JOIN ai_generated_contents q ON q.id = qa.quiz_content_id
       JOIN users u ON u.id = qa.learner_id
       WHERE qa.id = ? AND qa.track_id = ?
       LIMIT 1`,
      [attemptId, trackId]
    );
    if (!rows.length) return res.status(404).json({ message: "Quiz submission not found" });
    const row = rows[0];
    const answers = parseJsonMaybe(row.answers, {}) || {};
    const payload = parseJsonObject(row.quizPayload) || {};
    const quiz = parseJsonObject(payload.payload) || payload || {};
    const sections = Array.isArray(quiz.sections) && quiz.sections.length
      ? quiz.sections
      : [{ sectionId: 1, title: "Section 1", questions: normalizeQuizQuestions(quiz) }];
    let globalIndexCursor = 0;
    const sectionsWithMarks = sections.map((section) => {
      const questions = Array.isArray(section.questions) ? section.questions : [];
      let earned = 0;
      let max = 0;
      const mapped = questions.map((q, idx) => {
        const globalIndex = globalIndexCursor + idx;
        const marks = Number(q?.marks || 10);
        max += marks;
        const answerKey = Object.keys(answers).find((k) => Number(k) === globalIndex);
        const learnerAnswer = answerKey != null ? answers[answerKey] : null;
        let got = 0;
        if (q?.type === "mcq") {
          if (String(learnerAnswer || "").trim() && String(learnerAnswer).trim() === String(q.correctAnswer || "").trim()) got = marks;
        } else if (q?.type === "open") {
          if (String(learnerAnswer || "").trim()) got = marks * 0.7;
        } else if (q?.type === "coding") {
          const code = String(learnerAnswer || "");
          const hasClass = /class\s+\w+/i.test(code);
          const hasMain = /public\s+static\s+void\s+main/i.test(code);
          if (hasClass && hasMain) got = marks * 0.8;
        }
        earned += got;
        return {
          type: q?.type || "mcq",
          question: q?.question || "",
          correctAnswer: q?.correctAnswer || "",
          expectedAnswer: q?.expectedAnswer || "",
          learnerAnswer: learnerAnswer ?? "",
          marks,
          earned: Number(got.toFixed(2))
        };
      });
      globalIndexCursor += questions.length;
      return {
        sectionId: section.sectionId || null,
        title: section.title || "Section",
        type: section.type || "mixed",
        earned: Number(earned.toFixed(2)),
        max,
        questions: mapped
      };
    });
    return res.json({
      id: row.id,
      learnerName: row.learnerName,
      learnerEmail: row.learnerEmail,
      status: row.status,
      quizScore: Number(row.quizScore || 0),
      projectScore: Number(row.projectScore || 0),
      totalScore: Number(row.totalScore || 0),
      startedAt: row.startedAt,
      submittedAt: row.submittedAt,
      sections: sectionsWithMarks
    });
  } catch (e) {
    if (e?.code === "ER_NO_SUCH_TABLE") return res.status(404).json({ message: "Quiz submission not found" });
    return next(e);
  }
}

export async function listTrackCompletionRequests(req, res, next) {
  const trackId = Number(req.params.id);
  if (!Number.isFinite(trackId)) return res.status(400).json({ message: "Invalid track id" });
  try {
    const rows = await query(
      `SELECT te.id as enrollmentId, te.learner_id as learnerId, te.progress_percent as progressPercent, te.certificate_status as certificateStatus,
              te.completed_at as completedAt, u.name as learnerName, u.email as learnerEmail
       FROM track_enrollments te
       JOIN tracks t ON t.id = te.track_id
       JOIN users u ON u.id = te.learner_id
       WHERE te.track_id = ? AND t.instructor_id = ? AND te.status = 'completed'
       ORDER BY te.completed_at DESC`,
      [trackId, req.user.id]
    );
    return res.json({ items: rows.map((r) => ({ ...r, progressPercent: Number(r.progressPercent || 0) })) });
  } catch (e) {
    return next(e);
  }
}

export async function listInstructorCertificateRequests(req, res, next) {
  const page = toPositiveInt(req.query.page, 1);
  const limit = Math.min(toPositiveInt(req.query.limit, 20), 100);
  const status = String(req.query.status || "").trim().toLowerCase();
  const q = String(req.query.q || "").trim();
  try {
    const where = ["te.status = 'completed'"];
    const params = [];
    if (req.user.role !== "admin") {
      where.push("t.instructor_id = ?");
      params.push(req.user.id);
    }
    if (status) {
      where.push("te.certificate_status = ?");
      params.push(status);
    }
    if (q) {
      where.push("(u.name LIKE ? OR u.email LIKE ? OR t.title LIKE ?)");
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    const whereSql = `WHERE ${where.join(" AND ")}`;

    const countRows = await query(
      `SELECT COUNT(*) as c
       FROM track_enrollments te
       JOIN tracks t ON t.id = te.track_id
       JOIN users u ON u.id = te.learner_id
       ${whereSql}`,
      params
    );
    const totalItems = Number(countRows?.[0]?.c || 0);
    const pagination = makePagination(page, limit, totalItems);
    const offset = (pagination.page - 1) * limit;

    const rows = await query(
      `SELECT te.id as enrollmentId, te.track_id as trackId, te.learner_id as learnerId,
              te.progress_percent as progressPercent, te.topic_state as topicState,
              te.certificate_status as certificateStatus, te.completed_at as completedAt,
              t.title as trackTitle, t.pass_mark as passMark,
              u.name as learnerName, u.email as learnerEmail,
              COALESCE(MAX(qa.total_score), 0) as bestQuizScore,
              COUNT(qa.id) as quizAttempts
       FROM track_enrollments te
       JOIN tracks t ON t.id = te.track_id
       JOIN users u ON u.id = te.learner_id
       LEFT JOIN quiz_attempts qa ON qa.track_id = te.track_id AND qa.learner_id = te.learner_id AND qa.status IN ('passed','failed','timed_out')
       ${whereSql}
       GROUP BY te.id, te.track_id, te.learner_id, te.progress_percent, te.topic_state, te.certificate_status, te.completed_at,
                t.title, t.pass_mark, u.name, u.email
       ORDER BY te.completed_at DESC, te.id DESC
       LIMIT ${limit} OFFSET ${offset}`,
      params
    );

    const items = rows.map((r) => {
      const topics = parseJsonMaybe(r.topicState, []);
      const completedTopics = Array.isArray(topics) ? topics.filter((x) => x?.completed).length : 0;
      const totalTopics = Array.isArray(topics) ? topics.length : 0;
      const topicProjectScores = Array.isArray(topics)
        ? topics.map((x) => effectiveProjectPercentFromTopic(x)).filter((n) => Number.isFinite(n) && n > 0)
        : [];
      const bestProjectScore = topicProjectScores.length ? Math.max(...topicProjectScores) : 0;
      const overallForCertificate = Math.round(Number(r.bestQuizScore || 0) * 0.7 + Number(bestProjectScore || 0) * 0.3);
      return {
        ...r,
        progressPercent: Number(r.progressPercent || 0),
        bestQuizScore: Number(r.bestQuizScore || 0),
        bestProjectScore: Number(bestProjectScore || 0),
        overallForCertificate,
        quizAttempts: Number(r.quizAttempts || 0),
        passMark: Number(r.passMark || 70),
        completedTopics,
        totalTopics,
        eligibleByScore: Number(overallForCertificate || 0) >= Number(r.passMark || 70),
        scoreWeighting: { quizPercent: 70, projectPercent: 30 }
      };
    });
    return res.json({ items, pagination });
  } catch (e) {
    if (e?.code === "ER_NO_SUCH_TABLE") return res.json({ items: [], pagination: makePagination(page, limit, 0) });
    return next(e);
  }
}

export async function reviewCertificateRequest(req, res, next) {
  const trackId = Number(req.params.id);
  const enrollmentId = Number(req.params.enrollmentId);
  const approve = req.body?.approve !== false;
  if (!Number.isFinite(trackId) || !Number.isFinite(enrollmentId)) return res.status(400).json({ message: "Invalid ids" });
  try {
    const rows = await query(
      `SELECT te.id, te.learner_id as learnerId, t.instructor_id as instructorId
       FROM track_enrollments te
       JOIN tracks t ON t.id = te.track_id
       WHERE te.id = ? AND te.track_id = ? LIMIT 1`,
      [enrollmentId, trackId]
    );
    if (!rows.length) return res.status(404).json({ message: "Enrollment not found" });
    const enrollmentRow = rows[0];
    const learnerId = Number(enrollmentRow.learnerId ?? enrollmentRow.learner_id);
    const instructorId = Number(enrollmentRow.instructorId ?? enrollmentRow.instructor_id);
    if (!Number.isFinite(learnerId)) return res.status(500).json({ message: "Enrollment row missing learner id" });
    if (Number(instructorId) !== Number(req.user.id) && req.user.role !== "admin") return res.status(403).json({ message: "Forbidden" });
    let certificateScoreSummary = null;
    if (approve) {
      const scoreRows = await query(
        `SELECT COALESCE(MAX(total_score),0) as bestQuiz, te.topic_state as topicState, t.pass_mark as passMark
         FROM track_enrollments te
         JOIN tracks t ON t.id = te.track_id
         LEFT JOIN quiz_attempts qa ON qa.track_id = te.track_id AND qa.learner_id = te.learner_id AND qa.status IN ('passed','failed','timed_out')
         WHERE te.id = ? AND te.track_id = ?
         GROUP BY te.id, te.topic_state, t.pass_mark`,
        [enrollmentId, trackId]
      );
      const scoreRow = scoreRows?.[0] || {};
      const topics = parseJsonMaybe(scoreRow.topicState, []);
      const topicProjectScores = Array.isArray(topics)
        ? topics.map((x) => effectiveProjectPercentFromTopic(x)).filter((n) => Number.isFinite(n) && n > 0)
        : [];
      const bestProjectScore = topicProjectScores.length ? Math.max(...topicProjectScores) : 0;
      const bestQuizScore = Number(scoreRow.bestQuiz || 0);
      const overallForCertificate = Math.round(bestQuizScore * 0.7 + Number(bestProjectScore || 0) * 0.3);
      const passMark = Number(scoreRow.passMark || 70);
      certificateScoreSummary = {
        bestQuizScore,
        bestProjectScore: Number(bestProjectScore || 0),
        overallForCertificate,
        passMark,
        scoreWeighting: { quizPercent: 70, projectPercent: 30 }
      };
      if (overallForCertificate < passMark) {
        return res.status(400).json({
          message: `Learner does not meet certificate threshold yet (overall ${overallForCertificate}% < pass mark ${passMark}%).`,
          ...certificateScoreSummary
        });
      }
    }

    const nextStatus = approve ? "approved" : "rejected";
    await query("UPDATE track_enrollments SET certificate_status = ? WHERE id = ?", [nextStatus, enrollmentId]);
    if (approve) {
      await query(
        `INSERT IGNORE INTO certificates (learner_id, certificate_id, unique_hash_id)
         VALUES (?, ?, SHA2(CONCAT(?, '-', ?, '-', NOW()), 256))`,
        [learnerId, `TRK-${trackId}-${learnerId}`, trackId, learnerId]
      );
    }
    return res.json({ ok: true, certificateStatus: nextStatus, ...(certificateScoreSummary || {}) });
  } catch (e) {
    return next(e);
  }
}

export async function createOpportunity(req, res, next) {
  const { title, company, companyIntro = "", location, type, description = "", postMode = "manual", tags = [], applicationForm = null } = req.body || {};
  if (!title || !company || !location || !type) return res.status(400).json({ message: "title, company, location, type are required" });
  const normalizedPostMode = String(postMode || "manual").toLowerCase() === "ai" ? "ai" : "manual";
  const normalizedTags = Array.isArray(tags) ? tags : [];
  const generatedApplicationForm = Array.isArray(applicationForm) && applicationForm.length
    ? applicationForm
    : buildApplicationFormFromOpportunity({ title, description, tags: normalizedTags });
  try {
    let result;
    try {
      result = await query(
        "INSERT INTO opportunities (employer_id, title, company, company_intro, location, type, description, post_mode, status, tags, application_form) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)",
        [
          req.user.id,
          String(title).trim(),
          String(company).trim(),
          String(companyIntro || "").trim(),
          String(location).trim(),
          String(type).trim(),
          String(description || "").trim(),
          normalizedPostMode,
          JSON.stringify(normalizedTags),
          JSON.stringify(generatedApplicationForm)
        ]
      );
    } catch (err) {
      if (err?.code === "ER_BAD_FIELD_ERROR") {
        result = await query(
          "INSERT INTO opportunities (employer_id, title, company, company_intro, location, type, status, tags) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)",
          [
            req.user.id,
            String(title).trim(),
            String(company).trim(),
            String(companyIntro || "").trim(),
            String(location).trim(),
            String(type).trim(),
            JSON.stringify(normalizedTags)
          ]
        );
      } else {
        throw err;
      }
    }
    return res.status(201).json({ id: result.insertId });
  } catch (e) {
    return next(e);
  }
}

export async function myOpportunities(req, res, next) {
  const page = toPositiveInt(req.query.page, 1);
  const limit = Math.min(toPositiveInt(req.query.limit, 10), 50);
  try {
    const countRows = await query("SELECT COUNT(*) as c FROM opportunities WHERE employer_id = ?", [req.user.id]);
    const totalItems = Number(countRows?.[0]?.c || 0);
    const pagination = makePagination(page, limit, totalItems);
    const offset = (pagination.page - 1) * limit;
    let items;
    try {
      items = await query(
        `SELECT o.id, o.title, o.company, o.company_intro as companyIntro, o.location, o.type, o.description, o.post_mode as postMode, o.tags, o.application_form as applicationForm, o.created_at as createdAt,
                o.status,
                COUNT(DISTINCT ov.id) as viewCount,
                COUNT(DISTINCT oa.id) as appliedCount
         FROM opportunities o
         LEFT JOIN opportunity_views ov ON ov.opportunity_id = o.id
         LEFT JOIN opportunity_applications oa ON oa.opportunity_id = o.id
         WHERE o.employer_id = ?
         GROUP BY o.id, o.title, o.company, o.company_intro, o.location, o.type, o.description, o.post_mode, o.tags, o.application_form, o.status, o.created_at
         ORDER BY o.id DESC
         LIMIT ${limit} OFFSET ${offset}`,
        [req.user.id]
      );
    } catch (err) {
      if (err?.code === "ER_BAD_FIELD_ERROR") {
        items = await query(
          `SELECT o.id, o.title, o.company, o.location, o.type, o.tags, o.status, o.created_at as createdAt,
                  COUNT(DISTINCT ov.id) as viewCount,
                  COUNT(DISTINCT oa.id) as appliedCount
           FROM opportunities o
           LEFT JOIN opportunity_views ov ON ov.opportunity_id = o.id
           LEFT JOIN opportunity_applications oa ON oa.opportunity_id = o.id
           WHERE o.employer_id = ?
           GROUP BY o.id, o.title, o.company, o.location, o.type, o.tags, o.status, o.created_at
           ORDER BY o.id DESC
           LIMIT ${limit} OFFSET ${offset}`,
          [req.user.id]
        );
      } else {
        throw err;
      }
    }
    const normalized = items.map((o) => ({
      ...o,
      postMode: o.postMode || "manual",
      viewCount: Number(o.viewCount || 0),
      appliedCount: Number(o.appliedCount || 0),
      tags: parseJsonArray(o.tags),
      applicationForm: parseJsonArray(o.applicationForm),
      companyIntro: String(o.companyIntro || "")
    }));
    return res.json({ items: normalized, pagination });
  } catch (e) {
    return next(e);
  }
}

export async function applyToOpportunity(req, res, next) {
  const id = Number(req.params.id);
  const coverLetter = String(req.body?.coverLetter || "").trim();
  const rawAnswers = req.body?.answers;
  const answers =
    (typeof rawAnswers === "string" ? parseJsonObject(rawAnswers) : parseJsonObject(rawAnswers)) || {};
  if (!Number.isFinite(id)) return res.status(400).json({ message: "Invalid id" });
  try {
    const exists = await query("SELECT id, status, application_form as applicationForm FROM opportunities WHERE id = ? LIMIT 1", [id]);
    if (!exists.length) return res.status(404).json({ message: "Opportunity not found" });
    if (String(exists[0].status || "approved") !== "approved") {
      return res.status(400).json({ message: "Opportunity is not open for applications yet" });
    }
    const form = parseJsonArray(exists[0].applicationForm);
    for (const field of form) {
      if (!field?.required) continue;
      const key = String(field.key || "");
      if (!key) continue;
      const value = answers[key];
      if (value == null || String(value).trim() === "") {
        return res.status(400).json({ message: `Missing required answer: ${field.label || key}` });
      }
    }
    const cvFile = req.files?.cv?.[0] || null;
    const coverLetterFile = req.files?.coverLetterFile?.[0] || null;
    const cvText = (await extractUploadText(cvFile)).trim();
    const coverLetterFileText = (await extractUploadText(coverLetterFile)).trim();
    const mergedCoverLetter = [coverLetter, coverLetterFileText].filter(Boolean).join("\n\n").trim();
    await query(
      "INSERT INTO opportunity_applications (opportunity_id, applicant_id, cover_letter, application_answers, cv_file_name, cv_text, cover_letter_file_name) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [
        id,
        req.user.id,
        mergedCoverLetter || null,
        JSON.stringify(answers),
        cvFile?.originalname || null,
        cvText || null,
        coverLetterFile?.originalname || null
      ]
    );
    return res.status(201).json({ ok: true });
  } catch (e) {
    if (e?.code === "ER_BAD_FIELD_ERROR") {
      await query(
        "INSERT INTO opportunity_applications (opportunity_id, applicant_id, cover_letter) VALUES (?, ?, ?)",
        [id, req.user.id, coverLetter || null]
      );
      return res.status(201).json({ ok: true });
    }
    if (e?.code === "ER_DUP_ENTRY") return res.status(409).json({ message: "Already applied" });
    return next(e);
  }
}

export async function trackOpportunityView(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ message: "Invalid id" });
  try {
    await query("INSERT INTO opportunity_views (opportunity_id, viewer_id) VALUES (?, ?)", [id, req.user.id]);
    return res.json({ ok: true });
  } catch (e) {
    if (e?.code === "ER_NO_REFERENCED_ROW_2") return res.status(404).json({ message: "Opportunity not found" });
    return next(e);
  }
}

export async function listOpportunityCandidates(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ message: "Invalid id" });
  try {
    const owns = await query("SELECT id FROM opportunities WHERE id = ? AND employer_id = ? LIMIT 1", [id, req.user.id]);
    if (!owns.length && req.user.role !== "admin") return res.status(404).json({ message: "Opportunity not found" });
    const rows = await query(
      `SELECT oa.id, oa.applicant_id as applicantId, oa.cover_letter as coverLetter, oa.application_answers as applicationAnswers, oa.cv_file_name as cvFileName, oa.cv_text as cvText, oa.cover_letter_file_name as coverLetterFileName, oa.ai_analysis as aiAnalysis, oa.status, oa.ai_match_score as aiMatchScore,
              oa.employer_reply as employerReply, oa.created_at as createdAt,
              u.name, u.email, u.profile
       FROM opportunity_applications oa
       JOIN users u ON u.id = oa.applicant_id
       WHERE oa.opportunity_id = ?
       ORDER BY oa.created_at DESC`,
      [id]
    );
    return res.json({
      items: rows.map((r) => ({
        ...r,
        aiMatchScore: Number(r.aiMatchScore || 0),
        profile: parseJsonObject(r.profile) || {},
        applicationAnswers: parseJsonObject(r.applicationAnswers) || {},
        cvFileName: r.cvFileName || "",
        cvText: String(r.cvText || ""),
        coverLetterFileName: r.coverLetterFileName || "",
        aiAnalysis: parseJsonObject(r.aiAnalysis) || null
      }))
    });
  } catch (e) {
    if (e?.code === "ER_NO_SUCH_TABLE") return res.json({ items: [] });
    return next(e);
  }
}

export async function aiMatchCandidate(req, res, next) {
  const opportunityId = Number(req.params.id);
  const applicationId = Number(req.params.applicationId);
  if (!Number.isFinite(opportunityId) || !Number.isFinite(applicationId)) return res.status(400).json({ message: "Invalid ids" });
  try {
    const oppRows = await query("SELECT id, tags FROM opportunities WHERE id = ? AND employer_id = ? LIMIT 1", [
      opportunityId,
      req.user.id
    ]);
    if (!oppRows.length && req.user.role !== "admin") return res.status(404).json({ message: "Opportunity not found" });
    const appRows = await query(
      `SELECT oa.id, oa.cover_letter as coverLetter, oa.cv_text as cvText, oa.application_answers as applicationAnswers, u.profile
       FROM opportunity_applications oa
       JOIN users u ON u.id = oa.applicant_id
       WHERE oa.id = ? AND oa.opportunity_id = ? LIMIT 1`,
      [applicationId, opportunityId]
    );
    if (!appRows.length) return res.status(404).json({ message: "Application not found" });
    const tags = parseJsonArray(oppRows[0].tags);
    const profile = parseJsonObject(appRows[0].profile) || {};
    const answers = parseJsonObject(appRows[0].applicationAnswers) || {};
    const coverWithAnswers = `${appRows[0].coverLetter || ""}\n${appRows[0].cvText || ""}\n${Object.entries(answers)
      .map(([k, v]) => `${k}: ${String(v ?? "")}`)
      .join("\n")}`;
    const score = computeCandidateMatchScore(tags, profile, coverWithAnswers);
    const candidateExpectedSalary = Number(answers.salaryExpectation || 0);
    const recommendedSalaryRange = candidateExpectedSalary > 0
      ? {
          min: Math.round(candidateExpectedSalary * 0.9),
          max: Math.round(candidateExpectedSalary * 1.2)
        }
      : null;
    const aiPayload = await aiService.matchCandidates({
      applicants: [
        {
          name: "candidate",
          profile,
          answers,
          cvText: String(appRows[0].cvText || ""),
          coverLetter: String(appRows[0].coverLetter || ""),
          tags
        }
      ]
    });
    const ranked = Array.isArray(aiPayload?.payload?.ranked) ? aiPayload.payload.ranked : [];
    const aiSuggestion = ranked[0]?.rationale || "Candidate shows relevant signals for this opportunity.";
    const aiAnalysis = {
      analyzedAt: new Date().toISOString(),
      score,
      suggestion: aiSuggestion,
      candidateExpectedSalary: candidateExpectedSalary || null,
      recommendedSalaryRange,
      tagsMatched: tags.slice(0, 6).filter((t) => coverWithAnswers.toLowerCase().includes(String(t).toLowerCase())),
      tagsTotal: tags.slice(0, 6).length,
      strengths: tags.slice(0, 3).filter((t) => coverWithAnswers.toLowerCase().includes(String(t).toLowerCase())),
      improvementAreas: tags.filter((t) => !coverWithAnswers.toLowerCase().includes(String(t).toLowerCase())).slice(0, 3)
    };
    await query("UPDATE opportunity_applications SET ai_match_score = ?, ai_analysis = ? WHERE id = ?", [
      score,
      JSON.stringify(aiAnalysis),
      applicationId
    ]);
    return res.json({ score, analysis: aiAnalysis });
  } catch (e) {
    return next(e);
  }
}

export async function replyOpportunityCandidate(req, res, next) {
  const opportunityId = Number(req.params.id);
  const applicationId = Number(req.params.applicationId);
  const employerReply = String(req.body?.employerReply || "").trim();
  const status = String(req.body?.status || "reviewed").trim().toLowerCase();
  const useAiEmail = req.body?.useAiEmail !== false; // default true
  const startDate = req.body?.startDate != null ? String(req.body.startDate).trim() : "";
  const nextStep = req.body?.nextStep != null ? String(req.body.nextStep).trim() : "";
  if (!Number.isFinite(opportunityId) || !Number.isFinite(applicationId)) return res.status(400).json({ message: "Invalid ids" });
  try {
    const owns = await query("SELECT id FROM opportunities WHERE id = ? AND employer_id = ? LIMIT 1", [opportunityId, req.user.id]);
    if (!owns.length && req.user.role !== "admin") return res.status(404).json({ message: "Opportunity not found" });
    let finalReply = employerReply || "";
    let finalSubject = null;
    try {
      const mailRows = await query(
        `SELECT u.email, u.name, o.title as opportunityTitle, o.company
         FROM opportunity_applications oa
         JOIN users u ON u.id = oa.applicant_id
         JOIN opportunities o ON o.id = oa.opportunity_id
         WHERE oa.id = ? AND oa.opportunity_id = ?
         LIMIT 1`,
        [applicationId, opportunityId]
      );
      const mailTarget = mailRows?.[0];
      if (mailTarget?.email) {
        const subjectDefault = `Update on your application: ${mailTarget.opportunityTitle}`;
        if (useAiEmail) {
          const ai = await aiService.generateApplicationStatusEmail({
            applicantName: mailTarget.name,
            companyName: mailTarget.company,
            opportunityTitle: mailTarget.opportunityTitle,
            status,
            startDate,
            nextStep,
            customNote: employerReply
          });
          finalSubject = String(ai?.payload?.subject || subjectDefault);
          finalReply = String(ai?.payload?.text || employerReply || "");
        } else {
          finalSubject = subjectDefault;
          finalReply = employerReply || "";
        }
        await sendEmailSafe({ to: mailTarget.email, subject: finalSubject || subjectDefault, text: finalReply || "" });
      }
    } catch {
      // keep response success even if mail fails
    }
    await query(
      "UPDATE opportunity_applications SET employer_reply = ?, status = ? WHERE id = ? AND opportunity_id = ?",
      [finalReply ? String(finalReply).trim() : null, status || "reviewed", applicationId, opportunityId]
    );
    return res.json({ ok: true });
  } catch (e) {
    return next(e);
  }
}

export async function updateTrack(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ message: "Invalid id" });
  const { title, description, level, durationWeeks, category, skills, curriculum, passMark, certificateRequired, requiredLessonsCount } = req.body || {};
  try {
    const owns = await query("SELECT id FROM tracks WHERE id = ? AND instructor_id = ? LIMIT 1", [id, req.user.id]);
    if (!owns.length && req.user.role !== "admin") return res.status(404).json({ message: "Track not found" });
    const currentRows = await query("SELECT title, category, curriculum, skills FROM tracks WHERE id = ? LIMIT 1", [id]);
    const current = currentRows?.[0] || {};
    const nextTitle = title != null ? String(title).trim() : String(current.title || "Course");
    const inferred = await inferTrackMetaByTitleAI(nextTitle);
    const rawNextSkills = skills != null ? (Array.isArray(skills) ? skills : []) : parseJsonArray(current.skills);
    const nextSkills = Array.isArray(rawNextSkills)
      ? rawNextSkills.map((x) => String(x || "").trim()).filter(Boolean)
      : [];
    const effectiveSkills = nextSkills.length ? nextSkills : inferred.skills;
    const rawNextCategory = category != null ? String(category).trim() : "";
    const existingCategory = String(current.category || "").trim();
    const effectiveCategory = rawNextCategory || existingCategory || inferred.category;
    const baseCurriculum = curriculum != null
      ? normalizeCurriculum(curriculum, effectiveSkills)
      : normalizeCurriculum(parseJsonArray(current.curriculum), effectiveSkills);
    const requestedLessons = requiredLessonsCount != null ? Math.max(1, Number(requiredLessonsCount)) : null;
    const aiCurriculum = await ensureCurriculumFromTitleAI({
      curriculum: baseCurriculum,
      title: nextTitle,
      requiredCount: requestedLessons
    });
    const nextCurriculum = requestedLessons
      ? expandCurriculumToRequiredCount(aiCurriculum, requestedLessons, nextTitle)
      : aiCurriculum;
    await query(
      "UPDATE tracks SET title = COALESCE(?, title), description = COALESCE(?, description), cover_image_url = COALESCE(?, cover_image_url), level = COALESCE(?, level), duration_weeks = COALESCE(?, duration_weeks), category = COALESCE(?, category), skills = COALESCE(?, skills), curriculum = COALESCE(?, curriculum), pass_mark = COALESCE(?, pass_mark), certificate_required = COALESCE(?, certificate_required), required_lessons_count = COALESCE(?, required_lessons_count) WHERE id = ?",
      [
        title != null ? String(title).trim() : null,
        description != null ? String(description).trim() : null,
        (title != null || category != null)
          ? buildTrackCoverImageUrl(id, title != null ? String(title).trim() : "Track", effectiveCategory || "General")
          : null,
        level != null ? String(level) : null,
        durationWeeks != null ? Number(durationWeeks) : null,
        effectiveCategory || null,
        JSON.stringify(effectiveSkills),
        JSON.stringify(nextCurriculum),
        passMark != null ? Number(passMark) : null,
        certificateRequired != null ? (certificateRequired ? 1 : 0) : null,
        requestedLessons,
        id
      ]
    );
    return res.json({ ok: true });
  } catch (e) {
    return next(e);
  }
}

export async function normalizeTrackMetadata(req, res, next) {
  try {
    const isAdmin = req.user?.role === "admin";
    const normalizeAll = isAdmin && String(req.query?.all || "").trim() === "1";
    const rows = normalizeAll
      ? await query("SELECT id, instructor_id as instructorId, title, category, skills, cover_image_url as coverImageUrl FROM tracks ORDER BY id ASC")
      : await query(
          "SELECT id, instructor_id as instructorId, title, category, skills, cover_image_url as coverImageUrl FROM tracks WHERE instructor_id = ? ORDER BY id ASC",
          [req.user.id]
        );

    let scanned = 0;
    let updated = 0;
    const details = [];
    for (const row of rows) {
      scanned += 1;
      const currentSkills = parseJsonArray(row.skills);
      const currentCurriculumRows = await query("SELECT curriculum FROM tracks WHERE id = ? LIMIT 1", [Number(row.id)]);
      const currentCurriculum = parseJsonArray(currentCurriculumRows?.[0]?.curriculum);
      const aiMeta = await inferTrackMetaByTitleAI(row.title);
      const fallbackNormalized = normalizeTrackMetaForResponse({
        title: row.title,
        category: row.category,
        skills: currentSkills
      });
      const nextCategory = String(aiMeta?.category || fallbackNormalized.category || "General").trim() || "General";
      const nextSkills = Array.isArray(aiMeta?.skills) && aiMeta.skills.length
        ? aiMeta.skills
        : (Array.isArray(fallbackNormalized.skills) ? fallbackNormalized.skills : []);
      const nextCurriculum = await ensureCurriculumFromTitleAI({
        curriculum: normalizeCurriculum(currentCurriculum, nextSkills),
        title: row.title,
        requiredCount: currentCurriculum.length || null
      });
      const nextCover = buildTrackCoverImageUrl(Number(row.id), row.title, nextCategory);
      const prevCategory = String(row.category || "").trim();
      const prevSkillsJson = JSON.stringify(currentSkills);
      const nextSkillsJson = JSON.stringify(nextSkills);
      const prevCover = String(row.coverImageUrl || "").trim();
      const prevCurriculumJson = JSON.stringify(currentCurriculum);
      const nextCurriculumJson = JSON.stringify(nextCurriculum);
      const categoryChanged = prevCategory !== nextCategory;
      const skillsChanged = prevSkillsJson !== nextSkillsJson;
      const coverChanged = prevCover !== nextCover;
      const curriculumChanged = prevCurriculumJson !== nextCurriculumJson;
      if (!categoryChanged && !skillsChanged && !coverChanged && !curriculumChanged) continue;
      await query(
        "UPDATE tracks SET category = ?, skills = ?, cover_image_url = ?, curriculum = ? WHERE id = ?",
        [nextCategory, nextSkillsJson, nextCover, nextCurriculumJson, Number(row.id)]
      );
      updated += 1;
      if (details.length < 30) {
        details.push({
          id: Number(row.id),
          title: String(row.title || ""),
          category: { from: prevCategory, to: nextCategory, changed: categoryChanged },
          skillsChanged,
          coverUpdated: coverChanged,
          curriculumChanged
        });
      }
    }

    return res.json({
      ok: true,
      scope: normalizeAll ? "all_tracks" : "my_tracks",
      scanned,
      updated,
      details
    });
  } catch (e) {
    return next(e);
  }
}

export async function deleteTrack(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ message: "Invalid id" });
  try {
    const owns = await query("SELECT id FROM tracks WHERE id = ? AND instructor_id = ? LIMIT 1", [id, req.user.id]);
    if (!owns.length && req.user.role !== "admin") return res.status(404).json({ message: "Track not found" });
    await query("DELETE FROM tracks WHERE id = ?", [id]);
    return res.json({ ok: true });
  } catch (e) {
    return next(e);
  }
}

export async function updateOpportunity(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ message: "Invalid id" });
  const { title, company, companyIntro, location, type, description, postMode, tags } = req.body || {};
  const normalizedPostMode = postMode != null ? (String(postMode).toLowerCase() === "ai" ? "ai" : "manual") : null;
  try {
    const owns = await query("SELECT id FROM opportunities WHERE id = ? AND employer_id = ? LIMIT 1", [id, req.user.id]);
    if (!owns.length && req.user.role !== "admin") return res.status(404).json({ message: "Opportunity not found" });
    const nextStatus = req.user.role === "admin" ? null : "pending";
    try {
      await query(
        "UPDATE opportunities SET title = COALESCE(?, title), company = COALESCE(?, company), company_intro = COALESCE(?, company_intro), location = COALESCE(?, location), type = COALESCE(?, type), description = COALESCE(?, description), post_mode = COALESCE(?, post_mode), tags = COALESCE(?, tags), status = COALESCE(?, status) WHERE id = ?",
        [
          title != null ? String(title).trim() : null,
          company != null ? String(company).trim() : null,
          companyIntro != null ? String(companyIntro).trim() : null,
          location != null ? String(location).trim() : null,
          type != null ? String(type).trim() : null,
          description != null ? String(description).trim() : null,
          normalizedPostMode,
          tags != null ? JSON.stringify(Array.isArray(tags) ? tags : []) : null,
          nextStatus,
          id
        ]
      );
    } catch (err) {
      if (err?.code === "ER_BAD_FIELD_ERROR") {
        await query(
          "UPDATE opportunities SET title = COALESCE(?, title), company = COALESCE(?, company), location = COALESCE(?, location), type = COALESCE(?, type), tags = COALESCE(?, tags), status = COALESCE(?, status) WHERE id = ?",
          [
            title != null ? String(title).trim() : null,
            company != null ? String(company).trim() : null,
            location != null ? String(location).trim() : null,
            type != null ? String(type).trim() : null,
            tags != null ? JSON.stringify(Array.isArray(tags) ? tags : []) : null,
            nextStatus,
            id
          ]
        );
      } else {
        throw err;
      }
    }
    return res.json({ ok: true });
  } catch (e) {
    return next(e);
  }
}

export async function deleteOpportunity(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ message: "Invalid id" });
  try {
    const owns = await query("SELECT id FROM opportunities WHERE id = ? AND employer_id = ? LIMIT 1", [id, req.user.id]);
    if (!owns.length && req.user.role !== "admin") return res.status(404).json({ message: "Opportunity not found" });
    await query("DELETE FROM opportunities WHERE id = ?", [id]);
    return res.json({ ok: true });
  } catch (e) {
    return next(e);
  }
}

