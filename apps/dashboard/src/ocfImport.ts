// Opening an Open Cap Format export on the page (M6, 04f): a .zip, or the
// package's loose .ocf.json files, read by the engine's readOcf. The page
// shows what the import read and noted before the cap table is used (answer
// 9), asks for each term OCF left open, and only then opens the cap table, as
// a saved file would be. Everything happens on this computer.
//
// Since 12d1 a package's history is read too, by the engine's readOcfLedger,
// so it can open as the company's events, not just its last cap table (P20).
// One whose history spillpoint's ledger can't hold still opens as a cap table.

import { D, HistoryRefusal, ImportRefusal, readOcf, readOcfLedger } from "spillpoint";
import type { CapTableImport, ImportBlank, ImportNote, OcfFile, OcfLedgerImport } from "spillpoint";

import { halfUp, listed, possessive, shortDollars, strikeText } from "./format.ts";
import { MOST_BYTES, ZipError, readZip } from "./zip.ts";

type Json = Record<string, unknown>;

/** A file as picked: its name and its bytes. */
export interface Picked {
  name: string;
  bytes: Uint8Array;
}

/** What was read from what was picked. */
export interface Read {
  /** What was picked, for the page to name: a zip's name, or how many files. */
  source: string;
  files: OcfFile[];
  /** Files in the zip or the picked set that aren't JSON, so aren't part of an OCF package. */
  skipped: string[];
  /** How many JSON files there were, and their total size in bytes, whether or not they parsed. */
  jsonCount: number;
  jsonBytes: number;
}

/**
 * Why an import didn't happen, as codes a summary can share (O15). The message is for the page, and can name an
 * entry, a holder or an amount.
 */
export type Failure =
  | { stage: "picked"; code: "none_chosen" | "zip_beside_files" | "too_large" }
  | { stage: "zip"; code: string }
  | { stage: "json"; code: "not_json" | "no_json" }
  | { stage: "import"; refusal: ImportRefusal };

/**
 * The package's history (12d1, P20): read as a ledger; or refused, with the engine's words for what the ledger can't
 * hold, or for what the ledger needs of the package and its cap table doesn't (12g, O27); or, a safety net no case
 * reaches, stopped by an error of spillpoint's own, by its name, so a package whose cap table reads still opens, and
 * says so.
 */
export type History = { ok: true; result: OcfLedgerImport } | { ok: false; refusal: HistoryRefusal | ImportRefusal } | { ok: false; unexpected: string };

export type Imported = ({ ok: true; result: CapTableImport; history: History } & Read) | { ok: false; message: string; failure: Failure; read: Read | null };

/** What a zip made on a Mac carries besides the files themselves: resource forks and folder settings. */
const clutter = (name: string) => name.startsWith("__MACOSX/") || /(^|\/)\._/.test(name) || /(^|\/)\.DS_Store$/.test(name);
const isZip = (p: Picked) => p.name.toLowerCase().endsWith(".zip") || (p.bytes[0] === 0x50 && p.bytes[1] === 0x4b && p.bytes[2] === 0x03);

