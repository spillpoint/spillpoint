// A cap table built from a company's rounds (M4i): the events as loaded, the
// cap table the engine builds after each one, and what the Rounds tab says
// about each. The payouts run on the cap table after the event the exit
// names (C2), turned into the same draft the editor holds, so everything
// downstream is unchanged. The events themselves aren't edited here yet
// (M4j); the cap table they build is shown read-only until someone chooses
// to edit it directly, which drops them.
//
// Since 11j2a the record, a company's events on the Ledger, is built by the
// engine's ledger (buildLedger, L1 to L24): its own events, its company and
// plan, and what's worth checking. Modeling's trial rounds are still built by
// buildCapTables, as rounds always were.

import { D, InputError, LedgerRefusal, UnsupportedTermError, buildCapTables, buildLedger, ledgerAsOf, readExit, readInputs } from "spillpoint";
import type { AntiDilutionAdjustment, CapTable, CapTableAfterEvent, LedgerAsOf, LedgerTable, RoundDetails } from "spillpoint";

import { NotShownYet, checkShown, draftFromExit } from "./draft.ts";
import { COMPANY_PAPERS, allPapersHad } from "./papers.ts";
import type { Paper } from "./papers.ts";
import type { Draft } from "./draft.ts";
import { conversionLines, conversionRows } from "./conversions.ts";
import { dateText, dollars, dollarsAndCents, exitValueText, halfUp, percent, possessive, sharePrice, strikeText, withoutCodes } from "./format.ts";
import { safesOwnCompanyText } from "./saleLimits.ts";
import { WORKED_OUT_AMOUNT, purchaseLots } from "./workedOutAmounts.ts";

type Decimal = D;
type Json = Record<string, unknown>;

/** A company's history, exactly as loaded: what a save keeps (file version 2). */
export interface Rounds {
  holders: Json[];
  events: Json[];
  /** The event whose cap table the exit runs on (C2). With `asOf`, the last event the record has on or before it (L2). */
  after: string;
  /**
   * Modeling's date (11l1, P15), set by "Model from this date" on the Table: Modeling then starts from the record as
   * of it, `ledgerAsOf`'s table, grants past their expiry out (L18), rather than the table after an event. Absent, it
   * starts after `after`, as it did before 11l1.
   */
  asOf?: string;
  /** A ledger's company record and equity plan (L1, L4; 11j2a): what its checks read. A company's rounds have neither. */
  company?: Json;
  plan?: Json;
  /** The papers each event comes from, as the founder marked them, by event id (11j2b2, P8): the page's, never the engine's. */
  documents?: Record<string, Paper[]>;
  /** The company's own papers, its certificate of incorporation, as the founder marked them (11k1): beside `documents`. */
  companyDocuments?: Paper[];
  /** The purchases whose amounts an import worked out, by event id and lot (12d1, P20): the page's, never the engine's. */
  workedOutAmounts?: Record<string, string[]>;
}

/** The events `buildCapTables` reads: a company's rounds, as every file before the ledger kept them (C14, R31). */
const ROUND_EVENTS = new Set(["start", "issue", "issue_percent", "create_pool", "grant_options", "issue_warrants", "safes", "notes", "priced_round"]);

/** What a table after an event gives: the ledger's, or `buildCapTables`' for an earlier file's rounds it won't read. */
export type TableAfter = LedgerTable | CapTableAfterEvent;

/**
 * The record's tables (11j2a), as the Ledger shows them: the engine's ledger's, with what's worth checking (L15), when
 * it reads the record. An earlier file's rounds the ledger won't read, dated out of order say (L2), still build as
 * they always did, with `buildCapTables`, so they pay as before, and the ledger's refusal is kept to show on its event
 * (`refusal`). Anything else the engine refuses is thrown, with its path in the record's input (`inputs.events[3]`).
 */
export interface RecordTables {
  tables: TableAfter[];
  /** Whether the ledger built them, and so their warnings and movements. */
  ledger: boolean;
  refusal: LedgerRefusal | InputError | null;
}

/** The record as the engine's ledger reads it: its company record, holders, plan and events (L1). */
export function ledgerInput(record: Pick<Rounds, "company" | "holders" | "plan" | "events">): Json {
  return { ...(record.company ? { company: record.company } : {}), holders: record.holders, ...(record.plan ? { plan: record.plan } : {}), events: record.events };
}

/**
 * L2: the record as of a date, `ledgerAsOf`'s: every event up to the last one dated on or before it, undated ones among
 * them, grants past their expiry out (L18). What the Table shows (11l1), and step 8 of the setup (11k2). It throws the
 * engine's refusal, as `buildLedger` does, an earlier file's rounds the ledger won't read among them.
 */
export function recordAsOf(record: Pick<Rounds, "company" | "holders" | "plan" | "events">, asOf: string): LedgerAsOf {
  return ledgerAsOf(ledgerInput(record), asOf, "inputs");
}

/**
 * L2: the place of the last event the table as of a date runs to, the last one dated on or before it, or -1 when
 * none is. Undated events before it are in; those after it aren't.
 */
export function lastOnOrBefore(events: { date?: unknown }[], asOf: string): number {
  let last = -1;
  events.forEach((e, i) => {
    if (typeof e.date === "string" && e.date !== "" && e.date <= asOf) last = i;
  });
  return last;
}

/**
 * `fallback` says whether a refusal may fall back to the rounds: by default any (a file as it's opened); on an edit, only
 * the refusal the file opened with (11l3, item 6), so a refusal an edit causes is that edit's problem, said by its field,
 * the payouts held from before it, as any other is.
 */
export function recordTables(record: Rounds, fallback: (refusal: Error) => boolean = () => true): RecordTables {
  const input = ledgerInput(record);
  try {
    return { tables: buildLedger(input, "inputs"), ledger: true, refusal: null };
  } catch (e) {
    if (!(e instanceof LedgerRefusal || e instanceof InputError)) throw e;
    // Only a company's rounds, as an earlier file has them: no company, plan, holders' kind or ledger event.
    const rounds = !record.company && !record.plan && record.holders.every((h) => !("kind" in h)) && record.events.every((ev) => ROUND_EVENTS.has(String(ev.type)));
    if (!rounds || !fallback(e)) throw e;
    let tables: CapTableAfterEvent[];
    try {
      tables = buildCapTables({ holders: record.holders, events: record.events });
    } catch {
      throw e;
    }
    return { tables, ledger: false, refusal: e };
  }
}

