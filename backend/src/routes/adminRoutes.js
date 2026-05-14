import { Router } from "express";
import { authenticate } from "../middlewares/authMiddleware.js";
import { authorize } from "../middlewares/roleMiddleware.js";
import {
  approveAdminOpportunity,
  approveAdminUser,
  blockAdminUser,
  createAdminUser,
  deleteAdminTrack,
  deleteAdminUser,
  getAdminDashboard,
  getAdminReport,
  getAiOversight,
  getPlatformAnalytics,
  listAdminOpportunities,
  listAdminTracks,
  listAdminUsers,
  updateAdminUser
} from "../controllers/adminController.js";

const router = Router();

router.use(authenticate, authorize("admin"));
router.get("/analytics", getPlatformAnalytics);
router.get("/ai-oversight", getAiOversight);
router.get("/dashboard", getAdminDashboard);
router.get("/users", listAdminUsers);
router.post("/users", createAdminUser);
router.put("/users/:id/approve", approveAdminUser);
router.put("/users/:id/block", blockAdminUser);
router.put("/users/:id", updateAdminUser);
router.delete("/users/:id", deleteAdminUser);
router.get("/tracks", listAdminTracks);
router.delete("/tracks/:id", deleteAdminTrack);
router.get("/opportunities", listAdminOpportunities);
router.put("/opportunities/:id/approve", approveAdminOpportunity);
router.get("/reports/summary", getAdminReport);

export default router;
