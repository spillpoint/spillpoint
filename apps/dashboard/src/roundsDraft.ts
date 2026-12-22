// The rounds as the editor holds them (M4j): each event's fields as typed,
// so a half-typed number stays on screen, read by the engine only when the
// rounds are built (C14's event format). Two things differ from the file:
// - events name holders by the editor's keys, so a holder can be renamed, or
//   added before it has a name; building gives each its id, as the cap table
//   editor does (M3c);
// - SAFE and note discounts, note interest rates and a round's dividend rate,
//   fractions in the file ("0.2"), are held as the percentages people type ("20"), and turned back
//   into fractions as exact decimals, never through floating point (M4j plan,
//   answer 4): "6.5" becomes "0.065".
// Everything else is the event as loaded, so a field nobody edits is saved as
// it was. Events can be added, moved and removed (M4k); the payouts follow the
// last event unless someone chooses an earlier one. Which SAFEs and notes are
// still outstanding, and where each converts, is read from the events as
// typed (M5k), so the page can say it even while the engine can't build them.
//
// A company can start from a cap table (R31, 0.5.0): its first event is then
// the cap table it stands at, entered directly or imported, which "Add a
// round" turns into the start of its rounds. That table is held as the cap
// table editor holds one, and edited on the Cap table tab; its holders lead
// the list the events name, under the editor's own keys.
//
// A ledger (11j2a) carries more: its company record and plan, each holder's
// kind, and events of its own (exercises, transfers, a round as recorded...).
// Since 11j2b1 the page has a form for each but a round as recorded and a
// later closing, which stay exactly as loaded until 11j2c. A ledger event's
// numbers are kept as typed, only "$", commas and spaces taken out, never
// rewritten as the engine would write them: a price's places are what a
// recorded round's check reads (L14), and the same rule holds for all of them.

import { buildLedger, parseExact } from "spillpoint";
import type { CapTable } from "spillpoint";

import { blankMessage, eventFieldName, exitFieldName, finishList } from "./blankNames.ts";
import { documentsOf } from "./papers.ts";
import { assignIds, buildExit, draftFromExit, fieldForPath, moneyText, multipleText, percentText, percentToFraction, shareText } from "./draft.ts";
import type { Draft, DraftHolder } from "./draft.ts";
import type { Paper } from "./papers.ts";
import { lastOnOrBefore, ledgerInput } from "./rounds.ts";
import type { Rounds } from "./rounds.ts";
import { dollars, pageDates, parseDollars, possessive } from "./format.ts";
import { markedPlaces, marksKept, purchaseLots } from "./workedOutAmounts.ts";

type Json = Record<string, unknown>;

export interface EventDraft {
  /** The editor's own handle, stable while the event is edited. */
  key: string;
  json: Json;
  /** The record's: the papers it comes from, as the founder marked them (11j2b2, P8), kept with the event as it moves. */
  papers?: Paper[];
  /**
   * An event as the file gave it (11j2c1; every event since 11j2c2): a number it gave as a JSON number, retyped to the
   * same, is saved as the file had it, so an event retyped as it was saves byte for byte (P9).
   */
  loaded?: Json;
  /**
   * The record's, recorded from a trial event (11j2c2, P10): the trial's numbers, in this event's shape, shown beside
   * each blank number as "In Modeling: …", never filled in. The page's alone: a save doesn't keep it.
   */
  trial?: Json;
  /** What's said beside those numbers: "In Modeling" for a trial's (P10), "Worked out from its terms" for 11k1b's. */
  trialLabel?: string;
  /** 11k1b (P12): a round worked out from its terms, as it was before it was recorded in place, to put back. */
  workedOut?: Json;
  /** 12d1 (P20): the purchases, by place, whose amounts an import worked out from their shares and price, until each is retyped or confirmed. */
  amountsWorkedOut?: number[];
}

/** A holder the events can name. One from the starting table is that table's own: named, and removed, on the Cap table tab. */
export interface RoundsHolder extends DraftHolder {
  fromStart?: boolean;
  /** A ledger's holder kind, "person" or "organization" (11j2a), kept as loaded. */
  kind?: unknown;
}

export interface RoundsDraft {
  /** The starting table's holders first, if there is one, then the ones added here. */
  holders: RoundsHolder[];
  events: EventDraft[];
  /** The event whose cap table the payouts use, by id (C2). With `asOf`, it's the last event on or before it, kept so. */
  after: string;
  /** Modeling's date, on a record (11l1, P15): Modeling starts from the record as of it. Absent, after `after`. */
  asOf?: string;
  nextKey: number;
  /**
   * The cap table the company starts from (R31), as typed on the Cap table tab, when its first event is one; null when
   * the events build it from founding. The start event keeps its id, date and issue order; its cap table is this.
   */
  start: Draft | null;
  /** A ledger's company record and plan (11j2a), kept as loaded, and as the Company and Equity plan cards change them (11j2b2). */
  company?: Json;
  plan?: Json;
  /** The company's own papers, its certificate of incorporation, as the founder marked them (11k1). */
  companyPapers?: Paper[];
}

/** The events the page has forms for: a company's rounds (C14, R31). A ledger's own are kept as loaded (11j2a). */
const ROUND_TYPES = new Set(["start", "issue", "issue_percent", "create_pool", "grant_options", "issue_warrants", "safes", "notes", "priced_round"]);
/** The ledger's own events with a form on the page (11j2b1; L4 to L11), and since 11j2c1 a round as recorded and a later closing (L12, L13). */
export const LEDGER_FORMS = new Set([
  "plan_increase", "exercise", "cancel", "reprice", "repurchase", "transfer", "split", "end_convertible", "amend_safe", "recorded_round", "later_closing",
]);

/** The list of lines each event type has, and which of their fields name a holder or are percentages. */
const LISTS: Record<string, string> = {
  issue: "issues", grant_options: "grants", issue_warrants: "warrants", safes: "safes", notes: "notes", priced_round: "investments",
  recorded_round: "purchases", later_closing: "purchases",
};
const PERCENTS: Record<string, string[]> = { safes: ["discount"], notes: ["interest_rate", "discount"] };

function mapEvent(ev: Json, holder: (v: unknown) => unknown, percent: (v: unknown) => unknown): Json {
  const out: Json = structuredClone(ev);
  const type = String(ev.type);
  if (type === "issue_percent") out.holder = holder(out.holder);
  // L9: a transfer's new holder; L11: an amended SAFE's discount, a fraction like a SAFE's own.
  if (type === "transfer" && out.to != null) out.to = holder(out.to);
  if (type === "amend_safe" && out.discount != null) out.discount = percent(out.discount);
  const list = LISTS[type];
  if (list && Array.isArray(out[list])) {
    out[list] = (out[list] as Json[]).map((row) => {
      const r: Json = { ...row, holder: holder(row.holder) };
      for (const f of PERCENTS[type] ?? []) if (r[f] != null) r[f] = percent(r[f]);
      return r;
    });
  }
  // R30: a round's series may carry cumulative dividends, its rate a fraction like the others.
  const dividend = type === "priced_round" || type === "recorded_round" ? ((out.series as Json | undefined)?.cumulative_dividend as Json | undefined) : undefined;
  if (dividend && dividend.rate != null) dividend.rate = percent(dividend.rate);
  return out;
}

/** "0.2" → "20": a fraction as the percentage people type, exactly. Anything unreadable stays as it is. */
function asPercent(v: unknown): unknown {
  try {
    return parseExact(v, "percent").times(100).toFixed();
  } catch {
    return v;
  }
}

/** "6.5" or "6.5%" → "0.065", exactly, as the cap table editor reads its rates. */
export const asFraction = percentToFraction;

