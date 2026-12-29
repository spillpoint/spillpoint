// The cap table as the editor holds it: everything as typed, so a half-typed
// number stays on screen, and the engine reads it only when it's turned into
// an exit input (the case-file format, ASSUMPTIONS C1–C4).
//
// The editor covers what the engine supports at exit (M3 plan, answer 6):
// holders, common stock, options with strikes, preferred series with their
// preference, participation and cap, seniority tiers, one conversion group
// (E17 refuses more), the unissued pool, and the range to explore. Since M5k
// it also covers SAFEs and convertible notes still outstanding at a sale (C8,
// C9), and the sale's date, which notes accrue interest up to (X3); since
// M5k2, warrants (C4, R29) and a series' cumulative dividends (C5, X2–X5),
// which accrue up to the sale's date too; since M5k3, a management carve-out
// (C6, X6, X7); and since M5l, payment schedules, for escrow and earnouts
// (C7, X8). The sale's date, the carve-out and the payment schedules are the
// sale's terms, not the cap table's: the editor keeps them in an "Exit terms"
// card that stays editable on a cap table built from rounds, and they're
// carried across each rebuild of the rounds (M5 plan, item 13).
// Anti-dilution is kept as loaded but not edited: at exit it matters only
// through the conversion price, which is edited directly (SPEC, Anti-dilution).

import { D, InputError, UnsupportedTermError, parseExact, prepare, readExit } from "spillpoint";
import type { ExitInput, Participation, PreparedCapTable } from "spillpoint";

import { blankMessage, exitFieldName } from "./blankNames.ts";
import { amountText, parseDollars, possessive, priceText, withoutCodes } from "./format.ts";

export interface DraftHolder {
  /** The editor's own handle, stable while names change. */
  key: string;
  /** The id from a loaded file, kept so saved files and errors match it; new holders get one from their name. */
  fileId: string | null;
  name: string;
}

interface DraftClassBase {
  key: string;
  fileId: string | null;
  name: string;
}

export type PriceField = "strike" | "originalIssuePrice" | "conversionPrice";

/** A series' cumulative dividends (C5): a rate as typed, as a percentage of the issue price a year. */
export interface DraftDividend {
  rate: string;
  /** Simple, Actual/365 (X2), or compounding once a year on the accrual start's anniversaries (X5). */
  method: "simple" | "compounding";
  accrualStart: string;
  /** What a series that converts does with them: gives them up, or is still paid them, in its own tier (X5). */
  onConversion: "forfeited" | "paid";
}

/**
 * A loaded price too long to read ("3900000/1879091", as rounds produce) is
 * shown to six decimal places, and its exact value is kept here and used
 * until someone edits the field; from then on, what they typed is used.
 */
type ExactPrices = Partial<Record<PriceField, string>>;

export type DraftSecurity =
  | (DraftClassBase & { kind: "common" })
  | (DraftClassBase & { kind: "option"; strike: string; exact: ExactPrices })
  | (DraftClassBase & {
      kind: "warrant";
      strike: string;
      /** What it buys: "common", or a preferred series by key; blank once that series is removed, for someone to choose again. */
      underlying: string;
      exact: ExactPrices;
    })
  | (DraftClassBase & {
      kind: "preferred";
      exact: ExactPrices;
      originalIssuePrice: string;
      /** Blank means the original issue price: no anti-dilution adjustment. */
      conversionPrice: string;
      preferenceMultiple: string;
      participation: Participation;
      /** Only read for participating_capped (E7). */
      capMultiple: string;
      /** 1 is paid first; series with the same number are pari passu (SPEC, Tiers). */
      rank: number;
      antiDilution: string;
      antiDilutionA: string | null;
      /** Null for none. */
      dividend: DraftDividend | null;
    });

export type DraftPreferred = Extract<DraftSecurity, { kind: "preferred" }>;

/** A SAFE still outstanding at a sale (C8): paid its Cash-Out Amount or its Conversion Amount, whichever is worth more (X1, X9, X13, X14). */
export interface DraftSafe {
  key: string;
  fileId: string | null;
  /** The holder, by editor key. */
  holder: string;
  purchaseAmount: string;
  /** Post-money and pre-money SAFEs differ in what their cap divides (X1, X14). */
  cap: "post" | "pre" | "none";
  capAmount: string;
  /** As a percentage, as people type it: "20" for a fraction of 0.2. */
  discount: string;
  /** The series whose tier its Cash-Out Amount joins, by key; null for the default, the most junior tier (X9). */
  ranksWith: string | null;
}

export type ConversionBase = "with_pool" | "without_pool" | "common_only";

/** A schedule of payments (C7): a closing and later payments, each a label and an amount as typed. */
export interface DraftSchedule {
  key: string;
  fileId: string | null;
  /** What it's called on the page; optional in the file. */
  description: string;
  payments: { key: string; label: string; amount: string }[];
}

/**
 * A management carve-out (C6): marginal tiers of the exit value from $0, each
 * starting where the one before ends, so only where each ends is typed; and
 * the people it's split among, by percentage.
 */
export interface DraftCarveOut {
  /** Paid before all preferences (the default), or alongside them in the most senior tier (X7). */
  timing: "before_preferences" | "alongside_preferences";
  /** Blank `to`: no upper end. Percentages of the exit value, as typed. */
  tiers: { key: string; to: string; percent: string }[];
  /** Each recipient, by holder key, with their share of it as a percentage. */
  allocation: { key: string; holder: string; percent: string }[];
}

/** A convertible note still outstanding at a sale (C9): repaid as debt, or converted, whichever is worth more (X3, X10–X12, X15). */
export interface DraftNote {
  key: string;
  fileId: string | null;
  holder: string;
  principal: string;
  /** Simple interest, as a percentage a year. */
  interestRate: string;
  issueDate: string;
  /** Pre-money; blank for none. */
  valuationCap: string;
  conversionBase: ConversionBase;
  discount: string;
  repaymentMultiple: string;
}

export interface Draft {
  holders: DraftHolder[];
  securities: DraftSecurity[];
  /** Shares as typed, by `${holder key}/${security key}`. Blank means no position. */
  shares: Record<string, string>;
  pool: string;
  /** SAFEs and convertible notes still outstanding at the sale, in the order loaded or added. */
  safes: DraftSafe[];
  notes: DraftNote[];
  /** The sale's date, YYYY-MM-DD, or blank: notes accrue interest up to it (X3, C9). */
  exitDate: string;
  /** Null for none. */
  carveOut: DraftCarveOut | null;
  /** Escrow and earnouts: each schedule is one way the sale could be paid over time (C7, X8). */
  schedules: DraftSchedule[];
  /** The one conversion group: series that convert together by a class vote (E11). No members, no group. */
  group: { members: string[]; threshold: string; rule: "more_than" | "at_least" };
  range: [string, string];
  /** The range's end last changed, 0 for From and 1 for To: where a message about the two together goes (11l3, item 5). */
  rangeEdited?: 0 | 1;
  /**
   * The order a loaded file listed positions and tiers in, by key, so building
   * it back gives the engine the same input: reasons name a tier's series in
   * this order. New rows follow, in the editor's order.
   */
  order: string[];
  /** Hands out keys for new rows. */
  nextKey: number;
}

