// "Record it from its papers" (11j2c2; notes/plan-2.0.md, section 3; Jordan, answer 1 to 11j0; P10): a trial event in
// Modeling, once it has happened, recorded on the Ledger from its papers. What isn't a number is filled in from the
// trial: the series and its terms, the holders' names, a SAFE's kind (post- or pre-money, by which cap it has) and
// MFN, a note's interest method and cap type, a class's name. Every number is left blank, the date with them, each
// with the trial's beside it, never filled in: the papers give it, and a recorded round's check works from the price and
// amounts recorded, so a trial's number kept by mistake would make a wrong record check out clean. A priced round
// becomes a round as recorded (L13): its counts show spillpoint's working beside them, as any recorded round's do.
//
// The trial then leaves Modeling (App.tsx): Modeling starts after the record's last event, so it would be counted twice.

import type { CapTableAfterEvent, EventDetails } from "spillpoint";

import { appendEvent, buildRounds, eventTitle, freshId } from "./roundsDraft.ts";
import type { TableAfter } from "./rounds.ts";
import type { EventDraft, RoundsDraft, RoundsHolder } from "./roundsDraft.ts";

type Json = Record<string, unknown>;

/** Each event type's numbers, by path, `[]` for every line: what's left blank, the trial's beside each. */
const NUMBERS: Record<string, string[]> = {
  issue: ["date", "issues[].shares"],
  create_pool: ["date", "percent"],
  grant_options: ["date", "grants[].shares", "grants[].strike"],
  issue_warrants: ["date", "warrants[].shares", "warrants[].strike"],
  safes: ["date", "safes[].purchase_amount", "safes[].post_money_cap", "safes[].pre_money_cap", "safes[].discount"],
  notes: ["date", "notes[].principal", "notes[].interest_rate", "notes[].issue_date", "notes[].valuation_cap", "notes[].discount", "notes[].repayment_multiple"],
  recorded_round: ["date", "price_per_share", "purchases[].amount", "pre_money", "pool_target_unissued_percent_post"],
};

/** The event with each number blank: a key it has is kept, so a SAFE keeps the cap that says its kind. */
function blanked(json: Json, paths: string[]): Json {
  const out = structuredClone(json);
  for (const path of paths) {
    const [list, field] = path.split("[].") as [string, string?];
    if (field === undefined) {
      if (list in out) out[list] = "";
      continue;
    }
    for (const row of (out[list] as Json[] | undefined) ?? []) if (field in row) row[field] = "";
  }
  return out;
}

/** Only the trial's numbers, in the event's shape: what's shown beside each blank, and nothing beside what's filled in. */
function numbersOf(json: Json, paths: string[]): Json {
  const out: Json = {};
  for (const path of paths) {
    const [list, field] = path.split("[].") as [string, string?];
    if (field === undefined) {
      if (json[list] != null && json[list] !== "") out[list] = json[list];
      continue;
    }
    const rows = (json[list] as Json[] | undefined) ?? [];
    const kept = (out[list] as Json[] | undefined) ?? rows.map((): Json => ({}));
    rows.forEach((row, i) => {
      if (row[field] != null && row[field] !== "") kept[i]![field] = row[field];
    });
    out[list] = kept;
  }
  return out;
}

/** The recorded event, the trial's numbers beside it, the holders it adds, and what it's called. */
export interface FromTrial {
  record: RoundsDraft;
  key: string;
  title: string;
}

/**
 * A trial event recorded at the end of the record (P10). `tables` are Modeling's, as last built: the first is the
 * record's table where Modeling starts, whose SAFEs and notes are the record's, and the trial event's own gives what
 * the trial worked out (a priced round's price, the SAFEs it converted, a percentage's shares).
 */