/**
 * 11l3, item 6: a ledger refusal as the record has it, the same through edits elsewhere: the event it's about, by id,
 * and the engine's words without the path, whose place in the list moves as events are added before it.
 */
export function refusalKey(record: Pick<Rounds, "events">, e: Error): string {
  const path = (e as { path?: string }).path ?? "";
  const named = (e as { event?: unknown }).event;
  const at = /^inputs\.events\[(\d+)\]/.exec(path);
  const event = typeof named === "string" ? named : at ? String(record.events[Number(at[1])]?.id ?? "") : "";
  return `${event}|${e.message.startsWith(`${path}: `) ? e.message.slice(path.length + 2) : e.message}`;
}

/**
 * 11k1: whether the record's last table holds any stock, common or preferred. Until it does, an empty record (a company
 * and no events yet) or one with only its plan, say, has nothing to pay out, and the page doesn't ask the engine to.
 */
export function hasStock(tables: TableAfter[]): boolean {
  const last = tables.at(-1)?.capTable;
  if (!last) return false;
  const stock = new Set(last.securities.filter((x) => x.kind === "common" || x.kind === "preferred").map((x) => x.id));
  return last.positions.some((p) => stock.has(p.security) && p.shares.gt(0));
}

/**
 * Whether the record issues any stock (11k1). The engine reads it even with no events, so its company record and plan
 * are checked; its refusal, if it has one, is thrown, as `recordTables` throws it.
 */
export function stockIssuedIn(record: Rounds): boolean {
  return hasStock(recordTables(record).tables);
}

export type FromRecord = { ok: true; tables: RecordTables; draft: Draft } | { ok: false; message: string; error: Error };

/**
 * The record's tables, and the draft of the one Modeling starts from (11j2a): `fromRounds` for the engine's ledger.
 * A ledger's table lists only the holders holding something (L21); the payouts list every holder the record names, as
 * `buildCapTables` does, so a holder who holds nothing can still be you. The rounds an earlier file kept, which the
 * ledger won't read, go through `fromRounds` as they always did.
 */
export function fromRecord(record: Rounds, range: unknown, terms: ExitTerms = {}, fallback?: (refusal: Error) => boolean): FromRecord {
  let built: RecordTables;
  try {
    built = recordTables(record, fallback);
  } catch (e) {
    if (e instanceof InputError || e instanceof LedgerRefusal) return { ok: false, message: withoutCodes(e.message), error: e };
    throw e;
  }
  if (!built.ledger) {
    const rounds = fromRounds(record, range, terms);
    return rounds.ok ? { ok: true, tables: built, draft: rounds.draft } : rounds;
  }
  try {
    if (record.events[0]?.type === "start") checkShown(record.events[0].cap_table);
    const after = modelingTable(record, built);
    const table = capTableJson({ ...after, holders: record.holders.map((h) => ({ id: String(h.id), name: String(h.name) })) });
    checkShown(table);
    // The record is checked on its own, as fromRounds checks rounds: the range and the sale's date are stand-ins that pass.
    try {
      readExit({ cap_table: table, range: ["0", "1"], exit_values: [], exit_date: "9999-12-31" }, undefined, "exit.cap_table_after_event");
    } catch (e) {
      // The limits a sale puts on the SAFEs and notes still outstanding (X12–X15) belong to the sale, not the record.
      if (!(e instanceof UnsupportedTermError && e.path.startsWith("exit.cap_table_after_event.cap_table.unconverted_"))) throw e;
    }
    const r = range as unknown[];
    const exit = {
      cap_table: table,
      range: [String(r[0]), String(r[1])],
      ...(terms.carve_out != null ? { carve_out: terms.carve_out } : {}),
      ...(terms.exit_date != null && terms.exit_date !== "" ? { exit_date: terms.exit_date } : {}),
      ...(terms.payment_schedules != null ? { payment_schedules: terms.payment_schedules } : {}),
    };
    return { ok: true, tables: built, draft: draftFromExit(exit) };
  } catch (e) {
    const error = e as Error;
    if (e instanceof InputError || e instanceof UnsupportedTermError || e instanceof NotShownYet) return { ok: false, message: safesOwnCompanyText(e) ?? withoutCodes(error.message), error };
    throw e;
  }
}

/**
 * The record's cap table where Modeling starts: as of Modeling's date (11l1, P15), `ledgerAsOf`'s, or the table after
 * the event it starts after. Its id is in the exit's path, as the engine names a missing one.
 */
function modelingTable(record: Rounds, built: RecordTables): CapTable {
  if (record.asOf) {
    if (lastOnOrBefore(record.events, record.asOf) < 0) {
      throw new InputError("modeling.from.as_of", `Modeling starts as of ${dateText(record.asOf)}, and no event in the record is dated on or before it. Date one on or before it, or choose where Modeling starts on the Rounds tab`);
    }
    return recordAsOf(record, record.asOf).capTable;
  }
  const after = built.tables.find((t) => t.event === record.after);
  if (!after) throw new InputError("exit.cap_table_after_event", `no event ${record.after} in inputs.events`);
  return after.capTable;
}

export type FromRounds =
  | { ok: true; tables: CapTableAfterEvent[]; draft: Draft }
  | { ok: false; message: string; error: Error };

/**
 * The sale's terms (M5 plan, item 13), as a file or an example gives them: its
 * date, its carve-out and its payment schedules. A carve-out is a term of the
 * sale, not a security, so a company built from rounds can have one: the page
 * adds it to the cap table the rounds build, as C6 places it.
 */
export interface ExitTerms {
  exit_date?: unknown;
  carve_out?: unknown;
  payment_schedules?: unknown;
}

