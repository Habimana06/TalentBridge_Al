import { Router } from "express";
import { authenticate } from "../middlewares/authMiddleware.js";
import { authorize } from "../middlewares/roleMiddleware.js";
import {
  myProfile,
  myCertificates,
  myGeneratedContent,
  myJobDescriptions,
  myProjectScores,
  myResumeAnalyses,
  myReviews,
  myTwoFactorStatus,
  createTwoFactorSetup,
  enableTwoFactor,
  disableTwoFactor,
  downloadMyCertificatePdf,
  updateMyGeneratedContent,
  deleteMyGeneratedContent,
  updateMyProfile
} from "../controllers/meController.js";

const router = Router();

router.use(authenticate);

router.get("/profile", authorize("learner", "instructor", "employer", "admin"), myProfile);
router.put("/profile", authorize("learner", "instructor", "employer", "admin"), updateMyProfile);
router.get("/2fa", authorize("learner", "instructor", "employer", "admin"), myTwoFactorStatus);
router.post("/2fa/setup", authorize("learner", "instructor", "employer", "admin"), createTwoFactorSetup);
router.post("/2fa/enable", authorize("learner", "instructor", "employer", "admin"), enableTwoFactor);
router.post("/2fa/disable", authorize("learner", "instructor", "employer", "admin"), disableTwoFactor);

router.get("/certificates", authorize("learner", "admin"), myCertificates);
router.get("/certificates/:id/pdf", authorize("learner", "admin"), downloadMyCertificatePdf);
router.get("/resume-analyses", authorize("learner", "admin"), myResumeAnalyses);

router.get("/generated", authorize("instructor", "admin"), myGeneratedContent);
router.put("/generated/:id", authorize("instructor", "admin"), updateMyGeneratedContent);
router.delete("/generated/:id", authorize("instructor", "admin"), deleteMyGeneratedContent);
router.get("/job-descriptions", authorize("employer", "admin"), myJobDescriptions);
router.get("/reviews", authorize("instructor", "admin"), myReviews);
router.get("/project-scores", authorize("instructor", "admin"), myProjectScores);

export default router;

