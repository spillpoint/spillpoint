// An OCF export opened with its history (12d1; notes/plan-ocf-history.md, section 6; P20): what the import review says
// about it, the questions its blanks ask, and the record it opens as. The engine's readOcfLedger reads the package's
// transactions as a ledger's events (O22 to O28); here they're put in plain words, and the ledger, its blanks answered,
// becomes the page's record, its events kept as the engine gives them (P6).
//
// Every note readOcfLedger can give has its words here, or in ocfImport.ts where it's readOcf's and says the same of a
// history. None shows its code, a field's name or a transaction's id: a transaction is what it did, whose, and when.
//
// **Once for each kind** (12d2): notes of one kind whose words differ only by the series are one line, naming each, here
// and in the cap table's review (`onceForSeries`).
//
// **What an export would ask** (12d2, the plan's answer 9): what the package says that the record has no field for, each
// class's votes a share, a conversion's rounding, a cancellation's reason in its own words, is readOcfLedger's
// `export_answers`, kept in the file (`ocf_answers`, C13), so "Export to OCF" asks only what the package didn't say.
//
// **The purchase amounts nobody gave** (P20, 12d1): OCF's amount paid, `cost_basis`, is optional, and without it
// a purchase's amount is its shares times its price (O25), which can be a dollar or two off what was wired. Each such
// purchase is marked on the record as worked out, so it's never later taken for the papers' own.

import { D } from "spillpoint";
import type { CapTableImport, ImportNote, OcfLedgerImport } from "spillpoint";

import { dateText, listed, possessive, strikeText } from "./format.ts";
import { eventOf } from "./ocfExport.ts";
import { amountOf, blankKey, count, exactAmount, fillNote, fillSeries, noteContext, noteSaid, onceForSeries, price, question, safeWithCap } from "./ocfImport.ts";
import type { NoteContext, Package, Question, Said, Terms } from "./ocfImport.ts";
import type { Rounds } from "./rounds.ts";
import { lastOnOrBefore } from "./rounds.ts";

type Json = Record<string, unknown>;

/** A line of the review: a sentence, or one with the lines it sums up, closed until opened. */
export type ReviewLine = string | { text: string; details: string[] };

const eventsOf = (history: OcfLedgerImport) => (history.ledger.events as Json[] | undefined) ?? [];
const day = (iso: unknown) => dateText(String(iso)) ?? String(iso);

/** "This export has its history: 22 events, from Jan 15, 2021 to Mar 1, 2025." Null with no events: there's no history to open. */
export function historyLine(history: OcfLedgerImport): string | null {
  const dates = eventsOf(history).map((e) => String(e.date));
  const [first, last] = [dates[0], dates.at(-1)];
  if (!first || !last) return null;
  const events = dates.length === 1 ? "1 event" : `${dates.length} events`;
  return `This export has its history: ${events}, ${first === last ? `on ${day(first)}` : `from ${day(first)} to ${day(last)}`}.`;
}

// ---------- the notes, in plain words ----------

/** What a transaction is on: "stock", "option", "warrant", or "SAFE" or "note" by the convertible itself. */
function onWhat(type: string, issued: Json | undefined): string {
  if (type.startsWith("TX_STOCK_")) return "stock";
  if (type.startsWith("TX_WARRANT_")) return "warrant";
  if (type.startsWith("TX_CONVERTIBLE_")) return issued?.convertible_type === "NOTE" ? "note" : "SAFE";
  return "option";
}

const DONE: Record<string, string> = {
  RETRACTION: "retraction", TRANSFER: "transfer", REPURCHASE: "repurchase", CANCELLATION: "cancellation", EXERCISE: "exercise", CONVERSION: "conversion",
  REPRICING: "repricing", REISSUANCE: "reissue", CONSOLIDATION: "consolidation", RELEASE: "release",
};

/**
 * An object in the package as a sentence names it, never by its id: a transaction by what it did, whose, and when,
 * "Angel S's SAFE conversion on Aug 1, 2022"; a stakeholder, class, plan or financing by its name.
 */
