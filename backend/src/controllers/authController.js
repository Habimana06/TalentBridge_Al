import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import Joi from "joi";
import { verify } from "otplib";
import { query } from "../config/db.js";

const profileSchema = Joi.object({
  careerGoal: Joi.string().max(500).allow(""),
  interestedTrack: Joi.string().max(200).allow(""),
  currentLevel: Joi.string().valid("beginner", "intermediate", "advanced", "").allow(""),

  institutionOrg: Joi.string().max(200).allow(""),
  primaryTrackFocus: Joi.string().max(200).allow(""),
  yearsExperience: Joi.string().max(50).allow(""),

  expertiseAreas: Joi.string().max(300).allow(""),
  availabilityNote: Joi.string().max(300).allow(""),

  companyName: Joi.string().max(200).allow(""),
  companySize: Joi.string().valid("1-50", "51-200", "201+", "").allow(""),
  hiringFocus: Joi.string().max(300).allow("")
}).optional();

const registerSchema = Joi.object({
  name: Joi.string().min(2).required(),
  email: Joi.string().email().required(),
  password: Joi.string().min(6).required(),
  role: Joi.string().valid("learner", "instructor", "employer", "admin").required(),
  profile: profileSchema
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(1).required()
});

const twoFactorLoginSchema = Joi.object({
  challengeToken: Joi.string().required(),
  code: Joi.string().trim().min(6).max(8).required()
});

function signSessionToken(user) {
  return jwt.sign({ id: user.id, role: user.role, email: user.email }, process.env.JWT_SECRET, {
    expiresIn: "8h"
  });
}

function signTwoFactorChallengeToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, email: user.email, stage: "2fa_challenge" },
    process.env.JWT_SECRET,
    { expiresIn: "10m" }
  );
}

export async function adminRegistrationStatus(_req, res) {
  const rows = await query("SELECT COUNT(*) as c FROM users WHERE role = 'admin'");
  const count = Number(rows?.[0]?.c || 0);
  return res.json({ canRegisterAdmin: count === 0, adminCount: count });
}

export async function register(req, res) {
  const { error, value } = registerSchema.validate(req.body, { stripUnknown: true });
  if (error) return res.status(400).json({ message: error.message });

  if (value.role === "admin") {
    const rows = await query("SELECT COUNT(*) as c FROM users WHERE role = 'admin'");
    const count = Number(rows?.[0]?.c || 0);
    if (count > 0) return res.status(403).json({ message: "Admin registration is closed" });
  }

  const existing = await query("SELECT id FROM users WHERE email = ? LIMIT 1", [value.email]);
  if (existing.length) return res.status(409).json({ message: "Email already exists" });

  const passwordHash = await bcrypt.hash(value.password, 10);
  const profileJson = value.profile && Object.keys(value.profile).length ? JSON.stringify(value.profile) : null;
  const isApproved = value.role === "admin" ? 1 : 0;
  let result;
  try {
    result = await query(
      "INSERT INTO users (name, email, password_hash, role, is_approved, profile) VALUES (?, ?, ?, ?, ?, ?)",
      [value.name, value.email, passwordHash, value.role, isApproved, profileJson]
    );
  } catch (err) {
    // Compatibility fallback for schemas that may not include `profile`.
    if (err?.code === "ER_BAD_FIELD_ERROR") {
      try {
        result = await query(
          "INSERT INTO users (name, email, password_hash, role, is_approved) VALUES (?, ?, ?, ?, ?)",
          [value.name, value.email, passwordHash, value.role, isApproved]
        );
      } catch (err2) {
        if (err2?.code === "ER_BAD_FIELD_ERROR") {
          try {
            result = await query(
              "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)",
              [value.name, value.email, passwordHash, value.role]
            );
          } catch (err3) {
            if (err3?.code === "ER_BAD_FIELD_ERROR") {
              result = await query(
                "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
                [value.name, value.email, passwordHash, value.role]
              );
            } else {
              throw err3;
            }
          }
        } else {
          throw err2;
        }
      }
    } else {
      throw err;
    }
  }
  const userId = result.insertId;

  res.status(201).json({ id: userId, name: value.name, email: value.email, role: value.role });
}

