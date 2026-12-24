// "Export to OCF" (11n; notes/plan-2.0.md, section 4; ASSUMPTIONS P18): the record as of the Table's date, written by
// the engine's `writeOcf` (O16–O21) and downloaded as a .zip of its files, made on this computer. Nothing leaves the
// browser.
//
// What OCF asks for and the record doesn't have, `writeOcf` lists to fill in (O17), and the page asks for it, in plain
// words, grouped: the company, each holder, each class, the plan, and each transaction by its event. Nothing is filled
// in for the founder. An answer with a home in the record is written there, on the form that holds it (Jordan, 11n
// review): the company's legal name, date and state of incorporation and a class's authorized shares on the Company
// card (L1, L16), a holder's kind (L20), a stock issue's price paid on its line, and a cancellation's reason on its
// event (L6). Every other answer is kept in the file, in a field of its own, `ocf_answers` (C13), so the next export
// doesn't ask again; no payout reads it. A pool's plan name stays there: a plan record changes how the pool works (L4). A save drops an
// answer whose blank isn't listed any more. The manifest's `generated_at` is the export's time, stamped, not asked.
//
// An export opened with its history brings the answers its own package gives (12d2; P20), so only what the package
// didn't say is asked. And a purchase whose amount the import worked out, still marked so, is written with no amount
// paid (O16): the export says what was paid only where the papers did.

import { InputError, LedgerRefusal, writeOcf } from "spillpoint";
import type { OcfBlank, OcfExport, OcfFill, WriteOcfOptions } from "spillpoint";

import { slugOf } from "./asOfTable.ts";
import { writeZip } from "./zip.ts";
import { possessive } from "./format.ts";

type Json = Record<string, unknown>;

/** An answer kept in the file (C13): the blank it fills, by file, object id and field, and its value as OCF writes it. */
export interface OcfAnswer {
  file: string;
  id: string | null;
  field: string;
  value: unknown;
}

const MANIFEST = "Manifest.ocf.json";
const STAKEHOLDERS = "Stakeholders.ocf.json";
const CLASSES = "StockClasses.ocf.json";
const PLANS = "StockPlans.ocf.json";

/** A blank, or the answer that fills it, by its file, object and field. */
export const blankKey = (b: Pick<OcfBlank, "file" | "id" | "field">): string => `${b.file}\u0000${b.id ?? ""}\u0000${b.field}`;

/** The manifest's time of generation: the export's own, stamped by the page, never asked (11n). */
const stamped = (b: OcfBlank) => b.file === MANIFEST && b.id === null && b.field === "generated_at";

/** Each date an event of the record is dated: every export, at any date, lists the blanks of one of them. */
function eventDates(ledger: Json): string[] {
  return [...new Set(((ledger.events as Json[] | undefined) ?? []).map((e) => e.date).filter((d): d is string => typeof d === "string"))];
}

/**
 * Every blank an export of the record lists, at any date, in the order first listed, the stamped time aside. An export
 * as of a date between two events lists what one as of the earlier event does, so each event's date is enough. Null
 * where the ledger won't read the record (an earlier file's rounds, 11j2a), so nothing can be said to be unlisted.
 */
export function listedBlanks(ledger: Json): OcfBlank[] | null {
  const seen = new Map<string, OcfBlank>();
  try {
    for (const date of eventDates(ledger)) {
      for (const b of writeOcf(ledger, date).toFill) if (!stamped(b) && !seen.has(blankKey(b))) seen.set(blankKey(b), b);
    }
  } catch (e) {
    if (e instanceof InputError || e instanceof LedgerRefusal) return null;
    throw e;
  }
  return [...seen.values()];
}

/**
 * The answers a save keeps (11n): each whose blank an export of the record still lists, in the order listed. An answer
 * to a blank that's gone, a price paid since entered on its event or an event removed, is dropped. Where the ledger
 * won't read the record, every answer is kept as it is.
 */
export function answersToKeep(ledger: Json | null, answers: readonly OcfAnswer[]): OcfAnswer[] {
  if (answers.length === 0 || !ledger) return [...answers];
  const listed = listedBlanks(ledger);
  if (!listed) return [...answers];
  const byKey = new Map(answers.map((a) => [blankKey(a), a]));
  return listed.flatMap((b) => byKey.get(blankKey(b)) ?? []);
}

