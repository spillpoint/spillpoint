// A company's ledger (2.0, 11h; docs/SPEC.md "The ledger", docs/ASSUMPTIONS.md L1–L22): its papers as dated events,
// and after each one the cap table, what the event moved, lot by lot, and what's worth checking.
//
// Today's events are built by the same handlers `buildCapTables` uses (rounds.ts), on the same Company, so every
// company built from rounds is a ledger whose tables are the ones it always had (L1). Beside the Company the ledger
// keeps what a payout never needs: each stock issuance, grant and warrant as a lot with its own id (L3), and the plan's
// reserve (L4), from which the table's unissued pool follows.
//
// A recorded round (L13) and a later closing (L12) are read as entered: the table is built from the price per share
// the purchase agreement states and the shares each purchase and conversion got. Working the round out at that price
// and comparing, its check (L14), is 11i's.

import type { Decimal } from "decimal.js";

import { D, ZERO, grouped, parseExact, strikeInName } from "./decimal.ts";
import { InputError, LedgerRefusal } from "./errors.ts";
import { dayNumber } from "./dates.ts";
import { array, notNegative, object, onlyKnownFields, positive, readNote, readSafe, readSecurity, text, wholeShares } from "./input.ts";
import type { CapTable, Holder, Note, PreferredSeries, Safe, Security } from "./model.ts";
import {
  COMMON_EVENT_FIELDS,
  Company,
  EVENT_FIELDS,
  createPoolEvent,
  ensureSecurity,
  issueEvent,
  issuePercentEvent,
  issueWarrantsEvent,
  optionSecurity,
  pricedRoundEvent,
  readSeniority,
  roundSeries,
  startEvent,
  warrantSecurityId,
} from "./rounds.ts";
import type { EventDetails, RoundDetails } from "./rounds.ts";
import { checkPurchase, checkRecordedRound, workedOutRound } from "./ledger-check.ts";
import type { LaterClosing, RecordedConversion, RecordedPurchase, RoundToWorkOut, WorkedOutRound } from "./ledger-check.ts";
import type { LedgerWarningCode } from "./stable-names.ts";
import { possessive } from "./words.ts";

type Json = Record<string, unknown>;

// ---------- what a ledger gives ----------

/** L22: a lot's change in one class: the signed change and the lot's shares in that class after it. */
export interface LotMovement {
  kind: "lot";
  lot: string;
  holder: string;
  security: string;
  shares: Decimal;
  after: Decimal;
}

/** L22: a SAFE's purchase amount, as it opens, moves or closes. A conversion closes it: the amount negative, after 0. */
export interface SafeMovement {
  kind: "safe";
  safe: string;
  holder: string;
  amount: Decimal;
  after: Decimal;
}

/** L22: a note's principal, as it opens, moves or closes. */
export interface NoteMovement {
  kind: "note";
  note: string;
  holder: string;
  principal: Decimal;
  after: Decimal;
}

export type LedgerMovement = LotMovement | SafeMovement | NoteMovement;

/**
 * L15: what's worth a look, in plain words: what was entered, what usually holds, and what to record if it happened.
 * Never legal advice, and never a refusal: a warning changes no cap table. Its `event` is the event's id, and its
 * `subject` what it's about: a lot, a series, a class, a SAFE, a note or the event itself.
 */
export interface LedgerWarning {
  code: LedgerWarningCode;
  event: string;
  subject: string;
  text: string;
  /** L14: a `recorded_differs` the stated price's own rounding explains. Left out otherwise. */
  withinRounding?: true;
}

/** What each event worked out: today's events' details as `buildCapTables` gives them, and the ledger's own by kind. */
export type LedgerDetails =
  | EventDetails
  | {
      kind:
        | "plan_increase"
        | "exercise"
        | "cancel"
        | "reprice"
        | "repurchase"
        | "transfer"
        | "split"
        | "end_convertible"
        | "amend_safe"
        | "recorded_round"
        | "later_closing";
    };

/** The ledger after one event (C21): its cap table (L21), what it worked out, what it moved (L22), the pool's change, and its warnings (L15). */
export interface LedgerTable {
  event: string;
  date: string | null;
  capTable: CapTable;
  details: LedgerDetails;
  movements: LedgerMovement[];
  poolChange: Decimal;
  warnings: LedgerWarning[];
  /**
   * O14 (11j1): the order the table's preferred series, SAFEs and notes were issued in, earliest first, as `readOcf`
   * gives it: what a starting table takes (R31) for R25's "issued before".
   */
  issueOrder: string[];
}

/** L2: the cap table as of a date, grants past their expiry out (L18), with the warnings that depend on the date. */
export interface LedgerAsOf {
  asOf: string;
  /** The last event the table runs to, or null when no event is dated on or before the date. */
  event: string | null;
  capTable: CapTable;
  warnings: LedgerWarning[];
  /** O14 (11j1): the table's preferred series, SAFEs and notes in the order they were issued, earliest first. */
  issueOrder: string[];
  /**
   * L16 (11l1): the authorized shares recorded for each class of stock in the table, common and each series, in the
   * table's order, as of the date: from the company record, or from a series' own. A class with none recorded isn't
   * listed. Information only, as L16's are: no payout reads them.
   */
  authorized: { security: string; shares: Decimal }[];
}

// ---------- reading ----------

const LEDGER_FIELDS = ["case", "description", "company", "holders", "plan", "events"] as const;
const COMPANY_FIELDS = ["legal_name", "state", "incorporated", "par_value", "authorized"] as const;
const RECORDED_ROUND_FIELDS = [
  "series", "price_per_share", "purchases", "conversions", "seniority", "plan_shares_reserved", "conversion_prices",
  // L13 (11f): for the check, which is 11i's; read here, so a recorded round with them is read as entered.
  "pre_money", "pool_target_unissued_percent_post", "anti_dilution_shares_in_post", "anti_dilution_include_unissued_pool_in_a",
  "anti_dilution_exempts_conversions", "anti_dilution_cp2_rounding",
  "pay_to_play",
] as const;
/** L1: the fields of every event a ledger reads, today's (C14, C15, C17) and its own (L4–L13). */
const FIELDS: Record<string, readonly string[]> = {
  ...EVENT_FIELDS,
  plan_increase: ["shares_reserved"],
  exercise: ["lot", "shares", "new_lot", "price_paid"],
  cancel: ["lot", "shares", "reason"],
  reprice: ["lot", "strike"],
  repurchase: ["lot", "shares", "price_paid"],
  transfer: ["lot", "shares", "to", "new_lot", "safe", "note"],
  split: ["security", "ratio"],
  end_convertible: ["safe", "note", "reason"],
  amend_safe: ["safe", "post_money_cap", "pre_money_cap", "discount"],
  recorded_round: RECORDED_ROUND_FIELDS,
  later_closing: ["round", "purchases"],
};

interface Plan {
  id: string;
  name: string;
  returnsToPool: boolean;
}

/** A ledger as read (L1). Exported for the OCF export (11m), not from the public API. */
export interface Ledger {
  holders: (Holder & { kind: "person" | "organization" | null })[];
  /** Whether the ledger has a company record (L1), which `no_authorized` needs (L16). */
  hasCompany: boolean;
  incorporated: string | null;
  /** L16: authorized shares by class id, `common` for the company's common stock. */
  authorized: Map<string, Decimal>;
  plan: Plan | null;
  events: Json[];
}

function bool(value: unknown, fallback: boolean, path: string): boolean {
  if (value == null) return fallback;
  if (typeof value !== "boolean") throw new InputError(path, "expected true or false");
  return value;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], path: string): T {
  if (!allowed.includes(value as T)) throw new InputError(path, `must be one of ${allowed.join(", ")}`);
  return value as T;
}

export function readLedger(value: unknown, path: string): Ledger {
  const ledger = object(value, path);
  onlyKnownFields(ledger, LEDGER_FIELDS, path);
  const holders = array(ledger.holders, `${path}.holders`).map((v, i) => {
    const at = `${path}.holders[${i}]`;
    const h = object(v, at);
    onlyKnownFields(h, ["id", "name", "kind"], at);
    // L20: a person or an organization, which the OCF export needs (OCF's individual and institution).
    const kind = h.kind == null ? null : oneOf(h.kind, ["person", "organization"] as const, `${at}.kind`);
    return { id: text(h.id, `${at}.id`), name: text(h.name, `${at}.name`), kind };
  });
  holders.forEach((h, i) => {
    if (holders.findIndex((x) => x.id === h.id) !== i) throw new InputError(`${path}.holders[${i}].id`, `holder ${h.id} is listed twice`);
  });

  // L1, L16: the company, from its certificate of incorporation. The checks read it; no payout does.
  let incorporated: string | null = null;
  const authorized = new Map<string, Decimal>();
  if (ledger.company != null) {
    const at = `${path}.company`;
    const c = object(ledger.company, at);
    onlyKnownFields(c, COMPANY_FIELDS, at);
    for (const f of ["legal_name", "state"] as const) if (c[f] != null) text(c[f], `${at}.${f}`);
    if (c.par_value != null) notNegative(c.par_value, `${at}.par_value`);
    if (c.incorporated != null) {
      dayNumber(c.incorporated, `${at}.incorporated`);
      incorporated = c.incorporated as string;
    }
    if (c.authorized != null) {
      array(c.authorized, `${at}.authorized`).forEach((v, i) => {
        const a = object(v, `${at}.authorized[${i}]`);
        onlyKnownFields(a, ["class", "shares"], `${at}.authorized[${i}]`);
        authorized.set(text(a.class, `${at}.authorized[${i}].class`), wholeShares(a.shares, `${at}.authorized[${i}].shares`));
      });
    }
  }

  // L4: one plan, and whether what's cancelled or repurchased goes back to it, asked, never preset.
  let plan: Plan | null = null;
  if (ledger.plan != null) {
    const at = `${path}.plan`;
    const p = object(ledger.plan, at);
    onlyKnownFields(p, ["id", "name", "returns_to_pool"], at);
    if (typeof p.returns_to_pool !== "boolean") {
      throw new InputError(`${at}.returns_to_pool`, "say whether cancelled grants and repurchased plan stock go back to the pool, from the plan document (L4)");
    }
    plan = { id: text(p.id, `${at}.id`), name: text(p.name, `${at}.name`), returnsToPool: p.returns_to_pool };
  }
  const events = array(ledger.events, `${path}.events`).map((v, i) => object(v, `${path}.events[${i}]`));
  return { holders, hasCompany: ledger.company != null, incorporated, authorized, plan, events };
}

