import { useEffect, useMemo, useRef, useState } from "react";
import api from "../services/api";
import Spinner from "../components/ui/Spinner";
import Button from "../components/ui/Button";
import { useToast } from "../components/ui/Toast.jsx";
import { useLocation } from "react-router-dom";

/* ─────────────────────────────────────────────
   Inline SVG Icons
───────────────────────────────────────────── */
const Icons = {
  chevronDown: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><polyline points="6 9 12 15 18 9" /></svg>
  ),
  chevronUp: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><polyline points="18 15 12 9 6 15" /></svg>
  ),
  chevronLeft: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><polyline points="15 18 9 12 15 6" /></svg>
  ),
  arrowRight: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
  ),
  check: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><polyline points="20 6 9 17 4 12" /></svg>
  ),
  lock: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
  ),
  book: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" /><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" /></svg>
  ),
  play: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><polygon points="5 3 19 12 5 21 5 3" /></svg>
  ),
  code: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></svg>
  ),
  link: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>
  ),
  award: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><circle cx="12" cy="8" r="6" /><path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11" /></svg>
  ),
  clock: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
  ),
  checkCircle: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>
  ),
  list: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" /></svg>
  ),
};

/* ─────────────────────────────────────────────
   Progress Bar
───────────────────────────────────────────── */
const ProgressBar = ({ value, className = "" }) => (
  <div className={`h-1.5 w-full rounded-full bg-gray-200 ${className}`}>
    <div
      className="h-1.5 rounded-full bg-teal-600 transition-all duration-500"
      style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
    />
  </div>
);

