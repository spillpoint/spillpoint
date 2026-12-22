// The check scripts/ocf-check.mjs prints (0.5.0, 05a; O15): counts and codes, then the engine's runs over the blanks'
// answers. Pinned on our own OCF cases, and checked for leaks on every one of them: no name, id, amount or date from
// the files may appear in what it prints.

import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { ISSUE_PRICE, PLACEHOLDER, answerSets, checkExport } from "../src/ocfCheck.ts";
import type { EngineRuns } from "../src/ocfCheck.ts";
import type { Picked } from "../src/ocfImport.ts";
import type { OcxWorkbook } from "spillpoint";
import { fixturePackage, historyFixtureNames } from "../../../packages/engine/test/support/history.ts";
import { applyOcxChange } from "../../../packages/engine/test/support/ocx.ts";
import type { OcxFixture } from "../../../packages/engine/test/support/ocx.ts";
import { xlsxOf } from "./workbooks.ts";


const cases = resolve(import.meta.dirname, "../../../cases");
const filesIn = (dir: string): Picked[] => readdirSync(dir).sort().map((name) => ({ name, bytes: new Uint8Array(readFileSync(resolve(dir, name))) }));
const packageOf = (name: string) => filesIn(resolve(cases, name, "package"));
/** A fixture added to its base package, as case 02, 03 and 04 run them (C16); a manifest fixture replaces the base's. */
function withFixture(caseName: string, fixture: string): Picked[] {
  const base = (JSON.parse(readFileSync(resolve(cases, caseName, "expected.json"), "utf8")) as { base: string }).base;
  const added = { name: fixture, bytes: new Uint8Array(readFileSync(resolve(cases, caseName, "fixtures", fixture))) };
  const manifest = (p: Picked) => new TextDecoder().decode(p.bytes).includes('"OCF_MANIFEST_FILE"');
  return [...packageOf(base).filter((p) => !(manifest(added) && manifest(p))), added];
}
/**
 * A package of our own with a preferred class that has no conversion right, priced at $1.37: its conversion price is a
 * blank whose placeholder is that issue price, an amount from the export, which a set line must never print (#64).
 */
function noConversionRight(): Picked[] {
  const usd = (amount: string) => ({ amount, currency: "USD" });
  const json = (name: string, content: unknown): Picked => ({ name, bytes: new TextEncoder().encode(JSON.stringify(content)) });
  return [
    json("Manifest.ocf.json", {
      file_type: "OCF_MANIFEST_FILE", ocf_version: "1.2.0", as_of: "2025-12-31", issuer: { object_type: "ISSUER", id: "issuer-q", legal_name: "Quietwater Tools, Inc." },
      stakeholders_files: [{ filepath: "Stakeholders.ocf.json" }], stock_classes_files: [{ filepath: "StockClasses.ocf.json" }], transactions_files: [{ filepath: "Transactions.ocf.json" }],
    }),
    json("Stakeholders.ocf.json", {
      file_type: "OCF_STAKEHOLDERS_FILE",
      items: [
        { object_type: "STAKEHOLDER", id: "sh-maple", name: { legal_name: "Maple Okafor" }, stakeholder_type: "INDIVIDUAL" },
        { object_type: "STAKEHOLDER", id: "sh-heron", name: { legal_name: "Heron Bay Partners" }, stakeholder_type: "INSTITUTION" },
      ],
    }),
    json("StockClasses.ocf.json", {
      file_type: "OCF_STOCK_CLASSES_FILE",
      items: [
        { object_type: "STOCK_CLASS", id: "cls-c", name: "Common Stock", class_type: "COMMON", seniority: "1" },
        { object_type: "STOCK_CLASS", id: "cls-p", name: "Series Seed Preferred", class_type: "PREFERRED", seniority: "2", price_per_share: usd("1.37"), liquidation_preference_multiple: "1", participation_cap_multiple: "1" },
      ],
    }),
    json("Transactions.ocf.json", {
      file_type: "OCF_TRANSACTIONS_FILE",
      items: [
        { object_type: "TX_STOCK_ISSUANCE", id: "tx-q1", date: "2021-04-01", security_id: "s-q1", stakeholder_id: "sh-maple", stock_class_id: "cls-c", share_price: usd("0.0001"), quantity: "7300000" },
        { object_type: "TX_STOCK_ISSUANCE", id: "tx-q2", date: "2023-08-15", security_id: "s-q2", stakeholder_id: "sh-heron", stock_class_id: "cls-p", share_price: usd("1.37"), quantity: "1460000" },
      ],
    }),
  ];
}

