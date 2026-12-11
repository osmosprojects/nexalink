"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.config = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
exports.config = {
    port: process.env.PORT || '5000',
    nodeEnv: process.env.NODE_ENV || 'development',
    appUrl: process.env.APP_URL || 'http://localhost:5000',
    frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
    db: {
        host: process.env.DB_HOST || '127.0.0.1',
        port: parseInt(process.env.DB_PORT || '3306', 10),
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'sansnetwork_crm',
        waitForConnections: true,
        connectionLimit: 15,
        queueLimit: 0,
        enableKeepAlive: true,
        keepAliveInitialDelay: 0,
    },
    jwtSecret: process.env.JWT_SECRET || 'sansnetwork_crm_super_secure_jwt_secret_key_2026_antigravity',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    // OAuth client ID from Google Cloud Console. Google sign-in stays hidden until this is set.
    googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
    aiProvider: process.env.AI_PROVIDER || 'built_in',
    aiApiKey: process.env.AI_API_KEY || '',
    // Local development and production both default to the existing Sanjeev admin account.
    adminEmail: (process.env.ADMIN_EMAIL || 'sanjeev.sarma@sansnetwork.com').toLowerCase().trim(),
    emailFrom: process.env.EMAIL_FROM || process.env.SMTP_FROM || '',
    smtpHost: process.env.SMTP_HOST || '',
    smtpPort: parseInt(process.env.SMTP_PORT || '587', 10),
    smtpUser: process.env.SMTP_USER || '',
    smtpPassword: process.env.SMTP_PASSWORD || process.env.SMTP_PASS || '',
};
