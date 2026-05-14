import { query } from "../config/db.js";

export function aiLogger(req, res, next) {
  const startedAt = Date.now();
  const action = req.path;

  res.on("finish", async () => {
    try {
      if (!req.user?.id) return;
      // Tokens/cost are placeholders for now; can be enhanced with model usage metadata later.
      await query(
        "INSERT INTO ai_usage_logs (user_id, role, action, input_tokens, output_tokens, cost_usd) VALUES (?, ?, ?, ?, ?, ?)",
        [req.user.id, req.user.role, action, 0, 0, 0]
      );
    } catch {
      // ignore logging errors
    } finally {
      void startedAt;
    }
  });

  next();
}
