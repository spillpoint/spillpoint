// Each holder's history (11l2; notes/plan-2.0.md, "Each holder's history"; ASSUMPTIONS P16), the record's alone, from
// the engine's ledger: what each event moved, lot by lot (L22), and the cap table after it (L21).
//
// - **Every event that moved them,** in the record's order, which is date order (L2): for each class of stock, option
//   or warrant they hold, and each SAFE or note, the change and their balance after it. A balance is the holder's
//   position in that class in the table after the event, every lot of theirs together.
// - **Their grants and warrants,** each lot by its number (L3): what was granted, exercised (L5) and cancelled (L6),
//   what's outstanding, its strike, a repricing (L7), and when it expires (L18). Once today is past its expiry, what
//   was still outstanding has expired: outstanding 0, as the Table as of today leaves it out (L18; Jordan's answer 2 to
//   11l2). The history keeps the record's events only.
// - **Their SAFEs and notes,** each with its amount and terms as issued, any amendment (L11), and what became of it:
//   converted in a round into its shares, at its conversion price, set by its cap, its discount, or with no discount
//   the round's own price (R4, R23); repaid or
//   cancelled (L1); or still outstanding. A round worked out from its terms gives its conversions' prices itself; a
//   round recorded from its papers gives the shares its papers record, and spillpoint's working gives the price and
//   which set it, at the round's stated price (L14, L25).
//
// The payout on Holders is Modeling's, said so where it's shown (App.tsx): nothing here reads Modeling.

import { D } from "spillpoint";
import type { CapTable, LedgerMovement, LedgerTable, Note, Safe, Security, WorkedOutRound } from "spillpoint";

import { noteTerms, safeTerms } from "./asOfTable.ts";
import type { Rounds } from "./rounds.ts";

type Decimal = D;
type Json = Record<string, unknown>;
const ZERO = new D(0);

/** An event as the Ledger names it: its place in the record, its title and its date. */
export interface EventName {
  id: string;
  number: number;
  title: string;
  date: string | null;
}

/** One class's change in one event: shares for stock, options and warrants; dollars for a SAFE or a note. */
export interface HistoryLine {
  /** A class's id, or a SAFE's or note's. */
  of: string;
  name: string;
  unit: "shares" | "dollars";
  change: Decimal;
  after: Decimal;
}

export interface HistoryEvent {
  event: EventName;
  lines: HistoryLine[];
}

/** A grant of options or a warrant, one lot (L3). */
export interface GrantHistory {
  /** The lot's id (L3): its grant or warrant number where the record gives one, else the ledger's, `<event>:<holder>`. */
  lot: string;
  /** Whether the record gives its number. */
  numbered: boolean;
  kind: "option" | "warrant";
  /** What it's for: "Options" or a warrant's class, "Common Stock" or a series. */
  of: string;
  granted: Decimal;
  grantedIn: EventName;
  exercised: Decimal;
  cancelled: Decimal;
  /** What's outstanding: after the record's last event, or 0 once today is past its expiry (L18). */
  outstanding: Decimal;
  /** What expired unexercised: what was outstanding once today is past its expiry (L18), else 0. */
  expired: Decimal;
  /** Its strike now, and each repricing that set it (L7). */
  strike: Decimal | null;
  repricings: { from: Decimal; to: Decimal; in: EventName }[];
  expires: string | null;
}

/** What became of a SAFE or note. */
export type Outcome =
  | { kind: "outstanding" }
  | {
      kind: "converted";
      in: EventName;
      /** The series and the shares it converted into: a round's as worked out from its terms, or as its papers record. */
      series: string;
      shares: Decimal;
      /** Its conversion price and which set it, or why spillpoint can't work it out (a round recorded from its papers). */
      price: ConversionPrice | { why: string };
      /** Whether the shares are the papers' (a round recorded as issued) or the round's own working (from its terms). */
      recorded: boolean;
    }
  | { kind: "repaid" | "cancelled"; in: EventName };

/** A conversion's price, which set it, and whether it had a cap and a discount to choose between (R4, R23). */
export interface ConversionPrice {
  price: Decimal;
  method: "cap" | "discount";
  capped: boolean;
  discounted: boolean;
}

