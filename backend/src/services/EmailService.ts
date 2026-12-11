import { config } from '../config/env';
import { getTransporter } from '../config/mailer';
import {
  EmailContent,
  LayoutOptions,
  accountActivationEmail,
  invitationEmail,
  notificationEmail,
  passwordResetEmail,
  signInCodeEmail,
} from '../templates/emails';
import { EmailType, logEmailPending, logEmailResult } from '../utils/emailLogger';

export interface SendEmailInput {
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  replyTo?: string;
  /** Used for the email log only. */
  type?: EmailType;
}

export type SendEmailResult =
  | { success: true; messageId: string }
  | { success: false; error: string };

const MAX_RECIPIENTS = 50;
// One plain address: no spaces, line breaks, commas or angle brackets that could add recipients or headers.
const ADDRESS = /^[^\s@,;:<>()[\]"\\]+@[^\s@,;:<>()[\]"\\]+\.[^\s@,;:<>()[\]"\\]+$/;

export function isValidEmail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254 && ADDRESS.test(value);
}

function validate(input: SendEmailInput, recipients: string[]): string | null {
  if (!recipients.length || recipients.length > MAX_RECIPIENTS) return `Provide between 1 and ${MAX_RECIPIENTS} recipients`;
  if (!recipients.every(isValidEmail)) return 'Invalid recipient address';
  if (input.replyTo !== undefined && !isValidEmail(input.replyTo)) return 'Invalid reply-to address';
  if (!input.subject?.trim() || /[\r\n]/.test(input.subject)) return 'Invalid subject';
  if (!input.html && !input.text) return 'Email has no content';
  return null;
}

/** A fixed description per failure, so server replies and credentials never reach logs or callers. */
function describeError(error: any): string {
  const reasons: Record<string, string> = {
    ECONFIG: error?.message,
    EAUTH: 'SMTP authentication failed',
    ECONNECTION: 'Could not connect to the SMTP server',
    ETIMEDOUT: 'SMTP connection timed out',
    ESOCKET: 'SMTP network or TLS error',
    EDNS: 'SMTP host could not be resolved',
    EENVELOPE: 'SMTP server refused the sender or recipient',
    EMESSAGE: 'SMTP server refused the message',
  };
  const code = typeof error?.code === 'string' ? error.code : 'UNKNOWN';
  const status = error?.responseCode ? ` ${error.responseCode}` : '';
  return `${code}${status}: ${reasons[code] || 'Email could not be sent'}`;
}

/**
 * The single way to send email. Never throws: check `success` on the result.
 * success means the SMTP server accepted the message, not that it was delivered.
 * Server-side use only. Do not expose it as an endpoint that takes a recipient and content from the client.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const recipients = (Array.isArray(input.to) ? input.to : [input.to]).map((to) => (typeof to === 'string' ? to.trim() : ''));
  const invalid = validate(input, recipients);
  if (invalid) {
    console.warn('[Email rejected]', input.type || 'generic', invalid);
    return { success: false, error: invalid };
  }

  const logIds = await logEmailPending(recipients, input.subject, input.type || 'generic');
  try {
    const info: any = await getTransporter().sendMail({
      from: { name: config.mail.fromName, address: config.mail.fromEmail },
      to: recipients,
      replyTo: input.replyTo,
      subject: input.subject,
      html: input.html,
      text: input.text,
      headers: { 'X-Mailer': 'SansNetwork' },
    });
    // With several recipients the server may accept some and refuse others.
    const rejected: string[] = info.rejected || [];
    await logEmailResult(logIds, 'SENT', info.messageId, rejected.length ? `${rejected.length} recipient(s) refused` : null);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    const reason = describeError(error);
    console.error('[Email failed]', input.type || 'generic', reason);
    await logEmailResult(logIds, 'FAILED', null, reason);
    return { success: false, error: reason };
  }
}

/** Renders a template and sends it. Never throws. */
async function deliver(to: string | string[], type: EmailType, build: () => EmailContent): Promise<SendEmailResult> {
  let content: EmailContent;
  try {
    content = build();
  } catch {
    console.error('[Email failed]', type, 'Template could not be rendered');
    return { success: false, error: 'Template could not be rendered' };
  }
  return sendEmail({ to, type, ...content });
}

export const EmailService = {
  send: sendEmail,
  sendInvitation: (to: string, data: Parameters<typeof invitationEmail>[0]) =>
    deliver(to, 'invitation', () => invitationEmail(data)),
  sendSignInCode: (to: string, data: Parameters<typeof signInCodeEmail>[0]) =>
    deliver(to, 'sign_in_code', () => signInCodeEmail(data)),
  sendAccountActivation: (to: string, data: Parameters<typeof accountActivationEmail>[0]) =>
    deliver(to, 'account_activation', () => accountActivationEmail(data)),
  sendPasswordReset: (to: string, data: Parameters<typeof passwordResetEmail>[0]) =>
    deliver(to, 'password_reset', () => passwordResetEmail(data)),
  sendNotification: (to: string | string[], data: LayoutOptions) =>
    deliver(to, 'notification', () => notificationEmail(data)),
};
