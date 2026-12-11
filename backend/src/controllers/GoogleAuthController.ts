import { Request, Response, NextFunction } from 'express';
import { OAuth2Client, TokenPayload } from 'google-auth-library';
import { query } from '../config/db';
import { config } from '../config/env';
import { sendError } from '../helpers/response';
import { completeSignIn, findOrCreateUser, findUserByGoogleId } from '../services/signIn';

const client = new OAuth2Client();

export class GoogleAuthController {
  static async signIn(req: Request, res: Response, next: NextFunction) {
    try {
      if (!config.googleClientId) return sendError(res, 'Google sign-in is not set up yet', 503, 'GOOGLE_NOT_CONFIGURED');
      const credential = typeof req.body.credential === 'string' ? req.body.credential : '';

      let payload: TokenPayload | undefined;
      try {
        // Checks Google's signature, the expiry, the issuer and that the token was issued to this app.
        const ticket = await client.verifyIdToken({ idToken: credential, audience: config.googleClientId });
        payload = ticket.getPayload();
      } catch (error) {
        console.warn('[Google sign-in rejected]', (error as Error).message);
      }
      if (!payload?.sub || !payload.email || !payload.email_verified) {
        return sendError(res, 'Google could not confirm your account. Please try again.', 401, 'GOOGLE_INVALID');
      }

      let user = await findUserByGoogleId(payload.sub);
      let isNewUser = false;
      if (!user) {
        const email = payload.email.trim().toLowerCase();
        // Google only vouches for current ownership of Gmail and Workspace addresses.
        // https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
        if (!email.endsWith('@gmail.com') && !payload.hd) {
          return sendError(res, 'For this address, please use “Sign in with OTP” instead.', 403, 'GOOGLE_USE_EMAIL');
        }
        ({ user, isNewUser } = await findOrCreateUser(email, payload.name || email.split('@')[0], payload.picture || null));
        if (user.status === 'active') {
          await query(
            `INSERT IGNORE INTO oauth_accounts (user_id, provider, provider_user_id, provider_email) VALUES (?, 'google', ?, ?)`,
            [user.user_id, payload.sub, email]
          );
        }
      }
      if (user.status !== 'active') return sendError(res, 'This account has been disabled', 403, 'ACCOUNT_DISABLED');
      return completeSignIn(req, res, user, 'USER_GOOGLE_LOGIN', isNewUser);
    } catch (error) { next(error); }
  }
}
