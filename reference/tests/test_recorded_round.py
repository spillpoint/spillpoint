"""A priced round at a stated price (R32) and a recorded round's check (L14), on small companies built for each test.

- R32: a stated price gives each count from the price, and the pre-money the price implies; it can't be given beside a
  pre-money.
- L14's band: half a unit either way in the stated price's last written place, or half a cent when it's written to fewer
  than two places, both ends included. A count exactly at either end is within rounding; one share past it isn't.
- Conversions: at the discount price, at the cap price, and where the cap takes over inside the band.
- ledger-04: its last table is Millrace's, each price to six places, every count exact (C16's price_places).
"""

import json
import math
import sys
import unittest
from fractions import Fraction
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from spillpoint_ref.ledger import band, build_ledger, check_recorded_round  # noqa: E402
from spillpoint_ref.model import CapTable, safe_from_json  # noqa: E402
from spillpoint_ref.num import decimal, parse  # noqa: E402
from spillpoint_ref.rounds import ev_priced_round  # noqa: E402

CASES = Path(__file__).resolve().parent.parent.parent / "cases"
HOLDERS = {"founder": "Founder", "fund": "Fund", "angel": "Angel"}
SERIES = {"id": "series_a", "name": "Series A Preferred", "kind": "preferred", "preference_multiple": "1", "participation": "non_participating",
          "cap_multiple": None, "anti_dilution": "none"}


def company(safe=None):
    """10,000,000 common to the founder, and a SAFE to the angel if given: the table before the round."""
    ct = CapTable()
    for h, n in HOLDERS.items():
        ct.add_holder(h, n)
    ct.event_no = 0
    ct.add_security({"id": "common", "name": "Common Stock", "kind": "common"})
    ct.issue("founder", "common", 10000000)
    if safe:
        ct.safes.append(safe_from_json({"id": "safe_angel", "holder": "angel", **safe}))
        ct.order["safe_angel"] = 0
    return ct


def recorded(price, purchase_shares=None, amount="1195000", conversion_shares=None):
    ev = {"id": "series_a", "date": "2024-01-01", "type": "recorded_round", "series": SERIES, "price_per_share": price,
          "purchases": [{"lot": "pa-1", "holder": "fund", "amount": amount, "shares": purchase_shares}], "conversions": [], "seniority": [["series_a"]]}
    if conversion_shares is not None:
        ev["conversions"] = [{"safe": "safe_angel", "lot": "pa-2", "shares": conversion_shares, "series": {"id": "series_a_safes",
                             "name": "Series A Preferred (from SAFEs)", "original_issue_price": "0.9"}}]
    return ev


def check(ct, ev):
    return check_recorded_round(ct, ev, HOLDERS, ct.unissued_pool)


def about(warnings, subject):
    return [w for w in warnings if w["subject"] == subject]


class StatedPriceRound(unittest.TestCase):
    def test_each_count_follows_from_the_price_and_the_pre_money_it_implies_is_given(self):
        ct = company()
        d = ev_priced_round(ct, {"id": "a", "type": "priced_round", "series": SERIES, "price_per_share": "1.25",
                                 "investments": [{"holder": "fund", "amount": "2500000"}], "seniority": [["series_a"]]})
        self.assertEqual(d["new_shares"], [{"holder": "fund", "shares": 2000000}])
        # 12,000,000 post-money fully diluted shares × $1.25 is $15,000,000, less the $2,500,000 raised.
        self.assertEqual(parse(d["pre_money"]), 12500000)

    def test_a_price_beside_a_pre_money_is_refused(self):
        with self.assertRaisesRegex(ValueError, "not both"):
            ev_priced_round(company(), {"id": "a", "type": "priced_round", "series": SERIES, "price_per_share": "1", "pre_money": "10000000",
                                        "investments": [{"holder": "fund", "amount": "1"}], "seniority": [["series_a"]]})


class Band(unittest.TestCase):
    def test_half_a_unit_in_the_last_written_place(self):
        self.assertEqual(band("1.082112")[:2], (Fraction("1.0821115"), Fraction("1.0821125")))
        self.assertEqual(band("0.463515")[:2], (Fraction("0.4635145"), Fraction("0.4635155")))

    def test_half_a_cent_when_a_price_is_written_to_fewer_places(self):
        # "1.2" is $1.20: $1.195 to $1.205, not $1.15 to $1.25.
        self.assertEqual(band("1.2")[:2], (Fraction("1.195"), Fraction("1.205")))
        self.assertEqual(band("1")[:2], (Fraction("0.995"), Fraction("1.005")))

    def test_a_count_exactly_at_the_low_end_is_within_rounding_and_one_past_it_isnt(self):
        # $1,195,000 at the band's low end, $1.195, is exactly 1,000,000 shares. At $1.20 it buys 995,833.
        for shares, within in ((1000000, True), (1000001, False)):
            w = about(check(company(), recorded("1.20", shares, "1195000")), "pa-1")
            self.assertEqual([x.get("within_rounding", False) for x in w], [within], shares)

    def test_a_count_exactly_at_the_high_end_is_within_rounding_and_one_past_it_isnt(self):
        # $1,205,000 at the band's high end, $1.205, is exactly 1,000,000 shares. At $1.20 it buys 1,004,166.
        for shares, within in ((1000000, True), (999999, False)):
            w = about(check(company(), recorded("1.20", shares, "1205000")), "pa-1")
            self.assertEqual([x.get("within_rounding", False) for x in w], [within], shares)

    def test_a_price_written_1_point_2_takes_half_a_cent(self):
        # $3,000,000 for 2,500,100 shares is $1.19995 a share: within half a cent of $1.20. For 2,600,000 it's $1.1538,
        # within five cents but not half a cent, so it's a difference rounding doesn't explain.
        near = about(check(company(), recorded("1.2", 2500100, "3000000")), "pa-1")
        self.assertEqual([x.get("within_rounding") for x in near], [True])
        self.assertIn("at a price within half a cent of $1.20, such as $1.199952, it buys 2,500,100", near[0]["text"])
        far = about(check(company(), recorded("1.2", 2600000, "3000000")), "pa-1")
        self.assertEqual([x.get("within_rounding") for x in far], [None])


