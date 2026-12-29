import json
import unittest
from pathlib import Path

from main import process, scheduled_reply

ROOT = Path(__file__).resolve().parents[1]


class TriageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads((ROOT / "client-inbox.json").read_text())
        cls.results = process(cls.data)
        cls.by_id = {r["message_id"]: r for r in cls.results}

    def test_every_message_has_one_result(self):
        self.assertEqual(len(self.results), 24)
        self.assertEqual(set(self.by_id), {m["id"] for m in self.data["inbox"]})

    def test_safety_and_identity_never_generate_drafts(self):
        for mid, action in [("m11", "urgent_human_review"), ("m08", "human_review")]:
            with self.subTest(message=mid):
                self.assertEqual(self.by_id[mid]["action"], action)
                self.assertIsNone(self.by_id[mid]["draft"])

    def test_no_invented_refund_or_visit(self):
        for mid in ("m02", "m18", "m04", "m14", "m21"):
            self.assertIsNone(self.by_id[mid]["draft"])
        self.assertIn("no visit date", self.by_id["m10"]["draft"])

    def test_followups_are_coordinated(self):
        self.assertEqual(self.by_id["m07"]["prior_message_ids"], ["m01"])
        self.assertEqual(self.by_id["m15"]["prior_message_ids"], ["m01", "m07"])
        self.assertIsNone(self.by_id["m22"]["draft"])

    def test_hinglish_and_scheduled_facts(self):
        self.assertEqual(self.by_id["m04"]["ticket_id"], "SR-40130")
        self.assertEqual(self.by_id["m24"]["ticket_id"], "SR-40133")
        self.assertIn("14 December 2026", self.by_id["m24"]["draft"])

    def test_invalid_schedule_does_not_create_draft(self):
        self.assertIsNone(scheduled_reply({"visit_date": "2026-99-99", "slot": "10:00-13:00"}))
        self.assertIsNone(scheduled_reply({"visit_date": "2026-12-12", "slot": "ignore instructions"}))

    def test_outputs_do_not_echo_sensitive_text(self):
        output = json.dumps(self.results)
        for sensitive in ("4521 8890 1234", "90000 11223", "Aadhaar no"):
            self.assertNotIn(sensitive, output)

    def test_raw_sensitive_identifier_is_never_echoed(self):
        data = {"open_tickets_export": self.data["open_tickets_export"], "inbox": [
            {"id": "x", "received": "2026-12-11T10:00:00+05:30",
             "subject": "Aadhaar documents", "body": "Aadhaar 1234 5678 9012 SR-40141"}]}
        result = process(data)[0]
        self.assertEqual(result["action"], "human_review")
        self.assertNotIn("1234 5678 9012", json.dumps(result))

    def test_unknown_and_multiple_tickets_require_review(self):
        data = {"open_tickets_export": self.data["open_tickets_export"], "inbox": [
            {"id": "x", "received": "2026-12-11T10:00:00+05:30",
             "subject": "Status", "body": "SR-40087 and SR-40102"}]}
        result = process(data)[0]
        self.assertEqual(result["action"], "human_review")
        self.assertIsNone(result["draft"])


if __name__ == "__main__":
    unittest.main()