/**
 * Builds the cap tables from the rounds, and the draft of the one the exit
 * runs on. readInputs checks the whole input as the engine reads it,
 * including the SAFEs and notes still outstanding at the sale (C8, C9). The
 * sale's terms come from the Exit terms card, like the range, and go into
 * the draft; they're checked next to their fields.
 */
export function fromRounds(rounds: Rounds, range: unknown, terms: ExitTerms = {}): FromRounds {
  const company = { holders: rounds.holders, events: rounds.events };
  try {
    const tables = buildCapTables(company);
    // What the page can't show comes before the engine's exit checks: a founder can't give
    // the exit date a table with dividends needs, so being asked for one wouldn't help.
    // A starting table is shown too, on the Cap table tab (R31).
    if (rounds.events[0]?.type === "start") checkShown(rounds.events[0].cap_table);
    const after = tables.find((t) => t.event === rounds.after);
    if (after) checkShown(capTableJson(after.capTable));
    // The rounds are checked on their own. The range and the sale's date belong to the cap table, whose
    // editor checks them next to their fields, so here they're stand-ins that pass: a date after any event.
    try {
      readInputs({ ...company, exit: { cap_table_after_event: rounds.after, range: ["0", "1"], exit_values: [], exit_date: "9999-12-31" } });
    } catch (e) {
      // The limits a sale puts on the SAFEs and notes still outstanding (X12–X15) belong to the sale, not the rounds:
      // reading the draft checks them next to the cap table, as for one entered directly.
      if (!(e instanceof UnsupportedTermError && e.path.startsWith("exit.cap_table_after_event.unconverted_"))) throw e;
    }
    const r = range as unknown[];
    const exit = {
      cap_table: capTableJson(after!.capTable),
      range: [String(r[0]), String(r[1])],
      // C6: the carve-out is a term of the sale, on the exit (0.3.0).
      ...(terms.carve_out != null ? { carve_out: terms.carve_out } : {}),
      ...(terms.exit_date != null && terms.exit_date !== "" ? { exit_date: terms.exit_date } : {}),
      ...(terms.payment_schedules != null ? { payment_schedules: terms.payment_schedules } : {}),
    };
    return { ok: true, tables, draft: draftFromExit(exit) };
  } catch (e) {
    const error = e as Error;
    if (e instanceof InputError || e instanceof UnsupportedTermError || e instanceof NotShownYet) return { ok: false, message: safesOwnCompanyText(e) ?? withoutCodes(error.message), error };
    throw e;
  }
}

/**
 * A cap table the engine built, in the case-file format (C1–C4). Prices are
 * the engine's 40-digit values written out in full, so reading them back
 * gives the same numbers, and the editor keeps them exact until edited.
 */
export function capTableJson(ct: CapTable): Json {
  const text = (d: Decimal) => d.toFixed();
  return {
    holders: ct.holders.map((h) => ({ id: h.id, name: h.name })),
    securities: ct.securities.map((s) => {
      if (s.kind === "common") return { id: s.id, name: s.name, kind: s.kind };
      if (s.kind === "option") return { id: s.id, name: s.name, kind: s.kind, strike: text(s.strike) };
      if (s.kind === "warrant") return { id: s.id, name: s.name, kind: s.kind, strike: text(s.strike), underlying: s.underlying };
      return {
        id: s.id,
        name: s.name,
        kind: s.kind,
        original_issue_price: text(s.originalIssuePrice),
        conversion_price: text(s.conversionPrice),
        preference_multiple: text(s.preferenceMultiple),
        participation: s.participation,
        cap_multiple: s.capMultiple ? text(s.capMultiple) : null,
        anti_dilution: s.antiDilution,
        ...(s.antiDilutionA != null ? { anti_dilution_a: s.antiDilutionA } : {}),
        // Written out so the page's own check (checkShown) sees the term, never drops it.
        ...(s.cumulativeDividend != null
          ? {
              cumulative_dividend: {
                rate: text(s.cumulativeDividend.rate),
                method: s.cumulativeDividend.method,
                accrual_start: s.cumulativeDividend.accrualStart,
                on_conversion: s.cumulativeDividend.onConversion,
              },
            }
          : {}),
      };
    }),
    seniority: ct.seniority.map((t) => [...t]),
    // A starting table's group, carried through its rounds (R31, 05b3); no event makes one.
    conversion_groups: ct.conversionGroups.map((g) => ({ series: [...g.series], vote_threshold_percent: text(g.voteThreshold.times(100)), vote_rule: g.voteRule })),
    positions: ct.positions.map((p) => ({ holder: p.holder, security: p.security, shares: text(p.shares) })),
    unissued_pool: text(ct.unissuedPool),
    // Written out so the page's own check (checkShown) sees SAFEs still outstanding, never drops them.
    ...(ct.unconvertedSafes && ct.unconvertedSafes.length > 0
      ? {
          unconverted_safes: ct.unconvertedSafes.map((f) => ({
            id: f.id,
            holder: f.holder,
            purchase_amount: text(f.purchaseAmount),
            ...(f.postMoneyCap ? { post_money_cap: text(f.postMoneyCap) } : {}),
            ...(f.preMoneyCap ? { pre_money_cap: text(f.preMoneyCap) } : {}),
            discount: text(f.discount),
            ...(f.cashOutRanksWith != null ? { cash_out_ranks_with: f.cashOutRanksWith } : {}),
          })),
        }
      : {}),
    // And notes, likewise.
    ...(ct.unconvertedNotes && ct.unconvertedNotes.length > 0
      ? {
          unconverted_notes: ct.unconvertedNotes.map((n) => ({
            id: n.id,
            holder: n.holder,
            principal: text(n.principal),
            interest_rate: text(n.interestRate),
            interest_method: n.interestMethod,
            issue_date: n.issueDate,
            valuation_cap: n.valuationCap ? text(n.valuationCap) : null,
            cap_type: n.capType,
            conversion_base: n.conversionBase,
            discount: text(n.discount),
            repayment_multiple: text(n.repaymentMultiple),
          })),
        }
      : {}),
  };
}

/**
 * An example's draft, and its rounds when it's built from them: Millrace's cap table comes from its events. Since 12d4
 * it's a ledger, with its company record and plan, and its papers all marked as had (`papersHad`), as the page marks
 * them: the locked case holds only what the engine reads.
 */
