import { Router } from "express";
import multer from "multer";
import { authenticate } from "../middlewares/authMiddleware.js";
import { authorize } from "../middlewares/roleMiddleware.js";
import { aiLogger } from "../middlewares/aiLoggerMiddleware.js";
import {
  analyzeResume,
  analyzeResumeUpload,
  autoGradeProject,
  generateJobDescription,
  generateLesson,
  generateQuiz,
  matchCandidates,
  runLessonCode,
  reviewProjectCode
} from "../controllers/aiController.js";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });

router.use(authenticate, aiLogger);
router.post("/lesson", authorize("instructor"), generateLesson);
router.post("/quiz", authorize("instructor"), generateQuiz);
router.post("/resume-analysis", authorize("learner", "instructor", "admin"), analyzeResume);
router.post("/resume-analysis-upload", authorize("learner", "instructor", "admin"), upload.single("resume"), analyzeResumeUpload);
router.post("/project-review", authorize("instructor"), reviewProjectCode);
router.post("/project-auto-grade", authorize("instructor", "admin"), autoGradeProject);
router.post("/job-description", authorize("employer"), generateJobDescription);
router.post("/candidate-match", authorize("employer"), matchCandidates);
router.post("/run-code", authorize("instructor", "admin"), runLessonCode);

export default router;
