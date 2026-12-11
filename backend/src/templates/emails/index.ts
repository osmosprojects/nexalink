import { EmailContent, LayoutOptions, renderEmail } from './layout';

export { renderEmail, escapeHtml } from './layout';
export type { EmailContent, LayoutOptions } from './layout';

export function invitationEmail(data: { recipientName: string; inviterName: string; actionUrl: string; expiryInfo?: string }): EmailContent {
  return renderEmail({
    subject: 'Your Sans Network invitation',
    recipientName: data.recipientName,
    message: `${data.inviterName} invited you to Sans Network. Use the button below to sign in with an email code.`,
    actionUrl: data.actionUrl,
    actionText: 'Accept invitation',
    expiryInfo: data.expiryInfo,
    footnote: 'If you were not expecting this invitation, you can ignore this email.',
  });
}

export function signInCodeEmail(data: { code: string; expiryInfo: string }): EmailContent {
  return renderEmail({
    subject: 'Your Sans Network sign-in code',
    message: 'Enter this verification code to sign in:',
    code: data.code,
    expiryInfo: data.expiryInfo,
    footnote: 'If you did not request this code, ignore this email.',
  });
}

export function accountActivationEmail(data: { recipientName: string; actionUrl: string }): EmailContent {
  return renderEmail({
    subject: 'Your Sans Network account is active',
    recipientName: data.recipientName,
    message: 'Your account has been activated. You can sign in now.',
    actionUrl: data.actionUrl,
    actionText: 'Sign in',
  });
}

export function passwordResetEmail(data: { recipientName: string; actionUrl: string; expiryInfo: string }): EmailContent {
  return renderEmail({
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
export function notificationEmail(data: LayoutOptions): EmailContent {
  return renderEmail(data);
}
