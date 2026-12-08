"""An OCF import's history (C22, 12b1): the history cases' ledgers, read from their packages by hand.

- history-02's tables, warnings and fixture are what the reference's build_ledger gives for the ledger its read.json
  reads, Series B's blank participation filled as Millrace's locked case has it, and its fixture's ledger as its
  `ledger_change` makes it.
- Its last table is OCF case 11's import, the same blank filled, each tier in no order (they're pari passu).
- Each case's `sources` name each event's transactions in the ledger's order, and every transaction in its package is
  named once, in an event or left out.
- `reference/generate.py` passes `history-` folders by.
- A fill names a blank, never what the package says.
- history-03's fixtures (12b2): each has its reading and its results, and each ledger_change is C21's steps, made to
  history-01's ledger without error, so a fixture can't drift from its base.
- history-04's refusals (12b3): one for each HistoryRefusal term but the last two (O27), each naming its OCF id and
  date in its words, none of them L15's forbidden words.
- history-05 (12b3): every OCF case and fixture, and history-06's packages, once, and ocf-03's refusals as its own
  expected.json has them.
- history-06 (12b3): three transfers that don't add up, each readOcf's refusal from 12c1, quantities_dont_reconcile on
  the transfer, its words naming it first and using none of L15's forbidden words.
"""

import contextlib
import io
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import generate  # noqa: E402
from spillpoint_ref.history import filled, run_history_case  # noqa: E402
from spillpoint_ref.ledger import apply_change, build_ledger  # noqa: E402

CASES = Path(__file__).resolve().parent.parent.parent / "cases"
HISTORY = sorted(p for p in CASES.iterdir() if p.name.startswith("history-"))


def read_json(path):
    return json.loads(Path(path).read_text())