export const sharesKey = (holder: string, security: string) => `${holder}/${security}`;

// ---------- reading an exit input into a draft ----------

type Json = Record<string, unknown>;

const str = (v: unknown) => (v == null ? "" : String(v));
/** Share counts are shown grouped, as founders write them. */
const grouped = (v: unknown) => {
  const s = str(v);
  return /^\d+$/.test(s) ? s.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : s;
};

/**
 * "0.2" → "20": a fraction as the percentage people type, exactly. Blank
 * stays blank; anything unreadable stays as it is. The percentage is shown in
 * full, so turning it back gives the engine the same number: even "1/3" comes
 * back as the 40-digit decimal the engine reads it as (E14).
 */
export function fractionToPercent(v: unknown): string {
  if (v == null || v === "") return "";
  try {
    return parseExact(v, "percent").times(100).toFixed();
  } catch {
    return String(v);
  }
}

/** "6.5" or "6.5%" → "0.065", exactly; blank stays blank; anything else goes through as typed, for the engine to name. */
export function percentToFraction(v: unknown): unknown {
  if (typeof v !== "string") return v;
  const t = percentText(v);
  if (t === "") return "";
  return /^\d+(\.\d+)?$/.test(t) ? new D(t).div(100).toFixed() : t;
}

/** A cap table the page can't show in full: refused, never shown with something left out or read as something else. */
export class NotShownYet extends Error {
  override name = "NotShownYet";
  /** False for a field nobody models, such as a misspelling: then the engine's own message says more. */
  readonly known: boolean;

  constructor(message: string, known = true) {
    super(message);
    this.known = known;
  }
}

/** What the editor carries, kind by kind. Anything else on a cap table is refused, never dropped. */
const SHOWN_FIELDS: Record<string, readonly string[]> = {
  common: ["id", "name", "kind"],
  option: ["id", "name", "kind", "strike"],
  warrant: ["id", "name", "kind", "strike", "underlying"],
  preferred: [
    "id", "name", "kind", "original_issue_price", "conversion_price", "conversion_ratio", "preference_multiple",
    "participation", "cap_multiple", "anti_dilution", "anti_dilution_a", "cumulative_dividend", "approx",
  ],
};
const SHOWN_TABLE_FIELDS = [
  "holders", "securities", "seniority", "conversion_groups", "positions", "unissued_pool", "unconverted_safes", "unconverted_notes", "carve_out", "totals",
];
/** What the editor carries for each SAFE and note still outstanding (C8, C9). */
const SHOWN_OUTSTANDING_FIELDS: Record<"unconverted_safes" | "unconverted_notes", readonly string[]> = {
  unconverted_safes: ["id", "holder", "purchase_amount", "post_money_cap", "pre_money_cap", "discount", "cash_out_ranks_with"],
  unconverted_notes: [
    "id", "holder", "principal", "interest_rate", "interest_method", "issue_date", "valuation_cap", "cap_type", "conversion_base", "discount", "repayment_multiple",
  ],
};
/**
 * Terms the engine models that the page doesn't show yet, by field, as a
 * founder would name them. None is left since M5k3; the check stays for the
 * next one.
 */
const TERM_NAMES: Record<string, string> = {};

/**
 * The page shows a cap table only if it can show all of it. A security of a
 * kind it doesn't know is refused, never treated as common stock; so is a term
 * it doesn't carry, such as a series' cumulative dividends, never dropped.
 * Run before anything else reads the cap table, so a founder hears what the
 * page can't show rather than what the engine would need to run it.
 */
export function checkShown(capTable: unknown): void {
  if (capTable == null || typeof capTable !== "object") return;
  const ct = capTable as Json;
  const refuse = (what: string, known = true) => {
    throw new NotShownYet(`It has ${what}, which this page doesn't show yet. It won't open a cap table it can't show in full.`, known);
  };
  for (const field of Object.keys(ct)) {
    const value = ct[field];
    const empty = value == null || (Array.isArray(value) && value.length === 0);
    if (!SHOWN_TABLE_FIELDS.includes(field) && !empty) refuse(TERM_NAMES[field] ?? `"${field}"`, field in TERM_NAMES);
  }
  if (Array.isArray(ct.conversion_groups) && ct.conversion_groups.length > 1) refuse("more than one group of series that must convert together");
  const holderName = (id: unknown) => str((Array.isArray(ct.holders) ? (ct.holders as Json[]) : []).find((h) => h?.id === id)?.name) || str(id);
  for (const list of ["unconverted_safes", "unconverted_notes"] as const) {
    if (!Array.isArray(ct[list])) continue;
    for (const x of ct[list] as Json[]) {
      if (x == null || typeof x !== "object") continue;
      const extra = Object.keys(x).find((f) => !SHOWN_OUTSTANDING_FIELDS[list].includes(f) && x[f] != null);
      if (extra) refuse(`"${extra}" on ${possessive(holderName(x.holder))} ${list === "unconverted_safes" ? "SAFE" : "convertible note"}`, false);
    }
  }
  checkShownCarveOut(ct.carve_out);
  if (!Array.isArray(ct.securities)) return;
  for (const s of ct.securities as Json[]) {
    if (s == null || typeof s !== "object") continue;
    const name = str(s.name) || str(s.id);
    const fields = SHOWN_FIELDS[str(s.kind)];
    if (!fields) {
      throw new NotShownYet(
        `It has ${name}, a kind of security ("${str(s.kind)}") this page doesn't know. It won't open the cap table rather than treat it as something it isn't.`,
      );
    }
    const extra = Object.keys(s).find((f) => !fields.includes(f) && s[f] != null);
    if (extra) refuse(`${TERM_NAMES[extra] ?? `"${extra}"`} on ${name}`, extra in TERM_NAMES);
  }
}

/** C6: what the editor carries for a carve-out, at each level, on the cap table or on the sale. */
export function checkShownCarveOut(carve: unknown): void {
  if (carve == null || typeof carve !== "object") return;
  const c = carve as Json;
  const extra = (x: unknown, fields: string[]) => (x != null && typeof x === "object" ? Object.keys(x).find((f) => !fields.includes(f) && (x as Json)[f] != null) : undefined);
  const found =
    extra(c, ["timing", "tiers", "allocation"]) ??
    [...(Array.isArray(c.tiers) ? c.tiers : []), ...(Array.isArray(c.allocation) ? c.allocation : [])].map((x) => extra(x, ["from", "to", "percent", "holder"])).find(Boolean);
  if (found) throw new NotShownYet(`It has "${found}" on its management carve-out, which this page doesn't show yet. It won't open a cap table it can't show in full.`, false);
}

/**
 * A draft of an exit input already in the case-file format, such as an
 * example. Its carve-out is a term of the sale, given on the exit (C6, 0.3.0),
 * or, as older inputs give it, on the cap table.
 */
