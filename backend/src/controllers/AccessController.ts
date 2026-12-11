import { randomInt, randomBytes, createHash } from 'crypto';
import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { pool, query } from '../config/db';
import { config } from '../config/env';
import { sendError, sendSuccess } from '../helpers/response';
import { EmailService } from '../services/EmailService';
import { completeSignIn, findOrCreateUser, findUserByEmail } from '../services/signIn';
import { logAudit } from '../middleware/audit';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = (email: string) => email.trim().toLowerCase();
const hashSecret = (secret: string) => createHash('sha256').update(secret).digest('hex');

const OTP_COOLDOWN_SECONDS = 60;
const OTP_MAX_PER_HOUR = 5;

// An invitation stays pending until the person first signs in.
const INVITE_STATE_SQL = `CASE WHEN invite_token_hash IS NULL THEN 'accepted' ELSE 'pending' END`;

/**
 * Applies the per-email limits and stores a new code. A named lock serialises requests for one
 * address, including addresses that have no account yet.
 */
async function issueCode(email: string, userId: number | null, otp: string) {
  const connection = await pool.getConnection();
  const lock = `otp:${hashSecret(email).slice(0, 48)}`;
  try {
    const [locked]: any = await connection.execute('SELECT GET_LOCK(?, 5) AS ok', [lock]);
    if (Number(locked[0].ok) !== 1) return { code: 'OTP_COOLDOWN', retryAfter: OTP_COOLDOWN_SECONDS };
    const [rows]: any = await connection.execute(
      `SELECT COUNT(*) AS sent,
              TIMESTAMPDIFF(SECOND, MAX(created_at), NOW()) AS sinceLast,
              TIMESTAMPDIFF(SECOND, MIN(created_at), NOW()) AS sinceFirst
       FROM auth_email_otps WHERE email = ? AND created_at > NOW() - INTERVAL 1 HOUR`, [email]
    );
    const { sent, sinceLast, sinceFirst } = rows[0];
    if (Number(sent) >= OTP_MAX_PER_HOUR) return { code: 'OTP_LIMIT', retryAfter: 3600 - Number(sinceFirst) };
    if (sinceLast !== null && Number(sinceLast) < OTP_COOLDOWN_SECONDS) {
      return { code: 'OTP_COOLDOWN', retryAfter: OTP_COOLDOWN_SECONDS - Number(sinceLast) };
    }
    await connection.execute('UPDATE auth_email_otps SET consumed_at = UTC_TIMESTAMP() WHERE email = ? AND consumed_at IS NULL', [email]);
    const [inserted]: any = await connection.execute(
      `INSERT INTO auth_email_otps (user_id, email, otp_hash, expires_at) VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 10 MINUTE))`,
      [userId, email, hashSecret(otp)]
    );
    return { otpId: inserted.insertId as number };
  } finally {
    await connection.execute('SELECT RELEASE_LOCK(?)', [lock]);
    connection.release();
  }
}

async function sendInviteEmail(email: string, fullName: string, inviterName: string, inviteToken: string) {
  const inviteUrl = `${config.frontendUrl.replace(/\/$/, '')}/login?invite=${inviteToken}&email=${encodeURIComponent(email)}`;
  const message = `${inviterName} invited you to SansNetwork. Use the link below to sign in with an email code or Google.`;
  await EmailService.send(
    email,
    'Your SansNetwork invitation',
    `Hello ${fullName},\n\n${message}\n\n${inviteUrl}\n\nIf you were not expecting this invitation, you can ignore this email.`,
    `<p>Hello ${escapeHtml(fullName)},</p><p>${escapeHtml(message)}</p><p><a href="${inviteUrl}">Accept invitation</a></p><p>If you were not expecting this invitation, you can ignore this email.</p>`
  );
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const signedInEmail = normalizeEmail(req.user?.email || '');
  if (!config.adminEmail || signedInEmail !== config.adminEmail) {
    console.warn('[Admin access denied]', { signedInEmail, configuredAdminEmail: config.adminEmail || '(unset)' });
    return sendError(res, 'Only the designated administrator can manage users', 403, 'ADMIN_ONLY');
  }
  next();
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
}

export class AccessController {
  static async listUsers(_req: Request, res: Response, next: NextFunction) {
    try {
      const users = await query<any[]>(
        `SELECT user_id AS userId, display_name AS fullName, email, phone,
                status, invited_by_admin AS invitedByAdmin, created_at AS createdAt,
                ${INVITE_STATE_SQL} AS inviteState
         FROM users ORDER BY created_at DESC`
      );
      return sendSuccess(res, { users });
    } catch (error) { next(error); }
  }

