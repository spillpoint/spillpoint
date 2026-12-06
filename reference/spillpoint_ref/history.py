"""An OCF import's history (O22 to O28, C22, 12b1): the tables a package's history builds, once read as a ledger.

The reference doesn't read OCF (C16). A history case reads its package into a ledger by hand, in `read.json`: what
`readOcfLedger` gives, `result`, with each blank `null`, and, for a fixture, what its change to the package changes in
that reading. Where the case says `generated_by`, the reference builds the tables from that ledger with `build_ledger`,
as for a ledger case (C21): each blank filled as `fill` gives it, and each fixture's ledger as its `ledger_change` makes
it. `reference/history.py` writes and checks them; `reference/generate.py` passes `history-` folders by.
"""

import json
from pathlib import Path

from .ledger import apply_change, build_ledger


def series_in(ledger, sid):
    """The series a blank names: a recorded round's own, or a series of its own one of its conversions gives (L13)."""
    for ev in ledger["events"]:
        if ev["type"] != "recorded_round":
            continue
        if ev["series"]["id"] == sid:
            return ev["series"]
        for c in ev.get("conversions", []):
            if isinstance(c.get("series"), dict) and c["series"]["id"] == sid:
                return c["series"]
    raise ValueError(f"fill: no series {sid} in the ledger")


def filled(ledger, fill):
    """C22: the ledger with each blank filled, as the case's locked case has it, so its tables can be built. A blank
    filled that isn't blank is an error, so a case can't fill over what its package says."""
    out = json.loads(json.dumps(ledger))
    for f in fill:
        if "security" in f:
            target = series_in(out, f["security"])
        elif "plan" in f:
            target = out["plan"]
        else:
            raise ValueError(f"fill: {f} names no series or plan")
        if target.get(f["field"]) is not None:
            raise ValueError(f"fill: {f['field']} of {f.get('security') or f.get('plan')} isn't blank")
        target[f["field"]] = f["value"]
    return out


def run_history_case(folder):
    """A history case the reference works out (C22): every event's table, movements, pool change and warnings, as a
    ledger case gives them (C21), from the ledger `read.json` reads by hand; and for each fixture, every warning its
    ledger gives, the base's that still apply included, and the table after each event a warning is on, as ledger-05's
    fixtures give them."""
    folder = Path(folder)
    read = json.loads((folder / "read.json").read_text())
    ledger = filled(read["result"]["ledger"], read.get("fill", []))
    out = {"case": folder.name, "generated_by": "reference/history.py", "cap_tables": build_ledger(ledger)}
    fixtures = {}
    for name, fx in sorted(read.get("fixtures", {}).items()):
        tables = build_ledger(apply_change(ledger, fx["ledger_change"]))
        warnings = [w for t in tables for w in t["warnings"]]
        on = {w["event"] for w in warnings}
        fixtures[name] = {
            "warnings": warnings,
            "cap_tables": [{"after_event": t["after_event"], "cap_table": t["cap_table"]} for t in tables if t["after_event"] in on],
        }
    if fixtures:
        out["fixtures"] = fixtures
    return out
