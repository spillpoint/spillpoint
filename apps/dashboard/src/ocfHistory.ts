// An OCF export opened with its history (12d1; notes/plan-ocf-history.md, section 6; P20): what the import review says
// about it, the questions its blanks ask, and the record it opens as. The engine's readOcfLedger reads the package's
// transactions as a ledger's events (O22 to O28); here they're put in plain words, and the ledger, its blanks answered,
// becomes the page's record, its events kept as the engine gives them (P6).
//
// Every note readOcfLedger can give has its words here, or in ocfImport.ts where it's readOcf's and says the same of a
// history. None shows its code, a field's name or a transaction's id: a transaction is what it did, whose, and when.
//
// **The purchase amounts nobody gave** (P20, New in 12d1): OCF's amount paid, `cost_basis`, is optional, and without it
// a purchase's amount is its shares times its price (O25), which can be a dollar or two off what was wired. Each such
// purchase is marked on the record as worked out, so it's never later taken for the papers' own.

import { D } from "spillpoint";
import type { CapTableImport, ImportNote, OcfLedgerImport } from "spillpoint";

import { dateText, possessive, strikeText } from "./format.ts";
import { amountOf, blankKey, count, fillNote, fillSeries, noteContext, noteLine, price, question, safeWithCap } from "./ocfImport.ts";
import type { NoteContext, Package, Question, Terms } from "./ocfImport.ts";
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

/** A round or a later closing as the review names it: "the Series A Preferred round", "Series A Preferred's later closing on Jun 15, 2024". */
function roundName(event: Json, events: Json[]): string {
  const round = event.type === "later_closing" ? events.find((e) => e.id === event.round) : event;
  const series = String((round?.series as Json | undefined)?.name ?? "");
  return event.type === "later_closing" ? `${possessive(series)} later closing on ${day(event.date)}` : `the ${series} round`;
}

/** The history's own notes (O23 to O26), and `readOcf`'s that say something else of a history, each in plain words. */
const LINES: Record<string, (n: ImportNote, at: { history: OcfLedgerImport; pkg: Package; asOf: string }) => string> = {
  // O11: what OCF has no field for, and where each goes on a record of events.
  no_dividend_field: () => "OCF has no field for cumulative dividends. If a series has them, add them to its round on the Ledger.",
  no_conversion_group_field: () =>
    "OCF has no field for series that must convert together, and a record of events has no place for one yet. If the charter makes them vote as a class, open the export as a cap table instead, and add that in the editor.",
  no_carve_out_field: () => "OCF has no field for a management carve-out. If the sale has one, add it on Payouts, under Exit terms.",
  no_anti_dilution_field: (n, { pkg }) =>
    `OCF has no field for ${possessive(pkg.name(n.subject!))} anti-dilution, so it's read as none. If the charter has it, set it on its round on the Ledger: the check of a later round reads it. ` +
    "A sale doesn't need it: any adjustment is already in the conversion price.",

  // O23: the company, its classes and its plan.
  issuer_authorized_set_aside: () => "The company's own total of authorized shares isn't kept: the Ledger holds each class's.",
  authorized_as_of: (n, { pkg, asOf }) => `${possessive(pkg.name(n.subject!))} authorized shares changed along the way. The Ledger holds one number for each class, so it's the one as of ${asOf}.`,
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
    return `The export dates ${roundName(round, [])} ${day(pkg.object(n.subject!)?.date)}, but its first shares were issued on ${day(round.date)}, which is the date the Ledger has.`;
  },
  round_price_from_purchases: (n, { history }) => {
    const round = eventsOf(history).find((e) => e.id === n.subject)!;
    return `The export gives ${String((round.series as Json).name)} no price of its own, so its round is recorded at what its purchases paid, ${price(new D(String(round.price_per_share)))} a share.`;
  },
  purchase_amounts_worked_out: (n, { history, pkg }) => {
    const events = eventsOf(history);
    const round = events.find((e) => e.id === n.subject)!;
    const of = (round.purchases as Json[]).length;
    const without = (workedOutAmounts(history, pkg)[String(round.id)] ?? []).length;
    const which = without < of ? `for ${without} of the ${of} purchases` : of === 1 ? "for the purchase" : `for the ${of} purchases`;
    return (
      `The export gives no amount paid ${which} in ${roundName(round, events)}, so ${without === 1 ? "it's" : "each is"} worked out from ${without === 1 ? "its" : "the"} shares and price. ` +
      `The Ledger marks ${without === 1 ? "it" : "each"} until you enter the amount from the papers.`
    );
  },
  no_term_sheet_field: (n, { history }) => {
    const events = eventsOf(history);
    return `OCF has no field for the term sheet's pre-money or option pool, so ${roundName(events.find((e) => e.id === n.subject)!, events)} has neither. Add them to it on the Ledger, and its check compares the round with them.`;
  },
  later_closing_conversion_price: (n, { pkg }) => {
    const tx = pkg.object(n.subject!);
    return `${named(n.subject!, pkg)}${pkg.object(String(tx?.stock_class_id)) ? "" : " of an earlier series"} came at a later closing. The Ledger has it on the round itself, as the price after its last closing.`;
  },

  // O26.
  split_before_issued: (n, { pkg }) => `${named(n.subject!, pkg)} is left out: none had been issued before that day, so it changed nothing.`,
};