export function draftFromExit(exit: unknown): Draft {
  const e = exit as Json;
  const ct = e.cap_table as Json;
  checkShown(ct);
  checkShownCarveOut(e.carve_out);
  let n = 0;
  const key = () => `k${++n}`;
  const holderKeys = new Map<string, string>();
  const holders = (ct.holders as Json[]).map((h) => {
    const k = key();
    holderKeys.set(str(h.id), k);
    return { key: k, fileId: str(h.id), name: str(h.name) };
  });
  const tierOf = new Map<string, number>();
  (ct.seniority as string[][]).forEach((tier, i) => tier.forEach((sid) => tierOf.set(sid, i + 1)));
  const securityKeys = new Map<string, string>();
  // checkShown has refused anything but common, options and preferred, with only the fields the editor carries.
  const securities = (ct.securities as Json[]).map((s): DraftSecurity => {
    const k = key();
    const id = str(s.id);
    securityKeys.set(id, k);
    const base = { key: k, fileId: id, name: str(s.name) };
    const exact: ExactPrices = {};
    const shown = (field: PriceField, price: string) => {
      const text = priceText(price);
      if (text !== price) exact[field] = price;
      return text;
    };
    if (s.kind === "option") return { ...base, kind: "option", strike: shown("strike", str(s.strike)), exact };
    // Its underlying is the series' id for now: the series may come later in the list. Made a key below.
    if (s.kind === "warrant") return { ...base, kind: "warrant", strike: shown("strike", str(s.strike)), underlying: str(s.underlying), exact };
    if (s.kind === "preferred") {
      const div = s.cumulative_dividend as Json | null | undefined;
      const oip = str(s.original_issue_price);
      const cp = str(s.conversion_price);
      return {
        ...base,
        kind: "preferred",
        exact,
        originalIssuePrice: shown("originalIssuePrice", oip),
        // Blank: the same as the issue price, exactly.
        conversionPrice: cp === oip || cp === "" ? "" : shown("conversionPrice", cp),
        preferenceMultiple: str(s.preference_multiple),
        participation: s.participation as Participation,
        capMultiple: str(s.cap_multiple),
        rank: tierOf.get(id) ?? 1,
        antiDilution: str(s.anti_dilution) || "none",
        antiDilutionA: s.anti_dilution_a == null ? null : str(s.anti_dilution_a),
        dividend:
          div == null
            ? null
            : {
                rate: fractionToPercent(div.rate),
                method: div.method === "compounding" ? "compounding" : "simple",
                accrualStart: str(div.accrual_start),
                onConversion: div.on_conversion === "paid" ? "paid" : "forfeited",
              },
      };
    }
    return { ...base, kind: "common" };
  });
  for (const s of securities) if (s.kind === "warrant" && s.underlying !== "common") s.underlying = securityKeys.get(s.underlying) ?? "";
  const shares: Record<string, string> = {};
  const order: string[] = (ct.seniority as string[][]).flat().map((sid) => securityKeys.get(sid)!);
  for (const p of ct.positions as Json[]) {
    const k = sharesKey(holderKeys.get(str(p.holder))!, securityKeys.get(str(p.security))!);
    shares[k] = grouped(p.shares);
    order.push(k);
  }
  // C4: a bare list is "more than 50%"; the editor shows the long form.
  const g = ((ct.conversion_groups as unknown[] | undefined) ?? [])[0];
  const group: Draft["group"] =
    g == null
      ? { members: [], threshold: "50", rule: "more_than" }
      : Array.isArray(g)
        ? { members: g.map((sid) => securityKeys.get(str(sid))!), threshold: "50", rule: "more_than" }
        : {
            members: ((g as Json).series as string[]).map((sid) => securityKeys.get(sid)!),
            threshold: str((g as Json).vote_threshold_percent) || "50",
            rule: (g as Json).vote_rule === "at_least" ? "at_least" : "more_than",
          };
  const holderKey = (id: unknown) => holderKeys.get(str(id)) ?? str(id);
  const safes = ((ct.unconverted_safes as Json[] | undefined) ?? []).map(
    (f): DraftSafe => ({
      key: key(),
      fileId: str(f.id),
      holder: holderKey(f.holder),
      purchaseAmount: str(f.purchase_amount),
      cap: f.post_money_cap != null ? "post" : f.pre_money_cap != null ? "pre" : "none",
      capAmount: str(f.post_money_cap ?? f.pre_money_cap),
      discount: fractionToPercent(f.discount),
      ranksWith: f.cash_out_ranks_with == null ? null : (securityKeys.get(str(f.cash_out_ranks_with)) ?? null),
    }),
  );
  const notes = ((ct.unconverted_notes as Json[] | undefined) ?? []).map(
    (x): DraftNote => ({
      key: key(),
      fileId: str(x.id),
      holder: holderKey(x.holder),
      principal: str(x.principal),
      interestRate: fractionToPercent(x.interest_rate),
      issueDate: str(x.issue_date),
      valuationCap: str(x.valuation_cap),
      conversionBase: (str(x.conversion_base) || "with_pool") as ConversionBase,
      discount: fractionToPercent(x.discount),
      repaymentMultiple: str(x.repayment_multiple),
    }),
  );
  const carve = (e.carve_out ?? ct.carve_out) as Json | null | undefined;
  const carveOut: DraftCarveOut | null =
    carve == null
      ? null
      : {
          timing: carve.timing === "alongside_preferences" ? "alongside_preferences" : "before_preferences",
          // C6: each tier starts where the one before ends, which the engine checks, so only its end is kept.
          tiers: ((carve.tiers as Json[] | undefined) ?? []).map((t) => ({ key: key(), to: str(t.to), percent: str(t.percent) })),
          allocation: ((carve.allocation as Json[] | undefined) ?? []).map((a) => ({ key: key(), holder: holderKey(a.holder), percent: str(a.percent) })),
        };
  const schedules = ((e.payment_schedules as Json[] | undefined) ?? []).map(
    (sch): DraftSchedule => ({
      key: key(),
      fileId: str(sch.id),
      description: str(sch.description),
      payments: ((sch.payments as Json[] | undefined) ?? []).map((p) => ({ key: key(), label: str(p.label), amount: str(p.amount) })),
    }),
  );
  const range = e.range as unknown[];
  return {
    holders,
    securities,
    shares,
    pool: ct.unissued_pool == null || str(ct.unissued_pool) === "0" ? "" : grouped(ct.unissued_pool),
    safes,
    notes,
    exitDate: str(e.exit_date),
    carveOut,
    schedules,
    group,
    // 11l3, item 5: the range's ends as the exit box shows amounts, "$300,000,000"; exact, and read back the same.
    range: [amountText(str(range[0])), amountText(str(range[1]))],
    order,
    nextKey: n + 1,
  };
}

/** Starting from scratch: one founder with all the common stock, and a range to explore. */
/**
 * 11k1: the payouts' cap table while the record has no stock yet: nothing in it, the sale's terms and range kept as
 * typed, so they're there once stock is issued.
 */
export function withoutStock(d: Draft): Draft {
  return { ...d, holders: [], securities: [], shares: {}, pool: "", safes: [], notes: [], group: { members: [], threshold: "50", rule: "more_than" }, order: [] };
}

export function scratchDraft(): Draft {
  return {
    holders: [{ key: "k1", fileId: null, name: "Founder" }],
    securities: [{ key: "k2", fileId: null, kind: "common", name: "Common Stock" }],
    shares: { [sharesKey("k1", "k2")]: "10,000,000" },
    pool: "",
    safes: [],
    notes: [],
    exitDate: "",
    carveOut: null,
    schedules: [],
    group: { members: [], threshold: "50", rule: "more_than" },
    range: ["$0", "$100,000,000"],
    order: [],
    nextKey: 3,
  };
}

