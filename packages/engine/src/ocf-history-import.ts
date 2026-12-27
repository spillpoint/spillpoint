// `readOcfLedger` (12c1; ASSUMPTIONS O22, O27, O28): an OCF package read with its history, then checked. `readOcf`
// reads the package first, and what it refuses is refused. The history is read (ocf-history.ts), built with
// `buildLedger`, and its table as of the package's date compared with `readOcf`'s, every time: the safety net that
// keeps the two imports of one package from ever saying different things (O28's second check). What the ledger can't
// hold is a HistoryRefusal, and the page then opens the package as `readOcf` reads it.
//
// The export's answers (O22, 12d): what the package says that a later export of this ledger would ask, so the founder
// isn't asked again for votes per share, a conversion's rounding or a SAFE's seniority the package already gave.

import type { Decimal } from "decimal.js";

import { D } from "./decimal.ts";
import { LedgerRefusal } from "./errors.ts";
import type { ImportBlank, ImportReport } from "./imports.ts";
import { readStartingTable } from "./input.ts";
import { buildLedger, ledgerAsOf } from "./ledger.ts";
import type { CapTable } from "./model.ts";
import { HistoryReader, type OcfLedgerSource, type Package, dateWords, historyRefusal, packageOf } from "./ocf-history.ts";
import { type Json, given, isObject } from "./ocf-read.ts";
import { OCF_FILES, type OcfFill, writeOcf } from "./ocf-write.ts";
import { type OcfFile, readOcf } from "./ocf.ts";

/** An OCF package read with its history (O22): the ledger, its blanks, its report, the export's answers and each event's sources. */
export interface OcfLedgerImport {
  /** The manifest's date. The ledger's table as of it is `readOcf`'s (O28). */
  as_of: string;
  /** What `buildLedger` reads (L1): `company`, `holders`, `plan` and `events`, each blank `null`. */
  ledger: Record<string, unknown>;
  /** The blanks to fill in, as `readOcf` lists them (O1), for every series, SAFE and note in the history, and the plan's question. */
  to_fill: ImportBlank[];
  /** O10's report: what was read and set aside, `readOcf`'s notes that still apply, and the history's own (O22–O25). */
  report: ImportReport;
  /** What the package says that an export of this ledger would ask, by the blank `writeOcf` lists for it (O22). */
  export_answers: OcfFill[];
  /** Each event's OCF ids, beside the ledger, not in it (O22). */
  sources: OcfLedgerSource[];
}

/**
 * Reads an OCF package with its history (O22–O28). Throws `readOcf`'s ImportRefusal for a package it won't read, and a
 * HistoryRefusal for one whose history spillpoint's ledger can't hold, which still reads as a starting table.
 */
export function readOcfLedger(files: readonly OcfFile[]): OcfLedgerImport {
  // O22: readOcf runs first; what it refuses, this refuses, and its table is what the history is checked against.
  const imported = readOcf(files);
  const pkg = packageOf(files);
  const reader = new HistoryReader(pkg, imported);
  let reading: ReturnType<HistoryReader["read"]>;
  try {
    reading = reader.read();
  } catch (e) {
    // O27: the first thing by date the history can't hold. An event read before it that buildLedger refuses comes first.
    if (reader.events.length > 0 && e instanceof Error && (e.name === "HistoryRefusal" || e.name === "ImportRefusal")) {
      buildOrRefuse(withPlaceholders(reader.ledgerSoFar(), reader.issuePrices), reader, pkg);
    }
    throw e;
  }
  const filled = withPlaceholders(reading.ledger, reading.issuePrices);
  buildOrRefuse(filled, reader, pkg);

  // O28: the ledger's table as of the package's date is readOcf's, but for what the notes name.
  const differs = lastTableDiffers(filled, imported, reading.planStockReturned, reading.issuePrices);
  if (differs) {
    throw historyRefusal(
      "last_table_differs", pkg.asOf, pkg.asOf,
      `As of ${dateWords(pkg.asOf)}, the package's date, its history gives a different cap table from its starting table: ${differs}. ` +
        "spillpoint's ledger reads a history only when its last table is the package's own (O28).",
    );
  }

  // O10, O22: readOcf's counts, but a Financing is read, since it names a round's issuances (O25).
  const read = { ...imported.report.read };
  const notNeeded = { ...imported.report.not_needed };
  if (notNeeded.FINANCING) {
    read.FINANCING = notNeeded.FINANCING;
    delete notNeeded.FINANCING;
  }
  return {
    as_of: pkg.asOf,
    ledger: reading.ledger,
    to_fill: reading.toFill,
    report: { read: sortedKeys(read), not_needed: sortedKeys(notNeeded), notes: reading.notes },
    export_answers: exportAnswers(filled, pkg, reading.sources),
    sources: reading.sources,
  };
}

