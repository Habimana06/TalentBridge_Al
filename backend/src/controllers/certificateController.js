import crypto from "crypto";
import { query } from "../config/db.js";

export function checkEligibility(req, res) {
  const { lessonsCompleted, quizAverage, projectApproved, aiGrade } = req.body;
  const eligible =
    Boolean(lessonsCompleted) &&
    Number(quizAverage) >= 70 &&
    Boolean(projectApproved) &&
    Number(aiGrade) >= 70;
  return res.json({ eligible });
}

export async function issueCertificate(req, res, next) {
  const learnerId = req.user.id;
  try {
    const uniqueHashId = crypto
      .createHash("sha256")
      .update(`${learnerId}:${Date.now()}:${Math.random()}`)
      .digest("hex")
      .slice(0, 24);

    const certificateId = `TB-${Date.now()}`;
    await query("INSERT INTO certificates (learner_id, certificate_id, unique_hash_id) VALUES (?, ?, ?)", [
      learnerId,
      certificateId,
      uniqueHashId
    ]);

    return res.json({
      learnerId,
      certificateId,
      uniqueHashId,
      verificationEndpoint: `/api/certificates/verify/${uniqueHashId}`,
      qrCodeValue: `talentbridge://verify/${uniqueHashId}`
    });
  } catch (err) {
    return next(err);
  }
}

export async function verifyCertificate(req, res, next) {
  try {
    const hashId = req.params.hashId;
    const rows = await query(
      "SELECT id, learner_id, certificate_id, unique_hash_id, created_at FROM certificates WHERE unique_hash_id = ? LIMIT 1",
      [hashId]
    );
    if (!rows.length) return res.status(404).json({ valid: false, hashId, message: "Certificate not found." });
    return res.json({ valid: true, hashId, message: "Certificate verified.", certificate: rows[0] });
  } catch (err) {
    return next(err);
  }
}
