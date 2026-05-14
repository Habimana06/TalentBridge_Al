import { query } from "../config/db.js";
import { generateSecret, generateURI, verify } from "otplib";
import QRCode from "qrcode";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const PDFDocument = require("pdfkit");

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

function normalizeJson(v) {
  if (v == null) return null;
  if (typeof v === "string") {
    try {
      return JSON.parse(v);
    } catch {
      return v;
    }
  }
  return v;
}

function maskSecret(secret) {
  const s = String(secret || "");
  if (!s) return "";
  if (s.length <= 6) return `${s.slice(0, 1)}***${s.slice(-1)}`;
  return `${s.slice(0, 4)}***${s.slice(-3)}`;
}

export async function myProfile(req, res, next) {
  try {
    const rows = await query(
      "SELECT id, name, email, role, profile, created_at as createdAt FROM users WHERE id = ? LIMIT 1",
      [req.user.id]
    );
    const user = rows[0];
    if (!user) return res.status(404).json({ message: "User not found" });
    return res.json({
      ...user,
      profile: normalizeJson(user.profile) || {}
    });
  } catch (e) {
    // Compatibility fallback for schemas without profile JSON column.
    if (e?.code === "ER_BAD_FIELD_ERROR") {
      try {
        const rows = await query(
          "SELECT id, name, email, role, created_at as createdAt FROM users WHERE id = ? LIMIT 1",
          [req.user.id]
        );
        const user = rows[0];
        if (!user) return res.status(404).json({ message: "User not found" });
        return res.json({ ...user, profile: {} });
      } catch (e2) {
        return next(e2);
      }
    }
    return next(e);
  }
}

export async function updateMyProfile(req, res, next) {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : null;
  const profile = req.body?.profile && typeof req.body.profile === "object" ? req.body.profile : null;
  if (!name && !profile) return res.status(400).json({ message: "No profile changes provided" });

  try {
    await query(
      "UPDATE users SET name = COALESCE(?, name), profile = COALESCE(?, profile) WHERE id = ?",
      [name || null, profile ? JSON.stringify(profile) : null, req.user.id]
    );
    return res.json({ ok: true });
  } catch (e) {
    // Compatibility fallback for schemas without profile JSON column.
    if (e?.code === "ER_BAD_FIELD_ERROR") {
      try {
        await query("UPDATE users SET name = COALESCE(?, name) WHERE id = ?", [name || null, req.user.id]);
        return res.json({ ok: true });
      } catch (e2) {
        return next(e2);
      }
    }
    return next(e);
  }
}

export async function myTwoFactorStatus(req, res, next) {
  try {
    const rows = await query(
      "SELECT two_factor_enabled as twoFactorEnabled, two_factor_secret as twoFactorSecret FROM users WHERE id = ? LIMIT 1",
      [req.user.id]
    );
    const row = rows?.[0] || {};
    const enabled = Boolean(Number(row.twoFactorEnabled || 0)) && Boolean(row.twoFactorSecret);
    return res.json({
      enabled,
      hasSecret: Boolean(row.twoFactorSecret),
      secretMasked: row.twoFactorSecret ? maskSecret(row.twoFactorSecret) : ""
    });
  } catch (e) {
    if (e?.code === "ER_BAD_FIELD_ERROR") {
      return res.json({ enabled: false, hasSecret: false, secretMasked: "", unsupported: true });
    }
    return next(e);
  }
}