/** What's left to answer: each blank listed that no kept answer fills, the stamped time aside. */
export function leftToAnswer(out: OcfExport, answers: readonly OcfAnswer[]): OcfBlank[] {
  const answered = new Set(answers.map(blankKey));
  return out.toFill.filter((b) => !stamped(b) && !answered.has(blankKey(b)));
}

/** The purchases whose amounts an import worked out and nobody has entered or confirmed since, by event and lot (P20). */
export type WorkedOutAmounts = Record<string, readonly string[]>;

/** The record written as OCF, with no amount paid for a purchase whose amount is still the import's own working (O16). */
export function writeRecord(ledger: Json, asOf: string, workedOutAmounts: WorkedOutAmounts | undefined, fill?: OcfFill[]): OcfExport {
  const options: WriteOcfOptions = { ...(fill ? { fill } : {}), ...(workedOutAmounts ? { workedOutAmounts } : {}) };
  return writeOcf(ledger, asOf, options);
}

/**
 * The package, every blank filled in: each with its kept answer, and the manifest's time with the export's own. Null
 * while a blank is left. The files' text is what the manifest's checksums are of, so each is zipped as it is.
 */
export function packageOf(ledger: Json, asOf: string, answers: readonly OcfAnswer[], now: Date, workedOutAmounts?: WorkedOutAmounts): OcfExport | null {
  const first = writeRecord(ledger, asOf, workedOutAmounts);
  if (leftToAnswer(first, answers).length > 0) return null;
  const byKey = new Map(answers.map((a) => [blankKey(a), a]));
  const fill: OcfFill[] = first.toFill.map((b) => ({ ...b, value: stamped(b) ? now.toISOString() : byKey.get(blankKey(b))!.value }));
  return writeRecord(ledger, asOf, workedOutAmounts, fill);
}

/** The package as a .zip of stored entries, its files at the top. */
export function zipOf(out: OcfExport, now: Date): Uint8Array<ArrayBuffer> {
  return writeZip(
    out.files.map((f) => ({ name: f.name, bytes: new TextEncoder().encode(f.text) })),
    now,
  );
}

/** "quillfern-labs-inc-ocf-2024-08-01.zip", as the Table's CSV is named. */
export function zipName(name: string, asOf: string): string {
  const slug = slugOf(name);
  return `${slug ? `${slug}-` : ""}ocf-${asOf}.zip`;
}

// ---------- the questions ----------

/** How an answer is typed. */
export type Input = "money" | "count" | "votes" | "seniority" | "date" | "text" | "rounding" | "stakeholder" | "country" | "kind" | "reason";

/**
 * Where an answer goes, when the record has a home for it (11n): a Company card field, a class's authorized shares on
 * the card, a holder's kind, a stock issue's line (its event's id and the line's place), or a cancellation's event.
 */
export type Home =
  | { company: "legal_name" | "incorporated" | "state" }
  | { authorized: string }
  | { holder: string }
  | { issue: string; line: number }
  | { cancel: string };

export interface Question {
  /** Its own key: the blank's, or its home's. */
  key: string;
  /** The group it's asked in: "company", "holders", "classes", "plan", or an event's id. */
  group: string;
  label: string;
  input: Input;
  /** The blank it fills, when the answer is kept in the file. */
  blank?: OcfBlank;
  /** The record's field it's written to, when it has a home there. */
  home?: Home;
}

export const homeKey = (home: Home): string => {
  if ("company" in home) return `home:company:${home.company}`;
  if ("authorized" in home) return `home:authorized:${home.authorized}`;
  if ("holder" in home) return `home:holder:${home.holder}`;
  if ("issue" in home) return `home:issue:${home.issue}:${home.line}`;
  return `home:cancel:${home.cancel}`;
};

const grouped = (n: string) => n.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const count = (v: unknown) => grouped(String(v ?? "0"));
const amountOf = (m: unknown) => (m && typeof m === "object" && typeof (m as Json).amount === "string" ? ((m as Json).amount as string) : null);
const dollarsOf = (m: unknown) => {
  const a = amountOf(m);
  if (a == null) return "";
  const [whole, frac] = a.split(".");
  return `$${grouped(whole!)}${frac ? `.${frac}` : ""}`;
};

/** The event a transaction was written for: its id says, `tx:<event id>:<n>` (O16). */
export function eventOf(txId: string): string | null {
  return /^tx:(.*):\d+$/.exec(txId)?.[1] ?? null;
}

