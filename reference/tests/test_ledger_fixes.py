"""The reference's ledger gaps, fixed (11i; Jordan, 11h review): the ten 11h's fuzz found, each with its own test, and the
recorded round's check giving `check_not_worked_out` where it refused (L15, 11i).

1. `over_pool`'s subject is the grant's lot, its default id when none is given (L3, L15).
2. A holder's second line in one event with no lot id is `:2`, not the first's id refused as a duplicate (L3, L23).
3. An MFN mark is kept: `mfn_later_terms` for a later SAFE, none for one in the same event, and no
   `safe_without_cap_or_discount` for a SAFE marked MFN (L11, L15, L23).
4. `not_converted_in_round` for a note (L13, L15).
5. An undated recorded round after a note gives `check_not_worked_out`, not a TypeError; one that converts no note is
   checked as usual (L15, 11i).
6. A duplicate lot's words name the event it's from (ledger-02's).
7. An unknown holder's words are ledger-02's.
8. A plan's total going down gives both totals (ledger-02's).
9. A recorded round's `plan_shares_reserved` below the plan's total is refused, as a `plan_increase` is (L4).
10. A recorded purchase or conversion with no lot id is checked about its default lot, not a KeyError (L3, L14).

And `check_not_worked_out` where working the round out at its stated price is refused (R25's discounted conversion), and
`no_authorized` only with a company record (L16; Jordan, 11h review).
"""

import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from spillpoint_ref.ledger import apply_change, build_ledger  # noqa: E402

COMMON = {"id": "common", "name": "Common Stock", "kind": "common"}
SEED = {"id": "seed", "name": "Seed Preferred", "kind": "preferred", "preference_multiple": "1", "participation": "non_participating",
        "cap_multiple": None, "anti_dilution": "none", "authorized_shares": 4000000}
BASE = {
    "company": {"legal_name": "Fixes Co, Inc.", "incorporated": "2021-01-01", "authorized": [{"class": "common", "shares": 30000000}]},
    "holders": [{"id": h, "name": n} for h, n in [("a", "Founder A"), ("b", "Founder B"), ("c", "Employee C"), ("s", "Angel S"), ("t", "Seed Fund T"), ("u", "Fund U")]],
    "plan": {"id": "plan", "name": "Stock Plan", "returns_to_pool": True},
    "events": [
        {"id": "founders", "date": "2021-01-15", "type": "issue", "security": COMMON,
         "issues": [{"lot": "cs-a1", "holder": "a", "shares": 6000000}, {"lot": "cs-b1", "holder": "b", "shares": 4000000}]},
        {"id": "plan_adopted", "date": "2021-02-01", "type": "plan_increase", "shares_reserved": 1000000},
        {"id": "grants", "date": "2021-02-01", "type": "grant_options", "grants": [{"lot": "opt-c1", "holder": "c", "shares": 400000, "strike": "0.1"}]},
        {"id": "safe_s", "date": "2022-02-01", "type": "safes",
         "safes": [{"id": "safe-s1", "holder": "s", "purchase_amount": "250000", "post_money_cap": None, "discount": "0.2"}]},
        {"id": "seed", "date": "2022-08-01", "type": "recorded_round", "series": SEED, "price_per_share": "1.2",
         "purchases": [{"lot": "ps-t1", "holder": "t", "amount": "3000000", "shares": 2500000}],
         "conversions": [{"safe": "safe-s1", "lot": "ps-s1", "shares": 260416, "series": "seed"}],
         "seniority": [["seed"]], "plan_shares_reserved": 2000000},
    ],
}
NOTE = {"id": "note_s", "date": "2022-03-01", "type": "notes",
        "notes": [{"id": "note-s2", "holder": "s", "principal": "50000", "interest_rate": "0.05", "interest_method": "simple", "issue_date": "2022-03-01",
                   "valuation_cap": "8000000", "cap_type": "pre_money", "conversion_base": "with_pool", "discount": "0.2", "repayment_multiple": "1"}]}


def built(change):
    return build_ledger(apply_change(copy.deepcopy(BASE), change))


def warnings(tables, code=None, event=None):
    return [w for t in tables for w in t["warnings"] if (code is None or w["code"] == code) and (event is None or w["event"] == event)]


