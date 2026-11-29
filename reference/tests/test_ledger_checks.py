"""The checks' fixtures (11g): `cases/ledger-05-checks`, worked out through check_recorded_round.

- Each base is a locked case recorded as issued, as ledger-04 is Millrace's, and its last table is that case's: exactly
  for edge cases 14a and 15, whose prices are exact to the cent; each price to six places for 16a (C16's price_places).
- The band at "2.50", "2.5000" and "2.500000" on edge case 14a's $5,000,000 purchase, a count at each end within rounding
  and one past it not.
- A later closing: checked at its round's stated price and band, and refused when its round isn't a recorded one (L12).
- A round with later closings, checked on its whole size (L12, L14, 11g): edge case 14a's Series A as a $6,000,000 round in
  two closings checks clean, where on its first closing alone it would warn twice; the round's own comparisons sit on
  its last closing and say a later closing is in them; an unplanned later closing is named as why; edge case 16a's
  Series B in two closings adjusts Series A on the whole; a pre-money SAFE's conversion counts the whole round's pool.
  A round with no later closing checks as before, on its own event.
- A recorded pool counted on the whole shares issued is within rounding (Jordan, 11g review); and an earlier series'
  conversion price counts only the closings within 90 days of the first, a later one getting a warning that its effect
  isn't checked, where the pool and the pre-money count every closing.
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
from spillpoint_ref.ledger import apply_change, band, build_ledger, check_purchases, check_recorded_round, work_out  # noqa: E402
from spillpoint_ref.model import CapTable, safe_from_json  # noqa: E402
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

    def keep(before, ev, holders, pool, later=()):
        seen[ev["id"]] = before.copy()
        return real(before, ev, holders, pool, later)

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


Z = {"id": "investor_z", "name": "Investor Z", "kind": "organization"}


def with_closings(base, closings, change=()):
    """A base ledger, a fixture's change made to it, and later closings added after its last event."""
    inputs = apply_change(BASES[base], list(change)) if change else json.loads(json.dumps(BASES[base]))
    inputs["holders"].append(Z)
    inputs["events"] += closings
    return build_ledger(inputs)


def closing(cid, shares, amount="1000000", holder="investor_z", lot="pa-2", round_id="series_a", date="2023-08-15"):
    return {"id": cid, "date": date, "type": "later_closing", "round": round_id,
            "purchases": [{"lot": lot, "holder": holder, "amount": amount, "shares": shares}]}


# Edge case 14a's Series A as a $6,000,000 round, priced on its whole size: $20,000,000 pre-money, a 15% pool, $2.476923.
SIX_MILLION = [{"op": "set", "path": "events.series_a.price_per_share", "value": "2.476923"},
               {"op": "set", "path": "events.series_a.purchases[0].shares", "value": 2018633},
               {"op": "set", "path": "events.series_a.plan_shares_reserved", "value": 2074534}]


def about(tables, event):
    return [(w["subject"], w.get("within_rounding")) for t in tables for w in t["warnings"] if w["event"] == event]


class LaterClosing(unittest.TestCase):
    def test_its_shares_are_the_rounds_series_and_change_no_pool(self):
        t = with_closings("edge-14a-pool-top-up.json", [closing("closing_2", 403726)], SIX_MILLION)[-1]
        self.assertEqual(t["movements"], [{"lot": "pa-2", "holder": "investor_z", "security": "series_a", "shares": 403726, "after": 403726}])
        self.assertEqual((t["pool_change"], t["cap_table"]["unissued_pool"]), (0, 1574534))

    def test_each_purchase_is_checked_at_its_rounds_price_and_band(self):
        # Edge case 14a's round at "2.50" allows 399,201 to 400,801 for $1,000,000; at "2.500000" only 400,000.
        pa2 = lambda tables: [w.get("within_rounding") for t in tables for w in t["warnings"] if w["subject"] == "pa-2"]
        self.assertEqual(pa2(with_closings("edge-14a-pool-top-up.json", [closing("closing_2", 400801)])), [True])
        self.assertEqual(pa2(with_closings("edge-14a-pool-top-up.json", [closing("closing_2", 400802)])), [None])
        at_six = [{"op": "set", "path": "events.series_a.price_per_share", "value": "2.500000"}]
        self.assertEqual(pa2(with_closings("edge-14a-pool-top-up.json", [closing("closing_2", 400001)], at_six)), [None])

    def test_refused_when_its_round_isnt_a_recorded_one(self):
        with self.assertRaisesRegex(ValueError, r"grants isn't a recorded round \(L12\)"):
            with_closings("edge-14a-pool-top-up.json", [closing("closing_2", 400000, round_id="grants")])


