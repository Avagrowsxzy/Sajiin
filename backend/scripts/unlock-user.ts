#!/usr/bin/env ts-node
import mysql from 'mysql2/promise';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
process.loadEnvFile(path.resolve(__dirname, '../../.env'));

const username = process.argv[2];
if (!username) {
  console.error('Usage: npm run unlock:user -- <username>');
  process.exit(2);
}

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_MIGRATOR_USER,
  password: process.env.DB_MIGRATOR_PASSWORD,
  database: process.env.DB_NAME,
});

try {
  await pool.query(
    'DELETE FROM login_attempts WHERE attempt_key LIKE ?',
    [`%:${username.trim().toLowerCase()}`]
  );
  
  await pool.query(
    'UPDATE users SET failed_login_count = 0, locked_until = NULL WHERE username = ?',
    [username]
  );
  
  await pool.query(
    'INSERT INTO audit_logs (actor_id, action, entity, new_value, ip_address) VALUES (NULL, ?, ?, ?, NULL)',
    ['ADMIN_UNLOCK_CLI', 'users', JSON.stringify({ username, method: 'cli' })]
  );
  
  console.log(`Lockout reset untuk user: ${username}`);
  await pool.end();
  process.exit(0);
} catch (err) {
  console.error('Error:', err);
  await pool.end();
  process.exit(1);
}
