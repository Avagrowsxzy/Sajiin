import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { promisify } from 'node:util';
import mysql from 'mysql2/promise';
import request from 'supertest';
import { app } from '../src/index.js';
import { appPool } from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { signToken } from '../src/utils/crypto.js';
import { buildSelectiveRestoreSql, stripDatabaseHeader } from '../src/services/backup.service.js';

const execFileAsync = promisify(execFile);

const SAMPLE_DUMP = [
  '/*M!999999\\- enable the sandbox mode */',
  '/*!40101 SET NAMES utf8mb4 */;',
  '/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;',
  'CREATE DATABASE /*!32312 IF NOT EXISTS*/ `foodorder`;',
  'USE `foodorder`;',
  '--',
  '-- Table structure for table `_migrations`',
  '--',
  'DROP TABLE IF EXISTS `_migrations`;',
  'CREATE TABLE `_migrations` (',
  '  `id` int(11) NOT NULL',
  ') ENGINE=InnoDB;',
  'INSERT INTO `_migrations` VALUES (1);',
  '--',
  '-- Table structure for table `audit_logs`',
  '--',
  'DROP TABLE IF EXISTS `audit_logs`;',
  'CREATE TABLE `audit_logs` (',
  '  `id` bigint(20) NOT NULL',
  ') ENGINE=InnoDB;',
  'INSERT INTO `audit_logs` VALUES (10);',
  'DELIMITER ;;',
  '/*!50003 CREATE*/ /*!50017 DEFINER=`migrator`@`localhost`*/ /*!50003 TRIGGER trg_audit_chain BEFORE INSERT ON audit_logs',
  'FOR EACH ROW BEGIN SET NEW.id = 1; END */;;',
  'DELIMITER ;',
  '--',
  '-- Table structure for table `categories`',
  '--',
  'DROP TABLE IF EXISTS `categories`;',
  'CREATE TABLE `categories` (',
  '  `id` int(10) unsigned NOT NULL,',
  '  `name` varchar(80) NOT NULL',
  ') ENGINE=InnoDB;',
  'LOCK TABLES `categories` WRITE;',
  "INSERT INTO `categories` VALUES (1,'Makanan');",
  'UNLOCK TABLES;',
  '--',
  '-- Table structure for table `orders`',
  '--',
  'DROP TABLE IF EXISTS `orders`;',
  'CREATE TABLE `orders` (',
  '  `id` char(36) NOT NULL',
  ') ENGINE=InnoDB;',
  'LOCK TABLES `orders` WRITE;',
  "INSERT INTO `orders` VALUES ('ord-1');",
  'UNLOCK TABLES;',
  '--',
  "-- Dumping events for database 'foodorder'",
  '--',
].join('\n');

describe('buildSelectiveRestoreSql', () => {
  it('preserves existing tables with INSERT IGNORE, skips audit/metadata tables, and restores dropped tables fully', () => {
    const existing = new Set(['_migrations', 'audit_logs', 'categories']);
    const out = buildSelectiveRestoreSql(SAMPLE_DUMP, existing);

    expect(out).not.toContain('CREATE DATABASE');
    expect(out).not.toContain('USE `foodorder`');
    expect(out).not.toContain('`_migrations`');
    expect(out).not.toContain('`audit_logs`');
    expect(out).not.toContain('trg_audit_chain');

    expect(out).not.toContain('DROP TABLE IF EXISTS `categories`');
    expect(out).not.toContain('CREATE TABLE `categories`');
    expect(out).toContain("INSERT IGNORE INTO `categories` VALUES (1,'Makanan');");

    expect(out).toContain('DROP TABLE IF EXISTS `orders`;');
    expect(out).toContain('CREATE TABLE `orders`');
    expect(out).toContain("INSERT INTO `orders` VALUES ('ord-1');");
  });

  it('restores audit_logs and its triggers when audit_logs table was dropped', () => {
    const existing = new Set(['_migrations', 'categories', 'orders']);
    const out = buildSelectiveRestoreSql(SAMPLE_DUMP, existing);

    expect(out).toContain('CREATE TABLE `audit_logs`');
    expect(out).toContain('INSERT INTO `audit_logs` VALUES (10);');
    expect(out).toContain('TRIGGER trg_audit_chain');
  });

  it('stripDatabaseHeader removes CREATE DATABASE and USE statements', () => {
    const stripped = stripDatabaseHeader(SAMPLE_DUMP);
    expect(stripped).not.toContain('CREATE DATABASE');
    expect(stripped).not.toContain('USE `foodorder`');
    expect(stripped).toContain('CREATE TABLE `categories`');
  });
});