function sortedKeys(o: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** O27's `ledger_refused`: buildLedger refuses an event, in its words, naming the transactions the event came from. */
function buildOrRefuse(ledger: Json, reader: HistoryReader, pkg: Package): void {
  try {
    buildLedger(ledger);
  } catch (e) {
    if (!(e instanceof LedgerRefusal)) throw e;
    // An event naming a security the history leaves out as retracted is the retraction's refusal (O27).
    const behind = reader.refusalBehind(e.event);
    if (behind) throw behind;
    const place = reader.eventPlace.get(e.event);
    const id = (place?.id as string | undefined) ?? e.event;
    const date = (place?.date as string | undefined) ?? (((ledger.events as Json[]).find((x) => x.id === e.event)?.date as string | undefined) ?? pkg.asOf);
    throw historyRefusal("ledger_refused", id, date, `${id}, on ${dateWords(date)}, is read as the ledger's event ${e.event}, which spillpoint's ledger refuses: ${e.message}`);
  }
}

// ---------- the blanks, while the history is checked ----------

/**
 * O22: no blank changes a count, so the checks build the ledger with each blank set aside at a value that reads: a
 * missing preference as 1x, participation as the cap gives it, a SAFE's cap of unknown timing as post-money, a note's
 * base with the pool and its repayment at 1x, the plan's question as not returning, a series of its own's price at what
 * its class converts at, else its round's price, and a conversion price as the series' own (12g). The same values fill
 * `readOcf`'s blanks for the comparison, so no difference comes from them.
 */
export function withPlaceholders(ledger: Json, issuePrices: Map<string, string>): Json {
  const out = structuredClone(ledger);
  const plan = out.plan as Json | undefined;
  if (plan && plan.returns_to_pool == null) plan.returns_to_pool = false;
  for (const ev of out.events as Json[]) {
    if (ev.type === "recorded_round") {
      fillSeries(ev.series as Json);
      for (const c of ev.conversions as Json[]) {
        if (isObject(c.series) && c.series.original_issue_price == null) c.series.original_issue_price = issuePrices.get(c.series.id as string);
      }
    }
    if (ev.type === "safes") ev.safes = (ev.safes as Json[]).map(safeWithCap);
    if (ev.type === "notes") for (const n of ev.notes as Json[]) fillNote(n);
  }
  return out;
}

function fillSeries(s: Json): void {
  // A cap counts the preference (E7), so with a cap below 1x the preference is set aside at the cap.
  if (s.preference_multiple == null) s.preference_multiple = s.cap_multiple != null && new D(s.cap_multiple as string).lt(1) ? s.cap_multiple : "1";
  if (s.participation == null) s.participation = s.cap_multiple != null ? "participating_capped" : "non_participating";
}
function fillNote(n: Json): void {
  if (n.conversion_base == null) n.conversion_base = "with_pool";
  if (n.repayment_multiple == null) n.repayment_multiple = "1";
}
/** A SAFE's cap of unknown timing, as the page turns an answer into one: pre-money where it says so, else post-money. */
function safeWithCap(f: Json): Json {
  if (!("valuation_cap" in f)) return f;
  const { valuation_cap: cap, cap_type: type, ...rest } = f;
  return { ...rest, [type === "pre_money" ? "pre_money_cap" : "post_money_cap"]: cap };
}

// ---------- O28's second check ----------

/**
 * Whether the ledger's table as of the package's date differs from `readOcf`'s, and how. Compared as C16 compares an
 * import: holders, classes and positions in no order, tiers in order, the pool, SAFEs and notes, and the issue order as
 * R25 reads it. But for what the notes name: plan stock back in a plan that returns it, a class with nothing
 * outstanding, and a series' issue price read from its purchases, or set aside where it's asked.
 */
function lastTableDiffers(filled: Json, imported: ReturnType<typeof readOcf>, returned: Decimal, issuePrices: Map<string, string>): string | null {
  const ours = ledgerAsOf(filled, imported.as_of);
  const table = structuredClone(imported.cap_table) as Json;
  for (const s of table.securities as Json[]) {
    if (s.kind !== "preferred") continue;
    if (s.original_issue_price == null && issuePrices.has(s.id as string)) s.original_issue_price = issuePrices.get(s.id as string);
    if (s.conversion_price == null) s.conversion_price = s.original_issue_price;
    fillSeries(s);
  }
  if (Array.isArray(table.unconverted_safes)) table.unconverted_safes = (table.unconverted_safes as Json[]).map(safeWithCap);
  if (Array.isArray(table.unconverted_notes)) for (const n of table.unconverted_notes as Json[]) fillNote(n);
  // readOcf gives a starting table (R31), not a sale's: the limits a sale puts on SAFEs and notes (X13–X15) aren't its.
  const theirs = readStartingTable(table, "cap_table");
  const a = comparable(ours.capTable, returned);
  const b = comparable(theirs, new D(0));
  for (const key of Object.keys(a) as (keyof typeof a)[]) {
    if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) return `its ${key} differ`;
  }
  const r25 = (order: readonly string[], series: Set<string>) => {
    const pairs: string[] = [];
    order.forEach((x, i) => {
      if (series.has(x)) return;
      for (const s of order.slice(i + 1)) if (series.has(s)) pairs.push(`${x} before ${s}`);
    });
    return pairs.sort();
  };
  const series = new Set(ours.capTable.securities.filter((s) => s.kind === "preferred").map((s) => s.id));
  const kept = new Set([...series, ...(ours.capTable.unconvertedSafes ?? []).map((f) => f.id), ...(ours.capTable.unconvertedNotes ?? []).map((n) => n.id)]);
  const x = r25(ours.issueOrder.filter((i) => kept.has(i)), series);
  const y = r25(imported.issue_order.filter((i) => kept.has(i)), series);
  if (JSON.stringify(x) !== JSON.stringify(y)) return "its issue order differs";
  return null;
}