export async function login(req, res) {
  const { error, value } = loginSchema.validate(req.body || {}, { stripUnknown: true });
  if (error) return res.status(400).json({ message: error.message });
  const { email, password } = value;
  let rows;
  try {
    rows = await query(
      "SELECT id, name, email, role, is_approved as isApproved, is_blocked as isBlocked, two_factor_enabled as twoFactorEnabled, two_factor_secret as twoFactorSecret, password_hash FROM users WHERE email = ? LIMIT 1",
      [email]
    );
  } catch (err) {
    // Compatibility fallback for schemas that use `password` column and may not include `is_approved`.
    if (err?.code === "ER_BAD_FIELD_ERROR") {
      try {
        rows = await query(
          "SELECT id, name, email, role, is_approved as isApproved, is_blocked as isBlocked, two_factor_enabled as twoFactorEnabled, two_factor_secret as twoFactorSecret, password AS password_hash FROM users WHERE email = ? LIMIT 1",
          [email]
        );
      } catch (err2) {
        if (err2?.code === "ER_BAD_FIELD_ERROR") {
          rows = await query(
            "SELECT id, name, email, role, 0 as isBlocked, password AS password_hash FROM users WHERE email = ? LIMIT 1",
            [email]
          );
        } else {
          throw err2;
        }
      }
    } else {
      throw err;
    }
  }
  const user = rows[0];
  if (!user) return res.status(401).json({ message: "Invalid credentials" });

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) return res.status(401).json({ message: "Invalid credentials" });
  if (user.isApproved != null && Number(user.isApproved) !== 1) {
    return res.status(403).json({ message: "Your account is pending admin approval" });
  }
  if (user.isBlocked != null && Number(user.isBlocked) === 1) {
    return res.status(403).json({ message: "Your account has been blocked by an administrator." });
  }

  // Backward compatibility: existing mentor accounts are treated as instructor.
  const effectiveRole = user.role === "mentor" ? "instructor" : user.role;
  const normalizedUser = { id: user.id, name: user.name, role: effectiveRole, email: user.email };
  const twoFactorEnabled = Boolean(Number(user?.twoFactorEnabled || 0)) && Boolean(user?.twoFactorSecret);

  if (twoFactorEnabled) {
    const challengeToken = signTwoFactorChallengeToken({ ...normalizedUser, role: effectiveRole });
    return res.status(202).json({
      requiresTwoFactor: true,
      challengeToken,
      user: { id: normalizedUser.id, name: normalizedUser.name, role: normalizedUser.role }
    });
  }

  const token = signSessionToken({ ...normalizedUser, role: effectiveRole });
  return res.json({ token, user: { id: normalizedUser.id, name: normalizedUser.name, role: normalizedUser.role } });
}

export async function loginTwoFactor(req, res) {
  const { error, value } = twoFactorLoginSchema.validate(req.body || {}, { stripUnknown: true });
  if (error) return res.status(400).json({ message: error.message });

  let payload;
  try {
    payload = jwt.verify(value.challengeToken, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: "2FA session expired. Please login again." });
  }
  if (!payload?.id || payload?.stage !== "2fa_challenge") {
    return res.status(401).json({ message: "Invalid 2FA session. Please login again." });
  }

  let rows = [];
  try {
    rows = await query(
      "SELECT id, name, email, role, is_approved as isApproved, is_blocked as isBlocked, two_factor_enabled as twoFactorEnabled, two_factor_secret as twoFactorSecret FROM users WHERE id = ? LIMIT 1",
      [payload.id]
    );
  } catch (err) {
    if (err?.code === "ER_BAD_FIELD_ERROR") {
      return res.status(400).json({ message: "2FA is not available on this server yet." });
    }
    throw err;
  }

  const user = rows[0];
  if (!user) return res.status(401).json({ message: "User not found" });
  if (user.isApproved != null && Number(user.isApproved) !== 1) {
    return res.status(403).json({ message: "Your account is pending admin approval" });
  }
  if (user.isBlocked != null && Number(user.isBlocked) === 1) {
    return res.status(403).json({ message: "Your account has been blocked by an administrator." });
  }
  const enabled = Boolean(Number(user?.twoFactorEnabled || 0)) && Boolean(user?.twoFactorSecret);
  if (!enabled) return res.status(400).json({ message: "2FA is not enabled for this account." });

  const ok = await verify({ token: String(value.code || "").trim(), secret: String(user.twoFactorSecret || "") });
  if (!ok) return res.status(401).json({ message: "Invalid authenticator code" });

  const effectiveRole = user.role === "mentor" ? "instructor" : user.role;
  const token = signSessionToken({ id: user.id, role: effectiveRole, email: user.email });
  return res.json({ token, user: { id: user.id, name: user.name, role: effectiveRole } });
}
