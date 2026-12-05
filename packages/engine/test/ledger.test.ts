// A company's ledger (2.0, 11h and 11i; L1–L23, C21): the engine against every ledger case, the ones worked by hand,
// ledger-01 to ledger-03, and the ones the reference works out, ledger-04 and ledger-05, every result exactly, a
// recorded round's check (L14) and its words included; and every round case read as a ledger against
// `buildCapTables`, which a ledger mustn't change (L1).

import { describe, expect, it } from "vitest";

import { LedgerRefusal, buildCapTables, buildLedger, ledgerAsOf, readOcf } from "../src/index.ts";
import type { CapTableAfterEvent, LedgerTable, LedgerWarning } from "../src/index.ts";
import { ALL_CASES, FROM_A_STARTING_TABLE, OCF_CASES, OCX_CASES, readCaseFile } from "./support/cases.ts";
import {
  LEDGER_CASES,
  applyLedgerChange,
  builtTable,
  comparableTable,
  comparableWarnings,
  expectedTableJson,
  fixtureNames,
  ledgerOf,
  ledgerTableJson,
  readFixture,
  readLedgerCase,
  warningJson,
  withPricesAt,
} from "./support/ledger.ts";
import { NOT_WORKED_OUT, notWorkedOut } from "../src/ledger-check.ts";
import { packageFiles } from "./support/ocf.ts";
import { capTableJson } from "./support/write.ts";

type Json = Record<string, unknown>;

/** Every warning the tests below see the engine give, for the words test at the end. */
const seen: LedgerWarning[] = [];
const build = (ledger: unknown): LedgerTable[] => {
  const tables = buildLedger(ledger);
  for (const t of tables) seen.push(...t.warnings);
  return tables;
};
const asOf = (ledger: unknown, date: string) => {
  const r = ledgerAsOf(ledger, date);
  seen.push(...r.warnings);
  return r;
};

const quillfern = ledgerOf(readLedgerCase("ledger-01-quillfern", "inputs.json"));

describe("ledger-01, Quillfern's ledger, worked by hand", () => {
  const expected = readLedgerCase("ledger-01-quillfern", "expected.json") as { cap_tables: Json[]; locked_case: string };
  const tables = build(quillfern);

  it("builds a table for each of its 18 events", () => {
    expect(tables.map((t) => t.event)).toEqual(expected.cap_tables.map((t) => t.after_event));
    expect(tables).toHaveLength(18);
  });

  it.each(expected.cap_tables.map((t, i) => [t.after_event as string, i] as const))("after %s: the table, what it moved, the pool's change and its warnings", (_, i) => {
    expect(ledgerTableJson(tables[i]!)).toEqual(expectedTableJson(expected.cap_tables[i]!));
  });

  it("its last table is edge case 25's, and OCF case 12's import", () => {
    expect(expected.locked_case).toBe("edge-25-ocf-ledger");
    const last = builtTable(tables.at(-1)!.capTable);
    const edge25 = (readCaseFile("edge-25-ocf-ledger", "inputs.json") as { exit: { cap_table: Json } }).exit.cap_table;
    expect(last).toEqual(comparableTable(edge25));
    const imported = readOcf(packageFiles("ocf-12-ledger"));
    expect(imported.to_fill).toEqual([]);
    expect(last).toEqual(comparableTable(imported.cap_table as unknown as Json));
  });
});

describe("ledger-02, its refusals, worked by hand", () => {
  const expected = readLedgerCase("ledger-02-refused", "expected.json") as { base: string; fixtures: Record<string, { refused: Json }> };
  const names = fixtureNames("ledger-02-refused");

  it("has a result for each of its 29 fixtures, on Quillfern's ledger", () => {
    expect(names).toHaveLength(29);
    expect(Object.keys(expected.fixtures).sort()).toEqual(names);
    expect(expected.base).toBe("ledger-01-quillfern");
  });

  it.each(names)("%s: refused on its event and field, in the engine's words", (name) => {
    const fx = readFixture("ledger-02-refused", name);
    const changed = applyLedgerChange(ledgerOf(readLedgerCase(fx.base, "inputs.json")), fx.change);
    let error: unknown;
    try {
      buildLedger(changed);
    } catch (e) {
      error = e;
    }
    expect(error, fx.about).toBeInstanceOf(LedgerRefusal);
    const r = error as LedgerRefusal;
    expect({ event: r.event, field: r.field, message: r.message }).toEqual(expected.fixtures[name]!.refused);
  });
});

describe("ledger-03, its warnings, worked by hand", () => {
  const expected = readLedgerCase("ledger-03-warnings", "expected.json") as {
    base: string;
    fixtures: Record<string, { as_of?: string; warnings: Json[]; cap_tables: Json[] }>;
  };
  const names = fixtureNames("ledger-03-warnings");

  it("has a result for each of its 16 fixtures, on Quillfern's ledger", () => {
    expect(names).toHaveLength(16);
    expect(Object.keys(expected.fixtures).sort()).toEqual(names);
  });

  it.each(names)("%s: every warning the changed ledger gives, and the tables it still builds", (name) => {
    const fx = readFixture("ledger-03-warnings", name);
    const want = expected.fixtures[name]!;
    const changed = applyLedgerChange(ledgerOf(readLedgerCase(fx.base, "inputs.json")), fx.change);
    const tables = build(changed);
    const dated = want.as_of ? asOf(changed, want.as_of) : null;
    const warnings = [...tables.flatMap((t) => t.warnings), ...(dated?.warnings ?? [])].map(warningJson);
    expect(comparableWarnings(warnings)).toEqual(comparableWarnings(want.warnings));
    for (const t of want.cap_tables) {
      if (t.as_of != null) {
        expect(t.as_of).toBe(want.as_of);
        expect(builtTable(dated!.capTable), `as of ${String(t.as_of)}`).toEqual(comparableTable(t.cap_table as Json));
      } else {
        const after = tables.find((x) => x.event === t.after_event);
        expect(after, String(t.after_event)).toBeDefined();
        expect(builtTable(after!.capTable), `after ${String(t.after_event)}`).toEqual(comparableTable(t.cap_table as Json));
      }
    }
  });
});

// ---------- the cases the reference works out (11f, 11g): a recorded round's check ----------

/** The locked case's last table (C2, C21). */
function lockedTable(name: string): Json {
  const expected = readCaseFile(name, "expected.json") as { cap_tables: { cap_table: Json }[] };
  return expected.cap_tables.at(-1)!.cap_table;
}

