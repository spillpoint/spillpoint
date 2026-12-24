// Writing a company's ledger as an Open Cap Format package (2.0, 11m; notes/plan-2.0.md, "Export to OCF";
// ASSUMPTIONS O16–O21): the ledger as of a date, as OCF 1.2's files. Each holder a stakeholder, each class of stock a
// stock class with its authorized shares, the plan, every lot an issuance, and every event since the company's
// founding its transactions: exercises, cancellations, repurchases, transfers with their balance securities, splits,
// pool adjustments, conversions, and SAFEs and notes with their conversion terms. A repricing is written into the
// grant's issuance, since OCF 1.2.0 has no transaction for one (O18).
//
// Written from OCF's spec, by hand (O12, hard rule 10): nothing of the Coalition's is copied. `readOcf` reading the
// package back gives the ledger's table as of the date, issue order included (O14, L24), but for what OCF has no field
// for (O11), which the export lists as the import does. What OCF asks for and the record doesn't give (votes per share,
// a price paid that wasn't entered) is never guessed: it's left out of the files and listed to fill in, as an import's
// blanks are (O1), and filled in when the caller gives it (O17).
//
// The engine does no I/O: `writeOcf` gives each file's JSON and its text. Zipping them is the page's job (11n).

import type { Decimal } from "decimal.js";

import { D, ZERO, grouped, strikeInName } from "./decimal.ts";
import { dayNumber } from "./dates.ts";
import { InputError } from "./errors.ts";
import { Builder, type LedgerTable, buildLedger, ratioFraction, readLedger } from "./ledger.ts";
import type { WorkedOutRound } from "./ledger-check.ts";
import { md5 } from "./md5.ts";
import type { Note, PreferredSeries, Safe, Security } from "./model.ts";
import type { OcfFile } from "./ocf.ts";
import type { OcfExportNoteCode } from "./stable-names.ts";
import { possessive } from "./words.ts";

type Json = Record<string, unknown>;

/** One file of the package: its JSON, and its text as written, which its checksum is of. `readOcf` reads it as it is. */
export interface OcfWrittenFile extends OcfFile {
  content: Json;
  text: string;
}

/** A field OCF asks for that the record doesn't give (O17): which file, which object by its id (null for the manifest itself), and the field. */
export interface OcfBlank {
  file: string;
  id: string | null;
  field: string;
}

/** A blank filled in: its value, as OCF writes it, placed as given. */
export interface OcfFill extends OcfBlank {
  value: unknown;
}

/**
 * A choice the export made, by code, about a subject (an id) and sometimes a field: what OCF has no field for (O11), and
 * how it wrote what it did. `text` says it in words, naming holders and classes by name and events by id (11n).
 */
export interface OcfExportNote {
  code: OcfExportNoteCode;
  subject?: string;
  field?: string;
  text: string;
}

/** The ledger as of a date, as an OCF package (O16–O21). */
export interface OcfExport {
  asOf: string;
  /** The manifest first, then the files it lists. */
  files: OcfWrittenFile[];
  notes: OcfExportNote[];
  /** What's still blank: left out of its object, so the package isn't complete OCF until each is filled in. */
  toFill: OcfBlank[];
}

export interface WriteOcfOptions {
  /** Blanks filled in, each naming one the export lists (O17). */
  fill?: OcfFill[];
  /**
   * The purchases whose amounts were worked out from their shares and price, not read from the papers (O16, O25): by the
   * event id of their recorded round or later closing, each purchase's lot as the ledger names it (L3). OCF's cost basis
   * is the total paid, so these are written with none, and an import works the same amounts out again.
   */
  workedOutAmounts?: Record<string, readonly string[]>;
}

export const OCF_FILES = {
  manifest: "Manifest.ocf.json",
  stakeholders: "Stakeholders.ocf.json",
  classes: "StockClasses.ocf.json",
  plans: "StockPlans.ocf.json",
  transactions: "Transactions.ocf.json",
  financings: "Financings.ocf.json",
} as const;

/** OCF writes a number to at most 10 decimal places (O4). */
const PLACES = 10;

/** The trigger every SAFE and note converts on: an equity financing, as spillpoint models them (R4, R23). */
const FINANCING = "equity_financing";

/** O17: a US state or DC by its name or its two-letter code, for the issuer's country and subdivision of formation. */
const US_STATES: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO", connecticut: "CT", delaware: "DE",
  "district of columbia": "DC", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA",
  kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN",
  mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ",
  "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR",
  pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT",
  vermont: "VT", virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY",
};

/**
 * O17: a state's two-letter code. A certificate of incorporation names its state as "the State of Delaware" or "the
 * Commonwealth of Massachusetts", so "State of X" and "Commonwealth of X" read as X (11o2).
 */
function stateCode(state: string): string | null {
  const s = state.trim().replace(/^(state|commonwealth)\s+of\s+/i, "");
  if (/^[A-Za-z]{2}$/.test(s) && Object.values(US_STATES).includes(s.toUpperCase())) return s.toUpperCase();
  return US_STATES[s.toLowerCase()] ?? null;
}

/**
 * O17: where the company was formed, as OCF writes it: its country's code and its subdivision's. A US state or DC by
 * its name or its code; and (12d3) a place written as ISO 3166-2 writes it, "BR-SC" or "CA-ON", as `readOcfLedger`
 * reads a company formed outside the US (O22). "US-DE" is DE, and "US-" before any other code is no state.
 */
function formedIn(state: string): { country: string; subdivision: string } | null {
  const iso = /^([A-Z]{2})-([A-Z0-9]{1,3})$/.exec(state);
  if (iso && iso[1] !== "US") return { country: iso[1]!, subdivision: iso[2]! };
  const code = stateCode(iso ? iso[2]! : state);
  return code ? { country: "US", subdivision: code } : null;
}

/** L3: each purchase's lot in a recorded round or a later closing: the one given, else `<event>:<holder>`, then `:2`, `:3` for more of the holder's with none. */
function purchaseLots(ev: Json): string[] {
  const lines = new Map<string, number>();
  return ((ev.purchases as Json[] | undefined) ?? []).map((p) => {
    if (p.lot != null) return p.lot as string;
    const holder = p.holder as string;
    const n = (lines.get(holder) ?? 0) + 1;
    lines.set(holder, n);
    return `${ev.id as string}:${holder}${n === 1 ? "" : `:${n}`}`;
  });
}

/**
 * O16: the purchases whose amounts were worked out, by event, each checked against the whole ledger, so one after the
 * export's date is known too. An event that isn't a recorded round or a later closing, or a lot none of its purchases
 * has, is an `InputError`: an amount left out by a mistyped name would otherwise be written as what was paid.
 */
