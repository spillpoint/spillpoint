// Reading an Open Cap Format package with its history (12c1; ASSUMPTIONS O22–O28; notes/plan-ocf-history.md): the
// package as a ledger `buildLedger` builds (L1–L25), each OCF transaction a dated event, so the Table works at any date,
// each holder has a history, and each round is checked as a round recorded from its closing papers is (L13, L14).
//
// `readOcf` reads the same package to one cap table, as of its date: the starting table the page falls back to when the
// history can't be read. It runs first, and what it refuses, this refuses. The ledger's table as of the package's date
// is then `readOcf`'s, checked every time (O28's second check, in ocf-history-check.ts).
//
// OCF records who was issued what and what happened to it since; it doesn't record how a round was priced. So a round
// is read as one recorded from its papers: its series' purchases at the price its class states, the SAFEs and notes
// converting into it, and that date's new plan total and conversion prices. The term sheet's pre-money and pool target
// aren't in OCF, so the round's check compares what the papers do say (O25).
//
// Written from OCF's spec, by hand (O12, hard rule 10). The engine does no I/O: the files come already parsed.

import type { Decimal } from "decimal.js";

import { D, ZERO, grouped } from "./decimal.ts";
import { dayNumber } from "./dates.ts";
import { HistoryRefusal, ImportRefusal } from "./errors.ts";
import type { CapTableImport, ImportBlank, ImportNote } from "./imports.ts";
import { type OcfClass, readStockClasses } from "./ocf-classes.ts";
import { convertibleTerms } from "./ocf-convertibles.ts";
import { Notes } from "./ocf-notes.ts";
import { type Json, asWritten, date as dateOf, given, ids, idWords, isObject, malformed, money, numericText, priceOf, shares, shown, text, wholeNumber } from "./ocf-read.ts";
import { mechanismOf } from "./ocf-warrants.ts";
import { NOT_NEEDED, type OcfFile } from "./ocf.ts";
import type { HistoryTerm, ImportNoteCode } from "./stable-names.ts";
import { possessive } from "./words.ts";

/** Which OCF ids an event of the ledger was read from (O22): its transactions, the plan for its adoption, a Financing for its round. */
export interface OcfLedgerSource {
  event: string;
  from: string[];
}

// ---------- the package, as readOcf takes it ----------

/** The package's objects in `readOcf`'s order (O2): the manifest's issuer, then each file's items, file by file. */
export interface Package {
  asOf: string;
  manifest: Json;
  issuer: Json;
  objects: Json[];
  byId: Map<string, Json>;
  /** Each object's place in `objects`: "file order", which orders a date's transactions after its splits (O2). */
  index: Map<string, number>;
}

export function packageOf(files: readonly OcfFile[]): Package {
  const typed = files.filter((f): f is { name: string; content: Json } => isObject(f.content));
  const manifest = typed.find((f) => f.content.file_type === "OCF_MANIFEST_FILE")!.content;
  const issuer = manifest.issuer as Json;
  const objects: Json[] = [{ ...issuer, object_type: "ISSUER" }];
  for (const f of typed) if (f.content.file_type !== "OCF_MANIFEST_FILE") objects.push(...(f.content.items as Json[]));
  const byId = new Map(objects.map((o) => [o.id as string, o]));
  const index = new Map(objects.map((o, i) => [o.id as string, i]));
  return { asOf: manifest.as_of as string, manifest, issuer, objects, byId, index };
}

/** OCF 1.0's plan securities are 1.2's equity compensation, read alike (O2). */
const typeOf = (o: Json): string => (o.object_type as string).replace(/^TX_PLAN_SECURITY_/, "TX_EQUITY_COMPENSATION_");

const ISSUANCES = ["TX_STOCK_ISSUANCE", "TX_EQUITY_COMPENSATION_ISSUANCE", "TX_WARRANT_ISSUANCE", "TX_CONVERTIBLE_ISSUANCE"];
/**
 * What each transaction's results are: the kind of issuance its `resulting_security_ids` name. `readOcf` takes the shares
 * an exercise or a conversion gives from their own issuances and doesn't read the list (O5); the ledger reads the two
 * together, so the history needs it (O27).
 */
const RESULTS: Record<string, string> = {
  TX_STOCK_TRANSFER: "TX_STOCK_ISSUANCE", TX_STOCK_REISSUANCE: "TX_STOCK_ISSUANCE", TX_STOCK_CONVERSION: "TX_STOCK_ISSUANCE",
  TX_EQUITY_COMPENSATION_EXERCISE: "TX_STOCK_ISSUANCE", TX_EQUITY_COMPENSATION_RELEASE: "TX_STOCK_ISSUANCE",
  TX_EQUITY_COMPENSATION_TRANSFER: "TX_EQUITY_COMPENSATION_ISSUANCE", TX_WARRANT_EXERCISE: "TX_STOCK_ISSUANCE",
  TX_WARRANT_TRANSFER: "TX_WARRANT_ISSUANCE", TX_CONVERTIBLE_CONVERSION: "TX_STOCK_ISSUANCE", TX_CONVERTIBLE_TRANSFER: "TX_CONVERTIBLE_ISSUANCE",
};
/** A kind of issuance in a refusal's words. */
const KINDS: Record<string, string> = {
  TX_STOCK_ISSUANCE: "stock", TX_EQUITY_COMPENSATION_ISSUANCE: "option", TX_WARRANT_ISSUANCE: "warrant", TX_CONVERTIBLE_ISSUANCE: "SAFE or note",
};
const RETRACTIONS = ["TX_STOCK_RETRACTION", "TX_EQUITY_COMPENSATION_RETRACTION", "TX_WARRANT_RETRACTION", "TX_CONVERTIBLE_RETRACTION"];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Mar 3, 2024", as a refusal names a date. */
export function dateWords(date: string): string {
  const [y, m, d] = date.split("-") as [string, string, string];
  return `${MONTHS[Number(m) - 1]} ${Number(d)}, ${y}`;
}
/** The day after a date: a warrant expiring on a date is outstanding through it (O7). */
function dayAfter(date: string): string {
  return new Date((dayNumber(date, "date") + 1) * 86_400_000).toISOString().slice(0, 10);
}
/** A share count as the ledger holds one; more than it can hold exactly is refused, as readOcf refuses one (C1). */
const count = wholeNumber;
/** An amount in words: whole dollars as "$40,000", anything else to the cent. */
const dollars = (n: Decimal): string => `$${n.isInteger() ? grouped(n) : grouped(n).replace(/(\.\d)$/, "$10")}`;
/** A price per share in words, to the cent at least: "$1.00", "$0.96", "$1.0821118250" as written. */
const perShare = (written: string): string => {
  const [whole, places = ""] = written.split(".");
  return `$${whole}.${places.padEnd(2, "0")}`;
};

/** The only way this reading refuses (O27): a term the stable list has, the transaction, its date and the words. */
export function historyRefusal(term: HistoryTerm, transaction: string, date: string, message: string): HistoryRefusal {
  return new HistoryRefusal(term, transaction, date, message);
}

// ---------- rounds (O25) ----------

/** A round read from the package: a preferred class's first issuances, gathered by a Financing or by the class. */
interface Round {
  /** The event's id: its Financing's, or with none its series' (O24). */
  id: string;
  financing: Json | null;
  cls: OcfClass;
  date: string;
  /** Its series' issuances on its date that aren't a conversion's result: what was bought. */
  purchases: Json[];
  /** The SAFE and note conversions on its date into its series or a series of its own. */
  conversions: Json[];
  /** Classes first issued in it only by conversion (R5, L13). */
  own: OcfClass[];
  /** That date's last pool adjustment: the plan's new total (O26). */
  pool: Json | null;
  /** That date's conversion ratio adjustments of earlier series. */
  ratios: Json[];
  /** Ratio adjustments at a later closing within its 90 days, which readjust the round's conversion prices (L12). */
  readjust: Json[];
  /** Its later closings' issuances, by date (L12). */
  closings: Map<string, Json[]>;
}

interface WalkItem {
  /** Date, then 0 for a split and 1 for the rest, then file order (O2, O26). */
  key: [string, number, number];
  run: () => void;
}

const compareKeys = (a: WalkItem["key"], b: WalkItem["key"]): number => a[0].localeCompare(b[0]) || a[1] - b[1] || a[2] - b[2];

/** What the reading gives before it's checked: everything `readOcfLedger` returns but the export's answers. */
export interface HistoryReading {
  ledger: Json;
  toFill: ImportBlank[];
  notes: ImportNote[];
  sources: OcfLedgerSource[];
  /** Plan stock repurchased or cancelled back into a plan that returns it, which `readOcf` retires (O20, O28). */
  planStockReturned: Decimal;
  /**
   * The issue prices the checks use for series whose class gives none (O28): a round's read from its purchases, and the
   * value a blank one is set aside at (12g).
   */
  issuePrices: Map<string, string>;
}

/**
 * Reads a package `readOcf` has read into a ledger (O23–O26). Events come out in O26's order: by date, a date's splits
 * first, then file order, each event at its first transaction's place. Throws a HistoryRefusal for the first thing in
 * that order the ledger can't hold (O27); `events` holds what was read before it.
 */
export class HistoryReader {
  readonly events: Json[] = [];
  /** The transaction each event's place is, for naming a refusal `buildLedger` gives (O27's `ledger_refused`). */
  readonly eventPlace = new Map<string, Json>();

  private readonly pkg: Package;
  private readonly imported: CapTableImport;
  private readonly classes: Map<string, OcfClass>;
  private readonly classOrder: string[];
  private readonly holders = new Map<string, Json>();
  /** Every transaction `readOcf` applies, in O26's order. */
  private readonly txs: Json[];
  private readonly pos = new Map<string, number>();
  private readonly issuanceOf = new Map<string, Json>();
  /** A security a transaction names as its result or its balance, and that transaction. */
  private readonly parent = new Map<string, { tx: Json; role: "result" | "balance" }>();
  private readonly retraction = new Map<string, Json>();
  /** O24: a balance, a reissuance's results and a one-lot consolidation's result stay in their lot. */
  private readonly keptIn = new Map<string, string>();
  /** O24: a SAFE or note that changed hands whole is one, named by its last security's id. */
  private readonly lastId = new Map<string, string>();
  private readonly rounds: Round[] = [];
  /** The series issued by the rounds read so far. */
  private readonly issuedSeries = new Set<string>();
  private readonly roundOf = new Map<string, Round>();
  private readonly planObj: Json | null;
  private returnsToPool: boolean | null = null;
  private planTotal = ZERO;
  private readonly planStock = new Set<string>();
  private readonly warrantLeft = new Map<string, Decimal>();
  /** Each grant's and warrant's lot, at the exercise price it's at now (L7). */
  private readonly strikeOf = new Map<string, Decimal>();
  private readonly emitted = new Set<string>();
  private readonly sourcesOf = new Map<string, string[]>();
  private readonly ocfNotes = new Notes();
  private readonly objectNotes = new Notes();
  private readonly eventNotes = new Notes();
  private readonly blanks: ImportBlank[] = [];
  private readonly items: WalkItem[] = [];
  private planStockReturned = ZERO;
  readonly issuePrices = new Map<string, string>();
  private company: Json = {};
  private convertibleIntervals = new Map<string, [number, number]>();

