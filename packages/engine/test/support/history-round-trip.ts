// O28's third check (12c2; notes/plan-ocf-history.md, section 7): writeOcf's package of a ledger as of a date, its
// blanks filled, read by readOcfLedger and built, gives the original's table as of every date up to the export's,
// compared as of dates, not event by event, but for what writeOcf's own notes and section 7 say it writes differently.
// What the suite and `scripts/history-fuzz.ts` share.

import { D, HistoryRefusal, ImportRefusal, ledgerAsOf, readOcfLedger } from "../../src/index.ts";
import type { CapTable, OcfExport, OcfLedgerImport, WriteOcfOptions } from "../../src/index.ts";
import { filledExport, eventDates } from "./ocf-write.ts";
import { comparableTable, withPricesAt } from "./ledger.ts";
import { capTableJson } from "./write.ts";

type Json = Record<string, any>;

/**
 * What a ledger can come back as other than read, each a line of check 3's allowances (O28): what `readOcf` refuses,
 * or what the history refuses where `readOcf` reads it, each named by what the original ledger or the export holds.
 */
export type Refused =
  | "plan_overdrawn" // an overdrawn plan: readOcf refuses its pool (O6, O20)
  | "pay_to_play" // a stock conversion (R17–R22): the history refuses it (L19)
  | "start_conversion_price" // a starting table whose series converts at other than its issue price (R31, L13)
  | "start_rsus" // a starting table's RSUs (O6): the history refuses them (L19)
  | "no_reserve_cancel" // a plan with no reserve and a grant cancelled under it (O20, L4)
  | "safe_after_pool_adjustment" // a SAFE issued on its round's date after a pool adjustment the round takes (O26)
  | "rounds_on_one_date" // two recorded rounds on one date, the second changing the first's conversion price (O25)
  | "pool_after_round"; // a round's own pool adjustment, and a later one on its date: the round takes the later (O26)

export interface CheckThree {
  /** `read`, or which of check 3's allowed refusals it came back as. */
  outcome: "read" | Refused;
  /** The refusal's term and words, for a package not read. */
  refusal?: { term: string; message: string };
  /** What differs once the allowances are made, by date: none means the check passes. */
  differences: string[];
  /** How many dates were compared. */
  dates: number;
  /** The history read back, its blanks filled from the original, for a package read: what check 4 builds with the reference too. */
  history?: Json;
}

/** O28's third check on one ledger, written as of one date, with `writeOcf`'s options but its fill, when any are given. */
export function checkThree(ledger: Json, date: string, options: Omit<WriteOcfOptions, "fill"> = {}): CheckThree {
  const out = filledExport(ledger, date, options);
  let r: OcfLedgerImport;
  try {
    r = readOcfLedger(out.files);
  } catch (e) {
    if (!(e instanceof HistoryRefusal) && !(e instanceof ImportRefusal)) throw e;
    const allowed = allowedRefusal(ledger, date, out, e);
    return { outcome: allowed ?? ("unallowed" as never), refusal: { term: e.term, message: e.message }, differences: allowed ? [] : [`refused: ${e.term}: ${e.message}`], dates: 0 };
  }
  const back = filled(r, ledger, date);
  const dates = [...eventDates(ledger).filter((d) => d <= date), date].filter((d, i, all) => all.indexOf(d) === i);
  const codes = out.notes.map((n) => n.code);
  return { outcome: "read", differences: differencesFrom(asWritten(ledger, date), back, dates, codes), dates: dates.length, history: back };
}

/**
 * What differs between the ledger, as the export writes it, and the history read back, as of each date: nothing, when
 * the check passes. `codes` are the export's notes, which say what it writes differently.
 */