describe('Backup & Recovery integration (foodorder_test)', () => {
  const testBackupDir = `/tmp/antigravity/sajiin-test-backups-${Date.now()}`;
  const originalBackupDir = env.BACKUP_DIR;
  let migratorConn: mysql.Connection;
  let adminId: string;
  let custId: string;
  let kasirId: string;
  let adminToken: string;
  let custToken: string;
  let kasirToken: string;

  async function createBackup(): Promise<{ id: string; filename: string; created_at: string }> {
    const res = await request(app)
      .post('/api/v1/admin/backups')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(res.status).toBe(201);
    return res.body.data;
  }

  beforeAll(async () => {
    env.BACKUP_DIR = testBackupDir;
    await fs.mkdir(testBackupDir, { recursive: true, mode: 0o700 });

    migratorConn = await mysql.createConnection({
      host: env.DB_HOST,
      port: env.DB_PORT,
      user: env.DB_MIGRATOR_USER,
      password: env.DB_MIGRATOR_PASSWORD,
      database: env.DB_NAME,
    });

    const ts = Date.now();
    adminId = `admin_bk_${ts}`;
    custId = `cust_bk_${ts}`;
    kasirId = `kasir_bk_${ts}`;
    await appPool.query(
      `INSERT INTO users (id, role_id, full_name, username, password_hash, is_active)
       VALUES (?, 1, 'Admin Backup', ?, 'dummy_hash', 1),
              (?, 2, 'Customer Backup', ?, 'dummy_hash', 1),
              (?, 4, 'Kasir Backup', ?, 'dummy_hash', 1)`,
      [adminId, adminId, custId, custId, kasirId, kasirId]
    );
    adminToken = signToken({ userId: adminId, role: 'admin', username: adminId, type: 'access' }, env.JWT_SECRET, 900);
    custToken = signToken({ userId: custId, role: 'user', username: custId, type: 'access' }, env.JWT_SECRET, 900);
    kasirToken = signToken({ userId: kasirId, role: 'kasir', username: kasirId, type: 'access' }, env.JWT_SECRET, 900);
  });

  afterAll(async () => {
    env.BACKUP_DIR = originalBackupDir;
    await migratorConn?.end().catch(() => undefined);
    await fs.rm(testBackupDir, { recursive: true, force: true }).catch(() => undefined);
  });

  it('Mode A restores deleted rows (including UNIQUE collisions safely), dropped tables + triggers, and keeps newer backups/data', async () => {
    const suffix = Date.now();
    const keepName = `CatKeep_${suffix}`;
    const keepUpdatedName = `CatKeepUpdated_${suffix}`;
    const restoreName = `CatRestore_${suffix}`;
    const collisionName = `CatCollide_${suffix}`;
    const newerName = `CatNewer_${suffix}`;

    await appPool.query('INSERT INTO categories (name) VALUES (?), (?), (?)', [keepName, restoreName, collisionName]);
    await appPool.query(
      `INSERT INTO notifications (id, user_id, type, title, message) VALUES (?, ?, 'order', 'PreBackup', 'Notif sebelum backup')`,
      [`notif-pre-${suffix}`, adminId]
    );

    const b1 = await createBackup();
    await new Promise((r) => setTimeout(r, 25));
    const b2 = await createBackup();

    // Delete 1 row, recreate a conflicting UNIQUE row with new ID, update 1 row, add 1 newer row, and drop notifications + audit_logs
    await appPool.query('DELETE FROM categories WHERE name IN (?, ?)', [restoreName, collisionName]);
    await appPool.query('INSERT INTO categories (name) VALUES (?)', [collisionName]);
    await appPool.query('UPDATE categories SET name = ? WHERE name = ?', [keepUpdatedName, keepName]);
    await appPool.query('INSERT INTO categories (name) VALUES (?)', [newerName]);
    await migratorConn.query('DROP TABLE notifications');
    await migratorConn.query('DROP TABLE audit_logs');

    // Restore older backup b1 via Mode A (must succeed even though b2 is newer)
    const restoreRes = await request(app)
      .post(`/api/v1/admin/backups/${b1.id}/restore`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ confirmation: 'PULIHKAN', mode: 'missing_only' });
    expect(restoreRes.status).toBe(200);

    const [cats] = await appPool.query<mysql.RowDataPacket[]>(
      'SELECT name FROM categories WHERE name IN (?, ?, ?, ?)',
      [restoreName, keepUpdatedName, newerName, collisionName]
    );
    const names = cats.map((r) => r.name);
    expect(names).toContain(restoreName);
    expect(names).toContain(keepUpdatedName);
    expect(names).toContain(newerName);
    expect(names).toContain(collisionName);

    // Recreated notifications table has old row and remains writable by app_rw
    const [notifs] = await appPool.query<mysql.RowDataPacket[]>(
      'SELECT id FROM notifications WHERE id = ?',
      [`notif-pre-${suffix}`]
    );
    expect(notifs).toHaveLength(1);
    await appPool.query(
      `INSERT INTO notifications (id, user_id, type, title, message) VALUES (?, ?, 'order', 'PostRestore', 'Masih bisa tulis')`,
      [`notif-post-${suffix}`, adminId]
    );

    // Recreated audit_logs still has triggers working and newer b2 metadata preserved
    const [b2Rows] = await appPool.query<mysql.RowDataPacket[]>('SELECT id FROM database_backups WHERE id = ?', [b2.id]);
    expect(b2Rows).toHaveLength(1);
    const b3 = await createBackup();
    expect(b3.id).toBeTruthy();
  });

  it('Mode B blocks older backups when a newer backup exists, blocks newer category/settings/table changes, and allows latest backup after login only', async () => {
    const suffix = Date.now();
    const older = await createBackup();
    await new Promise((r) => setTimeout(r, 30));
    const latest = await createBackup();
    const latestCreatedAt = new Date(latest.created_at).getTime();

    await new Promise((r) => setTimeout(r, 30));

    // Older snapshot MUST be blocked when a newer backup exists
    const olderBlocked = await request(app)
      .post(`/api/v1/admin/backups/${older.id}/restore`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ confirmation: 'PULIHKAN', mode: 'full' });
    expect(olderBlocked.status).toBe(409);
    expect(olderBlocked.body.error.code).toBe('NEWER_DATA_EXISTS');

    // Login activity (refresh_tokens + AUTH_LOGIN_SUCCESS) must NOT block latest backup
    await appPool.query(
      `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at)
       VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 1 DAY))`,
      [`rt-${suffix}`, adminId, `hash_${suffix}`]
    );
    await appPool.query(
      `INSERT INTO audit_logs (actor_id, action, entity, entity_id) VALUES (?, 'AUTH_LOGIN_SUCCESS', 'users', ?)`,
      [adminId, adminId]
    );

    // Dropped table with no newer operational data must recover cleanly in Mode B
    await migratorConn.query('DROP TABLE notifications');
    const latestOk = await request(app)
      .post(`/api/v1/admin/backups/${latest.id}/restore`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ confirmation: 'PULIHKAN', mode: 'full' });
    expect(latestOk.status).toBe(200);

    // Verify original created_at of latest was preserved (not overwritten to NOW())
    const [latestRows] = await appPool.query<mysql.RowDataPacket[]>(
      'SELECT created_at, restored_at FROM database_backups WHERE id = ?',
      [latest.id]
    );
    expect(new Date(latestRows[0].created_at).getTime()).toBe(latestCreatedAt);
    expect(latestRows[0].restored_at).not.toBeNull();

    // Create a fresh baseline backup, then mutate category (via API) -> must block Mode B
    const bCat = await createBackup();
    await new Promise((r) => setTimeout(r, 30));
    const catRes = await request(app)
      .post('/api/v1/admin/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `CatAuditBlock_${suffix}` });
    expect(catRes.status).toBe(201);

    const catBlocked = await request(app)
      .post(`/api/v1/admin/backups/${bCat.id}/restore`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ confirmation: 'PULIHKAN', mode: 'full' });
    expect(catBlocked.status).toBe(409);
    expect(catBlocked.body.error.code).toBe('NEWER_DATA_EXISTS');

    // Create a fresh baseline backup, update system_settings + drop notifications -> must return 409 (not 500)
    const bSet = await createBackup();
    await new Promise((r) => setTimeout(r, 30));
    await appPool.query(
      `UPDATE system_settings SET value = ? WHERE \`key\` = 'payment_instructions'`,
      [`Instruksi baru ${suffix}`]
    );
    await migratorConn.query('DROP TABLE notifications');

    const setBlocked = await request(app)
      .post(`/api/v1/admin/backups/${bSet.id}/restore`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ confirmation: 'PULIHKAN', mode: 'full' });
    expect(setBlocked.status).toBe(409);
    expect(setBlocked.body.error.code).toBe('NEWER_DATA_EXISTS');

    // Restore dropped notifications via Mode A so test DB stays healthy
    const fixNotif = await request(app)
      .post(`/api/v1/admin/backups/${bSet.id}/restore`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ confirmation: 'PULIHKAN', mode: 'missing_only' });
    expect(fixNotif.status).toBe(200);
  });

  it('enforces validation, integrity check, 404, and RBAC', async () => {
    const b = await createBackup();

    // Missing confirmation -> 400
    const badConfirm = await request(app)
      .post(`/api/v1/admin/backups/${b.id}/restore`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ confirmation: 'SALAH' });
    expect(badConfirm.status).toBe(400);

    // Invalid mode -> 400
    const badMode = await request(app)
      .post(`/api/v1/admin/backups/${b.id}/restore`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ confirmation: 'PULIHKAN', mode: 'unsafe' });
    expect(badMode.status).toBe(400);

    // Default mode omitted -> 200 missing_only
    const defaultRes = await request(app)
      .post(`/api/v1/admin/backups/${b.id}/restore`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ confirmation: 'PULIHKAN' });
    expect(defaultRes.status).toBe(200);
    expect(defaultRes.body.data.mode).toBe('missing_only');

    // Unknown backup ID -> 404
    const notFound = await request(app)
      .post('/api/v1/admin/backups/00000000-0000-0000-0000-000000000000/restore')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ confirmation: 'PULIHKAN' });
    expect(notFound.status).toBe(404);

    // Tampered encrypted file (re-encrypted different payload so GCM passes, checksum fails) -> 409 BACKUP_INTEGRITY_FAILED
    const key = createHash('sha256').update(env.BACKUP_ENCRYPTION_KEY || env.FIELD_ENCRYPTION_KEY).digest();
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const tampered = Buffer.concat([
      Buffer.from('SAJIINBK1'),
      iv,
      Buffer.alloc(16), // placeholder
    ]);
    const enc = Buffer.concat([cipher.update('-- tampered sql\n'), cipher.final()]);
    cipher.getAuthTag().copy(tampered, 9 + 12);
    await fs.writeFile(`${testBackupDir}/${b.filename}`, Buffer.concat([tampered, enc]), { mode: 0o600 });

    const tamperRes = await request(app)
      .post(`/api/v1/admin/backups/${b.id}/restore`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ confirmation: 'PULIHKAN', mode: 'missing_only' });
    expect(tamperRes.status).toBe(409);
    expect(tamperRes.body.error.code).toBe('BACKUP_INTEGRITY_FAILED');

    // Non-admin RBAC (user & kasir -> 403)
    const userRes = await request(app).get('/api/v1/admin/backups').set('Authorization', `Bearer ${custToken}`);
    expect(userRes.status).toBe(403);
    const kasirRes = await request(app).post('/api/v1/admin/backups').set('Authorization', `Bearer ${kasirToken}`).send({});
    expect(kasirRes.status).toBe(403);
  });

  it('CLI decrypt-backup.ts decrypts valid backup with CREATE DATABASE and rejects backups without it', async () => {
    const b = await createBackup();
    const outSql = `${testBackupDir}/cli-out.sql`;
    await execFileAsync('node', ['--loader', 'ts-node/esm', 'scripts/decrypt-backup.ts', `${testBackupDir}/${b.filename}`, outSql]);
    const sqlText = await fs.readFile(outSql, 'utf8');
    expect(sqlText).toContain('CREATE DATABASE');
    expect(sqlText).toContain(`USE \`${env.DB_NAME}\`;`);

    // Encrypted payload lacking CREATE DATABASE must be rejected by decrypt-backup.ts
    const oldEnc = `${testBackupDir}/old-no-db.sql.enc`;
    const key = createHash('sha256').update(env.BACKUP_ENCRYPTION_KEY || env.FIELD_ENCRYPTION_KEY).digest();
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const body = Buffer.concat([cipher.update('CREATE TABLE foo (id INT);'), cipher.final()]);
    await fs.writeFile(oldEnc, Buffer.concat([Buffer.from('SAJIINBK1'), iv, cipher.getAuthTag(), body]), { mode: 0o600 });

    await expect(
      execFileAsync('node', ['--loader', 'ts-node/esm', 'scripts/decrypt-backup.ts', oldEnc, `${testBackupDir}/fail.sql`])
    ).rejects.toThrow();
  }, 20_000);
});