  constructor(pkg: Package, imported: CapTableImport) {
    this.pkg = pkg;
    this.imported = imported;
    const classObjects = pkg.objects.filter((o) => o.object_type === "STOCK_CLASS");
    // readOcf has read these already; its notes are its own, so a scratch list takes these.
    this.classes = readStockClasses(classObjects, new Notes());
    this.classOrder = classObjects.map((o) => o.id as string);
    for (const s of pkg.objects.filter((o) => o.object_type === "STAKEHOLDER")) {
      const type = s.stakeholder_type;
      // L20: OCF's individual is a person, its institution an organization.
      const kind = type === "INDIVIDUAL" ? "person" : type === "INSTITUTION" ? "organization" : null;
      this.holders.set(s.id as string, { id: s.id, name: (s.name as Json).legal_name, kind });
    }
    const isSplit = (o: Json) => (o.object_type === "TX_STOCK_CLASS_SPLIT" ? 0 : 1);
    this.txs = pkg.objects
      .filter((o) => (o.object_type as string).startsWith("TX_") && !NOT_NEEDED.has(o.object_type as string))
      .sort((a, b) => (a.date as string).localeCompare(b.date as string) || isSplit(a) - isSplit(b) || pkg.index.get(a.id as string)! - pkg.index.get(b.id as string)!);
    this.txs.forEach((tx, i) => this.pos.set(tx.id as string, i));
    const plans = pkg.objects.filter((o) => o.object_type === "STOCK_PLAN");
    this.planObj = plans[0] ?? null;
    for (const tx of this.txs) if (ISSUANCES.includes(typeOf(tx)) && !this.issuanceOf.has(tx.security_id as string)) this.issuanceOf.set(tx.security_id as string, tx);
  }

  // ---------- small readers ----------

  private name(holder: unknown): string {
    return (this.holders.get(holder as string)?.name as string | undefined) ?? String(holder);
  }
  private keyOf(tx: Json, offset = 0): WalkItem["key"] {
    return [tx.date as string, tx.object_type === "TX_STOCK_CLASS_SPLIT" ? 0 : 1, this.pkg.index.get(tx.id as string)! + offset];
  }
  private lotOf(sec: string): string {
    return this.keptIn.get(sec) ?? sec;
  }
  private convertibleId(sec: string): string {
    return this.lastId.get(sec) ?? sec;
  }
  private quantity(o: Json): Decimal {
    return shares(o, "quantity", o.id as string);
  }
  private issuance(sec: unknown): Json {
    return this.issuanceOf.get(sec as string)!;
  }
  private classOfIssuance(iss: Json): OcfClass {
    return this.classes.get(iss.stock_class_id as string)!;
  }
  private refuse(term: HistoryTerm, tx: Json, message: string): never {
    throw historyRefusal(term, tx.id as string, tx.date as string, `${tx.id as string}, on ${dateWords(tx.date as string)}, ${message}`);
  }

  // ---------- reading ----------

  read(): HistoryReading {
    // O27 (12g): what the package itself leaves out or gets wrong, where the ledger needs it and it has no date to be read
    // at, comes first: the securities its transactions name, then its plan, then the company.
    for (const tx of this.txs) this.checkNamed(tx);
    this.scan();
    this.findRounds();
    this.readPlan();
    this.company = this.readCompany();
    this.plan();
    this.items.sort((a, b) => compareKeys(a.key, b.key));
    for (const item of this.items) item.run();
    return this.finish();
  }

  /**
   * O27 (12g): the securities a transaction gives as its results and its balance, each one its kind of issuance creates,
   * and none twice. OCF requires the list of results. An exercise's or a conversion's may be empty, which the ledger
   * refuses where it's read, in words; a transfer's may not, and `readOcf` has refused it already (O5).
   */
  private checkNamed(tx: Json): void {
    const id = tx.id as string;
    const type = typeOf(tx);
    if (ISSUANCES.includes(type)) {
      // readOcf holds each kind of security apart; the ledger's lots, SAFEs and notes are one list, named by these ids.
      const sec = tx.security_id as string;
      if (this.issuanceOf.get(sec) !== tx) throw malformed("duplicate_security", id, `${id} issues ${sec}, which another issuance already issued`);
      if (type === "TX_CONVERTIBLE_ISSUANCE" && this.classes.has(sec)) throw malformed("duplicate_id", id, `${id} issues ${sec}, which is a stock class's id`);
      return;
    }
    const check = (sec: string, kind: string) => {
      const iss = this.issuanceOf.get(sec);
      if (iss == null || typeOf(iss) !== kind) throw malformed("unknown_security", id, `${id} names ${idWords(sec, "a security")}, which no ${KINDS[kind]} issuance in the package creates`);
    };
    const kind = RESULTS[type];
    if (kind != null) {
      const results = ids(tx, "resulting_security_ids", id);
      for (const r of results) check(r, kind);
      const twice = results.find((r, i) => results.indexOf(r) !== i);
      if (twice != null) throw malformed("bad_value", id, `${id} names ${twice} twice among the securities it became`);
    }
    if (tx.balance_security_id != null) check(text(tx, "balance_security_id", id), type.replace(/^TX_(STOCK|EQUITY_COMPENSATION|WARRANT|CONVERTIBLE)_.*$/, "TX_$1_ISSUANCE"));
  }

  /** What every transaction names: issuances by security, results and balances, retractions, lots and convertibles' last ids. */
  private scan(): void {
    for (const tx of this.txs) {
      const type = typeOf(tx);
      if (RETRACTIONS.includes(type)) this.retraction.set(tx.security_id as string, tx);
      if (Array.isArray(tx.resulting_security_ids)) for (const r of tx.resulting_security_ids as string[]) this.parent.set(r, { tx, role: "result" });
      if (typeof tx.resulting_security_id === "string") this.parent.set(tx.resulting_security_id, { tx, role: "result" });
      if (typeof tx.balance_security_id === "string") this.parent.set(tx.balance_security_id, { tx, role: "balance" });
    }
    for (const tx of this.txs) {
      const type = typeOf(tx);
      // O24: what's left of a lot stays in it, whatever certificate number it's given.
      if (typeof tx.balance_security_id === "string") this.keptIn.set(tx.balance_security_id, this.lotOf(tx.security_id as string));
      if (type === "TX_STOCK_REISSUANCE") for (const r of tx.resulting_security_ids as string[]) this.keptIn.set(r, this.lotOf(tx.security_id as string));
      if (type === "TX_STOCK_CONSOLIDATION") {
        const lots = new Set((tx.security_ids as string[]).map((s) => this.lotOf(s)));
        if (lots.size === 1) this.keptIn.set(tx.resulting_security_id as string, [...lots][0]!);
      }
    }
    // O24: a SAFE or note that changed hands whole is named by its last security's id, as writeOcf names it (O18).
    const next = new Map<string, string>();
    for (const tx of this.txs) {
      if (typeOf(tx) !== "TX_CONVERTIBLE_TRANSFER" || tx.balance_security_id != null) continue;
      const results = tx.resulting_security_ids as string[];
      if (results.length === 1) next.set(tx.security_id as string, results[0]!);
    }
    for (const tx of this.txs) {
      if (typeOf(tx) !== "TX_CONVERTIBLE_ISSUANCE" || this.parent.has(tx.security_id as string)) continue;
      const chain = [tx.security_id as string];
      // A transfer back to a security already transferred goes round once: the last check finds what it leaves differs.
      while (next.has(chain.at(-1)!) && !chain.includes(next.get(chain.at(-1)!)!)) chain.push(next.get(chain.at(-1)!)!);
      for (const s of chain) this.lastId.set(s, chain.at(-1)!);
      // From its issuance to what ends its last security, for what's outstanding beside a note (O9).
      const last = chain.at(-1)!;
      const ends = this.txs.findIndex((t) => t.security_id === last && ["TX_CONVERTIBLE_CONVERSION", "TX_CONVERTIBLE_CANCELLATION", "TX_CONVERTIBLE_RETRACTION"].includes(typeOf(t)));
      this.convertibleIntervals.set(last, [this.pos.get(tx.id as string)!, ends < 0 ? Infinity : ends]);
    }
  }

  /** An issuance that's another transaction's result or balance is part of that transaction's event (O23), but a conversion's, which is its round's. */
  private isOtherResult(iss: Json): boolean {
    const p = this.parent.get(iss.security_id as string);
    return p != null && typeOf(p.tx) !== "TX_CONVERTIBLE_CONVERSION";
  }
  private conversionOf(iss: Json): Json | null {
    const p = this.parent.get(iss.security_id as string);
    return p != null && typeOf(p.tx) === "TX_CONVERTIBLE_CONVERSION" ? p.tx : null;
  }

  /**
   * O25: each preferred class's first issuance not retracted makes a round on its date, gathered by a Financing where
   * one names it. Two rounds on one date are read in file order, the first taking that date's pool and conversion price
   * adjustments (O26).
   */
  private findRounds(): void {
    const preferred = this.txs.filter(
      (tx) => typeOf(tx) === "TX_STOCK_ISSUANCE" && !this.classOfIssuance(tx).common && !this.retraction.has(tx.security_id as string) && !this.isOtherResult(tx),
    );
    const first = new Map<string, Json>();
    for (const iss of preferred) if (!first.has(iss.stock_class_id as string)) first.set(iss.stock_class_id as string, iss);
    const firstDate = (cls: string) => first.get(cls)?.date as string | undefined;

    // A Financing names its issuances; those of a class first issued in it are its round (O25).
    const claimed = new Map<string, Json>();
    for (const f of this.pkg.objects.filter((o) => o.object_type === "FINANCING")) {
      const named = (given(f.issuance_ids) ? ids(f, "issuance_ids", f.id as string) : []).map((id) => this.pkg.byId.get(id)).filter((o): o is Json => o != null && preferred.includes(o));
      if (named.length === 0) continue;
      const date = named.map((o) => o.date as string).sort()[0]!;
      // O25: a round is one class's purchases, so a Financing naming two classes' is refused, on it, dated by its first issuance.
      const buying = [...new Set(named.filter((o) => this.conversionOf(o) == null).map((o) => o.stock_class_id as string))];
      if (buying.length > 1) {
        const at = named.find((o) => o.date === date)!;
        this.items.push({
          key: this.keyOf(at, -0.5),
          run: () => {
            throw historyRefusal(
              "round_unclear", f.id as string, date,
              `${f.id as string}, a Financing whose first issuance is on ${dateWords(date)}, names purchases of two classes, ` +
                `${buying.map((c) => this.classes.get(c)!.name).join(" and ")}, and spillpoint's ledger reads a round as one class's purchases (O25).`,
            );
          },
        });
        continue;
      }
      for (const c of new Set(named.filter((o) => o.date === date).map((o) => o.stock_class_id as string))) if (firstDate(c) === date) claimed.set(c, f);
    }

    const dates = [...new Set([...first.values()].map((o) => o.date as string))].sort();
    for (const date of dates) {
      const firsts = [...first.values()].filter((o) => o.date === date);
      const buys = (cls: string) => preferred.some((o) => o.stock_class_id === cls && o.date === date && this.conversionOf(o) == null);
      const roundClasses = firsts.filter((o) => buys(o.stock_class_id as string));
      const onlyConverted = firsts.filter((o) => !buys(o.stock_class_id as string));
      const made: Round[] = roundClasses.map((o) => {
        const cls = this.classOfIssuance(o);
        const financing = claimed.get(cls.id) ?? null;
        return {
          id: (financing?.id as string | undefined) ?? cls.id, financing, cls, date, purchases: [], conversions: [], own: [], pool: null, ratios: [], readjust: [], closings: new Map(),
        };
      });
      for (const o of onlyConverted) {
        const cls = this.classOfIssuance(o);
        const f = claimed.get(cls.id);
        const into = f ? made.find((r) => r.financing === f) : made.length === 1 ? made[0] : undefined;
        if (into) into.own.push(cls);
        else if (made.length > 1) {
          this.items.push({
            key: this.keyOf(o, -0.5),
            run: () =>
              this.refuse(
                "round_unclear", o,
                `first issues ${cls.name} only by conversion, on a date with two rounds and no Financing naming it, ` +
                  "and spillpoint's ledger can't tell which round its series of its own is in (O25).",
              ),
          });
        }
        // With no round that day, its conversion is refused where it's read (conversion_outside_round).
      }
      this.rounds.push(...made);
    }

    for (const r of this.rounds) {
      const mine = [r.cls.id, ...r.own.map((c) => c.id)];
      for (const iss of preferred) {
        if (iss.stock_class_id === r.cls.id && iss.date === r.date && this.conversionOf(iss) == null) r.purchases.push(iss);
        // L12: a later issuance of the round's class, not another transaction's result, is a later closing.
        if (iss.stock_class_id === r.cls.id && (iss.date as string) > r.date && this.conversionOf(iss) == null) {
          r.closings.set(iss.date as string, [...(r.closings.get(iss.date as string) ?? []), iss]);
        }
      }
      for (const tx of this.txs) {
        if (typeOf(tx) !== "TX_CONVERTIBLE_CONVERSION" || tx.date !== r.date) continue;
        const results = (tx.resulting_security_ids as string[]).map((s) => this.issuanceOf.get(s));
        if (results.some((x) => x != null && mine.includes(x.stock_class_id as string))) r.conversions.push(tx);
      }
    }
    // O26: a date's pool and ratio adjustments are its first round's; the last pool adjustment is the round's own.
    for (const r of this.rounds) {
      if (this.rounds.find((x) => x.date === r.date) !== r) continue;
      const pools = this.txs.filter((tx) => typeOf(tx) === "TX_STOCK_PLAN_POOL_ADJUSTMENT" && tx.date === r.date);
      r.pool = pools.at(-1) ?? null;
      r.ratios = this.txs.filter((tx) => typeOf(tx) === "TX_STOCK_CLASS_CONVERSION_RATIO_ADJUSTMENT" && tx.date === r.date);
    }
    // L12: a ratio adjustment on a later closing's date, within 90 days of its round, readjusts the round's prices.
    for (const tx of this.txs) {
      if (typeOf(tx) !== "TX_STOCK_CLASS_CONVERSION_RATIO_ADJUSTMENT" || this.rounds.some((r) => r.ratios.includes(tx))) continue;
      const r = [...this.rounds].reverse().find((x) => x.closings.has(tx.date as string) && dayNumber(tx.date, "date") - dayNumber(x.date, "date") <= 90);
      if (r) r.readjust.push(tx);
    }
    for (const r of this.rounds) for (const tx of [...r.purchases, ...r.conversions, ...r.ratios, ...r.readjust, ...(r.pool ? [r.pool] : [])]) this.roundOf.set(tx.id as string, r);
    for (const r of this.rounds) for (const iss of [...r.closings.values()].flat()) this.roundOf.set(iss.id as string, r);
    // A conversion's result is its round's, like the conversion.
    for (const r of this.rounds) for (const c of r.conversions) for (const s of c.resulting_security_ids as string[]) this.roundOf.set(this.issuance(s).id as string, r);
  }