export function differencesFrom(original: Json, back: Json, dates: string[], codes: string[]): string[] {
  const renamed = codes.includes("start_class_renamed");
  const startOrder = codes.includes("start_issue_order");
  // O4, O21 (`seniority_as_of_date`): a series is written as it ranks on the export's date, so the ledger's tiers on
  // an earlier date are compared as that ranking puts them.
  const final = codes.includes("seniority_as_of_date") ? ledgerAsOf(original, dates.at(-1)!).capTable.seniority : null;
  const differences: string[] = [];
  for (const d of dates) {
    const a = ledgerAsOf(original, d);
    const b = ledgerAsOf(back, d);
    const [x, y] = [comparable(a.capTable, renamed), comparable(b.capTable, false)];
    if (final) x.seniority = asRanked(x.seniority as string[][], final);
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
      if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) differences.push(`as of ${d}, ${k}: the ledger's ${JSON.stringify(x[k])}, the history's ${JSON.stringify(y[k])}`);
    }
    // R25 reads the issue order only as whether each SAFE or note came before each series: series on one date are in no
    // order (O14). A starting table's SAFE or note before a series can't come back from one date (`start_issue_order`).
    if (startOrder) continue;
    const series = new Set(a.capTable.securities.filter((s) => s.kind === "preferred").map((s) => s.id));
    const [p, q] = [r25(a.issueOrder, series), r25(b.issueOrder, series)];
    if (JSON.stringify(p) !== JSON.stringify(q)) differences.push(`as of ${d}, the issue order: the ledger's ${JSON.stringify(p)}, the history's ${JSON.stringify(q)}`);
  }
  return differences;
}

/**
 * The original as the export writes it, as of the date, where a note says it writes it differently: an undated event
 * dated as the export dates it (O19, `undated_event_dated`), so it counts from that date; a repricing written as issued
 * (O18), the grant at its new strike from its grant date; a SAFE's amendment (`no_amendment_field`), its last terms from
 * its issue.
 */
function asWritten(ledger: Json, date: string): Json {
  const out = structuredClone(ledger);
  // The export's events: up to the last dated on or before its date (L2), so an undated one after it isn't written.
  let last = -1;
  (out.events as Json[]).forEach((e, i) => {
    if (typeof e.date === "string" && e.date <= date) last = i;
  });
  const events = (out.events as Json[]).slice(0, last + 1);
  const firstDated = events.find((e) => typeof e.date === "string")?.date as string | undefined;
  events.forEach((e, i) => {
    if (typeof e.date === "string") return;
    e.date = i > 0 ? events[i - 1]!.date : ((out.company as Json | undefined)?.incorporated ?? firstDated);
  });
  const upTo = (e: Json) => typeof e.date !== "string" || e.date <= date;
  for (const e of events.filter((x) => x.type === "reprice" && upTo(x))) {
    for (const g of events.filter((x) => x.type === "grant_options").flatMap((x) => x.grants as Json[])) if (g.lot === e.lot) g.strike = e.strike;
  }
  for (const e of events.filter((x) => x.type === "amend_safe" && upTo(x))) {
    for (const f of events.filter((x) => x.type === "safes").flatMap((x) => x.safes as Json[])) {
      if (f.id !== e.safe) continue;
      for (const k of ["post_money_cap", "pre_money_cap", "discount"]) if (k in e) f[k] = e[k];
      if ("post_money_cap" in e) delete f.pre_money_cap;
      if ("pre_money_cap" in e) delete f.post_money_cap;
    }
  }
  out.events = events.filter((x) => !((x.type === "reprice" || x.type === "amend_safe") && upTo(x)));
  return out;
}

/**
 * The history with its blanks filled from the original, as the page asks for each (O1): a series' term OCF can't say,
 * a SAFE's cap timing, a note's base or repayment, and the plan's question, which a pool with no plan answers as not
 * returning (O20).
 */