/** The history cases' fixtures, each its change made to case 12's package (C22): 29 read, 20 refused. */
const HISTORY_FIXTURES = ["history-03-read", "history-04-refused"].flatMap((c) =>
  historyFixtureNames(c).map((name) => ({
    case: c,
    name,
    picked: fixturePackage(c, name, "ocf-12-ledger").map((f): Picked => ({ name: f.name, bytes: new TextEncoder().encode(JSON.stringify(f.content)) })),
  })),
);

/** history-04's refusals, each with its term and the type of the transaction, or other object, it's on. */
function historyRefusals() {
  const { fixtures } = JSON.parse(readFileSync(resolve(cases, "history-04-refused/expected.json"), "utf8")) as { fixtures: Record<string, { refused: { term: string; transaction: string } }> };
  return {
    terms: HISTORY_FIXTURES.filter((f) => f.case === "history-04-refused").map((f) => {
      const { term, transaction } = fixtures[f.name]!.refused;
      const objects = f.picked.flatMap((p) => (JSON.parse(new TextDecoder().decode(p.bytes)) as { items?: { id: string; object_type: string }[] }).items ?? []);
      return { picked: f.picked, term, type: objects.find((o) => o.id === transaction)?.object_type };
    }),
  };
}

const check = async (picked: Picked[]) => (await checkExport(picked, "0.4.0")).filter((line) => !line.startsWith("Objects: "));

describe("what it prints", () => {
  // Since 0.5.0 (05c2) the engine reads Larkspur at a sale, its SAFEs beside its note: a full breakpoint search on each set.
  it("Larkspur: read, its blanks tried, and the engine reads it either way the Seed participates", async () => {
    expect(await check(packageOf("ocf-01-larkspur"))).toEqual([
      "spillpoint 0.4.0: an OCF import, in counts and codes",
      "OCF version: 1.2.0",
      "Files: 8 JSON, 40,085 bytes; 0 not JSON",
      "Import: read",
      "Notes: common_preference_ignored 1, conversion_rounding_not_modeled 2, convertible_seniority_ignored 1, expired_option_left_out 1, " +
        "issued_at_other_price 1, left_out_stakeholder 2, no_anti_dilution_field 2, no_carve_out_field 1, no_conversion_group_field 1, " +
        "no_dividend_field 1, no_sale_date_field 1, note_cap_read_as_pre_money 1, participation_cap_includes_preference 1, rsu_as_option 1, " +
        "safe_exit_multiple_read_as_1 2, unrecognized_field 1",
      "Unrecognized fields: board_seat 1",
      "Blanks: participation 1, repayment_multiple 1",
      // Its history (12d1): the refusal's term and its transaction's type, and nothing else of it.
      "History: refused, consolidation (TX_STOCK_CONSOLIDATION)",
      "Answer sets: 2 tried, of 2 possible",
      "set 1: #1 participation=non_participating, #2 repayment_multiple=placeholder: reads",
      "set 2: #1 participation=participating, #2 repayment_multiple=placeholder: reads",
    ]);
  });

  it("Millrace: read either way Series B participates", async () => {
    expect((await check(packageOf("ocf-11-millrace"))).slice(-3)).toEqual([
      "Answer sets: 2 tried, of 2 possible",
      "set 1: #1 participation=non_participating: reads",
      "set 2: #1 participation=participating: reads",
    ]);
  });

  it("Quillfern, from a zip: nothing to fill in, and the engine reads it", async () => {
    const zip = resolve(import.meta.dirname, "fixtures/quillfern-macos.zip");
    expect((await check([{ name: "quillfern-macos.zip", bytes: new Uint8Array(readFileSync(zip)) }])).slice(-5)).toEqual([
      "Blanks: none",
      "History: read, 22 events",
      "History notes: conversion_rounding_not_modeled 2, convertible_seniority_ignored 1, kept_in_lot 1, no_anti_dilution_field 2, no_carve_out_field 1, " +
        "no_conversion_group_field 1, no_dividend_field 1, no_sale_date_field 1, no_term_sheet_field 2, participation_cap_includes_preference 2, " +
        "plan_adoption_dated 1, purchase_amounts_worked_out 2, retracted_left_out 1, text_not_carried 4",
      "History blanks: none",
      "The engine, with nothing to fill in: reads",
    ]);
  });

  it("a history (12d1): how many events, its notes' codes and its blanks; or its refusal's term, and its transaction's type", async () => {
    expect((await check(packageOf("ocf-11-millrace"))).filter((l) => /^History(?! notes)/.test(l))).toEqual(["History: read, 15 events", "History blanks: participation 1"]);
    const { terms } = historyRefusals();
    expect(terms.length).toBe(20);
    for (const { picked, term, type } of terms) {
      expect((await check(picked)).filter((l) => l.startsWith("History"))).toEqual([`History: refused, ${term}${type ? ` (${type})` : ""}`]);
    }
  });

  it("a refusal: its kind and term, and for a term that says little, the value behind it, never its subject", async () => {
    const last = async (fixture: string) => (await check(withFixture("ocf-03-refused", fixture))).at(-1);
    expect(await last("unknown-object-type.ocf.json")).toBe("Import: refused, unsupported unknown_object_type (TX_STOCK_GIFT)");
    expect(await last("currency.ocf.json")).toBe("Import: refused, unsupported currency (CAD)");
    expect(await last("version-2.ocf.json")).toBe("Import: refused, unsupported ocf_version (2.0.0)");
    expect(await last("quantities-dont-reconcile.ocf.json")).toBe("Import: refused, malformed quantities_dont_reconcile");
  });
});

