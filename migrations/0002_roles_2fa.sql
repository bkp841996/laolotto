-- Roles: admin manages users; user works the dashboard only.
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user'));
-- Existing accounts were created by the operator, so keep them as admins.
UPDATE users SET role = 'admin';

-- TOTP 2FA (mandatory): secret is set at first login, enabled once a code is verified.
ALTER TABLE users ADD COLUMN totp_secret TEXT;
ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN totp_failures INTEGER NOT NULL DEFAULT 0;
