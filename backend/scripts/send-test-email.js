// Checks the SMTP settings and, if you name a recipient, sends one plain-text and one HTML test message.
// Run from the backend folder after `npm run build`:
//   node scripts/send-test-email.js --verify-only
//   node scripts/send-test-email.js you@example.com      (or set TEST_EMAIL_TO)
// Use a mailbox you control, never an application user.
const { config } = require('../dist/config/env');
const { missingMailSettings, verifyMailer, closeMailer } = require('../dist/config/mailer');
const { EmailService, sendEmail } = require('../dist/services/EmailService');
const { pool } = require('../dist/config/db');

async function main() {
  const arg = process.argv[2];
  const verifyOnly = arg === '--verify-only';
  const to = verifyOnly ? '' : arg || process.env.TEST_EMAIL_TO || '';
  if (!verifyOnly && !to) throw new Error('Usage: node scripts/send-test-email.js <your-test-address> | --verify-only');

  const missing = missingMailSettings();
  if (missing.length) throw new Error(`Missing settings: ${missing.join(', ')}`);
  const { host, port, secure, user } = config.mail;
  console.log(`Checking ${user} at ${host}:${port} (SSL ${secure ? 'on' : 'off'})...`);
  await verifyMailer();
  console.log('Connection and authentication OK.');
  if (verifyOnly) return;

  const results = {
    'Plain text': await sendEmail({ to, subject: 'Sans Network plain-text test', text: 'This is a plain-text test message.' }),
    HTML: await EmailService.sendNotification(to, {
      subject: 'Sans Network HTML test',
      message: 'This is an HTML test message with a button and a plain-text alternative.',
      actionUrl: config.frontendUrl,
    }),
  };
  for (const [name, result] of Object.entries(results)) {
    console.log(result.success ? `${name}: accepted by the server (${result.messageId})` : `${name}: FAILED - ${result.error}`);
    if (!result.success) process.exitCode = 1;
  }
  console.log('Accepted is not the same as delivered: check the inbox and spam folder.');
}

main()
  .catch((error) => {
    console.error(`FAILED: ${error.code ? `${error.code} ${error.responseCode || ''}` : error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    closeMailer();
    await pool.end().catch(() => {});
  });