function named(id: string, pkg: Package): string {
  const o = pkg.object(id);
  const type = String(o?.object_type ?? "");
  if (!o) return "one of the package's objects";
  if (type === "ISSUER" || type === "STAKEHOLDER" || type === "STOCK_CLASS") return pkg.name(id);
  if (type === "STOCK_PLAN") return `the ${pkg.name(id)}`;
  if (type === "FINANCING") return `the financing "${pkg.name(id)}"`;
  const on = o.date ? ` on ${day(o.date)}` : "";
  if (type === "TX_STOCK_CLASS_SPLIT") return `${possessive(pkg.name(String(o.stock_class_id)))} split${on}`;
  if (type === "TX_STOCK_CLASS_CONVERSION_RATIO_ADJUSTMENT") return `${possessive(pkg.name(String(o.stock_class_id)))} conversion price change${on}`;
  if (type === "TX_STOCK_PLAN_POOL_ADJUSTMENT") return `the change in the shares the ${pkg.name(String(o.stock_plan_id))} reserves${on}`;
  if (type === "TX_STOCK_PLAN_RETURN_TO_POOL") return `the return of shares to the ${pkg.name(String(o.stock_plan_id))}${on}`;
  // A consolidation names several securities, all one holder's.
  const security = String(o.security_id ?? (o.security_ids as unknown[] | undefined)?.[0] ?? "");
  const issued = pkg.issuance(security);
  const holder = pkg.name(String(o.stakeholder_id ?? issued?.stakeholder_id ?? ""));
  const what = onWhat(type, issued);
  const did = /_([A-Z]+)$/.exec(type)?.[1] ?? "";
  const words = did === "ISSUANCE" ? { stock: "stock issue", option: "option grant" }[what] ?? what : `${what} ${DONE[did] ?? "transaction"}`;
  return `${possessive(holder)} ${words}${on}`;
}

/** A security as its issuance has it: "Employee D's 400,000 Common Stock", "Employee B's 180,000 options", "Trust V's SAFE". */
function security(id: string, pkg: Package): string {
  const o = pkg.issuance(id);
  if (!o) return "a security";
  const holder = possessive(pkg.name(String(o.stakeholder_id ?? "")));
  const what = onWhat(String(o.object_type), o);
  if (what === "stock") return `${holder} ${count(o.quantity ?? "0")} ${pkg.name(String(o.stock_class_id))}`;
  if (what === "option") return `${holder} ${count(o.quantity ?? "0")} options`;
  return `${holder} ${what}`;
}

/** Whether a security is several, shares or options, or one: a SAFE, a note or a warrant. */
const several = (id: string, pkg: Package) => ["stock", "option"].includes(onWhat(String(pkg.issuance(id)?.object_type ?? ""), pkg.issuance(id)));

/** Words written on an object, by OCF's field for them. */
function written(n: ImportNote, pkg: Package): string {
  const what = named(n.subject ?? "", pkg);
  if (n.field === "reason_text") return `The reason written on ${what}`;
  if (n.field === "consideration_text") return `What was given for the shares, as written on ${what}`;
  return `The comments on ${what}`;
}

/** The series of a round or a later closing. */
function seriesOf(event: Json, events: Json[]): string {
  const round = event.type === "later_closing" ? events.find((e) => e.id === event.round) : event;
  return String((round?.series as Json | undefined)?.name ?? "");
}

/**
 * A round or a later closing as the review names it, "the Series A Preferred round", "Series A Preferred's later closing
 * on Jun 15, 2024"; and several alike together, "the Seed Preferred and Series B Preferred rounds".
 */
function roundNames(event: Json, series: string[]): string {
  const one = series.length === 1;
  if (event.type === "later_closing") return `${listed(series.map(possessive))} later ${one ? "closing" : "closings"} on ${day(event.date)}`;
  return `the ${listed(series)} ${one ? "round" : "rounds"}`;
}