/** Reads what was picked into the engine's import, or says plainly why it can't. */
export async function importOcf(picked: readonly Picked[]): Promise<Imported> {
  const fail = (message: string, failure: Failure, read: Read | null = null): Imported => ({ ok: false, message, failure, read });
  if (picked.length === 0) return fail("No files were chosen.", { stage: "picked", code: "none_chosen" });
  let entries: Picked[];
  let source: string;
  if (picked.length === 1 && isZip(picked[0]!)) {
    source = picked[0]!.name;
    try {
      entries = (await readZip(picked[0]!.bytes)).filter((e) => !clutter(e.name)).map((e) => ({ name: e.name, bytes: e.bytes }));
    } catch (e) {
      if (e instanceof ZipError) return fail(`Couldn't read ${source}. ${e.message}`, { stage: "zip", code: e.code });
      throw e;
    }
  } else {
    if (picked.some(isZip)) return fail("Open a .zip on its own, or the package's .ocf.json files together, not both.", { stage: "picked", code: "zip_beside_files" });
    // The same limit as for a zip's contents: an OCF export is a few files of JSON.
    if (picked.reduce((total, p) => total + p.bytes.byteLength, 0) > MOST_BYTES) {
      return fail(
        "Couldn't import them: together they're more than 100 MB, far more than an OCF export would be. Check they're the right files.",
        { stage: "picked", code: "too_large" },
      );
    }
    entries = [...picked];
    source = `${picked.length} file${picked.length === 1 ? "" : "s"}`;
  }

  const json = entries.filter((e) => e.name.toLowerCase().endsWith(".json"));
  const read: Read = {
    source,
    files: [],
    skipped: entries.filter((e) => !json.includes(e)).map((e) => e.name),
    jsonCount: json.length,
    jsonBytes: json.reduce((total, e) => total + e.bytes.byteLength, 0),
  };
  for (const e of json) {
    try {
      read.files.push({ name: e.name, content: JSON.parse(new TextDecoder().decode(e.bytes)) as unknown });
    } catch {
      return fail(`Couldn't import it: ${e.name} isn't valid JSON.`, { stage: "json", code: "not_json" }, read);
    }
  }
  if (read.files.length === 0) return fail(`Couldn't import it: ${source} holds no .json files, so no OCF package.`, { stage: "json", code: "no_json" }, read);
  try {
    return { ok: true, result: readOcf(read.files), history: readHistory(read.files), ...read };
  } catch (e) {
    if (!(e instanceof ImportRefusal)) throw e;
    const message = e.message.endsWith(".") ? e.message : `${e.message}.`;
    return fail(
      e.kind === "unsupported"
        ? `Couldn't import it: it uses something spillpoint doesn't model yet, and it refuses rather than leave it out. ${message}`
        : `Couldn't import it: its files disagree with each other or with OCF, so there's no one cap table to build. ${message}`,
      { stage: "import", refusal: e },
      read,
    );
  }
}

/** The history of a package `readOcf` has read (P20). Whatever it holds, the package still opens as a cap table. */
function readHistory(files: readonly OcfFile[]): History {
  try {
    return { ok: true, result: readOcfLedger(files) };
  } catch (e) {
    if (e instanceof HistoryRefusal || e instanceof ImportRefusal) return { ok: false, refusal: e };
    return { ok: false, unexpected: e instanceof Error ? e.name : "unknown" };
  }
}

// ---------- what the package says, for the report ----------

/** Names and details from the package's own objects, for the report's plain-English lines. */
export class Package {
  private readonly byId = new Map<string, Json>();
  private readonly bySecurity = new Map<string, Json>();
  readonly issuer: string;

  constructor(files: readonly OcfFile[]) {
    let issuer = "";
    for (const f of files) {
      const c = f.content as Json;
      if (c.file_type === "OCF_MANIFEST_FILE") {
        const company = c.issuer as Json | undefined;
        issuer = String(company?.legal_name ?? "");
        if (company?.id != null) this.byId.set(String(company.id), { ...company, object_type: "ISSUER" });
      }
      for (const o of (Array.isArray(c.items) ? c.items : []) as Json[]) {
        this.byId.set(String(o.id), o);
        if (/_ISSUANCE$/.test(String(o.object_type)) && typeof o.security_id === "string") this.bySecurity.set(o.security_id, o);
      }
    }
    this.issuer = issuer || "The company";
  }

  /** Any object in the package, by id. */
  object(id: string): Json | undefined {
    return this.byId.get(id);
  }

  /** Every object in the package, the issuer among them. */
  objects(): Json[] {
    return [...this.byId.values()];
  }

