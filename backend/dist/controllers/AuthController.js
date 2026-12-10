"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthController = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const UserRepository_1 = require("../repositories/UserRepository");
const ProfileRepository_1 = require("../repositories/ProfileRepository");
const db_1 = require("../config/db");
const env_1 = require("../config/env");
const response_1 = require("../helpers/response");
const audit_1 = require("../middleware/audit");
class AuthController {
    static async register(req, res, next) {
        try {
            const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
            const displayName = typeof req.body.displayName === 'string' ? req.body.displayName.trim() : '';
            const password = typeof req.body.password === 'string' ? req.body.password : '';
            if (!email || !displayName || !password)
                return (0, response_1.sendError)(res, 'Name, email, and password are required', 400);
            const existing = await (0, db_1.query)('SELECT user_id FROM users WHERE email = ? LIMIT 1', [email]);
            if (existing)
                return (0, response_1.sendError)(res, 'An account with this email already exists', 409, 'EMAIL_EXISTS');
            const passwordHash = await bcryptjs_1.default.hash(password, 10);
            const result = await (0, db_1.query)(`INSERT INTO users (email, password_hash, display_name, status, invited_by_admin) VALUES (?, ?, ?, 'active', 1)`, [email, passwordHash, displayName]);
            const userId = result.insertId;
            await ProfileRepository_1.ProfileRepository.upsertProfile(userId, { headline: 'Professional Networker', bio: 'Welcome to NexaLink!' });
            await ProfileRepository_1.ProfileRepository.upsertPersona(userId, { persona_name: 'Strategic Networker', communication_style: 'Concise & Strategic' });
            await (0, audit_1.logAudit)(req, 'USER_REGISTERED', 'user', userId);
            return (0, response_1.sendSuccess)(res, { userId, email, displayName }, 201);
        }
        catch (err) {
            next(err);
        }
    }
    static async login(req, res, next) {
        try {
            const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
            const password = typeof req.body.password === 'string' ? req.body.password : '';
            if (!email || !password)
                return (0, response_1.sendError)(res, 'Email and password are required', 400);
            const user = await UserRepository_1.UserRepository.findByEmail(email);
            if (!user || user.status !== 'active' || !user.password_hash || !(await bcryptjs_1.default.compare(password, user.password_hash))) {
                return (0, response_1.sendError)(res, 'Invalid email or password', 401, 'INVALID_CREDENTIALS');
            }
            const token = jsonwebtoken_1.default.sign({ userId: user.user_id, email: user.email, displayName: user.display_name }, env_1.config.jwtSecret, { expiresIn: '7d' });
            res.cookie('token', token, { httpOnly: true, secure: env_1.config.nodeEnv === 'production', sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 });
            await (0, audit_1.logAudit)(req, 'USER_PASSWORD_LOGIN', 'user', user.user_id);
            return (0, response_1.sendSuccess)(res, {
                token,
                user: { userId: user.user_id, email: user.email, displayName: user.display_name, avatarUrl: user.avatar_url },
                isProfileComplete: await ProfileRepository_1.ProfileRepository.isProfileComplete(user.user_id),
            });
        }
        catch (err) {
            next(err);
        }
    }
    static async demoLogin(req, res, next) {
        try {
            return (0, response_1.sendError)(res, 'Demo sign-in is disabled. Use email verification.', 403, 'OTP_LOGIN_REQUIRED');
        }
        catch (err) {
            next(err);
        }
    }
    static async me(req, res, next) {
        try {
            const userId = req.user.userId;
            const user = await (0, db_1.query)('SELECT user_id, email, display_name, avatar_url, status, created_at FROM users WHERE user_id = ? LIMIT 1', [userId]);
            const currentUser = user[0];
            if (!currentUser) {
                return (0, response_1.sendError)(res, 'User not found', 404);
            }
            if (currentUser.status !== 'active') {
                res.clearCookie('token');
                return (0, response_1.sendError)(res, 'This account is disabled', 403, 'ACCOUNT_DISABLED');
            }
            const profile = await ProfileRepository_1.ProfileRepository.getProfileByUserId(userId);
            const persona = await ProfileRepository_1.ProfileRepository.getPersonaByUserId(userId);
            const isComplete = await ProfileRepository_1.ProfileRepository.isProfileComplete(userId);
            return (0, response_1.sendSuccess)(res, {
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
        }
        catch (err) {
            next(err);
        }
    }
    static async googleAuth(req, res, next) {
        try {
            return (0, response_1.sendError)(res, 'Use the email verification code to sign in.', 403, 'OTP_LOGIN_REQUIRED');
        }
        catch (err) {
            next(err);
        }
    }
    static async logout(req, res, next) {
        try {
            res.clearCookie('token');
            await (0, audit_1.logAudit)(req, 'USER_LOGOUT', 'user', req.user?.userId || null);
            return (0, response_1.sendSuccess)(res, { message: 'Logged out successfully' });
        }
        catch (err) {
            next(err);
        }
    }
}
exports.AuthController = AuthController;
