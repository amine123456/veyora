import { query, transaction } from "./db.js";

const VALID_STATUSES = new Set(["open", "awaiting_reply", "resolved", "closed"]);
const VALID_CATEGORIES = new Set(["general", "account", "billing", "technical", "abuse"]);
const VALID_PRIORITIES = new Set(["low", "normal", "high", "urgent"]);
const MAX_TICKETS_PER_CLIENT = 50;

export async function createTicket(username, { subject, category, body }) {
  return transaction(async (tx) => {
    const { rows: [{ count }] } = await tx.query(
      "SELECT count(*)::int AS count FROM tickets WHERE username = $1 AND status IN ('open','awaiting_reply')",
      [username],
    );
    if (count >= MAX_TICKETS_PER_CLIENT) {
      const err = new Error("You have too many open tickets. Please close or wait for existing ones.");
      err.code = "TOO_MANY_TICKETS";
      throw err;
    }
    const { rows: [ticket] } = await tx.query(
      `INSERT INTO tickets (username, subject, category)
       VALUES ($1, $2, $3) RETURNING *`,
      [username, subject, category || "general"],
    );
    await tx.query(
      `INSERT INTO ticket_messages (ticket_id, sender, body)
       VALUES ($1, 'customer', $2)`,
      [ticket.id, body],
    );
    return ticket;
  });
}

export async function listTickets(username, { limit = 25, offset = 0 } = {}) {
  const { rows } = await query(
    `SELECT t.id, t.subject, t.category, t.status, t.priority, t.created_at, t.updated_at,
            (SELECT count(*)::int FROM ticket_messages m WHERE m.ticket_id = t.id) AS message_count
     FROM tickets t
     WHERE t.username = $1
     ORDER BY t.updated_at DESC
     LIMIT $2 OFFSET $3`,
    [username, limit, offset],
  );
  return rows;
}

export async function getTicket(ticketId, username) {
  const { rows: [ticket] } = await query(
    "SELECT * FROM tickets WHERE id = $1 AND username = $2",
    [ticketId, username],
  );
  return ticket ?? null;
}

export async function getTicketMessages(ticketId) {
  const { rows } = await query(
    "SELECT id, sender, body, created_at FROM ticket_messages WHERE ticket_id = $1 ORDER BY created_at ASC",
    [ticketId],
  );
  return rows;
}

export async function addCustomerReply(ticketId, username, body) {
  return transaction(async (tx) => {
    const { rows: [ticket] } = await tx.query(
      "SELECT id, status FROM tickets WHERE id = $1 AND username = $2 FOR UPDATE",
      [ticketId, username],
    );
    if (!ticket) return null;
    if (ticket.status === "closed") {
      const err = new Error("This ticket is closed.");
      err.code = "TICKET_CLOSED";
      throw err;
    }
    await tx.query(
      "INSERT INTO ticket_messages (ticket_id, sender, body) VALUES ($1, 'customer', $2)",
      [ticketId, body],
    );
    await tx.query(
      "UPDATE tickets SET status = 'open', updated_at = now() WHERE id = $1",
      [ticketId],
    );
    return { ok: true };
  });
}

// --- Admin operations ---

export async function listAllTickets({ status, limit = 50, offset = 0 } = {}) {
  const conditions = [];
  const params = [];
  if (status && VALID_STATUSES.has(status)) {
    params.push(status);
    conditions.push(`t.status = $${params.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT t.*, c.email,
            (SELECT count(*)::int FROM ticket_messages m WHERE m.ticket_id = t.id) AS message_count
     FROM tickets t
     JOIN clients c ON c.username = t.username
     ${where}
     ORDER BY
       CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
       t.updated_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return rows;
}

export async function getTicketAdmin(ticketId) {
  const { rows: [ticket] } = await query(
    `SELECT t.*, c.email
     FROM tickets t
     JOIN clients c ON c.username = t.username
     WHERE t.id = $1`,
    [ticketId],
  );
  return ticket ?? null;
}

export async function addAdminReply(ticketId, body) {
  return transaction(async (tx) => {
    const { rows: [ticket] } = await tx.query(
      "SELECT id, status FROM tickets WHERE id = $1 FOR UPDATE",
      [ticketId],
    );
    if (!ticket) return null;
    await tx.query(
      "INSERT INTO ticket_messages (ticket_id, sender, body) VALUES ($1, 'admin', $2)",
      [ticketId, body],
    );
    await tx.query(
      "UPDATE tickets SET status = 'awaiting_reply', updated_at = now() WHERE id = $1",
      [ticketId],
    );
    return { ok: true };
  });
}

export async function updateTicketStatus(ticketId, status) {
  if (!VALID_STATUSES.has(status)) throw new Error(`Invalid status: ${status}`);
  const { rows: [ticket] } = await query(
    "UPDATE tickets SET status = $2, updated_at = now() WHERE id = $1 RETURNING *",
    [ticketId, status],
  );
  return ticket ?? null;
}

export async function updateTicketPriority(ticketId, priority) {
  if (!VALID_PRIORITIES.has(priority)) throw new Error(`Invalid priority: ${priority}`);
  const { rows: [ticket] } = await query(
    "UPDATE tickets SET priority = $2, updated_at = now() WHERE id = $1 RETURNING *",
    [ticketId, priority],
  );
  return ticket ?? null;
}

export async function ticketStats() {
  const { rows: [stats] } = await query(
    `SELECT
       count(*) FILTER (WHERE status = 'open')::int AS open,
       count(*) FILTER (WHERE status = 'awaiting_reply')::int AS awaiting_reply,
       count(*) FILTER (WHERE status = 'resolved')::int AS resolved,
       count(*) FILTER (WHERE status = 'closed')::int AS closed
     FROM tickets`,
  );
  return stats;
}
