-- Migration 016: metadata backup terenkripsi; file berada di filesystem privat, bukan di database.
CREATE TABLE IF NOT EXISTS database_backups (
  id CHAR(36) NOT NULL PRIMARY KEY,
  filename VARCHAR(255) NOT NULL UNIQUE,
  checksum_sha256 CHAR(64) NOT NULL,
  size_bytes BIGINT UNSIGNED NOT NULL,
  status ENUM('ready', 'failed', 'restored') NOT NULL DEFAULT 'ready',
  created_by CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  restored_at DATETIME(3) NULL,
  restored_by CHAR(36) NULL,
  KEY idx_database_backups_created (created_at),
  CONSTRAINT fk_database_backups_creator FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT fk_database_backups_restorer FOREIGN KEY (restored_by) REFERENCES users(id)
) ENGINE=InnoDB;

GRANT SELECT, INSERT, UPDATE ON foodorder.database_backups TO 'app_rw'@'localhost', 'app_rw'@'127.0.0.1';