describe("ledger-04, Millrace recorded as issued, worked out by the reference", () => {
  const inputs = readLedgerCase("ledger-04-millrace-recorded", "inputs.json");
  const expected = readLedgerCase("ledger-04-millrace-recorded", "expected.json") as { cap_tables: Json[]; locked_case: string; price_places: number };
  const tables = build(ledgerOf(inputs));

  it("builds a table for each of its 10 events", () => {
    expect(tables.map((t) => t.event)).toEqual(expected.cap_tables.map((t) => t.after_event));
    expect(tables).toHaveLength(10);
  });

  it.each(expected.cap_tables.map((t, i) => [t.after_event as string, i] as const))("after %s: the table, what it moved, the pool's change and its warnings, words included", (_, i) => {
    expect(ledgerTableJson(tables[i]!)).toEqual(expectedTableJson(expected.cap_tables[i]!));
  });

  it("gives its eight differences, every one within the prices' rounding", () => {
    const all = tables.flatMap((t) => t.warnings);
    expect(all.filter((w) => w.code === "recorded_differs")).toHaveLength(8);
    expect(all.every((w) => w.code === "recorded_differs" && w.withinRounding)).toBe(true);
  });

  it("its last table is Millrace's locked table, each price to six places", () => {
    expect(expected.locked_case).toBe("millrace");
    expect(builtTable(tables.at(-1)!.capTable)).toEqual(comparableTable(withPricesAt(lockedTable("millrace"), expected.price_places)));
  });
});

describe("ledger-05, the checks, worked out by the reference", () => {
  const expected = readLedgerCase("ledger-05-checks", "expected.json") as {
    bases: Record<string, { locked_case: string; price_places?: number; cap_tables: Json[] }>;
    fixtures: Record<string, { warnings: Json[]; cap_tables: Json[] }>;
  };
  const bases = Object.keys(expected.bases);
  const names = fixtureNames("ledger-05-checks");

  it("has three bases and twelve fixtures", () => {
    expect(bases).toEqual(["bases/edge-14a-pool-top-up.json", "bases/edge-15-safe-discount-beats-cap.json", "bases/edge-16a-broad-based.json"]);
    expect(names).toHaveLength(12);
    expect(Object.keys(expected.fixtures).sort()).toEqual(names);
  });

  it.each(bases)("%s: every table, movement, pool change and warning, and its last table is its edge case's", (base) => {
    const want = expected.bases[base]!;
    const tables = build(ledgerOf(readLedgerCase("ledger-05-checks", base)));
    expect(tables.map(ledgerTableJson)).toEqual(want.cap_tables.map(expectedTableJson));
    expect(builtTable(tables.at(-1)!.capTable)).toEqual(comparableTable(withPricesAt(lockedTable(want.locked_case), want.price_places)));
  });

  it.each(names)("%s: every warning the changed ledger gives, and the tables it lists", (name) => {
    const fx = readFixture("ledger-05-checks", name);
    const want = expected.fixtures[name]!;
    const changed = applyLedgerChange(ledgerOf(readLedgerCase("ledger-05-checks", fx.base)), fx.change);
    const tables = build(changed);
    expect(comparableWarnings(tables.flatMap((t) => t.warnings).map(warningJson)), fx.about).toEqual(comparableWarnings(want.warnings));
    for (const t of want.cap_tables) {
      const after = tables.find((x) => x.event === t.after_event);
      expect(after, String(t.after_event)).toBeDefined();
      expect(builtTable(after!.capTable), `after ${String(t.after_event)}`).toEqual(comparableTable(t.cap_table as Json));
    }
  });
});

// ---------- the check's new warning, and 11i0's words within rounding (L15; 11i) ----------

/** What a recorded round's check gives on Quillfern changed, the code and words of each warning on one event. */
function checkWords(change: Json[], event: string): [string, string, string, boolean][] {
  return build(applyLedgerChange(quillfern, change))
    .find((t) => t.event === event)!
    .warnings.map((w) => [w.code, w.subject, w.text, w.withinRounding === true]);
}
const SAFE_BEFORE_SERIES_A = {
  op: "insert_after", event: "exercise_c1",
  new: { id: "safe_w", date: "2024-03-01", type: "safes", safes: [{ id: "safe-w1", holder: "angel_s", purchase_amount: "100000", post_money_cap: null, discount: "0.2" }] },
};
const NOT_WORKED_OUT_REST = "Its cap table is built from what's recorded. A round's closing papers usually give every count; if any differs from them, record what they give.";

describe("a recorded round whose check can't be worked out (check_not_worked_out, L15)", () => {
  it("names R25's discounted conversion counted in a series' A, and still checks the purchases", () => {
    const words = checkWords([
      { op: "set", path: "events.seed.series.anti_dilution", value: "broad_based" },
      SAFE_BEFORE_SERIES_A,
      { op: "set", path: "events.series_a.conversions", value: [{ safe: "safe-w1", lot: "pa-s1", shares: 125000, series: "series_a" }] },
      { op: "set", path: "events.series_a.anti_dilution_exempts_conversions", value: true },
      { op: "set", path: "events.series_a.purchases[0].shares", value: 3000100 },
    ], "series_a");
    expect(words.map((w) => w[0]).sort()).toEqual(["check_not_worked_out", "recorded_differs"]);
    expect(words.find((w) => w[0] === "check_not_worked_out")).toEqual([
      "check_not_worked_out", "series_a",
      "This round isn't checked against its terms at its stated price, $1.00: a SAFE or note in it counts in a series' anti-dilution A at a price that moves with the round's, in a round that adjusts that series, which spillpoint doesn't work out at a stated price (R25). " + NOT_WORKED_OUT_REST,
      false,
    ]);
    expect(words.find((w) => w[0] === "recorded_differs")![1]).toBe("pa-u1");
  });

  it("names full-ratchet anti-dilution beside a conversion (R25)", () => {
    const words = checkWords([
      { op: "set", path: "events.seed.series.anti_dilution", value: "full_ratchet" },
      SAFE_BEFORE_SERIES_A,
      { op: "set", path: "events.series_a.conversions", value: [{ safe: "safe-w1", lot: "pa-s1", shares: 125000, series: "series_a" }] },
    ], "series_a");
    expect(words.filter((w) => w[0] === "check_not_worked_out").map((w) => w[2])).toEqual([
      "This round isn't checked against its terms at its stated price, $1.00: it converts SAFEs or notes beside full-ratchet or narrow-based anti-dilution, which spillpoint doesn't work out (R25). " + NOT_WORKED_OUT_REST,
    ]);
  });

  it("names terms that don't work out at the price: a round with nothing outstanding before it", () => {
    const ledger = { holders: quillfern.holders, events: [{ ...((quillfern.events as Json[]).find((e) => e.id === "seed")!), conversions: [], plan_shares_reserved: undefined, pool_target_unissued_percent_post: "10" }] };
    const words = build(JSON.parse(JSON.stringify(ledger)))[0]!.warnings.filter((w) => w.code === "check_not_worked_out").map((w) => w.text);
    expect(words).toEqual([
      "This round isn't checked against its terms at its stated price, $1.20: its terms don't work out at that price: a priced round needs shares outstanding to price against. " + NOT_WORKED_OUT_REST,
    ]);
  });

  it("names an undated round that converts a note, whose interest needs the round's date", () => {
    const note = { id: "n", date: "2022-03-01", type: "notes", notes: [{ id: "note-s2", holder: "angel_s", principal: "50000", interest_rate: "0.05", interest_method: "simple", issue_date: "2022-03-01", valuation_cap: "8000000", cap_type: "pre_money", conversion_base: "with_pool", discount: "0.2", repayment_multiple: "1" }] };
    const words = checkWords([
      { op: "insert_after", event: "safe_s", new: note },
      { op: "set", path: "events.seed.conversions[1]", value: { note: "note-s2", lot: "ps-n1", shares: 50000, series: "seed" } },
      { op: "set", path: "events.seed.date", value: null },
    ], "seed");
    expect(words.filter((w) => w[0] === "check_not_worked_out")).toEqual([[
      "check_not_worked_out", "seed",
      "This round isn't checked against its terms: it converts a note, whose interest runs to the round's date, and the round has no date. Its cap table is built from what's recorded. The closing papers usually give the round's date; if they do, record it.",
      false,
    ]]);
  });

  // No input reaches it in the engine: its round settles each choice by rule, and NoAnswerError is a guard (Jordan, 11i review).
  it("words the no-consistent-answer reason, built from it directly", () => {
    expect(notWorkedOut({ event: "seed", seriesId: "seed", priceWritten: "1.2" }, NOT_WORKED_OUT.noConsistentAnswer, true)).toEqual({
      code: "check_not_worked_out", event: "seed", subject: "seed",
      text: "This round isn't checked against its terms at its stated price, $1.20: its terms don't settle on one consistent answer at that price. " + NOT_WORKED_OUT_REST,
    });
  });

  it("checks an undated round that converts no note as usual", () => {
    const words = checkWords([{ op: "set", path: "events.seed.date", value: null }], "seed");
    expect(words.map((w) => w[0]).sort()).toEqual(["conversion_preference_above_price", "undated_event"]);
  });
});

