// writeOcf's packages read back with their history (12c2; ASSUMPTIONS O16, O18, O25, O28; notes/plan-ocf-history.md,
// sections 3 and 7). writeOcf writes a Financing for each round and a recorded round's purchase amounts as their cost
// basis, and a repriced grant at its new strike in every security of it. O28's third check: every ledger case and
// fixture, and every round case read as a ledger, written at each event's date with its blanks filled, read by
// readOcfLedger and built, gives the original's table as of every date up to the export's, but for what writeOcf's
// notes and section 7 list. Each package that isn't read is one of check 3's allowed refusals, by what it holds.

import { describe, expect, it } from "vitest";

import { createHash } from "node:crypto";

import { HistoryRefusal, ImportRefusal, InputError, buildLedger, ledgerAsOf, readOcf, readOcfLedger, writeOcf } from "../src/index.ts";
import type { OcfFile, OcfLedgerImport } from "../src/index.ts";
import { type CheckThree, type Refused, checkThree, differencesFrom } from "./support/history-round-trip.ts";
import { fillLedger, fixturePackage, historyFixtureNames, readHistoryCase } from "./support/history.ts";
import { applyLedgerChange } from "./support/ledger.ts";
import { packageFiles, withFixture } from "./support/ocf.ts";
import { eventDates, everyPurchase, filledExport, millraceRecorded, quillfern, roundTripLedgers } from "./support/ocf-write.ts";

type Json = Record<string, any>;

const transactionsOf = (files: { name: string; content: unknown }[]): Json[] => (files.find((f) => f.name === "Transactions.ocf.json")!.content as Json).items;
const financingsOf = (files: { name: string; content: unknown }[]): Json[] => (files.find((f) => f.name === "Financings.ocf.json")!.content as Json).items;

// ---------- a Financing for each round, and cost basis (O16, O25; answer 3) ----------

describe("writeOcf's Financing for each round, and a recorded purchase's cost basis (12c2)", () => {
  it("writes Quillfern's two rounds' Financings, each its series' name and date, naming each issuance the round made", () => {
    const out = writeOcf(quillfern, "2025-12-31");
    const txs = transactionsOf(out.files);
    const named = (f: Json) => f.issuance_ids.map((id: string) => txs.find((t) => t.id === id)!.security_id);
    expect(financingsOf(out.files).map((f) => ({ id: f.id, name: f.name, date: f.date, securities: named(f) }))).toEqual([
      { id: "financing:seed", name: "Seed Preferred", date: "2022-08-01", securities: ["ps-t1", "ps-s1"] },
      { id: "financing:series_a", name: "Series A Preferred", date: "2024-05-01", securities: ["pa-u1", "pa-t1"] },
    ]);
    expect((out.files[0]!.content as Json).financings_files).toEqual([{ filepath: "Financings.ocf.json", md5: expect.any(String) }]);
  });

  it("writes each recorded purchase's amount as its cost basis, from the papers, where the shares × the price differ", () => {
    const txs = transactionsOf(writeOcf(millraceRecorded, "2025-12-31").files);
    const recorded = (millraceRecorded.events as Json[]).filter((e) => e.type === "recorded_round").flatMap((e) => e.purchases as Json[]);
    expect(recorded.length).toBeGreaterThan(0);
    for (const p of recorded) expect(txs.find((t) => t.security_id === p.lot)?.cost_basis, p.lot).toEqual({ amount: String(p.amount), currency: "USD" });
  });

  it("writes no Financing before a round's date, and none for a ledger with no round", () => {
    expect(financingsOf(writeOcf(quillfern, "2022-07-31").files)).toEqual([]);
  });

  it("is set aside by readOcf (O10), its table unchanged, and read by readOcfLedger, each round its Financing's", () => {
    const out = filledExport(quillfern, "2025-12-31");
    expect(readOcf(out.files).report.not_needed).toEqual({ FINANCING: 2 });
    const r = readOcfLedger(out.files);
    expect(r.report.read.FINANCING).toBe(2);
    const rounds = (r.ledger.events as Json[]).filter((e) => e.type === "recorded_round");
    expect(rounds.map((e) => e.id)).toEqual(["financing:seed", "financing:series_a"]);
    // The papers' amounts come back, so the round's check can question them: no purchase_amounts_worked_out.
    expect(rounds.flatMap((e) => e.purchases.map((p: Json) => p.amount))).toEqual(["3000000", "3000000", "500000"]);
    expect(r.report.notes.map((n) => n.code)).not.toContain("purchase_amounts_worked_out");
  });

  it("places a series of its own in its round by the Financing: Millrace's Seed, its SAFEs' own series, on its date", () => {
    const r = readOcfLedger(filledExport(millraceRecorded, "2022-06-30").files);
    const seed = (r.ledger.events as Json[]).find((e) => e.type === "recorded_round")!;
    expect(seed.conversions.map((c: Json) => (typeof c.series === "string" ? c.series : c.series.id))).toEqual(["seed_safes", "seed_safes"]);
  });
});

