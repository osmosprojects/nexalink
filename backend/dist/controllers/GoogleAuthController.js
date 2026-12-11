"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GoogleAuthController = void 0;
const google_auth_library_1 = require("google-auth-library");
const db_1 = require("../config/db");
const env_1 = require("../config/env");
const response_1 = require("../helpers/response");
const signIn_1 = require("../services/signIn");
const client = new google_auth_library_1.OAuth2Client();
class GoogleAuthController {
    static async signIn(req, res, next) {
        try {
            if (!env_1.config.googleClientId)
                return (0, response_1.sendError)(res, 'Google sign-in is not set up yet', 503, 'GOOGLE_NOT_CONFIGURED');
            const credential = typeof req.body.credential === 'string' ? req.body.credential : '';
            let payload;
            try {
                // Checks Google's signature, the expiry, the issuer and that the token was issued to this app.
                const ticket = await client.verifyIdToken({ idToken: credential, audience: env_1.config.googleClientId });
                payload = ticket.getPayload();
            }
            catch (error) {
                console.warn('[Google sign-in rejected]', error.message);
            }
            if (!payload?.sub || !payload.email || !payload.email_verified) {
                return (0, response_1.sendError)(res, 'Google could not confirm your account. Please try again.', 401, 'GOOGLE_INVALID');
            }
            let user = await (0, signIn_1.findUserByGoogleId)(payload.sub);
            let isNewUser = false;
            if (!user) {
                const email = payload.email.trim().toLowerCase();
                // Google only vouches for current ownership of Gmail and Workspace addresses.
                // https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
                if (!email.endsWith('@gmail.com') && !payload.hd) {
                    return (0, response_1.sendError)(res, 'For this address, please use “Sign in with OTP” instead.', 403, 'GOOGLE_USE_EMAIL');
                }
                ({ user, isNewUser } = await (0, signIn_1.findOrCreateUser)(email, payload.name || email.split('@')[0], payload.picture || null));
                if (user.status === 'active') {
                    await (0, db_1.query)(`INSERT IGNORE INTO oauth_accounts (user_id, provider, provider_user_id, provider_email) VALUES (?, 'google', ?, ?)`, [user.user_id, payload.sub, email]);
                }
            }
            if (user.status !== 'active')
                return (0, response_1.sendError)(res, 'This account has been disabled', 403, 'ACCOUNT_DISABLED');
            return (0, signIn_1.completeSignIn)(req, res, user, 'USER_GOOGLE_LOGIN', isNewUser);
        }
        catch (error) {
            next(error);
        }
    }
}
exports.GoogleAuthController = GoogleAuthController;