// ---------- exact arithmetic the cases don't reach (Jordan, 11i review) ----------

/** A company of 10,000,000 common, then one recorded round: the plainest rounds there are. */
function plainRound(round: Json, safes: Json[] = []): LedgerTable[] {
  const series = { id: "series_a", name: "Series A Preferred", kind: "preferred", preference_multiple: "1", participation: "non_participating", cap_multiple: null, anti_dilution: "none", authorized_shares: 20000000 };
  return build({
    company: { legal_name: "Plain Co, Inc.", incorporated: "2024-01-01", authorized: [{ class: "common", shares: 100000000 }] },
    holders: [{ id: "f", name: "Founder" }, { id: "i", name: "Investor" }, { id: "s", name: "Angel" }],
    events: [
      { id: "founding", date: "2024-01-02", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ lot: "cs-1", holder: "f", shares: 10000000 }] },
      ...(safes.length ? [{ id: "safe", date: "2024-02-01", type: "safes", safes }] : []),
      { id: "series_a", date: "2024-06-01", type: "recorded_round", series, seniority: [["series_a"]], conversions: [], ...round },
    ],
  });
}

describe("an exact record is no difference: worked-out numbers compared to 20 places (E10)", () => {
  it.each([
    ["0.60", 1666666, "6000000"],
    ["0.70", 1428571, "7000000"],
    ["0.75", 1333333, "7500000"],
  ])("a million dollars at %s a share for %i shares, on a pre-money of %s, gives no warning", (price, shares, preMoney) => {
    const t = plainRound({ price_per_share: price, pre_money: preMoney, purchases: [{ lot: "pa-1", holder: "i", amount: "1000000", shares }] }).at(-1)!;
    expect(t.warnings).toEqual([]);
  });

  it("a series of its own recorded at its cap price exactly, $0.300000, gives no warning", () => {
    const t = plainRound(
      {
        price_per_share: "0.50",
        purchases: [{ lot: "pa-1", holder: "i", amount: "500000", shares: 1000000 }],
        conversions: [{ safe: "safe-1", lot: "ps-1", shares: 3333333, series: { id: "series_a_safes", name: "Series A Preferred (from SAFEs)", original_issue_price: "0.300000", authorized_shares: 5000000 } }],
        seniority: [["series_a", "series_a_safes"]],
      },
      [{ id: "safe-1", holder: "s", purchase_amount: "1000000", post_money_cap: "4000000", discount: "0" }],
    ).at(-1)!;
    expect(t.warnings).toEqual([]);
  });
});

describe("a price written a/b is exact, with no rounding of its own (L14; Jordan, 11i review)", () => {
  it("a round at 2/3 with a purchase a share over: a difference outside rounding, the price written as an exact one", () => {
    const t = plainRound({ price_per_share: "2/3", purchases: [{ lot: "pa-1", holder: "i", amount: "1000000", shares: 1500001 }] }).at(-1)!;
    expect(t.warnings.map((w) => [w.code, w.subject, w.withinRounding === true, w.text])).toEqual([[
      "recorded_differs", "pa-1", false,
      "Investor's purchase is recorded as 1,500,001 shares. At $0.666667, its $1,000,000 usually buys 1,500,000, rounded down. If the papers give a different price or amount, record those.",
    ]]);
  });

  it("a series of its own at 25/26, above the SAFE's $0.96: outside rounding, so its preference is above its price", () => {
    const t = plainRound(
      {
        price_per_share: "1.2",
        purchases: [{ lot: "pa-1", holder: "i", amount: "1200000", shares: 1000000 }],
        conversions: [{ safe: "safe-1", lot: "ps-1", shares: 260416, series: { id: "series_a_safes", name: "Series A Preferred (from SAFEs)", original_issue_price: "25/26", authorized_shares: 5000000 } }],
        seniority: [["series_a", "series_a_safes"]],
      },
      [{ id: "safe-1", holder: "s", purchase_amount: "250000", post_money_cap: null, discount: "0.2" }],
    ).at(-1)!;
    expect(t.warnings.map((w) => [w.code, w.subject, w.withinRounding === true, w.text])).toEqual([[
      "conversion_preference_above_price", "ps-1", false,
      "Angel's 260,416 Series A Preferred (from SAFEs), from its SAFE, were issued at $0.96 a share but carry Series A Preferred (from SAFEs)'s $0.961538 preference. " +
        "A SAFE's shares often go into a series of their own, with a preference at the price they converted at. If these did, record that series in the round.",
    ]]);
  });
});

describe("an earlier series' conversion price the record doesn't give (L14; 11i)", () => {
  it("is unchanged, so a difference from its anti-dilution is never rounding, in words that say it isn't recorded", () => {
    // Quillfern's Seed with broad-based anti-dilution, and the Series A at $1.00 recording no new conversion price for it.
    const words = checkWords([
      { op: "set", path: "events.seed.series.anti_dilution", value: "broad_based" },
      { op: "remove", path: "events.series_a.conversion_prices" },
    ], "series_a").filter((w) => w[1] === "seed");
    expect(words).toHaveLength(1);
    expect(words[0]![0]).toBe("recorded_differs");
    expect(words[0]![3]).toBe(false);
    expect(words[0]![2]).toMatch(/^Seed Preferred's conversion price isn't recorded as changing in this round\. At \$1\.00, its broad-based weighted average anti-dilution usually lowers it from \$1\.20 to \$\d\.\d{2,6}\. If it changed, record the new price\.$/);
  });
});