// ---------- amounts worked out, not paid (O16; 12d2) ----------

/** A history whose package gives no cost basis: its rounds' amounts are worked out from their shares and price (O25). */
const historyOf = (caseName: string, fill: Json[] = []): Json => fillLedger(readOcfLedger(packageFiles(caseName)).ledger as Json, fill);
const millraceHistory = historyOf("ocf-11-millrace", [{ security: "series_b", field: "participation", value: "non_participating" }]);
const quillfernHistory = historyOf("ocf-12-ledger");
const basisOf = (files: { name: string; content: unknown }[]) => Object.fromEntries(transactionsOf(files).filter((t) => t.cost_basis).map((t) => [t.security_id, t.cost_basis.amount]));

describe("writeOcf's workedOutAmounts: a purchase whose amount was worked out has no cost basis (O16, 12d2)", () => {
  it.each([
    ["Millrace", millraceHistory],
    ["Quillfern", quillfernHistory],
  ])("%s's history: with every purchase named, no cost basis is written, and nothing else changes but the checksum", (_, ledger) => {
    const all = everyPurchase(ledger)!;
    const lots = Object.values(all).flat();
    const [plain, marked] = [writeOcf(ledger, "2025-12-31"), writeOcf(ledger, "2025-12-31", { workedOutAmounts: all })];
    expect(Object.keys(basisOf(plain.files)).sort()).toEqual([...lots].sort());
    expect(basisOf(marked.files)).toEqual({});
    const less = structuredClone(plain.files.map((f) => ({ name: f.name, content: f.content as Json })));
    for (const t of transactionsOf(less)) delete t.cost_basis;
    const checksums = (c: Json) => ({ ...c, transactions_files: null });
    for (const [i, f] of marked.files.entries()) expect(i === 0 ? checksums(f.content) : f.content, f.name).toEqual(i === 0 ? checksums(less[i]!.content) : less[i]!.content);
    const text = marked.files.find((f) => f.name === "Transactions.ocf.json")!.text;
    expect((marked.files[0]!.content as Json).transactions_files[0].md5).toBe(createHash("md5").update(text).digest("hex"));
    expect(marked.toFill).toEqual(plain.toFill);
    // No note of its own, and none on a number that isn't written.
    expect(marked.notes).toEqual(plain.notes.filter((n) => n.field !== "cost_basis"));
  });

  it("leaves out only the purchases named: Harbor Lane's beside Ridgeline's 9,000,000", () => {
    const retyped = applyLedgerChange(millraceHistory, [{ op: "set", path: "events.series_a.purchases[0].amount", value: "9000000" }]);
    const { series_a: _, ...others } = everyPurchase(retyped)!;
    expect(basisOf(writeOcf(retyped, "2025-03-31", { workedOutAmounts: { ...others, series_a: ["sec-17"] } }).files)).toEqual({ "sec-16": "9000000" });
  });

  it("takes a later closing's purchase by its own event, and one after the export's date", () => {
    const later = readOcfLedger(fixturePackage("history-03-read", "later-closing.json", "ocf-12-ledger")).ledger as Json;
    const closing = (later.events as Json[]).find((e) => e.type === "later_closing")!;
    const mark = { [closing.id]: closing.purchases.map((p: Json) => p.lot as string) };
    const [plain, marked] = [writeOcf(later, "2025-12-31"), writeOcf(later, "2025-12-31", { workedOutAmounts: mark })].map((o) => Object.keys(basisOf(o.files)));
    expect(plain!.filter((lot) => !marked!.includes(lot))).toEqual(mark[closing.id]);
    expect(() => writeOcf(later, "2022-01-01", { workedOutAmounts: mark })).not.toThrow();
  });

  it("names a purchase with no lot of its own as the ledger does, <event>:<holder>, then :2 (L3)", () => {
    const ledger = structuredClone(millraceRecorded) as Json;
    const round = (ledger.events as Json[]).find((e) => e.id === "series_a")!;
    const half = { holder: round.purchases[0].holder, amount: "1000000", shares: 1000 };
    round.purchases = [half, { ...half }];
    const lots = [`series_a:${half.holder}`, `series_a:${half.holder}:2`];
    expect(Object.keys(basisOf(writeOcf(ledger, round.date).files)).filter((l) => l.startsWith("series_a:"))).toEqual(lots);
    expect(Object.keys(basisOf(writeOcf(ledger, round.date, { workedOutAmounts: { series_a: [lots[1]!] } }).files)).filter((l) => l.startsWith("series_a:"))).toEqual([lots[0]]);
  });

  it.each([
    ["an event the ledger hasn't", { series_z: ["sec-16"] }, "options.workedOutAmounts.series_z", /no event series_z/],
    ["an event that isn't a round as recorded or a later closing", { "tx-04": ["safe_priya"] }, "options.workedOutAmounts.tx-04", /isn't a recorded round or a later closing/],
    ["a lot another round's purchase has", { series_a: ["sec-16", "sec-22"] }, "options.workedOutAmounts.series_a[1]", /sec-22 isn't the lot of a purchase in event series_a/],
    ["a conversion's lot", { seed: ["sec-11"] }, "options.workedOutAmounts.seed[0]", /sec-11 isn't the lot of a purchase/],
    ["lots that aren't a list", { series_a: "sec-16" }, "options.workedOutAmounts.series_a", /list of its purchases' lots/],
    ["a list in place of events", ["sec-16"], "options.workedOutAmounts", /each event's purchases/],
  ])("refuses %s as an InputError", (_, workedOutAmounts, path, words) => {
    try {
      writeOcf(millraceHistory, "2025-12-31", { workedOutAmounts: workedOutAmounts as never });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(InputError);
      expect((e as InputError).path).toBe(path);
      expect((e as InputError).message).toMatch(words);
    }
  });

  it("read again, the same purchases' amounts are worked out again, the same, and each round says so", () => {
    for (const ledger of [millraceHistory, quillfernHistory]) {
      const all = everyPurchase(ledger)!;
      const back = readOcfLedger(filledExport(ledger, "2025-12-31", { workedOutAmounts: all }).files);
      const amounts = (l: Json) => (l.events as Json[]).filter((e) => e.type === "recorded_round").map((e) => e.purchases.map((p: Json) => [p.lot, p.amount]));
      expect(amounts(back.ledger as Json)).toEqual(amounts(ledger));
      expect(back.report.notes.filter((n) => n.code === "purchase_amounts_worked_out").map((n) => n.subject)).toEqual(Object.keys(all).map((id) => `financing:${id}`));
    }
  });

  it.each([
    ["Millrace's history", millraceHistory],
    ["Quillfern's history", quillfernHistory],
  ])("check 3 on %s, every purchase named: its package gives its table as of every date up to the export's", (_, ledger) => {
    for (const date of eventDates(ledger)) {
      const named = everyPurchase(ledger)!;
      const c = checkThree(ledger, date, { workedOutAmounts: named });
      expect({ date, outcome: c.outcome, differences: c.differences }).toEqual({ date, outcome: "read", differences: [] });
    }
  });

  it("without it, every ledger case's and round case's package is byte for byte what it was before the option (main at 42fabfc)", () => {
    const hash = createHash("sha256");
    for (const { ledger, dates } of roundTripLedgers()) {
      for (const date of dates) {
        const out = writeOcf(ledger, date);
        for (const f of out.files) hash.update(`${f.name}\n${f.text}`);
        hash.update(JSON.stringify([out.notes, out.toFill]));
      }
    }
    // Worked out by main's own writeOcf on the same 534 packages. A step that means to change what's written changes it here.
    expect(hash.digest("hex")).toBe("e6e17d5469a2945343304de4fc161d78fc906b70e2da6e84279aa8510756407c");
  });
});

// ---------- a company formed outside the US (O17, O22; 12d3) ----------

describe("a state read with its country changes no locked case, each a Delaware company or one with no state", () => {
  it("every history case's and fixture's reading, and its packages at every date, are byte for byte main's at 8e7af4f", () => {
    const packages: OcfFile[][] = [
      ...historyFixtureNames("history-02-millrace").map((f) => fixturePackage("history-02-millrace", f, "ocf-11-millrace")),
      ...historyFixtureNames("history-03-read").map((f) => fixturePackage("history-03-read", f, "ocf-12-ledger")),
      ...Object.entries(readHistoryCase("history-05-every-ocf-case", "expected.json").packages as Record<string, Json>)
        .filter(([key]) => !key.startsWith("history-"))
        .map(([key]) => key.split("/") as [string, string | undefined])
        .map(([name, fixture]) => (fixture ? withFixture(name, fixture) : packageFiles(name))),
    ];
    const hash = createHash("sha256");
    let [read, written] = [0, 0];
    for (const files of packages) {
      let r: OcfLedgerImport;
      try {
        r = readOcfLedger(files);
      } catch (e) {
        if (!(e instanceof HistoryRefusal) && !(e instanceof ImportRefusal)) throw e;
        continue;
      }
      read++;
      hash.update(JSON.stringify(r));
      const ledger = fillLedger(r.ledger as Json, r.to_fill.map((b) => ({ ...b, value: b.field === "participation" ? "non_participating" : true })));
      for (const date of new Set([...eventDates(ledger), r.as_of])) {
        const out = writeOcf(ledger, date);
        written++;
        for (const f of out.files) hash.update(`${f.name}\n${f.text}`);
        hash.update(JSON.stringify([out.notes, out.toFill]));
      }
    }
    // Worked out by main's own code on the same packages: history-01, history-02 and its fixture, history-03's 29, and
    // history-05's that read. The ledger cases' are the checksum above. A step that means to change them changes it here.
    expect([read, written]).toEqual([39, 619]);
    expect(hash.digest("hex")).toBe("f11373fa1f2b2b02c186dfe45f4fd5224ea52be0c72b783de7a8732f3eca7903");
  }, 60_000);
});

// ---------- a Financing's id, export after export (O16; 12c2 review) ----------

const financingIds = (ledger: Json, date: string): string[] => financingsOf(filledExport(ledger, date).files).map((f) => f.id);

/** A ledger exported and read back three times, as of its last event: each export's Financings, and each history's recorded rounds, by id. */
function threeCycles(ledger: Json): { exports: string[][]; rounds: string[][] } {
  const date = eventDates(ledger).at(-1)!;
  const exports: string[][] = [];
  const rounds: string[][] = [];
  for (let k = 0, at = ledger; k < 3; k++) {
    exports.push(financingIds(at, date));
    at = checkThree(at, date).history!;
    rounds.push((at.events as Json[]).filter((e) => e.type === "recorded_round").map((e) => e.id));
  }
  return { exports, rounds };
}

describe("a round's Financing has the round's own id where no other object does, so a history keeps its rounds' ids", () => {
  const ledgerNamed = (name: string) => roundTripLedgers().find((l) => l.name === name)!.ledger as Json;

  // Each of these names its rounds as their series, so a class has the id already, in the first export and after.
  it.each([
    ["Quillfern", "ledger-01-quillfern", ["financing:seed", "financing:series_a"]],
    ["Millrace recorded", "ledger-04-millrace-recorded", ["financing:seed", "financing:series_a", "financing:series_b"]],
    ["Millrace's rounds, worked out", "millrace", ["financing:seed", "financing:series_a", "financing:series_b"]],
    ["the later-closing fixture", "ledger-05-checks/later-closing.json", ["financing:series_a"]],
  ])("%s: three exports and readings give the same Financings and rounds from the second export on", (_, name, ids) => {
    const { exports, rounds } = threeCycles(ledgerNamed(name));
    expect(exports).toEqual([ids, ids, ids]);
    expect(rounds).toEqual([ids, ids, ids]);
  });

  it("a round named apart from its series: its Financing has its id from the first export, and so does the round read back", () => {
    const ledger = applyLedgerChange(quillfern, [
      { op: "set", path: "events.seed.id", value: "seed_closing" },
      { op: "set", path: "events.series_a.id", value: "series_a_closing" },
    ]);
    const ids = ["seed_closing", "series_a_closing"];
    expect(threeCycles(ledger)).toEqual({ exports: [ids, ids, ids], rounds: [ids, ids, ids] });
  });

  it("a round read from another tool's Financing keeps that Financing's id when it's exported", () => {
    const files = fixturePackage("history-03-read", "financing-dated-otherwise.json", "ocf-12-ledger");
    expect(financingsOf(files).map((f) => f.id)).toEqual(["fin-seed"]);
    expect(financingIds(readOcfLedger(files).ledger as Json, "2022-08-01")).toEqual(["fin-seed"]);
  });

  it("gives way to a holder, a class, the plan, the issuer or a transaction with the round's id, so every id in the package is unique", () => {
    for (const taken of ["founder_a", "common", "plan", "issuer", "tx:founders:1"]) {
      const out = writeOcf(applyLedgerChange(quillfern, [{ op: "set", path: "events.seed.id", value: taken }]), "2022-08-01");
      expect(financingsOf(out.files).map((f) => f.id), taken).toEqual([`financing:${taken}`]);
      const ids = out.files.flatMap((f) => [...((f.content as Json).issuer ? [(f.content as Json).issuer.id] : []), ...((f.content as Json).items ?? []).map((o: Json) => o.id)]);
      expect(new Set(ids).size, taken).toBe(ids.length);
    }
  });
});

// ---------- O28's third check ----------

const LEDGERS = roundTripLedgers();
const results = new Map<string, CheckThree[]>();
const check = (name: string, ledger: Json, dates: string[]) => {
  if (!results.has(name)) results.set(name, dates.map((d) => checkThree(ledger, d)));
  return results.get(name)!;
};

describe("check 3: writeOcf's package of each ledger, read with its history, gives its table as of every date up to the export's", () => {
  it("runs on 77 ledgers, 534 packages: 33 ledger cases and fixtures, 41 round cases, and the export's own three", () => {
    expect(LEDGERS).toHaveLength(77);
    expect(LEDGERS.reduce((n, l) => n + l.dates.length, 0)).toBe(534);
  });

  it.each(LEDGERS.map((l) => [l.name, l] as const))("%s, written at each event's date", (name, { ledger, dates }) => {
    for (const [k, c] of check(name, ledger, dates).entries()) expect(c.differences, `written as of ${dates[k]}`).toEqual([]);
  });

  it("reads 517 back, comparing 3,264 tables, and refuses 17, each as section 7 and writeOcf's notes say", () => {
    const all = LEDGERS.flatMap((l) => check(l.name, l.ledger, l.dates));
    const outcomes: Record<string, number> = {};
    for (const c of all) outcomes[c.outcome] = (outcomes[c.outcome] ?? 0) + 1;
    expect(outcomes).toEqual({ read: 517, pay_to_play: 10, start_rsus: 4, start_conversion_price: 2, plan_overdrawn: 1 });
    expect(all.reduce((n, c) => n + c.dates, 0)).toBe(3264);
  });

  it("finds a difference where there is one: the history one share short", () => {
    const date = "2025-12-31";
    const back = structuredClone(readOcfLedger(filledExport(quillfern, date).files).ledger) as Json;
    const founders = (back.events as Json[]).find((e) => e.type === "issue")!;
    founders.issues[0].shares -= 1;
    expect(differencesFrom(quillfern, back, eventDates(quillfern), []).length).toBeGreaterThan(0);
  });
});

// ---------- the three ledgers Jordan's fuzz found refused (12c2, item 4) ----------

const holders = [
  { id: "a", name: "Founder A", kind: "person" },
  { id: "e", name: "Employee E", kind: "person" },
  { id: "s", name: "Angel S", kind: "person" },
  { id: "f", name: "Fund F", kind: "organization" },
];
const common = { id: "common", name: "Common Stock", kind: "common" };
const founders = { id: "founders", date: "2021-01-01", type: "issue", security: common, issues: [{ lot: "CS-1", holder: "a", shares: 8000000, price_paid: "0.0001" }] };
const series = (id: string, name: string) => ({ id, name, kind: "preferred", preference_multiple: "1", participation: "non_participating", anti_dilution: "none" });

const refusedByTheFuzz: [string, Json, Refused, string][] = [
  [
    "a plan with no reserve and a grant cancelled under it: O20 writes no plan, so the history has none to return it to (L4)",
    {
      holders, plan: { id: "plan", name: "2021 Plan", returns_to_pool: true },
      events: [
        founders,
        { id: "grant", date: "2021-02-01", type: "grant_options", grants: [{ lot: "OPT-1", holder: "e", shares: 100000, strike: "0.05" }] },
        { id: "cancel", date: "2021-06-01", type: "cancel", lot: "OPT-1", shares: 40000 },
      ],
    },
    "no_reserve_cancel",
    "ledger_refused",
  ],
  [
    "a SAFE issued on its round's date after a pool adjustment the round takes: the round takes its place, before the SAFE (O26)",
    {
      holders, plan: { id: "plan", name: "2021 Plan", returns_to_pool: true },
      events: [
        founders,
        { id: "plan", date: "2021-02-01", type: "plan_increase", shares_reserved: 1000000 },
        { id: "pool_up", date: "2022-06-01", type: "plan_increase", shares_reserved: 1500000 },
        { id: "safe", date: "2022-06-01", type: "safes", safes: [{ id: "SAFE-1", holder: "s", purchase_amount: "100000", post_money_cap: "10000000", discount: "0" }] },
        {
          id: "seed", date: "2022-06-01", type: "recorded_round", series: series("seed", "Seed Preferred"), price_per_share: "1.00",
          purchases: [{ lot: "PS-1", holder: "f", amount: "2000000", shares: 2000000 }], conversions: [{ safe: "SAFE-1", lot: "PS-2", shares: 100000, series: "seed" }], seniority: [["seed"]],
        },
      ],
    },
    "safe_after_pool_adjustment",
    "ledger_refused",
  ],
  [
    "two recorded rounds on one date, the second changing the first's conversion price: the first takes the adjustment (O26)",
    {
      holders,
      events: [
        founders,
        { id: "a1", date: "2022-06-01", type: "recorded_round", series: series("a1", "Series A-1 Preferred"), price_per_share: "1.00", purchases: [{ lot: "A1-1", holder: "f", amount: "1000000", shares: 1000000 }], conversions: [], seniority: [["a1"]] },
        {
          id: "a2", date: "2022-06-01", type: "recorded_round", series: series("a2", "Series A-2 Preferred"), price_per_share: "0.80",
          purchases: [{ lot: "A2-1", holder: "s", amount: "800000", shares: 1000000 }], conversions: [], seniority: [["a1", "a2"]], conversion_prices: { a1: "0.90" },
        },
      ],
    },
    "rounds_on_one_date",
    "conversion_price_not_issue_price",
  ],
  [
    "a round's own pool adjustment, then a plan increase on its date (check 4, 12c2): the round takes the later one (O26), so its own, read after it, takes the total down",
    {
      holders, plan: { id: "plan", name: "2021 Plan", returns_to_pool: true },
      events: [
        founders,
        { id: "plan", date: "2021-02-01", type: "plan_increase", shares_reserved: 1000000 },
        {
          id: "seed", date: "2022-06-01", type: "recorded_round", series: series("seed", "Seed Preferred"), price_per_share: "1.00",
          purchases: [{ lot: "PS-1", holder: "f", amount: "2000000", shares: 2000000 }], conversions: [], seniority: [["seed"]], plan_shares_reserved: 1500000,
        },
        { id: "pool_up", date: null, type: "plan_increase", shares_reserved: 2000000 },
        { id: "later", date: "2023-01-01", type: "issue", security: common, issues: [{ lot: "CS-2", holder: "a", shares: 1000, price_paid: "0.01" }] },
      ],
    },
    "pool_after_round",
    "ledger_refused",
  ],
];

describe("check 3's allowed refusals the fuzz found: three ledgers that come back refused, not read", () => {
  it.each(refusedByTheFuzz)("%s", (_, ledger, outcome, term) => {
    expect(() => buildLedger(ledger)).not.toThrow();
    const date = eventDates(ledger).at(-1)!;
    expect(() => readOcf(filledExport(ledger, date).files)).not.toThrow();
    const c = checkThree(ledger, date);
    expect({ outcome: c.outcome, term: c.refusal?.term, differences: c.differences }).toEqual({ outcome, term, differences: [] });
  });

  it("the SAFE's refusal names the pool adjustment whose place the round took", () => {
    const [, ledger] = refusedByTheFuzz[1]!;
    expect(checkThree(ledger, "2022-06-01").refusal?.message).toMatch(/^tx:pool_up:1, on Jun 1, 2022, is read as the ledger's event financing:seed/);
  });
});

// ---------- a series ranked anew by a later round (O4, O21; check 4, 12c2) ----------

describe("a series a later round ranks anew is written as it ranks on the export's date, and noted", () => {
  // Series 2 ranks above Series 1; then Series 3's round makes the two pari passu, beneath it.
  const ledger = {
    holders,
    events: [
      founders,
      { id: "r1", date: "2021-06-01", type: "recorded_round", series: series("s1", "Series 1 Preferred"), price_per_share: "1.00", purchases: [{ lot: "S1-1", holder: "f", amount: "1000000", shares: 1000000 }], conversions: [], seniority: [["s1"]] },
      { id: "r2", date: "2022-06-01", type: "recorded_round", series: series("s2", "Series 2 Preferred"), price_per_share: "2.00", purchases: [{ lot: "S2-1", holder: "s", amount: "2000000", shares: 1000000 }], conversions: [], seniority: [["s2"], ["s1"]] },
      { id: "r3", date: "2023-06-01", type: "recorded_round", series: series("s3", "Series 3 Preferred"), price_per_share: "3.00", purchases: [{ lot: "S3-1", holder: "f", amount: "3000000", shares: 1000000 }], conversions: [], seniority: [["s3"], ["s1", "s2"]] },
    ],
  };

  it("notes each series whose ranking changed, as of a date after the change", () => {
    const notes = writeOcf(ledger, "2023-06-01").notes.filter((n) => n.code === "seniority_as_of_date");
    expect(notes.map((n) => n.subject)).toEqual(["s1", "s2"]);
    expect(notes[0]!.text).toBe("Series 1 Preferred's seniority is written as it ranks on 2023-06-01: OCF has one seniority for each class, so how it ranked before a later round ranked it anew isn't written.");
    expect(writeOcf(ledger, "2022-06-01").notes.map((n) => n.code)).not.toContain("seniority_as_of_date");
  });

  it.each(eventDates(ledger))("check 3, written as of %s, allows the earlier ranking where the note says so", (date) => {
    expect(checkThree(ledger, date).differences).toEqual([]);
  });

  it("without the note's allowance, the ranking before Series 3's round would differ", () => {
    const back = readOcfLedger(filledExport(ledger, "2023-06-01").files).ledger as Json;
    expect(differencesFrom(ledger, back, ["2022-06-01"], [])).toEqual([
      'as of 2022-06-01, seniority: the ledger\'s [["s2"],["s1"]], the history\'s [["s1","s2"]]',
    ]);
  });
});

// ---------- a repriced grant (O18, 12c2, item 3) ----------

describe("a grant repriced after part of it is cancelled reads back at its new strike from its grant date (O18)", () => {
  const ledger = applyLedgerChange(quillfern, [{ op: "insert_after", event: "cancel_e1", new: { id: "e_reprice", date: "2023-03-15", type: "reprice", lot: "opt-e1", strike: "0.05" } }]);

  it("with no balance_repriced, the grant at $0.05 from Oct 1, 2021", () => {
    const r = readOcfLedger(filledExport(ledger, "2023-03-15").files);
    expect(r.report.notes.map((n) => n.code)).not.toContain("balance_repriced");
    const grant = (r.ledger.events as Json[]).flatMap((e) => (e.type === "grant_options" ? e.grants : [])).find((g: Json) => g.lot === "opt-e1");
    expect(grant.strike).toBe("0.05");
    expect(ledgerAsOf(r.ledger, "2022-01-01").capTable.positions).toContainEqual(expect.objectContaining({ holder: "employee_e", security: "options_0.05" }));
  });

  it.each(eventDates(ledger))("check 3, written as of %s", (date) => {
    expect(checkThree(ledger, date).differences).toEqual([]);
  });
});