/** The rounds as the editor holds them. A starting table the page can't show in full throws NotShownYet, as any cap table does. */
export function draftFromRounds(rounds: Rounds): RoundsDraft {
  let n = 0;
  const key = () => `r${++n}`;
  const first = rounds.events[0];
  // The range is the sale's, not the starting table's: a stand-in, never used.
  const start = first?.type === "start" ? draftFromExit({ cap_table: first.cap_table, range: ["0", "1"] }) : null;
  const fromStart = new Set((start?.holders ?? []).map((h) => h.fileId));
  // A ledger's holder kind, kept as loaded.
  const kindOf = (id: unknown) => {
    const h = rounds.holders.find((x) => x.id === id);
    return h && "kind" in h ? { kind: h.kind } : {};
  };
  const holders: RoundsHolder[] = [
    ...(start?.holders ?? []).map((h) => ({ ...h, fromStart: true, ...kindOf(h.fileId) })),
    ...rounds.holders.filter((h) => !fromStart.has(String(h.id))).map((h) => ({ key: key(), fileId: String(h.id), name: String(h.name), ...kindOf(h.id) })),
  ];
  const keyOf = (id: unknown) => holders.find((h) => h.fileId === id)?.key ?? id;
  // The papers each event comes from (11j2b2), kept with the event, so they move and go with it.
  const papers = (ev: Json) => {
    const marked = rounds.documents?.[String(ev.id)];
    return marked ? { papers: marked } : {};
  };
  const events = rounds.events.map((ev) => {
    if (ev.type !== "start") {
      const json = mapEvent(ev, keyOf, asPercent);
      // The event as the file gave it, for its numbers retyped (11j2c1, P9; every event since 11j2c2).
      const marked = markedPlaces(ev, rounds.workedOutAmounts?.[String(ev.id)]);
      return { key: key(), json, loaded: structuredClone(json), ...papers(ev), ...(marked.length > 0 ? { amountsWorkedOut: marked } : {}) };
    }
    const { cap_table: _table, ...json } = ev;
    return { key: key(), json, ...papers(ev) };
  });
  return {
    holders, events, after: rounds.after, ...(rounds.asOf ? { asOf: rounds.asOf } : {}), nextKey: n + 1, start,
    ...(rounds.company ? { company: rounds.company } : {}), ...(rounds.plan ? { plan: rounds.plan } : {}),
    ...(rounds.companyDocuments ? { companyPapers: rounds.companyDocuments } : {}),
  };
}

/** The rounds with their starting table as typed: its holders lead the ones the events can name, as it names them. */
export function withStart(d: RoundsDraft, table: Draft): RoundsDraft {
  const own = d.holders.filter((h) => !h.fromStart);
  // A holder's kind is the record's (L20), not the table's: it stays as the table is edited.
  const kinds = new Map(d.holders.filter((h) => "kind" in h).map((h) => [h.key, h.kind]));
  return { ...d, start: table, holders: [...table.holders.map((h) => ({ ...h, fromStart: true, ...(kinds.has(h.key) ? { kind: kinds.get(h.key) } : {}) })), ...own] };
}

/**
 * What an import says of where its cap table stands (O14): its date, and the order its series, SAFEs and notes were
 * issued in. "Add a round" starts the company's rounds there (R31); a saved cap table keeps it (C13).
 */
export interface Origin {
  date: string;
  issueOrder: string[] | null;
}

/**
 * "Add a round" (R31): a cap table entered directly or imported becomes the cap table a company built from rounds
 * starts from, dated and ordered as its import gave it, if it was imported. The sale's terms stay with the sale.
 */
export function startingRounds(table: Draft, origin: Origin | null): RoundsDraft {
  const json: Json = { id: "start", date: origin?.date ?? "", type: "start", ...(origin?.issueOrder ? { issue_order: origin.issueOrder } : {}) };
  const start = { ...table, exitDate: "", carveOut: null, schedules: [] };
  return withStart({ holders: [], events: [{ key: "r1", json }], after: "start", nextKey: 2, start: null }, start);
}

/**
 * R31: the order a starting table's series, SAFEs and notes were issued in, as its import gave it, kept to what the
 * table holds now. One taken out drops out. A series added counts as issued before every SAFE and note, and a SAFE or
 * note added after everything: what the engine reads with no order given. Without one given, there's none to keep.
 */
export function issueOrder(given: unknown, table: Json): string[] | undefined {
  if (!Array.isArray(given)) return undefined;
  const series = ((table.securities as Json[] | undefined) ?? []).filter((s) => s.kind === "preferred").map((s) => String(s.id));
  const convertibles = [...((table.unconverted_safes as Json[] | undefined) ?? []), ...((table.unconverted_notes as Json[] | undefined) ?? [])].map((x) => String(x.id));
  const now = new Set([...series, ...convertibles]);
  const kept = given.map(String).filter((id) => now.has(id));
  return [...series.filter((id) => !kept.includes(id)), ...kept, ...convertibles.filter((id) => !kept.includes(id))];
}

// ---------- building ----------

/** What a typed field becomes for the engine, by where it is in an event. Blank means not given. */
function normalise(path: string, value: unknown): unknown {
  if (typeof value !== "string") return value;
  if (value.trim() === "") return null;
  const field = path.replace(/\[\d+\]/g, "[]");
  if (/(^|\.)(shares)$/.test(field)) return shareText(value);
  if (/(^|\.)(percent|pool_target_unissued_percent_post)$/.test(field)) return percentText(value);
  if (/(^|\.)(preference_multiple|cap_multiple|repayment_multiple)$/.test(field)) return multipleText(value);
  // A price per share (R32) as amounts are typed: "$2.70" is 2.7, and a fraction such as "3/2" stays exact (C1).
  if (/(^|\.)(pre_money|price_per_share|amount|purchase_amount|post_money_cap|pre_money_cap|principal|valuation_cap|offered_amount|strike)$/.test(field)) return moneyText(value);
  return value.trim();
}

/**
 * A ledger event's fields as typed (11j2b1): a blank field is left out, as not given; a number keeps its places, only
 * "$", commas and spaces taken out ("$1,000.50" is "1000.50", "0.300000" stays); anything else is trimmed.
 */
export function asTypedAll(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(asTypedAll);
  if (value && typeof value === "object") {
    const out: Json = {};
    for (const [k, v] of Object.entries(value)) {
      const typed = asTypedAll(v);
      if (typed !== null || v === null) out[k] = typed;
    }
    return out;
  }
  if (typeof value !== "string") return value;
  if (value.trim() === "") return null;
  return /^\s*\$?\s*-?[\d,]*\.?\d+\s*$|^\s*\$?[\d,]+\.?\s*$/.test(value) ? value.replace(/[$,\s]/g, "") : value.trim();
}

/**
 * P9 (11j2c1): a number the file gave as a JSON number, retyped to the same, as typed: the number, as the file had it.
 * "2,500,000" retyped where the file had 2500000 is 2500000 again; "2500001" is "2500001".
 */
function keepLoadedNumbers(typed: unknown, loaded: unknown): unknown {
  if (typeof loaded === "number" && typeof typed === "string") return asTypedAll(typed) === String(loaded) ? loaded : typed;
  if (Array.isArray(typed)) return typed.map((t, i) => keepLoadedNumbers(t, Array.isArray(loaded) ? loaded[i] : undefined));
  if (typed && typeof typed === "object" && loaded && typeof loaded === "object" && !Array.isArray(loaded)) {
    return Object.fromEntries(Object.entries(typed).map(([k, v]) => [k, keepLoadedNumbers(v, (loaded as Json)[k])]));
  }
  return typed;
}

/** Every string in the event, normalised by its path. */
function normaliseAll(value: unknown, path: string): unknown {
  if (Array.isArray(value)) return value.map((v, i) => normaliseAll(v, `${path}[${i}]`));
  if (value && typeof value === "object") {
    const out: Json = {};
    for (const [k, v] of Object.entries(value)) {
      // The pay-to-play ratios are keyed by series id, not field names.
      out[k] = path.endsWith("conversion_ratio") ? normalise("conversion_ratio", v) : normaliseAll(v, path ? `${path}.${k}` : k);
    }
    return out;
  }
  return normalise(path, value);
}

/**
 * The rounds as the engine reads them, and as a save writes them. A starting table's holders keep the ids its own
 * cap table gives them, and the holders added here get ids none of them has.
 */
/**
 * A holder's name by the id the record is built with (11k2): the file's, or one made from the name for a holder added on
 * the page, as `buildRounds` makes it. What a lot's or a SAFE's label says, as the engine names its holder by id.
 */
export function holderNamer(d: RoundsDraft): (id: string) => string {
  const start = d.start ? buildExit(d.start) : null;
  const startIds = start?.holderIds ?? new Map<string, string>();
  const ownIds = assignIds(d.holders.filter((h) => !h.fromStart), "holder", new Set(startIds.values()));
  const byId = new Map(d.holders.map((h) => [startIds.get(h.key) ?? ownIds.get(h.key) ?? h.fileId ?? h.key, h.name]));
  return (id) => byId.get(id) || id;
}

