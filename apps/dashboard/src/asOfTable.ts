// The cap table as of a date (11l1; notes/plan-2.0.md, section 3, "The cap table as of any date"; ASSUMPTIONS P15),
// from the engine's `ledgerAsOf` (L2): every event up to the last one dated on or before the date, undated ones among
// them, grants past their expiry out (L18). One row per holder holding shares, a column per class of stock, then
// options and warrants; the unissued pool on a row of its own. Each holder's share of the shares outstanding and of
// the fully diluted shares is counted as R2 counts fully diluted, and as the page has since M3: preferred as
// converted, and a warrant for a series at that series' ratio (R29). SAFEs and notes aren't shares yet: they're left
// out of both and listed below, with their amounts and terms. By class: each class of stock's authorized shares,
// from the charter (L16), and what's counted against them, as `over_authorized` counts it.
//
// The Table on the Cap table part shows it, and step 8 of the guided setup shows the same (11k2), so the two can
// never disagree. Its CSV is a local file, made on this computer.

import { D } from "spillpoint";
import type { CapTable, LedgerAsOf, LedgerWarning, Note, Safe, Security } from "spillpoint";

import { halfUp } from "./format.ts";

type Decimal = D;
const ZERO = new D(0);

export interface AsOfRow {
  holder: string;
  name: string;
  /** Shares in each class of stock, in the columns' order. */
  stock: Decimal[];
  /** Options at every strike, and warrants of every kind, in shares. */
  options: Decimal;
  warrants: Decimal;
  /** Of the shares outstanding, and of the fully diluted shares: fractions. */
  outstanding: Decimal;
  fullyDiluted: Decimal;
}

/** One class of stock, by what its charter authorizes (L16): null where none is recorded. */
export interface AsOfClass {
  id: string;
  name: string;
  authorized: Decimal | null;
  outstanding: Decimal;
  /**
   * What else is counted against its authorized: for common, options, warrants, the pool and preferred as converted; for
   * a series, warrants for it. Rounded up to a whole share (11l2).
   */
  reserved: Decimal;
  available: Decimal | null;
}

export interface AsOfConvertible {
  kind: "safe" | "note";
  id: string;
  holder: string;
  name: string;
  /** A SAFE's purchase amount, a note's principal. */
  amount: Decimal;
  /** Its cap and discount, and a note's interest, in words: "Post-money cap $8,000,000, 20% discount". */
  terms: string;
}

export interface AsOfView {
  asOf: string;
  /** The last event it runs to, by id, or null when none is dated on or before the date. */
  event: string | null;
  /** The classes of stock, common and each series, in the table's order: a column each. */
  stock: { id: string; name: string }[];
  /** Whether there are options or a pool to show, and warrants. */
  options: boolean;
  warrants: boolean;
  rows: AsOfRow[];
  pool: { shares: Decimal; fullyDiluted: Decimal };
  total: { stock: Decimal[]; options: Decimal; warrants: Decimal };
  convertibles: AsOfConvertible[];
  classes: AsOfClass[];
  /** What depends on the date: a grant past its expiry, a note past its maturity (L17, L18). */
  warnings: LedgerWarning[];
}

/** A security's shares as converted into common: preferred by its ratio, a warrant for a series by that series' (R29). */
function asConverted(ct: CapTable, security: string, shares: Decimal): Decimal {
  const of = (id: string) => ct.securities.find((s) => s.id === id);
  const s = of(security);
  const series = of(s?.kind === "warrant" ? s.underlying : security);
  return series?.kind === "preferred" ? shares.times(series.conversionRatio) : shares;
}

const isStock = (s: Security) => s.kind === "common" || s.kind === "preferred";
const sum = (xs: Decimal[]) => xs.reduce((a, b) => a.plus(b), ZERO);
const share = (part: Decimal, whole: Decimal) => (whole.isZero() ? ZERO : part.div(whole));
const pct = (fraction: Decimal) => `${halfUp(fraction.times(100), 4).toFixed()}%`;
const grouped = (n: Decimal) => {
  const [whole, frac] = n.toFixed().split(".");
  return `${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${frac ? `.${frac}` : ""}`;
};
const money = (n: Decimal) => `$${grouped(halfUp(n, 2))}`;