class OnItsWholeSize(unittest.TestCase):
    def test_a_round_in_two_closings_checks_clean(self):
        # Investor X's 2,018,633 at the first closing and Investor Z's 403,726 at the later one: nothing is wrong. Only the
        # pre-money's six-place rounding is reported, within rounding, and on the later closing.
        tables = with_closings("edge-14a-pool-top-up.json", [closing("closing_2", 403726)], SIX_MILLION)
        self.assertEqual(about(tables, "series_a"), [])
        self.assertEqual(about(tables, "closing_2"), [("series_a", True)])

    def test_on_its_first_closing_alone_it_would_warn_twice(self):
        # As L12 had it in 11g: worked out on the $5,000,000 alone, the 15% target makes the pool 1,503,288 and $2.476923
        # implies a $19,823,528.82 pre-money, against the recorded 1,574,534 and the term sheet's $20,000,000.
        inputs = apply_change(BASES["edge-14a-pool-top-up.json"], SIX_MILLION)
        before, ev = table_before(inputs, "series_a")
        details, after = work_out(before, ev, parse("2.476923"))
        self.assertEqual((after.unissued_pool, decimal(parse(details["pre_money"]), 2)), (1503288, "19823528.82"))

    def test_the_rounds_own_comparisons_sit_on_its_last_closing(self):
        # Two later closings: the pool and the pre-money wait for the second, and their words count both.
        split = [closing("closing_2", 201863, amount="500000"), closing("closing_3", 201863, amount="500000", lot="pa-3", date="2023-09-15")]
        tables = with_closings("edge-14a-pool-top-up.json", split, SIX_MILLION)
        self.assertEqual((about(tables, "series_a"), about(tables, "closing_2")), ([], []))
        found = [w for t in tables for w in t["warnings"] if w["event"] == "closing_3"]
        self.assertEqual([w["subject"] for w in found], ["series_a"])
        self.assertIn("counting its 2 later closings' $1,000,000", found[0]["text"])

    def test_an_unplanned_later_closing_is_named_as_why(self):
        # Edge case 14a's round as priced on $5,000,000, with Investor Z's $1,000,000 added later at a correct 400,000.
        tables = with_closings("edge-14a-pool-top-up.json", [closing("closing_2", 400000)])
        found = {w["subject"]: w for t in tables for w in t["warnings"]}
        self.assertEqual(sorted(found), ["pool", "series_a"])
        self.assertTrue(all(w["event"] == "closing_2" and "within_rounding" not in w for w in found.values()))
        self.assertIn("counting its later closing's $1,000,000, usually makes it 1,570,588", found["pool"]["text"])
        self.assertIn("On its first closing alone, the target makes it 1,500,000: the later closing is why.", found["pool"]["text"])
        self.assertIn("implies a $20,176,470.59 pre-money valuation, counting its later closing's $1,000,000", found["series_a"]["text"])
        self.assertIn("On its first closing alone, the price implies $20,000,000: the later closing is why.", found["series_a"]["text"])

    def test_an_earlier_series_is_adjusted_on_the_whole_round(self):
        # Edge case 16a's Series B in two closings, Investor Y's $2,000,000 for 1,713,768 and $1,000,000 for 856,884: Series
        # A's $2.190476 is within rounding of the whole round's adjustment, on the later closing. Recorded as the first
        # closing alone adjusts it, it's outside, and the later closing is named as why.
        split = [{"op": "set", "path": "events.series_b.purchases[0]", "value": {"lot": "pb-1", "holder": "investor_y", "amount": "2000000", "shares": 1713768}}]
        later = [closing("series_b_closing_2", 856884, holder="investor_y", lot="pb-2", round_id="series_b", date="2025-05-15")]
        tables = with_closings("edge-16a-broad-based.json", later, split)
        cp = [w for t in tables for w in t["warnings"] if w["subject"] == "series_a"]
        self.assertEqual([(w["event"], w.get("within_rounding")) for w in cp], [("series_b_closing_2", True)])
        self.assertIn("At $1.167019, counting its later closing's $1,000,000, its broad-based", cp[0]["text"])
        inputs = apply_change(BASES["edge-16a-broad-based.json"], split)
        before, ev = table_before(inputs, "series_b")
        alone = decimal(parse(work_out(before, ev, parse("1.167019"))[0]["anti_dilution"][0]["cp2"]), 6)
        stated = split + [{"op": "set", "path": "events.series_b.conversion_prices.series_a", "value": alone}]
        cp = [w for t in with_closings("edge-16a-broad-based.json", later, stated) for w in t["warnings"] if w["subject"] == "series_a"]
        self.assertEqual([w.get("within_rounding") for w in cp], [None])
        self.assertIn(f"On its first closing alone, it lowers it to ${alone}: the later closing is why.", cp[0]["text"])

    def test_a_pre_money_safes_conversion_counts_the_whole_rounds_pool(self):
        # A pre-money SAFE's Company Capitalization counts the pool's increase in the financing, which a 10% target sizes
        # on every closing. Its conversion is compared on the round's own event, where its lot is.
        holders = {"founder": "Founder", "fund": "Fund", "fund_z": "Fund Z", "angel": "Angel"}
        ct = CapTable()
        for h, n in holders.items():
            ct.add_holder(h, n)
        ct.event_no = 0
        ct.add_security({"id": "common", "name": "Common Stock", "kind": "common"})
        ct.issue("founder", "common", 10000000)
        ct.safes.append(safe_from_json({"id": "safe_angel", "holder": "angel", "purchase_amount": "500000", "pre_money_cap": "8000000", "discount": "0"}))
        ct.order["safe_angel"] = 0
        series = {"id": "series_a", "name": "Series A Preferred", "kind": "preferred", "preference_multiple": "1", "participation": "non_participating",
                  "cap_multiple": None, "anti_dilution": "none"}
        ev = {"id": "series_a", "date": "2024-01-01", "type": "recorded_round", "series": series, "price_per_share": "1.00",
              "purchases": [{"lot": "pa-1", "holder": "fund", "amount": "2000000", "shares": 2000000}],
              "conversions": [{"safe": "safe_angel", "lot": "pa-2", "shares": 0, "series": "series_a"}],
              "seniority": [["series_a"]], "pool_target_unissued_percent_post": "10"}
        later = [{"id": "closing_2", "date": "2024-02-01", "type": "later_closing", "round": "series_a",
                  "purchases": [{"lot": "pa-3", "holder": "fund_z", "amount": "1000000", "shares": 1000000}]}]
        whole = work_out(ct, {**ev, "purchases": ev["purchases"] + later[0]["purchases"]}, parse("1"))
        alone = work_out(ct, ev, parse("1"))
        shares, pool = whole[0]["safe_conversions"][0]["shares"], whole[1].unissued_pool
        self.assertGreater(shares, alone[0]["safe_conversions"][0]["shares"])
        ev["conversions"][0]["shares"] = shares
        found = check_recorded_round(ct, ev, holders, pool, later)
        counts = lambda found: [(w["event"], w["subject"]) for w in found if w["subject"] == "pa-2" and "recorded as converting" in w["text"]]
        self.assertEqual(counts(found), [])
        ev["conversions"][0]["shares"] = alone[0]["safe_conversions"][0]["shares"]
        found = check_recorded_round(ct, ev, holders, pool, later)
        self.assertEqual(counts(found), [("series_a", "pa-2")])

    def test_a_round_with_no_later_closing_checks_on_its_own_event(self):
        short = [{"op": "set", "path": "events.series_a.plan_shares_reserved", "value": 1925000}]
        tables = build_ledger(apply_change(BASES["edge-14a-pool-top-up.json"], short))
        found = [w for t in tables for w in t["warnings"]]
        self.assertEqual([(w["event"], w["subject"]) for w in found], [("series_a", "pool")])
        self.assertTrue(found[0]["text"].startswith("The unissued pool after this round is recorded as 1,425,000 shares. At $2.50, its 15% target usually"))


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


