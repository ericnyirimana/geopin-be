import nodemailer from 'nodemailer';
import { config } from '../config/env';
import { logger } from './logger';

function createTransport() {
  return nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_PORT === 465,
    auth: config.SMTP_USER
      ? { user: config.SMTP_USER, pass: config.SMTP_PASS }
      : undefined,
  });
}

interface EmailPayload {
  to: string;
  subject: string;
  html: string;
}

export async function sendEmail(payload: EmailPayload): Promise<void> {
  try {
    if (config.NODE_ENV === 'test') {
      logger.debug('Email suppressed in test env', { to: payload.to, subject: payload.subject });
      return;
    }

    if (config.EMAIL_PROVIDER === 'resend' && config.RESEND_API_KEY) {
      // Resend via HTTP
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from: config.EMAIL_FROM, to: payload.to, subject: payload.subject, html: payload.html }),
      });
      if (!res.ok) throw new Error(`Resend error: ${res.status}`);
    } else {
      const transport = createTransport();
      await transport.sendMail({ from: config.EMAIL_FROM, ...payload });
    }

    logger.info('Email sent', { to: payload.to, subject: payload.subject });
  } catch (err) {
    logger.error('Email send failed', { error: err instanceof Error ? err.message : err, to: payload.to });
    throw err;
  }
}

export function passwordResetEmail(resetUrl: string): string {
  return `
    <div style="font-family:sans-serif;max-width:480px;margin:auto">
      <h2>Reset your GeoPin password</h2>
      <p>Click the link below to reset your password. This link expires in 1 hour.</p>
      <a href="${resetUrl}" style="display:inline-block;padding:12px 24px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none">Reset Password</a>
      <p style="color:#888;font-size:12px;margin-top:24px">If you didn't request this, ignore this email.</p>
    </div>
  `;
}

export function orgInviteEmail(inviterName: string, orgName: string, inviteUrl: string): string {
  return `
    <div style="font-family:sans-serif;max-width:480px;margin:auto">
      <h2>You've been invited to GeoPin</h2>
      <p><strong>${inviterName}</strong> has invited you to join <strong>${orgName}</strong> on GeoPin.</p>
      <a href="${inviteUrl}" style="display:inline-block;padding:12px 24px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none">Accept Invitation</a>
    </div>
  `;
}