export async function createTwoFactorSetup(req, res, next) {
  try {
    const userRows = await query("SELECT id, email, two_factor_secret as twoFactorSecret FROM users WHERE id = ? LIMIT 1", [req.user.id]);
    const user = userRows?.[0];
    if (!user) return res.status(404).json({ message: "User not found" });

    const secret = generateSecret();
    const accountName = String(user.email || `user-${user.id}@talentbridge.local`);
    const issuer = String(process.env.TWO_FACTOR_ISSUER || "TalentBridge");
    const otpauth = generateURI({ accountName, issuer, secret });
    const qrCodeDataUrl = await QRCode.toDataURL(otpauth, {
      margin: 1,
      color: { dark: "#000000", light: "#ffffff" }
    });

    // Store secret as pending (not enabled yet) until verified by code.
    await query("UPDATE users SET two_factor_secret = ?, two_factor_enabled = 0 WHERE id = ?", [secret, req.user.id]);

    return res.json({
      secret,
      secretMasked: maskSecret(secret),
      otpauth,
      qrCodeDataUrl
    });
  } catch (e) {
    if (e?.code === "ER_BAD_FIELD_ERROR") {
      return res.status(400).json({ message: "2FA columns are not ready on this server." });
    }
    return next(e);
  }
}

export async function enableTwoFactor(req, res, next) {
  const code = String(req.body?.code || "").trim();
  if (!code) return res.status(400).json({ message: "Authenticator code is required" });
  try {
    const rows = await query("SELECT two_factor_secret as twoFactorSecret FROM users WHERE id = ? LIMIT 1", [req.user.id]);
    const secret = String(rows?.[0]?.twoFactorSecret || "");
    if (!secret) return res.status(400).json({ message: "Start 2FA setup first." });

    const ok = await verify({ token: code, secret });
    if (!ok) return res.status(400).json({ message: "Invalid authenticator code" });

    await query("UPDATE users SET two_factor_enabled = 1 WHERE id = ?", [req.user.id]);
    return res.json({ enabled: true, message: "Two-factor authentication enabled." });
  } catch (e) {
    if (e?.code === "ER_BAD_FIELD_ERROR") {
      return res.status(400).json({ message: "2FA columns are not ready on this server." });
    }
    return next(e);
  }
}

export async function disableTwoFactor(req, res, next) {
  const code = String(req.body?.code || "").trim();
  if (!code) return res.status(400).json({ message: "Authenticator code is required" });
  try {
    const rows = await query(
      "SELECT two_factor_enabled as twoFactorEnabled, two_factor_secret as twoFactorSecret FROM users WHERE id = ? LIMIT 1",
      [req.user.id]
    );
    const row = rows?.[0] || {};
    const secret = String(row.twoFactorSecret || "");
    const enabled = Boolean(Number(row.twoFactorEnabled || 0)) && Boolean(secret);
    if (!enabled) return res.json({ enabled: false, message: "2FA already disabled." });

    const ok = await verify({ token: code, secret });
    if (!ok) return res.status(400).json({ message: "Invalid authenticator code" });

    await query("UPDATE users SET two_factor_enabled = 0, two_factor_secret = NULL WHERE id = ?", [req.user.id]);
    return res.json({ enabled: false, message: "Two-factor authentication disabled." });
  } catch (e) {
    if (e?.code === "ER_BAD_FIELD_ERROR") {
      return res.status(400).json({ message: "2FA columns are not ready on this server." });
    }
    return next(e);
  }
}

export async function myCertificates(req, res, next) {
  try {
    const rows = await query(
      "SELECT id, certificate_id as certificateId, unique_hash_id as uniqueHashId, created_at as createdAt FROM certificates WHERE learner_id = ? ORDER BY id DESC",
      [req.user.id]
    );
    const enriched = [];
    for (const cert of rows) {
      const certificateId = String(cert.certificateId || "");
      let trackTitle = "";
      let instructorName = "";
      let learnerName = "";
      const m = certificateId.match(/^TRK-(\d+)-(\d+)$/i);
      if (m) {
        const trackId = Number(m[1]);
        const learnerId = Number(m[2]);
        if (Number.isFinite(trackId)) {
          try {
            const trackRows = await query(
              `SELECT t.title as trackTitle, u.name as instructorName
               FROM tracks t
               LEFT JOIN users u ON u.id = t.instructor_id
               WHERE t.id = ?
               LIMIT 1`,
              [trackId]
            );
            trackTitle = String(trackRows?.[0]?.trackTitle || "");
            instructorName = String(trackRows?.[0]?.instructorName || "");
          } catch {
            // ignore optional enrichment failure
          }
        }
        if (Number.isFinite(learnerId)) {
          try {
            const learnerRows = await query("SELECT name FROM users WHERE id = ? LIMIT 1", [learnerId]);
            learnerName = String(learnerRows?.[0]?.name || "");
          } catch {
            // ignore optional enrichment failure
          }
        }
      }
      enriched.push({
        ...cert,
        trackTitle,
        instructorName,
        learnerName
      });
    }
    return res.json({ items: enriched });
  } catch (e) {
    if (e?.code === "ER_NO_SUCH_TABLE") {
      return res.json({ items: [] });
    }
    return next(e);
  }
}

