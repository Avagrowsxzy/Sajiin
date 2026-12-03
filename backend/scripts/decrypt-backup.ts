import { createDecipheriv, createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
process.loadEnvFile(path.resolve(__dirname, '../../.env'));

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error('Usage: decrypt-backup.ts <backup.sql.enc> <output.sql>');

const payload = readFileSync(input);
const magic = Buffer.from('SAJIINBK1');
if (payload.length < magic.length + 28 || !payload.subarray(0, magic.length).equals(magic)) {
  throw new Error('Format backup tidak valid');
}
const secret = process.env.BACKUP_ENCRYPTION_KEY || process.env.FIELD_ENCRYPTION_KEY;
if (!secret || secret.length < 32) throw new Error('BACKUP_ENCRYPTION_KEY atau FIELD_ENCRYPTION_KEY tidak tersedia');
const key = createHash('sha256').update(secret).digest();
const offset = magic.length;
const decipher = createDecipheriv('aes-256-gcm', key, payload.subarray(offset, offset + 12));
decipher.setAuthTag(payload.subarray(offset + 12, offset + 28));
const sql = Buffer.concat([decipher.update(payload.subarray(offset + 28)), decipher.final()]);
if (!sql.includes(Buffer.from('CREATE DATABASE'))) throw new Error('Backup tidak memuat CREATE DATABASE; buat backup baru sebelum recovery mandiri');
writeFileSync(output, sql, { mode: 0o600 });
