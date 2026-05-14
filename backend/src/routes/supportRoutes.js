import { Router } from "express";
import { authenticate } from "../middlewares/authMiddleware.js";
import { authorize } from "../middlewares/roleMiddleware.js";
import {
  createSupportTicket,
  listAdminMessagesWithUser,
  listAdminMessageThreads,
  listAdminSupportTickets,
  listMyAdminMessages,
  listMySupportTickets,
  replySupportTicket,
  sendAdminMessageToUser,
  sendMessageToAdmin
} from "../controllers/supportController.js";

const router = Router();

router.use(authenticate);

router.post("/", authorize("learner", "instructor", "employer"), createSupportTicket);
router.get("/my", authorize("learner", "instructor", "employer"), listMySupportTickets);
router.get("/messages/my", authorize("learner", "instructor", "employer"), listMyAdminMessages);
router.post("/messages/my", authorize("learner", "instructor", "employer"), sendMessageToAdmin);

router.get("/admin/tickets", authorize("admin"), listAdminSupportTickets);
router.put("/admin/tickets/:id/reply", authorize("admin"), replySupportTicket);
router.get("/admin/messages/threads", authorize("admin"), listAdminMessageThreads);
router.get("/admin/messages/:userId", authorize("admin"), listAdminMessagesWithUser);
router.post("/admin/messages/:userId", authorize("admin"), sendAdminMessageToUser);

export default router;
