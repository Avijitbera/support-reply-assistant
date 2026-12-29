// Offline triage engine. Keep the routing decisions aligned with main.py.
const rules = [
  ["safety", /burning|smoke|sparks?|electric shock|fire hazard|overheat/is],
  ["sensitive", /aadhaa?r|aadhar|passport|national id|identity document/is],
  ["conduct", /rude|behaviour|behavior|extra in cash|bribe/is],
  ["complaint", /consumer forum|third visit|third mail|very disappointed|again.*leak|leaking again/is],
  ["cancel", /\bcancel\b|cancellation/is],
  ["refund", /\brefund\b|money back/is],
  ["vendor", /invoice.*payment|payment reminder|accounts,.*pvt/is],
  ["sales", /partnership|our.*platform|demo|cut your ticket volume/is],
  ["installation", /installation|install.*new/is],
  ["service_status", /\bstatus\b|technician|service date|service visit|visit|scheduled|kab|update|when.*service/is],
];
const routes = {
  safety: ["urgent_human_review", "Potential appliance safety incident; alert the safety team."],
  sensitive: ["human_review", "Sensitive identity information; use the approved secure process."],
  conduct: ["human_review", "Technician conduct or payment allegation; investigate."],
  complaint: ["human_review", "Repeated repair or dissatisfied customer; coordinate a human response."],
  cancel: ["human_review", "Cancellation requires authorization and a live system update."],
  refund: ["human_review", "No refund ledger is available; verify with the refund team."],
  vendor: ["route_other", "Supplier payment query; route to accounts payable."],
  sales: ["route_other", "Sales outreach; route to the appropriate queue."],
  installation: ["human_review", "New installation needs booking policy and eligibility checks."],
  unknown: ["human_review", "Intent is unclear; an agent should review."],
};

export function classify(text) {
  return rules.find(([, pattern]) => pattern.test(text))?.[0] ?? "unknown";
}
export function ticketIds(text) {
  return [...new Set([...text.matchAll(/\bSR[\s-]*(\d{4,8})\b/gi)].map(m => "SR-" + m[1]))];
}
function scheduledReply(ticket) {
  const day = ticket.visit_date;
  const slot = ticket.slot;
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      typeof slot !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d-(?:[01]\d|2[0-3]):[0-5]\d$/.test(slot)) return null;
  const d = new Date(day + "T00:00:00Z");
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== day) return null;
  const month = d.toLocaleString("en-GB", { month: "long", timeZone: "UTC" });
  return `The service record lists a visit on ${day.slice(8)} ${month} ${day.slice(0, 4)}, ${slot}. Your support team can verify the latest schedule.`;
}
export function processInbox(data) {
  const tickets = new Map();
  for (const ticket of data.open_tickets_export.tickets) {
    const key = ticket.ticket.toUpperCase();
    if (tickets.has(key)) throw new Error("Duplicate ticket");
    tickets.set(key, ticket);
  }
  const messages = [...data.inbox].sort((a, b) => Date.parse(a.received) - Date.parse(b.received));
  if (new Set(messages.map(m => m.id)).size !== messages.length) throw new Error("Duplicate message");
  const previous = new Map();
  return messages.map(message => {
    const text = (message.subject ?? "") + "\n" + (message.body ?? "");
    const intent = classify(text);
    const ids = ticketIds(text);
    const tid = ids.length === 1 ? ids[0] : null;
    const result = {
      message_id: message.id, intent, ticket_id: tid,
      action: "human_review", reason: "", draft: null,
      prior_message_ids: [...(previous.get(tid) ?? [])],
      ticket_snapshot_at: tickets.has(tid) ? data.open_tickets_export.exported_at : null,
    };
    const finish = (action, reason, draft = null) => Object.assign(result, { action, reason, draft });
    if (routes[intent]) finish(...routes[intent]);
    else if (ids.length > 1) finish("human_review", "Multiple ticket references; verify which one applies.");
    else if (!tid) finish("human_review", "No complete ticket reference; request the correct ID after review.");
    else if (!tickets.has(tid)) finish("human_review", "Ticket not found in the snapshot; verify the reference.");
    else if (result.prior_message_ids.length) finish("human_review", "Follow-up on the same ticket; coordinate with the existing conversation.");
    else {
      const ticket = tickets.get(tid);
      const draft = ticket.status === "scheduled" ? scheduledReply(ticket) : null;
      if (draft) finish("draft_for_review", "Scheduled in the supplied snapshot; verify live before sending.", draft);
      else if (ticket.status === "awaiting_part" && !ticket.visit_date)
        finish("draft_for_review", "Part pending in snapshot; no visit date is available.",
          "Your service record shows that a part is pending. There is no visit date listed in this record.");
      else if (ticket.status === "unassigned") finish("human_review", "No technician or visit is listed; check with dispatch.");
      else finish("human_review", "Status is closed, incomplete, or unsupported; verify in the live system.");
    }
    for (const id of ids) previous.set(id, [...(previous.get(id) ?? []), message.id]);
    return result;
  });
}

// Sample-only view. Avoid exposing raw identity or contact numbers in the UI/API.
function redact(text) {
  return text.replace(/\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g, "[identity number redacted]")
    .replace(/\+?\d[\d ()-]{8,}\d/g, "[phone redacted]");
}
export function reviewInbox(data) {
  const results = processInbox(data);
  const messages = new Map(data.inbox.map(m => [m.id, m]));
  const tickets = new Map(data.open_tickets_export.tickets.map(t => [t.ticket.toUpperCase(), t]));
  return results.map(result => ({
    ...result,
    subject: redact(messages.get(result.message_id).subject ?? ""),
    body: redact(messages.get(result.message_id).body ?? ""),
    received: messages.get(result.message_id).received,
    ticket: tickets.get(result.ticket_id) ?? null,
  }));
}