  static whoAmIAdmin(req: Request, res: Response) {
    return sendSuccess(res, {
      isAdmin: normalizeEmail(req.user?.email || '') === config.adminEmail,
      adminEmail: config.adminEmail,
      signedInEmail: normalizeEmail(req.user?.email || ''),
    });
  }

  static async inviteUser(req: Request, res: Response, next: NextFunction) {
    try {
      const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
      const email = typeof req.body.email === 'string' ? normalizeEmail(req.body.email) : '';
      const phone = typeof req.body.phone === 'string' ? req.body.phone.trim() : '';
      if (fullName.length < 2 || fullName.length > 150 || !emailPattern.test(email)) {
        return sendError(res, 'Enter a full name and valid email address', 400);
      }
      if (req.body.confirmEmail !== true) {
        return sendError(res, 'Confirm that the email address is correct before sending', 400, 'EMAIL_CONFIRMATION_REQUIRED');
      }
      const existing = await query<any[]>('SELECT user_id FROM users WHERE email = ? LIMIT 1', [email]);
      if (existing.length) return sendError(res, 'A user with this email already exists', 409, 'EMAIL_EXISTS');

      const inviteToken = randomBytes(32).toString('hex');
      const result: any = await query(
        `INSERT INTO users (email, password_hash, display_name, phone, invited_by_admin, invite_token_hash, status)
         VALUES (?, NULL, ?, ?, 1, ?, 'active')`,
        [email, fullName, phone || null, hashSecret(inviteToken)]
      );
      try {
        await sendInviteEmail(email, fullName, req.user!.displayName, inviteToken);
      } catch (mailError) {
        console.error('[Invite email failed]', mailError);
        await query('DELETE FROM users WHERE user_id = ?', [result.insertId]);
        return sendError(res, 'The invitation email could not be sent, so no account was created. Check the email settings and try again.', 502, 'EMAIL_SEND_FAILED');
      }
      await logAudit(req, 'USER_INVITED', 'user', result.insertId);
      return sendSuccess(res, { message: 'Invitation sent', userId: result.insertId }, 201);
    } catch (error) { next(error); }
  }