/** The history's own notes (O23 to O26), and `readOcf`'s that say something else of a history, each in plain words. */
const LINES: Record<string, (n: ImportNote, at: { history: OcfLedgerImport; pkg: Package; asOf: string }) => Said> = {
  // O11: what OCF has no field for, and where each goes on a record of events.
  no_dividend_field: () => "OCF has no field for cumulative dividends. If a series has them, add them to its round on the Ledger.",
  no_conversion_group_field: () =>
    "OCF has no field for series that must convert together, and a record of events has no place for one yet. If the charter makes them vote as a class, open the export as a cap table instead, and add that in the editor.",
  no_carve_out_field: () => "OCF has no field for a management carve-out. If the sale has one, add it on Payouts, under Exit terms.",
  no_anti_dilution_field: (n, { pkg }) => ({
    series: pkg.name(n.subject!),
    words: (series) =>
      (series.length === 1
        ? `OCF has no field for ${possessive(series[0]!)} anti-dilution, so it's read as none. If the charter has it, set it on its round on the Ledger`
        : `OCF has no field for the anti-dilution of ${listed(series)}, so each is read as having none. If the charter gives any of them some, set it on that series' round on the Ledger`) +
      ": the check of a later round reads it. A sale doesn't need it: any adjustment is already in the conversion price.",
  }),

  // O23: the company, its classes and its plan.
  issuer_authorized_set_aside: () => "The company's own total of authorized shares isn't kept: the Ledger holds each class's.",
  authorized_as_of: (n, { pkg, asOf }) => ({
    series: pkg.name(n.subject!),
    words: (series) =>
      series.length === 1
        ? `${possessive(series[0]!)} authorized shares changed along the way. The Ledger holds one number for each class, so it's the one as of ${asOf}.`
        : `The authorized shares of ${listed(series)} changed along the way. The Ledger holds one number for each class, so each is the one as of ${asOf}.`,
  }),
  plan_adoption_dated: (n, { history, pkg }) => {
    const plan = pkg.name(n.subject!);
    const adopted = eventsOf(history).find((e) => e.id === n.subject);
    const on = day(adopted?.date);
    if (n.field === "board_approval_date") return `The ${possessive(plan)} adoption is dated by its board approval, ${on}.`;
    if (n.field === "stockholder_approval_date") return `The ${plan} gives no board approval date, so its adoption is dated by its stockholders' approval, ${on}.`;
    return pkg.objects().some((o) => o.stock_plan_id === n.subject)
      ? `The ${plan} gives no approval date, so its adoption is dated by the first transaction under it, ${on}.`
      : `The ${plan} gives no approval date, and nothing was issued under it, so its adoption is dated ${on}, the package's date.`;
  },
  plan_answer_from_returns: (n, { history, pkg }) => {
    const back = (history.ledger.plan as Json | undefined)?.returns_to_pool === true;
    return back
      ? `Cancelled shares are read as going back to the ${pkg.name(n.subject!)}: every one cancelled so far did. The Equity plan card on the Ledger has the answer, to change if the plan says otherwise.`
      : `Cancelled shares are read as retired, not going back to the ${pkg.name(n.subject!)}: none cancelled so far did. The Equity plan card on the Ledger has the answer, to change if the plan says otherwise.`;
  },
  plan_stock_returned: (n, { pkg, asOf }) => {
    const tx = pkg.object(n.subject!);
    return `The ${count(tx?.quantity ?? "0")} shares in ${named(n.subject!, pkg)} came from the plan, so they go back to it. The cap table as of ${asOf} retires them instead, so its unissued pool is that much smaller.`;
  },

  // O24: lots, and what the package gives them that the ledger has no place for.
  retracted_left_out: (n, { pkg }) =>
    `${security(n.subject!, pkg)} ${several(n.subject!, pkg) ? "were retracted, so they're" : "was retracted, so it's"} left out, as if never issued.`,
  kept_in_lot: (n, { pkg }) => {
    const left = pkg.objects().find((o) => o.balance_security_id === n.subject);
    return left
      ? `What ${named(String(left.id), pkg)} left, ${security(n.subject!, pkg)}, stays in the lot it came from. The new number the export gives it isn't kept.`
      : `${security(n.subject!, pkg)} were issued again, in place of the same shares, so they stay in their first lot. The new number the export gives them isn't kept.`;
  },
  convertible_named_by_last_id: (n, { pkg }) => `${security(n.subject!, pkg)} changed hands along the way. The Ledger has it as one, transferred from holder to holder, not as a new one each time.`,
  balance_repriced: (n, { pkg }) => {
    const o = pkg.issuance(n.subject!);
    const left = pkg.objects().find((x) => x.balance_security_id === n.subject);
    const strike = amountOf(o, "exercise_price");
    return `What ${left ? named(String(left.id), pkg) : "an earlier transaction"} left, ${security(n.subject!, pkg)}, is given at another price${strike ? `, ${strikeText(strike)} a share` : ""}, so the Ledger has a repricing right after it.`;
  },
  transfer_price_not_kept: (n, { pkg }) => {
    const o = pkg.issuance(n.subject!);
    const at = amountOf(o, "share_price");
    return `${security(n.subject!, pkg)}, transferred on ${day(o?.date)}, ${at ? `are given at ${price(at)} a share` : "are given a price"}. A transfer on the Ledger moves shares and has no price, so it isn't kept.`;
  },
  stock_cancellation_as_repurchase: (n, { pkg }) => {
    const tx = pkg.object(n.subject!);
    return `The ${count(tx?.quantity ?? "0")} shares in ${named(n.subject!, pkg)} are read as repurchased, with no price paid: it's how shares leave a lot on the Ledger. If something was paid for them, add it there.`;
  },
  warrant_rest_cancelled: (n, { pkg }) => `${named(n.subject!, pkg)} was for part of it, and the export doesn't say what became of the rest, so the rest is read as cancelled that day.`,
  warrant_expiry_cancelled: (n, { pkg }) => `${security(n.subject!, pkg)} expired on ${day(pkg.issuance(n.subject!)?.warrant_expiration_date)}, so the Ledger cancels what was left of it the day after.`,
  warrant_expiry_not_kept: (n, { pkg }) => `${security(n.subject!, pkg)} expires on ${day(pkg.issuance(n.subject!)?.warrant_expiration_date)}. A warrant on the Ledger has no expiry, so it isn't kept: if it expires unexercised, record it as cancelled.`,

  // O25: rounds.
  financing_name_not_kept: (n, { history, pkg }) => {
    const round = eventsOf(history).find((e) => e.id === n.subject);
    const series = String((round?.series as Json | undefined)?.name ?? "");
    return `The export calls the ${series} round "${pkg.name(n.subject!)}". A round on the Ledger is named by its series, so that name isn't kept.`;
  },
  financing_date_differs: (n, { history, pkg }) => {
    const round = eventsOf(history).find((e) => e.id === n.subject)!;
    return `The export dates ${roundNames(round, [seriesOf(round, [])])} ${day(pkg.object(n.subject!)?.date)}, but its first shares were issued on ${day(round.date)}, which is the date the Ledger has.`;
  },
  round_price_from_purchases: (n, { history }) => {
    const round = eventsOf(history).find((e) => e.id === n.subject)!;
    const paid = `${price(new D(String(round.price_per_share)))} a share`;
    return {
      series: seriesOf(round, []),
      words: (series) =>
        series.length === 1
          ? `The export gives ${series[0]} no price of its own, so its round is recorded at what its purchases paid, ${paid}.`
          : `The export gives ${listed(series)} no prices of their own, so each round is recorded at what its purchases paid, ${paid}.`,
    };
  },
  purchase_amounts_worked_out: (n, { history, pkg }) => {
    const events = eventsOf(history);
    const round = events.find((e) => e.id === n.subject)!;
    const of = (round.purchases as Json[]).length;
    const without = (workedOutAmounts(history, pkg)[String(round.id)] ?? []).length;
    const which = without < of ? `for ${without} of the ${of} purchases` : of === 1 ? "for the purchase" : `for the ${of} purchases`;
    return {
      series: seriesOf(round, events),
      words: (series) => {
        const one = without === 1 && series.length === 1;
        return (
          `The export gives no amount paid ${which} in ${series.length === 1 ? "" : "each of "}${roundNames(round, series)}, so ${one ? "it's" : "each is"} worked out from ` +
          `${without === 1 ? "its" : "the"} shares and price. The Ledger marks ${one ? "it" : "each"} until you enter or confirm the amount from the papers.`
        );
      },
    };
  },
  no_term_sheet_field: (n, { history }) => {
    const round = eventsOf(history).find((e) => e.id === n.subject)!;
    return {
      series: seriesOf(round, eventsOf(history)),
      words: (series) =>
        `OCF has no field for the term sheet's pre-money or option pool, so ${roundNames(round, series)} ${series.length === 1 ? "has" : "have"} neither. ` +
        `Add them to ${series.length === 1 ? "it" : "each"} on the Ledger, and its check compares the round with them.`,
    };
  },
  later_closing_conversion_price: (n, { pkg }) => {
    const tx = pkg.object(n.subject!);
    return {
      series: pkg.name(String(tx?.stock_class_id)),
      words: (series) =>
        series.length === 1
          ? `${possessive(series[0]!)} conversion price change on ${day(tx?.date)} came at a later closing. The Ledger has it on the round itself, as the price after its last closing.`
          : `The conversion price changes of ${listed(series)} on ${day(tx?.date)} came at a later closing. The Ledger has each on the round itself, as the price after its last closing.`,
    };
  },

  // O26.
  split_before_issued: (n, { pkg }) => {
    const tx = pkg.object(n.subject!);
    return {
      series: pkg.name(String(tx?.stock_class_id)),
      words: (series) =>
        series.length === 1
          ? `${possessive(series[0]!)} split on ${day(tx?.date)} is left out: none had been issued before that day, so it changed nothing.`
          : `The splits of ${listed(series)} on ${day(tx?.date)} are left out: no shares of theirs had been issued before that day, so they changed nothing.`,
    };
  },
};

