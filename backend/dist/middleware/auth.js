"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authMiddleware = authMiddleware;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../config/env");
const response_1 = require("../helpers/response");
const db_1 = require("../config/db");
async function authMiddleware(req, res, next) {
    try {
        let token = req.cookies?.token;
        if (!token && req.headers.authorization?.startsWith('Bearer ')) {
            token = req.headers.authorization.split(' ')[1];
        }
        if (!token) {
            return (0, response_1.sendError)(res, 'Authentication required. Please sign in.', 401, 'UNAUTHORIZED');
        }
        const decoded = jsonwebtoken_1.default.verify(token, env_1.config.jwtSecret);
        const rows = await (0, db_1.query)('SELECT status FROM users WHERE user_id = ? LIMIT 1', [decoded.userId]);
        if (!rows[0] || rows[0].status !== 'active') {
            res.clearCookie('token');
            return (0, response_1.sendError)(res, 'This account is disabled', 403, 'ACCOUNT_DISABLED');
        }
        req.user = decoded;
        next();
    }
    catch (error) {
        return (0, response_1.sendError)(res, 'Invalid or expired session. Please sign in again.', 401, 'INVALID_TOKEN');
    }
}