  /**
   * L4, O23: the plan's one answer to whether cancelled grants go back to its pool, from its cancellation behavior. Under
   * DEFINED_PER_PLAN_SECURITY it's what the returns to pool say, cancellation by cancellation: all returned, none, or
   * refused when some are and some aren't. With no behavior, or nothing cancelled to tell by, it's asked.
   */
  private readPlan(): void {
    const plans = this.pkg.objects.filter((o) => o.object_type === "STOCK_PLAN");
    const p = this.planObj;
    if (!p) return;
    // OCF requires a plan's name, and the ledger's plan has one (L4).
    for (const x of plans) text(x, "plan_name", x.id as string);
    const behavior = p.default_cancellation_behavior;
    if (behavior === "RETURN_TO_POOL") this.returnsToPool = true;
    else if (behavior === "RETIRE" || behavior === "HOLD_AS_CAPITAL_STOCK") this.returnsToPool = false;
    else if (behavior === "DEFINED_PER_PLAN_SECURITY") {
      const returned = new Map<string, Decimal>();
      for (const tx of this.txs.filter((t) => typeOf(t) === "TX_STOCK_PLAN_RETURN_TO_POOL")) {
        returned.set(tx.security_id as string, (returned.get(tx.security_id as string) ?? ZERO).plus(this.quantity(tx)));
      }
      // A return to pool names the grant whose cancelled shares it returns.
      const cancels = this.txs.filter((t) => typeOf(t) === "TX_EQUITY_COMPENSATION_CANCELLATION" && this.issuanceOf.get(t.security_id as string)?.stock_plan_id === p.id);
      const outcome = cancels.map((tx) => {
        const grant = tx.security_id as string;
        const q = this.quantity(tx);
        const back = D.min(returned.get(grant) ?? ZERO, q);
        returned.set(grant, (returned.get(grant) ?? ZERO).minus(back));
        return { tx, q, all: back.eq(q), none: back.isZero() };
      });
      const mixed = outcome.some((o) => !o.all && !o.none) || (outcome.some((o) => o.all) && outcome.some((o) => o.none));
      if (mixed) {
        const at = outcome.find((o) => !o.all)!;
        const other = outcome.find((o) => o.all);
        this.items.push({
          key: this.keyOf(at.tx, -0.5),
          run: () =>
            this.refuse(
              "plan_returns_mixed", at.tx,
              `cancels ${shown(at.q)} options under the ${p.plan_name as string} and ${at.none ? "none goes" : "only some go"} back to its pool, ` +
                `though the options ${(other?.tx.id as string | undefined) ?? "another cancellation"} cancelled did, and spillpoint's ledger holds one answer for whether a plan's cancelled shares go back (L4).`,
            ),
        });
      } else if (outcome.length > 0) {
        this.returnsToPool = outcome.every((o) => o.all);
        this.objectNotes.add("plan_answer_from_returns", p.id as string);
      }
    }
    if (plans.length > 1) {
      const second = plans[1]!;
      const date = this.adoptionDate(second);
      this.items.push({
        key: [date, 1, -4],
        run: () => {
          throw historyRefusal(
            "several_plans", second.id as string, date,
            `${second.id as string}, the ${second.plan_name as string}, adopted on ${dateWords(date)}, is a second stock plan beside the ${p.plan_name as string}, and spillpoint's ledger holds one plan (L4).`,
          );
        },
      });
    }
  }

  /** O23: a plan's adoption is dated by its board approval, else its stockholder approval, else the first transaction naming it. */
  private adoptionDate(p: Json): string {
    const field = approvalOf(p);
    if (field) return dateOf(p, field, p.id as string);
    return (this.txs.find((tx) => tx.stock_plan_id === p.id)?.date as string | undefined) ?? this.pkg.asOf;
  }

  /** Every transaction, the plan's adoption and each warrant's expiry, placed in O26's order. */
  private plan(): void {
    for (const tx of this.txs) this.items.push({ key: this.keyOf(tx), run: () => this.step(tx) });
    const p = this.planObj;
    if (p) {
      const date = this.adoptionDate(p);
      this.objectNotes.add("plan_adoption_dated", p.id as string, approvalOf(p));
      // O26: the adoption isn't a transaction; it comes first on its date, after the splits.
      this.items.push({
        key: [date, 1, -3],
        run: () => {
          this.planTotal = whole(p.initial_shares_reserved);
          this.emit(p.id as string, { id: p.id, date, type: "plan_increase", shares_reserved: count(this.planTotal, p.id as string) }, [p.id as string], p);
        },
      });
    }
    // O23: a warrant has no expiry in the ledger, so one before the package's date is a cancel the day after it.
    for (const tx of this.txs) {
      if (typeOf(tx) !== "TX_WARRANT_ISSUANCE" || this.keptIn.has(tx.security_id as string) || this.retraction.has(tx.security_id as string)) continue;
      const expires = tx.warrant_expiration_date as string | undefined;
      if (expires == null || expires >= this.pkg.asOf) continue;
      const lot = tx.security_id as string;
      const date = dayAfter(expires);
      this.items.push({
        key: [date, 1, -2],
        run: () => {
          const left = this.warrantLeft.get(lot) ?? ZERO;
          if (left.isZero()) return;
          this.warrantLeft.set(lot, ZERO);
          this.eventNotes.add("warrant_expiry_cancelled", lot);
          this.emit(`${lot}:expired`, { id: `${lot}:expired`, date, type: "cancel", lot, shares: count(left, lot), reason: "expired" }, [tx.id as string], tx);
        },
      });
    }
  }

  private emit(id: string, event: Json, from: string[], place: Json): void {
    this.events.push(event);
    this.eventPlace.set(id, place);
    this.sourcesOf.set(id, from);
  }

  /** O24: free text has no field in the ledger, so each piece on an object read is noted, but a reason the ledger keeps. */
  private textNotes(o: Json, notes: Notes, carried: string | null = null): void {
    for (const field of ["comments", "reason_text", "consideration_text"]) {
      const v = o[field];
      const given = Array.isArray(v) ? v.length > 0 : typeof v === "string" && v !== "";
      if (given && !(field === "reason_text" && carried != null)) notes.add("text_not_carried", o.id as string, field);
    }
  }

  /** The notes on one transaction, at its event's place or, for one left out, its own (O24). */
  private txNotes(tx: Json): void {
    const type = typeOf(tx);
    const sec = tx.security_id as string | undefined;
    if (ISSUANCES.includes(type) && sec != null && this.retraction.has(sec)) this.eventNotes.add("retracted_left_out", sec);
    if (ISSUANCES.includes(type) && sec != null && this.keptIn.has(sec)) this.eventNotes.add("kept_in_lot", sec);
    if (type === "TX_WARRANT_ISSUANCE" && sec != null && !this.keptIn.has(sec)) {
      const expires = tx.warrant_expiration_date as string | undefined;
      if (expires != null && expires >= this.pkg.asOf) this.eventNotes.add("warrant_expiry_not_kept", sec);
    }
    const carried =
      type === "TX_EQUITY_COMPENSATION_CANCELLATION" || type === "TX_WARRANT_CANCELLATION" ? GRANT_REASONS.get(tx.reason_text as string) ?? null
      : type === "TX_CONVERTIBLE_CANCELLATION" ? CONVERTIBLE_REASONS.get(tx.reason_text as string) ?? null
      : null;
    if (type === "TX_STOCK_CANCELLATION") this.eventNotes.add("stock_cancellation_as_repurchase", tx.id as string);
    this.textNotes(tx, this.eventNotes, carried);
  }

  // ---------- each transaction (O23) ----------