class PoolCountedOnWholeShares(unittest.TestCase):
    """Counted on the whole shares issued, the target ÷ (1 − the target) × the other post-money shares, rounded down. On the
    $6,000,000 round in two closings that's 15% of 8,922,359 ÷ 85% = 1,574,533.94, so 1,574,533, where the round worked
    out counts its new shares in fractions: 15% of 10,496,894.50, so 1,574,534 (R3)."""

    def pool_warnings(self, plan_total):
        change = SIX_MILLION[:2] + [{"op": "set", "path": "events.series_a.plan_shares_reserved", "value": plan_total}]
        tables = with_closings("edge-14a-pool-top-up.json", [closing("closing_2", 403726)], change)
        return [w for t in tables for w in t["warnings"] if w["subject"] == "pool"]

    def test_the_whole_share_count_is_within_rounding_and_says_how_its_counted(self):
        found = self.pool_warnings(2074533)
        self.assertEqual([(w["event"], w.get("within_rounding")) for w in found], [("closing_2", True)])
        self.assertIn("usually makes it 1,574,534, rounded down; counted on the whole shares issued, 8,922,359 besides the pool, "
                      "as a closing cap table often counts it, it makes it 1,574,533.", found[0]["text"])

    def test_the_fractional_count_checks_and_one_below_either_isnt_rounding(self):
        self.assertEqual(self.pool_warnings(2074534), [])
        self.assertEqual([w.get("within_rounding") for w in self.pool_warnings(2074532)], [None])

    def test_counted_either_way_across_the_band(self):
        # At $2.4769225 Investor X's $5,000,000 buys 2,018,634, so on whole shares the pool is 1,574,534; at $2.4769235,
        # 2,018,633, so 1,574,533. Counted in fractions it's 1,574,534 at both ends.
        inputs = apply_change(BASES["edge-14a-pool-top-up.json"], SIX_MILLION + [{"op": "set", "path": "holders[4]", "value": Z}])
        before, ev = table_before(inputs, "series_a")
        whole_round = {**ev, "purchases": ev["purchases"] + [{"lot": "pa-2", "holder": "investor_z", "amount": "1000000", "shares": 403726}]}
        on_whole = lambda t: math.floor(Fraction(15, 85) * (t.fully_diluted() - t.unissued_pool))
        ends = [work_out(before, whole_round, parse(x))[1] for x in ("2.4769225", "2.4769235")]
        self.assertEqual([(t.unissued_pool, on_whole(t)) for t in ends], [(1574534, 1574534), (1574534, 1574533)])


