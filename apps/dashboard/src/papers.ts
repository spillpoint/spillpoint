// The papers each event usually comes from (11j2b2; notes/plan-2.0.md, section 2, answer 3; P8). Each event on the
// record lists the papers an event of its kind is usually recorded from, in our own general words: "Board consent",
// "Stock purchase agreement". A founder marks the ones they have, with a note if they like, and the ones not marked are
// listed in "Worth checking", under the line that these check what's entered and aren't legal advice.
//
// The file keeps only that, `documents` keyed by event id (C13): whether the founder has each paper, and the note.
// Never the papers themselves (L19). It's the page's alone: the engine never reads it, and no payout or check changes.

import type { EventDraft, RoundsDraft } from "./roundsDraft.ts";

type Json = Record<string, unknown>;

/** One paper an event usually comes from, as the founder marked it: whether they have it, and a note. */
export interface Paper {
  paper: string;
  have: boolean;
  note?: string;
}

/**
 * The papers an event of its kind is usually recorded from, by its type (notes/plan-2.0.md, section 1's table), and
 * for some by what it says: why a grant was cancelled, how a SAFE or note ended, whether a transfer moves stock or a
 * SAFE. `firstPlan` is the plan's first reserve, its adoption (L4), which comes with the plan itself. A starting table
 * (R31) is a cap table as it stood, recorded from no one paper: it lists none.
 */
export function usualPapers(json: Json, firstPlan: boolean): string[] {
  switch (String(json.type)) {
    case "issue":
    case "issue_percent":
      return ["Stock purchase agreement", "Board consent"];
    case "create_pool":
      return ["The equity plan", "Board consent", "Stockholder consent"];
    case "plan_increase":
      return [firstPlan ? "The equity plan" : "The plan's amendment", "Board consent", "Stockholder consent"];
    case "grant_options":
      return ["Board consent", "Grant notice"];
    case "issue_warrants":
      return ["The warrant"];
    case "safes":
      return ["The SAFE"];
    case "notes":
      return ["Note purchase agreement"];
    // A round worked out from its terms, kept from an earlier file: what it was worked out from.
    case "priced_round":
      return ["Term sheet"];
    case "recorded_round":
      return ["Stock purchase agreement", "Restated charter", "Closing cap table"];
    case "later_closing":
      return ["Joinder to the purchase agreement"];
    case "exercise":
      return ["Exercise notice"];
    // L6: a cancellation by the board, an expiry on the date the grant gives, a forfeiture when someone leaves.
    case "cancel":
      return [json.reason === "expired" ? "Grant notice" : json.reason === "forfeited" ? "Termination notice" : "Board consent"];
    case "reprice":
      return ["Board consent"];
    case "repurchase":
      return ["Repurchase notice"];
    // L9: stock or warrants move by a stock power or an assignment; a SAFE or note by an assignment.
    case "transfer":
      return [json.safe != null || json.note != null ? "Assignment" : "Stock power or assignment"];
    case "split":
      return ["Charter amendment", "Board consent", "Stockholder consent"];
    case "end_convertible":
      return [json.reason === "cancelled" ? "Cancellation agreement" : "Payoff letter"];
    case "amend_safe":
      return ["The SAFE's amendment"];
    default:
      return [];
  }
}

/** Whether the event at `index` is the record's first plan increase, the plan's adoption (L4). */
export function firstPlanAt(d: RoundsDraft, index: number): boolean {
  return d.events.findIndex((e) => e.json.type === "plan_increase") === index;
}

/**
 * An event's papers as its card lists them: the usual ones for its kind, then any the file names that the list
 * doesn't, each with what the founder marked, if anything.
 */
export function papersFor(event: EventDraft, firstPlan: boolean): { paper: string; marked: Paper | undefined }[] {
  const usual = usualPapers(event.json, firstPlan);
  const marked = event.papers ?? [];
  return [...usual, ...marked.map((p) => p.paper).filter((p) => !usual.includes(p))].map((paper) => ({ paper, marked: marked.find((p) => p.paper === paper) }));
}

