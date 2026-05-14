import { useEffect, useMemo, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import { Input, Label, Textarea, Select } from "../components/ui/Field";
import InstructorPageFrame from "../components/instructor/InstructorPageFrame";

export default function InstructorQuizAIPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [tracks, setTracks] = useState([]);
  const [generatedLessonTargets, setGeneratedLessonTargets] = useState([]);
  const [generatedTopicTargets, setGeneratedTopicTargets] = useState([]);
  const [quizScore, setQuizScore] = useState("");
  const [projectScore, setProjectScore] = useState("");
  const [codeInput, setCodeInput] = useState("public class Main {\n  public static void main(String[] args) {\n    System.out.println(\"Hello Quiz\");\n  }\n}");
  const [codeOutput, setCodeOutput] = useState("");
  const [runningCode, setRunningCode] = useState(false);
  const [form, setForm] = useState({
    trackId: "",
    topic: "",
    difficulty: "intermediate",
    questionCount: 10,
    questionCountByType: {
      mcq: 10,
      open: 6,
      coding: 4
    },
    mcqChoiceCount: 3,
    timeLimitMinutes: 20,
    assessmentScope: "topic",
    questionTypes: ["mcq"],
    targetTopicIndex: "",
    targetTopicOptionKey: "",
    targetLessonKey: "",
    passMark: 70,
    includeProjectScore: false,
    projectMaxScore: 100,
    projectWeightPercent: 30,
    quizWeightPercent: 70,
    mcqMarks: 5,
    openMarks: 10,
    codingMarks: 20,
    codingPassThresholdPercent: 60,
    includeProjectTask: false,
    projectBrief: "",
    constraints: "",
    codingLanguage: "auto"
  });

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/catalog/my-tracks", { params: { page: 1, limit: 100 } });
        setTracks(data?.items || []);
      } catch {
        setTracks([]);
      }
    })();
  }, []);

  useEffect(() => {
    (async () => {
      if (!Number.isFinite(Number(form.trackId)) || Number(form.trackId) <= 0) {
        setGeneratedLessonTargets([]);
        setGeneratedTopicTargets([]);
        return;
      }
      try {
        const { data } = await api.get("/me/generated", {
          params: {
            page: 1,
            limit: 100,
            type: "lesson",
            trackId: Number(form.trackId)
          }
        });
        const rows = Array.isArray(data?.items) ? data.items : [];
        const extractedLessons = [];
        const extractedTopics = [];
        rows.forEach((row) => {
          const payload = row?.payload && typeof row.payload === "object" ? row.payload : {};
          const body = payload?.payload && typeof payload.payload === "object" ? payload.payload : payload;
          const topicLessons = Array.isArray(body?.topicLessons) ? body.topicLessons : [];
          if (topicLessons.length) {
            topicLessons.forEach((tl) => {
              const idxRaw = Number(tl?.targetTopicIndex ?? tl?.topicIndex ?? tl?.moduleIndex);
              const idx = Number.isFinite(idxRaw) ? idxRaw : null;
              if (!Number.isFinite(idx) || idx < 0) return;
              const topicName = String(tl?.targetTopicTitle || tl?.topic || "").trim();
              extractedTopics.push({
                key: `content-${Number(row?.id)}-topic-${Number(tl?.order || 0)}-${idx}`,
                topicIndex: idx,
                title: topicName || `Topic ${idx + 1}`
              });
            });
            const idxs = topicLessons
              .map((tl) => Number(tl?.targetTopicIndex ?? tl?.topicIndex ?? tl?.moduleIndex))
              .filter((n) => Number.isFinite(n) && n >= 0)
              .sort((a, b) => a - b);
            const gateIndex = idxs.length ? idxs[idxs.length - 1] : null;
            extractedLessons.push({
              value: `content-${Number(row?.id)}`,
              topicIndex: gateIndex,
              title: String(body?.title || topicLessons?.[0]?.topic || body?.topic || "").trim()
            });
          } else {
            const idxRaw = Number(body?.targetTopicIndex);
            const idx = Number.isFinite(idxRaw) ? idxRaw : null;
            if (Number.isFinite(idx) && idx >= 0) {
              const topicName = String(body?.targetTopicTitle || body?.topic || "").trim();
              extractedTopics.push({
                key: `content-${Number(row?.id)}-single-${idx}`,
                topicIndex: idx,
                title: topicName || `Topic ${idx + 1}`
              });
            }
            extractedLessons.push({
              value: `content-${Number(row?.id)}`,
              topicIndex: idx,
              title: String(body?.title || body?.targetTopicTitle || body?.topic || "").trim()
            });
          }
        });
        setGeneratedTopicTargets(extractedTopics);
        setGeneratedLessonTargets(
          extractedLessons
            .filter((x) => Number.isFinite(Number(x.topicIndex)) && Number(x.topicIndex) >= 0)
            .map((x, idx) => ({
              value: x.value,
              topicIndex: Number(x.topicIndex),
              lessonLabel: `Lesson ${idx + 1}: ${x.title || `Generated Lesson ${idx + 1}`}`
            }))
        );
      } catch {
        setGeneratedLessonTargets([]);
        setGeneratedTopicTargets([]);
      }
    })();
  }, [form.trackId]);

  const scorePreview = useMemo(() => {
    if (!result?.scoring) return null;
    const quizRaw = Number(quizScore || 0);
    const projectRaw = Number(projectScore || 0);
    const quizMax = Number(result.scoring.quizMax || 0);
    const projectMax = Number(result.scoring.projectMax || 0);
    const quizWeight = Number(result.scoring.quizWeightPercent || 0);
    const projectWeight = Number(result.scoring.projectWeightPercent || 0);
    const quizPart = quizMax > 0 ? (quizRaw / quizMax) * quizWeight : 0;
    const projectPart = projectMax > 0 ? (projectRaw / projectMax) * projectWeight : 0;
    const total = Math.max(0, Math.min(100, quizPart + projectPart));
    return {
      total,
      passMark: Number(result.scoring.passMark || 0),
      status: total >= Number(result.scoring.passMark || 0) ? "PASS" : "NOT PASS"
    };
  }, [projectScore, quizScore, result]);

  const selectedTrack = useMemo(
    () => tracks.find((t) => Number(t.id) === Number(form.trackId)) || null,
    [form.trackId, tracks]
  );
  const curriculumOptions = useMemo(() => {
    const list = Array.isArray(selectedTrack?.curriculum) ? selectedTrack.curriculum : [];
    return list.map((topic, idx) => ({
      value: String(idx),
      label: `${idx + 1}. ${topic?.title || `Topic ${idx + 1}`}${topic?.type ? ` (${topic.type})` : ""}`
    }));
  }, [selectedTrack]);
  const topicOptions = useMemo(() => {
    if (generatedTopicTargets.length) {
      return generatedTopicTargets.map((x, idx) => ({
        value: x.key,
        topicIndex: x.topicIndex,
        label: `Topic ${idx + 1}: ${x.title}`
      }));
    }
    const cleanCurriculumTitle = (raw) =>
      String(raw || "")
        .replace(/^\d+\.\s*/, "")
        .replace(/^Topic\s+\d+\s*-\s*/i, "")
        .trim();
    return curriculumOptions.map((x, idx) => {
      const curriculumTitle = cleanCurriculumTitle(x.label);
      const finalTitle = curriculumTitle || `Topic ${idx + 1}`;
      return { value: x.value, topicIndex: Number(x.value), label: `Topic ${idx + 1}: ${finalTitle}` };
    });
  }, [curriculumOptions, generatedTopicTargets]);
  const lessonOptions = useMemo(() => {
    if (generatedLessonTargets.length) {
      return generatedLessonTargets.map((x) => ({ value: x.value, label: x.lessonLabel, topicIndex: x.topicIndex }));
    }
    const list = Array.isArray(selectedTrack?.curriculum) ? selectedTrack.curriculum : [];
    return list.map((topic, idx) => ({
      value: `lesson-${idx + 1}`,
      label: `Lesson ${idx + 1}: ${topic?.title || `Topic ${idx + 1}`}`,
      topicIndex: idx
    }));
  }, [generatedLessonTargets, selectedTrack]);
  const totalQuestions = useMemo(
    () =>
      form.questionTypes.reduce(
        (sum, t) => sum + Math.max(0, Number(form.questionCountByType?.[t] || 0)),
        0
      ),
    [form.questionCountByType, form.questionTypes]
  );

  const generate = async () => {
    try {
      setLoading(true);
      setError("");
      const payload = {
        trackId: Number(form.trackId),
        topic: form.topic.trim(),
        difficulty: form.difficulty,
        questionCount: Math.max(1, Number(totalQuestions || form.questionCount || 10)),
        questionCountByType: form.questionTypes.reduce((acc, t) => {
          acc[t] = Math.max(1, Number(form.questionCountByType?.[t] || 1));
          return acc;
        }, {}),
        mcqChoiceCount: Math.max(2, Number(form.mcqChoiceCount || 3)),
        timeLimitMinutes: Number(form.timeLimitMinutes || 20),
        assessmentScope: form.assessmentScope,
        questionTypes: form.questionTypes,
        targetTopicIndex:
          (form.assessmentScope === "topic" && form.targetTopicIndex !== "") ||
          (form.assessmentScope === "end_of_lesson" && form.targetTopicIndex !== "")
            ? Number(form.targetTopicIndex)
            : undefined,
        targetTopicTitle:
          (form.assessmentScope === "topic" || form.assessmentScope === "end_of_lesson") &&
          form.targetTopicIndex !== "" &&
          Number.isFinite(Number(form.targetTopicIndex))
            ? topicOptions.find((x) => Number(x.topicIndex) === Number(form.targetTopicIndex))?.label || ""
            : "",
        passMark: Number(form.passMark || 70),
        includeProjectScore: Boolean(form.includeProjectScore),
        projectMaxScore: Number(form.projectMaxScore || 100),
        projectWeightPercent: Number(form.projectWeightPercent || 0),
        quizWeightPercent: Number(form.quizWeightPercent || 100),
        mcqMarks: Number(form.mcqMarks || 5),
        openMarks: Number(form.openMarks || 10),
        codingMarks: Number(form.codingMarks || 20),
        codingPassThresholdPercent: Number(form.codingPassThresholdPercent || 60),
        includeProjectTask: Boolean(form.includeProjectTask),
        projectBrief: String(form.projectBrief || ""),
        constraints: form.constraints
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
        codingLanguage: form.codingLanguage || "auto"
      };
      const { data } = await api.post("/ai/quiz", payload);
      setResult({
        ...((data && data.payload) || data),
        settings: {
          difficulty: form.difficulty,
          questionCount: Math.max(1, Number(totalQuestions || form.questionCount || 10)),
          timeLimitMinutes: Number(form.timeLimitMinutes || 20)
        }
      });
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to generate quiz");
    } finally {
      setLoading(false);
    }
  };

  const runCode = async () => {
    try {
      setRunningCode(true);
      setCodeOutput("");
      const { data } = await api.post("/ai/run-code", { language: "java", code: codeInput });
      setCodeOutput(String(data?.output || ""));
    } catch (e) {
      setCodeOutput(e?.response?.data?.message || e.message || "Run failed");
    } finally {
      setRunningCode(false);
    }
  };

  return (
    <InstructorPageFrame
      title="Quiz AI"
      description="Generate smarter assessments with richer controls for scoring, timing, and question mix."
      badge="AI Quiz"
      stats={[
        { label: "Track options", value: tracks.length },
        { label: "Selected types", value: form.questionTypes.length },
        { label: "Total questions", value: Math.max(0, Number(totalQuestions || 0)) }
      ]}
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5 shadow-sm ring-1 ring-slate-100">
          <div className="grid gap-4">
            <div>
              <Label htmlFor="track">Track</Label>
              <div className="mt-2">
                <Select
                  id="track"
                  value={form.trackId}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      trackId: e.target.value,
                      targetTopicIndex: "",
                      targetTopicOptionKey: "",
                      targetLessonKey: ""
                    }))
                  }
                >
                  <option value="">Select track</option>
                  {tracks.map((t) => (
                    <option key={t.id} value={t.id}>{t.title}</option>
                  ))}
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="topic">Quiz title/topic</Label>
              <div className="mt-2">
                <Input id="topic" value={form.topic} onChange={(e) => setForm((f) => ({ ...f, topic: e.target.value }))} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="difficulty">Difficulty</Label>
                <div className="mt-2">
                  <Select id="difficulty" value={form.difficulty} onChange={(e) => setForm((f) => ({ ...f, difficulty: e.target.value }))}>
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                  </Select>
                </div>
              </div>
              <div>
                <Label htmlFor="count">Total questions</Label>
                <div className="mt-2">
                  <Input id="count" type="number" value={Math.max(0, Number(totalQuestions || 0))} readOnly />
                </div>
              </div>
              <div>
                <Label htmlFor="time">Time limit (min)</Label>
                <div className="mt-2">
                  <Input id="time" type="number" value={form.timeLimitMinutes} onChange={(e) => setForm((f) => ({ ...f, timeLimitMinutes: e.target.value }))} />
                </div>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="scope">Scope</Label>
                <div className="mt-2">
                  <Select
                    id="scope"
                    value={form.assessmentScope}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        assessmentScope: e.target.value,
                        targetTopicIndex: e.target.value === "topic" ? f.targetTopicIndex : "",
                        targetTopicOptionKey: e.target.value === "topic" ? f.targetTopicOptionKey : "",
                        targetLessonKey: e.target.value === "end_of_lesson" ? f.targetLessonKey : ""
                      }))
                    }
                  >
                    <option value="topic">Topic quiz</option>
                    <option value="end_of_lesson">End of lesson quiz</option>
                    <option value="end_of_course">End of course quiz</option>
                  </Select>
                </div>
              </div>
              <div>
                <Label htmlFor="pass">Pass mark (%)</Label>
                <div className="mt-2">
                  <Input id="pass" type="number" value={form.passMark} onChange={(e) => setForm((f) => ({ ...f, passMark: e.target.value }))} />
                </div>
              </div>
              <div>
                <Label htmlFor="coding-lang">Coding “Run” language default</Label>
                <div className="mt-2">
                  <Select
                    id="coding-lang"
                    value={form.codingLanguage}
                    onChange={(e) => setForm((f) => ({ ...f, codingLanguage: e.target.value }))}
                  >
                    <option value="auto">Auto (from topic title)</option>
                    <option value="java">Java</option>
                    <option value="python">Python</option>
                    <option value="javascript">JavaScript</option>
                    <option value="typescript">TypeScript</option>
                  </Select>
                </div>
                <p className="mt-1 text-xs text-slate-500">Learners can override per quiz. Stored on the quiz for grading hints.</p>
              </div>
            </div>
            {form.assessmentScope === "topic" ? (
              <div>
                <Label htmlFor="target-topic">Choose topic target</Label>
                <div className="mt-2">
                  <Select
                    id="target-topic"
                    value={generatedTopicTargets.length ? form.targetTopicOptionKey : form.targetTopicIndex}
                    onChange={(e) => {
                      const nextValue = e.target.value;
                      if (generatedTopicTargets.length) {
                        const selected = topicOptions.find((opt) => opt.value === nextValue);
                        setForm((f) => ({
                          ...f,
                          targetTopicOptionKey: nextValue,
                          targetTopicIndex: Number.isFinite(Number(selected?.topicIndex)) ? String(Number(selected.topicIndex)) : ""
                        }));
                        return;
                      }
                      setForm((f) => ({ ...f, targetTopicIndex: nextValue }));
                    }}
                    disabled={!form.trackId}
                  >
                    <option value="">{form.trackId ? "Select topic" : "Choose track first"}</option>
                    {topicOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  This quiz will unlock after learners complete the selected topic.
                </p>
              </div>
            ) : form.assessmentScope === "end_of_lesson" ? (
              <div>
                <Label htmlFor="target-lesson">Choose lesson target</Label>
                <div className="mt-2">
                  <Select
                    id="target-lesson"
                    value={form.targetLessonKey}
                    onChange={(e) => {
                      const nextValue = e.target.value;
                      const selected = lessonOptions.find((opt) => opt.value === nextValue);
                      setForm((f) => ({
                        ...f,
                        targetLessonKey: nextValue,
                        targetTopicIndex: Number.isFinite(Number(selected?.topicIndex)) ? String(Number(selected.topicIndex)) : "",
                        topic: selected ? selected.label : f.topic
                      }));
                    }}
                    disabled={!form.trackId}
                  >
                    <option value="">{form.trackId ? "Select lesson" : "Choose track first"}</option>
                    {lessonOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  This quiz opens after learners complete all topics in the selected lesson.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs text-teal-800">
                End-of-course quiz applies to the full track and opens only after full track completion.
              </div>
            )}
            <div>
              <Label>Question types</Label>
              <div className="mt-2 flex flex-wrap gap-3 text-sm">
                {[
                  ["mcq", "Multiple choice"],
                  ["open", "Open answer"],
                  ["coding", "Coding + run"]
                ].map(([id, label]) => (
                  <label key={id} className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.questionTypes.includes(id)}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          questionTypes: e.target.checked
                            ? Array.from(new Set([...f.questionTypes, id]))
                            : f.questionTypes.filter((x) => x !== id)
                        }))
                      }
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              {form.questionTypes.includes("mcq") ? (
                <div>
                  <Label htmlFor="mcq-qcount">MCQ questions</Label>
                  <div className="mt-2">
                    <Input
                      id="mcq-qcount"
                      type="number"
                      value={form.questionCountByType.mcq}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          questionCountByType: { ...f.questionCountByType, mcq: Number(e.target.value || 0) }
                        }))
                      }
                    />
                  </div>
                </div>
              ) : null}
              {form.questionTypes.includes("open") ? (
                <div>
                  <Label htmlFor="open-qcount">Open questions</Label>
                  <div className="mt-2">
                    <Input
                      id="open-qcount"
                      type="number"
                      value={form.questionCountByType.open}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          questionCountByType: { ...f.questionCountByType, open: Number(e.target.value || 0) }
                        }))
                      }
                    />
                  </div>
                </div>
              ) : null}
              {form.questionTypes.includes("coding") ? (
                <div>
                  <Label htmlFor="coding-qcount">Coding questions</Label>
                  <div className="mt-2">
                    <Input
                      id="coding-qcount"
                      type="number"
                      value={form.questionCountByType.coding}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          questionCountByType: { ...f.questionCountByType, coding: Number(e.target.value || 0) }
                        }))
                      }
                    />
                  </div>
                </div>
              ) : null}
              {form.questionTypes.includes("mcq") ? (
                <div>
                  <Label htmlFor="mcq-choice-count">MCQ choices count</Label>
                  <div className="mt-2">
                    <Input
                      id="mcq-choice-count"
                      type="number"
                      min={2}
                      max={6}
                      value={form.mcqChoiceCount}
                      onChange={(e) => setForm((f) => ({ ...f, mcqChoiceCount: Number(e.target.value || 3) }))}
                    />
                  </div>
                </div>
              ) : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <Label htmlFor="mcq-marks">MCQ marks/q</Label>
                <div className="mt-2">
                  <Input id="mcq-marks" type="number" value={form.mcqMarks} onChange={(e) => setForm((f) => ({ ...f, mcqMarks: e.target.value }))} />
                </div>
              </div>
              <div>
                <Label htmlFor="open-marks">Open marks/q</Label>
                <div className="mt-2">
                  <Input id="open-marks" type="number" value={form.openMarks} onChange={(e) => setForm((f) => ({ ...f, openMarks: e.target.value }))} />
                </div>
              </div>
              <div>
                <Label htmlFor="coding-marks">Coding marks/q</Label>
                <div className="mt-2">
                  <Input id="coding-marks" type="number" value={form.codingMarks} onChange={(e) => setForm((f) => ({ ...f, codingMarks: e.target.value }))} />
                </div>
              </div>
              <div>
                <Label htmlFor="coding-pass">Coding pass tests %</Label>
                <div className="mt-2">
                  <Input
                    id="coding-pass"
                    type="number"
                    value={form.codingPassThresholdPercent}
                    onChange={(e) => setForm((f) => ({ ...f, codingPassThresholdPercent: e.target.value }))}
                  />
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.includeProjectScore}
                  onChange={(e) => setForm((f) => ({ ...f, includeProjectScore: e.target.checked }))}
                />
                Include project score in total mark
              </label>
              {form.includeProjectScore ? (
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div>
                    <Label htmlFor="proj-max">Project max</Label>
                    <div className="mt-2">
                      <Input id="proj-max" type="number" value={form.projectMaxScore} onChange={(e) => setForm((f) => ({ ...f, projectMaxScore: e.target.value }))} />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="quiz-w">Quiz weight %</Label>
                    <div className="mt-2">
                      <Input id="quiz-w" type="number" value={form.quizWeightPercent} onChange={(e) => setForm((f) => ({ ...f, quizWeightPercent: e.target.value }))} />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="proj-w">Project weight %</Label>
                    <div className="mt-2">
                      <Input id="proj-w" type="number" value={form.projectWeightPercent} onChange={(e) => setForm((f) => ({ ...f, projectWeightPercent: e.target.value }))} />
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.includeProjectTask}
                  onChange={(e) => setForm((f) => ({ ...f, includeProjectTask: e.target.checked }))}
                />
                Require project task for this quiz
              </label>
              {form.includeProjectTask ? (
                <div className="mt-2">
                  <Textarea
                    rows={3}
                    value={form.projectBrief}
                    onChange={(e) => setForm((f) => ({ ...f, projectBrief: e.target.value }))}
                    placeholder="Describe the project learners must build after quiz..."
                  />
                </div>
              ) : null}
            </div>
            <div>
              <Label htmlFor="constraints">Quiz constraints (comma separated)</Label>
              <div className="mt-2">
                <Textarea
                  id="constraints"
                  rows={4}
                  value={form.constraints}
                  onChange={(e) => setForm((f) => ({ ...f, constraints: e.target.value }))}
                  placeholder="e.g. include 2 scenario-based questions, avoid trick questions"
                />
              </div>
            </div>
            {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div> : null}
            <div>
              <Button
                onClick={generate}
                disabled={
                  loading ||
                  !form.trackId ||
                  !form.topic.trim() ||
                  !form.questionTypes.length ||
                  totalQuestions <= 0 ||
                  (form.assessmentScope === "end_of_lesson" && !form.targetLessonKey)
                }
              >
                {loading ? (
                  <>
                    <Spinner size="sm" />
                    Generating…
                  </>
                ) : (
                  "Generate quiz"
                )}
              </Button>
            </div>
          </div>
        </Card>
        <Card className="p-5 shadow-sm ring-1 ring-slate-100">
          <div className="text-sm font-semibold">Generated quiz</div>
          {result?.scoring ? (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <div className="font-semibold">Total mark formula</div>
              <div className="mt-1">
                total = (quizScore / {result.scoring.quizMax}) * {result.scoring.quizWeightPercent}
                {" + "}
                (projectScore / {result.scoring.projectMax || 0}) * {result.scoring.projectWeightPercent}
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Input placeholder="Quiz score" type="number" value={quizScore} onChange={(e) => setQuizScore(e.target.value)} />
                <Input placeholder="Project score" type="number" value={projectScore} onChange={(e) => setProjectScore(e.target.value)} />
              </div>
              {scorePreview ? (
                <div className="mt-2 font-semibold">
                  Total: {scorePreview.total.toFixed(2)} / 100 - {scorePreview.status} (pass mark {scorePreview.passMark}%)
                </div>
              ) : null}
            </div>
          ) : null}
          <pre className="mt-4 max-h-[580px] overflow-auto rounded-xl border border-slate-700 bg-slate-900 p-4 text-xs leading-relaxed text-slate-100">
            {result ? JSON.stringify(result, null, 2) : "Generated quiz will appear here."}
          </pre>
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs font-semibold text-slate-700">Try coding quiz answer (Java)</div>
            <Textarea rows={8} value={codeInput} onChange={(e) => setCodeInput(e.target.value)} className="mt-2" />
            <div className="mt-2">
              <Button onClick={runCode} disabled={runningCode || !codeInput.trim()}>
                {runningCode ? "Running..." : "Run code"}
              </Button>
            </div>
            {codeOutput ? <pre className="mt-2 rounded-lg border border-slate-200 bg-white p-2 text-xs text-slate-700">{codeOutput}</pre> : null}
          </div>
        </Card>
      </div>
    </InstructorPageFrame>
  );
}