// ---------- edits ----------

/** Typing in a price field: from now on the typed price is used, not the exact one it was loaded with. */
export function setPrice(d: Draft, key: string, field: PriceField, text: string): Draft {
  return {
    ...d,
    securities: d.securities.map((s) => {
      if (s.key !== key || s.kind === "common") return s;
      const { [field]: _dropped, ...exact } = s.exact;
      return { ...s, [field]: text, exact } as DraftSecurity;
    }),
  };
}

export function addHolder(d: Draft): Draft {
  const key = `k${d.nextKey}`;
  return { ...d, holders: [...d.holders, { key, fileId: null, name: "New holder" }], nextKey: d.nextKey + 1 };
}

/**
 * A new class. Its price starts blank for someone to type (13a): an option's or warrant's strike, and a series'
 * original issue price, which its preference is a multiple of. Filled in, a strike of 0 paid options as if they were
 * stock, and nothing said it was never entered. A series' preference of 1x, non-participating, is the standard term.
 */
export function addSecurity(d: Draft, kind: DraftSecurity["kind"]): Draft {
  const key = `k${d.nextKey}`;
  const base = { key, fileId: null };
  let added: DraftSecurity;
  let securities = d.securities;
  if (kind === "common") added = { ...base, kind, name: "Common Stock" };
  else if (kind === "option") added = { ...base, kind, name: "New option class", strike: "", exact: {} };
  else if (kind === "warrant") added = { ...base, kind, name: "New warrant class", strike: "", underlying: "", exact: {} };
  else {
    // A new series gets a tier of its own, paid first, as later rounds usually are; change it under "Who is paid first".
    securities = securities.map((s) => (s.kind === "preferred" ? { ...s, rank: s.rank + 1 } : s));
    added = {
      ...base,
      kind,
      name: "New preferred series",
      exact: {},
      originalIssuePrice: "",
      conversionPrice: "",
      preferenceMultiple: "1",
      participation: "non_participating",
      capMultiple: "",
      rank: 1,
      antiDilution: "none",
      antiDilutionA: null,
      dividend: null,
    };
  }
  return { ...d, securities: [...securities, added], nextKey: d.nextKey + 1 };
}

/**
 * Removing a holder or a class removes its shares too; a holder's SAFEs and
 * notes go with it; a class leaves the conversion group, a SAFE that ranked
 * with it goes back to the default, the most junior tier (X9), and a warrant
 * for it is left asking which class it buys, never quietly given another.
 */
export function removeRow(d: Draft, key: string): Draft {
  const shares = Object.fromEntries(Object.entries(d.shares).filter(([k]) => !k.split("/").includes(key)));
  return {
    ...d,
    holders: d.holders.filter((h) => h.key !== key),
    securities: d.securities.filter((s) => s.key !== key).map((s) => (s.kind === "warrant" && s.underlying === key ? { ...s, underlying: "" } : s)),
    shares,
    safes: d.safes.filter((f) => f.holder !== key).map((f) => (f.ranksWith === key ? { ...f, ranksWith: null } : f)),
    notes: d.notes.filter((n) => n.holder !== key),
    // A holder's share of the carve-out goes with them; the shares left then don't add up to 100%, which the engine says.
    carveOut: d.carveOut && { ...d.carveOut, allocation: d.carveOut.allocation.filter((a) => a.holder !== key) },
    group: { ...d.group, members: d.group.members.filter((m) => m !== key) },
  };
}

/** How many SAFEs and notes a holder has outstanding, for the "remove?" question. */
export function outstandingHeldBy(d: Draft, key: string): { safes: number; notes: number } {
  return { safes: d.safes.filter((f) => f.holder === key).length, notes: d.notes.filter((n) => n.holder === key).length };
}

/** A new SAFE, its holder not chosen yet (11l3, item 1): a post-money cap, the YC standard, with its amounts blank for the engine to ask for. */
export function addSafe(d: Draft): Draft {
  const safe: DraftSafe = {
    key: `k${d.nextKey}`, fileId: null, holder: "", purchaseAmount: "", cap: "post", capAmount: "", discount: "", ranksWith: null,
  };
  return { ...d, safes: [...d.safes, safe], nextKey: d.nextKey + 1 };
}

/** A new note, its holder not chosen yet (11l3, item 1): the common terms (C9's defaults), with its amounts and dates blank. */
export function addNote(d: Draft): Draft {
  const note: DraftNote = {
    key: `k${d.nextKey}`, fileId: null, holder: "", principal: "", interestRate: "", issueDate: "", valuationCap: "",
    conversionBase: "with_pool", discount: "", repaymentMultiple: "1",
  };
  return { ...d, notes: [...d.notes, note], nextKey: d.nextKey + 1 };
}

/** One SAFE or note changed. */
export function setSafe(d: Draft, key: string, change: Partial<DraftSafe>): Draft {
  return { ...d, safes: d.safes.map((f) => (f.key === key ? { ...f, ...change } : f)) };
}
export function setNote(d: Draft, key: string, change: Partial<DraftNote>): Draft {
  return { ...d, notes: d.notes.map((n) => (n.key === key ? { ...n, ...change } : n)) };
}

/** A new carve-out, before all preferences (the default, C6), one tier with no upper end, all to one recipient not chosen yet (11l3, item 1). */
export function addCarveOut(d: Draft): Draft {
  const n = d.nextKey;
  return {
    ...d,
    carveOut: { timing: "before_preferences", tiers: [{ key: `k${n}`, to: "", percent: "" }], allocation: [{ key: `k${n + 1}`, holder: "", percent: "100" }] },
    nextKey: n + 2,
  };
}

/** A new row in the carve-out: a tier after the last, or a recipient with no share yet. */
export function addCarveOutRow(d: Draft, list: "tiers" | "allocation"): Draft {
  if (!d.carveOut) return d;
  const key = `k${d.nextKey}`;
  const carveOut =
    list === "tiers"
      ? { ...d.carveOut, tiers: [...d.carveOut.tiers, { key, to: "", percent: "" }] }
      : { ...d.carveOut, allocation: [...d.carveOut.allocation, { key, holder: "", percent: "" }] };
  return { ...d, carveOut, nextKey: d.nextKey + 1 };
}

/** A new payment schedule: a closing and an earnout, their amounts blank for the engine to ask for (C7). */
export function addSchedule(d: Draft): Draft {
  const n = d.nextKey;
  const schedule: DraftSchedule = {
    key: `k${n}`,
    fileId: null,
    description: "",
    payments: [
      { key: `k${n + 1}`, label: "Closing", amount: "" },
      { key: `k${n + 2}`, label: "Earnout", amount: "" },
    ],
  };
  return { ...d, schedules: [...d.schedules, schedule], nextKey: n + 3 };
}

/** A payment added at the end of a schedule. */
export function addPayment(d: Draft, scheduleKey: string): Draft {
  const key = `k${d.nextKey}`;
  return {
    ...d,
    schedules: d.schedules.map((s) => (s.key === scheduleKey ? { ...s, payments: [...s.payments, { key, label: "", amount: "" }] } : s)),
    nextKey: d.nextKey + 1,
  };
}

