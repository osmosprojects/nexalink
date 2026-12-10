import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/env';
import { sendError } from '../helpers/response';
import { query } from '../config/db';

export interface AuthUser {
  userId: number;
  email: string;
  displayName: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  try {
    let token = req.cookies?.token;

    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return sendError(res, 'Authentication required. Please sign in.', 401, 'UNAUTHORIZED');
    }

    const decoded = jwt.verify(token, config.jwtSecret) as AuthUser;
    const rows = await query<any[]>('SELECT status FROM users WHERE user_id = ? LIMIT 1', [decoded.userId]);
    if (!rows[0] || rows[0].status !== 'active') {
      res.clearCookie('token');
      return sendError(res, 'This account is disabled', 403, 'ACCOUNT_DISABLED');
    }
    req.user = decoded;
    next();
  } catch (error) {
    return sendError(res, 'Invalid or expired session. Please sign in again.', 401, 'INVALID_TOKEN');
  }
}
