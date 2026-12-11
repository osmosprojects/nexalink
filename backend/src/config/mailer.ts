import nodemailer, { Transporter } from 'nodemailer';
import { config } from './env';

let transporter: Transporter | null = null;

/** Names of the required mail settings that are missing. Values are never returned. */
export function missingMailSettings(): string[] {
  const required: Record<string, string> = {
    SMTP_HOST: config.mail.host,
    SMTP_USER: config.mail.user,
    SMTP_PASS: config.mail.password,
    MAIL_FROM_EMAIL: config.mail.fromEmail,
  };
  return Object.keys(required).filter((name) => !required[name]);
}

/** The one SMTP transporter for the whole application, created on first use. */
export function getTransporter(): Transporter {
  if (transporter) return transporter;
  const missing = missingMailSettings();
  if (missing.length) {
    throw Object.assign(new Error(`Email is not configured. Set: ${missing.join(', ')}`), { code: 'ECONFIG' });
  }
  const { host, port, secure, user, password } = config.mail;
  const isLocal = host === 'localhost' || host === '127.0.0.1';
  transporter = nodemailer.createTransport({
    pool: true,
    maxConnections: 3,
    host,
    port,
    secure, // true = SSL from the first byte (port 465)
    requireTLS: !secure && !isLocal, // never send the password unencrypted
    auth: { user, pass: password },
    connectionTimeout: config.mail.timeoutMs,
    greetingTimeout: config.mail.timeoutMs,
    socketTimeout: config.mail.timeoutMs * 2,
  });
  return transporter;
}

/** Connects and authenticates without sending anything. */
export async function verifyMailer(): Promise<void> {
  await getTransporter().verify();
}

export function closeMailer(): void {
  transporter?.close();
  transporter = null;
}
