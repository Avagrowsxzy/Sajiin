import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import mysql from 'mysql2/promise';
import { env } from '../config/env.js';
import { appPool } from '../config/database.js';
import { writeAudit } from './audit.service.js';

const execFileAsync = promisify(execFile);
const MAGIC = Buffer.from('SAJIINBK1');
const key = createHash('sha256').update(env.BACKUP_ENCRYPTION_KEY || env.FIELD_ENCRYPTION_KEY).digest();

export type RestoreMode = 'missing_only' | 'full';

type BackupRow = mysql.RowDataPacket & {
  id: string;
  filename: string;
  checksum_sha256: string;
  size_bytes: number;
  status: string;
  created_by: string | null;
  created_at: Date;
  restored_at: Date | null;
};

const OPERATIONAL_TIME_EXPRESSIONS: Record<string, string> = {
  users: 'MAX(updated_at)',
  menu_items: 'MAX(updated_at)',
  carts: 'MAX(updated_at)',
  orders: 'MAX(updated_at)',
  payments: 'MAX(COALESCE(paid_at, created_at))',
  notifications: 'MAX(created_at)',
  system_settings: 'MAX(updated_at)',
  database_backups: 'MAX(created_at)',
};

const IGNORED_AUDIT_ACTIONS = [
  'AUTH_LOGIN_SUCCESS',
  'AUTH_LOGIN_FAILED',
  'AUTH_LOCKED',
  'AUTH_PORTAL_MISMATCH',
  'AUTH_TOKEN_REUSE_DETECTED',
  'AUTH_LOGOUT',
  'AUTH_RECOVERY_FAILED',
  'ACCESS_DENIED',
  'DATABASE_BACKUP_CREATED',
  'DATABASE_BACKUP_FAILED',
  'DATABASE_BACKUP_RESTORED',
  'DATABASE_RESTORE_BLOCKED_NEWER_DATA',
  'DATABASE_RESTORE_FAILED',
];

// Tabel audit/metadata tetap dijaga agar INSERT IGNORE tidak memicu trg_audit_chain atau menimpa riwayat backup.
const SKIP_EXISTING_TABLES = new Set(['_migrations', 'audit_chain_head', 'audit_logs', 'database_backups']);

