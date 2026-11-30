// 11h's and 11i's fuzz, run locally (CI doesn't): the engine's buildLedger against the reference's build_ledger on the
// random ledgers `scripts/ledger-fuzz.py` writes, comparing every table, movement, pool change and warning, a recorded
// round's check included (11i), with its words and `within_rounding`, and every refusal.
//
//     python3 scripts/ledger-fuzz.py --seed 1 --count 2000 --out local/ledger-fuzz.jsonl
//     node scripts/ledger-fuzz.ts local/ledger-fuzz.jsonl
//
// It prints how many ledgers it read, how many agree in full, and each kind of difference with how many times it
// shows and the first few, by ledger number. A difference one of the reference's known gaps, or one of the engine's
// own choices in L23, accounts for is named for it; anything else is "other".

import { readFileSync } from "node:fs";

import { InputError, LedgerRefusal, buildLedger } from "../packages/engine/src/index.ts";
import type { LedgerTable } from "../packages/engine/src/index.ts";
import { builtTable, comparableMovements, comparableTable, movementJson } from "../packages/engine/test/support/ledger.ts";

type Json = Record<string, unknown>;
interface Line {
  n: number;
  ledger: Json;
  reference: { tables?: Json[]; error?: string; message?: string };
}
interface Warning {
  code: string;
  event: string;
  subject: string | null;
  text: string;
  within_rounding?: boolean;
}

const file = process.argv[2];
if (!file) throw new Error("usage: node scripts/ledger-fuzz.ts <file.jsonl>");
const lines = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l) as Line);

const differences = new Map<string, { count: number; examples: string[] }>();
let found = 0;
function differ(kind: string, example: string): void {
  const d = differences.get(kind) ?? { count: 0, examples: [] };
  d.count++;
  found++;
  if (d.examples.length < 3) d.examples.push(example.slice(0, 600));
  differences.set(kind, d);
}

/** A message with its ids and numbers taken out, so failures of one kind count together. */
const kindOf = (message: string) => message.replace(/[a-z_]+_\d+(:h\d)?(:\d)?/g, "X").replace(/\d[\d,.-]*/g, "N").slice(0, 110);
const key = (w: Warning) => `${w.code} on ${w.event} about ${String(w.subject)}`;

let agree = 0;
let tablesCompared = 0;
const counts = { built: 0, refusedBoth: 0, events: new Map<string, number>(), warnings: new Map<string, number>() };