// ---------- words ----------

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Jun 30, 2025". */
function dateWords(date: string): string {
  const [y, m, d] = date.split("-") as [string, string, string];
  return `${MONTHS[Number(m) - 1]} ${Number(d)}, ${y}`;
}
/** A price per share, to the cent at least and every place it has: "$1.20", "$0.96", "$1.082112". */
const perShare = (p: Decimal) => `$${strikeInName(p)}`;
/** An amount: whole dollars as "$8,000,000", anything else to the cent. */
function dollars(x: Decimal): string {
  if (x.isInteger()) return `$${grouped(x)}`;
  const [whole, cents] = x.toFixed(2).split(".") as [string, string];
  return `$${grouped(new D(whole))}.${cents}`;
}
const percent = (f: Decimal) => `${f.times(100).toFixed()}%`;
/** A count that can have part of a share, as common counting preferred as converted can: whole, or to two places. */
function shareCount(x: Decimal): string {
  if (x.isInteger()) return grouped(x);
  const [whole, frac] = x.toDecimalPlaces(2, D.ROUND_HALF_UP).toFixed(2).split(".") as [string, string];
  return `${grouped(new D(whole))}.${frac}`;
}
/** "a, b and c". */
function listWords(items: string[]): string {
  return items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

// ---------- the ledger's own state ----------

/** L3: a stock issuance, a grant or a warrant, which later events name. The cap table holds the sum of a holder's lots in each class. */
export interface Lot {
  id: string;
  holder: string;
  security: string;
  shares: Decimal;
  kind: "stock" | "grant" | "warrant";
  /** L4: stock delivered from the plan: by an exercise, issued `under_plan`, or transferred from a lot that was. */
  planStock: boolean;
  /** The event the lot was made in. */
  event: string;
  /** L18: a grant's expiry, YYYY-MM-DD. */
  expires: string | null;
}

/** How a SAFE or note stopped being outstanding, for a later event that names it (L1). */
interface Ended {
  how: "converted" | "repaid" | "cancelled";
  event: string;
}

/** A split's ratio as an exact fraction, so a share left over shows as "2/3" (L10). */
export function ratioFraction(value: unknown, path: string): { num: bigint; den: bigint; text: string } {
  const written = typeof value === "number" ? String(value) : text(value, path);
  const m = /^(\d+)\/(\d+)$/.exec(written);
  let num: bigint;
  let den: bigint;
  if (m) {
    num = BigInt(m[1]!);
    den = BigInt(m[2]!);
  } else {
    const [n, d] = parseExact(written, path).toFraction() as [Decimal, Decimal];
    num = BigInt(n.toFixed(0));
    den = BigInt(d.toFixed(0));
  }
  if (num <= 0n || den <= 0n) throw new InputError(path, "a split's ratio must be more than zero");
  return { num, den, text: written };
}

function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

/** Builds a ledger event by event. Exported for the OCF export (11m), which reads its lots and pool as it goes; not from the public API. */
export class Builder {
  readonly company: Company;
  readonly lots = new Map<string, Lot>();
  /** L4: shares reserved for the pool, less what's drawn on it. Below 0 is a shortfall: grants beyond the pool. The table shows max(0, this). */
  private balance = ZERO;
  /** L4: the plan's shares reserved, or with no plan, what create_pool and round top-ups have set aside (R2, R16). */
  private reserved = ZERO;
  /** L4: the event that first set the pool, by plan_increase (or a recorded round's plan_shares_reserved) or by create_pool. */
  private poolSetBy: { by: "plan" | "create_pool"; event: string } | null = null;
  private readonly endedSafes = new Map<string, Ended>();
  private readonly endedNotes = new Map<string, Ended>();
  /** The event each SAFE and note was issued in, for its warnings (L15). */
  private readonly convertibleEvent = new Map<string, string>();
  private readonly mfn = new Set<string>();
  /** L17: each note's maturity. */
  private readonly maturity = new Map<string, string>();
  /** L12: each recorded round, by its event: its series and its stated price. */
  private readonly recorded = new Map<string, { series: string; price: Decimal; written: string }>();
  /** L14: the check's warnings that sit on a later closing, the round's own comparisons on its last (11g). */
  private readonly pending = new Map<string, LedgerWarning[]>();
  /** L12: each recorded round's later closings, by the round's id, read ahead so the round is checked on its whole size. */
  private readonly closings = new Map<string, { index: number; ev: Json }[]>();
  /** L16: the classes seen, for `no_authorized`, and those over their authorized now, for `over_authorized`. */
  private readonly seenClasses = new Set<string>();
  private readonly overNow = new Set<string>();
  private readonly seenEvents = new Set<string>();
  private lastDated: { date: string; id: string } | null = null;
  /**
   * O14: when each series, SAFE and note was first issued: the event, its date (an undated event's, the last date above
   * it), and a starting table's own rank (R31), which its `issue_order` gives.
   */
  private readonly issued = new Map<string, { index: number; date: string; start: number | null }>();
  /** L3: how many lines with no lot id each holder has had in the current event, for the default ids' :2, :3. */
  private lines = new Map<string, number>();

  private readonly ledger: Ledger;
  private readonly path: string;

  constructor(ledger: Ledger, path: string) {
    this.ledger = ledger;
    this.path = path;
    ledger.events.forEach((ev, index) => {
      if (ev.type === "later_closing" && typeof ev.round === "string") this.closings.set(ev.round, [...(this.closings.get(ev.round) ?? []), { index, ev }]);
    });
    this.company = new Company(ledger.holders.map((h) => ({ id: h.id, name: h.name })));
  }

  /**
   * For the OCF export (11m): the plan's shares reserved (L4), or with no plan what create_pool and round top-ups set
   * aside; what's left of them, below 0 when grants run past them; and what set the pool first.
   */
  poolState(): { reserved: Decimal; balance: Decimal; setBy: "plan" | "create_pool" | null } {
    return { reserved: this.reserved, balance: this.balance, setBy: this.poolSetBy?.by ?? null };
  }

  // ---------- each event ----------

  apply(ev: Json, i: number): LedgerTable {
    const at = `${this.path}.events[${i}]`;
    const id = text(ev.id, `${at}.id`);
    if (this.seenEvents.has(id)) throw new InputError(`${at}.id`, `event ${id} is listed twice`);
    this.seenEvents.add(id);
    const type = text(ev.type, `${at}.type`);
    const fields = FIELDS[type];
    if (!fields) throw new InputError(`${at}.type`, `unknown event type ${JSON.stringify(type)}; a ledger reads ${Object.keys(FIELDS).join(", ")}`);
    onlyKnownFields(ev, [...COMMON_EVENT_FIELDS, ...fields], at);
    if (type === "start" && i !== 0) throw new InputError(`${at}.type`, "a starting cap table must be the first event");

    const warnings: LedgerWarning[] = [];
    const movements: LedgerMovement[] = [];
    const ctx: Ctx = { id, at, index: i, warnings, movements };
    const date = this.readDate(ev, ctx);
    this.lines = new Map();

    const poolBefore = this.company.unissuedPool;
    const details = this.handle(type, ev, ctx);
    for (const sid of [...this.company.securities.map((s) => s.id), ...this.company.safes.map((f) => f.id), ...this.company.notes.map((n) => n.id)]) {
      if (!this.company.order.has(sid)) this.company.order.set(sid, i);
      if (!this.issued.has(sid)) this.issued.set(sid, { index: i, date: this.lastDated?.date ?? "", start: type === "start" ? this.company.order.get(sid)! : null });
    }
    this.syncPool();
    this.checkLots(at);
    this.checkAuthorized(ctx);
    return {
      event: id,
      date,
      capTable: this.snapshot(),
      details,
      movements,
      poolChange: this.company.unissuedPool.minus(poolBefore),
      warnings,
      issueOrder: this.issueOrder(),
    };
  }

  /** L2: dated, in date order, none before the company's incorporation (L1); an undated event stays where it sits, with `undated_event`. */
  private readDate(ev: Json, ctx: Ctx): string | null {
    if (ev.date == null) {
      this.warn(ctx, "undated_event", ctx.id, "This event has no date, so the cap table as of a date can't place it. Its papers usually give one. If they do, record it.");
      return null;
    }
    dayNumber(ev.date, `${ctx.at}.date`);
    const date = ev.date as string;
    const inc = this.ledger.incorporated;
    if (inc != null && date < inc) this.refuse(ctx, "date", `${date} is before the company's incorporation on ${inc} (L1)`);
    if (this.lastDated && date < this.lastDated.date) {
      this.refuse(ctx, "date", `${date} is before ${this.lastDated.date}, the date of ${this.lastDated.id} above it: a ledger's events are in date order (L2)`);
    }
    this.lastDated = { date, id: ctx.id };
    return date;
  }

  private handle(type: string, ev: Json, ctx: Ctx): LedgerDetails {
    switch (type) {
      case "start":
        return this.start(ev, ctx);
      case "issue":
        return this.issue(ev, ctx);
      case "issue_percent":
        return this.issuePercent(ev, ctx);
      case "create_pool":
        return this.createPool(ev, ctx);
      case "grant_options":
        return this.grantOptions(ev, ctx);
      case "issue_warrants":
        return this.issueWarrants(ev, ctx);
      case "safes":
        return this.safes(ev, ctx);
      case "notes":
        return this.notes(ev, ctx);
      case "priced_round":
        return this.pricedRound(ev, ctx);
      case "plan_increase":
        this.planIncrease(ev.shares_reserved, "shares_reserved", ctx, "plan_increase");
        return { kind: "plan_increase" };
      case "exercise":
        return this.exercise(ev, ctx);
      case "cancel":
        return this.cancel(ev, ctx);
      case "reprice":
        return this.reprice(ev, ctx);
      case "repurchase":
        return this.repurchase(ev, ctx);
      case "transfer":
        return this.transfer(ev, ctx);
      case "split":
        return this.split(ev, ctx);
      case "end_convertible":
        return this.endConvertible(ev, ctx);
      case "amend_safe":
        return this.amendSafe(ev, ctx);
      case "recorded_round":
        return this.recordedRound(ev, ctx);
      case "later_closing":
        return this.laterClosing(ev, ctx);
    }
    throw new InputError(`${ctx.at}.type`, `unknown event type ${type}`);
  }

  /** R31, C17: a starting table, each position a lot of its own (L3), `<event>:<holder>:<class>`. */
  private start(ev: Json, ctx: Ctx): LedgerDetails {
    const details = startEvent(this.company, ev, ctx.at);
    for (const p of this.company.positions) {
      const s = this.company.security(p.security)!;
      const kind = s.kind === "option" ? "grant" : s.kind === "warrant" ? "warrant" : "stock";
      this.openLot(ctx, `${ctx.id}:${p.holder}:${p.security}`, p.holder, p.security, p.shares, kind, false, null, false);
    }
    for (const f of this.company.safes) this.openSafe(ctx, f);
    for (const n of this.company.notes) this.openNote(ctx, n);
    // The table's pool is what's left; its options count as drawn on it.
    const options = this.company.securities.filter((s) => s.kind === "option").reduce((sum, s) => sum.plus(this.company.sharesOf(s.id)), ZERO);
    this.balance = this.company.unissuedPool;
    this.reserved = this.company.unissuedPool.plus(options);
    return details;
  }

  /** Stock issued, each line a lot (L3); `under_plan` stock is delivered from the plan (L4). */
  private issue(ev: Json, ctx: Ctx): LedgerDetails {
    const lines = array(ev.issues, `${ctx.at}.issues`).map((v, k) => {
      const at = `${ctx.at}.issues[${k}]`;
      const p = object(v, at);
      onlyKnownFields(p, ["lot", "holder", "shares", "under_plan", "price_paid"], at);
      this.holder(p.holder, `issues[${k}].holder`, ctx);
      if (p.price_paid != null) notNegative(p.price_paid, `${at}.price_paid`);
      return { p, k, shares: wholeShares(p.shares, `${at}.shares`), underPlan: bool(p.under_plan, false, `${at}.under_plan`) };
    });
    const security = this.withoutAuthorized(ev.security, `${ctx.at}.security`);
    const details = issueEvent(this.company, { ...ev, security, issues: lines.map(({ p }) => ({ holder: p.holder, shares: p.shares })) }, ctx.at);
    const sid = text((security as Json).id, `${ctx.at}.security.id`);
    for (const { p, k, shares, underPlan } of lines) {
      const holder = p.holder as string;
      const lot = this.lotId(p.lot, ctx, holder, `issues[${k}].lot`);
      if (underPlan) this.draw(ctx, lot, holder, shares, "issue");
      this.openLot(ctx, lot, holder, sid, shares, "stock", underPlan, null, false);
    }
    return details;
  }

  /** R1: a lot named by its event and holder (L3). */
  private issuePercent(ev: Json, ctx: Ctx): LedgerDetails {
    this.holder(ev.holder, "holder", ctx);
    const security = this.withoutAuthorized(ev.security, `${ctx.at}.security`);
    const details = issuePercentEvent(this.company, { ...ev, security }, ctx.at);
    if (details.kind !== "issue_percent") throw new Error("issue_percent gave other details");
    const holder = ev.holder as string;
    this.openLot(ctx, this.lotId(undefined, ctx, holder, "holder"), holder, text((security as Json).id, `${ctx.at}.security.id`), details.sharesIssued, "stock", false, null, false);
    return details;
  }

  /** R2, without a plan: the pool as it's always been set. Beside a plan's reserve, which sets the pool would be a guess (L4). */
  private createPool(ev: Json, ctx: Ctx): LedgerDetails {
    if (this.poolSetBy?.by === "plan") {
      this.refuse(ctx, null, `the plan's shares are reserved by ${this.poolSetBy.event}: with create_pool as well, which sets the pool would be a guess (L4)`);
    }
    this.poolSetBy ??= { by: "create_pool", event: ctx.id };
    const details = createPoolEvent(this.company, ev, ctx.at);
    if (details.kind !== "create_pool") throw new Error("create_pool gave other details");
    this.balance = this.balance.plus(details.poolCreated);
    this.reserved = this.reserved.plus(details.poolCreated);
    return details;
  }

  /**
   * R14, L4: grants drawn on the pool, one option class per strike. A grant beyond what's left is recorded, with
   * `over_pool`, where `buildCapTables` refuses it: the table shows the pool at 0, and a later increase covers the
   * shortfall first.
   */
  private grantOptions(ev: Json, ctx: Ctx): LedgerDetails {
    array(ev.grants, `${ctx.at}.grants`).forEach((v, k) => {
      const at = `${ctx.at}.grants[${k}]`;
      const g = object(v, at);
      onlyKnownFields(g, ["lot", "holder", "shares", "strike", "expires", "kind"], at);
      const holder = this.holder(g.holder, `grants[${k}].holder`, ctx);
      const strike = notNegative(g.strike, `${at}.strike`);
      const shares = wholeShares(g.shares, `${at}.shares`);
      // L18: the expiry, and ISO or NSO, as information.
      let expires: string | null = null;
      if (g.expires != null) {
        dayNumber(g.expires, `${at}.expires`);
        expires = g.expires as string;
      }
      if (g.kind != null) oneOf(g.kind, ["iso", "nso"] as const, `${at}.kind`);
      const s = ensureSecurity(this.company, optionSecurity(strike), at);
      const lot = this.lotId(g.lot, ctx, holder, `grants[${k}].lot`);
      this.draw(ctx, lot, holder, shares, "grant");
      this.openLot(ctx, lot, holder, s.id, shares, "grant", false, expires);
    });
    return { kind: "grant_options" };
  }

  /** R29, C15: warrants, each a lot (L3). They don't draw on the plan. */
  private issueWarrants(ev: Json, ctx: Ctx): LedgerDetails {
    const lines = array(ev.warrants, `${ctx.at}.warrants`).map((v, k) => {
      const at = `${ctx.at}.warrants[${k}]`;
      const w = object(v, at);
      onlyKnownFields(w, ["lot", "holder", "shares", "strike", "underlying"], at);
      this.holder(w.holder, `warrants[${k}].holder`, ctx);
      const { lot: _, ...rest } = w;
      return { w, k, rest };
    });
    const details = issueWarrantsEvent(this.company, { ...ev, warrants: lines.map((l) => l.rest) }, ctx.at);
    for (const { w, k } of lines) {
      const at = `${ctx.at}.warrants[${k}]`;
      const holder = w.holder as string;
      const sid = warrantSecurityId(text(w.underlying, `${at}.underlying`), notNegative(w.strike, `${at}.strike`));
      this.openLot(ctx, this.lotId(w.lot, ctx, holder, `warrants[${k}].lot`), holder, sid, wholeShares(w.shares, `${at}.shares`), "warrant", false, null, false);
    }
    return details;
  }

  /** R4, R24, C8: SAFEs as issued, each named by its own id (L3), an MFN one marked (L11). */
  private safes(ev: Json, ctx: Ctx): LedgerDetails {
    const before = [...this.company.safes];
    array(ev.safes, `${ctx.at}.safes`).forEach((v, k) => {
      const at = `${ctx.at}.safes[${k}]`;
      const raw = object(v, at);
      const { mfn, ...rest } = raw;
      const safe = readSafe(rest, at);
      this.holder(safe.holder, `safes[${k}].holder`, ctx);
      this.newConvertibleId(safe.id, "SAFE", `safes[${k}].id`, ctx);
      const isMfn = bool(mfn, false, `${at}.mfn`);
      if (isMfn) this.mfn.add(safe.id);
      this.company.safes.push(safe);
      this.openSafe(ctx, safe);
      // L15: a SAFE with neither a cap nor a discount converts at a round's own price. One marked MFN is how such a SAFE usually works.
      if (!isMfn && safe.postMoneyCap === null && safe.preMoneyCap === null && safe.discount.isZero()) {
        this.warn(
          ctx, "safe_without_cap_or_discount", safe.id,
          `${possessive(this.name(safe.holder))} SAFE has no cap and no discount, so it converts at a round's own price. ` +
            "A SAFE usually has one or both, or a most-favored-nation clause. If it's an MFN SAFE, mark it.",
        );
      }
      for (const m of before) if (this.mfn.has(m.id)) this.mfnLaterTerms(ctx, m, safe);
    });
    return { kind: "safes" };
  }

  /**
   * L15: an MFN SAFE outstanding when a later SAFE comes with a higher discount, a lower post-money cap, or a cap where
   * the MFN one has none. The MFN clause isn't modeled (12h): the ledger records what the holder took (L11).
   */
  private mfnLaterTerms(ctx: Ctx, m: Safe, later: Safe): void {
    const better: string[] = [];
    if (m.postMoneyCap && later.postMoneyCap && later.postMoneyCap.lt(m.postMoneyCap)) {
      better.push(`a lower post-money cap, ${dollars(later.postMoneyCap)} against its ${dollars(m.postMoneyCap)}`);
    }
    const laterCap = later.postMoneyCap ?? later.preMoneyCap;
    if (!m.postMoneyCap && !m.preMoneyCap && laterCap) {
      better.push(`a ${later.postMoneyCap ? "post" : "pre"}-money cap, ${dollars(laterCap)}, where it has none`);
    }
    if (later.discount.gt(m.discount)) better.push(`a higher discount, ${percent(later.discount)} against its ${percent(m.discount)}`);
    if (better.length === 0) return;
    const holder = this.name(m.holder);
    this.warn(
      ctx, "mfn_later_terms", m.id,
      `${possessive(holder)} SAFE is marked MFN, and ${possessive(this.name(later.holder))} later SAFE has ${listWords(better)}. ` +
        `Under an MFN clause, the holder usually may take a later SAFE's better terms. If ${holder} did, record the amendment.`,
    );
  }

  /** R23, C9, C14: notes as issued, each named by its id; a maturity is information (L17). */
  private notes(ev: Json, ctx: Ctx): LedgerDetails {
    array(ev.notes, `${ctx.at}.notes`).forEach((v, k) => {
      const at = `${ctx.at}.notes[${k}]`;
      const raw = object(v, at);
      const { maturity, ...rest } = raw;
      const note = readNote(rest, at);
      this.holder(note.holder, `notes[${k}].holder`, ctx);
      this.newConvertibleId(note.id, "note", `notes[${k}].id`, ctx);
      if (maturity != null) {
        dayNumber(maturity, `${at}.maturity`);
        this.maturity.set(note.id, maturity as string);
      }
      this.company.notes.push(note);
      this.openNote(ctx, note);
    });
    return { kind: "notes" };
  }

  /**
   * R3–R28, R32: a round worked out from its terms, as `buildCapTables` works it out, with `worked_out_round` (L13).
   * Its lots are named by event (L3): each investor's new shares `<event>:<holder>`, a conversion `<event>:<SAFE or
   * note id>`, and under pay-to-play the common a holder gets is its next line, `:2` beside new shares. Pay-to-play's
   * conversion takes a holder's lots of the series earliest first (L23). With a pool target, the plan's reserve rises
   * to what the round sets, covering any shortfall (L23).
   */
  private pricedRound(ev: Json, ctx: Ctx): LedgerDetails {
    array(ev.investments, `${ctx.at}.investments`).forEach((v, k) => this.holder(object(v, `${ctx.at}.investments[${k}]`).holder, `investments[${k}].holder`, ctx));
    const series = this.withoutAuthorized(ev.series, `${ctx.at}.series`);
    const safesBefore = new Map(this.company.safes.map((f) => [f.id, f]));
    const notesBefore = new Map(this.company.notes.map((n) => [n.id, n]));
    const poolBefore = this.company.unissuedPool;
    const details = pricedRoundEvent(this.company, { ...ev, series }, ctx.at);
    if (details.kind !== "priced_round") throw new Error("priced_round gave other details");
    const seriesId = text((series as Json).id, `${ctx.at}.series.id`);

    // Pay-to-play (R17–R22): each converting holder's preferred of a listed series, its lots earliest first.
    const commonReceived = new Map<string, Decimal>();
    for (const h of details.payToPlay?.holders ?? []) {
      for (const b of h.series) {
        if (b.converted.isZero()) continue;
        let left = b.converted;
        for (const lot of this.lots.values()) {
          if (left.isZero()) break;
          if (lot.holder !== h.holder || lot.security !== b.series || lot.shares.isZero()) continue;
          const take = lot.shares.lt(left) ? lot.shares : left;
          this.changeLot(ctx, lot, take.neg(), false);
          left = left.minus(take);
        }
        commonReceived.set(h.holder, (commonReceived.get(h.holder) ?? ZERO).plus(b.commonReceived));
      }
    }
    for (const n of details.newShares) this.openLot(ctx, this.lotId(undefined, ctx, n.holder, "investments"), n.holder, seriesId, n.shares, "stock", false, null, false);
    if (commonReceived.size > 0) {
      const common = this.company.securities.find((s) => s.kind === "common")!;
      for (const [holder, shares] of commonReceived) this.openLot(ctx, this.lotId(undefined, ctx, holder, "pay_to_play"), holder, common.id, shares, "stock", false, null, false);
    }
    this.convertedInRound(ctx, details, safesBefore, notesBefore);

    // R16: a top-up sets the pool; the reserve follows it. No top-up leaves the pool, and any shortfall, as it was.
    if (details.poolTopUp.gt(0)) {
      this.reserved = this.reserved.plus(this.company.unissuedPool.minus(this.balance));
      this.balance = this.company.unissuedPool;
    } else if (!this.company.unissuedPool.eq(poolBefore)) {
      throw new Error("a round changed the pool without a top-up");
    }
    for (const id of [...safesBefore.keys(), ...notesBefore.keys()]) this.notConverted(ctx, id);
    this.warn(
      ctx, "worked_out_round", seriesId,
      "This round is worked out from its terms, so its shares are spillpoint's working, not the closing papers'. If it has closed, record it as issued, from its stock purchase agreement.",
    );
    return details;
  }

  /** The SAFEs and notes a worked-out round converted: each closes, and opens its lot (L22). */
  private convertedInRound(ctx: Ctx, details: RoundDetails, safes: Map<string, Safe>, notes: Map<string, Note>): void {
    for (const c of details.safeConversions) {
      const f = safes.get(c.safe)!;
      ctx.movements.push({ kind: "safe", safe: f.id, holder: f.holder, amount: f.purchaseAmount.neg(), after: ZERO });
      this.endedSafes.set(f.id, { how: "converted", event: ctx.id });
      this.openLot(ctx, this.newLotId(`${ctx.id}:${f.id}`, ctx, "series"), c.holder, c.series, c.shares, "stock", false, null, false);
    }
    for (const c of details.noteConversions) {
      const n = notes.get(c.note)!;
      ctx.movements.push({ kind: "note", note: n.id, holder: n.holder, principal: n.principal.neg(), after: ZERO });
      this.endedNotes.set(n.id, { how: "converted", event: ctx.id });
      this.openLot(ctx, this.newLotId(`${ctx.id}:${n.id}`, ctx, "series"), c.holder, c.series, c.shares, "stock", false, null, false);
    }
  }

  /** L13, L15: a SAFE or note outstanding through a round, priced or recorded. */
  private notConverted(ctx: Ctx, id: string): void {
    const f = this.company.safes.find((x) => x.id === id);
    const n = this.company.notes.find((x) => x.id === id);
    if (f) {
      this.warn(ctx, "not_converted_in_round", id, `${possessive(this.name(f.holder))} SAFE is still outstanding after this round. A priced round usually converts SAFEs. If it converted here, record its shares.`);
    } else if (n) {
      this.warn(
        ctx, "not_converted_in_round", id,
        `${possessive(this.name(n.holder))} note ${n.id} is still outstanding after this round. A priced round usually converts convertible notes. If it converted here, record its shares.`,
      );
    }
  }

  /**
   * L4: the plan's new total, as a board consent words it; the first is its adoption. Below the current total is
   * refused in this part. Beside create_pool, which sets the pool would be a guess.
   */
  private planIncrease(value: unknown, field: string, ctx: Ctx, what: string): void {
    if (!this.ledger.plan) this.refuse(ctx, field === "shares_reserved" ? null : field, `${what} needs the ledger's plan, and none is given (L4)`);
    if (this.poolSetBy?.by === "create_pool") {
      this.refuse(ctx, null, `the pool is set by ${possessive(this.poolSetBy.event)} create_pool: with ${what} as well, which sets the pool would be a guess (L4)`);
    }
    const total = wholeShares(value, `${ctx.at}.${field}`);
    if (total.lt(this.reserved)) {
      this.refuse(ctx, field, `${grouped(total)} is below the plan's ${grouped(this.reserved)} reserved: a plan's total going down isn't modeled (L4)`);
    }
    this.poolSetBy ??= { by: "plan", event: ctx.id };
    this.balance = this.balance.plus(total.minus(this.reserved));
    this.reserved = total;
  }

  /** L5: a grant's or warrant's shares become stock of its underlying class, in a new lot. A grant's stay counted against the plan, delivered. */
  private exercise(ev: Json, ctx: Ctx): LedgerDetails {
    const lot = this.lot(ev.lot, ctx);
    if (lot.kind === "stock") this.refuse(ctx, "lot", `${lot.id} is stock: only a grant of options or a warrant is exercised (L5)`);
    const shares = this.someShares(ev.shares, ctx);
    if (shares.gt(lot.shares)) this.refuse(ctx, "shares", `exercises ${grouped(shares)} of ${lot.id}, which has ${grouped(lot.shares)} outstanding (L5)`);
    if (ev.price_paid != null) notNegative(ev.price_paid, `${ctx.at}.price_paid`);
    const s = this.company.security(lot.security)!;
    const into = s.kind === "warrant" && s.underlying !== "common" ? s.underlying : this.commonId(ctx);
    const newLot = this.lotId(ev.new_lot, ctx, lot.holder, "new_lot");
    this.changeLot(ctx, lot, shares.neg());
    this.openLot(ctx, newLot, lot.holder, into, shares, "stock", lot.kind === "grant", null);
    return { kind: "exercise" };
  }

  /** L6: a grant or warrant reduced; a grant's shares back to the pool when the plan returns them (L4). */
  private cancel(ev: Json, ctx: Ctx): LedgerDetails {
    const lot = this.lot(ev.lot, ctx);
    if (lot.kind === "stock") this.refuse(ctx, "lot", `${lot.id} is stock: a cancellation reduces a grant of options or a warrant (L6)`);
    const shares = this.someShares(ev.shares, ctx);
    if (shares.gt(lot.shares)) this.refuse(ctx, "shares", `cancels ${grouped(shares)} of ${lot.id}, which has ${grouped(lot.shares)} outstanding (L6)`);
    if (ev.reason != null) oneOf(ev.reason, ["cancelled", "expired", "forfeited"] as const, `${ctx.at}.reason`);
    if (lot.kind === "grant") {
      if (!this.ledger.plan) this.refuse(ctx, null, `the ledger has no plan, so whether ${possessive(lot.id)} cancelled options go back to the pool would be a guess (L4)`);
      if (this.ledger.plan!.returnsToPool) this.balance = this.balance.plus(shares);
    }
    this.changeLot(ctx, lot, shares.neg());
    return { kind: "cancel" };
  }

  /** L7: a grant's outstanding options move to the option class at the new strike, two lines (L22). */
  private reprice(ev: Json, ctx: Ctx): LedgerDetails {
    const lot = this.lot(ev.lot, ctx);
    if (lot.kind === "warrant") this.refuse(ctx, "lot", `${lot.id} is a warrant: repricing a warrant isn't modeled (L7)`);
    if (lot.kind === "stock") this.refuse(ctx, "lot", `${lot.id} is stock: a repricing moves a grant of options (L7)`);
    const s = ensureSecurity(this.company, optionSecurity(notNegative(ev.strike, `${ctx.at}.strike`)), ctx.at);
    if (s.id === lot.security) return { kind: "reprice" };
    const shares = lot.shares;
    this.changeLot(ctx, lot, shares.neg());
    lot.security = s.id;
    lot.shares = ZERO;
    this.changeLot(ctx, lot, shares);
    return { kind: "reprice" };
  }

  /** L8: a stock lot reduced, the shares retired, or back to the pool when the lot is plan stock and the plan returns them. */
  private repurchase(ev: Json, ctx: Ctx): LedgerDetails {
    const lot = this.lot(ev.lot, ctx);
    if (lot.kind !== "stock") this.refuse(ctx, "lot", `${lot.id} is ${lot.kind === "grant" ? "a grant of options" : "a warrant"}: a repurchase reduces stock (L8)`);
    const shares = this.someShares(ev.shares, ctx);
    if (shares.gt(lot.shares)) this.refuse(ctx, "shares", `repurchases ${grouped(shares)} of ${lot.id}, which holds ${grouped(lot.shares)} (L8)`);
    if (ev.price_paid != null) notNegative(ev.price_paid, `${ctx.at}.price_paid`);
    if (lot.planStock) {
      if (!this.ledger.plan) this.refuse(ctx, null, `the ledger has no plan, so whether ${possessive(lot.id)} repurchased shares, plan stock, go back to the pool would be a guess (L4)`);
      if (this.ledger.plan!.returnsToPool) this.balance = this.balance.plus(shares);
    }
    this.changeLot(ctx, lot, shares.neg());
    return { kind: "repurchase" };
  }

  /**
   * L9: all or part of a stock or warrant lot to another holder, in a new lot, its class and terms unchanged, plan
   * stock staying plan stock; a SAFE or note whole, keeping its id, as two lines, one for each holder (L23).
   * Options aren't transferred in this part.
   */
  private transfer(ev: Json, ctx: Ctx): LedgerDetails {
    const named = ["lot", "safe", "note"].filter((k) => ev[k] != null);
    if (named.length !== 1) throw new InputError(ctx.at, "a transfer names one lot, SAFE or note");
    if (ev.safe != null || ev.note != null) {
      for (const k of ["shares", "new_lot"]) if (ev[k] != null) throw new InputError(`${ctx.at}.${k}`, "a SAFE or note moves whole, keeping its id (L9)");
      const to = this.holder(ev.to, "to", ctx);
      if (ev.safe != null) {
        const f = this.outstandingSafe(ev.safe, "safe", ctx);
        this.company.safes[this.company.safes.indexOf(f)] = { ...f, holder: to };
        ctx.movements.push({ kind: "safe", safe: f.id, holder: f.holder, amount: f.purchaseAmount.neg(), after: ZERO });
        ctx.movements.push({ kind: "safe", safe: f.id, holder: to, amount: f.purchaseAmount, after: f.purchaseAmount });
      } else {
        const n = this.outstandingNote(ev.note, "note", ctx);
        this.company.notes[this.company.notes.indexOf(n)] = { ...n, holder: to };
        ctx.movements.push({ kind: "note", note: n.id, holder: n.holder, principal: n.principal.neg(), after: ZERO });
        ctx.movements.push({ kind: "note", note: n.id, holder: to, principal: n.principal, after: n.principal });
      }
      return { kind: "transfer" };
    }
    const lot = this.lot(ev.lot, ctx);
    if (lot.kind === "grant") this.refuse(ctx, "lot", `${lot.id} is a grant of options: transferring options isn't modeled (L9)`);
    const to = this.holder(ev.to, "to", ctx);
    const shares = this.someShares(ev.shares, ctx);
    if (shares.gt(lot.shares)) this.refuse(ctx, "shares", `transfers ${grouped(shares)} of ${lot.id}, which holds ${grouped(lot.shares)} (L9)`);
    const newLot = this.lotId(ev.new_lot, ctx, to, "new_lot");
    this.changeLot(ctx, lot, shares.neg());
    this.openLot(ctx, newLot, to, lot.security, shares, lot.kind, lot.planStock, null);
    return { kind: "transfer" };
  }

  /**
   * L10: every lot of common multiplied, with nothing outstanding whose terms would need adjusting. A preferred
   * series' split is refused by itself; otherwise the words list what applies, in L10's order. A lot left with part
   * of a share, the first in issue order, is refused too.
   */
  private split(ev: Json, ctx: Ctx): LedgerDetails {
    const sid = text(ev.security, `${ctx.at}.security`);
    const s = this.company.security(sid);
    if (!s) throw new InputError(`${ctx.at}.security`, `${sid} isn't a class in this ledger`);
    if (s.kind === "preferred") this.refuse(ctx, "security", `${s.name} is a preferred series: splitting one isn't modeled (L10)`);
    if (s.kind !== "common") throw new InputError(`${ctx.at}.security`, "a split is of common stock (L10)");
    const ratio = ratioFraction(ev.ratio, `${ctx.at}.ratio`);
    const held = (kind: Security["kind"]) => this.company.securities.some((x) => x.kind === kind && this.company.sharesOf(x.id).gt(0));
    const blockers: { words: string; plural: boolean }[] = [];
    if (held("option")) blockers.push({ words: "options outstanding", plural: true });
    if (held("warrant")) blockers.push({ words: "warrants outstanding", plural: true });
    const safes = this.company.safes.length;
    if (safes > 0) blockers.push({ words: safes === 1 ? "a SAFE outstanding" : "SAFEs outstanding", plural: safes > 1 });
    const notes = this.company.notes.length;
    if (notes > 0) blockers.push({ words: notes === 1 ? "a convertible note outstanding" : "convertible notes outstanding", plural: notes > 1 });
    if (held("preferred")) blockers.push({ words: "preferred stock outstanding", plural: false });
    if (this.reserved.gt(0)) blockers.push({ words: "shares reserved under the plan", plural: true });
    if (blockers.length > 0) {
      const they = blockers.length > 1 || blockers[0]!.plural ? "they'd" : "it'd";
      this.refuse(ctx, null, `${s.name} can't be split with ${listWords(blockers.map((b) => b.words))}: how ${they} adjust in the split isn't modeled (L10)`);
    }
    const lots = [...this.lots.values()].filter((l) => l.security === sid && l.shares.gt(0));
    const after = new Map<Lot, Decimal>();
    for (const lot of lots) {
      const product = BigInt(lot.shares.toFixed(0)) * ratio.num;
      const whole = product / ratio.den;
      const rest = product % ratio.den;
      if (rest !== 0n) {
        const g = gcd(rest, ratio.den);
        this.refuse(ctx, "ratio", `a ${ratio.text} split would leave ${lot.id} with ${grouped(new D(whole.toString()))} and ${rest / g}/${ratio.den / g} shares: a lot holds whole shares (L10)`);
      }
      after.set(lot, new D(whole.toString()));
    }
    for (const [lot, shares] of after) this.changeLot(ctx, lot, shares.minus(lot.shares));
    return { kind: "split" };
  }

  /** L11: a SAFE or note repaid or cancelled, unconverted; nothing is issued for it. */
  private endConvertible(ev: Json, ctx: Ctx): LedgerDetails {
    if ((ev.safe == null) === (ev.note == null)) throw new InputError(ctx.at, "end_convertible names one SAFE or note");
    const how = oneOf(ev.reason, ["repaid", "cancelled"] as const, `${ctx.at}.reason`);
    if (ev.safe != null) {
      const f = this.outstandingSafe(ev.safe, "safe", ctx);
      this.company.safes = this.company.safes.filter((x) => x !== f);
      this.endedSafes.set(f.id, { how, event: ctx.id });
      ctx.movements.push({ kind: "safe", safe: f.id, holder: f.holder, amount: f.purchaseAmount.neg(), after: ZERO });
    } else {
      const n = this.outstandingNote(ev.note, "note", ctx);
      this.company.notes = this.company.notes.filter((x) => x !== n);
      this.endedNotes.set(n.id, { how, event: ctx.id });
      ctx.movements.push({ kind: "note", note: n.id, holder: n.holder, principal: n.principal.neg(), after: ZERO });
    }
    return { kind: "end_convertible" };
  }

  /** L11: a SAFE's terms change from the event's date, as when an MFN holder takes a later SAFE's cap. */
  private amendSafe(ev: Json, ctx: Ctx): LedgerDetails {
    const f = this.outstandingSafe(ev.safe, "safe", ctx);
    const changes = ["post_money_cap", "pre_money_cap", "discount"].filter((k) => k in ev);
    if (changes.length === 0) throw new InputError(ctx.at, "an amendment changes post_money_cap, pre_money_cap or discount (L11)");
    const current: Json = {
      id: f.id,
      holder: f.holder,
      purchase_amount: f.purchaseAmount.toString(),
      post_money_cap: f.postMoneyCap?.toString() ?? null,
      pre_money_cap: f.preMoneyCap?.toString() ?? null,
      discount: f.discount.toString(),
      ...(f.cashOutRanksWith != null ? { cash_out_ranks_with: f.cashOutRanksWith } : {}),
    };
    for (const k of changes) current[k] = ev[k];
    // R24: a SAFE has a post-money cap or a pre-money cap, never both. An MFN holder taking a later SAFE's other kind of
    // cap (L11) gives the old one as null in the same amendment; one that doesn't is refused, saying so (L23).
    if (current.post_money_cap != null && current.pre_money_cap != null) {
      const gives = (k: string) => ev[k] != null;
      if (gives("post_money_cap") && gives("pre_money_cap")) {
        this.refuse(ctx, null, `the amendment gives ${f.id} a post-money cap and a pre-money cap, and a SAFE has one cap or the other (R24). Give the one it takes, and the other as null (L11).`);
      }
      const [given, kept, keptCap] = gives("post_money_cap")
        ? (["post_money_cap", "pre_money_cap", f.preMoneyCap!] as const)
        : (["pre_money_cap", "post_money_cap", f.postMoneyCap!] as const);
      positive(ev[given], `${ctx.at}.${given}`);
      const kind = kept === "pre_money_cap" ? "pre-money" : "post-money";
      this.refuse(ctx, given, `${f.id} has a ${kind} cap of ${dollars(keptCap)}, and a SAFE has one cap or the other (R24). To replace it, give ${kept}: null in the same amendment (L11).`);
    }
    this.company.safes[this.company.safes.indexOf(f)] = readSafe(current, ctx.at);
    return { kind: "amend_safe" };
  }

  /**
   * L13: a round recorded as issued, built from what's entered: the new series at the stated price, its issue and
   * conversion price; each purchase and conversion at its recorded shares, each a lot; the plan's new total; and each
   * earlier series' conversion price as given. A SAFE or note it doesn't convert stays outstanding, with
   * `not_converted_in_round`. Pay-to-play in a recorded round isn't modeled in this part. Its check, at the stated
   * price, is 11i's (L14).
   */
  private recordedRound(ev: Json, ctx: Ctx): LedgerDetails {
    const at = ctx.at;
    if (ev.pay_to_play != null) this.refuse(ctx, "pay_to_play", "pay-to-play in a recorded round isn't modeled (L13)");
    const price = positive(ev.price_per_share, `${at}.price_per_share`);
    // L13's check fields, read for 11i.
    if (ev.pre_money != null) positive(ev.pre_money, `${at}.pre_money`);
    if (ev.pool_target_unissued_percent_post != null) notNegative(ev.pool_target_unissued_percent_post, `${at}.pool_target_unissued_percent_post`);
    for (const k of ["anti_dilution_shares_in_post", "anti_dilution_include_unissued_pool_in_a", "anti_dilution_exempts_conversions"]) bool(ev[k], false, `${at}.${k}`);
    if (ev.anti_dilution_cp2_rounding != null) oneOf(ev.anti_dilution_cp2_rounding, ["exact", "0.0001", "0.01"] as const, `${at}.anti_dilution_cp2_rounding`);

    // R30 through roundSeries: its dividends accrue from the round's date.
    const rights = roundSeries({ ...ev, series: this.withoutAuthorized(ev.series, `${at}.series`) }, at);
    const seriesId = text(rights.id, `${at}.series.id`);
    if (this.company.security(seriesId)) throw new InputError(`${at}.series.id`, `${seriesId} already exists`);
    if (rights.kind !== "preferred") throw new InputError(`${at}.series.kind`, "a recorded round issues a preferred series");
    const priced = (oip: Decimal, extra: Json, path: string) =>
      readSecurity({ ...rights, ...extra, original_issue_price: oip.toString(), conversion_price: oip.toString() }, path) as PreferredSeries;

    const purchases = array(ev.purchases, `${at}.purchases`).map((v, k) => {
      const p = object(v, `${at}.purchases[${k}]`);
      onlyKnownFields(p, ["lot", "holder", "amount", "shares"], `${at}.purchases[${k}]`);
      const holder = this.holder(p.holder, `purchases[${k}].holder`, ctx);
      positive(p.amount, `${at}.purchases[${k}].amount`);
      return { p, k, holder, shares: wholeShares(p.shares, `${at}.purchases[${k}].shares`) };
    });
    // R5's shape for a series of its own, with the round's rights at its own price (L13): given in full on a
    // conversion, and named by its id on any other conversion in the round that goes into it too (L23; ledger-04).
    const rawConversions = (ev.conversions == null ? [] : array(ev.conversions, `${at}.conversions`)).map((v, k) => object(v, `${at}.conversions[${k}]`));
    const ownSeries: PreferredSeries[] = [];
    const ownWritten = new Map<string, string>();
    rawConversions.forEach((c, k) => {
      if (typeof c.series !== "object" || c.series === null) return;
      const cat = `${at}.conversions[${k}].series`;
      const o = object(c.series, cat);
      onlyKnownFields(o, ["id", "name", "original_issue_price", "authorized_shares"], cat);
      const id = text(o.id, `${cat}.id`);
      if (o.authorized_shares != null) this.ledgerAuthorized.set(id, wholeShares(o.authorized_shares, `${cat}.authorized_shares`));
      const oip = positive(o.original_issue_price, `${cat}.original_issue_price`);
      ownWritten.set(id, String(o.original_issue_price));
      const existing = ownSeries.find((s) => s.id === id);
      if (existing) {
        if (!existing.originalIssuePrice.eq(oip) || existing.name !== o.name) throw new InputError(cat, `${id} is given twice with different terms`);
      } else {
        if (id === seriesId || this.company.security(id)) throw new InputError(`${cat}.id`, `${id} already exists`);
        ownSeries.push(priced(oip, { id, name: text(o.name, `${cat}.name`) }, cat));
      }
    });
    const conversions = rawConversions.map((c, k) => {
      const cat = `${at}.conversions[${k}]`;
      onlyKnownFields(c, ["safe", "note", "lot", "shares", "series"], cat);
      if ((c.safe == null) === (c.note == null)) throw new InputError(cat, "a conversion names one SAFE or note");
      const which = c.safe != null ? this.outstandingSafe(c.safe, `conversions[${k}].safe`, ctx) : this.outstandingNote(c.note, `conversions[${k}].note`, ctx);
      let into: string;
      if (typeof c.series === "object" && c.series !== null) into = text((c.series as Json).id, `${cat}.series.id`);
      else {
        into = text(c.series, `${cat}.series`);
        if (into !== seriesId && !ownSeries.some((s) => s.id === into)) {
          this.refuse(ctx, `conversions[${k}].series`, `${into} isn't this round's series: a conversion goes into ${seriesId} or a series of its own (L13)`);
        }
      }
      return { c, k, which, into, shares: wholeShares(c.shares, `${cat}.shares`) };
    });
    const outstandingBefore = [...this.company.safes.map((f) => f.id), ...this.company.notes.map((n) => n.id)];
    // L14: the check reads the table before the round, as the ledger has it.
    const before = this.company.clone();
    const priceWritten = typeof ev.price_per_share === "number" ? String(ev.price_per_share) : (ev.price_per_share as string);
    const newSeries = priced(price, {}, `${at}.series`);
    const recordedPurchases: RecordedPurchase[] = [];
    const recordedConversions: RecordedConversion[] = [];

    this.company.securities.push(newSeries, ...ownSeries);
    for (const { p, k, holder, shares } of purchases) {
      const lot = this.lotId(p.lot, ctx, holder, `purchases[${k}].lot`);
      this.openLot(ctx, lot, holder, seriesId, shares, "stock", false, null);
      recordedPurchases.push({ event: ctx.id, lot, holder, amount: positive(p.amount, `${at}.purchases[${k}].amount`), shares });
    }
    for (const { c, k, which, into, shares } of conversions) {
      if ("purchaseAmount" in which) {
        this.company.safes = this.company.safes.filter((x) => x !== which);
        this.endedSafes.set(which.id, { how: "converted", event: ctx.id });
        ctx.movements.push({ kind: "safe", safe: which.id, holder: which.holder, amount: which.purchaseAmount.neg(), after: ZERO });
      } else {
        this.company.notes = this.company.notes.filter((x) => x !== which);
        this.endedNotes.set(which.id, { how: "converted", event: ctx.id });
        ctx.movements.push({ kind: "note", note: which.id, holder: which.holder, principal: which.principal.neg(), after: ZERO });
      }
      const lot = c.lot != null ? this.newLotId(text(c.lot, `${at}.conversions[${k}].lot`), ctx, `conversions[${k}].lot`) : this.newLotId(`${ctx.id}:${which.id}`, ctx, `conversions[${k}].lot`);
      this.openLot(ctx, lot, which.holder, into, shares, "stock", false, null);
      const own = ownSeries.find((x) => x.id === into);
      recordedConversions.push({
        kind: "purchaseAmount" in which ? "safe" : "note",
        id: which.id,
        holder: which.holder,
        lot,
        shares,
        into: own
          ? { id: own.id, name: own.name, originalIssuePrice: own.originalIssuePrice, written: ownWritten.get(own.id)!, own: true }
          : { id: seriesId, name: newSeries.name, originalIssuePrice: price, written: priceWritten, own: false },
      });
    }
    if (ev.plan_shares_reserved != null) this.planIncrease(ev.plan_shares_reserved, "plan_shares_reserved", ctx, "plan_shares_reserved");
    // L13: each earlier series' conversion price after the round, as recorded; its preference doesn't change (SPEC, anti-dilution).
    if (ev.conversion_prices != null) {
      for (const [sid, value] of Object.entries(object(ev.conversion_prices, `${at}.conversion_prices`))) {
        const s = this.company.security(sid);
        if (s?.kind !== "preferred" || sid === seriesId || ownSeries.some((x) => x.id === sid)) {
          throw new InputError(`${at}.conversion_prices.${sid}`, `${sid} isn't a series issued before this round`);
        }
        const cp = positive(value, `${at}.conversion_prices.${sid}`);
        this.company.securities[this.company.securities.indexOf(s)] = { ...s, conversionPrice: cp, conversionRatio: s.originalIssuePrice.div(cp) };
      }
    }
    this.company.seniority = readSeniority(this.company, ev.seniority, `${at}.seniority`, { series: seriesId, conversions: ownSeries.map((s) => s.id) });
    this.recorded.set(ctx.id, { series: seriesId, price, written: priceWritten });
    for (const id of outstandingBefore) this.notConverted(ctx, id);

    // L14 (11i): the round worked out again at its stated price, on its whole size, and compared with the record.
    const given = ev.conversion_prices == null ? {} : (ev.conversion_prices as Json);
    const { round, later } = checkRecordedRound({
      event: ctx.id,
      date: (ev.date as string | null) ?? null,
      before,
      rights,
      seriesId,
      seriesName: newSeries.name,
      multiple: newSeries.preferenceMultiple,
      price,
      priceWritten,
      purchases: recordedPurchases,
      conversions: recordedConversions,
      laterClosings: this.laterClosingsOf(ctx),
      poolAfter: this.balance.isNegative() ? ZERO : this.balance,
      conversionPrices: before.securities
        .filter((x): x is PreferredSeries => x.kind === "preferred")
        .map((x) => ({
          series: x,
          before: x.conversionPrice,
          after: (this.company.security(x.id) as PreferredSeries).conversionPrice,
          written: given[x.id] != null ? String(given[x.id]) : x.conversionPrice.toString(),
          given: given[x.id] != null,
        })),
      preMoney: ev.pre_money == null ? null : positive(ev.pre_money, `${at}.pre_money`),
      poolTarget: ev.pool_target_unissued_percent_post == null ? null : String(ev.pool_target_unissued_percent_post),
      toggles: Object.fromEntries(
        ["anti_dilution_shares_in_post", "anti_dilution_include_unissued_pool_in_a", "anti_dilution_exempts_conversions", "anti_dilution_cp2_rounding"].filter((k) => ev[k] != null).map((k) => [k, ev[k]]),
      ),
      name: (holder) => this.name(holder),
    });
    ctx.warnings.push(...round);
    for (const [event, ws] of later) this.pending.set(event, [...(this.pending.get(event) ?? []), ...ws]);
    return { kind: "recorded_round" };
  }

  /**
   * 11j2c1: the recorded round at `i`, worked out at its stated price on the table before it, as the ledger has it, from
   * what it records but its counts, as its check works it out (L14): for the page to show beside each count the papers
   * give, never in its place. Its price and series are read as the round reads them. A count is never asked for, and a
   * purchase or conversion not given in full yet leaves the round as a whole waiting for it, each purchase given still
   * worked out. Its later closings are read ahead, as the check reads them (L12).
   */
  workOut(ev: Json, i: number): WorkedOutRound {
    const at = `${this.path}.events[${i}]`;
    const id = text(ev.id, `${at}.id`);
    const ctx: Ctx = { id, at, index: i, warnings: [], movements: [] };
    const price = positive(ev.price_per_share, `${at}.price_per_share`);
    const rights = roundSeries({ ...ev, series: this.withoutAuthorized(ev.series, `${at}.series`) }, at);
    const seriesId = text(rights.id, `${at}.series.id`);
    let missing: string | null = null;
    const lenient = <T>(read: () => T, why: string): T | null => {
      try {
        return read();
      } catch (e) {
        if (!(e instanceof InputError || e instanceof LedgerRefusal)) throw e;
        missing ??= why;
        return null;
      }
    };
    const purchases: RoundToWorkOut["purchases"] = [];
    const readPurchases = (event: string, list: unknown, field: string) =>
      (Array.isArray(list) ? (list as unknown[]) : []).forEach((v, k) => {
        const p = (typeof v === "object" && v !== null ? v : {}) as Json;
        const read = lenient(() => ({ holder: this.holder(p.holder, `${field}[${k}].holder`, ctx), amount: positive(p.amount, `${at}.${field}[${k}].amount`) }), "every purchase needs its holder and amount first");
        if (read) purchases.push({ event, index: k, ...read });
      });
    readPurchases(id, ev.purchases, "purchases");
    // L12: its later closings, read ahead, on the round's whole size.
    const laterClosings: RoundToWorkOut["laterClosings"] = [];
    for (const { index, ev: closing } of this.closings.get(id) ?? []) {
      if (index <= i) continue;
      const date = typeof closing.date === "string" ? lenient(() => (dayNumber(closing.date, "date"), closing.date as string), "every later closing needs a readable date first") : null;
      laterClosings.push({ event: String(closing.id), date });
      readPurchases(String(closing.id), closing.purchases, "purchases");
    }
    const conversions: RoundToWorkOut["conversions"] = [];
    (Array.isArray(ev.conversions) ? (ev.conversions as unknown[]) : []).forEach((v, k) => {
      const c = (typeof v === "object" && v !== null ? v : {}) as Json;
      const read = lenient(() => {
        if ((c.safe == null) === (c.note == null)) throw new InputError(`${at}.conversions[${k}]`, "a conversion names one SAFE or note");
        const which = c.safe != null ? this.outstandingSafe(c.safe, `conversions[${k}].safe`, ctx) : this.outstandingNote(c.note, `conversions[${k}].note`, ctx);
        return { index: k, kind: "purchaseAmount" in which ? ("safe" as const) : ("note" as const), id: which.id };
      }, "every conversion needs the SAFE or note it converts first");
      if (read) conversions.push(read);
    });
    const date = typeof ev.date === "string" ? lenient(() => (dayNumber(ev.date, "date"), ev.date as string), "the round needs a readable date first") : null;
    const target = ev.pool_target_unissued_percent_post;
    if (target != null) lenient(() => notNegative(target, `${at}.pool_target_unissued_percent_post`), "its pool target needs to be a number first");
    const w = workedOutRound({
      event: id,
      date,
      before: this.company.clone(),
      rights,
      seriesId,
      price,
      purchases,
      conversions,
      laterClosings,
      missing,
      poolTarget: target == null ? null : String(target),
      toggles: Object.fromEntries(
        ["anti_dilution_shares_in_post", "anti_dilution_include_unissued_pool_in_a", "anti_dilution_exempts_conversions", "anti_dilution_cp2_rounding"].filter((k) => ev[k] != null).map((k) => [k, ev[k]]),
      ),
    });
    // L4: the plan's total in all that leaves that pool, when the plan sets it: a shortfall is covered first.
    const byPlan = this.ledger.plan != null && this.poolSetBy?.by !== "create_pool";
    return { ...w, pool: w.pool == null ? null : { unissued: w.pool, sharesReserved: byPlan ? w.pool.minus(this.balance).plus(this.reserved) : null } };
  }

  /** L12: the round's later closings in the ledger, read ahead for its check. One that won't read is refused on its own event. */
  private laterClosingsOf(ctx: Ctx): LaterClosing[] {
    const out: LaterClosing[] = [];
    for (const { index, ev } of this.closings.get(ctx.id) ?? []) {
      if (index <= ctx.index || !Array.isArray(ev.purchases)) continue;
      try {
        const purchases = (ev.purchases as Json[]).map((p, k) => ({ holder: text(p.holder, `purchases[${k}].holder`), amount: positive(p.amount, `purchases[${k}].amount`) }));
        if (ev.date != null) dayNumber(ev.date, "date");
        out.push({ event: String(ev.id), date: (ev.date as string | null) ?? null, purchases });
      } catch (e) {
        if (!(e instanceof InputError)) throw e;
      }
    }
    return out;
  }

  /** L12: more of a recorded round's series, at its price; nothing else. Its check is 11i's (L14). */
  private laterClosing(ev: Json, ctx: Ctx): LedgerDetails {
    const roundId = text(ev.round, `${ctx.at}.round`);
    const round = this.recorded.get(roundId);
    if (!round) this.refuse(ctx, "round", `${roundId} isn't a recorded round (L12)`);
    array(ev.purchases, `${ctx.at}.purchases`).forEach((v, k) => {
      const pat = `${ctx.at}.purchases[${k}]`;
      const p = object(v, pat);
      onlyKnownFields(p, ["lot", "holder", "amount", "shares"], pat);
      const holder = this.holder(p.holder, `purchases[${k}].holder`, ctx);
      positive(p.amount, `${pat}.amount`);
      const lot = this.lotId(p.lot, ctx, holder, `purchases[${k}].lot`);
      const shares = wholeShares(p.shares, `${pat}.shares`);
      this.openLot(ctx, lot, holder, round!.series, shares, "stock", false, null);
      // L12: each purchase checked as its round's are, at the round's stated price and band, on this event.
      const w = checkPurchase({ event: ctx.id, lot, holder, amount: positive(p.amount, `${pat}.amount`), shares }, round!.price, round!.written, this.name(holder));
      if (w) ctx.warnings.push(w);
    });
    ctx.warnings.push(...(this.pending.get(ctx.id) ?? []));
    return { kind: "later_closing" };
  }

  // ---------- as of a date ----------

  /** L18, L17: grants past their expiry out of the table, counted as cancelled, and notes past their maturity, each with its warning. */
  asOf(date: string): LedgerWarning[] {
    const warnings: LedgerWarning[] = [];
    const ctx: Ctx = { id: "", at: this.path, index: -1, warnings, movements: [] };
    for (const lot of this.lots.values()) {
      if (lot.kind !== "grant" || lot.expires == null || !(lot.expires < date) || lot.shares.isZero()) continue;
      warnings.push({
        code: "grant_past_expiry",
        event: lot.event,
        subject: lot.id,
        text:
          `${possessive(this.name(lot.holder))} grant ${lot.id} expired on ${dateWords(lot.expires)}, with ${grouped(lot.shares)} options outstanding, so it's out of the cap table from then. ` +
          "Options usually lapse when they expire unexercised. If they did, record the expiry; if the date is different, correct it.",
      });
      // L18: as cancelled, back to the pool if the plan returns them. With no plan, whether they go back would be a guess, so they don't (L23).
      if (this.ledger.plan?.returnsToPool) this.balance = this.balance.plus(lot.shares);
      this.changeLot(ctx, lot, lot.shares.neg());
    }
    for (const n of this.company.notes) {
      const m = this.maturity.get(n.id);
      if (m == null || !(m < date)) continue;
      warnings.push({
        code: "note_past_maturity",
        event: this.convertibleEvent.get(n.id)!,
        subject: n.id,
        text:
          `${possessive(this.name(n.holder))} note ${n.id} matured on ${dateWords(m)}, and is still outstanding, with no conversion or repayment recorded. ` +
          "A note is usually converted, repaid or extended by its maturity. If it was, record that.",
      });
    }
    this.syncPool();
    return warnings;
  }

  // ---------- the parts ----------

  /**
   * O14: the table's preferred series, SAFEs and notes, earliest issued first. A starting table's come first, in the
   * order it gives (R31). After it: by date; on one date a series before a SAFE or note, which counts as issued after it;
   * then the order of the events; then the table's own order, series, SAFEs, notes. A SAFE or note transferred keeps its
   * place (L9): it keeps its id.
   */
  issueOrder(): string[] {
    const c = this.company;
    const listed = [
      ...c.securities.filter((s) => s.kind === "preferred").map((s) => ({ id: s.id, series: true })),
      ...c.safes.map((f) => ({ id: f.id, series: false })),
      ...c.notes.map((n) => ({ id: n.id, series: false })),
    ].map((x, position) => ({ ...x, position, at: this.issued.get(x.id)! }));
    listed.sort((a, b) => {
      if (a.at.start !== null || b.at.start !== null) {
        if (a.at.start === null) return 1;
        if (b.at.start === null) return -1;
        return a.at.start - b.at.start;
      }
      if (a.at.date !== b.at.date) return a.at.date < b.at.date ? -1 : 1;
      if (a.series !== b.series) return a.series ? -1 : 1;
      return a.at.index - b.at.index || a.position - b.position;
    });
    return listed.map((x) => x.id);
  }

  /** L16 (11l1): the authorized shares recorded so far for each class of stock in the table, in its order. */
  authorizedShares(): { security: string; shares: Decimal }[] {
    return this.company.securities.flatMap((s) => {
      if (s.kind !== "common" && s.kind !== "preferred") return [];
      const shares = this.authorizedFor(s);
      return shares === undefined ? [] : [{ security: s.id, shares }];
    });
  }

  /** L21: the holders holding something, and option and warrant classes while something is outstanding in them. */
  snapshot(): CapTable {
    const ct = this.company.snapshot();
    const holding = new Set([...ct.positions.map((p) => p.holder), ...(ct.unconvertedSafes ?? []).map((f) => f.holder), ...(ct.unconvertedNotes ?? []).map((n) => n.holder)]);
    const used = new Set(ct.positions.map((p) => p.security));
    return {
      ...ct,
      holders: ct.holders.filter((h) => holding.has(h.id)),
      securities: ct.securities.filter((s) => (s.kind !== "option" && s.kind !== "warrant") || used.has(s.id)),
    };
  }

  private syncPool(): void {
    this.company.unissuedPool = this.balance.isNegative() ? ZERO : this.balance;
  }

  /** L4: a grant, or stock issued under the plan, drawn on the pool; beyond what's left, `over_pool` names the shortfall. */
  private draw(ctx: Ctx, lot: string, holder: string, shares: Decimal, what: "grant" | "issue"): void {
    const left = this.balance.isNegative() ? ZERO : this.balance;
    if (shares.gt(left)) {
      const source = this.ledger.plan ? "plan" : "pool";
      const increase = this.ledger.plan ? "A plan increase" : "An increase to the pool";
      const lead =
        what === "grant"
          ? `${possessive(this.name(holder))} grant of ${grouped(shares)} options is`
          : `${possessive(this.name(holder))} ${grouped(shares)} shares issued under the plan are`;
      this.warn(
        ctx, "over_pool", lot,
        `${lead} ${grouped(shares.minus(left))} more than the ${source} had left, ${grouped(left)}. ${increase} approved before ${what === "grant" ? "a grant" : "an issue"} usually covers it. If there was one, record it.`,
      );
    }
    this.balance = this.balance.minus(shares);
  }

  /**
   * L3: a lot's id, as given, or by default `<event>:<holder>`, then `:2`, `:3` for more of the holder's lines in the
   * event with no id given (L23).
   */
  private lotId(given: unknown, ctx: Ctx, holder: string, field: string): string {
    if (given != null) return this.newLotId(text(given, `${ctx.at}.${field}`), ctx, field);
    const n = (this.lines.get(holder) ?? 0) + 1;
    this.lines.set(holder, n);
    return this.newLotId(n === 1 ? `${ctx.id}:${holder}` : `${ctx.id}:${holder}:${n}`, ctx, field);
  }

  private newLotId(id: string, ctx: Ctx, field: string): string {
    const there = this.lots.get(id);
    if (there) this.refuse(ctx, field, `${id} is already a lot in this ledger, from ${there.event}: lot ids are unique (L3)`);
    return id;
  }

  /** A new lot. `position` false when a shared handler (rounds.ts) has already put its shares in the cap table. */
  private openLot(ctx: Ctx, id: string, holder: string, security: string, shares: Decimal, kind: Lot["kind"], planStock: boolean, expires: string | null, position = true): void {
    const lot: Lot = { id, holder, security, shares: ZERO, kind, planStock, event: ctx.id, expires };
    this.lots.set(id, lot);
    this.changeLot(ctx, lot, shares, position);
  }

  /** A lot's change, its movement (L22), and, unless a handler already made it, the cap table's position. */
  private changeLot(ctx: Ctx, lot: Lot, delta: Decimal, position = true): void {
    if (delta.isZero()) return;
    lot.shares = lot.shares.plus(delta);
    if (position) {
      const p = this.company.positions.find((x) => x.holder === lot.holder && x.security === lot.security);
      if (p) p.shares = p.shares.plus(delta);
      else this.company.positions.push({ holder: lot.holder, security: lot.security, shares: delta });
    }
    ctx.movements.push({ kind: "lot", lot: lot.id, holder: lot.holder, security: lot.security, shares: delta, after: lot.shares });
  }

  /** The lots and the cap table agree: each position is the sum of its holder's lots in the class (L3). */
  private checkLots(at: string): void {
    const sums = new Map<string, Decimal>();
    for (const l of this.lots.values()) {
      if (l.shares.isNegative()) throw new Error(`${at}: lot ${l.id} below zero`);
      const k = `${l.holder}\u0000${l.security}`;
      sums.set(k, (sums.get(k) ?? ZERO).plus(l.shares));
    }
    for (const p of this.company.positions) {
      const k = `${p.holder}\u0000${p.security}`;
      if (!(sums.get(k) ?? ZERO).eq(p.shares)) throw new Error(`${at}: ${possessive(p.holder)} ${p.security} and its lots disagree`);
      sums.delete(k);
    }
    for (const [k, v] of sums) if (!v.isZero()) throw new Error(`${at}: lots with no position, ${k}`);
  }

  /** L16: authorized shares from the charter, given on a series or in the company record. */
  private readonly ledgerAuthorized = new Map<string, Decimal>();

  private authorizedFor(s: Security): Decimal | undefined {
    return this.ledgerAuthorized.get(s.id) ?? this.ledger.authorized.get(s.id) ?? (s.kind === "common" ? this.ledger.authorized.get("common") : undefined);
  }

  /** A security's fields without `authorized_shares`, which the ledger keeps (L16) and the cap table doesn't carry. */
  private withoutAuthorized(value: unknown, path: string): unknown {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
    const { authorized_shares: a, ...rest } = value as Json;
    if (a != null) this.ledgerAuthorized.set(text(rest.id, `${path}.id`), wholeShares(a, `${path}.authorized_shares`));
    return rest;
  }

  /**
   * L16: `no_authorized` on the first event that issues a class with no authorized shares given, when the ledger has a
   * company record: a company built from rounds, with none, has no certificate entered yet (Jordan, 11h review).
   * `over_authorized` on
   * the event that first takes a class over, and again only after one that brings it back within. Common counts every
   * share that could become common: common outstanding, options, warrants, the pool, and preferred and warrants for
   * preferred as converted. A series counts its shares and the warrants for it.
   */
  private checkAuthorized(ctx: Ctx): void {
    const c = this.company;
    for (const s of c.securities) {
      if (s.kind !== "common" && s.kind !== "preferred") continue;
      const authorized = this.authorizedFor(s);
      if (!this.seenClasses.has(s.id)) {
        this.seenClasses.add(s.id);
        if (authorized === undefined && this.ledger.hasCompany) {
          this.warn(
            ctx, "no_authorized", s.id,
            `${s.name} has no authorized shares recorded. The certificate of incorporation usually gives them, and the export to OCF needs them. If it does, record the number.`,
          );
        }
      }
      if (authorized === undefined) continue;
      let count: Decimal;
      let counting: string[] = [];
      if (s.kind === "common") {
        count = c.outstandingAsConverted().plus(c.unissuedPool);
        const has = (kind: Security["kind"]) => c.securities.some((x) => x.kind === kind && c.sharesOf(x.id).gt(0));
        counting = [has("option") ? "options" : "", has("warrant") ? "warrants" : "", c.unissuedPool.gt(0) ? "the pool" : "", has("preferred") ? "preferred as converted" : ""].filter(Boolean);
      } else {
        const warrants = c.securities.filter((x) => x.kind === "warrant" && x.underlying === s.id).reduce((sum, x) => sum.plus(c.sharesOf(x.id)), ZERO);
        count = c.sharesOf(s.id).plus(warrants);
        if (warrants.gt(0)) counting = ["warrants for it"];
      }
      const over = count.gt(authorized);
      if (over && !this.overNow.has(s.id)) {
        const usually =
          s.kind === "common"
            ? "A charter usually authorizes enough common for every share that could become common."
            : "A charter usually authorizes enough of each series for every share issued in it.";
        this.warn(
          ctx, "over_authorized", s.id,
          `${possessive(s.name)} ${shareCount(count)} shares${counting.length ? `, counting ${listWords(counting)},` : ""} are more than its ${grouped(authorized)} authorized. ${usually} If it authorizes more, record that number.`,
        );
      }
      if (over) this.overNow.add(s.id);
      else this.overNow.delete(s.id);
    }
  }

  private openSafe(ctx: Ctx, f: Safe): void {
    this.convertibleEvent.set(f.id, ctx.id);
    ctx.movements.push({ kind: "safe", safe: f.id, holder: f.holder, amount: f.purchaseAmount, after: f.purchaseAmount });
  }

  private openNote(ctx: Ctx, n: Note): void {
    this.convertibleEvent.set(n.id, ctx.id);
    ctx.movements.push({ kind: "note", note: n.id, holder: n.holder, principal: n.principal, after: n.principal });
  }

  /** A SAFE's or note's id, new in this ledger. */
  private newConvertibleId(id: string, what: "SAFE" | "note", field: string, ctx: Ctx): void {
    const event = this.convertibleEvent.get(id);
    if (event !== undefined) this.refuse(ctx, field, `${id} is already a ${what} in this ledger, from ${event}: ${what} ids are unique (L3)`);
  }

  private outstandingSafe(value: unknown, field: string, ctx: Ctx): Safe {
    const id = text(value, `${ctx.at}.${field}`);
    const f = this.company.safes.find((x) => x.id === id);
    if (f) return f;
    const ended = this.endedSafes.get(id);
    if (ended) this.refuse(ctx, field, `${id} is no longer outstanding: ${endedWords(ended)} (L1)`);
    return this.refuse(ctx, field, `${id} isn't a SAFE in this ledger (L1)`);
  }

  private outstandingNote(value: unknown, field: string, ctx: Ctx): Note {
    const id = text(value, `${ctx.at}.${field}`);
    const n = this.company.notes.find((x) => x.id === id);
    if (n) return n;
    const ended = this.endedNotes.get(id);
    if (ended) this.refuse(ctx, field, `${id} is no longer outstanding: ${endedWords(ended)} (L1)`);
    return this.refuse(ctx, field, `${id} isn't a note in this ledger (L1)`);
  }

  private lot(value: unknown, ctx: Ctx): Lot {
    const id = text(value, `${ctx.at}.lot`);
    const lot = this.lots.get(id);
    if (!lot) return this.refuse(ctx, "lot", `${id} isn't a lot in this ledger (L3)`);
    return lot;
  }

  /** A count of shares an event moves: whole and more than zero. */
  private someShares(value: unknown, ctx: Ctx): Decimal {
    const shares = wholeShares(value, `${ctx.at}.shares`);
    if (shares.isZero()) throw new InputError(`${ctx.at}.shares`, "must be more than zero");
    return shares;
  }

  private holder(value: unknown, field: string, ctx: Ctx): string {
    const id = text(value, `${ctx.at}.${field}`);
    if (!this.ledger.holders.some((h) => h.id === id)) this.refuse(ctx, field, `${id} isn't one of the ledger's holders (L1)`);
    return id;
  }

  private name(holder: string): string {
    return this.ledger.holders.find((h) => h.id === holder)?.name ?? holder;
  }

  /** The company's common stock: an exercise of options delivers it (L5), made as "Common Stock" if nothing has issued it yet. */
  private commonId(ctx: Ctx): string {
    const common = this.company.securities.find((s) => s.kind === "common");
    return common ? common.id : ensureSecurity(this.company, { id: "common", name: "Common Stock", kind: "common" }, ctx.at).id;
  }

  private warn(ctx: Ctx, code: LedgerWarningCode, subject: string, words: string): void {
    ctx.warnings.push({ code, event: ctx.id, subject, text: words });
  }

  private refuse(ctx: Ctx, field: string | null, message: string): never {
    throw new LedgerRefusal(ctx.id, field, field ? `${ctx.at}.${field}` : ctx.at, message);
  }
}

interface Ctx {
  id: string;
  at: string;
  index: number;
  warnings: LedgerWarning[];
  movements: LedgerMovement[];
}

function endedWords(e: Ended): string {
  return e.how === "converted" ? `it converted in ${e.event}` : `it was ${e.how} in ${e.event}`;
}

// ---------- the API ----------

/**
 * Builds a company's ledger (L1): its company, holders, plan and dated events, today's and the ledger's own. After
 * each event, the cap table in the form an exit runs on (C2, L21), what the event worked out, what it moved, lot by
 * lot (L22), the pool's change, and what's worth checking (L15). Only what leaves no cap table is refused, as a
 * `LedgerRefusal` naming the event and field. `buildCapTables` stays as it is: every company built from rounds builds
 * the same tables here, but for the holders holding nothing yet (L21).
 */
export function buildLedger(value: unknown, path = "ledger"): LedgerTable[] {
  const ledger = readLedger(value, path);
  const builder = new Builder(ledger, path);
  return ledger.events.map((ev, i) => builder.apply(ev, i));
}

/**
 * L13, L14 (11j2c1): a recorded round worked out at its stated price, as its check works it out, from what it records
 * but its counts: each purchase's shares, each conversion's price and shares, the pool against its target and the plan's
 * total that gives it, each earlier series' conversion price, and the pre-money the price implies. So the page can show
 * each beside the count the closing papers give, and never fill one in (notes/plan-2.0.md, section 2). `event` is the
 * round or one of its later closings (L12). Every event before the round is built first, so one refused refuses this.
 */
export function workOutRecordedRound(value: unknown, event: string, path = "ledger"): WorkedOutRound {
  const ledger = readLedger(value, path);
  const named = ledger.events.findIndex((ev) => ev.id === event);
  const ev = ledger.events[named];
  if (!ev || (ev.type !== "recorded_round" && ev.type !== "later_closing")) {
    throw new InputError(`${path}.events`, `${event} isn't a recorded round or a later closing in the ledger (L12, L13)`);
  }
  const round = ev.type === "later_closing" ? ev.round : event;
  const i = ledger.events.findIndex((x) => x.id === round && x.type === "recorded_round");
  if (i < 0 || i > named) throw new InputError(`${path}.events[${named}].round`, `${String(round)} isn't a recorded round before ${event} (L12)`);
  const builder = new Builder(ledger, path);
  for (let k = 0; k < i; k++) builder.apply(ledger.events[k]!, k);
  return builder.workOut(ledger.events[i]!, i);
}

/**
 * L2: the cap table as of a date: every event up to and including the last one dated on or before it, undated ones
 * among them, with grants past their expiry out (L18) and the warnings that depend on the date, `grant_past_expiry`
 * and `note_past_maturity` (L17), and since 11l1 each class's authorized shares (L16). The whole ledger is read
 * first, so a refusal after the date still refuses it.
 */
export function ledgerAsOf(value: unknown, asOf: string, path = "ledger"): LedgerAsOf {
  dayNumber(asOf, "asOf");
  buildLedger(value, path);
  const ledger = readLedger(value, path);
  let last = -1;
  ledger.events.forEach((ev, i) => {
    if (typeof ev.date === "string" && ev.date <= asOf) last = i;
  });
  const builder = new Builder(ledger, path);
  for (let i = 0; i <= last; i++) builder.apply(ledger.events[i]!, i);
  const warnings = builder.asOf(asOf);
  return {
    asOf, event: last < 0 ? null : (ledger.events[last]!.id as string), capTable: builder.snapshot(), warnings, issueOrder: builder.issueOrder(),
    authorized: builder.authorizedShares(),
  };
}
