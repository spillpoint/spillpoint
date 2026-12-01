// What the ledger tests share (C21, 11h): the ledger cases the engine reads, a fixture's change made to its base
// ledger, and a built table written out and compared as C21 compares one: holders, classes, positions, movements and
// warnings in no order, seniority tiers in order, every number as an exact value, a warning's words exactly.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { D, parseExact } from "../../src/decimal.ts";
import type { CapTable, LedgerMovement, LedgerTable, LedgerWarning } from "../../src/index.ts";
import { CASES_DIR } from "./cases.ts";
import { capTableJson } from "./write.ts";

type Json = Record<string, unknown>;

/** The ledger cases the engine runs, every one (11i). Every other case runner leaves out all of `ledger-` (`support/cases.ts`). */
export const LEDGER_CASES = ["ledger-01-quillfern", "ledger-02-refused", "ledger-03-warnings", "ledger-04-millrace-recorded", "ledger-05-checks"];

export function readLedgerCase(name: string, file: string): Json {
  return JSON.parse(readFileSync(join(CASES_DIR, name, file), "utf8")) as Json;
}

/**
 * The ledger itself from a case's inputs: its company, holders, plan and events, without the case file's own fields,
 * `case`, `description`, and a generated case's `locked_case`, `locked_after_event` and `price_places` (C21).
 */
export function ledgerOf(inputs: Json): Json {
  const out: Json = {};
  for (const k of ["company", "holders", "plan", "events"]) if (k in inputs) out[k] = inputs[k];
  return out;
}

/**
 * C21: a locked case's table with its prices rounded half up to `price_places`, as a ledger case built from it writes
 * them: each series' issue and conversion price, and the conversion ratio left to follow from them.
 */
export function withPricesAt(table: Json, places: number | undefined): Json {
  if (places == null) return table;
  const round = (v: unknown) => parseExact(v, "price").toDecimalPlaces(places, D.ROUND_HALF_UP).toFixed();
  return {
    ...table,
    securities: (table.securities as Json[]).map((x) => {
      if (x.kind !== "preferred") return x;
      const { conversion_ratio: _, ...rest } = x;
      return { ...rest, original_issue_price: round(x.original_issue_price), conversion_price: round(x.conversion_price ?? x.original_issue_price) };
    }),
  };
}

export function fixtureNames(name: string): string[] {
  const dir = join(CASES_DIR, name, "fixtures");
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).sort() : [];
}

export function readFixture(name: string, file: string): { base: string; about: string; change: Json[] } {
  return JSON.parse(readFileSync(join(CASES_DIR, name, "fixtures", file), "utf8")) as { base: string; about: string; change: Json[] };
}

// ---------- a fixture's change (C21) ----------

type Step = string | number;

/** `events.seed.purchases[0].shares` as steps: an event is named by its id. */
function steps(path: string): Step[] {
  const out: Step[] = [];
  for (const part of path.split(".")) {
    const m = /^([^[\]]+)((?:\[\d+\])*)$/.exec(part);
    if (!m) throw new Error(`can't read the path ${path}`);
    out.push(m[1]!);
    for (const i of m[2]!.matchAll(/\[(\d+)\]/g)) out.push(Number(i[1]));
  }
  return out;
}

function eventIndex(ledger: Json, id: string): number {
  const i = (ledger.events as Json[]).findIndex((e) => e.id === id);
  if (i < 0) throw new Error(`no event ${id}`);
  return i;
}

/** The container a path's last step sits in, the events list read by id. */
function walk(ledger: Json, path: string): { parent: Json | unknown[]; key: Step } {
  const st = steps(path);
  let at: unknown = ledger;
  for (let k = 0; k < st.length - 1; k++) {
    const s = st[k]!;
    if (k === 1 && st[0] === "events") at = (ledger.events as Json[])[eventIndex(ledger, String(s))];
    else at = (at as Record<string | number, unknown>)?.[s];
    if (at == null || typeof at !== "object") throw new Error(`${path} names what isn't there`);
  }
  return { parent: at as Json | unknown[], key: st[st.length - 1]! };
}