  private step(tx: Json): void {
    const id = tx.id as string;
    const type = typeOf(tx);
    const sec = tx.security_id as string | undefined;
    const round = this.roundOf.get(id);
    if (round) return this.roundStep(round, tx);
    const parent = sec == null ? undefined : this.parent.get(sec);
    // Another transaction's result or balance is read with that transaction's event.
    if (ISSUANCES.includes(type) && parent != null) return;
    if (ISSUANCES.includes(type) && sec != null && this.retraction.has(sec)) return this.txNotes(tx);
    if (RETRACTIONS.includes(type)) return this.retract(tx);

    switch (type) {
      case "TX_STOCK_ISSUANCE":
        return this.issueStock(tx);
      case "TX_STOCK_REPURCHASE":
      case "TX_STOCK_CANCELLATION":
        return this.repurchase(tx);
      case "TX_STOCK_TRANSFER":
        return this.transferStock(tx);
      case "TX_STOCK_CONVERSION": {
        const s = this.issuance(sec);
        const into = this.resultClassNames(tx);
        return this.refuse(
          "stock_conversion", tx,
          `converts ${possessive(this.name(s.stakeholder_id))} ${shown(shares(tx, "quantity_converted", id))} ${this.classOfIssuance(s).name}` +
            `${into === "" ? "" : ` into ${into}`}, and spillpoint's ledger doesn't hold stock converting outside a sale or a round (L19).`,
        );
      }
      case "TX_STOCK_REISSUANCE":
        return this.leftOut(tx);
      case "TX_STOCK_CONSOLIDATION":
        return this.consolidate(tx);
      case "TX_STOCK_CLASS_SPLIT":
        return this.split(tx);
      case "TX_STOCK_CLASS_CONVERSION_RATIO_ADJUSTMENT": {
        const cls = this.classes.get(tx.stock_class_id as string)!;
        return this.refuse(
          "conversion_price_outside_round", tx,
          `changes ${possessive(cls.name)} conversion price to ${perShare(money(tx.new_ratio_conversion_mechanism as Json, "conversion_price", id).written)} with no round that day, ` +
            "and spillpoint's ledger changes a conversion price only in a round (L13).",
        );
      }
      case "TX_STOCK_PLAN_POOL_ADJUSTMENT":
        return this.poolAdjustment(tx, id);
      case "TX_STOCK_PLAN_RETURN_TO_POOL":
        return this.leftOut(tx);
      case "TX_EQUITY_COMPENSATION_ISSUANCE":
        return this.grant(tx);
      case "TX_EQUITY_COMPENSATION_EXERCISE":
        return this.exerciseGrant(tx);
      case "TX_EQUITY_COMPENSATION_RELEASE":
        return this.refuse("rsu", tx, `releases ${possessive(this.name(this.issuance(sec).stakeholder_id))} restricted stock units, and spillpoint's ledger doesn't hold RSUs (L19).`);
      case "TX_EQUITY_COMPENSATION_CANCELLATION":
      case "TX_WARRANT_CANCELLATION":
        return this.cancel(tx);
      case "TX_EQUITY_COMPENSATION_TRANSFER": {
        const results = tx.resulting_security_ids as string[];
        return this.refuse(
          "option_transfer", tx,
          `transfers ${shown(this.quantity(tx))} of ${possessive(this.name(this.issuance(sec).stakeholder_id))} options to ${this.name(this.issuance(results[0]).stakeholder_id)}, ` +
            "and spillpoint's ledger doesn't hold a transfer of options (L9).",
        );
      }
      case "TX_EQUITY_COMPENSATION_REPRICING":
        this.txNotes(tx);
        this.strikeOf.set(this.lotOf(sec!), priceOf(tx, "new_exercise_price", id).amount);
        return this.emit(id, { id, date: tx.date, type: "reprice", lot: this.lotOf(sec!), strike: asWritten(priceOf(tx, "new_exercise_price", id).amount) }, [id], tx);
      case "TX_WARRANT_ISSUANCE":
        return this.issueWarrant(tx);
      case "TX_WARRANT_EXERCISE":
        return this.exerciseWarrant(tx);
      case "TX_WARRANT_TRANSFER":
        return this.transferWarrant(tx);
      case "TX_CONVERTIBLE_ISSUANCE":
        return this.issueConvertible(tx);
      case "TX_CONVERTIBLE_CONVERSION":
        return this.convertOutsideRound(tx);
      case "TX_CONVERTIBLE_CANCELLATION":
        return this.endConvertible(tx);
      case "TX_CONVERTIBLE_TRANSFER":
        return this.transferConvertible(tx);
      default:
        return this.leftOut(tx);
    }
  }

  /** A transaction in no event: retracted, read into the plan's answer, or kept in a lot (O22's `left_out`). */
  private leftOut(tx: Json): void {
    this.txNotes(tx);
    const type = typeOf(tx);
    // Their results are issuances left out too, at their own places: a reissuance's stay in the lot.
    if (type === "TX_STOCK_REISSUANCE" || type === "TX_STOCK_CONSOLIDATION") {
      const results = type === "TX_STOCK_REISSUANCE" ? (tx.resulting_security_ids as string[]) : [tx.resulting_security_id as string];
      for (const r of results) this.txNotes(this.issuance(r));
    }
  }

  /** O24: a retraction voids its security, as if never issued, so both are left out; refused if something named it in between. */
  private retract(tx: Json): void {
    const refusal = this.retractionRefusal(tx.security_id as string);
    if (refusal) throw refusal;
    this.txNotes(tx);
  }

  /** O24: the refusal of a security's retraction when something named it in between, or null. */
  private retractionRefusal(sec: string): HistoryRefusal | null {
    const tx = this.retraction.get(sec);
    if (!tx) return null;
    const issued = this.pos.get(this.issuance(sec).id as string)!;
    const between = this.txs.slice(issued + 1, this.pos.get(tx.id as string)!).find((t) => namesSecurity(t, sec));
    if (!between) return null;
    return historyRefusal(
      "named_before_retraction", tx.id as string, tx.date as string,
      `${tx.id as string}, on ${dateWords(tx.date as string)}, retracts ${sec}, which ${between.id as string} named on ${dateWords(between.date as string)}, ` +
        "and spillpoint's ledger leaves out a retracted security only when nothing named it before its retraction (O24).",
    );
  }

  /**
   * O27: an event `buildLedger` refuses because it names a security the history leaves out as retracted is that
   * retraction's refusal, not the ledger's: what the history can't hold is the retraction (`history-04-refused`).
   */
  refusalBehind(event: string): HistoryRefusal | null {
    for (const id of this.sourcesOf.get(event) ?? []) {
      const tx = this.pkg.byId.get(id);
      if (!tx) continue;
      for (const sec of this.retraction.keys()) if (namesSecurity(tx, sec)) return this.retractionRefusal(sec);
    }
    return null;
  }

  private resultClassNames(tx: Json): string {
    const names = (tx.resulting_security_ids as string[]).map((s) => {
      const c = this.classOfIssuance(this.issuance(s));
      return c.common ? "common" : c.name;
    });
    return [...new Set(names)].join(" and ");
  }

  /** O23: common stock issued is an `issue` of one line, its lot the security, `under_plan` when it names the plan. */
  private issueStock(tx: Json): void {
    const id = tx.id as string;
    const cls = this.classOfIssuance(tx);
    const commons = this.classOrder.map((c) => this.classes.get(c)!).filter((c) => c.common);
    if (cls.common && commons.length > 1 && cls !== this.firstCommon()) {
      this.refuse(
        "several_common_classes", tx,
        `issues ${cls.name}, a second common class beside ${this.firstCommon()!.name}, and spillpoint's ledger holds one common class (O23).`,
      );
    }
    // Its first purchases make a class a round's, and more of a round's class is a later closing (O25), so preferred that
    // comes here was first issued only by conversion: a series of its own in its round, which nothing sells (12g).
    if (!cls.common) {
      const round = this.rounds.find((r) => r.own.includes(cls));
      this.refuse(
        "round_unclear", tx,
        `issues ${this.name(tx.stakeholder_id)} ${shown(this.quantity(tx))} ${cls.name}, first issued only by conversion${round ? `, in the ${round.cls.name} round` : ""}, ` +
          "and spillpoint's ledger sells more of a round only in the series its purchases bought (L12).",
      );
    }
    const sec = tx.security_id as string;
    const underPlan = tx.stock_plan_id != null && tx.stock_plan_id === this.planObj?.id;
    if (underPlan) this.planStock.add(sec);
    this.txNotes(tx);
    this.emit(
      id,
      {
        id, date: tx.date, type: "issue", security: { id: cls.id, name: cls.name, kind: "common" },
        issues: [{ lot: sec, holder: tx.stakeholder_id, shares: count(this.quantity(tx), id), ...(underPlan ? { under_plan: true } : {}), price_paid: asWritten(priceOf(tx, "share_price", id).amount) }],
      },
      [id], tx,
    );
  }

  /** The common class first issued, the ledger's one (O23). */
  private firstCommon(): OcfClass | undefined {
    const iss = this.txs.find((tx) => typeOf(tx) === "TX_STOCK_ISSUANCE" && this.classOfIssuance(tx).common && !this.retraction.has(tx.security_id as string));
    return iss ? this.classOfIssuance(iss) : undefined;
  }

  /**
   * O23: a repurchase at its price; a stock cancellation, the ledger's one other way shares leave a stock lot, as a
   * repurchase with no price paid. Plan stock goes back to a plan that returns it (answer 6), where readOcf retires it.
   */
  private repurchase(tx: Json): void {
    const id = tx.id as string;
    const sec = tx.security_id as string;
    const lot = this.lotOf(sec);
    const q = this.quantity(tx);
    const cancel = typeOf(tx) === "TX_STOCK_CANCELLATION";
    this.txNotes(tx);
    if (this.planStock.has(lot) && this.returnsToPool === true) {
      this.eventNotes.add("plan_stock_returned", id);
      this.planStockReturned = this.planStockReturned.plus(q);
    }
    const from = [id];
    if (typeof tx.balance_security_id === "string") {
      const b = this.issuance(tx.balance_security_id);
      this.txNotes(b);
      from.push(b.id as string);
    }
    this.emit(id, { id, date: tx.date, type: "repurchase", lot, shares: count(q, id), ...(cancel ? {} : { price_paid: asWritten(priceOf(tx, "price", id).amount) }) }, from, tx);
  }

  /** O23: a stock transfer is a `transfer` for each result, its balance staying in the lot (O24). */
  private transferStock(tx: Json): void {
    const id = tx.id as string;
    const sec = tx.security_id as string;
    const lot = this.lotOf(sec);
    const source = this.issuance(sec);
    const results = (tx.resulting_security_ids as string[]).map((r) => this.issuance(r));
    const balance = typeof tx.balance_security_id === "string" ? this.issuance(tx.balance_security_id) : null;
    this.txNotes(tx);
    const price = money(source, "share_price", source.id as string).amount;
    results.forEach((r, k) => {
      // O18: the ledger's transfer carries no price; a result's own, where it isn't its source's, isn't kept.
      if (!money(r, "share_price", r.id as string).amount.eq(price)) this.eventNotes.add("transfer_price_not_kept", r.security_id as string);
      this.txNotes(r);
      if (k === 0 && balance) this.txNotes(balance);
      if (this.planStock.has(lot)) this.planStock.add(r.security_id as string);
      const eid = k === 0 ? id : `${id}:${k + 1}`;
      const from = k === 0 ? sortedIds([tx, r, ...(balance ? [balance] : [])], this.pos) : [id, r.id as string];
      this.emit(eid, { id: eid, date: tx.date, type: "transfer", lot, shares: count(this.quantity(r), r.id as string), to: r.stakeholder_id, new_lot: r.security_id }, from, tx);
    });
  }

  /** O23: a consolidation of one lot's securities changes nothing in the ledger; of several, it's refused (answer 8). */
  private consolidate(tx: Json): void {
    const sources = tx.security_ids as string[];
    const lots = [...new Set(sources.map((s) => this.lotOf(s)))];
    if (lots.length > 1) {
      const holders = [...new Set(sources.map((s) => this.name(this.issuance(this.lotOf(s)).stakeholder_id)))];
      const whose = holders.length === 1 ? `, ${lots.length === 2 ? "two" : String(lots.length)} of ${possessive(holders[0])} lots,` : "";
      this.refuse("consolidation", tx, `consolidates ${listWords(sources)}${whose} into one security, and spillpoint's ledger doesn't join lots (O23).`);
    }
    this.leftOut(tx);
  }

  /** L10: a split multiplies every lot of the class; one L10 refuses that readOcf reads is refused here. */
  private split(tx: Json): void {
    const id = tx.id as string;
    const cls = this.classes.get(tx.stock_class_id as string)!;
    const ratio = tx.split_ratio as Json;
    const n = new D(ratio.numerator as string);
    const d = new D(ratio.denominator as string);
    const q = n.div(d);
    // A ratio that doesn't come out to a decimal stays a fraction, as the ledger reads one.
    const written = q.times(d).eq(n) ? asWritten(q) : `${asWritten(n)}/${asWritten(d)}`;
    // O26 (New, 12c1b): a split multiplies only what's outstanding from earlier dates, so one dated on or before its
    // class's first issuance multiplies nothing. It's left out, with a note, as writeOcf dates one when an undated issue
    // and an undated split fall on the same day (O19).
    const first = this.txs.find((t) => typeOf(t) === "TX_STOCK_ISSUANCE" && t.stock_class_id === cls.id && !this.retraction.has(t.security_id as string));
    if (first == null || (first.date as string) >= (tx.date as string)) {
      this.eventNotes.add("split_before_issued", id);
      return this.txNotes(tx);
    }
    // L10: a split with a SAFE or note outstanding would change what it converts into, which nothing records.
    const at = this.pos.get(id)!;
    const open = [...this.convertibleIntervals.entries()].find(([, [a, b]]) => a < at && at < b);
    if (open) {
      const s = this.txs[open[1][0]]!;
      this.refuse(
        "split", tx,
        `splits ${cls.name} while ${possessive(this.name(s.stakeholder_id))} ${s.convertible_type === "NOTE" ? "note" : "SAFE"} is outstanding, ` +
          "and spillpoint's ledger doesn't split a class with a SAFE or note outstanding (L10).",
      );
    }
    if (this.planTotal.gt(0)) {
      this.refuse(
        "split", tx,
        `splits ${cls.name} while ${shown(this.planTotal)} shares are reserved under the ${this.planObj!.plan_name as string}, ` +
          "and spillpoint's ledger doesn't split a class with shares reserved under the plan (L10).",
      );
    }
    this.txNotes(tx);
    this.emit(id, { id, date: tx.date, type: "split", security: cls.id, ratio: written }, [id], tx);
  }

