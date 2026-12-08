#!/usr/bin/env python3
"""Random ledgers, built by the reference, for 11h's fuzz of the engine's ledger (run locally; CI doesn't).

11h's fuzz, and 11i's with a recorded round's check. Each ledger is made only of the events the reference reads (`issue`, `plan_increase`, `grant_options`, `safes`, `notes`,
`recorded_round`, `later_closing`), with a company record, holders and, most often, a plan. About one in ten has one
event the ledger refuses, so refusals are compared too. Each is written out with what the reference's `build_ledger`
gives for it, its tables or its error, as one JSON line; `scripts/ledger-fuzz.ts` runs the engine on the same ledgers
and compares.

    python3 scripts/ledger-fuzz.py --seed 1 --count 2000 --out local/ledger-fuzz.jsonl
    node scripts/ledger-fuzz.ts local/ledger-fuzz.jsonl

With `--build <file.jsonl>`, it builds the ledgers given, one `{n, ledger}` a line, in place of drawing them: 12c2's
check 4 (`scripts/history-fuzz.ts`) gives it the histories `readOcfLedger` reads back.

Nothing here is a real cap table: holders are "Holder 0", "Holder 1" and so on, and every number is drawn at random.
"""

import argparse
import datetime
import signal
import json
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "reference"))

from spillpoint_ref.ledger import build_ledger  # noqa: E402

PRICES = ["0.5", "0.75", "1", "1.2", "1.25", "1.5", "2", "2.5", "3.4", "2.50", "1.0821", "0.463515", "1.082112", "2.476923", "1.167019"]
STRIKES = ["0.05", "0.1", "0.25", "0.4", "1"]


def iso(d):
    return d.isoformat()


