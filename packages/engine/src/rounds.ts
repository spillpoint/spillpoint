// Building a company's cap tables from its rounds (M4): shares issued, a
// percentage issue, the option pool, grants, warrants (M5d), SAFEs and notes
// as they're issued, and priced rounds, from founding or from a starting cap
// table (R31, 0.5.0). Each event yields the cap table after it, in the
// same model an exit runs on.
//
// A priced round works out its price, new shares and pool top-up (M4c), the
// SAFEs it converts and its pro-rata entitlements (M4d), the anti-dilution
// adjustment it triggers (M4e), who converts under pay-to-play (M4f), and the
// notes it converts (M4g). A combination no case settles yet is refused,
// never skipped: a round priced without it would look right and be wrong.
//
// The reference calculator solves a round by trying every branch (topped up
// or not, cap or discount, anti-dilution triggered or not) and keeping the one
// that is consistent. The engine decides each branch by its own rule and
// solves once, in closed form.

import type { Decimal } from "decimal.js";

import { D, ONE, ZERO, halfUp, roundDown, strikeInName } from "./decimal.ts";
import { InputError, NoAnswerError, unsupportedTerm } from "./errors.ts";
import { dayNumber } from "./dates.ts";
import { array, notNegative, object, onlyKnownFields, ownWholeCompany, positive, readNote, readSafe, readSecurity, readStartingTable, text, wholeShares } from "./input.ts";
import type { CapTable, ConversionGroup, Holder, Note, Position, PreferredSeries, Safe, Security } from "./model.ts";
import { possessive } from "./words.ts";

type Json = Record<string, unknown>;

/** A SAFE's conversion in a round (R4, R5, R24). */
export interface SafeConversion {
  safe: string;
  holder: string;
  /** Whether it converted at its cap price or its discount price. */
  method: "cap" | "discount";
  /** For a pre-money SAFE at its cap: its Company Capitalization, with this round's pool increase (R24). */
  companyCapitalization: Decimal | null;
  conversionPrice: Decimal;
  shares: Decimal;
  /** The series it converted into, "… (from SAFEs)". */
  series: string;
}

/** A note's conversion in a round (R23). */
export interface NoteConversion {
  note: string;
  holder: string;
  principal: Decimal;
  /** Simple interest, Actual/365, from the issue date to the round's date. */
  interest: Decimal;
  amountConverting: Decimal;
  conversionBase: Note["conversionBase"];
  /** The share count its pre-money cap divides by, just before the round (X10's conversion_base). */
  baseShares: Decimal;
  /** Whether it converted at its cap price or its discount price. */
  method: "cap" | "discount";
  conversionPrice: Decimal;
  shares: Decimal;
  /** The series it converted into, "… (from notes)". */
  series: string;
}

/** A pro-rata investor's entitlement in a round (R6). */
export interface ProRata {
  holder: string;
  /** Its share of the pro-rata base, as a fraction. */
  preRoundShare: Decimal;
  /** The most it may buy as pro-rata. */
  entitlement: Decimal;
  /** What it marked as pro-rata, its pro-rata lines together. */
  amountInvested: Decimal;
}

/** A series' anti-dilution adjustment in a down round (R7–R10, R15). */
export interface AntiDilutionAdjustment {
  series: string;
  rule: "broad_based" | "narrow_based" | "full_ratchet";
  /** The conversion price before the round. */
  cp1: Decimal;
  /** The adjusted conversion price before R9's rounding, when the round rounds it; otherwise null. */
  cp2Unrounded: Decimal | null;
  /** The adjusted conversion price. A full ratchet's is the round's price. */
  cp2: Decimal;
  /** The weighted-average formula's A, B and C (null for a full ratchet, which has none but C). */
  a: Decimal | null;
  b: Decimal | null;
  c: Decimal;
  /** Original issue price ÷ CP2. */
  newConversionRatio: Decimal;
  /**
   * With SAFEs or notes converting in the round (R25; 0.3.0): each piece, the new money first, at the price it
   * was issued at; whether it counted against the series; and, for a conversion counted in the series' A instead
   * (exempt, or issued before the series), its shares there. Null when nothing converts.
   */
  pieces: AntiDilutionPiece[] | null;
}

/** One piece of a round, as one series' anti-dilution saw it (R25). */
export interface AntiDilutionPiece {
  /** The round's new money, or a SAFE or note converting in it (the naming review, item 12). */
  kind: "new_money" | "safe" | "note";
  /** The SAFE's or note's id; null for the new money. */
  id: string | null;
  /** The price it was issued at: the round's price for the new money, the conversion price for a SAFE or note. */
  price: Decimal;
  /** It was priced below the series' conversion price, so it counted in B and C. */
  counted: boolean;
  /** For a conversion counted in the series' A instead (exempt, or issued before the series): its shares there. */
  inA: Decimal | null;
}

/** One holder's outcome in one series named by a pay-to-play (R18, R20). */
export interface PayToPlaySeries {
  series: string;
  shares: Decimal;
  /** What it keeps as preferred. */
  kept: Decimal;
  converted: Decimal;
  /** Common shares for what converted, at the series' ratio, rounded down (R3). */
  commonReceived: Decimal;
}

/** One holder of the series a pay-to-play names (R17, R20, R22). */
export interface PayToPlayHolder {
  holder: string;
  /** Its shares of the named series, as converted and combined. */
  asConvertedShares: Decimal;
  /** Its share of all the named series' shares, as a fraction. */
  share: Decimal;
  /** Its pro-rata of the amount offered: what it must buy to keep its preferred. */
  required: Decimal;
  /** Everything it invests in the round. */
  invested: Decimal;
  /** invested ÷ required, at most 1. */
  fractionBought: Decimal;
  participates: boolean;
  series: PayToPlaySeries[];
}

/** A round's pay-to-play (C11): its terms, and who keeps and who converts. */
export interface PayToPlay {
  series: string[];
  offeredAmount: Decimal;
  /** Common shares per preferred share, for each named series. */
  conversionRatios: { series: string; ratio: Decimal }[];
  partialParticipation: "convert_all" | "convert_proportionally";
  /** R19: whether the round is priced on the cap table after the conversion. */
  pricedAfterConversion: boolean;
  holders: PayToPlayHolder[];
}

/** What a priced round worked out. */
export interface RoundDetails {
  /** Exact in arithmetic; held to 40 significant digits (E14). At a stated price (R32), the price given. */
  price: Decimal;
  /**
   * The pre-money valuation: the round's own, or at a stated price the one the price implies (R32, 1.1.0), the price ×
   * the post-money fully diluted shares the round is priced on, less the new money.
   */
  preMoney: Decimal;
  postMoneyValuation: Decimal;
  preRoundFullyDiluted: Decimal;
  /** The post-money fully diluted shares the price is set on, with new shares and the pool as fractions (R3). */
  postMoneyFullyDilutedSolved: Decimal;
  /** The post-money SAFEs' Company Capitalization (R4), if any converted. */
  companyCapitalization: Decimal | null;
  safeConversions: SafeConversion[];
  noteConversions: NoteConversion[];
  proRata: ProRata[];
  /** Each series the round adjusts, in the order the cap table lists them. */
  antiDilution: AntiDilutionAdjustment[];
  /** The round's pay-to-play, if it has one. */
  payToPlay: PayToPlay | null;
  /** Each investor's new shares, one issuance per holder (R3). */
  newShares: { holder: string; shares: Decimal }[];
  poolTopUp: Decimal;
  /** The fully diluted shares after the round, as actually issued. */
  postMoneyFullyDilutedActual: Decimal;
}

export type EventDetails =
  | { kind: "start" | "issue" | "grant_options" | "issue_warrants" | "safes" | "notes" }
  | { kind: "issue_percent"; sharesIssued: Decimal; basisShares: Decimal }
  | { kind: "create_pool"; poolCreated: Decimal; basisShares: Decimal }
  | ({ kind: "priced_round" } & RoundDetails);

export interface CapTableAfterEvent {
  /** The event's id. */
  event: string;
  date: string | null;
  /**
   * The cap table after the event, with the SAFEs and notes issued and not yet converted as its unconvertedSafes and
   * unconvertedNotes, left out when there are none: where an exit on it reads them (the naming review, item 10).
   */
  capTable: CapTable;
  details: EventDetails;
}

/**
 * A share count computed at 40 digits, rounded down (SPEC, Rounding). A count
 * that is whole in exact arithmetic can come out a hair under it (463,999.99…
 * for 464,000), so a count within 10^-20 of a whole number is that whole
 * number (E19). No real count sits that close to a whole number without
 * being one.
 */
const WHOLE_TIE = new D("1e-20");
export function roundDownShares(count: Decimal): Decimal {
  const nearest = count.toDecimalPlaces(0, D.ROUND_HALF_UP);
  return nearest.minus(count).abs().lt(WHOLE_TIE) ? nearest : count.floor();
}

