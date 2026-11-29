"""The checks' fixtures (11g): `cases/ledger-05-checks`, worked out through check_recorded_round.

- Each base is a locked case recorded as issued, as ledger-04 is Millrace's, and its last table is that case's: exactly
  for edge cases 14a and 15, whose prices are exact to the cent; each price to six places for 16a (C16's price_places).
- The band at "2.50", "2.5000" and "2.500000" on edge case 14a's $5,000,000 purchase, a count at each end within rounding
  and one past it not.
- A later closing: checked at its round's stated price and band, and refused when its round isn't a recorded one (L12).
- An adjusted conversion price steps wherever the whole new-share count does, and rises with the price; its steps are far
  inside half a unit in the sixth place, so checking the band's ends is enough (L14).
- A fixture's steps (C21): one that changes nothing, or names what isn't there, is an error.
"""

import json
import math
import sys
import unittest
from fractions import Fraction
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import spillpoint_ref.ledger as ledger  # noqa: E402
from spillpoint_ref.ledger import apply_change, band, build_ledger, check_purchases, work_out  # noqa: E402
from spillpoint_ref.num import decimal, parse  # noqa: E402

CASES = Path(__file__).resolve().parent.parent.parent / "cases"
FOLDER = CASES / "ledger-05-checks"
BASES = {p.name: json.loads(p.read_text()) for p in sorted((FOLDER / "bases").glob("*.json"))}


def same_table(test, mine, locked, places=None):
    """As C16 compares a package: holders, classes and positions in no order, seniority in order; with `places`, each
    price rounded to that many places, half up, every count exact."""
    rounded = (lambda v: None if v is None else Fraction(decimal(parse(v), places))) if places else (lambda v: None if v is None else parse(v))
    terms = lambda s: {
        **{k: s[k] for k in ("id", "name", "kind", "participation", "anti_dilution", "anti_dilution_a") if k in s},
        **({"strike": parse(s["strike"])} if "strike" in s else {}),
        **(
            {"original_issue_price": rounded(s["original_issue_price"]), "conversion_price": rounded(s["conversion_price"]),
             "preference_multiple": parse(s["preference_multiple"]), "cap_multiple": None if s.get("cap_multiple") is None else parse(s["cap_multiple"])}
            if s["kind"] == "preferred" else {}
        ),
    }
    test.assertEqual(sorted(h["id"] for h in mine["holders"]), sorted(h["id"] for h in locked["holders"]))
    test.assertEqual(sorted((terms(s) for s in mine["securities"]), key=lambda s: s["id"]), sorted((terms(s) for s in locked["securities"]), key=lambda s: s["id"]))
    test.assertEqual(sorted((p["holder"], p["security"], p["shares"]) for p in mine["positions"]), sorted((p["holder"], p["security"], p["shares"]) for p in locked["positions"]))
    test.assertEqual(mine["seniority"], locked["seniority"])
    test.assertEqual(mine["unissued_pool"], locked["unissued_pool"])
    test.assertEqual(mine.get("unconverted_safes", []), locked["unconverted_safes"])


def table_before(inputs, round_id):
    """The ledger's own table before a recorded round, as the check is given it."""
    seen = {}
    real = ledger.check_recorded_round

    def keep(before, ev, holders, pool):
        seen[ev["id"]] = before.copy()
        return real(before, ev, holders, pool)

    ledger.check_recorded_round = keep
    try:
        build_ledger(inputs)
    finally:
        ledger.check_recorded_round = real
    return seen[round_id], next(e for e in inputs["events"] if e["id"] == round_id)


class Bases(unittest.TestCase):
    def test_each_base_ends_on_its_locked_cases_table(self):
        for name, inputs in BASES.items():
            with self.subTest(name):
                mine = build_ledger(inputs)[-1]["cap_table"]
                locked = json.loads((CASES / inputs["locked_case"] / "expected.json").read_text())["cap_tables"][-1]["cap_table"]
                same_table(self, mine, locked, inputs.get("price_places"))

    def test_14a_and_15_check_clean_and_16a_only_within_rounding(self):
        # 14a and 15 price their Series A at exactly $2.50, so every count and the pre-money are exact. 16a's Series B, to
        # six places, gives two differences, each within rounding: Series A's conversion price and the pre-money.
        found = {name: [w for t in build_ledger(inputs) for w in t["warnings"]] for name, inputs in BASES.items()}
        self.assertEqual(found["edge-14a-pool-top-up.json"], [])
        self.assertEqual(found["edge-15-safe-discount-beats-cap.json"], [])
        self.assertEqual([(w["code"], w["subject"], w.get("within_rounding")) for w in found["edge-16a-broad-based.json"]],
                         [("recorded_differs", "series_a", True), ("recorded_differs", "series_b", True)])