function readWorkedOutAmounts(given: unknown, events: readonly Json[]): Map<string, Set<string>> {
  const at = "options.workedOutAmounts";
  const out = new Map<string, Set<string>>();
  if (given === undefined) return out;
  if (typeof given !== "object" || given === null || Array.isArray(given)) throw new InputError(at, "should be each event's purchases by their lots, { [event id]: [lot] }");
  for (const [id, lots] of Object.entries(given)) {
    const ev = events.find((e) => e.id === id);
    if (ev?.type !== "recorded_round" && ev?.type !== "later_closing") {
      throw new InputError(`${at}.${id}`, `${ev ? `event ${id} isn't a recorded round or a later closing` : `the ledger has no event ${id}`}, so it has no recorded purchase (O16)`);
    }
    if (!Array.isArray(lots)) throw new InputError(`${at}.${id}`, "should be a list of its purchases' lots");
    const known = purchaseLots(ev);
    lots.forEach((lot: unknown, k) => {
      if (typeof lot !== "string" || !known.includes(lot)) throw new InputError(`${at}.${id}[${k}]`, `${String(lot)} isn't the lot of a purchase in event ${id} (O16)`);
    });
    out.set(id, new Set(lots as string[]));
  }
  return out;
}

/** A fraction of bigints, for a split's ratio and the product of a date's splits (O19). */
interface Ratio {
  num: bigint;
  den: bigint;
}

/** What a written OCF security is now: its kind, its holder, and the terms a balance or a transfer's result carries on. */
interface Written {
  kind: "stock" | "grant" | "warrant" | "convertible";
  holder: string;
  /** The issuance's terms, as a later issuance of the same security copies them. */
  terms: Json;
}

class Writer {
  readonly notes: OcfExportNote[] = [];
  private readonly noteKeys = new Set<string>();
  /** Each blank, and the object and key a filled-in value goes to: the field's last part, for one nested in its object. */
  private readonly blanks: { file: string; id: string | null; field: string; target: Json; key: string }[] = [];
  readonly transactions: Json[] = [];
  /** Every security id used, and every lot, SAFE and note id in the ledger, so a balance's id is new. */
  private readonly securityIds: Set<string>;
  /** Each lot's OCF security now: its own id, or the balance that holds what's left of it (O18). */
  readonly lotSecurity = new Map<string, string>();
  readonly written = new Map<string, Written>();
  /** Grants and plan stock: they name the plan, once it's known whether one is written (O20). */
  readonly underPlan: Json[] = [];
  /** Each grant's issuance by its security id, so a repricing is written into it (O18). */
  readonly grantIssuances = new Map<string, Json>();
  /** Each grant's lot, every security written for it: its first issuance and each balance's (O18). */
  readonly grantLots = new Map<string, Json[]>();
  private txCount = new Map<string, number>();

  constructor(securityIds: Iterable<string>) {
    this.securityIds = new Set(securityIds);
  }

  /** A note, once for each code, subject and field: the first one's words are kept. */
  note(code: OcfExportNoteCode, text: string, subject?: string, field?: string): void {
    const key = `${code}\u0000${subject ?? ""}\u0000${field ?? ""}`;
    if (this.noteKeys.has(key)) return;
    this.noteKeys.add(key);
    this.notes.push({ code, ...(subject === undefined ? {} : { subject }), ...(field === undefined ? {} : { field }), text });
  }

  /** O17: a field OCF asks for that the record doesn't give, left out and listed. */
  blank(file: string, id: string | null, field: string, target: Json): void {
    this.blanks.push({ file, id, field, target, key: field.slice(field.lastIndexOf(".") + 1) });
  }

  /** Fills the blanks given, refusing one the export doesn't list, and returns those still blank. */
  fill(fills: readonly OcfFill[]): OcfBlank[] {
    fills.forEach((f, i) => {
      const k = this.blanks.findIndex((b) => b.file === f.file && b.id === f.id && b.field === f.field);
      if (k < 0) throw new InputError(`options.fill[${i}]`, `${possessive(f.file)} ${f.id ?? "manifest"} has no blank ${f.field} to fill in (O17)`);
      if (f.value === undefined || f.value === null) throw new InputError(`options.fill[${i}].value`, "a blank is filled in with a value");
      const [b] = this.blanks.splice(k, 1);
      b!.target[b!.key] = f.value;
    });
    return this.blanks.map(({ file, id, field }) => ({ file, id, field }));
  }

  /** A transaction's id: its event's, numbered, so each says which event of the ledger wrote it. */
  txId(event: string): string {
    const n = (this.txCount.get(event) ?? 0) + 1;
    this.txCount.set(event, n);
    return `tx:${event}:${n}`;
  }

  /** A new security id: the one given if it's free, else `<base>#2`, `#3`, ... */
  securityId(base: string, preferGiven: boolean): string {
    if (preferGiven && !this.taken.has(base)) {
      this.taken.add(base);
      return base;
    }
    for (let n = 2; ; n++) {
      const id = `${base}#${n}`;
      if (!this.securityIds.has(id) && !this.taken.has(id)) {
        this.taken.add(id);
        return id;
      }
    }
  }
  private readonly taken = new Set<string>();

  push(tx: Json): Json {
    this.transactions.push(tx);
    return tx;
  }
}

/**
 * The ledger as of a date as an OCF 1.2 package (notes/plan-2.0.md, "Export to OCF"; O16–O21): every event up to and
 * including the last one dated on or before it, undated ones among them (L2), as OCF's objects and transactions. The
 * whole ledger is read first, so a refusal after the date still refuses it, as `ledgerAsOf`'s does. `readOcf` reads
 * the package back to the ledger's table as of the date, but for what the export lists (O11) and what it leaves to
 * fill in (O17).
 */
export function writeOcf(value: unknown, asOf: string, options: WriteOcfOptions = {}): OcfExport {
  dayNumber(asOf, "asOf");
  const path = "ledger";
  const all = buildLedger(value, path);
  const ledger = readLedger(value, path);
  const raw = value as Json;
  const workedOut = readWorkedOutAmounts(options.workedOutAmounts, ledger.events);

  let last = -1;
  ledger.events.forEach((ev, i) => {
    if (typeof ev.date === "string" && ev.date <= asOf) last = i;
  });
  const events = ledger.events.slice(0, last + 1);

  const ids = new Set<string>();
  for (const t of all) {
    for (const m of t.movements) ids.add(m.kind === "lot" ? m.lot : m.kind === "safe" ? m.safe : m.note);
  }
  const w = new Writer(ids);
  // The notes' words (11n) name holders and classes as the record does, and events by their ids.
  const holderName = (id: string): string => ledger.holders.find((h) => h.id === id)?.name ?? id;

  // ---------- dates and splits (O19) ----------
  // An undated event is written on the date of the last dated event above it, or, with none, the company's
  // incorporation date, or the first dated event's (L2, L24).
  const firstDated = events.find((ev) => typeof ev.date === "string")?.date as string | undefined;
  const dates: string[] = [];
  events.forEach((ev, i) => {
    if (typeof ev.date === "string") dates.push(ev.date);
    else {
      dates.push(i > 0 ? dates[i - 1]! : (ledger.incorporated ?? firstDated!));
      const from = i > 0 ? "the date of the event above it" : ledger.incorporated ? "the company's date of incorporation" : "the date of the first dated event";
      w.note("undated_event_dated", `Event ${String(ev.id)} has no date, so it's written on ${dates[i]!}, ${from}.`, ev.id as string);
    }
  });
  // OCF applies a date's splits before its other transactions (O2, O5), so what an event before a split on its date
  // issues or moves is written in the split's shares: times every split after it on that date.
  const ratios = events.map((ev, i) => (ev.type === "split" ? ratioFraction(ev.ratio, `${path}.events[${i}].ratio`) : null));
  const scales: Ratio[] = events.map((_, i) => {
    let r: Ratio = { num: 1n, den: 1n };
    for (let s = i + 1; s < events.length && dates[s] === dates[i]; s++) {
      const q = ratios[s];
      if (q) r = { num: r.num * q.num, den: r.den * q.den };
    }
    return r;
  });

  // ---------- what's written as it goes ----------
  const builder = new Builder(ledger, path);
  /** Each class of stock, in the order the ledger created them: the series' terms as first issued, and its date. */
  const classes: { security: Security; date: string }[] = [];
  /** Each SAFE's and note's terms, as they last stood (an amendment's included), and whether a SAFE is marked MFN. */
  const convertibleTerms = new Map<string, Safe | Note>();
  const mfn = new Set<string>();
  const convertibleIssuances: { tx: Json; id: string }[] = [];
  /** L17: each note's maturity, which OCF has no field for. */
  const noteMaturities = new Set(events.flatMap((ev) => (ev.type === "notes" ? (ev.notes as Json[]).filter((n) => n.maturity != null).map((n) => n.id as string) : [])));
  // O18: a SAFE or note moved whole keeps its id in the ledger; in OCF each holder's is a security of its own, the last
  // one carrying the ledger's id, so the table read back names it as the ledger does.
  const chains = new Map<string, string[]>();
  const links = new Map<string, number>();
  let plan: { initial: Decimal; date: string } | null = null;
  const adjustments: Json[] = [];
  let poolTx: Json[] = [];
  /** Each table's seniority as the events are written: a round can rank earlier series anew (O4, 12c2). */
  const rankings: (readonly (readonly string[])[])[] = [];
  /** Each round's Financing, by the round's event: its series' name, its date and the issuances it made (O25, 12c2). */
  const financings = new Map<string, { name: string; date: string; issuances: string[] }>();

  const scaled = (n: Decimal, i: number, subject: string): Decimal => {
    const s = scales[i]!;
    if (s.num === s.den) return n;
    w.note(
      "split_date_quantities",
      `What event ${subject} issued or moved on ${dates[i]!} is written in the shares after that day's split, since OCF applies a date's splits before its other transactions.`,
      subject,
    );
    return n.times(s.num.toString()).div(s.den.toString());
  };
  /**
   * What a number belongs to, in words: a class by its name; a security by its holder and class, "Ana Ortiz's Common
   * Stock"; a SAFE or note by its holder; a class's conversion an event sets, by the class and the event; an event by its id.
   */
  const named = (subject: string): string => {
    const className = (id: unknown) => builder.company.security(String(id))?.name ?? String(id);
    const cls = builder.company.security(subject);
    if (cls) return cls.name;
    const written = w.written.get(subject);
    const lot = builder.lots.get(subject);
    const holder = written?.holder ?? lot?.holder;
    if (holder) return `${possessive(holderName(holder))} ${className(written?.terms.stock_class_id ?? written?.terms.cls ?? lot?.security ?? subject)}`;
    const c = convertibleTerms.get(subject) ?? [...builder.company.safes, ...builder.company.notes].find((x) => x.id === subject);
    if (c) return `${possessive(holderName(c.holder))} ${"purchaseAmount" in c ? "SAFE" : "note"}`;
    const tx = /^tx:(.*):\d+$/.exec(subject);
    if (tx) {
      const adjusted = w.transactions.find((t) => t.id === subject)?.stock_class_id;
      return adjusted ? `${className(adjusted)}, after event ${tx[1]!}` : `event ${tx[1]!}`;
    }
    if (events.some((e) => e.id === subject)) return `event ${subject}`;
    return subject;
  };
  /** A number as OCF writes one: to at most 10 places, rounded half up past them, with a note (O4, O16). */
  const numeric = (n: Decimal, subject: string, field: string): string => {
    if (n.decimalPlaces() <= PLACES) return n.toFixed();
    const rounded = n.toDecimalPlaces(PLACES, D.ROUND_HALF_UP).toFixed();
    w.note(
      "price_rounded",
      `The ${field.replace(/_/g, " ")} of ${named(subject)} has more than OCF's 10 decimal places, so it's written rounded half up, as ${rounded}.`,
      subject,
      field,
    );
    return rounded;
  };
  const money = (n: Decimal, subject: string, field: string): Json => ({ amount: numeric(n, subject, field), currency: "USD" });

  const commonId = (): string | null => builder.company.securities.find((s) => s.kind === "common")?.id ?? null;

  // ---------- issuances ----------
  /** A stock issuance (O5). With no price recorded, its share price is left to fill in (O17). */
  const issueStock = (i: number, lot: string, holder: string, cls: string, shares: Decimal, price: Decimal | null, opts: { planStock?: boolean; securityId?: string } = {}): string => {
    const date = dates[i]!;
    const event = events[i]!.id as string;
    const sec = opts.securityId ?? w.securityId(lot, true);
    const tx: Json = {
      object_type: "TX_STOCK_ISSUANCE",
      id: w.txId(event),
      date,
      security_id: sec,
      custom_id: sec,
      stakeholder_id: holder,
      stock_class_id: cls,
      quantity: numeric(scaled(shares, i, event), sec, "quantity"),
      security_law_exemptions: [],
      stock_legend_ids: [],
    };
    if (price != null) tx.share_price = money(price, sec, "share_price");
    else w.blank(OCF_FILES.transactions, tx.id as string, "share_price", tx);
    if (opts.planStock) w.underPlan.push(tx);
    w.push(tx);
    w.lotSecurity.set(lot, sec);
    w.written.set(sec, { kind: "stock", holder, terms: { stock_class_id: cls, share_price: tx.share_price } });
    return sec;
  };

  /**
   * A grant (O6): options at its strike, ISO or NSO when the record says, under the plan. RSUs come only in a starting
   * table an import gave, as O6's `rsus` class: they're written back as RSUs, with no strike.
   */
  const issueGrant = (i: number, lot: string, holder: string, strike: Decimal, shares: Decimal, kind: unknown, expires: string | null, securityId?: string): string => {
    const event = events[i]!.id as string;
    const sec = securityId ?? w.securityId(lot, true);
    const terms: Json =
      kind === "rsu"
        ? { compensation_type: "RSU", expiration_date: expires, termination_exercise_windows: [] }
        : {
            compensation_type: kind === "iso" ? "OPTION_ISO" : kind === "nso" ? "OPTION_NSO" : "OPTION",
            exercise_price: money(strike, sec, "exercise_price"),
            expiration_date: expires,
            termination_exercise_windows: [],
          };
    const tx: Json = {
      object_type: "TX_EQUITY_COMPENSATION_ISSUANCE",
      id: w.txId(event),
      date: dates[i]!,
      security_id: sec,
      custom_id: sec,
      stakeholder_id: holder,
      quantity: numeric(shares, sec, "quantity"),
      ...terms,
      security_law_exemptions: [],
    };
    w.underPlan.push(tx);
    w.push(tx);
    w.grantIssuances.set(sec, tx);
    w.grantLots.set(lot, [...(w.grantLots.get(lot) ?? []), tx]);
    w.lotSecurity.set(lot, sec);
    w.written.set(sec, { kind: "grant", holder, terms });
    return sec;
  };

  /** A warrant (O7): a fixed number of shares of its class, at its strike, exercised at the holder's election. */
  const issueWarrant = (i: number, lot: string, holder: string, cls: string, strike: Decimal, shares: Decimal, securityId?: string): string => {
    const event = events[i]!.id as string;
    const sec = securityId ?? w.securityId(lot, true);
    const quantity = numeric(shares, sec, "quantity");
    const tx: Json = {
      object_type: "TX_WARRANT_ISSUANCE",
      id: w.txId(event),
      date: dates[i]!,
      security_id: sec,
      custom_id: sec,
      stakeholder_id: holder,
      quantity,
      exercise_price: money(strike, sec, "exercise_price"),
      security_law_exemptions: [],
      exercise_triggers: [
        {
          type: "ELECTIVE_AT_WILL",
          trigger_id: `${sec}:exercise`,
          conversion_right: {
            type: "WARRANT_CONVERSION_RIGHT",
            converts_to_stock_class_id: cls,
            conversion_mechanism: { type: "FIXED_AMOUNT_CONVERSION", converts_to_quantity: quantity },
          },
        },
      ],
    };
    // O17: what the holder paid for the warrant itself isn't recorded.
    w.blank(OCF_FILES.transactions, tx.id as string, "purchase_price", tx);
    w.push(tx);
    w.lotSecurity.set(lot, sec);
    w.written.set(sec, { kind: "warrant", holder, terms: { cls, strike } });
    return sec;
  };

  /** What's left of a lot after part of it is taken, as a balance security of its own (O18), with the original's terms. */
  const balance = (i: number, lot: string, after: Decimal): string => {
    const from = w.lotSecurity.get(lot)!;
    const was = w.written.get(from)!;
    const sec = w.securityId(lot, false);
    const l = builder.lots.get(lot)!;
    if (was.kind === "stock") {
      const price = was.terms.share_price as Json | undefined;
      issueStock(i, lot, was.holder, was.terms.stock_class_id as string, after, price ? new D(price.amount as string) : null, { securityId: sec });
    } else if (was.kind === "grant") {
      const strike = was.terms.exercise_price ? new D((was.terms.exercise_price as Json).amount as string) : ZERO;
      const kinds: Record<string, string> = { OPTION_ISO: "iso", OPTION_NSO: "nso", RSU: "rsu" };
      const kind = kinds[was.terms.compensation_type as string] ?? null;
      issueGrant(i, lot, was.holder, strike, after, kind, l.expires, sec);
    } else {
      issueWarrant(i, lot, was.holder, was.terms.cls as string, was.terms.strike as Decimal, after, sec);
    }
    return sec;
  };

  /**
   * O18: part or all of a lot taken by a cancellation, repurchase, transfer or conversion. Taking part closes the
   * original, and a balance security holds what's left, as OCF writes one.
   */
  const take = (i: number, type: string, lot: string, shares: Decimal, after: Decimal, fields: Json): void => {
    const event = events[i]!.id as string;
    const sec = w.lotSecurity.get(lot)!;
    const tx: Json = { object_type: type, id: w.txId(event), date: dates[i]!, security_id: sec, ...fields };
    tx[type === "TX_STOCK_CONVERSION" ? "quantity_converted" : "quantity"] = numeric(scaled(shares, i, event), sec, "quantity");
    w.push(tx);
    if (after.gt(0)) tx.balance_security_id = balance(i, lot, after);
  };

  /** A cancellation's reason, as the record gives it; with none, left to fill in (O17). */
  const reason = (tx: Json, given: unknown): void => {
    const words: Record<string, string> = { cancelled: "Cancelled.", expired: "Expired.", forfeited: "Forfeited." };
    if (typeof given === "string" && words[given]) tx.reason_text = words[given];
    else w.blank(OCF_FILES.transactions, tx.id as string, "reason_text", tx);
  };

  // ---------- SAFEs and notes ----------
  const openConvertible = (i: number, c: Safe | Note, kind: "SAFE" | "NOTE"): void => {
    const event = events[i]!.id as string;
    const chain = chains.get(c.id) ?? [];
    if (chain.length === 0) chains.set(c.id, chain);
    links.set(c.id, 0);
    const amount = "purchaseAmount" in c ? c.purchaseAmount : c.principal;
    const tx = issueConvertible(i, chain[0] ?? c.id, c.holder, amount, kind, event);
    convertibleIssuances.push({ tx, id: c.id });
  };
  const issueConvertible = (i: number, sec: string, holder: string, amount: Decimal, kind: "SAFE" | "NOTE", event: string): Json => {
    const tx: Json = {
      object_type: "TX_CONVERTIBLE_ISSUANCE",
      id: w.txId(event),
      date: dates[i]!,
      security_id: sec,
      custom_id: sec,
      stakeholder_id: holder,
      convertible_type: kind,
      investment_amount: money(amount, sec, "investment_amount"),
      security_law_exemptions: [],
    };
    // O17: how the SAFEs and notes rank among themselves isn't recorded; spillpoint ranks those outstanding together (O8).
    w.blank(OCF_FILES.transactions, tx.id as string, "seniority", tx);
    w.push(tx);
    w.written.set(sec, { kind: "convertible", holder, terms: { kind } });
    return tx;
  };
  const currentLink = (id: string): string => {
    const chain = chains.get(id)!;
    return chain[links.get(id)!] ?? id;
  };

  // O18: a SAFE or note transferred before the date gets a security for each holder; the last carries its id.
  const convertibleKind = new Map<string, string>();
  events.forEach((ev) => {
    if (ev.type !== "transfer") return;
    const id = (ev.safe ?? ev.note) as string | undefined;
    if (id == null) return;
    chains.set(id, [...(chains.get(id) ?? []), "pending"]);
    convertibleKind.set(id, ev.safe != null ? "SAFE" : "note");
  });
  for (const [id, chain] of chains) {
    const n = chain.length;
    const links = Array.from({ length: n + 1 }, (_, k) => (k === n ? id : w.securityId(id, false)));
    chains.set(id, links);
    w.note(
      "transferred_convertible_ids",
      `The ${convertibleKind.get(id)!} ${id} changed hands, so it's written as a security for each holder, joined by the transfers, the last with its id.`,
      id,
    );
  }

  // ---------- each event ----------
  events.forEach((ev, i) => {
    const event = ev.id as string;
    const type = ev.type as string;
    const date = dates[i]!;
    const securitiesBefore = new Map(builder.company.securities.map((s) => [s.id, s]));
    const reservedBefore = builder.poolState().reserved;
    let worked: WorkedOutRound | null = null;
    if (type === "recorded_round") {
      try {
        worked = builder.workOut(ev, i);
      } catch {
        worked = null;
      }
    }
    const table = builder.apply(ev, i);
    rankings.push(table.capTable.seniority);

    // New classes of stock, in the order the ledger made them.
    for (const s of builder.company.securities) {
      if ((s.kind === "common" || s.kind === "preferred") && !securitiesBefore.has(s.id)) classes.push({ security: s, date });
    }

    writeEvent(i, ev, table, worked);

    // Each earlier series' conversion price the event changed: a conversion ratio adjustment (O4).
    for (const s of builder.company.securities) {
      const was = securitiesBefore.get(s.id);
      if (s.kind !== "preferred" || was?.kind !== "preferred" || was.conversionPrice.eq(s.conversionPrice)) continue;
      const tx = w.push({ object_type: "TX_STOCK_CLASS_CONVERSION_RATIO_ADJUSTMENT", id: w.txId(event), date, stock_class_id: s.id });
      tx.new_ratio_conversion_mechanism = ratioMechanism(s, { file: OCF_FILES.transactions, id: tx.id as string, field: "new_ratio_conversion_mechanism.rounding_type" });
    }

    // The plan's shares reserved: its adoption, then each new total (O20).
    const { reserved } = builder.poolState();
    const adopts = type === "plan_increase" || (type === "recorded_round" && ev.plan_shares_reserved != null);
    if (plan == null && (reserved.gt(0) || adopts)) plan = { initial: reserved, date };
    else if (plan != null && !reserved.eq(reservedBefore)) {
      const tx: Json = { object_type: "TX_STOCK_PLAN_POOL_ADJUSTMENT", id: w.txId(event), date, shares_reserved: numeric(reserved, event, "shares_reserved") };
      adjustments.push(tx);
      w.push(tx);
    }

    for (const f of builder.company.safes) convertibleTerms.set(f.id, f);
    for (const n of builder.company.notes) convertibleTerms.set(n.id, n);
  });
  poolTx = adjustments;

  function ratioMechanism(s: PreferredSeries, at: OcfBlank): Json {
    const subject = at.id ?? s.id;
    const price = numeric(s.conversionPrice, subject, "conversion_price");
    const mechanism: Json = {
      type: "RATIO_CONVERSION",
      conversion_price: { amount: price, currency: "USD" },
      // The conversion price governs; the ratio is the issue price ÷ it (O4), as the two are written.
      ratio: { numerator: numeric(s.originalIssuePrice, subject, "original_issue_price"), denominator: price },
    };
    // O17: how a conversion rounds fractional shares is the charter's, and isn't recorded.
    w.blank(at.file, at.id, at.field, mechanism);
    return mechanism;
  }

  function writeEvent(i: number, ev: Json, table: LedgerTable, worked: WorkedOutRound | null): void {
    const event = ev.id as string;
    const type = ev.type as string;
    const moves = table.movements;
    const security = (id: string) => builder.company.security(id);
    const newLots = moves.filter((m) => m.kind === "lot" && !w.lotSecurity.has(m.lot));

    switch (type) {
      case "issue": {
        const lines = ev.issues as Json[];
        newLots.forEach((m, k) => {
          if (m.kind !== "lot") return;
          const line = lines[k] ?? {};
          const price = line.price_paid == null ? null : new D(String(line.price_paid));
          issueStock(i, m.lot, m.holder, m.security, m.shares, price, { planStock: line.under_plan === true });
        });
        return;
      }
      case "issue_percent":
        for (const m of newLots) if (m.kind === "lot") issueStock(i, m.lot, m.holder, m.security, m.shares, null);
        return;
      case "grant_options": {
        const grants = ev.grants as Json[];
        newLots.forEach((m, k) => {
          if (m.kind !== "lot") return;
          const s = security(m.security);
          const strike = s?.kind === "option" ? s.strike : ZERO;
          issueGrant(i, m.lot, m.holder, strike, m.shares, grants[k]?.kind, builder.lots.get(m.lot)!.expires);
        });
        return;
      }
      case "issue_warrants":
        for (const m of newLots) {
          if (m.kind !== "lot") continue;
          const s = security(m.security);
          if (s?.kind !== "warrant") continue;
          issueWarrant(i, m.lot, m.holder, s.underlying === "common" ? (commonId() ?? "common") : s.underlying, s.strike, m.shares);
        }
        return;
      case "safes":
      case "notes":
        for (const m of moves) {
          if (m.kind === "safe") openConvertible(i, builder.company.safes.find((f) => f.id === m.safe)!, "SAFE");
          if (m.kind === "note") openConvertible(i, builder.company.notes.find((n) => n.id === m.note)!, "NOTE");
        }
        for (const f of (ev.safes as Json[] | undefined) ?? []) if (f.mfn === true) mfn.add(f.id as string);
        return;
      case "start":
        writeStart(i, ev);
        return;
      case "create_pool":
      case "plan_increase":
      case "amend_safe":
        if (type === "amend_safe") {
          const f = builder.company.safes.find((x) => x.id === ev.safe);
          w.note("no_amendment_field", `OCF has no transaction for amending ${f ? `${possessive(holderName(f.holder))} SAFE` : `SAFE ${String(ev.safe)}`}: it's written with its terms as amended.`, ev.safe as string);
        }
        return;
      case "exercise": {
        const [out, into] = moves as [Extract<(typeof moves)[number], { kind: "lot" }>, Extract<(typeof moves)[number], { kind: "lot" }>];
        const lot = builder.lots.get(out.lot)!;
        const sec = w.lotSecurity.get(out.lot)!;
        const paid = ev.price_paid == null ? null : new D(String(ev.price_paid));
        if (lot.kind === "grant") {
          const terms = w.written.get(sec)!.terms;
          const strike = terms.exercise_price ? new D((terms.exercise_price as Json).amount as string) : ZERO;
          // An RSU is released, not exercised (O6).
          const rsu = terms.compensation_type === "RSU";
          const tx = w.push({
            object_type: rsu ? "TX_EQUITY_COMPENSATION_RELEASE" : "TX_EQUITY_COMPENSATION_EXERCISE", id: w.txId(event), date: dates[i]!, security_id: sec,
            quantity: numeric(out.shares.neg(), sec, "quantity"), resulting_security_ids: [] as string[],
          });
          // O17: OCF 1.2.0 requires a release's price and the date its shares settled, which the record doesn't hold.
          if (rsu) {
            w.blank(OCF_FILES.transactions, tx.id as string, "release_price", tx);
            w.blank(OCF_FILES.transactions, tx.id as string, "settlement_date", tx);
          }
          // The rest of a grant stays in it: OCF's exercise names no balance (O18).
          const result = issueStock(i, into.lot, into.holder, into.security, into.shares, paid ?? strike);
          (tx.resulting_security_ids as string[]).push(result);
        } else {
          const terms = w.written.get(sec)!.terms;
          const tx = w.push({
            object_type: "TX_WARRANT_EXERCISE", id: w.txId(event), date: dates[i]!, security_id: sec, trigger_id: `${sec}:exercise`,
            resulting_security_ids: [] as string[],
          });
          const result = issueStock(i, into.lot, into.holder, into.security, into.shares, paid ?? (terms.strike as Decimal));
          (tx.resulting_security_ids as string[]).push(result);
          // OCF's warrant exercise closes the warrant (O7): what wasn't exercised is a warrant of its own.
          if (out.after.gt(0)) {
            const rest = issueWarrant(i, out.lot, out.holder, terms.cls as string, terms.strike as Decimal, out.after, w.securityId(out.lot, false));
            w.note(
              "warrant_rest_issued",
              `What ${possessive(holderName(out.holder))} warrant exercise left, ${grouped(out.after)} shares, is written as a warrant of its own, ${rest}, since OCF's exercise closes a warrant.`,
              rest,
            );
          }
        }
        return;
      }
      case "cancel": {
        const m = moves[0];
        if (m?.kind !== "lot") return;
        const lot = builder.lots.get(m.lot)!;
        const n = w.transactions.length;
        take(i, lot.kind === "grant" ? "TX_EQUITY_COMPENSATION_CANCELLATION" : "TX_WARRANT_CANCELLATION", m.lot, m.shares.neg(), m.after, {});
        reason(w.transactions[n]!, ev.reason);
        return;
      }
      case "reprice": {
        const out = moves.find((m) => m.kind === "lot" && m.shares.isNegative());
        const into = moves.find((m) => m.kind === "lot" && m.shares.isPositive());
        if (out?.kind !== "lot" || into?.kind !== "lot") return;
        const s = security(into.security);
        const sec = w.lotSecurity.get(out.lot)!;
        const strike = s?.kind === "option" ? s.strike : ZERO;
        // L7, O18: OCF 1.2.0 has no repricing transaction, and a cancellation and new grant would shrink the pool under
        // a plan that retires cancelled grants. So the grant is written as issued at its new strike, as it stands from
        // then, with its earlier strike and the repricing's date in its comments: every security of it, its first
        // issuance and each balance a cancellation or exercise before the repricing left (12c2). One at another strike
        // would read back as repriced on the balance's date (O24's `balance_repriced`).
        const was = ((w.grantIssuances.get(sec)!.exercise_price as Json).amount as string);
        for (const issued of w.grantLots.get(out.lot) ?? [w.grantIssuances.get(sec)!]) {
          const own = issued.security_id as string;
          issued.exercise_price = money(strike, own, "exercise_price");
          // Each price to the cent at least, as the engine's words write a strike: "$0.40" (11n review).
          issued.comments = [...((issued.comments as string[] | undefined) ?? []), `Repriced on ${dates[i]!}: its exercise price was $${strikeInName(new D(was))} a share before then.`];
          w.written.get(own)!.terms.exercise_price = issued.exercise_price;
        }
        w.note(
          "repricing_written_as_issued",
          `${possessive(holderName(out.holder))} grant ${sec} is written at its new exercise price, $${strikeInName(strike)}, with its earlier one, $${strikeInName(new D(was))}, and the repricing's date in its comments, since OCF 1.2.0 has no repricing transaction.`,
          sec,
        );
        return;
      }
      case "repurchase": {
        const m = moves[0];
        if (m?.kind !== "lot") return;
        const lot = builder.lots.get(m.lot)!;
        // L8: plan stock repurchased goes back to a plan that returns it; OCF's repurchase can't say so, as spillpoint reads it (O20).
        if (lot.planStock && ledger.plan?.returnsToPool) {
          w.note(
            "repurchase_return_left_out",
            `${possessive(holderName(lot.holder))} repurchased plan stock, ${m.lot}, went back to the plan's pool, which OCF's repurchase can't say as spillpoint's import reads it: the pool reads back that much smaller.`,
            m.lot,
          );
        }
        const fields: Json = {};
        const n = w.transactions.length;
        take(i, "TX_STOCK_REPURCHASE", m.lot, m.shares.neg(), m.after, fields);
        const tx = w.transactions[n]!;
        if (ev.price_paid != null) tx.price = money(new D(String(ev.price_paid)), tx.security_id as string, "price");
        else w.blank(OCF_FILES.transactions, tx.id as string, "price", tx);
        return;
      }
      case "transfer": {
        if (ev.safe != null || ev.note != null) {
          const id = (ev.safe ?? ev.note) as string;
          const [out, into] = moves;
          if (!out || !into || out.kind === "lot" || into.kind === "lot") return;
          const from = currentLink(id);
          links.set(id, links.get(id)! + 1);
          const to = currentLink(id);
          const amount = out.kind === "safe" ? out.amount.neg() : out.kind === "note" ? out.principal.neg() : ZERO;
          w.push({ object_type: "TX_CONVERTIBLE_TRANSFER", id: w.txId(event), date: dates[i]!, security_id: from, amount: money(amount, from, "amount"), resulting_security_ids: [to] });
          const tx = issueConvertible(i, to, into.holder, amount, into.kind === "safe" ? "SAFE" : "NOTE", event);
          convertibleIssuances.push({ tx, id });
          return;
        }
        const [out, into] = moves;
        if (out?.kind !== "lot" || into?.kind !== "lot") return;
        const lot = builder.lots.get(out.lot)!;
        const sec = w.lotSecurity.get(out.lot)!;
        const was = w.written.get(sec)!;
        const n = w.transactions.length;
        take(i, lot.kind === "warrant" ? "TX_WARRANT_TRANSFER" : "TX_STOCK_TRANSFER", out.lot, out.shares.neg(), out.after, { resulting_security_ids: [] as string[] });
        const tx = w.transactions[n]!;
        // The transferee's shares carry the original's terms and price: what they paid isn't recorded.
        let result: string;
        if (lot.kind === "warrant") result = issueWarrant(i, into.lot, into.holder, was.terms.cls as string, was.terms.strike as Decimal, into.shares);
        else {
          const price = was.terms.share_price as Json | undefined;
          result = issueStock(i, into.lot, into.holder, into.security, into.shares, price ? new D(price.amount as string) : null);
        }
        (tx.resulting_security_ids as string[]).push(result);
        return;
      }
      case "split": {
        const r = ratios[i]!;
        w.push({
          object_type: "TX_STOCK_CLASS_SPLIT", id: w.txId(event), date: dates[i]!, stock_class_id: ev.security,
          split_ratio: { numerator: r.num.toString(), denominator: r.den.toString() },
        });
        return;
      }
      case "end_convertible": {
        const m = moves[0];
        if (!m || m.kind === "lot") return;
        const id = m.kind === "safe" ? m.safe : m.note;
        const sec = currentLink(id);
        const amount = m.kind === "safe" ? m.amount.neg() : m.principal.neg();
        w.push({
          object_type: "TX_CONVERTIBLE_CANCELLATION", id: w.txId(event), date: dates[i]!, security_id: sec, amount: money(amount, sec, "amount"),
          reason_text: ev.reason === "repaid" ? "Repaid." : "Cancelled.",
        });
        return;
      }
      case "priced_round":
        writeRound(i, ev, table, null);
        return;
      case "recorded_round":
      case "later_closing":
        writeRound(i, ev, table, worked);
        return;
    }
  }

  /**
   * A round, worked out or recorded, and a later closing: each lot it opens is an issuance at the round's price; a SAFE
   * or note it converts, a conversion into its lot, at the conversion's price; pay-to-play's preferred, a stock
   * conversion into the common it gives.
   */
  function writeRound(i: number, ev: Json, table: LedgerTable, worked: WorkedOutRound | null): void {
    const event = ev.id as string;
    const moves = table.movements;
    const details = table.details as { kind: string; price?: Decimal; safeConversions?: { safe: string; conversionPrice: Decimal }[]; noteConversions?: { note: string; conversionPrice: Decimal }[] };
    const recorded = ev.type === "recorded_round" ? ev : ev.type === "later_closing" ? events.find((e) => e.id === ev.round) : null;
    const price: Decimal | null = details.kind === "priced_round" ? details.price! : recorded ? new D(String(recorded.price_per_share)) : null;
    const raw = (ev.conversions as Json[] | undefined) ?? [];
    // O25 (12c2): the round's Financing, OCF 1.2.0's round object, names each issuance the round makes: its purchases,
    // its conversions' results and its later closings' purchases. Its name is the series', its date the round's.
    const roundId = ev.type === "later_closing" ? String(ev.round) : event;
    if (!financings.has(roundId)) {
      const series = (recorded ?? ev).series as Json | undefined;
      financings.set(roundId, { name: typeof series?.name === "string" ? series.name : roundId, date: dates[i]!, issuances: [] });
    }
    const financing = financings.get(roundId)!;
    const issued = (n: number) => financing.issuances.push(w.transactions[n]!.id as string);
    // O16, O25 (12c2): a recorded purchase's amount, from its papers, as OCF's cost basis, the total paid for it. One
    // worked out from its shares and price isn't what the papers say was paid, so it has none (12d2).
    const purchases = ev.type === "recorded_round" || ev.type === "later_closing" ? ((ev.purchases as Json[] | undefined) ?? []) : [];
    let purchaseAt = 0;
    moves.forEach((m, k) => {
      if (m.kind === "lot") {
        if (w.lotSecurity.has(m.lot)) {
          // Pay-to-play (R17–R22): the preferred a holder converts, into the common lot it opens in this round.
          if (m.shares.isNegative()) {
            const into = moves.find((x) => x.kind === "lot" && x.holder === m.holder && !w.lotSecurity.has(x.lot) && x.security === commonId());
            take(i, "TX_STOCK_CONVERSION", m.lot, m.shares.neg(), m.after, { resulting_security_ids: into?.kind === "lot" ? [into.lot] : [] });
          }
          return;
        }
        const prev = moves[k - 1];
        if (prev && (prev.kind === "safe" || prev.kind === "note") && (prev.kind === "safe" ? prev.amount : prev.principal).isNegative() && prev.after.isZero()) {
          // The lot a conversion opens: at its conversion price, as the round worked it out, or a series of its own's issue price.
          const id = prev.kind === "safe" ? prev.safe : prev.note;
          const s = builder.company.security(m.security);
          let at: Decimal | null = null;
          const fromRound = [...(details.safeConversions ?? []).map((c) => ({ id: c.safe, p: c.conversionPrice })), ...(details.noteConversions ?? []).map((c) => ({ id: c.note, p: c.conversionPrice }))].find((c) => c.id === id);
          if (fromRound) at = fromRound.p;
          else if (s?.kind === "preferred" && price != null && !s.originalIssuePrice.eq(price)) at = s.originalIssuePrice;
          else if (worked) {
            const c = raw.findIndex((x) => (x.safe ?? x.note) === id);
            at = worked.conversions.find((x) => x.index === c)?.price ?? null;
          }
          const n = w.transactions.length;
          const sec = issueStock(i, m.lot, m.holder, m.security, m.shares, at);
          issued(n);
          w.push({
            object_type: "TX_CONVERTIBLE_CONVERSION", id: w.txId(event), date: dates[i]!, security_id: currentLink(id), trigger_id: FINANCING,
            resulting_security_ids: [sec], reason_text: `Converted in ${possessive(s?.name ?? m.security)} financing.`,
          });
          return;
        }
        // New shares: at the round's price; pay-to-play's common, at a price not recorded.
        const s = builder.company.security(m.security);
        const n = w.transactions.length;
        issueStock(i, m.lot, m.holder, m.security, m.shares, s?.kind === "preferred" ? price : null);
        if (s?.kind !== "preferred") return;
        issued(n);
        const paid = purchases.find((p) => p.lot === m.lot) ?? purchases.filter((p) => p.lot == null)[purchaseAt++];
        if (paid?.amount != null && !workedOut.get(event)?.has(m.lot)) w.transactions[n]!.cost_basis = money(new D(String(paid.amount)), w.transactions[n]!.security_id as string, "cost_basis");
      }
    });
    if (recorded && ev.type === "recorded_round") {
      const termSheet = ["pre_money", "pool_target_unissued_percent_post"].some((f) => ev[f] != null);
      if (termSheet) w.note("no_term_sheet_field", `OCF has no field for the term-sheet pre-money or pool target recorded in event ${event}, which spillpoint's check of the round reads.`, event);
    }
  }

  /** A starting table (R31): each position an issuance on its date, its SAFEs and notes, its pool the plan's. */
  function writeStart(i: number, ev: Json): void {
    const event = ev.id as string;
    const table = builder.company;
    for (const l of builder.lots.values()) {
      if (l.event !== event) continue;
      const s = table.security(l.security);
      if (!s) continue;
      // O6, O7: an import names each option and warrant class by its strike; a class named otherwise comes back renamed.
      const named = s.kind === "option" ? (s.id === "rsus" ? "rsus" : `options_${s.strike.toString()}`) : s.kind === "warrant" ? `warrants_${s.underlying}_${s.strike.toString()}` : s.id;
      if (named !== s.id || (s.kind === "option" && s.id === "rsus" && !s.strike.isZero())) {
        w.note("start_class_renamed", `The starting cap table's ${s.name} comes back from an import as ${named}, the name an import gives it.`, s.id);
      }
      if (s.kind === "option") issueGrant(i, l.id, l.holder, s.strike, l.shares, s.id === "rsus" ? "rsu" : null, null);
      else if (s.kind === "warrant") issueWarrant(i, l.id, l.holder, s.underlying === "common" ? (commonId() ?? "common") : s.underlying, s.strike, l.shares);
      else issueStock(i, l.id, l.holder, s.id, l.shares, s.kind === "preferred" ? s.originalIssuePrice : null);
    }
    for (const f of table.safes) openConvertible(i, f, "SAFE");
    for (const n of table.notes) openConvertible(i, n, "NOTE");
    // A starting table's order puts a SAFE or note before a series; on one date OCF counts a series first (O14).
    const order = Array.isArray(ev.issue_order) ? (ev.issue_order as string[]) : [];
    const isSeries = (id: string) => table.security(id)?.kind === "preferred";
    const firstConvertible = order.findIndex((id) => !isSeries(id));
    if (firstConvertible >= 0 && order.slice(firstConvertible).some(isSeries)) {
      w.note("start_issue_order", "The starting cap table's order puts a SAFE or note before a series, which OCF can't say on one date: an import counts the series first.", event);
    }
  }

  // ---------- as of the date ----------
  // L18, L23: a grant past its expiry by the date counts as cancelled, back to the pool only if a plan returns it.
  const lapsed = [...builder.lots.values()].some((l) => l.kind === "grant" && l.expires != null && l.expires < asOf && !l.shares.isZero());
  builder.asOf(asOf);
  const finalTable = builder.snapshot();

  // O4, O21 (12c2): OCF gives each class one seniority, so a series is written as it ranks as of the date. Where a round
  // ranked two series apart from how they rank now, how they ranked before isn't written, and an import ranks them as
  // now from their first issuance: each such series is noted.
  const tierOf = (tiers: readonly (readonly string[])[], id: string) => tiers.findIndex((t) => t.includes(id));
  const reRanked = new Set<string>();
  for (const tiers of rankings) {
    const present = tiers.flat().filter((id) => tierOf(finalTable.seniority, id) >= 0);
    for (const a of present) {
      for (const b of present) {
        const then = Math.sign(tierOf(tiers, a) - tierOf(tiers, b));
        const now = Math.sign(tierOf(finalTable.seniority, a) - tierOf(finalTable.seniority, b));
        if (then !== now) reRanked.add(a).add(b);
      }
    }
  }
  for (const id of finalTable.seniority.flat().filter((s) => reRanked.has(s))) {
    const name = builder.company.security(id)?.name ?? id;
    w.note(
      "seniority_as_of_date",
      `${possessive(name)} seniority is written as it ranks on ${asOf}: OCF has one seniority for each class, so how it ranked before a later round ranked it anew isn't written.`,
      id,
    );
  }

  // ---------- SAFEs' and notes' terms, as they last stood ----------
  for (const { tx, id } of convertibleIssuances) {
    const c = convertibleTerms.get(id)!;
    tx.conversion_triggers = [
      {
        type: "AUTOMATIC_ON_CONDITION",
        trigger_id: FINANCING,
        trigger_condition: "An equity financing.",
        conversion_right: { type: "CONVERTIBLE_CONVERSION_RIGHT", converts_to_future_round: true, conversion_mechanism: "purchaseAmount" in c ? safeMechanism(c) : noteMechanism(c) },
      },
    ];
  }

  function safeMechanism(f: Safe): Json {
    const cap = f.postMoneyCap ?? f.preMoneyCap;
    if (f.cashOutRanksWith != null) w.note("no_cash_out_rank_field", `OCF has no field for the series ${possessive(holderName(f.holder))} SAFE's Cash-Out Amount ranks with at a sale.`, f.id);
    return {
      type: "SAFE_CONVERSION",
      conversion_mfn: mfn.has(f.id),
      ...(cap ? { conversion_valuation_cap: money(cap, f.id, "conversion_valuation_cap"), conversion_timing: f.postMoneyCap ? "POST_MONEY" : "PRE_MONEY" } : {}),
      ...(f.discount.gt(0) ? { conversion_discount: numeric(f.discount, f.id, "conversion_discount") } : {}),
      // X9: a SAFE's Cash-Out Amount at a sale is its purchase amount: an exit multiple of 1, a Ratio in OCF 1.2.0.
      exit_multiple: { numerator: "1", denominator: "1" },
    };
  }

  function noteMechanism(n: Note): Json {
    const base: Record<string, boolean> | null =
      n.conversionBase === "common_only"
        ? null
        : {
            include_outstanding_shares: true,
            include_outstanding_options: true,
            include_outstanding_unissued_options: n.conversionBase === "with_pool",
            include_this_security: false,
            include_other_converting_securities: false,
            include_option_pool_topup_for_promised_options: false,
            include_additional_option_pool_topup: false,
            include_new_money: false,
          };
    if (base == null) w.note("no_note_base_field", `OCF has no field for ${possessive(holderName(n.holder))} note's cap dividing by common stock alone, so it's written with no capitalization rules.`, n.id);
    if (noteMaturities.has(n.id)) w.note("no_maturity_field", `OCF has no field for ${possessive(holderName(n.holder))} note's maturity.`, n.id);
    return {
      type: "CONVERTIBLE_NOTE_CONVERSION",
      // R23, X3: simple interest, Actual/365, accruing daily, deferred to conversion, from its issue date.
      interest_rates: [{ rate: numeric(n.interestRate, n.id, "rate"), accrual_start_date: n.issueDate }],
      day_count_convention: "ACTUAL_365",
      interest_payout: "DEFERRED",
      interest_accrual_period: "DAILY",
      compounding_type: "SIMPLE",
      ...(n.valuationCap ? { conversion_valuation_cap: money(n.valuationCap, n.id, "conversion_valuation_cap") } : {}),
      ...(n.discount.gt(0) ? { conversion_discount: numeric(n.discount, n.id, "conversion_discount") } : {}),
      // O9: the repayment multiple is the exit multiple, a Ratio in OCF 1.2.0: the multiple over 1.
      exit_multiple: { numerator: numeric(n.repaymentMultiple, n.id, "exit_multiple"), denominator: "1" },
      ...(base ? { capitalization_definition_rules: base } : {}),
    };
  }

  // ---------- the plan (O20) ----------
  const objectIds = new Set<string>([...ledger.holders.map((h) => h.id), ...classes.map((c) => c.security.id)]);
  const freshObjectId = (base: string) => {
    let id = base;
    for (let n = 2; objectIds.has(id); n++) id = `${base}:${n}`;
    objectIds.add(id);
    return id;
  };
  const plans: Json[] = [];
  let planId: string | null = null;
  if (plan != null) {
    const p = plan as { initial: Decimal; date: string };
    planId = ledger.plan ? ledger.plan.id : freshObjectId("pool");
    objectIds.add(planId);
    const common = classes.find((c) => c.security.kind === "common")?.security.id;
    const o: Json = {
      object_type: "STOCK_PLAN",
      id: planId,
      ...(ledger.plan ? { plan_name: ledger.plan.name } : {}),
      board_approval_date: p.date,
      initial_shares_reserved: numeric(p.initial, planId, "initial_shares_reserved"),
      // L4, L8: a plan that doesn't return cancelled grants or repurchased stock retires them. A pool with no plan keeps
      // a grant's expired shares out (L18, L23), so once one has expired by the date it's written as retiring them, the
      // pool the ledger has; before then it says nothing, as the record doesn't (O20).
      ...(ledger.plan ? { default_cancellation_behavior: ledger.plan.returnsToPool ? "RETURN_TO_POOL" : "RETIRE" } : lapsed ? { default_cancellation_behavior: "RETIRE" } : {}),
      ...(common ? { stock_class_ids: [common] } : {}),
    };
    if (!ledger.plan) {
      w.note(
        "pool_written_as_plan",
        `The option pool has no plan, so it's written as a plan of its own, ${planId}, its name to fill in.` +
          (lapsed ? ` A grant has expired by ${asOf}, so it's written as retiring cancelled grants: with no plan, expired options don't go back to the pool.` : ""),
        planId,
        lapsed ? "default_cancellation_behavior" : undefined,
      );
      w.blank(OCF_FILES.plans, planId, "plan_name", o);
    }
    plans.push(o);
    for (const tx of poolTx) tx.stock_plan_id = planId;
    for (const tx of w.underPlan) tx.stock_plan_id = planId;
    // L4: grants beyond the plan's shares reserved, as of the date. OCF records them; spillpoint's import refuses an overdrawn plan (O6).
    const balance = builder.poolState().balance;
    if (balance.isNegative()) {
      w.note("plan_overdrawn", `As of ${asOf}, grants are ${grouped(balance.neg())} shares more than the plan reserves. It's written as it is; spillpoint's own import refuses an overdrawn plan.`, planId);
    }
  }

  // ---------- stock classes (O4, O16) ----------
  const authorized = new Map(builder.authorizedShares().map((a) => [a.security, a.shares]));
  const tiers = finalTable.seniority;
  const company = (raw.company ?? null) as Json | null;
  const stockClasses = classes.map(({ security: s }) => {
    const o: Json = { object_type: "STOCK_CLASS", id: s.id, name: s.name, class_type: s.kind === "common" ? "COMMON" : "PREFERRED", default_id_prefix: `${s.id.toUpperCase()}-` };
    const a = authorized.get(s.id);
    if (a) o.initial_shares_authorized = numeric(a, s.id, "initial_shares_authorized");
    else w.blank(OCF_FILES.classes, s.id, "initial_shares_authorized", o);
    w.blank(OCF_FILES.classes, s.id, "votes_per_share", o);
    if (s.kind === "common") {
      o.seniority = "1";
      if (company?.par_value != null) o.par_value = money(new D(String(company.par_value)), s.id, "par_value");
      return o;
    }
    if (s.kind !== "preferred") return o;
    // A higher number ranks ahead (O4): the most senior tier highest, common at 1.
    const tier = tiers.findIndex((t) => t.includes(s.id));
    o.seniority = String(tier < 0 ? 2 : tiers.length - tier + 1);
    o.price_per_share = money(s.originalIssuePrice, s.id, "price_per_share");
    o.liquidation_preference_multiple = numeric(s.preferenceMultiple, s.id, "liquidation_preference_multiple");
    // O4: a cap equal to the preference reads as non-participating; a participating series with no cap has no field.
    if (s.participation === "non_participating") o.participation_cap_multiple = o.liquidation_preference_multiple;
    else if (s.participation === "participating_capped" && s.capMultiple) o.participation_cap_multiple = numeric(s.capMultiple, s.id, "participation_cap_multiple");
    else w.note("no_participation_field", `OCF has no field for ${s.name} participating with no cap: it's written with no participation cap, and an import asks whether it participates.`, s.id);
    const common = classes.find((c) => c.security.kind === "common")?.security.id;
    o.conversion_rights = [{ type: "STOCK_CLASS_CONVERSION_RIGHT", ...(common ? { converts_to_stock_class_id: common } : {}), conversion_mechanism: {} as Json }];
    (o.conversion_rights as Json[])[0]!.conversion_mechanism = ratioMechanism(s, { file: OCF_FILES.classes, id: s.id, field: "conversion_rights[0].conversion_mechanism.rounding_type" });
    const now = builder.company.security(s.id) as PreferredSeries;
    if (now.antiDilution !== "none") w.note("no_anti_dilution_field", `OCF has no field for ${possessive(s.name)} anti-dilution: its conversion price after each adjustment is written.`, s.id);
    if (now.cumulativeDividend) w.note("no_dividend_field", `OCF has no field for ${possessive(s.name)} cumulative dividends.`, s.id);
    return o;
  });
  for (const g of finalTable.conversionGroups) {
    for (const s of g.series) w.note("no_conversion_group_field", `OCF has no field for ${builder.company.security(s)?.name ?? s} converting only with the other series in its group.`, s);
  }

  // ---------- financings (O16, O25; 12c2) ----------
  // A Financing for each round with an issuance to name, as OCF 1.2.0 requires one: `readOcfLedger` reads a round by
  // it, so a series of its own is placed in its round on any date. `readOcf` sets it aside (O10). It has the round's own
  // id where no other object does, since a history names a round by its Financing (O24): one read back and exported
  // again keeps it. Where a class has that id already, as Quillfern's `seed` does, it's `financing:<event>`.
  const issuerId = freshObjectId("issuer");
  const transactionIds = new Set(w.transactions.map((t) => t.id as string));
  const financingId = (event: string) => freshObjectId(objectIds.has(event) || transactionIds.has(event) ? `financing:${event}` : event);
  const financingItems: Json[] = [...financings.entries()]
    .filter(([, f]) => f.issuances.length > 0)
    .map(([event, f]) => ({ object_type: "FINANCING", id: financingId(event), name: f.name, date: f.date, issuance_ids: f.issuances }));

  // ---------- stakeholders (O3, L20) ----------
  const stakeholders = ledger.holders.map((h) => {
    const o: Json = { object_type: "STAKEHOLDER", id: h.id, name: { legal_name: h.name } };
    if (h.kind) o.stakeholder_type = h.kind === "person" ? "INDIVIDUAL" : "INSTITUTION";
    else w.blank(OCF_FILES.stakeholders, h.id, "stakeholder_type", o);
    return o;
  });

  // ---------- the issuer and the manifest ----------
  const issuer: Json = { object_type: "ISSUER", id: issuerId };
  if (typeof company?.legal_name === "string") issuer.legal_name = company.legal_name;
  else w.blank(OCF_FILES.manifest, issuerId, "legal_name", issuer);
  if (ledger.incorporated) issuer.formation_date = ledger.incorporated;
  else w.blank(OCF_FILES.manifest, issuerId, "formation_date", issuer);
  const state = typeof company?.state === "string" && company.state.trim() !== "" ? company.state.trim() : null;
  const formed = state ? formedIn(state) : null;
  if (formed) {
    issuer.country_of_formation = formed.country;
    issuer.country_subdivision_of_formation = formed.subdivision;
  } else {
    w.blank(OCF_FILES.manifest, issuerId, "country_of_formation", issuer);
    // O17 (11o2): OCF 1.2.0's issuer takes the state of formation only as its subdivision's code, and allows no other
    // field, so a state the export can't give a code for isn't written. The country is still asked.
    if (state) {
      w.note(
        "state_not_written",
        `The company's state of incorporation, recorded as ${state}, isn't written: OCF 1.2.0 takes a state only as its code. The export reads a US state by its name or its code, and a place outside the US by its country's code and its own, like CA-ON for Ontario, Canada.`,
        issuerId,
        "country_subdivision_of_formation",
      );
    }
  }

  const manifest: Json = { file_type: "OCF_MANIFEST_FILE", ocf_version: "1.2.0", as_of: asOf, issuer };
  w.blank(OCF_FILES.manifest, null, "generated_at", manifest);

  const files: [string, string, Json[]][] = [
    [OCF_FILES.stakeholders, "OCF_STAKEHOLDERS_FILE", stakeholders],
    [OCF_FILES.classes, "OCF_STOCK_CLASSES_FILE", stockClasses],
    [OCF_FILES.plans, "OCF_STOCK_PLANS_FILE", plans],
    [OCF_FILES.transactions, "OCF_TRANSACTIONS_FILE", w.transactions],
    [OCF_FILES.financings, "OCF_FINANCINGS_FILE", financingItems],
  ];
  const toFill = w.fill(options.fill ?? []);

  const text = (o: Json) => `${JSON.stringify(o, null, 2)}\n`;
  const written: OcfWrittenFile[] = files.map(([name, type, items]) => {
    const content = { file_type: type, items };
    return { name, content, text: text(content) };
  });
  const listed = (name: string) => {
    const f = written.find((x) => x.name === name)!;
    return [{ filepath: name, md5: md5(f.text) }];
  };
  Object.assign(manifest, {
    stock_plans_files: listed(OCF_FILES.plans),
    stock_legend_templates_files: [],
    stock_classes_files: listed(OCF_FILES.classes),
    vesting_terms_files: [],
    valuations_files: [],
    transactions_files: listed(OCF_FILES.transactions),
    financings_files: listed(OCF_FILES.financings),
    stakeholders_files: listed(OCF_FILES.stakeholders),
  });
  return { asOf, files: [{ name: OCF_FILES.manifest, content: manifest, text: text(manifest) }, ...written], notes: w.notes, toFill };
}

