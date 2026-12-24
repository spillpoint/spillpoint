// What the history tests share (C22, 12c1): a history case's package, a fixture's change made to it, the reading a
// fixture expects (history-01's or history-02's with the fixture's changes), and the comparison of a ledger's table as
// of a date with `readOcf` on the package cut at that date (O28's first check), allowing exactly what the notes name.

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { D, readOcf } from "../../src/index.ts";
import type { CapTableImport, LedgerAsOf, OcfFile } from "../../src/index.ts";
import { CASES_DIR } from "./cases.ts";
import { applyLedgerChange, builtTable, comparableTable } from "./ledger.ts";
import { packageFiles } from "./ocf.ts";

type Json = Record<string, any>;

/** The history cases (C22), every one the engine reads from 12c1. */
export const HISTORY_CASES = ["history-01-quillfern", "history-02-millrace", "history-03-read", "history-04-refused", "history-05-every-ocf-case", "history-06-transfers-refused"];

export function readHistoryCase(name: string, file: string): Json {
  return JSON.parse(readFileSync(join(CASES_DIR, name, file), "utf8")) as Json;
}

export function historyFixtureNames(name: string): string[] {
  return readdirSync(join(CASES_DIR, name, "fixtures")).filter((f) => f.endsWith(".json")).sort();
}

export function readHistoryFixture(name: string, file: string): { about: string; change: Json[] } {
  return JSON.parse(readFileSync(join(CASES_DIR, name, "fixtures", file), "utf8")) as { about: string; change: Json[] };
}

// ---------- a fixture's change to its package (C22) ----------

type Step = string | number;

function steps(path: string): Step[] {
  const out: Step[] = [];
  for (const part of path.split(".")) {
    const m = /^([^[\]]+)((?:\[\d+\])*)$/.exec(part);
    if (!m) throw new Error(`can't read the path ${path}`);
    out.push(m[1]!);
    for (const i of m[2]!.matchAll(/\[(\d+)\]/g)) out.push(Number(i[1]));
  }
  return out;
}

/** The object with this id, in whichever file holds it (O2: ids are unique); `manifest` for the manifest itself. */
function find(files: OcfFile[], id: string): { obj: Json; items: Json[] | null; index: number } {
  for (const f of files) {
    const c = f.content as Json;
    if (id === "manifest" && c.file_type === "OCF_MANIFEST_FILE") return { obj: c, items: null, index: -1 };
    if (c.file_type === "OCF_MANIFEST_FILE" && c.issuer?.id === id) return { obj: c.issuer, items: null, index: -1 };
    const items = (c.items ?? []) as Json[];
    const i = items.findIndex((o) => o.id === id);
    if (i >= 0) return { obj: items[i]!, items, index: i };
  }
  throw new Error(`no object ${id} in the package`);
}

/**
 * C22's steps, made in turn to a copy of the package: `set` and `remove` a field by the object's id and a path, or
 * `remove` a whole object; `add` an object to a file, after another or at its end; `add_file` a file. A step that
 * changes nothing, or names what isn't there, is an error, as C21's are.
 */
export function applyPackageChange(base: OcfFile[], change: Json[]): OcfFile[] {
  const files = structuredClone(base);
  for (const st of change) {
    if (st.op === "set" || st.op === "remove") {
      const keys = steps(st.path as string);
      const { obj, items, index } = find(files, keys[0] as string);
      if (st.op === "remove" && keys.length === 1) {
        if (!items) throw new Error(`${st.path} can't be removed`);
        items.splice(index, 1);
        continue;
      }
      let node: any = obj;
      for (const k of keys.slice(1, -1)) node = node[k];
      const k = keys.at(-1)!;
      if (st.op === "set") {
        if (JSON.stringify(node[k]) === JSON.stringify(st.value)) throw new Error(`${st.path} changes nothing`);
        node[k] = st.value;
      } else {
        if (!(k in node)) throw new Error(`${st.path} isn't there`);
        if (Array.isArray(node)) node.splice(k as number, 1);
        else delete node[k];
      }
    } else if (st.op === "add") {
      const file = files.find((f) => f.name === st.file);
      if (!file) throw new Error(`no file ${st.file}`);
      const items = (file.content as Json).items as Json[];
      if (st.after == null) items.push(st.object);
      else {
        const i = items.findIndex((o) => o.id === st.after);
        if (i < 0) throw new Error(`${st.after} isn't in ${st.file}`);
        items.splice(i + 1, 0, st.object);
      }
    } else if (st.op === "add_file") {
      if (files.some((f) => f.name === st.name)) throw new Error(`${st.name} is already in the package`);
      files.push({ name: st.name, content: st.content });
    } else {
      throw new Error(`unknown step ${st.op}`);
    }
  }
  return files;
}

