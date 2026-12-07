-- Support tickets with threaded messages.

CREATE TABLE tickets (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username    text NOT NULL REFERENCES clients (username) ON DELETE CASCADE,
  subject     text NOT NULL CHECK (length(subject) BETWEEN 1 AND 200),
  category    text NOT NULL DEFAULT 'general' CHECK (category IN ('general','account','billing','technical','abuse')),
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open','awaiting_reply','resolved','closed')),
  priority    text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tickets_username ON tickets (username, created_at DESC);
CREATE INDEX tickets_status   ON tickets (status, updated_at DESC);

CREATE TABLE ticket_messages (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id   uuid NOT NULL REFERENCES tickets (id) ON DELETE CASCADE,
  sender      text NOT NULL CHECK (sender IN ('customer','admin','system')),
  body        text NOT NULL CHECK (length(body) BETWEEN 1 AND 8000),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ticket_messages_ticket ON ticket_messages (ticket_id, created_at ASC);