class NinetyDays(unittest.TestCase):
    """Edge case 16a's Series B in two closings, Investor Y's $2,000,000 on Mar 31, 2025 and $1,000,000 later. An earlier
    series' conversion price counts the closings within 90 days of the first as one issuance; the pool and the pre-money
    count every closing (Jordan, 11g review)."""

    SPLIT = [{"op": "set", "path": "events.series_b.purchases[0]", "value": {"lot": "pb-1", "holder": "investor_y", "amount": "2000000", "shares": 1713768}}]

    def run_it(self, date, cp):
        # The base records $2.190476; a step that changes nothing is an error, so only a different price is set.
        change = self.SPLIT + ([{"op": "set", "path": "events.series_b.conversion_prices.series_a", "value": cp}] if cp != "2.190476" else [])
        later = [closing("series_b_closing_2", 856884, holder="investor_y", lot="pb-2", round_id="series_b", date=date)]
        return [w for t in with_closings("edge-16a-broad-based.json", later, change) for w in t["warnings"]]

    def test_ninety_days_on_counts_as_one_issuance(self):
        # Jun 29, 2025 is 90 days on: Series A is adjusted on the whole $3,000,000, to $2.1904762002, as the base has it.
        found = self.run_it("2025-06-29", "2.190476")
        self.assertEqual([(w["code"], w["subject"], w.get("within_rounding")) for w in found],
                         [("recorded_differs", "series_a", True), ("recorded_differs", "series_b", True)])

    def test_ninety_one_days_on_is_its_own_issuance_and_isnt_checked(self):
        # Jun 30, 2025 is 91 days on: Series A counts the first closing alone, $2.2763391353, and the later closing gets a
        # warning that its effect on the conversion price isn't checked. The pre-money still counts it.
        found = self.run_it("2025-06-30", "2.276339")
        self.assertEqual([(w["code"], w["event"], w["subject"], w.get("within_rounding")) for w in found],
                         [("recorded_differs", "series_b_closing_2", "series_a", True),
                          ("later_closing_past_90_days", "series_b_closing_2", "series_a", None),
                          ("recorded_differs", "series_b_closing_2", "series_b", True)])
        self.assertIn("At $1.167019, on its first closing, the only one within 90 days, its broad-based", found[0]["text"])
        self.assertIn("its effect on Series A Preferred's conversion price isn't checked", found[1]["text"])
        self.assertIn("counting its later closing's $1,000,000", found[2]["text"])

    def test_the_whole_rounds_price_is_outside_once_a_closing_is_past_ninety_days(self):
        found = self.run_it("2025-06-30", "2.190476")
        self.assertEqual([w.get("within_rounding") for w in found if w["code"] == "recorded_differs" and w["subject"] == "series_a"], [None])

    def test_no_warning_where_the_round_adjusts_nothing(self):
        # Edge case 14a's Series A has no earlier series, so a later closing past 90 days gives no such warning.
        found = [w for t in with_closings("edge-14a-pool-top-up.json", [closing("closing_2", 403726, date="2023-12-01")], SIX_MILLION) for w in t["warnings"]]
        self.assertEqual([w for w in found if w["code"] == "later_closing_past_90_days"], [])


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
    # Each fixture's one thing wrong, and the warnings it gives: its own, beside any a six-place price's pre-money gives,
    # within rounding (16a's base's, and the $6,000,000 round's at "2.476923"). Its band side is its recorded_differs'.
    OWN = {
        "a-thousand-over-at-four-places.json": [("pa-1", False)],
        "a-thousand-over-at-the-cent.json": [("pa-1", True)],
        "conversion-price-at-full-ratchet.json": [("series_a", False)],
        "conversion-price-to-the-cent.json": [("series_a", True)],
        "later-closing.json": [("pa-2", False)],
        "later-closing-past-90-days.json": [("series_a", True), ("series_a", "not checked")],
        "later-closing-unplanned.json": [("pool", False), ("series_a", False)],
        "one-share-over-at-six-places.json": [("pa-1", False)],
        "one-share-under-at-six-places.json": [("pa-1", True)],
        "pool-counted-on-whole-shares.json": [("pool", True)],
        "pool-short-of-its-target.json": [("pool", False)],
        "safe-at-the-round-price.json": [("pa-2", False)],
    }

    def test_each_says_which_side_of_the_band_it_is_on(self):
        expected = json.loads((FOLDER / "expected.json").read_text())["fixtures"]
        names = sorted(p.name for p in (FOLDER / "fixtures").glob("*.json"))
        self.assertEqual(names, sorted(self.OWN))
        for name in names:
            fx = json.loads((FOLDER / "fixtures" / name).read_text())
            with self.subTest(name):
                inside = "Inside the band" in fx["about"]
                self.assertNotEqual(inside, "Outside the band" in fx["about"])
                own = [(w["subject"], w.get("within_rounding", False) if w["code"] == "recorded_differs" else "not checked")
                       for w in expected[name]["warnings"] if not (w.get("within_rounding") and "pre-money" in w["text"])]
                self.assertEqual(own, self.OWN[name])
                self.assertEqual({within for _, within in own if within != "not checked"}, {inside})


if __name__ == "__main__":
    unittest.main()