  /** L4, O23: a pool adjustment gives the plan's new total; one below it is refused. */
  private poolAdjustment(tx: Json, eventId: string): void {
    const total = whole(tx.shares_reserved);
    if (total.lt(this.planTotal)) {
      this.refuse(
        "plan_total_down", tx,
        `sets the ${possessive(this.planObj?.plan_name as string)} shares reserved to ${shown(total)}, below its ${shown(this.planTotal)}, and spillpoint's ledger doesn't hold a plan's total going down (L4).`,
      );
    }
    this.planTotal = total;
    if (eventId !== tx.id) return;
    this.txNotes(tx);
    this.emit(eventId, { id: eventId, date: tx.date, type: "plan_increase", shares_reserved: count(total, tx.id as string) }, [eventId], tx);
  }

  /** O23: a grant of options, one each, its kind from its compensation type or OCF 1.0 and 1.1's option grant type. */
  private grant(tx: Json): void {
    const id = tx.id as string;
    const comp = (tx.compensation_type ?? tx.plan_security_type) as string;
    if (comp === "RSU") this.refuse("rsu", tx, `grants ${this.name(tx.stakeholder_id)} restricted stock units, and spillpoint's ledger doesn't hold RSUs (L19).`);
    if (tx.stock_plan_id == null && this.planObj) {
      this.refuse(
        "grant_outside_plan", tx,
        `grants ${this.name(tx.stakeholder_id)} options under no plan, where the package has the ${this.planObj.plan_name as string}, and spillpoint's ledger has every grant draw on its one plan (L4).`,
      );
    }
    this.strikeOf.set(tx.security_id as string, priceOf(tx, "exercise_price", id).amount);
    const grantType = tx.option_grant_type;
    const kind = comp === "OPTION_ISO" ? "iso" : comp === "OPTION_NSO" ? "nso" : comp === "OPTION" && grantType === "ISO" ? "iso" : comp === "OPTION" && grantType === "NSO" ? "nso" : null;
    this.txNotes(tx);
    this.emit(
      id,
      {
        id, date: tx.date, type: "grant_options",
        grants: [{
          lot: tx.security_id, holder: tx.stakeholder_id, shares: count(this.quantity(tx), id), strike: asWritten(priceOf(tx, "exercise_price", id).amount),
          ...(tx.expiration_date == null ? {} : { expires: tx.expiration_date }), ...(kind ? { kind } : {}),
        }],
      },
      [id], tx,
    );
  }

  /** L5, O23: an exercise turns exactly the options exercised into common, its result the new lot at its share price. */
  private exerciseGrant(tx: Json): void {
    const id = tx.id as string;
    const sec = tx.security_id as string;
    const lot = this.lotOf(sec);
    const q = this.quantity(tx);
    const results = (tx.resulting_security_ids as string[]).map((r) => this.issuance(r));
    const total = results.reduce((t, r) => t.plus(this.quantity(r)), ZERO);
    if (results.length === 0) {
      this.refuse(
        "results_dont_add_up", tx,
        `exercises ${shown(q)} of ${possessive(this.name(this.issuance(sec).stakeholder_id))} options, but names no stock they became, and spillpoint's ledger turns exactly the options exercised into stock (L5).`,
      );
    }
    if (!total.eq(q) || results.some((r) => !this.classOfIssuance(r).common)) {
      const r = results[0];
      this.refuse(
        "results_dont_add_up", tx,
        `exercises ${shown(q)} of ${possessive(this.name(this.issuance(sec).stakeholder_id))} options, but its result${results.length === 1 ? "" : "s"}, ` +
          `${results.map((x) => x.security_id as string).join(" and ")}, ${results.length === 1 ? "is" : "are"} ${shown(total)} ${r && !this.classOfIssuance(r).common ? this.classOfIssuance(r).name : "common"}, ` +
          "and spillpoint's ledger turns exactly the options exercised into stock (L5).",
      );
    }
    this.txNotes(tx);
    const balance = typeof tx.balance_security_id === "string" ? this.issuance(tx.balance_security_id) : null;
    results.forEach((r, k) => {
      this.txNotes(r);
      if (k === 0 && balance) this.txNotes(balance);
      this.planStock.add(r.security_id as string);
      const eid = k === 0 ? id : `${id}:${k + 1}`;
      const from = k === 0 ? sortedIds([tx, r, ...(balance ? [balance] : [])], this.pos) : [id, r.id as string];
      this.emit(
        eid,
        { id: eid, date: tx.date, type: "exercise", lot, shares: count(this.quantity(r), r.id as string), new_lot: r.security_id, price_paid: asWritten(priceOf(r, "share_price", r.id as string).amount) },
        from, tx,
      );
    });
    this.repriceBalance(tx, balance, lot);
  }

  /**
   * O24 (New, 12c1b): what's left of a lot stays in it, so a balance issued at another exercise price than its lot's
   * reprices the lot, right after the transaction that leaves it, as `readOcf` holds the balance at its own price from
   * that date. A grant's is a `reprice` (L7); a warrant's is one `buildLedger` refuses, in its words (`ledger_refused`).
   */
  private repriceBalance(tx: Json, balance: Json | null, lot: string): void {
    if (balance == null || balance.exercise_price == null) return;
    const price = priceOf(balance, "exercise_price", balance.id as string).amount;
    const now = this.strikeOf.get(lot);
    if (now == null || price.eq(now)) return;
    this.strikeOf.set(lot, price);
    this.eventNotes.add("balance_repriced", balance.security_id as string);
    const id = `${tx.id as string}:reprice`;
    this.emit(id, { id, date: tx.date, type: "reprice", lot, strike: asWritten(price) }, [tx.id as string, balance.id as string], tx);
  }

  /** L6, O23: a cancellation of a grant or a warrant, its reason when its words are writeOcf's, its balance staying in the lot. */
  private cancel(tx: Json): void {
    const id = tx.id as string;
    const lot = this.lotOf(tx.security_id as string);
    const q = this.quantity(tx);
    const reason = GRANT_REASONS.get(tx.reason_text as string);
    if (typeOf(tx) === "TX_WARRANT_CANCELLATION") this.warrantLeft.set(lot, (this.warrantLeft.get(lot) ?? ZERO).minus(q));
    this.txNotes(tx);
    const from = [id];
    const balance = typeof tx.balance_security_id === "string" ? this.issuance(tx.balance_security_id) : null;
    if (balance) {
      this.txNotes(balance);
      from.push(balance.id as string);
    }
    this.emit(id, { id, date: tx.date, type: "cancel", lot, shares: count(q, id), ...(reason ? { reason } : {}) }, from, tx);
    this.repriceBalance(tx, balance, lot);
  }

  /** C15, O7: a warrant for a fixed number of shares of its class, its underlying "common" or its series. */
  private issueWarrant(tx: Json): void {
    const id = tx.id as string;
    const lot = tx.security_id as string;
    // O7, O23: a warrant readOcf can't read is refused only if it's outstanding on the package's date; the history
    // holds it on every date it was, so it's refused wherever it's issued.
    if (mechanismOf(tx).unreadable != null) {
      const last = [...this.txs].reverse().find((t) => t !== tx && t.security_id != null && this.lotOf(t.security_id as string) === lot);
      this.refuse(
        "outstanding_terms", tx,
        `issues ${this.name(tx.stakeholder_id)} a warrant that isn't for a fixed number of shares of one class, with one exercise trigger, ` +
          `outstanding ${last ? `until ${dateWords(last.date as string)}` : "on the package's date"}, and spillpoint models a warrant only as one (O7).`,
      );
    }
    const right = ((tx.exercise_triggers as Json[])[0]!.conversion_right as Json);
    const cls = this.classes.get(right.converts_to_stock_class_id as string)!;
    // OCF lets a warrant be for a class before any of it is issued. The ledger's isn't: its table has no such series yet.
    if (!cls.common && !this.issuedSeries.has(cls.id)) {
      this.refuse(
        "ledger_refused", tx,
        `issues ${this.name(tx.stakeholder_id)} a warrant for ${cls.name}, none of which had been issued yet, and spillpoint's ledger holds a warrant only for common or a series already issued (O23).`,
      );
    }
    const q = warrantQuantity(tx);
    this.warrantLeft.set(lot, q);
    this.strikeOf.set(lot, priceOf(tx, "exercise_price", id).amount);
    this.txNotes(tx);
    this.emit(
      id,
      {
        id, date: tx.date, type: "issue_warrants",
        warrants: [{ lot, holder: tx.stakeholder_id, shares: count(q, id), strike: asWritten(priceOf(tx, "exercise_price", id).amount), underlying: cls.common ? "common" : cls.id }],
      },
      [id], tx,
    );
  }

  /**
   * O7, O23: OCF 1.2.0's warrant exercise has no quantity and no balance, so it closes the warrant: its results' shares
   * are exercised, and what wasn't is cancelled right after it.
   */
  private exerciseWarrant(tx: Json): void {
    const id = tx.id as string;
    const sec = tx.security_id as string;
    const lot = this.lotOf(sec);
    const warrant = this.issuance(lot);
    const right = ((warrant.exercise_triggers as Json[])[0]!.conversion_right as Json);
    const underlying = this.classes.get(right.converts_to_stock_class_id as string)!;
    const results = (tx.resulting_security_ids as string[]).map((r) => this.issuance(r));
    const its = `${possessive(this.name(warrant.stakeholder_id))} warrant for ${underlying.common ? "common" : underlying.name}`;
    // With nothing it became, an exercise can't be told from a cancellation, so it isn't read as one (12g).
    if (results.length === 0) {
      this.refuse("results_dont_add_up", tx, `exercises ${its}, but names no stock it became, and spillpoint's ledger turns a warrant into its own class's shares (L5).`);
    }
    const left = this.warrantLeft.get(lot) ?? ZERO;
    const total = results.reduce((t, r) => t.plus(this.quantity(r)), ZERO);
    const other = results.find((r) => r.stock_class_id !== underlying.id);
    if (other || total.gt(left)) {
      this.refuse(
        "results_dont_add_up", tx,
        `exercises ${its}, but its result, ${(other ?? results[0])?.security_id as string}, ` +
          `${other ? `is ${this.classOfIssuance(other).name}` : `is ${shown(total)} shares, more than the warrant's ${shown(left)}`}, and spillpoint's ledger turns a warrant into its own class's shares (L5).`,
      );
    }
    this.txNotes(tx);
    const balance = typeof tx.balance_security_id === "string" ? this.issuance(tx.balance_security_id) : null;
    results.forEach((r, k) => {
      this.txNotes(r);
      if (k === 0 && balance) this.txNotes(balance);
      const eid = k === 0 ? id : `${id}:${k + 1}`;
      const from = k === 0 ? sortedIds([tx, r, ...(balance ? [balance] : [])], this.pos) : [id, r.id as string];
      this.emit(
        eid,
        { id: eid, date: tx.date, type: "exercise", lot, shares: count(this.quantity(r), r.id as string), new_lot: r.security_id, price_paid: asWritten(priceOf(r, "share_price", r.id as string).amount) },
        from, tx,
      );
    });
    const rest = left.minus(total);
    this.warrantLeft.set(lot, ZERO);
    // An older package's balance keeps the rest in the lot; without one, the rest is cancelled.
    if (balance) {
      this.warrantLeft.set(lot, rest);
      return this.repriceBalance(tx, balance, lot);
    }
    if (rest.gt(0)) {
      this.eventNotes.add("warrant_rest_cancelled", id);
      this.emit(`${id}:rest`, { id: `${id}:rest`, date: tx.date, type: "cancel", lot, shares: count(rest, id) }, [id], tx);
    }
  }

