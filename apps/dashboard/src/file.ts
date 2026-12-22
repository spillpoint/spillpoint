// Saving and opening a cap table as a local JSON file (M3 plan, answers 4
// and 5): the only way anything is kept. The file is
//
//   {"format": "spillpoint", "version": 3, "name": ..., "cap_table": ..., "range": [...],
//    "exit_date": ..., "view": {"exit_value": ..., "you": ...}}
//
// or, for a cap table built from the company's rounds (version 2, M4i), the
// holders and events in place of the cap table, with the event whose cap
// table the exit runs on:
//
//   {..., "holders": [...], "events": [...], "cap_table_after_event": "series_b", "range": [...], ...}
//
// The sale's date (version 3, M5k) is there only when it's given: notes
// still outstanding accrue interest up to it (X3, C9). Version 4 (M5l) adds
// the sale's payment schedules (C7), and lets a cap table built from rounds
// have a carve-out, a term of the sale (M5 plan, item 13). Version 5 (0.3.0)
// keeps every carve-out with the sale's other terms, whichever kind of cap
// table, as the engine's exit input does (C6); a version 4 file with one in
// its cap table opens with it moved there. Version 6 (0.5.0) lets a company's
// first event be the cap table it starts from (R31, C17), so a page that
// can't build one says the file is newer instead. The sale's terms come after
// the range:
//
//   {..., "range": [...], "exit_date": ..., "carve_out": {...}, "payment_schedules": [...], "view": {...}}
//
// A cap table imported from an Open Cap Format export keeps, beside it, the
// date it stands at and the order its series, SAFEs and notes were issued in
// (O14), so "Add a round" starts from the same place once it's reopened
// (version 6, 05b3b); each is written only when present:
//
//   {..., "cap_table": {...}, "as_of": "2025-12-31", "issue_order": ["seed", "series_a"], "range": [...], ...}
//
// Both are the engine's own input format (C1–C4, C14), so a saved file is
// also valid engine input. A field nobody edited keeps the exact value it was
// loaded with, never the six-place display (M3d review), and events are kept
// exactly as loaded. The view, where you were looking, is optional (M3d
// review): a file without one opens halfway up its range, on its largest
// common holder. The version field (C13) lets files saved by older versions
// keep opening: each older version is migrated forward; a newer one is
// refused.
//
// Version 8 (11j1a; notes/plan-2.0.md, section 4) keeps the record and the
// modeling apart. The record is what happened: the holders and events, a
// ledger as the engine reads it, a cap table entered directly or imported
// being its one event, the starting table (R31, C17), dated and ordered as its
// import gave it. Modeling is the page's: the event it starts after, its trial
// rounds and the holders only they name, and the sale's terms, which version 7
// kept at the top:
//
//   {"format": "spillpoint", "version": 8, "name": ..., "holders": [...], "events": [...],
//    "modeling": {"from": {"after_event": "series_b"}, "holders": [...], "rounds": [...],
//                 "range": [...], "exit_date": ..., "carve_out": {...}, "payment_schedules": [...]},
//    "view": {...}}
//
// Nothing in `modeling` is ever written into `events`. A version 7 file opens
// as it always has: its rounds are the record, starting where its payouts ran,
// or its cap table, with the date and issue order kept beside it, is.
//
// Since 11j2a the record can be a whole ledger, as the engine reads one: its
// company record and equity plan, each holder's kind, and the ledger's own
// events, kept exactly as given ({"company": ..., "holders": ..., "plan": ...,
// "events": ...}). Since 11j2b2 the page enters the company, the plan and each
// holder's kind, and keeps the papers each event comes from beside the events,
// whether the founder has each one and a note, never the papers themselves:
// {..., "events": [...], "documents": {"<event id>": [{"paper", "have", "note"}]}}.
//
// Since 11k1 the company's own papers, its certificate of incorporation, are kept the same way in a field of their
// own beside them, so no event's id can clash with them: {"company_documents": [{"paper", "have", "note"}]}. And a
// record can have no stock yet, no events even: a company started from its papers, saved after its first step. Its
// Modeling starts after no event, {"after_event": null} when it has none, and with nothing to pay out it keeps no
// view: it opens on the Ledger.
//
// Since 11n the answers to what an export to OCF asks, those with no home in the record, are kept in a field of their
// own beside the company's papers, each by the blank it fills (O17), its value as OCF writes it, so the next export
// doesn't ask again. No payout reads them: {"ocf_answers": [{"file", "id", "field", "value"}]}. They go with any record,
// a cap table entered directly or imported among them, and a save keeps only those an export still asks for.
//
// Since 12d1 a record opened from an OCF export with its history keeps, beside its papers, which purchases' amounts the
// import worked out from their shares and price, the export giving none, by the event and the purchase's lot (L3):
// {"worked_out_amounts": {"<event id>": ["<lot>", ...]}}. The events hold the amounts, as the import gave them, and never
// say so themselves. Written only when any is marked, so a file without it is as it was.
//
// Since 11l1 Modeling can start as of a date, set by "Model from this date" on the Table: {"from": {"as_of":
// "2024-03-01"}}, the record as of that date (L2), on a record of events with one dated on or before it.
//
// Since 11j1b a version 8 file's view says where it was saved, the page's part
// and its tab, and opens there: {"part": "cap_table", "tab": "ledger", ...}.
// One with neither, as 11j1a saved them, opens on Modeling, Payouts, where
// every earlier file opens.