/**
 * The sale's terms carried onto a cap table built again from the rounds
 * (M5 plan, item 13): its date, its carve-out and its payment schedules, as
 * typed. The rebuilt table gives its holders new keys, so the carve-out's
 * recipients are matched by id; one the rounds no longer have is left blank,
 * for the engine to ask for, never given to someone else.
 */
export function carryExitTerms(from: Draft, onto: Draft): Draft {
  const oldIds = buildExit(from).holderIds;
  const newKeys = new Map([...buildExit(onto).holderIds].map(([key, id]) => [id, key]));
  const recipient = (key: string) => newKeys.get(oldIds.get(key) ?? "") ?? "";
  // The carried rows get keys after the rebuilt table's, so no two rows share one.
  let n = onto.nextKey;
  const fresh = () => `k${n++}`;
  const carveOut = from.carveOut && {
    timing: from.carveOut.timing,
    tiers: from.carveOut.tiers.map((t) => ({ ...t, key: fresh() })),
    allocation: from.carveOut.allocation.map((a) => ({ ...a, key: fresh(), holder: recipient(a.holder) })),
  };
  const schedules = from.schedules.map((sch) => ({ ...sch, key: fresh(), payments: sch.payments.map((p) => ({ ...p, key: fresh() })) }));
  return { ...onto, exitDate: from.exitDate, carveOut, schedules, nextKey: n };
}

export function removeOutstanding(d: Draft, key: string): Draft {
  return { ...d, safes: d.safes.filter((f) => f.key !== key), notes: d.notes.filter((n) => n.key !== key) };
}

/** The shares one row holds, as typed and readable, for the "remove?" question. */
export function sharesHeldBy(d: Draft, key: string): D {
  let total = new D(0);
  for (const [k, v] of Object.entries(d.shares)) {
    const n = v.replace(/[,\s]/g, "");
    if (k.split("/").includes(key) && /^\d+$/.test(n)) total = total.plus(n);
  }
  return total;
}

// ---------- building the exit input ----------

/** Keys in the loaded file's order first, then the rest as they come. */
function inLoadedOrder<T>(items: T[], key: (item: T) => string, order: readonly string[]): T[] {
  const at = new Map(order.map((k, i) => [k, i]));
  return items
    .map((item, i) => ({ item, rank: at.get(key(item)) ?? order.length + i }))
    .sort((a, b) => a.rank - b.rank)
    .map((x) => x.item);
}

/** What one editor field is called in the engine's error paths, so its message lands next to it. */
export interface Built {
  /** The exit input, in the case-file format. */
  json: { cap_table: Json; range: string[]; exit_values: string[]; exit_date?: string; carve_out?: Json; payment_schedules?: Json[] };
  /** Engine path ("exit.cap_table.securities[2].cap_multiple") to the editor field it names. */
  fields: Map<string, string>;
  /** Each holder's id in this input, by editor key; and back. */
  holderIds: Map<string, string>;
}

/** The DOM id of an editor field. Section ids stand in where an error names no single field. */
export const fieldId = {
  holderName: (key: string) => `edit-holder-${key}`,
  securityName: (key: string) => `edit-class-${key}`,
  strike: (key: string) => `edit-strike-${key}`,
  originalIssuePrice: (key: string) => `edit-oip-${key}`,
  conversionPrice: (key: string) => `edit-cp-${key}`,
  preferenceMultiple: (key: string) => `edit-pref-${key}`,
  participation: (key: string) => `edit-part-${key}`,
  capMultiple: (key: string) => `edit-cap-${key}`,
  underlying: (key: string) => `edit-underlying-${key}`,
  dividend: (key: string) => `edit-dividend-${key}`,
  dividendRate: (key: string) => `edit-dividend-rate-${key}`,
  dividendMethod: (key: string) => `edit-dividend-method-${key}`,
  dividendStart: (key: string) => `edit-dividend-start-${key}`,
  dividendOnConversion: (key: string) => `edit-dividend-conversion-${key}`,
  shares: (holder: string, security: string) => `edit-shares-${holder}-${security}`,
  pool: "edit-pool",
  seniority: "edit-seniority",
  group: "edit-group",
  groupThreshold: "edit-group-threshold",
  groupRule: "edit-group-rule",
  rangeLow: "edit-range-low",
  rangeHigh: "edit-range-high",
  exitDate: "edit-exit-date",
  /** The Exit terms card, which the Rounds tab links to. */
  exitTerms: "edit-exit-terms",
  /** The card listing SAFEs and notes: where a message about them all goes. */
  outstanding: "edit-outstanding",
  carveOut: "edit-carve-out",
  carveTiming: "edit-carve-timing",
  carveTiers: "edit-carve-tiers",
  carveAllocation: "edit-carve-allocation",
  carveTier: (key: string) => `edit-carve-tier-${key}`,
  schedules: "edit-schedules",
  schedule: (key: string) => `edit-schedule-${key}`,
  scheduleName: (key: string) => `edit-schedule-name-${key}`,
  paymentLabel: (key: string) => `edit-payment-label-${key}`,
  paymentAmount: (key: string) => `edit-payment-amount-${key}`,
  carveTo: (key: string) => `edit-carve-to-${key}`,
  carvePercent: (key: string) => `edit-carve-percent-${key}`,
  carveHolder: (key: string) => `edit-carve-holder-${key}`,
  carveShare: (key: string) => `edit-carve-share-${key}`,
  safe: (key: string) => `edit-safe-${key}`,
  safeHolder: (key: string) => `edit-safe-holder-${key}`,
  safeAmount: (key: string) => `edit-safe-amount-${key}`,
  safeCapKind: (key: string) => `edit-safe-cap-kind-${key}`,
  safeCap: (key: string) => `edit-safe-cap-${key}`,
  safeDiscount: (key: string) => `edit-safe-discount-${key}`,
  safeRanks: (key: string) => `edit-safe-ranks-${key}`,
  note: (key: string) => `edit-note-${key}`,
  noteHolder: (key: string) => `edit-note-holder-${key}`,
  notePrincipal: (key: string) => `edit-note-principal-${key}`,
  noteInterest: (key: string) => `edit-note-interest-${key}`,
  noteIssued: (key: string) => `edit-note-issued-${key}`,
  noteCap: (key: string) => `edit-note-cap-${key}`,
  noteBase: (key: string) => `edit-note-base-${key}`,
  noteDiscount: (key: string) => `edit-note-discount-${key}`,
  noteRepayment: (key: string) => `edit-note-repayment-${key}`,
} as const;

/** "Ana Ortiz" → "ana_ortiz": a readable id, since the engine's messages name ids. */
function slug(name: string, fallback: string): string {
  const s = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return s || fallback;
}

/** Ids for every row: loaded ids as they were, new ones from the name, each unique, and none of those `reserved`. */
export function assignIds<T extends { key: string; fileId: string | null; name: string }>(
  rows: readonly T[], fallback: string, reserved: ReadonlySet<string> = new Set(),
): Map<string, string> {
  const taken = new Set([...reserved, ...rows.flatMap((r) => (r.fileId ? [r.fileId] : []))]);
  const ids = new Map<string, string>();
  for (const r of rows) {
    if (r.fileId) {
      ids.set(r.key, r.fileId);
      continue;
    }
    const base = slug(r.name, fallback);
    let id = base;
    for (let i = 2; taken.has(id); i++) id = `${base}_${i}`;
    taken.add(id);
    ids.set(r.key, id);
  }
  return ids;
}

