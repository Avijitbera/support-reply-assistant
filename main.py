"""Offline support triage. Drafts require an agent to verify identity and live facts."""
import argparse
import json
import re
from collections import Counter
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
TICKET = re.compile(r"\bSR[\s-]*(\d{4,8})\b", re.I)


def classify(text):
    """Conservative routing rules, ordered from highest to lowest priority."""
    rules = [
        ("safety", r"burning|smoke|sparks?|electric shock|fire hazard|overheat"),
        ("sensitive", r"aadhaa?r|aadhar|passport|national id|identity document"),
        ("conduct", r"rude|behaviour|behavior|extra in cash|bribe"),
        ("complaint", r"consumer forum|third visit|third mail|very disappointed|again.*leak|leaking again"),
        ("cancel", r"\bcancel\b|cancellation"),
        ("refund", r"\brefund\b|money back"),
        ("vendor", r"invoice.*payment|payment reminder|accounts,.*pvt"),
        ("sales", r"partnership|our.*platform|demo|cut your ticket volume"),
        ("installation", r"installation|install.*new"),
        ("service_status", r"\bstatus\b|technician|service date|service visit|visit|scheduled|kab|update|when.*service"),
    ]
    for intent, pattern in rules:
        if re.search(pattern, text, re.I | re.S):
            return intent
    return "unknown"


def ticket_ids(text):
    return list(dict.fromkeys("SR-" + n for n in TICKET.findall(text)))


def scheduled_reply(ticket):
    """Use only validated schedule fields from the supplied snapshot."""
    try:
        day = date.fromisoformat(ticket["visit_date"])
        slot = ticket["slot"]
        if not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d-(?:[01]\d|2[0-3]):[0-5]\d", slot):
            return None
        return f"The service record lists a visit on {day:%d %B %Y}, {slot}. Your support team can verify the latest schedule."
    except (KeyError, TypeError, ValueError):
        return None


def decide(message, tickets, previous, exported_at):
    text = message.get("subject", "") + "\n" + message.get("body", "")
    intent = classify(text)
    ids = ticket_ids(text)
    tid = ids[0] if len(ids) == 1 else None
    result = {
        "message_id": message["id"], "intent": intent, "ticket_id": tid,
        "action": "human_review", "reason": "", "draft": None,
        "prior_message_ids": list(previous.get(tid, [])) if tid else [],
        "ticket_snapshot_at": exported_at if tid in tickets else None,
    }

    def finish(action, reason, draft=None):
        result.update(action=action, reason=reason, draft=draft)
        return result

    routes = {
        "safety": ("urgent_human_review", "Potential appliance safety incident; alert the safety team."),
        "sensitive": ("human_review", "Sensitive identity information; use the approved secure process."),
        "conduct": ("human_review", "Technician conduct or payment allegation; investigate."),
        "complaint": ("human_review", "Repeated repair or dissatisfied customer; coordinate a human response."),
        "cancel": ("human_review", "Cancellation requires authorization and a live system update."),
        "refund": ("human_review", "No refund ledger is available; verify with the refund team."),
        "vendor": ("route_other", "Supplier payment query; route to accounts payable."),
        "sales": ("route_other", "Sales outreach; route to the appropriate queue."),
        "installation": ("human_review", "New installation needs booking policy and eligibility checks."),
        "unknown": ("human_review", "Intent is unclear; an agent should review."),
    }
    if intent in routes:
        return finish(*routes[intent])
    if len(ids) > 1:
        return finish("human_review", "Multiple ticket references; verify which one applies.")
    if not tid:
        return finish("human_review", "No complete ticket reference; request the correct ID after review.")
    if tid not in tickets:
        return finish("human_review", "Ticket not found in the snapshot; verify the reference.")
    if result["prior_message_ids"]:
        return finish("human_review", "Follow-up on the same ticket; coordinate with the existing conversation.")
    ticket = tickets[tid]
    status = ticket.get("status")
    if status == "scheduled":
        draft = scheduled_reply(ticket)
        if draft:
            return finish("draft_for_review", "Scheduled in the supplied snapshot; verify live before sending.", draft)
    if status == "awaiting_part" and not ticket.get("visit_date"):
        return finish("draft_for_review", "Part pending in snapshot; no visit date is available.",
                      "Your service record shows that a part is pending. There is no visit date listed in this record.")
    if status == "unassigned":
        return finish("human_review", "No technician or visit is listed; check with dispatch.")
    return finish("human_review", "Status is closed, incomplete, or unsupported; verify in the live system.")


def process(data):
    exported = data["open_tickets_export"]
    tickets = {}
    for ticket in exported["tickets"]:
        key = ticket["ticket"].upper()
        if key in tickets:
            raise ValueError(f"Duplicate ticket in export: {key}")
        tickets[key] = ticket
    messages = sorted(data["inbox"], key=lambda m: datetime.fromisoformat(m["received"]))
    if len({m["id"] for m in messages}) != len(messages):
        raise ValueError("Duplicate message IDs")
    previous = {}
    results = []
    for message in messages:
        results.append(decide(message, tickets, previous, exported["exported_at"]))
        ids = ticket_ids(message.get("subject", "") + "\n" + message.get("body", ""))
        for tid in ids:
            previous.setdefault(tid, []).append(message["id"])
    return results


def write_report(results, directory):
    directory.mkdir(parents=True, exist_ok=True)
    (directory / "results.json").write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n")
    counts = Counter(r["action"] for r in results)
    lines = ["# Inbox review", "", "Drafts require identity verification and a live ticket check before sending.", "",
             " | ".join(f"{key}: {value}" for key, value in sorted(counts.items())), "",
             "| Message | Intent | Ticket | Action | Reason |", "|---|---|---|---|---|"]
    for r in results:
        lines.append(f"| {r['message_id']} | {r['intent']} | {r['ticket_id'] or '—'} | {r['action']} | {r['reason']} |")
    lines += ["", "## Drafts", ""]
    for r in results:
        if r["draft"]:
            lines += [f"### {r['message_id']}", "", r["draft"], ""]
    (directory / "report.md").write_text("\n".join(lines) + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=ROOT / "client-inbox.json")
    parser.add_argument("--output", type=Path, default=ROOT / "outputs")
    args = parser.parse_args()
    results = process(json.loads(args.input.read_text()))
    write_report(results, args.output)
    print(f"Processed {len(results)} messages. Review {args.output / 'report.md'}")


if __name__ == "__main__":
    main()