import { InputError, LedgerRefusal, UnsupportedTermError, parseExact, readExit } from "spillpoint";
import type { ExitInput } from "spillpoint";

import { NotShownYet, buildExit, checkShown, draftFromExit, scratchDraft, withoutStock } from "./draft.ts";
import type { Draft } from "./draft.ts";
import { dateText, pageDates, possessive, shortDollars, withoutCodes } from "./format.ts";
import { recordBase, tableRecord, trialPart, trialsOn } from "./modeling.ts";
import { readAnswers } from "./ocfExport.ts";
import type { OcfAnswer } from "./ocfExport.ts";
import { readDocuments, readPaperList } from "./papers.ts";
import { fromRecord, fromRounds, lastOnOrBefore, stockIssuedIn } from "./rounds.ts";
import type { ExitTerms, Rounds } from "./rounds.ts";
import type { Origin } from "./roundsDraft.ts";
import { readWorkedOutAmounts } from "./workedOutAmounts.ts";

export const FORMAT = "spillpoint";
export const VERSION = 8;

/** Version 7's fields, as a file of version 1 to 7 is read once migrated. */
const FIELDS_7 = [
  "format", "version", "name", "cap_table", "as_of", "issue_order", "holders", "events", "cap_table_after_event", "carve_out", "range", "exit_date",
  "payment_schedules", "view",
];
/** Version 8's (11j1a): since 11j2a a ledger's `company` and `plan` too, since 11j2b2 the papers, `documents`, and since 12d1 `worked_out_amounts`. */
const FIELDS_8 = ["format", "version", "name", "company", "holders", "plan", "events", "documents", "worked_out_amounts", "company_documents", "ocf_answers", "modeling", "view"];
const MODELING_FIELDS = ["from", "holders", "rounds", "range", "exit_date", "carve_out", "payment_schedules"];
const VIEW_FIELDS = ["exit_value", "you"];
/** Version 8's view: where you were, the part and its tab (11j1b), before the exit value and the holder you are. */
const VIEW_FIELDS_8 = ["part", "tab", "exit_value", "you"];

/** The page's two parts (11j1b; notes/plan-2.0.md, section 3), and each one's tabs. */
export type PartId = "cap_table" | "modeling";
export type TabId = "ledger" | "table" | "holders" | "rounds" | "payouts";
/** Since 11l1, the Cap table part's Table, the cap table as of a date; since 11l2, its Holders, each holder's history. */
export const TABS_OF: Record<PartId, TabId[]> = { cap_table: ["ledger", "table", "holders"], modeling: ["rounds", "payouts"] };
/** Where a file opens that doesn't say: Modeling, Payouts, where every earlier one opened. */
export const PAYOUTS: Where = { part: "modeling", tab: "payouts" };
export interface Where {
  part: PartId;
  tab: TabId;
}

/** Where you were looking: the exit value, exact, and the holder you are, by id; since 11j1b, the part and tab. */
export interface View {
  exitValue: string;
  you: string;
  where?: Where;
}

/**
 * The file a cap table saves as, ready to download (version 8). Only a table the engine accepts is saved, so the file
 * always opens. `draft` is the cap table the payouts use, which gives the sale's terms and the range.
 * - **The record:** a company's events, `record`, with Modeling starting after the event it names. Or else a cap
 *   table entered directly or imported: the trial rounds' starting table if there are any, or `draft`'s, dated and
 *   ordered as `origin` says.
 * - **Modeling:** the trial rounds, `trials`, a company of their own whose first event is the record's table where
 *   Modeling starts. Only what's theirs is saved: their events after it, and the holders only they name.
 */
