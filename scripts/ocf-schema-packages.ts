// The packages `scripts/ocf-schema-check.py` checks against OCF 1.2.0's schemas (11m review; run locally, CI doesn't):
// every package the export's round-trip tests write, each ledger as of each event's date, written twice, with its
// blanks left out and listed (O17) and with each filled in by the tests' stand-in. One JSON line a package. Since 12d2
// Quillfern's and Millrace's histories too, read from their packages, and each ledger with recorded purchases written
// again with every purchase's amount as worked out, so with no cost basis (O16); and since 12d3 Quillfern's history as
// a company formed outside the US.
//
//     node scripts/ocf-schema-packages.ts local/ocf-schema-check.jsonl
//     node scripts/ocf-schema-packages.ts local/ocf-schema-check.jsonl --ledgers local/ledger-fuzz.jsonl
//
// `--ledgers` adds random ledgers, one a line, as `scripts/ledger-fuzz.py` writes them (`{"ledger": ...}`) or bare;
// one the engine refuses is counted and left out. Nothing here is a real cap table: the cases', the tests' and the
// fuzz's ledgers only.

import { createWriteStream, readFileSync } from "node:fs";

import { InputError, LedgerRefusal, buildLedger, readOcfLedger } from "../packages/engine/src/index.ts";
import { writeOcf } from "../packages/engine/src/ocf-write.ts";
import { FORMED_IN, fillLedger, quillfernFormedIn } from "../packages/engine/test/support/history.ts";
import { packageFiles } from "../packages/engine/test/support/ocf.ts";
import { eventDates, everyPurchase, roundTripLedgers, standIn } from "../packages/engine/test/support/ocf-write.ts";

type Json = Record<string, unknown>;

const args = process.argv.slice(2);
const out = args[0];
if (!out || out.startsWith("--")) throw new Error("usage: node scripts/ocf-schema-packages.ts <out.jsonl> [--ledgers <file.jsonl>]");
const at = args.indexOf("--ledgers");
const ledgersFile = at >= 0 ? args[at + 1] : undefined;

const ledgers: (ReturnType<typeof roundTripLedgers>[number] & { workedOutAmounts?: Record<string, string[]> })[] = roundTripLedgers();
for (const name of ["ocf-12-ledger", "ocf-11-millrace"]) {
  const history = readOcfLedger(packageFiles(name));
  const ledger = fillLedger(history.ledger as Json, history.to_fill.map((b) => ({ ...b, value: "non_participating" })));
  ledgers.push({ name: `${name}, read with its history`, ledger, dates: eventDates(ledger) });
}
// 12d3: a company formed outside the US, its state "BR-SC" say (O17, O22), and one with no state.
for (const at of FORMED_IN) {
  const ledger = readOcfLedger(quillfernFormedIn(at)).ledger as Json;
  ledgers.push({ name: `ocf-12-ledger, formed in ${at.country}${at.subdivision ? `-${at.subdivision}` : ""}`, ledger, dates: eventDates(ledger) });
}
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

for (const l of [...ledgers]) {
  const all = everyPurchase(l.ledger);
  if (all) ledgers.push({ ...l, name: `${l.name}, its amounts worked out`, workedOutAmounts: all });
}

const stream = createWriteStream(out);
let packages = 0;
for (const { name, ledger, dates, workedOutAmounts } of ledgers) {
  const options = workedOutAmounts ? { workedOutAmounts } : {};
  for (const date of dates) {
    const blank = writeOcf(ledger, date, options);
    const filled = writeOcf(ledger, date, { ...options, fill: blank.toFill.map((b) => ({ ...b, value: standIn(b) })) });
    const files = (e: typeof blank) => e.files.map((f) => ({ name: f.name, text: f.text }));
    stream.write(`${JSON.stringify({ name, date, toFill: blank.toFill, blank: files(blank), filled: files(filled), notes: [...new Set(filled.notes.map((n) => n.code))] })}\n`);
    packages++;
  }
}
stream.end();
console.log(`${packages} packages from ${ledgers.length} ledgers${ledgersFile ? `, ${refused} of ${ledgersFile}'s refused by the engine and left out` : ""}, written to ${out}`);