/** Each holder's key by the id the record is built with, as `holderNamer` finds their names: for the OCF export's answers (11n). */
export function holderKeyById(d: RoundsDraft): Map<string, string> {
  const start = d.start ? buildExit(d.start) : null;
  const startIds = start?.holderIds ?? new Map<string, string>();
  const ownIds = assignIds(d.holders.filter((h) => !h.fromStart), "holder", new Set(startIds.values()));
  return new Map(d.holders.map((h) => [startIds.get(h.key) ?? ownIds.get(h.key) ?? h.fileId ?? h.key, h.key]));
}

export function buildRounds(d: RoundsDraft): Rounds {
  const start = d.start ? buildExit(d.start) : null;
  const startIds = start?.holderIds ?? new Map<string, string>();
  const own = d.holders.filter((h) => !h.fromStart);
  const ownIds = assignIds(own, "holder", new Set(startIds.values()));
  const ids = new Map([...startIds, ...ownIds]);
  const kindOf = (key: string) => {
    const h = d.holders.find((x) => x.key === key);
    return h && "kind" in h ? { kind: h.kind } : {};
  };
  const holders = [
    ...(d.start?.holders ?? []).map((h) => ({ id: startIds.get(h.key)!, name: h.name.trim(), ...kindOf(h.key) })),
    ...own.map((h) => ({ id: ownIds.get(h.key)!, name: h.name.trim(), ...kindOf(h.key) })),
  ];
  const events = d.events.map((e) => {
    if (e.json.type === "start") {
      const { issue_order: given, ...rest } = e.json;
      const table = start?.json.cap_table ?? null;
      const order = table ? issueOrder(given, table) : undefined;
      return { ...(normaliseAll(rest, "") as Json), cap_table: table, ...(order ? { issue_order: order } : {}) };
    }
    // A ledger's own event with no form yet, exactly as loaded (11j2a): a round as recorded, a later closing.
    if (!ROUND_TYPES.has(String(e.json.type)) && !LEDGER_FORMS.has(String(e.json.type))) return structuredClone(e.json);
    // A number the file gave as a JSON number, retyped to the same, stays as the file had it (11j2c1, P9), on every
    // event's form since 11j2c2: an issue's or a grant's shares as a recorded round's.
    const typed = e.loaded ? (keepLoadedNumbers(e.json, e.loaded) as Json) : e.json;
    const withIds = mapEvent(typed, (k) => ids.get(String(k)) ?? k, asFraction);
    // A ledger event's numbers as typed (11j2b1): never rewritten, so their places are kept (L14).
    if (LEDGER_FORMS.has(String(e.json.type))) return asTypedAll(withIds) as Json;
    return normaliseAll(withIds, "") as Json;
  });
  const documents = documentsOf(d.events);
  // The purchases whose amounts an import worked out (12d1), by the lots the record is built with.
  const workedOut = Object.fromEntries(
    d.events.flatMap((e, i) => (e.amountsWorkedOut ? [[String(e.json.id), purchaseLots(events[i]!).filter((_, k) => e.amountsWorkedOut!.includes(k))] as const] : [])),
  );
  // The company record as typed on its card, its numbers without "$" and commas, as a ledger event's are (11j2b2).
  return {
    ...(d.company ? { company: asTypedAll(d.company) as Json } : {}), holders, ...(d.plan ? { plan: d.plan } : {}), events,
    ...(documents ? { documents } : {}),
    ...(Object.keys(workedOut).length > 0 ? { workedOutAmounts: workedOut } : {}),
    // The company's own papers (11k1), only when any is marked.
    ...(d.companyPapers && d.companyPapers.length > 0 ? { companyDocuments: d.companyPapers } : {}),
    // 11l1: as of Modeling's date, the last event on or before it (L2), so everything that names one names it.
    ...(d.asOf ? { asOf: d.asOf, after: String(events[lastOnOrBefore(events, d.asOf)]?.id ?? "") } : { after: d.after }),
  };
}

// ---------- edits ----------

/** An event's fields changed. A purchase whose amount an import worked out keeps its mark until the amount is retyped (12d1). */
export function setEvent(d: RoundsDraft, key: string, json: Json): RoundsDraft {
  return {
    ...d,
    events: d.events.map((e) => {
      if (e.key !== key) return e;
      const { amountsWorkedOut: marks, ...rest } = e;
      const kept = marks ? marksKept(marks, e.json, json) : [];
      return { ...rest, json, ...(kept.length > 0 ? { amountsWorkedOut: kept } : {}) };
    }),
  };
}

/**
 * "This is the amount in the papers" (12d2, P20): the founder has checked a purchase's worked-out amount against the
 * papers, and it's right as it stands. Its mark goes, and nothing else changes.
 */
export function confirmAmount(d: RoundsDraft, key: string, place: number): RoundsDraft {
  return {
    ...d,
    events: d.events.map((e) => {
      if (e.key !== key || !e.amountsWorkedOut) return e;
      const { amountsWorkedOut: marks, ...rest } = e;
      const left = marks.filter((i) => i !== place);
      return { ...rest, ...(left.length > 0 ? { amountsWorkedOut: left } : {}) };
    }),
  };
}

export function addHolder(d: RoundsDraft): RoundsDraft {
  return { ...d, holders: [...d.holders, { key: `r${d.nextKey}`, fileId: null, name: "New holder" }], nextKey: d.nextKey + 1 };
}

/** How many events name this holder: a holder still in an event can't be removed (M4j plan, answer 5). A starting table's holders are its own. */
export function eventsNaming(d: RoundsDraft, key: string): number {
  return d.events.filter((e) => {
    const list = LISTS[String(e.json.type)];
    // L9: a transfer names who it's to.
    if (e.json.holder === key || e.json.to === key) return true;
    return list != null && Array.isArray(e.json[list]) && (e.json[list] as Json[]).some((row) => row.holder === key);
  }).length;
}

/** The event whose cap table the payouts use follows the last event, unless an earlier one was chosen. */
function lastId(d: RoundsDraft): string {
  return String(d.events.at(-1)?.json.id ?? "");
}
function keepingAfter(before: RoundsDraft, next: RoundsDraft): RoundsDraft {
  // 11l1: as of Modeling's date, the event it starts after is worked out from the dates as the record is built.
  if (next.asOf) return next;
  const followed = before.after === lastId(before) || !next.events.some((e) => e.json.id === before.after);
  return followed ? { ...next, after: lastId(next) } : next;
}

export type EventType =
  | "issue" | "issue_percent" | "create_pool" | "grant_options" | "issue_warrants" | "safes" | "notes" | "priced_round"
  | "recorded_round" | "later_closing"
  | "plan_increase" | "exercise" | "cancel" | "reprice" | "repurchase" | "transfer" | "split" | "end_convertible" | "amend_safe";

/** What "Add an event" offers, in the order a company usually meets them. */
export const EVENT_TYPES: { type: EventType; label: string }[] = [
  { type: "issue", label: "Shares issued" },
  { type: "issue_percent", label: "Shares issued for a percentage of the company" },
  { type: "create_pool", label: "An option pool" },
  { type: "grant_options", label: "Options granted" },
  { type: "issue_warrants", label: "Warrants issued" },
  { type: "safes", label: "SAFEs" },
  { type: "notes", label: "Convertible notes" },
  { type: "priced_round", label: "A priced round" },
];

/** What the Ledger's "Add an event" offers beside them (11j2b1; L4 to L11): what happens between rounds. */
export const LEDGER_EVENT_TYPES: { type: EventType; label: string }[] = [
  // L13, L12 (11j2c1): a round that has closed, from its closing papers.
  { type: "recorded_round", label: "A priced round, recorded from its closing papers" },
  { type: "later_closing", label: "A later closing of a recorded round" },
  { type: "plan_increase", label: "The plan's reserve increased" },
  { type: "exercise", label: "Options or warrants exercised" },
  { type: "cancel", label: "Options or warrants cancelled, expired or forfeited" },
  { type: "reprice", label: "Options repriced" },
  { type: "repurchase", label: "Stock repurchased" },
  { type: "transfer", label: "Stock, warrants, a SAFE or a note transferred" },
  { type: "split", label: "A stock split" },
  { type: "end_convertible", label: "A SAFE or note repaid or cancelled" },
  { type: "amend_safe", label: "A SAFE amended" },
];

/** An id not yet used by any event, from a base: "safes", "safes_2". */
export function freshId(taken: Set<string>, base: string): string {
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;
  return id;
}