export function fileText(name: string, draft: Draft, view?: View, record?: Rounds | null, origin?: Origin | null, trials?: Rounds | null, ocfAnswers: readonly OcfAnswer[] = []): string {
  const { json } = buildExit(draft);
  const kept: Rounds = record ?? (trials ? tableOf(trials) : tableRecord(json.cap_table as Json, origin ?? null));
  const tried = trials ? trialPart(trials) : { holders: [], events: [] };
  const file = {
    format: FORMAT,
    version: VERSION,
    name: name.trim() || "Untitled cap table",
    // A ledger's company record and plan (11j2a), as the engine's input has them, each only when the record has one.
    ...(kept.company ? { company: kept.company } : {}),
    holders: kept.holders,
    ...(kept.plan ? { plan: kept.plan } : {}),
    events: kept.events,
    // The papers each event comes from (11j2b2): whether the founder has each, and a note. Only when any is marked.
    ...(kept.documents ? { documents: kept.documents } : {}),
    // The purchases whose amounts an import worked out (12d1), only when there are any.
    ...(kept.workedOutAmounts ? { worked_out_amounts: kept.workedOutAmounts } : {}),
    // The company's own papers (11k1), apart from the events', marked the same way.
    ...(kept.companyDocuments ? { company_documents: kept.companyDocuments } : {}),
    // An export to OCF's answers with no home in the record (11n), only when there are any.
    ...(ocfAnswers.length > 0 ? { ocf_answers: ocfAnswers } : {}),
    modeling: {
      // 11k1: a record with no events yet starts Modeling after none. 11l1: as of Modeling's date, when it has one.
      from: kept.asOf ? { as_of: kept.asOf } : { after_event: kept.events.length > 0 ? kept.after : null },
      holders: tried.holders,
      rounds: tried.events,
      range: json.range,
      ...(json.exit_date ? { exit_date: json.exit_date } : {}),
      ...(json.carve_out ? { carve_out: json.carve_out } : {}),
      ...(json.payment_schedules ? { payment_schedules: json.payment_schedules } : {}),
    },
    ...(view ? { view: { ...(view.where ? { part: view.where.part, tab: view.where.tab } : {}), exit_value: view.exitValue, you: view.you } } : {}),
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** A cap table entered directly or imported, with trial rounds on it: the record is their starting table alone (R31). */
export function tableOf(trials: Rounds): Rounds {
  const start = trials.events[0]!;
  const listed = new Set(((start.cap_table as Json).holders as Json[]).map((h) => String(h.id)));
  return { holders: trials.holders.filter((h) => listed.has(String(h.id))), events: [start], after: String(start.id) };
}

/** "Millrace Robotics (fictional)" → "millrace-robotics-fictional.json". */
export function fileName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "cap-table"}.json`;
}

/**
 * A file as the page opens it. `rounds` is the record when it's a company's events, `after` naming where Modeling
 * starts; null when the record is a cap table entered directly or imported, `origin` holding its date and issue order.
 * `trials` is Modeling's trial rounds on the record, null when there are none. `draft` is the cap table the payouts use.
 */
export type Opened =
  | { ok: true; name: string; draft: Draft; view: View | null; rounds: Rounds | null; origin: Origin | null; trials: Rounds | null; ocfAnswers: OcfAnswer[] }
  | { ok: false; message: string };

/**
 * How each older version becomes the next one, keyed by the version it
 * upgrades. Version 2 adds rounds, as an alternative to the cap table, so a
 * version 1 file is already a version 2 file without them. Version 3 adds the
 * sale's date, which older files had no need for: they had no notes. Version
 * 4 adds payment schedules, and a carve-out beside the rounds; older files had
 * neither. Version 5 keeps a carve-out with the sale's terms: one in a cap
 * table moves there (C6; Jordan's answer 1 to the 0.3.0 plan). Version 6 adds
 * a starting cap table as a company's first event, which older files didn't
 * have (0.5.0 plan, 05b3). Version 7 renames a series from SAFEs, which the
 * engine names `<series>_safes` since 0.7.0 (07d2, below).
 */
const MIGRATIONS: Record<number, (file: Record<string, unknown>) => Record<string, unknown>> = {
  1: (file) => ({ ...file, version: 2 }),
  2: (file) => ({ ...file, version: 3 }),
  3: (file) => ({ ...file, version: 4 }),
  4: (file) => {
    const ct = file.cap_table as Record<string, unknown> | null | undefined;
    // A version 4 file has a carve-out in its cap table or beside its rounds, never both; one with both is left for the engine to refuse.
    if (ct == null || typeof ct !== "object" || ct.carve_out == null || file.carve_out != null) return { ...file, version: 5 };
    const { carve_out, ...rest } = ct;
    return { ...file, version: 5, cap_table: rest, carve_out };
  },
  5: (file) => ({ ...file, version: 6 }),
  6: (file) => ({ ...file, version: 7, ...(Array.isArray(file.events) ? { events: renameSafeSeries(file) } : {}) }),
};

type Json = Record<string, unknown>;

/**
 * The naming review's item 15 (07b): the series a priced round's SAFEs convert into is `<series>_safes`, and
 * `<series>_safes_2` for a second price, where until 0.7.0 it was `<series>_shadow` and `<series>_shadow_2`. A version 6
 * file names one wherever its events refer to a series: a later round's seniority, which the page fills from the cap
 * table before it, a pay-to-play, a warrant's underlying, a SAFE's cash-out rank. Each is renamed, so the file builds
 * as it did (07d2). Only a name that follows a series a priced round in the file issues, from that round on, and that
 * the file doesn't declare itself: a security someone named "Seed Shadow", with an id of their own, is left alone, and
 * so is everything in a starting cap table, which declares its own.
 */
function renameSafeSeries(file: Json): unknown[] {
  const events = file.events as unknown[];
  const declared = new Set<string>();
  const declare = (v: unknown) => typeof v === "string" && declared.add(v);
  const list = (v: unknown) => (Array.isArray(v) ? (v as Json[]) : []);
  for (const h of list(file.holders)) declare(h?.id);
  for (const ev of list(events)) {
    declare(ev?.id);
    declare((ev?.security as Json | undefined)?.id);
    declare((ev?.series as Json | undefined)?.id);
    for (const x of [...list(ev?.safes), ...list(ev?.notes)]) declare(x?.id);
    const start = ev?.cap_table as Json | undefined;
    if (start) for (const key of ["holders", "securities", "unconverted_safes", "unconverted_notes"]) for (const x of list(start[key])) declare(x?.id);
  }
  const issued = new Set<string>();
  const renamed = (id: string): string => {
    const m = /^(.+)_shadow(?:_(\d+))?$/.exec(id);
    if (!m || declared.has(id) || !issued.has(m[1]!) || (m[2] !== undefined && Number(m[2]) < 2)) return id;
    return `${m[1]}_safes${m[2] === undefined ? "" : `_${m[2]}`}`;
  };
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return renamed(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [renamed(k), walk(x)]));
    return v;
  };
  return events.map((ev) => {
    const e = ev as Json | null;
    if (e?.type === "priced_round" && typeof (e.series as Json | undefined)?.id === "string") issued.add((e.series as Json).id as string);
    // A starting cap table declares its own securities, so nothing in it is renamed.
    return e?.type === "start" ? ev : walk(ev);
  });
}

/** Reads a saved file back into the editor, or says plainly why it can't. */
export function readFile(text: string): Opened {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, message: "It isn't a spillpoint file: it isn't valid JSON." };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed) || (parsed as Record<string, unknown>).format !== FORMAT) {
    return { ok: false, message: 'It isn\'t a spillpoint file: spillpoint files start with "format": "spillpoint".' };
  }
  let file = parsed as Record<string, unknown>;
  const version = file.version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    return { ok: false, message: "Its version number is missing or unreadable, so it's not clear how to read it." };
  }
  if (version > VERSION) {
    return {
      ok: false,
      message: `It was saved by a newer version of spillpoint (file version ${version}); this page reads files up to version ${VERSION}. Open it with the newer version.`,
    };
  }
  for (let v = version; v < 7; v++) file = MIGRATIONS[v]!(file);

  const unknown = Object.keys(file).filter((k) => !(version === 8 ? FIELDS_8 : FIELDS_7).includes(k));
  if (unknown.length > 0) {
    // C12: an unknown field is refused, so a misspelt one can't be ignored.
    return { ok: false, message: `It has ${unknown.length === 1 ? "a field" : "fields"} spillpoint doesn't read: ${unknown.join(", ")}.` };
  }
  const name = typeof file.name === "string" && file.name.trim() ? file.name.trim() : "Untitled cap table";
  // 11n: an export's answers, in a field of their own.
  const ocfAnswers = file.ocf_answers == null ? [] : readAnswers(file.ocf_answers);
  if (typeof ocfAnswers === "string") return { ok: false, message: ocfAnswers };
  const opened = version === 8 ? openRecord(file) : openVersion7(file);
  if ("message" in opened) return { ok: false, message: opened.message };
  const view = file.view == null || opened.read == null ? null : readView(file.view, opened.read, version === 8 ? VIEW_FIELDS_8 : VIEW_FIELDS);
  if (typeof view === "string") return { ok: false, message: view };
  return { ok: true, name, draft: opened.draft, view, rounds: opened.rounds, origin: opened.origin, trials: opened.trials, ocfAnswers };
}

