# Email (Hostinger SMTP) setup

All application email is sent from one account, `no-reply@sansnetwork.com`, through one service built on Nodemailer.

## SMTP settings

| Setting | Value |
|---|---|
| Host | `smtp.hostinger.com` |
| Port | `465` |
| Encryption | SSL (`SMTP_SECURE=true`) |
| Username | `no-reply@sansnetwork.com` |
| Password | the mailbox password, in `SMTP_PASS` only |
| Sender | `Sans Network <no-reply@sansnetwork.com>` |

## Environment variables

| Variable | Required | Default | Notes |
|---|---|---|---|
| `SMTP_HOST` | yes | none | |
| `SMTP_PORT` | no | `465` | |
| `SMTP_SECURE` | no | `true` on port 465 | `false` uses STARTTLS (port 587) |
| `SMTP_USER` | yes | none | |
| `SMTP_PASS` | yes | none | |
| `MAIL_FROM_NAME` | no | `Sans Network` | |
| `MAIL_FROM_EMAIL` | no | `SMTP_USER` | Must match the mailbox, or Hostinger refuses the message |
| `SMTP_TIMEOUT_MS` | no | `10000` | Connection and greeting timeout |
| `FRONTEND_URL` | yes, in production | `http://localhost:5173` | Base of every link in an email |

The older names `EMAIL_FROM`, `SMTP_FROM` and `SMTP_PASSWORD` still work as fallbacks. The `MAIL_FROM_EMAIL` and `SMTP_PASS` names win.

**Quoting in a `.env` file:** an unquoted `#` starts a comment, so a password beginning with `#` is read as empty. Wrap it in double quotes: `SMTP_PASS="..."`. In hPanel, enter the password without quotes.

The app reads `.env` from the directory it is started in: `backend/.env` when run from `backend/`, or `.env` at the repository root with `npm start` from the root. `.env` files are listed in `.gitignore`. Never put SMTP settings in the frontend or in any `VITE_` variable.

## Installation

Nodemailer is already a backend dependency.

```bash
cd backend
npm install
npm run build
```

## Architecture

| File (under `backend/src/`) | Role |
|---|---|
| `config/env.ts` | Reads the mail variables |
| `config/mailer.ts` | One pooled SMTP transporter, settings check, `verifyMailer()` |
| `services/EmailService.ts` | `sendEmail()` and one helper per email type |
| `templates/emails/` | Shared layout and templates (TypeScript, so `tsc` ships them to `dist/`) |
| `utils/emailLogger.ts` | Writes the `email_logs` table |

At startup the server checks the settings and the SMTP login and logs the result. It sends nothing, and a failure does not stop the app.

## Sending email from a module

```ts
import { sendEmail, EmailService } from '../services/EmailService';

const result = await sendEmail({
  to: 'person@example.com',          // or an array, up to 50
  subject: 'Report ready',
  text: 'Your report is ready.',
  html: '<p>Your report is ready.</p>',
  replyTo: 'support@sansnetwork.com', // optional
});

await EmailService.sendNotification('person@example.com', {
  subject: 'Request approved',
  recipientName: 'Asha',
  message: 'Your request has been approved.',
  actionUrl: 'https://yourdomain.com/requests/12',
  actionText: 'View request',
});
```

- Neither call throws. Check `result.success`; on success there is a `messageId`, otherwise a safe `error` string.
- Recipients in one array share a `To` line and see each other. To keep them private, send one call per person.
- If you pass your own `html`, escape user input with `escapeHtml` from `templates/emails`. Templates escape for you.
- Never build a public endpoint that accepts the recipient and the content from the client.

Helpers: `sendInvitation`, `sendSignInCode`, `sendAccountActivation`, `sendPasswordReset`, `sendNotification`.

## Creating a template

Add a function to `templates/emails/index.ts` that calls `renderEmail`, which returns matching HTML and plain text:

```ts
export function reminderEmail(data: { recipientName: string; message: string; actionUrl: string }): EmailContent {
  return renderEmail({ subject: 'Reminder', actionText: 'Open', ...data });
}
```

`renderEmail` accepts `subject`, `recipientName`, `message`, `code`, `actionUrl`, `actionText`, `expiryInfo` and `footnote`. Send it with `sendEmail({ to, type: 'notification', ...reminderEmail(data) })`.

## Email log

The `email_logs` table is created by the startup migration. It stores recipient, subject, type, status, message ID, a short error and the time. Bodies are not stored.

| Status | Meaning |
|---|---|
| `PENDING` | Handed to the sender, no result yet |
| `SENT` | The SMTP server accepted it. This does **not** prove it reached the inbox |
| `FAILED` | Not accepted; see `error_message` |

Do not put codes or tokens in a subject line, because subjects are logged. If the table is missing, email still sends and the app logs `[Email log unavailable]`. In that case create it with the `CREATE TABLE IF NOT EXISTS email_logs` statement in `database/migrate.ts`. Old rows are not purged automatically.