/** A sentence's first letter, when a name or a lowercase word starts it. */
const sentence = (s: string) => s.replace(/^[a-z]/, (c) => c.toUpperCase());

/**
 * The report's notes for an export opened with its history, in plain words, in the engine's order. Words written on the
 * package's objects, a reason or a comment, can be on every transaction, so more than one is summed up in a line that
 * opens to say which.
 */
export function historyLines(history: OcfLedgerImport, table: CapTableImport, pkg: Package): ReviewLine[] {
  const asOf = day(history.as_of);
  const series = new Map(eventsOf(history).filter((e) => e.type === "recorded_round").map((e) => [String((e.series as Json).id), e.series as Json]));
  const base = noteContext(table, asOf);
  const context: NoteContext = { ...base, security: (id) => series.get(id) ?? base.security(id) };
  const text = history.report.notes.filter((n) => n.code === "text_not_carried");
  const lines: ReviewLine[] = [];
  for (const n of history.report.notes) {
    if (n.code === "text_not_carried") {
      if (n !== text[0]) continue;
      lines.push(
        text.length === 1
          ? `${written(n, pkg)} ${n.field === "comments" ? "aren't kept: the Ledger has no place for them" : "isn't kept: the Ledger has no place for it"}.`
          : { text: `${text.length} reasons and comments written in the export aren't kept: the Ledger has no place for them.`, details: text.map((t) => `${written(t, pkg)}.`) },
      );
      continue;
    }
    const words = LINES[n.code];
    lines.push(sentence(words ? words(n, { history, pkg, asOf }) : noteLine(n, context, pkg)));
  }
  return lines;
}

// ---------- the terms to fill in ----------

/** The plan's answer, as the review's choices have it: that its cancelled shares go back. */
const RETURNS = "yes";

/**
 * One question for each blank the history leaves (O22): `readOcf`'s kinds of question, of every series, SAFE and note in
 * the history, converted ones too, since a round's check reads a converted SAFE's terms; and whether the plan takes its
 * cancelled shares back (L4). A series of its own that SAFEs converted into has its round's rights on the Ledger (L13),
 * so its round's question is asked once, for both.
 */
export function historyQuestions(history: OcfLedgerImport, pkg: Package): Question[] {
  const events = eventsOf(history);
  const rounds = events.filter((e) => e.type === "recorded_round");
  const listed = (type: string) => events.filter((e) => e.type === type).flatMap((e) => e[type] as Json[]);
  const terms: Terms = {
    security: (id) => rounds.map((e) => e.series as Json).find((s) => s.id === id),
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
    if (blank.security != null && !terms.security(blank.security)) return [];
    const q = question(blank, terms, pkg);
    if (blank.security == null) return [q];
    const own = rounds
      .filter((e) => (e.series as Json).id === blank.security)
      .flatMap((e) => (e.conversions as Json[]).flatMap((c) => (typeof c.series === "object" && c.series !== null ? [String((c.series as Json).name)] : [])));
    return [own.length > 0 ? { ...q, hint: `${q.hint} The answer is ${own.map(possessive).join(" and ")} too, issued in the same round.` } : q];
  });
}

/** The ledger with its blanks answered, ready for `buildLedger`. */
function answeredLedger(history: OcfLedgerImport, answers: Record<string, string>): Json {
  const ledger = structuredClone(history.ledger) as Json & { events: Json[]; plan?: Json };
  for (const blank of history.to_fill) {
    const answer = answers[blankKey(blank)];
    // A series of its own's blank is its round's, answered there.
    if (answer == null) continue;
    if (blank.plan != null) ledger.plan!.returns_to_pool = answer === RETURNS;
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
