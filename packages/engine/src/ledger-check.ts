// A recorded round's check (2.0, 11i; docs/ASSUMPTIONS.md L12, L14, L15): the round worked out again at the price the
// purchase agreement states, by the round rules (R32, 11b's round at a stated price), on the cap table before it as
// the ledger has it, and compared with what the closing papers record. Each difference is a warning with both
// numbers, and says when the stated price's own rounding explains it. The papers govern: nothing here changes a table.
//
// The round is worked out on its whole size, every closing in it, as a term sheet prices it (L12). An earlier series'
// conversion price counts only the closings within 90 days of the first, as the model charter's multiple-closings
// clause has it. "Within rounding" is judged at the two ends of the band the price's written places allow (L14): each
// count falls or stays as the price rises, and each price rises or stays, so what the band gives lies between its ends.

import type { Decimal } from "decimal.js";

import { D, ZERO, grouped, halfUp, parseExact, toCents } from "./decimal.ts";
import { InputError, NoAnswerError, UnsupportedTermError } from "./errors.ts";
import { dayNumber } from "./dates.ts";
import { pricedRoundEvent, roundDownShares } from "./rounds.ts";
import type { Company, RoundDetails } from "./rounds.ts";
import type { PreferredSeries } from "./model.ts";
import type { LedgerWarningCode } from "./stable-names.ts";
import { possessive } from "./words.ts";

type Json = Record<string, unknown>;

export interface CheckWarning {
  code: LedgerWarningCode;
  event: string;
  subject: string;
  text: string;
  withinRounding?: true;
}

/** A purchase as recorded, in a round or a later closing (L12, L13). */
export interface RecordedPurchase {
  event: string;
  lot: string;
  holder: string;
  amount: Decimal;
  shares: Decimal;
}

/** A SAFE's or note's conversion as recorded (L13), into the round's series or one of its own. */
export interface RecordedConversion {
  kind: "safe" | "note";
  id: string;
  holder: string;
  lot: string;
  shares: Decimal;
  into: { id: string; name: string; originalIssuePrice: Decimal; written: string; own: boolean };
}

export interface LaterClosing {
  event: string;
  date: string | null;
  purchases: { holder: string; amount: Decimal }[];
}

/** What a recorded round's check reads: the table before the round, the round as recorded, and its later closings. */
export interface RecordedRound {
  event: string;
  date: string | null;
  before: Company;
  /** The series' fields as a priced round reads them (R30's dividends included), without its authorized shares. */
  rights: Json;
  seriesId: string;
  seriesName: string;
  multiple: Decimal;
  price: Decimal;
  priceWritten: string;
  purchases: RecordedPurchase[];
  conversions: RecordedConversion[];
  laterClosings: LaterClosing[];
  /** The unissued pool after the round, as recorded (L4, L13). */
  poolAfter: Decimal;
  /** Each earlier series' conversion price after the round, as recorded, and as written. */
  conversionPrices: { series: PreferredSeries; before: Decimal; after: Decimal; written: string; given: boolean }[];
  /** L13: the term sheet's pre-money and pool target, and a priced round's toggles, for the check. */
  preMoney: Decimal | null;
  poolTarget: string | null;
  toggles: Json;
  name: (holder: string) => string;
}

// ---------- words ----------

