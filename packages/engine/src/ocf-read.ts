// Small readers for Open Cap Format JSON (M6). Each one refuses, by name, a
// value it can't read: OCF has no schema validator here (answer 12), so the
// importer checks every field it uses.

import type { Decimal } from "decimal.js";

import { D } from "./decimal.ts";
import { ImportRefusal } from "./errors.ts";
import type { OcfTerm } from "./stable-names.ts";
import { possessive } from "./words.ts";

export type Json = Record<string, unknown>;

export const malformed = (term: OcfTerm, subject: string, message: string): ImportRefusal =>
  new ImportRefusal("ocf", "malformed", term, subject, message);
export const unsupported = (term: OcfTerm, subject: string, message: string): ImportRefusal =>
  new ImportRefusal("ocf", "unsupported", term, subject, message);

export function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Whether a package gives a field (12g): one left out, one left empty and an amount with no number in it aren't given.
 * Only for a field OCF lets a package leave out, or one the ledger doesn't need: a field it needs is read as it stands.
 */
export function given(value: unknown): boolean {
  if (value == null || value === "") return false;
  if (!isObject(value)) return true;
  const keys = Object.keys(value);
  return keys.every((k) => k === "amount" || k === "currency") ? given(value.amount) : true;
}

/** O23: the approval a plan's adoption is dated by, its board's, else its stockholders'; undefined when it gives neither. */
export const approvalOf = (plan: Json): string | undefined => ["board_approval_date", "stockholder_approval_date"].find((field) => given(plan[field]));

/** A field every object of its type must give. */
export function required(o: Json, field: string, subject: string): unknown {
  if (o[field] == null) throw malformed("missing_field", subject, `${subject} has no ${field}, which OCF requires`);
  return o[field];
}

export function text(o: Json, field: string, subject: string): string {
  const v = required(o, field, subject);
  if (v === "") throw malformed("bad_value", subject, `${possessive(subject)} ${field} is empty, where OCF writes text`);
  if (typeof v !== "string") throw malformed("bad_value", subject, `${possessive(subject)} ${field} should be text`);
  return v;
}

export function ids(o: Json, field: string, subject: string): string[] {
  const v = required(o, field, subject);
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) throw malformed("bad_value", subject, `${possessive(subject)} ${field} should be a list of ids`);
  return v as string[];
}

/** OCF dates are YYYY-MM-DD. */
export function date(o: Json, field: string, subject: string): string {
  const v = text(o, field, subject);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  const ms = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  if (!m || Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== v) {
    throw malformed("bad_value", subject, `${possessive(subject)} ${field}, "${v}", isn't a date written YYYY-MM-DD`);
  }
  return v;
}

const NUMERIC = /^[+-]?\d+(\.\d+)?$/;

/**
 * A field whose value OCF doesn't allow there, as a refusal says it (12g): "tx-30's quantity is empty, where OCF writes a
 * number", never the empty value itself, which reads as a hole in the sentence.
 */
export function wrongValue(subject: string, field: string, value: unknown, wants: string, isnt: string): string {
  const its = `${possessive(subject)} ${field}`;
  if (value == null) return `${its} is missing, where OCF writes ${wants}`;
  if (value === "") return `${its} is empty, where OCF writes ${wants}`;
  return `${its}, ${JSON.stringify(value)}, isn't ${isnt}`;
}

/** An id a refusal names, or words for one that's empty or isn't text (12g): "a stock class with no id". */
export function idWords(id: unknown, what: string): string {
  if (typeof id === "string") return id === "" ? `${what} with no id` : id;
  return id == null ? `${what} with no id` : JSON.stringify(id);
}

/** OCF's Numeric: a number written as a decimal string, kept as written so its decimal places can be counted (O4). */
export function numericText(value: unknown, field: string, subject: string): string {
  // Some OCF integers (a convertible's seniority) are JSON numbers; a whole JSON number is exact.
  if (typeof value === "number" && Number.isSafeInteger(value)) return String(value);
  if (typeof value !== "string" || !NUMERIC.test(value)) {
    throw malformed("bad_value", subject, wrongValue(subject, field, value, "a number", "a number written as OCF writes one"));
  }
  return value;
}

export function numeric(o: Json, field: string, subject: string): Decimal {
  return new D(numericText(required(o, field, subject), field, subject));
}

export function optionalNumeric(o: Json, field: string, subject: string): Decimal | null {
  return o[field] == null ? null : numeric(o, field, subject);
}

/** A share count: OCF allows fractions, but a cap table holds whole shares, so a fraction is refused (O5). */
export function shares(o: Json, field: string, subject: string): Decimal {
  const n = numeric(o, field, subject);
  if (n.isNegative() || n.isZero()) throw malformed("bad_value", subject, `${possessive(subject)} ${field} should be more than zero`);
  if (!n.isInteger()) throw unsupported("fractional_shares", subject, `${subject} has ${shown(n)} shares; spillpoint holds whole shares only`);
  return n;
}

/** OCF's Monetary, `{amount, currency}`. Every currency has already been checked as US dollars (O2). */
export function money(o: Json, field: string, subject: string): { amount: Decimal; written: string } {
  const m = required(o, field, subject);
  if (!isObject(m)) throw malformed("bad_value", subject, `${possessive(subject)} ${field} should be an amount and a currency`);
  const written = numericText(m.amount, `${field}.amount`, subject);
  return { amount: new D(written), written };
}

/** A price paid, or an exercise price: zero or more (12g). `readOcf` doesn't need a price paid, and a ledger does. */
export function priceOf(o: Json, field: string, subject: string): { amount: Decimal; written: string } {
  const m = money(o, field, subject);
  if (m.amount.isNegative()) throw malformed("bad_value", subject, `${possessive(subject)} ${field} should be zero or more`);
  return m;
}

/** A share count as the case-file format writes one, a JSON number: too many to hold exactly is refused. */
export function wholeNumber(shares: Decimal, subject: string): number {
  const n = shares.toNumber();
  if (!Number.isSafeInteger(n)) throw unsupported("too_many_shares", subject, `${subject} holds ${shares.toString()} shares, more than a cap table here can hold exactly`);
  return n;
}

/** Decimal places as written: "1.50" has 2, "2" has none. */
export function decimalPlaces(written: string): number {
  const dot = written.indexOf(".");
  return dot < 0 ? 0 : written.length - dot - 1;
}

/** A number for a message: 3,400,000. */
export function shown(n: Decimal): string {
  const [whole, fraction] = n.toFixed().split(".");
  return whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (fraction ? `.${fraction}` : "");
}

/** A number as the case-file format writes it: no exponent, no trailing zeros ("1.20" is "1.2"). */
export function asWritten(n: Decimal): string {
  return n.toFixed();
}