  /**
   * L9: a warrant moves all or part, a `transfer` for each result, its balance staying in the lot. Its terms move with
   * it, its price among them, so a result at another exercise price is refused (O23, 12g).
   */
  private transferWarrant(tx: Json): void {
    const id = tx.id as string;
    const lot = this.lotOf(tx.security_id as string);
    const results = (tx.resulting_security_ids as string[]).map((r) => this.issuance(r));
    const balance = typeof tx.balance_security_id === "string" ? this.issuance(tx.balance_security_id) : null;
    const price = this.strikeOf.get(lot);
    const other = results.find((r) => price != null && !priceOf(r, "exercise_price", r.id as string).amount.eq(price));
    if (other) {
      this.refuse(
        "ledger_refused", tx,
        `transfers ${tx.security_id as string} to ${other.security_id as string} at another exercise price, and spillpoint's ledger keeps a warrant's price when it moves (L9).`,
      );
    }
    this.txNotes(tx);
    results.forEach((r, k) => {
      this.txNotes(r);
      if (k === 0 && balance) this.txNotes(balance);
      const q = warrantQuantity(r);
      this.warrantLeft.set(lot, (this.warrantLeft.get(lot) ?? ZERO).minus(q));
      this.warrantLeft.set(r.security_id as string, q);
      const eid = k === 0 ? id : `${id}:${k + 1}`;
      const from = k === 0 ? sortedIds([tx, r, ...(balance ? [balance] : [])], this.pos) : [id, r.id as string];
      this.strikeOf.set(r.security_id as string, priceOf(r, "exercise_price", r.id as string).amount);
      this.emit(eid, { id: eid, date: tx.date, type: "transfer", lot, shares: count(q, r.id as string), to: r.stakeholder_id, new_lot: r.security_id }, from, tx);
    });
    this.repriceBalance(tx, balance, lot);
  }

  /**
   * L11, O8, O9: a SAFE or note, read as readOcf reads one outstanding, on every date it was outstanding: one readOcf
   * would refuse outstanding is refused, since every earlier date is a table that can be paid out or modeled from.
   */
  private issueConvertible(tx: Json): void {
    const id = tx.id as string;
    const sec = tx.security_id as string;
    const named = this.convertibleId(sec);
    const amount = money(tx, "investment_amount", id).amount;
    const [from, to] = this.convertibleIntervals.get(named) ?? [0, Infinity];
    const besides = [...this.convertibleIntervals.entries()].filter(([other, [a, b]]) => other !== named && a < to && from < b).length;
    const until = to === Infinity ? null : (this.txs[to]!.date as string);
    const outstanding = `outstanding ${until ? `until ${dateWords(until)}` : "on the package's date"}`;
    const kind = tx.convertible_type === "NOTE" ? "note" : tx.convertible_type === "SAFE" ? "SAFE" : "convertible";
    const mechanism = (((tx.conversion_triggers as Json[])[0]?.conversion_right as Json | undefined)?.conversion_mechanism ?? {}) as Json;
    let read: ReturnType<typeof convertibleTerms>;
    try {
      read = convertibleTerms(tx, named, tx.stakeholder_id as string, amount, this.ocfNotes, besides);
    } catch (e) {
      // What the package leaves out or gets wrong is its own refusal; terms spillpoint doesn't model are the history's.
      if (!(e instanceof ImportRefusal) || e.kind === "malformed") throw e;
      const [what, models] = outstandingWords(e, mechanism);
      this.refuse("outstanding_terms", tx, `issues ${this.name(tx.stakeholder_id)} a ${kind} ${what}, ${outstanding}, and spillpoint models ${models}.`);
    }
    checkConvertibleNumbers(read.terms, id);
    // O8: convertibles outstanding together rank together, so one ranked apart from another beside it is refused, as
    // readOcf refuses one on the package's date.
    const rank = tx.seniority == null ? null : new D(String(tx.seniority));
    if (rank) {
      const apart = this.txs.find((o) => {
        if (typeOf(o) !== "TX_CONVERTIBLE_ISSUANCE" || this.parent.has(o.security_id as string) || o.seniority == null) return false;
        const other = this.convertibleIntervals.get(this.convertibleId(o.security_id as string));
        return other != null && other[0] < from && from < other[1] && !new D(String(o.seniority)).eq(rank);
      });
      if (apart) {
        this.refuse(
          "outstanding_terms", tx,
          `issues ${this.name(tx.stakeholder_id)} a ${kind} ranking at seniority ${asWritten(rank)} among the convertibles, where ${possessive(this.name(apart.stakeholder_id))} ` +
            `${apart.convertible_type === "NOTE" ? "note" : "SAFE"}, outstanding beside it, ranks at ${asWritten(new D(String(apart.seniority)))}, and spillpoint ranks outstanding convertibles together (O8).`,
        );
      }
    }
    if (named !== sec) this.eventNotes.add("convertible_named_by_last_id", named);
    this.txNotes(tx);
    const terms = read.kind === "SAFE" && mechanism.conversion_mfn === true ? { ...read.terms, mfn: true } : read.terms;
    if (read.kind === "SAFE") {
      if ((terms as Json).cap_type === null) this.blanks.push({ safe: named, field: "cap_type" });
      this.emit(id, { id, date: tx.date, type: "safes", safes: [terms] }, [id], tx);
    } else {
      for (const field of ["conversion_base", "repayment_multiple"]) if ((terms as Json)[field] === null) this.blanks.push({ note: named, field });
      this.emit(id, { id, date: tx.date, type: "notes", notes: [terms] }, [id], tx);
    }
  }

  /** L13: a SAFE or note converts only in the round that first issues its series. */
  private convertOutsideRound(tx: Json): void {
    const s = this.issuance(tx.security_id);
    const what = s.convertible_type === "NOTE" ? "note" : "SAFE";
    const results = tx.resulting_security_ids as string[];
    if (results.length !== 1 || tx.balance_security_id != null) return this.conversionInPart(tx);
    this.refuse(
      "conversion_outside_round", tx,
      `converts ${possessive(this.name(this.holderOfConvertible(tx.security_id as string)))} ${what} into ${this.resultClassNames(tx)} with no round that day, ` +
        "and spillpoint's ledger converts a SAFE or note only in the round that first issues its series (L13).",
    );
  }

  private conversionInPart(tx: Json): never {
    const s = this.issuance(tx.security_id);
    const results = tx.resulting_security_ids as string[];
    const what = s.convertible_type === "NOTE" ? "note" : "SAFE";
    const balance = tx.balance_security_id != null ? `, leaving a balance, ${tx.balance_security_id as string}` : "";
    const into =
      results.length === 0 ? `${balance}, but names no security it became`
      : balance !== "" ? ` into ${listWords(results)}${balance}`
      : ` into ${results.length === 2 ? "two" : String(results.length)} securities, ${listWords(results)}`;
    return this.refuse(
      "conversion_in_part", tx,
      `converts ${possessive(this.name(this.holderOfConvertible(tx.security_id as string)))} ${what}${into}, and spillpoint's ledger converts a SAFE or note whole into one lot (L13).`,
    );
  }

  private holderOfConvertible(sec: string): unknown {
    return this.issuance(sec).stakeholder_id;
  }

  /** L11: a SAFE or note ends whole, repaid or cancelled. */
  private endConvertible(tx: Json): void {
    const id = tx.id as string;
    const sec = tx.security_id as string;
    const s = this.issuance(sec);
    const what = s.convertible_type === "NOTE" ? "note" : "SAFE";
    const amount = money(tx, "amount", id).amount;
    const whole = money(s, "investment_amount", s.id as string).amount;
    if (tx.balance_security_id != null || !amount.eq(whole)) {
      this.refuse(
        "convertible_in_part", tx,
        `cancels ${dollars(amount)} of ${possessive(this.name(s.stakeholder_id))} ${dollars(whole)} ${what}, and spillpoint's ledger ends a SAFE or note whole (L11).`,
      );
    }
    this.txNotes(tx);
    const reason = CONVERTIBLE_REASONS.get(tx.reason_text as string) ?? "cancelled";
    this.emit(id, { id, date: tx.date, type: "end_convertible", [what === "SAFE" ? "safe" : "note"]: this.convertibleId(sec), reason }, [id], tx);
  }

  /** L9: a SAFE or note moves whole, terms unchanged, still named by its last id (O24). */
  private transferConvertible(tx: Json): void {
    const id = tx.id as string;
    const sec = tx.security_id as string;
    const s = this.issuance(sec);
    const what = s.convertible_type === "NOTE" ? "note" : "SAFE";
    const amount = money(tx, "amount", id).amount;
    const whole = money(s, "investment_amount", s.id as string).amount;
    const results = (tx.resulting_security_ids as string[]).map((r) => this.issuance(r));
    if (tx.balance_security_id != null || results.length !== 1 || !amount.eq(whole)) {
      this.refuse(
        "convertible_in_part", tx,
        `transfers ${dollars(amount)} of ${possessive(this.name(s.stakeholder_id))} ${dollars(whole)} ${what} to ${this.name(results[0]?.stakeholder_id)}, ` +
          "and spillpoint's ledger moves a SAFE or note whole (L9).",
      );
    }
    this.txNotes(tx);
    for (const r of results) this.txNotes(r);
    this.emit(id, { id, date: tx.date, type: "transfer", [what === "SAFE" ? "safe" : "note"]: this.convertibleId(sec), to: results[0]!.stakeholder_id }, sortedIds([tx, ...results], this.pos), tx);
  }

  // ---------- a round (O25) ----------

  /** A round's transaction: the round's event at the first of them, a later closing's at its first issuance. */
  private roundStep(r: Round, tx: Json): void {
    const closingDate = [...r.closings.keys()].find((d) => r.closings.get(d)!.includes(tx));
    if (closingDate != null) {
      const key = `${r.id}@${closingDate}`;
      if (this.emitted.has(key)) return;
      this.emitted.add(key);
      return this.laterClosing(r, r.closings.get(closingDate)!);
    }
    if (typeOf(tx) === "TX_STOCK_PLAN_POOL_ADJUSTMENT") this.poolAdjustment(tx, r.id);
    if (this.emitted.has(r.id)) return;
    this.emitted.add(r.id);
    this.recordedRound(r);
  }

  private amountOf(iss: Json): { amount: string; workedOut: boolean } {
    const id = iss.id as string;
    // O25: a purchase's amount is OCF's cost basis, the total paid, when it's above $0. OCF lets it be left out, so an
    // empty one is one left out (12g), and the amount is worked out and marked until the founder gives it (P20).
    const basis = given(iss.cost_basis) ? money(iss, "cost_basis", id).amount : null;
    if (basis != null && basis.gt(0)) return { amount: asWritten(basis), workedOut: false };
    const paid = this.quantity(iss).times(priceOf(iss, "share_price", id).amount);
    if (paid.isZero()) {
      // L13: a purchase in a round has the amount paid for it, and shares issued at $0 with no cost basis give none.
      throw malformed("missing_field", id, `${id} issues ${shown(this.quantity(iss))} ${this.classOfIssuance(iss).name} at $0 a share and gives no cost_basis, so nothing says what was paid for them`);
    }
    return { amount: asWritten(paid), workedOut: true };
  }