const capitalized = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/** A SAFE's terms in words, its cap and discount: "Post-money cap $8,000,000, 20% discount" (11l1; each holder's history, 11l2). */
export function safeTerms(f: Safe): string {
  return capitalized(
    [
      f.postMoneyCap ? `post-money cap ${money(f.postMoneyCap)}` : f.preMoneyCap ? `pre-money cap ${money(f.preMoneyCap)}` : "no cap",
      f.discount.isZero() ? "no discount" : `${pct(f.discount)} discount`,
    ].join(", "),
  );
}

/** A note's terms in words, its interest, cap and discount (11l1; each holder's history, 11l2). */
export function noteTerms(n: Note): string {
  return capitalized(
    [
      `${pct(n.interestRate)} simple interest from ${n.issueDate}`,
      n.valuationCap ? `pre-money cap ${money(n.valuationCap)}` : "no cap",
      n.discount.isZero() ? "no discount" : `${pct(n.discount)} discount`,
    ].join(", "),
  );
}

/** The cap table as of a date, as the Table shows it, from `ledgerAsOf`'s result. */
export function asOfView(dated: LedgerAsOf): AsOfView {
  const ct = dated.capTable;
  const kindOf = (id: string) => ct.securities.find((s) => s.id === id)?.kind;
  const stock = ct.securities.filter(isStock).map((s) => ({ id: s.id, name: s.name }));
  const of = (holder: string, test: (security: string) => boolean) => sum(ct.positions.filter((p) => p.holder === holder && test(p.security)).map((p) => p.shares));
  const converted = (holder: string | null, test: (security: string) => boolean) =>
    sum(ct.positions.filter((p) => (holder === null || p.holder === holder) && test(p.security)).map((p) => asConverted(ct, p.security, p.shares)));
  const stockTest = (id: string) => kindOf(id) === "common" || kindOf(id) === "preferred";
  const everything = () => true;
  const outstandingAll = converted(null, stockTest);
  const fullyDilutedAll = converted(null, everything).plus(ct.unissuedPool);
  const holding = ct.holders.filter((h) => ct.positions.some((p) => p.holder === h.id));
  const rows = holding.map((h) => ({
    holder: h.id,
    name: h.name,
    stock: stock.map((s) => of(h.id, (id) => id === s.id)),
    options: of(h.id, (id) => kindOf(id) === "option"),
    warrants: of(h.id, (id) => kindOf(id) === "warrant"),
    outstanding: share(converted(h.id, stockTest), outstandingAll),
    fullyDiluted: share(converted(h.id, everything), fullyDilutedAll),
  }));
  const byKind = (kind: Security["kind"]) => sum(ct.positions.filter((p) => kindOf(p.security) === kind).map((p) => p.shares));
  const authorized = new Map(dated.authorized.map((a) => [a.security, a.shares]));
  // L16: what's counted against a class's authorized shares, as `over_authorized` counts it. From the 11l1 review, item 3:
  // a conversion never issues a fraction of a share (the charter pays cash in its place), and shares are reserved whole,
  // so what's reserved is rounded up to a whole share, after rounding to 20 places, so a count whole in exact
  // arithmetic isn't taken a share up by 40-digit arithmetic (P2). Authorized and outstanding are whole, so what's
  // available is too, and below zero exactly when `over_authorized` is given.
  const classes = ct.securities.filter(isStock).map((s) => {
    const outstanding = sum(ct.positions.filter((p) => p.security === s.id).map((p) => p.shares));
    const exact =
      s.kind === "common"
        ? converted(null, (id) => id !== s.id).plus(ct.unissuedPool)
        : sum(ct.positions.filter((p) => { const w = ct.securities.find((x) => x.id === p.security); return w?.kind === "warrant" && w.underlying === s.id; }).map((p) => p.shares));
    const reserved = halfUp(exact, 20).ceil();
    const a = authorized.get(s.id) ?? null;
    return { id: s.id, name: s.name, authorized: a, outstanding, reserved, available: a ? a.minus(outstanding).minus(reserved) : null };
  });
  const nameOf = (id: string) => ct.holders.find((h) => h.id === id)?.name ?? id;
  const convertibles: AsOfConvertible[] = [
    ...(ct.unconvertedSafes ?? []).map((f) => ({ kind: "safe" as const, id: f.id, holder: f.holder, name: nameOf(f.holder), amount: f.purchaseAmount, terms: safeTerms(f) })),
    ...(ct.unconvertedNotes ?? []).map((n) => ({ kind: "note" as const, id: n.id, holder: n.holder, name: nameOf(n.holder), amount: n.principal, terms: noteTerms(n) })),
  ];
  return {
    asOf: dated.asOf,
    event: dated.event,
    stock,
    options: byKind("option").gt(0) || ct.unissuedPool.gt(0),
    warrants: byKind("warrant").gt(0),
    rows,
    pool: { shares: ct.unissuedPool, fullyDiluted: share(ct.unissuedPool, fullyDilutedAll) },
    total: { stock: stock.map((s) => sum(ct.positions.filter((p) => p.security === s.id).map((p) => p.shares))), options: byKind("option").plus(ct.unissuedPool), warrants: byKind("warrant") },
    convertibles,
    classes,
    warnings: dated.warnings,
  };
}

