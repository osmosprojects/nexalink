import jwt from 'jsonwebtoken';
import { Request, Response } from 'express';
import { query } from '../config/db';
import { config } from '../config/env';
import { sendSuccess } from '../helpers/response';
import { ProfileRepository } from '../repositories/ProfileRepository';
import { logAudit } from '../middleware/audit';

export interface SignInUser {
  user_id: number;
  email: string;
  display_name: string;
  avatar_url: string | null;
  status: 'active' | 'inactive' | 'blocked';
}

const USER_COLUMNS = 'u.user_id, u.email, u.display_name, u.avatar_url, u.status';

export async function findUserByEmail(email: string): Promise<SignInUser | undefined> {
  const rows = await query<SignInUser[]>(`SELECT ${USER_COLUMNS} FROM users u WHERE u.email = ? LIMIT 1`, [email]);
  return rows[0];
}

export async function findUserByGoogleId(googleId: string): Promise<SignInUser | undefined> {
  const rows = await query<SignInUser[]>(
    `SELECT ${USER_COLUMNS} FROM oauth_accounts o JOIN users u ON u.user_id = o.user_id
     WHERE o.provider = 'google' AND o.provider_user_id = ? LIMIT 1`, [googleId]
  );
  return rows[0];
}

/** Call only after the person has proved they own the email address. */
export async function findOrCreateUser(email: string, displayName: string, avatarUrl: string | null = null) {
  const existing = await findUserByEmail(email);
  if (existing) return { user: existing, isNewUser: false };
  // INSERT IGNORE: two sign-ins finishing together must not fail on the unique email.
  const result: any = await query(
    `INSERT IGNORE INTO users (email, password_hash, display_name, avatar_url, status) VALUES (?, NULL, ?, ?, 'active')`,
    [email, displayName.slice(0, 150), avatarUrl]
  );
  return { user: (await findUserByEmail(email))!, isNewUser: Boolean(result.affectedRows) };
}

export async function completeSignIn(req: Request, res: Response, user: SignInUser, action: string, isNewUser: boolean) {
  // Signing in is what accepts a pending invitation.
  await query('UPDATE users SET invite_token_hash = NULL, invite_expires_at = NULL WHERE user_id = ?', [user.user_id]);
  const token = jwt.sign({ userId: user.user_id, email: user.email, displayName: user.display_name }, config.jwtSecret, { expiresIn: '7d' });
  res.cookie('token', token, {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  await logAudit(req, action, 'user', user.user_id);
  return sendSuccess(res, {
    token,
    user: { userId: user.user_id, email: user.email, displayName: user.display_name, avatarUrl: user.avatar_url },
    isProfileComplete: await ProfileRepository.isProfileComplete(user.user_id),
    isNewUser,
  });
}
