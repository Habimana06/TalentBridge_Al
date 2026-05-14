import { query } from "../config/db.js";
import bcrypt from "bcrypt";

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

async function safeCount(sql, params = []) {
  try {
    const rows = await query(sql, params);
    return Number(rows?.[0]?.c || 0);
  } catch (e) {
    if (e?.code === "ER_NO_SUCH_TABLE" || e?.code === "ER_BAD_FIELD_ERROR") return 0;
    throw e;
  }
}

async function getUserDependencySummary(userId) {
  const checks = [
    { key: "tracks", sql: "SELECT COUNT(*) as c FROM tracks WHERE instructor_id = ?" },
    { key: "opportunities", sql: "SELECT COUNT(*) as c FROM opportunities WHERE employer_id = ?" },
    { key: "applications", sql: "SELECT COUNT(*) as c FROM opportunity_applications WHERE applicant_id = ?" },
    { key: "enrollments", sql: "SELECT COUNT(*) as c FROM track_enrollments WHERE learner_id = ?" },
    { key: "certificates", sql: "SELECT COUNT(*) as c FROM certificates WHERE learner_id = ?" },
    { key: "aiLogs", sql: "SELECT COUNT(*) as c FROM ai_usage_logs WHERE user_id = ?" },
    { key: "tickets", sql: "SELECT COUNT(*) as c FROM support_tickets WHERE requester_id = ?" },
    { key: "messagesSent", sql: "SELECT COUNT(*) as c FROM support_messages WHERE sender_id = ?" },
    { key: "messagesReceived", sql: "SELECT COUNT(*) as c FROM support_messages WHERE receiver_id = ?" }
  ];

  const summary = {};
  for (const check of checks) {
    try {
      const rows = await query(check.sql, [userId]);
      summary[check.key] = Number(rows?.[0]?.c || 0);
    } catch (e) {
      if (e?.code === "ER_NO_SUCH_TABLE" || e?.code === "ER_BAD_FIELD_ERROR") {
        summary[check.key] = 0;
      } else {
        throw e;
      }
    }
  }
  return summary;
}

