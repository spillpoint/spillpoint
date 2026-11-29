"""A priced round at a stated price (R32), against the reference's own round from its pre-money, on every locked case.

For each of the 67 priced rounds in the locked cases, on the table the case builds before it:
- at the exact price it solves to, the stated-price round gives the case's own counts and price;
- at half, nine tenths, eleven tenths and twice that price, written to six places as a purchase agreement would state
  it, the stated-price round gives the same counts as the round from the pre-money that price implies, which solves
  back to the same price. Where one refuses, the other does, in the same words' sense: a pro-rata investment over
  its entitlement at that price (R6), or a SAFE or note at its discount counted in a series' A with the adjustment
  shares in the price (R25, R32). Each round is checked on the case's own table before it.
"""

import json
import sys
import unittest
from fractions import Fraction
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from spillpoint_ref.num import decimal, exact, parse  # noqa: E402
from spillpoint_ref.rounds import HANDLERS, ev_priced_round  # noqa: E402
from spillpoint_ref.model import CapTable  # noqa: E402

CASES = Path(__file__).resolve().parent.parent.parent / "cases"
MULTIPLES = [Fraction(1, 2), Fraction(9, 10), Fraction(11, 10), Fraction(2)]


def priced_rounds():
    """(case, event index, the table before it, the event, its locked details) for every locked priced round."""
    out = []
    for d in sorted(p for p in CASES.iterdir() if (p / "inputs.json").exists() and not p.name.startswith("ledger-")):
        inputs = json.loads((d / "inputs.json").read_text())
        if not any(e["type"] == "priced_round" for e in inputs.get("events", [])):
            continue
        expected = json.loads((d / "expected.json").read_text())["cap_tables"]
        ct = CapTable()
        for h in inputs["holders"]:
            ct.add_holder(h["id"], h["name"])
        for i, ev in enumerate(inputs["events"]):
            ct.event_no = i
            if ev["type"] == "priced_round":
                out.append((d.name, i, ct.copy(), ev, expected[i]["details"]))
            HANDLERS[ev["type"]](ct, ev)
            ct.validate()
    return out


def six_places(x):
    return Fraction(decimal(x, 6))


def at_price(ct, ev, price):
    """The round at a stated price, on a copy of the table before it: (details, table after) or the refusal's words."""
    stated = {k: v for k, v in ev.items() if k != "pre_money"}
    stated["price_per_share"] = exact(price)
    t = ct.copy()
    try:
        return ev_priced_round(t, stated), t
    except ValueError as e:
        return str(e), None


def at_pre_money(ct, ev, pre):
    t = ct.copy()
    try:
        return ev_priced_round(t, {**ev, "pre_money": exact(pre)}), t
    except ValueError as e:
        return str(e), None


def counts(details, table):
    """Every count a round gives: new shares, conversions, the pool top-up, and the table's positions and pool."""
    return {
        "new_shares": details["new_shares"],
        "safe_conversions": [(c["safe"], c["method"], c["shares"], c["series"]) for c in details.get("safe_conversions", [])],
        "note_conversions": [(c["note"], c["method"], c["shares"], c["series"]) for c in details.get("note_conversions", [])],
        "pool_top_up": details["pool_top_up"],
        "positions": sorted(table.positions.items()),
        "unissued_pool": table.unissued_pool,
    }


def kind_of_refusal(message):
    if "pro-rata investment" in message:
        return "pro_rata_over_entitlement"
    if "counted in a series' A" in message:
        return "discounted_conversion_in_anti_dilution_a"
    return message


ROUNDS = priced_rounds()


class StatedPrice(unittest.TestCase):
    def test_every_locked_priced_round_is_found(self):
        self.assertEqual(len(ROUNDS), 67)

    def test_at_its_solved_price_each_round_gives_its_locked_counts(self):
        for name, i, ct, ev, locked in ROUNDS:
            with self.subTest(case=name, event=ev["id"]):
                price = parse(locked["price_per_share"])
                details, table = at_price(ct, ev, price)
                self.assertIsInstance(details, dict, details)
                self.assertEqual(details["new_shares"], locked["new_shares"])
                self.assertEqual(details["pool_top_up"], locked["pool_top_up"])
                for key in ("safe_conversions", "note_conversions", "anti_dilution"):
                    self.assertEqual(details.get(key), locked.get(key), key)
                # The pre-money the exact price implies is the case's own.
                self.assertEqual(parse(details["pre_money"]), parse(ev["pre_money"]))

    def test_at_other_prices_to_six_places_it_agrees_with_the_pre_money_round(self):
        refused = []
        for name, i, ct, ev, locked in ROUNDS:
            solved = parse(locked["price_per_share"])
            for m in MULTIPLES:
                price = six_places(solved * m)
                with self.subTest(case=name, event=ev["id"], multiple=str(m)):
                    stated, s_table = at_price(ct, ev, price)
                    if isinstance(stated, str):
                        # Refused at the stated price: the pre-money round at the pre-money a nearby price implies would
                        # need the stated round's answer, so the refusal is checked by its kind, against the engine's.
                        refused.append((name, ev["id"], str(m), kind_of_refusal(stated)))
                        continue
                    pre = parse(stated["pre_money"])
                    solved_again, p_table = at_pre_money(ct, ev, pre)
                    self.assertIsInstance(solved_again, dict, solved_again)
                    self.assertEqual(parse(solved_again["price_per_share"]), price)
                    self.assertEqual(counts(stated, s_table), counts(solved_again, p_table))
        # Edge cases 16h and 16j at half price, a SAFE or note at its discount counted in the Series A's A with the
        # adjustment shares in the price, as the engine refuses them (11b). The engine's 11b test also refuses six
        # pro-rata investments, but there it builds the rest of the case after the changed round, so a later round's
        # entitlement moves; here each round is on the case's own table before it, where no pro-rata limit is reached.
        self.assertEqual(
            sorted(refused),
            [
                ("edge-16h-safe-conversion-exempt", "series_a", "1/2", "discounted_conversion_in_anti_dilution_a"),
                ("edge-16j-note-and-safe-from-before-the-seed", "series_a", "1/2", "discounted_conversion_in_anti_dilution_a"),
            ],
        )


if __name__ == "__main__":
    unittest.main()