for (const { n, ledger, reference } of lines) {
  const events = ledger.events as Json[];
  for (const ev of events) counts.events.set(ev.type as string, (counts.events.get(ev.type as string) ?? 0) + 1);
  const mfnSafes = new Set(events.flatMap((ev) => (ev.type === "safes" ? (ev.safes as Json[]) : [])).filter((f) => f.mfn === true).map((f) => f.id as string));
  const noteIds = new Set(events.flatMap((ev) => (ev.type === "notes" ? (ev.notes as Json[]) : [])).map((x) => x.id as string));
  const hasPlan = ledger.plan != null;
  const undatedRoundAfterNote = events.some((ev, i) => ev.type === "recorded_round" && ev.date == null && events.slice(0, i).some((e) => e.type === "notes"));

  let tables: LedgerTable[] | null = null;
  let error: Error | null = null;
  try {
    tables = buildLedger(ledger);
  } catch (e) {
    error = e as Error;
  }
  const before = found;

  if (reference.error) {
    const theirs = kindOf(reference.message ?? "");
    if (!error) {
      const why =
        reference.error === "TypeError" && undatedRoundAfterNote
          ? "an undated recorded round after a note"
          : /^event \S+: \S+:h\d+ is already a lot/.test(reference.message ?? "")
            ? "a holder's second line with no lot id, which it names as its first"
            : /discount and counted in a series' A/.test(reference.message ?? "")
              ? "its recorded round's check can't be worked out (R25), which is 11i's"
              : `other: ${reference.error}: ${theirs}`;
      differ(`the reference fails, the engine builds: ${why}`, `#${n}: ${reference.message}`);
    } else {
      counts.refusedBoth++;
      const ours = error instanceof LedgerRefusal ? `event ${error.event}: ${error.message}` : error.message;
      if (!(error instanceof LedgerRefusal || error instanceof InputError)) differ("the engine throws something other than a refusal", `#${n}: ${error.message}`);
      const theirEvent = /^(?:event|round) (\S+):/.exec(reference.message ?? "")?.[1];
      if (error instanceof LedgerRefusal && theirEvent && theirEvent !== error.event) differ(`refused on different events, the reference's: ${theirs}`, `#${n}: ${ours} | ${reference.message}`);
      else if (ours !== reference.message) differ(`refused in different words: ${theirs}`, `#${n}: ${ours} | ${reference.message}`);
    }
  } else if (error) {
    differ(`the engine refuses, the reference builds: ${error instanceof LedgerRefusal ? kindOf(error.message) : error.message}`, `#${n}: ${error instanceof LedgerRefusal ? `event ${error.event}: ` : ""}${error.message}`);
  } else {
    counts.built++;
    const theirTables = reference.tables!;
    if (theirTables.length !== tables!.length) differ("a different number of tables", `#${n}: ${tables!.length} against ${theirTables.length}`);
    tables!.forEach((t, i) => {
      const r = theirTables[i];
      if (!r) return;
      tablesCompared++;
      const at = `#${n} after ${t.event}`;
      if (r.after_event !== t.event || (r.date ?? null) !== t.date) differ("a table's event or date", `${at}: ${String(r.after_event)} ${String(r.date)}`);
      const ourTable = JSON.stringify(builtTable(t.capTable));
      const refTable = JSON.stringify(comparableTable(r.cap_table as Json));
      if (ourTable !== refTable) differ("a cap table", `${at}: ${ourTable} | ${refTable}`);
      const ourMoves = JSON.stringify(comparableMovements(t.movements.map(movementJson)));
      const refMoves = JSON.stringify(comparableMovements(r.movements as unknown[]));
      if (ourMoves !== refMoves) differ("a table's movements", `${at}: ${ourMoves} | ${refMoves}`);
      if (t.poolChange.toFixed() !== String(r.pool_change)) differ("a pool change", `${at}: ${t.poolChange.toFixed()} against ${String(r.pool_change)}`);

      // Warnings: matched by code, event and subject; what's left, explained where a known gap or L23 accounts for it.
      for (const w of t.warnings) counts.warnings.set(w.code, (counts.warnings.get(w.code) ?? 0) + 1);
      const ours: Warning[] = t.warnings.map((w) => ({ code: w.code, event: w.event, subject: w.subject, text: w.text, within_rounding: w.withinRounding === true }));
      const refs = [...(r.warnings as unknown as Warning[])];
      const pairs: [Warning, Warning][] = [];
      const oursLeft: Warning[] = [];
      for (const w of ours) {
        const j = refs.findIndex((x) => key(x) === key(w));
        if (j >= 0) pairs.push([w, refs.splice(j, 1)[0]!]);
        else oursLeft.push(w);
      }
      for (const w of oursLeft) {
        const nullSubject = w.code === "over_pool" ? refs.findIndex((x) => x.code === "over_pool" && x.event === w.event && x.subject == null) : -1;
        if (nullSubject >= 0) {
          pairs.push([w, refs.splice(nullSubject, 1)[0]!]);
          differ("warnings: over_pool's subject, null in the reference for a grant with no lot id", `${at}: ${key(w)}`);
        } else if (w.code === "not_converted_in_round" && w.subject && noteIds.has(w.subject)) {
          differ("warnings: not_converted_in_round for a note, which the reference doesn't give", `${at}: ${key(w)}`);
        } else if (w.code === "over_pool" && events.find((ev) => ev.id === w.event)?.type === "issue") {
          differ("warnings: over_pool for stock issued under the plan beyond what's left (L23), which the reference doesn't give", `${at}: ${key(w)}`);
        } else if (w.code === "mfn_later_terms") {
          differ("warnings: mfn_later_terms, which the reference doesn't give (it drops the MFN mark)", `${at}: ${key(w)}`);
        } else {
          differ(`warnings: other, the engine's ${w.code}`, `${at}: ${key(w)}: ${w.text}`);
        }
      }
      for (const x of refs) {
        if (x.code === "safe_without_cap_or_discount" && x.subject && mfnSafes.has(x.subject)) {
          differ("warnings: safe_without_cap_or_discount on a SAFE marked MFN, which the engine doesn't give (L23)", `${at}: ${key(x)}`);
        } else {
          differ(`warnings: other, the reference's ${x.code}`, `${at}: ${key(x)}: ${x.text}`);
        }
      }
      for (const [w, x] of pairs) {
        if (w.within_rounding !== (x.within_rounding === true)) differ(`within_rounding differs: ${w.code}`, `${at}: ${key(w)}: engine ${String(w.within_rounding)} | ${w.text} | ${x.text}`);
        if (w.text === x.text) continue;
        const why =
          w.code === "over_pool" && !hasPlan
            ? "over_pool's words with no plan (L23: the pool)"
            : w.code === "over_authorized"
              ? w.subject === "common"
                ? "over_authorized's words for common (L23: what the count includes)"
                : "over_authorized's words for a series (L23)"
              : `other: ${w.code}`;
        differ(`a warning's words: ${why}`, `${at}: ${w.text} | ${x.text}`);
      }
    });
  }
  if (found === before) agree++;
}

console.log(`${lines.length} ledgers: ${counts.built} built by both, ${counts.refusedBoth} refused by both; ${tablesCompared} tables compared.`);
console.log(`Events: ${[...counts.events].sort().map(([k, v]) => `${k} ${v}`).join(", ")}.`);
console.log(`Warnings the engine gave on the tables compared: ${[...counts.warnings].sort().map(([k, v]) => `${k} ${v}`).join(", ")}.`);
console.log(`${agree} ledgers agree in every table, movement, pool change, warning and refusal; ${lines.length - agree} show a difference.`);
for (const [kind, d] of [...differences].sort((a, b) => b[1].count - a[1].count)) {
  console.log(`\n${kind}: ${d.count}`);
  for (const e of d.examples) console.log(`  ${e}`);
}