export interface ConvertibleHistory {
  kind: "safe" | "note";
  id: string;
  /** A SAFE's purchase amount, a note's principal. */
  amount: Decimal;
  issuedIn: EventName;
  terms: string;
  amendments: { in: EventName; terms: string }[];
  outcome: Outcome;
}

export interface HolderHistory {
  holder: string;
  name: string;
  events: HistoryEvent[];
  grants: GrantHistory[];
  convertibles: ConvertibleHistory[];
}

/** What the histories are read from: the record, its ledger's tables, and how the Ledger names each event. */
export interface HistorySource {
  record: Pick<Rounds, "holders" | "events">;
  tables: LedgerTable[];
  /** "Transferred": the event's title as the Ledger gives it, by its place. */
  title: (index: number) => string;
  /** spillpoint's working of a round recorded from its papers (L25), by its id. */
  workedOut: (round: string) => WorkedOutRound;
  /** Today, YYYY-MM-DD, where the founder is: a grant past its expiry by then has expired (L18). */
  today: string;
}

const sum = (xs: Decimal[]) => xs.reduce((a, b) => a.plus(b), ZERO);
const position = (ct: CapTable, holder: string, security: string) => sum(ct.positions.filter((p) => p.holder === holder && p.security === security).map((p) => p.shares));
const moved = (m: LedgerMovement) => (m.kind === "lot" ? m.shares : m.kind === "safe" ? m.amount : m.principal);

