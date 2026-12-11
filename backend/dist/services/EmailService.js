"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmailService = void 0;
exports.isValidEmail = isValidEmail;
exports.sendEmail = sendEmail;
const env_1 = require("../config/env");
const mailer_1 = require("../config/mailer");
const emails_1 = require("../templates/emails");
const emailLogger_1 = require("../utils/emailLogger");
const MAX_RECIPIENTS = 50;
// One plain address: no spaces, line breaks, commas or angle brackets that could add recipients or headers.
const ADDRESS = /^[^\s@,;:<>()[\]"\\]+@[^\s@,;:<>()[\]"\\]+\.[^\s@,;:<>()[\]"\\]+$/;
function isValidEmail(value) {
    return typeof value === 'string' && value.length <= 254 && ADDRESS.test(value);
}
function validate(input, recipients) {
    if (!recipients.length || recipients.length > MAX_RECIPIENTS)
        return `Provide between 1 and ${MAX_RECIPIENTS} recipients`;
    if (!recipients.every(isValidEmail))
        return 'Invalid recipient address';
    if (input.replyTo !== undefined && !isValidEmail(input.replyTo))
        return 'Invalid reply-to address';
    if (!input.subject?.trim() || /[\r\n]/.test(input.subject))
        return 'Invalid subject';
    if (!input.html && !input.text)
        return 'Email has no content';
    return null;
}
/** A fixed description per failure, so server replies and credentials never reach logs or callers. */
function describeError(error) {
    const reasons = {
        ECONFIG: error?.message,
        EAUTH: 'SMTP authentication failed',
        ECONNECTION: 'Could not connect to the SMTP server',
        ETIMEDOUT: 'SMTP connection timed out',
        ESOCKET: 'SMTP network or TLS error',
        EDNS: 'SMTP host could not be resolved',
        EENVELOPE: 'SMTP server refused the sender or recipient',
        EMESSAGE: 'SMTP server refused the message',
    };
    const code = typeof error?.code === 'string' ? error.code : 'UNKNOWN';
    const status = error?.responseCode ? ` ${error.responseCode}` : '';
    return `${code}${status}: ${reasons[code] || 'Email could not be sent'}`;
}
/**
 * The single way to send email. Never throws: check `success` on the result.
 * success means the SMTP server accepted the message, not that it was delivered.
 * Server-side use only. Do not expose it as an endpoint that takes a recipient and content from the client.
 */
async function sendEmail(input) {
    const recipients = (Array.isArray(input.to) ? input.to : [input.to]).map((to) => (typeof to === 'string' ? to.trim() : ''));
    const invalid = validate(input, recipients);
    if (invalid) {
        console.warn('[Email rejected]', input.type || 'generic', invalid);
        return { success: false, error: invalid };
    }
    const logIds = await (0, emailLogger_1.logEmailPending)(recipients, input.subject, input.type || 'generic');
    try {
        const info = await (0, mailer_1.getTransporter)().sendMail({
            from: { name: env_1.config.mail.fromName, address: env_1.config.mail.fromEmail },
            to: recipients,
            replyTo: input.replyTo,
            subject: input.subject,
            html: input.html,
            text: input.text,
            headers: { 'X-Mailer': 'SansNetwork' },
        });
        // With several recipients the server may accept some and refuse others.
        const rejected = info.rejected || [];
        await (0, emailLogger_1.logEmailResult)(logIds, 'SENT', info.messageId, rejected.length ? `${rejected.length} recipient(s) refused` : null);
        return { success: true, messageId: info.messageId };
    }
    catch (error) {
        const reason = describeError(error);
        console.error('[Email failed]', input.type || 'generic', reason);
        await (0, emailLogger_1.logEmailResult)(logIds, 'FAILED', null, reason);
        return { success: false, error: reason };
    }
}
/** Renders a template and sends it. Never throws. */
async function deliver(to, type, build) {
    let content;
    try {
        content = build();
    }
    catch {
        console.error('[Email failed]', type, 'Template could not be rendered');
        return { success: false, error: 'Template could not be rendered' };
    }
    return sendEmail({ to, type, ...content });
}
exports.EmailService = {
    send: sendEmail,
    sendInvitation: (to, data) => deliver(to, 'invitation', () => (0, emails_1.invitationEmail)(data)),
    sendSignInCode: (to, data) => deliver(to, 'sign_in_code', () => (0, emails_1.signInCodeEmail)(data)),
    sendAccountActivation: (to, data) => deliver(to, 'account_activation', () => (0, emails_1.accountActivationEmail)(data)),
    sendPasswordReset: (to, data) => deliver(to, 'password_reset', () => (0, emails_1.passwordResetEmail)(data)),
    sendNotification: (to, data) => deliver(to, 'notification', () => (0, emails_1.notificationEmail)(data)),
};