/**
 * A new event of a type, at the end, with its fields blank for the engine to
 * name until they're filled. A priced round's series is the letter after the last
 * "Series" named ("Series A Preferred", then B), with the most common terms: a 1x
 * non-participating preference and broad-based weighted-average
 * anti-dilution, SPEC's default. After a starting table it's the letter after
 * the last "Series" it has: Series B, after a Series A (R31). It ranks
 * alongside the most senior earlier series (M4j plan, answer 2), and its
 * series from SAFEs and notes with it (R28). `before` is the cap table after
 * the last event, as last built: its seniority, its classes, and its common
 * stock, which a new issue of common adds to.
 */
export function addEvent(d: RoundsDraft, type: EventType, before: CapTable | null): RoundsDraft {
  const key = `r${d.nextKey}`;
  const ids = new Set(d.events.map((e) => String(e.json.id)));
  const seniority = before?.seniority ?? [];
  // 11l3, item 1: every holder, class or series a new event names starts unchosen, "Choose one", never the first one listed.
  const holder = "";
  const builtCommon = before?.securities.find((s) => s.kind === "common");
  const common =
    d.events.map((e) => e.json.security as Json | undefined).find((s) => s?.kind === "common") ??
    (builtCommon ? { id: builtCommon.id, name: builtCommon.name, kind: "common" } : { id: "common", name: "Common Stock", kind: "common" });
  const rows = (id: string) => ({ id, holder });
  let json: Json;
  if (type === "priced_round" || type === "recorded_round") {
    const typed = d.events.flatMap((e) => ((e.json.series as Json | undefined)?.id ? [e.json.series as Json] : []));
    const classes = new Set([...typed.map((x) => String(x.id)), ...(before?.securities ?? []).map((x) => x.id)]);
    const named = [...typed.map((x) => String(x.name ?? "")), ...(before?.securities ?? []).filter((x) => x.kind === "preferred").map((x) => x.name)];
    const lettered = named.map((n) => /^Series ([A-Z])\b/.exec(n)?.[1]).filter((l): l is string => l != null).map((l) => l.charCodeAt(0) - 65);
    // From the 11k2 review (item 6): the letter after the last "Series X" this part names, its events' series and the
    // table it builds on, or Series A when it names none. Rounds aren't counted: a Seed is no Series A, and Millrace's
    // Seed, Series A and Series B are followed by Series C, on the Ledger as in Modeling.
    const next = lettered.length === 0 ? 0 : Math.max(...lettered) + 1;
    const letter = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[next] ?? String(next + 1);
    const series = freshId(new Set([...classes, ...ids]), `series_${letter.toLowerCase()}`);
    const newSeries = { id: series, name: `Series ${letter} Preferred`, kind: "preferred", preference_multiple: "1", participation: "non_participating", cap_multiple: null, anti_dilution: "broad_based" };
    const ranked = seniority.length === 0 ? [[series]] : [[series, ...seniority[0]!], ...seniority.slice(1)];
    // L13 (11j2c1): a round as its closing papers record it. The SAFEs and notes outstanding before it are listed, to
    // convert into its series, each count blank for the papers: one that didn't convert is taken out.
    const recorded: Json = {
      id: series,
      date: "",
      type,
      series: newSeries,
      price_per_share: "",
      purchases: [{ holder, amount: "", shares: "" }],
      conversions: [
        ...(before?.unconvertedSafes ?? []).map((f) => ({ safe: f.id, shares: "", series })),
        ...(before?.unconvertedNotes ?? []).map((n) => ({ note: n.id, shares: "", series })),
      ],
      seniority: ranked,
    };
    json = type === "recorded_round" ? recorded : {
      id: series,
      date: "",
      type,
      series: newSeries,
      pre_money: "",
      investments: [{ holder, amount: "" }],
      pool_target_unissued_percent_post: "",
      seniority: ranked,
      // A new round converts the notes still outstanding, as it does the SAFEs (M5k review). The engine's
      // default, for a round that doesn't say, stays not converting them (C14).
      convert_notes: true,
    };
  } else {
    const id = freshId(
      ids,
      {
        issue: "issue", issue_percent: "issue_percent", create_pool: "option_pool", grant_options: "grants", issue_warrants: "warrants", safes: "safes", notes: "notes",
        plan_increase: "plan_increase", exercise: "exercise", cancel: "cancel", reprice: "reprice", repurchase: "repurchase", transfer: "transfer", split: "split",
        end_convertible: "ended", amend_safe: "amended", later_closing: "later_closing",
      }[type],
    );
    // L12: a later closing of the last round recorded before it.
    const lastRecorded = [...d.events].reverse().find((e) => e.json.type === "recorded_round");
    const fresh: Record<Exclude<EventType, "priced_round" | "recorded_round">, Json> = {
      issue: { security: common, issues: [{ holder, shares: "" }] },
      issue_percent: { security: common, holder, percent: "" },
      create_pool: { percent: "" },
      grant_options: { grants: [{ holder, shares: "", strike: "" }] },
      // C15: common or a series, chosen (11l3, item 1).
      issue_warrants: { warrants: [{ holder, shares: "", strike: "", underlying: "" }] },
      safes: { safes: [{ ...rows(`${id}_1`), purchase_amount: "", post_money_cap: "", discount: "" }] },
      notes: {
        notes: [
          {
            ...rows(`${id}_1`), principal: "", interest_rate: "", interest_method: "simple", issue_date: "", valuation_cap: "",
            cap_type: "pre_money", conversion_base: "with_pool", discount: "", repayment_multiple: "1",
          },
        ],
      },
      // The ledger's own (11j2b1): the lot, SAFE or note each names is chosen on its form, from those open before it.
      plan_increase: { shares_reserved: "" },
      exercise: { lot: "", shares: "", new_lot: "" },
      cancel: { lot: "", shares: "", reason: "cancelled" },
      reprice: { lot: "", strike: "" },
      repurchase: { lot: "", shares: "", price_paid: "" },
      transfer: { lot: "", shares: "", to: holder, new_lot: "" },
      split: { security: "", ratio: "" },
      end_convertible: { safe: "", reason: "repaid" },
      amend_safe: { safe: "", post_money_cap: "" },
      later_closing: { round: String(lastRecorded?.json.id ?? ""), purchases: [{ holder, amount: "", shares: "" }] },
    };
    json = { id, date: "", type, ...fresh[type] };
  }
  return keepingAfter(d, { ...d, events: [...d.events, { key, json }], nextKey: d.nextKey + 1 });
}

/**
 * An event added at the end, with the holders it names that the events don't have yet (11j2c2): Modeling's start
 * follows it, as "Add an event" does, when it followed the last event.
 */
export function appendEvent(d: RoundsDraft, event: Omit<EventDraft, "key">, holders: RoundsHolder[]): { draft: RoundsDraft; key: string } {
  const key = `r${d.nextKey + holders.length}`;
  const next = { ...d, holders: [...d.holders, ...holders], events: [...d.events, { ...event, key }], nextKey: d.nextKey + holders.length + 1 };
  return { draft: keepingAfter(d, next), key };
}

/**
 * L2 (11k1): an event entered in the setup goes where its date puts it, after every event dated on or before it, a
 * starting table always first. One with no date stays where it is. Modeling's start follows the last event, as it does.
 */