class Gen:
    def __init__(self, rng):
        self.rng = rng
        self.n = 0
        self.lot_n = 0

    def eid(self, kind):
        self.n += 1
        return f"{kind}_{self.n}"

    def lot(self, prefix):
        self.lot_n += 1
        return f"{prefix}-{self.lot_n}"

    def ledger(self):
        rng = self.rng
        holders = [{"id": f"h{i}", "name": f"Holder {i}", "kind": rng.choice(["person", "organization"])} for i in range(rng.randint(4, 9))]
        hid = [h["id"] for h in holders]
        has_plan = rng.random() < 0.8
        plan = {"id": "plan", "name": "Stock Plan", "returns_to_pool": rng.random() < 0.5} if has_plan else None
        day = datetime.date(2020, 1, 1) + datetime.timedelta(days=rng.randint(0, 300))
        company = {"legal_name": "Fuzz Co, Inc.", "state": "Delaware", "incorporated": iso(day), "par_value": "0.0001"}
        if rng.random() < 0.85:
            company["authorized"] = [{"class": "common", "shares": rng.choice([8_000_000, 15_000_000, 20_000_000, 50_000_000])}]

        events = []
        reserved = 0
        series = []  # ids of preferred series
        safes, notes, rounds = [], [], []

        def when(undated_ok=True):
            nonlocal day
            if undated_ok and rng.random() < 0.05:
                return None
            day = day + datetime.timedelta(days=rng.randint(0, 120))
            return iso(day)

        def lot_field(line, prefix):
            if rng.random() < 0.7:
                line["lot"] = self.lot(prefix)
            return line

        # Founders first.
        lines = [lot_field({"holder": h, "shares": rng.randrange(500_000, 5_000_001, 1000)}, "cs") for h in rng.sample(hid, rng.randint(1, 3))]
        if rng.random() < 0.15:
            lines.append({"holder": lines[0]["holder"], "shares": rng.randrange(10_000, 500_001, 1000)})
        events.append({"id": self.eid("founders"), "date": iso(day), "type": "issue",
                       "security": {"id": "common", "name": "Common Stock", "kind": "common"}, "issues": lines})

        for _ in range(rng.randint(3, 14)):
            kinds = ["issue", "grant_options", "grant_options", "safes", "notes", "recorded_round"]
            if has_plan:
                kinds += ["plan_increase", "plan_increase"]
            if rounds:
                kinds.append("later_closing")
            kind = rng.choice(kinds)
            if kind == "issue":
                lines = [lot_field({"holder": h, "shares": rng.randrange(10_000, 1_000_001, 1000)}, "cs") for h in rng.sample(hid, rng.randint(1, 2))]
                if has_plan and rng.random() < 0.1:
                    lines[0]["under_plan"] = True
                events.append({"id": self.eid("issue"), "date": when(), "type": "issue",
                               "security": {"id": "common", "name": "Common Stock", "kind": "common"}, "issues": lines})
            elif kind == "plan_increase":
                reserved += rng.choice([0, 250_000, 500_000, 1_000_000, 2_000_000])
                events.append({"id": self.eid("plan"), "date": when(), "type": "plan_increase", "shares_reserved": reserved})
            elif kind == "grant_options":
                grants = []
                for h in rng.sample(hid, rng.randint(1, 3)):
                    g = lot_field({"holder": h, "shares": rng.randrange(10_000, 600_001, 1000), "strike": rng.choice(STRIKES)}, "opt")
                    if rng.random() < 0.5:
                        g["expires"] = "2035-01-01"
                    if rng.random() < 0.3:
                        g["kind"] = rng.choice(["iso", "nso"])
                    grants.append(g)
                if rng.random() < 0.1:
                    grants.append({"holder": grants[0]["holder"], "shares": rng.randrange(10_000, 100_001, 1000), "strike": grants[0]["strike"]})
                events.append({"id": self.eid("grants"), "date": when(), "type": "grant_options", "grants": grants})
            elif kind == "safes":
                lines = []
                for h in rng.sample(hid, rng.randint(1, 2)):
                    sid = f"safe-{self.eid('s')}"
                    capped = rng.random() < 0.6
                    discount = rng.choice(["0", "0.1", "0.2"]) if capped or rng.random() < 0.8 else "0"
                    f = {"id": sid, "holder": h, "purchase_amount": str(rng.randrange(50_000, 2_000_001, 5000)),
                         "post_money_cap": str(rng.randrange(5_000_000, 40_000_001, 1_000_000)) if capped else None, "discount": discount}
                    if rng.random() < 0.15:
                        f["mfn"] = True
                    lines.append(f)
                    safes.append(sid)
                events.append({"id": self.eid("safes"), "date": when(False), "type": "safes", "safes": lines})
            elif kind == "notes":
                date = when(False)
                nid = f"note-{self.eid('n')}"
                n = {"id": nid, "holder": rng.choice(hid), "principal": str(rng.randrange(50_000, 1_000_001, 5000)), "interest_rate": "0.06",
                     "interest_method": "simple", "issue_date": date, "valuation_cap": str(rng.randrange(4_000_000, 30_000_001, 1_000_000)) if rng.random() < 0.7 else None,
                     "cap_type": "pre_money", "conversion_base": "with_pool", "discount": rng.choice(["0", "0.2"]), "repayment_multiple": "1"}
                if rng.random() < 0.5:
                    n["maturity"] = iso(datetime.date.fromisoformat(date) + datetime.timedelta(days=730))
                notes.append(nid)
                events.append({"id": self.eid("notes"), "date": date, "type": "notes", "notes": [n]})
            elif kind == "recorded_round":
                k = len(rounds) + 1
                sid = f"series_{k}"
                price = rng.choice(PRICES)
                participation = rng.choice(["non_participating", "participating"])
                s = {"id": sid, "name": f"Series {k} Preferred", "kind": "preferred", "preference_multiple": "1", "participation": participation,
                     "cap_multiple": None, "anti_dilution": rng.choice(["none", "broad_based"])}
                if rng.random() < 0.7:
                    s["authorized_shares"] = rng.choice([2_000_000, 5_000_000, 10_000_000])
                purchases = []
                for h in rng.sample(hid, rng.randint(1, 3)):
                    amount = rng.randrange(100_000, 5_000_001, 50_000)
                    shares = int(amount / float(price)) + rng.choice([0, 0, 0, 1, -1, 100])
                    purchases.append(lot_field({"holder": h, "amount": str(amount), "shares": max(shares, 1)}, "ps"))
                conversions, own = [], None
                for f in list(safes):
                    if rng.random() < 0.8:
                        c = lot_field({"safe": f, "shares": rng.randrange(10_000, 1_000_001, 1), "series": sid}, "cv")
                        if rng.random() < 0.3:
                            # A series of its own, given in full once and named by its id after (L23), or given in full again.
                            if own and rng.random() < 0.5:
                                c["series"] = own["id"]
                            else:
                                own = own or {"id": f"{sid}_safes", "name": f"Series {k} Preferred (from SAFEs)", "original_issue_price": str(round(float(price) * 0.8, 4))}
                                c["series"] = own
                        conversions.append(c)
                        safes.remove(f)
                for n in list(notes):
                    if rng.random() < 0.6:
                        conversions.append(lot_field({"note": n, "shares": rng.randrange(10_000, 1_000_001, 1), "series": sid}, "cv"))
                        notes.remove(n)
                tiers = [[sid] + ([own["id"]] if own and rng.random() < 0.5 else [])]
                if series:
                    tiers += [[x] for x in series] if rng.random() < 0.5 else [list(series)]
                ev = {"id": self.eid("round"), "date": when(), "type": "recorded_round", "series": s, "price_per_share": price,
                      "purchases": purchases, "conversions": conversions, "seniority": tiers}
                if has_plan and rng.random() < 0.5:
                    reserved += rng.choice([0, 500_000, 1_000_000])
                    ev["plan_shares_reserved"] = reserved
                if series and rng.random() < 0.3:
                    ev["conversion_prices"] = {series[0]: rng.choice(["0.4", "0.9", "1"])}
                if rng.random() < 0.3:
                    ev["pre_money"] = str(rng.randrange(5_000_000, 40_000_001, 1_000_000))
                if has_plan and rng.random() < 0.3:
                    ev["pool_target_unissued_percent_post"] = rng.choice(["10", "15", "20"])
                series.append(sid)
                if own:
                    series.append(own["id"])
                rounds.append(ev["id"])
                events.append(ev)
            elif kind == "later_closing":
                purchases = [lot_field({"holder": h, "amount": str(a), "shares": a}, "lc") for h, a in [(rng.choice(hid), rng.randrange(50_000, 1_000_001, 10_000))]]
                events.append({"id": self.eid("closing"), "date": when(), "type": "later_closing", "round": rng.choice(rounds), "purchases": purchases})

        ledger = {"company": company, "holders": holders, "events": events}
        if plan:
            ledger["plan"] = plan
        if rng.random() < 0.1:
            self.refusal(ledger, has_plan, reserved)
        return ledger

    def refusal(self, ledger, has_plan, reserved):
        """One event the ledger refuses, put among the others."""
        rng = self.rng
        events = ledger["events"]
        at = rng.randrange(1, len(events) + 1)
        before = [e for e in events[:at] if e.get("date")]
        last = before[-1]["date"] if before else ledger["company"]["incorporated"]
        choice = rng.choice(["out_of_order", "before_incorporation", "no_round", "plan_down" if has_plan else "plan_without_plan", "duplicate_lot", "unknown_holder"])
        if choice == "out_of_order" and before:
            d = datetime.date.fromisoformat(last) - datetime.timedelta(days=10)
            ev = {"id": self.eid("late"), "date": iso(d), "type": "grant_options", "grants": [{"holder": "h0", "shares": 1000, "strike": "0.1"}]}
        elif choice == "before_incorporation":
            d = datetime.date.fromisoformat(ledger["company"]["incorporated"]) - datetime.timedelta(days=1)
            ev = {"id": self.eid("early"), "date": iso(d), "type": "issue", "security": {"id": "common", "name": "Common Stock", "kind": "common"},
                  "issues": [{"holder": "h0", "shares": 1000}]}
            at = 0
        elif choice == "no_round":
            ev = {"id": self.eid("closing"), "date": last, "type": "later_closing", "round": events[0]["id"], "purchases": [{"holder": "h0", "amount": "1000", "shares": 1000}]}
        elif choice == "plan_down":
            ev = {"id": self.eid("plan"), "date": last, "type": "plan_increase", "shares_reserved": max(reserved - 1, 0) if reserved else 0}
            if reserved == 0:
                ev["shares_reserved"] = 0
                choice = "plan_same"
        elif choice == "plan_without_plan":
            ev = {"id": self.eid("plan"), "date": last, "type": "plan_increase", "shares_reserved": 1_000_000}
        elif choice == "duplicate_lot":
            ev = {"id": self.eid("issue"), "date": last, "type": "issue", "security": {"id": "common", "name": "Common Stock", "kind": "common"},
                  "issues": [{"lot": "dup-1", "holder": "h0", "shares": 1000}, {"lot": "dup-1", "holder": "h1", "shares": 1000}]}
        else:
            ev = {"id": self.eid("issue"), "date": last, "type": "issue", "security": {"id": "common", "name": "Common Stock", "kind": "common"},
                  "issues": [{"holder": "nobody", "shares": 1000}]}
        events.insert(at, ev)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--count", type=int, default=1000)
    ap.add_argument("--out", required=True)
    ap.add_argument("--timeout", type=int, default=20, help="seconds the reference gets for one ledger")
    ap.add_argument("--build", help="ledgers to build instead of drawing them, one {n, ledger} a line: 12c2's check 4 gives it the histories it reads back")
    args = ap.parse_args()
    rng = random.Random(args.seed)
    gen = Gen(rng)

    def too_long(*_):
        raise TimeoutError(f"the reference took more than {args.timeout} seconds")

    given = None
    if args.build:
        with open(args.build) as f:
            given = [json.loads(line) for line in f if line.strip()]

    signal.signal(signal.SIGALRM, too_long)
    with open(args.out, "w") as out:
        for i in range(len(given) if given is not None else args.count):
            n, ledger = (given[i]["n"], given[i]["ledger"]) if given is not None else (i, gen.ledger())
            signal.alarm(args.timeout)
            try:
                result = {"tables": build_ledger(json.loads(json.dumps(ledger)))}
            except Exception as e:  # noqa: BLE001 - what the reference says, whatever it is, is the comparison
                result = {"error": type(e).__name__, "message": str(e)}
            finally:
                signal.alarm(0)
            out.write(json.dumps({"n": n, "ledger": ledger, "reference": result}) + "\n")
            out.flush()


if __name__ == "__main__":
    main()