/** `read` is null for a record with no stock yet (11k1), which has no cap table to pay out, and keeps no view. */
type Opening = { read: ExitInput | null; draft: Draft; rounds: Rounds | null; origin: Origin | null; trials: Rounds | null } | { message: string };

/**
 * A file of version 7 or before, once migrated, as it always opened: its rounds are the record, Modeling starting
 * after the event its payouts used, or its cap table is, with the import's date and issue order beside it. It has no
 * trial rounds, so its payouts are what they were.
 */
function openVersion7(file: Json): Opening {
  const opened = file.holders != null || file.events != null || file.cap_table_after_event != null ? openRounds(file) : openCapTable(file);
  if ("message" in opened) return opened;
  const origin = readOrigin(file, opened.rounds != null);
  if (typeof origin === "string") return { message: origin };
  return { ...opened, origin, trials: null };
}

/**
 * A version 8 file (11j1a): the record, then Modeling on it. The record is checked as the engine reads it, a company's
 * events or a cap table's starting table, before anything is built on it, so a problem says which part it's in.
 */
function openRecord(file: Json): Opening {
  const { company: companyRecord, holders, plan, events, documents: papers, worked_out_amounts: workedOut, company_documents: companyPapers, modeling } = file;
  // 11k1: a record may have no events yet, a company started from its papers; it still lists its holders and events.
  if (!Array.isArray(holders) || !Array.isArray(events)) {
    return { message: "Its record needs its holders and its events: a cap table entered directly is one event, the cap table the company starts from." };
  }
  // The papers each event comes from (11j2b2): only the record's events have them.
  const documents = papers == null ? undefined : readDocuments(papers, (events as Json[]).map((e) => String(e?.id)));
  if (typeof documents === "string") return { message: documents };
  // The purchases whose amounts an import worked out (12d1).
  const workedOutAmounts = workedOut == null ? undefined : readWorkedOutAmounts(workedOut, events as Json[]);
  if (typeof workedOutAmounts === "string") return { message: workedOutAmounts };
  // The company's own papers (11k1), in a field of their own.
  const companyDocuments = companyPapers == null ? undefined : readPaperList(companyPapers, "Its company's papers, company_documents,");
  if (typeof companyDocuments === "string") return { message: companyDocuments };
  if (typeof modeling !== "object" || modeling === null || Array.isArray(modeling)) return { message: "It needs its modeling: where it starts, and the sale's terms." };
  const m = modeling as Json;
  const unknown = Object.keys(m).filter((k) => !MODELING_FIELDS.includes(k));
  if (unknown.length > 0) return { message: `Its modeling has ${unknown.length === 1 ? "a field" : "fields"} spillpoint doesn't read: ${unknown.join(", ")}.` };
  const from = m.from as Json | null | undefined;
  const noEvents = events.length === 0;
  // 11l1 (P15): Modeling as of a date, on a record of events, the last on or before it where it starts.
  let asOf: string | undefined;
  let afterEvent = from?.after_event;
  if (from != null && typeof from === "object" && !noEvents && Object.keys(from).join() === "as_of") {
    if (typeof from.as_of !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(from.as_of)) return { message: "Its modeling's date isn't readable: it should be a date, like 2024-03-01." };
    asOf = from.as_of;
    afterEvent = String((events[Math.max(0, lastOnOrBefore(events as Json[], asOf))] as Json).id);
  } else if (from == null || typeof from !== "object" || Object.keys(from).join() !== "after_event" || (noEvents ? from.after_event !== null : typeof from.after_event !== "string")) {
    return { message: noEvents ? 'Its record has no events yet, so its modeling starts after none: {"after_event": null}.' : 'Its modeling needs where it starts: {"after_event": "<an event\'s id>"}, or {"as_of": "<a date>"}.' };
  }
  const tried = { holders: m.holders ?? [], events: m.rounds ?? [] };
  if (!Array.isArray(tried.holders) || !Array.isArray(tried.events)) return { message: "Its trial rounds need to be lists: the holders only they name, and their events." };
  if (m.exit_date != null && typeof m.exit_date !== "string") return { message: "Its sale date isn't readable: it should be a date, like 2026-06-30." };
  const terms: ExitTerms = { exit_date: m.exit_date, carve_out: m.carve_out, payment_schedules: m.payment_schedules };
  const record: Rounds = {
    holders: holders as Json[], events: events as Json[], after: noEvents ? "" : String(afterEvent), ...(asOf ? { asOf } : {}),
    ...(companyRecord != null ? { company: companyRecord as Json } : {}), ...(plan != null ? { plan: plan as Json } : {}),
    ...(documents ? { documents } : {}), ...(workedOutAmounts ? { workedOutAmounts } : {}), ...(companyDocuments ? { companyDocuments } : {}),
  };
  const trials = tried.events.length > 0 ? tried : null;
  const ledger = companyRecord != null || plan != null || documents != null || companyDocuments != null || (holders as Json[]).some((h) => h != null && typeof h === "object" && "kind" in h);

  // A cap table entered directly or imported: the record is its one event, the table the company starts from (C17).
  const first = events[0] as Json;
  const isTable = !ledger && events.length === 1 && first?.type === "start";
  // 11l1 (P15): Modeling as of a date is a record of events', with one dated on or before it. A cap table entered
  // directly or imported is where Modeling starts, whatever the date.
  if (asOf && isTable) return { message: "Its modeling starts as of a date, which only a record of events can: Modeling starts from a cap table entered directly or imported itself." };
  if (asOf && lastOnOrBefore(events as Json[], asOf) < 0) return { message: `Its modeling starts as of ${dateText(asOf)}, and no event in its record is dated on or before it.` };
  if (isTable) {
    if (record.after !== String(first.id)) return { message: `Its modeling starts after ${record.after}, which isn't one of the record's events.` };
    const origin = typeof first.date === "string" || Array.isArray(first.issue_order) ? { date: typeof first.date === "string" ? first.date : "", issueOrder: Array.isArray(first.issue_order) ? (first.issue_order as string[]) : null } : null;
    if (!trials) {
      // The table first, so a problem in it is named where it is, the sale's terms with it.
      const table = openCapTable({ cap_table: first.cap_table, range: m.range, ...terms }, "file.events[0]");
      if ("message" in table) return table;
      const checked = buildRecord(record, "record");
      return checked ? { message: checked } : { ...table, rounds: null, origin, trials: null };
    }
    // With trial rounds, the sale's terms are checked on the table after them, which the payouts use: the table they
    // start from may be one no sale can use yet, its SAFEs and notes converted by the round (05b3b).
    const checked = buildRecord(record, "record");
    if (checked) return { message: checked };
    const company = { holders: [...record.holders, ...(trials.holders as Json[])], events: [first, ...(trials.events as Json[])], after: String((trials.events as Json[]).at(-1)?.id) };
    const opened = openBuilt(company, m.range, terms, "trial rounds");
    return "message" in opened ? opened : { ...opened, rounds: null, origin, trials: company };
  }

  // 11k1: a record with no stock issued yet has nothing to pay out: it's kept as it is, the sale's range with it, and
  // opens on the Ledger. Trial events need stock on the record to start from.
  let issued: boolean;
  try {
    issued = stockIssuedIn(record);
  } catch (e) {
    if (!(e instanceof InputError || e instanceof LedgerRefusal)) throw e;
    return { message: `Its record can't be built. ${pageDates(withoutCodes(e.message))}` };
  }
  if (!issued) {
    if (trials) return { message: "Its trial rounds need stock on the record to start from, and its record has none yet." };
    const r = m.range as unknown[] | undefined;
    const range: [string, string] = Array.isArray(r) && r.length === 2 && r.every((x) => typeof x === "string") ? [r[0] as string, r[1] as string] : ["0", "100000000"];
    return { read: null, draft: withoutStock({ ...scratchDraft(), range, exitDate: typeof m.exit_date === "string" ? m.exit_date : "" }), rounds: record, origin: null, trials: null };
  }
  // A ledger's own record (11j2a): with one, even a single starting table is a ledger's events, not a cap table alone.
  // A company's events: Modeling starts after one of them, with the trial rounds on the record's table there. The
  // sale's terms are the table the payouts use, so with trial rounds they're checked on theirs, not the record's.
  if (!trials) {
    const opened = openBuilt(record, m.range, terms, "record");
    return "message" in opened ? opened : { ...opened, origin: null, trials: null };
  }
  const checked = buildRecord(record, "record");
  if (checked) return { message: checked };
  const base = recordBase(record);
  if ("problem" in base) return { message: `Its trial rounds can't be built. ${pageDates(base.problem)}` };
  const company = trialsOn(base, { holders: trials.holders as Json[], events: trials.events as Json[] });
  const modeled = openBuilt(company, m.range, terms, "trial rounds");
  return "message" in modeled ? modeled : { ...modeled, rounds: record, origin: null, trials: company };
}

