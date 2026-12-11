"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logEmailPending = logEmailPending;
exports.logEmailResult = logEmailResult;
const db_1 = require("../config/db");
/*
 * One row per recipient per attempt. Bodies are never stored, so codes and tokens cannot end up here.
 * SENT means the SMTP server accepted the message, not that it reached the inbox.
 * A logging failure must never stop an email, so database errors are reported and swallowed.
 */
async function logEmailPending(recipients, subject, type) {
    const ids = [];
    try {
        for (const recipient of recipients) {
            const result = await (0, db_1.query)(`INSERT INTO email_logs (recipient, subject, email_type, status) VALUES (?, ?, ?, 'PENDING')`, [recipient.slice(0, 255), subject.slice(0, 255), type]);
            ids.push(result.insertId);
        }
    }
    catch (error) {
        console.warn('[Email log unavailable]', error?.code || 'unknown error');
    }
    return ids;
}
async function logEmailResult(ids, status, messageId, errorMessage) {
    try {
        for (const id of ids) {
            await (0, db_1.query)('UPDATE email_logs SET status = ?, message_id = ?, error_message = ? WHERE email_log_id = ?', [
                status,
                messageId?.slice(0, 255) ?? null,
                errorMessage?.slice(0, 500) ?? null,
                id,
            ]);
        }
    }
    catch (error) {
        console.warn('[Email log unavailable]', error?.code || 'unknown error');
    }
}
