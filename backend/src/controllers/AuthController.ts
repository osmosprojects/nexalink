import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { UserRepository } from '../repositories/UserRepository';
import { ProfileRepository } from '../repositories/ProfileRepository';
import { query } from '../config/db';
import { config } from '../config/env';
import { sendSuccess, sendError } from '../helpers/response';
import { logAudit } from '../middleware/audit';

export class AuthController {
  static async register(req: Request, res: Response, next: NextFunction) {
    try {
      const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const displayName = typeof req.body.displayName === 'string' ? req.body.displayName.trim() : '';
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      if (!email || !displayName || !password) return sendError(res, 'Name, email, and password are required', 400);
      const existing = await query<any[]>('SELECT user_id FROM users WHERE email = ? LIMIT 1', [email]);
      if (existing) return sendError(res, 'An account with this email already exists', 409, 'EMAIL_EXISTS');
      const passwordHash = await bcrypt.hash(password, 10);
      const result: any = await query(
        `INSERT INTO users (email, password_hash, display_name, status, invited_by_admin) VALUES (?, ?, ?, 'active', 1)`,
        [email, passwordHash, displayName]
      );
      const userId = result.insertId;
      await ProfileRepository.upsertProfile(userId, { headline: 'Professional Networker', bio: 'Welcome to SansNetwork!' });
      await ProfileRepository.upsertPersona(userId, { persona_name: 'Strategic Networker', communication_style: 'Concise & Strategic' });
      await logAudit(req, 'USER_REGISTERED', 'user', userId);
      return sendSuccess(res, { userId, email, displayName }, 201);
    } catch (err) {
      next(err);
    }
  }

  static async login(req: Request, res: Response, next: NextFunction) {
    try {
      const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      if (!email || !password) return sendError(res, 'Email and password are required', 400);
      const user = await UserRepository.findByEmail(email);
      if (!user || user.status !== 'active' || !user.password_hash || !(await bcrypt.compare(password, user.password_hash))) {
        return sendError(res, 'Invalid email or password', 401, 'INVALID_CREDENTIALS');
      }
      const token = jwt.sign({ userId: user.user_id, email: user.email, displayName: user.display_name }, config.jwtSecret, { expiresIn: '7d' });
      res.cookie('token', token, { httpOnly: true, secure: config.nodeEnv === 'production', sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 });
      await logAudit(req, 'USER_PASSWORD_LOGIN', 'user', user.user_id);
      return sendSuccess(res, {
        token,
        user: { userId: user.user_id, email: user.email, displayName: user.display_name, avatarUrl: user.avatar_url },
        isProfileComplete: await ProfileRepository.isProfileComplete(user.user_id),
      });
    } catch (err) {
      next(err);
    }
  }

  static async demoLogin(req: Request, res: Response, next: NextFunction) {
    try {
      return sendError(res, 'Demo sign-in is disabled. Use email verification.', 403, 'OTP_LOGIN_REQUIRED');
    } catch (err) {
      next(err);
    }
  }

  static async me(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const user = await query<any[]>('SELECT user_id, email, display_name, avatar_url, status, created_at FROM users WHERE user_id = ? LIMIT 1', [userId]);
      const currentUser = user[0];
      if (!currentUser) {
        return sendError(res, 'User not found', 404);
      }
      if (currentUser.status !== 'active') {
        res.clearCookie('token');
        return sendError(res, 'This account is disabled', 403, 'ACCOUNT_DISABLED');
      }

      const profile = await ProfileRepository.getProfileByUserId(userId);
      const persona = await ProfileRepository.getPersonaByUserId(userId);
      const isComplete = await ProfileRepository.isProfileComplete(userId);

      return sendSuccess(res, {
        user: {
          userId: currentUser.user_id,
          email: currentUser.email,
          displayName: currentUser.display_name,
          avatarUrl: currentUser.avatar_url,
          status: currentUser.status,
          createdAt: currentUser.created_at,
        },
        profile,
        persona,
        isProfileComplete: isComplete,
      });
    } catch (err) {
      next(err);
    }
  }

  static async googleAuth(req: Request, res: Response, next: NextFunction) {
    try {
      return sendError(res, 'Use the email verification code to sign in.', 403, 'OTP_LOGIN_REQUIRED');
    } catch (err) {
      next(err);
    }
  }

  static async logout(req: Request, res: Response, next: NextFunction) {
    try {
      res.clearCookie('token');
      await logAudit(req, 'USER_LOGOUT', 'user', req.user?.userId || null);
      return sendSuccess(res, { message: 'Logged out successfully' });
    } catch (err) {
      next(err);
    }
  }
}
