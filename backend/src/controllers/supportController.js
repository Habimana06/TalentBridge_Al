import { query } from "../config/db.js";

function toPositiveInt(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

function makePagination(page, limit, totalItems) {
  const totalPages = Math.max(1, Math.ceil(totalItems / limit));
  const safePage = Math.min(page, totalPages);
  return {
    page: safePage,
    limit,
    totalItems,
    totalPages,
    hasNext: safePage < totalPages,
    hasPrev: safePage > 1
  };
}

export async function createSupportTicket(req, res, next) {
  const subject = String(req.body?.subject || "").trim();
  const question = String(req.body?.question || "").trim();
  if (!subject || !question) {
    return res.status(400).json({ message: "subject and question are required" });
  }
  try {
    const result = await query(
      `INSERT INTO support_tickets (requester_id, subject, question, status)
       VALUES (?, ?, ?, 'open')`,
      [req.user.id, subject, question]
    );
    return res.status(201).json({ id: result.insertId, ok: true });
  } catch (e) {
    return next(e);
  }
}

export async function listMySupportTickets(req, res, next) {
  const page = toPositiveInt(req.query.page, 1);
  const limit = Math.min(toPositiveInt(req.query.limit, 10), 50);
  try {
    const countRows = await query(
      "SELECT COUNT(*) as c FROM support_tickets WHERE requester_id = ?",
      [req.user.id]
    );
    const totalItems = Number(countRows?.[0]?.c || 0);
    const pagination = makePagination(page, limit, totalItems);
    const offset = (pagination.page - 1) * limit;
    const items = await query(
      `SELECT id, requester_id as requesterId, subject, question, status, admin_reply as adminReply,
              created_at as createdAt, replied_at as repliedAt, updated_at as updatedAt
       FROM support_tickets
       WHERE requester_id = ?
       ORDER BY id DESC
       LIMIT ${limit} OFFSET ${offset}`,
      [req.user.id]
    );
    return res.json({ items, pagination });
  } catch (e) {
    return next(e);
  }
}

export async function listAdminSupportTickets(req, res, next) {
  const page = toPositiveInt(req.query.page, 1);
  const limit = Math.min(toPositiveInt(req.query.limit, 20), 100);
  const status = String(req.query.status || "").trim().toLowerCase();
  const role = String(req.query.role || "").trim().toLowerCase();
  const q = String(req.query.q || "").trim();
  try {
    const where = [];
    const params = [];
    if (status) {
      where.push("st.status = ?");
      params.push(status);
    }
    if (role) {
      where.push("u.role = ?");
      params.push(role);
    }
    if (q) {
      where.push("(st.subject LIKE ? OR st.question LIKE ? OR u.name LIKE ? OR u.email LIKE ?)");
      params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const countRows = await query(
      `SELECT COUNT(*) as c
       FROM support_tickets st
       JOIN users u ON u.id = st.requester_id
       ${whereSql}`,
      params
    );
    const totalItems = Number(countRows?.[0]?.c || 0);
    const pagination = makePagination(page, limit, totalItems);
    const offset = (pagination.page - 1) * limit;
    const items = await query(
      `SELECT st.id, st.requester_id as requesterId, st.subject, st.question, st.status,
              st.admin_reply as adminReply, st.created_at as createdAt, st.replied_at as repliedAt,
              st.updated_at as updatedAt, u.name as requesterName, u.email as requesterEmail, u.role as requesterRole
       FROM support_tickets st
       JOIN users u ON u.id = st.requester_id
       ${whereSql}
       ORDER BY st.id DESC
       LIMIT ${limit} OFFSET ${offset}`,
      params
    );
    return res.json({ items, pagination });
  } catch (e) {
    return next(e);
  }
}

export async function replySupportTicket(req, res, next) {
  const id = Number(req.params.id);
  const adminReply = String(req.body?.adminReply || "").trim();
  const status = String(req.body?.status || "answered").trim().toLowerCase();
  if (!Number.isFinite(id)) return res.status(400).json({ message: "Invalid ticket id" });
  if (!adminReply) return res.status(400).json({ message: "adminReply is required" });
  if (!["answered", "closed"].includes(status)) {
    return res.status(400).json({ message: "status must be answered or closed" });
  }
  try {
    const exists = await query("SELECT id FROM support_tickets WHERE id = ? LIMIT 1", [id]);
    if (!exists.length) return res.status(404).json({ message: "Ticket not found" });
    await query(
      "UPDATE support_tickets SET admin_reply = ?, status = ?, replied_at = NOW() WHERE id = ?",
      [adminReply, status, id]
    );
    return res.json({ ok: true });
  } catch (e) {
    return next(e);
  }
}

async function ensureAdminRecipient() {
  const rows = await query(
    "SELECT id FROM users WHERE role = 'admin' AND COALESCE(is_approved, 1) = 1 ORDER BY id ASC LIMIT 1"
  );
  return rows[0] || null;
}

export async function listMyAdminMessages(req, res, next) {
  try {
    const items = await query(
      `SELECT sm.id, sm.sender_id as senderId, sm.receiver_id as receiverId, sm.content, sm.created_at as createdAt,
              su.name as senderName, su.role as senderRole, ru.name as receiverName, ru.role as receiverRole
       FROM support_messages sm
       JOIN users su ON su.id = sm.sender_id
       JOIN users ru ON ru.id = sm.receiver_id
       WHERE (sm.sender_id = ? AND ru.role = 'admin')
          OR (sm.receiver_id = ? AND su.role = 'admin')
       ORDER BY sm.id ASC`,
      [req.user.id, req.user.id]
    );
    return res.json({ items });
  } catch (e) {
    return next(e);
  }
}

export async function sendMessageToAdmin(req, res, next) {
  const content = String(req.body?.content || "").trim();
  if (!content) return res.status(400).json({ message: "content is required" });
  try {
    const admin = await ensureAdminRecipient();
    if (!admin) return res.status(400).json({ message: "No admin account available to receive messages." });
    const result = await query(
      "INSERT INTO support_messages (sender_id, receiver_id, content) VALUES (?, ?, ?)",
      [req.user.id, admin.id, content]
    );
    return res.status(201).json({ id: result.insertId, ok: true });
  } catch (e) {
    return next(e);
  }
}

export async function listAdminMessageThreads(req, res, next) {
  try {
    const items = await query(
      `SELECT u.id as userId, u.name as userName, u.email as userEmail, u.role as userRole,
              MAX(sm.created_at) as lastMessageAt,
              SUM(CASE WHEN sm.receiver_id = ? THEN 1 ELSE 0 END) as totalIncoming
       FROM support_messages sm
       JOIN users u ON u.id = CASE WHEN sm.sender_id = ? THEN sm.receiver_id ELSE sm.sender_id END
       WHERE sm.sender_id = ? OR sm.receiver_id = ?
       GROUP BY u.id, u.name, u.email, u.role
       ORDER BY MAX(sm.created_at) DESC`,
      [req.user.id, req.user.id, req.user.id, req.user.id]
    );
    return res.json({ items });
  } catch (e) {
    return next(e);
  }
}

export async function listAdminMessagesWithUser(req, res, next) {
  const userId = Number(req.params.userId);
  if (!Number.isFinite(userId)) return res.status(400).json({ message: "Invalid user id" });
  try {
    const userRows = await query("SELECT id, role FROM users WHERE id = ? LIMIT 1", [userId]);
    if (!userRows.length) return res.status(404).json({ message: "User not found" });
    if (!["learner", "instructor", "employer"].includes(String(userRows[0].role || ""))) {
      return res.status(400).json({ message: "Admin can only message learner, instructor, or employer." });
    }
    const items = await query(
      `SELECT sm.id, sm.sender_id as senderId, sm.receiver_id as receiverId, sm.content, sm.created_at as createdAt,
              su.name as senderName, su.role as senderRole, ru.name as receiverName, ru.role as receiverRole
       FROM support_messages sm
       JOIN users su ON su.id = sm.sender_id
       JOIN users ru ON ru.id = sm.receiver_id
       WHERE (sm.sender_id = ? AND sm.receiver_id = ?) OR (sm.sender_id = ? AND sm.receiver_id = ?)
       ORDER BY sm.id ASC`,
      [req.user.id, userId, userId, req.user.id]
    );
    return res.json({ items });
  } catch (e) {
    return next(e);
  }
}

export async function sendAdminMessageToUser(req, res, next) {
  const userId = Number(req.params.userId);
  const content = String(req.body?.content || "").trim();
  if (!Number.isFinite(userId)) return res.status(400).json({ message: "Invalid user id" });
  if (!content) return res.status(400).json({ message: "content is required" });
  try {
    const userRows = await query("SELECT id, role FROM users WHERE id = ? LIMIT 1", [userId]);
    if (!userRows.length) return res.status(404).json({ message: "User not found" });
    if (!["learner", "instructor", "employer"].includes(String(userRows[0].role || ""))) {
      return res.status(400).json({ message: "Can only message learner, instructor, or employer." });
    }
    const result = await query(
      "INSERT INTO support_messages (sender_id, receiver_id, content) VALUES (?, ?, ?)",
      [req.user.id, userId, content]
    );
    return res.status(201).json({ id: result.insertId, ok: true });
  } catch (e) {
    return next(e);
  }
}