/** A fixture's package: its base case's package with the fixture's change made to it. */
export function fixturePackage(caseName: string, fixture: string, base: string): OcfFile[] {
  return applyPackageChange(packageFiles(base), readHistoryFixture(caseName, fixture).change);
}

/** A company's country of formation, and its subdivision's code where it gives one, as OCF writes them. */
export interface FormedIn {
  country: string;
  subdivision?: string | undefined;
}

/** Case 12's package, Quillfern's, formed somewhere else (O22; 12d3): no locked case's company is outside the US. */
export function quillfernFormedIn({ country, subdivision }: FormedIn): OcfFile[] {
  const files = structuredClone(packageFiles("ocf-12-ledger"));
  const issuer = (files.find((f) => (f.content as Json).file_type === "OCF_MANIFEST_FILE")!.content as Json).issuer as Json;
  issuer.country_of_formation = country;
  if (subdivision) issuer.country_subdivision_of_formation = subdivision;
  else delete issuer.country_subdivision_of_formation;
  return files;
}

/** Where 12d3's companies are formed, and the company's state each is read as. BR and SC was once read as South Carolina. */
export const FORMED_IN: (FormedIn & { state: string | null })[] = [
  { country: "BR", subdivision: "SC", state: "BR-SC" },
  { country: "CA", subdivision: "ON", state: "CA-ON" },
  { country: "DE", subdivision: "BE", state: "DE-BE" },
  { country: "GB", state: null },
  { country: "US", subdivision: "DE", state: "DE" },
];

// ---------- what a fixture's reading is (C22) ----------

const key = (x: unknown) => JSON.stringify(x);
const answerKey = (a: Json) => key([a.file, a.id, a.field]);

/**
 * A fixture's whole reading, from its base's and its own changes: the ledger with its `ledger_change`, its blanks, its
 * counts, its notes and export answers (the base's less those removed, with those added), and every event's sources,
 * each the fixture's where it gives one and the base's otherwise, in the ledger's order.
 */
export function fixtureReading(base: Json, fx: Json): { reading: Json; notesAdded: Json[]; answersAdded: Json[]; leftOut: string[] } {
  const ledger = applyLedgerChange(base.result.ledger, fx.ledger_change ?? []);
  const removedNotes = new Set((fx.report?.notes_removed ?? []).map(key));
  const notes = (base.result.report.notes as Json[]).filter((n) => !removedNotes.has(key(n)));
  const removedAnswers = new Set((fx.export_answers_removed ?? []).map(answerKey));
  const answers = (base.result.export_answers as Json[]).filter((a) => !removedAnswers.has(answerKey(a)));
  const removedSources = new Set(fx.sources_removed ?? []);
  const sourceOf = new Map<string, string[]>((base.sources as Json[]).filter((s) => !removedSources.has(s.event)).map((s) => [s.event, s.from]));
  for (const s of fx.sources ?? []) sourceOf.set(s.event, s.from);
  return {
    reading: {
      as_of: base.result.as_of,
      ledger,
      to_fill: [...base.result.to_fill, ...(fx.to_fill_added ?? [])],
      report: { read: fx.report?.read ?? base.result.report.read, not_needed: fx.report?.not_needed ?? base.result.report.not_needed, notes },
      export_answers: answers,
      sources: (ledger.events as Json[]).map((e) => ({ event: e.id, from: sourceOf.get(e.id) })),
    },
    notesAdded: fx.report?.notes_added ?? [],
    answersAdded: fx.export_answers_added ?? [],
    leftOut: [...base.left_out, ...(fx.left_out_added ?? [])],
  };
}

/**
 * A list with what was added taken out, so the rest's order can be checked: every base note and answer keeps its
 * place, and what a fixture adds can come anywhere, since a fixture doesn't say where.
 */
export function without(list: Json[], added: Json[], by: (x: Json) => string = key): Json[] {
  const left = [...added.map(by)];
  return list.filter((x) => {
    const i = left.indexOf(by(x));
    if (i < 0) return true;
    left.splice(i, 1);
    return false;
  });
}

