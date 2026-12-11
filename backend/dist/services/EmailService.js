"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmailService = void 0;
const env_1 = require("../config/env");
/** Sends email through a configured SMTP relay; fails closed when delivery is not configured. */
class EmailService {
    static async send(to, subject, text, html) {
        if (!env_1.config.smtpHost || !env_1.config.emailFrom) {
            throw new Error('Email delivery is not configured. Set SMTP_HOST and EMAIL_FROM before sending invitations or OTPs.');
        }
        const nodemailer = await Promise.resolve().then(() => __importStar(require('nodemailer')));
        const transport = nodemailer.createTransport({
            host: env_1.config.smtpHost,
            port: env_1.config.smtpPort,
            secure: env_1.config.smtpPort === 465,
            ...(env_1.config.smtpUser ? { auth: { user: env_1.config.smtpUser, pass: env_1.config.smtpPassword } } : {}),
        });
        await transport.sendMail({
            from: env_1.config.emailFrom,
            to,
            subject,
            text,
            html,
            headers: { 'X-Mailer': 'SansNetwork' },
        });
    }
}
exports.EmailService = EmailService;