  /** L13, O25: the round as recorded from its papers, at its class's stated price. */
  private recordedRound(r: Round): void {
    const cls = r.cls;
    const first = r.purchases[0]!;
    for (const c of [cls, ...r.own]) {
      checkSeriesNumbers(c);
      this.issuedSeries.add(c.id);
    }
    // O25: the class's price as written, or with none its purchases' share price where they agree.
    let price: string;
    if (cls.issuePrice) price = cls.issuePrice.written;
    else {
      const p0 = priceOf(first, "share_price", first.id as string);
      const differs = r.purchases.find((p) => !priceOf(p, "share_price", p.id as string).amount.eq(p0.amount));
      if (differs) {
        this.refuse(
          "no_round_price", differs,
          `issues ${cls.name} at ${perShare(money(differs, "share_price", differs.id as string).written)}, where ${first.id as string} issues it at ${perShare(p0.written)}, ` +
            "and its class gives no price, so spillpoint's ledger has no price to record its round at (L13).",
        );
      }
      if (!p0.amount.gt(0)) {
        this.refuse("no_round_price", first, `issues ${cls.name} at $0, and its class gives no price, so spillpoint's ledger has no price to record its round at (L13).`);
      }
      price = p0.written;
      this.issuePrices.set(cls.id, price);
    }
    // L13: a recorded round issues its series at its price, its conversion price changing only in a later round.
    if (cls.conversion && !cls.conversion.price.eq(new D(price))) {
      this.refuse(
        "conversion_price_not_issue_price", first,
        `first issues ${cls.name} at ${perShare(price)}, but its class converts at ${perShare(asWritten(cls.conversion.price))}, ` +
          "and spillpoint's ledger issues a series at its price, its conversion price changing only in a later round (L13).",
      );
    }
    // L13, O25: a series of its own has its round's rights but its price; one with other rights is refused on the
    // conversion that first issues it, naming the right that differs (Jordan, 12c1a review, answer 1).
    for (const own of r.own) {
      const differs = rightsDiffer(own, cls);
      if (!differs) continue;
      const c = r.conversions.find((x) => (x.resulting_security_ids as string[]).some((s) => this.issuance(s).stock_class_id === own.id))!;
      const s = this.issuance(c.security_id);
      this.refuse(
        "round_unclear", c,
        `converts ${possessive(this.name(s.stakeholder_id))} ${s.convertible_type === "NOTE" ? "note" : "SAFE"} into ${own.name}, a series of its own in the ${cls.name} round, ` +
          `${differs}, and spillpoint's ledger gives a series of its own its round's rights but its price (L13).`,
      );
    }

    // O22 (12g): OCF lets a class leave its price out, and a series of its own has no purchases to read it from, so it's
    // asked. The checks set it aside at the price the class converts at, which is the one the ledger can hold (L13).
    for (const own of r.own) if (!own.issuePrice) this.issuePrices.set(own.id, own.conversion ? asWritten(own.conversion.price) : price);

    // Its notes: the round's own, then each transaction's (O22, O24).
    if (r.financing) {
      this.eventNotes.add("financing_name_not_kept", r.id);
      if (r.financing.date !== r.date) this.eventNotes.add("financing_date_differs", r.id);
    }
    if (!cls.issuePrice) this.eventNotes.add("round_price_from_purchases", r.id);
    const purchases = r.purchases.map((p) => ({ p, ...this.amountOf(p) }));
    if (purchases.some((p) => p.workedOut)) this.eventNotes.add("purchase_amounts_worked_out", r.id);
    this.eventNotes.add("no_term_sheet_field", r.id);

    const ownSeen = new Set<string>();
    const conversions = r.conversions.map((c) => {
      const results = c.resulting_security_ids as string[];
      if (results.length !== 1 || c.balance_security_id != null) this.conversionInPart(c);
      const res = this.issuance(results[0]);
      const into = this.classOfIssuance(res);
      const s = this.issuance(c.security_id);
      // A conversion's SAFE or note must be in the ledger by the round's place (O26).
      const series = into === cls ? cls.id
        : ownSeen.has(into.id) ? into.id
        : (ownSeen.add(into.id), { id: into.id, name: into.name, original_issue_price: into.issuePrice?.written ?? null, ...authorizedOf(this, into.id) });
      return { [s.convertible_type === "NOTE" ? "note" : "safe"]: this.convertibleId(c.security_id as string), lot: res.security_id, shares: count(this.quantity(res), res.id as string), series };
    });

    const prices: Record<string, string> = {};
    const mine = [cls.id, ...r.own.map((c) => c.id)];
    for (const a of [...r.ratios, ...r.readjust]) {
      const written = money(a.new_ratio_conversion_mechanism as Json, "conversion_price", a.id as string).written;
      // A series first issued in this round converts at its price (L13); an adjustment of it to another is refused.
      if (mine.includes(a.stock_class_id as string)) {
        const own = this.classes.get(a.stock_class_id as string)!;
        const at = own === cls ? price : (own.issuePrice?.written ?? this.issuePrices.get(own.id)!);
        if (!new D(written).eq(new D(at))) {
          this.refuse(
            "conversion_price_not_issue_price", a,
            `first issues ${own.name} at ${perShare(at)}, but its class converts at ${perShare(written)}, ` +
              "and spillpoint's ledger issues a series at its price, its conversion price changing only in a later round (L13).",
          );
        }
        continue;
      }
      prices[a.stock_class_id as string] = written;
    }
    for (const a of r.readjust) this.eventNotes.add("later_closing_conversion_price", a.id as string);

    // O25: every series issued by then, in tiers by class seniority, the highest first; a tier as the classes file lists it.
    const issued = this.seriesIssuedBy(r);
    const levels = [...new Set(issued.map((c) => c.seniority.toString()))].sort((a, b) => new D(b).cmp(new D(a)));
    const seniority = levels.map((l) => issued.filter((c) => c.seniority.eq(l)).map((c) => c.id));

    const members = [...r.purchases, ...r.conversions, ...r.conversions.flatMap((c) => (c.resulting_security_ids as string[]).map((s) => this.issuance(s))), ...r.ratios, ...r.readjust, ...(r.pool ? [r.pool] : [])];
    const from = sortedIds(members, this.pos);
    for (const id of from) this.txNotes(this.pkg.byId.get(id)!);
    for (const s of [cls, ...r.own]) this.seriesBlanks(s, s !== cls);

    const event: Json = {
      id: r.id, date: r.date, type: "recorded_round",
      series: {
        id: cls.id, name: cls.name, kind: "preferred",
        preference_multiple: cls.preferenceMultiple == null ? null : asWritten(cls.preferenceMultiple),
        participation: cls.participation,
        cap_multiple: cls.participation === "non_participating" || cls.capMultiple == null ? null : asWritten(cls.capMultiple),
        // O11: OCF has no field for anti-dilution.
        anti_dilution: "none",
        ...authorizedOf(this, cls.id),
      },
      price_per_share: price,
      purchases: purchases.map(({ p, amount }) => ({ lot: p.security_id, holder: p.stakeholder_id, amount, shares: count(this.quantity(p), p.id as string) })),
      conversions,
      seniority,
      ...(r.pool ? { plan_shares_reserved: count(whole(r.pool.shares_reserved), r.pool.id as string) } : {}),
      ...(Object.keys(prices).length > 0 ? { conversion_prices: prices } : {}),
    };
    const place = this.txs[Math.min(...from.map((x) => this.pos.get(x)!))]!;
    this.emit(r.id, event, r.financing ? [r.financing.id as string, ...from] : from, place);
  }

  /** L12: a later closing, more of the round's series at its price. */
  private laterClosing(r: Round, issuances: Json[]): void {
    const first = issuances[0]!;
    const id = first.id as string;
    const purchases = issuances.map((p) => ({ p, ...this.amountOf(p) }));
    if (purchases.some((p) => p.workedOut)) this.eventNotes.add("purchase_amounts_worked_out", id);
    for (const p of issuances) this.txNotes(p);
    this.emit(
      id,
      {
        id, date: first.date, type: "later_closing", round: r.id,
        purchases: purchases.map(({ p, amount }) => ({ lot: p.security_id, holder: p.stakeholder_id, amount, shares: count(this.quantity(p), p.id as string) })),
      },
      sortedIds(issuances, this.pos), first,
    );
  }

  /** The series issued by a round, its own and earlier ones', in the classes file's order (O4). */
  private seriesIssuedBy(r: Round): OcfClass[] {
    const upTo = this.rounds.slice(0, this.rounds.indexOf(r) + 1);
    const ids = new Set(upTo.flatMap((x) => [x.cls.id, ...x.own.map((c) => c.id)]));
    return this.classOrder.filter((c) => ids.has(c)).map((c) => this.classes.get(c)!);
  }

  /** O1, O22: a series' terms readOcf leaves blank, for every series in the history. */
  private seriesBlanks(c: OcfClass, own: boolean): void {
    // 12g: a round's price is its purchases' where its class gives none (O25); a series of its own has none to read it from.
    if (own && c.issuePrice == null) this.blanks.push({ security: c.id, field: "original_issue_price" });
    // With no conversion right the class doesn't say what it converts at. The ledger's series converts at its price (L13),
    // so there's no place for the answer in the ledger: the page holds it to that price (P20).
    if (c.conversion == null) this.blanks.push({ security: c.id, field: "conversion_price" });
    if (c.preferenceMultiple == null) this.blanks.push({ security: c.id, field: "preference_multiple" });
    if (c.participation == null) this.blanks.push({ security: c.id, field: "participation" });
  }

  /** O23, answer 7: a class's changes to its authorized shares up to the package's date, the latest last. */
  private authorizedChanges(cls: string): Json[] {
    return this.pkg.objects
      .filter((o) => o.object_type === "TX_STOCK_CLASS_AUTHORIZED_SHARES_ADJUSTMENT")
      .filter((o) => {
        // readOcf sets these aside unread (O10), so the history checks what it reads of them (12g).
        const id = o.id as string;
        const named = text(o, "stock_class_id", id);
        if (!this.classes.has(named)) throw malformed("unknown_stock_class", id, `${id} names ${named}, which isn't a stock class in the package`);
        return dateOf(o, "date", id) <= this.pkg.asOf && named === cls;
      })
      .sort((a, b) => (a.date as string).localeCompare(b.date as string) || this.pkg.index.get(a.id as string)! - this.pkg.index.get(b.id as string)!);
  }

  authorized(cls: string): number | null {
    const last = this.authorizedChanges(cls).at(-1);
    if (last) return authorizedCount(last, "new_shares_authorized");
    const o = this.pkg.byId.get(cls)!;
    // The ledger can go without authorized shares (L16), so a class that gives none, or gives OCF's word for no number, has
    // none, and Worth checking says so.
    if (!given(o.initial_shares_authorized) || AUTHORIZED_WORDS.includes(o.initial_shares_authorized as string)) return null;
    return authorizedCount(o, "initial_shares_authorized");
  }

  // ---------- the ledger ----------

  /**
   * L1, O23: the company record, from the issuer and the common class. The ledger can go without any of it, so a field the
   * package leaves out or empty is null, for the Company card to ask (12g); one it gives is read as what it should be.
   */
  private readCompany(): Json {
    const issuer = this.pkg.issuer;
    const id = issuer.id as string;
    const common = this.firstCommon() ?? this.classOrder.map((c) => this.classes.get(c)!).find((c) => c.common);
    const commonObj = common ? this.pkg.byId.get(common.id)! : null;
    const authorized = common ? this.authorized(common.id) : null;
    return {
      legal_name: given(issuer.legal_name) ? text(issuer, "legal_name", id) : null,
      state: stateOf(issuer),
      incorporated: given(issuer.formation_date) ? dateOf(issuer, "formation_date", id) : null,
      par_value: commonObj && given(commonObj.par_value) ? asWritten(priceOf(commonObj, "par_value", commonObj.id as string).amount) : null,
      authorized: common && authorized != null ? [{ class: common.id, shares: authorized }] : [],
    };
  }

  /** The ledger as read so far: the company, every holder, the plan and the events up to where the reading is (L1). */
  ledgerSoFar(): Json {
    const p = this.planObj;
    return {
      company: this.company,
      holders: [...this.holders.values()],
      ...(p ? { plan: { id: p.id, name: p.plan_name, returns_to_pool: this.returnsToPool } } : {}),
      events: this.events,
    };
  }

