// The packages `scripts/ocf-schema-check.py` checks against OCF 1.2.0's schemas (11m review; run locally, CI doesn't):
// every package the export's round-trip tests write, each ledger as of each event's date, written twice, with its
// blanks left out and listed (O17) and with each filled in by the tests' stand-in. One JSON line a package.
//
//     node scripts/ocf-schema-packages.ts local/ocf-schema-check.jsonl
//     node scripts/ocf-schema-packages.ts local/ocf-schema-check.jsonl --ledgers local/ledger-fuzz.jsonl
//
// `--ledgers` adds random ledgers, one a line, as `scripts/ledger-fuzz.py` writes them (`{"ledger": ...}`) or bare;
// one the engine refuses is counted and left out. Nothing here is a real cap table: the cases', the tests' and the
// fuzz's ledgers only.

import { createWriteStream, readFileSync } from "node:fs";

import { InputError, LedgerRefusal, buildLedger } from "../packages/engine/src/index.ts";
import { writeOcf } from "../packages/engine/src/ocf-write.ts";
import { eventDates, roundTripLedgers, standIn } from "../packages/engine/test/support/ocf-write.ts";

type Json = Record<string, unknown>;

const args = process.argv.slice(2);
const out = args[0];
if (!out || out.startsWith("--")) throw new Error("usage: node scripts/ocf-schema-packages.ts <out.jsonl> [--ledgers <file.jsonl>]");
const at = args.indexOf("--ledgers");
const ledgersFile = at >= 0 ? args[at + 1] : undefined;

const ledgers = roundTripLedgers();
let refused = 0;
if (ledgersFile) {
  readFileSync(ledgersFile, "utf8").trim().split("\n").forEach((line, n) => {
    const parsed = JSON.parse(line) as Json;
    const ledger = (parsed.ledger ?? parsed) as Json;
    try {
      buildLedger(ledger);
    } catch (e) {
      if (!(e instanceof InputError) && !(e instanceof LedgerRefusal)) throw e;
      refused++;
      return;
    }
    ledgers.push({ name: `${ledgersFile}#${n + 1}`, ledger, dates: eventDates(ledger) });
  });
}

const stream = createWriteStream(out);
let packages = 0;
for (const { name, ledger, dates } of ledgers) {
  for (const date of dates) {
    const blank = writeOcf(ledger, date);
    const filled = writeOcf(ledger, date, { fill: blank.toFill.map((b) => ({ ...b, value: standIn(b) })) });
    const files = (e: typeof blank) => e.files.map((f) => ({ name: f.name, text: f.text }));
    stream.write(`${JSON.stringify({ name, date, toFill: blank.toFill, blank: files(blank), filled: files(filled), notes: [...new Set(filled.notes.map((n) => n.code))] })}\n`);
    packages++;
  }
}
stream.end();
console.log(`${packages} packages from ${ledgers.length} ledgers${ledgersFile ? `, ${refused} of ${ledgersFile}'s refused by the engine and left out` : ""}, written to ${out}`);
