// Modeling, on the record (11j1a; notes/plan-2.0.md, "Changed before 11j"). The record is what happened, from the
// papers: a company's events, or a cap table entered directly or imported. Modeling tries rounds on it and pays out,
// and nothing in it changes the record.
//
// Its trial rounds are a company of their own: a starting table (R31, C17), the record's cap table after the event
// Modeling starts after, with the order its series, SAFEs and notes were issued in (O14, from the engine's ledger),
// then the trial rounds. That's the path an import takes to "Add a round", and the engine's split test holds it to the
// record's own tables. The trial rounds are saved apart from the record's events (file.ts, version 8).

import { InputError, LedgerRefusal } from "spillpoint";
import type { LedgerTable } from "spillpoint";

import { withoutCodes } from "./format.ts";
import { capTableJson, dateText, lastOnOrBefore, recordAsOf, recordTables } from "./rounds.ts";
import type { Rounds } from "./rounds.ts";
import { buildRounds, draftFromRounds, draftTitle, issueOrder } from "./roundsDraft.ts";
import type { Origin, RoundsDraft } from "./roundsDraft.ts";

type Json = Record<string, unknown>;

/** Where Modeling starts on a record built from events: the cap table after one of them, and its issue order. */
export interface Base {
  /** The event, by id, and its title, as the page names it ("Series A Preferred, a priced round"). */
  after: string;
  title: string;
  /** Its number in the record, from 1, and how many of the record's events come after it. */
  number: number;
  later: number;
  /** The cap table after it, as engine input, every holder the record lists in it (R31). */
  table: Json;
  date: string;
  issueOrder: string[];
  /** Modeling's date, when it starts as of one (11l1, P15). */
  asOf?: string;
}

/** The trial rounds alone, as the file keeps them: the holders only they name, and their events. */
export interface Trials {
  holders: Json[];
  events: Json[];
}

/**
 * The record's cap table after the event Modeling starts after, and its issue order (O14). The engine's ledger gives
 * the order; a record it won't read, with dates out of order say, can't start trial rounds yet, and says why.
 */
export function recordBase(record: Rounds): Base | { problem: string } {
  const at = record.asOf ? lastOnOrBefore(record.events, record.asOf) : record.events.findIndex((e) => String(e.id) === record.after);
  if (at < 0) {
    return {
      problem: record.asOf
        ? `Modeling starts as of ${dateText(record.asOf)}, and no event in the record is dated on or before it.`
        : `Modeling starts after ${record.after}, which isn't one of the record's events.`,
    };
  }
  let built;
  try {
    built = recordTables(record);
  } catch (e) {
    if (e instanceof LedgerRefusal || e instanceof InputError) return { problem: `The record can't start trial rounds yet: ${withoutCodes(e.message)}` };
    throw e;
  }
  // An earlier file's rounds the ledger won't read pay as before, but have no issue order to start from (11j2a).
  if (!built.ledger) return { problem: `The record can't start trial rounds yet: ${withoutCodes(built.refusal!.message)}` };
  // As of Modeling's date (11l1, P15), the record's table then, grants past their expiry out (L18), its date the date.
  const ledger = record.asOf ? recordAsOf(record, record.asOf) : (built.tables[at] as LedgerTable);
  // Every holder the record lists, as buildCapTables gives them, so a trial round's new holders never take one's id.
  const table = { ...ledger.capTable, holders: record.holders.map((h) => ({ id: String(h.id), name: String(h.name) })) };
  const event = record.events[at]!;
  return {
    after: String(event.id),
    title: draftTitle(event),
    number: at + 1,
    later: record.events.length - at - 1,
    table: capTableJson(table),
    date: record.asOf ?? (typeof event.date === "string" ? event.date : ""),
    issueOrder: ledger.issueOrder,
    ...(record.asOf ? { asOf: record.asOf } : {}),
  };
}

/** The trial rounds' company: the record's table as its start, then the trial rounds, its own holders after the table's. */
export function trialsOn(base: Base, trials: Trials, after?: string): Rounds {
  const start = { id: "start", date: base.date || null, type: "start", cap_table: base.table, issue_order: base.issueOrder };
  const holders = [...(base.table.holders as Json[]).map((h) => ({ id: h.id, name: h.name })), ...trials.holders];
  const events = [start, ...trials.events];
  return { holders, events, after: after && events.some((e) => e.id === after) ? after : String(events.at(-1)!.id) };
}

/** What's the trial rounds' own in their company: the events after its start, and the holders its table doesn't list. */
export function trialPart(trials: Rounds): Trials {
  const start = trials.events[0] as Json;
  const listed = new Set(((start.cap_table as Json | undefined)?.holders as Json[] | undefined)?.map((h) => String(h.id)) ?? []);
  return {
    holders: trials.holders.filter((h) => !listed.has(String(h.id))),
    events: trials.events.slice(1),
  };
}

/**
 * The trial rounds as the Rounds tab holds them, on the record's table where Modeling starts: none yet, for "Add a
 * round", or the ones there are, built again on a new base when the record changes. They're matched by id, so a trial
 * round still names the holders it named. A starting table the page can't show throws NotShownYet, as any does.
 */
export function trialsDraft(base: Base, trials: RoundsDraft | null): RoundsDraft {
  const part = trials ? trialPart(buildRounds(trials)) : { holders: [], events: [] };
  return draftFromRounds(trialsOn(base, part, trials?.after));
}

/**
 * A cap table entered directly or imported, as the record's one event (C17): its starting table, dated and ordered as
 * its import gave it, as `buildRounds` writes one, so the record reads the same with trial rounds on it or without.
 */
export function tableRecord(table: Json, origin: Origin | null): Rounds {
  const order = issueOrder(origin?.issueOrder, table);
  const start = { id: "start", date: origin?.date || null, type: "start", cap_table: table, ...(order ? { issue_order: order } : {}) };
  return { holders: (table.holders as Json[]).map((h) => ({ id: h.id, name: h.name })), events: [start], after: "start" };
}

/**
 * "after event 5, Series A Preferred, a priced round": where Modeling starts, in words (Jordan, 11j0 review, item 6).
 * As of Modeling's date (11l1): "as of Mar 1, 2024, after event 14, Exercised".
 */
export function startsAfter(base: Pick<Base, "title" | "number"> & { asOf?: string }): string {
  return `${base.asOf ? `as of ${dateText(base.asOf)}, ` : ""}after event ${base.number}, ${base.title}`;
}
