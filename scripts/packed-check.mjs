#!/usr/bin/env node
// The engine's packed build, checked as a user would get it (CLAUDE.md, "Checking the packed build", steps 2 and 3;
// 11o, item 5). From the repo root:
//
//   node scripts/packed-check.mjs           packs, installs and checks, then deletes its own temp folder
//   node scripts/packed-check.mjs --keep    the same, keeping the folder to look in
//
// 1. Builds packages/engine and packs it with pnpm, which writes package.json as `pnpm publish` does (CLAUDE.md), into
//    a folder of its own under the system's temp folder. Prints its name, version, files and shasum.
// 2. Installs the tarball into a clean project beside it, `pnpm install --prefer-offline`: decimal.js comes from pnpm's
//    own store when the store has it, and from the npm registry otherwise. `--offline` isn't enough: on a clean
//    checkout, `pnpm install --frozen-lockfile` installs from the lockfile and leaves no metadata for decimal.js in the
//    store, so an offline install can't resolve it (ERR_PNPM_NO_OFFLINE_META; 11o's review, item 6). The install runs
//    before the checks' files are written: its only request is for decimal.js, with nothing of the repo's in it.
// 3. From the installed package, nothing from the repo's sources:
//    - its exports, against the list packages/engine/test/api.test.ts pins, and no way past them to a module inside
//    - each export new in 1.1.0 run once, as ESM: `buildLedger` on Quillfern's papers (cases/ledger-01-quillfern) giving
//      its 18 tables, `ledgerAsOf` on each date they're dated, `workOutRecordedRound` on its two recorded rounds,
//      `LedgerRefusal`, `writeOcf` as of its last date and read back by `readOcf`, and `readOcf` reading a note's exit
//      multiple written as OCF 1.2.0's Ratio
//    - the same in TypeScript, with the package's types, typechecked under `nodenext` against its declarations and run
//    - the packed README's examples, each printing exactly its Output block
//
// It reads the repo's cases and the API test; it writes only in its temp folder. It needs Node 22.18 or later, for
// TypeScript run as it is.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const engine = join(root, "packages/engine");
const keep = process.argv.includes("--keep");
const folder = mkdtempSync(join(tmpdir(), "spillpoint-packed-"));
const project = join(folder, "project");

const run = (command, args, cwd) => execFileSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const step = (text) => console.log(`\n${text}`);
const ok = (text) => console.log(`  ok  ${text}`);

