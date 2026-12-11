"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.escapeHtml = exports.renderEmail = void 0;
exports.invitationEmail = invitationEmail;
exports.signInCodeEmail = signInCodeEmail;
exports.accountActivationEmail = accountActivationEmail;
exports.passwordResetEmail = passwordResetEmail;
exports.notificationEmail = notificationEmail;
const layout_1 = require("./layout");
var layout_2 = require("./layout");
Object.defineProperty(exports, "renderEmail", { enumerable: true, get: function () { return layout_2.renderEmail; } });
Object.defineProperty(exports, "escapeHtml", { enumerable: true, get: function () { return layout_2.escapeHtml; } });
function invitationEmail(data) {
    return (0, layout_1.renderEmail)({
        subject: 'Your Sans Network invitation',
        recipientName: data.recipientName,
        message: `${data.inviterName} invited you to Sans Network. Use the button below to sign in with an email code.`,
        actionUrl: data.actionUrl,
        actionText: 'Accept invitation',
        expiryInfo: data.expiryInfo,
        footnote: 'If you were not expecting this invitation, you can ignore this email.',
    });
}
function signInCodeEmail(data) {
    return (0, layout_1.renderEmail)({
        subject: 'Your Sans Network sign-in code',
        message: 'Enter this verification code to sign in:',
        code: data.code,
        expiryInfo: data.expiryInfo,
        footnote: 'If you did not request this code, ignore this email.',
    });
}
function accountActivationEmail(data) {
    return (0, layout_1.renderEmail)({
        subject: 'Your Sans Network account is active',
        recipientName: data.recipientName,
        message: 'Your account has been activated. You can sign in now.',
        actionUrl: data.actionUrl,
        actionText: 'Sign in',
    });
}
function passwordResetEmail(data) {
    return (0, layout_1.renderEmail)({
        subject: 'Reset your Sans Network password',
        recipientName: data.recipientName,
        message: 'We received a request to reset your password. Use the button below to choose a new one.',
        actionUrl: data.actionUrl,
        actionText: 'Reset password',
        expiryInfo: data.expiryInfo,
        footnote: 'If you did not ask for this, ignore this email. Your password will not change.',
    });
}
/** General purpose: system notices, approvals, rejections, reminders and alerts. */
function notificationEmail(data) {
    return (0, layout_1.renderEmail)(data);
}