export function recordFromTrial(record: RoundsDraft, trials: RoundsDraft, key: string, tables: CapTableAfterEvent[] | null): FromTrial {
  const event = trials.events.find((e) => e.key === key);
  if (!event || event.json.type === "start") throw new Error("only a trial event is recorded from its papers");
  const json = event.json;

  // Holders: the record's own, matched by id; a holder only Modeling has, added to the record by name.
  const ids = new Map(buildRounds(record).holders.map((h, i) => [String(h.id), record.holders[i]!.key]));
  const added: RoundsHolder[] = [];
  const holder = (trialKey: unknown): string => {
    const h = trials.holders.find((x) => x.key === trialKey);
    if (!h) return String(trialKey ?? "");
    const mine = h.fromStart && h.fileId ? ids.get(h.fileId) : undefined;
    if (mine) return mine;
    const already = added.find((a) => a.name === h.name);
    if (already) return already.key;
    const fresh = { key: `r${record.nextKey + added.length}`, fileId: null, name: h.name };
    added.push(fresh);
    return fresh.key;
  };
  const rows = (list: unknown, map: (row: Json) => Json) => ((list as Json[] | undefined) ?? []).map(map);
  const taken = new Set(record.events.map((e) => String(e.json.id)));
  const id = freshId(taken, String(json.id));

  const built = tables?.find((t) => t.event === String(json.id));
  const details = built?.details;
  // The record's SAFEs and notes where Modeling starts, by id: only these can convert in a round the record records.
  const start = tables?.[0]?.capTable;
  const recordConvertibles = new Set([...(start?.unconvertedSafes ?? []).map((f) => f.id), ...(start?.unconvertedNotes ?? []).map((n) => n.id)]);
  const safeIds = new Set(record.events.flatMap((e) => [...rows(e.json.safes, (r) => r), ...rows(e.json.notes, (r) => r)].map((r) => String(r.id))));

  let full: Json;
  switch (String(json.type)) {
    case "issue":
      full = { id, date: json.date ?? "", type: "issue", security: json.security, issues: rows(json.issues, (r) => ({ ...r, holder: holder(r.holder) })) };
      break;
    // R1's percentage is worked out from the table; its papers give the shares issued, so it's recorded as an issue.
    case "issue_percent":
      full = {
        id, date: json.date ?? "", type: "issue", security: json.security,
        issues: [{ holder: holder(json.holder), shares: details?.kind === "issue_percent" ? details.sharesIssued.toFixed() : "" }],
      };
      break;
    case "safes":
    case "notes": {
      const list = String(json.type);
      full = {
        ...json,
        id,
        date: json.date ?? "",
        [list]: rows(json[list], (r) => {
          const fresh = freshId(safeIds, String(r.id));
          safeIds.add(fresh);
          return { ...r, id: fresh, holder: holder(r.holder) };
        }),
      };
      break;
    }
    case "grant_options":
    case "issue_warrants": {
      const list = json.type === "grant_options" ? "grants" : "warrants";
      full = { ...json, id, date: json.date ?? "", [list]: rows(json[list], (r) => ({ ...r, holder: holder(r.holder) })) };
      break;
    }
    case "priced_round":
      full = recordedFrom(json, id, holder, built, (sid) => recordConvertibles.has(sid));
      break;
    default:
      full = { ...json, id, date: json.date ?? "" };
  }
  const { blank, numbers } = blankedOut(full, NUMBERS[String(full.type)] ?? ["date"]);
  const { draft, key: recorded } = appendEvent(record, { json: blank, trial: numbers }, added);
  // A round by its series' name, "Series C Preferred"; anything else by its title, "SAFEs".
  const title = blank.type === "recorded_round" ? String((blank.series as Json | undefined)?.name ?? eventTitle(draft, blank)) : eventTitle(draft, blank);
  return { record: draft, key: recorded, title };
}

/**
 * A priced round, worked out from its terms, as a round as recorded (L13), every number as its working had it: its
 * series and terms, how it ranks, each investment a purchase with its count blank, each of the record's SAFEs and
 * notes it converted, into its series or one of its own as the working had them, the term sheet's pre-money and pool
 * target, and L13's toggles it sets. `built` is the table after it, as worked out, with what it worked out.
 */
function recordedFrom(json: Json, id: string, holder: (key: unknown) => string, built: TableAfter | undefined, converts: (id: string) => boolean): Json {
  const round = built?.details.kind === "priced_round" ? (built.details as Extract<EventDetails, { kind: "priced_round" }>) : null;
  const series = (json.series as Json | undefined) ?? {};
  const seriesId = String(series.id);
  // Each SAFE or note of the record's it converted, into the round's series or one of its own (R28, L13).
  const securities = built?.capTable.securities ?? [];
  const given = new Set<string>();
  const into = (sid: string): unknown => {
    if (sid === seriesId) return seriesId;
    if (given.has(sid)) return sid;
    given.add(sid);
    const s = securities.find((x) => x.id === sid);
    return { id: sid, name: s?.name ?? sid, original_issue_price: s && "originalIssuePrice" in s ? s.originalIssuePrice.toFixed() : "" };
  };
  const rows = (list: unknown) => (list as Json[] | undefined) ?? [];
  const conversions = [
    ...(round?.safeConversions ?? []).filter((c) => converts(c.safe)).map((c) => ({ safe: c.safe, shares: "", series: into(c.series) })),
    ...(round?.noteConversions ?? []).filter((c) => converts(c.note)).map((c) => ({ note: c.note, shares: "", series: into(c.series) })),
  ];
  // L13's toggles the round sets: a round as recorded is checked under them, as a priced round is worked out.
  const toggles = Object.fromEntries(
    ["anti_dilution_shares_in_post", "anti_dilution_include_unissued_pool_in_a", "anti_dilution_exempts_conversions", "anti_dilution_cp2_rounding"].filter((k) => json[k] != null).map((k) => [k, json[k]]),
  );
  return {
    id,
    date: json.date ?? "",
    type: "recorded_round",
    series,
    price_per_share: json.price_per_share ?? (round ? round.price.toFixed() : ""),
    purchases: rows(json.investments).map((r) => ({ holder: holder(r.holder), amount: r.amount, shares: "" })),
    conversions,
    seniority: json.seniority,
    pre_money: json.pre_money ?? (round ? round.preMoney.toFixed() : ""),
    ...(json.pool_target_unissued_percent_post != null && json.pool_target_unissued_percent_post !== "" ? { pool_target_unissued_percent_post: json.pool_target_unissued_percent_post } : {}),
    ...toggles,
  };
}