/** A record the engine won't read as a company's events, in its words; or null. Since 11j2a, read as a ledger. */
function buildRecord(record: Rounds, what: string): string | null {
  const built = fromRecord(record, ["0", "1"]);
  return built.ok ? null : built.error instanceof NotShownYet ? built.message : `Its ${what} can't be built. ${pageDates(built.message)}`;
}

/**
 * An imported cap table's date and issue order (O14), kept beside it (version 6, 05b3b); or why they can't be used.
 * A company built from rounds keeps them in its first event instead (R31).
 */
function readOrigin(file: Record<string, unknown>, rounds: boolean): Origin | null | string {
  const { as_of: date, issue_order: order } = file;
  if (date == null && order == null) return null;
  if (rounds) return "Its rounds keep the import's date and issue order in their first event, so they can't be beside them too.";
  if (date != null && (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date))) return "Its import's date isn't readable: it should be a date, like 2025-12-31.";
  if (order != null && (!Array.isArray(order) || !order.every((id) => typeof id === "string"))) {
    return "Its issue order isn't readable: it should be a list of its series', SAFEs' and notes' ids.";
  }
  return { date: (date as string | undefined) ?? "", issueOrder: (order as string[] | undefined) ?? null };
}

type Contents = { read: ExitInput; draft: Draft; rounds: Rounds | null } | { message: string };

