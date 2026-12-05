-- Money taken from a wallet for a request that is still running.
--
-- An unlocker request reserves its price up front and gives it back unless the page is
-- delivered. That refund happens in a `finally`, which never runs if the process stops
-- first -- and a request may run for up to UNLOCKER_TOTAL_TIMEOUT_MS (8 minutes by
-- default) while shutdown waits only 10 seconds. The customer's money was then simply
-- gone, with nothing recording that it had been held.
--
-- A row here exists only while a request is in flight, so any row still present at
-- startup belongs to a request that died with the process and is refunded then.
CREATE TABLE wallet_holds (
  hold_id    uuid PRIMARY KEY,
  username   text NOT NULL REFERENCES clients(username) ON DELETE CASCADE,
  micros     bigint NOT NULL CHECK (micros > 0),
  reason     text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX wallet_holds_username ON wallet_holds (username);