## Current integration points

| Event | Email | Where |
|---|---|---|
| Admin invites a user | Invitation | `AccessController.inviteUser` |
| Admin resends an invitation | Invitation | `AccessController.resendInvite` |
| Someone requests a sign-in code | Sign-in code | `AccessController.requestOtp` |
| Admin re-enables a disabled or blocked account | Account activation | `AccessController.setUserStatus` |

Not wired, and needing a product decision:

- **Password reset:** the app has no reset flow. `sendPasswordReset` and its template are ready. A flow would need a random single-use token, stored hashed with a short expiry, and a rate-limited request endpoint.
- **First sign-in or welcome:** no email is sent when a new account is created by sign-in code or when an invitation is accepted.
- **In-app notifications** (AI match suggestions): not emailed, to avoid unrequested bulk mail. Adding it needs an opt-out first.
- **Approvals, rejections, reminders, system alerts:** the app has no such events yet. Use `sendNotification` when it does.

## Testing

```bash
cd backend
npm run test:email                          # offline tests, sends nothing
npm run build
npm run email:test -- --verify-only         # real SMTP login, sends nothing
npm run email:test -- you@example.com       # one plain-text and one HTML message
```

Only send tests to a mailbox you control. `TEST_EMAIL_TO` can replace the argument. Nothing is sent during build or deployment.

## Hostinger deployment

1. In hPanel, under **Emails**, make sure the `no-reply@sansnetwork.com` mailbox exists and you can sign in to its webmail.
2. Build locally (`cd backend && npm run build`) and deploy the updated `backend/dist/`.
3. In hPanel, open your Node.js application's **Environment variables** and add:

   ```env
   SMTP_HOST=smtp.hostinger.com
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=no-reply@sansnetwork.com
   SMTP_PASS=YOUR_ACTUAL_MAILBOX_PASSWORD
   MAIL_FROM_NAME=Sans Network
   MAIL_FROM_EMAIL=no-reply@sansnetwork.com
   ```

   Also check `FRONTEND_URL` is your live address. Remove any old `SMTP_*` or `EMAIL_FROM` values.
4. Restart or redeploy the application.
5. In the application logs, look for `📧 SMTP connection verified`.
6. Send one test: `cd backend && node scripts/send-test-email.js you@example.com`. Without terminal access, invite an address you control from the admin page.
7. Check the logs and the `email_logs` table.
8. Confirm the message arrived, including the spam folder.

### SPF, DKIM and DMARC for sansnetwork.com

In hPanel, open **Emails → sansnetwork.com → DNS settings** (or the DNS zone) and use the exact records Hostinger shows. Typically:

| Record | Name | Value |
|---|---|---|
| SPF (TXT) | `@` | `v=spf1 include:_spf.mail.hostinger.com ~all` |
| DKIM (CNAME) | `hostingermail-a._domainkey` and `-b`, `-c` | as shown in hPanel |
| DMARC (TXT) | `_dmarc` | `v=DMARC1; p=none; rua=mailto:an-address-you-read` |

Keep a single SPF record. Check them with:

```bash
dig +short TXT sansnetwork.com
dig +short TXT _dmarc.sansnetwork.com
dig +short CNAME hostingermail-a._domainkey.sansnetwork.com
```

Then open the test message's original headers and confirm `spf=pass`, `dkim=pass` and `dmarc=pass`. Tighten DMARC to `quarantine` once reports look clean.

## Troubleshooting

| Log message | Likely cause and fix |
|---|---|
| `ECONFIG` / "Email is not configured" | A variable is missing. In `.env`, check the password is quoted |
| `EAUTH 535` | Wrong username or password. Use the full address and the mailbox password |
| `ETIMEDOUT`, `ECONNECTION` | Port 465 blocked, or wrong host or port. Try `587` with `SMTP_SECURE=false` |
| `ESOCKET` | SSL setting does not match the port (465 `true`, 587 `false`) |
| `EDNS` | Typo in `SMTP_HOST` |
| `EENVELOPE 550/553` | Sender differs from the mailbox, or the recipient does not exist |
| `450`/`451` | Sending limit or temporary refusal; retry later |
| Accepted but not received | Check spam, SPF, DKIM, DMARC and Hostinger's sending limits |

There is no automatic retry or queue.

## Security

- Credentials stay in server-side environment variables. Error text is replaced with fixed descriptions before it is logged or returned.
- If a password has been shared in chat, a ticket or a document, change it in hPanel and update the variable.
- Recipients, reply-to and subject are validated against header injection; template values are HTML-escaped; links must be `http` or `https`.
- Sign-in codes expire after 10 minutes, are stored hashed, and are limited to 5 attempts, one request a minute and 5 an hour per address.
- Invitation endpoints are admin-only and limited to 30 requests per 15 minutes per network address.
- The invitation link's token grants no access (the person still signs in with a code), and the link does not expire.