/** A sentence's first letter, when a name or a lowercase word starts it. */
const sentence = (s: string) => s.replace(/^[a-z]/, (c) => c.toUpperCase());

/**
 * Whether words written on a transaction are one of the export's answers (12d2): a cancellation's reason, which the
 * Ledger has no place for in the package's own words, but an export to OCF asks for. Its blank is named for the event
 * the transaction was read into.
 */
function keptForExport(n: ImportNote, history: OcfLedgerImport, pkg: Package): boolean {
  const events = new Set(history.sources.filter((s) => s.from.includes(n.subject ?? "")).map((s) => s.event));
  return history.export_answers.some((a) => a.field === n.field && a.value === pkg.object(n.subject ?? "")?.[n.field ?? ""] && a.id !== null && events.has(eventOf(a.id) ?? ""));
}

/** Reasons and comments: one said in full, more summed up in a line that opens to say which. */
function writtenLine(notes: ImportNote[], pkg: Package, kept: boolean): ReviewLine[] {
  if (notes.length === 0) return [];
  const [first] = notes;
  const comments = notes.length > 1 || first!.field === "comments";
  // Only a reason is ever one of the export's answers.
  const what = notes.length === 1 ? written(first!, pkg) : `${notes.length} ${kept ? "reasons" : "reasons and comments"} written in the export`;
  const text = kept
    ? `${what} ${comments ? "have" : "has"} no place on the Ledger. When you save, the file keeps ${comments ? "them" : "it"} for an export to OCF, which asks for ${comments ? "them" : "it"}.`
    : `${what} ${comments ? "aren't kept: the Ledger has no place for them" : "isn't kept: the Ledger has no place for it"}.`;
  return [notes.length === 1 ? text : { text, details: notes.map((t) => `${written(t, pkg)}.`) }];
}