class Conversions(unittest.TestCase):
    def worked(self, safe, price):
        ct = company(safe)
        return ev_priced_round(ct, {"id": "a", "type": "priced_round", "series": SERIES, "price_per_share": price,
                                    "investments": [{"holder": "fund", "amount": "1000000"}], "seniority": [["series_a"]]})["safe_conversions"][0]

    def test_at_its_discount_price(self):
        c = self.worked({"purchase_amount": "1000000", "post_money_cap": None, "discount": "0.2"}, "1.25")
        # $1.25 less 20% is $1.00: 1,000,000 shares.
        self.assertEqual((c["method"], parse(c["conversion_price"]), c["shares"]), ("discount", 1, 1000000))

    def test_at_its_cap_price(self):
        c = self.worked({"purchase_amount": "1000000", "post_money_cap": "10000000", "discount": "0.2"}, "2")
        # Its Company Capitalization, 10,000,000 ÷ (1 − $1,000,000 ÷ $10,000,000), is 11,111,111.11: a $0.90 cap price,
        # below the $1.60 discount price.
        self.assertEqual((c["method"], parse(c["conversion_price"]), c["shares"]), ("cap", Fraction(9, 10), 1111111))

    def test_where_its_cap_takes_over_inside_the_band(self):
        # Its cap price is $0.90 and its discount 25%, so the cap takes over at $0.90 ÷ 75% = $1.20, the stated price. At
        # the band's low end, $1.195, the discount sets its price, $0.89625, and it gets 1,115,760 shares; at the high end,
        # $1.205, and at $1.20 itself (a tie goes to the cap), the cap does: 1,111,111.
        safe = {"purchase_amount": "1000000", "post_money_cap": "10000000", "discount": "0.25"}
        lo, hi = self.worked(safe, "1.195"), self.worked(safe, "1.205")
        self.assertEqual([(lo["method"], lo["shares"]), (hi["method"], hi["shares"])], [("discount", 1115760), ("cap", 1111111)])
        self.assertEqual(self.worked(safe, "1.20")["method"], "cap")
        # A count between the ends is within rounding; one past the low end's isn't.
        for shares, within in ((1113000, True), (1115760, True), (1115761, False)):
            ev = recorded("1.20", 833333, "1000000", conversion_shares=shares)
            w = [x for x in about(check(company(safe), ev), "pa-2") if "converting into" in x["text"]]
            self.assertEqual([x.get("within_rounding", False) for x in w], [within], shares)


class Ledger04(unittest.TestCase):
    def test_its_last_table_is_millraces_each_price_to_six_places(self):
        inputs = json.loads((CASES / "ledger-04-millrace-recorded" / "inputs.json").read_text())
        mine = build_ledger(inputs)[-1]["cap_table"]
        locked = json.loads((CASES / "millrace" / "expected.json").read_text())["cap_tables"][-1]["cap_table"]
        six = lambda v: None if v is None else Fraction(decimal(parse(v), 6))
        terms = lambda s: {
            **{k: s[k] for k in ("id", "name", "kind", "participation", "anti_dilution") if k in s},
            **({"strike": parse(s["strike"])} if "strike" in s else {}),
            **(
                {"original_issue_price": six(s["original_issue_price"]), "conversion_price": six(s["conversion_price"]),
                 "preference_multiple": parse(s["preference_multiple"]), "cap_multiple": None if s.get("cap_multiple") is None else parse(s["cap_multiple"])}
                if s["kind"] == "preferred" else {}
            ),
        }
        # As C16 compares a package at price_places: holders, classes and positions in no order, seniority in order.
        self.assertEqual(sorted(h["id"] for h in mine["holders"]), sorted(h["id"] for h in locked["holders"]))
        self.assertEqual(sorted((terms(s) for s in mine["securities"]), key=lambda s: s["id"]), sorted((terms(s) for s in locked["securities"]), key=lambda s: s["id"]))
        self.assertEqual(sorted((p["holder"], p["security"], p["shares"]) for p in mine["positions"]), sorted((p["holder"], p["security"], p["shares"]) for p in locked["positions"]))
        self.assertEqual(mine["seniority"], locked["seniority"])
        self.assertEqual(mine["unissued_pool"], locked["unissued_pool"])
        self.assertEqual(mine.get("unconverted_safes", []), locked["unconverted_safes"])


if __name__ == "__main__":
    unittest.main()