/**
 * What the export asks, from what it lists to fill in, in plain words. `homes.record` says whether the record has the
 * forms to write answers to: a company's events do; a cap table entered directly or imported keeps every answer in the
 * file. `state` is the record's state of incorporation: without one, the country is asked as the state. `events` are
 * the record's, as the engine reads them, to find the issue line or cancellation a transaction was written for. `kept`
 * are the blanks the file already answers (12d2): each shows its answer as it's kept, a cancellation's reason in the
 * package's own words say, which its event has no place for, and never asks for one on the record instead.
 */
export function questionsFor(out: OcfExport, homes: { record: boolean; state: string | null; events: Json[]; kept?: ReadonlySet<string> }): Question[] {
  const items = new Map<string, Json>();
  const issuances = new Map<string, Json>();
  for (const f of out.files) {
    for (const o of ((f.content.items as Json[] | undefined) ?? [])) {
      items.set(`${f.name}\u0000${String(o.id)}`, o);
      if (/_ISSUANCE$/.test(String(o.object_type)) && typeof o.security_id === "string") issuances.set(o.security_id, o);
    }
  }
  const item = (file: string, id: string | null) => items.get(`${file}\u0000${id ?? ""}`);
  const holder = (id: unknown) => String(((item(STAKEHOLDERS, String(id))?.name as Json | undefined)?.legal_name as string | undefined) ?? id);
  const cls = (id: unknown) => String(item(CLASSES, String(id))?.name ?? id);
  // O18: stock what's left of a lot is a balance, and a transfer's or an exercise's result an issuance of its own, so
  // each says where it came from: the same stock isn't asked about twice in the same words.
  const transactions = [...items.values()].filter((o) => String(o.object_type).startsWith("TX_"));
  const leftBy = new Map(transactions.filter((t) => typeof t.balance_security_id === "string").map((t) => [t.balance_security_id as string, t]));
  const resultOf = new Map(transactions.flatMap((t) => ((t.resulting_security_ids as string[] | undefined) ?? []).map((r) => [r, t] as const)));
  const WHAT: Record<string, string> = {
    TX_STOCK_TRANSFER: "the transfer", TX_STOCK_REPURCHASE: "the repurchase", TX_STOCK_CONVERSION: "the conversion", TX_STOCK_CANCELLATION: "the cancellation",
  };
  const FROM: Record<string, string> = {
    TX_STOCK_TRANSFER: "transferred to them", TX_EQUITY_COMPENSATION_EXERCISE: "from exercising options", TX_EQUITY_COMPENSATION_RELEASE: "from RSUs released",
    TX_WARRANT_EXERCISE: "from exercising a warrant", TX_CONVERTIBLE_CONVERSION: "from a SAFE's or note's conversion", TX_STOCK_CONVERSION: "from converting preferred",
  };

  /** A transaction, as the founder would name it: "Founder A's 6,000,000 Common Stock". */
  const describe = (tx: Json): string => {
    const of = issuances.get(String(tx.security_id)) ?? {};
    switch (tx.object_type) {
      case "TX_STOCK_ISSUANCE": {
        const stock = `${possessive(holder(tx.stakeholder_id))} ${count(tx.quantity)} ${cls(tx.stock_class_id)}`;
        const left = leftBy.get(String(tx.security_id));
        if (left) return `${stock} left after ${WHAT[String(left.object_type)] ?? "a change"}`;
        const from = resultOf.get(String(tx.security_id));
        return from && FROM[String(from.object_type)] ? `${stock}, ${FROM[String(from.object_type)]}` : stock;
      }
      case "TX_STOCK_REPURCHASE":
        return `${possessive(holder(of.stakeholder_id))} ${count(tx.quantity)} ${cls(of.stock_class_id)} repurchased`;
      case "TX_WARRANT_ISSUANCE": {
        const right = (((tx.exercise_triggers as Json[] | undefined)?.[0]?.conversion_right as Json | undefined) ?? {}) as Json;
        return `${possessive(holder(tx.stakeholder_id))} warrant for ${count(tx.quantity)} shares of ${cls(right.converts_to_stock_class_id)}`;
      }
      case "TX_WARRANT_CANCELLATION":
        return `${possessive(holder(of.stakeholder_id))} warrant, ${count(tx.quantity)} shares cancelled`;
      case "TX_EQUITY_COMPENSATION_CANCELLATION":
        return `${possessive(holder(of.stakeholder_id))} ${count(tx.quantity)} ${of.compensation_type === "RSU" ? "RSUs" : "options"} cancelled`;
      case "TX_EQUITY_COMPENSATION_RELEASE":
        return `${possessive(holder(of.stakeholder_id))} ${count(tx.quantity)} RSUs released`;
      case "TX_CONVERTIBLE_ISSUANCE":
        return `${possessive(holder(tx.stakeholder_id))} ${tx.convertible_type === "NOTE" ? "note" : "SAFE"} of ${dollarsOf(tx.investment_amount)}`;
      case "TX_STOCK_CLASS_CONVERSION_RATIO_ADJUSTMENT": {
        const price = dollarsOf((tx.new_ratio_conversion_mechanism as Json | undefined)?.conversion_price);
        return `${possessive(cls(tx.stock_class_id))} conversion price${price ? ` set to ${price}` : ""}`;
      }
      default:
        return String(tx.id);
    }
  };

  /**
   * A stock issue's line, for an issuance an `issue` event wrote (O16): the event writes one issuance a line, in order,
   * so it's the line at the issuance's place among the event's, and only if it names the same holder.
   */
  const issueLine = (tx: Json): Home | null => {
    const event = eventOf(String(tx.id));
    const ev = homes.events.find((e) => String(e.id) === event);
    if (!homes.record || tx.object_type !== "TX_STOCK_ISSUANCE" || ev?.type !== "issue") return null;
    const line = transactions.filter((t) => t.object_type === "TX_STOCK_ISSUANCE" && eventOf(String(t.id)) === event).indexOf(tx);
    const given = (ev.issues as Json[] | undefined)?.[line];
    return line >= 0 && given && String(given.holder) === String(tx.stakeholder_id) ? { issue: event!, line } : null;
  };

  const out_: Question[] = [];
  for (const b of out.toFill) {
    if (stamped(b)) continue;
    const key = blankKey(b);
    const field = b.field.slice(b.field.lastIndexOf(".") + 1);
    const kept = homes.kept?.has(key) ?? false;
    const ask = (group: string, label: string, input: Input, home?: Home) =>
      out_.push(home ? { key: homeKey(home), group, label, input, home } : { key, group, label, input, blank: b });

    if (b.file === MANIFEST) {
      if (field === "legal_name") ask("company", "The company's legal name", "text", homes.record && !kept ? { company: "legal_name" } : undefined);
      else if (field === "formation_date") ask("company", "Its date of incorporation", "date", homes.record && !kept ? { company: "incorporated" } : undefined);
      else if (field === "country_of_formation") {
        // The state is the record's, "BR-SC" outside the US (O17); a country is asked only where the state is read as neither, or there's no record.
        if (homes.record && !homes.state && !kept) ask("company", "The state it's incorporated in", "text", { company: "state" });
        else ask("company", "The country it's incorporated in, by its two-letter code", "country");
      } else ask("company", `The company's ${field.replace(/_/g, " ")}`, "text");
    } else if (b.file === STAKEHOLDERS) {
      const name = holder(b.id);
      if (field === "stakeholder_type") ask("holders", `${name}: a person or an organization`, homes.record && !kept ? "kind" : "stakeholder", homes.record && !kept ? { holder: String(b.id) } : undefined);
      else ask("holders", `${name}: ${field.replace(/_/g, " ")}`, "text");
    } else if (b.file === CLASSES) {
      const name = cls(b.id);
      if (field === "votes_per_share") ask("classes", `${name}: votes a share`, "votes");
      else if (field === "initial_shares_authorized") ask("classes", `${name}: shares its charter authorizes`, "count", homes.record && !kept ? { authorized: String(b.id) } : undefined);
      else if (field === "rounding_type") ask("classes", `${name}: how converting it rounds a fraction of a share`, "rounding");
      else ask("classes", `${name}: ${field.replace(/_/g, " ")}`, "text");
    } else if (b.file === PLANS) {
      ask("plan", field === "plan_name" ? "The option pool's plan: its name" : `The plan's ${field.replace(/_/g, " ")}`, "text");
    } else {
      const tx = item(b.file, b.id) ?? {};
      const what = describe(tx);
      const group = eventOf(String(b.id)) ?? "company";
      const asked: Record<string, [string, Input]> = {
        share_price: ["the price paid a share", "money"],
        price: ["the price paid a share", "money"],
        purchase_price: ["the price paid for the warrant itself", "money"],
        reason_text: ["why", "text"],
        seniority: ["its seniority among the SAFEs and notes", "seniority"],
        release_price: ["the price a share at its release", "money"],
        settlement_date: ["the date its shares settled", "date"],
        rounding_type: ["how converting it rounds a fraction of a share", "rounding"],
      };
      const [words, input] = asked[field] ?? [field.replace(/_/g, " "), "text"];
      // A stock issue's price paid goes on its line, and a cancellation's reason on its event (11n review).
      const line = field === "share_price" && !kept ? issueLine(tx) : null;
      const cancel = field === "reason_text" && homes.record && !kept && homes.events.find((e) => String(e.id) === group)?.type === "cancel" ? { cancel: group } : null;
      if (cancel) ask(group, `${what}: why`, "reason", cancel);
      else ask(group, `${what}: ${words}`, input, line ?? undefined);
    }
  }
  return out_;
}