export function exampleContents(example: {
  exit: unknown;
  company?: { company?: unknown; holders: unknown[]; plan?: unknown; events: unknown[] };
  papersHad?: boolean;
}): { draft: Draft; rounds: Rounds | null } {
  if (!example.company) return { draft: draftFromExit(example.exit), rounds: null };
  const exit = example.exit as { cap_table_after_event: string; range: unknown } & ExitTerms;
  const { company, plan } = example.company;
  const events = example.company.events as Json[];
  const rounds: Rounds = {
    holders: example.company.holders as Json[], events, after: exit.cap_table_after_event,
    ...(company ? { company: company as Json } : {}), ...(plan ? { plan: plan as Json } : {}),
    ...(example.papersHad ? { documents: allPapersHad(events), companyDocuments: COMPANY_PAPERS.map((paper) => ({ paper, have: true })) } : {}),
  };
  // The example's events are its record, built by the engine's ledger (11j2a).
  const built = fromRecord(rounds, exit.range, exit);
  // The examples are locked cases the engine builds in its own tests.
  if (!built.ok) throw built.error;
  return { draft: built.draft, rounds };
}

// ---------- what the Rounds tab says ----------

/** One row of a cap table after an event. */
export interface TableRow {
  holder: string;
  security: string;
  shares: Decimal;
  /** Of the fully diluted shares, the unissued pool included. */
  fullyDiluted: Decimal;
}

/**
 * A sentence about what an event did, with any sentences that explain it, shown under it. With `fold`, they're the
 * working behind it, in a section of that name closed until opened (11c2, Jordan's answer 2): a round converting 26
 * SAFEs shows 26 lines, each opening on its own.
 */
export type Line = string | { text: string; details: string[]; fold?: string };

export interface EventView {
  id: string;
  /** "Jun 30, 2022", or null when the event has no date. */
  date: string | null;
  title: string;
  /** What it did, in plain sentences. */
  lines: Line[];
  rows: TableRow[];
  pool: { shares: Decimal; fullyDiluted: Decimal };
  /** Each holder's fully diluted share after it, by holder id: what the "For you" line compares. */
  stakes: Map<string, Decimal>;
  /** SAFEs and notes still waiting to convert after it. */
  outstanding: string[];
}

const ZERO = new D(0);

/** "2022-06-30" → "Jun 30, 2022", as US founders write dates (M4i review). */
export { dateText };

const count = (n: Decimal) => halfUp(n, 0).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
/** A per-share price as a founder reads it: to the cent when that's exact, otherwise to six places. */
const price = sharePrice;
/** A percentage as written in the input: "6%", "12.5%". */
const pct = (fraction: Decimal) => `${halfUp(fraction.times(100), 4).toFixed()}%`;
const money = (v: unknown) => dollars(new D(String(v)));
const list = (items: string[]) => (items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

const RULES = { broad_based: "broad-based weighted average", narrow_based: "narrow-based weighted average", full_ratchet: "full ratchet" } as const;

/**
 * What a round needs to know of the cap table the company starts from (R31), if it starts from one: its series, its
 * SAFEs and notes, and the order they were issued in, if it gives one.
 */
interface Starting {
  series: Set<string>;
  convertibles: Set<string>;
  order: string[] | null;
}

/**
 * R25, R31: whether a SAFE or note was issued after a starting series. One from an event after the starting table
 * was; one from the table follows the order it gives, or, with none, counts as after its series.
 */
function issuedAfter(starting: Starting, convertible: string, series: string): boolean {
  if (!starting.convertibles.has(convertible) || !starting.order) return true;
  return starting.order.indexOf(convertible) > starting.order.indexOf(series);
}

/** What the Rounds tab shows for each event: what it did, and the cap table after it. */
export function eventViews(rounds: Rounds, tables: TableAfter[]): EventView[] {
  const first = rounds.events[0];
  const startTable = first?.type === "start" ? tables[0]?.capTable : undefined;
  const starting: Starting | null = startTable
    ? {
        series: new Set(startTable.securities.filter((s) => s.kind === "preferred").map((s) => s.id)),
        convertibles: new Set([...(startTable.unconvertedSafes ?? []), ...(startTable.unconvertedNotes ?? [])].map((x) => x.id)),
        order: Array.isArray(first!.issue_order) ? (first!.issue_order as string[]) : null,
      }
    : null;
  const papersLots = lotsNamed(rounds.events);
  return tables.map((t, i) => {
    const ev = rounds.events[i]!;
    const ct = t.capTable;
    // A ledger's table lists only the holders holding something (L21): one who's sold or transferred everything is the record's.
    const holder = (id: unknown) => ct.holders.find((h) => h.id === id)?.name ?? String(rounds.holders.find((h) => h.id === id)?.name ?? id);
    const security = (id: unknown) => ct.securities.find((s) => s.id === id)?.name ?? String(id);
    // Preferred as converted, and a warrant for a series at that series' ratio (R29).
    const asConverted = (securityId: string, shares: Decimal): Decimal => {
      const s = ct.securities.find((x) => x.id === securityId);
      if (s?.kind === "warrant" && s.underlying !== "common") return asConverted(s.underlying, shares);
      return s?.kind === "preferred" ? shares.times(s.conversionRatio) : shares;
    };
    const total = ct.positions.reduce((sum, p) => sum.plus(asConverted(p.security, p.shares)), ct.unissuedPool);
    const share = (n: Decimal) => (total.isZero() ? ZERO : n.div(total));
    const previous = i > 0 ? tables[i - 1]! : null;
    const described = describe(ev, t, holder, security, previous, starting, papersLots);
    // 12d4: a round as recorded, or a later closing of one, says what happened in place of each lot's change.
    const recorded = "movements" in t ? recordedRoundOf(rounds.events, tables, i) : null;
    const lines = recorded ? recordedLines(ev, t as LedgerTable, recorded, previous, holder, security, rounds.workedOutAmounts?.[t.event] ?? []) : described.lines;
    // 11k2: the record's first plan's reserve is the plan's adoption (L4).
    const title =
      ev.type === "plan_increase" && rounds.events.findIndex((e) => e.type === "plan_increase") === i
        ? "Plan adopted"
        : ev.type === "later_closing" && recorded // It names its round, not its series (L12).
          ? `${security(recorded.series)}, a later closing`
          : described.title;
    const stakes = new Map<string, Decimal>();
    for (const p of ct.positions) stakes.set(p.holder, (stakes.get(p.holder) ?? ZERO).plus(share(asConverted(p.security, p.shares))));
    return {
      id: t.event,
      date: dateText(t.date),
      title,
      lines,
      rows: ct.positions.map((p) => ({ holder: holder(p.holder), security: security(p.security), shares: p.shares, fullyDiluted: share(asConverted(p.security, p.shares)) })),
      pool: { shares: ct.unissuedPool, fullyDiluted: share(ct.unissuedPool) },
      stakes,
      outstanding: [
        ...(ct.unconvertedSafes ?? []).map((f) => `${possessive(holder(f.holder))} SAFE, ${dollars(f.purchaseAmount)}`),
        ...(ct.unconvertedNotes ?? []).map((n) => `${possessive(holder(n.holder))} convertible note, ${dollars(n.principal)} plus interest`),
      ],
    };
  });
}

type Name = (id: unknown) => string;

/** ", with a 20% discount", or nothing without one. */
const discountText = (discount: unknown) => (discount != null && !new D(String(discount)).isZero() ? `, with a ${pct(new D(String(discount)))} discount` : "");

/**
 * 11n2, item 4: the lots the record's papers name, certificate numbers: each `lot` and `new_lot` an event gives. A lot
 * spillpoint names after its event and holder, where the papers give none, isn't shown on a card.
 */
function lotsNamed(events: Json[]): Set<string> {
  const found = new Set<string>();
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        if ((k === "lot" || k === "new_lot") && typeof x === "string" && x.trim()) found.add(x.trim());
        else walk(x);
      }
    }
  };
  walk(events);
  return found;
}