/**
 * The report's notes for an export opened with its history, in plain words, in the engine's order, notes that differ
 * only by the series said once (12d2). Words written on the package's objects, a reason or a comment, can be on every
 * transaction, so more than one is summed up in a line that opens to say which: those the file keeps for an export
 * to OCF, and those nothing keeps.
 */
export function historyLines(history: OcfLedgerImport, table: CapTableImport, pkg: Package): ReviewLine[] {
  const asOf = day(history.as_of);
  const series = new Map(eventsOf(history).filter((e) => e.type === "recorded_round").map((e) => [String((e.series as Json).id), e.series as Json]));
  const base = noteContext(table, asOf);
  const context: NoteContext = { ...base, security: (id) => series.get(id) ?? base.security(id) };
  const texts = history.report.notes.filter((n) => n.code === "text_not_carried");
  const kept = texts.filter((n) => keptForExport(n, history, pkg));
  // Every reason and comment stands where the first of them does.
  const WRITTEN = "\u0001";
  const lines = onceForSeries(
    history.report.notes
      .filter((n) => n === texts[0] || !texts.includes(n))
      .map((n) => ({ code: n.code, said: n === texts[0] ? WRITTEN : (LINES[n.code]?.(n, { history, pkg, asOf }) ?? noteSaid(n, context, pkg)) })),
  );
  return lines.flatMap((line) => (line === WRITTEN ? [...writtenLine(texts.filter((n) => !kept.includes(n)), pkg, false), ...writtenLine(kept, pkg, true)] : [sentence(line)]));
}

// ---------- the terms to fill in ----------

/** The plan's answer, as the review's choices have it: that its cancelled shares go back. */
const RETURNS = "yes";