/** O22's `left_out`: every transaction in no event's sources. */
export function leftOut(files: OcfFile[], sources: { from: string[] }[]): string[] {
  const named = new Set(sources.flatMap((s) => s.from));
  return files
    .filter((f) => (f.content as Json).file_type === "OCF_TRANSACTIONS_FILE")
    .flatMap((f) => ((f.content as Json).items as Json[]).map((o) => o.id as string))
    .filter((id) => !named.has(id));
}

// ---------- a blank filled, as the page fills one ----------

/** A case's `fill` made to a ledger (C22): a series' term in its round, a SAFE's or note's, or the plan's question. */
export function fillLedger(ledger: Json, fill: Json[]): Json {
  const out = structuredClone(ledger);
  for (const f of fill) {
    if (f.plan) out.plan[f.field] = f.value;
    for (const ev of out.events as Json[]) {
      if (f.security && ev.type === "recorded_round" && ev.series.id === f.security) ev.series[f.field] = f.value;
      if (f.safe && ev.type === "safes") for (const s of ev.safes) if (s.id === f.safe) s[f.field] = f.value;
      if (f.note && ev.type === "notes") for (const n of ev.notes) if (n.id === f.note) n[f.field] = f.value;
    }
  }
  return out;
}

/** The same fill made to `readOcf`'s cap table, where the blank is there. */
export function fillImport(imp: CapTableImport, fill: Json[]): Json {
  const table = structuredClone(imp.cap_table) as Json;
  for (const f of fill) {
    if (f.security) for (const s of table.securities as Json[]) if (s.id === f.security) s[f.field] = f.value;
    if (f.safe) for (const s of (table.unconverted_safes ?? []) as Json[]) if (s.id === f.safe) s[f.field] = f.value;
    if (f.note) for (const n of (table.unconverted_notes ?? []) as Json[]) if (n.id === f.note) n[f.field] = f.value;
  }
  return table;
}

// ---------- O28's first check: as of each transaction's date ----------

/** A package cut at a date: its manifest's `as_of` the date, every transaction after it left out, its other objects kept (O28). */
export function cutPackage(files: OcfFile[], date: string): OcfFile[] {
  return files.map((f) => {
    const c = f.content as Json;
    if (c.file_type === "OCF_MANIFEST_FILE") return { ...f, content: { ...c, as_of: date } };
    if (c.file_type === "OCF_TRANSACTIONS_FILE") return { ...f, content: { ...c, items: (c.items as Json[]).filter((t) => !(typeof t.date === "string" && t.date > date)) } };
    return f;
  });
}

/** Every date the package has a transaction on, in order. */
export function transactionDates(files: OcfFile[]): string[] {
  return [
    ...new Set(
      files
        .filter((f) => (f.content as Json).file_type === "OCF_TRANSACTIONS_FILE")
        .flatMap((f) => ((f.content as Json).items as Json[]).map((t) => t.date as string).filter((d) => typeof d === "string")),
    ),
  ].sort();
}

/** R25 reads the issue order only as whether each SAFE or note came before each series (O14, O28). */
export function r25(order: readonly string[], series: Set<string>, kept: Set<string>): string[] {
  const o = order.filter((x) => kept.has(x));
  const pairs: string[] = [];
  o.forEach((x, i) => {
    if (series.has(x)) return;
    for (const s of o.slice(i + 1)) if (series.has(s)) pairs.push(`${x} before ${s}`);
  });
  return pairs.sort();
}

/** What O28 lets a table as of a cut date differ by, each a difference a note names. */
export interface CutAllowances {
  /** Before the plan's adoption, `readOcf` counts its reserve from the package's first day. */
  adoption?: { date: string; reserved: number };
  /** A retracted security `readOcf` holds between its issuance and its retraction: its holder, class, shares and dates. */
  retracted?: { holder: string; security: string; shares: number; from: string; to: string }[];
  /** Plan stock back in a plan that returns it, by date, which `readOcf` retires. */
  returned?: { date: string; shares: number }[];
  /** A SAFE or note `readOcf` names by an earlier id, the ledger by its last. */
  renamed?: Record<string, string>;
  /** A conversion price the ledger puts on its round, `readOcf` on a later closing's date. */
  readjusted?: { security: string; price: string; from: string; to: string }[];
  /** A series' issue price `readOcf` leaves blank, which the history reads from its purchases. */
  issuePrice?: Record<string, string>;
}

/**
 * The differences between a ledger's table as of a date and `readOcf`'s on the package cut there, once the allowances
 * are made: none means the check passes. Compared as C16 compares an import, the issue order as R25 reads it, a class
 * with nothing outstanding left out on both sides (a series all repurchased, common before its first issuance).
 */