/**
 * A cap table entered directly. The engine names a field by where it is in the file: `at` is where the cap table is,
 * and the sale's terms are beside it until version 8 puts them in `modeling`.
 */
function openCapTable(file: Record<string, unknown>, at = "file"): Contents {
  // C6: the carve-out is a term of the sale, on the exit beside its date and payment schedules.
  const exit = {
    cap_table: file.cap_table,
    range: file.range,
    exit_values: [],
    ...(file.exit_date != null ? { exit_date: file.exit_date } : {}),
    ...(file.carve_out != null ? { carve_out: file.carve_out } : {}),
    ...(file.payment_schedules != null ? { payment_schedules: file.payment_schedules } : {}),
  };
  // Version 8: the cap table is the record's starting table, and the sale's terms are Modeling's.
  const where = (message: string) => (at === "file" ? message : message.replace(/^file\.cap_table\b/, `${at}.cap_table`).replace(/^file\.(range|exit_date|carve_out|payment_schedules)\b/, "file.modeling.$1"));
  let read: ExitInput;
  try {
    read = readExit(exit, undefined, "file");
  } catch (e) {
    // A term the engine doesn't model yet: its message says when.
    if (e instanceof UnsupportedTermError) return { message: `Its cap table can't be used. ${pageDates(where(withoutCodes(e.message)))}` };
    if (e instanceof InputError) {
      // Anything the page can't show comes before the engine's other complaints, such as a missing exit date for dividends.
      try {
        checkShown(file.cap_table);
      } catch (shown) {
        if (!(shown instanceof NotShownYet)) throw shown;
        if (shown.known) return { message: shown.message };
      }
      return { message: `Its cap table can't be used. ${pageDates(where(withoutCodes(e.message)))}` };
    }
    throw e;
  }
  try {
    return { read, draft: draftFromExit(exit), rounds: null };
  } catch (e) {
    if (e instanceof NotShownYet) return { message: e.message };
    throw e;
  }
}