/** The record's papers not marked as had, event by event, in order: what "Worth checking" lists. */
export function missingPapers(d: RoundsDraft): { key: string; id: string; papers: string[] }[] {
  return d.events
    .map((e, i) => ({ key: e.key, id: String(e.json.id), papers: papersFor(e, firstPlanAt(d, i)).filter((p) => !p.marked?.have).map((p) => p.paper) }))
    .filter((e) => e.papers.length > 0);
}

/** Every paper each event usually comes from, marked as had, by event id: the page's example (12d4). */
export function allPapersHad(events: Json[]): Record<string, Paper[]> {
  const adoption = events.findIndex((e) => e.type === "plan_increase");
  return Object.fromEntries(events.map((e, i) => [String(e.id), usualPapers(e, i === adoption).map((paper) => ({ paper, have: true }))]));
}

/** One paper marked: whether it's had, or its note, changed. A blank note is no note. */
export function markPaper(event: EventDraft, paper: string, change: { have?: boolean; note?: string }): Paper[] {
  const list = event.papers ?? [];
  const at = list.findIndex((p) => p.paper === paper);
  const next: Paper = { ...(at >= 0 ? list[at]! : { paper, have: false }), ...change };
  if (next.note === "") delete next.note;
  return at >= 0 ? list.map((p, i) => (i === at ? next : p)) : [...list, next];
}

/** The papers as the file keeps them (C13), keyed by event id, in the events' order: only events with any marked. */
export function documentsOf(events: EventDraft[]): Record<string, Paper[]> | undefined {
  const marked = events.filter((e) => (e.papers ?? []).length > 0);
  return marked.length === 0 ? undefined : Object.fromEntries(marked.map((e) => [String(e.json.id), e.papers!]));
}

/** The company's own papers (11k1): its certificate of incorporation, marked on the Company card and in the setup's step 1. */
export const COMPANY_PAPERS = ["Certificate of incorporation"];

/** The company's papers as the card lists them: the usual ones, then any the file names that the list doesn't. */
export function companyPapersFor(marked: Paper[] | undefined): { paper: string; marked: Paper | undefined }[] {
  const list = marked ?? [];
  return [...COMPANY_PAPERS, ...list.map((p) => p.paper).filter((p) => !COMPANY_PAPERS.includes(p))].map((paper) => ({ paper, marked: list.find((p) => p.paper === paper) }));
}

/** One of a list of papers marked, the company's or an event's: whether it's had, or its note. A blank note is no note. */
export function markIn(list: Paper[] | undefined, paper: string, change: { have?: boolean; note?: string }): Paper[] {
  return markPaper({ key: "", json: {}, ...(list ? { papers: list } : {}) }, paper, change);
}

/**
 * One list of papers in a file, an event's or the company's (11k1), checked: each its name, whether it's had, and a
 * note if any; or why it can't be read, `what` naming the list.
 */
export function readPaperList(list: unknown, what: string): Paper[] | string {
  const shape = `${what} need to be a list, each paper with its name, "paper", whether it's had, "have" (true or false), and a note, "note", if any.`;
  if (!Array.isArray(list)) return shape;
  const seen = new Set<string>();
  for (const p of list as unknown[]) {
    if (typeof p !== "object" || p === null || Array.isArray(p)) return shape;
    const entry = p as Json;
    if (Object.keys(entry).some((k) => !["paper", "have", "note"].includes(k))) return shape;
    if (typeof entry.paper !== "string" || entry.paper.trim() === "" || typeof entry.have !== "boolean") return shape;
    if ("note" in entry && typeof entry.note !== "string") return shape;
    if (seen.has(entry.paper)) return `${what} list ${entry.paper} twice.`;
    seen.add(entry.paper);
  }
  return list as Paper[];
}

/**
 * A file's `documents`, checked (C13): an object keyed by the record's event ids, each a list of papers, each its name,
 * whether it's had, and a note if any; or why it can't be read.
 */
export function readDocuments(value: unknown, eventIds: string[]): Record<string, Paper[]> | string {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return "Its papers, documents, need to be a list of each event's papers, by the event's id.";
  const out: Record<string, Paper[]> = {};
  for (const [id, list] of Object.entries(value as Json)) {
    if (!eventIds.includes(id)) return `Its papers name event ${id}, which isn't one of the record's events.`;
    const read = readPaperList(list, `Its papers for event ${id}`);
    if (typeof read === "string") return read;
    out[id] = list as Paper[];
  }
  return out;
}
