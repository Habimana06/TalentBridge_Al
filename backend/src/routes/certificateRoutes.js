import { Router } from "express";
import { authenticate } from "../middlewares/authMiddleware.js";
import { authorize } from "../middlewares/roleMiddleware.js";
import {
  checkEligibility,
  issueCertificate,
  verifyCertificate
} from "../controllers/certificateController.js";

const router = Router();

router.post("/eligibility", authenticate, authorize("learner", "admin"), checkEligibility);
router.post("/issue", authenticate, authorize("learner"), issueCertificate);
router.get("/verify/:hashId", verifyCertificate);

export default router;
