// Adds a user (if needed) and sets their password. The password is typed, never stored in plain text.
// Usage, from the backend folder:  node scripts/set-password.js <email> ["Full Name"]
require('dotenv').config();
const readline = require('readline');
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');

async function main() {
  const email = (process.argv[2] || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Usage: node scripts/set-password.js <email> ["Full Name"]');
  const name = (process.argv[3] || email.split('@')[0]).trim();

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
  rl._writeToOutput = () => {}; // keep typed characters off the screen
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (prompt) => {
    process.stdout.write(prompt);
    const { value = '' } = await lines.next();
    process.stdout.write('\n');
    return value;
  };
  const password = await ask('New password (8 characters or more): ');
  const repeat = await ask('Type it again: ');
  rl.close();
  if (password.length < 8) throw new Error('The password must be at least 8 characters.');
  if (password !== repeat) throw new Error('The two passwords do not match.');

  const db = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'sansnetwork_crm',
  });
  try {
    // An existing account keeps its name and status; only the password changes.
    const [result] = await db.execute(
      `INSERT INTO users (email, password_hash, display_name, status) VALUES (?, ?, ?, 'active')
       ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash)`,
      [email, await bcrypt.hash(password, 10), name]
    );
    const [[user]] = await db.execute('SELECT status FROM users WHERE email = ?', [email]);
    console.log(`${result.affectedRows === 1 ? 'Added' : 'Updated the password for'} ${email} in ${db.config.database}.`);
    if (user.status !== 'active') console.log(`Note: this account is ${user.status}, so it cannot sign in until it is enabled.`);
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error(error.code === 'ECONNREFUSED' ? 'MySQL is not running. Start it, then try again.' : error.message);
  process.exit(1);
});
