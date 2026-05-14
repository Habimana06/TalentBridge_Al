import { Router } from "express";
import { adminRegistrationStatus, login, loginTwoFactor, register } from "../controllers/authController.js";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.post("/login-2fa", loginTwoFactor);
router.get("/admin-status", adminRegistrationStatus);

export default router;
