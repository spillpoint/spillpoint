"""11o, item 1: the reference writes a name's possessive by the engine's rule (11n2, item 5). A name ending in s after a
lowercase letter takes the apostrophe alone, "Other employees'"; every other name takes "'s". No locked case's expected
text has a possessive of a name ending in s, so none changes.

The engine's own tests check the same inputs (packages/engine/test/ledger.test.ts and breakpoints.test.ts): the ledger's
warning to the letter, and the breakpoint reasons by whose SAFE they name, since the engine words its reasons for
founders (M2d) and the reference's are as they were.

    python3 -m unittest discover reference/tests
"""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from spillpoint_ref import breakpoints  # noqa: E402
from spillpoint_ref.ledger import build_ledger  # noqa: E402
from spillpoint_ref.model import CapTable  # noqa: E402
from spillpoint_ref.waterfall import Waterfall  # noqa: E402
from spillpoint_ref.words import possessive  # noqa: E402


class Possessive(unittest.TestCase):
    def test_the_rule(self):
        self.assertEqual(possessive("Other employees"), "Other employees'")
        self.assertEqual(possessive("Seed Angels"), "Seed Angels'")
        # An s after a capital, a numeral or nothing lowercase is a name of its own: "'s".
        self.assertEqual(possessive("Angel S"), "Angel S's")
        self.assertEqual(possessive("Fund III"), "Fund III's")
        self.assertEqual(possessive("SAFES"), "SAFES's")
        self.assertEqual(possessive("Seed Preferred"), "Seed Preferred's")

    def test_a_ledger_warning_naming_a_holder_ending_in_s(self):
        # The engine's test of 11n2's item 5, on the same ledger: a plan of 100,000 and two grants beyond it.
        ledger = {
            "holders": [{"id": "f", "name": "Founder F"}, {"id": "o", "name": "Other employees"}, {"id": "s", "name": "Angel S"}],
            "plan": {"id": "plan", "name": "Stock Plan", "returns_to_pool": True},
            "events": [
                {"id": "founding", "date": "2020-01-01", "type": "issue", "security": {"id": "common", "name": "Common Stock", "kind": "common"},
                 "issues": [{"holder": "f", "shares": 3000000}]},
                {"id": "plan_adopted", "date": "2020-02-01", "type": "plan_increase", "shares_reserved": 100000},
                {"id": "grants", "date": "2020-03-01", "type": "grant_options",
                 "grants": [{"holder": "o", "shares": 150000, "strike": "0.1"}, {"holder": "s", "shares": 1000, "strike": "0.1"}]},
            ],
        }
        words = [w["text"].split(" options ")[0] for w in build_ledger(ledger)[2]["warnings"] if w["code"] == "over_pool"]
        self.assertEqual(words, ["Other employees' grant of 150,000", "Angel S's grant of 1,000"])

    def test_a_breakpoint_reason_naming_a_holder_ending_in_s(self):
        # A $200,000 post-money SAFE at an $8,000,000 cap beside 6,000,000 common: its Cash-Out Amount paid in full at
        # $200,000, and its switch to the Conversion Amount at $8,000,000.
        wf = Waterfall(CapTable.from_json({
            "holders": [{"id": "founder", "name": "Founder"}, {"id": "angels", "name": "Seed Angels"}],
            "securities": [{"id": "common", "name": "Common Stock", "kind": "common"}],
            "seniority": [],
            "positions": [{"holder": "founder", "security": "common", "shares": 6000000}],
            "unconverted_safes": [{"id": "safe_1", "holder": "angels", "purchase_amount": "200000", "post_money_cap": "8000000"}],
        }), None)
        found = [(x, r["text"].split(" SAFE ")[0]) for x, sa, sb, jumps in breakpoints.find(wf, 0, 20000000, 250000)
                 for r in breakpoints.reasons(wf, x, sa, sb, jumps)]
        self.assertEqual(found, [(200000, "Seed Angels'"), (8000000, "Seed Angels'")])


if __name__ == "__main__":
    unittest.main()