function certificateLayoutSeed(s) {
  const str = String(s || "tb");
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

function prand(seed, i) {
  let x = Math.imul(seed ^ (i * 2654435761), 1597334677);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/**
 * Landscape A4 credential: left brand rail + light panel, inspired by modern certificates
 * while keeping a TalentBridge-specific emerald + gold identity.
 */
async function drawCertificateCoverPdf(doc, { learnerName, trackTitle, instructorName, certId, uniqueHashId, issuedAt, qrPayload }) {
  const PW = doc.page.width;
  const PH = doc.page.height;
  const pad = 18;
  const stripeW = 200;
  const leftX = pad;
  const leftY = pad;
  const stripeOuterH = PH - pad * 2;
  const seed = certificateLayoutSeed(uniqueHashId || certId || learnerName);
  const palette = {
    bg: "#05070a",
    panel: "#f8fafc",
    panelStroke: "#d1d5db",
    stripe0: "#000000",
    stripe1: "#020617",
    stripe2: "#052e16",
    accentCyan: "#16a34a",
    accentMint: "#22c55e",
    accentBlue: "#065f46",
    textDark: "#0b0f14",
    textMuted: "#334155",
    brand: "#00c853",
    gold1: "#d97706",
    gold2: "#fbbf24",
    qrDark: "#000000"
  };

  doc.save();
  const bgGrad = doc.linearGradient(0, 0, PW, PH);
  bgGrad.stop(0, "#000000").stop(0.55, "#020617").stop(1, "#052e16");
  doc.rect(0, 0, PW, PH).fill(bgGrad);
  doc.restore();

  doc.save();
  doc.roundedRect(leftX, leftY, PW - pad * 2, stripeOuterH, 6).fill(palette.panel);
  doc.strokeColor(palette.panelStroke).lineWidth(0.4).roundedRect(leftX, leftY, PW - pad * 2, stripeOuterH, 6).stroke();
  doc.restore();

  const stripeGrad = doc.linearGradient(leftX, leftY, leftX + stripeW, leftY + stripeOuterH);
  stripeGrad.stop(0, palette.stripe0).stop(0.55, palette.stripe1).stop(1, palette.stripe2);
  doc.rect(leftX, leftY, stripeW, stripeOuterH).fill(stripeGrad);

  doc.save();
  doc.rect(leftX + stripeW, leftY + 110, PW - stripeW - leftX - pad, stripeOuterH - 110).clip();
  doc.strokeColor("#64748b").opacity(0.06).lineWidth(0.55);
  for (let i = -8; i < 42; i += 1) {
    const bx = leftX + stripeW - 28 + i * 22;
    doc.moveTo(bx, leftY).lineTo(bx + 260, PH - pad).stroke();
  }
  doc.restore();

  doc.save();
  doc.fillOpacity(0.065).fill("#ffffff");
  for (let i = 0; i < 26; i += 1) {
    const ox = leftX + 10 + prand(seed, i * 7) * (stripeW - 36);
    const oy = leftY + 18 + prand(seed, i * 7 + 1) * (stripeOuterH - 96);
    const rx = 16 + prand(seed, i * 7 + 2) * 28;
    const ry = 10 + prand(seed, i * 7 + 3) * 18;
    doc.save();
    doc.translate(ox, oy);
    doc.rotate((prand(seed, i * 7 + 4) - 0.5) * 36);
    doc.ellipse(0, 0, rx, ry).fill();
    doc.restore();
  }
  doc.restore();

  doc.save();
  const cx = leftX + stripeW / 2;
  const cy = leftY + stripeOuterH * 0.38;
  doc.strokeColor("#ffffff").lineWidth(2.2).opacity(0.85).circle(cx, cy, 56).stroke();
  doc.lineWidth(1.1).opacity(0.55).circle(cx, cy, 46).stroke();
  doc.fillColor("#ffffff").opacity(1);
  doc.fontSize(28).font("Helvetica-Bold").text("TB", leftX, cy - 14, { width: stripeW, align: "center" });
  doc.fontSize(8).font("Helvetica-Bold").fillColor("#bfdbfe").text("VERIFIED", leftX, cy + 18, {
    width: stripeW,
    align: "center"
  });
  doc.restore();

  doc.save();
  doc.fillColor("#ffffff").font("Helvetica-Bold");
  doc.fontSize(10).opacity(0.95).text("TALENT", leftX, leftY + stripeOuterH - 68, { width: stripeW, align: "center" });
  doc.fontSize(10).text("BRIDGE", leftX, leftY + stripeOuterH - 52, { width: stripeW, align: "center" });
  doc.fontSize(7).font("Helvetica").fillColor("#c7d2fe").opacity(0.9);
  doc.text("Skills that move careers forward", leftX, leftY + stripeOuterH - 32, { width: stripeW, align: "center" });
  doc.restore();

  const contentX = leftX + stripeW + 36;
  const contentW = PW - contentX - pad - 12;
  const contentTop = leftY + 28;

  doc.save();
  const gx0 = PW - pad - 240;
  const gy0 = leftY + 36;
  doc.fillOpacity(0.11).fill(palette.accentCyan);
  doc.moveTo(gx0 + 240, gy0).lineTo(gx0 + 20, PH / 2 - 10).lineTo(gx0 + 220, PH / 2 + 30).closePath().fill();
  doc.fillOpacity(0.1).fill(palette.accentMint);
  doc.moveTo(gx0 + 280, gy0 + 70).lineTo(gx0 + 60, PH / 2 + 40).lineTo(gx0 + 260, PH / 2 + 120).closePath().fill();
  doc.fillOpacity(0.08).fill(palette.accentBlue);
  doc.moveTo(PW - pad - 50, leftY + stripeOuterH - 120).lineTo(gx0 + 120, PH - pad - 80).lineTo(PW - pad - 30, PH - pad - 40).closePath().fill();
  doc.restore();

  doc.save();
  const sealX = contentX + contentW - 52;
  const sealY = contentTop + 8;
  doc.strokeColor(palette.gold1).lineWidth(1.4).circle(sealX, sealY, 34).stroke();
  doc.strokeColor(palette.gold2).lineWidth(0.7).circle(sealX, sealY, 26).stroke();
  doc.fontSize(6).fillColor("#92400e").font("Helvetica-Bold");
  doc.text("ORIGINAL", sealX - 28, sealY - 14, { width: 56, align: "center" });
  doc.text("CERTIFIED", sealX - 28, sealY + 6, { width: 56, align: "center" });
  doc.restore();

  // Subtle background texture on the right panel (no big watermark text)
  doc.save();
  doc.rect(contentX, contentTop + 10, contentW, stripeOuterH - 40).clip();
  doc.strokeColor(palette.accentBlue).opacity(0.06).lineWidth(0.6);
  for (let i = -10; i < 46; i += 1) {
    const x0 = contentX - 120 + i * 26;
    doc.moveTo(x0, leftY).lineTo(x0 + 320, PH - pad).stroke();
  }
  doc.restore();

  let y = contentTop;
  doc.fontSize(18).fillColor(palette.textDark).font("Helvetica-Bold");
  doc.text("TalentBridge", contentX, y, { width: contentW - 70, align: "left" });
  doc.fontSize(10).fillColor(palette.brand).font("Helvetica-Bold");
  doc.text("CERTIFIED LEARNING", contentX + 112, y + 6);
  y += 30;
  doc.strokeColor(palette.brand).lineWidth(1).moveTo(contentX, y).lineTo(contentX + 160, y).stroke();
  y += 18;

  doc.fontSize(9).fillColor("#334155").font("Helvetica-Bold");
  doc.text("CERTIFICATE OF COMPLETION", contentX, y, { characterSpacing: 1.2 });
  y += 24;

  doc.fontSize(11).fillColor(palette.textMuted).font("Helvetica");
  doc.text("This credential is proudly presented to", contentX, y);
  y += 22;

  doc.fontSize(30).fillColor(palette.brand).font("Helvetica-Bold");
  doc.text(learnerName, contentX, y, { width: contentW - 110 });
  const underlineY = doc.y + 5;
  const underlineW = Math.min(contentW - 110, Math.max(220, PW * 0.35));
  doc.strokeColor(palette.brand).lineWidth(1.2).opacity(0.65).moveTo(contentX, underlineY).lineTo(contentX + underlineW, underlineY).stroke();
  y = underlineY + 16;

  doc.fontSize(12).fillColor(palette.textMuted).font("Helvetica");
  doc.text("In recognition of successful completion of the learning track and all required assessments.", contentX, y, {
    width: contentW - 100,
    lineGap: 2
  });
  y = doc.y + 16;

  doc.fontSize(19).fillColor(palette.textDark).font("Helvetica-Bold");
  doc.text(trackTitle, contentX, y, { width: contentW - 100, lineGap: 2 });
  y = doc.y + 12;

  doc.strokeColor("#94a3b8").lineWidth(0.6).opacity(0.6).moveTo(contentX, y).lineTo(contentX + 140, y).stroke();
  doc.opacity(1);
  doc.fontSize(11).fillColor("#0b0f14").font("Helvetica-Bold");
  doc.text("Requirements completed", contentX + 150, y - 10);

  y += 36;
  const colW = (contentW - 24) / 2;
  doc.fontSize(9).fillColor("#94a3b8").font("Helvetica-Bold");
  doc.text("ISSUED ON", contentX, y);
  doc.text("CREDENTIAL ID", contentX + colW + 16, y);
  y += 14;
  doc.fontSize(11).fillColor("#0f172a").font("Helvetica-Bold");
  doc.text(issuedAt, contentX, y, { width: colW - 8 });
  doc.text(certId || "—", contentX + colW + 16, y, { width: colW - 8 });

  const sigY = leftY + stripeOuterH - 108;
  doc.strokeColor("#00c853").lineWidth(0.9).opacity(0.65).moveTo(contentX, sigY).lineTo(contentX + colW - 20, sigY).stroke();
  doc.moveTo(contentX + colW + 24, sigY).lineTo(contentX + contentW - 100, sigY).stroke();

  const authorizedSignatoryName = "TalentBridge Learning";

  // Left signature: course instructor
  doc.fontSize(12).fillColor(palette.brand).font("Helvetica-Bold");
  doc.text(String(instructorName || "Instructor"), contentX, sigY + 8, { width: colW - 8 });
  doc.fontSize(8.5).fillColor(palette.textMuted).font("Helvetica");
  doc.text("Instructor signatory", contentX, sigY + 24, { width: colW - 8 });

  // Right signature: authorized credential signer
  doc.fontSize(12).fillColor(palette.brand).font("Helvetica-Bold");
  doc.text(authorizedSignatoryName, contentX + colW + 24, sigY + 8, { width: colW - 8 });
  doc.fontSize(8.5).fillColor(palette.textMuted).font("Helvetica");
  doc.text("Authorized signatory", contentX + colW + 24, sigY + 24, { width: colW - 8 });

  const footY = leftY + stripeOuterH - 34;
  doc.fontSize(7).fillColor("#94a3b8").font("Helvetica");
  doc.text(
    "You have successfully completed requirements for this track on TalentBridge. Present this document with the verification reference below.",
    contentX,
    footY,
    { width: contentW - 210, align: "left" }
  );

  doc.fontSize(6.5).fillColor("#64748b").font("Helvetica-Bold");
  doc.text("VERIFICATION REFERENCE", contentX, footY + 22, { width: contentW - 210 });
  doc.fontSize(7).fillColor("#334155").font("Helvetica");
  doc.text(String(uniqueHashId || "—"), contentX, footY + 30, {
    width: contentW - 210
  });

  try {
    if (qrPayload && String(qrPayload).length > 6) {
      const buf = await QRCode.toBuffer(String(qrPayload), {
        width: 132,
        margin: 0,
        errorCorrectionLevel: "M",
        color: { dark: `${palette.qrDark}ff`, light: "#ffffffff" }
      });
      const qrSize = 86;
      const qx = PW - pad - qrSize - 10;
      const qy = PH - pad - qrSize - 28;
      doc.save();
      doc.lineWidth(0.95).strokeColor(palette.brand).fillColor("#ffffff");
      doc.roundedRect(qx - 4, qy - 14, qrSize + 8, qrSize + 26, 3).fillAndStroke();
      doc.image(buf, qx, qy, { width: qrSize, height: qrSize });
      doc.fontSize(6).fillColor("#64748b").font("Helvetica-Bold");
      doc.text("Scan to authenticate", qx - 4, qy + qrSize + 2, {
        width: qrSize + 8,
        align: "center"
      });
      doc.restore();
    }
  } catch {
    /* optional QR */
  }
}

export async function downloadMyCertificatePdf(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ message: "Invalid certificate id" });
  try {
    const rows = await query(
      "SELECT id, certificate_id as certificateId, unique_hash_id as uniqueHashId, learner_id as learnerId, created_at as createdAt FROM certificates WHERE id = ? AND learner_id = ? LIMIT 1",
      [id, req.user.id]
    );
    if (!rows.length) return res.status(404).json({ message: "Certificate not found" });
    const cert = rows[0];
    let trackTitle = "Completed Track";
    let instructorName = "Instructor";
    let learnerName = "Learner";
    const certId = String(cert.certificateId || "");
    const m = certId.match(/^TRK-(\d+)-(\d+)$/i);
    if (m) {
      const trackId = Number(m[1]);
      const learnerId = Number(m[2]);
      if (Number.isFinite(trackId)) {
        const trackRows = await query(
          `SELECT t.title as trackTitle, u.name as instructorName
           FROM tracks t
           LEFT JOIN users u ON u.id = t.instructor_id
           WHERE t.id = ?
           LIMIT 1`,
          [trackId]
        );
        trackTitle = String(trackRows?.[0]?.trackTitle || trackTitle);
        instructorName = String(trackRows?.[0]?.instructorName || instructorName);
      }
      if (Number.isFinite(learnerId)) {
        const learnerRows = await query("SELECT name FROM users WHERE id = ? LIMIT 1", [learnerId]);
        learnerName = String(learnerRows?.[0]?.name || learnerName);
      }
    }

    const verifyOrigin = String(process.env.CERTIFICATE_VERIFY_ORIGIN || process.env.APP_BASE_URL || "").replace(/\/$/, "");
    const qrPayload = verifyOrigin.length
      ? `${verifyOrigin}/api/certificates/verify/${encodeURIComponent(String(cert.uniqueHashId || ""))}`
      : `talentbridge://verify/${String(cert.uniqueHashId || "")}`;

    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      autoFirstPage: true
    });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    await drawCertificateCoverPdf(doc, {
      learnerName,
      trackTitle,
      instructorName,
      certId,
      uniqueHashId: cert.uniqueHashId,
      qrPayload,
      issuedAt: new Date(cert.createdAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric"
      })
    });
    doc.end();
    await new Promise((resolve, reject) => {
      doc.once("end", resolve);
      doc.once("error", reject);
    });

    const pdfBuffer = Buffer.concat(chunks);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="certificate-${certId || cert.id}.pdf"`);
    res.setHeader("Content-Length", String(pdfBuffer.length));
    return res.end(pdfBuffer);
  } catch (e) {
    if (res.headersSent || res.writableEnded) return;
    return next(e);
  }
}

export async function myResumeAnalyses(req, res, next) {
  const page = toPositiveInt(req.query.page, 1);
  const limit = Math.min(toPositiveInt(req.query.limit, 10), 50);
  try {
    const count = await query("SELECT COUNT(*) as c FROM resume_analysis WHERE learner_id = ?", [req.user.id]);
    const totalItems = Number(count?.[0]?.c || 0);
    const pagination = makePagination(page, limit, totalItems);
    const offset = (pagination.page - 1) * limit;
    const rows = await query(
      `SELECT id, skills, experience_level as experienceLevel, best_track as bestTrack, missing_skills as missingSkills, recommended_opportunities as recommendedOpportunities, created_at as createdAt
       FROM resume_analysis
       WHERE learner_id = ?
       ORDER BY id DESC
       LIMIT ${limit} OFFSET ${offset}`,
      [req.user.id]
    );
    const items = rows.map((r) => ({
      ...r,
      skills: normalizeJson(r.skills) || [],
      missingSkills: normalizeJson(r.missingSkills) || [],
      recommendedOpportunities: normalizeJson(r.recommendedOpportunities) || []
    }));
    return res.json({ items, pagination });
  } catch (e) {
    if (e?.code === "ER_NO_SUCH_TABLE") {
      return res.json({
        items: [],
        pagination: makePagination(page, limit, 0)
      });
    }
    return next(e);
  }
}

export async function myGeneratedContent(req, res, next) {
  const page = toPositiveInt(req.query.page, 1);
  const limit = Math.min(toPositiveInt(req.query.limit, 10), 50);
  const type = (req.query.type || "").trim();
  const trackId = Number(req.query.trackId);
  try {
    const where = ["owner_id = ?"];
    const params = [req.user.id];
    if (type) {
      where.push("content_type = ?");
      params.push(type);
    }
    if (Number.isFinite(trackId) && trackId > 0) {
      where.push("track_id = ?");
      params.push(trackId);
    }
    const whereSql = `WHERE ${where.join(" AND ")}`;

    const count = await query(`SELECT COUNT(*) as c FROM ai_generated_contents ${whereSql}`, params);
    const totalItems = Number(count?.[0]?.c || 0);
    const pagination = makePagination(page, limit, totalItems);
    const offset = (pagination.page - 1) * limit;

    let rows;
    try {
      rows = await query(
        `SELECT id, content_type as contentType, track_id as trackId, payload, status, created_at as createdAt
         FROM ai_generated_contents ${whereSql}
         ORDER BY id DESC
         LIMIT ${limit} OFFSET ${offset}`,
        params
      );
    } catch (e) {
      if (e?.code === "ER_BAD_FIELD_ERROR") {
        rows = await query(
          `SELECT id, content_type as contentType, payload, status, created_at as createdAt
           FROM ai_generated_contents ${whereSql}
           ORDER BY id DESC
           LIMIT ${limit} OFFSET ${offset}`,
          params
        );
      } else {
        throw e;
      }
    }
    const items = rows.map((r) => ({ ...r, payload: normalizeJson(r.payload) }));
    return res.json({ items, pagination, filters: { type } });
  } catch (e) {
    return next(e);
  }
}

export async function updateMyGeneratedContent(req, res, next) {
  const id = Number(req.params.id);
  const payload = req.body?.payload;
  if (!Number.isFinite(id)) return res.status(400).json({ message: "Invalid id" });
  if (!payload || typeof payload !== "object") return res.status(400).json({ message: "payload object is required" });
  try {
    const owns = await query("SELECT id, owner_id as ownerId FROM ai_generated_contents WHERE id = ? LIMIT 1", [id]);
    if (!owns.length) return res.status(404).json({ message: "Content not found" });
    if (Number(owns[0].ownerId) !== Number(req.user.id) && req.user.role !== "admin") return res.status(403).json({ message: "Forbidden" });
    await query("UPDATE ai_generated_contents SET payload = ?, status = ? WHERE id = ?", [JSON.stringify(payload), "updated", id]);
    return res.json({ ok: true });
  } catch (e) {
    return next(e);
  }
}

export async function deleteMyGeneratedContent(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ message: "Invalid id" });
  try {
    const owns = await query("SELECT id, owner_id as ownerId FROM ai_generated_contents WHERE id = ? LIMIT 1", [id]);
    if (!owns.length) return res.status(404).json({ message: "Content not found" });
    if (Number(owns[0].ownerId) !== Number(req.user.id) && req.user.role !== "admin") return res.status(403).json({ message: "Forbidden" });
    await query("DELETE FROM ai_generated_contents WHERE id = ?", [id]);
    return res.json({ ok: true });
  } catch (e) {
    return next(e);
  }
}

export async function myJobDescriptions(req, res, next) {
  const page = toPositiveInt(req.query.page, 1);
  const limit = Math.min(toPositiveInt(req.query.limit, 10), 50);
  try {
    const count = await query("SELECT COUNT(*) as c FROM ai_job_descriptions WHERE employer_id = ?", [req.user.id]);
    const totalItems = Number(count?.[0]?.c || 0);
    const pagination = makePagination(page, limit, totalItems);
    const offset = (pagination.page - 1) * limit;
    const rows = await query(
      `SELECT id, title, payload, approved, created_at as createdAt
       FROM ai_job_descriptions
       WHERE employer_id = ?
       ORDER BY id DESC
       LIMIT ${limit} OFFSET ${offset}`,
      [req.user.id]
    );
    const items = rows.map((r) => ({ ...r, payload: normalizeJson(r.payload) }));
    return res.json({ items, pagination });
  } catch (e) {
    return next(e);
  }
}

export async function myReviews(req, res, next) {
  const page = toPositiveInt(req.query.page, 1);
  const limit = Math.min(toPositiveInt(req.query.limit, 10), 50);
  try {
    const count = await query("SELECT COUNT(*) as c FROM ai_reviews WHERE mentor_id = ?", [req.user.id]);
    const totalItems = Number(count?.[0]?.c || 0);
    const pagination = makePagination(page, limit, totalItems);
    const offset = (pagination.page - 1) * limit;
    const rows = await query(
      `SELECT id, project_id as projectId, score, strengths, weaknesses, recommendations, created_at as createdAt
       FROM ai_reviews
       WHERE mentor_id = ?
       ORDER BY id DESC
       LIMIT ${limit} OFFSET ${offset}`,
      [req.user.id]
    );
    const items = rows.map((r) => ({
      ...r,
      strengths: normalizeJson(r.strengths) || [],
      weaknesses: normalizeJson(r.weaknesses) || [],
      recommendations: normalizeJson(r.recommendations) || []
    }));
    return res.json({ items, pagination });
  } catch (e) {
    return next(e);
  }
}

export async function myProjectScores(req, res, next) {
  const page = toPositiveInt(req.query.page, 1);
  const limit = Math.min(toPositiveInt(req.query.limit, 10), 50);
  try {
    const count = await query("SELECT COUNT(*) as c FROM project_scores ORDER BY id", []);
    const totalItems = Number(count?.[0]?.c || 0);
    const pagination = makePagination(page, limit, totalItems);
    const offset = (pagination.page - 1) * limit;
    const rows = await query(
      `SELECT id, project_id as projectId, technical_score as technicalScore, clean_code_score as cleanCodeScore, documentation_score as documentationScore, innovation_score as innovationScore, recommendation, created_at as createdAt
       FROM project_scores
       ORDER BY id DESC
       LIMIT ${limit} OFFSET ${offset}`
    );
    return res.json({ items: rows, pagination });
  } catch (e) {
    return next(e);
  }
}