// ---------- answers, typed ----------

/** The choices for an answer picked from a list, as OCF writes each, in the page's words. */
export const CHOICES: Partial<Record<Input, { value: string; label: string }[]>> = {
  rounding: [
    { value: "FLOOR", label: "Down to a whole share" },
    { value: "NORMAL", label: "To the nearest whole share" },
    { value: "CEILING", label: "Up to a whole share" },
  ],
  stakeholder: [
    { value: "INDIVIDUAL", label: "A person" },
    { value: "INSTITUTION", label: "An organization" },
  ],
  kind: [
    { value: "person", label: "A person" },
    { value: "organization", label: "An organization" },
  ],
  // A cancellation's reason as its event on the Ledger gives it (L6).
  reason: [
    { value: "cancelled", label: "Cancelled" },
    { value: "expired", label: "Expired" },
    { value: "forfeited", label: "Forfeited, as when someone leaves before vesting" },
  ],
};

/** A hint under a field, where its form isn't plain. */
export const HINTS: Partial<Record<Input, string>> = {
  money: "In dollars, like 0.0001.",
  seniority: "A whole number. SAFEs and notes that rank together share one: spillpoint ranks those outstanding together.",
  country: "Like CA for Canada or GB for the United Kingdom.",
  votes: "Like 1, or 0 for non-voting stock.",
};