export function placeByDate(d: RoundsDraft, key: string): RoundsDraft {
  const at = d.events.findIndex((e) => e.key === key);
  const event = d.events[at];
  const date = event?.json.date;
  if (!event || typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return d;
  const others = d.events.filter((e) => e.key !== key);
  let to = 0;
  others.forEach((e, i) => {
    const on = e.json.date;
    if (e.json.type === "start" || (typeof on === "string" && on !== "" && on <= date)) to = i + 1;
  });
  if (to === at) return d;
  return keepingAfter(d, { ...d, events: [...others.slice(0, to), event, ...others.slice(to)] });
}

/** A starting table stays first, and stays: dropping it is "Edit the cap table directly", which drops every event. */
const isStart = (e: EventDraft | undefined) => e?.json.type === "start";

export function removeEvent(d: RoundsDraft, key: string): RoundsDraft {
  if (isStart(d.events.find((e) => e.key === key))) return d;
  return keepingAfter(d, { ...d, events: d.events.filter((e) => e.key !== key) });
}

/** Moves an event one place earlier (-1) or later (+1), never past a starting table. */
export function moveEvent(d: RoundsDraft, key: string, by: -1 | 1): RoundsDraft {
  const at = d.events.findIndex((e) => e.key === key);
  const to = at + by;
  if (at < 0 || to < 0 || to >= d.events.length || isStart(d.events[at]) || isStart(d.events[to])) return d;
  const events = [...d.events];
  [events[at], events[to]] = [events[to]!, events[at]!];
  return keepingAfter(d, { ...d, events });
}

// ---------- SAFEs and notes, as typed ----------

/** A SAFE or note one event creates, or a starting table holds, and the priced round that converts it, as the events are typed. */
export interface Convertible {
  kind: "safe" | "note";
  /** Its id, as typed or loaded. */
  id: string;
  /** The event that creates it, by key, and its line there: for a starting table, its line among the table's SAFEs or notes. */
  event: string;
  row: number;
  /** Its holder, by editor key. */
  holder: string;
  /** The priced round that converts it, by key; null if none does. In a ledger, the round as recorded that converts it, or the event that ends it. */
  convertedBy: string | null;
  /** That event ends it rather than converting it: a ledger's `end_convertible` (L11). */
  ends?: boolean;
}

/**
 * Every SAFE and note the events create, in order, each with the round that
 * converts it. As the engine builds them: a priced round converts every SAFE
 * still outstanding unless it says not to (`convert_safes`, default true),
 * and every note still outstanding only when it says so (`convert_notes`,
 * default false; R23, C14). What no round converts is outstanding at a sale
 * (C8, C9). In a ledger (11j2a), a round as recorded converts the ones its
 * conversions name (L13), and `end_convertible` ends one (L11).
 */
export function convertibles(d: RoundsDraft): Convertible[] {
  const found: Convertible[] = [];
  for (const e of d.events) {
    const type = e.json.type;
    // R31: a starting table's SAFEs and notes are outstanding from the start.
    if (type === "start" && d.start) {
      d.start.safes.forEach((f, i) => found.push({ kind: "safe", id: f.fileId ?? f.key, event: e.key, row: i, holder: f.holder, convertedBy: null }));
      d.start.notes.forEach((n, i) => found.push({ kind: "note", id: n.fileId ?? n.key, event: e.key, row: i, holder: n.holder, convertedBy: null }));
    }
    if (type === "safes" || type === "notes") {
      const rows = (e.json[type] as Json[] | undefined) ?? [];
      rows.forEach((row, i) =>
        found.push({ kind: type === "safes" ? "safe" : "note", id: String(row.id ?? ""), event: e.key, row: i, holder: String(row.holder ?? ""), convertedBy: null }),
      );
    }
    if (type === "priced_round") {
      const converts = { safe: e.json.convert_safes !== false, note: e.json.convert_notes === true };
      for (const c of found) if (c.convertedBy === null && converts[c.kind]) c.convertedBy = e.key;
    }
    // A ledger's round as recorded converts the SAFEs and notes its conversions name, and only those (L13; 11j2a).
    if (type === "recorded_round") {
      const named = new Set(((e.json.conversions as Json[] | undefined) ?? []).map((x) => (x.safe != null ? `safe:${String(x.safe)}` : `note:${String(x.note)}`)));
      for (const c of found) if (c.convertedBy === null && named.has(`${c.kind}:${c.id}`)) c.convertedBy = e.key;
    }
    // A ledger's end_convertible ends the one it names: repaid or cancelled, it converts into nothing (L11; 11j2a).
    if (type === "end_convertible") {
      const ended = e.json.safe != null ? `safe:${String(e.json.safe)}` : `note:${String(e.json.note)}`;
      for (const c of found) {
        if (c.convertedBy === null && `${c.kind}:${c.id}` === ended) {
          c.convertedBy = e.key;
          c.ends = true;
        }
      }
    }
  }
  return found;
}

/** The SAFEs and notes still outstanding just before an event: created earlier, and not converted by an earlier round. */
export function outstandingBefore(d: RoundsDraft, eventKey: string): Convertible[] {
  const at = (key: string | null) => (key === null ? Infinity : d.events.findIndex((e) => e.key === key));
  const here = at(eventKey);
  return convertibles(d).filter((c) => at(c.event) < here && at(c.convertedBy) >= here);
}

/**
 * The anti-dilution of the preferred series issued before an event, as typed:
 * by a priced round's new series, or an issue of preferred stock. A round's
 * series from SAFEs and notes carry its terms, so they add nothing new.
 */
export function antiDilutionBefore(d: RoundsDraft, eventKey: string): Set<string> {
  const rules = new Set<string>();
  for (const e of d.events) {
    if (e.key === eventKey) break;
    // R31: a starting table's series, as typed on the Cap table tab.
    if (e.json.type === "start") for (const s of d.start?.securities ?? []) if (s.kind === "preferred" && s.antiDilution && s.antiDilution !== "none") rules.add(s.antiDilution);
    const s = (e.json.series ?? e.json.security) as Json | undefined;
    if (s?.kind === "preferred" && typeof s.anti_dilution === "string" && s.anti_dilution !== "none") rules.add(s.anti_dilution);
  }
  return rules;
}

/**
 * The SAFEs and notes still outstanding at the sale: those on the cap table
 * the payouts use, after the event they name (C2). Each says why: no later
 * round converts it, or the round that does comes after that cap table.
 */
export function outstandingAtSale(d: RoundsDraft): Convertible[] {
  const at = (key: string | null) => (key === null ? Infinity : d.events.findIndex((e) => e.key === key));
  const sale = d.events.findIndex((e) => String(e.json.id) === d.after);
  return convertibles(d).filter((c) => at(c.event) <= sale && at(c.convertedBy) > sale);
}

/** A company with one holder and one issue of common stock, to build from (M4k). */
export function blankRounds(): Rounds {
  return {
    holders: [{ id: "founder", name: "Founder" }],
    events: [
      { id: "founding", date: null, type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ holder: "founder", shares: "10000000" }] },
    ],
    after: "founding",
  };
}

/** What an event is called before the engine has built it: the Rounds tab's titles, from the event as typed. */
export function draftTitle(json: Json): string {
  const items = (key: string) => ((json[key] as unknown[] | undefined) ?? []).length;
  switch (json.type) {
    case "start":
      return "The cap table it starts from";
    case "issue":
    case "issue_percent":
      return `${String((json.security as Json | undefined)?.name ?? "Stock")} issued`;
    case "create_pool":
      return "Option pool created";
    case "grant_options":
      return "Options granted";
    case "issue_warrants":
      return "Warrants issued";
    case "safes":
      return items("safes") === 1 ? "A SAFE" : "SAFEs";
    case "notes":
      return items("notes") === 1 ? "A convertible note" : "Convertible notes";
    case "priced_round":
      return `${String((json.series as Json | undefined)?.name ?? "A new series")}, a priced round`;
    // The ledger's own events (11j2a), until the engine has built them.
    case "plan_increase":
      return "Plan reserve increased";
    case "exercise":
      return "Exercised";
    case "cancel":
      return "Cancelled";
    case "reprice":
      return "Options repriced";
    case "repurchase":
      return "Stock repurchased";
    case "transfer":
      return "Transferred";
    case "split":
      return "Stock split";
    case "end_convertible":
      return json.safe != null ? "A SAFE ended" : "A convertible note ended";
    case "amend_safe":
      return "A SAFE amended";
    case "recorded_round":
      return `${String((json.series as Json | undefined)?.name ?? json.series ?? "A series")}, recorded as issued`;
    // L12: named by its round's series where the events give it (eventTitle).
    case "later_closing":
      return "A later closing";
    default:
      return String(json.type);
  }
}

/** An event's title as the record's events name it (11j2c1): a later closing by its round's series. */
export function eventTitle(d: RoundsDraft, json: Json): string {
  // 11k2: the record's first plan's reserve is the plan's adoption (L4), as the Equity plan card and step 3 call it.
  if (json.type === "plan_increase") return d.events.find((e) => e.json.type === "plan_increase")?.json === json ? "Plan adopted" : draftTitle(json);
  if (json.type !== "later_closing") return draftTitle(json);
  const round = d.events.find((e) => e.json.id === json.round && e.json.type === "recorded_round");
  const name = (round?.json.series as Json | undefined)?.name;
  return name ? `${String(name)}, a later closing` : draftTitle(json);
}

// ---------- where the engine's message goes ----------

type Path = (string | number)[];

/** "investments[0].amount" → ["investments", 0, "amount"]. */
const parse = (path: string): Path => path.split(/\.|\[(\d+)\]/).filter((p) => p !== undefined && p !== "").map((p) => (/^\d+$/.test(p) ? Number(p) : p));

export function getIn(json: unknown, path: string): unknown {
  return parse(path).reduce<unknown>((v, k) => (v == null ? undefined : (v as Record<string | number, unknown>)[k]), json);
}