/** A cap table built from the company's rounds: built again by the engine, as the page shows it. */
function openRounds(file: Record<string, unknown>): Contents {
  if (file.cap_table != null) return { message: "It has both a cap table and the events that build one; a file has one or the other." };
  const { holders, events, cap_table_after_event: after } = file;
  if (!Array.isArray(holders) || !Array.isArray(events) || typeof after !== "string") {
    return { message: "Its rounds need the holders, the events, and the event whose cap table the payouts use." };
  }
  const rounds: Rounds = { holders: holders as Rounds["holders"], events: events as Rounds["events"], after };
  if (file.exit_date != null && typeof file.exit_date !== "string") return { message: "Its sale date isn't readable: it should be a date, like 2026-06-30." };
  return openBuilt(rounds, file.range, { exit_date: file.exit_date, carve_out: file.carve_out, payment_schedules: file.payment_schedules }, "rounds");
}

/**
 * Events built by the engine, as the page shows them, the payouts on the table after `rounds.after`. `what` names them
 * in a refusal: version 7's rounds, or version 8's record or trial rounds; the sale's terms are at `file`'s top until
 * version 8.
 */
function openBuilt(rounds: Rounds, range: unknown, terms: ExitTerms, what: string): Contents {
  // A record, version 7's rounds or version 8's, is built as a ledger (11j2a); trial rounds as rounds.
  const built = what === "trial rounds" ? fromRounds(rounds, range, terms) : fromRecord(rounds, range, terms);
  if (!built.ok) return { message: built.error instanceof NotShownYet ? built.message : `Its ${what} can't be built. ${pageDates(built.message)}` };
  try {
    return { read: readExit(buildExit(built.draft).json, undefined, what === "rounds" ? "file" : "file.modeling"), draft: built.draft, rounds };
  } catch (e) {
    // The rounds are fine; what's left is the range or one of the sale's terms.
    if (e instanceof InputError || e instanceof UnsupportedTermError) {
      const term = /exit_date/.test(e.path) ? "sale date" : /carve_out/.test(e.path) ? "carve-out" : /payment_schedules/.test(e.path) ? "payment schedule" : "range";
      return { message: `Its ${term} can't be used. ${pageDates(withoutCodes(e.message))}` };
    }
    throw e;
  }
}