/**
 * One question for each blank the history leaves (O22): `readOcf`'s kinds of question, of every series, SAFE and note in
 * the history, converted ones too, since a round's check reads a converted SAFE's terms; and whether the plan takes its
 * cancelled shares back (L4). A series of its own that SAFEs converted into has its round's rights on the Ledger (L13),
 * so its round's question is asked once, for both; its issue price and conversion price are its own, so those are asked
 * of each (12g).
 */
export function historyQuestions(history: OcfLedgerImport, pkg: Package): Question[] {
  const events = eventsOf(history);
  const rounds = events.filter((e) => e.type === "recorded_round");
  const listed = (type: string) => events.filter((e) => e.type === type).flatMap((e) => e[type] as Json[]);
  const series = seriesIssued(events);
  const terms: Terms = {
    security: (id) => series.find((s) => s.id === id),
    safe: (id) => listed("safes").find((f) => f.id === id),
    note: (id) => listed("notes").find((n) => n.id === id),
  };
  return history.to_fill.flatMap((blank): Question[] => {
    if (blank.plan != null) {
      return [
        {
          key: blankKey(blank),
          blank,
          label: "Do cancelled grants and repurchased plan stock go back to the plan?",
          hint: `OCF doesn't say for the ${pkg.name(blank.plan)}, so it's from the plan document. One answer covers cancellations, expiries, forfeitures and repurchases.`,
          choices: [
            { value: RETURNS, label: "Yes, they go back to the plan" },
            { value: "no", label: "No, they're retired" },
          ],
        },
      ];
    }
    if (blank.security == null) return [question(blank, terms, pkg)];
    const its = series.find((s) => s.id === blank.security);
    const priced = blank.field === "original_issue_price" || blank.field === "conversion_price";
    if (!its || (its.own && !priced)) return [];
    const q = question(blank, terms, pkg);
    if (blank.field === "conversion_price") {
      // A round on the Ledger issues a series converting at its issue price, so that's the answer one click gives.
      const at = (answers: Record<string, string>) => its.price ?? answers[blankKey({ security: its.id, field: "original_issue_price" })] ?? "";
      return [{ ...q, shortcuts: [{ label: its.price ? `Its issue price, ${price(new D(its.price))}` : "Its issue price", sets: (answers) => ({ [q.key]: at(answers) }) }] }];
    }
    if (priced) return [q];
    const own = rounds
      .filter((e) => (e.series as Json).id === blank.security)
      .flatMap((e) => (e.conversions as Json[]).flatMap((c) => (typeof c.series === "object" && c.series !== null ? [String((c.series as Json).name)] : [])));
    return [own.length > 0 ? { ...q, hint: `${q.hint} The answer is ${own.map(possessive).join(" and ")} too, issued in the same round.` } : q];
  });
}

/** A series the history's rounds issue, a round's or one of its own that SAFEs converted into, and its issue price, null where it's asked. */
interface SeriesIssued extends Json {
  id: string;
  name: string;
  own: boolean;
  price: string | null;
}

function seriesIssued(events: Json[]): SeriesIssued[] {
  return events
    .filter((e) => e.type === "recorded_round")
    .flatMap((e) => [
      { ...(e.series as Json), own: false, price: String(e.price_per_share) } as SeriesIssued,
      ...(e.conversions as Json[]).flatMap((c) => {
        const own = c.series as Json | string;
        return typeof own === "object" ? [{ ...own, own: true, price: own.original_issue_price == null ? null : String(own.original_issue_price) } as SeriesIssued] : [];
      }),
    ]);
}

/** What the package says a class converts at; null where it gives no conversion right. */
function convertsAt(cls: string, pkg: Package): string | null {
  const right = (pkg.object(cls)?.conversion_rights as Json[] | undefined)?.[0];
  return amountOf(right?.conversion_mechanism as Json | undefined, "conversion_price")?.toFixed() ?? null;
}

/**
 * 12g: a round on the Ledger issues a series converting at its issue price, and only a later round changes that (L13). So
 * where the export leaves a series' price or its conversion price to be asked, an answer that has it converting at any
 * other price can't be kept with its history, and the export opens as a cap table instead. Null when each can be.
 */
