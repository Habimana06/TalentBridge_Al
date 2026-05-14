import { Router } from "express";
import multer from "multer";
import {
  aiMatchCandidate,
  applyToOpportunity,
  createOpportunity,
  createTrack,
  deleteOpportunity,
  deleteTrack,
  enrollTrack,
  listOpportunities,
  listMyOpportunityApplications,
  listTracks,
  myEnrollments,
  myOpportunities,
  myTracks,
  normalizeTrackMetadata,
  listOpportunityCandidates,
  replyOpportunityCandidate,
  trackOpportunityView,
  completeTopic,
  startQuizAttempt,
  submitQuizAttempt,
  runQuizQuestionCode,
  listTrackQuizSubmissions,
  getTrackQuizSubmissionDetail,
  listInstructorProjectSubmissions,
  listInstructorCertificateRequests,
  listTrackCompletionRequests,
  reviewCertificateRequest,
  assessInstructorProjectSubmission,
  setInstructorProjectScoreOverride,
  runTopicCode,
  updateMyTrackProgress,
  updateOpportunity,
  updateTrack
} from "../controllers/catalogController.js";
import { authenticate } from "../middlewares/authMiddleware.js";
import { authorize } from "../middlewares/roleMiddleware.js";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });

router.get("/tracks", listTracks);
router.get("/opportunities", listOpportunities);
router.get("/my-opportunity-applications", authenticate, authorize("learner", "admin"), listMyOpportunityApplications);

// role-specific management
router.get("/my-tracks", authenticate, authorize("instructor", "admin"), myTracks);
router.get("/my-enrollments", authenticate, authorize("learner", "admin"), myEnrollments);
router.post("/tracks/normalize-metadata", authenticate, authorize("instructor", "admin"), normalizeTrackMetadata);
router.post("/tracks", authenticate, authorize("instructor", "admin"), createTrack);
router.post("/tracks/:id/enroll", authenticate, authorize("learner", "admin"), enrollTrack);
router.put("/tracks/:id/progress", authenticate, authorize("learner", "admin"), updateMyTrackProgress);
router.put("/tracks/:id/topics/:topicIndex/complete", authenticate, authorize("learner", "admin"), completeTopic);
router.post("/tracks/:id/topics/:topicIndex/run-code", authenticate, authorize("learner", "admin"), runTopicCode);
router.post("/quizzes/:quizId/start", authenticate, authorize("learner", "admin"), startQuizAttempt);
router.post("/quizzes/:quizId/questions/:questionIndex/run-code", authenticate, authorize("learner", "admin"), runQuizQuestionCode);
router.post("/quizzes/:quizId/submit", authenticate, authorize("learner", "admin"), submitQuizAttempt);
router.get("/instructor/certificate-requests", authenticate, authorize("instructor", "admin"), listInstructorCertificateRequests);
router.get("/tracks/:id/completions", authenticate, authorize("instructor", "admin"), listTrackCompletionRequests);
router.get("/tracks/:id/quiz-submissions", authenticate, authorize("instructor", "admin"), listTrackQuizSubmissions);
router.get("/tracks/:id/quiz-submissions/:attemptId", authenticate, authorize("instructor", "admin"), getTrackQuizSubmissionDetail);
router.get("/instructor/project-submissions", authenticate, authorize("instructor", "admin"), listInstructorProjectSubmissions);
router.post("/tracks/:id/enrollments/:enrollmentId/topics/:topicIndex/project-assess", authenticate, authorize("instructor", "admin"), assessInstructorProjectSubmission);
router.put("/tracks/:id/enrollments/:enrollmentId/topics/:topicIndex/project-score", authenticate, authorize("instructor", "admin"), setInstructorProjectScoreOverride);
router.put("/tracks/:id/enrollments/:enrollmentId/certificate", authenticate, authorize("instructor", "admin"), reviewCertificateRequest);
router.put("/tracks/:id", authenticate, authorize("instructor", "admin"), updateTrack);
router.delete("/tracks/:id", authenticate, authorize("instructor", "admin"), deleteTrack);

router.get("/my-opportunities", authenticate, authorize("employer", "admin"), myOpportunities);
router.post("/opportunities", authenticate, authorize("employer", "admin"), createOpportunity);
router.post("/opportunities/:id/view", authenticate, authorize("learner", "admin"), trackOpportunityView);
router.post(
  "/opportunities/:id/apply",
  authenticate,
  authorize("learner", "admin"),
  upload.fields([
    { name: "cv", maxCount: 1 },
    { name: "coverLetterFile", maxCount: 1 }
  ]),
  applyToOpportunity
);
router.get("/opportunities/:id/candidates", authenticate, authorize("employer", "admin"), listOpportunityCandidates);
router.post("/opportunities/:id/candidates/:applicationId/ai-match", authenticate, authorize("employer", "admin"), aiMatchCandidate);
router.put("/opportunities/:id/candidates/:applicationId/reply", authenticate, authorize("employer", "admin"), replyOpportunityCandidate);
router.put("/opportunities/:id", authenticate, authorize("employer", "admin"), updateOpportunity);
router.delete("/opportunities/:id", authenticate, authorize("employer", "admin"), deleteOpportunity);

export default router;