/** Every holder the record names, in its order, each with their history: those nothing has moved yet too. */
export function holderHistories(src: HistorySource): HolderHistory[] {
  const { record, tables } = src;
  const events = record.events;
  const name = (i: number): EventName => ({ id: String(events[i]!.id), number: i + 1, title: src.title(i), date: typeof events[i]!.date === "string" && events[i]!.date ? String(events[i]!.date) : null });
  // A class's name and kind wherever a table has it: a class can leave the table once no one holds it, as the $0.40
  // options do after Quillfern's repricing.
  const securities = new Map<string, Security>();
  for (const t of tables) for (const s of t.capTable.securities) if (!securities.has(s.id)) securities.set(s.id, s);
  // Each SAFE's and note's terms as issued, and after each amendment, from the table after the event.
  const safeIn = (i: number, id: string): Safe | undefined => tables[i]?.capTable.unconvertedSafes?.find((f) => f.id === id);
  const noteIn = (i: number, id: string): Note | undefined => tables[i]?.capTable.unconvertedNotes?.find((n) => n.id === id);

  return record.holders.map((h) => {
    const holder = String(h.id);
    const own = (m: LedgerMovement) => m.holder === holder;

    // ---- every event that moved them ----
    const history: HistoryEvent[] = [];
    tables.forEach((t, i) => {
      const mine = t.movements.filter(own);
      if (mine.length === 0) return;
      const keys: string[] = [];
      for (const m of mine) {
        const k = m.kind === "lot" ? m.security : m.kind === "safe" ? m.safe : m.note;
        if (!keys.includes(k)) keys.push(k);
      }
      const lines = keys.map((k): HistoryLine => {
        const ms = mine.filter((m) => (m.kind === "lot" ? m.security : m.kind === "safe" ? m.safe : m.note) === k);
        const first = ms[0]!;
        if (first.kind === "lot") {
          return { of: k, name: securities.get(k)?.name ?? k, unit: "shares", change: sum(ms.map(moved)), after: position(t.capTable, holder, k) };
        }
        // A SAFE's or note's own balance, its amount outstanding: one movement an event.
        return { of: k, name: first.kind === "safe" ? "SAFE" : "Note", unit: "dollars", change: sum(ms.map(moved)), after: ms.at(-1)!.after };
      });
      history.push({ event: name(i), lines });
    });
    // Two SAFEs or notes of theirs would otherwise read the same: each is named by its id too (as item 7 of the 11k2 review).
    for (const kind of ["SAFE", "Note"]) {
      const ids = new Set(history.flatMap((e) => e.lines.filter((l) => l.name === kind).map((l) => l.of)));
      if (ids.size > 1) for (const e of history) for (const l of e.lines) if (l.name === kind) l.name = `${kind} ${l.of}`;
    }

    // ---- their grants and warrants, lot by lot ----
    const lots = new Map<string, { kind: "option" | "warrant"; moves: { m: Extract<LedgerMovement, { kind: "lot" }>; i: number }[] }>();
    tables.forEach((t, i) => {
      for (const m of t.movements) {
        if (m.kind !== "lot" || !own(m)) continue;
        const kind = securities.get(m.security)?.kind;
        if (kind !== "option" && kind !== "warrant") continue;
        if (!lots.has(m.lot)) lots.set(m.lot, { kind, moves: [] });
        lots.get(m.lot)!.moves.push({ m, i });
      }
    });
    const grants = [...lots].map(([lot, { kind, moves }]): GrantHistory => {
      const typeOf = (i: number) => String(events[i]!.type);
      const out = (type: string) => sum(moves.filter(({ m, i }) => typeOf(i) === type && m.shares.isNegative()).map(({ m }) => m.shares.neg()));
      const strikeOf = (security: string): Decimal | null => {
        const s = securities.get(security);
        return s && (s.kind === "option" || s.kind === "warrant") ? s.strike : null;
      };
      // L7: a repricing moves the lot from its old strike's class to its new one, in one event.
      const repricings = [...new Set(moves.filter(({ i }) => typeOf(i) === "reprice").map(({ i }) => i))].map((i) => {
        const here = moves.filter((x) => x.i === i);
        const from = here.find(({ m }) => m.shares.isNegative())!.m.security;
        const to = here.find(({ m }) => m.shares.isPositive())!.m.security;
        return { from: strikeOf(from)!, to: strikeOf(to)!, in: name(i) };
      });
      const first = moves[0]!;
      const last = moves.at(-1)!;
      const underlying = (() => {
        const s = securities.get(first.m.security);
        if (s?.kind !== "warrant") return "Options";
        return securities.get(s.underlying)?.name ?? s.underlying;
      })();
      // L18: its expiry, as its grant or warrant gives it. L3: a line with no number is the ledger's `<event>:<holder>`,
      // then `:2`, `:3` for more of that holder's lines in the event.
      const opening = events[first.i]!;
      const lines = [...((opening.grants as Json[] | undefined) ?? []), ...((opening.warrants as Json[] | undefined) ?? [])];
      const unnumbered = lines.filter((g) => g.lot == null && g.holder === holder);
      const row = lines.find((g) => g.lot === lot) ?? unnumbered.find((_, k) => `${String(opening.id)}:${holder}${k === 0 ? "" : `:${k + 1}`}` === lot);
      const expires = typeof row?.expires === "string" ? row.expires : null;
      // L18: a grant outstanding past its expiry is out of the table as of a later date, on the date itself still in.
      // Options usually lapse when they expire unexercised: once today is past it, what was outstanding has expired. A
      // warrant has no expiry in the record.
      const lapsed = kind === "option" && expires != null && expires < src.today && last.m.after.gt(0);
      return {
        lot,
        numbered: typeof row?.lot === "string",
        kind,
        of: underlying,
        granted: first.m.shares,
        grantedIn: name(first.i),
        exercised: out("exercise"),
        cancelled: out("cancel"),
        outstanding: lapsed ? ZERO : last.m.after,
        expired: lapsed ? last.m.after : ZERO,
        strike: strikeOf(last.m.security),
        repricings,
        expires,
      };
    });

    // ---- their SAFEs and notes ----
    const convertibles: ConvertibleHistory[] = [];
    tables.forEach((t, i) => {
      for (const m of t.movements) {
        if (m.kind === "lot" || !own(m) || !moved(m).isPositive()) continue;
        const id = m.kind === "safe" ? m.safe : m.note;
        if (convertibles.some((c) => c.id === id && c.kind === m.kind)) continue;
        const issued = m.kind === "safe" ? safeIn(i, id) : noteIn(i, id);
        const terms = m.kind === "safe" ? (issued ? safeTerms(issued as Safe) : "") : issued ? noteTerms(issued as Note) : "";
        // L11: an amendment changes a SAFE's terms from its date, and moves nothing.
        const amendments = m.kind !== "safe" ? [] : events.flatMap((e, k) => (k > i && e.type === "amend_safe" && e.safe === id && safeIn(k, id) ? [{ in: name(k), terms: safeTerms(safeIn(k, id)!) }] : []));
        convertibles.push({ kind: m.kind, id, amount: moved(m), issuedIn: name(i), terms, amendments, outcome: outcomeOf(src, m.kind, id, holder, name) });
      }
    });

    return { holder, name: String(h.name ?? holder), events: history, grants, convertibles };
  });
}