const RULES: Record<string, string> = {
  broad_based: "broad-based weighted average",
  narrow_based: "narrow-based weighted average",
  full_ratchet: "full ratchet",
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dateWords = (date: string) => {
  const [y, m, d] = date.split("-") as [string, string, string];
  return `${MONTHS[Number(m) - 1]} ${Number(d)}, ${y}`;
};
/** A price as a founder reads it (L15, 11f's words): to the cent when that's exact, else to six places, as the page writes one. */
function perShare(x: Decimal): string {
  const places = x.times(100).isInteger() ? 2 : 6;
  const [whole, frac] = x.toDecimalPlaces(places, D.ROUND_HALF_UP).toFixed(places).split(".") as [string, string];
  return `$${grouped(new D(whole))}.${frac}`;
}
/** A worked-out price where its rounding is the point (L15, 11f's words): exact when it ends within ten places, else to ten. */
function precise(x: Decimal): string {
  const exact = x.toFixed();
  if (!exact.includes(".") || exact.split(".")[1]!.length <= 10) return `$${exact}`;
  const [whole, frac] = x.toDecimalPlaces(10, D.ROUND_HALF_UP).toFixed(10).split(".") as [string, string];
  return `$${grouped(new D(whole))}.${frac}`;
}
/** A price written "a/b": exact (C1), with no written place, so no rounding of its own (L14, 11i). */
const exactFraction = (text: string) => text.includes("/");
/** A price as the papers write it, to the cent at least: "1.2" is "$1.20", "2.500000" is "$2.500000"; "2/3" as an exact price is, "$0.666667". */
function asWritten(text: string): string {
  if (exactFraction(text)) return perShare(parseExact(text, "price"));
  const [whole, frac = ""] = text.split(".") as [string, string?];
  return `$${grouped(new D(whole))}.${frac.padEnd(2, "0")}`;
}
/** An amount: whole dollars when it's whole, else to the cent. Held to 40 digits, within 10^-20 of whole is whole (E14, E19). */
function dollars(x: Decimal): string {
  const nearest = x.toDecimalPlaces(0, D.ROUND_HALF_UP);
  if (x.minus(nearest).abs().lt(new D("1e-20"))) return `$${grouped(nearest)}`;
  // E10: half up, to 20 places first, so an exact half cent held a hair under at 40 digits isn't a cent low (toCents).
  const [whole, cents] = toCents(x).split(".") as [string, string];
  return `$${grouped(new D(whole))}.${cents}`;
}
const count = (x: Decimal) => grouped(x);
const percent = (text: string) => `${parseExact(text, "pool target").toFixed()}%`;

/** L14: the band a written price stands for: half a unit in its last written place, or half a cent below two places. */
function places(text: string): number {
  return text.includes(".") ? text.split(".")[1]!.length : 0;
}
function halfUnit(text: string): Decimal {
  if (exactFraction(text)) return ZERO;
  const p = places(text);
  return p < 2 ? new D("0.005") : new D(1).div(new D(10).pow(p)).div(2);
}
function bandWords(text: string): string {
  return places(text) <= 2 ? "half a cent" : `$${halfUnit(text).toFixed()}`;
}

/**
 * L15 (Jordan, 11g review): a within-rounding purchase's words name a price inside the band that gives its count,
 * the one with the fewest places, and of those the highest.
 */
function suchAs(amount: Decimal, shares: Decimal, lo: Decimal, hi: Decimal): Decimal | null {
  const top = D.min(hi, amount.div(shares));
  const above = amount.div(shares.plus(1));
  for (let d = 0; d <= 20; d++) {
    const q = new D(1).div(new D(10).pow(d));
    const candidate = top.div(q).floor().times(q);
    if (candidate.gte(lo) && candidate.gt(above) && candidate.lte(hi)) return candidate;
  }
  return null;
}

const between = (x: Decimal, a: Decimal, b: Decimal) => x.gte(D.min(a, b)) && x.lte(D.max(a, b));
/**
 * A price or amount worked out at 40 digits against the record's (E10): to 20 places, so a price that doesn't divide
 * evenly, a hair off at 40 digits, isn't a difference where the exact arithmetic has none.
 */
const sameTo20 = (a: Decimal, b: Decimal) => halfUp(a, 20).eq(halfUp(b, 20));
const to20 = (a: Decimal) => halfUp(a, 20);
const laterWords = (closings: LaterClosing[]) => {
  const amount = closings.reduce((sum, c) => sum.plus(c.purchases.reduce((s, p) => s.plus(p.amount), ZERO)), ZERO);
  return closings.length === 1 ? `its later closing's ${dollars(amount)}` : `its ${closings.length} later closings' ${dollars(amount)}`;
};

// ---------- working the round out ----------

interface Worked {
  details: RoundDetails;
  company: Company;
}

/** L15, `check_not_worked_out` (11i): why the round can't be worked out at its stated price, in its words. */
export const NOT_WORKED_OUT = {
  // R25 (Jordan, 11i review): at its discount, or at a cap whose Company Capitalization counts a conversion at its discount.
  countedInA:
    "a SAFE or note in it counts in a series' anti-dilution A at a price that moves with the round's, in a round that adjusts that series, which spillpoint doesn't work out at a stated price (R25)",
  ratchetWithConversions: "it converts SAFEs or notes beside full-ratchet or narrow-based anti-dilution, which spillpoint doesn't work out (R25)",
  noConsistentAnswer: "its terms don't settle on one consistent answer at that price",
  undatedNote: "it converts a note, whose interest runs to the round's date, and the round has no date",
} as const;

/** Why the round can't be worked out at its stated price (L15, `check_not_worked_out`). */
class NotWorkedOut extends Error {
  readonly why: string;
  constructor(why: string) {
    super(why);
    this.why = why;
  }
}

/**
 * R32 on the table before the round: the recorded round's series, its investments on the closings given, converting
 * exactly the SAFEs and notes the record converts (L14), at a stated price or, for the term sheet's own price, from
 * its pre-money (R3 to R28).
 */
function workOut(r: ToWorkOut, investments: { holder: string; amount: Decimal }[], at: { price: Decimal } | { preMoney: Decimal }): Worked {
  const company = r.before.clone();
  const safes = new Set(r.conversions.filter((c) => c.kind === "safe").map((c) => c.id));
  const notes = new Set(r.conversions.filter((c) => c.kind === "note").map((c) => c.id));
  company.safes = company.safes.filter((f) => safes.has(f.id));
  company.notes = company.notes.filter((n) => notes.has(n.id));
  const ev: Json = {
    id: r.event,
    date: r.date,
    type: "priced_round",
    series: r.rights,
    investments: investments.map((p) => ({ holder: p.holder, amount: p.amount.toFixed() })),
    seniority: [[r.seriesId], ...company.seniority],
    convert_safes: true,
    convert_notes: notes.size > 0,
    ...("price" in at ? { price_per_share: at.price.toFixed() } : { pre_money: at.preMoney.toFixed() }),
    ...(r.poolTarget != null ? { pool_target_unissued_percent_post: r.poolTarget } : {}),
    ...r.toggles,
  };
  try {
    const details = pricedRoundEvent(company, ev, `${r.event} (check)`);
    if (details.kind !== "priced_round") throw new Error("a priced round gave other details");
    return { details, company };
  } catch (e) {
    if (e instanceof UnsupportedTermError && e.term === "discounted_conversion_in_anti_dilution_a") throw new NotWorkedOut(NOT_WORKED_OUT.countedInA);
    if (e instanceof UnsupportedTermError && e.term === "anti_dilution_with_conversions") throw new NotWorkedOut(NOT_WORKED_OUT.ratchetWithConversions);
    if (e instanceof NoAnswerError) throw new NotWorkedOut(NOT_WORKED_OUT.noConsistentAnswer);
    if (e instanceof InputError) throw new NotWorkedOut(`its terms don't work out at that price: ${e.message.slice(e.message.indexOf(": ") + 2)}`);
    throw e;
  }
}

/** What working a round out reads: everything a recorded round gives but its counts, and the SAFEs and notes it converts. */
type ToWorkOut = Pick<RecordedRound, "before" | "event" | "date" | "rights" | "seriesId" | "poolTarget" | "toggles"> & { conversions: Pick<RecordedConversion, "kind" | "id">[] };

/** A worked round at the stated price and at its band's two ends. A band end that doesn't work out stands at the price. */
interface Three {
  at: Worked;
  lo: Worked;
  hi: Worked;
}
function workThree(r: RecordedRound, investments: { holder: string; amount: Decimal }[], lo: Decimal, hi: Decimal): Three {
  const at = workOut(r, investments, { price: r.price });
  const end = (price: Decimal) => {
    try {
      return workOut(r, investments, { price });
    } catch (e) {
      if (e instanceof NotWorkedOut) return at;
      throw e;
    }
  };
  return { at, lo: end(lo), hi: end(hi) };
}

// ---------- the round worked out, for the page (11j2c1) ----------

/**
 * A recorded round to work out, from what it records but its counts (11j2c1): its purchases' amounts, the round's and
 * each later closing's, by event and place; the SAFEs and notes it converts, by place; and why it can't be, if
 * something it needs isn't given.
 */
export interface RoundToWorkOut extends ToWorkOut {
  price: Decimal;
  purchases: { event: string; index: number; holder: string; amount: Decimal }[];
  conversions: { index: number; kind: "safe" | "note"; id: string }[];
  laterClosings: Pick<LaterClosing, "event" | "date">[];
  /** Why the round as a whole can't be worked out yet, such as an amount not given; each purchase given still is. */
  missing: string | null;
}

/** What a recorded round works out to at its stated price (L14, 11j2c1), as `workOutRecordedRound` gives it. */
export interface WorkedOutRound {
  /** The recorded round, by its id, and its stated price. */
  round: string;
  price: Decimal;
  /** Each purchase's shares, its amount ÷ the price, rounded down (R3): the round's, then each later closing's, by event and place. */
  purchases: { event: string; index: number; shares: Decimal }[];
  /**
   * Each conversion's price, the lower of its cap price and discount price, and its shares, by its place in the round;
   * and which of the two set the price, as a priced round's conversions say (R4, R23; 11l2, for each holder's history).
   */
  conversions: { index: number; price: Decimal; shares: Decimal; method: "cap" | "discount" }[];
  /**
   * With a pool target: the unissued pool after the round, on its whole size (L12), and the plan's total in all that
   * gives it, when the ledger's plan sets the pool (L4). Null with no target.
   */
  pool: { unissued: Decimal; sharesReserved: Decimal | null } | null;
  /** Each earlier series' conversion price after the round: under its anti-dilution, counting the closings within 90 days; else as before. */
  conversionPrices: { series: string; price: Decimal }[];
  /** The pre-money the price implies, on the round's whole size. */
  preMoney: Decimal | null;
  /** Why the round as a whole isn't worked out, in L15's words, when it isn't: then only the purchases are. */
  notWorkedOut: string | null;
}

/**
 * L14's working, without the comparing (11j2c1): the round at its stated price, on its whole size (L12), converting
 * exactly the SAFEs and notes it names, as its check works it out. Nothing it gives depends on a count recorded.
 */
export function workedOutRound(r: RoundToWorkOut): Omit<WorkedOutRound, "pool"> & { pool: Decimal | null } {
  const purchases = r.purchases.map((p) => ({ event: p.event, index: p.index, shares: roundDownShares(p.amount.div(r.price)) }));
  const none = { round: r.event, price: r.price, purchases, conversions: [], pool: null, conversionPrices: [], preMoney: null };
  if (r.missing) return { ...none, notWorkedOut: r.missing };
  if (r.date == null && r.conversions.some((c) => c.kind === "note")) return { ...none, notWorkedOut: NOT_WORKED_OUT.undatedNote };
  const all = r.purchases.map((p) => ({ holder: p.holder, amount: p.amount }));
  // L12: an earlier series' conversion price counts the closings within 90 days of the first, the 90th day included.
  const past90 = new Set(
    r.laterClosings
      .filter((c) => {
        const days = daysAfter(r.date, c.date);
        return days != null && days > 90;
      })
      .map((c) => c.event),
  );
  try {
    const whole = workOut(r, all, { price: r.price });
    const near = past90.size === 0 ? whole : workOut(r, r.purchases.filter((p) => !past90.has(p.event)), { price: r.price });
    return {
      ...none,
      conversions: r.conversions.map((c) => {
        const found = c.kind === "safe" ? whole.details.safeConversions.find((x) => x.safe === c.id) : whole.details.noteConversions.find((x) => x.note === c.id);
        if (!found) throw new Error(`${c.id} didn't convert in the working`);
        return { index: c.index, price: found.conversionPrice, shares: found.shares, method: found.method };
      }),
      pool: r.poolTarget != null ? whole.company.unissuedPool : null,
      conversionPrices: r.before.securities
        .filter((x): x is PreferredSeries => x.kind === "preferred")
        .map((x) => ({ series: x.id, price: x.antiDilution === "none" ? x.conversionPrice : (near.company.security(x.id) as PreferredSeries).conversionPrice })),
      preMoney: whole.details.preMoney,
      notWorkedOut: null,
    };
  } catch (e) {
    if (e instanceof NotWorkedOut) return { ...none, notWorkedOut: e.why };
    throw e;
  }
}

// ---------- the comparisons ----------

/**
 * L14: a purchase's shares against its amount ÷ the stated price, rounded down (R3), on the event that records it and
 * about its lot, a later closing's at its round's price (L12).
 */
export function checkPurchase(p: RecordedPurchase, price: Decimal, written: string, name: string): CheckWarning | null {
  const terms = roundDownShares(p.amount.div(price));
  if (p.shares.eq(terms)) return null;
  const half = halfUnit(written);
  const [lo, hi] = [price.minus(half), price.plus(half)];
  const within = between(p.shares, roundDownShares(p.amount.div(hi)), roundDownShares(p.amount.div(lo)));
  const head = `${possessive(name)} purchase is recorded as ${count(p.shares)} shares. At ${asWritten(written)}, its ${dollars(p.amount)} usually buys ${count(terms)}, rounded down`;
  if (!within) return { code: "recorded_differs", event: p.event, subject: p.lot, text: `${head}. If the papers give a different price or amount, record those.` };
  const example = suchAs(p.amount, p.shares, lo, hi);
  return {
    code: "recorded_differs",
    event: p.event,
    subject: p.lot,
    withinRounding: true,
    text: `${head}; at a price within ${bandWords(written)} of ${asWritten(written)}${example ? `, such as $${example.toFixed()},` : ""} it buys ${count(p.shares)}. If the purchase agreement states its price more exactly, record that.`,
  };
}

/** L15: a conversion's price phrase, as the cases word it: its cap or discount price, and why that one. */
function convertsAt(method: "cap" | "discount", capped: boolean, price: string): string {
  return capped
    ? `at its ${method} price, ${price}, the lower of its cap price and its discount price`
    : `at its discount price, ${price}, with no cap`;
}

/** The days from the round's first closing to a later one, or null when either is undated (L12: within the 90 days). */
function daysAfter(first: string | null, later: string | null): number | null {
  if (first == null || later == null) return null;
  return dayNumber(later, "date") - dayNumber(first, "date");
}

/**
 * The check (L14) of one recorded round and its later closings: what sits on the round, and what sits on each later
 * closing, the round's own comparisons on its last (L14, 11g). Purchases are each compared on their own, where each is
 * recorded: the round's here, a later closing's on its own event (`checkPurchase`).
 */
export function checkRecordedRound(r: RecordedRound): { round: CheckWarning[]; later: Map<string, CheckWarning[]> } {
  const round: CheckWarning[] = [];
  const later = new Map<string, CheckWarning[]>();
  const last = r.laterClosings.at(-1)?.event ?? r.event;
  const onLast = (w: CheckWarning) => (last === r.event ? round.push(w) : later.set(last, [...(later.get(last) ?? []), w]));

  for (const p of r.purchases) {
    const w = checkPurchase(p, r.price, r.priceWritten, r.name(p.holder));
    if (w) round.push(w);
  }
  // L14: an earlier series with no anti-dilution whose recorded conversion price changed is its own warning, on the round.
  // A price recorded within the rounding of the one before, as it's written (L14's band), is no change (11n2, item 9):
  // "$0.384930" recorded for $0.3849300316... is the same price, written to the papers' places.
  for (const cp of r.conversionPrices) {
    if (cp.series.antiDilution !== "none" || cp.after.minus(cp.before).abs().lte(halfUnit(cp.written))) continue;
    round.push({
      code: "conversion_price_without_anti_dilution",
      event: r.event,
      subject: cp.series.id,
      text:
        `${possessive(cp.series.name)} conversion price is recorded as ${cp.after.lt(cp.before) ? "falling" : "rising"} from ${perShare(cp.before)} to ${asWritten(cp.written)} in this round, ` +
        `but ${cp.series.name} has no anti-dilution recorded. A conversion price usually changes in a round only under the series' anti-dilution. If its charter gives it some, record it.`,
    });
  }

  // Nothing else to compare: no conversion, pool target, pre-money, or earlier series with anti-dilution.
  const protectedSeries = r.conversionPrices.filter((cp) => cp.series.antiDilution !== "none");
  if (r.conversions.length === 0 && r.poolTarget == null && r.preMoney == null && protectedSeries.length === 0) return { round, later };

  // L15: an undated round can't work out a note's interest, which runs to the round's date (R23).
  if (r.date == null && r.conversions.some((c) => c.kind === "note")) {
    round.push(notWorkedOut(r, NOT_WORKED_OUT.undatedNote, false));
    return { round, later };
  }

  const half = halfUnit(r.priceWritten);
  const [lo, hi] = [r.price.minus(half), r.price.plus(half)];
  const first = r.purchases.map((p) => ({ holder: p.holder, amount: p.amount }));
  const all = [...first, ...r.laterClosings.flatMap((c) => c.purchases)];
  // L12: the closings within 90 days of the first, the 90th day included, an undated one among them.
  const within90 = r.laterClosings.filter((c) => {
    const days = daysAfter(r.date, c.date);
    return days == null || days <= 90;
  });
  const past90 = r.laterClosings.filter((c) => !within90.includes(c));
  let whole: Three;
  try {
    whole = workThree(r, all, lo, hi);
  } catch (e) {
    if (!(e instanceof NotWorkedOut)) throw e;
    round.push(notWorkedOut(r, e.why, true));
    return { round, later };
  }
  const near = past90.length === 0 ? whole : workThree(r, [...first, ...within90.flatMap((c) => c.purchases)], lo, hi);
  const alone = r.laterClosings.length === 0 ? null : tryThree(r, first, lo, hi);
  const why = r.laterClosings.length === 1 ? "the later closing is why" : "the later closings are why";

  // How the round is named and what it counts, once it has later closings (L14, 11g).
  const counting = r.laterClosings.length === 0 ? "" : `, counting ${laterWords(r.laterClosings)}`;
  const after = r.laterClosings.length === 0 ? "after this round" : `after the ${r.seriesName} round`;
  const roundName = r.laterClosings.length === 0 ? "This round's" : `The ${r.seriesName} round's`;

  // ---------- each conversion (L14): its shares, its price, and the preference its series carries ----------
  for (const c of r.conversions) {
    const pick = (w: Worked) => {
      const found = c.kind === "safe" ? w.details.safeConversions.find((x) => x.safe === c.id) : w.details.noteConversions.find((x) => x.note === c.id);
      if (!found) throw new Error(`${c.id} didn't convert in the check`);
      return found;
    };
    const [at, atLo, atHi] = [pick(whole.at), pick(whole.lo), pick(whole.hi)];
    const what = c.kind === "safe" ? "SAFE" : `note ${c.id}`;
    const instrument = c.kind === "safe" ? r.before.safes.find((f) => f.id === c.id)! : null;
    const note = c.kind === "note" ? r.before.notes.find((n) => n.id === c.id)! : null;
    const capped = instrument ? instrument.postMoneyCap !== null || instrument.preMoneyCap !== null : note!.valuationCap !== null;
    const amount = "amountConverting" in at ? at.amountConverting : instrument!.purchaseAmount;
    const amountWords = c.kind === "safe" ? `its ${dollars(amount)}` : `its ${dollars(amount)} of principal and interest`;
    const holder = r.name(c.holder);

    // Its shares: what converts ÷ its price, rounded down.
    const sharesDiffer = !c.shares.eq(at.shares);
    if (sharesDiffer) {
      const within = between(c.shares, atLo.shares, atHi.shares);
      const head = `${possessive(holder)} ${what} is recorded as converting into ${count(c.shares)} ${c.into.name}. At ${asWritten(r.priceWritten)} it converts ${convertsAt(at.method, capped, perShare(at.conversionPrice))}, and ${amountWords} usually gives ${count(at.shares)}, rounded down`;
      round.push(
        within
          ? {
              code: "recorded_differs", event: r.event, subject: c.lot, withinRounding: true,
              text: `${head}; at some price within ${bandWords(r.priceWritten)} of ${asWritten(r.priceWritten)} it gives ${count(c.shares)}. If the purchase agreement states its price more exactly, record that.`,
            }
          : { code: "recorded_differs", event: r.event, subject: c.lot, text: `${head}. If the papers give a different price or amount, record those.` },
      );
    }

    // The price its series carries: a series of its own's issue price is compared with its conversion price (L14);
    // above it beyond rounding, any series' is conversion_preference_above_price.
    const oip = c.into.originalIssuePrice;
    const halfOip = halfUnit(c.into.written);
    const cpLow = D.min(atLo.conversionPrice, atHi.conversionPrice);
    const cpHigh = D.max(atLo.conversionPrice, atHi.conversionPrice);
    // An issue price written "a/b" has no rounding of its own, so any difference with it is outside rounding (L14).
    const withinPrice = !exactFraction(c.into.written) && to20(oip).gte(to20(cpLow.minus(halfOip))) && to20(oip).lte(to20(cpHigh.plus(halfOip)));
    const above = !withinPrice && to20(oip).gt(to20(at.conversionPrice));
    if (c.into.own && !sameTo20(oip, at.conversionPrice) && !above) {
      const head = `${possessive(holder)} ${what} converts into ${c.into.name}, recorded at ${asWritten(c.into.written)} a share. At ${asWritten(r.priceWritten)} it converts`;
      round.push(
        withinPrice
          ? {
              code: "recorded_differs", event: r.event, subject: c.lot, withinRounding: true,
              text: `${head} ${convertsAt(at.method, capped, precise(at.conversionPrice))}, within the rounding of ${asWritten(c.into.written)}. If the papers state that price more exactly, record it.`,
            }
          : { code: "recorded_differs", event: r.event, subject: c.lot, text: `${head.replace(/ it converts$/, " it usually converts")} ${convertsAt(at.method, capped, perShare(at.conversionPrice))}. If the papers give a different price, record it.` },
      );
    }
    if (above) {
      const preference = perShare(oip.times(r.multiple));
      const from = c.kind === "safe" ? "its SAFE" : "its note";
      const of = c.kind === "safe" ? "A SAFE's" : "A note's";
      // L15 (11i0): at another count than its terms give, the shares weren't issued at its price, so the words don't say they were.
      const first = sharesDiffer
        ? `${possessive(holder)} ${count(c.shares)} ${c.into.name}, from ${from}, carry ${possessive(c.into.name)} ${preference} preference, but by its terms the ${c.kind === "safe" ? "SAFE" : "note"} converts at ${perShare(at.conversionPrice)} a share.`
        : `${possessive(holder)} ${count(c.shares)} ${c.into.name}, from ${from}, were issued at ${perShare(at.conversionPrice)} a share but carry ${possessive(c.into.name)} ${preference} preference.`;
      round.push({
        code: "conversion_preference_above_price", event: r.event, subject: c.lot,
        text: `${first} ${of} shares often go into a series of their own, with a preference at the price they converted at. If these did, record that series in the round.`,
      });
    }
  }

  // ---------- the pool against its target (L14, R16), counted either way ----------
  if (r.poolTarget != null) {
    const target = new D(r.poolTarget).div(100);
    const pool = (w: Worked) => w.company.unissuedPool;
    // On the whole shares issued: the target ÷ (1 − the target) × every other post-money share, rounded down, never below the pool before.
    const onWhole = (w: Worked) => D.max(r.before.unissuedPool, roundDownShares(target.div(new D(1).minus(target)).times(w.company.outstandingAsConverted())));
    const terms = pool(whole.at);
    if (!r.poolAfter.eq(terms)) {
      const inFractions = between(r.poolAfter, pool(whole.lo), pool(whole.hi));
      const inWhole = between(r.poolAfter, onWhole(whole.lo), onWhole(whole.hi));
      const head = `The unissued pool ${after} is recorded as ${count(r.poolAfter)} shares. At ${asWritten(r.priceWritten)}, its ${percent(r.poolTarget)} target${counting ? `${counting},` : ""} usually makes it ${count(terms)}, rounded down`;
      const wholeNote = "The round is worked out with its new shares in fractions of a share, so either count is rounding.";
      if (inFractions) {
        onLast({
          code: "recorded_differs", event: last, subject: "pool", withinRounding: true,
          text: `${head}; at some price within ${bandWords(r.priceWritten)} of ${asWritten(r.priceWritten)} it's ${count(r.poolAfter)}. If the purchase agreement states its price more exactly, record that.`,
        });
      } else if (inWhole && onWhole(whole.at).eq(r.poolAfter)) {
        onLast({
          code: "recorded_differs", event: last, subject: "pool", withinRounding: true,
          text:
            `${head}; counted on the whole shares issued, ${count(whole.at.company.outstandingAsConverted())} besides the pool, as a closing cap table often counts it, it makes it ${count(r.poolAfter)}. ` +
            `${wholeNote} If the papers count it another way, record what they give.`,
        });
      } else if (inWhole) {
        onLast({
          code: "recorded_differs", event: last, subject: "pool", withinRounding: true,
          text:
            `${head}; counted on the whole shares issued, as a closing cap table often counts it, at some price within ${bandWords(r.priceWritten)} of ${asWritten(r.priceWritten)} it's ${count(r.poolAfter)}. ` +
            `${wholeNote} If the purchase agreement states its price more exactly, record that.`,
        });
      } else {
        const firstAlone = alone && (between(r.poolAfter, pool(alone.lo), pool(alone.hi)) || between(r.poolAfter, onWhole(alone.lo), onWhole(alone.hi)));
        onLast({
          code: "recorded_differs", event: last, subject: "pool",
          text:
            `${head}.${firstAlone ? ` On its first closing alone, the target makes it ${count(pool(alone.at))}: ${why}. A round's pool target usually counts every closing.` : ""}` +
            " If the papers give a different target or total, record those.",
        });
      }
    }
  }

  // ---------- each earlier series' conversion price, under its own anti-dilution (L14; R7 to R10, R25) ----------
  const nearWords =
    past90.length === 0
      ? counting
      : within90.length === 0
        ? ", on its first closing, the only one within 90 days"
        : `, counting ${laterWords(within90)} within 90 days of its first`;
  const whyNear = within90.length === 1 ? "the later closing is why" : "the later closings are why";
  const workedCp = (w: Worked, id: string) => (w.company.security(id) as PreferredSeries).conversionPrice;
  for (const cp of protectedSeries) {
    const terms = workedCp(near.at, cp.series.id);
    if (sameTo20(cp.after, terms)) continue;
    const rule = RULES[cp.series.antiDilution]!;
    const moves = (to: string) => (terms.lt(cp.before) ? `lowers it from ${perShare(cp.before)} to ${to}` : `leaves it at ${perShare(cp.before)}`);
    // L14: only a price the record writes has rounding of its own. One it doesn't give is unchanged, and isn't rounding.
    if (!cp.given) {
      onLast({
        code: "recorded_differs", event: last, subject: cp.series.id,
        text: `${possessive(cp.series.name)} conversion price isn't recorded as changing in ${after.replace(/^after /, "")}. At ${asWritten(r.priceWritten)}${nearWords}, its ${rule} anti-dilution usually ${moves(perShare(terms))}. If it changed, record the new price.`,
      });
      continue;
    }
    const halfCp = halfUnit(cp.written);
    const [a, b] = [workedCp(near.lo, cp.series.id), workedCp(near.hi, cp.series.id)];
    const within = !exactFraction(cp.written) && to20(cp.after).gte(to20(D.min(a, b).minus(halfCp))) && to20(cp.after).lte(to20(D.max(a, b).plus(halfCp)));
    const head = `${possessive(cp.series.name)} conversion price is recorded as ${asWritten(cp.written)} ${after}. At ${asWritten(r.priceWritten)}${nearWords}, its ${rule} anti-dilution`;
    if (within) {
      onLast({
        code: "recorded_differs", event: last, subject: cp.series.id, withinRounding: true,
        text: `${head} ${moves(precise(terms))}, within the rounding of ${asWritten(cp.written)}. If the papers state it more exactly, record that.`,
      });
      continue;
    }
    // 11g: beyond rounding, the round on its first closing alone may give what's recorded, and the words say so.
    let because = "";
    if (within90.length > 0 && alone) {
      const [x, y] = [workedCp(alone.lo, cp.series.id), workedCp(alone.hi, cp.series.id)];
      if (to20(cp.after).gte(to20(D.min(x, y).minus(halfCp))) && to20(cp.after).lte(to20(D.max(x, y).plus(halfCp)))) {
        because = ` On its first closing alone, it lowers it to ${perShare(workedCp(alone.at, cp.series.id))}: ${whyNear}. An adjustment usually counts every closing of the round.`;
      }
    }
    onLast({
      code: "recorded_differs", event: last, subject: cp.series.id,
      text: `${head} usually ${moves(perShare(terms))}.${because} If the papers give a different price, record it.`,
    });
  }

  // ---------- the pre-money the price implies, against the term sheet's (L14) ----------
  if (r.preMoney != null) {
    const implied = whole.at.details.preMoney;
    if (!sameTo20(implied, r.preMoney)) {
      const termSheetPrice = tryPrice(r, all, r.preMoney);
      const within = termSheetPrice != null && between(to20(termSheetPrice), lo, hi);
      const head = `${roundName} price, ${asWritten(r.priceWritten)}, implies a ${dollars(implied)} pre-money valuation${counting}, against the term sheet's ${dollars(r.preMoney)}.`;
      if (within) {
        onLast({
          code: "recorded_differs", event: last, subject: r.seriesId, withinRounding: true,
          text: `${head} The term sheet's pre-money works out to ${precise(termSheetPrice)} a share, within the rounding of ${asWritten(r.priceWritten)}. If the purchase agreement states its price more exactly, record that.`,
        });
      } else {
        const aloneImplied = alone?.at.details.preMoney;
        const aloneFits = alone != null && (sameTo20(aloneImplied!, r.preMoney) || between(to20(tryPrice(r, first, r.preMoney) ?? new D(-1)), lo, hi));
        onLast({
          code: "recorded_differs", event: last, subject: r.seriesId,
          text:
            `${head}${termSheetPrice != null ? ` The term sheet's pre-money works out to ${perShare(termSheetPrice)} a share.` : ""}` +
            `${aloneFits ? ` On its first closing alone, the price implies ${dollars(aloneImplied!)}: ${why}. A term sheet's pre-money usually prices every closing.` : ""}` +
            " If the papers give a different price or pre-money, record those.",
        });
      }
    }
  }

  // ---------- L12: a later closing past the 90 days, for each earlier series the round adjusts ----------
  if (past90.length > 0) {
    for (const c of past90) {
      for (const cp of protectedSeries) {
        if (!workedCp(near.at, cp.series.id).lt(cp.before)) continue;
        const w: CheckWarning = {
          code: "later_closing_past_90_days", event: c.event, subject: cp.series.id,
          text:
            `This closing, on ${dateWords(c.date!)}, is more than 90 days after the ${r.seriesName} round's first, on ${dateWords(r.date!)}. ` +
            `A multiple-closings clause usually counts only the closings within 90 days of the first as one issuance, so this one can lower ${possessive(cp.series.name)} conversion price again, on its own, under its ${RULES[cp.series.antiDilution]} anti-dilution. ` +
            `That isn't worked out here, so its effect on ${possessive(cp.series.name)} conversion price isn't checked: the price shown after it is the one recorded on the round.`,
        };
        later.set(c.event, [...(later.get(c.event) ?? []), w]);
      }
    }
  }
  return { round, later };
}

function tryThree(r: RecordedRound, investments: { holder: string; amount: Decimal }[], lo: Decimal, hi: Decimal): Three | null {
  try {
    return workThree(r, investments, lo, hi);
  } catch (e) {
    if (e instanceof NotWorkedOut) return null;
    throw e;
  }
}

/** The price a round's pre-money solves to, on the same table and closings (R3), or null if it doesn't work out. */
function tryPrice(r: RecordedRound, investments: { holder: string; amount: Decimal }[], preMoney: Decimal): Decimal | null {
  try {
    return workOut(r, investments, { preMoney }).details.price;
  } catch (e) {
    if (e instanceof NotWorkedOut) return null;
    throw e;
  }
}

/**
 * L15, `check_not_worked_out` (11i): the round can't be worked out at its stated price, so nothing but its purchases
 * and any conversion price recorded without anti-dilution is checked. Its table is what's recorded, as ever.
 */
export function notWorkedOut(r: Pick<RecordedRound, "event" | "seriesId" | "priceWritten">, why: string, atPrice: boolean): CheckWarning {
  const lead = atPrice ? `This round isn't checked against its terms at its stated price, ${asWritten(r.priceWritten)}: ${why}.` : `This round isn't checked against its terms: ${why}.`;
  const rest = atPrice
    ? " Its cap table is built from what's recorded. A round's closing papers usually give every count; if any differs from them, record what they give."
    : " Its cap table is built from what's recorded. The closing papers usually give the round's date; if they do, record it.";
  return { code: "check_not_worked_out", event: r.event, subject: r.seriesId, text: `${lead}${rest}` };
}
