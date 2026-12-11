"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.missingMailSettings = missingMailSettings;
exports.getTransporter = getTransporter;
exports.verifyMailer = verifyMailer;
exports.closeMailer = closeMailer;
const nodemailer_1 = __importDefault(require("nodemailer"));
const env_1 = require("./env");
let transporter = null;
/** Names of the required mail settings that are missing. Values are never returned. */
function missingMailSettings() {
    const required = {
        SMTP_HOST: env_1.config.mail.host,
        SMTP_USER: env_1.config.mail.user,
        SMTP_PASS: env_1.config.mail.password,
        MAIL_FROM_EMAIL: env_1.config.mail.fromEmail,
    };
    return Object.keys(required).filter((name) => !required[name]);
}
/** The one SMTP transporter for the whole application, created on first use. */
function getTransporter() {
    if (transporter)
        return transporter;
    const missing = missingMailSettings();
    if (missing.length) {
        throw Object.assign(new Error(`Email is not configured. Set: ${missing.join(', ')}`), { code: 'ECONFIG' });
    }
    const { host, port, secure, user, password } = env_1.config.mail;
    const isLocal = host === 'localhost' || host === '127.0.0.1';
    transporter = nodemailer_1.default.createTransport({
        pool: true,
        maxConnections: 3,
        host,
        port,
        secure, // true = SSL from the first byte (port 465)
        requireTLS: !secure && !isLocal, // never send the password unencrypted
        auth: { user, pass: password },
        connectionTimeout: env_1.config.mail.timeoutMs,
        greetingTimeout: env_1.config.mail.timeoutMs,
        socketTimeout: env_1.config.mail.timeoutMs * 2,
    });
    return transporter;
}
/** Connects and authenticates without sending anything. */
async function verifyMailer() {
    await getTransporter().verify();
}
function closeMailer() {
    transporter?.close();
    transporter = null;
}