export async function getPlatformAnalytics(req, res, next) {
  try {
    const totalUsers = await safeCount("SELECT COUNT(*) as c FROM users");
    const activeLearners = await safeCount("SELECT COUNT(*) as c FROM users WHERE role = 'learner'");
    const certificatesIssued = await safeCount("SELECT COUNT(*) as c FROM certificates");
    const aiCallsToday = await safeCount("SELECT COUNT(*) as c FROM ai_usage_logs WHERE DATE(created_at) = CURDATE()");
    const pendingUsers = await safeCount("SELECT COUNT(*) as c FROM users WHERE is_approved = 0");
    const pendingJobs = await safeCount("SELECT COUNT(*) as c FROM opportunities WHERE status = 'pending'");
    const totalTracks = await safeCount("SELECT COUNT(*) as c FROM tracks");
    const totalOpportunities = await safeCount("SELECT COUNT(*) as c FROM opportunities");
    let roleBreakdown = [];
    try {
      roleBreakdown = await query("SELECT role, COUNT(*) as c FROM users GROUP BY role ORDER BY c DESC");
    } catch (e) {
      if (!(e?.code === "ER_NO_SUCH_TABLE" || e?.code === "ER_BAD_FIELD_ERROR")) throw e;
    }
    let userTrend = [];
    try {
      userTrend = await query(
        `SELECT DATE(created_at) as d, COUNT(*) as c
         FROM users
         WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
         GROUP BY DATE(created_at)
         ORDER BY DATE(created_at)`
      );
    } catch (e) {
      if (!(e?.code === "ER_NO_SUCH_TABLE" || e?.code === "ER_BAD_FIELD_ERROR")) throw e;
    }
    let jobTrend = [];
    try {
      jobTrend = await query(
        `SELECT DATE(created_at) as d, COUNT(*) as c
         FROM opportunities
         WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
         GROUP BY DATE(created_at)
         ORDER BY DATE(created_at)`
      );
    } catch (e) {
      if (!(e?.code === "ER_NO_SUCH_TABLE" || e?.code === "ER_BAD_FIELD_ERROR")) throw e;
    }

    res.json({
      totalUsers,
      activeLearners,
      certificatesIssued,
      aiCallsToday,
      pendingUsers,
      pendingJobs,
      totalTracks,
      totalOpportunities,
      roleBreakdown: roleBreakdown.map((r) => ({ role: r.role, count: Number(r.c || 0) })),
      userTrend: userTrend.map((r) => ({ date: String(r.d), count: Number(r.c || 0) })),
      jobTrend: jobTrend.map((r) => ({ date: String(r.d), count: Number(r.c || 0) }))
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAiOversight(req, res, next) {
  try {
    const actionCounts = await query(
      "SELECT action, COUNT(*) as c FROM ai_usage_logs GROUP BY action ORDER BY c DESC LIMIT 20"
    );
    const logs = await query(
      "SELECT id, user_id as actorId, role, action as type, (input_tokens + output_tokens) as tokens, cost_usd as costUSD, created_at FROM ai_usage_logs ORDER BY id DESC LIMIT 50"
    );

    const byAction = Object.fromEntries(actionCounts.map((r) => [r.action, Number(r.c)]));

    res.json({
      generatedLessons: byAction["/lesson"] || byAction["/ai/lesson"] || 0,
      generatedQuizzes: byAction["/quiz"] || byAction["/ai/quiz"] || 0,
      generatedJobPosts: byAction["/job-description"] || byAction["/ai/job-description"] || 0,
      gradingLogs: byAction["/project-auto-grade"] || byAction["/ai/project-auto-grade"] || 0,
      resumeAnalyses: byAction["/resume-analysis"] || byAction["/ai/resume-analysis"] || 0,
      aiUsageLogs: logs
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAdminDashboard(req, res, next) {
  try {
    const [users, jobs, candidates, tracks, pendingUsers, pendingJobs] = await Promise.all([
      safeCount("SELECT COUNT(*) as c FROM users"),
      safeCount("SELECT COUNT(*) as c FROM opportunities"),
      safeCount("SELECT COUNT(*) as c FROM opportunity_applications"),
      safeCount("SELECT COUNT(*) as c FROM tracks"),
      safeCount("SELECT COUNT(*) as c FROM users WHERE is_approved = 0"),
      safeCount("SELECT COUNT(*) as c FROM opportunities WHERE status = 'pending'")
    ]);
    return res.json({ users, jobs, candidates, tracks, pendingUsers, pendingJobs });
  } catch (err) {
    return next(err);
  }
}

export async function listAdminUsers(req, res, next) {
  const page = toPositiveInt(req.query.page, 1);
  const limit = Math.min(toPositiveInt(req.query.limit, 20), 100);
  const q = String(req.query.q || "").trim();
  const role = String(req.query.role || "").trim();
  try {
    const where = [];
    const params = [];
    if (q) {
      where.push("(u.name LIKE ? OR u.email LIKE ?)");
      params.push(`%${q}%`, `%${q}%`);
    }
    if (role) {
      where.push("u.role = ?");
      params.push(role);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const countRows = await query(`SELECT COUNT(*) as c FROM users u ${whereSql}`, params);
    const totalItems = Number(countRows?.[0]?.c || 0);
    const pagination = makePagination(page, limit, totalItems);
    const offset = (pagination.page - 1) * limit;
    let rows;
    try {
      rows = await query(
        `SELECT u.id, u.name, u.email, u.role, COALESCE(u.is_approved, 1) as isApproved, COALESCE(u.is_blocked, 0) as isBlocked, u.created_at as createdAt
         FROM users u ${whereSql}
         ORDER BY u.id DESC
         LIMIT ${limit} OFFSET ${offset}`,
        params
      );
    } catch (e) {
      if (e?.code === "ER_BAD_FIELD_ERROR") {
        rows = await query(
          `SELECT u.id, u.name, u.email, u.role, 1 as isApproved, 0 as isBlocked, u.created_at as createdAt
           FROM users u ${whereSql}
           ORDER BY u.id DESC
           LIMIT ${limit} OFFSET ${offset}`,
          params
        );
      } else {
        throw e;
      }
    }
    return res.json({ items: rows, pagination });
  } catch (err) {
    return next(err);
  }
}

export async function approveAdminUser(req, res, next) {
  const id = Number(req.params.id);
  const approved = req.body?.approved === false ? 0 : 1;
  if (!Number.isFinite(id)) return res.status(400).json({ message: "Invalid user id" });
  try {
    await query("UPDATE users SET is_approved = ? WHERE id = ?", [approved, id]);
    return res.json({ ok: true });
  } catch (err) {
    if (err?.code === "ER_BAD_FIELD_ERROR") return res.json({ ok: true });
    return next(err);
  }
}

export async function createAdminUser(req, res, next) {
  const name = String(req.body?.name || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const role = String(req.body?.role || "learner").trim().toLowerCase();
  const isApproved = req.body?.isApproved === false ? 0 : 1;
  if (!name || !email || !password) return res.status(400).json({ message: "name, email, password are required" });
  if (!["learner", "instructor", "employer", "admin"].includes(role)) return res.status(400).json({ message: "Invalid role" });
  try {
    const existing = await query("SELECT id FROM users WHERE email = ? LIMIT 1", [email]);
    if (existing.length) return res.status(409).json({ message: "Email already exists" });
    const passwordHash = await bcrypt.hash(password, 10);
    try {
      const result = await query(
        "INSERT INTO users (name, email, password_hash, role, is_approved, is_blocked) VALUES (?, ?, ?, ?, ?, 0)",
        [name, email, passwordHash, role, isApproved]
      );
      return res.status(201).json({ id: result.insertId });
    } catch (e) {
      if (e?.code === "ER_BAD_FIELD_ERROR") {
        const result = await query(
          "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)",
          [name, email, passwordHash, role]
        );
        return res.status(201).json({ id: result.insertId });
      }
      throw e;
    }
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminUser(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ message: "Invalid user id" });
  const name = req.body?.name != null ? String(req.body.name).trim() : null;
  const role = req.body?.role != null ? String(req.body.role).trim().toLowerCase() : null;
  const isApproved = req.body?.isApproved != null ? (req.body.isApproved ? 1 : 0) : null;
  const isBlocked = req.body?.isBlocked != null ? (req.body.isBlocked ? 1 : 0) : null;
  if (role && !["learner", "instructor", "employer", "admin"].includes(role)) return res.status(400).json({ message: "Invalid role" });
  try {
    try {
      await query(
        "UPDATE users SET name = COALESCE(?, name), role = COALESCE(?, role), is_approved = COALESCE(?, is_approved), is_blocked = COALESCE(?, is_blocked) WHERE id = ?",
        [name, role, isApproved, isBlocked, id]
      );
    } catch (e) {
      if (e?.code === "ER_BAD_FIELD_ERROR") {
        await query("UPDATE users SET name = COALESCE(?, name), role = COALESCE(?, role) WHERE id = ?", [name, role, id]);
      } else {
        throw e;
      }
    }
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
}

export async function deleteAdminUser(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ message: "Invalid user id" });
  if (id === Number(req.user?.id)) return res.status(400).json({ message: "Cannot delete your own admin account" });
  try {
    const deps = await getUserDependencySummary(id);
    const totalDeps = Object.values(deps).reduce((sum, n) => sum + Number(n || 0), 0);
    if (totalDeps > 0) {
      return res.status(400).json({
        message: "Cannot delete this user while they still have related records. Block the account instead or reassign/remove records first.",
        dependencies: deps
      });
    }
    await query("DELETE FROM users WHERE id = ?", [id]);
    return res.json({ ok: true });
  } catch (err) {
    if (err?.code === "ER_ROW_IS_REFERENCED_2" || err?.code === "ER_ROW_IS_REFERENCED") {
      return res.status(400).json({
        message:
          "Cannot delete this user because they still own related records (tracks, opportunities, applications, or logs). Reassign/remove those records first."
      });
    }
    return next(err);
  }
}

export async function blockAdminUser(req, res, next) {
  const id = Number(req.params.id);
  const blocked = req.body?.blocked === true ? 1 : 0;
  if (!Number.isFinite(id)) return res.status(400).json({ message: "Invalid user id" });
  if (id === Number(req.user?.id) && blocked === 1) {
    return res.status(400).json({ message: "You cannot block your own admin account." });
  }
  try {
    await query("UPDATE users SET is_blocked = ? WHERE id = ?", [blocked, id]);
    return res.json({ ok: true, blocked: Boolean(blocked) });
  } catch (err) {
    if (err?.code === "ER_BAD_FIELD_ERROR") {
      return res.status(400).json({ message: "Blocking is not available yet. Please restart server to apply schema update." });
    }
    return next(err);
  }
}

export async function listAdminTracks(req, res, next) {
  const page = toPositiveInt(req.query.page, 1);
  const limit = Math.min(toPositiveInt(req.query.limit, 20), 100);
  const q = String(req.query.q || "").trim();
  try {
    const where = [];
    const params = [];
    if (q) {
      where.push("(t.title LIKE ? OR u.name LIKE ?)");
      params.push(`%${q}%`, `%${q}%`);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const countRows = await query(
      `SELECT COUNT(*) as c
       FROM tracks t
       LEFT JOIN users u ON u.id = t.instructor_id
       ${whereSql}`,
      params
    );
    const totalItems = Number(countRows?.[0]?.c || 0);
    const pagination = makePagination(page, limit, totalItems);
    const offset = (pagination.page - 1) * limit;
    let rows = [];
    try {
      rows = await query(
        `SELECT t.id, t.title, t.level, t.category, t.created_at as createdAt,
                u.id as instructorId, u.name as instructorName,
                COUNT(te.id) as learners,
                ROUND(COALESCE(AVG(te.progress_percent), 0), 1) as progressAvg
         FROM tracks t
         LEFT JOIN users u ON u.id = t.instructor_id
         LEFT JOIN track_enrollments te ON te.track_id = t.id
         ${whereSql}
         GROUP BY t.id, t.title, t.level, t.category, t.created_at, u.id, u.name
         ORDER BY t.id DESC
         LIMIT ${limit} OFFSET ${offset}`,
        params
      );
    } catch (e) {
      // Compatibility for schemas where tracks.created_at does not exist yet.
      if (e?.code === "ER_BAD_FIELD_ERROR") {
        rows = await query(
          `SELECT t.id, t.title, t.level, t.category, NULL as createdAt,
                  u.id as instructorId, u.name as instructorName,
                  COUNT(te.id) as learners,
                  ROUND(COALESCE(AVG(te.progress_percent), 0), 1) as progressAvg
           FROM tracks t
           LEFT JOIN users u ON u.id = t.instructor_id
           LEFT JOIN track_enrollments te ON te.track_id = t.id
           ${whereSql}
           GROUP BY t.id, t.title, t.level, t.category, u.id, u.name
           ORDER BY t.id DESC
           LIMIT ${limit} OFFSET ${offset}`,
          params
        );
      } else {
        throw e;
      }
    }
    return res.json({
      items: rows.map((r) => ({ ...r, learners: Number(r.learners || 0), progressAvg: Number(r.progressAvg || 0) })),
      pagination
    });
  } catch (err) {
    return next(err);
  }
}

export async function createAdminTrack(req, res, next) {
  const title = String(req.body?.title || "").trim();
  const description = String(req.body?.description || "").trim();
  const level = String(req.body?.level || "beginner").trim().toLowerCase();
  const category = String(req.body?.category || "General").trim();
  const durationWeeks = Math.max(1, Math.min(52, Number(req.body?.durationWeeks || 8) || 8));
  const instructorId = req.body?.instructorId != null ? Number(req.body.instructorId) : null;
  if (!title) return res.status(400).json({ message: "Track title is required" });
  if (!["beginner", "intermediate", "advanced"].includes(level)) return res.status(400).json({ message: "Invalid level" });

  try {
    let safeInstructorId = null;
    if (Number.isFinite(instructorId) && instructorId > 0) {
      const instructorRows = await query("SELECT id FROM users WHERE id = ? AND role IN ('instructor','mentor') LIMIT 1", [instructorId]);
      safeInstructorId = instructorRows?.[0]?.id ? Number(instructorRows[0].id) : null;
    }
    const result = await query(
      `INSERT INTO tracks (title, description, instructor_id, level, duration_weeks, category)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [title, description || null, safeInstructorId, level, durationWeeks, category || "General"]
    );
    return res.status(201).json({ id: Number(result.insertId), message: "Track created" });
  } catch (err) {
    return next(err);
  }
}

export async function deleteAdminTrack(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ message: "Invalid track id" });
  try {
    await query("DELETE FROM tracks WHERE id = ? LIMIT 1", [id]);
    return res.json({ ok: true });
  } catch (err) {
    if (err?.code === "ER_ROW_IS_REFERENCED_2" || err?.code === "ER_ROW_IS_REFERENCED") {
      return res.status(400).json({ message: "Cannot delete this track because it has related records (enrollments/content)." });
    }
    return next(err);
  }
}

export async function listAdminOpportunities(req, res, next) {
  const page = toPositiveInt(req.query.page, 1);
  const limit = Math.min(toPositiveInt(req.query.limit, 20), 100);
  const q = String(req.query.q || "").trim();
  const status = String(req.query.status || "").trim();
  try {
    const where = [];
    const params = [];
    if (q) {
      where.push("(o.title LIKE ? OR o.company LIKE ? OR u.name LIKE ?)");
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (status) {
      where.push("o.status = ?");
      params.push(status);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const countRows = await query(
      `SELECT COUNT(*) as c FROM opportunities o
       LEFT JOIN users u ON u.id = o.employer_id
       ${whereSql}`,
      params
    );
    const totalItems = Number(countRows?.[0]?.c || 0);
    const pagination = makePagination(page, limit, totalItems);
    const offset = (pagination.page - 1) * limit;
    let rows;
    try {
      rows = await query(
        `SELECT o.id, o.title, o.company, o.location, o.type, o.status, o.post_mode as postMode, o.created_at as createdAt,
                u.id as employerId, u.name as employerName,
                COUNT(DISTINCT oa.id) as candidates
         FROM opportunities o
         LEFT JOIN users u ON u.id = o.employer_id
         LEFT JOIN opportunity_applications oa ON oa.opportunity_id = o.id
         ${whereSql}
         GROUP BY o.id, o.title, o.company, o.location, o.type, o.status, o.post_mode, o.created_at, u.id, u.name
         ORDER BY o.id DESC
         LIMIT ${limit} OFFSET ${offset}`,
        params
      );
    } catch (e) {
      if (e?.code === "ER_BAD_FIELD_ERROR") {
        rows = await query(
          `SELECT o.id, o.title, o.company, o.location, o.type, 'approved' as status, 'manual' as postMode, o.created_at as createdAt,
                  u.id as employerId, u.name as employerName,
                  COUNT(DISTINCT oa.id) as candidates
           FROM opportunities o
           LEFT JOIN users u ON u.id = o.employer_id
           LEFT JOIN opportunity_applications oa ON oa.opportunity_id = o.id
           ${whereSql}
           GROUP BY o.id, o.title, o.company, o.location, o.type, o.created_at, u.id, u.name
           ORDER BY o.id DESC
           LIMIT ${limit} OFFSET ${offset}`,
          params
        );
      } else {
        throw e;
      }
    }
    return res.json({ items: rows.map((r) => ({ ...r, candidates: Number(r.candidates || 0) })), pagination });
  } catch (err) {
    return next(err);
  }
}

export async function approveAdminOpportunity(req, res, next) {
  const id = Number(req.params.id);
  const status = String(req.body?.status || "approved").toLowerCase();
  if (!Number.isFinite(id)) return res.status(400).json({ message: "Invalid opportunity id" });
  if (!["approved", "rejected", "pending"].includes(status)) return res.status(400).json({ message: "Invalid status" });
  try {
    await query("UPDATE opportunities SET status = ? WHERE id = ?", [status, id]);
    return res.json({ ok: true });
  } catch (err) {
    if (err?.code === "ER_BAD_FIELD_ERROR") return res.json({ ok: true });
    return next(err);
  }
}

export async function getAdminReport(req, res, next) {
  try {
    const [users, tracks, opportunities, applications, enrollments, certificates, aiCallsToday] = await Promise.all([
      safeCount("SELECT COUNT(*) as c FROM users"),
      safeCount("SELECT COUNT(*) as c FROM tracks"),
      safeCount("SELECT COUNT(*) as c FROM opportunities"),
      safeCount("SELECT COUNT(*) as c FROM opportunity_applications"),
      safeCount("SELECT COUNT(*) as c FROM track_enrollments"),
      safeCount("SELECT COUNT(*) as c FROM certificates"),
      safeCount("SELECT COUNT(*) as c FROM ai_usage_logs WHERE DATE(created_at) = CURDATE()")
    ]);
    const avgProgressRows = await query("SELECT ROUND(AVG(progress_percent), 1) as avgP FROM track_enrollments");
    const avgProgress = Number(avgProgressRows?.[0]?.avgP || 0);
    const aiCostRows = await query(
      "SELECT ROUND(COALESCE(SUM(cost_usd),0), 4) as totalCost, COALESCE(SUM(input_tokens + output_tokens),0) as totalTokens FROM ai_usage_logs"
    );
    const aiTotalCost = Number(aiCostRows?.[0]?.totalCost || 0);
    const aiTotalTokens = Number(aiCostRows?.[0]?.totalTokens || 0);
    let roleBreakdown = [];
    let recentUsers = [];
    let recentTracks = [];
    let recentOpportunities = [];
    let topAiActions = [];

    try {
      roleBreakdown = await query("SELECT role, COUNT(*) as count FROM users GROUP BY role ORDER BY count DESC");
    } catch (e) {
      if (!(e?.code === "ER_NO_SUCH_TABLE" || e?.code === "ER_BAD_FIELD_ERROR")) throw e;
    }
    try {
      recentUsers = await query(
        `SELECT id, name, email, role, created_at as createdAt
         FROM users
         ORDER BY id DESC
         LIMIT 25`
      );
    } catch (e) {
      if (!(e?.code === "ER_NO_SUCH_TABLE" || e?.code === "ER_BAD_FIELD_ERROR")) throw e;
    }
    try {
      recentTracks = await query(
        `SELECT t.id, t.title, t.level, t.category, u.name as instructorName
         FROM tracks t
         LEFT JOIN users u ON u.id = t.instructor_id
         ORDER BY t.id DESC
         LIMIT 25`
      );
    } catch (e) {
      if (!(e?.code === "ER_NO_SUCH_TABLE" || e?.code === "ER_BAD_FIELD_ERROR")) throw e;
    }
    try {
      recentOpportunities = await query(
        `SELECT o.id, o.title, o.company, o.status, o.created_at as createdAt, u.name as employerName
         FROM opportunities o
         LEFT JOIN users u ON u.id = o.employer_id
         ORDER BY o.id DESC
         LIMIT 25`
      );
    } catch (e) {
      if (!(e?.code === "ER_NO_SUCH_TABLE" || e?.code === "ER_BAD_FIELD_ERROR")) throw e;
    }
    try {
      topAiActions = await query(
        `SELECT action, COUNT(*) as count, ROUND(COALESCE(SUM(cost_usd),0),4) as costUsd
         FROM ai_usage_logs
         GROUP BY action
         ORDER BY count DESC
         LIMIT 20`
      );
    } catch (e) {
      if (!(e?.code === "ER_NO_SUCH_TABLE" || e?.code === "ER_BAD_FIELD_ERROR")) throw e;
    }

    return res.json({
      generatedAt: new Date().toISOString(),
      summary: { users, tracks, opportunities, applications, enrollments, certificates, avgProgress, aiCallsToday, aiTotalCost, aiTotalTokens },
      details: {
        roleBreakdown,
        recentUsers,
        recentTracks,
        recentOpportunities,
        topAiActions
      }
    });
  } catch (err) {
    return next(err);
  }
}