/** Packs, installs and checks; the two checks' sources are at the end of the file. */
function main() {
try {
  // 1. The tarball, as `pnpm publish` would make it.
  step("Packing packages/engine");
  run("pnpm", ["build"], engine);
  const dry = run("pnpm", ["pack", "--dry-run", "--json"], engine);
  const listed = JSON.parse(dry.slice(dry.indexOf("{")));
  run("pnpm", ["pack", "--pack-destination", folder], engine);
  const tgz = readdirSync(folder).find((f) => f.endsWith(".tgz"));
  const bytes = readFileSync(join(folder, tgz));
  const { version } = JSON.parse(readFileSync(join(engine, "package.json"), "utf8"));
  assert.equal(listed.name, "spillpoint");
  assert.equal(listed.version, version);
  console.log(`  ${listed.name}@${listed.version}, ${listed.files.length} files, ${bytes.length.toLocaleString("en-US")} bytes packed`);
  console.log(`  shasum ${createHash("sha1").update(bytes).digest("hex")}  ${tgz}`);

  // 2. Installed into a clean project, from pnpm's store when it has decimal.js and from the registry otherwise.
  step("Installing it into a clean project, the store first");
  mkdirSync(project);
  writeFileSync(join(project, "package.json"), JSON.stringify({ name: "packed-check", private: true, type: "module", dependencies: { spillpoint: `file:../${tgz}` } }, null, 2));
  run("pnpm", ["install", "--prefer-offline", "--ignore-workspace"], project);
  const installed = JSON.parse(readFileSync(join(project, "node_modules/spillpoint/package.json"), "utf8"));
  assert.equal(installed.version, version);
  // pnpm puts the package's own dependency beside it, not at the project's top.
  const decimal = JSON.parse(readFileSync(join(dirname(realpathSync(join(project, "node_modules/spillpoint"))), "decimal.js/package.json"), "utf8"));
  ok(`spillpoint ${installed.version} installed, with decimal.js ${decimal.version}`);

  // 3. Run from the installed package. The checks read the repo's cases, given as data.
  const quillfern = JSON.parse(readFileSync(join(root, "cases/ledger-01-quillfern/inputs.json"), "utf8"));
  const expected = JSON.parse(readFileSync(join(root, "cases/ledger-01-quillfern/expected.json"), "utf8"));
  const apiTest = readFileSync(join(engine, "test/api.test.ts"), "utf8");
  const pinned = [...apiTest.slice(apiTest.indexOf("toEqual(["), apiTest.indexOf("]);")).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  writeFileSync(join(project, "quillfern.json"), JSON.stringify({ quillfern, expected, pinned }));

  step("Each new export, from the tarball, as ESM");
  writeFileSync(join(project, "check.mjs"), ESM_CHECK);
  process.stdout.write(run("node", ["check.mjs"], project));

  step("The same with its types, typechecked under nodenext, then run");
  writeFileSync(join(project, "check.ts"), TS_CHECK);
  writeFileSync(
    join(project, "tsconfig.json"),
    JSON.stringify({ compilerOptions: { module: "nodenext", moduleResolution: "nodenext", target: "es2023", lib: ["es2023"], types: [], strict: true, noEmit: true, resolveJsonModule: true }, files: ["check.ts"] }, null, 2),
  );
  run(join(engine, "node_modules/.bin/tsc"), ["-p", "tsconfig.json"], project);
  ok("check.ts typechecks clean against the package's declarations, decimal.js's included");
  process.stdout.write(run("node", ["check.ts"], project));

  step("The packed README's examples");
  const readme = readFileSync(join(project, "node_modules/spillpoint/README.md"), "utf8");
  const examples = [...readme.matchAll(/```js\n([\s\S]*?)```\n\nOutput:\n\n```\n([\s\S]*?)```/g)];
  assert.ok(examples.length > 0, "the packed README has its examples");
  examples.forEach(([, code, output], i) => {
    const file = `example-${i + 1}.mjs`;
    writeFileSync(join(project, file), code);
    assert.equal(run("node", [file], project).trimEnd(), output.trimEnd(), `example ${i + 1}`);
  });
  ok(`all ${examples.length} print exactly their Output block`);

  step(keep ? `Done. Kept: ${folder}` : "Done.");
} catch (e) {
  console.error(`\nFailed: ${e.stderr || e.stdout || e.message}`);
  if (!keep) console.error(`(Run with --keep to look at the folder.)`);
  process.exitCode = 1;
} finally {
  if (!keep) rmSync(folder, { recursive: true, force: true });
}
}

// The ESM check: plain JavaScript, as a user's code would import the package.
const ESM_CHECK = String.raw`import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import * as spillpoint from "spillpoint";
import { D, LedgerRefusal, buildLedger, ledgerAsOf, readOcf, workOutRecordedRound, writeOcf } from "spillpoint";

const ok = (text) => console.log("  ok  " + text);
const count = (n, one, many = one + "s") => n + " " + (n === 1 ? one : many);
const { quillfern, expected, pinned } = JSON.parse(readFileSync("quillfern.json", "utf8"));
const { case: _c, description: _d, ...ledger } = quillfern;

// The entry point: exactly what the API test pins, and nothing inside reachable past it.
assert.deepEqual(Object.keys(spillpoint).sort(), [...pinned].sort());
await assert.rejects(import("spillpoint/dist/ledger.js"), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
ok(Object.keys(spillpoint).length + " exports, as the API test pins them; dist/ledger.js isn't reachable");

// The case's tables in a form to compare: each position, the pool, what moved, the pool's change and the warnings' codes.
const positions = (list) => list.map((p) => p.holder + " " + p.security + " " + String(p.shares)).sort();
const builtTable = (t) => ({
  event: t.event,
  positions: positions(t.capTable.positions.map((p) => ({ ...p, shares: p.shares.toFixed() }))),
  pool: t.capTable.unissuedPool.toFixed(),
  moved: t.movements.map((m) => m.kind === "lot" ? m.lot + " " + m.shares.toFixed() + " " + m.after.toFixed() : m.kind === "safe" ? m.safe + " " + m.amount.toFixed() + " " + m.after.toFixed() : m.note + " " + m.principal.toFixed() + " " + m.after.toFixed()).sort(),
  poolChange: t.poolChange.toFixed(),
  warnings: t.warnings.map((w) => w.code + " " + w.subject).sort(),
});
const expectedTable = (t) => ({
  event: t.after_event,
  positions: positions(t.cap_table.positions),
  pool: new D(t.cap_table.unissued_pool ?? 0).toFixed(),
  moved: t.movements.map((m) => "lot" in m ? m.lot + " " + m.shares + " " + m.after : "safe" in m ? m.safe + " " + new D(m.amount).toFixed() + " " + new D(m.after).toFixed() : m.note + " " + new D(m.principal).toFixed() + " " + new D(m.after).toFixed()).sort(),
  poolChange: new D(t.pool_change).toFixed(),
  warnings: t.warnings.map((w) => w.code + " " + w.subject).sort(),
});

// buildLedger: Quillfern's papers give the case's tables.
const tables = buildLedger(ledger);
assert.deepEqual(tables.map(builtTable), expected.cap_tables.map(expectedTable));
ok("buildLedger: Quillfern's " + tables.length + " tables, each position, its pool, what moved and its warnings, as cases/ledger-01-quillfern has them");

// ledgerAsOf: on each date an event is dated, the table after the last event on or before it.
const dates = [...new Set(expected.cap_tables.map((t) => t.date))];
for (const date of dates) {
  const asOf = ledgerAsOf(ledger, date);
  const last = expected.cap_tables.filter((t) => t.date <= date).at(-1);
  assert.equal(asOf.event, last.after_event, date);
  assert.deepEqual(positions(asOf.capTable.positions.map((p) => ({ ...p, shares: p.shares.toFixed() }))), positions(last.cap_table.positions), date);
}
assert.equal(ledgerAsOf(ledger, "2020-12-31").event, null);
ok("ledgerAsOf: on each of its " + dates.length + " dates, the table after the last event on or before it; before the first, none");

// workOutRecordedRound: each recorded round, worked out at its stated price, gives the counts its papers record.
for (const round of ledger.events.filter((e) => e.type === "recorded_round")) {
  const w = workOutRecordedRound(ledger, round.id);
  assert.equal(w.notWorkedOut, null, round.id);
  assert.deepEqual(w.purchases.map((p) => p.shares.toFixed()), round.purchases.map((p) => String(p.shares)), round.id);
  assert.deepEqual(w.conversions.map((c) => c.shares.toFixed()), round.conversions.map((c) => String(c.shares)), round.id);
  ok("workOutRecordedRound: " + round.id + " at $" + w.price.toFixed() + ", " + count(w.purchases.length, "purchase") + " and " + count(w.conversions.length, "conversion") + " as recorded, its pre-money $" + w.preMoney.toFixed(2));
}

// LedgerRefusal: an event that leaves no cap table, named by its id and field.
const late = structuredClone(ledger);
late.events.find((e) => e.id === "seed").date = "2022-01-01";
assert.throws(() => buildLedger(late), (e) => e instanceof LedgerRefusal && e.event === "seed" && e.field === "date" && /date order/.test(e.message));
ok("LedgerRefusal: a round dated before the events above it, refused on its date");

// writeOcf, read back by readOcf: as of the last date, the last table.
const asOf = dates.at(-1);
const first = writeOcf(ledger, asOf);
const standIn = (b) => b.field.endsWith("price") ? { amount: "0", currency: "USD" } : b.field === "seniority" ? 1 : b.field === "generated_at" ? "2026-12-05T00:00:00Z" : b.field === "votes_per_share" ? "1" : "Stand-in";
const filled = writeOcf(ledger, asOf, { fill: first.toFill.map((b) => ({ ...b, value: standIn(b) })) });
assert.equal(filled.toFill.length, 0);
assert.equal(filled.files[0].name, "Manifest.ocf.json");
const read = readOcf(filled.files);
const lastTable = expected.cap_tables.at(-1);
assert.equal(read.as_of, asOf);
assert.deepEqual(positions(read.cap_table.positions), positions(lastTable.cap_table.positions));
assert.equal(new D(read.cap_table.unissued_pool).toFixed(), new D(lastTable.cap_table.unissued_pool).toFixed());
ok("writeOcf: " + filled.files.length + " files as of " + asOf + ", " + count(first.toFill.length, "blank") + " filled, " + count(filled.notes.length, "note") + "; readOcf reads back its last table");

// readOcf reading an exit multiple written as a Ratio: a note repaid at 1.5 times.
const noteLedger = {
  holders: [{ id: "a", name: "Founder A", kind: "person" }, { id: "n", name: "Noteholder N", kind: "organization" }],
  events: [
    { id: "founders", date: "2021-01-01", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ holder: "a", shares: 1000000, price_paid: "0.0001" }] },
    { id: "note", date: "2021-06-01", type: "notes", notes: [{ id: "NOTE-1", holder: "n", principal: "250000", interest_rate: "0.06", interest_method: "simple", issue_date: "2021-06-01", valuation_cap: "6000000", cap_type: "pre_money", conversion_base: "without_pool", discount: "0.2", repayment_multiple: "1.5" }] },
  ],
};
const noteBlanks = writeOcf(noteLedger, "2021-12-31").toFill;
const noteOcf = writeOcf(noteLedger, "2021-12-31", { fill: noteBlanks.map((b) => ({ ...b, value: standIn(b) })) });
const issued = noteOcf.files.find((f) => f.name === "Transactions.ocf.json").content.items.find((t) => t.security_id === "NOTE-1");
const ratio = issued.conversion_triggers[0].conversion_right.conversion_mechanism.exit_multiple;
assert.deepEqual(ratio, { numerator: "1.5", denominator: "1" });
assert.equal(readOcf(noteOcf.files).cap_table.unconverted_notes[0].repayment_multiple, "1.5");
ok("readOcf: a note's exit multiple written as a Ratio, 1.5 over 1, reads back as 1.5");
`;

// The TypeScript check: the new exports with their types, as code written for 1.1.0 would use them.
const TS_CHECK = String.raw`import { LedgerRefusal, buildCapTables, buildLedger, ledgerAsOf, workOutRecordedRound, writeOcf } from "spillpoint";
import type {
  LedgerAsOf, LedgerMovement, LedgerTable, LedgerWarning, LedgerWarningCode, OcfBlank, OcfExport, OcfExportNote, OcfExportNoteCode, OcfFill,
  RoundDetails, WorkedOutRound, WriteOcfOptions,
} from "spillpoint";

import data from "./quillfern.json" with { type: "json" };

// Nothing here needs Node's own types: the console, and a check that throws.
declare const console: { log(...args: unknown[]): void };
function check(holds: boolean, what: string): void {
  if (!holds) throw new Error("check.ts: " + what);
}

const { case: _c, description: _d, ...ledger } = data.quillfern as Record<string, unknown>;

/** A Stable from 1.0 list gains names in a minor release, so a switch on one has a default. */
function about(code: LedgerWarningCode): string {
  switch (code) {
    case "over_pool":
      return "a grant beyond the plan";
    case "recorded_differs":
      return "a count that differs from the round's terms";
    default:
      return code;
  }
}

function exportNote(code: OcfExportNoteCode): string {
  return code === "price_rounded" ? "a price past OCF's 10 places" : code;
}

const tables: LedgerTable[] = buildLedger(ledger);
const moved: LedgerMovement[] = tables.flatMap((t) => t.movements);
const warnings: LedgerWarning[] = tables.flatMap((t) => t.warnings);
const asOf: LedgerAsOf = ledgerAsOf(ledger, "2024-05-01");
const worked: WorkedOutRound = workOutRecordedRound(ledger, "series_a");
const recorded = tables.find((t) => t.event === "series_a")!.details;
// A priced round at a stated price (R32): its details give the pre-money the price implies. 8,000,000 common, and
// $2,000,000 at $2 buys 1,000,000: $2 × 9,000,000 − $2,000,000 = $16,000,000.
const priced = buildCapTables({
  holders: [{ id: "a", name: "Founder A" }, { id: "i", name: "Investor I" }],
  events: [
    { id: "founders", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ holder: "a", shares: 8000000 }] },
    {
      id: "series_a", type: "priced_round", price_per_share: "2", investments: [{ holder: "i", amount: "2000000" }], seniority: [["series_a"]],
      series: { id: "series_a", name: "Series A Preferred", kind: "preferred", preference_multiple: "1", participation: "non_participating", cap_multiple: null, anti_dilution: "none" },
    },
  ],
})[1]!.details;
const round: RoundDetails | null = priced.kind === "priced_round" ? priced : null;
const options: WriteOcfOptions = { fill: [] };
const written: OcfExport = writeOcf(ledger, "2024-05-01", options);
const blanks: OcfBlank[] = written.toFill;
const fill: OcfFill[] = blanks.map((b) => ({ ...b, value: b.field === "seniority" ? 1 : "Stand-in" }));
const notes: OcfExportNote[] = written.notes;

check(asOf.event === "series_a", "as of the Series A's date, the table after it");
check(recorded.kind === "recorded_round" && worked.price.toFixed() === "1", "the Series A worked out at its own price, $1");
check(round?.preMoney.toFixed() === "16000000", "a stated price's pre-money");
check(fill.length === blanks.length, "a value for each blank");
let refused: LedgerRefusal | null = null;
try {
  buildLedger({ holders: [], events: [{ id: "x", date: "2021-01-01", type: "exercise", lot: "nowhere", shares: 1 }] });
} catch (e) {
  if (e instanceof LedgerRefusal) refused = e;
}
check(refused?.event === "x", "a LedgerRefusal naming its event");
console.log("  ok  check.ts: " + tables.length + " tables, " + moved.length + " movements, " + warnings.map((w) => about(w.code)).length + " warnings, series_a at $" + worked.price.toFixed() + ", a round at $2 implying a $" + round?.preMoney.toFixed(2) + " pre-money, " + written.files.length + " OCF files, " + notes.map((n) => exportNote(n.code)).length + " note" + (notes.length === 1 ? "" : "s") + ", " + blanks.length + " blanks, LedgerRefusal on " + refused?.event);
`;

main();