// What founders type, made into the engine's exact-number strings (C1). Anything
// that still isn't a number goes through as typed, so the engine's message names it.
export const shareText = (t: string) => t.replace(/[,\s]/g, "");
export const moneyText = (t: string) => parseDollars(t)?.toString() ?? t.trim();
export const multipleText = (t: string) => t.trim().replace(/\s*[x×]$/i, "");
export const percentText = (t: string) => t.trim().replace(/\s*%$/, "");

/** The seniority tiers, most senior first (SPEC, Tiers): series with the same rank share a tier, in the loaded file's order. */
export function tiers(d: Draft): DraftPreferred[][] {
  const preferred = d.securities.filter((s): s is DraftPreferred => s.kind === "preferred");
  const ranks = [...new Set(preferred.map((s) => s.rank))].sort((a, b) => a - b);
  return ranks.map((r) =>
    inLoadedOrder(
      preferred.filter((s) => s.rank === r),
      (s) => s.key,
      d.order,
    ),
  );
}

export function buildExit(d: Draft): Built {
  const fields = new Map<string, string>();
  const at = (path: string, field: string) => fields.set(`exit.cap_table.${path}`, field);

  const holderIds = assignIds(d.holders, "holder");
  const securityIds = assignIds(d.securities, "class");
  const holders = d.holders.map((h, i) => {
    at(`holders[${i}]`, fieldId.holderName(h.key));
    return { id: holderIds.get(h.key)!, name: h.name.trim() };
  });

  /** C5's fields, the rate as the engine's fraction. A blank rate goes through as typed, for the engine to ask for. */
  const dividendJson = (s: DraftPreferred, p: string) => {
    const div = s.dividend!;
    at(p, fieldId.dividend(s.key));
    at(`${p}.rate`, fieldId.dividendRate(s.key));
    at(`${p}.method`, fieldId.dividendMethod(s.key));
    at(`${p}.accrual_start`, fieldId.dividendStart(s.key));
    at(`${p}.on_conversion`, fieldId.dividendOnConversion(s.key));
    return { rate: div.rate.trim() ? percentToFraction(div.rate) : "", method: div.method, accrual_start: div.accrualStart.trim(), on_conversion: div.onConversion };
  };
  const securities = d.securities.map((s, i) => {
    const p = `securities[${i}]`;
    at(p, fieldId.securityName(s.key));
    const base = { id: securityIds.get(s.key)!, name: s.name.trim() };
    if (s.kind === "common") return { ...base, kind: "common" };
    if (s.kind === "option") {
      at(`${p}.strike`, fieldId.strike(s.key));
      return { ...base, kind: "option", strike: s.exact.strike ?? moneyText(s.strike) };
    }
    if (s.kind === "warrant") {
      at(`${p}.strike`, fieldId.strike(s.key));
      at(`${p}.underlying`, fieldId.underlying(s.key));
      // C4: "common", or the series' id; blank, for the engine to ask for, once its series is gone.
      const underlying = s.underlying === "common" ? "common" : (securityIds.get(s.underlying) ?? "");
      return { ...base, kind: "warrant", strike: s.exact.strike ?? moneyText(s.strike), underlying };
    }
    at(`${p}.original_issue_price`, fieldId.originalIssuePrice(s.key));
    at(`${p}.conversion_price`, fieldId.conversionPrice(s.key));
    at(`${p}.preference_multiple`, fieldId.preferenceMultiple(s.key));
    at(`${p}.participation`, fieldId.participation(s.key));
    at(`${p}.cap_multiple`, fieldId.capMultiple(s.key));
    const capped = s.participation === "participating_capped";
    return {
      ...base,
      kind: "preferred",
      original_issue_price: s.exact.originalIssuePrice ?? moneyText(s.originalIssuePrice),
      ...(s.exact.conversionPrice
        ? { conversion_price: s.exact.conversionPrice }
        : s.conversionPrice.trim()
          ? { conversion_price: moneyText(s.conversionPrice) }
          : {}),
      preference_multiple: multipleText(s.preferenceMultiple),
      participation: s.participation,
      cap_multiple: capped ? multipleText(s.capMultiple) : null,
      anti_dilution: s.antiDilution,
      ...(s.antiDilutionA != null ? { anti_dilution_a: s.antiDilutionA } : {}),
      ...(s.dividend ? { cumulative_dividend: dividendJson(s, `${p}.cumulative_dividend`) } : {}),
    };
  });

  const seniority = tiers(d).map((tier) => tier.map((s) => securityIds.get(s.key)!));
  at("seniority", fieldId.seniority);

  const members = d.group.members.filter((m) => d.securities.some((s) => s.key === m));
  const conversion_groups =
    members.length === 0
      ? []
      : [{ series: members.map((m) => securityIds.get(m)!), vote_threshold_percent: percentText(d.group.threshold), vote_rule: d.group.rule }];
  at("conversion_groups", fieldId.group);
  at("conversion_groups[0]", fieldId.group);
  at("conversion_groups[0].vote_threshold_percent", fieldId.groupThreshold);
  at("conversion_groups[0].vote_rule", fieldId.groupRule);

  const cells = d.holders.flatMap((h) => d.securities.map((s) => ({ h, s, key: sharesKey(h.key, s.key) })));
  const positions: Json[] = [];
  for (const { h, s, key } of inLoadedOrder(cells, (c) => c.key, d.order)) {
    const typed = (d.shares[key] ?? "").trim();
    if (!typed) continue;
    at(`positions[${positions.length}]`, fieldId.shares(h.key, s.key));
    positions.push({ holder: holderIds.get(h.key)!, security: securityIds.get(s.key)!, shares: shareText(typed) });
  }

  at("unissued_pool", fieldId.pool);
  // 11l3, item 5: one end above the other is said under the end just changed.
  fields.set("exit.range", d.rangeEdited === 0 ? fieldId.rangeLow : fieldId.rangeHigh);
  fields.set("exit.range[0]", fieldId.rangeLow);
  fields.set("exit.range[1]", fieldId.rangeHigh);
  fields.set("exit.exit_date", fieldId.exitDate);

  // SAFEs and notes still outstanding (C8, C9). Their ids must differ from every class's and each other's.
  const outstandingIds = new Map<string, string>();
  const taken = new Set([...securityIds.values(), ...[...d.safes, ...d.notes].flatMap((x) => (x.fileId ? [x.fileId] : []))]);
  for (const [base, rows] of [["safe", d.safes], ["note", d.notes]] as const) {
    for (const x of rows) {
      let id = x.fileId ?? base;
      for (let i = 2; !x.fileId && taken.has(id); i++) id = `${base}_${i}`;
      taken.add(id);
      outstandingIds.set(x.key, id);
    }
  }
  const holderId = (key: string) => holderIds.get(key) ?? key;
  /** A rate typed as a percentage, as the engine's fraction; blank leaves it out, for the engine's default. */
  const rate = (typed: string) => (typed.trim() ? percentToFraction(typed) : undefined);
  at("unconverted_safes", fieldId.outstanding);
  const unconverted_safes = d.safes.map((f, i) => {
    const p = `unconverted_safes[${i}]`;
    at(p, fieldId.safe(f.key));
    at(`${p}.holder`, fieldId.safeHolder(f.key));
    at(`${p}.purchase_amount`, fieldId.safeAmount(f.key));
    at(`${p}.post_money_cap`, fieldId.safeCap(f.key));
    at(`${p}.pre_money_cap`, fieldId.safeCap(f.key));
    at(`${p}.discount`, fieldId.safeDiscount(f.key));
    at(`${p}.cash_out_ranks_with`, fieldId.safeRanks(f.key));
    const discount = rate(f.discount);
    const ranksWith = f.ranksWith ? securityIds.get(f.ranksWith) : undefined;
    return {
      id: outstandingIds.get(f.key)!,
      holder: holderId(f.holder),
      purchase_amount: moneyText(f.purchaseAmount),
      ...(f.cap === "post" ? { post_money_cap: moneyText(f.capAmount) } : f.cap === "pre" ? { pre_money_cap: moneyText(f.capAmount) } : {}),
      ...(discount !== undefined ? { discount } : {}),
      ...(ranksWith ? { cash_out_ranks_with: ranksWith } : {}),
    };
  });
  at("unconverted_notes", fieldId.outstanding);
  const unconverted_notes = d.notes.map((n, i) => {
    const p = `unconverted_notes[${i}]`;
    at(p, fieldId.note(n.key));
    at(`${p}.holder`, fieldId.noteHolder(n.key));
    at(`${p}.principal`, fieldId.notePrincipal(n.key));
    at(`${p}.interest_rate`, fieldId.noteInterest(n.key));
    at(`${p}.issue_date`, fieldId.noteIssued(n.key));
    at(`${p}.valuation_cap`, fieldId.noteCap(n.key));
    at(`${p}.conversion_base`, fieldId.noteBase(n.key));
    at(`${p}.discount`, fieldId.noteDiscount(n.key));
    at(`${p}.repayment_multiple`, fieldId.noteRepayment(n.key));
    const discount = rate(n.discount);
    return {
      id: outstandingIds.get(n.key)!,
      holder: holderId(n.holder),
      principal: moneyText(n.principal),
      // A blank rate goes through as typed, so the engine asks for it: a note's interest has no default.
      interest_rate: rate(n.interestRate) ?? "",
      interest_method: "simple",
      issue_date: n.issueDate.trim(),
      valuation_cap: n.valuationCap.trim() ? moneyText(n.valuationCap) : null,
      cap_type: "pre_money",
      conversion_base: n.conversionBase,
      ...(discount !== undefined ? { discount } : {}),
      repayment_multiple: multipleText(n.repaymentMultiple),
    };
  });

  // C6: each tier starts where the one before ends, at $0 for the first; a message about where one starts names the end before it.
  // Since 0.3.0 (file version 5) it is a term of the sale, given on the exit beside its date and payment schedules.
  const carve = d.carveOut;
  let carve_out: Json | undefined;
  if (carve) {
    const on = (path: string, field: string) => fields.set(`exit.${path}`, field);
    on("carve_out", fieldId.carveOut);
    on("carve_out.timing", fieldId.carveTiming);
    on("carve_out.tiers", fieldId.carveTiers);
    on("carve_out.allocation", fieldId.carveAllocation);
    const tiers = carve.tiers.map((t, i) => {
      const p = `carve_out.tiers[${i}]`;
      on(p, fieldId.carveTier(t.key));
      on(`${p}.from`, i === 0 ? fieldId.carveTier(t.key) : fieldId.carveTo(carve.tiers[i - 1]!.key));
      on(`${p}.to`, fieldId.carveTo(t.key));
      on(`${p}.percent`, fieldId.carvePercent(t.key));
      const before = carve.tiers[i - 1];
      return {
        from: i === 0 ? "0" : before!.to.trim() ? moneyText(before!.to) : null,
        to: t.to.trim() ? moneyText(t.to) : null,
        percent: percentText(t.percent),
      };
    });
    const allocation = carve.allocation.map((a, i) => {
      const p = `carve_out.allocation[${i}]`;
      on(p, fieldId.carveHolder(a.key));
      on(`${p}.holder`, fieldId.carveHolder(a.key));
      on(`${p}.percent`, fieldId.carveShare(a.key));
      return { holder: holderId(a.holder), percent: percentText(a.percent) };
    });
    carve_out = { timing: carve.timing, tiers, allocation };
  }

  // C7: each schedule's id is the one it was loaded with, or a new one, each unique.
  fields.set("exit.payment_schedules", fieldId.schedules);
  const scheduleIds = new Set(d.schedules.flatMap((x) => (x.fileId ? [x.fileId] : [])));
  const payment_schedules = d.schedules.map((sch, i) => {
    const p = `exit.payment_schedules[${i}]`;
    fields.set(p, fieldId.schedule(sch.key));
    fields.set(`${p}.id`, fieldId.scheduleName(sch.key));
    fields.set(`${p}.description`, fieldId.scheduleName(sch.key));
    fields.set(`${p}.payments`, fieldId.schedule(sch.key));
    let id = sch.fileId ?? "schedule";
    for (let n = 2; !sch.fileId && scheduleIds.has(id); n++) id = `schedule_${n}`;
    scheduleIds.add(id);
    const payments = sch.payments.map((pay, j) => {
      fields.set(`${p}.payments[${j}]`, fieldId.paymentLabel(pay.key));
      fields.set(`${p}.payments[${j}].label`, fieldId.paymentLabel(pay.key));
      fields.set(`${p}.payments[${j}].amount`, fieldId.paymentAmount(pay.key));
      return { label: pay.label.trim(), amount: moneyText(pay.amount) };
    });
    return { id, ...(sch.description.trim() ? { description: sch.description.trim() } : {}), payments };
  });

  return {
    json: {
      cap_table: {
        holders,
        securities,
        seniority,
        conversion_groups,
        positions,
        ...(d.pool.trim() ? { unissued_pool: shareText(d.pool) } : {}),
        ...(unconverted_safes.length > 0 ? { unconverted_safes } : {}),
        ...(unconverted_notes.length > 0 ? { unconverted_notes } : {}),
      },
      range: [moneyText(d.range[0]), moneyText(d.range[1])],
      exit_values: [],
      ...(d.exitDate.trim() ? { exit_date: d.exitDate.trim() } : {}),
      ...(carve_out ? { carve_out } : {}),
      ...(payment_schedules.length > 0 ? { payment_schedules } : {}),
    },
    fields,
    holderIds,
  };
}

