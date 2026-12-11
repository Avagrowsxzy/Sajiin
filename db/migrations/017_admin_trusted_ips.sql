-- Migration 017: IP whitelist untuk admin bypass lockout saat pentest/debugging dari server
USE foodorder;

INSERT INTO system_settings (`key`, `value`)
VALUES (
  'admin_trusted_ips',
  '["127.0.0.1", "::1"]'
)
ON DUPLICATE KEY UPDATE `value` = VALUES(`value`);

GRANT SELECT ON foodorder.system_settings TO 'app_rw'@'localhost', 'app_rw'@'127.0.0.1';
