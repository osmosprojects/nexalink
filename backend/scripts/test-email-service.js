// Offline tests for the email service: a fake SMTP server on this machine, no real mail, no database.
// Run from the backend folder:  npm run test:email
const assert = require('assert/strict');
const net = require('net');
const path = require('path');

const received = [];
let silent = false; // when true the server never answers, to force a timeout

const server = net.createServer((socket) => {
  socket.on('error', () => {});
  if (silent) return;
  let buffer = '';
  let message = null;
  const reply = (line) => socket.write(`${line}\r\n`);
  reply('220 fake ESMTP');
  socket.on('data', (chunk) => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\r\n')) >= 0) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      if (message !== null) {
        if (line === '.') { received.push(message); message = null; reply('250 queued'); }
        else message += `${line}\n`;
      } else if (/^EHLO/i.test(line)) reply('250-fake\r\n250 AUTH PLAIN');
      else if (/^AUTH PLAIN /i.test(line)) {
        const [, , pass] = Buffer.from(line.slice(11), 'base64').toString().split('\0');
        reply(pass === 'right-password' ? '235 ok' : '535 bad credentials');
      } else if (/^RCPT TO:<refused@/i.test(line)) reply('550 no such mailbox');
      else if (/^DATA/i.test(line)) { message = ''; reply('354 go'); }
      else if (/^QUIT/i.test(line)) { reply('221 bye'); socket.end(); }
      else reply('250 ok');
    }
  });
});

async function main() {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  // Set before the app config loads, so a local .env cannot point these tests at a real server.
  Object.assign(process.env, {
    SMTP_HOST: '127.0.0.1', SMTP_PORT: String(server.address().port), SMTP_SECURE: 'false',
    SMTP_USER: 'no-reply@example.test', SMTP_PASS: 'right-password', SMTP_TIMEOUT_MS: '500',
    MAIL_FROM_NAME: 'Sans Network', MAIL_FROM_EMAIL: 'no-reply@example.test',
  });

  // Replace the database with an in-memory email log.
  const rows = [];
  const dbPath = require.resolve(path.join(__dirname, '../dist/config/db'));
  require.cache[dbPath] = {
    id: dbPath, filename: dbPath, loaded: true,
    exports: {
      query: async (sql, params) => {
        if (sql.startsWith('INSERT')) {
          rows.push({ recipient: params[0], subject: params[1], type: params[2], status: 'PENDING' });
          return { insertId: rows.length };
        }
        const [status, messageId, error, id] = params;
        Object.assign(rows[id - 1], { status, messageId, error });
        return {};
      },
    },
  };

  const { config } = require('../dist/config/env');
  const { verifyMailer, closeMailer, getTransporter } = require('../dist/config/mailer');
  const { sendEmail, EmailService } = require('../dist/services/EmailService');
  const to = 'person@example.test';
  const test = async (name, run) => { await run(); console.log(`✓ ${name}`); };

  await test('connection and authentication verify', () => verifyMailer());
  await test('one transporter is reused', async () => assert.equal(getTransporter(), getTransporter()));

  await test('plain-text email is sent and logged', async () => {
    const result = await sendEmail({ to, subject: 'Plain', text: 'Hello there' });
    assert.ok(result.success && result.messageId);
    assert.match(received.at(-1), /From: Sans Network <no-reply@example\.test>/);
    assert.equal(rows.at(-1).status, 'SENT');
    assert.equal(rows.at(-1).messageId, result.messageId);
  });

  await test('HTML template sends with a plain-text alternative and escapes input', async () => {
    const result = await EmailService.sendInvitation(to, {
      recipientName: '<script>x</script>', inviterName: 'Admin', actionUrl: 'https://example.test/login?invite=secret-token',
    });
    assert.ok(result.success);
    assert.match(received.at(-1), /multipart\/alternative/);
    assert.ok(!received.at(-1).split('Content-Type: text/html')[1].includes('<script>'));
    assert.ok(!JSON.stringify(rows.at(-1)).includes('secret-token'));
  });

  await test('sign-in code never reaches the log', async () => {
    await EmailService.sendSignInCode(to, { code: '493817', expiryInfo: 'Expires in 10 minutes.' });
    assert.ok(!JSON.stringify(rows).includes('493817'));
  });

  await test('non-web action links are refused', async () => {
    const result = await EmailService.sendNotification(to, { subject: 'x', message: 'x', actionUrl: 'javascript:alert(1)' });
    assert.equal(result.success, false);
  });

  await test('invalid recipients and header injection are rejected before sending', async () => {
    const before = received.length;
    for (const input of [
      { to: 'not-an-address' },
      { to: 'a@example.test, b@example.test' },
      { to: 'a@example.test\r\nBcc: b@example.test' },
      { to: [] },
      { to, subject: 'Hi\r\nBcc: b@example.test' },
      { to, replyTo: 'bad\naddress@example.test' },
    ]) {
      const result = await sendEmail({ subject: 'x', text: 'x', ...input });
      assert.equal(result.success, false, JSON.stringify(input));
    }
    assert.equal(received.length, before);
  });

  await test('recipient refused by the server is logged as FAILED', async () => {
    const result = await sendEmail({ to: 'refused@example.test', subject: 'x', text: 'x' });
    assert.equal(result.success, false);
    assert.equal(rows.at(-1).status, 'FAILED');
  });

  await test('wrong password fails safely', async () => {
    closeMailer();
    config.mail.password = 'wrong-password';
    await assert.rejects(verifyMailer(), { code: 'EAUTH' });
    const result = await sendEmail({ to, subject: 'x', text: 'x' });
    assert.equal(result.success, false);
    assert.match(result.error, /EAUTH/);
    assert.ok(!JSON.stringify([result, rows]).includes('wrong-password'));
    assert.equal(rows.at(-1).status, 'FAILED');
  });

  await test('unresponsive server times out', async () => {
    closeMailer();
    config.mail.password = 'right-password';
    silent = true;
    const result = await sendEmail({ to, subject: 'x', text: 'x' });
    assert.equal(result.success, false);
    assert.match(result.error, /ETIMEDOUT/);
    silent = false;
  });

  await test('missing settings are reported, not thrown', async () => {
    closeMailer();
    config.mail.password = '';
    const result = await sendEmail({ to, subject: 'x', text: 'x' });
    assert.match(result.error, /SMTP_PASS/);
  });

  await test('port 465 uses SSL', async () => {
    closeMailer();
    Object.assign(config.mail, { host: 'smtp.hostinger.com', port: 465, secure: true, password: 'unused' });
    assert.equal(getTransporter().options.secure, true);
    closeMailer();
  });
}

main()
  .then(() => { console.log('\nAll email tests passed.'); process.exit(0); })
  .catch((error) => { console.error(error); process.exit(1); });