/**
 * The editor field an engine error names: the field at that path, or the
 * nearest one above it ("securities[2]" for "securities[2].id"). Null when it
 * names no field the editor shows.
 */
export function fieldForPath(fields: ReadonlyMap<string, string>, path: string): string | null {
  for (let p = path; p; p = p.replace(/(\.[^.[\]]+|\[\d+\])$/, "")) {
    const f = fields.get(p);
    if (f) return f;
    if (!/(\.[^.[\]]+|\[\d+\])$/.test(p)) break;
  }
  return null;
}

// ---------- asking the engine ----------

/** A field the engine needs filled in the cap table or the sale's terms (11l3, item 2): its DOM id, and its name. */
export interface DraftBlank {
  field: string | null;
  name: string | null;
}

export type Checked =
  | { ok: true; exit: ExitInput; pc: PreparedCapTable }
  | {
      ok: false;
      field: string | null;
      /** What the page shows. */
      message: string;
      /** The engine's error as thrown, path and assumption codes included, for developers. */
      error: Error;
      /** A field left blank (11l3, item 2): what's left to finish, not a mistake. */
      blank?: boolean;
      /** With `blank`, every blank the engine needs filled, this one first, each named. */
      blanks?: DraftBlank[];
      /** Where it is (11l3, item 4): the cap table, or the sale's terms on Payouts (its date, carve-out, schedules, range). */
      where?: "cap_table" | "sale";
    };