describe("a placeholder is printed as a word, never its value (#64)", () => {
  it("a conversion price with no conversion right: the class's issue price is used, and printed as the words", async () => {
    expect((await check(noConversionRight())).filter((l) => !l.startsWith("History")).slice(-3)).toEqual([
      "Blanks: conversion_price 1",
      "Answer sets: 1 tried, of 1 possible",
      `set 1: #1 conversion_price=${ISSUE_PRICE}: reads`,
    ]);
  });
});

describe("the sets of answers it tries (O15)", () => {
  it("tries every set up to 64", () => {
    const { sets, possible } = answerSets([["a", "b"], ["1"], ["x", "y", "z"]]);
    expect(possible).toBe(6);
    expect(sets).toEqual([["a", "1", "x"], ["a", "1", "y"], ["a", "1", "z"], ["b", "1", "x"], ["b", "1", "y"], ["b", "1", "z"]]);
  });

  it("past 64, the first answers, then one blank at a time", () => {
    const { sets, possible } = answerSets(Array.from({ length: 7 }, () => ["first", "second"]));
    expect(possible).toBe(128);
    expect(sets).toHaveLength(8);
    expect(sets[0]).toEqual(Array(7).fill("first"));
    expect(sets[3]).toEqual(["first", "first", "second", "first", "first", "first", "first"]);
  });
});

/** Every name, id, amount and date in a package's files: none may appear in what the check prints. */
function secrets(picked: Picked[]): { words: Set<string>; phrases: Set<string> } {
  const words = new Set<string>();
  const phrases = new Set<string>();
  const visit = (value: unknown, key: string) => {
    if (Array.isArray(value)) return value.forEach((v) => visit(v, key));
    if (value != null && typeof value === "object") return Object.entries(value).forEach(([k, v]) => visit(v, k));
    if (typeof value !== "string") return;
    if (["legal_name", "name", "plan_name", "reason_text", "trigger_condition", "consideration_text"].includes(key)) phrases.add(value);
    if (key.endsWith("id") || key.endsWith("_ids") || key === "amount" || key.endsWith("quantity") || key.endsWith("shares_reserved")) words.add(value);
  };
  for (const p of picked) {
    try {
      visit(JSON.parse(new TextDecoder().decode(p.bytes)), "");
    } catch {
      // Not JSON: nothing to look for.
    }
  }
  return { words, phrases };
}