function describe(
  ev: Json, after: TableAfter, holder: Name, security: Name, previous: TableAfter | null, starting: Starting | null, papersLots: ReadonlySet<string> = new Set(),
): { title: string; lines: Line[] } {
  // A round's own events are as buildCapTables gives them, in the ledger as out of it.
  const t = after as CapTableAfterEvent;
  const before = previous as CapTableAfterEvent | null;
  const d = after.details;
  if ("movements" in after && !ROUND_EVENTS.has(d.kind)) return { title: ledgerTitle(ev, security), lines: movementLines(after, holder, security, papersLots) };
  const items = (key: string) => (ev[key] as Json[] | undefined) ?? [];
  switch (d.kind) {
    case "start":
      // R31: the cap table a company starts from, edited on the Cap table tab.
      return { title: "The cap table it starts from", lines: ["The company as it stood. Every event after it is built on it."] };
    case "issue":
      return {
        title: `${(ev.security as Json).name as string} issued`,
        lines: items("issues").map((x) => `${holder(x.holder)}: ${count(new D(String(x.shares)))} shares.`),
      };
    case "grant_options":
      return {
        title: "Options granted",
        lines: items("grants").map((g) => `${holder(g.holder)}: ${count(new D(String(g.shares)))} options at ${strikeText(g.strike as string | number)} a share, from the pool.`),
      };
    case "issue_warrants":
      // R29: counted like options, and not drawn from the pool.
      return {
        title: "Warrants issued",
        lines: items("warrants").map(
          (w) =>
            `${holder(w.holder)}: warrants for ${count(new D(String(w.shares)))} ${w.underlying === "common" ? "common" : security(w.underlying)} shares ` +
            `at ${strikeText(w.strike as string | number)} a share, not from the pool.`,
        ),
      };
    case "safes":
      return {
        title: items("safes").length === 1 ? "A SAFE" : "SAFEs",
        lines: items("safes").map((f) => {
          const cap =
            f.post_money_cap != null
              ? `, capped at a ${money(f.post_money_cap)} post-money valuation`
              : f.pre_money_cap != null
                ? `, capped at a ${money(f.pre_money_cap)} pre-money valuation`
                : "";
          return `${holder(f.holder)}: ${money(f.purchase_amount)}${cap}${discountText(f.discount)}. It converts in a later priced round.`;
        }),
      };
    case "notes":
      return {
        title: items("notes").length === 1 ? "A convertible note" : "Convertible notes",
        lines: items("notes").map((n) => {
          const cap = n.valuation_cap != null ? `, capped at a ${money(n.valuation_cap)} pre-money valuation` : "";
          return `${holder(n.holder)}: ${money(n.principal)} at ${pct(new D(String(n.interest_rate)))} simple interest from ${dateText(String(n.issue_date))}${cap}${discountText(n.discount)}.`;
        }),
      };
    case "issue_percent":
      return {
        title: `${security((ev.security as Json).id)} issued`,
        lines: [`${holder(ev.holder)}: ${count(d.sharesIssued)} shares, ${pct(new D(String(ev.percent)).div(100))} of the issued stock after the issue.`],
      };
    case "create_pool":
      return { title: "Option pool created", lines: [`${count(d.poolCreated)} shares set aside for options: ${pct(new D(String(ev.percent)).div(100))} of the fully diluted shares after it.`] };
    case "priced_round":
      return {
        title: `${security((ev.series as Json).id)}, a priced round`,
        lines: [...roundLines(ev, d, t, before, holder, security, starting), ...dividendLines(ev, t), ...startingLines(ev, d, t, before, starting)],
      };
    default:
      // A ledger's own event, which only the ledger builds (above).
      return { title: ledgerTitle(ev, security), lines: [] };
  }
}