describe("a name ending in s, in the engine's words (11n2, item 5)", () => {
  it("takes the apostrophe alone, \"Other employees'\", as the page writes it; any other name \"'s\"", () => {
    const ledger = {
      holders: [{ id: "f", name: "Founder F" }, { id: "o", name: "Other employees" }, { id: "s", name: "Angel S" }],
      plan: { id: "plan", name: "Stock Plan", returns_to_pool: true },
      events: [
        { id: "founding", date: "2020-01-01", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ holder: "f", shares: 3000000 }] },
        { id: "plan_adopted", date: "2020-02-01", type: "plan_increase", shares_reserved: 100000 },
        { id: "grants", date: "2020-03-01", type: "grant_options", grants: [{ holder: "o", shares: 150000, strike: "0.1" }, { holder: "s", shares: 1000, strike: "0.1" }] },
      ],
    };
    const words = buildLedger(ledger)[2]!.warnings.filter((w) => w.code === "over_pool").map((w) => w.text.split(" options ")[0]);
    expect(words).toEqual(["Other employees' grant of 150,000", "Angel S's grant of 1,000"]);
  });
});

describe("an earlier series' conversion price recorded within the rounding of the one before (11n2, item 9)", () => {
  // A Seed recorded at $0.333333, then a Series A recording the Seed's conversion price as its papers write it. The
  // reference's own test is the same ledger (reference/tests/test_conversion_price_band.py).
  const series = (id: string, name: string) => ({ id, name, kind: "preferred", preference_multiple: "1", participation: "non_participating", cap_multiple: null, anti_dilution: "none" });
  const codes = (recorded: string) => {
    const ledger = {
      holders: [{ id: "f", name: "Founder F" }, { id: "i", name: "Investor I" }, { id: "j", name: "Investor J" }],
      events: [
        { id: "founding", date: "2020-01-01", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ holder: "f", shares: 3000000 }] },
        { id: "seed", date: "2021-01-01", type: "recorded_round", series: series("seed", "Seed Preferred"), price_per_share: "0.333333", purchases: [{ holder: "i", amount: "1000000", shares: 3000003 }], conversions: [], seniority: [["seed"]] },
        {
          id: "series_a", date: "2022-01-01", type: "recorded_round", series: series("series_a", "Series A Preferred"), price_per_share: "1",
          purchases: [{ holder: "j", amount: "1000000", shares: 1000000 }], conversions: [], seniority: [["series_a"], ["seed"]], conversion_prices: { seed: recorded },
        },
      ],
    };
    return buildLedger(ledger)[2]!.warnings.filter((w) => w.code === "conversion_price_without_anti_dilution").map((w) => w.text);
  };

  it("is no change, as L14's band reads it, so no warning: the same price, or one within half a unit in its last written place", () => {
    for (const written of ["0.333333", "0.3333330", "0.33333", "0.33"]) expect(codes(written), written).toEqual([]);
  });

  it("is a change outside it, in the words as before", () => {
    expect(codes("0.333334")).toEqual([
      "Seed Preferred's conversion price is recorded as rising from $0.333333 to $0.333334 in this round, but Seed Preferred has no anti-dilution recorded. " +
        "A conversion price usually changes in a round only under the series' anti-dilution. If its charter gives it some, record it.",
    ]);
    expect(codes("0.3")).toHaveLength(1);
    expect(codes("0.30")).toHaveLength(1);
  });
});

describe("11i0's words on a conversion off only within the price's rounding (Jordan, 11i0 review)", () => {
  it("gives recorded_differs within rounding, and conversion_preference_above_price without saying the shares were issued at the price", () => {
    // At "1.2", half a cent either way: the SAFE's discount price runs $0.956 to $0.964, so its $250,000 gives 259,336 to 261,506.
    const words = checkWords([{ op: "set", path: "events.seed.conversions[0].shares", value: 261000 }], "seed");
    expect(words).toEqual([
      [
        "recorded_differs", "ps-s1",
        "Angel S's SAFE is recorded as converting into 261,000 Seed Preferred. At $1.20 it converts at its discount price, $0.96, with no cap, and its $250,000 usually gives 260,416, rounded down; at some price within half a cent of $1.20 it gives 261,000. If the purchase agreement states its price more exactly, record that.",
        true,
      ],
      [
        "conversion_preference_above_price", "ps-s1",
        "Angel S's 261,000 Seed Preferred, from its SAFE, carry Seed Preferred's $1.20 preference, but by its terms the SAFE converts at $0.96 a share. A SAFE's shares often go into a series of their own, with a preference at the price they converted at. If these did, record that series in the round.",
        false,
      ],
    ]);
  });
});

describe("the table as of a date (L2, L18)", () => {
  it("on Quillfern, as of each event's date, is the table after the last event on that date", () => {
    const tables = buildLedger(quillfern);
    for (const t of tables) {
      const lastOnDate = tables.filter((x) => x.date === t.date).at(-1)!;
      const dated = asOf(quillfern, t.date!);
      expect(dated.event).toBe(lastOnDate.event);
      expect(builtTable(dated.capTable)).toEqual(builtTable(lastOnDate.capTable));
      expect(dated.warnings).toEqual([]);
    }
  });

  it("before the first event, is empty", () => {
    const dated = ledgerAsOf(quillfern, "2020-12-31");
    expect(dated.event).toBeNull();
    expect(dated.capTable.positions).toEqual([]);
    expect(dated.capTable.holders).toEqual([]);
  });

  it("keeps a grant in on its expiry date and takes it out the day after, back to the pool when the plan returns it", () => {
    const changed = applyLedgerChange(quillfern, [{ op: "set", path: "events.first_grants.grants[1].expires", value: "2025-06-30" }]);
    const on = ledgerAsOf(changed, "2025-06-30");
    const after = ledgerAsOf(changed, "2025-07-01");
    expect(on.warnings).toEqual([]);
    expect(on.capTable.positions.find((p) => p.holder === "employee_d" && p.security === "options_0.1")?.shares.toNumber()).toBe(200000);
    expect(after.warnings.map((w) => [w.code, w.event, w.subject])).toEqual([["grant_past_expiry", "first_grants", "opt-d1"]]);
    expect(after.capTable.positions.find((p) => p.holder === "employee_d" && p.security === "options_0.1")).toBeUndefined();
    expect(after.capTable.unissuedPool.minus(on.capTable.unissuedPool).toNumber()).toBe(200000);
  });

  it("gives each class of stock's authorized shares recorded by then, in the table's order (L16; 11l1)", () => {
    const shares = (date: string) => ledgerAsOf(quillfern, date).authorized.map((a) => [a.security, a.shares.toFixed()]);
    // The company record's 30,000,000 common from the first event; each series' own with its round.
    expect(shares("2020-12-31")).toEqual([]);
    expect(shares("2021-01-15")).toEqual([["common", "30000000"]]);
    expect(shares("2022-08-01")).toEqual([["common", "30000000"], ["seed", "4000000"]]);
    expect(shares("2025-12-31")).toEqual([["common", "30000000"], ["seed", "4000000"], ["series_a", "5000000"]]);
    // A class with none recorded isn't listed: Millrace's events, read as a ledger, record none.
    const millrace = readCaseFile("millrace", "inputs.json") as { holders: unknown; events: unknown };
    expect(ledgerAsOf({ holders: millrace.holders, events: millrace.events }, "2030-12-31").authorized).toEqual([]);
  });
});