class HistoryCases(unittest.TestCase):
    def test_there_are_the_two_whole_packages_the_fixtures_and_the_refusals(self):
        self.assertEqual([p.name for p in HISTORY], ["history-01-quillfern", "history-02-millrace", "history-03-read",
                                                     "history-04-refused", "history-05-every-ocf-case", "history-06-transfers-refused"])

    def test_history_02_is_what_the_reference_builds_from_its_ledger_and_its_fixture(self):
        folder = CASES / "history-02-millrace"
        self.assertEqual(read_json(folder / "expected.json"), run_history_case(folder))

    def test_history_02s_fixture_is_its_one_change_to_the_package(self):
        folder = CASES / "history-02-millrace"
        read = read_json(folder / "read.json")
        self.assertEqual(sorted(read["fixtures"]), sorted(p.name for p in (folder / "fixtures").glob("*.json")))
        fixture = read_json(folder / "fixtures" / "cost-basis.json")
        self.assertEqual([s["path"] for s in fixture["change"]], ["tx-09.cost_basis", "tx-16.cost_basis", "tx-17.cost_basis", "tx-22.cost_basis"])

    def test_history_02s_purchases_check_clean_at_their_papers_amounts(self):
        # The fixture's warnings are the base's: no purchase differs from its amount ÷ the price, rounded down (L14).
        expected = read_json(CASES / "history-02-millrace" / "expected.json")
        base = [w for t in expected["cap_tables"] for w in t["warnings"]]
        self.assertEqual(expected["fixtures"]["cost-basis.json"]["warnings"], base)
        self.assertEqual([(w["code"], w["subject"]) for w in base],
                         [("recorded_differs", "sec-11"), ("recorded_differs", "sec-13"), ("conversion_price_without_anti_dilution", "series_a")])

    def test_history_02s_last_table_is_case_11s_import(self):
        read = read_json(CASES / "history-02-millrace" / "read.json")
        last = build_ledger(filled(read["result"]["ledger"], read["fill"]))[-1]["cap_table"]
        imported = read_json(CASES / "ocf-11-millrace" / "expected.json")["result"]["cap_table"]
        for f in read["fill"]:
            next(s for s in imported["securities"] if s["id"] == f["security"])[f["field"]] = f["value"]

        def same(t):
            return {
                "holders": sorted(h["id"] for h in t["holders"]),
                "securities": sorted(json.dumps({k: v for k, v in s.items() if k not in ("approx", "conversion_ratio")}, sort_keys=True)
                                     for s in t["securities"]),
                "seniority": [sorted(tier) for tier in t["seniority"]],
                "positions": sorted(json.dumps(p, sort_keys=True) for p in t["positions"]),
                "unissued_pool": int(t["unissued_pool"]),
            }

        self.assertEqual(same(last), same(imported))

    def test_sources_name_every_transaction_once(self):
        for folder in (p for p in HISTORY if (p / "read.json").exists() and "result" in read_json(p / "read.json")):
            read = read_json(folder / "read.json")
            events = [e["id"] for e in read["result"]["ledger"]["events"]]
            self.assertEqual([s["event"] for s in read["sources"]], events, folder.name)
            transactions = [t["id"] for t in read_json(CASES / read["package"] / "package" / "Transactions.ocf.json")["items"]]
            named = [x for s in read["sources"] for x in s["from"] if x in transactions] + read["left_out"]
            self.assertEqual(sorted(named), sorted(transactions), folder.name)
            self.assertEqual(len(named), len(set(named)), folder.name)

    def test_history_03s_fixtures_each_have_a_reading_and_results(self):
        folder = CASES / "history-03-read"
        read, expected = read_json(folder / "read.json"), read_json(folder / "expected.json")
        names = sorted(p.name for p in (folder / "fixtures").glob("*.json"))
        self.assertEqual(len(names), 29)
        self.assertEqual(sorted(read["fixtures"]), names)
        self.assertEqual(sorted(expected["fixtures"]), names)
        base = read_json(CASES / read["base"] / "read.json")["result"]["ledger"]
        for name in names:
            fixture = read_json(folder / "fixtures" / name)
            self.assertEqual(sorted(fixture), sorted(k for k in ("about", "ocf_version", "change") if k in fixture), name)
            fx = read["fixtures"][name]
            changed = {e["id"] for e in apply_change(base, fx["ledger_change"])["events"]}
            before = {e["id"] for e in base["events"]}
            given = {src["event"] for src in fx.get("sources", [])}
            self.assertLessEqual(given, changed, name)
            self.assertFalse(set(fx.get("sources_removed", [])) & changed, name)
            self.assertLessEqual(changed - before, given, name)

    def test_history_04_refuses_once_for_each_term(self):
        folder = CASES / "history-04-refused"
        expected = read_json(folder / "expected.json")
        self.assertEqual(sorted(expected["fixtures"]), sorted(p.name for p in (folder / "fixtures").glob("*.json")))
        terms = ["several_plans", "several_common_classes", "grant_outside_plan", "rsu", "option_transfer", "stock_conversion",
                 "consolidation", "split", "plan_total_down", "plan_returns_mixed", "conversion_price_outside_round",
                 "conversion_price_not_issue_price", "conversion_outside_round", "conversion_in_part", "convertible_in_part",
                 "round_unclear", "no_round_price", "named_before_retraction", "results_dont_add_up", "outstanding_terms"]
        self.assertEqual(sorted(f["refused"]["term"] for f in expected["fixtures"].values()), sorted(terms))
        for name, f in expected["fixtures"].items():
            r = f["refused"]
            self.assertEqual(sorted(r), ["date", "message", "term", "transaction"], name)
            y, m, d = r["date"].split("-")
            when = f"{['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][int(m) - 1]} {int(d)}, {y}"
            self.assertTrue(r["message"].startswith(f"{r['transaction']}, "), name)
            self.assertIn(when, r["message"], name)
            for word in ("must", "invalid", "illegal", "you should"):
                self.assertNotIn(word, r["message"].lower(), name)

    def test_history_05_names_every_ocf_case_and_fixture_once(self):
        packages = read_json(CASES / "history-05-every-ocf-case" / "expected.json")["packages"]
        every = {f"history-06-transfers-refused/{f.name}" for f in (CASES / "history-06-transfers-refused" / "fixtures").glob("*.json")}
        for d in sorted(CASES.glob("ocf-*")):
            if (d / "package").is_dir():
                every.add(d.name)
            if (d / "fixtures").is_dir():
                every |= {f"{d.name}/{f.name}" for f in (d / "fixtures").glob("*.json")}
        self.assertEqual(set(packages), every)
        for name, outcome in packages.items():
            self.assertEqual(len(outcome), 1, name)
            self.assertIn(next(iter(outcome)), ("read", "refused", "import_refused"), name)
        for name, f in read_json(CASES / "ocf-03-refused" / "expected.json")["fixtures"].items():
            self.assertEqual(packages[f"ocf-03-refused/{name}"], {"import_refused": f["refused"]})
        for name in ("ocf-11-millrace", "ocf-12-ledger"):
            case = packages[name]["read"]["history_case"]
            self.assertEqual(packages[name]["read"]["events"], len(read_json(CASES / case / "read.json")["result"]["ledger"]["events"]))

    def test_history_06_is_readOcfs_refusal_of_each_transfer(self):
        folder = CASES / "history-06-transfers-refused"
        expected = read_json(folder / "expected.json")
        self.assertEqual(sorted(expected["fixtures"]), sorted(p.name for p in (folder / "fixtures").glob("*.json")))
        self.assertEqual(len(expected["fixtures"]), 3)
        five = read_json(CASES / "history-05-every-ocf-case" / "expected.json")["packages"]
        for name, f in expected["fixtures"].items():
            r = f["import_refused"]
            self.assertEqual((r["kind"], r["term"]), ("malformed", "quantities_dont_reconcile"), name)
            self.assertTrue(r["message"].startswith(f"{r['subject']}: "), name)
            for word in ("must", "invalid", "illegal", "you should"):
                self.assertNotIn(word, r["message"].lower(), name)
            self.assertEqual(five[f"history-06-transfers-refused/{name}"], {"import_refused": {k: r[k] for k in ("kind", "term", "subject")}})

    def test_generate_passes_history_folders_by(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            generate.main([p.name for p in HISTORY] + ["--check"])
        self.assertEqual(out.getvalue(), "")

    def test_a_fill_names_a_blank(self):
        read = read_json(CASES / "history-02-millrace" / "read.json")
        with self.assertRaisesRegex(ValueError, "isn't blank"):
            filled(read["result"]["ledger"], [{"security": "series_a", "field": "participation", "value": "participating"}])
        with self.assertRaisesRegex(ValueError, "no series"):
            filled(read["result"]["ledger"], [{"security": "series_c", "field": "participation", "value": "participating"}])


if __name__ == "__main__":
    unittest.main()
