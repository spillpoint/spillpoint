// 12g's whole sweep (O27), run locally (CI tries each field of each kind of object once, in
// packages/engine/test/history-refuses.test.ts): every field of every object in case 12's, case 11's and Larkspur's
// packages and in history-03's fixtures, one at a time, left out, emptied, or naming nothing the package has.
//
//     node scripts/history-sweep.ts            all 32 packages
//     node scripts/history-sweep.ts --three    case 12's, case 11's and Larkspur's alone
//     node scripts/history-sweep.ts 1/8        one part of eight, to run the parts at once
//
// It prints how many changes it tried and how each ended, then each one that ended wrong: something thrown that isn't a
// refusal, or a message with a list or a date that came out empty. It exits 1 if any did.

import { fixturePackage, historyFixtureNames } from "../packages/engine/test/support/history.ts";
import { eachChange, sweepOutcome } from "../packages/engine/test/support/history-sweep.ts";
import { packageFiles } from "../packages/engine/test/support/ocf.ts";

const three = process.argv.includes("--three");
const part = process.argv.map((a) => /^(\d+)\/(\d+)$/.exec(a)).find((m) => m != null);
const [nth, parts] = part ? [Number(part[1]), Number(part[2])] : [1, 1];

const packages = [
  ...["ocf-12-ledger", "ocf-11-millrace", "ocf-01-larkspur"].map((name) => ({ name, files: packageFiles(name) })),
  ...(three ? [] : historyFixtureNames("history-03-read").map((name) => ({ name, files: fixturePackage("history-03-read", name, "ocf-12-ledger") }))),
];

const ended = new Map<string, number>();
const wrong: string[] = [];
let turn = 0;
for (const { name, files } of packages) {
  for (const tried of eachChange(files)) {
    if (turn++ % parts !== nth - 1) continue;
    const outcome = sweepOutcome(tried.files);
    ended.set(outcome.ended, (ended.get(outcome.ended) ?? 0) + 1);
    if (outcome.wrong) wrong.push(`${name}, ${tried.on}, ${tried.what}: ${outcome.wrong}`);
  }
}
console.log(`${packages.length} packages, ${[...ended.values()].reduce((t, n) => t + n, 0)} changes tried${part ? `, part ${nth} of ${parts}` : ""}`);
for (const [how, n] of [...ended].sort(([a], [b]) => a.localeCompare(b))) console.log(`  ${how}: ${n}`);
console.log(`${wrong.length} ended wrong`);
for (const w of wrong) console.log(`  ${w}`);
if (wrong.length > 0) process.exitCode = 1;