/** What a ledger's own event is called, by its kind (11j2a): "Options exercised", "Series A Preferred, recorded as issued". */
function ledgerTitle(ev: Json, security: Name): string {
  const series = (ev.series as Json | undefined)?.id ?? ev.series;
  switch (ev.type) {
    case "plan_increase":
      return "Plan reserve increased";
    case "exercise":
      return "Exercised";
    case "cancel":
      return "Cancelled";
    case "reprice":
      return "Options repriced";
    case "repurchase":
      return "Stock repurchased";
    case "transfer":
      return "Transferred";
    case "split":
      return "Stock split";
    case "end_convertible":
      return ev.safe != null ? "A SAFE ended" : "A convertible note ended";
    case "amend_safe":
      return "A SAFE amended";
    case "recorded_round":
      return `${security(series)}, recorded as issued`;
    case "later_closing":
      return "A later closing";
    default:
      return String(ev.type);
  }
}

/**
 * What a ledger's own event moved (L22), one line each: a lot's change in its class and what it holds after, a SAFE's
 * or note's amount, and the pool's change. The ledger's words for each kind come with its event's own form (11j2b).
 * 11n2, item 4: a lot is named only where the papers name it, a certificate number; a SAFE or note by its holder.
 * A round as recorded and a later closing have words of their own since 12d4 (`recordedLines`).
 */
function movementLines(t: LedgerTable, holder: Name, security: Name, papersLots: ReadonlySet<string>): string[] {
  const signed = (n: Decimal, text: (abs: Decimal) => string) => `${n.isNegative() ? "less" : "plus"} ${text(n.abs())}`;
  const lines = t.movements.map((m) => {
    if (m.kind === "lot") return `${holder(m.holder)}${papersLots.has(m.lot) ? `, lot ${m.lot}` : ""}: ${signed(m.shares, count)} ${security(m.security)}, ${count(m.after)} after.`;
    if (m.kind === "safe") return `${possessive(holder(m.holder))} SAFE: ${signed(m.amount, dollars)}, ${dollars(m.after)} after.`;
    return `${possessive(holder(m.holder))} note: ${signed(m.principal, dollars)} of principal, ${dollars(m.after)} after.`;
  });
  if (!t.poolChange.isZero()) lines.push(`The unissued pool: ${signed(t.poolChange, count)} shares, ${count(t.capTable.unissuedPool)} after.`);
  return lines.length > 0 ? lines : ["Nothing held changed."];
}

/** The recorded round an event is, or is a later closing of (L12): its series, and the price its purchase agreement states. Null for any other. */
function recordedRoundOf(events: Json[], tables: TableAfter[], i: number): { series: string; price: Decimal } | null {
  const ev = events[i]!;
  const at = ev.type === "recorded_round" ? i : ev.type === "later_closing" ? events.findIndex((e) => e.type === "recorded_round" && e.id === ev.round) : -1;
  if (at < 0) return null;
  const series = String((events[at]!.series as Json).id);
  // The series' issue price in its round's own table (L13): a later split changes it from there on.
  const issued = tables[at]!.capTable.securities.find((s) => s.id === series);
  return issued?.kind === "preferred" ? { series, price: issued.originalIssuePrice } : null;
}

/**
 * What a round as recorded did (L13), or a later closing of one (L12), said as a round worked out from its terms says it
 * (12d4): what it raised and at what price, each purchase, each SAFE and note it converts and what into, the shares the
 * plan's new total adds to the pool, and each earlier series' conversion price it changes. All of it is what the event
 * records. A purchase whose amount an import worked out says so under it (12d1, P20). A lot's number shows only where
 * one investor buys more than once in the event, to tell the purchases apart, and only a number the papers gave.
 */
function recordedLines(ev: Json, t: LedgerTable, round: { series: string; price: Decimal }, previous: TableAfter | null, holder: Name, security: Name, workedOut: readonly string[]): Line[] {
  const purchases = ev.purchases as Json[];
  const lots = purchaseLots(ev);
  // To the cent, as money moves, so the total is what the purchases shown add up to: an import's worked-out amounts run on past it.
  const amounts = purchases.map((p) => halfUp(new D(String(p.amount)), 2));
  const raised = amounts.reduce((sum, a) => sum.plus(a), ZERO);
  const lines: Line[] = [purchases.length > 0 ? `${exitValueText(raised)} raised at ${price(round.price)} a share.` : `Priced at ${price(round.price)} a share, with no new money.`];
  // L22: a purchase opens its lot; a conversion closes its SAFE or note, then opens its lot.
  let bought = 0;
  let converting: "SAFE" | "note" | null = null;
  for (const m of t.movements) {
    if (m.kind !== "lot") {
      converting = m.kind === "safe" ? "SAFE" : "note";
      continue;
    }
    if (converting) {
      lines.push(`${possessive(holder(m.holder))} ${converting} converts into ${count(m.shares)} shares of ${security(m.security)}.`);
      converting = null;
      continue;
    }
    const i = bought++;
    const given = purchases[i]!.lot;
    const again = purchases.filter((p) => p.holder === purchases[i]!.holder).length > 1;
    const text = `${holder(m.holder)} invests ${exitValueText(amounts[i]!)} for ${count(m.shares)} shares of ${security(m.security)}${again && typeof given === "string" && given.trim() ? `, lot ${given.trim()}` : ""}.`;
    lines.push(workedOut.includes(lots[i]!) ? { text, details: [WORKED_OUT_AMOUNT] } : text);
  }
  if (!t.poolChange.isZero()) lines.push(`The pool is topped up by ${count(t.poolChange)} shares, to ${count(t.capTable.unissuedPool)} unissued.`);
  for (const s of t.capTable.securities) {
    const was = previous?.capTable.securities.find((x) => x.id === s.id);
    if (s.kind !== "preferred" || was?.kind !== "preferred") continue;
    // L14: a price recorded within the rounding of the one before is no change, and reads the same.
    const [from, to] = [price(was.conversionPrice), price(s.conversionPrice)];
    if (from !== to) lines.push(`${possessive(s.name)} conversion price goes from ${from} to ${to}.`);
  }
  return lines;
}

/**
 * R30: a round's cumulative dividends accrue from its date, on its series and
 * on the series its SAFEs and notes convert into, each on its own issue price.
 */