function filled(r: OcfLedgerImport, ledger: Json, date: string): Json {
  const back = structuredClone(r.ledger) as Json;
  const table = capTableJson(ledgerAsOf(ledger, date).capTable) as Json;
  const originals = (kind: string, key: string) => (ledger.events as Json[]).filter((e) => e.type === kind).flatMap((e) => (e[key] ?? []) as Json[]);
  for (const b of r.to_fill) {
    if (b.plan) back.plan[b.field] = (ledger.plan as Json | undefined)?.returns_to_pool ?? false;
    for (const ev of back.events as Json[]) {
      if (b.security && ev.type === "recorded_round" && ev.series.id === b.security) {
        const s = (table.securities as Json[]).find((x) => x.id === b.security) ?? findSeries(ledger, b.security);
        ev.series[b.field] = s?.[b.field] ?? null;
        if (b.field === "participation" && s?.cap_multiple != null) ev.series.cap_multiple = s.cap_multiple;
      }
      if (b.safe && ev.type === "safes") {
        for (const f of ev.safes as Json[]) {
          if (f.id !== b.safe) continue;
          const o = originals("safes", "safes").find((x) => x.id === b.safe) ?? {};
          delete f.valuation_cap;
          delete f.cap_type;
          for (const k of ["post_money_cap", "pre_money_cap"]) if (o[k] != null) f[k] = o[k];
        }
      }
      if (b.note && ev.type === "notes") {
        for (const n of ev.notes as Json[]) if (n.id === b.note) n[b.field] = (originals("notes", "notes").find((x) => x.id === b.note) ?? {})[b.field] ?? (b.field === "repayment_multiple" ? "1" : "with_pool");
      }
    }
  }
  return back;
}

/** A series' terms from the ledger's rounds or its starting table, where the table as of the date no longer has it. */
function findSeries(ledger: Json, id: string): Json | undefined {
  for (const e of ledger.events as Json[]) {
    if ((e.type === "recorded_round" || e.type === "priced_round") && e.series?.id === id) return e.series;
    if (e.type === "start") return (e.cap_table.securities as Json[]).find((s) => s.id === id);
  }
  return undefined;
}

/**
 * A table to compare, as 11m's round trip compares one: prices to OCF's 10 places, and what OCF has no field for (O21)
 * left out: anti-dilution, dividends, conversion groups, a SAFE's cash-out rank. A starting table's option and warrant
 * classes renamed as an import names them (`start_class_renamed`).
 */
function comparable(ct: CapTable, renamed: boolean): Json {
  const t = withPricesAt(capTableJson(ct) as Json, 10) as Json;
  const rename = new Map<string, string>();
  if (renamed) {
    for (const s of t.securities as Json[]) {
      if (s.kind === "option") rename.set(s.id, s.id === "rsus" ? "rsus" : `options_${new D(s.strike).toString()}`);
      if (s.kind === "warrant") rename.set(s.id, `warrants_${s.underlying}_${new D(s.strike).toString()}`);
    }
  }
  const id = (x: string) => rename.get(x) ?? x;
  const securities = (t.securities as Json[]).map((s) => {
    const { anti_dilution: _, anti_dilution_a: __, cumulative_dividend: ___, ...rest } = s;
    return { ...rest, id: id(s.id), ...(s.kind === "option" || s.kind === "warrant" ? { name: null } : {}) };
  });
  const safes = ((t.unconverted_safes as Json[] | undefined) ?? []).map(({ cash_out_ranks_with: _, ...f }) => f);
  // A note with no cap has no cap type to write.
  const notes = ((t.unconverted_notes as Json[] | undefined) ?? []).map((n) => (n.valuation_cap == null ? { ...n, cap_type: null } : n));
  const out = comparableTable({
    ...t,
    securities,
    positions: (t.positions as Json[]).map((p) => ({ ...p, security: id(p.security) })),
    conversion_groups: [],
    ...(safes.length ? { unconverted_safes: safes } : {}),
    ...(notes.length ? { unconverted_notes: notes } : {}),
  });
  return { ...out, seniority: (out.seniority as string[][]).map((tier) => [...tier].sort()) };
}

/** A table's series in tiers as a later ranking puts them, each tier's series in no order. */
function asRanked(tiers: string[][], ranking: readonly (readonly string[])[]): string[][] {
  const rank = (id: string) => ranking.findIndex((t) => t.includes(id));
  const series = tiers.flat();
  const levels = [...new Set(series.map(rank))].sort((p, q) => p - q);
  return levels.map((l) => series.filter((s) => rank(s) === l).sort());
}

