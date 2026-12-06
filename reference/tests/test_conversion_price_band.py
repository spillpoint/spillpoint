"""11n2, item 9: an earlier series' conversion price recorded within the rounding of the one before, as it's written
(L14's band), is no change, so `conversion_price_without_anti_dilution` isn't given; outside it, it is.

A Seed recorded at $0.333333, then a Series A recording the Seed's conversion price as its papers write it.
"""

import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from spillpoint_ref.ledger import build_ledger  # noqa: E402


def series(sid, name):
    return {"id": sid, "name": name, "kind": "preferred", "preference_multiple": "1", "participation": "non_participating",
            "cap_multiple": None, "anti_dilution": "none"}


BASE = {
    "holders": [{"id": "f", "name": "Founder F"}, {"id": "i", "name": "Investor I"}, {"id": "j", "name": "Investor J"}],
    "events": [
        {"id": "founding", "date": "2020-01-01", "type": "issue", "security": {"id": "common", "name": "Common Stock", "kind": "common"},
         "issues": [{"holder": "f", "shares": 3000000}]},
        {"id": "seed", "date": "2021-01-01", "type": "recorded_round", "series": series("seed", "Seed Preferred"), "price_per_share": "0.333333",
         "purchases": [{"holder": "i", "amount": "1000000", "shares": 3000003}], "conversions": [], "seniority": [["seed"]]},
        {"id": "series_a", "date": "2022-01-01", "type": "recorded_round", "series": series("series_a", "Series A Preferred"), "price_per_share": "1",
         "purchases": [{"holder": "j", "amount": "1000000", "shares": 1000000}], "conversions": [], "seniority": [["series_a"], ["seed"]],
         "conversion_prices": {"seed": "0.333333"}},
    ],
}


def codes(recorded):
    ledger = copy.deepcopy(BASE)
    ledger["events"][2]["conversion_prices"] = {"seed": recorded}
    tables = build_ledger(ledger)
    return [w["code"] for w in tables[2]["warnings"] if w["code"] == "conversion_price_without_anti_dilution"]


class ConversionPriceBand(unittest.TestCase):
    def test_the_same_price_is_no_change(self):
        self.assertEqual(codes("0.333333"), [])

    def test_a_price_within_the_rounding_of_the_one_before_as_written_is_no_change(self):
        # $0.333333 is within half a unit in the last written place of each: $0.0000005, $0.000005 and half a cent.
        for written in ["0.3333330", "0.33333", "0.33"]:
            self.assertEqual(codes(written), [], written)

    def test_one_outside_it_is_a_change(self):
        for written in ["0.333334", "0.3", "0.30"]:
            self.assertEqual(codes(written), ["conversion_price_without_anti_dilution"], written)

    def test_the_recorded_price_is_in_the_words_as_written(self):
        # 12b1: as the engine words it (L15), the price entered as its papers write it, to the cent at least, never
        # rounded to six places: an OCF package writes prices to ten (history-02, Millrace's Series B).
        for written, words in [("0.2", "$0.20"), ("0.300000", "$0.300000"), ("0.2083333333", "$0.2083333333")]:
            ledger = copy.deepcopy(BASE)
            ledger["events"][2]["conversion_prices"] = {"seed": written}
            [w] = [w for w in build_ledger(ledger)[2]["warnings"] if w["code"] == "conversion_price_without_anti_dilution"]
            self.assertIn(f"from $0.333333 to {words} in this round", w["text"], written)


if __name__ == "__main__":
    unittest.main()