/** What became of a SAFE or note: the event that closed it, and how. */
function outcomeOf(src: HistorySource, kind: "safe" | "note", id: string, holder: string, name: (i: number) => EventName): Outcome {
  const { tables, record } = src;
  const closing = tables.findIndex((t) => t.movements.some((m) => m.kind === kind && (m.kind === "safe" ? m.safe : m.kind === "note" ? m.note : "") === id && m.after.isZero()));
  if (closing < 0) return { kind: "outstanding" };
  const t = tables[closing]!;
  const ev = record.events[closing]!;
  // L1: repaid or cancelled, as its event says.
  if (ev.type === "end_convertible") return { kind: ev.reason === "repaid" ? "repaid" : "cancelled", in: name(closing) };
  const before = tables[closing - 1]?.capTable;
  const terms = kind === "safe" ? before?.unconvertedSafes?.find((f) => f.id === id) : before?.unconvertedNotes?.find((n) => n.id === id);
  const capped = terms ? ("valuationCap" in terms ? terms.valuationCap != null : terms.postMoneyCap != null || terms.preMoneyCap != null) : false;
  const discounted = terms ? !terms.discount.isZero() : false;
  const seriesName = (series: string) => t.capTable.securities.find((s) => s.id === series)?.name ?? series;
  // R4, R23: a round worked out from its terms gives each conversion, its price and which set it.
  if (t.details.kind === "priced_round") {
    const c = kind === "safe" ? t.details.safeConversions.find((x) => x.safe === id) : t.details.noteConversions.find((x) => x.note === id);
    if (c) return { kind: "converted", in: name(closing), series: seriesName(c.series), shares: c.shares, price: { price: c.conversionPrice, method: c.method, capped, discounted }, recorded: false };
  }
  // L13: a round recorded from its papers records each conversion's shares and lot; spillpoint's working gives its price
  // at the round's stated price, and which set it (L14, L25).
  const conversions = (ev.conversions as Json[] | undefined) ?? [];
  const index = conversions.findIndex((c) => c[kind] === id);
  const c = conversions[index];
  const opened = t.movements.find((m) => m.kind === "lot" && m.holder === holder && (c?.lot == null || m.lot === c.lot) && m.shares.isPositive() && securities(t).has(m.security));
  // L13: a conversion goes into the round's series or a series of its own; the first conversion into a series of its
  // own gives the series itself, any later one names it by its id.
  const into = c?.series;
  const series = into != null && typeof into === "object" ? String((into as Json).id) : String(into ?? (opened?.kind === "lot" ? opened.security : ""));
  const shares = c?.shares != null ? new D(String(c.shares)) : opened ? moved(opened) : ZERO;
  let price: Extract<Outcome, { kind: "converted" }>["price"];
  try {
    const worked = src.workedOut(String(ev.type === "later_closing" ? ev.round : ev.id));
    const w = worked.conversions.find((x) => x.index === index);
    price = w ? { price: w.price, method: w.method, capped, discounted } : { why: worked.notWorkedOut ?? "spillpoint can't work out this conversion's price" };
  } catch (e) {
    price = { why: (e as Error).message };
  }
  return { kind: "converted", in: name(closing), series: seriesName(series), shares, price, recorded: true };
}

/** The table's preferred and common classes: what a conversion's shares are in. */
function securities(t: LedgerTable): Set<string> {
  return new Set(t.capTable.securities.filter((s) => s.kind === "preferred" || s.kind === "common").map((s) => s.id));
}

