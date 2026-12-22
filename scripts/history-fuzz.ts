// 12c2's check 4 (notes/plan-ocf-history.md, section 7; O28), run locally, as 11h's fuzz is (CI doesn't): 11h's random
// ledgers through check 3, each written by writeOcf at each event's date, its blanks filled, read back by
// readOcfLedger and built, against the original's table as of every date up to the export's. Then each ledger's whole
// history, read back as of its last event, is built by the reference's build_ledger too and compared with the engine's
// as 11h's fuzz compares them (`scripts/ledger-fuzz.ts`).
//
//     python3 scripts/ledger-fuzz.py --seed 1 --count 300 --out local/ledger-fuzz-12c2.jsonl
//     node scripts/history-fuzz.ts local/ledger-fuzz-12c2.jsonl
//
// It prints how many ledgers and packages it ran, what each package came back as: read, or refused by which of check
// 3's allowances, or refused otherwise, by term; how many differed from the original; and then the reference's
// comparison. Nothing here is a real cap table: 11h's ledgers are drawn at random.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import { InputError, LedgerRefusal, buildLedger } from "../packages/engine/src/index.ts";
import { checkThree } from "../packages/engine/test/support/history-round-trip.ts";
import { eventDates } from "../packages/engine/test/support/ocf-write.ts";

type Json = Record<string, unknown>;

const file = process.argv[2];
if (!file) throw new Error("usage: node scripts/history-fuzz.ts <ledgers.jsonl>, as scripts/ledger-fuzz.py writes them");
const root = resolve(import.meta.dirname, "..");
const lines = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l) as { n: number; ledger: Json });

const outcomes = new Map<string, { count: number; examples: string[] }>();
const tally = (kind: string, example: string) => {
  const o = outcomes.get(kind) ?? { count: 0, examples: [] };
  o.count++;
  if (o.examples.length < 3) o.examples.push(example.slice(0, 300));
  outcomes.set(kind, o);
};
let ran = 0;
let refusedByTheEngine = 0;
let packages = 0;
let tables = 0;
let differing = 0;
const differences: string[] = [];
const histories: { n: number; ledger: Json }[] = [];

for (const { n, ledger } of lines) {
  try {
    buildLedger(ledger);
  } catch (e) {
    if (!(e instanceof InputError) && !(e instanceof LedgerRefusal)) throw e;
    refusedByTheEngine++;
    continue;
  }
  ran++;
  const dates = eventDates(ledger);
  dates.forEach((date, k) => {
    packages++;
    const c = checkThree(ledger, date);
    tables += c.dates;
    const kind = c.outcome === "read" ? "read" : c.refusal && !c.differences.length ? `refused, allowed: ${c.outcome} (${c.refusal.term})` : `refused: ${c.refusal?.term}`;
    tally(kind, `ledger ${n} as of ${date}${c.refusal ? `: ${c.refusal.message}` : ""}`);
    if (c.outcome === "read" && c.differences.length) {
      differing++;
      if (differences.length < 5) differences.push(`ledger ${n} as of ${date}: ${c.differences[0]!.slice(0, 400)}`);
    }
    // The whole history, as of the last event, for the reference.
    if (k === dates.length - 1 && c.history) histories.push({ n, ledger: c.history });
  });
}

console.log(`${lines.length} random ledgers; ${refusedByTheEngine} the engine refuses, as 11h's fuzz draws one in ten, left out; ${ran} ran.`);
console.log(`${packages} packages, one at each event's date; ${tables} tables compared.`);
for (const [kind, o] of [...outcomes.entries()].sort((a, b) => b[1].count - a[1].count)) {
  console.log(`  ${o.count} × ${kind}`);
  if (kind !== "read") for (const e of o.examples) console.log(`      ${e}`);
}
console.log(differing === 0 ? "Every package read back gives the original's tables, but for what check 3 allows." : `${differing} packages read back differ:`);
for (const d of differences) console.log(`  ${d}`);

// Each history, built by the reference's build_ledger, then compared with the engine's as 11h's fuzz compares them.
const dir = dirname(resolve(file));
const given = join(dir, "history-fuzz-histories.jsonl");
const built = join(dir, "history-fuzz-reference.jsonl");
writeFileSync(given, histories.map((h) => JSON.stringify(h)).join("\n") + "\n");
execFileSync("python3", ["-I", join(root, "scripts", "ledger-fuzz.py"), "--build", given, "--out", built], { stdio: "inherit" });
console.log(`\n${histories.length} histories, each read back as of its ledger's last event, built by the reference and the engine:`);
try {
  process.stdout.write(execFileSync("node", [join(root, "scripts", "ledger-fuzz.ts"), built], { encoding: "utf8", env: { ...process.env, NODE_NO_WARNINGS: "1" } }));
} catch (e) {
  process.stdout.write(String((e as { stdout?: string }).stdout ?? e));
  process.exitCode = 1;
}