def refusal(change):
    try:
        built(change)
    except ValueError as e:
        return str(e)
    raise AssertionError("not refused")


class TheTenGaps(unittest.TestCase):
    def test_1_over_pools_subject_is_the_grants_default_lot(self):
        tables = built([{"op": "set", "path": "events.grants.grants[0]", "value": {"holder": "c", "shares": 1200000, "strike": "0.1"}}])
        self.assertEqual([w["subject"] for w in warnings(tables, "over_pool")], ["grants:c"])

    def test_2_a_holders_second_line_with_no_lot_id_is_2(self):
        tables = built([
            {"op": "set", "path": "events.founders.issues[2]", "value": {"holder": "a", "shares": 1000}},
            {"op": "set", "path": "events.founders.issues[3]", "value": {"holder": "a", "shares": 2000}},
        ])
        self.assertEqual([m["lot"] for m in tables[0]["movements"]], ["cs-a1", "cs-b1", "founders:a", "founders:a:2"])

    def test_3_an_mfn_mark_is_kept(self):
        later = {"id": "safe_u", "date": "2022-05-01", "type": "safes",
                 "safes": [{"id": "safe-u1", "holder": "u", "purchase_amount": "100000", "post_money_cap": None, "discount": "0.25"}]}
        tables = built([
            {"op": "set", "path": "events.safe_s.safes[0].mfn", "value": True},
            {"op": "insert_after", "event": "safe_s", "new": later},
            {"op": "set", "path": "events.seed.conversions[1]", "value": {"safe": "safe-u1", "lot": "ps-u0", "shares": 111111, "series": "seed"}},
        ])
        self.assertEqual([(w["event"], w["subject"], w["text"]) for w in warnings(tables, "mfn_later_terms")], [(
            "safe_u", "safe-s1",
            "Angel S's SAFE is marked MFN, and Fund U's later SAFE has a higher discount, 25% against its 20%. Under an MFN clause, the holder usually may take a "
            "later SAFE's better terms. If Angel S did, record the amendment.")])
        # In the MFN SAFE's own event, a SAFE isn't a later one; and a SAFE marked MFN with no cap or discount isn't flagged.
        same = built([
            {"op": "set", "path": "events.safe_s.safes[0]", "value": {"id": "safe-s1", "holder": "s", "purchase_amount": "250000", "post_money_cap": None, "discount": "0", "mfn": True}},
            {"op": "set", "path": "events.safe_s.safes[1]", "value": later["safes"][0]},
            {"op": "set", "path": "events.seed.conversions[1]", "value": {"safe": "safe-u1", "lot": "ps-u0", "shares": 111111, "series": "seed"}},
        ])
        self.assertEqual(warnings(same, "mfn_later_terms") + warnings(same, "safe_without_cap_or_discount"), [])

    def test_4_not_converted_in_round_for_a_note(self):
        tables = built([{"op": "insert_after", "event": "safe_s", "new": NOTE}])
        self.assertEqual([(w["subject"], w["text"]) for w in warnings(tables, "not_converted_in_round")], [(
            "note-s2", "Angel S's note note-s2 is still outstanding after this round. A priced round usually converts convertible notes. If it converted here, record its shares.")])

    def test_5_an_undated_round_after_a_note(self):
        tables = built([
            {"op": "insert_after", "event": "safe_s", "new": NOTE},
            {"op": "set", "path": "events.seed.conversions[1]", "value": {"note": "note-s2", "lot": "ps-n1", "shares": 50000, "series": "seed"}},
            {"op": "set", "path": "events.seed.date", "value": None},
        ])
        self.assertEqual([(w["subject"], w["text"]) for w in warnings(tables, "check_not_worked_out")], [(
            "seed", "This round isn't checked against its terms: it converts a note, whose interest runs to the round's date, and the round has no date. "
                    "Its cap table is built from what's recorded. The closing papers usually give the round's date; if they do, record it.")])
        # One that converts no note is checked as usual: its SAFE's shares carry the Seed's $1.20 preference.
        undated = built([{"op": "set", "path": "events.seed.date", "value": None}])
        self.assertEqual(sorted(w["code"] for w in warnings(undated, event="seed")), ["conversion_preference_above_price", "undated_event"])

    def test_6_a_duplicate_lots_words_name_its_event(self):
        self.assertEqual(refusal([{"op": "set", "path": "events.grants.grants[0].lot", "value": "cs-a1"}]),
                         "event grants: cs-a1 is already a lot in this ledger, from founders: lot ids are unique (L3)")

    def test_7_an_unknown_holders_words(self):
        self.assertEqual(refusal([{"op": "set", "path": "events.founders.issues[0].holder", "value": "nobody"}]),
                         "event founders: nobody isn't one of the ledger's holders (L1)")

    def test_8_a_plans_total_going_down_gives_both_totals(self):
        down = {"id": "plan_cut", "date": "2022-09-01", "type": "plan_increase", "shares_reserved": 1500000}
        self.assertEqual(refusal([{"op": "insert_after", "event": "seed", "new": down}]),
                         "event plan_cut: 1,500,000 is below the plan's 2,000,000 reserved: a plan's total going down isn't modeled (L4)")

    def test_9_a_recorded_rounds_plan_total_going_down_is_refused(self):
        self.assertEqual(refusal([{"op": "set", "path": "events.seed.plan_shares_reserved", "value": 900000}]),
                         "event seed: 900,000 is below the plan's 1,000,000 reserved: a plan's total going down isn't modeled (L4)")

    def test_10_a_recorded_line_with_no_lot_id_is_checked_about_its_default_lot(self):
        tables = built([
            {"op": "set", "path": "events.seed.purchases[0]", "value": {"holder": "t", "amount": "3000000", "shares": 2600000}},
            {"op": "set", "path": "events.seed.conversions[0]", "value": {"safe": "safe-s1", "shares": 262000, "series": "seed"}},
        ])
        self.assertEqual(sorted(w["subject"] for w in warnings(tables, "recorded_differs")), ["seed:safe-s1", "seed:t"])