// ---------- every round case, read as a ledger ----------

interface Inputs {
  holders: Json[];
  events: Json[];
}
const ROUND_CASES = ALL_CASES.filter((name) => !OCF_CASES.includes(name) && !OCX_CASES.includes(name) && (readCaseFile(name, "inputs.json") as Partial<Inputs>).events);
const FROM_FOUNDING = ROUND_CASES.filter((name) => !FROM_A_STARTING_TABLE.includes(name));
const inputsOf = (name: string) => readCaseFile(name, "inputs.json") as Inputs;

/** L21: a ledger's table lists only the holders holding something; its positions, classes, pool and details are buildCapTables'. */
function expectSameAsRounds(ledger: LedgerTable[], rounds: CapTableAfterEvent[]): void {
  expect(ledger.map((t) => t.event)).toEqual(rounds.map((t) => t.event));
  ledger.forEach((t, i) => {
    const r = rounds[i]!;
    const holding = new Set([...r.capTable.positions.map((p) => p.holder), ...(r.capTable.unconvertedSafes ?? []).map((f) => f.holder), ...(r.capTable.unconvertedNotes ?? []).map((n) => n.holder)]);
    const want = capTableJson({ ...r.capTable, holders: r.capTable.holders.filter((h) => holding.has(h.id)) });
    expect(capTableJson(t.capTable), `${r.event}'s table`).toEqual(want);
    expect(JSON.parse(JSON.stringify(t.details)), `${r.event}'s details`).toEqual(JSON.parse(JSON.stringify(r.details)));
    expect(t.date).toBe(r.date);
  });
}

/** The order a starting table gives (R31, O14), as start.test.ts takes it: by the event that first issued each. */
function issueOrder(built: CapTableAfterEvent[], k: number): string[] {
  const ranked = (t: CapTableAfterEvent) => [
    ...t.capTable.securities.filter((s) => s.kind === "preferred").map((s) => s.id),
    ...(t.capTable.unconvertedSafes ?? []).map((f) => f.id),
    ...(t.capTable.unconvertedNotes ?? []).map((n) => n.id),
  ];
  const firstSeen = (id: string) => built.findIndex((t) => ranked(t).includes(id));
  return ranked(built[k]!)
    .map((id, position) => ({ id, position, at: firstSeen(id) }))
    .sort((a, b) => a.at - b.at || a.position - b.position)
    .map((x) => x.id);
}

describe("every round case read as a ledger gives buildCapTables' tables exactly (L1, L21)", () => {
  it("covers 41 round cases: 39 from founding and the 2 that start from a table", () => {
    expect(FROM_FOUNDING).toHaveLength(39);
    expect(FROM_A_STARTING_TABLE).toHaveLength(2);
  });

  it.each(ROUND_CASES)("%s", (name) => {
    const { holders, events } = inputsOf(name);
    expectSameAsRounds(build({ holders, events }), buildCapTables({ holders, events }));
  });

  // start.test.ts's split: the table after each event, given as a starting table, then the events after it.
  const splits = FROM_FOUNDING.flatMap((name) => inputsOf(name).events.slice(0, -1).map((ev, k) => [name, String(ev.id), k] as const));
  it("and split as start.test.ts splits them, 148 ways", () => expect(splits).toHaveLength(148));

  it.each(splits)("%s, from the table after %s", (name, _, k) => {
    const { holders, events } = inputsOf(name);
    const built = buildCapTables({ holders, events });
    const t = built[k]!;
    const start = { id: "start", ...(t.date != null ? { date: t.date } : {}), type: "start", cap_table: capTableJson(t.capTable), issue_order: issueOrder(built, k) };
    const rest = [start, ...events.slice(k + 1)];
    expectSameAsRounds(build({ holders, events: rest }), buildCapTables({ holders, events: rest }));
  });
});

// ---------- what L23 settles, on small changes to Quillfern ----------

/** The warnings a changed Quillfern gives, but the base's two, as [code, event, subject, text]. */
function newWarnings(change: Json[]): string[][] {
  const base = new Set(buildLedger(quillfern).flatMap((t) => t.warnings).map((w) => JSON.stringify(warningJson(w))));
  return build(applyLedgerChange(quillfern, change))
    .flatMap((t) => t.warnings)
    .filter((w) => !base.has(JSON.stringify(warningJson(w))))
    .map((w) => [w.code, w.event, w.subject, w.text]);
}
function refusal(change: Json[]): { event: string; field: string | null; message: string } {
  try {
    buildLedger(applyLedgerChange(quillfern, change));
  } catch (e) {
    if (e instanceof LedgerRefusal) return { event: e.event, field: e.field, message: e.message };
    throw e;
  }
  throw new Error("not refused");
}
const NO_PLAN = [
  { op: "remove", path: "plan" },
  { op: "replace_event", event: "plan_adopted", new: { id: "option_pool", date: "2021-10-01", type: "create_pool", percent: "10" } },
  { op: "remove", path: "events.seed.plan_shares_reserved" },
  { op: "remove", path: "events.series_a.plan_shares_reserved" },
];
const SERIES_A = [
  "This round is worked out from its terms, so its shares are spillpoint's working, not the closing papers'. ",
  "If it has closed, record it as issued, from its stock purchase agreement.",
].join("");