/** The company as the events build it. A ledger (L1) builds on the same one (`ledger.ts`). */
export class Company {
  readonly holders: Holder[];
  readonly securities: Security[] = [];
  readonly positions: Position[] = [];
  seniority: string[][] = [];
  /** Only a starting table brings any (R31): no event creates one. */
  conversionGroups: ConversionGroup[] = [];
  unissuedPool: Decimal = ZERO;
  safes: Safe[] = [];
  notes: Note[] = [];
  /**
   * Which event first issued each series, SAFE and note, by index (the 0.3.0 plan's answer 3d). A starting table's
   * are ranked below 0, in the order it gives (R31).
   */
  order = new Map<string, number>();

  constructor(holders: Holder[]) {
    this.holders = holders;
  }

  security(id: string): Security | undefined {
    return this.securities.find((s) => s.id === id);
  }

  /** A copy to try something on: its positions are its own; its securities are the same objects. */
  clone(): Company {
    const copy = new Company(this.holders);
    copy.securities.push(...this.securities);
    copy.positions.push(...this.positions.map((p) => ({ ...p })));
    copy.seniority = this.seniority.map((t) => [...t]);
    copy.conversionGroups = this.conversionGroups;
    copy.unissuedPool = this.unissuedPool;
    copy.safes = [...this.safes];
    copy.notes = [...this.notes];
    copy.order = this.order;
    return copy;
  }

  issue(holder: string, security: string, shares: Decimal, path: string): void {
    if (!this.holders.some((h) => h.id === holder)) throw new InputError(path, `unknown holder ${holder}`);
    if (shares.isZero()) return;
    const at = this.positions.find((p) => p.holder === holder && p.security === security);
    if (at) at.shares = at.shares.plus(shares);
    else this.positions.push({ holder, security, shares });
  }

  sharesOf(security: string): Decimal {
    return this.positions.filter((p) => p.security === security).reduce((sum, p) => sum.plus(p.shares), ZERO);
  }

  /** A security's shares as common: preferred at its conversion ratio, a warrant for preferred at its series' (R29), the rest one for one. */
  asConverted(s: Security): Decimal {
    const shares = this.sharesOf(s.id);
    if (s.kind === "preferred") return shares.times(s.conversionRatio);
    if (s.kind === "warrant" && s.underlying !== "common") {
      const series = this.security(s.underlying) as PreferredSeries;
      return shares.times(series.conversionRatio);
    }
    return shares;
  }

  /** Issued stock as converted, issued options and warrants (R29): the fully diluted count without the unissued pool or SAFEs. */
  outstandingAsConverted(): Decimal {
    return this.securities.reduce((sum, s) => sum.plus(this.asConverted(s)), ZERO);
  }

  snapshot(): CapTable {
    return {
      holders: this.holders.map((h) => ({ ...h })),
      securities: this.securities.map((s) => ({ ...s })),
      seniority: this.seniority.map((t) => [...t]),
      conversionGroups: this.conversionGroups.map((g) => ({ ...g, series: [...g.series] })),
      positions: this.positions.filter((p) => !p.shares.isZero()).map((p) => ({ ...p })),
      unissuedPool: this.unissuedPool,
      // SAFEs not yet converted, which an exit on this table pays (C2, C8). Left out when there are none.
      ...(this.safes.length > 0 ? { unconvertedSafes: this.safes.map((f) => ({ ...f })) } : {}),
      ...(this.notes.length > 0 ? { unconvertedNotes: this.notes.map((n) => ({ ...n })) } : {}),
    };
  }
}

// ---------- reading ----------

const INPUT_FIELDS = ["case", "description", "holders", "events", "exit"] as const;
export const COMMON_EVENT_FIELDS = ["id", "date", "type"];
export const EVENT_FIELDS: Record<string, readonly string[]> = {
  start: ["cap_table", "issue_order"],
  issue: ["security", "issues"],
  issue_percent: ["security", "holder", "percent"],
  safes: ["safes"],
  notes: ["notes"],
  create_pool: ["percent"],
  grant_options: ["grants"],
  issue_warrants: ["warrants"],
  priced_round: [
    "series", "pre_money", "price_per_share", "investments", "pool_target_unissued_percent_post", "seniority", "convert_safes", "convert_notes",
    "pay_to_play", "anti_dilution_shares_in_post", "anti_dilution_include_unissued_pool_in_a", "anti_dilution_cp2_rounding",
    "pro_rata_base_includes_unissued_pool", "anti_dilution_exempts_conversions",
  ],
};

function bool(value: unknown, fallback: boolean, path: string): boolean {
  if (value == null) return fallback;
  if (typeof value !== "boolean") throw new InputError(path, "expected true or false");
  return value;
}

/** A percentage strictly between 0 and 100, as a fraction. */
function fraction(value: unknown, path: string, allowZero = false): Decimal {
  const p = notNegative(value, path);
  if ((!allowZero && p.isZero()) || p.gte(100)) throw new InputError(path, allowZero ? "must be at least 0 and below 100" : "must be above 0 and below 100");
  return p.div(100);
}

/** Adds the security an event names, or checks it against the one already there. */
/**
 * Cumulative dividends on a series issued outside a priced round, by an
 * `issue` event, are refused until a case settles when they accrue. A priced
 * round's series takes them under R30; an exit on a cap table given in full
 * takes them too (X2, X5).
 */
function noDividendsInRounds(value: unknown, path: string): void {
  if (value != null && typeof value === "object" && (value as Json).cumulative_dividend != null) {
    throw unsupportedTerm(
      "cumulative_dividend_in_rounds", `${path}.cumulative_dividend`, "Cumulative dividends on a series issued outside a priced round",
    );
  }
}

/**
 * R30: cumulative dividends on a priced round's series accrue from the round's
 * date. The series its SAFEs and notes convert into ("… (from SAFEs)", "…
 * (from notes)") are built from the round's series, so they carry the same
 * terms from the same date, each on its own issue price (its conversion
 * price), as their preference already is.
 */
export function roundSeries(ev: Json, path: string): Json {
  const series = object(ev.series, `${path}.series`);
  if (series.cumulative_dividend == null) return series;
  const at = `${path}.series.cumulative_dividend`;
  const d = object(series.cumulative_dividend, at);
  if (d.accrual_start != null) throw new InputError(`${at}.accrual_start`, "a round's dividends accrue from the round's date; leave accrual_start out");
  if (ev.date == null) {
    throw new InputError(`${path}.date`, `${text(series.name, `${path}.series.name`)} accrues cumulative dividends from the round's date, so the round needs a date`);
  }
  dayNumber(ev.date, `${path}.date`);
  return { ...series, cumulative_dividend: { ...d, accrual_start: ev.date } };
}

export function ensureSecurity(company: Company, value: unknown, path: string): Security {
  noDividendsInRounds(value, path);
  const s = readSecurity(value, path);
  const existing = company.security(s.id);
  if (existing) {
    if (existing.kind !== s.kind) throw new InputError(`${path}.kind`, `${s.id} is already a ${existing.kind} security`);
    return existing;
  }
  company.securities.push(s);
  return s;
}


/**
 * SPEC, Tiers: every preferred series in exactly one tier, and nothing else in
 * any. R28: a round's seniority may leave out the series its SAFEs and notes
 * convert into, which then rank alongside the round's new series. Which of
 * those exist depends on the round's own numbers (two SAFEs at two prices make
 * two series), so an input written before the round is built can't always
 * name them. Seniority that lists them works as before.
 */
export function readSeniority(company: Company, value: unknown, path: string, round?: { series: string; conversions: string[] }): string[][] {
  const tiers = array(value, path).map((tier, i) => array(tier, `${path}[${i}]`).map((v, j) => text(v, `${path}[${i}][${j}]`)));
  const withNew = round ? tiers.find((tier) => tier.includes(round.series)) : undefined;
  if (round && withNew) withNew.push(...round.conversions.filter((id) => !tiers.flat().includes(id)));
  const listed = tiers.flat();
  for (const id of listed) {
    if (company.security(id)?.kind !== "preferred") throw new InputError(path, `${id} is not a preferred series`);
  }
  for (const s of company.securities) {
    if (s.kind !== "preferred") continue;
    const count = listed.filter((id) => id === s.id).length;
    if (count !== 1) throw new InputError(path, `${s.id} must appear in exactly one tier (it appears ${count} times)`);
  }
  return tiers;
}

// ---------- the events ----------

/**
 * R31, C17: a starting cap table, the company as it stands, which later events build on as on the table after any
 * other event. A carve-out is a term of the sale, so the table may not carry one (C6). Its SAFEs and notes may still
 * convert in a later round, so the setups only a sale refuses are left to the round. The order its series, SAFEs and
 * notes were issued in, which R25's "issued before the series" rule uses, is given beside it, earliest first. With none
 * given, its SAFEs and notes count as issued after its series, since they usually bridge to the next round.
 */