class CheckNotWorkedOut(unittest.TestCase):
    def test_r25s_discounted_conversion_counted_in_a(self):
        safe_w = {"id": "safe_w", "date": "2022-09-01", "type": "safes",
                  "safes": [{"id": "safe-w1", "holder": "s", "purchase_amount": "100000", "post_money_cap": None, "discount": "0.2"}]}
        series_a = {"id": "series_a", "date": "2023-01-01", "type": "recorded_round",
                    "series": {**SEED, "id": "series_a", "name": "Series A Preferred", "authorized_shares": 5000000}, "price_per_share": "1",
                    "purchases": [{"lot": "pa-u1", "holder": "u", "amount": "3000000", "shares": 3000100}],
                    "conversions": [{"safe": "safe-w1", "lot": "pa-s1", "shares": 125000, "series": "series_a"}],
                    "seniority": [["series_a"], ["seed"]], "anti_dilution_exempts_conversions": True}
        tables = built([
            {"op": "set", "path": "events.seed.series.anti_dilution", "value": "broad_based"},
            {"op": "insert_after", "event": "seed", "new": safe_w},
            {"op": "insert_after", "event": "safe_w", "new": series_a},
        ])
        on = warnings(tables, event="series_a")
        self.assertEqual(sorted(w["code"] for w in on), ["check_not_worked_out", "recorded_differs"])
        self.assertEqual(next(w for w in on if w["code"] == "check_not_worked_out")["text"],
                         "This round isn't checked against its terms at its stated price, $1.00: a SAFE or note in it counts in a series' anti-dilution A at a price "
                         "that moves with the round's, in a round that adjusts that series, which spillpoint doesn't work out at a stated price (R25). Its cap table is "
                         "built from what's recorded. A round's closing papers usually give every count; if any differs from them, record what they give.")

    def test_the_no_consistent_answer_reason_built_directly(self):
        # The reference's round reaches it when no branch is consistent; its words, built from its message.
        from spillpoint_ref.ledger import _not_worked_out, _why_not
        w = _not_worked_out({"id": "seed", "series": {"id": "seed"}}, _why_not(ValueError("round seed: expected one consistent solution, found 0")), "1.2")
        self.assertEqual(w, {"code": "check_not_worked_out", "event": "seed", "subject": "seed",
                             "text": "This round isn't checked against its terms at its stated price, $1.20: its terms don't settle on one consistent answer at that price. "
                                     "Its cap table is built from what's recorded. A round's closing papers usually give every count; if any differs from them, record what they give."})

    def test_an_amount_exactly_half_a_cent_off_a_cent_rounds_up(self):
        # Found by 11i's fuzz: Python's round takes an exact half cent to the even cent; amounts round half up (E10).
        from spillpoint_ref.ledger import dollars
        from fractions import Fraction
        self.assertEqual(dollars(Fraction(608600408500, 100000)), "$6,086,004.09")
        self.assertEqual(dollars(Fraction(1, 200)), "$0.01")
        self.assertEqual(dollars(Fraction(7500000)), "$7,500,000")

    def test_no_authorized_only_with_a_company_record(self):
        ledger = apply_change(copy.deepcopy(BASE), [{"op": "remove", "path": "company.authorized"}])
        self.assertEqual([w["subject"] for w in warnings(build_ledger(ledger), "no_authorized")], ["common"])
        del ledger["company"]
        self.assertEqual(warnings(build_ledger(ledger), "no_authorized"), [])