function makeTrackCoverImageUrl(trackId, title, category = "General") {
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

/* ─────────────────────────────────────────────
   Checklist Sidebar
───────────────────────────────────────────── */
function ChecklistSidebar({ checklist, title = "Your Checklist" }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-teal-700">
          {Icons.list} {title}
        </div>
        <span className="text-teal-600">{open ? Icons.chevronUp : Icons.chevronDown}</span>
      </button>
      {open && (
        <div className="divide-y divide-gray-100 border-t border-gray-100">
          {checklist.map((item, i) => (
            <div
              key={i}
              className={`flex items-start gap-3 px-4 py-2.5 ${item.done ? "bg-teal-50/60" : "bg-white"}`}
            >
              <div className={`mt-0.5 flex-shrink-0 flex h-5 w-5 items-center justify-center rounded border-2 transition-colors ${item.done ? "border-teal-500 bg-teal-500" : "border-gray-300 bg-white"}`}>
                {item.done && <span className="text-white">{Icons.check}</span>}
              </div>
              <span className={`text-sm leading-snug ${item.done ? "text-teal-800 font-medium" : "text-gray-600"}`}>
                {item.label}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────
   Lesson code — expand minified one-line snippets + read comfortably
───────────────────────────────────────────── */
function formatLessonCodeDisplay(raw) {
  const s = String(raw ?? "").replace(/\r\n/g, "\n");
  const trimmed = s.trim();
  if (!trimmed) return "";

  const significantLines = trimmed.split("\n").filter((l) => l.trim());
  const longestLine = Math.max(0, ...significantLines.map((l) => l.trim().length));

  if (significantLines.length >= 5 && longestLine <= 104) return trimmed;
  if (significantLines.length >= 3 && longestLine <= 140 && trimmed.length < 3200) return trimmed;

  let one = trimmed.replace(/\s+/g, " ").trim();

  one = one.replace(/}\s*else\s*{/gi, "} else { ");
  one = one.replace(/\s*{\s*/g, " {\n");
  one = one.replace(/\s*}\s*/g, "\n}\n");

  one = one.replace(
    /;\s*(?=(?:public|private|protected|static|final|abstract|class|interface|enum|if|for|while|do|switch|return|import|package)\b)/gi,
    ";\n"
  );
  one = one.replace(/;\s*(?=(?:int|long|double|float|boolean|char|byte|short|void|String)\s)/gi, ";\n");

  const splitLines = one
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  let depth = 0;
  const out = [];
  for (const line of splitLines) {
    const t = line.trim();
    let indent = depth;
    if (/^}+/.test(t)) indent = Math.max(0, depth - 1);
    else if (/^\}\s*else\b/.test(t)) indent = Math.max(0, depth - 1);

    out.push(`${"    ".repeat(indent)}${t}`);
    const opens = (t.match(/{/g) || []).length;
    const closes = (t.match(/}/g) || []).length;
    depth = Math.max(0, depth + opens - closes);
  }
  return out.join("\n");
}

function splitExplanationParagraphs(text) {
  const t = String(text ?? "").trim();
  if (!t) return [];
  const chunks = t.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  if (chunks.length > 1) return chunks;
  const only = chunks[0] || "";
  if (only.length < 200) return [only];
  return only.split(/\.\s+/).filter(Boolean).map((p, i, arr) => {
    const fragment = p.trim();
    if (!fragment) return "";
    const endsSentence = /[.!?]$/.test(fragment);
    return endsSentence || i === arr.length - 1 ? fragment : `${fragment}.`;
  }).filter(Boolean);
}

const HIGHLIGHT_KEYWORD_RE =
  /\b(abstract|assert|async|await|boolean|break|byte|case|catch|char|class|const|continue|debugger|default|def|delete|do|double|elif|else|enum|export|extends|false|final|finally|float|for|from|function|goto|if|implements|import|instanceof|int|interface|lambda|let|long|native|new|none|null|package|pass|print|private|protected|public|raise|return|short|static|super|switch|synchronized|this|throw|throws|transient|true|try|typeof|undefined|var|void|volatile|while|with|yield|ArrayList|HashMap|List|Map|String|System|println|Math)\b/gi;

const HIGHLIGHT_SQL_RE =
  /\b(SELECT|FROM|WHERE|AND|OR|ORDER|BY|GROUP|HAVING|JOIN|INNER|LEFT|RIGHT|OUTER|ON|AS|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|INDEX|LIMIT|OFFSET|DISTINCT|COUNT|SUM|AVG|MAX|MIN|NULL|NOT|IN|LIKE|BETWEEN|CASE|WHEN|THEN|ELSE|END|WITH|UNION|ALL|PRIMARY|KEY|FOREIGN|REFERENCES)\b/gi;

function highlightCodeLine(line, langKey) {
  const l = String(langKey || "").toLowerCase();
  const keywordRe = l === "sql" ? HIGHLIGHT_SQL_RE : HIGHLIGHT_KEYWORD_RE;
  const tokenRe = new RegExp(
    `(\\/\\/[^\\n]*)|("[^"\\\\]*(?:\\\\.[^"\\\\]*)*"|'[^'\\\\]*(?:\\\\.[^'\\\\]*)*')|(${keywordRe.source})`,
    l === "sql" ? "gi" : "g"
  );

  const nodes = [];
  let last = 0;
  let m;
  while ((m = tokenRe.exec(line)) !== null) {
    if (m.index > last) {
      nodes.push(
        <span key={`plain-${last}`} className="text-slate-100">
          {line.slice(last, m.index)}
        </span>
      );
    }
    const full = m[0];
    if (m[1]) nodes.push(
      <span key={`cm-${m.index}`} className="text-slate-500 italic">
        {full}
      </span>
    );
    else if (m[2]) nodes.push(
      <span key={`str-${m.index}`} className="text-amber-200">
        {full}
      </span>
    );
    else if (m[3]) nodes.push(
      <span key={`kw-${m.index}`} className="font-semibold text-sky-300">
        {full}
      </span>
    );
    else nodes.push(
      <span key={`misc-${m.index}`} className="text-slate-100">
        {full}
      </span>
    );
    last = m.index + full.length;
  }
  if (last < line.length) {
    nodes.push(
      <span key={`tail-${last}`} className="text-slate-100">
        {line.slice(last)}
      </span>
    );
  }
  return nodes.length ? nodes : [<span key="empty" className="text-slate-100">{line}</span>];
}

function LessonCodeBlock({ code, language }) {
  const formatted = useMemo(() => formatLessonCodeDisplay(code), [code]);
  const langKey = String(language || "").toLowerCase();
  const useHl =
    langKey === "java" ||
    langKey === "javascript" ||
    langKey === "js" ||
    langKey === "typescript" ||
    langKey === "ts" ||
    langKey === "python" ||
    langKey === "py" ||
    langKey === "sql" ||
    langKey === "c" ||
    langKey === "cpp" ||
    langKey === "csharp";

  const lines = formatted.split("\n");

  return (
    <pre className="m-0 max-h-[min(520px,70vh)] overflow-auto whitespace-pre rounded-lg px-4 py-4 font-mono text-[15px] font-semibold leading-relaxed text-slate-100 sm:text-base sm:px-5">
      {lines.map((line, i) => (
        <span key={`ln-${i}`} className="block min-h-[1.6em]">
          {useHl ? highlightCodeLine(line, langKey) : line}
        </span>
      ))}
    </pre>
  );
}

/* ─────────────────────────────────────────────
   Inline formatting inside paragraphs (markdown-lite)
───────────────────────────────────────────── */
function LessonInlineRichText({ text }) {
  const raw = String(text ?? "");
  const segments = raw.split(/(`[^`]+`)/g);
  return segments.map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      const inner = part.slice(1, -1);
      return (
        <code
          key={`c-${i}`}
          className="rounded-md bg-slate-800 px-1.5 py-0.5 font-mono text-[0.88em] font-medium text-emerald-50 ring-1 ring-white/10"
        >
          {inner}
        </code>
      );
    }
    return <span key={`t-${i}`}>{part}</span>;
  });
}

/* ─────────────────────────────────────────────
   LESSON BODY — headings, fences, lists, inline code
───────────────────────────────────────────── */
function LessonBodyRenderer({ body }) {
  if (!body) return null;
  const lines = String(body).replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let paraBuf = [];
  let bulletBuf = [];
  let numberBuf = [];
  let inFence = false;
  let fenceLang = "";
  let fenceLines = [];

  const flushFence = (key) => {
    if (!fenceLines.length && fenceLang === "" && !inFence) return;
    const code = fenceLines.join("\n");
    fenceLines = [];
    fenceLang = "";
    inFence = false;
    if (!code.trim()) return;
    out.push(
      <div key={`fence-${key}`} className="my-6 overflow-hidden rounded-xl border border-slate-700 bg-[#0d1117] shadow-lg shadow-slate-900/30 ring-1 ring-white/5">
        {fenceLang ? (
          <div className="border-b border-slate-700/80 bg-slate-800/90 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {fenceLang}
          </div>
        ) : null}
        <pre className="max-h-[min(70vh,520px)] overflow-auto px-4 py-4 font-mono text-[13px] leading-relaxed text-slate-100">
          <code>{code}</code>
        </pre>
      </div>
    );
  };

  const flushPara = (key) => {
    if (!paraBuf.length) return;
    const text = paraBuf.join("\n").trim();
    if (text) {
      out.push(
        <p key={`p-${key}`} className="text-[17px] leading-[1.8] text-slate-800">
          <LessonInlineRichText text={text} />
        </p>
      );
    }
    paraBuf = [];
  };

  const flushBullets = (key) => {
    if (!bulletBuf.length) return;
    out.push(
      <ul key={`ul-${key}`} className="my-5 space-y-2.5 border-l-[3px] border-emerald-500 bg-emerald-50/50 py-3 pl-5 pr-4 rounded-r-xl">
        {bulletBuf.map((item, j) => (
          <li key={j} className="text-[17px] leading-relaxed text-slate-800">
            <LessonInlineRichText text={item} />
          </li>
        ))}
      </ul>
    );
    bulletBuf = [];
  };

  const flushNumbers = (key) => {
    if (!numberBuf.length) return;
    out.push(
      <ol key={`ol-${key}`} className="my-5 space-y-3">
        {numberBuf.map((item, j) => (
          <li key={j} className="flex gap-3 text-[17px] leading-relaxed text-slate-800">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-xs font-bold text-white shadow-sm">
              {j + 1}
            </span>
            <span className="pt-1">
              <LessonInlineRichText text={item} />
            </span>
          </li>
        ))}
      </ol>
    );
    numberBuf = [];
  };

  const flushAllProse = (key) => {
    flushBullets(key);
    flushNumbers(key);
    flushPara(key);
  };

  const pushHeading = (key, badge, title, sizeClass) => {
    out.push(
      <div
        key={`head-${key}`}
        className={`rounded-2xl border border-emerald-200 bg-white p-5 shadow-md shadow-emerald-900/[0.06] ring-1 ring-slate-900/[0.04] sm:p-6 ${out.length ? "mt-10" : ""}`}
      >
        <div className="flex flex-wrap items-start gap-4">
          <span className="flex min-h-[2.75rem] min-w-[2.75rem] shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-green-600 px-2 text-sm font-bold text-white shadow-md">
            {badge}
          </span>
          <h3 className={`flex-1 font-bold tracking-tight text-slate-900 ${sizeClass}`}>
            <LessonInlineRichText text={title} />
          </h3>
        </div>
      </div>
    );
  };

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    const fenceOpen = trimmed.match(/^```(\w+)?\s*$/);

    if (inFence) {
      if (trimmed.startsWith("```")) {
        flushFence(idx);
        return;
      }
      fenceLines.push(line);
      return;
    }

    if (fenceOpen) {
      flushAllProse(`f-${idx}`);
      inFence = true;
      fenceLang = fenceOpen[1] || "";
      fenceLines = [];
      return;
    }

    if (!trimmed) {
      flushAllProse(`nl-${idx}`);
      return;
    }

    const h1 = trimmed.match(/^#\s+(.+)$/);
    const h2 = trimmed.match(/^##\s+(.+)$/);
    const h3 = trimmed.match(/^###\s+(.+)$/);
    const letterSec = trimmed.match(/^([A-I]\))\s*(.+)$/);
    const sectionNamed = trimmed.match(/^Section\s+([A-Z])\s*[.:)\-\u2014–]?\s*(.*)$/i);
    const sectionBold = trimmed.match(/^\*{1,2}\s*Section\s+([A-Z])\s*[.:)]?\s*\*{1,2}\s*(.*)$/i);
    const letterDot = trimmed.match(/^([A-Z])\.\s+(.+)$/);
    const partHeading = trimmed.match(/^Part\s+(\d+)\s*[.:]\s*(.+)$/i);
    const bullet = trimmed.match(/^[-*•]\s*(.+)$/);
    const numbered = trimmed.match(/^(\d+)[.)]\s+(.+)$/);

    const looksLikeStandaloneHeading =
      trimmed.length < 90 &&
      !trimmed.includes(". ") &&
      (trimmed === trimmed.toUpperCase()) &&
      trimmed.length > 3 &&
      /^[A-Z0-9\s\-&:]+$/.test(trimmed);

    if (h1 || h2 || h3 || letterSec || sectionNamed || sectionBold || letterDot || partHeading || looksLikeStandaloneHeading) {
      flushAllProse(`h-${idx}`);
      let badge;
      let title;
      let sizeClass = "text-lg sm:text-xl";
      if (letterSec) {
        badge = letterSec[1].replace(")", "");
        title = letterSec[2].trim();
      } else if (sectionBold) {
        badge = sectionBold[1];
        title = String(sectionBold[2] || "").trim() || `Section ${sectionBold[1]}`;
      } else if (sectionNamed) {
        badge = sectionNamed[1];
        title = String(sectionNamed[2] || "").trim() || `Section ${sectionNamed[1]}`;
      } else if (letterDot) {
        badge = letterDot[1];
        title = letterDot[2].trim();
      } else if (partHeading) {
        badge = `P${partHeading[1]}`;
        title = partHeading[2].trim();
      } else if (looksLikeStandaloneHeading) {
        badge = "§";
        title = trimmed;
        sizeClass = "text-xl sm:text-2xl";
      } else if (h1) {
        badge = "#";
        title = h1[1].trim();
        sizeClass = "text-xl sm:text-2xl";
      } else if (h2) {
        badge = "§";
        title = h2[1].trim();
      } else if (h3) {
        badge = "¶";
        title = h3[1].trim();
        sizeClass = "text-base sm:text-lg";
      } else {
        badge = "?";
        title = trimmed;
      }
      pushHeading(idx, badge, title, sizeClass);
      return;
    }

    if (bullet) {
      flushPara(`b-${idx}`);
      flushNumbers(`b-${idx}`);
      bulletBuf.push(bullet[1]);
      return;
    }
    if (numbered) {
      flushPara(`n-${idx}`);
      flushBullets(`n-${idx}`);
      numberBuf.push(numbered[2]);
      return;
    }

    flushBullets(`t-${idx}`);
    flushNumbers(`t-${idx}`);
    paraBuf.push(line);
  });

  if (inFence) flushFence("eof");
  flushAllProse("end");

  return (
    <article className="mx-auto w-full max-w-5xl">
      <p className="mb-8 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-snug text-emerald-950">
        <span className="font-bold text-emerald-800">Formatting:</span> Use{" "}
        <code className="rounded bg-white px-1 font-mono text-xs ring-1 ring-emerald-200">Section A:</code>, markdown headings (
        <code className="font-mono text-xs">#</code>), lists (<code className="font-mono text-xs">-</code> item),{" "}
        <code className="rounded bg-white px-1 font-mono text-xs ring-1 ring-emerald-200">`code`</code>, or fenced{" "}
        <code className="rounded bg-white px-1 font-mono text-xs ring-1 ring-emerald-200">```</code> blocks for the richest layout.
      </p>
      <div className="space-y-4">{out}</div>
    </article>
  );
}

/* ─────────────────────────────────────────────
   MODULE DETAIL VIEW — tabbed, advanced layout
───────────────────────────────────────────── */
const DETAIL_TABS = [
  { id: "content", label: "📖 Content" },
  { id: "code", label: "💻 Code" },
  { id: "project", label: "🛠 Project" },
  { id: "submit", label: "✅ Submit" },
];

function ModuleDetailView({
  x, topics, activeIdx,
  savingTrackId, runningTopicKey,
  setItems, completeTopic, runCode, openProjectModal,
  openModal,
  activeLessonIdx,
  setActiveLessonIdx,
  onBack,
  variant = "default",
}) {
  const t = topics[activeIdx];
  const lessonItems = x.lessonByTopic?.[activeIdx] || [];
  const safeActiveLessonIdx =
    Number.isFinite(Number(activeLessonIdx)) && Number(activeLessonIdx) >= 0
      ? Number(activeLessonIdx)
      : 0;
  const lesson = lessonItems[safeActiveLessonIdx] || lessonItems[0] || null;
  const [activeTab, setActiveTab] = useState("content");
  const immersive = variant === "immersive";

  const topicQuizRows = Array.isArray(x?.quizByTopic?.[activeIdx]) ? x.quizByTopic[activeIdx] : [];
  const lessonQuizRows = Array.isArray(x?.endOfLessonQuizByTopic?.[activeIdx]) ? x.endOfLessonQuizByTopic[activeIdx] : [];
  const requiredQuizRows = topicQuizRows.length ? topicQuizRows : lessonQuizRows;
  const requiresQuiz = Boolean(t?.type === "quiz" || t?.requiresQuiz || requiredQuizRows.length > 0);
  const lessonProjectRequired = Boolean(lesson?.project?.required);
  const requiresProject = Boolean(t?.type === "project" || t?.requiresProject || lessonProjectRequired);
  const hasCode = Boolean((lesson?.codeExamples || []).length);
  const primaryQuizMeta = requiredQuizRows[0] || null;
  const lastQuizStatus = String(primaryQuizMeta?.lastAttemptStatus || "");
  const passMarkTopic = Number(primaryQuizMeta?.scoring?.passMark ?? x.passMark ?? 70);
  const quizPassed =
    lastQuizStatus === "passed" ||
    (Number.isFinite(Number(t?.quizScore)) && Number(t.quizScore) >= passMarkTopic);
  const quizRetakeable = lastQuizStatus === "failed" || lastQuizStatus === "timed_out";
  const quizDone = quizPassed;
  const projectDone = Boolean(String(t?.projectUrl || "").trim());
  const codeDone = Boolean(String(t?.lastRunOutput || "").trim());

  const checklist = [
    { label: "Module unlocked", done: Boolean(t?.unlocked || t?.completed) },
    { label: "Read lesson content", done: Boolean(lesson?.lessonBody) },
    ...(hasCode ? [{ label: "Review code examples", done: codeDone }] : []),
    ...(requiresQuiz ? [{ label: "Pass quiz", done: quizDone }] : []),
    ...(requiresProject ? [{ label: "Submit project", done: projectDone }] : []),
    { label: "Mark complete", done: Boolean(t?.completed) },
  ];
  const checklistPct = Math.round((checklist.filter((c) => c.done).length / checklist.length) * 100);

  const visibleTabs = DETAIL_TABS.filter((tab) => {
    if (tab.id === "code") return hasCode;
    if (tab.id === "project") return requiresProject || lesson?.project?.brief;
    return true;
  });

  if (!t) return null;

  return (
    <div className={`flex flex-col ${immersive ? "h-full min-h-0 flex-1 bg-slate-50" : ""}`}>
      {/* Topbar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3.5 sm:px-6 ${
          immersive ? "border-slate-200 bg-white text-gray-900 shadow-sm" : "border-gray-200 bg-white"
        }`}
      >
        {!immersive ? (
          <button
            onClick={onBack}
            className="flex items-center gap-1.5 text-base text-gray-600 hover:text-emerald-700 transition-colors font-medium"
          >
            {Icons.chevronLeft} Back
          </button>
        ) : (
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Focus mode</span>
        )}
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`flex-shrink-0 h-2.5 w-2.5 rounded-full ${t.completed ? "bg-emerald-500" : t.unlocked ? "bg-amber-400" : "bg-gray-300"}`}
          />
          <span className={`text-base font-bold truncate ${immersive ? "text-gray-900" : "text-gray-900"}`}>
            Topic {activeIdx + 1}: {t.title}
          </span>
          {t.completed && (
            <span className="flex-shrink-0 inline-flex rounded-full bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-800">
              ✓ Done
            </span>
          )}
        </div>
        {/* Tab switcher */}
        <div className="flex flex-wrap items-center gap-1 ml-auto">
          {visibleTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-all ${
                activeTab === tab.id
                  ? "bg-gradient-to-r from-emerald-600 to-green-600 text-white shadow-md shadow-emerald-900/15"
                  : immersive
                    ? "border border-slate-200 bg-slate-50 text-gray-700 hover:border-emerald-300"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Body — wide reading column; compact sidebar */}
      <div className={`flex flex-col gap-5 p-4 min-h-0 lg:flex-row lg:gap-6 lg:p-6 ${immersive ? "flex-1 overflow-y-auto" : ""}`}>
        {/* Main area */}
        <div className="min-w-0 flex-1">
          {!(t?.unlocked || t?.completed) ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-gray-200 py-20 text-gray-400">
              <div className="text-4xl">🔒</div>
              <div className="text-base font-semibold text-gray-600">This module is locked</div>
              <div className="text-sm text-center px-4 max-w-md text-gray-500">
                Complete the previous topic and pass any required quiz to unlock this module.
              </div>
            </div>
          ) : lessonItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-gray-200 py-20 text-gray-400">
              <div className="text-4xl">📭</div>
              <div className="text-base text-gray-600">No lesson content yet — ask your instructor to generate one.</div>
            </div>
          ) : (
            <>
              {/* Lesson selector removed: topic switching is handled by pinned side menu */}

              {/* Hero banner */}
              <div className="mb-5 rounded-2xl bg-gradient-to-br from-emerald-700 via-green-700 to-emerald-900 px-5 py-6 text-white shadow-lg shadow-emerald-900/20">
                <div className="flex items-start gap-4">
                  <span className="text-4xl flex-shrink-0">📘</span>
                  <div className="min-w-0">
                    <h2 className="text-lg sm:text-xl font-bold leading-snug">{lesson?.title || t.title}</h2>
                    {lesson?.whatIs && (
                      <p className="mt-2 text-base font-medium text-emerald-50 leading-relaxed">{lesson.whatIs}</p>
                    )}
                    {lesson?.whyUse && (
                      <p className="mt-2 text-[15px] font-medium text-emerald-100/95 leading-relaxed">{lesson.whyUse}</p>
                    )}
                  </div>
                </div>
                {Array.isArray(lesson?.learningOutcomes) && lesson.learningOutcomes.length > 0 && (
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {lesson.learningOutcomes.slice(0, 4).map((lo, i) => (
                      <div key={i} className="flex items-start gap-2 text-sm text-emerald-50 leading-snug">
                        <span className="flex-shrink-0 mt-0.5 text-emerald-200">✓</span> {String(lo)}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Tab content */}
              {activeTab === "content" && (
                <div className="space-y-4">
                  {lesson?.lessonBody ? (
                    <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-md ring-1 ring-slate-900/[0.06]">
                      <div className="flex flex-col gap-2 border-b border-emerald-100 bg-gradient-to-r from-emerald-700 via-green-600 to-emerald-600 px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-100/95">Study guide</div>
                          <div className="text-lg font-bold tracking-tight">Full lesson</div>
                        </div>
                        <p className="max-w-md text-xs font-medium leading-snug text-emerald-50/95">
                          Long lessons are split into titled blocks, bullets, and numbered steps for easier reading.
                        </p>
                      </div>
                      <div className="bg-[linear-gradient(180deg,#f8fafc_0%,#ffffff_14rem)] px-4 py-8 sm:px-10 sm:py-10">
                        <LessonBodyRenderer body={lesson.lessonBody} />
                      </div>
                    </div>
                  ) : null}

                  {Array.isArray(lesson?.stepByStep) && lesson.stepByStep.length > 0 && (
                    <div className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
                      <div className="flex items-center gap-2 mb-3">
                        {Icons.list}
                        <span className="text-base font-bold text-gray-900">Step-by-step guide</span>
                      </div>
                      <ol className="space-y-4">
                        {lesson.stepByStep.map((step, i) => (
                          <li key={i} className="flex items-start gap-3">
                            <span className="flex-shrink-0 flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-800">{i + 1}</span>
                            <span className="text-base text-gray-800 leading-relaxed pt-0.5">{String(step)}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {Array.isArray(lesson?.commonMistakes) && lesson.commonMistakes.length > 0 && (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 sm:p-6">
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-base">⚠️</span>
                        <span className="text-base font-bold text-rose-900">Common mistakes to avoid</span>
                      </div>
                      <ul className="space-y-3">
                        {lesson.commonMistakes.map((m, i) => {
                          const mistake =
                            m && typeof m === "object" && m.mistake != null ? String(m.mistake) : String(m || "");
                          const fix = m && typeof m === "object" && m.fix != null ? String(m.fix) : "";
                          return (
                            <li key={i} className="rounded-xl border border-rose-100 bg-white/90 px-4 py-3 text-base text-rose-950 leading-relaxed">
                              <div className="flex items-start gap-2">
                                <span className="flex-shrink-0 mt-0.5 font-bold text-rose-400">✗</span>
                                <span className="font-semibold text-rose-950">{mistake}</span>
                              </div>
                              {fix ? (
                                <div className="mt-2 border-l-2 border-emerald-400 pl-3 text-[15px] font-medium text-emerald-900">
                                  <span className="font-bold text-emerald-800">Fix:</span> {fix}
                                </div>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {Array.isArray(lesson?.troubleshooting) && lesson.troubleshooting.length > 0 && (
                    <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5 sm:p-6">
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-base">🔧</span>
                        <span className="text-base font-bold text-blue-900">Troubleshooting tips</span>
                      </div>
                      <ul className="space-y-2">
                        {lesson.troubleshooting.map((tr, i) => (
                          <li key={i} className="flex items-start gap-2 text-base text-blue-900 leading-snug">
                            <span className="flex-shrink-0 mt-0.5 text-blue-400">→</span> {String(tr)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {lesson?.summary ? (
                    <div className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 to-white p-5 shadow-sm sm:p-6">
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-base">📌</span>
                        <span className="text-base font-bold text-violet-950">Takeaways & summary</span>
                      </div>
                      <div className="space-y-3 text-[16px] font-medium leading-relaxed text-violet-950 sm:text-[17px] whitespace-pre-wrap">
                        {splitExplanationParagraphs(String(lesson.summary)).map((para, si) => (
                          <p key={si}>{para}</p>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              )}

              {activeTab === "code" && (
                <div className="space-y-6">
                  {Array.isArray(lesson?.codeExamples) && lesson.codeExamples.length > 0 ? (
                    lesson.codeExamples.map((ce, i) => (
                      <div
                        key={i}
                        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md shadow-slate-900/[0.06] ring-1 ring-slate-900/[0.04]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-slate-900 to-slate-800 px-5 py-4 text-white">
                          <div className="flex min-w-0 flex-wrap items-center gap-3">
                            <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-white/10 text-white ring-1 ring-white/20">
                              {Icons.code}
                            </span>
                            <div className="min-w-0">
                              <div className="text-base font-bold tracking-tight text-white sm:text-lg">
                                {ce?.title || `Example ${i + 1}`}
                              </div>
                              {ce?.language ? (
                                <span className="mt-1 inline-block rounded-full bg-emerald-500/25 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-100 ring-1 ring-emerald-400/40">
                                  {ce.language}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <Button
                            size="sm"
                            variant="secondary"
                            className="border-white/30 bg-white font-semibold text-slate-900 hover:bg-emerald-50"
                            onClick={() =>
                              openModal?.({
                                type: "code",
                                trackId: x.trackId,
                                topicIndex: activeIdx,
                                title: ce?.title || "Try it yourself",
                                code: formatLessonCodeDisplay(String(ce?.code || "")),
                              })
                            }
                            disabled={!String(ce?.code || "").trim()}
                          >
                            Try yourself →
                          </Button>
                        </div>
                        <div className="border-b border-slate-700 bg-[#0d1117]">
                          <LessonCodeBlock code={ce?.code} language={ce?.language} />
                        </div>
                        {ce?.explanation ? (
                          <div className="border-t border-emerald-100 bg-gradient-to-b from-emerald-50/90 to-white px-5 py-5 sm:px-6">
                            <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-emerald-900">
                              <span aria-hidden>💡</span> What this code does
                            </div>
                            <div className="mt-3 space-y-3">
                              {splitExplanationParagraphs(ce.explanation).map((para, pi) => (
                                <p key={pi} className="text-[16px] font-medium leading-relaxed text-slate-800 sm:text-[17px]">
                                  {para}
                                </p>
                              ))}
                            </div>
                          </div>
                        ) : null}
                        {ce?.output ? (
                          <div className="border-t border-slate-200 bg-slate-100 px-5 py-4 sm:px-6">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Expected output</div>
                            <pre className="mt-2 whitespace-pre-wrap font-mono text-[15px] font-semibold leading-relaxed text-slate-900 sm:text-base">
                              {String(ce.output)}
                            </pre>
                          </div>
                        ) : null}
                      </div>
                    ))
                  ) : (
                    <div className="rounded-xl border-2 border-dashed border-gray-200 p-10 text-center text-gray-400 text-sm">
                      No code examples in this lesson.
                    </div>
                  )}

                  {Array.isArray(lesson?.practice) && lesson.practice.length > 0 && (
                    <div className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
                      <div className="text-base font-bold text-gray-900 mb-3">🏋️ Practice exercises</div>
                      <div className="space-y-3">
                        {lesson.practice.map((p, i) => (
                          <div key={i} className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                            <div className="text-sm font-semibold text-gray-700 mb-1">Exercise {i + 1}</div>
                            <p className="text-base text-gray-800 leading-snug">{String(p?.task || "")}</p>
                            {p?.expectedOutput && (
                              <div className="mt-2 rounded bg-teal-50 border border-teal-100 px-3 py-1.5 text-sm text-teal-800">
                                ✓ Expected: {String(p.expectedOutput)}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === "project" && (
                <div className="space-y-4">
                  {lesson?.project ? (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-base">🛠</span>
                        <span className="text-base font-bold text-amber-900">Mini project</span>
                      </div>
                      {lesson.project?.brief && (
                        <p className="text-base text-amber-950 leading-relaxed mb-3">{String(lesson.project.brief)}</p>
                      )}
                      {Array.isArray(lesson.project?.requirements) && lesson.project.requirements.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-sm font-bold text-amber-800 mb-1.5">Requirements</div>
                          {lesson.project.requirements.map((req, i) => (
                            <div key={i} className="flex items-start gap-2 text-base text-amber-950 leading-snug">
                              <span className="flex-shrink-0 flex h-6 w-6 items-center justify-center rounded-full bg-amber-200 text-sm font-bold text-amber-900">{i + 1}</span>
                              {String(req)}
                            </div>
                          ))}
                        </div>
                      )}
                      {lesson.project?.expectedOutput && (
                        <div className="mt-3 rounded-lg bg-amber-100 border border-amber-200 px-3 py-2 text-sm text-amber-900">
                          <span className="font-bold">Expected output: </span>{String(lesson.project.expectedOutput)}
                        </div>
                      )}
                      {lesson.project?.submissionHint && (
                        <div className="mt-3 text-sm text-amber-800 italic">{String(lesson.project.submissionHint)}</div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border-2 border-dashed border-gray-200 p-10 text-center text-gray-400 text-sm">
                      No project for this lesson.
                    </div>
                  )}
                </div>
              )}

              {activeTab === "submit" && (
                <div className="space-y-4">
                  {t?.completed ? (
                    <div className="rounded-2xl border border-teal-200 bg-teal-50 p-5 flex items-center gap-3">
                      <span className="text-2xl">🎉</span>
                      <div>
                        <div className="text-base font-bold text-teal-900">Topic completed!</div>
                        <div className="text-sm text-teal-700 mt-0.5">You have already marked this topic as done.</div>
                      </div>
                    </div>
                  ) : (
                    <>
                      {requiresQuiz && requiredQuizRows.length > 0 && (
                        <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 sm:p-5">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-base">📝</span>
                                <span className="text-base font-bold text-sky-900">Quiz required</span>
                                {quizDone && <span className="text-xs font-bold bg-teal-100 text-teal-700 rounded-full px-2 py-1">✓ Passed</span>}
                                {quizRetakeable && !quizDone && (
                                  <span className="text-xs font-bold bg-amber-100 text-amber-800 rounded-full px-2 py-1">Retake available</span>
                                )}
                              </div>
                              <div className="mt-1 text-sm text-sky-800">You must pass the quiz to complete this topic.</div>
                            </div>
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={quizPassed}
                              onClick={() => openModal?.({ type: "quiz", quizId: requiredQuizRows?.[0]?.id })}
                            >
                              {quizPassed ? "Passed" : quizRetakeable ? "Retake quiz" : "Open quiz"}
                            </Button>
                          </div>
                        </div>
                      )}

                      {requiresProject && (
                        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-base">🔗</span>
                                <span className="text-base font-bold text-amber-900">
                                  {t?.projectUrl ? "Project submitted ✓" : "Project submission required"}
                                </span>
                              </div>
                              {t?.projectUrl && (
                                <a href={t.projectUrl} target="_blank" rel="noopener noreferrer"
                                  className="mt-1 block truncate text-sm text-amber-700 underline">
                                  {t.projectUrl}
                                </a>
                              )}
                              {lesson?.project?.submissionHint && !t?.projectUrl && (
                                <div className="mt-1 text-sm text-amber-800">{String(lesson.project.submissionHint)}</div>
                              )}
                            </div>
                            <Button size="sm" variant="secondary" onClick={() => openProjectModal(x.trackId, activeIdx, t?.projectUrl || "")}>
                              {t?.projectUrl ? "Edit link" : "Submit project"}
                            </Button>
                          </div>
                        </div>
                      )}

                      <div className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
                        <div className="text-base font-bold text-gray-900 mb-3">Completion checklist</div>
                        <div className="space-y-2 mb-4">
                          {checklist.map((item, i) => (
                            <div key={i} className="flex items-center gap-2.5 text-base">
                              <div className={`flex-shrink-0 h-5 w-5 rounded-full border-2 flex items-center justify-center ${item.done ? "border-emerald-500 bg-emerald-500 text-white" : "border-gray-300"}`}>
                                {item.done && Icons.check}
                              </div>
                              <span className={item.done ? "text-emerald-900 font-medium" : "text-gray-500"}>{item.label}</span>
                            </div>
                          ))}
                        </div>
                        <Button
                          onClick={() => completeTopic(x.trackId, activeIdx, { quizScore: t?.quizScore, projectUrl: t?.projectUrl, codeSnippet: t?.codeSnippet })}
                          disabled={savingTrackId === x.trackId}
                          className="w-full"
                        >
                          <span className="flex items-center justify-center gap-1.5">
                            {Icons.checkCircle}
                            {savingTrackId === x.trackId ? "Saving…" : "Mark topic as complete"}
                          </span>
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Sidebar — narrow so lesson content reads wider */}
        <div className="w-full flex-shrink-0 space-y-3 lg:sticky lg:top-4 lg:w-48 xl:w-52 self-start">
          {/* Progress ring for this topic */}
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-gray-600">Lesson progress</span>
              <span className="text-sm font-bold text-emerald-800">{checklistPct}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-gray-100 overflow-hidden">
              <div className="h-2 rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${checklistPct}%` }} />
            </div>
            <div className="mt-3 space-y-1.5">
              {checklist.map((item, i) => (
                <div key={i} className="flex items-center gap-2 text-sm">
                  <div className={`h-1.5 w-1.5 rounded-full flex-shrink-0 ${item.done ? "bg-emerald-500" : "bg-gray-200"}`} />
                  <span className={item.done ? "text-emerald-800 font-medium" : "text-gray-400"}>{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-600 space-y-2">
            <div className="font-semibold text-base text-gray-800">Module info</div>
            <div className="flex items-center gap-1.5">{Icons.book} <span className="capitalize font-medium text-gray-700">{t?.type || "lesson"}</span></div>
            {x.expectedEndAt && <div className="flex items-center gap-1.5">{Icons.clock} Due {new Date(x.expectedEndAt).toLocaleDateString()}</div>}
            <div className="flex items-center gap-1.5">{Icons.award} <span className="capitalize">{x.certificateStatus || "not required"}</span></div>
            <div className="flex items-center gap-1.5">{Icons.play} <span>{lessonItems.length} lesson{lessonItems.length !== 1 ? "s" : ""} available</span></div>
          </div>

          {/* Quick actions */}
          {t?.unlocked && !t?.completed && (
            <button
              onClick={() => setActiveTab("submit")}
              className={`w-full rounded-xl border py-2.5 text-sm font-bold transition-all ${
                activeTab === "submit"
                  ? "border-emerald-400 bg-emerald-50 text-emerald-800"
                  : "border-gray-200 bg-white text-gray-600 hover:border-emerald-300 hover:text-emerald-800"
              }`}
            >
              Go to Submit tab →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────
   WEEK CARD
───────────────────────────────────────────── */
function WeekCard({ topic, idx, isCurrentTopic, onAccess, lessonCount = 0, lessonItems = [] }) {
  const pct = topic.completed ? 100 : topic.unlocked ? 20 : 0;
  const locked = !topic.unlocked && !topic.completed;
  const [showAllLessons, setShowAllLessons] = useState(false);
  const lessonTopicTitles = (Array.isArray(lessonItems) ? lessonItems : [])
    .map((lesson) => String(lesson?.title || lesson?.topic || "").trim())
    .filter(Boolean);
  const visibleLessonTopics = showAllLessons ? lessonTopicTitles : lessonTopicTitles.slice(0, 2);

  return (
    <div
      role="group"
      aria-label={`Lesson ${idx + 1}: ${topic.title}`}
      aria-disabled={locked}
      className={`rounded-xl border transition-all duration-200 ${
        locked
          ? "cursor-not-allowed border-gray-200 bg-gray-50/90 opacity-[0.78] shadow-none select-none pointer-events-none"
          : "border-gray-200 bg-white hover:border-teal-300 hover:shadow-md"
      }`}
    >
      {locked ? (
        <div className="flex items-center gap-2 rounded-t-xl border-b border-gray-200/80 bg-gray-100 px-4 py-2.5 text-xs font-semibold text-gray-600">
          <span className="text-gray-500">{Icons.lock}</span>
          <span>Complete the previous lesson to unlock this one</span>
        </div>
      ) : null}
      {/* Header button */}
      <button
        type="button"
        onClick={() => !locked && onAccess(idx)}
        disabled={locked}
        className={`flex w-full items-start gap-3 px-4 py-4 text-left transition-colors ${locked ? "cursor-not-allowed" : "cursor-pointer hover:bg-teal-50/40"}`}
      >
        <div className="mt-0.5 flex-shrink-0">
          {topic.completed ? (
            <div className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-600 text-white">{Icons.check}</div>
          ) : locked ? (
            <div className="flex h-5 w-5 items-center justify-center rounded-full border border-gray-300 bg-gray-100 text-gray-500">{Icons.lock}</div>
          ) : (
            <div className="flex h-5 w-5 items-center justify-center rounded-full ring-2 ring-teal-500 ring-offset-1">
              <div className="h-2.5 w-2.5 rounded-full bg-teal-500" />
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className={`text-sm font-semibold leading-snug ${locked ? "text-gray-500" : "text-gray-800"}`}>
            Week {idx + 1}: {topic.title}
          </div>
        </div>
        <span className={`flex-shrink-0 mt-0.5 ${locked ? "text-gray-400" : "text-gray-400"}`}>
          {locked ? Icons.lock : Icons.arrowRight}
        </span>
      </button>

      {/* Progress */}
      <div className={`flex items-center gap-2 px-4 pb-3 ${locked ? "opacity-60" : ""}`}>
        <ProgressBar value={pct} className="flex-1" />
        <span className="text-xs text-gray-400 w-7 text-right">{pct}%</span>
      </div>

      <div className={`border-t border-gray-100 px-4 py-4 space-y-3 ${locked ? "opacity-65" : ""}`}>
        {topic.description && (
          <p className={`text-sm leading-relaxed ${locked ? "text-gray-500" : "text-gray-600"}`}>{topic.description}</p>
        )}
        <div>
          <div className={`flex items-center gap-1.5 text-xs font-semibold mb-2 ${locked ? "text-gray-500" : "text-gray-600"}`}>
            {Icons.book} Module Content
          </div>
          <ul className="space-y-1.5">
            {(visibleLessonTopics.length
              ? visibleLessonTopics
              : [topic.title, ...(topic.type ? [`${topic.type} activity`] : [])].slice(0, 2)
            ).map((item, i) => (
              <li key={i} className={`flex items-start gap-2 text-sm ${locked ? "text-gray-500" : "text-gray-600"}`}>
                <span className={`mt-0.5 flex-shrink-0 ${locked ? "text-gray-400" : "text-gray-300"}`}>•</span> {String(item)}
              </li>
            ))}
          </ul>
          <div className={`mt-2 text-xs ${locked ? "text-gray-400" : "text-gray-500"}`}>
            Lessons available in this topic: {Number(lessonCount || 0)}
          </div>
          {lessonTopicTitles.length > 2 && !locked && (
            <button
              type="button"
              onClick={() => setShowAllLessons((prev) => !prev)}
              className="mt-2 text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              {showAllLessons ? "Show first 2 lessons" : `Show all ${lessonTopicTitles.length} lessons`}
            </button>
          )}
        </div>
        <div className="flex items-center justify-between pt-1">
          <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ${
            topic.completed ? "bg-teal-100 text-teal-700" :
            locked ? "bg-gray-200 text-gray-600" :
            isCurrentTopic ? "bg-amber-100 text-amber-700" :
            "bg-gray-100 text-gray-500"
          }`}>
            {topic.completed ? "✓ Done" : locked ? "Locked" : isCurrentTopic ? "In progress" : topic.type || "lesson"}
          </span>
          {!locked ? (
            <span className="text-xs font-semibold text-teal-700">Click lesson to open</span>
          ) : (
            <div className="text-right">
              <span className="flex items-center justify-end gap-1 text-xs font-semibold text-gray-500">
                {Icons.lock} Not available yet
              </span>
              <div className="mt-1 text-[10px] text-gray-400">
                Finish previous topic + required quiz
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function LessonGroupNavigationAside({
  x,
  topics,
  lessonGroups,
  lessonGroupView,
  expandedLessonGroups,
  setExpandedLessonGroups,
  openedModuleItem,
  openModal,
  setLessonGroupView,
  setActiveModuleInLessonView,
  selectTopicInGroup,
  onExitLessonGroup,
  className = "",
}) {
  const g = lessonGroups.find((gg) => gg.groupKey === lessonGroupView?.groupKey) || null;
  const items = g?.items || [];
  const selectedMenuItem =
    items.find((it) => it.topicIdx === lessonGroupView?.topicIdx && it.lessonIdx === lessonGroupView?.lessonIdx) ||
    items[0] ||
    null;

  return (
    <aside className={className}>
      <div className="rounded-2xl border border-gray-200 bg-white p-4">
        <button
          type="button"
          onClick={onExitLessonGroup}
          className="mb-3 flex items-center gap-2 text-xs font-semibold text-gray-500 hover:text-emerald-700"
        >
          {Icons.chevronLeft} Back to lesson list
        </button>
        <div className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Track</div>
        <div className="mt-1 text-sm font-bold text-gray-900 line-clamp-2">{x.title}</div>
        <div className="mt-1 text-xs text-gray-500">{g?.completedTopics || 0}/{g?.topicCount || 0} topics completed</div>
        <div className="mt-2 h-2 w-full rounded-full bg-gray-100 overflow-hidden">
          <div
            className="h-2 rounded-full bg-emerald-600 transition-all duration-500"
            style={{ width: `${Math.round(((g?.completedTopics || 0) / Math.max(1, (g?.topicCount || 0))) * 100)}%` }}
          />
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-4">
        <div className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Track lesson menu</div>
        <div className="mt-3 space-y-2">
          {lessonGroups.map((group) => {
            const expanded = expandedLessonGroups[group.groupKey] ?? (group.groupKey === lessonGroupView?.groupKey);
            return (
              <div key={`group-${group.groupKey}`} className="rounded-xl border border-gray-200 bg-white">
                <button
                  type="button"
                  onClick={() => setExpandedLessonGroups((prev) => ({ ...prev, [group.groupKey]: !expanded }))}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left"
                >
                  <div className="min-w-0">
                    <div className={`text-xs font-semibold truncate ${group.accessLocked ? "text-gray-400" : "text-gray-700"}`}>
                      {group.title}
                    </div>
                    <div className="text-[10px] text-gray-400">{group.completedTopics}/{group.topicCount} topics</div>
                  </div>
                  <span className="text-gray-400">{expanded ? Icons.chevronUp : Icons.chevronDown}</span>
                </button>
                {expanded && (
                  <div className="border-t border-gray-100 p-2 space-y-2">
                    {group.items.map((it) => {
                      const isMenuSelected =
                        selectedMenuItem?.topicIdx === it.topicIdx && selectedMenuItem?.lessonIdx === it.lessonIdx;
                      const isOpened =
                        openedModuleItem?.topicIdx === it.topicIdx && openedModuleItem?.lessonIdx === it.lessonIdx;
                      const topic = topics?.[it.topicIdx] || {};
                      const completed = Boolean(topic?.completed);
                      const requiresQuiz = Boolean(topic?.type === "quiz" || topic?.requiresQuiz);
                      const quizRows = Array.isArray(x?.quizByTopic?.[it.topicIdx]) ? x.quizByTopic[it.topicIdx] : [];
                      const lessonQuizRows = Array.isArray(x?.endOfLessonQuizByTopic?.[it.topicIdx])
                        ? x.endOfLessonQuizByTopic[it.topicIdx]
                        : [];
                      const effectiveQuizRows = quizRows.length ? quizRows : lessonQuizRows;
                      const hasQuiz = Boolean(effectiveQuizRows?.[0]?.id);
                      return (
                        <div
                          key={`menu-${it.itemKey}`}
                          className={`rounded-lg border p-2 ${
                            it.locked
                              ? "border-gray-200 bg-gray-50 opacity-80"
                              : isMenuSelected
                                ? "border-emerald-200 bg-emerald-50/50"
                                : "border-gray-200 bg-white"
                          }`}
                        >
                          <button
                            type="button"
                            disabled={it.locked}
                            onClick={() => {
                              setLessonGroupView({ groupKey: group.groupKey, topicIdx: it.topicIdx, lessonIdx: it.lessonIdx });
                              selectTopicInGroup(it.topicIdx, it.lessonIdx);
                            }}
                            className={`w-full text-left text-xs font-semibold ${it.locked ? "cursor-not-allowed text-gray-400" : "text-gray-700"}`}
                          >
                            Topic {it.topicNumber}
                          </button>
                          <div className={`mt-1 text-xs ${it.locked ? "text-gray-400" : "text-gray-600"} line-clamp-1`}>
                            {String(topics?.[it.topicIdx]?.title || it.topicTitle || `Topic ${it.topicNumber}`)}
                          </div>
                          {it.locked && (
                            <div className="mt-1 text-[10px] text-gray-400">
                              Complete previous topic and pass required quiz first.
                            </div>
                          )}
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1 flex-wrap">
                              {completed ? (
                                <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                                  Done
                                </span>
                              ) : it.locked ? (
                                <span className="inline-flex rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-semibold text-gray-600">
                                  Locked
                                </span>
                              ) : (
                                <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                                  Open
                                </span>
                              )}
                              {hasQuiz && !it.locked && (
                                <span className="inline-flex rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                                  Quiz
                                </span>
                              )}
                            </div>
                            {!it.locked && (
                              <div className="flex items-center gap-1">
                                {hasQuiz && !it.locked && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openModal?.({
                                        type: "quiz",
                                        quizId: effectiveQuizRows?.[0]?.id,
                                        trackId: x.trackId,
                                        topicIndex: it.topicIdx,
                                        title: topic?.title || "Quiz",
                                      })
                                    }
                                    className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                                      isOpened
                                        ? "border-sky-500 bg-sky-600 text-white"
                                        : "border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100"
                                    }`}
                                  >
                                    {(() => {
                                      const st = String(effectiveQuizRows?.[0]?.lastAttemptStatus || "");
                                      if (st === "passed") return "Passed";
                                      if (st === "failed" || st === "timed_out") return "Retake";
                                      return "Open quiz";
                                    })()}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setLessonGroupView({ groupKey: group.groupKey, topicIdx: it.topicIdx, lessonIdx: it.lessonIdx });
                                    setActiveModuleInLessonView({ topicIdx: it.topicIdx, lessonIdx: it.lessonIdx });
                                  }}
                                  className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                                    isOpened
                                      ? "border-emerald-600 bg-emerald-600 text-white"
                                      : "border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                                  }`}
                                >
                                  {isOpened ? "Opened" : "Access"}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {(topics.every((tt) => Boolean(tt?.completed))) && (x.endOfCourseQuizzes || []).length > 0 && (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-emerald-800">
            {Icons.award} End-of-course quiz
          </div>
          <div className="space-y-2">
            {(x.endOfCourseQuizzes || []).slice(0, 2).map((qz) => {
              const st = String(qz.lastAttemptStatus || "");
              const failedLike = st === "failed" || st === "timed_out";
              const passed = st === "passed";
              return (
              <div key={qz.id} className="rounded-xl border border-emerald-200 bg-white p-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[12px] font-semibold text-gray-800 truncate">{qz.topic || "Final quiz"}</div>
                  <div className="text-[11px] text-gray-500 mt-0.5">
                    {qz.questionCount || 0} questions
                    {qz.scoring?.passMark != null ? ` · Pass: ${qz.scoring.passMark}%` : ""}
                    {passed ? " · Passed" : failedLike ? " · Not passed yet" : ""}
                  </div>
                </div>
                <Button
                  size="sm"
                  disabled={passed}
                  onClick={() => openModal?.({ type: "quiz", quizId: qz.id, title: qz.topic || "Final quiz" })}
                >
                  {passed ? "Passed" : failedLike ? "Retake quiz" : "Open quiz"}
                </Button>
              </div>
            );
            })}
          </div>
        </div>
      )}
    </aside>
  );
}

/* ─────────────────────────────────────────────
   TRACK SECTION
───────────────────────────────────────────── */
function TrackSection({
  x, highlight, itemRef,
  activeTrackId, setActiveTrackId,
  expandedTopicByTrack, setExpandedTopicByTrack,
  savingTrackId, runningTopicKey,
  quizSessions, setQuizSessions, submittingQuizId,
  setItems, completeTopic, runCode, startQuiz, runQuizCode, submitQuiz, openProjectModal,
  openModal,
}) {
  const topics = x.topicState || [];
  const [moduleDetailIdx, setModuleDetailIdx] = useState(null);
  const [trackOpen, setTrackOpen] = useState(Boolean(highlight));
  const [activeLessonByTopicIdx, setActiveLessonByTopicIdx] = useState({});
  const [lessonGroupView, setLessonGroupView] = useState(null); // { groupKey, topicIdx, lessonIdx }
  const [activeModuleInLessonView, setActiveModuleInLessonView] = useState(null); // { topicIdx, lessonIdx }
  const [expandedLessonGroups, setExpandedLessonGroups] = useState({});
  const pct = Math.round(Number(x.progressPercent || 0));
  const requiredLessons = Number(x.requiredLessonsCount || 0) || (x.topicState || []).length;
  const totalTopics = (x.topicState || []).length;

  useEffect(() => {
    const isActive = Number(activeTrackId) === Number(x.trackId);
    if (isActive) setTrackOpen(true);
  }, [activeTrackId, x.trackId]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`tb_learning_expanded_groups_${Number(x.trackId)}`);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") setExpandedLessonGroups(parsed);
    } catch {}
  }, [x.trackId]);

  useEffect(() => {
    try {
      localStorage.setItem(`tb_learning_expanded_groups_${Number(x.trackId)}`, JSON.stringify(expandedLessonGroups));
    } catch {}
  }, [expandedLessonGroups, x.trackId]);

  const activeDetailIdx = moduleDetailIdx ?? (Number.isFinite(Number(expandedTopicByTrack?.[x.trackId])) ? Number(expandedTopicByTrack[x.trackId]) : 0);

  const handleAccess = (idx) => {
    if (!topics[idx]?.unlocked && !topics[idx]?.completed) return;
    setModuleDetailIdx(idx);
    setActiveLessonByTopicIdx((prev) => ({ ...prev, [idx]: prev?.[idx] ?? 0 }));
    setExpandedTopicByTrack?.((prev) => ({ ...prev, [x.trackId]: idx }));
  };

  const openSpecificLesson = (topicIdx, lessonIdx) => {
    if (!topics[topicIdx]?.unlocked && !topics[topicIdx]?.completed) return;
    setActiveLessonByTopicIdx((prev) => ({ ...prev, [topicIdx]: Number(lessonIdx) || 0 }));
    handleAccess(topicIdx);
  };

  const flatLessonRows = useMemo(() => topics.flatMap((topic, topicIdx) => {
    const locked = !topic.unlocked && !topic.completed;
    const lessons = Array.isArray(x.lessonByTopic?.[topicIdx]) ? x.lessonByTopic[topicIdx] : [];
    return lessons.map((lsn, lessonIdx) => ({
      groupKey: Number(lsn?.id) > 0 ? `gen:${Number(lsn.id)}` : String(lsn?.uid || `topic:${topicIdx}:${lessonIdx}`),
      itemKey: String(lsn?.uid || `${lsn?.id ?? "lesson"}:${topicIdx}:${lessonIdx}`),
      topicIdx,
      lessonIdx,
      locked,
      topicNumber: topicIdx + 1,
      topicTitle: String(lsn?.targetTopicTitle || topic.title || ""),
      title: String(lsn?.title || lsn?.topic || `Lesson ${lessonIdx + 1}`),
      createdAt: lsn?.createdAt || null,
    }));
  }), [topics, x.lessonByTopic]);

  const lessonGroups = useMemo(() => {
    const map = new Map();
    for (const row of flatLessonRows) {
      if (!map.has(row.groupKey)) map.set(row.groupKey, []);
      map.get(row.groupKey).push(row);
    }
    const groups = Array.from(map.entries()).map(([groupKey, rows]) => {
      const sorted = [...rows].sort((a, b) => a.topicIdx - b.topicIdx);
      const first = sorted[0] || null;
      const completedTopics = sorted.filter((r) => Boolean(topics?.[r.topicIdx]?.completed)).length;
      return {
        groupKey,
        title: first?.title || "Lesson",
        locked: sorted.every((r) => r.locked),
        items: sorted,
        topicCount: sorted.length,
        completedTopics
      };
    });
    const ordered = groups.sort((a, b) => {
      if (a.locked !== b.locked) return a.locked ? 1 : -1;
      return (a.items[0]?.topicIdx ?? 9999) - (b.items[0]?.topicIdx ?? 9999);
    });
    // Lesson locking rule: lesson N is locked until all topics in lesson N-1 are completed.
    return ordered.map((g, idx) => {
      if (idx === 0) return { ...g, lockedByPreviousLesson: false, accessLocked: g.locked };
      const prev = ordered[idx - 1];
      const prevDone = (prev.completedTopics || 0) >= (prev.topicCount || 0) && (prev.topicCount || 0) > 0;
      const accessLocked = g.locked || !prevDone;
      return { ...g, lockedByPreviousLesson: !prevDone, accessLocked };
    });
  }, [flatLessonRows]);

  const openLessonGroup = (groupKey) => {
    const g = lessonGroups.find((x) => x.groupKey === groupKey);
    if (!g || !g.items.length) return;
    const first = g.items[0];
    if (g.accessLocked || first.locked) return;
    setLessonGroupView({ groupKey, topicIdx: first.topicIdx, lessonIdx: first.lessonIdx });
    setActiveModuleInLessonView(null);
    setExpandedLessonGroups((prev) => ({ ...prev, [groupKey]: true }));
  };

  const selectTopicInGroup = (topicIdx, lessonIdx) => {
    if (!topics[topicIdx]?.unlocked && !topics[topicIdx]?.completed) return;
    setLessonGroupView((prev) => prev ? { ...prev, topicIdx, lessonIdx } : prev);
  };

  useEffect(() => {
    if (!lessonGroupView || !activeModuleInLessonView) return;
    const group = lessonGroups.find((gg) => gg.groupKey === lessonGroupView.groupKey);
    if (!group?.items?.length) return;
    const currentIdx = group.items.findIndex(
      (it) => it.topicIdx === activeModuleInLessonView.topicIdx && it.lessonIdx === activeModuleInLessonView.lessonIdx
    );
    if (currentIdx < 0) return;
    const currentItem = group.items[currentIdx];
    const isCurrentCompleted = Boolean(topics?.[currentItem.topicIdx]?.completed);
    if (!isCurrentCompleted) return;
    const nextItem = group.items[currentIdx + 1];
    if (!nextItem || nextItem.locked) return;
    if (
      activeModuleInLessonView.topicIdx === nextItem.topicIdx &&
      activeModuleInLessonView.lessonIdx === nextItem.lessonIdx
    ) {
      return;
    }
    setLessonGroupView((prev) => prev ? { ...prev, topicIdx: nextItem.topicIdx, lessonIdx: nextItem.lessonIdx } : prev);
    setActiveModuleInLessonView({ topicIdx: nextItem.topicIdx, lessonIdx: nextItem.lessonIdx });
  }, [topics, lessonGroups, lessonGroupView, activeModuleInLessonView]);

  useEffect(() => {
    if (!lessonGroupView || !activeModuleInLessonView) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [lessonGroupView, activeModuleInLessonView]);

  useEffect(() => {
    if (!lessonGroupView || !activeModuleInLessonView) return;
    const onKey = (e) => {
      if (e.key === "Escape") setActiveModuleInLessonView(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lessonGroupView, activeModuleInLessonView]);

  return (
    <div
      ref={itemRef}
      className={`rounded-3xl border bg-white transition-all duration-500 overflow-hidden shadow-md shadow-slate-200/80 ring-1 ring-slate-900/5 ${
        highlight ? "border-teal-400 ring-2 ring-teal-100 shadow-teal-100/40" : "border-slate-200/90"
      }`}
    >
      {/* Track header */}
      <button
        type="button"
        onClick={() =>
          setTrackOpen((prev) => {
            const next = !prev;
            setActiveTrackId?.(next ? Number(x.trackId) : null);
            return next;
          })
        }
        className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 focus-visible:ring-inset"
      >
        <div className="relative h-44 sm:h-48 w-full overflow-hidden">
          <img
            src={makeTrackCoverImageUrl((Number(x.trackId) || Number(x.id) || 0), x.title, x.category)}
            alt={`${x.title} cover`}
            className="h-full w-full object-cover"
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = makeTrackCoverImageUrl((Number(x.trackId) || Number(x.id) || 0) + 877, x.title, x.category);
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/45 to-slate-900/10" />
          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0">
                <h2 className="truncate text-xl sm:text-2xl font-extrabold tracking-tight text-white drop-shadow-sm">{x.title}</h2>
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-100/95">
                  <span className="capitalize font-medium">{x.level || "Beginner"}</span>
                  <span className="text-slate-300/90">·</span>
                  <span>{x.category || "General"}</span>
                  <span className="text-slate-300/90">·</span>
                  <span>{Number(x.durationWeeks || 0) || 8} weeks</span>
                </div>
              </div>
              <span className={`inline-flex flex-shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-sm ${
                x.status === "completed" ? "bg-teal-100 text-teal-800" : "bg-amber-100 text-amber-800"
              }`}>
                {x.status === "completed" ? "Completed" : "In progress"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-gradient-to-b from-white to-slate-50/80 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full border border-slate-200/80 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">Level: {x.level || "beginner"}</span>
            <span className="rounded-full border border-slate-200/80 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">Weeks: {Number(x.durationWeeks || 0) || 8}</span>
            <span className="rounded-full border border-slate-200/80 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">Lessons: {requiredLessons}</span>
            <span className="rounded-full border border-slate-200/80 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">Topics: {totalTopics}</span>
            <span className="rounded-full border border-teal-200/80 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 shadow-sm">
              AI lessons: {Number(x.generatedLessonsCount || 0)}
            </span>
          </div>
          <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm">
            {trackOpen ? Icons.chevronUp : Icons.chevronDown}
          </span>
        </div>
      </button>

      {!trackOpen ? null : topics.length === 0 ? (
        <div className="px-5 py-10 text-center text-sm text-gray-400">No topic structure yet.</div>
      ) : lessonGroupView ? (
        (() => {
          const g = lessonGroups.find((gg) => gg.groupKey === lessonGroupView.groupKey) || null;
          const items = g?.items || [];
          const selectedMenuItem =
            items.find((it) => it.topicIdx === lessonGroupView.topicIdx && it.lessonIdx === lessonGroupView.lessonIdx) ||
            items[0] ||
            null;
          const openedModuleItem = activeModuleInLessonView
            ? items.find((it) => it.topicIdx === activeModuleInLessonView.topicIdx && it.lessonIdx === activeModuleInLessonView.lessonIdx) || null
            : null;
          const activeIdx = openedModuleItem?.topicIdx ?? selectedMenuItem?.topicIdx ?? 0;
          const activeLessonIdx = openedModuleItem?.lessonIdx ?? selectedMenuItem?.lessonIdx ?? 0;

          return (
            <>
            {openedModuleItem ? (
              <div className="fixed inset-0 z-[60] flex flex-col bg-slate-100">
                <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-emerald-900/40 bg-gradient-to-r from-emerald-700 via-green-600 to-emerald-600 px-4 py-3.5 text-white shadow-md">
                  <button
                    type="button"
                    onClick={() => setActiveModuleInLessonView(null)}
                    className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-bold backdrop-blur-sm transition hover:bg-white/25"
                  >
                    {Icons.chevronLeft}
                    <span>Back to topics</span>
                  </button>
                  <div className="hidden h-9 w-px bg-white/30 sm:block" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-100/95">{x.title}</p>
                    <p className="truncate text-base font-bold sm:text-lg">
                      {topics?.[openedModuleItem.topicIdx]?.title || `Topic ${openedModuleItem.topicIdx + 1}`}
                    </p>
                  </div>
                </header>
                <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
                  <LessonGroupNavigationAside
                    x={x}
                    topics={topics}
                    lessonGroups={lessonGroups}
                    lessonGroupView={lessonGroupView}
                    expandedLessonGroups={expandedLessonGroups}
                    setExpandedLessonGroups={setExpandedLessonGroups}
                    openedModuleItem={openedModuleItem}
                    openModal={openModal}
                    setLessonGroupView={setLessonGroupView}
                    setActiveModuleInLessonView={setActiveModuleInLessonView}
                    selectTopicInGroup={selectTopicInGroup}
                    onExitLessonGroup={() => {
                      setLessonGroupView(null);
                      setActiveModuleInLessonView(null);
                      setActiveTrackId?.(null);
                    }}
                    className="w-full max-h-[32vh] shrink-0 space-y-3 overflow-y-auto border-b border-slate-200 bg-white p-3 sm:max-h-[26vh] lg:max-h-none lg:w-[min(280px,32vw)] lg:border-b-0 lg:border-r lg:p-4 xl:w-[300px]"
                  />
                  <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-white">
                    <ModuleDetailView
                      variant="immersive"
                      x={x}
                      topics={topics}
                      activeIdx={activeIdx}
                      savingTrackId={savingTrackId}
                      runningTopicKey={runningTopicKey}
                      setItems={setItems}
                      completeTopic={completeTopic}
                      runCode={runCode}
                      openProjectModal={openProjectModal}
                      openModal={openModal}
                      activeLessonIdx={activeLessonIdx}
                      setActiveLessonIdx={(n) => setActiveLessonByTopicIdx((prev) => ({ ...prev, [activeIdx]: n }))}
                      onBack={() => setActiveModuleInLessonView(null)}
                    />
                  </div>
                </div>
              </div>
            ) : null}
            <div className={`p-4 sm:p-6 lg:h-[calc(100vh-230px)] ${openedModuleItem ? "hidden" : ""}`}>
              <div className="grid h-full gap-4 lg:grid-cols-[minmax(0,220px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
                {/* Pinned lesson side menu */}
                <LessonGroupNavigationAside
                  x={x}
                  topics={topics}
                  lessonGroups={lessonGroups}
                  lessonGroupView={lessonGroupView}
                  expandedLessonGroups={expandedLessonGroups}
                  setExpandedLessonGroups={setExpandedLessonGroups}
                  openedModuleItem={openedModuleItem}
                  openModal={openModal}
                  setLessonGroupView={setLessonGroupView}
                  setActiveModuleInLessonView={setActiveModuleInLessonView}
                  selectTopicInGroup={selectTopicInGroup}
                  onExitLessonGroup={() => {
                    setLessonGroupView(null);
                    setActiveModuleInLessonView(null);
                    setActiveTrackId?.(null);
                  }}
                  className="lg:sticky lg:top-4 self-start h-full space-y-3 overflow-y-auto pr-1"
                />

                {/* Main content area — topic workspace uses most horizontal space */}
                <section className="min-w-0 h-full overflow-y-auto pr-0 sm:pr-1 space-y-4">
                    <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-7 shadow-sm ring-1 ring-slate-900/5">
                      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                          <div className="text-sm font-bold uppercase tracking-wider text-emerald-700">Lesson workspace</div>
                          <div className="mt-2 text-xl sm:text-2xl font-bold tracking-tight text-gray-900">{g?.title || "Lesson"}</div>
                        </div>
                        <div className="text-sm text-gray-600 max-w-xl">
                          Pick a topic below and open it with <span className="font-semibold text-emerald-700">Access module</span>.
                        </div>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-1 xl:grid-cols-2">
                        {items.map((it) => {
                          const completed = Boolean(topics?.[it.topicIdx]?.completed);
                          return (
                            <div
                              key={`card-${it.itemKey}`}
                              className={`group rounded-2xl border p-5 sm:p-6 shadow-sm transition ${
                                it.locked
                                  ? "border-slate-200 bg-slate-50/90 opacity-[0.92]"
                                  : "border-slate-200/90 bg-white hover:border-teal-300/80 hover:shadow-md hover:shadow-teal-900/5"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-4">
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-bold uppercase tracking-widest text-gray-400">Topic {it.topicNumber}</div>
                                  <div className={`mt-2 text-base sm:text-lg font-semibold leading-snug ${it.locked ? "text-gray-500" : "text-gray-900"}`}>
                                    {String(topics?.[it.topicIdx]?.title || it.topicTitle || `Topic ${it.topicNumber}`)}
                                  </div>
                                </div>
                                {completed ? (
                                  <span className="inline-flex flex-shrink-0 rounded-full bg-teal-100 px-2.5 py-1 text-xs font-semibold text-teal-800">✓ Completed</span>
                                ) : it.locked ? (
                                  <span className="inline-flex flex-shrink-0 items-center gap-1 rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700">{Icons.lock} Locked</span>
                                ) : (
                                  <span className="inline-flex flex-shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">In progress</span>
                                )}
                              </div>
                              <div className="mt-5">
                                {it.locked && (
                                  <div className="mb-3 text-sm text-gray-600">
                                    Locked until the previous topic is complete and any required quiz is passed.
                                  </div>
                                )}
                                <button
                                  type="button"
                                  onClick={() => !it.locked && setActiveModuleInLessonView({ topicIdx: it.topicIdx, lessonIdx: it.lessonIdx })}
                                  disabled={it.locked}
                                  className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                                    it.locked
                                      ? "cursor-not-allowed border-slate-200 bg-slate-100 text-gray-400"
                                      : "border-emerald-500 bg-emerald-600 text-white shadow-sm hover:bg-emerald-700"
                                  }`}
                                >
                                  Access module
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                </section>
              </div>
            </div>
            </>
          );
        })()
      ) : moduleDetailIdx !== null ? (
        <ModuleDetailView
          x={x} topics={topics} activeIdx={activeDetailIdx}
          savingTrackId={savingTrackId} runningTopicKey={runningTopicKey}
          setItems={setItems} completeTopic={completeTopic} runCode={runCode}
          openProjectModal={openProjectModal}
          openModal={openModal}
          activeLessonIdx={activeLessonByTopicIdx?.[activeDetailIdx] ?? 0}
          setActiveLessonIdx={(n) => setActiveLessonByTopicIdx((prev) => ({ ...prev, [activeDetailIdx]: n }))}
          onBack={() => setModuleDetailIdx(null)}
        />
      ) : (
        <div className="p-5">
          {/* Track -> Lessons (grouped; click lesson then see its topics) */}
          <div className="mb-4 flex items-center gap-2">
            <span className="flex items-center gap-2 text-sm font-semibold text-gray-700">{Icons.book} Track lessons</span>
            <span className="ml-auto text-[11px] text-gray-400">
              {topics.filter((t) => t.completed).length}/{topics.length} topics completed
            </span>
          </div>

          <div className="space-y-2">
            {lessonGroups.length ? lessonGroups.map((g) => (
              <button
                key={g.groupKey}
                type="button"
                onClick={() => openLessonGroup(g.groupKey)}
                disabled={g.locked}
                className={`w-full rounded-xl border px-4 py-3 text-left transition ${
                  g.locked
                    ? "cursor-not-allowed border-gray-200 bg-gray-50 opacity-75"
                    : "border-gray-200 bg-white hover:border-teal-300 hover:bg-teal-50/40"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-widest text-gray-400">
                      Lesson
                    </div>
                    <div className={`mt-1 text-sm font-semibold ${g.locked ? "text-gray-500" : "text-gray-900"}`}>
                      {g.title}
                    </div>
                    <div className="mt-0.5 text-xs text-gray-400">
                      {g.topicCount} topic{g.topicCount !== 1 ? "s" : ""} inside this lesson
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {g.locked ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gray-200 px-2.5 py-1 text-[11px] font-semibold text-gray-600">
                        {Icons.lock} Locked
                      </span>
                    ) : (
                      <span className="text-gray-400">{Icons.arrowRight}</span>
                    )}
                  </div>
                </div>
              </button>
            )) : (
              <div className="rounded-xl border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500">
                No lessons generated yet.
              </div>
            )}
          </div>

          {/* End-of-course quiz */}
          {(topics.every((tt) => Boolean(tt?.completed))) && (x.endOfCourseQuizzes || []).length > 0 && (
            <div className="mt-5 rounded-xl border border-teal-200 bg-teal-50/50 p-4">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-teal-700">{Icons.award} End-of-course quiz</div>
              {(x.endOfCourseQuizzes || []).slice(0, 2).map((qz) => {
                const st = String(qz.lastAttemptStatus || "");
                const failedLike = st === "failed" || st === "timed_out";
                const passed = st === "passed";
                return (
                <div key={qz.id} className="rounded-xl border border-teal-200 bg-white p-4 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-gray-800">{qz.topic || "Final quiz"}</div>
                    <div className="text-xs text-gray-500 mt-0.5">
                      {qz.questionCount || 0} questions{qz.scoring?.passMark != null ? ` · Pass: ${qz.scoring.passMark}%` : ""}
                      {passed ? " · Passed" : failedLike ? " · Not passed yet" : ""}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    disabled={passed}
                    onClick={() => openModal?.({ type: "quiz", quizId: qz.id, title: qz.topic || "Final quiz" })}
                  >
                    {passed ? "Passed" : failedLike ? "Retake quiz" : "Open quiz"}
                  </Button>
                </div>
              );
              })}
            </div>
          )}

          {/* Extra lessons */}
          {(x.extraGeneratedLessons || []).length > 0 && (
            <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50/60 p-4">
              <div className="mb-2 text-xs font-semibold text-sky-700">Additional generated lessons (preview)</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {(x.extraGeneratedLessons || []).slice(0, 4).map((extra) => (
                  <div key={`extra-${x.trackId}-${extra.topicIndex}`} className="rounded-lg border border-sky-200 bg-white p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-sky-400">Topic {Number(extra.topicIndex) + 1}</div>
                    <div className="mt-1 text-xs font-medium text-gray-700">
                      {String(extra.lessons?.[0]?.title || extra.lessons?.[0]?.topic || "Generated lesson")}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────
   End-of-course Quiz
───────────────────────────────────────────── */
// End-of-course quiz is handled in a modal now.

/* ─────────────────────────────────────────────
   PAGE ROOT
───────────────────────────────────────────── */
export default function LearnerMyLearningPage() {
  const toast = useToast();
  const location = useLocation();
  const [loading, setLoading] = useState(true);
  const [savingTrackId, setSavingTrackId] = useState(null);
  const [runningTopicKey, setRunningTopicKey] = useState("");
  const [error, setError] = useState("");
  const [items, setItems] = useState([]);
  const [quizSessions, setQuizSessions] = useState({});
  const [submittingQuizId, setSubmittingQuizId] = useState(null);
  const [projectModal, setProjectModal] = useState({ open: false, trackId: null, topicIndex: null, url: "" });
  const [activeModal, setActiveModal] = useState({ open: false, type: "", quizId: null, trackId: null, topicIndex: null, title: "", code: "" });
  const [highlightTrackId, setHighlightTrackId] = useState(null);
  const [expandedTopicByTrack, setExpandedTopicByTrack] = useState({});
  const [search, setSearch] = useState("");
  const [activeTrackId, setActiveTrackId] = useState(null);
  const itemRefs = useRef(new Map());

  const selectedTrackId = useMemo(() => {
    const q = new URLSearchParams(location.search);
    const id = Number(q.get("trackId"));
    return Number.isFinite(id) ? id : null;
  }, [location.search]);

  const load = async (opts = {}) => {
    const silent = Boolean(opts.silent);
    try {
      if (!silent) {
        setLoading(true);
        setError("");
      }
      const { data } = await api.get("/catalog/my-enrollments");
      setItems((data?.items || []).map((x) => ({ ...x, progressPercent: Number(x.progressPercent || 0) })));
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to load enrollments");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    const expired = Object.entries(quizSessions).find(([, v]) => {
      if (!v || v.submitted || !v.attemptId) return false;
      const left = Number(v.timeLeftSec);
      return Number.isFinite(left) && left <= 0;
    });
    if (!expired || submittingQuizId) return;
    void submitQuiz(Number(expired[0]), 0);
  }, [quizSessions, submittingQuizId]);

  useEffect(() => {
    if (!selectedTrackId || !items.length) return;
    const node = itemRefs.current.get(selectedTrackId);
    if (!node) return;
    setHighlightTrackId(selectedTrackId);
    node.scrollIntoView({ behavior: "smooth", block: "center" });
    const t = setTimeout(() => setHighlightTrackId(null), 2000);
    return () => clearTimeout(t);
  }, [selectedTrackId, items]);

  useEffect(() => {
    if (!items.length) return;
    setExpandedTopicByTrack((prev) => {
      const next = { ...prev };
      for (const it of items) {
        const id = Number(it.trackId);
        if (!Number.isFinite(id) || prev?.[id] != null) continue;
        next[id] = Number.isFinite(Number(it.currentTopicIndex)) ? Number(it.currentTopicIndex) : 0;
      }
      return next;
    });
  }, [items]);

  useEffect(() => {
    const t = setInterval(() => {
      setQuizSessions((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          const s = next[k];
          if (!s?.startedAt || s?.submitted) return;
          const startedMs = new Date(s.startedAt).getTime();
          const mins = Number(s.timeLimitMinutes || 20);
          if (!Number.isFinite(startedMs) || startedMs <= 0 || !Number.isFinite(mins) || mins <= 0) return;
          const deadline = startedMs + mins * 60000;
          const left = Math.floor((deadline - Date.now()) / 1000);
          const safeLeft = Number.isFinite(left) ? Math.max(0, left) : Math.max(0, Math.floor(mins * 60));
          next[k] = { ...s, timeLeftSec: safeLeft };
        });
        return next;
      });
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const completeTopic = async (trackId, topicIndex, payload = {}) => {
    try {
      setSavingTrackId(trackId);
      await api.put(`/catalog/tracks/${trackId}/topics/${topicIndex}/complete`, payload);
      toast.push({ variant: "success", title: "Topic completed" });
      await load({ silent: true });
      setExpandedTopicByTrack((prev) => ({ ...prev, [Number(trackId)]: Number(topicIndex) + 1 }));
    } catch (e) {
      toast.push({ variant: "error", title: "Completion failed", message: e?.response?.data?.message || e.message });
    } finally { setSavingTrackId(null); }
  };

  const isValidProjectUrl = (raw) => {
    const url = String(raw || "").trim();
    if (!url) return false;
    const lower = url.toLowerCase();
    return (lower.startsWith("http://") || lower.startsWith("https://")) &&
      Boolean(lower.includes("github.com/") || lower.includes("drive.google.com/") || lower.includes("docs.google.com/") || lower.startsWith("https://"));
  };

  const openProjectModal = (trackId, topicIndex, existingUrl = "") =>
    setProjectModal({ open: true, trackId: Number(trackId), topicIndex: Number(topicIndex), url: String(existingUrl || "") });

  const openModal = (payload) => {
    const type = String(payload?.type || "");
    if (type !== "quiz" && type !== "code") return;
    const qid = payload?.quizId != null ? Number(payload.quizId) : null;
    // Fresh modal entry: drop any stale client session (e.g. after fail/retake) so "Start quiz" works.
    if (type === "quiz" && Number.isFinite(qid)) {
      setQuizSessions((prev) => {
        if (!prev?.[qid]) return prev;
        const next = { ...prev };
        delete next[qid];
        return next;
      });
    }
    setActiveModal({
      open: true,
      type,
      quizId: qid,
      trackId: payload?.trackId != null ? Number(payload.trackId) : null,
      topicIndex: payload?.topicIndex != null ? Number(payload.topicIndex) : null,
      title: String(payload?.title || (type === "quiz" ? "Quiz" : "Try it yourself")),
      code: String(payload?.code || "")
    });
  };
  const closeModal = () => setActiveModal({ open: false, type: "", quizId: null, trackId: null, topicIndex: null, title: "", code: "" });

  const saveProjectUrlToTopic = () => {
    const url = String(projectModal.url || "").trim();
    if (!isValidProjectUrl(url)) { toast.push({ variant: "error", title: "Invalid URL" }); return; }
    setItems((prev) =>
      prev.map((it) =>
        Number(it.trackId) === Number(projectModal.trackId)
          ? { ...it, topicState: (it.topicState || []).map((tt, ii) => ii === Number(projectModal.topicIndex) ? { ...tt, projectUrl: url, projectSubmitted: true } : tt) }
          : it
      )
    );
    toast.push({ variant: "success", title: "Project link saved" });
    setProjectModal({ open: false, trackId: null, topicIndex: null, url: "" });
  };

  const runCode = async (trackId, topicIndex, code) => {
    try {
      setRunningTopicKey(`${trackId}-${topicIndex}`);
      const { data } = await api.post(`/catalog/tracks/${trackId}/topics/${topicIndex}/run-code`, { language: "java", code });
      toast.push({ variant: "success", title: "Code run complete", message: data?.output || "Done" });
      setItems((prev) => prev.map((it) => Number(it.trackId) === Number(trackId) ? { ...it, topicState: (it.topicState || []).map((t, i) => i === topicIndex ? { ...t, lastRunOutput: data?.output || "" } : t) } : it));
      return String(data?.output || "");
    } catch (e) {
      toast.push({ variant: "error", title: "Run failed", message: e?.response?.data?.message || e.message });
      return "";
    } finally { setRunningTopicKey(""); }
  };

  const startQuiz = async (quizId) => {
    try {
      const { data } = await api.post(`/catalog/quizzes/${quizId}/start`);
      const quiz = data?.quiz || {};
      const questions = Array.isArray(quiz.questions) ? quiz.questions : (quiz.sections || []).flatMap((s) => s.questions || []);
      setQuizSessions((prev) => ({
        ...prev,
        [quizId]: {
          quiz, sections: Array.isArray(quiz.sections) && quiz.sections.length ? quiz.sections : [{ sectionId: 1, title: "Section 1", questions }],
          activeSection: 0, attemptId: data?.attempt?.id,
          startedAt: data?.attempt?.startedAt || new Date().toISOString(),
          timeLimitMinutes: Number(data?.attempt?.timeLimitMinutes || quiz.timeLimitMinutes || 20),
          timeLeftSec: Number(data?.attempt?.timeLimitMinutes || quiz.timeLimitMinutes || 20) * 60,
          answers: {}, codingRuns: {}, submitted: false, result: null,
          codeRunLanguage: inferQuizCodeLanguage(quiz),
        },
      }));
    } catch (e) {
      toast.push({ variant: "error", title: "Cannot start quiz", message: e?.response?.data?.message || e.message });
    }
  };

  const runQuizCode = async (quizId, questionIndex) => {
    try {
      const sess = quizSessions?.[quizId];
      const code = String(sess?.answers?.[questionIndex] || "");
      const lang = sess?.codeRunLanguage || inferQuizCodeLanguage(sess?.quiz);
      const { data } = await api.post(`/catalog/quizzes/${quizId}/questions/${questionIndex}/run-code`, {
        code,
        language: lang,
        attemptId: sess?.attemptId,
      });
      setQuizSessions((prev) => ({
        ...prev,
        [quizId]: { ...prev[quizId], codingRuns: { ...(prev[quizId]?.codingRuns || {}), [questionIndex]: { ok: Boolean(data?.ok), passedTests: Number(data?.passedTests || 0), totalTests: Number(data?.totalTests || 0), output: String(data?.output || "") } } },
      }));
      toast.push({ variant: data?.ok ? "success" : "error", title: "Code run", message: data?.output || "Done" });
    } catch (e) {
      toast.push({ variant: "error", title: "Run failed", message: e?.response?.data?.message || e.message });
    }
  };

  async function submitQuiz(quizId, projectScore = 0) {
    const sess = quizSessions[quizId];
    if (!sess?.attemptId) return;
    try {
      setSubmittingQuizId(quizId);
      const { data } = await api.post(`/catalog/quizzes/${quizId}/submit`, { attemptId: sess.attemptId, answers: sess.answers || {}, projectScore: Number(projectScore || 0) });
      setQuizSessions((prev) => ({ ...prev, [quizId]: { ...prev[quizId], submitted: true, result: data, timeLeftSec: 0 } }));
      const st = String(data?.status || "");
      const marks = data?.marks || {};
      const pm = Number(marks.passMark ?? 70);
      const total = Number(marks.totalScore ?? 0);
      const timed = Boolean(data?.timedOut);
      const pass = st === "passed";
      toast.push({
        variant: pass ? "success" : "error",
        title: timed ? "Time expired — quiz submitted" : "Quiz submitted",
        message: timed
          ? `Scored ${total.toFixed(1)}/100 (pass mark ${pm}%). Status: ${st}.`
          : `Score ${total.toFixed(1)}/100 · pass mark ${pm}% · ${pass ? "PASSED" : "NOT PASSED"} (${st}).`
      });
    } catch (e) {
      toast.push({ variant: "error", title: "Submit failed", message: e?.response?.data?.message || e.message });
    } finally {
      setSubmittingQuizId(null);
      await load({ silent: true });
    }
  }

  const filteredItems = items.filter((x) =>
    String(x.title || "").toLowerCase().includes(search.trim().toLowerCase())
  );
  const visibleItems =
    activeTrackId == null
      ? filteredItems
      : filteredItems.filter((x) => Number(x.trackId) === Number(activeTrackId));
  const totalTopics = items.reduce((sum, x) => sum + (x.topicState || []).length, 0);
  const completedTopics = items.reduce(
    (sum, x) => sum + (x.topicState || []).filter((t) => t.completed).length,
    0
  );
  const focusedTrack =
    activeTrackId == null
      ? null
      : items.find((x) => Number(x.trackId) === Number(activeTrackId)) || null;

  useEffect(() => {
    if (activeTrackId == null) return;
    const stillVisible = filteredItems.some((x) => Number(x.trackId) === Number(activeTrackId));
    if (!stillVisible) setActiveTrackId(null);
  }, [activeTrackId, filteredItems]);

  return (
    <div className="min-h-screen bg-slate-50 font-sans antialiased text-gray-900 [font-feature-settings:'kern'_1,'liga'_1]">
      {/* Page header */}
      <div className="border-b border-emerald-900/30 bg-gradient-to-r from-emerald-700 via-green-600 to-emerald-700 px-4 py-4 shadow-lg shadow-emerald-900/10 sm:px-6">
        <div className="mx-auto flex w-full max-w-[1920px] flex-wrap items-center gap-3 text-white">
          <span className="flex items-center gap-2 opacity-95">{Icons.book}</span>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">My learning</h1>
          {!loading && items.length > 0 && (
            <span className="ml-auto text-sm font-medium text-emerald-50/95">
              {items.reduce((s, x) => s + (x.topicState || []).filter((t) => t.completed).length, 0)} topics completed
            </span>
          )}
        </div>
      </div>

      {/* Content — edge-to-edge gutters for wider reading */}
      <div className="mx-auto w-full max-w-[1920px] px-3 py-6 sm:px-5 lg:px-6 xl:px-8">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-24 text-gray-400">
            <Spinner /><span className="text-sm">Loading your modules…</span>
          </div>
        ) : error ? (
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <span className="flex-shrink-0 mt-0.5">⚠</span>
            <div><div className="font-semibold">Error</div><div className="mt-0.5 text-red-700">{error}</div></div>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-gray-200 py-24">
            <div className="text-5xl">📚</div>
            <div className="text-center">
              <div className="font-semibold text-gray-600">No enrolled tracks yet</div>
              <div className="mt-1 text-sm text-gray-400">Visit the Tracks page to enroll.</div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {focusedTrack && (
              <div className="rounded-xl border border-gray-200 bg-white px-4 py-2.5">
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <button
                    type="button"
                    onClick={() => setActiveTrackId(null)}
                    className="font-semibold text-emerald-700 hover:text-emerald-900"
                  >
                    All Tracks
                  </button>
                  <span>/</span>
                  <span className="font-semibold text-gray-700 truncate">{focusedTrack.title}</span>
                </div>
              </div>
            )}
            {activeTrackId == null && (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Tracks</div>
                    <div className="mt-2 text-2xl font-bold text-gray-900">{items.length}</div>
                    <div className="mt-1 text-xs text-gray-400">Enrolled</div>
                  </div>
                  <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Topics</div>
                    <div className="mt-2 text-2xl font-bold text-gray-900">{completedTopics}</div>
                    <div className="mt-1 text-xs text-gray-400">Done of {totalTopics}</div>
                  </div>
                  <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Progress</div>
                    <div className="mt-2 text-2xl font-bold text-gray-900">
                      {Math.round(items.reduce((sum, x) => sum + Number(x.progressPercent || 0), 0) / Math.max(1, items.length))}%
                    </div>
                    <div className="mt-1 text-xs text-gray-400">Average</div>
                  </div>
                  <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Certificates</div>
                    <div className="mt-2 text-2xl font-bold text-gray-900">
                      {items.filter((x) => Number(x.progressPercent || 0) >= 100).length}
                    </div>
                    <div className="mt-1 text-xs text-gray-400">Estimated earned</div>
                  </div>
                </div>
                <div>
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search enrolled tracks..."
                    className="h-11 w-full rounded-xl border border-gray-300 bg-white px-4 text-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  />
                </div>
              </>
            )}

            {visibleItems.map((x) => (
              <TrackSection
                key={`${x.trackId}-${x.enrolledAt}`}
                x={x}
                highlight={Number(highlightTrackId) === Number(x.trackId)}
                itemRef={(el) => { if (el) itemRefs.current.set(Number(x.trackId), el); }}
                activeTrackId={activeTrackId}
                setActiveTrackId={setActiveTrackId}
                expandedTopicByTrack={expandedTopicByTrack}
                setExpandedTopicByTrack={setExpandedTopicByTrack}
                savingTrackId={savingTrackId}
                runningTopicKey={runningTopicKey}
                quizSessions={quizSessions}
                setQuizSessions={setQuizSessions}
                submittingQuizId={submittingQuizId}
                setItems={setItems}
                completeTopic={completeTopic}
                runCode={runCode}
                startQuiz={startQuiz}
                runQuizCode={runQuizCode}
                submitQuiz={submitQuiz}
                openProjectModal={openProjectModal}
                openModal={openModal}
              />
            ))}
            {!visibleItems.length ? (
              <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">
                No tracks match your search.
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Project modal */}
      {projectModal.open && (
        <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-4 bg-black/45 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white shadow-2xl">
            <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-100 text-teal-700">{Icons.link}</div>
              <div>
                <div className="text-sm font-bold text-gray-900">Submit project link</div>
                <div className="text-xs text-gray-400">GitHub, Google Drive, or any https link</div>
              </div>
            </div>
            <div className="p-5">
              <input
                className="h-11 w-full rounded-xl border border-gray-300 px-4 text-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                placeholder="https://github.com/user/repo"
                value={projectModal.url}
                onChange={(e) => setProjectModal((m) => ({ ...m, url: e.target.value }))}
              />
              {projectModal.url && !isValidProjectUrl(projectModal.url) && (
                <div className="mt-2 text-xs text-red-600">Please enter a valid https link.</div>
              )}
            </div>
            <div className="flex gap-2 border-t border-gray-100 px-5 py-4">
              <Button onClick={saveProjectUrlToTopic} disabled={!isValidProjectUrl(projectModal.url)} className="flex-1">
                Save link
              </Button>
              <Button variant="secondary" onClick={() => setProjectModal({ open: false, trackId: null, topicIndex: null, url: "" })} className="flex-1">
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Code / Quiz modal */}
      {activeModal.open && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/55 p-4 backdrop-blur-sm sm:items-center">
          <div
            className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl shadow-emerald-900/10 ${
              activeModal.type === "code" ? "max-w-6xl" : "max-w-4xl"
            }`}
          >
            <div className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-emerald-100 bg-gradient-to-r from-emerald-700 via-green-600 to-emerald-600 px-5 py-4 text-white">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-100/90">
                  {activeModal.type === "quiz" ? "Assessment" : "Code playground"}
                </div>
                <div className="truncate text-lg font-bold">{activeModal.title}</div>
                <div className="mt-1 text-xs font-medium text-emerald-50/95">
                  {activeModal.type === "quiz"
                    ? "Answer all parts, then submit before time runs out."
                    : "Edit in the editor, run against the sandbox, and inspect output below."}
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="shrink-0 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold backdrop-blur-sm transition hover:bg-white/20"
              >
                Close
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
            {activeModal.type === "code" ? (
              <CodeTryModalBody
                trackId={activeModal.trackId}
                topicIndex={activeModal.topicIndex}
                initialCode={activeModal.code}
                runCode={runCode}
                runningTopicKey={runningTopicKey}
              />
            ) : (
              <QuizModalBody
                quizId={activeModal.quizId}
                quizSessions={quizSessions}
                setQuizSessions={setQuizSessions}
                submittingQuizId={submittingQuizId}
                startQuiz={startQuiz}
                runQuizCode={runQuizCode}
                submitQuiz={submitQuiz}
                refreshEnrollments={() => load({ silent: true })}
              />
            )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CodeTryModalBody({ trackId, topicIndex, initialCode, runCode, runningTopicKey }) {
  const [code, setCode] = useState(() => formatLessonCodeDisplay(String(initialCode ?? "")));
  const [output, setOutput] = useState("");

  useEffect(() => {
    setCode(formatLessonCodeDisplay(String(initialCode ?? "")));
    setOutput("");
  }, [initialCode, trackId, topicIndex]);

  const lines = code.split("\n");
  const canRun = Boolean(String(code || "").trim()) && Number.isFinite(Number(trackId)) && Number.isFinite(Number(topicIndex));
  const isRunning = runningTopicKey === `${trackId}-${topicIndex}`;

  const handleRun = async () => {
    setOutput(await runCode(trackId, topicIndex, code));
  };

  return (
    <div className="grid min-h-[min(560px,72vh)] gap-0 lg:grid-cols-2">
      <div className="flex min-h-[280px] flex-col border-b border-slate-200 lg:min-h-0 lg:border-b-0 lg:border-r">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#161b22] px-3 py-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Source</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!canRun || isRunning}
              onClick={handleRun}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isRunning ? "Running…" : "▶ Run"}
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  void navigator.clipboard.writeText(code);
                } catch {
                  /* ignore */
                }
              }}
              className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              Copy
            </button>
            <button
              type="button"
              onClick={() => setCode(formatLessonCodeDisplay(String(initialCode ?? "")))}
              className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              Reset
            </button>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 bg-[#0d1117]">
          <div className="w-12 shrink-0 select-none border-r border-slate-800 py-3 pr-2 text-right font-mono text-xs font-semibold leading-[1.65] text-slate-500 sm:w-14">
            {lines.map((_, i) => (
              <div key={`ln-${i}`}>{i + 1}</div>
            ))}
          </div>
          <textarea
            spellCheck={false}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="min-h-[260px] w-full resize-none bg-transparent px-3 py-3 font-mono text-[15px] font-semibold leading-[1.65] text-slate-100 outline-none placeholder:text-slate-600 sm:min-h-[340px] sm:px-4 sm:text-base"
          />
        </div>
      </div>
      <div className="flex min-h-[220px] flex-col bg-slate-50 lg:min-h-0">
        <div className="border-b border-slate-200 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Console
        </div>
        <pre className="min-h-[180px] flex-1 overflow-auto whitespace-pre-wrap px-4 py-3 font-mono text-[15px] font-semibold leading-relaxed text-slate-900 sm:text-base">
          {output || <span className="font-medium text-slate-400">Output appears here after you run.</span>}
        </pre>
      </div>
    </div>
  );
}

function inferQuizCodeLanguage(quiz) {
  const s = String(quiz?.codingLanguage || "").trim().toLowerCase();
  if (["java", "python", "javascript", "typescript"].includes(s)) return s;
  const t = String(quiz?.topic || quiz?.targetTopicTitle || "").toLowerCase();
  if (t.includes("python")) return "python";
  if (t.includes("typescript") || /\bts\b/.test(t)) return "typescript";
  if (t.includes("javascript") || t.includes("node") || t.includes("react")) return "javascript";
  if (t.includes("java") && !t.includes("javascript")) return "java";
  return "java";
}

function QuizModalBody({ quizId, quizSessions, setQuizSessions, submittingQuizId, startQuiz, runQuizCode, submitQuiz, refreshEnrollments }) {
  const sess = quizId != null ? quizSessions?.[quizId] : null;
  const fmtTime = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  const flatQuestions = sess && !sess.submitted ? (sess.sections || []).flatMap((s) => s.questions || []) : [];
  const totalQuizQ = flatQuestions.length;
  const answeredQuizQ =
    sess && !sess.submitted
      ? flatQuestions.reduce((n, _, gi) => n + (String(sess.answers?.[gi] || "").trim() ? 1 : 0), 0)
      : 0;
  const quizProgressPct = totalQuizQ ? Math.round((answeredQuizQ / totalQuizQ) * 100) : 0;

  const questionStem = (qq) =>
    [qq?.question, qq?.questionText, qq?.stem, qq?.prompt, qq?.title, qq?.text, qq?.body]
      .map((x) => String(x ?? "").trim())
      .find(Boolean) || "";

  const questionOptions = (qq) => {
    const raw = qq?.options ?? qq?.choices ?? qq?.answerChoices;
    if (!Array.isArray(raw)) return [];
    return raw
      .map((o) => (typeof o === "string" ? o.trim() : String(o?.text ?? o?.label ?? o?.value ?? "").trim()))
      .filter(Boolean);
  };

  if (!quizId) return <div className="p-5 text-sm text-gray-500">Quiz not found.</div>;

  return (
    <div className="p-5">
      {!sess ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-100 bg-emerald-50/90 px-5 py-4 shadow-sm">
          <div>
            <div className="text-sm font-bold text-emerald-950">Ready to begin?</div>
            <div className="text-xs font-medium text-emerald-800/90">The timer starts when you press start.</div>
          </div>
          <Button size="sm" onClick={() => startQuiz(quizId)} className="shadow-md shadow-emerald-900/10">
            Start quiz
          </Button>
        </div>
      ) : sess.submitted ? (
        <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${
                sess.result?.status === "passed"
                  ? "bg-emerald-600 text-white"
                  : sess.result?.timedOut
                    ? "bg-amber-600 text-white"
                    : "bg-rose-600 text-white"
              }`}
            >
              {sess.result?.timedOut ? "Timed out" : sess.result?.status === "passed" ? "Passed" : "Not passed"}
            </span>
            <span className="text-xs font-semibold text-emerald-900">
              Pass mark: {Number(sess.result?.marks?.passMark ?? 70)}%
            </span>
          </div>
          <div className="text-lg font-bold text-emerald-950">
            Overall: {Number(sess.result?.marks?.totalScore ?? 0).toFixed(1)} / 100
          </div>
          <div className="grid gap-2 text-sm text-emerald-900 sm:grid-cols-2">
            <div>
              <span className="font-semibold">Quiz points earned: </span>
              {Number(sess.result?.marks?.quizScore ?? 0).toFixed(1)} / {Number(sess.result?.marks?.quizMax ?? 0).toFixed(1)}
            </div>
            <div>
              <span className="font-semibold">Project (submitted): </span>
              {Number(sess.result?.marks?.projectScore ?? 0).toFixed(1)}
            </div>
          </div>
          <p className="text-xs text-emerald-800/90">
            {sess.result?.timedOut
              ? "The timer reached zero; your answers were submitted automatically and scored."
              : sess.result?.status === "passed"
                ? "Great work — you met the pass mark."
                : "You can retake: the system will serve a new AI-generated question set (same number of questions and total marks), shuffled for this attempt."}
          </p>
          {sess.result?.status !== "passed" && (
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setQuizSessions((prev) => {
                    const n = { ...prev };
                    delete n[quizId];
                    return n;
                  });
                  setTimeout(() => {
                    void startQuiz(quizId);
                    refreshEnrollments?.();
                  }, 0);
                }}
              >
                Retake with new questions
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-100 bg-gradient-to-r from-emerald-50 to-green-50 px-4 py-3 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold text-emerald-950">
              <span>Progress</span>
              <span>
                {answeredQuizQ}/{totalQuizQ} answered
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-emerald-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-green-600 transition-all duration-300"
                style={{ width: `${quizProgressPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-bold text-gray-800">{sess.quiz?.topic || "Quiz"}</div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <span className="whitespace-nowrap">Runner</span>
                <select
                  className="max-w-[140px] rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800 shadow-sm"
                  value={sess.codeRunLanguage || inferQuizCodeLanguage(sess.quiz)}
                  onChange={(e) =>
                    setQuizSessions((prev) => ({
                      ...prev,
                      [quizId]: { ...prev[quizId], codeRunLanguage: e.target.value }
                    }))
                  }
                >
                  <option value="java">Java</option>
                  <option value="python">Python</option>
                  <option value="javascript">JavaScript</option>
                  <option value="typescript">TypeScript</option>
                </select>
              </label>
              <div className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold shadow-sm ${(sess.timeLeftSec || 0) < 60 ? "bg-red-500 text-white" : "bg-emerald-600 text-white"}`}>
                Time left: {fmtTime(sess.timeLeftSec || 0)}
              </div>
            </div>
          </div>

          {(sess.sections || []).length > 1 && (
            <div className="flex flex-wrap gap-2">
              {(sess.sections || []).map((s, sIdx) => (
                <button
                  key={sIdx}
                  type="button"
                  onClick={() => setQuizSessions((prev) => ({ ...prev, [quizId]: { ...prev[quizId], activeSection: sIdx } }))}
                  className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${sess.activeSection === sIdx ? "bg-gradient-to-r from-emerald-600 to-green-600 text-white shadow-md" : "border border-slate-200 bg-white text-gray-600 hover:border-emerald-300"}`}
                >
                  {s.title || `Section ${sIdx + 1}`}
                </button>
              ))}
            </div>
          )}

          <div className="max-h-[52vh] space-y-4 overflow-y-auto pr-1">
            {((sess.sections || [])[sess.activeSection]?.questions || []).map((qq, localIdx) => {
              const flatBefore = (sess.sections || []).slice(0, sess.activeSection).reduce((s, sec) => s + (sec.questions?.length || 0), 0);
              const globalIdx = flatBefore + localIdx;
              const val = sess.answers?.[globalIdx] || "";
              const codingRun = sess.codingRuns?.[globalIdx] || null;
              const stem = questionStem(qq);
              const opts = questionOptions(qq);
              const qType = String(qq?.type || "").toLowerCase();
              const effectiveType =
                qType === "mcq" || (opts.length > 0 && qType !== "coding")
                  ? "mcq"
                  : qType === "coding"
                    ? "coding"
                    : "open";
              return (
                <div key={globalIdx} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ring-1 ring-slate-900/[0.04]">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">
                    Question {globalIdx + 1}
                    {Number(qq?.marks) > 0 ? (
                      <span className="ml-2 font-semibold normal-case text-slate-600">({Number(qq.marks)} pts)</span>
                    ) : null}
                  </div>
                  <div className="whitespace-pre-wrap text-base font-semibold leading-snug text-gray-900">{stem || "—"}</div>
                  {effectiveType === "mcq" ? (
                    <div className="space-y-2">
                      {(opts.length ? opts : []).map((opt, oi) => (
                        <label key={`${quizId}-${globalIdx}-${oi}`} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition ${val === opt ? "border-emerald-500 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-200" : "border-gray-200 bg-slate-50 text-gray-800 hover:border-emerald-200"}`}>
                          <input
                            type="radio"
                            name={`${quizId}-${globalIdx}`}
                            checked={val === opt}
                            onChange={() => setQuizSessions((prev) => ({ ...prev, [quizId]: { ...prev[quizId], answers: { ...(prev[quizId].answers || {}), [globalIdx]: opt } } }))}
                            className="accent-emerald-600"
                          />
                          {opt}
                        </label>
                      ))}
                      {!opts.length ? (
                        <div className="text-sm text-amber-800">No multiple-choice options were returned for this question. Ask your instructor to re-generate the quiz.</div>
                      ) : null}
                    </div>
                  ) : effectiveType === "coding" ? (
                    <div className="space-y-2">
                      {String(qq?.starterCode || "").trim() ? (
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800">
                          <div className="mb-1 font-semibold text-slate-700">Starter code (copy or edit below)</div>
                          <pre className="max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[12px] leading-relaxed">{String(qq.starterCode)}</pre>
                        </div>
                      ) : null}
                      <textarea
                        rows={8}
                        className="w-full rounded-xl border border-slate-200 bg-[#0d1117] p-3 font-mono text-[13px] text-slate-100 outline-none ring-emerald-500/30 focus:border-emerald-500 focus:ring-2"
                        value={val}
                        onChange={(e) => setQuizSessions((prev) => ({ ...prev, [quizId]: { ...prev[quizId], answers: { ...(prev[quizId].answers || {}), [globalIdx]: e.target.value } } }))}
                      />
                      <div className="flex flex-wrap items-start gap-2">
                        <Button size="sm" variant="secondary" onClick={() => runQuizCode(quizId, globalIdx)}>
                          Run code
                        </Button>
                        {codingRun ? (
                          <div className="min-w-0 flex-1 space-y-1">
                            <div
                              className={`text-xs font-bold uppercase tracking-wide ${
                                codingRun.ok && Number(codingRun.passedTests || 0) >= Number(codingRun.totalTests || 1)
                                  ? "text-emerald-700"
                                  : Number(codingRun.passedTests || 0) > 0
                                    ? "text-amber-700"
                                    : codingRun.ok
                                      ? "text-emerald-700"
                                      : "text-rose-700"
                              }`}
                            >
                              {codingRun.ok && Number(codingRun.passedTests || 0) >= Number(codingRun.totalTests || 1)
                                ? "Tests: PASSED"
                                : Number(codingRun.passedTests || 0) > 0
                                  ? `Tests: partial (${codingRun.passedTests}/${codingRun.totalTests})`
                                  : codingRun.ok
                                    ? "Structure OK (no test hints matched in text)"
                                    : "Tests: fix structure or hints"}
                            </div>
                            <div className={`text-xs font-medium leading-snug ${codingRun.ok ? "text-emerald-800" : "text-rose-800"}`}>{codingRun.output}</div>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <textarea
                      rows={4}
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                      value={val}
                      onChange={(e) => setQuizSessions((prev) => ({ ...prev, [quizId]: { ...prev[quizId], answers: { ...(prev[quizId].answers || {}), [globalIdx]: e.target.value } } }))}
                    />
                  )}
                </div>
              );
            })}
          </div>

          <Button className="w-full shadow-md shadow-emerald-900/10 sm:w-auto" onClick={() => submitQuiz(quizId, 0)} disabled={submittingQuizId === quizId || (sess.timeLeftSec || 0) <= 0}>
            {submittingQuizId === quizId ? "Submitting…" : "Submit quiz"}
          </Button>
        </div>
      )}
    </div>
  );
}