/** The event with one value changed, everything else as it was. null removes the field. */
export function setIn(json: Json, path: string, value: unknown): Json {
  const keys = parse(path);
  const set = (node: unknown, i: number): unknown => {
    const k = keys[i]!;
    const copy = (Array.isArray(node) ? [...node] : { ...(node as object) }) as Record<string | number, unknown>;
    if (i === keys.length - 1) {
      if (value === null && !Array.isArray(copy)) delete copy[k];
      else copy[k] = value;
    } else {
      copy[k] = set(copy[k] ?? (typeof keys[i + 1] === "number" ? [] : {}), i + 1);
    }
    return copy;
  };
  return set(json, 0) as Json;
}

/**
 * When the engine names a blank field, every other field it also needs filled, so a new event's blanks are all known at
 * once (M4 review's polish item), and since 11l3 every blank in the record or the trial events, whichever event it's in,
 * so the banner can name each (item 2). The engine names one problem at a time, and many blank fields are fine (no cap,
 * no top-up), so the page doesn't guess: it fills each named blank with a stand-in, in a copy only it sees, and asks
 * again, until the engine names something else. Each field found is one the engine itself says can't be blank.
 *
 * Where the engine's ledger, past the blanks, refuses the event they're in as a whole (`then`), as L10 refuses a split
 * with options outstanding whatever its ratio (item 10), that's the event's problem, said first: no number typed in it
 * would help. A refusal of a field, of another event, or anything but the ledger's refusal isn't: a stand-in could
 * have caused it.
 */
export function otherBlanks(
  d: RoundsDraft, rounds: Rounds, first: RoundsProblem, path: string, ask: (r: Rounds) => { path: string; message: string; refusal?: boolean } | null,
): { blanks: Blank[]; then: RoundsProblem | null } {
  const found: Blank[] = [];
  let current = rounds;
  let at = path;
  for (let i = 0; i < 60; i++) {
    // R32: a round given by its price, left blank, is named by its pre-money (`locate`): it's the price that stands in.
    const priced = /^(inputs\.events\[\d+\])\.pre_money$/.exec(at);
    const target = priced && getIn(current, `${priced[1]!.replace(/^inputs\./, "")}.price_per_share`) !== undefined ? `${priced[1]}.price_per_share` : at;
    const value = standIn(current, target);
    if (value === undefined) break;
    current = setIn(current as unknown as Json, target.replace(/^inputs\./, ""), value) as unknown as Rounds;
    const next = ask(current);
    if (!next || next.path === at) break;
    const problem = locate(d, next.path, next.message);
    if (!problem.blank) {
      const own = next.refusal ? /^inputs\.events\[(\d+)\]$/.exec(next.path) : null;
      const event = own ? d.events[Number(own[1])]?.key : undefined;
      const blankHere = event !== undefined && (event === first.event || found.some((f) => f.event === event));
      return { blanks: found, then: blankHere ? problem : null };
    }
    found.push({ event: problem.event, fields: problem.fields, name: problem.name ?? null });
    at = next.path;
  }
  return { blanks: found, then: null };
}

/** The kinds of lot each ledger event acts on (L5 to L9), as its form lists them. */
const LOT_KINDS: Record<string, string[]> = {
  exercise: ["option", "warrant"],
  cancel: ["option", "warrant"],
  reprice: ["option"],
  repurchase: ["common", "preferred"],
  transfer: ["common", "preferred", "warrant"],
};

/**
 * A value the engine reads as filled, for a blank at `path` in the record or the trial events (11l3, item 2), so it can
 * be asked what else is blank; undefined where none can stand in. Each is the plainest that passes: a holder the record
 * has, a lot or SAFE open before the event, a date no earlier than the events before it (L2), 1 for a number.
 */
export function standIn(rounds: Rounds, path: string): unknown {
  const m = /^inputs\.(.+)$/.exec(path);
  if (!m) return undefined;
  const sub = m[1]!;
  const key = /([a-z_]+)$/.exec(sub)?.[1] ?? "";
  const ev = /^events\[(\d+)\]/.exec(sub);
  const n = ev ? Number(ev[1]) : -1;
  const event = n >= 0 ? (rounds.events[n] as Json | undefined) : undefined;
  if (key === "holder" || key === "to") return rounds.holders[0] ? String(rounds.holders[0].id) : undefined;
  if (key === "date" && ev && /^events\[\d+\]\.date$/.test(sub)) {
    const dates = rounds.events.slice(0, n).map((e) => (e as Json).date).filter((x): x is string => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x));
    return dates.sort().at(-1) ?? "2000-01-01";
  }
  if (/date$|^issued$/.test(key)) return "2000-01-01";
  if (key === "underlying") return "common";
  // What's open before a ledger event, by the engine's ledger on the events before it.
  const open = () => {
    try {
      const before = buildLedger(ledgerInput({ ...rounds, events: rounds.events.slice(0, n) }), "inputs");
      return before;
    } catch {
      return null;
    }
  };
  if (event && key === "lot" && /^events\[\d+\]\.lot$/.test(sub)) {
    const kinds = LOT_KINDS[String(event.type)] ?? [];
    const tables = open();
    if (!tables) return undefined;
    const lots = new Map<string, { open: boolean; kind: string }>();
    for (const t of tables) {
      for (const mv of t.movements) {
        if (mv.kind !== "lot") continue;
        lots.set(mv.lot, { open: mv.after.gt(0), kind: t.capTable.securities.find((x) => x.id === mv.security)?.kind ?? "common" });
      }
    }
    return [...lots].find(([, l]) => kinds.includes(l.kind) && l.open)?.[0];
  }
  if (event && (key === "safe" || key === "note") && /^events\[\d+\]\.(safe|note)$/.test(sub)) {
    const last = open()?.at(-1)?.capTable;
    const list = key === "safe" ? (last?.unconvertedSafes ?? []) : (last?.unconvertedNotes ?? []);
    return list[0]?.id;
  }
  if (event && key === "round") return rounds.events.slice(0, n).reverse().find((e) => (e as Json).type === "recorded_round")?.id;
  if (event && key === "security" && event.type === "split") {
    const last = open()?.at(-1)?.capTable;
    return last?.securities.find((x) => x.kind === "common")?.id;
  }
  if (key === "class" && /^company\.authorized\[\d+\]\.class$/.test(sub)) {
    try {
      const tables = buildLedger(ledgerInput({ ...rounds, company: { ...(rounds.company ?? {}), authorized: [] } }), "inputs");
      return tables.at(-1)?.capTable.securities.find((x) => x.kind === "common" || x.kind === "preferred")?.id;
    } catch {
      return undefined;
    }
  }
  if (key === "name" || key === "label" || key === "legal_name" || key === "state") return "Stand-in";
  // A pre-money as large as a price of 1 is small, so the new money never crowds out the shares before it.
  if (key === "pre_money") return "1000000000000";
  return "1";
}

/** The DOM id of an event's field: "investments[0].amount" in event r12 → "ev-r12-investments-0-amount". */
export function eventFieldId(eventKey: string, path: string): string {
  return `ev-${eventKey}-${path.replace(/\[(\d+)\]/g, "-$1").replace(/\./g, "-")}`;
}

export const holderFieldId = (key: string) => `rounds-holder-${key}`;
/** The DOM id of a field on the Company or Equity plan card (11j2b2): "authorized[0].shares" → "company-authorized-0-shares". */
export const recordFieldId = (card: "company" | "plan", path: string) => `${card}-${path.replace(/\[(\d+)\]/g, "-$1").replace(/\./g, "-")}`;

/** A class's name, by its id, as the record's events give it: an issue's class, a round's series, the starting table's. */
function classNameIn(d: RoundsDraft, id: string): string | null {
  if (!id) return null;
  for (const e of d.events) {
    for (const s of [e.json.security, e.json.series]) {
      if (s && typeof s === "object" && String((s as Json).id) === id && (s as Json).name) return String((s as Json).name);
    }
  }
  const start = d.start ? buildExit(d.start) : null;
  const fromStart = (start?.json.cap_table.securities as Json[] | undefined)?.find((s) => String(s.id) === id)?.name;
  return fromStart ? String(fromStart) : id === "common" ? "Common Stock" : id;
}