describe("what it never prints", () => {
  const packages = readdirSync(cases).filter((c) => c.startsWith("ocf-") && readdirSync(resolve(cases, c)).includes("package"));
  const fixtureCases = readdirSync(cases).filter((c) => c.startsWith("ocf-") && readdirSync(resolve(cases, c)).includes("fixtures"));
  const runs: [string, Picked[]][] = [
    ...packages.map((c) => [c, packageOf(c)] as [string, Picked[]]),
    ...fixtureCases.flatMap((c) => readdirSync(resolve(cases, c, "fixtures")).map((f) => [`${c}/${f}`, withFixture(c, f)] as [string, Picked[]])),
    ["a preferred class with no conversion right, at $1.37", noConversionRight()],
    // 12d1: every fixture of case 12's package read with its history, and every one whose history is refused.
    ...HISTORY_FIXTURES.map((f) => [`${f.case}/${f.name}`, f.picked] as [string, Picked[]]),
  ];
  /** Every answer a set line may print: a choice's own code, or a placeholder's word. */
  const PRINTABLE = new Set(["non_participating", "participating", "participating_capped", "pre_money", "post_money", "with_pool", "without_pool", PLACEHOLDER, ISSUE_PRICE]);

  // Most fixtures fill to Larkspur's table, whose every set is a full breakpoint search (05c2): they share the engine's
  // runs, so it searches each table once.
  const engineRuns: EngineRuns = new Map();

  // The first of ocf-04-to-fill's fixtures runs the searches over Larkspur's filled table that the fixtures after it
  // share, so it alone takes seconds: about 2.4 alone, but 23 to 29 beside the other suites in the workspace's parallel
  // run (pnpm -r test), past vite.config.ts's 20-second default. It has a timeout of its own, in its place in the order,
  // so the searches stay its; every other run keeps the default.
  const SEARCHES_FIRST = "ocf-04-to-fill/note-base-unreadable.ocf.json";
  for (const [name, picked] of runs) {
    it(
      `${name}: no name, id, amount or date`,
      async () => {
        const printed = (await checkExport(picked, "0.4.0", engineRuns)).join("\n");
        const { words, phrases } = secrets(picked);
        expect(printed).not.toMatch(/\d{4}-\d{2}-\d{2}/);
        for (const phrase of phrases) expect(printed.includes(phrase), phrase).toBe(false);
        // Words as printed, a grouped number ("40,085 bytes") kept whole. A whole number under 1,000 can't be told from
        // the counts the summary prints by design, so a quantity of 0 or 1 isn't looked for.
        const tokens = new Set(printed.split(/[^A-Za-z0-9_.,+-]+/).map((t) => t.replace(/[.,]+$/, "")));
        for (const word of words) if (!/^\d{1,3}$/.test(word)) expect(tokens.has(word), word).toBe(false);
        for (const [, answer] of printed.matchAll(/#\d+ [a-z_]+=([^,:]+)/g)) expect(PRINTABLE.has(answer!), answer).toBe(true);
      },
      name === SEARCHES_FIRST ? 60_000 : undefined,
    );
  }
});

// ---------- an OCX workbook (06g) ----------

describe("an OCX workbook", () => {
  const read = <T,>(path: string): T => JSON.parse(readFileSync(resolve(cases, path), "utf8")) as T;
  const asXlsx = (book: OcxWorkbook, name: string): Picked[] => [{ name, bytes: xlsxOf(book) }];
  const workbookCase = (name: string) => asXlsx(read<OcxWorkbook>(`${name}/workbook.json`), `${name}.xlsx`);
  const fixture = (dir: string, name: string) => {
    const f = read<OcxFixture>(`${dir}/fixtures/${name}`);
    return asXlsx(applyOcxChange(read(`${f.base}/workbook.json`), f.change) as unknown as OcxWorkbook, "fixture.xlsx");
  };
  const runs: EngineRuns = new Map();

  it("Hollis Mill: read, its blanks tried, and the engine reads every set", async () => {
    const lines = await checkExport(workbookCase("ocx-06-hollis-mill"), "0.6.0", runs);
    expect(lines.slice(0, 2)).toEqual(["spillpoint 0.6.0: an OCX import, in counts and codes", "Import: read"]);
    expect(lines).toContain("Blanks: conversion_base 1, interest_rate 1, issue_date 1, repayment_multiple 1, seniority 1, strike 3");
    const sets = lines.filter((l) => l.startsWith("set "));
    expect(lines).toContain(`Answer sets: ${sets.length} tried, of 6 possible`);
    // The one-strike question is tried as yes; the seniority orders that need no hand arranging, both.
    expect(sets[0]).toMatch(/^set 1: #1 one_strike=yes, #2 strike=placeholder, .* #\d+ seniority=pari_passu: reads$/);
    for (const set of sets) expect(set).toMatch(/: reads$/);
    // The workbook's structure follows, as the cell-kinds script prints it (OX2).
    expect(lines).toContain("Tabs: Summary Snapshot, Stakeholder Snapshot, Voting by SH Group, Context");
  });

  it("a refused workbook: its kind and term, and its structure", async () => {
    const lines = await checkExport(fixture("ocx-03-refused", "currency.json"), "0.6.0", runs);
    expect(lines[1]).toBe("Import: refused, unsupported currency");
    expect(lines.some((l) => l.startsWith("set "))).toBe(false);
  });

  const all: [string, Picked[]][] = [
    ...readdirSync(cases).filter((c) => c.startsWith("ocx-") && readdirSync(resolve(cases, c)).includes("workbook.json")).map((c) => [c, workbookCase(c)] as [string, Picked[]]),
    ...readdirSync(cases)
      .filter((c) => c.startsWith("ocx-") && readdirSync(resolve(cases, c)).includes("fixtures"))
      .flatMap((c) => readdirSync(resolve(cases, c, "fixtures")).map((f) => [`${c}/${f}`, fixture(c, f)] as [string, Picked[]])),
  ];
  const PRINTABLE = new Set([
    "non_participating", "participating", "participating_capped", "pre_money", "post_money", "with_pool", "without_pool", "common_only", "yes", "pari_passu", "stacked",
    PLACEHOLDER, ISSUE_PRICE, "as-of date",
  ]);

  it.each(all)("%s: no name, amount or date", async (_, picked) => {
    const book = await import("../src/xlsx.ts").then((m) => m.readXlsx(picked[0]!.bytes));
    const printed = (await checkExport(picked, "0.6.0", runs)).join("\n");
    expect(printed).not.toMatch(/\d{4}[-.]\d{2}[-.]\d{2}/);
    const holders = book.sheets.find((s) => /^Stakeholder (View|Snapshot)$/.test(s.name))?.cells.filter((c) => /^A\d+$/.test(c.address) && c.kind === "text").map((c) => c.text) ?? [];
    for (const name of holders.filter((h) => !/^(Stakeholder|Total|Options remaining for issuance|Notes|As of .*|\*.*)$/i.test(h))) expect(printed.includes(name), name).toBe(false);
    // Amounts: any number of four digits or more the workbook holds.
    const tokens = new Set(printed.split(/[^A-Za-z0-9_.,+-]+/).map((t) => t.replace(/[.,]+$/, "")));
    for (const c of book.sheets.flatMap((s) => s.cells)) if (c.kind === "number" && /^\d{4,}$/.test(c.text)) expect(tokens.has(c.text), c.text).toBe(false);
    for (const [, answer] of printed.matchAll(/#\d+ [a-z_]+=([^,:]+)/g)) expect(PRINTABLE.has(answer!), answer).toBe(true);
  });
});