describe("what L23 settles", () => {
  it("counts a holder's lines with no lot id in an event for its default ids", () => {
    const t = build(applyLedgerChange(quillfern, [
      { op: "set", path: "events.founders.issues[2]", value: { holder: "founder_a", shares: 1000 } },
      { op: "set", path: "events.founders.issues[3]", value: { holder: "founder_a", shares: 2000 } },
    ]))[0]!;
    expect(t.movements.map((m) => (m.kind === "lot" ? [m.lot, m.shares.toNumber()] : null))).toEqual([["cs-a1", 3000000], ["cs-b1", 2000000], ["founders:founder_a", 1000], ["founders:founder_a:2", 2000]]);
    expect(t.capTable.positions.find((p) => p.holder === "founder_a")!.shares.toNumber()).toBe(3003000);
  });

  it("gives over_pool for stock issued under the plan beyond what's left, and without a plan says the pool", () => {
    expect(newWarnings([{ op: "insert_after", event: "first_grants", new: { id: "rs", date: "2021-10-01", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ lot: "rs-1", holder: "employee_d", shares: 600000, under_plan: true }] } }])).toEqual([
      ["over_pool", "rs", "rs-1", "Employee D's 600,000 shares issued under the plan are 50,000 more than the plan had left, 550,000. A plan increase approved before an issue usually covers it. If there was one, record it."],
    ]);
    // Quillfern with an option pool in place of its plan, to its first grants: without a plan, its later cancellation is refused (L4).
    const noPlan = applyLedgerChange(quillfern, [...NO_PLAN, { op: "set", path: "events.first_grants.grants[2].shares", value: 1500000 }]);
    const words = build({ ...noPlan, events: (noPlan.events as Json[]).slice(0, 5) })
      .flatMap((t) => t.warnings)
      .filter((w) => w.code === "over_pool")
      .map((w) => [w.code, w.event, w.subject, w.text]);
    expect(words).toEqual([
      ["over_pool", "first_grants", "opt-e1", "Employee E's grant of 1,500,000 options is 600,000 more than the pool had left, 900,000. An increase to the pool approved before a grant usually covers it. If there was one, record it."],
    ]);
  });

  it("gives not_converted_in_round for a note, in a recorded round and a worked-out one", () => {
    const note = { id: "n", date: "2022-03-01", type: "notes", notes: [{ id: "note-s2", holder: "angel_s", principal: "50000", interest_rate: "0.05", interest_method: "simple", issue_date: "2022-03-01", valuation_cap: "8000000", cap_type: "pre_money", conversion_base: "with_pool", discount: "0.2", repayment_multiple: "1" }] };
    const words = "Angel S's note note-s2 is still outstanding after this round. A priced round usually converts convertible notes. If it converted here, record its shares.";
    expect(newWarnings([{ op: "insert_after", event: "safe_s", new: note }]).filter((w) => w[0] === "not_converted_in_round")).toEqual([
      ["not_converted_in_round", "seed", "note-s2", words],
      ["not_converted_in_round", "series_a", "note-s2", words],
    ]);
  });

  it("gives over_authorized for a series in its own words, and names only what common's count includes", () => {
    expect(newWarnings([{ op: "set", path: "events.series_a.series.authorized_shares", value: 3400000 }])).toEqual([
      ["over_authorized", "series_a", "series_a", "Series A Preferred's 3,500,000 shares are more than its 3,400,000 authorized. A charter usually authorizes enough of each series for every share issued in it. If it authorizes more, record that number."],
    ]);
    expect(newWarnings([{ op: "set", path: "company.authorized[0].shares", value: 10000000 }]).filter((w) => w[2] === "common").slice(0, 2)).toEqual([
      ["over_authorized", "split", "common", "Common Stock's 10,800,000 shares are more than its 10,000,000 authorized. A charter usually authorizes enough common for every share that could become common. If it authorizes more, record that number."],
    ]);
  });

  it("gives one mfn_later_terms for each better later SAFE, listing every term, and no safe_without_cap_or_discount for an MFN SAFE", () => {
    expect(newWarnings([
      { op: "set", path: "events.safe_s.safes[0].mfn", value: true },
      { op: "set", path: "events.safe_s.safes[0].discount", value: "0" },
      { op: "insert_after", event: "safe_s", new: { id: "safe_u", date: "2022-05-01", type: "safes", safes: [{ id: "safe-u1", holder: "fund_u", purchase_amount: "100000", post_money_cap: "8000000", discount: "0.1" }] } },
      { op: "set", path: "events.seed.conversions[0].shares", value: 208333 },
      { op: "set", path: "events.seed.conversions[1]", value: { safe: "safe-u1", lot: "ps-u0", shares: 90000, series: "seed" } },
    ]).filter((w) => w[0] === "mfn_later_terms")).toEqual([
      ["mfn_later_terms", "safe_u", "safe-s1", "Angel S's SAFE is marked MFN, and Fund U's later SAFE has a post-money cap, $8,000,000, where it has none and a higher discount, 10% against its 0%. Under an MFN clause, the holder usually may take a later SAFE's better terms. If Angel S did, record the amendment."],
    ]);
  });

  // L16 (Jordan, 11h review): only a ledger with a company record has a certificate of incorporation entered to give them.
  it("gives no_authorized only when the ledger has a company record: once for common and once for each series", () => {
    const unauthorized = applyLedgerChange(quillfern, [
      { op: "remove", path: "company.authorized" },
      { op: "remove", path: "events.seed.series.authorized_shares" },
      { op: "remove", path: "events.series_a.series.authorized_shares" },
    ]);
    const codes = (ledger: Json) => build(ledger).flatMap((t) => t.warnings).filter((w) => w.code === "no_authorized").map((w) => [w.event, w.subject]);
    expect(codes(unauthorized)).toEqual([["founders", "common"], ["seed", "seed"], ["series_a", "series_a"]]);
    const { company: _, ...noCompany } = unauthorized;
    expect(codes(noCompany)).toEqual([]);
  });

  it("gives no no_authorized on any company built from rounds, read as a ledger, which has no company record", () => {
    for (const name of ROUND_CASES) {
      const { holders, events } = inputsOf(name);
      expect(build({ holders, events }).flatMap((t) => t.warnings).filter((w) => w.code === "no_authorized"), name).toEqual([]);
    }
  });

  // L11, R24, L23: an MFN holder taking a later SAFE's other kind of cap gives the old one as null in the same amendment.
  it("refuses an amendment that leaves a SAFE with both caps, on its field, saying what to enter, each way round", () => {
    const capped = (cap: Json) => [
      { op: "set", path: "events.safe_s.safes[0]", value: { id: "safe-s1", holder: "angel_s", purchase_amount: "250000", discount: "0.2", ...cap } },
    ];
    const amend = (fields: Json) => ({ op: "insert_after", event: "safe_s", new: { id: "mfn_amendment", date: "2022-06-01", type: "amend_safe", safe: "safe-s1", ...fields } });
    expect(refusal([...capped({ pre_money_cap: "4000000" }), amend({ post_money_cap: "8000000" })])).toEqual({
      event: "mfn_amendment", field: "post_money_cap",
      message: "safe-s1 has a pre-money cap of $4,000,000, and a SAFE has one cap or the other (R24). To replace it, give pre_money_cap: null in the same amendment (L11).",
    });
    expect(refusal([...capped({ post_money_cap: "10000000" }), amend({ pre_money_cap: "4000000" })])).toEqual({
      event: "mfn_amendment", field: "pre_money_cap",
      message: "safe-s1 has a post-money cap of $10,000,000, and a SAFE has one cap or the other (R24). To replace it, give post_money_cap: null in the same amendment (L11).",
    });
    expect(refusal([...capped({ post_money_cap: "10000000" }), amend({ post_money_cap: "8000000", pre_money_cap: "4000000" })])).toEqual({
      event: "mfn_amendment", field: null,
      message: "the amendment gives safe-s1 a post-money cap and a pre-money cap, and a SAFE has one cap or the other (R24). Give the one it takes, and the other as null (L11).",
    });
    // Giving the old cap as null in the same amendment replaces it.
    const ledger = applyLedgerChange(quillfern, [...capped({ pre_money_cap: "4000000" }), amend({ post_money_cap: "8000000", pre_money_cap: null })]);
    const after = build({ ...ledger, events: (ledger.events as Json[]).slice(0, 7) }).at(-1)!;
    expect(after.capTable.unconvertedSafes!.map((f) => [f.postMoneyCap?.toNumber() ?? null, f.preMoneyCap?.toNumber() ?? null])).toEqual([[8000000, null]]);
  });

  it("gives no mfn_later_terms for a SAFE in the same safes event as the MFN SAFE: only a SAFE in a later event is later", () => {
    const sameEvent = newWarnings([
      { op: "set", path: "events.safe_s.safes[0].mfn", value: true },
      { op: "set", path: "events.safe_s.safes[1]", value: { id: "safe-u1", holder: "fund_u", purchase_amount: "100000", post_money_cap: null, discount: "0.25" } },
      { op: "set", path: "events.seed.conversions[1]", value: { safe: "safe-u1", lot: "ps-u0", shares: 111111, series: "seed" } },
    ]);
    expect(sameEvent.filter((w) => w[0] === "mfn_later_terms")).toEqual([]);
  });

  it("moves nothing on a repricing to the strike the lot already has", () => {
    const t = build(applyLedgerChange(quillfern, [{ op: "set", path: "events.reprice_d2.strike", value: "0.4" }])).find((x) => x.event === "reprice_d2")!;
    expect(t.movements).toEqual([]);
    expect(t.capTable.positions.find((p) => p.holder === "employee_d" && p.security === "options_0.4")!.shares.toNumber()).toBe(300000);
  });

  it("moves a transferred SAFE as two lines, and a worked-out round's lots and pool as L23 says", () => {
    const t = build(applyLedgerChange(quillfern, [{ op: "insert_after", event: "safe_s", new: { id: "safe_to_u", date: "2022-03-01", type: "transfer", safe: "safe-s1", to: "fund_u" } }]));
    expect(t.find((x) => x.event === "safe_to_u")!.movements.map((m) => (m.kind === "safe" ? [m.holder, m.amount.toNumber(), m.after.toNumber()] : null))).toEqual([["angel_s", -250000, 0], ["fund_u", 250000, 250000]]);
    expect(t.find((x) => x.event === "seed")!.movements.find((m) => m.kind === "lot" && m.lot === "ps-s1")).toMatchObject({ holder: "fund_u", security: "seed" });

    // A worked-out Series A that tops the pool up to 20%: the pool is what the round sets, and its lots are named by event.
    const worked = build(applyLedgerChange(quillfern, [{
      op: "replace_event", event: "series_a",
      new: { id: "series_a", date: "2024-05-01", type: "priced_round", series: { id: "series_a", name: "Series A Preferred", kind: "preferred", preference_multiple: "1", participation: "non_participating", cap_multiple: null, anti_dilution: "none" }, price_per_share: "1", investments: [{ holder: "fund_u", amount: "3000000" }], pool_target_unissued_percent_post: "20", seniority: [["series_a"], ["seed"]] },
    }]));
    const round = worked.find((x) => x.event === "series_a")!;
    if (round.details.kind !== "priced_round") throw new Error("not a priced round");
    expect(round.capTable.unissuedPool.eq(round.details.poolTopUp.plus(1350000))).toBe(true);
    expect(round.movements.map((m) => (m.kind === "lot" ? m.lot : null))).toEqual(["series_a:fund_u"]);
    expect(round.warnings.map((w) => [w.code, w.text])).toContainEqual(["worked_out_round", SERIES_A]);
  });

  it("reads a series of its own by its id on a second conversion, once another in the round gives it in full", () => {
    const own = { id: "seed_safes", name: "Seed Preferred (from SAFEs)", original_issue_price: "0.96" };
    const t = build(applyLedgerChange(quillfern, [
      { op: "insert_after", event: "safe_s", new: { id: "safe_u", date: "2022-05-01", type: "safes", safes: [{ id: "safe-u1", holder: "fund_u", purchase_amount: "100000", post_money_cap: null, discount: "0.2" }] } },
      { op: "set", path: "events.seed.conversions[0].series", value: "seed_safes" },
      { op: "set", path: "events.seed.conversions[1]", value: { safe: "safe-u1", lot: "ps-u0", shares: 104166, series: own } },
      { op: "set", path: "events.seed.seniority", value: [["seed", "seed_safes"]] },
      { op: "set", path: "events.series_a.seniority", value: [["series_a"], ["seed", "seed_safes"]] },
    ])).find((x) => x.event === "seed")!;
    expect(t.capTable.positions.filter((p) => p.security === "seed_safes").map((p) => [p.holder, p.shares.toNumber()])).toEqual([["angel_s", 260416], ["fund_u", 104166]]);
    expect(refusal([{ op: "set", path: "events.seed.conversions[0].series", value: "seed_safes" }])).toMatchObject({ field: "conversions[0].series" });
  });

  it("leaves an expired grant's shares out of the pool when there's no plan", () => {
    const changed = applyLedgerChange(quillfern, [...NO_PLAN, { op: "set", path: "events.first_grants.grants[1].expires", value: "2021-12-31" }]);
    const ledger = { ...changed, events: (changed.events as Json[]).slice(0, 6) };
    const before = ledgerAsOf(ledger, "2021-12-31");
    const after = asOf(ledger, "2022-03-01");
    expect(after.warnings.map((w) => w.subject)).toEqual(["opt-d1"]);
    expect(after.capTable.unissuedPool.eq(before.capTable.unissuedPool)).toBe(true);
  });

  it("refuses, in its own words, what no case gives words to", () => {
    expect(refusal([{ op: "set", path: "events.exercise_e1.lot", value: "cs-a1" }])).toEqual({ event: "exercise_e1", field: "lot", message: "cs-a1 is stock: only a grant of options or a warrant is exercised (L5)" });
    expect(refusal([{ op: "set", path: "events.cancel_e1.lot", value: "cs-a1" }])).toEqual({ event: "cancel_e1", field: "lot", message: "cs-a1 is stock: a cancellation reduces a grant of options or a warrant (L6)" });
    expect(refusal([{ op: "set", path: "events.reprice_d2.lot", value: "cs-a1" }])).toEqual({ event: "reprice_d2", field: "lot", message: "cs-a1 is stock: a repricing moves a grant of options (L7)" });
    expect(refusal([{ op: "set", path: "events.repurchase_c1.lot", value: "opt-c1" }])).toEqual({ event: "repurchase_c1", field: "lot", message: "opt-c1 is a grant of options: a repurchase reduces stock (L8)" });
    expect(refusal([{ op: "insert_after", event: "safe_s", new: { id: "safe_again", date: "2022-02-01", type: "safes", safes: [{ id: "safe-s1", holder: "fund_u", purchase_amount: "1000", post_money_cap: null, discount: "0.2" }] } }])).toEqual({
      event: "safe_again", field: "safes[0].id", message: "safe-s1 is already a SAFE in this ledger, from safe_s: SAFE ids are unique (L3)",
    });
    expect(refusal([{ op: "set", path: "events.seed.conversions[0].series", value: "series_a" }])).toEqual({
      event: "seed", field: "conversions[0].series", message: "series_a isn't this round's series: a conversion goes into seed or a series of its own (L13)",
    });
    expect(refusal([
      { op: "insert_after", event: "safe_s", new: { id: "repay", date: "2022-03-01", type: "end_convertible", safe: "safe-s1", reason: "repaid" } },
    ])).toEqual({ event: "seed", field: "conversions[0].safe", message: "safe-s1 is no longer outstanding: it was repaid in repay (L1)" });
    expect(refusal([
      { op: "remove", path: "events.plan_adopted" },
      { op: "insert_after", event: "split", new: { id: "option_pool", date: "2021-10-01", type: "create_pool", percent: "10" } },
      { op: "insert_after", event: "option_pool", new: { id: "plan_adopted", date: "2021-10-01", type: "plan_increase", shares_reserved: 1000000 } },
    ])).toEqual({ event: "plan_adopted", field: null, message: "the pool is set by option_pool's create_pool: with plan_increase as well, which sets the pool would be a guess (L4)" });
  });
});