/** What the page calls a field of the company record or the plan, in a blank field's message. */
function recordFieldName(d: RoundsDraft, card: string, path: string): string | null {
  // 11l3, item 2: a class's shares authorized, by its class once one is chosen: "Common Stock's shares authorized".
  const row = /^authorized\[(\d+)\]\.shares$/.exec(path);
  if (card === "company" && row) {
    const cls = classNameIn(d, String(((d.company?.authorized as Json[] | undefined)?.[Number(row[1])] ?? {}).class ?? ""));
    if (cls) return `${possessive(cls)} shares authorized`;
  }
  const field = path.replace(/\[\d+\]/g, "[]");
  const names: Record<string, string> = {
    "company.legal_name": "the company's legal name",
    "company.state": "the company's state",
    "company.incorporated": "the date of incorporation",
    "company.par_value": "the par value",
    "company.authorized[].class": "the class authorized",
    "company.authorized[].shares": "the shares authorized",
    "plan.id": "the plan's id",
    "plan.name": "the plan's name",
  };
  return names[`${card}.${field}`] ?? null;
}

/** A field the engine needs filled (11l3, item 2): its event, by key, the field and those above it, and its name. */
export interface Blank {
  event: string | null;
  fields: string[];
  name: string | null;
}

export interface RoundsProblem {
  /** What the page shows: the engine's words, without the path or assumption codes. */
  message: string;
  /** The event it's in, by key, or null when it names no event. */
  event: string | null;
  /** The field it names, and the fields above it, nearest first: the page marks the first one it shows. */
  fields: string[];
  /**
   * When it's a blank field: every other field the engine also needs filled, in the record or the trial events, each
   * with its event and name (11l3, item 2). Kept beside a refusal of the event they're in, too (item 10).
   */
  blanks?: Blank[];
  /** A blank field's name, as its message says it: "Series C Preferred's pre-money valuation". */
  name?: string | null;
  /** In the starting table (R31): its fields are the Cap table tab's, where it's edited. */
  onTable?: boolean;
  /** A field left blank: the message names it (05e). */
  blank?: boolean;
}

/**
 * The message for one field, by its DOM id: the problem's own where it names the field, or a blank's (11l3, item 2),
 * named, where the field is one of the other blanks found. The field shows a blank's only once it's been left (fields.tsx).
 */
export function problemAt(problem: RoundsProblem | null, id: string): string | null {
  if (!problem) return null;
  if (problem.fields.includes(id)) return problem.message;
  const blank = problem.blanks?.find((b) => b.fields[0] === id) ?? problem.blanks?.find((b) => b.fields.includes(id));
  return blank ? blankMessage(blank.name) : null;
}

/** Whether the problem is only blanks still to fill in: what's left to finish, not a mistake (11l3, item 2). */
export const onlyBlanks = (problem: RoundsProblem | null): boolean => problem?.blank === true;

/** "Series C Preferred's pre-money valuation, investor 1 and …": every blank still to fill in, each named. */
export const blanksText = (problem: RoundsProblem): string => finishList((problem.blanks ?? [{ event: problem.event, fields: problem.fields, name: problem.name ?? null }]).map((b) => b.name));