export function cutDifferences(asOf: LedgerAsOf, imp: CapTableImport, date: string, fill: Json[], allow: CutAllowances): string[] {
  const table = fillImport(imp, fill);
  for (const s of table.securities as Json[]) {
    if (s.original_issue_price == null && allow.issuePrice?.[s.id]) s.original_issue_price = allow.issuePrice[s.id];
    for (const r of allow.readjusted ?? []) if (s.id === r.security && date >= r.from && date < r.to) s.conversion_price = r.price;
  }
  for (const f of (table.unconverted_safes ?? []) as Json[]) if (allow.renamed?.[f.id]) f.id = allow.renamed[f.id];
  for (const n of (table.unconverted_notes ?? []) as Json[]) if (allow.renamed?.[n.id]) n.id = allow.renamed[n.id];
  const positions = table.positions as Json[];
  for (const r of allow.retracted ?? []) {
    if (date < r.from || date >= r.to) continue;
    const p = positions.find((x) => x.holder === r.holder && x.security === r.security)!;
    p.shares = new D(p.shares).minus(r.shares).toNumber();
  }
  table.positions = positions.filter((p) => new D(p.shares).gt(0));
  // A holder left holding nothing by a retracted security isn't in the table (O3, L21).
  const holding = new Set([...(table.positions as Json[]).map((p) => p.holder), ...((table.unconverted_safes ?? []) as Json[]).map((f) => f.holder), ...((table.unconverted_notes ?? []) as Json[]).map((n) => n.holder)]);
  table.holders = (table.holders as Json[]).filter((h) => holding.has(h.id));
  let pool = new D(table.unissued_pool ?? 0);
  if (allow.adoption && date < allow.adoption.date) pool = D.max(0, pool.minus(allow.adoption.reserved));
  for (const r of allow.returned ?? []) if (date >= r.date) pool = pool.plus(r.shares);
  table.unissued_pool = pool.toFixed();

  const theirs = unheldOut(comparableTable(table));
  const ours = unheldOut(builtTable(asOf.capTable));
  const out: string[] = [];
  for (const k of new Set([...Object.keys(ours), ...Object.keys(theirs)])) {
    if (key(ours[k]) !== key(theirs[k])) out.push(`${k}: ledger ${key(ours[k])}, readOcf ${key(theirs[k])}`);
  }
  const series = new Set((ours.securities as Json[]).filter((s) => s.kind === "preferred").map((s) => s.id as string));
  const kept = new Set([...series, ...((ours.unconverted_safes ?? []) as Json[]).map((f) => f.id), ...((ours.unconverted_notes ?? []) as Json[]).map((n) => n.id)]);
  const renamed = (id: string) => allow.renamed?.[id] ?? id;
  const a = r25(asOf.issueOrder, series, kept);
  const b = r25(imp.issue_order.map(renamed), series, kept);
  if (key(a) !== key(b)) out.push(`issue order: ledger ${key(a)}, readOcf ${key(b)}`);
  return out;
}

/** A comparable table with each class that has nothing outstanding left out, and its tier with it. */
function unheldOut(t: Json): Json {
  const held = new Set((t.positions as Json[]).map((p) => p.security));
  const underlying = new Set((t.securities as Json[]).filter((s) => s.kind === "warrant").map((s) => s.underlying));
  const keep = (s: Json) => (s.kind !== "common" && s.kind !== "preferred") || held.has(s.id) || underlying.has(s.id) || (s.kind === "common" && underlying.has("common"));
  const ids = new Set((t.securities as Json[]).filter(keep).map((s) => s.id));
  // A note's cap is pre-money (O9, R23), so with no cap its kind says nothing: the case-file format leaves it out.
  const notes = (t.unconverted_notes as Json[] | undefined)?.map(({ cap_type, ...n }) => (n.valuation_cap == null ? n : { ...n, cap_type }));
  return {
    ...t,
    securities: (t.securities as Json[]).filter(keep),
    seniority: (t.seniority as string[][]).map((tier) => tier.filter((x) => ids.has(x)).sort()).filter((tier) => tier.length > 0),
    ...(notes ? { unconverted_notes: notes } : {}),
  };
}

/** `readOcf` on a package cut at a date, or why it refuses. */
export function readCut(files: OcfFile[], date: string): CapTableImport | Error {
  try {
    return readOcf(cutPackage(files, date));
  } catch (e) {
    return e as Error;
  }
}