  /** A stakeholder's legal name, or a class's, a plan's or the company's name, by id. */
  name(id: string): string {
    const o = this.byId.get(id);
    if (!o) return id;
    if (o.object_type === "STAKEHOLDER") return String((o.name as Json | undefined)?.legal_name ?? id);
    if (o.object_type === "ISSUER") return this.issuer;
    if (o.object_type === "STOCK_PLAN") return String(o.plan_name ?? id);
    return typeof o.name === "string" ? o.name : id;
  }

  /** The issuance that created a security. */
  issuance(securityId: string): Json | undefined {
    return this.bySecurity.get(securityId);
  }
}

/** "June 30, 2025". */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const month = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][m - 1];
  return `${month} ${d}, ${y}`;
}

const grouped = (n: string) => n.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** A share count as written in the package: "125,000". */
export function count(value: unknown): string {
  return grouped(new D(String(value)).toFixed());
}

/** A price: "$0.80", "$1.00", or to six places when written longer ("$0.384930"). */
export function price(amount: D): string {
  const places = Math.max(2, Math.min(amount.decimalPlaces(), 6));
  return `$${halfUp(amount, places).toFixed(places)}`;
}

/** An amount on an object; null where it gives none, or an empty one (12g). */
export const amountOf = (o: Json | undefined, field: string): D | null => {
  const m = o?.[field] as Json | undefined;
  return m && typeof m.amount === "string" && m.amount !== "" ? new D(m.amount) : null;
};

/** What a note's line says besides the note: the package's date in words, a series' terms, and what's still outstanding on that date. */
export interface NoteContext {
  asOf: string;
  security: (id: string) => Json | undefined;
  /** SAFEs and notes outstanding on the package's date, and whether any is a note, whose interest needs the sale's date. */
  convertiblesOutstanding: number;
  hasNotes: boolean;
}

export function noteContext(result: CapTableImport, asOf: string): NoteContext {
  const ct = result.cap_table as { securities: Json[]; unconverted_safes?: unknown[]; unconverted_notes?: unknown[] };
  const notes = (ct.unconverted_notes ?? []).length;
  return { asOf, security: (id) => ct.securities.find((s) => s.id === id), convertiblesOutstanding: (ct.unconverted_safes ?? []).length + notes, hasNotes: notes > 0 };
}

/**
 * What a note says (12d2, P20): a sentence; or, when it's about a series, the series and the sentence for however many
 * say the same, so a kind of note that's the same for each series is one line that names them all.
 */
export type Said = string | { series: string; words: (series: string[]) => string };

/**
 * The review's lines, in the notes' order. Notes of one kind whose words differ only by the series are said once, where
 * the first of them stands, naming each series; any that differ in more, a cap's multiple or a round's date, stay apart.
 */
export function onceForSeries(notes: { code: string; said: Said }[]): string[] {
  const lines: { series: string[]; words: (series: string[]) => string }[] = [];
  const same = new Map<string, (typeof lines)[number]>();
  for (const { code, said } of notes) {
    if (typeof said === "string") {
      lines.push({ series: [], words: () => said });
      continue;
    }
    // The sentence with no series in it: what else it says.
    const rest = `${code}\u0000${said.words(["\u0000"])}`;
    const line = same.get(rest);
    if (!line) {
      const first = { series: [said.series], words: said.words };
      same.set(rest, first);
      lines.push(first);
    } else if (!line.series.includes(said.series)) line.series.push(said.series);
  }
  return lines.map((l) => l.words(l.series));
}

/** The report's notes (O10), in plain English. */
export function reportLines(result: CapTableImport, pkg: Package): string[] {
  const context = noteContext(result, longDate(result.as_of));
  return onceForSeries(result.report.notes.map((n) => ({ code: n.code, said: noteSaid(n, context, pkg) })));
}