/** The event with its numbers blank, and the numbers it had, in its shape, to show beside the blanks. */
function blankedOut(full: Json, paths: string[]): { blank: Json; numbers: Json } {
  const blank = blanked(full, paths);
  const numbers = numbersOf(full, paths);
  if (blank.type === "recorded_round") {
    // The term sheet's fields are the check's, optional: the number beside them, nothing in the record until typed.
    delete blank.pre_money;
    delete blank.pool_target_unissued_percent_post;
    // A series of its own's issue price is a number too.
    (blank.conversions as Json[]).forEach((c, i) => {
      if (typeof c.series !== "object" || c.series === null) return;
      (c.series as Json).original_issue_price = "";
      const conversions = (numbers.conversions as Json[] | undefined) ?? (blank.conversions as Json[]).map((): Json => ({}));
      conversions[i] = { series: { original_issue_price: ((full.conversions as Json[])[i]!.series as Json).original_issue_price } };
      numbers.conversions = conversions;
    });
  }
  return { blank, numbers };
}

/** What's beside a blank number recorded from a round worked out from its terms (11k1b): "Worked out from its terms: …". */
export const WORKED_OUT_LABEL = "Worked out from its terms";

/**
 * 11k1b (P12): a round worked out from its terms, already in the record, recorded from its papers in place: a round as
 * recorded (L13) with the same id, date and place, so the events after it still name it. What isn't a number is filled
 * in, as P10 does, and every number is blank, with the worked-out one beside it. The round as it was is kept with the
 * event while the page is open, to put back while its numbers are still blank. `tables` are the record's, as last built.
 */
export function recordInPlace(record: RoundsDraft, key: string, tables: TableAfter[] | null): RoundsDraft {
  const event = record.events.find((e) => e.key === key);
  if (!event || (event.json.type !== "priced_round" && event.json.type !== "create_pool")) return record;
  const json = event.json;
  const built = tables?.find((t) => t.event === String(json.id));
  // 11k1c (P13): an option pool worked out from a percentage (R2) is, from its papers, the plan's adoption (L4): the
  // plan's reserve, its shares reserved blank, the shares it worked out to beside them.
  if (json.type === "create_pool") {
    const created = built?.details.kind === "create_pool" ? (built.details as Extract<EventDetails, { kind: "create_pool" }>).poolCreated.toFixed() : "";
    const adoption: Json = { id: json.id, date: json.date ?? "", type: "plan_increase", shares_reserved: "" };
    return {
      ...record,
      events: record.events.map((e) => (e.key === key ? { ...e, json: adoption, trial: created ? { shares_reserved: created } : {}, trialLabel: WORKED_OUT_LABEL, workedOut: structuredClone(json) } : e)),
    };
  }
  // Each SAFE and note it converted is the record's own: they're all named in it.
  const full = recordedFrom(json, String(json.id), (k) => String(k ?? ""), built, () => true);
  const { blank, numbers } = blankedOut({ ...full, date: json.date ?? "" }, NUMBERS.recorded_round!.filter((p) => p !== "date"));
  return {
    ...record,
    events: record.events.map((e) => (e.key === key ? { ...e, json: blank, trial: numbers, trialLabel: WORKED_OUT_LABEL, workedOut: structuredClone(json) } : e)),
  };
}

/** Whether a round or option pool recorded in place still has every number blank (11k1b, 11k1c): only then can it be put back. */
export function stillBlank(event: EventDraft): boolean {
  const j = event.json;
  const empty = (v: unknown) => v == null || v === "";
  if (j.type === "plan_increase") return empty(j.shares_reserved);
  const rows = (list: unknown) => (list as Json[] | undefined) ?? [];
  return (
    empty(j.price_per_share) &&
    empty(j.pre_money) &&
    empty(j.pool_target_unissued_percent_post) &&
    empty(j.plan_shares_reserved) &&
    Object.values((j.conversion_prices as Json | undefined) ?? {}).every(empty) &&
    rows(j.purchases).every((p) => empty(p.amount) && empty(p.shares)) &&
    rows(j.conversions).every((c) => empty(c.shares) && (typeof c.series !== "object" || c.series === null || empty((c.series as Json).original_issue_price)))
  );
}

/** "Put back the round worked out from its terms" (11k1b): the round as it was, before it was recorded in place. */
export function putBack(record: RoundsDraft, key: string): RoundsDraft {
  return {
    ...record,
    events: record.events.map((e) => {
      if (e.key !== key || !e.workedOut) return e;
      const { workedOut, trial: _t, trialLabel: _l, ...rest } = e;
      return { ...rest, json: workedOut };
    }),
  };
}
