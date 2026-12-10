import { randomInt, randomBytes, createHash } from 'crypto';
import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../config/db';
import { config } from '../config/env';
import { sendError, sendSuccess } from '../helpers/response';
import { EmailService } from '../services/EmailService';
import { ProfileRepository } from '../repositories/ProfileRepository';
import { logAudit } from '../middleware/audit';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = (email: string) => email.trim().toLowerCase();
const hashSecret = (secret: string) => createHash('sha256').update(secret).digest('hex');

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const signedInEmail = normalizeEmail(req.user?.email || '');
  if (!config.adminEmail || signedInEmail !== config.adminEmail) {
    console.warn('[Admin access denied]', { signedInEmail, configuredAdminEmail: config.adminEmail || '(unset)' });
    return sendError(res, 'Only the designated administrator can manage users', 403, 'ADMIN_ONLY');
  }
  next();
}

function setSession(res: Response, token: string) {
  res.cookie('token', token, {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
}

export class AccessController {
  static async listUsers(_req: Request, res: Response, next: NextFunction) {
    try {
      const users = await query<any[]>(
        `SELECT user_id AS userId, display_name AS fullName, email, phone,
                status, invited_by_admin AS invitedByAdmin, created_at AS createdAt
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
      if (existing) return sendError(res, 'A user with this email already exists', 409, 'EMAIL_EXISTS');

      const inviteToken = randomBytes(32).toString('hex');
      const result: any = await query(
        `INSERT INTO users (email, password_hash, display_name, phone, invited_by_admin, invite_token_hash, invite_expires_at, status)
         VALUES (?, NULL, ?, ?, 1, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 DAY), 'active')`,
        [email, fullName, phone || null, hashSecret(inviteToken)]
      );
      const inviteUrl = `${config.frontendUrl.replace(/\/$/, '')}/login?invite=${inviteToken}&email=${encodeURIComponent(email)}`;
      try {
        await EmailService.send(
          email,
          'Your SansNetwork invitation',
          `Hello ${fullName},\n\nSanjeev Sarma invited you to SansNetwork. Use the link below to verify your email and request a sign-in code. This invitation expires in 7 days.\n\n${inviteUrl}\n\nIf you were not expecting this invitation, you can ignore this email.`,
          `<p>Hello ${escapeHtml(fullName)},</p><p>Sanjeev Sarma invited you to SansNetwork. Use the link below to verify your email and request a sign-in code. This invitation expires in 7 days.</p><p><a href="${inviteUrl}">Accept invitation</a></p><p>If you were not expecting this invitation, you can ignore this email.</p>`
        );
      } catch (mailError) {
        await query('DELETE FROM users WHERE user_id = ?', [result.insertId]);
        throw mailError;
      }
      await query(`UPDATE users SET invite_expires_at = DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 DAY) WHERE user_id = ?`, [result.insertId]);
      await logAudit(req, 'USER_INVITED', 'user', result.insertId);
      return sendSuccess(res, { message: 'Invitation sent', userId: result.insertId }, 201);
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
      if (!emailPattern.test(email)) return sendError(res, 'Enter a valid email address', 400);
      const users = await query<any[]>(
        `SELECT user_id, display_name, email, status
         FROM users WHERE email = ? LIMIT 1`, [email]
      );
      const user = users[0];
      if (!user || user.status !== 'active') return sendError(res, 'This email is not eligible for sign-in', 403, 'ACCESS_DENIED');
      const otp = String(randomInt(0, 1_000_000)).padStart(6, '0');
      await query('UPDATE auth_email_otps SET consumed_at = UTC_TIMESTAMP() WHERE user_id = ? AND consumed_at IS NULL', [user.user_id]);
      await query(
        `INSERT INTO auth_email_otps (user_id, otp_hash, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 10 MINUTE))`,
        [user.user_id, hashSecret(otp)]
      );
      try {
        await EmailService.send(email, 'Your SansNetwork sign-in code', `Your SansNetwork verification code is ${otp}. It expires in 10 minutes.`, `<p>Your SansNetwork verification code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${otp}</p><p>It expires in 10 minutes. If you did not request this code, ignore this email.</p>`);
      } catch (mailError) {
        await query('UPDATE auth_email_otps SET consumed_at = UTC_TIMESTAMP() WHERE user_id = ? AND consumed_at IS NULL', [user.user_id]);
        throw mailError;
      }
      return sendSuccess(res, { message: 'A sign-in code has been sent to your email' });
    } catch (error) { next(error); }
  }

  static async verifyOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const email = typeof req.body.email === 'string' ? normalizeEmail(req.body.email) : '';
      const otp = typeof req.body.otp === 'string' ? req.body.otp.trim() : '';
      if (!emailPattern.test(email) || !/^\d{6}$/.test(otp)) return sendError(res, 'Enter a valid email and 6-digit code', 400);
      const users = await query<any[]>(`SELECT user_id, display_name, email, status FROM users WHERE email = ? LIMIT 1`, [email]);
      const user = users[0];
      if (!user || user.status !== 'active') {
        return sendError(res, 'This email is not eligible for sign-in', 403, 'ACCESS_DENIED');
      }
      const challenges = await query<any[]>(
        `SELECT otp_id, otp_hash, attempts FROM auth_email_otps
         WHERE user_id = ? AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP()
         ORDER BY created_at DESC LIMIT 1`, [user.user_id]
      );
      const challenge = challenges[0];
      if (!challenge || challenge.attempts >= 5) return sendError(res, 'The code expired or has too many attempts. Request a new one.', 401, 'OTP_INVALID');
      if (hashSecret(otp) !== challenge.otp_hash) {
        await query('UPDATE auth_email_otps SET attempts = attempts + 1 WHERE otp_id = ? AND attempts < 5 AND consumed_at IS NULL', [challenge.otp_id]);
        return sendError(res, 'The code is incorrect', 401, 'OTP_INVALID');
      }
      const consumeResult: any = await query('UPDATE auth_email_otps SET consumed_at = UTC_TIMESTAMP() WHERE otp_id = ? AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP() AND attempts < 5', [challenge.otp_id]);
      if (!consumeResult.affectedRows) return sendError(res, 'The code expired or has too many attempts. Request a new one.', 401, 'OTP_INVALID');
      await query('UPDATE users SET invite_token_hash = NULL, invite_expires_at = NULL WHERE user_id = ?', [user.user_id]);
      const token = jwt.sign({ userId: user.user_id, email: user.email, displayName: user.display_name }, config.jwtSecret, { expiresIn: '7d' });
      setSession(res, token);
      const profile = await ProfileRepository.getProfileByUserId(user.user_id);
      await logAudit(req, 'USER_EMAIL_OTP_LOGIN', 'user', user.user_id);
      return sendSuccess(res, {
        token,
        user: { userId: user.user_id, email: user.email, displayName: user.display_name, avatarUrl: null },
        isProfileComplete: await ProfileRepository.isProfileComplete(user.user_id),
        hasProfile: Boolean(profile),
      });
    } catch (error) { next(error); }
  }
}