/** One of `readOcf`'s notes in plain English, as a cap table opened from the package has it. */
export function noteSaid(n: ImportNote, { asOf, security, convertiblesOutstanding, hasNotes }: NoteContext, pkg: Package): Said {
  const holderOf = (sec: string) => pkg.name(String(pkg.issuance(sec)?.stakeholder_id ?? ""));
  const subject = n.subject ?? "";
  const cls = pkg.name(subject);
  /** The words for one series, and for several together. */
  const each = (one: (name: string) => string, several: (names: string) => string): Said => ({
    series: cls,
    words: (names) => (names.length === 1 ? one(names[0]!) : several(listed(names))),
  });
  switch (n.code) {
    case "no_dividend_field":
      return "OCF has no field for cumulative dividends. If a series has them, add them in the editor.";
    case "no_conversion_group_field":
      return "OCF has no field for series that must convert together. If the charter makes them vote as a class, add that in the editor.";
    case "no_carve_out_field":
      return "OCF has no field for a management carve-out. If the sale has one, add it in the editor.";
    case "no_sale_date_field":
      return `OCF has no field for the sale's date. ${hasNotes ? "Notes accrue interest up to it, so it's asked for below." : "Nothing here needs it."}`;
    case "convertible_seniority_ignored":
      return convertiblesOutstanding > 0
        ? "Seniority among the SAFEs and notes is ignored: the ones still outstanding rank alike."
        : `Seniority among the SAFEs and notes doesn't matter: none is outstanding on ${asOf}.`;
    case "common_preference_ignored":
      return each(
        (s) => `${s} is common stock but gives a liquidation preference. Common has none, so it's ignored.`,
        (all) => `${all} are common stock but give a liquidation preference. Common has none, so it's ignored.`,
      );
    case "no_anti_dilution_field":
      return each(
        (s) => `OCF has no field for ${possessive(s)} anti-dilution, so it's read as none. A sale doesn't need it: any adjustment is already in the conversion price.`,
        (all) => `OCF has no field for the anti-dilution of ${all}, so each is read as having none. A sale doesn't need it: any adjustment is already in the conversion price.`,
      );
    case "participation_cap_includes_preference": {
      const s = security(subject);
      if (s?.participation === "participating_capped") {
        const most = `gets at most ${String(s.cap_multiple)}x its issue price in all. OCF doesn't say which.`;
        return each(
          (name) => `${possessive(name)} participation cap is read as including its preference, so it ${most}`,
          (all) => `The participation caps of ${all} are read as including the preference, so each series ${most}`,
        );
      }
      if (s?.participation === "non_participating") {
        return each(
          (name) => `${possessive(name)} participation cap equals its preference, so it's read as non-participating. OCF doesn't say whether a cap includes the preference.`,
          (all) => `The participation caps of ${all} equal their preferences, so each series is read as non-participating. OCF doesn't say whether a cap includes the preference.`,
        );
      }
      return each(
        (name) => `${possessive(name)} participation cap is read as including its preference. OCF doesn't say which.`,
        (all) => `The participation caps of ${all} are read as including the preference. OCF doesn't say which.`,
      );
    }
    case "conversion_rounding_not_modeled":
      return each(
        (s) => `${possessive(s)} conversion says how to round converted shares. spillpoint converts without rounding, so a payout can differ by a fraction of a share.`,
        (all) => `The conversions of ${all} say how to round converted shares. spillpoint converts without rounding, so a payout can differ by a fraction of a share.`,
      );
    case "conversion_ratio_rounded":
      return each(
        (s) => `${possessive(s)} conversion ratio agrees with its prices only to the places they're written to. spillpoint uses its conversion price, the charter's defined term.`,
        (all) => `The conversion ratios of ${all} agree with their prices only to the places they're written to. spillpoint uses each one's conversion price, the charter's defined term.`,
      );
    case "unrecognized_field": {
      const field = `a field spillpoint doesn't know, "${n.field ?? ""}". It's ignored.`;
      if (pkg.object(subject)?.object_type !== "STOCK_CLASS") return `${cls} has ${field}`;
      return each(
        (s) => `${s} has ${field}`,
        (all) => `${all} each have ${field}`,
      );
    }
    case "issued_at_other_price": {
      // Jordan's wording (04a review).
      const iss = pkg.issuance(subject);
      const clsId = String(iss?.stock_class_id ?? "");
      const name = pkg.name(clsId);
      const s = security(clsId);
      const issued = amountOf(iss, "share_price");
      const preference =
        s && typeof s.original_issue_price === "string" ? new D(s.original_issue_price).times(typeof s.preference_multiple === "string" ? s.preference_multiple : "1") : null;
      return (
        `${possessive(holderOf(subject))} ${count(iss?.quantity ?? "0")} ${name} were issued at ${issued ? price(issued) : "another price"} but carry ${possessive(name)} ` +
        `${preference ? `${price(preference)} ` : ""}preference. If they should be a separate series with a lower preference (as a SAFE's shares often are), set that up in the editor.`
      );
    }
    case "expired_option_left_out": {
      const iss = pkg.issuance(subject);
      const strike = amountOf(iss, "exercise_price");
      const what = String(iss?.compensation_type ?? iss?.plan_security_type) === "RSU" ? "RSUs" : `options${strike ? ` at ${strikeText(strike)}` : ""}`;
      const when = typeof iss?.expiration_date === "string" ? ` on ${longDate(iss.expiration_date)}` : "";
      return `${possessive(holderOf(subject))} ${count(iss?.quantity ?? "0")} ${what} expired${when}, before ${asOf}, so they're left out.`;
    }
    case "expired_warrant_left_out": {
      const iss = pkg.issuance(subject);
      const when = typeof iss?.warrant_expiration_date === "string" ? ` on ${longDate(iss.warrant_expiration_date)}` : "";
      return `${possessive(holderOf(subject))} warrant expired${when}, before ${asOf}, so it's left out.`;
    }
    case "rsu_as_option":
      return `${possessive(holderOf(subject))} RSUs are read as options with no strike: each delivers a share for nothing.`;
    case "safe_exit_multiple_read_as_1":
      return `${possessive(holderOf(subject))} SAFE gives no exit multiple, so at a sale it's paid its purchase amount, as a SAFE's Cash-Out Amount is.`;
    case "note_cap_read_as_pre_money":
      return `The cap on ${possessive(holderOf(subject))} note is read as pre-money, the only kind spillpoint models for a note. OCF doesn't say which.`;
    // O9 (0.5.0 plan, answer 11): with another SAFE or note outstanding, the import refuses instead.
    case "note_base_other_convertibles_ignored":
      return `${possessive(holderOf(subject))} note counts other SAFEs and notes in the shares its cap divides by. None is outstanding beside it, so that changes nothing.`;
    case "left_out_stakeholder":
      return `${pkg.name(subject)} holds nothing on ${asOf}, so they're left out.`;
    case "left_out_stock_class":
      return each(
        (s) => `${s} has nothing outstanding on ${asOf}, so it's left out.`,
        (all) => `${all} have nothing outstanding on ${asOf}, so they're left out.`,
      );
    // O6 (12g): Jordan's words, after the split they're about. A reverse split leaves the pool too big instead.
    case "plan_total_at_split": {
      const split = pkg.object(n.transaction ?? "");
      const ratio = split?.split_ratio as Json;
      const [to, from] = [new D(String(ratio.numerator)), new D(String(ratio.denominator))];
      // OCF needs a plan's name, but `readOcf` reads one without it, and its id would mean nothing here.
      const plan = pkg.object(subject)?.plan_name;
      const its = typeof plan === "string" && plan.trim() !== "" ? possessive(plan) : "plan's";
      return (
        `${pkg.name(String(split?.stock_class_id))} split ${count(to)}-for-${count(from)} on ${longDate(String(split?.date))}. OCF doesn't record how a split changes a plan's total, ` +
        `and no pool adjustment follows this one. If the ${its} total also split, the pool shown is too ${to.gt(from) ? "small" : "big"}.`
      );
    }
    case "not_in_manifest":
      return `${subject} isn't in the package's manifest. It was read anyway.`;
    default:
      // Every note readOcf and readOcfLedger give has its words, which the tests hold (12d1): a code is never shown.
      return `The import noted something${subject ? ` about ${cls}` : ""} that this page has no words for yet. The summary to share, below, names it.`;
  }
}

