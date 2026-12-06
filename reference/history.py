#!/usr/bin/env python3
"""Write or check each history case's expected.json the reference works out (C22, 12b1), from the ledger its read.json
reads by hand. `reference/generate.py` passes `history-` folders by; a history case worked by hand says `worked_by`.

    python3 reference/history.py            # write cases/history-*/expected.json where the reference works it out
    python3 reference/history.py --check    # fail if any differs
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from spillpoint_ref.history import run_history_case  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CASES = ROOT / "cases"


def generated(d):
    """C22: a history case whose tables the reference works out says so in read.json, `tables_generated_by`."""
    return "tables_generated_by" in json.loads((d / "read.json").read_text())


def main(argv):
    check = "--check" in argv
    failed = []
    for d in sorted(p for p in CASES.iterdir() if p.name.startswith("history-") and (p / "read.json").exists() and generated(p)):
        text = json.dumps(run_history_case(d), indent=2) + "\n"
        target = d / "expected.json"
        if check:
            if not target.exists() or target.read_text() != text:
                failed.append(d.name)
                print(f"MISMATCH {d.name}: expected.json differs from the reference output")
            else:
                print(f"ok {d.name}")
        else:
            target.write_text(text)
            print(f"wrote {target.relative_to(ROOT)}")
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main(sys.argv[1:])