  private finish(): HistoryReading {
    const pkg = this.pkg;
    const issuer = pkg.issuer;
    const ledger = this.ledgerSoFar();
    // O23: authorized shares a transaction changes are read as of the package's date; the issuer's own count is set aside.
    if (issuer.initial_shares_authorized != null) this.objectNotes.add("issuer_authorized_set_aside", issuer.id as string);
    for (const c of this.classOrder) {
      if (this.authorizedChanges(c).length > 0) this.objectNotes.add("authorized_as_of", c);
    }
    // O22: free text on an object read, not one set aside.
    for (const o of pkg.objects) {
      const type = o.object_type as string;
      if (!type.startsWith("TX_") && (!NOT_NEEDED.has(type) || type === "FINANCING")) this.textNotes(o, this.objectNotes);
    }

    const p = this.planObj;
    if (p && this.returnsToPool == null) this.blanks.push({ plan: p.id as string, field: "returns_to_pool" });

    // O22: readOcf's notes that still apply, in one order (O11's fields first), then the history's own.
    const kept = this.imported.report.notes.filter((n) => !NOT_KEPT.includes(n.code as ImportNoteCode) && !CONVERTIBLE_CODES.includes(n.code as ImportNoteCode));
    const fromReadOcf = [...kept, ...this.ocfNotes.list()]
      .map((n, i) => ({ n, i, rank: RANK.indexOf(n.code as ImportNoteCode) }))
      .sort((a, b) => (a.rank < 0 ? RANK.length : a.rank) - (b.rank < 0 ? RANK.length : b.rank) || a.i - b.i)
      .map((x) => x.n);
    const all = new Notes();
    for (const n of [...fromReadOcf, ...this.objectNotes.list(), ...this.eventNotes.list()]) all.add(n.code as ImportNoteCode, n.subject, n.field);

    // O1, O22: blanks as readOcf lists them: series in the classes file's order, then SAFEs, then notes, then the plan.
    const at = (b: ImportBlank) => (b.security != null ? 0 : b.safe != null ? 1 : b.note != null ? 2 : 3);
    const seriesAt = (b: ImportBlank) => (b.security == null ? 0 : this.classOrder.indexOf(b.security));
    const toFill = this.blanks.map((b, i) => ({ b, i })).sort((x, y) => at(x.b) - at(y.b) || seriesAt(x.b) - seriesAt(y.b) || x.i - y.i).map((x) => x.b);

    const sources = this.events.map((e) => ({ event: e.id as string, from: this.sourcesOf.get(e.id as string)! }));
    return { ledger, toFill, notes: all.list(), sources, planStockReturned: this.planStockReturned, issuePrices: this.issuePrices };
  }
}

/**
 * O22 (12d3): the issuer's subdivision of formation as the company's state. A US state is its code, "DE". Outside the
 * US the country's code goes before it, as ISO 3166-2 writes a place, "BR-SC" or "CA-ON", so Santa Catarina isn't read
 * as South Carolina. With no subdivision there's no state, and the country is an export answer.
 */
function stateOf(issuer: Json): string | null {
  const id = issuer.id as string;
  if (!given(issuer.country_subdivision_of_formation)) return null;
  const subdivision = text(issuer, "country_subdivision_of_formation", id);
  if (!given(issuer.country_of_formation)) return subdivision;
  const country = text(issuer, "country_of_formation", id);
  return country === "US" ? subdivision : `${country}-${subdivision}`;
}

/** O23: the approval a plan's adoption is dated by, its board's, else its stockholders'; undefined when it gives neither. */
const approvalOf = (plan: Json): string | undefined => ["board_approval_date", "stockholder_approval_date"].find((field) => given(plan[field]));

/** What OCF writes where a class's authorized shares are no number: the ledger has no word for either (L16). */
const AUTHORIZED_WORDS = ["NOT APPLICABLE", "UNLIMITED"];

/** A class's authorized shares: a whole number, possibly none. */
function authorizedCount(o: Json, field: string): number {
  const id = o.id as string;
  if (o[field] == null) throw malformed("missing_field", id, `${id} has no ${field}, which OCF requires`);
  const n = new D(numericText(o[field], field, id));
  if (n.isNegative() || !n.isInteger()) throw malformed("bad_value", id, `${possessive(id)} ${field} should be a whole number of shares`);
  return count(n, id);
}

/** A series' numbers as the ledger holds them (12g): `readOcf` leaves these to whoever reads its cap table. */
function checkSeriesNumbers(c: OcfClass): void {
  const wrong = (field: string, should: string) => malformed("bad_value", c.id, `${possessive(c.id)} ${field} should be ${should}`);
  if (c.issuePrice && !c.issuePrice.amount.gt(0)) throw wrong("price_per_share", "more than zero");
  if (c.preferenceMultiple?.isNegative()) throw wrong("liquidation_preference_multiple", "zero or more");
  if (c.capMultiple && !c.capMultiple.gt(0)) throw wrong("participation_cap_multiple", "more than zero");
}

/** A SAFE's or note's numbers as the ledger holds them (12g), in the names OCF has for them. */
function checkConvertibleNumbers(terms: Json, id: string): void {
  const n = (v: unknown) => (v == null ? null : new D(v as string));
  const wrong = (field: string, should: string) => malformed("bad_value", id, `${possessive(id)} ${field} should be ${should}`);
  for (const cap of [terms.post_money_cap, terms.pre_money_cap, terms.valuation_cap]) if (n(cap)?.gt(0) === false) throw wrong("conversion_valuation_cap", "more than zero");
  const discount = n(terms.discount);
  if (discount && (discount.isNegative() || discount.gte(1))) throw wrong("conversion_discount", "a part of 1, as 0.2 is 20%");
  if (n(terms.interest_rate)?.isNegative()) throw wrong("interest rate", "zero or more");
  if (n(terms.repayment_multiple)?.gt(0) === false) throw wrong("exit_multiple", "more than zero");
}

function authorizedOf(reader: HistoryReader, cls: string): { authorized_shares?: number } {
  const n = reader.authorized(cls);
  return n == null ? {} : { authorized_shares: n };
}

/** writeOcf's words for a cancellation's reason (O18), which the ledger keeps as its reason (O23). */
const GRANT_REASONS = new Map([["Cancelled.", "cancelled"], ["Expired.", "expired"], ["Forfeited.", "forfeited"]]);
const CONVERTIBLE_REASONS = new Map([["Repaid.", "repaid"], ["Cancelled.", "cancelled"]]);

/** O22: readOcf's notes that are the ledger's own warnings in a history, or that a ledger has no use for. */
const NOT_KEPT: readonly ImportNoteCode[] = ["issued_at_other_price", "left_out_stakeholder", "left_out_stock_class", "expired_option_left_out", "expired_warrant_left_out"];
/** A SAFE's or note's notes, which the history gives for every one it reads, in the order they're issued. */
const CONVERTIBLE_CODES: readonly ImportNoteCode[] = ["safe_exit_multiple_read_as_1", "note_cap_read_as_pre_money", "note_base_other_convertibles_ignored"];
/** The order readOcf's notes are listed in: what OCF has no field for, then the convertibles', then each series'. */
const RANK: readonly ImportNoteCode[] = [
  "no_dividend_field", "no_conversion_group_field", "no_carve_out_field", "no_sale_date_field", "convertible_seniority_ignored",
  "no_anti_dilution_field", "participation_cap_includes_preference", "conversion_rounding_not_modeled", "conversion_ratio_rounded", "common_preference_ignored",
  "safe_exit_multiple_read_as_1", "note_cap_read_as_pre_money", "note_base_other_convertibles_ignored", "not_in_manifest", "unrecognized_field",
];

/** A count OCF gives as a whole number of shares. */
function whole(value: unknown): Decimal {
  return new D(String(value));
}

function warrantQuantity(iss: Json): Decimal {
  if (iss.quantity != null) return whole(iss.quantity);
  const right = ((iss.exercise_triggers as Json[])[0]!.conversion_right as Json);
  return whole((right.conversion_mechanism as Json).converts_to_quantity);
}

/** Whether a transaction names a security, as its subject or among what it consolidates. */
function namesSecurity(tx: Json, sec: string): boolean {
  return tx.security_id === sec || (Array.isArray(tx.security_ids) && (tx.security_ids as string[]).includes(sec));
}

function sortedIds(objects: Json[], pos: Map<string, number>): string[] {
  return [...new Set(objects.map((o) => o.id as string))].sort((a, b) => (pos.get(a) ?? 0) - (pos.get(b) ?? 0));
}

/** "cs-c1 and cs-c2", "a, b and c". */
function listWords(items: string[]): string {
  return items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)!}`;
}

/** A multiple in words: "1.5x". */
const times = (m: Decimal | null): string => (m == null ? "not given" : `${asWritten(m)}x`);
/** A series' participation in words, its cap as the cap OCF writes. */
function participationWords(c: OcfClass): string {
  if (c.participation === "non_participating") return "non-participating";
  if (c.participation === "participating_capped") return `participating up to a ${times(c.capMultiple)} cap`;
  return "its participation not given";
}

/** L13: the first right a series of its own has other than its round's, in words; null where they're the same. */
function rightsDiffer(own: OcfClass, round: OcfClass): string | null {
  const same = (a: Decimal | null, b: Decimal | null) => (a == null ? b == null : b != null && a.eq(b));
  if (!same(own.preferenceMultiple, round.preferenceMultiple)) {
    return `with ${own.preferenceMultiple == null ? "no preference multiple given" : `a ${times(own.preferenceMultiple)} preference`}, ` +
      `where ${possessive(round.name)} is ${times(round.preferenceMultiple)}`;
  }
  if (own.participation !== round.participation || !same(own.capMultiple, round.capMultiple)) {
    return `${participationWords(own)}, where ${possessive(round.name)} is ${participationWords(round)}`;
  }
  return null;
}

/**
 * What `readOcf` refuses in a SAFE's or note's terms, as the history's refusal says it (O27's `outstanding_terms`): what
 * the terms are, and what spillpoint models, with the rule.
 */
function outstandingWords(e: ImportRefusal, mechanism: Json): [what: string, models: string] {
  switch (e.term) {
    case "safe_exit_multiple": {
      // An exit multiple as its value: OCF 1.2.0's Ratio "2/1" is a multiple of 2.
      const m = mechanism.exit_multiple;
      const value = isObject(m) ? new D(String(m.numerator)).div(new D(String(m.denominator))) : new D(String(m));
      return [`with an exit multiple of ${asWritten(value)}`, "a SAFE's exit multiple only at 1 (O8)"];
    }
    case "note_mfn":
      return ["with a most-favored-nation clause", "a note's own terms only, with no such clause (O9)"];
    case "note_rate_periods":
      return ["accruing at more than one rate or for a set period", "a note's interest at one rate for its life (O9)"];
    case "note_day_count":
      return [`counting days ${String(mechanism.day_count_convention)}`, "a note's interest on an actual/365 day count only (O9)"];
    case "note_cash_interest":
      return ["paying its interest as it accrues", "a note's interest paid at conversion only (O9)"];
    case "note_accrual_period":
      return [`accruing ${String(mechanism.interest_accrual_period).toLowerCase()}`, "a note's interest accruing daily only (O9)"];
    case "note_compounding":
      return ["compounding its interest", "a note's interest as simple only (O9)"];
    case "note_base_counts_other_convertibles":
      return ["whose cap counts other converting securities, with another SAFE or note outstanding beside it", "a note's cap on its shares and options, with or without the pool (O9)"];
    case "convertible_triggers_differ":
      return ["converting on different terms at different triggers", "one set of terms for a SAFE or note (O8)"];
    case "convertible_security":
      return ["of OCF's general kind", "a SAFE's or note's conversion only (O8)"];
    default:
      return [`with terms readOcf refuses for one outstanding (${e.term})`, `them as readOcf does: ${e.message} (O8, O9)`];
  }
}