/** Whether the table has anything in it: shares, a pool, or a SAFE or note. */
export function hasAnything(v: AsOfView): boolean {
  return v.rows.length > 0 || v.pool.shares.gt(0) || v.convertibles.length > 0;
}

/** A field for a CSV line, quoted when it has to be. */
const field = (x: string) => (/[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x);
const line = (xs: string[]) => xs.map(field).join(",");
/** A number as a spreadsheet reads it: exact, no commas. A percentage to four places, half-up for reading (P2). */
const plain = (n: Decimal) => n.toFixed();
const percentCell = (f: Decimal) => halfUp(f.times(100), 4).toFixed(4);

/**
 * The table as a CSV, a local file (11l1): a line saying what it is, then the holders, their shares by class, options
 * and warrants and their shares of the company; the pool and the totals; the SAFEs and notes outstanding; and by
 * class. Each part has its own header line, after a blank line.
 */
export function asOfCsv(v: AsOfView, heading: string): string {
  const out: string[] = [line([heading])];
  const head = ["Holder", ...v.stock.map((s) => s.name), ...(v.options ? ["Options"] : []), ...(v.warrants ? ["Warrants"] : []), "Outstanding (%)", "Fully diluted (%)"];
  out.push("", line(head));
  for (const r of v.rows) {
    out.push(line([r.name, ...r.stock.map(plain), ...(v.options ? [plain(r.options)] : []), ...(v.warrants ? [plain(r.warrants)] : []), percentCell(r.outstanding), percentCell(r.fullyDiluted)]));
  }
  if (v.pool.shares.gt(0)) out.push(line(["Unissued option pool", ...v.stock.map(() => ""), ...(v.options ? [plain(v.pool.shares)] : []), ...(v.warrants ? [""] : []), "", percentCell(v.pool.fullyDiluted)]));
  const any = v.rows.length > 0 || v.pool.shares.gt(0);
  if (any) {
    out.push(line(["Total", ...v.total.stock.map(plain), ...(v.options ? [plain(v.total.options)] : []), ...(v.warrants ? [plain(v.total.warrants)] : []), v.rows.length > 0 ? "100.0000" : "", "100.0000"]));
  }
  if (v.convertibles.length > 0) {
    out.push("", line(["SAFE or note", "Holder", "Amount ($)", "Terms"]));
    for (const c of v.convertibles) out.push(line([c.kind === "safe" ? "SAFE" : "Note", c.name, plain(c.amount), c.terms]));
  }
  if (v.classes.length > 0) {
    out.push("", line(["Class", "Authorized", "Outstanding", "Reserved", "Available"]));
    for (const c of v.classes) out.push(line([c.name, c.authorized ? plain(c.authorized) : "Not recorded", plain(c.outstanding), plain(c.reserved), c.available ? plain(c.available) : ""]));
  }
  return `${out.join("\n")}\n`;
}

/** "Quillfern Labs, Inc." → "quillfern-labs-inc": a name as a file's name can carry it. */
export function slugOf(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** "quillfern-labs-inc-cap-table-2024-03-01.csv"; with no date, "quillfern-labs-inc-founder-a-history.csv" (11l2). */
export function csvName(name: string, what: string, date: string): string {
  const slug = slugOf(name);
  return `${slug ? `${slug}-` : ""}${what}${date ? `-${date}` : ""}.csv`;
}
