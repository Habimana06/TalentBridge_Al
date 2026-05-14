import { Router } from "express";
import authRoutes from "./authRoutes.js";
import aiRoutes from "./aiRoutes.js";
import certificateRoutes from "./certificateRoutes.js";
import adminRoutes from "./adminRoutes.js";
import catalogRoutes from "./catalogRoutes.js";
import meRoutes from "./meRoutes.js";
import supportRoutes from "./supportRoutes.js";

const router = Router();

router.use("/auth", authRoutes);
router.use("/ai", aiRoutes);
router.use("/certificates", certificateRoutes);
router.use("/admin", adminRoutes);
router.use("/catalog", catalogRoutes);
router.use("/me", meRoutes);
router.use("/support", supportRoutes);

export default router;