/** The issue order as R25 reads it: for each SAFE and note, the series issued before it. */
function r25(order: readonly string[], series: Set<string>): Record<string, string[]> {
  return Object.fromEntries(order.filter((x) => !series.has(x)).map((x) => [x, order.slice(0, order.indexOf(x)).filter((s) => series.has(s)).sort()]).sort());
}

/**
 * Which of check 3's allowed refusals a refusal is (O28), or null: each recognized by what the original ledger, as of
 * the date, or the export holds, never by the refusal alone.
 */
function allowedRefusal(ledger: Json, date: string, out: OcfExport, e: HistoryRefusal | ImportRefusal): Refused | null {
  // The events the export writes, each on the date it's written on: an undated one on its predecessor's (O19).
  const events = asWritten(ledger, date).events as Json[];
  const start = events.find((x) => x.type === "start");
  const notes = out.notes.map((n) => n.code);
  if (e instanceof ImportRefusal) return e.term === "pool_overdrawn" && notes.includes("plan_overdrawn") ? "plan_overdrawn" : null;
  const items = out.files.find((f) => f.name === "Transactions.ocf.json")!.content.items as Json[];
  switch (e.term) {
    case "stock_conversion":
      return items.some((t) => t.object_type === "TX_STOCK_CONVERSION") ? "pay_to_play" : null;
    case "rsu":
      return start && (start.cap_table.securities as Json[]).some((s) => s.id === "rsus") ? "start_rsus" : null;
    case "conversion_price_not_issue_price": {
      const startConverts = start && (start.cap_table.securities as Json[]).some((s) => s.kind === "preferred" && s.conversion_price != null && !new D(s.conversion_price).eq(s.original_issue_price));
      if (startConverts) return "start_conversion_price";
      const rounds = events.filter((x) => x.type === "recorded_round");
      const twoOnADate = rounds.some((a) => rounds.some((b) => b !== a && b.date === a.date && Object.keys(b.conversion_prices ?? {}).includes(a.series.id)));
      return twoOnADate ? "rounds_on_one_date" : null;
    }
    case "ledger_refused": {
      // O26: a round with a pool adjustment of its own, and a later one written on its date, another round's or a plan
      // increase: the round takes the date's last, and its own, read after it, takes the plan's total down (L4).
      const later = (r: Json) => events.slice(events.indexOf(r) + 1).some((x) => x.date === r.date && (x.type === "plan_increase" || x.type === "create_pool" || x.plan_shares_reserved != null));
      const pooled = events.filter((x) => x.type === "recorded_round" && x.plan_shares_reserved != null);
      if (pooled.some(later) && /plan's total going down/.test(e.message)) return "pool_after_round";
      // O20: a pool with no reserve is written as no plan, so a grant cancelled under it has none to go back to (L4).
      const plan = (ledger.plan as Json | undefined) ?? null;
      const reserved = events.some((x) => x.type === "plan_increase" || x.type === "create_pool" || x.plan_shares_reserved != null || (x.type === "start" && x.cap_table.unissued_pool));
      if (plan && !reserved && events.some((x) => x.type === "cancel")) return "no_reserve_cancel";
      // O26: a round takes its date's last pool adjustment, and its place: one written that day before a SAFE or note the
      // round converts puts the round before it, so the conversion names what isn't there yet.
      const at = (x: Json) => events.indexOf(x);
      const safeAfter = events.some((r) =>
        (r.type === "recorded_round" || r.type === "priced_round") &&
        ((r.conversions as Json[] | undefined) ?? []).some((c) => {
          const issued = events.find((s) => (s.type === "safes" || s.type === "notes") && s.date === r.date && ((s.safes ?? s.notes) as Json[]).some((f) => f.id === (c.safe ?? c.note)));
          return issued != null && events.some((p) => (p.type === "plan_increase" || p.type === "create_pool") && p.date === r.date && at(p) < at(issued));
        }),
      );
      if (safeAfter) return "safe_after_pool_adjustment";
      return null;
    }
    default:
      return null;
  }
}