/** The saved view, checked against the cap table it was saved with; or why it can't be used. */
function readView(value: unknown, exit: ExitInput, fields: string[]): View | string {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return "Its view, where you were looking, isn't readable.";
  const v = value as Record<string, unknown>;
  const unknown = Object.keys(v).filter((k) => !fields.includes(k));
  if (unknown.length > 0) return `Its view has ${unknown.length === 1 ? "a field" : "fields"} spillpoint doesn't read: ${unknown.join(", ")}.`;
  if (typeof v.exit_value !== "string" || typeof v.you !== "string") return "Its view needs both an exit value and the holder you are.";
  if (!exit.capTable.holders.some((h) => h.id === v.you)) return `Its view says you are ${v.you}, who isn't in its cap table.`;
  let x;
  try {
    x = parseExact(v.exit_value, "view.exit_value");
  } catch {
    return `Its view's exit value, "${v.exit_value}", isn't an exact number.`;
  }
  const [lo, hi] = exit.range;
  if (x.lt(lo) || x.gt(hi)) return `Its view's exit value, ${shortDollars(x)}, is outside its range, ${shortDollars(lo)} to ${shortDollars(hi)}.`;
  // 11j1b: the part and tab it was saved on, both or neither. A file saved by 11j1a has neither, and opens where it did.
  if (v.part == null && v.tab == null) return { exitValue: x.toString(), you: v.you };
  if (v.part == null || v.tab == null) return "Its view needs both the part and the tab it was saved on, or neither.";
  if (typeof v.part !== "string" || !(v.part in TABS_OF)) return `Its view's part, ${JSON.stringify(v.part)}, isn't one of the page's: cap_table or modeling.`;
  const tabs = TABS_OF[v.part as PartId];
  if (typeof v.tab !== "string" || !tabs.includes(v.tab as TabId)) return `Its view's tab, ${JSON.stringify(v.tab)}, isn't one of ${possessive(v.part)}: ${tabs.length > 2 ? `${tabs.slice(0, -1).join(", ")} or ${tabs.at(-1)}` : tabs.join(" or ")}.`;
  return { exitValue: x.toString(), you: v.you, where: { part: v.part as PartId, tab: v.tab as TabId } };
}
