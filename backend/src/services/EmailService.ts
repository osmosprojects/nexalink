import { config } from '../config/env';

/** Sends email through a configured SMTP relay; fails closed when delivery is not configured. */
export class EmailService {
  static async send(to: string, subject: string, text: string, html: string): Promise<void> {
    if (!config.smtpHost || !config.emailFrom) {
      throw new Error('Email delivery is not configured. Set SMTP_HOST and EMAIL_FROM before sending invitations or OTPs.');
    }

    const nodemailer = await import('nodemailer');
    const transport = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpPort === 465,
      ...(config.smtpUser ? { auth: { user: config.smtpUser, pass: config.smtpPassword } } : {}),
    });

    await transport.sendMail({
      from: config.emailFrom,
      to,
      subject,
      text,
      html,
      headers: { 'X-Mailer': 'SansNetwork' },
    });
  }
}