/** An answer as typed, as OCF writes it; or why it can't be. Blank is no answer. */
export function valueOf(input: Input, typed: string): { value: unknown } | { error: string } | null {
  const t = typed.trim();
  if (t === "") return null;
  switch (input) {
    case "money": {
      const n = t.replace(/^\$/, "").replace(/,/g, "");
      return /^\d+(\.\d{1,10})?$/.test(n) ? { value: { amount: n, currency: "USD" } } : { error: "A price in dollars, like 0.0001, to at most 10 decimal places." };
    }
    case "count": {
      const n = t.replace(/,/g, "");
      return /^\d+$/.test(n) ? { value: n } : { error: "A whole number of shares." };
    }
    case "votes":
      return /^\d+(\.\d{1,10})?$/.test(t) ? { value: t } : { error: "A number of votes, like 1." };
    case "seniority":
      return /^[1-9]\d*$/.test(t) ? { value: Number(t) } : { error: "A whole number, 1 or more." };
    case "date": {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
      const ok = m && new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).toISOString().slice(0, 10) === t;
      return ok ? { value: t } : { error: "A whole date." };
    }
    case "country":
      return /^[A-Za-z]{2}$/.test(t) ? { value: t.toUpperCase() } : { error: "Its two-letter code, like CA." };
    case "rounding":
    case "stakeholder":
    case "kind":
    case "reason":
      return CHOICES[input]!.some((c) => c.value === t) ? { value: t } : { error: "Choose one." };
    default:
      return { value: t };
  }
}

/** An answer as the field shows it: a price's amount, a number as written. */
export function typedOf(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "object") return amountOf(value) ?? "";
  return String(value);
}

// ---------- the file's answers ----------

/** `ocf_answers` as a file gives it (C13), or why it can't be read. */
export function readAnswers(given: unknown): OcfAnswer[] | string {
  const problem = "Its OCF export answers, ocf_answers, should be a list of {file, id, field, value}.";
  if (!Array.isArray(given)) return problem;
  const out: OcfAnswer[] = [];
  for (const a of given) {
    if (a == null || typeof a !== "object" || Array.isArray(a)) return problem;
    const { file, id, field, value, ...rest } = a as Json;
    if (Object.keys(rest).length > 0 || typeof file !== "string" || (id !== null && typeof id !== "string") || typeof field !== "string" || value == null) return problem;
    out.push({ file, id, field, value });
  }
  return out;
}