function dividendLines(ev: Json, t: CapTableAfterEvent): string[] {
  const id = String((ev.series as Json).id);
  return t.capTable.securities.flatMap((s) => {
    if (s.kind !== "preferred" || !s.cumulativeDividend || !(s.id === id || s.id.startsWith(`${id}_`)) || s.cumulativeDividend.accrualStart !== ev.date) return [];
    const div = s.cumulativeDividend;
    const conversion = div.onConversion === "paid" ? "if it converts, they're still paid" : "if it converts, it gives them up";
    return [
      `${s.name} accrues cumulative dividends of ${pct(div.rate)} a year on its ${price(s.originalIssuePrice)} issue price, ${div.method === "compounding" ? "compounding once a year" : "simple"}, ` +
        `from ${dateText(div.accrualStart)}; ${conversion}.`,
    ];
  });
}

function roundLines(
  ev: Json, d: RoundDetails, t: CapTableAfterEvent, before: CapTableAfterEvent | null, holder: Name, security: Name, starting: Starting | null,
): Line[] {
  const seriesName = security((ev.series as Json).id);
  const investments = (ev.investments as Json[]).map((inv) => ({ holder: String(inv.holder), amount: new D(String(inv.amount)) }));
  const byHolder = new Map<string, Decimal>();
  for (const inv of investments) byHolder.set(inv.holder, (byHolder.get(inv.holder) ?? ZERO).plus(inv.amount));
  const raised = investments.reduce((sum, inv) => sum.plus(inv.amount), ZERO);
  const lines: Line[] = [
    // R32: a round given its price per share says the pre-money the price implies; one given its pre-money, its price.
    ev.price_per_share != null
      ? `${dollars(raised)} at ${price(d.price)} a share. The price implies a ${dollars(d.preMoney)} pre-money valuation, ${dollars(d.postMoneyValuation)} post-money, on the fully diluted shares the round is priced on.`
      : `${dollars(raised)} at a ${dollars(d.preMoney)} pre-money valuation, ${dollars(d.postMoneyValuation)} post-money: ${price(d.price)} a share.`,
    ...d.newShares.map((n) => `${holder(n.holder)} invests ${dollars(byHolder.get(n.holder) ?? ZERO)} for ${count(n.shares)} shares of ${seriesName}.`),
  ];
  const target = ev.pool_target_unissued_percent_post == null ? ZERO : new D(String(ev.pool_target_unissued_percent_post)).div(100);
  if (d.poolTopUp.gt(0)) {
    lines.push(`The pool is topped up by ${count(d.poolTopUp)} shares, to ${pct(target)} of the company after the round. The top-up comes before the new money, so it dilutes only the holders before the round. Investors call this the option pool shuffle.`);
  }
  else if (target.gt(0)) lines.push(`The pool already meets its ${pct(target)} target, so it isn't topped up.`);

  // Each SAFE and note it converts: its shares, at which price, into which series, and under it, closed until opened,
  // what its terms give at the round's price (11c2; R33): its two prices and which applies, a note's interest, its share
  // after the round, its series' preference, and where its cap takes over.
  const rows = before ? conversionRows(before.capTable, target, d, t.capTable) : [];
  const explained = (id: string, text: string): Line => {
    const r = rows.find((x) => x.id === id);
    return r ? { text, details: conversionLines(r, d.price, t.date, security(r.series)), fold: "How it converts" } : text;
  };
  for (const c of d.safeConversions) {
    lines.push(explained(c.safe, `${possessive(holder(c.holder))} SAFE converts at its ${c.method} price, ${price(c.conversionPrice)} a share, into ${count(c.shares)} shares of ${security(c.series)}.`));
  }
  for (const c of d.noteConversions) {
    lines.push(
      explained(
        c.note,
        `${possessive(holder(c.holder))} note converts ${dollarsAndCents(c.amountConverting)} (${dollarsAndCents(c.principal)} and ${dollarsAndCents(c.interest)} interest) ` +
          `at its ${c.method} price, ${price(c.conversionPrice)} a share, into ${count(c.shares)} shares of ${security(c.series)}.`,
      ),
    );
  }
  for (const p of d.proRata) {
    // R6: the base leaves out the unissued pool unless the round says otherwise.
    const pool = ev.pro_rata_base_includes_unissued_pool === true ? "counting" : "not counting";
    lines.push(
      `${holder(p.holder)} may buy up to ${dollarsAndCents(p.entitlement)} as pro-rata: their ${percent(p.preRoundShare)} of the company before the round ` +
        `(${pool} the unissued pool), times the ${dollarsAndCents(raised)} raised. They take ${dollarsAndCents(p.amountInvested)} of it.`,
    );
  }
  if (d.payToPlay) {
    const pp = d.payToPlay;
    lines.push(`Pay-to-play: ${dollars(pp.offeredAmount)} is offered to the holders of ${list(pp.series.map(security))}, each in proportion to what they hold.`);
    for (const h of pp.holders) {
      // To the cent: a holder a cent short of their requirement converts (R20).
      const required = `${dollarsAndCents(h.invested)} of their ${dollarsAndCents(h.required)}`;
      if (h.participates) {
        lines.push(`${holder(h.holder)} buys ${required} and keeps their preferred.`);
        continue;
      }
      const outcome = h.series.map((b) => {
        const kept = b.kept.isZero() ? "" : `, keeping ${count(b.kept)}`;
        return `${count(b.converted)} ${security(b.series)} into ${count(b.commonReceived)} common${kept}`;
      });
      lines.push(`${holder(h.holder)} buys ${required}, so they convert ${list(outcome)}.`);
    }
  }
  for (const a of d.antiDilution) {
    const text =
      `${possessive(security(a.series))} anti-dilution (${RULES[a.rule]}) lowers its conversion price from ${price(a.cp1)} to ${price(a.cp2)}, ` +
      `so each share converts into ${halfUp(a.newConversionRatio, 6).toFixed(6)} common. Its preference doesn't change.`;
    // With conversions, each piece's line goes under it, as its explanation; and for a starting series, how the
    // order its SAFEs and notes were issued in was read (R31).
    const details = [...pieceLines(a, ev, d, holder, security), ...orderLines(a, d, security, starting)];
    lines.push(details.length > 0 ? { text, details } : text);
  }
  return lines;
}

/**
 * R31: when a round adjusts a series from the starting cap table and a SAFE or note from that table converts in it,
 * whether each came before the series depends on the order the table gives. The round says how it was read: as given,
 * or, with none given, its SAFEs and notes after its series.
 */
