"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.findUserByEmail = findUserByEmail;
exports.findUserByGoogleId = findUserByGoogleId;
exports.findOrCreateUser = findOrCreateUser;
exports.completeSignIn = completeSignIn;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const db_1 = require("../config/db");
const env_1 = require("../config/env");
const response_1 = require("../helpers/response");
const ProfileRepository_1 = require("../repositories/ProfileRepository");
const audit_1 = require("../middleware/audit");
const USER_COLUMNS = 'u.user_id, u.email, u.display_name, u.avatar_url, u.status';
async function findUserByEmail(email) {
    const rows = await (0, db_1.query)(`SELECT ${USER_COLUMNS} FROM users u WHERE u.email = ? LIMIT 1`, [email]);
    return rows[0];
}
async function findUserByGoogleId(googleId) {
    const rows = await (0, db_1.query)(`SELECT ${USER_COLUMNS} FROM oauth_accounts o JOIN users u ON u.user_id = o.user_id
     WHERE o.provider = 'google' AND o.provider_user_id = ? LIMIT 1`, [googleId]);
    return rows[0];
}
/** Call only after the person has proved they own the email address. */
async function findOrCreateUser(email, displayName, avatarUrl = null) {
    const existing = await findUserByEmail(email);
    if (existing)
        return { user: existing, isNewUser: false };
    // INSERT IGNORE: two sign-ins finishing together must not fail on the unique email.
    const result = await (0, db_1.query)(`INSERT IGNORE INTO users (email, password_hash, display_name, avatar_url, status) VALUES (?, NULL, ?, ?, 'active')`, [email, displayName.slice(0, 150), avatarUrl]);
    return { user: (await findUserByEmail(email)), isNewUser: Boolean(result.affectedRows) };
}
async function completeSignIn(req, res, user, action, isNewUser) {
    // Signing in is what accepts a pending invitation.
    await (0, db_1.query)('UPDATE users SET invite_token_hash = NULL, invite_expires_at = NULL WHERE user_id = ?', [user.user_id]);
    const token = jsonwebtoken_1.default.sign({ userId: user.user_id, email: user.email, displayName: user.display_name }, env_1.config.jwtSecret, { expiresIn: '7d' });
    res.cookie('token', token, {
        httpOnly: true,
        secure: env_1.config.nodeEnv === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    await (0, audit_1.logAudit)(req, action, 'user', user.user_id);
    return (0, response_1.sendSuccess)(res, {
        token,
        user: { userId: user.user_id, email: user.email, displayName: user.display_name, avatarUrl: user.avatar_url },
        isProfileComplete: await ProfileRepository_1.ProfileRepository.isProfileComplete(user.user_id),
        isNewUser,
    });
}
