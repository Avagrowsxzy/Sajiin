-- Migration 019: revoke access token segera setelah logout.
ALTER TABLE users
  ADD COLUMN access_token_version INT UNSIGNED NOT NULL DEFAULT 0 AFTER password_hash;
