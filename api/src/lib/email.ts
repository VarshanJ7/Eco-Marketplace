import nodemailer from 'nodemailer';
import { config } from '../config';

const { mail } = config;

/** Emails "sent" during tests, so tests can read the links in them. */
export const testOutbox: { to: string; subject: string; text: string }[] = [];

const smtp = mail.smtpHost
  ? nodemailer.createTransport({
      host: mail.smtpHost,
      port: mail.smtpPort,
      secure: mail.smtpPort === 465,
      auth: { user: mail.smtpUser, pass: mail.smtpPass },
    })
  : null;

export const emailMode = config.isTest ? 'test' : mail.brevoKey ? 'brevo' : smtp ? 'smtp' : 'console';

async function send(to: string, subject: string, intro: string, button: string, link: string) {
  const text = `${intro}\n\n${button}: ${link}\n\nIf you did not ask for this, you can ignore this email.`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#1f2937">
    <h2 style="color:#206444">PutraMarketplace</h2>
    <p>${intro}</p>
    <p><a href="${link}" style="display:inline-block;background:#206444;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">${button}</a></p>
    <p style="color:#6b7280;font-size:13px">If you did not ask for this, you can ignore this email.</p></div>`;

  if (emailMode === 'test') {
    testOutbox.push({ to, subject, text });
  } else if (emailMode === 'brevo') {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': mail.brevoKey, 'content-type': 'application/json' },
      body: JSON.stringify({
        sender: { name: mail.fromName, email: mail.fromEmail },
        to: [{ email: to }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`Brevo refused the email (${res.status}): ${await res.text()}`);
  } else if (smtp) {
    await smtp.sendMail({ from: { name: mail.fromName, address: mail.fromEmail }, to, subject, text, html });
  } else {
    console.log(`\n[email not set up, printing instead]\nTo: ${to}\nSubject: ${subject}\n${text}\n`);
  }
}

export const sendVerificationEmail = (to: string, token: string) =>
  send(
    to,
    'Confirm your PutraMarketplace account',
    'Welcome! Confirm that this is your UPM student email to start buying, selling and swapping. The link works for 24 hours.',
    'Confirm my email',
    `${config.webUrl}/verify-email?token=${token}`,
  );

export const sendResetEmail = (to: string, token: string) =>
  send(
    to,
    'Reset your PutraMarketplace password',
    'Use this link to choose a new password. It works for 1 hour.',
    'Choose a new password',
    `${config.webUrl}/reset-password?token=${token}`,
  );