/** The sale's terms are the exit's own paths, beside its cap table (C6, C7, X3): its date, carve-out, schedules and range. */
const onSale = (path: string) => path.startsWith("exit.") && !path.startsWith("exit.cap_table");

/** A path in the built input ("exit.carve_out.tiers[0].percent") set to a value, in a copy. */
function setPath(json: Json, path: string, value: unknown): Json {
  const keys = path.replace(/^exit\./, "").split(/\.|\[(\d+)\]/).filter((k) => k !== undefined && k !== "").map((k) => (/^\d+$/.test(k) ? Number(k) : k));
  const set = (node: unknown, i: number): unknown => {
    const copy = (Array.isArray(node) ? [...node] : { ...(node as object) }) as Record<string | number, unknown>;
    const k = keys[i]!;
    copy[k] = i === keys.length - 1 ? value : set(copy[k] ?? (typeof keys[i + 1] === "number" ? [] : {}), i + 1);
    return copy;
  };
  return set(json, 0) as Json;
}

/** Whether the engine's words are a blank field's: a cap table's blank reaches it as "". */
export const isBlankDetail = (detail: string) => /^"" is not an exact number|^expected a non-empty string$/.test(detail);

/**
 * 11l3, item 2: every other field the engine needs filled, after the first blank at `path`: each filled with a stand-in
 * in a copy only the page sees, and the engine asked again, as the rounds' blanks are found (roundsDraft.ts). A holder
 * the table has, a date, 1 for a number; a carve-out recipient's share, what's left of the whole.
 */
function blanksAfter(b: Built, path: string): DraftBlank[] {
  const found: DraftBlank[] = [];
  let json = b.json as unknown as Json;
  let at = path;
  for (let i = 0; i < 60; i++) {
    const key = /([a-z_]+)$/.exec(at)?.[1] ?? "";
    const holders = (((json.cap_table as Json).holders as Json[] | undefined) ?? []);
    let value: unknown = "1";
    if (key === "holder") {
      if (!holders[0]) break;
      value = String(holders[0].id);
    } else if (/date$/.test(key) || key === "accrual_start") value = "2000-01-01";
    else if (key === "underlying") value = "common";
    else if (key === "label" || key === "name") value = "Stand-in";
    else if (/^exit\.carve_out\.allocation\[\d+\]\.percent$/.test(at)) {
      const others = (((json.carve_out as Json).allocation as Json[]) ?? []).map((a) => String(a.percent ?? "")).filter((p) => /^\d+(\.\d+)?$/.test(p));
      const left = others.reduce((sum, p) => sum.minus(p), new D(100));
      value = left.gt(0) ? left.toFixed() : "1";
    }
    json = setPath(json, at, value);
    let next: InputError | UnsupportedTermError | null = null;
    try {
      readExit(json);
    } catch (e) {
      if (e instanceof InputError || e instanceof UnsupportedTermError) next = e;
      else break;
    }
    if (!next || next.path === at) break;
    const detail = withoutCodes(next.message.startsWith(`${next.path}: `) ? next.message.slice(next.path.length + 2) : next.message);
    if (!isBlankDetail(detail)) break;
    found.push({ field: fieldForPath(b.fields, next.path), name: exitFieldName(json as Built["json"], next.path) });
    at = next.path;
  }
  return found;
}

/**
 * 11l3, item 5: the range's fields in the exit box's words. An amount the page can't read is asked for as the exit box
 * asks; one below $0, said so. Null for anything else, in the engine's words.
 */
function rangeWords(json: Built["json"], path: string): string | null {
  const at = /^exit\.range\[(0|1)\]$/.exec(path);
  if (!at) return null;
  const typed = String(json.range[Number(at[1])] ?? "").trim();
  if (typed === "") return null;
  const end = at[1] === "0" ? "The lowest exit value" : "The highest exit value";
  if (/^-/.test(typed) && parseDollars(typed.slice(1)) !== null) return `${end} can't be below $0.`;
  return parseDollars(typed) === null && !/^\d+(\.\d+)?$/.test(typed) ? "Type an amount like 25000000, $25M or 2.5B." : null;
}

/**
 * Reads the built input as the engine would (C12). When it says no, the
 * message goes next to the field it names, without the path, which the
 * field's place already says, and without assumption codes. A message
 * naming no field keeps its path.
 */
export function checkBuilt(b: Built): Checked {
  try {
    const exit = readExit(b.json);
    return { ok: true, exit, pc: prepare(exit.capTable, exit.exitDate) };
  } catch (e) {
    const error = e as Error;
    // X2, X3: a note's interest and a series' cumulative dividends accrue up to the sale, so the payouts need its date.
    // Said plainly, without the note's id.
    if (e instanceof InputError && e.path === "exit.exit_date" && b.json.exit_date === undefined) {
      const series = /^exit\.exit_date: (.+) accrues cumulative dividends/.exec(e.message)?.[1];
      const what = series ? `${possessive(series)} cumulative dividends accrue` : "a convertible note accrues interest";
      // 11l3, item 2: a blank too, the sale's date, so it's what's left to finish.
      const blanks = [{ field: fieldId.exitDate, name: "the date of the sale" }];
      return { ok: false, field: fieldId.exitDate, message: `Fill this in: ${what} up to the date of the sale.`, error, blank: true, blanks, where: "sale" };
    }
    if (e instanceof InputError || e instanceof UnsupportedTermError) {
      const where = onSale(e.path) ? ("sale" as const) : ("cap_table" as const);
      const field = fieldForPath(b.fields, e.path);
      if (!field) return { ok: false, field: null, message: withoutCodes(e.message), error, where };
      const detail = withoutCodes(e.message.startsWith(`${e.path}: `) ? e.message.slice(e.path.length + 2) : e.message);
      // A field left blank, named, as the rounds editor names it (05e), and every other blank with it (11l3, item 2).
      if (isBlankDetail(detail)) {
        const name = exitFieldName(b.json, e.path);
        return { ok: false, field, message: blankMessage(name), error, blank: true, blanks: [{ field, name }, ...blanksAfter(b, e.path)], where };
      }
      const range = rangeWords(b.json, e.path);
      if (range) return { ok: false, field, message: range, error, where };
      return { ok: false, field, message: detail.charAt(0).toUpperCase() + detail.slice(1), error, where };
    }
    return { ok: false, field: null, message: withoutCodes(error.message), error };
  }
}
