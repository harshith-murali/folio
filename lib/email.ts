import "server-only";
import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";

export type MailMessage = { to: string; subject: string; html: string; text: string; link?: string };

const APP_NAME = "Folio";
const MAILBOX_FILE = path.join(process.cwd(), ".data", "dev-mail.jsonl");

/** True when the local dev mailbox (/dev/mailbox) is enabled. Never on in production unless explicitly set. */
export function devMailboxEnabled() {
  return (
    process.env.DEV_MAILBOX === "1" ||
    (process.env.NODE_ENV !== "production" && !process.env.RESEND_API_KEY && !process.env.SMTP_HOST)
  );
}

function smtpConfigured() {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD);
}

let transport: import("nodemailer").Transporter | null = null;
async function smtp() {
  if (transport) return transport;
  const nodemailer = await import("nodemailer");
  const port = Number(process.env.SMTP_PORT ?? 465);
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  });
  return transport;
}

export async function sendMail(msg: MailMessage) {
  if (smtpConfigured()) {
    await (await smtp()).sendMail({
      from: process.env.EMAIL_FROM ?? `${APP_NAME} <${process.env.SMTP_USER}>`,
      to: msg.to,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
    });
    return;
  }
  const key = process.env.RESEND_API_KEY;
  if (key) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? `${APP_NAME} <onboarding@resend.dev>`,
        to: [msg.to],
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error("[email] Resend error", res.status, body);
      throw new Error("Failed to send email");
    }
    return;
  }

  if (devMailboxEnabled()) {
    try {
      await mkdir(path.dirname(MAILBOX_FILE), { recursive: true });
      await appendFile(MAILBOX_FILE, JSON.stringify({ ...msg, at: new Date().toISOString() }) + "\n");
    } catch (e) {
      console.warn("[email] could not write dev mailbox", e);
    }
  }
  // Without a provider we log the message so the link is still reachable from server logs.
  console.info(`[email] to=${msg.to} subject="${msg.subject}" ${msg.link ?? ""}`);
}

export async function readDevMailbox(): Promise<(MailMessage & { at: string })[]> {
  try {
    const raw = await readFile(MAILBOX_FILE, "utf8");
    return raw
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l))
      .reverse();
  } catch {
    return [];
  }
}

function layout(title: string, body: string, cta: { label: string; url: string }) {
  const html = `<!doctype html><html><body style="margin:0;background:#f6f6f5;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#18181b">
  <div style="max-width:480px;margin:40px auto;background:#fff;border:1px solid #e4e4e7;border-radius:10px;padding:32px">
    <div style="font-weight:600;font-size:15px;letter-spacing:-0.01em;margin-bottom:24px">${APP_NAME}</div>
    <h1 style="font-size:20px;margin:0 0 12px">${title}</h1>
    <p style="font-size:14px;line-height:1.6;color:#52525b;margin:0 0 24px">${body}</p>
    <a href="${cta.url}" style="display:inline-block;background:#18181b;color:#fff;text-decoration:none;font-size:14px;padding:10px 16px;border-radius:7px">${cta.label}</a>
    <p style="font-size:12px;color:#a1a1aa;margin:24px 0 0;word-break:break-all">Or paste this link into your browser: ${cta.url}</p>
  </div></body></html>`;
  const text = `${title}\n\n${body}\n\n${cta.label}: ${cta.url}`;
  return { html, text };
}

export function verificationEmail(to: string, url: string): MailMessage {
  const { html, text } = layout(
    "Verify your email",
    "Confirm this address to finish creating your workspace. The link expires in 1 hour.",
    { label: "Verify email", url },
  );
  return { to, subject: `Verify your ${APP_NAME} email`, html, text, link: url };
}

export function resetPasswordEmail(to: string, url: string): MailMessage {
  const { html, text } = layout(
    "Reset your password",
    "Someone requested a password reset for this account. If it wasn't you, ignore this email. The link expires in 1 hour.",
    { label: "Choose a new password", url },
  );
  return { to, subject: `Reset your ${APP_NAME} password`, html, text, link: url };
}
