#!/usr/bin/env bash
set -euo pipefail

# Recovery mandiri setelah DB_NAME hilang. Jalankan dari terminal server, bukan browser.
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
set -a
source "$ROOT_DIR/.env"
set +a

BACKUP_FILE="${1:-}"
if [[ -z "$BACKUP_FILE" || ! -f "$BACKUP_FILE" ]]; then
  printf 'Usage: %s <backup.sql.enc>\n' "$0" >&2
  exit 2
fi

if [[ -z "${MYSQL_ROOT_PASSWORD:-}" ]]; then
  read -rsp 'Masukkan password root MariaDB/MySQL: ' MYSQL_ROOT_PASSWORD
  printf '\n' >&2
fi

TMP_SQL="$(mktemp "${TMPDIR:-/tmp}/sajiin-recovery.XXXXXX.sql")"
chmod 600 "$TMP_SQL"
trap 'rm -f "$TMP_SQL"' EXIT

(cd "$ROOT_DIR/backend" && npx ts-node --esm scripts/decrypt-backup.ts "$BACKUP_FILE" "$TMP_SQL")
grep -q '^CREATE DATABASE' "$TMP_SQL"

# Akun root diperlukan hanya untuk membuat ulang database setelah DROP DATABASE.
MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql --host="$DB_HOST" --port="$DB_PORT" --user=root < "$TMP_SQL"
printf 'Recovery selesai dari: %s\n' "$BACKUP_FILE"