/** A cap table in a form two can be compared in: numbers exact, lists in no order but the tiers, unheld classes left out. */
function comparable(ct: CapTable, returned: Decimal) {
  const held = new Set(ct.positions.filter((p) => p.shares.gt(0)).map((p) => p.security));
  const underlying = new Set(ct.securities.flatMap((s) => (s.kind === "warrant" ? [s.underlying] : [])));
  // O4, L21: a class with nothing outstanding changes nothing; readOcf leaves out such a series, the ledger such common.
  const kept = ct.securities.filter((s) => (s.kind !== "common" && s.kind !== "preferred") || held.has(s.id) || underlying.has(s.id) || (s.kind === "common" && underlying.has("common")));
  const keptIds = new Set(kept.map((s) => s.id));
  const t = (d: Decimal | null | undefined) => (d == null ? null : d.toFixed());
  const byId = <T extends { id: string }>(xs: readonly T[]) => [...xs].sort((p, q) => (p.id < q.id ? -1 : p.id > q.id ? 1 : 0));
  return {
    holders: byId(ct.holders).map((h) => [h.id, h.name]),
    securities: byId(kept).map((s) => {
      if (s.kind === "preferred") {
        return [s.id, s.name, s.kind, t(s.originalIssuePrice), t(s.conversionPrice), t(s.preferenceMultiple), s.participation, t(s.capMultiple), s.antiDilution];
      }
      if (s.kind === "option") return [s.id, s.name, s.kind, t(s.strike)];
      if (s.kind === "warrant") return [s.id, s.name, s.kind, t(s.strike), s.underlying];
      return [s.id, s.name, s.kind];
    }),
    seniority: ct.seniority.map((tier) => tier.filter((x) => keptIds.has(x)).sort()).filter((tier) => tier.length > 0),
    positions: ct.positions.filter((p) => p.shares.gt(0)).map((p) => `${p.holder}/${p.security}/${p.shares.toFixed()}`).sort(),
    // O28, answer 6: plan stock repurchased or cancelled goes back to a plan that returns it, which readOcf retires (O20).
    pool: ct.unissuedPool.minus(returned).toFixed(),
    safes: byId(ct.unconvertedSafes ?? []).map((f) => [f.id, f.holder, t(f.purchaseAmount), t(f.postMoneyCap), t(f.preMoneyCap), t(f.discount)]),
    notes: byId(ct.unconvertedNotes ?? []).map((n) => [n.id, n.holder, t(n.principal), t(n.interestRate), n.interestMethod, n.issueDate, t(n.valuationCap), n.capType, n.conversionBase, t(n.discount), t(n.repaymentMultiple)]),
  };
}