export function stripDatabaseHeader(sql: string): string {
  return sql
    .split('\n')
    .filter((line) => !/^CREATE DATABASE\b/.test(line) && !/^USE\s+`[^`]+`\s*;/.test(line))
    .join('\n');
}

export function buildSelectiveRestoreSql(plainSql: string, existingTables: Set<string>): string {
  const output: string[] = [];
  let currentTable: string | null = null;
  let inCreateTable = false;
  let inDelimiterBlock = false;

  for (const line of plainSql.split('\n')) {
    if (!currentTable && (/^CREATE DATABASE\b/.test(line) || /^USE\s+`[^`]+`\s*;/.test(line))) {
      continue;
    }

    const tableHeader = /^-- Table structure for table `([^`]+)`/.exec(line);
    if (tableHeader) {
      currentTable = tableHeader[1];
      inCreateTable = false;
      inDelimiterBlock = false;
      if (existingTables.has(currentTable) && SKIP_EXISTING_TABLES.has(currentTable)) {
        continue;
      }
      output.push(line);
      continue;
    }

    if (/^-- Dumping (events|routines) for database\b/.test(line)) {
      currentTable = null;
      inCreateTable = false;
      inDelimiterBlock = false;
      output.push(line);
      continue;
    }

    if (!currentTable || !existingTables.has(currentTable)) {
      output.push(line);
      continue;
    }

    if (SKIP_EXISTING_TABLES.has(currentTable)) {
      continue;
    }

    if (inCreateTable) {
      if (/^\).*;\s*$/.test(line)) inCreateTable = false;
      continue;
    }

    if (inDelimiterBlock) {
      if (line.trim() === 'DELIMITER ;') inDelimiterBlock = false;
      continue;
    }

    if (line.startsWith('DROP TABLE IF EXISTS ')) continue;
    if (line.startsWith('CREATE TABLE ')) {
      inCreateTable = true;
      continue;
    }
    if (line.trim() === 'DELIMITER ;;') {
      inDelimiterBlock = true;
      continue;
    }
    if (line.startsWith('INSERT INTO ')) {
      output.push(`INSERT IGNORE INTO ${line.slice('INSERT INTO '.length)}`);
      continue;
    }

    output.push(line);
  }

  return output.join('\n');
}

function commandEnv(): NodeJS.ProcessEnv {
  return { ...process.env, MYSQL_PWD: env.DB_MIGRATOR_PASSWORD };
}

async function ensureBackupDir(): Promise<void> {
  await fs.mkdir(env.BACKUP_DIR, { recursive: true, mode: 0o700 });
  await fs.chmod(env.BACKUP_DIR, 0o700);
}

function backupPath(filename: string): string {
  const resolved = path.resolve(env.BACKUP_DIR, filename);
  if (path.dirname(resolved) !== path.resolve(env.BACKUP_DIR) || !filename.endsWith('.sql.enc')) {
    throw Object.assign(new Error('Backup tidak valid'), { status: 400, code: 'INVALID_BACKUP' });
  }
  return resolved;
}

function encrypt(plain: Buffer): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), ciphertext]);
}

function importSql(sql: Buffer): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('mysql', [`--host=${env.DB_HOST}`, `--port=${env.DB_PORT}`, `--user=${env.DB_MIGRATOR_USER}`, env.DB_NAME], { env: commandEnv(), stdio: ['pipe', 'ignore', 'pipe'] });
    let error = '';
    child.stderr.on('data', (chunk: Buffer) => { error += chunk.toString(); });
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve() : reject(new Error(`Restore database gagal: ${error.slice(0, 300)}`)));
    child.stdin.end(sql);
  });
}

function decrypt(payload: Buffer): Buffer {
  if (payload.length < MAGIC.length + 28 || !payload.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('Format backup tidak valid');
  const ivStart = MAGIC.length;
  const iv = payload.subarray(ivStart, ivStart + 12);
  const tag = payload.subarray(ivStart + 12, ivStart + 28);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(payload.subarray(ivStart + 28)), decipher.final()]);
}

export class BackupService {
  async list(): Promise<BackupRow[]> {
    const [rows] = await appPool.query<BackupRow[]>(
      'SELECT id, filename, checksum_sha256, size_bytes, status, created_by, created_at, restored_at FROM database_backups ORDER BY created_at DESC LIMIT 100'
    );
    return rows;
  }

  async create(actorId: string | null, ipAddress: string | null, kind: 'manual' | 'emergency' | 'automatic' = 'manual'): Promise<BackupRow> {
    await ensureBackupDir();
    const id = randomUUID();
    const stamp = new Date().toISOString().replace(/[-:.]/g, '').replace('Z', 'Z');
    const filename = `${env.DB_NAME}_${stamp}_${id.slice(0, 8)}.sql.enc`;
    const temporarySql = path.join(env.BACKUP_DIR, `.${id}.sql`);
    const output = backupPath(filename);
    try {
      await execFileAsync('mysqldump', [
        `--host=${env.DB_HOST}`, `--port=${env.DB_PORT}`, `--user=${env.DB_MIGRATOR_USER}`,
        '--single-transaction', '--routines', '--triggers', '--events', '--add-drop-table', '--databases', env.DB_NAME,
      ], { env: commandEnv(), maxBuffer: 64 * 1024 * 1024 }).then(({ stdout }) => fs.writeFile(temporarySql, stdout, { mode: 0o600 }));
      const plain = await fs.readFile(temporarySql);
      if (!plain.includes(Buffer.from('CREATE TABLE'))) throw new Error('Dump tidak memuat struktur tabel');
      const checksum = createHash('sha256').update(plain).digest('hex');
      const encrypted = encrypt(plain);
      await fs.writeFile(output, encrypted, { mode: 0o600 });
      await fs.chmod(output, 0o600);
      const [result] = await appPool.query<mysql.ResultSetHeader>(
        'INSERT INTO database_backups (id, filename, checksum_sha256, size_bytes, created_by) VALUES (?, ?, ?, ?, ?)',
        [id, filename, checksum, encrypted.length, actorId]
      );
      if (result.affectedRows !== 1) throw new Error('Metadata backup gagal disimpan');
      await writeAudit({ actorId, action: 'DATABASE_BACKUP_CREATED', entity: 'database_backup', entity_id: id, new_value: { kind, size_bytes: encrypted.length, checksum_sha256: checksum }, ipAddress });
      return (await this.get(id))!;
    } catch (error) {
      await writeAudit({ actorId, action: 'DATABASE_BACKUP_FAILED', entity: 'database_backup', entity_id: id, new_value: { kind }, ipAddress }).catch(() => undefined);
      throw error;
    } finally {
      await fs.rm(temporarySql, { force: true }).catch(() => undefined);
    }
  }

  async createAutomatic(): Promise<void> {
    await this.create(null, null, 'automatic');
  }

  async restore(id: string, actorId: string, ipAddress: string | null, mode: RestoreMode = 'missing_only'): Promise<void> {
    const backup = await this.get(id);
    if (!backup || backup.status !== 'ready') throw Object.assign(new Error('Backup tidak tersedia'), { status: 404, code: 'BACKUP_NOT_FOUND' });

    const encrypted = await fs.readFile(backupPath(backup.filename));
    const plain = decrypt(encrypted);
    if (createHash('sha256').update(plain).digest('hex') !== backup.checksum_sha256) {
      throw Object.assign(new Error('Checksum backup tidak cocok'), { status: 409, code: 'BACKUP_INTEGRITY_FAILED' });
    }

    const plainSql = plain.toString('utf8');

    if (mode === 'missing_only') {
      const existingTables = await this.listExistingTables();
      const selectiveSql = buildSelectiveRestoreSql(plainSql, existingTables);
      try {
        await importSql(Buffer.from(selectiveSql, 'utf8'));
        await appPool.query(
          `INSERT INTO database_backups (id, filename, checksum_sha256, size_bytes, status, created_by, created_at, restored_at, restored_by)
           VALUES (?, ?, ?, ?, 'ready', ?, ?, CURRENT_TIMESTAMP(3), ?)
           ON DUPLICATE KEY UPDATE status = 'ready', restored_at = CURRENT_TIMESTAMP(3), restored_by = VALUES(restored_by)`,
          [backup.id, backup.filename, backup.checksum_sha256, backup.size_bytes, backup.created_by, backup.created_at, actorId]
        );
        await writeAudit({ actorId, action: 'DATABASE_BACKUP_RESTORED', entity: 'database_backup', entity_id: id, new_value: { mode }, ipAddress });
      } catch (error) {
        await writeAudit({ actorId, action: 'DATABASE_RESTORE_FAILED', entity: 'database_backup', entity_id: id, new_value: { mode }, ipAddress }).catch(() => undefined);
        throw error;
      }
      return;
    }

    const lastChange = await this.getLastOperationalChange();
    if (!lastChange || Number.isNaN(lastChange.getTime()) || lastChange > new Date(backup.created_at)) {
      await writeAudit({ actorId, action: 'DATABASE_RESTORE_BLOCKED_NEWER_DATA', entity: 'database_backup', entity_id: id, new_value: { mode, backup_created_at: backup.created_at, last_operational_change: lastChange?.toISOString() || null }, ipAddress });
      throw Object.assign(new Error('Recovery total ditolak karena database aktif memiliki data operasional atau snapshot lebih baru daripada backup ini'), { status: 409, code: 'NEWER_DATA_EXISTS' });
    }

    const emergency = await this.create(actorId, ipAddress, 'emergency');
    try {
      await importSql(Buffer.from(stripDatabaseHeader(plainSql), 'utf8'));
      await appPool.query(
        `INSERT INTO database_backups (id, filename, checksum_sha256, size_bytes, status, created_by, created_at)
         VALUES (?, ?, ?, ?, 'ready', ?, ?)
         ON DUPLICATE KEY UPDATE filename = VALUES(filename), checksum_sha256 = VALUES(checksum_sha256), size_bytes = VALUES(size_bytes), status = 'ready', created_at = VALUES(created_at)`,
        [emergency.id, emergency.filename, emergency.checksum_sha256, emergency.size_bytes, emergency.created_by, emergency.created_at]
      );
      await appPool.query(
        `INSERT INTO database_backups (id, filename, checksum_sha256, size_bytes, status, created_by, created_at, restored_at, restored_by)
         VALUES (?, ?, ?, ?, 'ready', ?, ?, CURRENT_TIMESTAMP(3), ?)
         ON DUPLICATE KEY UPDATE status = 'ready', created_at = VALUES(created_at), restored_at = CURRENT_TIMESTAMP(3), restored_by = VALUES(restored_by)`,
        [backup.id, backup.filename, backup.checksum_sha256, backup.size_bytes, backup.created_by, backup.created_at, actorId]
      );
      await writeAudit({ actorId, action: 'DATABASE_BACKUP_RESTORED', entity: 'database_backup', entity_id: id, new_value: { mode, emergency_backup_id: emergency.id }, ipAddress });
    } catch (error) {
      await writeAudit({ actorId, action: 'DATABASE_RESTORE_FAILED', entity: 'database_backup', entity_id: id, new_value: { mode, emergency_backup_id: emergency.id }, ipAddress }).catch(() => undefined);
      throw error;
    } finally { /* plaintext hanya berada di memori selama restore */ }
  }

  private async listExistingTables(): Promise<Set<string>> {
    const [rows] = await appPool.query<mysql.RowDataPacket[]>(
      'SELECT TABLE_NAME AS table_name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?',
      [env.DB_NAME]
    );
    return new Set(rows.map((row) => String(row.table_name)));
  }

  private async getLastOperationalChange(): Promise<Date | null> {
    const existing = await this.listExistingTables();
    const parts = Object.entries(OPERATIONAL_TIME_EXPRESSIONS)
      .filter(([table]) => existing.has(table))
      .map(([table, expr]) => `COALESCE((SELECT ${expr} FROM \`${table}\`), CAST('1000-01-01 00:00:00.000' AS DATETIME(3)))`);
    const params: string[] = [];
    if (existing.has('audit_logs')) {
      const placeholders = IGNORED_AUDIT_ACTIONS.map(() => '?').join(', ');
      parts.push(`COALESCE((SELECT MAX(created_at) FROM \`audit_logs\` WHERE action NOT IN (${placeholders})), CAST('1000-01-01 00:00:00.000' AS DATETIME(3)))`);
      params.push(...IGNORED_AUDIT_ACTIONS);
    }
    if (parts.length === 0) return new Date('1000-01-01T00:00:00.000Z');
    const sql = parts.length === 1
      ? `SELECT ${parts[0]} AS last_change`
      : `SELECT GREATEST(${parts.join(', ')}) AS last_change`;
    const [rows] = await appPool.query<mysql.RowDataPacket[]>(sql, params);
    return rows[0]?.last_change ? new Date(rows[0].last_change) : null;
  }

  private async get(id: string): Promise<BackupRow | null> {
    const [rows] = await appPool.query<BackupRow[]>('SELECT id, filename, checksum_sha256, size_bytes, status, created_by, created_at, restored_at FROM database_backups WHERE id = ?', [id]);
    return rows[0] || null;
  }
}