/** What was read, as one sentence: "10 holders; 3 classes of stock, 2 option classes and a warrant class; 2 SAFEs and a note; an unissued pool of 1,260,000." */
export function summary(result: CapTableImport): string {
  const ct = result.cap_table as { holders: unknown[]; securities: Json[]; unissued_pool: number; unconverted_safes?: unknown[]; unconverted_notes?: unknown[] };
  const of = (n: number, one: string, many: string) => (n === 1 ? `a ${one}` : `${n} ${many}`);
  const kinds = (k: string) => ct.securities.filter((s) => s.kind === k).length;
  const stock = ct.securities.filter((s) => s.kind === "common" || s.kind === "preferred").length;
  const parts = [
    `${ct.holders.length} holder${ct.holders.length === 1 ? "" : "s"}`,
    [
      stock === 1 ? "one class of stock" : `${stock} classes of stock`,
      ...(kinds("option") ? [of(kinds("option"), "class of options", "classes of options")] : []),
      ...(kinds("warrant") ? [of(kinds("warrant"), "class of warrants", "classes of warrants")] : []),
    ].join(", "),
    ...((ct.unconverted_safes?.length ?? 0) + (ct.unconverted_notes?.length ?? 0) > 0
      ? [
          [
            ...(ct.unconverted_safes?.length ? [of(ct.unconverted_safes.length, "SAFE", "SAFEs")] : []),
            ...(ct.unconverted_notes?.length ? [of(ct.unconverted_notes.length, "note", "notes")] : []),
          ].join(" and ") + " outstanding",
        ]
      : []),
    `an unissued pool of ${grouped(String(ct.unissued_pool))}`,
  ];
  return `${parts.join("; ")}.`;
}