// ---------- the CSV ----------

/** A field for a CSV line, quoted when it has to be. */
const field = (x: string) => (/[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x);
const line = (xs: string[]) => xs.map(field).join(",");
/** A number as a spreadsheet reads it: exact, no commas. */
const plain = (n: Decimal) => n.toFixed();
const when = (e: EventName) => e.date ?? "";

/** "Founder A's", "Angel S's", "Other employees'": a plural ending in a lowercase s takes the apostrophe alone. */
export function possessive(name: string): string {
  return /[a-z]s$/.test(name) ? `${name}'` : `${name}'s`;
}

/**
 * How a conversion's price was set, in words (R4, R23). It converts at the lower of its cap price and its discount
 * price, the round's price less its discount. With no discount, the discount price is the round's own price: a SAFE or
 * note with a cap and no discount whose cap price is higher converts at the round's price, and the round's price set it.
 */
export function setBy(p: Pick<ConversionPrice, "method" | "capped" | "discounted">): string {
  if (p.method === "cap") return p.discounted ? "Its cap, the lower of its cap and discount prices" : "Its cap, with no discount";
  if (p.discounted) return p.capped ? "Its discount, the lower of its cap and discount prices" : "Its discount, with no cap";
  return p.capped ? "The round's price, its cap price being higher" : "The round's price, with no cap or discount";
}

/**
 * A holder's history as a CSV, a local file (11l2): a line saying what it is, then every event that moved them, class
 * by class; their grants and warrants; and their SAFEs and notes. Each part has its own header line, after a blank
 * line. The record's alone: no payout, which is Modeling's.
 */
export function historyCsv(h: HolderHistory, heading: string): string {
  const out: string[] = [line([heading])];
  out.push("", line(["Event", "Date", "What happened", "Class", "Unit", "Change", "After"]));
  for (const e of h.events) {
    for (const l of e.lines) out.push(line([String(e.event.number), when(e.event), e.event.title, l.name, l.unit === "shares" ? "shares" : "$", plain(l.change), plain(l.after)]));
  }
  if (h.grants.length > 0) {
    out.push("", line(["Grant or warrant", "Of", "Granted on", "Event", "Strike ($)", "Granted", "Exercised", "Cancelled", "Expired", "Outstanding", "Expires", "Repriced"]));
    for (const g of h.grants) {
      const repriced = g.repricings.map((r) => `From ${plain(r.from)} to ${plain(r.to)} on ${when(r.in) || "no date"} (event ${r.in.number})`).join("; ");
      out.push(line([g.lot, g.of, when(g.grantedIn), String(g.grantedIn.number), g.strike ? plain(g.strike) : "", plain(g.granted), plain(g.exercised), plain(g.cancelled), plain(g.expired), plain(g.outstanding), g.expires ?? "", repriced]));
    }
  }
  if (h.convertibles.length > 0) {
    out.push("", line(["SAFE or note", "Id", "Amount ($)", "Issued on", "Event", "Terms", "Amended", "What became of it", "On", "Event", "Shares", "Into", "Price ($)", "Price set by"]));
    for (const c of h.convertibles) {
      const amended = c.amendments.map((a) => `${a.terms} from ${when(a.in) || "no date"} (event ${a.in.number})`).join("; ");
      const head = [c.kind === "safe" ? "SAFE" : "Note", c.id, plain(c.amount), when(c.issuedIn), String(c.issuedIn.number), c.terms, amended];
      const o = c.outcome;
      if (o.kind === "outstanding") out.push(line([...head, "Outstanding", "", "", "", "", "", ""]));
      else if (o.kind === "converted") {
        const price = "why" in o.price ? ["", o.price.why] : [plain(o.price.price), setBy(o.price)];
        out.push(line([...head, "Converted", when(o.in), String(o.in.number), plain(o.shares), o.series, ...price]));
      } else out.push(line([...head, o.kind === "repaid" ? "Repaid" : "Cancelled", when(o.in), String(o.in.number), "", "", "", ""]));
    }
  }
  return `${out.join("\n")}\n`;
}
