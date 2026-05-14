import nodemailer from "nodemailer";

function createTransport() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const port = Number(process.env.SMTP_PORT || 587);
  if (!host || !user || !pass) return null;
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass }
  });
}

export async function sendEmailSafe({ to, subject, text }) {
  const from = process.env.SMTP_FROM || process.env.SMTP_USER || "no-reply@talentbridge.local";
  const transport = createTransport();
  if (!transport) {
    // Fallback for environments without SMTP configured.
    console.log("[email:skipped]", { to, subject });
    return { ok: false, skipped: true };
  }
  await transport.sendMail({ from, to, subject, text });
  return { ok: true };
}