/** An object type as a reader would say it: "TX_STOCK_ISSUANCE" is "stock issuances". */
export function typeName(type: string): string {
  const names: Record<string, string> = {
    ISSUER: "issuer", STAKEHOLDER: "stakeholders", STOCK_CLASS: "stock classes", STOCK_PLAN: "stock plans", STOCK_LEGEND_TEMPLATE: "stock legends",
    VESTING_TERMS: "vesting terms", VALUATION: "valuations", FINANCING: "financings", DOCUMENT: "documents",
    CE_STAKEHOLDER_RELATIONSHIP: "stakeholder relationship changes", CE_STAKEHOLDER_STATUS: "stakeholder status changes",
  };
  return names[type] ?? type.replace(/^TX_/, "").toLowerCase().replace(/_/g, " ").replace(/ (issuance|exercise|cancellation|transfer|retraction|conversion|release|repricing|repurchase|acceptance|adjustment|split|reissuance|consolidation|start|event|acceleration)$/, " $1s").replace(/ return to pool$/, " returns to the pool");
}

// ---------- the terms to fill in ----------

export interface Question {
  key: string;
  blank: ImportBlank;
  /** What's asked. */
  label: string;
  /** Why it's asked, or what it means. */
  hint: string;
  /** Choices, for a question with set answers; none for a typed number. */
  choices?: { value: string; label: string }[];
  /**
   * What else it is (06g): a date; a rate typed as a percentage; the series' seniority, with `series` to order; or a
   * yes-or-no "gate" whose "no" stops the import with `stop`. None: a number, or one of `choices`.
   */
  kind?: "date" | "rate" | "seniority" | "gate";
  series?: { id: string; name: string }[];
  stop?: string;
  /** One-click answers: each sets answers from those given so far, when clicked. Never preset (06d review). */
  shortcuts?: { label: string; sets: (answers: Record<string, string>) => Record<string, string> }[];
  /** Asked only once another question has this answer. */
  showWhen?: { key: string; value: string };
}