/** Where an engine error about the rounds belongs. */
export function locate(d: RoundsDraft, path: string, message: string): RoundsProblem {
  const detail = namingEvents(d, message.startsWith(`${path}: `) ? message.slice(path.length + 2) : message);
  // A field left blank reaches the engine as nothing at all; say so plainly.
  // A ledger event's blank field is left out (11j2b1), so the engine finds it undefined rather than null (11j2c1).
  const blank = /^expected an exact number as a string, got (null|undefined)$|^expected a non-empty string$/.test(detail);
  // A blank field is named, wherever the message shows (05e), and its name kept for the list of what's left (11l3).
  const said = (name: () => string | null): Pick<RoundsProblem, "message" | "blank" | "name"> => {
    if (!blank) return { message: detail.charAt(0).toUpperCase() + detail.slice(1) };
    const named = name();
    return { message: blankMessage(named), blank, name: named };
  };
  // L1, L4: the company record and the plan, on their cards (11j2b2), named in no event.
  const card = /^inputs\.(company|plan)(?:\.(.+))?$/.exec(path);
  if (card) {
    const at = card[2] ?? "";
    // 11n2, item 3: where the record adopts the plan in an event, what the plan still needs is listed together, as
    // what's left to finish. On the Equity plan card alone, its question's words show until it's answered (11j2b2).
    const adopting = card[1] === "plan" && (blank || at === "returns_to_pool") ? planBlanks(d) : null;
    if (adopting && adopting.length > 0) return listed(adopting);
    return { ...said(() => recordFieldName(d, card[1]!, at)), event: null, fields: at ? [recordFieldId(card[1] as "company" | "plan", at)] : [] };
  }
  const holder = /^inputs\.holders\[(\d+)\]/.exec(path);
  if (holder) {
    return { ...said(() => `holder ${possessive(Number(holder[1]) + 1)} name`), event: null, fields: [holderFieldId(d.holders[Number(holder[1])]?.key ?? "")] };
  }
  // R31: the starting table's fields are the Cap table tab's, found as that tab finds its own.
  const table = /^inputs\.events\[(\d+)\]\.cap_table(.*)$/.exec(path);
  const start = table ? d.events[Number(table[1])] : undefined;
  if (table && start && d.start) {
    const built = buildExit(d.start);
    const field = fieldForPath(built.fields, `exit.cap_table${table[2]}`);
    return { ...said(() => exitFieldName(built.json, `exit.cap_table${table[2]}`)), event: start.key, fields: field ? [field] : [], onTable: true };
  }
  // X19's refusal names each SAFE, on no one event: it's the SAFEs together, so it needs no path to be found.
  if (path === "exit.cap_table_after_event.unconverted_safes" && detail.includes("would own the whole company")) return { message: detail, event: null, fields: [] };
  const m = /^inputs\.events\[(\d+)\]\.?(.*)$/.exec(path);
  const event = m ? d.events[Number(m[1])] : undefined;
  // L4 (from the 11k1c review): a plan's reserve with no plan yet is asked for the plan on its own form, or in the
  // setup's step 3, so the page says that, in its words, rather than the engine's.
  // 11n2, item 3: they're blanks, listed as what's left to finish (11l3, item 2): the plan's name, its question and its shares.
  if (event?.json.type === "plan_increase" && /needs the ledger's plan, and none is given/.test(detail)) {
    return listed(planBlanks(d, event) ?? [{ event: event.key, fields: [recordFieldId("plan", "name")], name: "the plan's name" }]);
  }
  if (!m || !event) {
    const s = said(() => null);
    return { ...s, message: withPath(path, s.message), event: null, fields: [] };
  }
  // R32: a round given by its price per share, left blank, reaches the engine as a round with neither, which it names
  // by its pre-money. The founder chose the price, so it's the price that's blank.
  if (m[2] === "pre_money" && event.json.type === "priced_round" && "price_per_share" in event.json) {
    const field = "price_per_share";
    const name = eventFieldName(d.holders, event.json, field);
    return { message: blankMessage(name), event: event.key, fields: [eventFieldId(event.key, field)], blank: true, name };
  }
  const fields: string[] = [];
  for (let p = m[2]!; p; p = p.replace(/(\.[^.[\]]+|\[\d+\])$/, "")) {
    fields.push(eventFieldId(event.key, p));
    if (!/(\.[^.[\]]+|\[\d+\])$/.test(p)) break;
  }
  const s = said(() => eventFieldName(d.holders, event.json, m[2]!));
  // 11l3, item 7: a problem with one line of an event, a grant's options say, names the line, by its field and in the
  // event's own problem line, where the engine's words alone don't say which: "Lena Fischer's options: share counts
  // must be whole and not negative."
  const line = /^[a-z_]+\[\d+\]\.[a-z_]+$/.test(m[2]!) ? eventFieldName(d.holders, event.json, m[2]!) : null;
  const holderName = line ? (/^(.+?)'s? /.exec(line)?.[1] ?? "") : "";
  if (!blank && line && !(holderName && detail.includes(holderName))) {
    return { message: `${line.charAt(0).toUpperCase()}${line.slice(1)}: ${detail}`, event: event.key, fields };
  }
  return { ...s, event: event.key, fields };
}

/**
 * From the 11l1 review, item 4: where the engine's refusal names an event by its id, the page names it as the Ledger
 * does, "event 18, Transferred", on the event's card, on the Table and in step 8 alike. Only where the engine's words
 * name an event (L1, L2, L3, L4, L12): an id that's also a class's, as Quillfern's "seed" is, is left alone elsewhere.
 */
export function namingEvents(d: Pick<RoundsDraft, "events"> & { holders?: RoundsHolder[] }, text: string): string {
  let out = text;
  d.events.forEach((e, i) => {
    const id = String(e.json.id ?? "");
    if (!id) return;
    const named = `event ${i + 1}, ${eventTitle(d as RoundsDraft, e.json)}`;
    const at = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const end = "(?=[\\s:,.;)'(]|$)";
    out = out
      // L2: "… is before 2025-03-01, the date of transfer_t_u above it".
      .replace(new RegExp(`the date of ${at} above it`, "g"), `the date of ${named}, above it`)
      // L4: "the plan's shares are reserved by plan_adopted:", "the pool is set by option_pool's create_pool:".
      .replace(new RegExp(`reserved by ${at}${end}`, "g"), `reserved by ${named}`)
      .replace(new RegExp(`set by ${possessive(at)} create_pool`, "g"), `set by ${named}`)
      // L3: "… is already a lot in this ledger, from first_grants:".
      .replace(new RegExp(`in this ledger, from ${at}${end}`, "g"), `in this ledger, from ${named}`)
      // L1: "… is no longer outstanding: it converted in seed", "it was repaid in repay_n".
      .replace(new RegExp(`(converted|was repaid|was cancelled) in ${at}${end}`, "g"), `$1 in ${named}`)
      // L12: "series_a isn't a recorded round".
      .replace(new RegExp(`^${at} isn't a recorded round`), `${named} isn't a recorded round`);
  });
  // 11n2, item 4: a SAFE or note named by its id, named as the page names one, "Angel S's SAFE, $100,000".
  for (const c of convertibleNames(d)) {
    const at = c.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const end = "(?=[\\s,.:;)']|$)( (?=[a-z]))?";
    out = out
      // "Noteholder N's note n1 is still outstanding" → "Noteholder N's note, $250,000, is still outstanding".
      .replace(new RegExp(`\\b${c.kind} ${at}${end}`, "g"), (_, more: string | undefined) => `${c.kind}${c.tail}${more ? ", " : ""}`)
      // "the amendment gives safe-1 a …", "safe-1 has a …", "safe-1 is no longer outstanding: …".
      .replace(new RegExp(`(^|gives )${at}${end}`, "g"), (_, lead: string, more: string | undefined) => `${lead}${c.label}${more ? ", " : ""}`);
  }
  // 11n2, item 7: dates as the page writes them, "Sep 30, 2023", as it names events for their ids.
  return pageDates(out);
}

/**
 * The record's SAFEs and notes as the page names them (11n2, item 4; P15, item 7): "Angel S's SAFE, $100,000", with its
 * id only where two would otherwise read the same. `tail` is what follows the kind: ", $100,000".
 */
function convertibleNames(d: Pick<RoundsDraft, "events"> & { holders?: RoundsHolder[] }): { id: string; kind: "SAFE" | "note"; label: string; tail: string }[] {
  if (!d.holders) return [];
  const holders = d.holders;
  const all = d.events.flatMap((e) => {
    const type = e.json.type;
    if (type !== "safes" && type !== "notes") return [];
    return ((e.json[type] as Json[] | undefined) ?? []).flatMap((row) => {
      const id = String(row.id ?? "");
      if (!id) return [];
      const kind: "SAFE" | "note" = type === "safes" ? "SAFE" : "note";
      const amount = parseDollars(String((type === "safes" ? row.purchase_amount : row.principal) ?? ""));
      const holder = holders.find((h) => h.key === row.holder)?.name ?? String(row.holder ?? "");
      return [{ id, kind, holder, amount: amount ? `, ${dollars(amount)}` : "" }];
    });
  });
  const same = (c: (typeof all)[number]) => all.filter((x) => x.kind === c.kind && x.holder === c.holder && x.amount === c.amount).length > 1;
  return all.map((c) => {
    const tail = `${c.amount}${same(c) ? ` (${c.id})` : ""}`;
    return { id: c.id, kind: c.kind, tail, label: `${possessive(c.holder)} ${c.kind}${tail}` };
  });
}

/**
 * 11n2, item 6: the field on its event's form a "Worth checking" note is about, by its DOM id, where there is one: a
 * recorded count by its lot, the plan's new total for the pool, an earlier series' recorded conversion price, the price
 * for the pre-money, a grant's shares past the pool, an undated event's date. Null where none is.
 */
export function warningFieldId(d: RoundsDraft, eventKey: string, w: { code: string; subject: string | null }): string | null {
  const ev = d.events.find((e) => e.key === eventKey);
  if (!ev) return null;
  const j = ev.json;
  const id = (path: string) => eventFieldId(eventKey, path);
  const keys = holderKeyById(d);
  // A line by its lot: the one the papers name, or spillpoint's, after the event and the holder, SAFE or note (L3).
  const lineOf = (list: string, by: (row: Json, rest: string) => boolean): number => {
    const rows = (j[list] as Json[] | undefined) ?? [];
    const named = rows.findIndex((r) => String(r.lot ?? "").trim() === w.subject);
    if (named >= 0) return named;
    const prefix = `${String(j.id)}:`;
    return w.subject?.startsWith(prefix) ? rows.findIndex((r) => !String(r.lot ?? "").trim() && by(r, w.subject!.slice(prefix.length))) : -1;
  };
  const byHolder = (r: Json, rest: string) => r.holder === keys.get(rest) || r.holder === rest;
  const byConvertible = (r: Json, rest: string) => String(r.safe ?? r.note ?? "") === rest;
  switch (w.code) {
    case "undated_event":
    case "later_closing_past_90_days":
      return id("date");
    case "conversion_price_without_anti_dilution":
      return w.subject ? id(`conversion_prices.${w.subject}`) : null;
    case "over_pool": {
      const g = lineOf("grants", byHolder);
      if (g >= 0) return id(`grants[${g}].shares`);
      const i = lineOf("issues", byHolder);
      return i >= 0 ? id(`issues[${i}].shares`) : null;
    }
    case "recorded_differs":
    case "conversion_preference_above_price": {
      if (w.subject === "pool") return id("plan_shares_reserved");
      const p = lineOf("purchases", byHolder);
      if (p >= 0) return id(`purchases[${p}].shares`);
      const c = lineOf("conversions", byConvertible);
      if (c >= 0) return id(`conversions[${c}].shares`);
      // The round's own series: its pre-money, which its price implies. An earlier series: its conversion price.
      if (w.subject && w.subject === (j.series as Json | undefined)?.id) return id("price_per_share");
      return w.subject ? id(`conversion_prices.${w.subject}`) : null;
    }
    default:
      return null;
  }
}

/**
 * 11n2, item 3: what a plan its adoption needs still lacks, each a blank on the adoption's card: the plan's name and its
 * question, on the Equity plan card's fields, and the adoption's shares. `adoption` is the event that adopts it, or the
 * record's first plan's reserve (L4); null where the record adopts no plan in an event.
 */
function planBlanks(d: RoundsDraft, adoption?: EventDraft): Blank[] | null {
  const event = adoption ?? d.events.find((e) => e.json.type === "plan_increase");
  if (!event) return null;
  const plan = d.plan as Json | undefined;
  const blanks: Blank[] = [];
  if (!String(plan?.name ?? "").trim()) blanks.push({ event: event.key, fields: [recordFieldId("plan", "name")], name: "the plan's name" });
  if (typeof plan?.returns_to_pool !== "boolean") blanks.push({ event: event.key, fields: [recordFieldId("plan", "returns_to_pool")], name: "whether cancelled grants go back to the pool" });
  if (String(event.json.shares_reserved ?? "").trim() === "") blanks.push({ event: event.key, fields: [eventFieldId(event.key, "shares_reserved")], name: "the plan's shares" });
  return blanks;
}

/** Blanks the page lists itself, as a problem: the first named in its message, every one listed (11l3, item 2). */
function listed(blanks: Blank[]): RoundsProblem {
  const first = blanks[0]!;
  return { message: blankMessage(first.name), event: first.event, fields: first.fields, blank: true, name: first.name, blanks };
}

/** A message that names no field keeps its path, so it can still be found. */
const withPath = (path: string, text: string) => (path ? `${path}: ${text}` : text);

/** Each event's title as the Ledger names it, from the record's events alone (11l2): what `eventTitle` gives on its draft. */
export function titlesOf(events: Json[]): string[] {
  const d = { events: events.map((json) => ({ json })) } as unknown as RoundsDraft;
  return events.map((json) => eventTitle(d, json));
}
