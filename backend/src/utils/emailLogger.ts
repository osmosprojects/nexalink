import { query } from '../config/db';

export type EmailType =
  | 'invitation'
  | 'sign_in_code'
  | 'account_activation'
  | 'password_reset'
  | 'notification'
  | 'generic';

/*
 * One row per recipient per attempt. Bodies are never stored, so codes and tokens cannot end up here.
 * SENT means the SMTP server accepted the message, not that it reached the inbox.
 * A logging failure must never stop an email, so database errors are reported and swallowed.
 */
export async function logEmailPending(recipients: string[], subject: string, type: EmailType): Promise<number[]> {
  const ids: number[] = [];
  try {
    for (const recipient of recipients) {
      const result: any = await query(
        `INSERT INTO email_logs (recipient, subject, email_type, status) VALUES (?, ?, ?, 'PENDING')`,
        [recipient.slice(0, 255), subject.slice(0, 255), type]
      );
      ids.push(result.insertId);
    }
  } catch (error: any) {
    console.warn('[Email log unavailable]', error?.code || 'unknown error');
  }
  return ids;
}

export async function logEmailResult(
  ids: number[],
  status: 'SENT' | 'FAILED',
  messageId: string | null,
  errorMessage: string | null
): Promise<void> {
  try {
    for (const id of ids) {
      await query('UPDATE email_logs SET status = ?, message_id = ?, error_message = ? WHERE email_log_id = ?', [
        status,
        messageId?.slice(0, 255) ?? null,
        errorMessage?.slice(0, 500) ?? null,
        id,
      ]);
    }
  } catch (error: any) {
    console.warn('[Email log unavailable]', error?.code || 'unknown error');
  }
}
