import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { processInbox, reviewInbox } from "../lib/triage.mjs";

const data = JSON.parse(readFileSync(new URL("../client-inbox.json", import.meta.url)));
const expected = JSON.parse(readFileSync(new URL("../outputs/results.json", import.meta.url)));

test("Next.js routing matches the checked-in Python results for all 24 messages", () => {
  assert.deepEqual(processInbox(data), expected);
});
test("safety and identity cases have no draft", () => {
  const rows = processInbox(data);
  for (const id of ["m11", "m08"]) {
    const row = rows.find(r => r.message_id === id);
    assert.equal(row.draft, null);
    assert.notEqual(row.action, "draft_for_review");
  }
});
test("review view masks contact and identity numbers", () => {
  const sample = structuredClone(data);
  sample.inbox.find(m => m.id === "m08").body = "Aadhaar 1234 5678 9012";
  sample.inbox.find(m => m.id === "m03").body += " Call +91 90000 11223";
  const rows = JSON.stringify(reviewInbox(sample));
  assert.ok(!rows.includes("1234 5678 9012"));
  assert.ok(!rows.includes("90000 11223"));
});