  static async resendInvite(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = Number(req.params.id);
      if (!Number.isSafeInteger(userId) || userId <= 0) return sendError(res, 'Choose a valid user', 400);
      const users = await query<any[]>(
        `SELECT display_name, email, status, invite_token_hash FROM users WHERE user_id = ? LIMIT 1`, [userId]
      );
      const user = users[0];
      if (!user) return sendError(res, 'User not found', 404);
      if (!user.invite_token_hash) return sendError(res, 'This person has already accepted their invitation', 409, 'ALREADY_ACCEPTED');
      if (user.status !== 'active') return sendError(res, 'Enable this account before resending the invitation', 409, 'ACCOUNT_DISABLED');

      const inviteToken = randomBytes(32).toString('hex');
      // Send first, so a delivery failure changes nothing.
      try {
        await sendInviteEmail(user.email, user.display_name, req.user!.displayName, inviteToken);
      } catch (mailError) {
        console.error('[Invite email failed]', mailError);
        return sendError(res, 'The invitation email could not be sent. Check the email settings and try again.', 502, 'EMAIL_SEND_FAILED');
      }
      await query(
        `UPDATE users SET invite_token_hash = ? WHERE user_id = ?`,
        [hashSecret(inviteToken), userId]
      );
      await logAudit(req, 'USER_INVITE_RESENT', 'user', userId);
      return sendSuccess(res, { message: 'Invitation sent again' });
    } catch (error) { next(error); }
  }

  static async setUserStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = Number(req.params.id);
      const { status } = req.body;
      if (!Number.isSafeInteger(userId) || userId <= 0 || !['active', 'inactive', 'blocked'].includes(status)) {
        return sendError(res, 'Choose a valid user and access status', 400);
      }
      if (userId === req.user!.userId) return sendError(res, 'You cannot disable your own administrator account', 400);
      const result: any = await query('UPDATE users SET status = ? WHERE user_id = ?', [status, userId]);
      if (!result.affectedRows) return sendError(res, 'User not found', 404);
      if (status !== 'active') {
        await query('UPDATE auth_email_otps SET consumed_at = UTC_TIMESTAMP() WHERE user_id = ? AND consumed_at IS NULL', [userId]);
      } else {
        await query('UPDATE users SET invited_by_admin = 1 WHERE user_id = ?', [userId]);
      }
      await logAudit(req, `USER_${status.toUpperCase()}`, 'user', userId);
      return sendSuccess(res, { message: `User access ${status === 'active' ? 'enabled' : 'disabled'}` });
    } catch (error) { next(error); }
  }

  static async requestOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const email = typeof req.body.email === 'string' ? normalizeEmail(req.body.email) : '';
      if (!emailPattern.test(email) || email.length > 255) return sendError(res, 'Enter a valid email address', 400);
      const user = await findUserByEmail(email);
      if (user && user.status !== 'active') return sendError(res, 'This account has been disabled', 403, 'ACCOUNT_DISABLED');
      const isNewUser = !user;

      const otp = String(randomInt(0, 1_000_000)).padStart(6, '0');
      const issued = await issueCode(email, user?.user_id ?? null, otp);
      if ('code' in issued) {
        const retryAfterSeconds = Math.max(1, issued.retryAfter!);
        res.setHeader('Retry-After', String(retryAfterSeconds));
        const message = issued.code === 'OTP_LIMIT'
          ? `Too many codes requested. Try again in ${Math.ceil(retryAfterSeconds / 60)} minutes.`
          : `A code was just sent. You can request another in ${retryAfterSeconds} seconds.`;
        return sendError(res, message, 429, issued.code, { retryAfterSeconds, isNewUser });
      }

      try {
        await EmailService.send(email, 'Your SansNetwork sign-in code', `Your SansNetwork verification code is ${otp}. It expires in 10 minutes.`, `<p>Your SansNetwork verification code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${otp}</p><p>It expires in 10 minutes. If you did not request this code, ignore this email.</p>`);
      } catch (mailError) {
        console.error('[Sign-in code email failed]', mailError);
        // Nothing was delivered, so this attempt should not count against the limit.
        await query('DELETE FROM auth_email_otps WHERE otp_id = ?', [issued.otpId]);
        return sendError(res, 'We could not send the email. Please try again shortly.', 502, 'EMAIL_SEND_FAILED');
      }
      return sendSuccess(res, { message: 'A sign-in code has been sent to your email', resendAfterSeconds: OTP_COOLDOWN_SECONDS, isNewUser });
    } catch (error) { next(error); }
  }

  static async verifyOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const email = typeof req.body.email === 'string' ? normalizeEmail(req.body.email) : '';
      const otp = typeof req.body.otp === 'string' ? req.body.otp.trim() : '';
      const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
      if (!emailPattern.test(email) || !/^\d{6}$/.test(otp)) return sendError(res, 'Enter a valid email and 6-digit code', 400);
      const existing = await findUserByEmail(email);
      if (existing && existing.status !== 'active') return sendError(res, 'This account has been disabled', 403, 'ACCOUNT_DISABLED');
      // Checked before the code is touched, so a missing name costs no attempt.
      if (!existing && (fullName.length < 2 || fullName.length > 150)) return sendError(res, 'Enter your full name', 400, 'NAME_REQUIRED');

      const challenges = await query<any[]>(
        `SELECT otp_id, otp_hash FROM auth_email_otps
         WHERE email = ? AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP()
         ORDER BY created_at DESC LIMIT 1`, [email]
      );
      const challenge = challenges[0];
      const expired = () => sendError(res, 'The code expired or has too many attempts. Request a new one.', 401, 'OTP_EXPIRED');
      if (!challenge) return expired();
      // Count the attempt before comparing, so parallel guesses cannot exceed the cap.
      const reserved: any = await query('UPDATE auth_email_otps SET attempts = attempts + 1 WHERE otp_id = ? AND attempts < 5 AND consumed_at IS NULL', [challenge.otp_id]);
      if (!reserved.affectedRows) return expired();
      if (hashSecret(otp) !== challenge.otp_hash) return sendError(res, 'The code is incorrect', 401, 'OTP_INVALID');
      const consumeResult: any = await query('UPDATE auth_email_otps SET consumed_at = UTC_TIMESTAMP() WHERE otp_id = ? AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP()', [challenge.otp_id]);
      if (!consumeResult.affectedRows) return expired();

      const { user, isNewUser } = await findOrCreateUser(email, fullName);
      return completeSignIn(req, res, user, 'USER_EMAIL_OTP_LOGIN', isNewUser);
    } catch (error) { next(error); }
  }
}