/** C21's steps, made in turn to a copy of the base. A step that changes nothing, or names what isn't there, is an error. */
export function applyLedgerChange(base: Json, change: Json[]): Json {
  const ledger = structuredClone(base);
  for (const step of change) {
    const op = step.op as string;
    if (op === "set") {
      const { parent, key } = walk(ledger, step.path as string);
      if (Array.isArray(parent)) {
        const i = key as number;
        if (i > parent.length) throw new Error(`${String(step.path)}: past the list's next item`);
        if (i < parent.length && JSON.stringify(parent[i]) === JSON.stringify(step.value)) throw new Error(`${String(step.path)} changes nothing`);
        parent[i] = step.value;
      } else {
        if (JSON.stringify(parent[key as string]) === JSON.stringify(step.value)) throw new Error(`${String(step.path)} changes nothing`);
        parent[key as string] = step.value;
      }
    } else if (op === "remove") {
      const { parent, key } = walk(ledger, step.path as string);
      if (Array.isArray(parent)) {
        if ((key as number) >= parent.length) throw new Error(`${String(step.path)} isn't there`);
        parent.splice(key as number, 1);
      } else {
        if (!(String(key) in parent)) throw new Error(`${String(step.path)} isn't there`);
        delete parent[key as string];
      }
    } else if (op === "insert_after") {
      (ledger.events as Json[]).splice(eventIndex(ledger, step.event as string) + 1, 0, step.new as Json);
    } else if (op === "replace_event") {
      (ledger.events as Json[])[eventIndex(ledger, step.event as string)] = step.new as Json;
    } else if (op === "move_after") {
      const events = ledger.events as Json[];
      const [moved] = events.splice(eventIndex(ledger, step.event as string), 1);
      events.splice(eventIndex(ledger, step.after as string) + 1, 0, moved!);
    } else {
      throw new Error(`unknown step ${op}`);
    }
  }
  return ledger;
}

// ---------- comparing (C21, as C16) ----------

/** Every number as one exact text, so 2500000 and "2500000" and "2.5e6" agree. */
function exact(v: unknown): unknown {
  if (typeof v === "number" || (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v))) return new D(v).toFixed();
  if (Array.isArray(v)) return v.map(exact);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Json).map(([k, x]) => [k, exact(x)]));
  return v;
}

const byJson = (a: unknown, b: unknown) => JSON.stringify(a).localeCompare(JSON.stringify(b));

/** A cap table in C21's comparable form: no conversion groups when there are none, no null caps, lists in no order but the tiers. */
export function comparableTable(table: Json): Json {
  const t = exact(table) as Json;
  const drop = (x: Json) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null));
  const out: Json = {
    holders: [...(t.holders as Json[])].sort(byJson),
    // C1: `approx` is for reading only; a conversion ratio follows from the issue and conversion prices (C12).
    securities: [...(t.securities as Json[])].map(({ approx: _, conversion_ratio: __, ...s }) => ({ ...s, cap_multiple: s.cap_multiple ?? null })).sort(byJson),
    seniority: t.seniority,
    positions: [...(t.positions as Json[])].sort(byJson),
    unissued_pool: t.unissued_pool ?? "0",
  };
  if ((t.conversion_groups as unknown[] | undefined)?.length) out.conversion_groups = t.conversion_groups;
  if ((t.unconverted_safes as unknown[] | undefined)?.length) out.unconverted_safes = (t.unconverted_safes as Json[]).map(drop).sort(byJson);
  if ((t.unconverted_notes as unknown[] | undefined)?.length) out.unconverted_notes = (t.unconverted_notes as Json[]).map(drop).sort(byJson);
  return out;
}

export function builtTable(ct: CapTable): Json {
  return comparableTable(capTableJson(ct));
}

export function movementJson(m: LedgerMovement): Json {
  if (m.kind === "lot") return { lot: m.lot, holder: m.holder, security: m.security, shares: m.shares.toFixed(), after: m.after.toFixed() };
  if (m.kind === "safe") return { safe: m.safe, holder: m.holder, amount: m.amount.toFixed(), after: m.after.toFixed() };
  return { note: m.note, holder: m.holder, principal: m.principal.toFixed(), after: m.after.toFixed() };
}

export function comparableMovements(list: unknown[]): Json[] {
  return (exact(list) as Json[]).sort(byJson);
}

export function warningJson(w: LedgerWarning): Json {
  return { code: w.code, event: w.event, subject: w.subject, text: w.text, ...(w.withinRounding ? { within_rounding: true } : {}) };
}

/** Warnings in no order, `within_rounding` false left out (C21). */
export function comparableWarnings(list: Json[]): Json[] {
  return list.map((w) => Object.fromEntries(Object.entries(w).filter(([k, v]) => !(k === "within_rounding" && v === false)))).sort(byJson);
}

/** A built table in C21's form. */
export function ledgerTableJson(t: LedgerTable): Json {
  return {
    after_event: t.event,
    date: t.date,
    movements: comparableMovements(t.movements.map(movementJson)),
    pool_change: t.poolChange.toFixed(),
    warnings: comparableWarnings(t.warnings.map(warningJson)),
    cap_table: builtTable(t.capTable),
  };
}

/** An expected table in the same form. */
export function expectedTableJson(t: Json): Json {
  return {
    after_event: t.after_event,
    date: t.date,
    movements: comparableMovements(t.movements as unknown[]),
    pool_change: new D(t.pool_change as number).toFixed(),
    warnings: comparableWarnings(t.warnings as Json[]),
    cap_table: comparableTable(t.cap_table as Json),
  };
}
