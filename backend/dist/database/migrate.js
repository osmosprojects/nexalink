"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runMigrations = runMigrations;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const promise_1 = __importDefault(require("mysql2/promise"));
const env_1 = require("../config/env");
async function runMigrations() {
    console.log('🔄 Running database migrations on:', env_1.config.db.database);
    // Create database connection
    const connection = await promise_1.default.createConnection({
        host: env_1.config.db.host,
        port: env_1.config.db.port,
        user: env_1.config.db.user,
        password: env_1.config.db.password,
        multipleStatements: true,
    });
    try {
        await connection.query(`CREATE DATABASE IF NOT EXISTS \`${env_1.config.db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
        await connection.query(`USE \`${env_1.config.db.database}\`;`);
        const schemaCandidates = [
            path_1.default.join(__dirname, 'schema.sql'),
            path_1.default.join(__dirname, '../database/schema.sql'),
            path_1.default.join(__dirname, '../../database/schema.sql'),
            path_1.default.join(__dirname, '../../src/database/schema.sql'),
            path_1.default.join(process.cwd(), 'database/schema.sql'),
            path_1.default.join(process.cwd(), 'backend/dist/database/schema.sql'),
            path_1.default.join(process.cwd(), 'schema.sql'),
            path_1.default.join(process.cwd(), 'sansnetwork_crm.sql'),
        ];
        let schemaSql = null;
        for (const p of schemaCandidates) {
            if (fs_1.default.existsSync(p)) {
                schemaSql = fs_1.default.readFileSync(p, 'utf8');
                break;
            }
        }
        if (schemaSql) {
            await connection.query(schemaSql);
            console.log('✅ Migrations applied successfully!');
        }
        else {
            console.log('ℹ️ Schema file already imported or not found in dist; skipping auto-migration.');
        }
        // Apply column updates to existing databases
        try {
            await connection.query(`ALTER TABLE users MODIFY COLUMN avatar_url LONGTEXT NULL;`);
            await connection.query(`ALTER TABLE user_profiles MODIFY COLUMN avatar_url LONGTEXT NULL;`);
        }
        catch (e) {
            // Ignore if table/column does not exist yet
        }
        // Add invitation metadata to databases that were created before email access control.
        const [userColumns] = await connection.query(`SHOW COLUMNS FROM users`);
        const existingColumns = new Set(userColumns.map((column) => column.Field));
        if (!existingColumns.has('phone')) {
            await connection.query(`ALTER TABLE users ADD COLUMN phone VARCHAR(50) NULL AFTER display_name`);
        }
        if (!existingColumns.has('invited_by_admin')) {
            await connection.query(`ALTER TABLE users ADD COLUMN invited_by_admin TINYINT(1) NOT NULL DEFAULT 0 AFTER phone`);
        }
        if (!existingColumns.has('invite_token_hash')) {
            await connection.query(`ALTER TABLE users ADD COLUMN invite_token_hash CHAR(64) NULL AFTER invited_by_admin`);
        }
        if (!existingColumns.has('invite_expires_at')) {
            await connection.query(`ALTER TABLE users ADD COLUMN invite_expires_at DATETIME NULL AFTER invite_token_hash`);
        }
        // Pre-existing active accounts remain eligible for email OTP login after rollout.
        await connection.query(`UPDATE users SET invited_by_admin = 1 WHERE status = 'active' AND invited_by_admin = 0`);
        await connection.query(`CREATE TABLE IF NOT EXISTS auth_email_otps (
      otp_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NULL,
      email VARCHAR(255) NULL,
      otp_hash VARCHAR(255) NOT NULL,
      expires_at DATETIME NOT NULL,
      attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
      consumed_at DATETIME NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_auth_otp_user (user_id, expires_at),
      KEY idx_auth_otp_email (email, created_at),
      CONSTRAINT fk_auth_otp_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
        await connection.query(`CREATE TABLE IF NOT EXISTS email_logs (
      email_log_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      recipient VARCHAR(255) NOT NULL,
      subject VARCHAR(255) NOT NULL,
      email_type VARCHAR(50) NOT NULL,
      status ENUM('PENDING','SENT','FAILED') NOT NULL DEFAULT 'PENDING',
      message_id VARCHAR(255) NULL,
      error_message VARCHAR(500) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_email_logs_recipient (recipient, created_at),
      KEY idx_email_logs_status (status, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
        // Codes are now keyed by email, because a new person has no account until they enter one.
        const [otpColumns] = await connection.query(`SHOW COLUMNS FROM auth_email_otps`);
        if (!otpColumns.some((column) => column.Field === 'email')) {
            await connection.query(`ALTER TABLE auth_email_otps
        ADD COLUMN email VARCHAR(255) NULL AFTER user_id,
        MODIFY COLUMN user_id BIGINT UNSIGNED NULL,
        ADD KEY idx_auth_otp_email (email, created_at)`);
        }
    }
    catch (error) {
        console.error('❌ Migration failed:', error);
        throw error;
    }
    finally {
        await connection.end();
    }
}
if (require.main === module) {
    runMigrations()
        .then(() => process.exit(0))
        .catch(() => process.exit(1));
}