class TheBandOnFiveMillion(unittest.TestCase):
    """Edge case 14a's $5,000,000 at $2.50 is 2,000,000 shares. The band the price's written places allow."""

    def counts(self, text, shares):
        ev = {"id": "series_a", "price_per_share": text, "purchases": [{"lot": "pa-1", "holder": "x", "amount": "5000000", "shares": shares}]}
        w = check_purchases(ev, text, {"x": "Investor X"})
        return w[0].get("within_rounding", False) if w else "same"

    def test_written_to_the_cent(self):
        # "2.50" is $2.495 to $2.505: $5,000,000 buys 1,996,007 to 2,004,008.
        self.assertEqual([self.counts("2.50", n) for n in (1996006, 1996007, 2000000, 2004008, 2004009)], [False, True, "same", True, False])

    def test_written_to_four_places(self):
        # "2.5000" is $2.49995 to $2.50005: 1,999,960 to 2,000,040. A thousand over isn't within it.
        self.assertEqual([self.counts("2.5000", n) for n in (1999959, 1999960, 2000040, 2000041, 2001000)], [False, True, True, False, False])

    def test_written_to_six_places(self):
        # "2.500000" is $2.4999995 to $2.5000005: 1,999,999 to 2,000,000.
        self.assertEqual([self.counts("2.500000", n) for n in (1999998, 1999999, 2000000, 2000001)], [False, True, "same", False])

    def test_the_price_it_names_is_inside_the_band(self):
        # 1,999,999 shares for $5,000,000 is $2.50000125 a share, outside "2.500000"'s band; $2.5000005, its high end, gives
        # them too, and is the price the words name (11g).
        ev = {"id": "series_a", "purchases": [{"lot": "pa-1", "holder": "x", "amount": "5000000", "shares": 1999999}]}
        self.assertIn("such as $2.5000005, it buys 1,999,999", check_purchases(ev, "2.500000", {"x": "Investor X"})[0]["text"])


class LaterClosing(unittest.TestCase):
    def closing(self, round_id="series_a", price=None, shares=400000):
        inputs = json.loads(json.dumps(BASES["edge-14a-pool-top-up.json"]))
        if price:
            next(e for e in inputs["events"] if e["id"] == "series_a")["price_per_share"] = price
        inputs["holders"].append({"id": "investor_z", "name": "Investor Z", "kind": "organization"})
        inputs["events"].append({"id": "closing_2", "date": "2023-08-15", "type": "later_closing", "round": round_id,
                                 "purchases": [{"lot": "pa-2", "holder": "investor_z", "amount": "1000000", "shares": shares}]})
        return build_ledger(inputs)[-1]

    def test_its_shares_are_the_rounds_series_and_change_no_pool(self):
        t = self.closing()
        self.assertEqual(t["warnings"], [])
        self.assertEqual(t["movements"], [{"lot": "pa-2", "holder": "investor_z", "security": "series_a", "shares": 400000, "after": 400000}])
        self.assertEqual((t["pool_change"], t["cap_table"]["unissued_pool"]), (0, 1500000))

    def test_checked_at_its_rounds_price_and_band(self):
        # "2.50" allows 399,201 to 400,801 for $1,000,000; "2.500000" allows only 400,000.
        self.assertEqual([w.get("within_rounding") for w in self.closing(shares=400801)["warnings"]], [True])
        self.assertEqual([w.get("within_rounding") for w in self.closing(shares=400802)["warnings"]], [None])
        self.assertEqual([w.get("within_rounding") for w in self.closing(price="2.500000", shares=400001)["warnings"]], [None])

    def test_refused_when_its_round_isnt_a_recorded_one(self):
        with self.assertRaisesRegex(ValueError, r"grants isn't a recorded round \(L12\)"):
            self.closing(round_id="grants")


