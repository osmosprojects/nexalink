export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

export interface LayoutOptions {
  subject: string;
  recipientName?: string;
  message: string;
  /** Large one-time code shown on its own line. */
  code?: string;
  actionUrl?: string;
  actionText?: string;
  expiryInfo?: string;
  footnote?: string;
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
}

/** Only web links may become buttons, so a stored value can never produce a javascript: link. */
function webUrl(url: string): string {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('Action URL must be http or https');
  return parsed.toString();
}

/** The shared Sans Network design. Every value is escaped here, so callers pass plain text. */
export function renderEmail(options: LayoutOptions): EmailContent {
  const { subject, recipientName, message, code, expiryInfo, footnote } = options;
  const actionUrl = options.actionUrl ? webUrl(options.actionUrl) : undefined;
  const actionText = options.actionText || 'Open Sans Network';
  const greeting = recipientName ? `Hello ${recipientName},` : 'Hello,';
  const year = new Date().getFullYear();

  const paragraph = (value: string, style = 'color:#334155;font-size:15px') =>
    `<p style="margin:0 0 16px;line-height:1.6;${style}">${escapeHtml(value).replace(/\r?\n/g, '<br>')}</p>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#1d4ed8;padding:20px 28px;color:#ffffff;font-size:20px;font-weight:bold">Sans Network</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 20px;font-size:21px;color:#0f172a">${escapeHtml(subject)}</h1>
${paragraph(greeting)}
${paragraph(message)}
${code ? `<p style="margin:0 0 20px;font-size:30px;font-weight:bold;letter-spacing:6px;color:#0f172a">${escapeHtml(code)}</p>` : ''}
${actionUrl ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td style="background:#1d4ed8;border-radius:8px"><a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:13px 26px;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none">${escapeHtml(actionText)}</a></td></tr></table>
<p style="margin:0 0 16px;font-size:12px;line-height:1.5;color:#64748b;word-break:break-all">If the button does not work, open this link:<br>${escapeHtml(actionUrl)}</p>` : ''}
${expiryInfo ? paragraph(expiryInfo, 'color:#64748b;font-size:13px') : ''}
${footnote ? paragraph(footnote, 'color:#64748b;font-size:13px') : ''}
</td></tr>
<tr><td style="padding:18px 28px;border-top:1px solid #e2e8f0;color:#94a3b8;font-size:12px">&copy; ${year} Sans Network. This is an automated message.</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    greeting,
    message,
    code,
    actionUrl && `${actionText}: ${actionUrl}`,
    expiryInfo,
    footnote,
    `-- \nSans Network`,
  ]
    .filter(Boolean)
    .join('\n\n');

  return { subject, html, text };
}