/** A blank's key: what it's a term of, and the term. */
export const blankKey = (b: ImportBlank): string =>
  b.plan != null ? `plan:${b.plan}:${b.field}` : `${b.security ? "security" : b.safe ? "safe" : "note"}:${b.security ?? b.safe ?? b.note}:${b.field}`;

/** The terms a blank's question names: a series', a SAFE's or a note's, by id, from a cap table or from a history's events. */
export interface Terms {
  security: (id: string) => Json | undefined;
  safe: (id: string) => Json | undefined;
  note: (id: string) => Json | undefined;
}

/** One question for each blank the import left (O1, answer 4). */
export function questions(result: CapTableImport, pkg: Package): Question[] {
  const ct = result.cap_table as { securities: Json[]; unconverted_safes?: Json[]; unconverted_notes?: Json[] };
  const terms: Terms = {
    security: (id) => ct.securities.find((x) => x.id === id),
    safe: (id) => ct.unconverted_safes?.find((x) => x.id === id),
    note: (id) => ct.unconverted_notes?.find((x) => x.id === id),
  };
  return result.to_fill.map((blank) => question(blank, terms, pkg));
}

/** A blank's question, in plain words. */
export function question(blank: ImportBlank, terms: Terms, pkg: Package): Question {
  const key = blankKey(blank);
  if (blank.security) {
    const s = terms.security(blank.security)!;
    const name = String(s.name);
    switch (blank.field) {
      case "participation":
        return {
          key, blank,
          label: `Does ${name} participate?`,
          hint:
            s.cap_multiple != null
              ? `OCF has no participation flag, and with no preference multiple its ${String(s.cap_multiple)}x cap can't settle it.`
              : `OCF has no participation flag, and ${name} gives no participation cap, so it could be either.`,
          choices: [
            { value: "non_participating", label: "Non-participating: its preference, or converting, whichever pays more" },
            { value: "participating", label: "Participating, without a cap: its preference, then a share of the rest as if converted" },
            ...(s.cap_multiple != null ? [{ value: "participating_capped", label: `Participating, capped at ${String(s.cap_multiple)}x its issue price in all` }] : []),
          ],
        };
      case "original_issue_price":
        return { key, blank, label: `${possessive(name)} original issue price, a share`, hint: "OCF gives none: the price its investors paid for each share." };
      case "preference_multiple":
        return { key, blank, label: `${possessive(name)} liquidation preference, as a multiple of its issue price`, hint: "OCF gives none. 1 means 1x: its issue price back, a share." };
      case "conversion_price":
        return { key, blank, label: `${possessive(name)} conversion price, a share`, hint: "OCF gives no conversion right. It's usually the issue price, unless anti-dilution lowered it." };
    }
  }
  if (blank.safe) {
    const f = terms.safe(blank.safe)!;
    const who = pkg.name(String(f.holder));
    return {
      key, blank,
      // Jordan's wording (04a2 review).
      label: "Is this SAFE's cap pre-money or post-money?",
      hint: `${possessive(who)} ${shortDollars(new D(String(f.purchase_amount)))} SAFE, capped at ${shortDollars(new D(String(f.valuation_cap)))}. OCF gives no conversion timing to say which.`,
      choices: [
        { value: "post_money", label: "Post-money" },
        { value: "pre_money", label: "Pre-money" },
      ],
    };
  }
  const note = terms.note(blank.note!)!;
  const who = pkg.name(String(note.holder));
  if (blank.field === "conversion_base") {
    return {
      key, blank,
      label: `What does ${possessive(who)} note's cap divide by?`,
      hint: "Its capitalization rules match neither reading spillpoint models.",
      choices: [
        { value: "with_pool", label: "The company's shares, options and unissued pool" },
        { value: "without_pool", label: "The company's shares and options, without the unissued pool" },
      ],
    };
  }
  return {
    key, blank,
    label: `${possessive(who)} note's repayment multiple at a sale`,
    hint: "OCF gives no exit multiple, and spillpoint won't assume 1x. At a sale the note takes this multiple of principal plus interest, or converts, whichever pays more.",
  };
}

