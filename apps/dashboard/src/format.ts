// How the dashboard writes and reads money. Founders read these, so:
// - short forms in headlines, chart axes and labels, and the slider's ends ("$9.75M")
// - to the cent wherever an amount is exact. A payment is what would be paid
//   (paid.ts, ASSUMPTIONS P1): every payout in the who-gets-what table, a jump in
//   your payout and a schedule's takes are each holder's amount for each class
//   rounded down to the cent, and totals are sums of those ("$9,750,989.66"); the
//   "you get" headline is the short form of such a total. Anything else to the
//   cent, such as each breakpoint's exit value, the exit value once it has cents,
//   or what a series is owed, is rounded half-up here, as the engine's toCents
//   and the locked cases round. Every half-up rounding for reading goes through
//   halfUp: to 20 places first, then as shown (ASSUMPTIONS E10, P2)
// - whole dollars elsewhere, such as the approximate per-$1M rates ("$250,000")
// Amounts are engine Decimals throughout; nothing here uses floating point.

import { D, parseExact } from "spillpoint";

/** The engine's 40-digit Decimal. */
type Decimal = D;

function grouped(whole: string): string {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * Half-up (away from zero) to `places`, for reading (ASSUMPTIONS E10, P2; 10d): to 20 places first, half-up, then to
 * the places shown, half-up, as the engine's toCents rounds. 40-digit arithmetic can leave an amount that's exactly a
 * half cent a hair under it ($56,625,109.625 comes out 56625109.62499999999999999999999999999998), and half-up straight
 * to the cent would show it a cent low. No real amount sits within 10^-20 of a half cent without being one.
 */
export function halfUp(amount: Decimal, places: number): Decimal {
  return amount.toDecimalPlaces(20, D.ROUND_HALF_UP).toDecimalPlaces(places, D.ROUND_HALF_UP);
}

/** The same rule to significant digits, as a short amount ("$9.75M") or a fraction typed as a price shows them. */
export function halfUpSignificant(amount: Decimal, digits: number): Decimal {
  return halfUp(amount, 20).toSignificantDigits(digits, D.ROUND_HALF_UP);
}

/** "$9,750,990": to the dollar, for an approximate amount. */
export function dollars(amount: Decimal): string {
  const rounded = halfUp(amount, 0);
  const sign = rounded.isNegative() ? "-" : "";
  return `${sign}$${grouped(rounded.abs().toFixed(0))}`;
}

/** "$204,114.37": to the cent, half-up. A payment comes already rounded down to the cent (paid.ts), so it's written as it is; anything else, a breakpoint or what a series is owed, rounds half-up. */
export function dollarsAndCents(amount: Decimal): string {
  const rounded = halfUp(amount, 2);
  const sign = rounded.isNegative() ? "-" : "";
  const [whole, cents] = rounded.abs().toFixed(2).split(".");
  return `${sign}$${grouped(whole!)}.${cents}`;
}

/** An exit value as typed or chosen: to the cent when it has cents, as a breakpoint usually does; else whole dollars. */
export function exitValueText(amount: Decimal): string {
  return halfUp(amount, 2).isInteger() ? dollars(amount) : dollarsAndCents(amount);
}

/**
 * "$9.75M", "$39.4M", "$100M", "$450K", "$812": three significant digits, for headlines; under $1,000, whole dollars.
 * Rounded first, then the unit picked from the rounded amount (10e), so $999,999.99 reads "$1M", not "$1000K", and
 * $999.50 reads "$1K", not "$1000". The fund page's short() does the same.
 */
export function shortDollars(amount: Decimal): string {
  const a = amount.abs();
  const sign = amount.isNegative() ? "-" : "";
  const rounded = a.gte(1000) ? halfUpSignificant(a, 3) : halfUp(a, 0);
  for (const [size, suffix] of [["1e9", "B"], ["1e6", "M"], ["1e3", "K"]] as const) {
    if (rounded.gte(size)) return `${sign}$${rounded.div(size).toString()}${suffix}`;
  }
  return `${sign}$${rounded.toFixed(0)}`;
}

/**
 * A strike as the engine's class names write it (the naming review, item 1): money to the cent at least, every further
 * place kept, never rounded: "$0.10", "$1.00", "$0.0125". It reads the strike as the engine does, so a sentence and
 * the class it names agree: "options at $0.10 a share" beside "Options ($0.10 strike)".
 */
export function strikeText(strike: Decimal | string | number): string {
  const d = strike instanceof D ? strike : parseExact(strike, "strike");
  return `$${d.toFixed(Math.max(2, d.decimalPlaces()))}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2022-06-30" → "Jun 30, 2022", as US founders write dates (M4i review). */
export function dateText(date: string | null): string | null {
  const m = date ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(date) : null;
  return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : date;
}

/**
 * The engine's words with their dates as the page writes them, "Jan 14, 2021" for "2021-01-14" (11n2, item 7; 11o,
 * item 1, a saved file that can't be opened).
 */
export function pageDates(text: string): string {
  return text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (iso) => dateText(iso) ?? iso);
}

/**
 * A per-share price as a founder reads it: to the cent when that's exact ("$4.00"), otherwise to six places, as the
 * editor shows them ("$0.384930") (0.5.0 plan, 05e; Jordan, after #69).
 */
export function sharePrice(p: Decimal): string {
  return halfUp(p, 20).decimalPlaces() <= 2 ? `$${halfUp(p, 2).toFixed(2)}` : `$${halfUp(p, 6).toFixed(6)}`;
}

/** "9.8%": a fraction as a percentage to one place. */
export function percent(fraction: Decimal): string {
  return `${halfUp(fraction.times(100), 1).toFixed(1)}%`;
}

/**
 * Reads a typed exit value: "100000000", "$100M", "100m", "1.5B", "250,000",
 * "250k", "$39.4M". Returns null if it isn't a non-negative amount.
 */
export function parseDollars(text: string): Decimal | null {
  const m = /^\s*\$?\s*([0-9][0-9,]*(?:\.[0-9]+)?|\.[0-9]+)\s*([kKmMbB]?)\s*$/.exec(text);
  if (!m) return null;
  const number = new D(m[1]!.replace(/,/g, ""));
  const scale = { "": "1", k: "1e3", m: "1e6", b: "1e9" }[m[2]!.toLowerCase() as "" | "k" | "m" | "b"];
  return number.times(scale);
}

/**
 * An amount as the exit box shows one (11l3, item 5): "300000000" → "$300,000,000", to the cent when it has cents.
 * Text that isn't an amount stays as it is, for the engine to name.
 */
export function amountText(text: string): string {
  const parsed = parseDollars(text);
  return parsed ? exitValueText(parsed) : text;
}

/**
 * A price as the editor shows it: as written when it has six decimal places
 * or fewer ("1.5", "0.05"), otherwise rounded to six ("3900000/1879091" →
 * "2.075472"). Text that isn't a price is left as it is.
 */
export function priceText(text: string): string {
  const fraction = /^(\d+)\/(\d+)$/.exec(text);
  if (fraction && !/^0+$/.test(fraction[2]!)) {
    const value = new D(fraction[1]!).div(fraction[2]!);
    return value.decimalPlaces() <= 6 ? value.toFixed() : halfUp(value, 6).toFixed(6);
  }
  if (/^\d+\.\d{7,}$/.test(text)) return halfUp(new D(text), 6).toFixed(6);
  return text;
}

/** A price typed as a fraction ("455000/1182033", as rounds produce) to six significant digits: "0.384930". Null otherwise. */
export function fractionValue(text: string): string | null {
  const m = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(text);
  if (!m || /^0+$/.test(m[2]!)) return null;
  return halfUpSignificant(new D(m[1]!).div(m[2]!), 6).toFixed();
}

/**
 * What a typed amount comes to, where that helps: "300M" → "$300,000,000",
 * and a long run of digits like "300000000" → "$300M". Null otherwise.
 */
export function amountHint(text: string): string | null {
  const parsed = parseDollars(text);
  if (!parsed) return null;
  if (/[kmb]\s*$/i.test(text)) return dollars(parsed);
  return parsed.gte("1000000") ? shortDollars(parsed) : null;
}

// An assumption code, or a range of them: "E7", "X10–X12"; since 11j2a the ledger's, "L2"; since 12d1 OCF's, "O23".
const CODE = String.raw`[RECXLO]\d+(?:[–-][RECXLO]?\d+)?`;
const CODES = String.raw`${CODE}(?:,\s*${CODE})*`;

/**
 * An engine message as the page shows it: without the assumption codes
 * ("(E7)", "(E17: …)", "(…; E12)") that point developers to docs/ASSUMPTIONS.md,
 * as with the breakpoint reasons. The engine's errors keep them.
 */
export function withoutCodes(message: string): string {
  return message
    .replace(new RegExp(String.raw`\s*\(${CODES}\)`, "g"), "")
    .replace(new RegExp(String.raw`\(${CODES}:\s*`, "g"), "(")
    .replace(new RegExp(String.raw`[;,]\s*${CODES}\)`, "g"), ")");
}

/**
 * A name's possessive (Jordan, 05e review; 11n2, item 5): "Founder A's", "Angel S's", and for a name ending in s after a
 * lowercase letter the apostrophe alone, "Other employees'", "Harbor Lane Partners'". The engine's words write it the same.
 */
export function possessive(name: unknown): string {
  const text = String(name);
  return /[a-z]s$/.test(text) ? `${text}'` : `${text}'s`;
}

/** Names in a sentence: "A", "A and B", "A, B and C". */
export function listed(names: readonly string[]): string {
  return names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