export function startEvent(company: Company, ev: Json, path: string): EventDetails {
  const at = `${path}.cap_table`;
  if (object(ev.cap_table, at).carve_out != null) {
    throw new InputError(`${at}.carve_out`, "a starting cap table may not carry a carve-out: that's a term of the sale, given on the exit (C6)");
  }
  const table = readStartingTable(ev.cap_table, at);
  table.holders.forEach((h, i) => {
    const listed = company.holders.find((x) => x.id === h.id);
    if (!listed) throw new InputError(`${at}.holders[${i}].id`, `${h.id} isn't listed in the company's holders`);
    if (listed.name !== h.name) throw new InputError(`${at}.holders[${i}].name`, `${h.id} is ${listed.name} in the company's holders`);
  });
  company.securities.push(...table.securities);
  company.positions.push(...table.positions.map((p) => ({ ...p })));
  company.seniority = table.seniority.map((t) => [...t]);
  company.conversionGroups = table.conversionGroups;
  company.unissuedPool = table.unissuedPool;
  company.safes = [...(table.unconvertedSafes ?? [])];
  company.notes = [...(table.unconvertedNotes ?? [])];

  const convertibles = [...company.safes.map((f) => f.id), ...company.notes.map((n) => n.id)];
  const ranked = [...table.securities.filter((s) => s.kind === "preferred").map((s) => s.id), ...convertibles];
  let rank: Map<string, number>;
  if (ev.issue_order == null) {
    rank = new Map(ranked.map((id) => [id, convertibles.includes(id) ? 1 : 0]));
  } else {
    const given = array(ev.issue_order, `${path}.issue_order`).map((v, i) => text(v, `${path}.issue_order[${i}]`));
    const same = given.length === ranked.length && [...given].sort().every((id, i) => id === [...ranked].sort()[i]);
    if (!same) {
      throw new InputError(`${path}.issue_order`, `must list each preferred series, SAFE and note in the starting table once: ${[...ranked].sort().join(", ")}`);
    }
    rank = new Map(given.map((id, k) => [id, k]));
  }
  // Ranks within this first event, all below 0: the events after it number from 1.
  const top = Math.max(0, ...rank.values()) + 1;
  for (const [id, r] of rank) company.order.set(id, r - top);
  return { kind: "start" };
}

export function issueEvent(company: Company, ev: Json, path: string): EventDetails {
  const s = ensureSecurity(company, ev.security, `${path}.security`);
  array(ev.issues, `${path}.issues`).forEach((v, i) => {
    const p = object(v, `${path}.issues[${i}]`);
    onlyKnownFields(p, ["holder", "shares"], `${path}.issues[${i}]`);
    company.issue(text(p.holder, `${path}.issues[${i}].holder`), s.id, wholeShares(p.shares, `${path}.issues[${i}].shares`), `${path}.issues[${i}].holder`);
  });
  return { kind: "issue" };
}

/**
 * R1: enough shares that the holder owns the percentage of all issued stock
 * immediately after. x ÷ (N + x) = p, so x = p·N ÷ (1 − p), rounded down. N
 * counts issued stock as converted, not options, warrants (counted like
 * options, R29), the pool or SAFEs.
 */
export function issuePercentEvent(company: Company, ev: Json, path: string): EventDetails {
  const s = ensureSecurity(company, ev.security, `${path}.security`);
  const p = fraction(ev.percent, `${path}.percent`);
  const basis = company.securities
    .filter((x) => x.kind !== "option" && x.kind !== "warrant")
    .reduce((sum, x) => sum.plus(company.asConverted(x)), ZERO);
  const shares = roundDownShares(p.times(basis).div(ONE.minus(p)));
  company.issue(text(ev.holder, `${path}.holder`), s.id, shares, `${path}.holder`);
  return { kind: "issue_percent", sharesIssued: shares, basisShares: basis };
}

/**
 * R2: a pool of the percentage of fully diluted shares after it's created:
 * issued stock as converted, issued options, and the pool. P ÷ (N + P) = p,
 * so P = p·N ÷ (1 − p), rounded down. SAFEs are left out.
 */
export function createPoolEvent(company: Company, ev: Json, path: string): EventDetails {
  const p = fraction(ev.percent, `${path}.percent`);
  const basis = company.outstandingAsConverted();
  const size = roundDownShares(p.times(basis).div(ONE.minus(p)));
  company.unissuedPool = company.unissuedPool.plus(size);
  return { kind: "create_pool", poolCreated: size, basisShares: basis };
}

/** R14: one option class per strike, named for it ("Options ($0.10 strike)"), its id the strike as written (`options_0.1`). */
export function optionSecurity(strike: Decimal): Json {
  return { id: `options_${strike.toString()}`, name: `Options ($${strikeInName(strike)} strike)`, kind: "option", strike: strike.toString() };
}

/** C15: one warrant security per underlying and strike. */
export function warrantSecurityId(underlying: string, strike: Decimal): string {
  return `warrants_${underlying}_${strike.toString()}`;
}

/** R14: grants come out of the unissued pool, one option class per strike. */
function grantOptionsEvent(company: Company, ev: Json, path: string): EventDetails {
  array(ev.grants, `${path}.grants`).forEach((v, i) => {
    const at = `${path}.grants[${i}]`;
    const g = object(v, at);
    onlyKnownFields(g, ["holder", "shares", "strike"], at);
    const strike = notNegative(g.strike, `${at}.strike`);
    const shares = wholeShares(g.shares, `${at}.shares`);
    const { id } = ensureSecurity(company, optionSecurity(strike), at);
    if (shares.gt(company.unissuedPool)) {
      throw new InputError(`${at}.shares`, `a grant of ${count(shares)} options is more than the ${count(company.unissuedPool)} left in the unissued pool`);
    }
    company.unissuedPool = company.unissuedPool.minus(shares);
    company.issue(text(g.holder, `${at}.holder`), id, shares, `${at}.holder`);
  });
  return { kind: "grant_options" };
}

/**
 * R29: warrants issued, one warrant security per underlying and strike (C15).
 * NVCA's "Option" includes warrants, and so does the YC SAFE's "Options", so
 * every count that includes issued options includes them: they are positions
 * like options, and Company.outstandingAsConverted counts them. They aren't
 * drawn from the option pool. Issuing them never triggers anti-dilution: NVCA's
 * Exempted Securities cover warrants issued to lenders and equipment lessors.
 */
export function issueWarrantsEvent(company: Company, ev: Json, path: string): EventDetails {
  array(ev.warrants, `${path}.warrants`).forEach((v, i) => {
    const at = `${path}.warrants[${i}]`;
    const w = object(v, at);
    onlyKnownFields(w, ["holder", "shares", "strike", "underlying"], at);
    const strike = notNegative(w.strike, `${at}.strike`);
    const shares = wholeShares(w.shares, `${at}.shares`);
    const underlying = text(w.underlying, `${at}.underlying`);
    const series = underlying === "common" ? null : company.security(underlying);
    if (underlying !== "common" && series?.kind !== "preferred") {
      throw new InputError(`${at}.underlying`, `${underlying} is not common or a preferred series issued before these warrants`);
    }
    const what = series ? series.name : "Common Stock";
    const id = warrantSecurityId(underlying, strike);
    ensureSecurity(
      company,
      { id, name: `Warrants for ${what} ($${strikeInName(strike)} strike)`, kind: "warrant", strike: strike.toString(), underlying },
      at,
    );
    company.issue(text(w.holder, `${at}.holder`), id, shares, `${at}.holder`);
  });
  return { kind: "issue_warrants" };
}

/** Two prices or amounts held to 40 digits that are the same in exact arithmetic: within one part in 10^30 (E14). */
function nearlyEqual(a: Decimal, b: Decimal): boolean {
  return a.minus(b).abs().lte(new D("1e-30").times(D.max(ONE, b.abs())));
}

/**
 * R9's toggle: the adjusted conversion price to the nearest step, half up,
 * as the NVCA model charter computes it to the nearest one-hundredth of a
 * cent. A price exactly halfway in exact arithmetic can be a hair either side
 * at 40 digits, so within one part in 10^30 of halfway counts as halfway.
 */
export function roundHalfUp(price: Decimal, step: Decimal): Decimal {
  const steps = price.div(step);
  const half = steps.floor().plus("0.5");
  return (nearlyEqual(steps, half) ? half : steps).toDecimalPlaces(0, D.ROUND_HALF_UP).times(step);
}