/** A typed amount, written exactly: "$1.50" or "1,000" → "1.50", "1000". Null if it isn't a positive number. */
export function exactAmount(text: string): string | null {
  const t = text.trim().replace(/^\$/, "").replace(/,/g, "");
  return /^\d+(\.\d+)?$/.test(t) && !new D(t).isZero() ? t : null;
}

/**
 * Exit values to show, up to: ten times what's ahead of common at a sale (every preference, SAFE and note), rounded up
 * to 1, 2 or 5 of a power of ten, and at least $10M. Series usually convert well inside it; you can change it.
 */
export function defaultTop(capTable: Json): string {
  const ct = capTable as { securities: Json[]; positions: { security: string; shares: number }[]; unconverted_safes?: Json[]; unconverted_notes?: Json[] };
  let ahead = new D(0);
  for (const s of ct.securities) {
    if (s.kind !== "preferred" || typeof s.original_issue_price !== "string") continue;
    const shares = ct.positions.filter((p) => p.security === s.id).reduce((t, p) => t + p.shares, 0);
    ahead = ahead.plus(new D(s.original_issue_price).times(typeof s.preference_multiple === "string" ? s.preference_multiple : "1").times(shares));
  }
  for (const f of ct.unconverted_safes ?? []) ahead = ahead.plus(String(f.purchase_amount));
  for (const n of ct.unconverted_notes ?? []) ahead = ahead.plus(String(n.principal));
  const target = D.max(ahead.times(10), new D("10000000"));
  const power = new D(10).pow(target.log(10).floor());
  for (const step of [1, 2, 5, 10]) if (power.times(step).gte(target)) return power.times(step).toFixed();
  return power.times(10).toFixed();
}

/**
 * The cap table with the answers filled in, ready for readExit. A SAFE whose cap kind was blank takes the cap as a
 * post-money or pre-money cap; a series answered "participating, without a cap" has no cap.
 */
export function filled(result: CapTableImport, answers: Record<string, string>): Json {
  const ct = structuredClone(result.cap_table) as Json & { securities: Json[]; unconverted_safes?: Json[]; unconverted_notes?: Json[] };
  for (const q of result.to_fill) {
    const answer = answers[blankKey(q)]!;
    if (q.security) fillSeries(ct.securities.find((x) => x.id === q.security)!, q.field, answer);
    else if (q.safe) ct.unconverted_safes = ct.unconverted_safes!.map((f) => (f.id === q.safe ? safeWithCap(f, answer) : f));
    else fillNote(ct.unconverted_notes!.find((x) => x.id === q.note)!, q.field, answer);
  }
  return ct;
}

/** A series' blank term filled in: one answered "participating, without a cap", or non-participating, has no cap. */
export function fillSeries(series: Json, field: string, answer: string): void {
  series[field] = field === "participation" ? answer : exactAmount(answer);
  if (field === "participation" && answer !== "participating_capped") series.cap_multiple = null;
}

/** A SAFE whose cap's kind was blank, with its cap as the answer has it. */
export function safeWithCap(safe: Json, answer: string): Json {
  const { valuation_cap, cap_type: _blank, ...rest } = safe;
  return { ...rest, [answer === "post_money" ? "post_money_cap" : "pre_money_cap"]: valuation_cap };
}

/** A note's blank term filled in. */
export function fillNote(note: Json, field: string, answer: string): void {
  note[field] = field === "conversion_base" ? answer : exactAmount(answer);
}