// ---------- the issue order (O14; 11j1) ----------

describe("the issue order each table gives, as O14 has it (11j1)", () => {
  // A SAFE before the Seed, transferred; and a SAFE dated the Seed's day, listed before it.
  const ledger = {
    company: { legal_name: "Order Co, Inc.", incorporated: "2022-01-01", authorized: [{ class: "common", shares: 50000000 }] },
    holders: [{ id: "f", name: "Founder" }, { id: "s", name: "Angel S" }, { id: "v", name: "Angel V" }, { id: "t", name: "Seed Fund T" }, { id: "w", name: "Angel W" }],
    events: [
      { id: "founding", date: "2022-01-02", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ lot: "cs-1", holder: "f", shares: 10000000 }] },
      { id: "safe_s", date: "2022-01-10", type: "safes", safes: [{ id: "safe-s", holder: "s", purchase_amount: "100000", post_money_cap: "8000000", discount: "0" }] },
      { id: "safe_to_v", date: "2022-02-01", type: "transfer", safe: "safe-s", to: "v" },
      { id: "safe_w", date: "2022-06-01", type: "safes", safes: [{ id: "safe-w", holder: "w", purchase_amount: "50000", post_money_cap: "10000000", discount: "0" }] },
      {
        id: "seed", date: "2022-06-01", type: "recorded_round",
        series: { id: "seed", name: "Seed Preferred", kind: "preferred", preference_multiple: "1", participation: "non_participating", cap_multiple: null, anti_dilution: "none", authorized_shares: 5000000 },
        price_per_share: "1", purchases: [{ lot: "ps-1", holder: "t", amount: "1000000", shares: 1000000 }], conversions: [], seniority: [["seed"]],
      },
    ],
  };
  const tables = buildLedger(ledger);

  it("keeps a transferred SAFE's place, and counts a SAFE dated the series' day as issued after it", () => {
    expect(tables.map((t) => [t.event, t.issueOrder])).toEqual([
      ["founding", []],
      ["safe_s", ["safe-s"]],
      ["safe_to_v", ["safe-s"]],
      ["safe_w", ["safe-s", "safe-w"]],
      ["seed", ["safe-s", "seed", "safe-w"]],
    ]);
    expect(ledgerAsOf(ledger, "2022-12-31").issueOrder).toEqual(["safe-s", "seed", "safe-w"]);
    expect(ledgerAsOf(ledger, "2022-03-01").issueOrder).toEqual(["safe-s"]);
  });

  it("gives a starting table's own order back, as it was given (R31)", () => {
    for (const name of FROM_A_STARTING_TABLE) {
      const { holders, events } = inputsOf(name);
      const start = events[0]! as { issue_order?: string[] };
      expect(build({ holders, events })[0]!.issueOrder, name).toEqual(start.issue_order);
    }
  });

  // Modeling on the record (11j1): a start from any ledger table, with its issue order, rebuilds what follows exactly.
  it("on every round case, starting buildCapTables from any table and its issue order rebuilds the rest exactly", () => {
    let starts = 0;
    for (const name of ROUND_CASES) {
      const { holders, events } = inputsOf(name);
      const ledgerTables = buildLedger({ holders, events });
      const rounds = buildCapTables({ holders, events });
      ledgerTables.slice(0, -1).forEach((t, k) => {
        if (k === 0 && events[0]!.type === "start") return;
        const start = { id: "start", ...(t.date != null ? { date: t.date } : {}), type: "start", cap_table: capTableJson(t.capTable), issue_order: t.issueOrder };
        const rest = buildCapTables({ holders, events: [start, ...events.slice(k + 1)] });
        expect(rest.slice(1).map((x) => JSON.parse(JSON.stringify({ ...x, capTable: capTableJson(x.capTable) }))), `${name} after ${t.event}`).toEqual(
          rounds.slice(k + 1).map((x) => JSON.parse(JSON.stringify({ ...x, capTable: capTableJson(x.capTable) }))),
        );
        starts++;
      });
    }
    // start.test.ts's 148, 16j's among them, which builds differently without the order: cases 26 and 27 have no table between their start and their last.
    expect(starts).toBe(148);
  });
});

// ---------- the words ----------

describe("every warning's words (L15)", () => {
  it("never say must, invalid, illegal or you should", () => {
    const expectedWords = LEDGER_CASES.flatMap((name) => {
      const found: string[] = [];
      const walk = (v: unknown, key?: string): void => {
        if (Array.isArray(v)) v.forEach((x) => walk(x, key));
        else if (v && typeof v === "object") {
          const o = v as Json;
          if (key === "warnings" && typeof o.text === "string") found.push(o.text);
          for (const [k, x] of Object.entries(o)) walk(x, k);
        }
      };
      walk(readLedgerCase(name, "expected.json"));
      return found;
    });
    const all = [...seen.map((w) => w.text), ...expectedWords];
    expect(seen.length).toBeGreaterThan(50);
    for (const text of all) expect(text, text).not.toMatch(/\bmust\b|\binvalid\b|\billegal\b|\byou should\b/i);
  });
});
