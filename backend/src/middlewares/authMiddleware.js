import jwt from "jsonwebtoken";
import { query } from "../config/db.js";

export async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const xAccessToken = req.headers["x-access-token"] || "";
  const tokenFromAuthHeader = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  const token = tokenFromAuthHeader || (typeof xAccessToken === "string" && xAccessToken.trim() ? xAccessToken.trim() : null);

  if (!token) {
    return res.status(401).json({ message: "Missing auth token" });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    try {
      const rows = await query("SELECT is_blocked as isBlocked FROM users WHERE id = ? LIMIT 1", [req.user.id]);
      const isBlocked = Number(rows?.[0]?.isBlocked || 0) === 1;
      if (isBlocked) return res.status(403).json({ message: "Your account is blocked. Please contact support." });
    } catch (e) {
      // Backward compatibility for schemas without is_blocked column.
      if (e?.code !== "ER_BAD_FIELD_ERROR") throw e;
    }
    return next();
  } catch (err) {
    if (err?.name === "JsonWebTokenError" || err?.name === "TokenExpiredError") {
      return res.status(401).json({ message: "Invalid auth token" });
    }
    return next(err);
  }
}