class AnExactPrice(unittest.TestCase):
    """A price written "a/b" is exact: no written place, so no rounding of its own (L14; Jordan, 11i review)."""

    def test_a_round_at_two_thirds_with_a_purchase_a_share_over(self):
        tables = built([
            {"op": "set", "path": "events.seed.price_per_share", "value": "2/3"},
            {"op": "set", "path": "events.seed.purchases[0]", "value": {"lot": "ps-t1", "holder": "t", "amount": "1000000", "shares": 1500001}},
            {"op": "set", "path": "events.seed.conversions", "value": []},
        ])
        self.assertEqual([(w["subject"], w.get("within_rounding", False), w["text"]) for w in warnings(tables, "recorded_differs")], [(
            "ps-t1", False,
            "Seed Fund T's purchase is recorded as 1,500,001 shares. At $0.666667, its $1,000,000 usually buys 1,500,000, rounded down. "
            "If the papers give a different price or amount, record those.")])


class L23Words(unittest.TestCase):
    """The reference takes L23's words (Jordan, 11i review)."""

    def test_over_pool_with_no_plan_says_the_pool(self):
        ledger = apply_change(copy.deepcopy(BASE), [{"op": "remove", "path": "plan"}, {"op": "remove", "path": "events.seed.plan_shares_reserved"}])
        ledger["events"] = [e for e in ledger["events"] if e["id"] != "plan_adopted"]
        self.assertEqual([w["text"] for w in warnings(build_ledger(ledger), "over_pool")], [
            "Employee C's grant of 400,000 options is 400,000 more than the pool had left, 0. An increase to the pool approved before a grant usually covers it. "
            "If there was one, record it."])

    def test_over_pool_for_stock_issued_under_the_plan(self):
        rs = {"id": "rs", "date": "2021-02-01", "type": "issue", "security": COMMON, "issues": [{"lot": "rs-1", "holder": "c", "shares": 700000, "under_plan": True}]}
        tables = built([{"op": "insert_after", "event": "grants", "new": rs}])
        self.assertEqual([(w["subject"], w["text"]) for w in warnings(tables, "over_pool")], [(
            "rs-1", "Employee C's 700,000 shares issued under the plan are 100,000 more than the plan had left, 600,000. A plan increase approved before an issue "
                    "usually covers it. If there was one, record it.")])

    def test_over_authorized_names_only_what_its_count_includes(self):
        tables = built([{"op": "set", "path": "company.authorized[0].shares", "value": 10500000}])
        self.assertEqual([w["text"] for w in warnings(tables, "over_authorized")][:1], [
            "Common Stock's 11,000,000 shares, counting the pool, are more than its 10,500,000 authorized. A charter usually authorizes enough common "
            "for every share that could become common. If it authorizes more, record that number."])
        series = built([{"op": "set", "path": "events.seed.series.authorized_shares", "value": 2000000}])
        self.assertEqual([w["text"] for w in warnings(series, "over_authorized")], [
            "Seed Preferred's 2,760,416 shares are more than its 2,000,000 authorized. A charter usually authorizes enough of each series for every share issued in it. "
            "If it authorizes more, record that number."])


if __name__ == "__main__":
    unittest.main()