// ---------- the export's answers (O22) ----------

const TRANSACTION_ID = /^tx:(.*):(\d+)$/;

/**
 * What the package says that an export of this ledger would ask: each blank `writeOcf` lists at any event's date or the
 * package's, in the order they first come up, with its value as the package writes it. A blank is answered from the
 * object it's about: a class, a stakeholder, the plan, the manifest, or the package's transaction of the same type among
 * those its event was read from. One the package says nothing about has no answer, and `generated_at` never has: the
 * page stamps it (P18).
 */
function exportAnswers(filled: Json, pkg: Package, sources: OcfLedgerSource[]): OcfFill[] {
  const fromOf = new Map(sources.map((s) => [s.event, s.from]));
  const dates = [...new Set([...(filled.events as Json[]).map((e) => e.date as string), pkg.asOf])];
  const seen = new Set<string>();
  const answers: OcfFill[] = [];
  for (const date of dates) {
    const written = writeOcf(filled, date);
    const txs = (written.files.find((f) => (f.content as Json).file_type === "OCF_TRANSACTIONS_FILE")?.content.items as Json[] | undefined) ?? [];
    for (const b of written.toFill) {
      const key = `${b.file}\u0000${b.id ?? ""}\u0000${b.field}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (b.id == null && b.field === "generated_at") continue;
      const value = valueAt(answerSource(b, pkg, txs, fromOf), b.field);
      if (value !== undefined) answers.push({ ...b, value });
    }
  }
  return answers;
}

const typeOf = (o: Json): string => (o.object_type as string).replace(/^TX_PLAN_SECURITY_/, "TX_EQUITY_COMPENSATION_");

/** The package's object a blank is about. */
function answerSource(b: { file: string; id: string | null }, pkg: Package, written: Json[], fromOf: Map<string, string[]>): Json | undefined {
  if (b.id == null) return pkg.manifest;
  // The issuer, the manifest's one object (O2): the export names it by an id of its own, not the package's.
  if (b.file === OCF_FILES.manifest) return pkg.issuer;
  const m = TRANSACTION_ID.exec(b.id);
  if (!m) return pkg.byId.get(b.id);
  // writeOcf names each transaction by its event, numbered; the k-th it writes of a type is the k-th of that type the event was read from.
  const [, event, n] = m as unknown as [string, string, string];
  const mine = written.filter((t) => TRANSACTION_ID.exec(t.id as string)?.[1] === event);
  const tx = mine.find((t) => t.id === b.id);
  if (!tx) return undefined;
  const k = mine.filter((t) => typeOf(t) === typeOf(tx) && Number(TRANSACTION_ID.exec(t.id as string)![2]) < Number(n)).length;
  const from = (fromOf.get(event) ?? []).map((id) => pkg.byId.get(id)).filter((o): o is Json => o != null && typeOf(o) === typeOf(tx));
  return from[k];
}

/** A field's value by its path, as writeOcf lists one: `conversion_rights[0].conversion_mechanism.rounding_type`. */
function valueAt(o: Json | undefined, path: string): unknown {
  let at: unknown = o;
  for (const part of path.split(".")) {
    const m = /^([^[\]]+)((?:\[\d+\])*)$/.exec(part);
    if (!m) return undefined;
    at = (at as Json | undefined)?.[m[1]!];
    for (const i of m[2]!.matchAll(/\[(\d+)\]/g)) at = Array.isArray(at) ? at[Number(i[1])] : undefined;
    if (at == null) return undefined;
  }
  // 12g: a field the package leaves empty says nothing, so an export asks for it.
  return given(at) ? at : undefined;
}
