-- Password reset. Kept separate from the email-verification token so asking for a
-- reset cannot invalidate a pending verification link, or the other way round.
ALTER TABLE clients
  ADD COLUMN reset_token      text,
  ADD COLUMN reset_expires_at timestamptz;

-- Partial, so the many accounts with no reset in flight do not collide on NULL.
CREATE UNIQUE INDEX clients_reset_token ON clients (reset_token) WHERE reset_token IS NOT NULL;