function orderLines(a: AntiDilutionAdjustment, d: RoundDetails, security: Name, starting: Starting | null): string[] {
  if (!starting || !starting.series.has(a.series)) return [];
  const converting = [...d.safeConversions.map((c) => c.safe), ...d.noteConversions.map((c) => c.note)];
  if (!converting.some((id) => starting.convertibles.has(id))) return [];
  const series = security(a.series);
  return [
    starting.order
      ? `Whether each SAFE and note was issued before or after ${series} comes from the starting cap table.`
      : `The starting cap table doesn't give the order things were issued in, so its SAFEs and notes count as issued after ${series}: they usually bridge to the next round.`,
  ];
}

/**
 * What a round says about the cap table the company starts from (R31; 0.5.0 plan, 05b3; Jordan's wording):
 * - a starting series with no anti-dilution, which an imported series has (O11), in a round that would adjust it if it
 *   had broad-based anti-dilution (Jordan, 05b3b answers): priced below its conversion price, or converting a SAFE or
 *   note below it that counts against it under R25, issued after it and not exempt. Nothing adjusts it, so the round
 *   says so, and where to give it some;
 * - a conversion group the starting table gives: the round's new series, and those its SAFEs and notes convert into,
 *   aren't in it, and each decides on its own at a sale. Joining it is on the later list.
 */
function startingLines(ev: Json, d: RoundDetails, t: CapTableAfterEvent, before: CapTableAfterEvent | null, starting: Starting | null): string[] {
  if (!starting || !before) return [];
  const seriesId = String((ev.series as Json).id);
  const exempt = ev.anti_dilution_exempts_conversions === true;
  const pieces = [...d.safeConversions.map((c) => ({ kind: "safe", id: c.safe, price: c.conversionPrice })), ...d.noteConversions.map((c) => ({ kind: "note", id: c.note, price: c.conversionPrice }))];
  const fix = "If its charter gives it some, add it in the starting cap table.";
  const lines: string[] = [];
  for (const s of before.capTable.securities) {
    if (s.kind !== "preferred" || !starting.series.has(s.id) || s.antiDilution !== "none") continue;
    if (d.price.lt(s.conversionPrice)) {
      lines.push(`${s.name} has no anti-dilution, so this down round doesn't adjust it. ${fix}`);
      continue;
    }
    const counted = exempt ? [] : pieces.filter((p) => p.price.lt(s.conversionPrice) && issuedAfter(starting, p.id, s.id));
    if (counted.length === 0) continue;
    const safes = counted.filter((p) => p.kind === "safe").length;
    const notes = counted.length - safes;
    const what = [safes ? (safes === 1 ? "the SAFE" : "the SAFEs") : "", notes ? (notes === 1 ? "the note" : "the notes") : ""].filter(Boolean).join(" and ");
    lines.push(
      `${s.name} has no anti-dilution, so ${what} converting below its ${price(s.conversionPrice)} conversion price ${counted.length === 1 ? "doesn't" : "don't"} adjust it. ${fix}`,
    );
  }
  const name = (id: string) => before.capTable.securities.find((s) => s.id === id)?.name ?? id;
  // The round's own series first, then those its SAFEs and notes convert into.
  const made = t.capTable.securities
    .filter((s) => s.kind === "preferred" && !before.capTable.securities.some((b) => b.id === s.id))
    .sort((a, b) => Number(b.id === seriesId) - Number(a.id === seriesId))
    .map((s) => s.name);
  for (const g of before.capTable.conversionGroups) {
    if (made.length === 0) continue;
    const group = `the group of series that must convert together (${list(g.series.map(name))})`;
    lines.push(
      made.length === 1
        ? `${made[0]} isn't in ${group}, so at a sale it decides on its own whether to convert. If its charter puts it in that group, spillpoint can't model that yet.`
        : `${list(made)} aren't in ${group}, so at a sale each decides on its own whether to convert. If the charter puts them in that group, spillpoint can't model that yet.`,
    );
  }
  return lines;
}

/**
 * With SAFEs or notes converting, one plain line for each piece of the round
 * as this series' anti-dilution saw it (R25; Jordan's wording, 03h review):
 * the new money at the round's price, and each SAFE and note at the price it
 * converts at. A piece below the series' conversion price counts against it;
 * one at or above it doesn't; a conversion the round exempts, or one issued
 * before the series, counts in the starting share count instead (A).
 */
function pieceLines(a: AntiDilutionAdjustment, ev: Json, d: RoundDetails, holder: (id: unknown) => string, security: (id: unknown) => string): string[] {
  const series = security(a.series);
  const owner = (id: string) => {
    const safe = d.safeConversions.find((c) => c.safe === id);
    if (safe) return `${possessive(holder(safe.holder))} SAFE`;
    const note = d.noteConversions.find((c) => c.note === id);
    return note ? `${possessive(holder(note.holder))} note` : id;
  };
  return (a.pieces ?? []).map((p) => {
    if (p.inA) {
      const why = ev.anti_dilution_exempts_conversions === true ? "is exempt under this round's setting" : `was issued before ${series}`;
      return `${owner(p.id!)} ${why}, so it counts in the starting share count instead.`;
    }
    // To the cent, as a founder reads a price, unless that would show it equal to the conversion price it's compared with.
    const close = halfUp(p.price, 2).eq(halfUp(a.cp1, 2)) && !p.price.eq(a.cp1);
    const show = (x: Decimal) => `$${halfUp(x, close ? 6 : 2).toFixed(close ? 6 : 2)}`;
    const where = p.price.lt(a.cp1) ? "below" : p.price.eq(a.cp1) ? "at" : "above";
    const verdict = p.counted ? `so it counts against ${series}` : "so it doesn't count";
    return p.kind === "new_money"
      ? `New money at ${show(p.price)} a share: ${where} ${possessive(series)} ${show(a.cp1)}, ${verdict}.`
      : `${owner(p.id!)} converts at ${show(p.price)} a share: ${where} ${show(a.cp1)}, ${verdict}.`;
  });
}