/** "1,100,000": a share count, for messages. Half-up, 20 places first (E10). */
function count(shares: Decimal): string {
  return halfUp(shares, 0).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** "$1,234,567.89", for messages. Half-up, 20 places first (E10). */
function usd(amount: Decimal): string {
  const [whole, cents] = halfUp(amount, 2).toFixed(2).split(".") as [string, string];
  return `$${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${cents}`;
}

const PAY_TO_PLAY_FIELDS = ["series", "offered_amount", "conversion_ratio", "priced_after_conversion", "partial_participation"] as const;

/**
 * Pay-to-play (SPEC, Pay-to-play): the round offers one amount to the
 * holders of the series it names. A holder's pro-rata is its share of those
 * series' shares, as converted and combined, × that amount: one total
 * requirement per holder (R17, R22), not R6's share of the whole company. A
 * holder whose total investment in the round is at least that keeps its
 * preferred. One that invests less converts all its preferred of the named
 * series to common, or under the toggle only the fraction it didn't buy,
 * keeping floor(shares × fraction bought) of each series (R20). Each series
 * converts at its own ratio, common shares per preferred share, rounded down
 * (R18, R22), into the company's one common class.
 */
function planPayToPlay(company: Company, value: unknown, investments: { holder: string; amount: Decimal }[], path: string): PayToPlay {
  const terms = object(value, path);
  onlyKnownFields(terms, PAY_TO_PLAY_FIELDS, path);
  const listed = array(terms.series, `${path}.series`).map((v, i) => text(v, `${path}.series[${i}]`));
  if (listed.length === 0) throw new InputError(`${path}.series`, "name at least one series");
  listed.forEach((id, i) => {
    if (company.security(id)?.kind !== "preferred") throw new InputError(`${path}.series[${i}]`, `${id} is not an existing preferred series`);
    if (listed.indexOf(id) !== i) throw new InputError(`${path}.series[${i}]`, `${id} is listed twice`);
  });

  // One ratio for one series, or one per series (R22).
  const given = terms.conversion_ratio;
  let conversionRatios: PayToPlay["conversionRatios"];
  if (given != null && typeof given === "object" && !Array.isArray(given)) {
    const byId = given as Json;
    if (Object.keys(byId).length !== listed.length || !listed.every((id) => id in byId)) {
      throw new InputError(`${path}.conversion_ratio`, "give a ratio for each series the pay-to-play names, and only for those");
    }
    conversionRatios = listed.map((id) => ({ series: id, ratio: positive(byId[id], `${path}.conversion_ratio.${id}`) }));
  } else {
    if (listed.length !== 1) throw new InputError(`${path}.conversion_ratio`, "a pay-to-play on several series needs a ratio for each series (R22)");
    conversionRatios = [{ series: listed[0]!, ratio: positive(given, `${path}.conversion_ratio`) }];
  }
  const partial = terms.partial_participation ?? "convert_all";
  if (partial !== "convert_all" && partial !== "convert_proportionally") {
    throw new InputError(`${path}.partial_participation`, "must be convert_all or convert_proportionally");
  }
  if (company.securities.filter((s) => s.kind === "common").length !== 1) {
    throw new InputError(path, "pay-to-play converts preferred into the company's common stock, so it needs exactly one common class");
  }
  const offered = positive(terms.offered_amount, `${path}.offered_amount`);

  const invested = new Map<string, Decimal>();
  for (const inv of investments) invested.set(inv.holder, (invested.get(inv.holder) ?? ZERO).plus(inv.amount));
  // The holders in the order they first appear in the named series.
  const holderIds: string[] = [];
  for (const id of listed) {
    for (const p of company.positions) {
      if (p.security === id && !p.shares.isZero() && !holderIds.includes(p.holder)) holderIds.push(p.holder);
    }
  }
  const held = (holder: string, id: string) => company.positions.find((p) => p.holder === holder && p.security === id)?.shares ?? ZERO;
  const asConverted = new Map(holderIds.map((h) => [h, listed.reduce((sum, id) => sum.plus(held(h, id).times((company.security(id) as PreferredSeries).conversionRatio)), ZERO)]));
  const total = [...asConverted.values()].reduce((sum, n) => sum.plus(n), ZERO);

  const holders = holderIds.map((holder): PayToPlayHolder => {
    const share = asConverted.get(holder)!.div(total);
    const required = offered.times(share);
    const paid = invested.get(holder) ?? ZERO;
    // R22: it takes its pro-rata if it invests at least the requirement; equal in exact arithmetic counts (E14).
    const participates = paid.gte(required) || nearlyEqual(paid, required);
    const fractionBought = participates ? ONE : paid.div(required);
    const series = conversionRatios
      .filter(({ series: id }) => !held(holder, id).isZero())
      .map(({ series: id, ratio }): PayToPlaySeries => {
        const shares = held(holder, id);
        const kept = participates ? shares : partial === "convert_proportionally" ? roundDownShares(shares.times(fractionBought)) : ZERO;
        const converted = shares.minus(kept);
        return { series: id, shares, kept, converted, commonReceived: roundDownShares(converted.times(ratio)) };
      });
    return { holder, asConvertedShares: asConverted.get(holder)!, share, required, invested: paid, fractionBought, participates, series };
  });
  return {
    series: listed,
    offeredAmount: offered,
    conversionRatios,
    partialParticipation: partial,
    pricedAfterConversion: bool(terms.priced_after_conversion, true, `${path}.priced_after_conversion`),
    holders,
  };
}

/** R18: what each holder didn't keep becomes common, losing the preference and every other preferred right. */
function applyPayToPlay(company: Company, payToPlay: PayToPlay, path: string): void {
  const common = company.securities.find((s) => s.kind === "common")!;
  for (const h of payToPlay.holders) {
    for (const b of h.series) {
      if (b.converted.isZero()) continue;
      const at = company.positions.findIndex((p) => p.holder === h.holder && p.security === b.series);
      if (b.kept.isZero()) company.positions.splice(at, 1);
      else company.positions[at] = { ...company.positions[at]!, shares: b.kept };
      company.issue(h.holder, common.id, b.commonReceived, path);
    }
  }
}

/**
 * A priced round (SPEC, Rounds). Price = post-money valuation ÷ post-money
 * fully diluted shares, which count the stock and options outstanding, the
 * unissued pool at its target, the SAFEs converting, and the new shares. The
 * pool top-up and the SAFEs sit in the pre-money, so they dilute only the
 * existing holders.
 *
 * Each SAFE converts at the lower of its cap price and its discount price:
 * - a post-money SAFE's cap price is its cap ÷ Company Capitalization (R4):
 *   the stock and options outstanding and the pool as it stood before the
 *   round, with the post-money SAFEs counted inside it, so
 *   CC = (O + U) ÷ (1 − Σ purchase ÷ cap);
 * - a pre-money SAFE's is its cap ÷ the stock and options outstanding and
 *   the pool including this round's increase, with no SAFE or note (R24);
 * - the discount price is the round price × (1 − discount).
 *
 * A round priced below a series' conversion price adjusts it, by the
 * series' own rule (SPEC, Anti-dilution):
 * - weighted average: CP2 = CP1 × (A + B) ÷ (A + C). Broad-based A counts the
 *   stock and options outstanding as converted, before the round, and the
 *   unissued pool only under the toggle (R7); narrow-based A counts the
 *   preferred only (R15). B = what the new shares paid ÷ CP1, C = the new
 *   shares, both as actually issued (R8);
 * - full ratchet: CP2 = the round's price.
 * The adjustment shares count in the post-money fully diluted shares the
 * round is priced on, from the new shares as fractions (R10), unless the
 * round says otherwise; CP2 is exact unless the round rounds it (R9).
 *
 * The reference calculator tries every combination of those choices and of
 * the top-up and keeps the consistent one. The engine settles them by rule
 * instead: it solves the round for its current choices, re-decides each
 * SAFE by comparing its two prices at that solution, each series' adjustment
 * by whether the price is below its conversion price, and the top-up by R16
 * (judged without a top-up), until nothing changes. For fixed choices the
 * share count is a straight line in the post-money count x, so each solve is
 * one division.
 *
 * Under pay-to-play, who converts is settled first, from what each holder
 * invests. The conversion takes effect just before closing, so the round is
 * priced on the cap table after it, unless the round says before (R19).
 * Either way anti-dilution sees the table after it: holders who convert get
 * no adjustment, and A counts what remains (R21).
 */
export function pricedRoundEvent(company: Company, ev: Json, path: string): EventDetails {
  const investments = array(ev.investments, `${path}.investments`).map((v, i) => {
    const at = `${path}.investments[${i}]`;
    const inv = object(v, at);
    onlyKnownFields(inv, ["holder", "amount", "pro_rata"], at);
    return { holder: text(inv.holder, `${at}.holder`), amount: positive(inv.amount, `${at}.amount`), proRata: bool(inv.pro_rata, false, `${at}.pro_rata`) };
  });

  const convertSafes = bool(ev.convert_safes, true, `${path}.convert_safes`);
  const convertNotes = bool(ev.convert_notes, false, `${path}.convert_notes`);
  const safes = convertSafes ? company.safes : [];
  const notes = convertNotes ? company.notes : [];
  const postSafes = safes.filter((f) => f.postMoneyCap !== null);

  // Pay-to-play (R17–R22). In a pay-to-play round its requirement takes the
  // place of pro-rata (R6), so nothing there is marked pro-rata. SAFEs and
  // notes converting in it see the cap table the round is priced on (R19,
  // the 0.3.0 plan's answer 4; case 17i): a SAFE's Company Capitalization and
  // a note's base count it after the conversion, or before it under R19's
  // toggle, so they and the new investors see one share count.
  const payToPlay = ev.pay_to_play == null ? null : planPayToPlay(company, ev.pay_to_play, investments, `${path}.pay_to_play`);
  const proRataLine = investments.findIndex((inv) => inv.proRata);
  if (payToPlay && proRataLine >= 0) {
    const { holder, amount } = investments[proRataLine]!;
    throw new InputError(
      `${path}.investments[${proRataLine}].pro_rata`,
      `${possessive(company.holders.find((h) => h.id === holder)?.name ?? holder)} ${usd(amount)} is marked pro-rata, but in a pay-to-play round the ` +
        "pay-to-play requirement takes the place of pro-rata. Enter it as an ordinary investment in the same round.",
    );
  }
  // R19 and R21: the table after the conversion, for anti-dilution, and for the price unless the round says before.
  const afterConversion = payToPlay ? company.clone() : company;
  if (payToPlay) applyPayToPlay(afterConversion, payToPlay, `${path}.pay_to_play`);
  if (payToPlay?.pricedAfterConversion) applyPayToPlay(company, payToPlay, `${path}.pay_to_play`);
  const adjustmentInPost = bool(ev.anti_dilution_shares_in_post, true, `${path}.anti_dilution_shares_in_post`);
  const poolInA = bool(ev.anti_dilution_include_unissued_pool_in_a, false, `${path}.anti_dilution_include_unissued_pool_in_a`);
  const poolInProRataBase = bool(ev.pro_rata_base_includes_unissued_pool, false, `${path}.pro_rata_base_includes_unissued_pool`);
  const rounding = ev.anti_dilution_cp2_rounding ?? "exact";
  if (!["exact", "0.0001", "0.01"].includes(rounding as string)) {
    throw new InputError(`${path}.anti_dilution_cp2_rounding`, "must be exact, 0.0001 or 0.01");
  }

  const series = roundSeries(ev, path);
  const seriesId = text(series.id, `${path}.series.id`);
  const seriesName = text(series.name, `${path}.series.name`);
  if (company.security(seriesId)) throw new InputError(`${path}.series.id`, `${seriesId} already exists`);
  if (series.kind !== "preferred") throw new InputError(`${path}.series.kind`, "a priced round sells a preferred series");

  // R32 (1.1.0): a round gives its pre-money, or its price per share in place of it. From the pre-money the
  // post-money valuation is known first and the price is solved; at a stated price there's nothing to solve, and the
  // post-money valuation it implies is worked out with the round.
  if (ev.price_per_share != null && ev.pre_money != null) {
    throw new InputError(`${path}.price_per_share`, "give the round's pre-money or its price per share, not both (R32)");
  }
  const stated = ev.price_per_share == null ? null : positive(ev.price_per_share, `${path}.price_per_share`);
  const pre = stated ? null : positive(ev.pre_money, `${path}.pre_money`);
  const money = investments.reduce((sum, inv) => sum.plus(inv.amount), ZERO);
  let post = pre ? pre.plus(money) : ZERO;
  const target = ev.pool_target_unissued_percent_post == null ? ZERO : fraction(ev.pool_target_unissued_percent_post, `${path}.pool_target_unissued_percent_post`, true);
  const outstanding = company.outstandingAsConverted();
  const pool0 = company.unissuedPool;
  if (outstanding.plus(pool0).isZero()) throw new InputError(path, "a priced round needs shares outstanding to price against");

  // R4: the post-money SAFEs own their purchase ÷ cap of Company Capitalization.
  const owned = postSafes.reduce((sum, f) => sum.plus(f.purchaseAmount.div(f.postMoneyCap!)), ZERO);
  if (ownWholeCompany(postSafes)) throw new InputError(`${path}.convert_safes`, "the post-money SAFEs would own the whole company at their caps");

  // R23: a note converts its principal plus simple interest, Actual/365, to
  // the round's date. Its pre-money cap divides by the share count just
  // before the round, as at exit (X10's conversion_base): the pool as it
  // stood before this round's top-up, and no SAFE or note converting in it.
  if (notes.length > 0 && ev.date == null) throw new InputError(`${path}.date`, "a round that converts notes needs a date, for their interest (R23)");
  const roundDay = notes.length > 0 ? dayNumber(ev.date, `${path}.date`) : null;
  const commonShares = company.securities.filter((s) => s.kind === "common").reduce((sum, s) => sum.plus(company.sharesOf(s.id)), ZERO);
  const noteTerms = notes.map((n) => {
    const days = roundDay! - dayNumber(n.issueDate, `${path}.date`);
    if (days < 0) throw new InputError(`${path}.date`, `the round is dated before ${n.id} was issued`);
    const interest = n.principal.times(n.interestRate).times(days).div(365);
    const baseShares = n.conversionBase === "with_pool" ? outstanding.plus(pool0) : n.conversionBase === "without_pool" ? outstanding : commonShares;
    if (n.valuationCap && baseShares.isZero()) throw new InputError(`${path}.convert_notes`, `${possessive(n.id)} ${n.conversionBase} base has no shares to divide its cap by`);
    return { note: n, interest, amount: n.principal.plus(interest), baseShares, capPrice: n.valuationCap ? n.valuationCap.div(baseShares) : null };
  });

  type Choice = "cap" | "discount";
  /** A share count that may grow with the post-money fully diluted shares x: fixed + growing × x. */
  type Line = { fixed: Decimal; growing: Decimal; priced?: boolean };
  const at = (l: Line, x: Decimal) => l.fixed.plus(l.growing.times(x));
  /**
   * A share count the round's price sets, k ÷ (price × factor), as a line in x: the new money's shares, a SAFE's or
   * note's at its discount, a full ratchet's. Solved from the pre-money, the price is post ÷ x, so the count is
   * k × x ÷ (post × factor) and grows with x. At a stated price (R32) it's fixed, and marked as set by the price.
   */
  const byPrice = (k: Decimal, factor?: Decimal): Line =>
    stated
      ? { fixed: factor ? k.div(stated.times(factor)) : k.div(stated), growing: ZERO, priced: true }
      : { fixed: ZERO, growing: factor ? k.div(post.times(factor)) : k.div(post) };
  /** The same count, at the round's solution: k × x ÷ (post × factor), or at a stated price k ÷ (price × factor). */
  const atPrice = (k: Decimal, x: Decimal, factor?: Decimal): Decimal =>
    stated ? (factor ? k.div(stated.times(factor)) : k.div(stated)) : factor ? k.times(x).div(post.times(factor)) : k.times(x).div(post);
  /** A SAFE's shares under its choice, other than a post-money SAFE at its cap (that needs Company Capitalization). */
  const safeShares = (f: Safe, choice: Choice, topUp: boolean): Line =>
    choice === "discount"
      ? byPrice(f.purchaseAmount, ONE.minus(f.discount))
      : // R24: a pre-money SAFE's Company Capitalization counts the pool including this round's increase.
        { fixed: f.purchaseAmount.times(outstanding.plus(topUp ? ZERO : pool0)).div(f.preMoneyCap!), growing: topUp ? f.purchaseAmount.times(target).div(f.preMoneyCap!) : ZERO };
  /**
   * R4, R24: the post-money SAFEs' Company Capitalization, CC = (O + U + the
   * others' shares) ÷ (1 − Σ purchase ÷ cap). O is the stock and options
   * outstanding, U the pool as it stood before the round, and the others are
   * the notes and the other SAFEs converting beside them, counted at their
   * exact conversion shares, before rounding down (YC's Converting
   * Securities; the 0.3.0 plan's answer 2; cases 21b–21d). A note or SAFE at
   * its discount has shares that grow with the round's price, so CC is a
   * line in x too, solved together with the price.
   */
  const companyCapLine = (topUp: boolean, choices: Choice[], noteChoices: Choice[]): Line | null => {
    if (postSafes.length === 0) return null;
    let fixed = outstanding.plus(pool0);
    let growing = ZERO;
    let priced = false;
    safes.forEach((f, i) => {
      if (f.postMoneyCap) return;
      const l = safeShares(f, choices[i]!, topUp);
      fixed = fixed.plus(l.fixed);
      growing = growing.plus(l.growing);
      priced ||= l.priced === true;
    });
    noteTerms.forEach((t, i) => {
      if (noteChoices[i] === "discount") {
        const l = byPrice(t.amount, ONE.minus(t.note.discount));
        fixed = fixed.plus(l.fixed);
        growing = growing.plus(l.growing);
        priced ||= l.priced === true;
      } else fixed = fixed.plus(t.amount.div(t.capPrice!));
    });
    return { fixed: fixed.div(ONE.minus(owned)), growing: growing.div(ONE.minus(owned)), ...(priced ? { priced } : {}) };
  };
  /** A SAFE's cap price at x, given the pool after the round and Company Capitalization (R4, R24); null without a cap. */
  const capPrice = (f: Safe, pool: Decimal, companyCap: Decimal | null): Decimal | null =>
    f.postMoneyCap ? f.postMoneyCap.div(companyCap!) : f.preMoneyCap ? f.preMoneyCap.div(outstanding.plus(pool)) : null;

  // The series with anti-dilution, as they stand before the round (after any
  // pay-to-play conversion, R21). A counts the shares outstanding immediately
  // before the new issue, so every series' A comes from this table, before
  // any adjustment.
  const preferredAsConverted = afterConversion.securities.filter((s) => s.kind === "preferred").reduce((sum, s) => sum.plus(afterConversion.asConverted(s)), ZERO);
  const outstandingForA = afterConversion.outstandingAsConverted();
  const protectedSeries = afterConversion.securities
    .filter((s): s is PreferredSeries => s.kind === "preferred" && s.antiDilution !== "none")
    .map((s) => ({
      series: s,
      rule: s.antiDilution as AntiDilutionAdjustment["rule"],
      cp1: s.conversionPrice,
      /** The series' shares as converted before the round: the shares an adjustment scales. */
      asConverted: afterConversion.asConverted(s),
      // R7: broad-based A is the stock and options outstanding as converted, and the unissued pool, as it stood before the round, only under the toggle.
      // R15: narrow-based A is the preferred only. A full ratchet has no A.
      a: s.antiDilution === "broad_based" ? outstandingForA.plus(poolInA ? pool0 : ZERO) : s.antiDilution === "narrow_based" ? preferredAsConverted : null,
    }));
  /**
   * Anti-dilution with SAFEs and notes converting (R25; the 0.3.0 plan's
   * answer 3; cases 16g–16j, 17j). Each SAFE or note converting is a piece of
   * the round of its own, tested at the price it converts at, as the new money
   * is tested at the round's price: a SAFE or note issued after a series is a
   * convertible security whose share count first becomes known in this round
   * (3a, 3c). A series is adjusted when any piece is priced below its
   * conversion price, and only those pieces count in its B and C: B is what
   * was paid for them ÷ CP1 (the new money's cash; a SAFE's purchase amount; a
   * note's principal plus interest, the debt its shares cancel), C their
   * shares. A conversion doesn't count against a series when the round exempts
   * conversions (its toggle, a charter carve-out or a waiver; 3a, 3b) or when
   * it was issued before the series, already outstanding when the series
   * bought in (3d): it counts in that series' A at the shares it receives.
   */
  const exemptsConversions = bool(ev.anti_dilution_exempts_conversions, false, `${path}.anti_dilution_exempts_conversions`);
  const conversionIds = [...safes.map((f) => f.id), ...noteTerms.map((t) => t.note.id)];
  const conversionAmounts = [...safes.map((f) => f.purchaseAmount), ...noteTerms.map((t) => t.amount)];
  const inA = protectedSeries.map(({ series: s }) =>
    conversionIds.map((id) => exemptsConversions || company.order.get(id)! < company.order.get(s.id)!),
  );
  /** Which pieces are priced below a series' conversion price: the new money first, then each SAFE and note. */
  type Pieces = boolean[];
  const adjusts = (pieces: Pieces) => pieces.some(Boolean);

  /** Each SAFE's and note's conversion shares as a line in x, for these choices: SAFEs first, then notes. */
  const conversionLines = (topUp: boolean, choices: Choice[], noteChoices: Choice[]): Line[] => {
    const cc = companyCapLine(topUp, choices, noteChoices);
    return [
      ...safes.map((f, i) =>
        // A post-money SAFE at its cap takes purchase ÷ cap of Company Capitalization.
        choices[i] === "cap" && f.postMoneyCap
          ? {
              fixed: cc!.fixed.times(f.purchaseAmount).div(f.postMoneyCap),
              growing: cc!.growing.times(f.purchaseAmount).div(f.postMoneyCap),
              ...(cc!.priced ? { priced: true } : {}),
            }
          : safeShares(f, choices[i]!, topUp),
      ),
      ...noteTerms.map((t, i) =>
        noteChoices[i] === "discount" ? byPrice(t.amount, ONE.minus(t.note.discount)) : { fixed: t.amount.div(t.capPrice!), growing: ZERO },
      ),
    ];
  };

  /**
   * The adjustment shares one series adds, as a line in x (R10). Weighted
   * average: its shares × (CP1 ÷ CP2 − 1) = its shares × (C − B) ÷ (A + B),
   * with C the counted pieces' shares, the new money's as fractions, money × x
   * ÷ post, and B what was paid for them ÷ CP1. Full ratchet: CP2 is the
   * round's price, post ÷ x. A conversion counted in A at its discount has
   * shares that grow with x, which would make the price the root of a
   * quadratic: it is refused, but only here, where the series is adjusted
   * (Jordan, 03d review).
   */
  const adjustmentLine = (k: number, pieces: Pieces, lines: Line[]): Line => {
    const { series: s, rule, cp1, asConverted, a } = protectedSeries[k]!;
    if (rule === "full_ratchet") {
      const ratchet = byPrice(asConverted.times(cp1));
      return { fixed: asConverted.negated().plus(ratchet.fixed), growing: ratchet.growing };
    }
    let paid = pieces[0] ? money : ZERO;
    let c: Line = pieces[0] ? byPrice(money) : { fixed: ZERO, growing: ZERO };
    let extraA: Line = { fixed: ZERO, growing: ZERO };
    lines.forEach((l, i) => {
      if (inA[k]![i]) extraA = { fixed: extraA.fixed.plus(l.fixed), growing: extraA.growing.plus(l.growing), priced: extraA.priced === true || l.priced === true };
      else if (pieces[1 + i]) {
        paid = paid.plus(conversionAmounts[i]!);
        c = { fixed: c.fixed.plus(l.fixed), growing: c.growing.plus(l.growing) };
      }
    });
    // At a stated price (R32) such a conversion's shares are fixed, but no case settles the round there either, so it's
    // refused the same: by the rules as they stand.
    if (!extraA.growing.isZero() || extraA.priced) {
      throw unsupportedTerm(
        "discounted_conversion_in_anti_dilution_a", `${path}.convert_safes`,
        `A SAFE or note converting at its discount and counted in ${possessive(s.id)} A (exempt from anti-dilution, or issued before ${s.id}), ` +
          "in a round that adjusts it with the adjustment shares in its price: the price would not be exact (R25)",
      );
    }
    const b = paid.div(cp1);
    const d = a!.plus(extraA.fixed).plus(b);
    return { fixed: asConverted.times(c.fixed.minus(b)).div(d), growing: asConverted.times(c.growing).div(d) };
  };

  /** The post-money fully diluted shares for these choices: x = (fixed shares) ÷ (1 − the parts that grow with x). */
  const solve = (topUp: boolean, choices: Choice[], noteChoices: Choice[], pieces: Pieces[]): Decimal => {
    const newMoney = byPrice(money);
    let fixed = outstanding.plus(topUp ? ZERO : pool0).plus(newMoney.fixed);
    let growing = newMoney.growing.plus(topUp ? target : ZERO);
    const lines = conversionLines(topUp, choices, noteChoices);
    for (const l of lines) {
      fixed = fixed.plus(l.fixed);
      growing = growing.plus(l.growing);
    }
    // R10: the adjustment shares count in the price, unless the round says otherwise.
    if (adjustmentInPost) {
      pieces.forEach((p, k) => {
        if (!adjusts(p)) return;
        const l = adjustmentLine(k, p, lines);
        fixed = fixed.plus(l.fixed);
        growing = growing.plus(l.growing);
      });
    }
    if (!ONE.minus(growing).isPositive()) throw new InputError(path, "the new money, the pool target, the SAFEs and the notes leave no room for the existing shares");
    return fixed.div(ONE.minus(growing));
  };

  // Settle the choices by rule: a SAFE or note takes its cap when the cap
  // price is no higher than the discount price (a tie goes to the cap); a
  // piece of the round counts against a series when it is priced below the
  // series' conversion price (at exactly that price nothing changes).
  let choices: Choice[] = safes.map((f) => (f.postMoneyCap || f.preMoneyCap ? "cap" : "discount"));
  let noteChoices: Choice[] = noteTerms.map((t) => (t.capPrice ? "cap" : "discount"));
  let pieces: Pieces[] = protectedSeries.map(() => [false, ...conversionIds.map(() => false)]);
  let topUp = false;
  const below = (p: Decimal, cp1: Decimal) => p.lt(cp1) && !nearlyEqual(p, cp1);
  for (let pass = 0; ; pass++) {
    if (pass > 2 * (safes.length + notes.length + protectedSeries.length * (1 + conversionIds.length)) + 4) {
      throw new NoAnswerError(`${path}: the SAFEs' and notes' conversion prices, the anti-dilution adjustments and the pool top-up don't settle on one answer.`);
    }
    const nextTopUp = target.times(solve(false, choices, noteChoices, pieces)).gt(pool0); // R16
    const x = solve(nextTopUp, choices, noteChoices, pieces);
    const price = stated ?? post.div(x);
    const pool = nextTopUp ? target.times(x) : pool0;
    const cc = companyCapLine(nextTopUp, choices, noteChoices);
    const next = safes.map((f): Choice => {
      const cap = capPrice(f, pool, cc && at(cc, x));
      const discount = price.times(ONE.minus(f.discount));
      return cap && (cap.lt(discount) || nearlyEqual(cap, discount)) ? "cap" : "discount";
    });
    const nextNotes = noteTerms.map((t): Choice => {
      const discount = price.times(ONE.minus(t.note.discount));
      return t.capPrice && (t.capPrice.lt(discount) || nearlyEqual(t.capPrice, discount)) ? "cap" : "discount";
    });
    // Each conversion's price at x: what converts ÷ its shares.
    const conversionPrices = conversionLines(nextTopUp, choices, noteChoices).map((l, i) => conversionAmounts[i]!.div(at(l, x)));
    const nextPieces = protectedSeries.map(({ cp1 }, k) => [below(price, cp1), ...conversionPrices.map((p, i) => !inA[k]![i] && below(p, cp1))]);
    if (
      nextTopUp === topUp &&
      next.every((c, i) => c === choices[i]) &&
      nextNotes.every((c, i) => c === noteChoices[i]) &&
      nextPieces.every((p, k) => p.every((f, i) => f === pieces[k]![i]))
    ) break;
    topUp = nextTopUp;
    choices = next;
    noteChoices = nextNotes;
    pieces = nextPieces;
  }
  const triggered = pieces.map(adjusts);
  const solved = solve(topUp, choices, noteChoices, pieces);
  const price = stated ?? post.div(solved);
  // R32: at a stated price, the post-money valuation it implies is the price × the post-money fully diluted shares the
  // round is priced on, with the new shares and the pool as fractions (R3), as the price is solved from it otherwise.
  if (stated) post = stated.times(solved);
  const poolAfter = topUp ? target.times(solved) : pool0;
  // R24 (21d): Company Capitalization at the solved count, from the others' exact shares.
  const ccLine = companyCapLine(topUp, choices, noteChoices);
  const companyCap = ccLine && at(ccLine, solved);

  // Still refused with conversions (R25, on the later list): which piece's
  // price a full ratchet would take, and whether a narrow-based A counts the
  // conversions' shares, are unsettled.
  const unsettled = protectedSeries.find(({ rule }, k) => triggered[k] && rule !== "broad_based");
  if (unsettled && conversionIds.length > 0) {
    throw unsupportedTerm(
      "anti_dilution_with_conversions", `${path}.convert_safes`,
      `${unsettled.rule === "full_ratchet" ? "Full-ratchet" : "Narrow-based"} anti-dilution on ${unsettled.series.id} in a round that converts SAFEs or notes (R25)`,
    );
  }
  // C10: a series that names its definition of A must name the one the round uses.
  protectedSeries.forEach(({ series: s, rule }, i) => {
    if (!triggered[i] || rule !== "broad_based" || s.antiDilutionA == null) return;
    if ((s.antiDilutionA === "outstanding_common_options_preferred_and_unissued_pool") !== poolInA) {
      throw new InputError(
        `${path}.anti_dilution_include_unissued_pool_in_a`,
        `${possessive(s.id)} anti_dilution_a is ${s.antiDilutionA}, which ${poolInA ? "leaves the unissued pool out of" : "counts the unissued pool in"} A; this round's toggle says otherwise (C10)`,
      );
    }
  });

  // Each pro-rata investor's lines, and its stake before the round, as converted.
  const proRataLines = new Map<string, { amount: Decimal; line: number }>();
  investments.forEach((inv, i) => {
    if (!inv.proRata) return;
    const at = proRataLines.get(inv.holder);
    proRataLines.set(inv.holder, { amount: (at?.amount ?? ZERO).plus(inv.amount), line: at?.line ?? i });
  });
  const stakes = new Map([...proRataLines.keys()].map((h) => [h, company.positions.filter((p) => p.holder === h).reduce((sum, p) => {
    const s = company.security(p.security)!;
    return sum.plus(s.kind === "preferred" ? p.shares.times(s.conversionRatio) : p.shares);
  }, ZERO)]));

  // SAFE conversions, each into a series of its own per conversion price, with the new series' rights (R5).
  const safeSeries: { price: Decimal; id: string }[] = [];
  const safeConversions: SafeConversion[] = safes.map((f, i) => {
    const capped = choices[i] === "cap";
    const conversionPrice = capped ? capPrice(f, poolAfter, companyCap)! : price.times(ONE.minus(f.discount));
    // Shares from the exact terms rather than the rounded price, then rounded down (R3, E19).
    const shares = roundDownShares(
      !capped
        ? atPrice(f.purchaseAmount, solved, ONE.minus(f.discount))
        : f.postMoneyCap
          ? f.purchaseAmount.times(companyCap!).div(f.postMoneyCap)
          : f.purchaseAmount.times(outstanding.plus(poolAfter)).div(f.preMoneyCap!),
    );
    let into = safeSeries.find((x) => nearlyEqual(x.price, conversionPrice));
    if (!into) {
      const n = safeSeries.length;
      into = { price: conversionPrice, id: `${seriesId}_safes${n === 0 ? "" : `_${n + 1}`}` };
      safeSeries.push(into);
      company.securities.push(
        readSecurity(
          {
            ...series,
            id: into.id,
            name: `${seriesName} (from SAFEs)${n === 0 ? "" : ` ${n + 1}`}`,
            original_issue_price: conversionPrice.toString(),
            conversion_price: conversionPrice.toString(),
          },
          `${path}.series`,
        ),
      );
    }
    company.issue(f.holder, into.id, shares, `${path}.convert_safes`);
    return {
      safe: f.id,
      holder: f.holder,
      method: capped ? "cap" : "discount",
      companyCapitalization: capped && f.preMoneyCap ? outstanding.plus(poolAfter) : null,
      conversionPrice,
      shares,
      series: into.id,
    };
  });
  company.safes = company.safes.filter((f) => !safes.includes(f));

  // Note conversions, each into a series of its own per conversion price,
  // "(from notes)", with the new series' rights, priced at the note's
  // conversion price, so its preference is what converted (R23).
  const noteSeries: { price: Decimal; id: string }[] = [];
  const noteConversions: NoteConversion[] = noteTerms.map((t, i) => {
    const capped = noteChoices[i] === "cap";
    const conversionPrice = capped ? t.capPrice! : price.times(ONE.minus(t.note.discount));
    // Shares from the exact terms rather than the rounded price, then rounded down (R3, E19).
    const shares = roundDownShares(
      capped ? t.amount.times(t.baseShares).div(t.note.valuationCap!) : atPrice(t.amount, solved, ONE.minus(t.note.discount)),
    );
    let into = noteSeries.find((x) => nearlyEqual(x.price, conversionPrice));
    if (!into) {
      const n = noteSeries.length;
      into = { price: conversionPrice, id: `${seriesId}_notes${n === 0 ? "" : `_${n + 1}`}` };
      noteSeries.push(into);
      company.securities.push(
        readSecurity(
          {
            ...series,
            id: into.id,
            name: `${seriesName} (from notes)${n === 0 ? "" : ` ${n + 1}`}`,
            original_issue_price: conversionPrice.toString(),
            conversion_price: conversionPrice.toString(),
          },
          `${path}.series`,
        ),
      );
    }
    company.issue(t.note.holder, into.id, shares, `${path}.convert_notes`);
    return {
      note: t.note.id,
      holder: t.note.holder,
      principal: t.note.principal,
      interest: t.interest,
      amountConverting: t.amount,
      conversionBase: t.note.conversionBase,
      baseShares: t.baseShares,
      method: capped ? "cap" : "discount",
      conversionPrice,
      shares,
      series: into.id,
    };
  });
  company.notes = company.notes.filter((n) => !notes.includes(n));

  // Pro-rata entitlements (R6): the investor's share of the base × the
  // round's money. The base counts the stock and options outstanding as
  // converted, each converting SAFE or note at the whole shares it receives
  // here, and the unissued pool only under the toggle. A SAFE or note staying
  // outstanding has no settled count, so that is refused. The total a holder
  // marks as pro-rata may not exceed its entitlement (M4d).
  const proRata: ProRata[] = [];
  if (proRataLines.size > 0) {
    if (company.safes.length > 0 || company.notes.length > 0) {
      throw new InputError(`${path}.investments[${[...proRataLines.values()][0]!.line}].pro_rata`, "a pro-rata round with a SAFE or note that stays outstanding is refused (R6)");
    }
    const conversions = [...safeConversions, ...noteConversions];
    const converted = conversions.reduce((sum, c) => sum.plus(c.shares), ZERO);
    const base = outstanding.plus(converted).plus(poolInProRataBase ? pool0 : ZERO);
    for (const [holder, { amount, line }] of proRataLines) {
      const held = stakes.get(holder)!.plus(conversions.filter((c) => c.holder === holder).reduce((sum, c) => sum.plus(c.shares), ZERO));
      const share = held.div(base);
      const entitlement = share.times(money);
      if (amount.gt(entitlement) && !nearlyEqual(amount, entitlement)) {
        // What it may mark as pro-rata, to the cent, never more than it may (R6): down, but a hair under a cent is that cent (E14).
        const allowed = roundDown(entitlement, 2);
        const name = company.holders.find((h) => h.id === holder)!.name;
        throw new InputError(
          `${path}.investments[${line}]`,
          `${possessive(name)} pro-rata investment of ${usd(amount)} is more than its pro-rata entitlement of ${usd(allowed)} ` +
            `(${halfUp(share.times(100), 6).toFixed(6)}% of the ${usd(money)} round). Mark ${usd(allowed)} as pro-rata and enter the other ` +
            `${usd(amount.minus(allowed))} as an ordinary investment in the same round.`,
        );
      }
      proRata.push({ holder, preRoundShare: share, entitlement, amountInvested: amount });
    }
  }

  // One issuance per holder: its lines added up, rounded down once (R3).
  const byHolder = new Map<string, Decimal>();
  for (const inv of investments) byHolder.set(inv.holder, (byHolder.get(inv.holder) ?? ZERO).plus(inv.amount));
  const newShares = [...byHolder].map(([holder, amount]) => ({ holder, shares: roundDownShares(atPrice(amount, solved)) }));

  // Anti-dilution, as the charter computes it after closing, from the shares
  // actually issued and what was paid for them (R8): the new money's cash for
  // its whole shares; a SAFE's purchase amount; a note's principal plus
  // interest; and the conversions' whole shares, in C when they count against
  // the series, in A when they don't (R25). It changes the conversion price
  // and so the conversion ratio, never the preference.
  const newIssued = newShares.reduce((sum, n) => sum.plus(n.shares), ZERO);
  const conversions = [...safeConversions, ...noteConversions];
  const antiDilution: AntiDilutionAdjustment[] = [];
  protectedSeries.forEach(({ series: s, rule, cp1, a }, k) => {
    if (!triggered[k]) return;
    const p = pieces[k]!;
    const counted = conversions.filter((_, i) => !inA[k]![i] && p[1 + i]);
    const c = (p[0] ? newIssued : ZERO).plus(counted.reduce((sum, x) => sum.plus(x.shares), ZERO));
    const paid = (p[0] ? newIssued.times(price) : ZERO).plus(conversionAmounts.filter((_, i) => !inA[k]![i] && p[1 + i]).reduce((sum, x) => sum.plus(x), ZERO));
    const aWithConversions = a && a.plus(conversions.filter((_, i) => inA[k]![i]).reduce((sum, x) => sum.plus(x.shares), ZERO));
    const b = aWithConversions ? paid.div(cp1) : null;
    const exact = rule === "full_ratchet" ? price : cp1.times(aWithConversions!.plus(b!)).div(aWithConversions!.plus(c));
    const cp2 = rounding === "exact" ? exact : roundHalfUp(exact, new D(rounding as string));
    const newConversionRatio = s.originalIssuePrice.div(cp2);
    company.securities[company.securities.indexOf(s)] = { ...s, conversionPrice: cp2, conversionRatio: newConversionRatio };
    // With conversions, each piece: its price, and whether it counted against the series or in its A.
    const piecesReport =
      conversions.length === 0
        ? null
        : [
            { kind: "new_money" as const, id: null, price, counted: p[0]!, inA: null },
            ...conversions.map((x, i) => ({
              kind: i < safes.length ? ("safe" as const) : ("note" as const),
              id: conversionIds[i]!,
              price: x.conversionPrice,
              counted: !inA[k]![i] && p[1 + i]!,
              inA: inA[k]![i] ? x.shares : null,
            })),
          ];
    antiDilution.push({ series: s.id, rule, cp1, cp2Unrounded: rounding === "exact" ? null : exact, cp2, a: aWithConversions, b, c, newConversionRatio, pieces: piecesReport });
  });

  // The new series, at the round price (R3: exact, here to 40 digits).
  const newSeries = readSecurity({ ...series, original_issue_price: price.toString(), conversion_price: price.toString() }, `${path}.series`);
  company.securities.push(newSeries);
  newShares.forEach((n, i) => company.issue(n.holder, seriesId, n.shares, `${path}.investments[${i}].holder`));
  const newPool = topUp ? roundDownShares(poolAfter) : pool0;
  company.unissuedPool = newPool;
  // R19's toggle: priced before the conversion, which still happens at closing.
  if (payToPlay && !payToPlay.pricedAfterConversion) applyPayToPlay(company, payToPlay, `${path}.pay_to_play`);
  company.seniority = readSeniority(company, ev.seniority, `${path}.seniority`, {
    series: seriesId,
    conversions: [...safeSeries, ...noteSeries].map((x) => x.id),
  });

  return {
    kind: "priced_round",
    price,
    preMoney: pre ?? post.minus(money),
    postMoneyValuation: post,
    preRoundFullyDiluted: outstanding.plus(pool0),
    postMoneyFullyDilutedSolved: solved,
    companyCapitalization: companyCap,
    safeConversions,
    noteConversions,
    proRata,
    antiDilution,
    payToPlay,
    newShares,
    poolTopUp: newPool.minus(pool0),
    postMoneyFullyDilutedActual: company.outstandingAsConverted().plus(company.unissuedPool),
  };
}

const HANDLERS: Record<string, (company: Company, ev: Json, path: string) => EventDetails> = {
  start: startEvent,
  issue: issueEvent,
  issue_percent: issuePercentEvent,
  create_pool: createPoolEvent,
  grant_options: grantOptionsEvent,
  issue_warrants: issueWarrantsEvent,
  safes: (company, ev, path) => {
    array(ev.safes, `${path}.safes`).forEach((v, i) => company.safes.push(readSafe(v, `${path}.safes[${i}]`)));
    return { kind: "safes" };
  },
  notes: (company, ev, path) => {
    array(ev.notes, `${path}.notes`).forEach((v, i) => company.notes.push(readNote(v, `${path}.notes[${i}]`)));
    return { kind: "notes" };
  },
  priced_round: pricedRoundEvent,
};

/**
 * Builds a company's cap tables from its events, in the case-file format
 * (C1–C4, C11, C14, C17): the cap table after each event, with what that event
 * worked out. The first event may be the cap table the company starts from
 * (R31). A term the engine doesn't build yet is refused with an error naming
 * it, never skipped.
 */
export function buildCapTables(value: unknown, path = "inputs"): CapTableAfterEvent[] {
  const inputs = object(value, path);
  onlyKnownFields(inputs, INPUT_FIELDS, path);
  const holders: Holder[] = array(inputs.holders, `${path}.holders`).map((v, i) => {
    const h = object(v, `${path}.holders[${i}]`);
    onlyKnownFields(h, ["id", "name"], `${path}.holders[${i}]`);
    return { id: text(h.id, `${path}.holders[${i}].id`), name: text(h.name, `${path}.holders[${i}].name`) };
  });
  holders.forEach((h, i) => {
    if (holders.findIndex((x) => x.id === h.id) !== i) throw new InputError(`${path}.holders[${i}].id`, `holder ${h.id} is listed twice`);
  });

  const company = new Company(holders);
  const seen = new Set<string>();
  return array(inputs.events, `${path}.events`).map((v, i) => {
    const at = `${path}.events[${i}]`;
    const ev = object(v, at);
    const id = text(ev.id, `${at}.id`);
    if (seen.has(id)) throw new InputError(`${at}.id`, `event ${id} is listed twice`);
    seen.add(id);
    const type = text(ev.type, `${at}.type`);
    if (type === "start" && i !== 0) throw new InputError(`${at}.type`, "a starting cap table must be the first event");
    const handler = HANDLERS[type];
    if (!handler) throw new InputError(`${at}.type`, `unknown event type ${JSON.stringify(type)}; the engine reads ${Object.keys(HANDLERS).join(", ")}`);
    onlyKnownFields(ev, [...COMMON_EVENT_FIELDS, ...EVENT_FIELDS[type]!], at);
    const date = ev.date == null ? null : text(ev.date, `${at}.date`);
    const details = handler(company, ev, at);
    for (const sid of [...company.securities.map((s) => s.id), ...company.safes.map((f) => f.id), ...company.notes.map((n) => n.id)]) {
      if (!company.order.has(sid)) company.order.set(sid, i);
    }
    return {
      event: id,
      date,
      capTable: company.snapshot(),
      details,
    };
  });
}