export function cannotHold(history: OcfLedgerImport, answers: Record<string, string>, pkg: Package): string | null {
  const asked = new Set(history.to_fill.map(blankKey));
  for (const s of seriesIssued(eventsOf(answeredHistory(history, answers)))) {
    const converting = blankKey({ security: s.id, field: "conversion_price" });
    const isAsked = asked.has(converting);
    if (!isAsked && !asked.has(blankKey({ security: s.id, field: "original_issue_price" }))) continue;
    const at = isAsked ? exactAmount(answers[converting] ?? "") : convertsAt(s.id, pkg);
    if (at == null || s.price == null || new D(at).eq(s.price)) continue;
    // Two prices the page would round to the same words are given in full.
    const same = price(new D(at)) === price(new D(s.price));
    const words = (p: string) => (same ? `$${new D(p).toFixed()}` : price(new D(p)));
    return (
      `${s.name} ${isAsked ? "would convert" : "converts"} at ${words(at)} a share, not at its issue price, ${words(s.price)}. A round on the Ledger issues a series ` +
      `converting at its issue price, and only a later round changes that, so its history can't hold it. Choose "Open it as a cap table as of ${day(history.as_of)}", above, to use it.`
    );
  }
  return null;
}

/** The history with its blanks answered. */
const answeredHistory = (history: OcfLedgerImport, answers: Record<string, string>): OcfLedgerImport => ({ ...history, ledger: answeredLedger(history, answers) });

/** The ledger with its blanks answered, ready for `buildLedger`. */
function answeredLedger(history: OcfLedgerImport, answers: Record<string, string>): Json {
  const ledger = structuredClone(history.ledger) as Json & { events: Json[]; plan?: Json };
  for (const blank of history.to_fill) {
    const answer = answers[blankKey(blank)];
    // A series of its own's blank is its round's, answered there. A conversion price has no place of its own in a round:
    // it's the issue price (`cannotHold`).
    if (answer == null || blank.field === "conversion_price") continue;
    if (blank.plan != null) ledger.plan!.returns_to_pool = answer === RETURNS;
    if (blank.field === "original_issue_price") {
      for (const own of ledger.events.flatMap((e) => (e.type === "recorded_round" ? (e.conversions as Json[]).map((c) => c.series) : []))) {
        if (typeof own === "object" && own !== null && (own as Json).id === blank.security) (own as Json).original_issue_price = exactAmount(answer);
      }
      continue;
    }
    for (const e of ledger.events) {
      if (blank.security != null && e.type === "recorded_round" && (e.series as Json).id === blank.security) fillSeries(e.series as Json, blank.field, answer);
      if (blank.safe != null && e.type === "safes") e.safes = (e.safes as Json[]).map((f) => (f.id === blank.safe ? safeWithCap(f, answer) : f));
      if (blank.note != null && e.type === "notes") for (const n of e.notes as Json[]) if (n.id === blank.note) fillNote(n, blank.field, answer);
    }
  }
  return ledger;
}

// ---------- the record it opens as ----------

/**
 * The purchases whose amounts the engine worked out from their shares and price, by event and lot (O25): those whose
 * issuance gives no amount paid above $0.
 */
export function workedOutAmounts(history: OcfLedgerImport, pkg: Package): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const e of eventsOf(history)) {
    if (e.type !== "recorded_round" && e.type !== "later_closing") continue;
    const lots = (e.purchases as Json[]).map((p) => String(p.lot)).filter((lot) => !amountOf(pkg.issuance(lot), "cost_basis")?.gt(0));
    if (lots.length > 0) out[String(e.id)] = lots;
  }
  return out;
}

/**
 * The record an export opens as with its history (P20): the company, holders, plan and events as readOcfLedger gives
 * them, the blanks answered; no paper marked as had; Modeling starting as of the package's date, so Payouts pays the
 * package's own cap table (L18, P15); and the purchase amounts worked out marked.
 */
export function historyRecord(history: OcfLedgerImport, answers: Record<string, string>, pkg: Package): Rounds {
  const ledger = answeredLedger(history, answers) as { company?: Json; holders: Json[]; plan?: Json; events: Json[] };
  const marked = workedOutAmounts(history, pkg);
  return {
    ...(ledger.company ? { company: ledger.company } : {}),
    holders: ledger.holders,
    ...(ledger.plan ? { plan: ledger.plan } : {}),
    events: ledger.events,
    after: String(ledger.events[lastOnOrBefore(ledger.events, history.as_of)]?.id ?? ""),
    asOf: history.as_of,
    ...(Object.keys(marked).length > 0 ? { workedOutAmounts: marked } : {}),
  };
}