class AdjustedConversionPriceSteps(unittest.TestCase):
    """CP2 = CP1 × (A + B) ÷ (A + C) steps wherever C, the whole new shares, does: each share fewer raises it by about
    A × (CP1 − the price) ÷ (A + C)², and between steps it rises with the price. Across the band it rises, and no step is
    near half a unit in the sixth place, so the prices it gives fill the band's ends' range to within its rounding (L14)."""

    def walk(self, inputs, round_id, samples=60):
        before, ev = table_before(inputs, round_id)
        lo, hi, _ = band(ev["price_per_share"])
        out = []
        for k in range(samples + 1):
            details, _ = work_out(before, ev, lo + (hi - lo) * k / samples)
            a = details["anti_dilution"][0]
            out.append((a["C"], parse(a["cp2"])))
        return out

    def check(self, inputs, round_id, step_under):
        walk = self.walk(inputs, round_id)
        cps = [cp for _, cp in walk]
        self.assertEqual(cps, sorted(cps), "rises with the price")
        self.assertGreater(len({c for c, _ in walk}), 1, "the new-share count steps inside the band")
        self.assertLess(max(b - a for a, b in zip(cps, cps[1:])), step_under)
        self.assertLess(max(b - a for a, b in zip(cps, cps[1:])), Fraction(1, 2_000_000))

    def test_16a(self):
        # Steps of about 9 × 10⁻⁸ here.
        self.check(BASES["edge-16a-broad-based.json"], "series_b", Fraction(1, 10**7))

    def test_millrace_recorded(self):
        # Steps of about 2 × 10⁻⁸ in Millrace's Series B.
        self.check(json.loads((CASES / "ledger-04-millrace-recorded" / "inputs.json").read_text()), "series_b", Fraction(3, 10**8))


class FixtureSteps(unittest.TestCase):
    base = BASES["edge-14a-pool-top-up.json"]

    def test_set_adds_an_arrays_next_item_and_changes_a_field(self):
        out = apply_change(self.base, [{"op": "set", "path": "holders[4]", "value": {"id": "z", "name": "Z"}},
                                       {"op": "set", "path": "events.series_a.purchases[0].shares", "value": 2000001}])
        self.assertEqual(out["holders"][-1]["id"], "z")
        self.assertEqual(out["events"][-1]["purchases"][0]["shares"], 2000001)
        self.assertEqual(self.base["events"][-1]["purchases"][0]["shares"], 2000000, "the base is left as it was")

    def test_a_step_that_changes_nothing_or_names_what_isnt_there_is_an_error(self):
        for step in ({"op": "set", "path": "events.series_a.price_per_share", "value": "2.50"},
                     {"op": "set", "path": "holders[9]", "value": {}},
                     {"op": "set", "path": "events.series_c.date", "value": "2024-01-01"},
                     {"op": "remove", "path": "events.series_a.conversion_prices"},
                     {"op": "insert_after", "event": "series_c", "new": {}},
                     {"op": "move_after", "event": "grants", "after": "series_c"}):
            with self.subTest(step):
                with self.assertRaises(ValueError):
                    apply_change(self.base, [step])


class Fixtures(unittest.TestCase):
    def test_each_says_which_side_of_the_band_it_is_on(self):
        expected = json.loads((FOLDER / "expected.json").read_text())["fixtures"]
        for name, fx in ((p.name, json.loads(p.read_text())) for p in sorted((FOLDER / "fixtures").glob("*.json"))):
            with self.subTest(name):
                inside = "Inside the band" in fx["about"]
                self.assertNotEqual(inside, "Outside the band" in fx["about"])
                # The fixture's own difference, not the base's: the base's within-rounding pre-money stays in 16a's.
                own = [w for w in expected[name]["warnings"] if not (w["subject"] == "series_b" and "pre-money" in w["text"])]
                self.assertEqual([w.get("within_rounding", False) for w in own], [inside])


if __name__ == "__main__":
    unittest.main()
