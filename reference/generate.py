#!/usr/bin/env python3
"""Generate or check every case's expected.json from its inputs.json, or, for a fixture case the reference works out, from
its bases and fixtures (C21, 11g).

    python3 reference/generate.py            # write cases/*/expected.json
    python3 reference/generate.py --check    # fail if any expected.json differs
    python3 reference/generate.py millrace   # one case only
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from spillpoint_ref.case import run_case  # noqa: E402
from spillpoint_ref.ledger import run_fixture_case, run_ledger_case  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CASES = ROOT / "cases"


def render(obj):
    return json.dumps(obj, indent=2) + "\n"


def hand_worked(d):
    target = d / "expected.json"
    return target.exists() and "worked_by" in json.loads(target.read_text())


def main(argv):
    check = "--check" in argv
    names = [a for a in argv if not a.startswith("--")]
    dirs = [CASES / n for n in names] if names else sorted(p for p in CASES.iterdir() if (p / "inputs.json").exists() or (p / "bases").is_dir())
    # C21: a ledger case worked by hand says so in its expected.json, and is passed by; the reference writes the others (11f).
    dirs = [d for d in dirs if not (d.name.startswith("ledger-") and hand_worked(d))]
    dirs = [d for d in dirs if not d.name.startswith("history-")]  # C22: an OCF package read as a ledger; reference/history.py writes them.
    failed = []
    for d in dirs:
        if (d / "bases").is_dir():
            # C21 (11g): a fixture case with its own base ledgers, each a locked case recorded as issued.
            text = render(run_fixture_case(d))
        else:
            inputs = json.loads((d / "inputs.json").read_text())
            text = render(run_ledger_case(inputs) if d.name.startswith("ledger-") else run_case(inputs))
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
