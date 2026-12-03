-- Bumped whenever existing sessions must stop working (password change/reset, 2FA reset).
ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0;
-- Last accepted TOTP time step: a code can be used only once.
ALTER TABLE users ADD COLUMN totp_last_step INTEGER NOT NULL DEFAULT 0;
-- Set for accounts whose password was chosen by an admin; cleared after the user picks their own.
ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0;
