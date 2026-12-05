// Writing a ledger as an OCF package (11m; O16–O21): the round trip, readOcf(writeOcf(ledger, date)), gives the
// ledger's table as of that date, issue order included, but for what OCF has no field for (O11). It runs on every
// ledger case and fixture the engine builds, at each event's date; Quillfern's gives edge case 25's locked table, and
// Millrace's prices come back to OCF's 10 places, as OCF case 11's import reads them. No package is committed: each
// is written and read back here.

import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { ImportRefusal, buildLedger, ledgerAsOf, readOcf } from "../src/index.ts";
import { md5 } from "../src/md5.ts";
import { type OcfBlank, type OcfExport, writeOcf } from "../src/ocf-write.ts";
import { ALL_CASES, OCF_CASES, OCX_CASES, readCaseFile } from "./support/cases.ts";
import { applyLedgerChange, comparableTable, fixtureNames, ledgerOf, readFixture, readLedgerCase, withPricesAt } from "./support/ledger.ts";
import { packageFiles } from "./support/ocf.ts";
import { capTableJson } from "./support/write.ts";

type Json = Record<string, unknown>;

// ---------- the round trip ----------

/** A stand-in for each blank the export lists (O17), of the type OCF writes: none changes a table. */
function standIn(b: OcfBlank): unknown {
  const field = b.field.slice(b.field.lastIndexOf(".") + 1);
  if (field === "share_price" || field === "price" || field === "purchase_price") return { amount: "0", currency: "USD" };
  if (field === "seniority") return 1;
  if (field === "rounding_type") return "NORMAL";
  if (field === "stakeholder_type") return "INDIVIDUAL";
  if (field === "votes_per_share" || field === "initial_shares_authorized") return "1";
  if (field === "formation_date") return "2000-01-01";
  if (field === "generated_at") return "2026-12-04T00:00:00Z";
  if (field === "country_of_formation") return "US";
  return "Stand-in";
}

/** The export with every blank filled in by a stand-in, as the page will ask for each (11n). */
function written(ledger: unknown, date: string): OcfExport {
  const first = writeOcf(ledger, date);
  const out = writeOcf(ledger, date, { fill: first.toFill.map((b) => ({ ...b, value: standIn(b) })) });
  expect(out.toFill).toEqual([]);
  return out;
}

/**
 * A table in C21's comparable form, but for what OCF has no field for (O11): anti-dilution, dividends and conversion
 * groups. Prices are to OCF's 10 places, rounded half up, as the export writes them; each tier's series in no order,
 * since series in one tier are pari passu.
 */
function withoutNoField(table: Json): Json {
  const t = withPricesAt(table, 10);
  const securities = (t.securities as Json[]).map((s) => {
    const { anti_dilution: _, anti_dilution_a: __, cumulative_dividend: ___, ...rest } = s;
    return rest;
  });
  // A note with no cap has no cap type to write.
  const notes = ((t.unconverted_notes as Json[] | undefined) ?? []).map((n) => (n.valuation_cap == null ? { ...n, cap_type: null } : n));
  const out = comparableTable({ ...t, securities, conversion_groups: [], ...(notes.length ? { unconverted_notes: notes } : {}) });
  return { ...out, seniority: (out.seniority as string[][]).map((tier) => [...tier].sort()) };
}

/**
 * The issue order as R25 reads it: the series in order, and for each SAFE and note, the series issued before it. On one
 * date OCF's import lists SAFEs before notes (O14), which can't change R25.
 */
function asR25Reads(order: string[], series: Set<string>): Json {
  return {
    series: order.filter((id) => series.has(id)),
    before: Object.fromEntries(order.filter((id) => !series.has(id)).map((id) => [id, order.slice(0, order.indexOf(id)).filter((x) => series.has(x))]).sort()),
  };
}

/** The import's blanks filled in from the ledger's table, as the page asks for each (O1, O13): a participation OCF can't say. */
function filledFrom(imported: Json, toFill: { security?: string; safe?: string; note?: string; field: string }[], ledger: Json): Json {
  const t = structuredClone(imported);
  for (const b of toFill) {
    const [list, id] = b.security ? ["securities", b.security] : b.safe ? ["unconverted_safes", b.safe] : ["unconverted_notes", b.note!];
    const into = (t[list] as Json[]).find((x) => x.id === id)!;
    into[b.field] = ((ledger[list] as Json[]).find((x) => x.id === id) ?? {})[b.field];
  }
  return t;
}

/** The round trip at one date: the table and issue order back, or, with the plan overdrawn, the import's refusal (O6). */
function expectRoundTrip(ledger: unknown, date: string, order: "exactly" | "as R25 reads it" = "exactly"): void {
  const out = written(ledger, date);
  const want = ledgerAsOf(ledger, date);
  const wantTable = capTableJson(want.capTable);
  if (out.notes.some((n) => n.code === "plan_overdrawn")) {
    expect(() => readOcf(out.files), `as of ${date}`).toThrow(ImportRefusal);
    expect(() => readOcf(out.files)).toThrow(/pool is overdrawn/);
    return;
  }
  const imported = readOcf(out.files);
  const back = filledFrom(imported.cap_table, imported.to_fill, wantTable);
  expect(withoutNoField(back), `as of ${date}`).toEqual(withoutNoField(wantTable));
  if (order === "exactly") expect(imported.issue_order, `the issue order as of ${date}`).toEqual(want.issueOrder);
  else {
    const series = new Set(want.capTable.securities.filter((s) => s.kind === "preferred").map((s) => s.id));
    const [got, wanted] = [asR25Reads(imported.issue_order, series), asR25Reads(want.issueOrder, series)];
    // A starting table's SAFE or note before a series can't come back from one date (O14), and the export says so.
    if (out.notes.some((n) => n.code === "start_issue_order")) expect(got.series, `the series' order as of ${date}`).toEqual(wanted.series);
    else expect(got, `the issue order as of ${date}`).toEqual(wanted);
  }
  expect(imported.as_of).toBe(date);
}

/** Each date an event of the ledger is dated. */
function eventDates(ledger: Json): string[] {
  return [...new Set((ledger.events as Json[]).map((e) => e.date).filter((d): d is string => typeof d === "string"))];
}

const quillfern = ledgerOf(readLedgerCase("ledger-01-quillfern", "inputs.json"));
const millraceRecorded = ledgerOf(readLedgerCase("ledger-04-millrace-recorded", "inputs.json"));

/** Every ledger the engine builds: ledger-01, ledger-04, ledger-05's bases, and each of ledger-03's and ledger-05's fixtures. */
const LEDGERS: [string, Json][] = [
  ["ledger-01-quillfern", quillfern],
  ["ledger-04-millrace-recorded", millraceRecorded],
  ...["bases/edge-14a-pool-top-up.json", "bases/edge-15-safe-discount-beats-cap.json", "bases/edge-16a-broad-based.json"].map(
    (b) => [`ledger-05-checks/${b}`, ledgerOf(readLedgerCase("ledger-05-checks", b))] as [string, Json],
  ),
  ...["ledger-03-warnings", "ledger-05-checks"].flatMap((name) =>
    fixtureNames(name).map((f) => {
      const fx = readFixture(name, f);
      const base = fx.base.startsWith("bases/") ? readLedgerCase(name, fx.base) : readLedgerCase(fx.base, "inputs.json");
      return [`${name}/${f}`, applyLedgerChange(ledgerOf(base), fx.change)] as [string, Json];
    }),
  ),
];

describe("the round trip: readOcf(writeOcf(ledger, date)) gives the ledger's table as of the date", () => {
  it("runs on 33 ledgers: ledger-01, ledger-04, ledger-05's 3 bases and the 28 fixtures of ledger-03 and ledger-05", () => {
    expect(LEDGERS).toHaveLength(33);
    for (const [, ledger] of LEDGERS) expect(() => buildLedger(ledger)).not.toThrow();
  });

  it.each(LEDGERS)("%s, at each event's date", (_, ledger) => {
    for (const date of eventDates(ledger)) expectRoundTrip(ledger, date);
  });

  it("Quillfern's, as of Dec 31, 2025, gives edge case 25's locked table, and OCF case 12's import's issue order", () => {
    const out = written(quillfern, "2025-12-31");
    const imported = readOcf(out.files);
    expect(imported.to_fill).toEqual([]);
    const edge25 = (readCaseFile("edge-25-ocf-ledger", "inputs.json") as { exit: { cap_table: Json } }).exit.cap_table;
    expect(comparableTable(imported.cap_table)).toEqual(comparableTable(edge25));
    expect(imported.issue_order).toEqual(readOcf(packageFiles("ocf-12-ledger")).issue_order);
  });
});

describe("Millrace's prices come back to OCF's 10 places, as OCF case 11's import reads them", () => {
  it("Millrace recorded (ledger-04), its prices stated to six places, comes back exactly", () => {
    const out = written(millraceRecorded, "2025-03-31");
    const last = buildLedger(millraceRecorded).at(-1)!;
    const imported = readOcf(out.files);
    const back = filledFrom(imported.cap_table, imported.to_fill, capTableJson(last.capTable));
    expect(withoutNoField(back)).toEqual(withoutNoField(capTableJson(last.capTable)));
    expect(out.notes.filter((n) => n.code === "price_rounded")).toEqual([]);
  });

  it("Millrace's own rounds, read as a ledger, give OCF case 11's import: each price to 10 places, rounded half up", () => {
    const { holders, events } = readCaseFile("millrace", "inputs.json") as { holders: Json[]; events: Json[] };
    const out = written({ holders, events }, "2025-03-31");
    const imported = readOcf(out.files);
    const ocf11 = readOcf(packageFiles("ocf-11-millrace"));
    expect(comparableTable(imported.cap_table)).toEqual(comparableTable(ocf11.cap_table));
    expect(imported.to_fill).toEqual(ocf11.to_fill);
    expect(imported.issue_order).toEqual(ocf11.issue_order);
    const prices = (t: Json) => (t.securities as Json[]).filter((s) => s.kind === "preferred").map((s) => [s.id, s.original_issue_price, s.conversion_price]);
    expect(prices(imported.cap_table)).toEqual(expect.arrayContaining(prices(ocf11.cap_table)));
    expect(out.notes).toEqual(expect.arrayContaining([{ code: "price_rounded", subject: "series_a", field: "price_per_share" }]));
  });
});

// ---------- every round case, read as a ledger ----------

const ROUND_CASES = ALL_CASES.filter((name) => !OCF_CASES.includes(name) && !OCX_CASES.includes(name) && !name.startsWith("ledger-") && (readCaseFile(name, "inputs.json") as Json).events);

describe("every round case, read as a ledger (L1), round-trips at each event's date too", () => {
  it("covers its 41 round cases", () => expect(ROUND_CASES).toHaveLength(41));

  it.each(ROUND_CASES)("%s", (name) => {
    const { holders, events } = readCaseFile(name, "inputs.json") as { holders: Json[]; events: Json[] };
    for (const date of eventDates({ events })) expectRoundTrip({ holders, events }, date, "as R25 reads it");
  });

  it("an imported starting table's order, a SAFE before a series, is noted: on one date OCF counts a series first (O14)", () => {
    const { holders, events } = readCaseFile("edge-27-safes-and-note-convert-on-an-imported-table", "inputs.json") as { holders: Json[]; events: Json[] };
    expect(writeOcf({ holders, events }, "2025-06-30").notes).toContainEqual({ code: "start_issue_order", subject: "start" });
  });
});

// ---------- the files ----------

describe("the package", () => {
  const out = written(quillfern, "2025-12-31");

  it("is a manifest and the four files it lists, each with its text's MD5", () => {
    expect(out.files.map((f) => f.name)).toEqual(["Manifest.ocf.json", "Stakeholders.ocf.json", "StockClasses.ocf.json", "StockPlans.ocf.json", "Transactions.ocf.json"]);
    const manifest = out.files[0]!.content;
    expect(manifest).toMatchObject({ file_type: "OCF_MANIFEST_FILE", ocf_version: "1.2.0", as_of: "2025-12-31" });
    for (const f of out.files.slice(1)) {
      const listed = Object.entries(manifest).filter(([k]) => k.endsWith("_files")).flatMap(([, v]) => v as Json[]);
      expect(listed).toContainEqual({ filepath: f.name, md5: createHash("md5").update(f.text).digest("hex") });
      expect(JSON.parse(f.text)).toEqual(f.content);
    }
  });

  it("writes the issuer from the company record: its legal name, incorporation date and state", () => {
    expect(out.files[0]!.content.issuer).toEqual({
      object_type: "ISSUER", id: "issuer", legal_name: "Quillfern Labs, Inc.", formation_date: "2021-01-15", country_of_formation: "US", country_subdivision_of_formation: "DE",
    });
  });

  it("writes every number to at most 10 decimal places, as OCF's Numeric is", () => {
    const numbers: string[] = [];
    const walk = (v: unknown, key = "") => {
      if (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v) && key !== "id" && !key.endsWith("_id")) numbers.push(v);
      else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, k);
    };
    const { holders, events } = readCaseFile("millrace", "inputs.json") as { holders: Json[]; events: Json[] };
    for (const f of written({ holders, events }, "2025-03-31").files) walk(f.content);
    expect(numbers.length).toBeGreaterThan(50);
    for (const n of numbers) expect(n.split(".")[1]?.length ?? 0, n).toBeLessThanOrEqual(10);
  });
});

describe("what OCF asks for and the record doesn't give is left out and listed, never guessed (O17)", () => {
  const first = writeOcf(quillfern, "2025-12-31");

  it("lists each blank by file, object and field, and leaves it out of the object", () => {
    expect(first.toFill).toEqual(
      expect.arrayContaining([
        { file: "Manifest.ocf.json", id: null, field: "generated_at" },
        { file: "StockClasses.ocf.json", id: "common", field: "votes_per_share" },
        { file: "StockClasses.ocf.json", id: "seed", field: "conversion_rights[0].conversion_mechanism.rounding_type" },
        { file: "Transactions.ocf.json", id: "tx:founders:1", field: "share_price" },
        { file: "Transactions.ocf.json", id: "tx:safe_s:1", field: "seniority" },
        { file: "Transactions.ocf.json", id: "tx:cancel_e1:1", field: "reason_text" },
        { file: "Transactions.ocf.json", id: "tx:repurchase_c1:1", field: "price" },
      ]),
    );
    const founders = (first.files[4]!.content.items as Json[]).find((t) => t.id === "tx:founders:1")!;
    expect(founders).not.toHaveProperty("share_price");
    expect(first.files[0]!.content).not.toHaveProperty("generated_at");
  });

  it("places each value filled in, where it was blank, and lists the rest", () => {
    const out = writeOcf(quillfern, "2025-12-31", {
      fill: [
        { file: "Manifest.ocf.json", id: null, field: "generated_at", value: "2026-12-04T09:00:00Z" },
        { file: "StockClasses.ocf.json", id: "seed", field: "conversion_rights[0].conversion_mechanism.rounding_type", value: "FLOOR" },
      ],
    });
    expect(out.toFill).toHaveLength(first.toFill.length - 2);
    expect(out.files[0]!.content.generated_at).toBe("2026-12-04T09:00:00Z");
    const seed = (out.files[2]!.content.items as Json[]).find((c) => c.id === "seed")!;
    expect(((seed.conversion_rights as Json[])[0]!.conversion_mechanism as Json).rounding_type).toBe("FLOOR");
  });

  it("refuses a value for a field it doesn't list as blank", () => {
    expect(() => writeOcf(quillfern, "2025-12-31", { fill: [{ file: "StockClasses.ocf.json", id: "seed", field: "price_per_share", value: "9" }] })).toThrow(
      "options.fill[0]: StockClasses.ocf.json's seed has no blank price_per_share to fill in (O17)",
    );
  });

  it("asks for a holder's kind only where the record doesn't give it", () => {
    const { holders, events } = readCaseFile("millrace", "inputs.json") as { holders: Json[]; events: Json[] };
    const out = writeOcf({ holders, events }, "2025-03-31");
    expect(out.toFill.filter((b) => b.field === "stakeholder_type").map((b) => b.id)).toEqual(holders.map((h) => h.id));
    expect(first.toFill.filter((b) => b.field === "stakeholder_type")).toEqual([]);
  });
});

describe("what OCF has no field for, the export lists (O11)", () => {
  it("Millrace's anti-dilution and its participating Series B", () => {
    const { holders, events } = readCaseFile("millrace", "inputs.json") as { holders: Json[]; events: Json[] };
    const out = writeOcf({ holders, events }, "2025-03-31");
    expect(out.notes).toEqual(
      expect.arrayContaining([
        { code: "no_anti_dilution_field", subject: "series_a" },
        { code: "no_participation_field", subject: "series_b" },
      ]),
    );
  });
});

// ---------- every kind of event ----------

/** A ledger with what no case has: warrants, a SAFE moved twice, a note with a maturity, an amendment, a split on a date with stock issued before it, an undated event, and a pool with no plan. */
const kinds: Json = {
  company: { legal_name: "Kestrel Works, Inc.", state: "DE", incorporated: "2020-01-01", par_value: "0.0001", authorized: [{ class: "common", shares: 50000000 }] },
  holders: [
    { id: "a", name: "Founder A", kind: "person" },
    { id: "b", name: "Founder B", kind: "person" },
    { id: "l", name: "Lender L", kind: "organization" },
    { id: "s", name: "Angel S", kind: "person" },
    { id: "t", name: "Angel T", kind: "person" },
    { id: "n", name: "Noteholder N", kind: "organization" },
    { id: "e", name: "Employee E", kind: "person" },
  ],
  events: [
    { id: "founders", date: "2020-01-01", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ lot: "CS-1", holder: "a", shares: 3000000, price_paid: "0.0001" }] },
    { id: "b_stock", date: "2020-03-01", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ lot: "CS-2", holder: "b", shares: 1000001, price_paid: "0.0001" }] },
    { id: "a_to_b", date: "2020-03-01", type: "transfer", lot: "CS-1", shares: 500000, to: "b", new_lot: "CS-3" },
    { id: "split", date: "2020-03-01", type: "split", security: "common", ratio: "2" },
    { id: "late_entry", date: null, type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ lot: "CS-4", holder: "a", shares: 10 }] },
    { id: "pool", date: "2020-06-01", type: "create_pool", percent: "10" },
    { id: "grants", date: "2020-06-01", type: "grant_options", grants: [{ lot: "OPT-1", holder: "e", shares: 300000, strike: "0.05", kind: "nso", expires: "2030-06-01" }] },
    { id: "warrant", date: "2020-09-01", type: "issue_warrants", warrants: [{ lot: "W-1", holder: "l", shares: 100000, strike: "0.10", underlying: "common" }] },
    { id: "w_part", date: "2021-01-15", type: "exercise", lot: "W-1", shares: 40000, new_lot: "CS-5" },
    { id: "w_moved", date: "2021-02-01", type: "transfer", lot: "W-1", shares: 10000, to: "s", new_lot: "W-2" },
    { id: "safe", date: "2021-03-01", type: "safes", safes: [{ id: "SAFE-1", holder: "s", purchase_amount: "100000", post_money_cap: "5000000", discount: "0", mfn: true }] },
    { id: "safe_t", date: "2021-04-01", type: "transfer", safe: "SAFE-1", to: "t" },
    { id: "safe_back", date: "2021-05-01", type: "transfer", safe: "SAFE-1", to: "s" },
    { id: "safe_amended", date: "2021-05-15", type: "amend_safe", safe: "SAFE-1", post_money_cap: "4000000" },
    {
      id: "note", date: "2021-06-01", type: "notes",
      notes: [{ id: "NOTE-1", holder: "n", principal: "250000", interest_rate: "0.06", interest_method: "simple", issue_date: "2021-06-01", valuation_cap: "6000000", cap_type: "pre_money", conversion_base: "without_pool", discount: "0.2", repayment_multiple: "1", maturity: "2023-06-01" }],
    },
    { id: "note_repaid", date: "2022-07-01", type: "end_convertible", note: "NOTE-1", reason: "repaid" },
    { id: "w_cancel", date: "2022-08-01", type: "cancel", lot: "W-1", shares: 20000, reason: "forfeited" },
    { id: "e_exercise", date: "2022-09-01", type: "exercise", lot: "OPT-1", shares: 100000, new_lot: "CS-6", price_paid: "0.05" },
  ],
};

describe("every kind of event the ledger records, round-tripped at each event's date", () => {
  it("builds", () => expect(buildLedger(kinds)).toHaveLength(18));

  it.each(eventDates(kinds))("as of %s", (date) => expectRoundTrip(kinds, date));

  it("notes how it wrote each, and what OCF has no field for", () => {
    const out = writeOcf(kinds, "2022-12-31");
    expect(out.notes).toEqual(
      expect.arrayContaining([
        { code: "split_date_quantities", subject: "b_stock" },
        { code: "split_date_quantities", subject: "a_to_b" },
        { code: "undated_event_dated", subject: "late_entry" },
        { code: "pool_written_as_plan", subject: "pool" },
        { code: "warrant_rest_issued", subject: "W-1#2" },
        { code: "transferred_convertible_ids", subject: "SAFE-1" },
        { code: "no_amendment_field", subject: "SAFE-1" },
        { code: "no_maturity_field", subject: "NOTE-1" },
      ]),
    );
  });

  it("writes what happened before a split on its date in the split's shares, since OCF applies a date's splits first", () => {
    const items = writeOcf(kinds, "2020-03-01").files[4]!.content.items as Json[];
    const b = items.find((t) => t.security_id === "CS-2")!;
    expect(b.quantity).toBe("2000002");
    const transfer = items.find((t) => t.object_type === "TX_STOCK_TRANSFER")!;
    expect(transfer).toMatchObject({ security_id: "CS-1", quantity: "1000000", resulting_security_ids: ["CS-3"], balance_security_id: "CS-1#2" });
  });

  it("writes a SAFE moved twice as a security for each holder, the last with its id, and its terms as amended", () => {
    const items = writeOcf(kinds, "2021-12-31").files[4]!.content.items as Json[];
    const safes = items.filter((t) => t.object_type === "TX_CONVERTIBLE_ISSUANCE" && t.convertible_type === "SAFE");
    expect(safes.map((t) => [t.security_id, t.stakeholder_id])).toEqual([["SAFE-1#2", "s"], ["SAFE-1#3", "t"], ["SAFE-1", "s"]]);
    const mechanism = ((safes[0]!.conversion_triggers as Json[])[0]!.conversion_right as Json).conversion_mechanism;
    expect(mechanism).toEqual({ type: "SAFE_CONVERSION", conversion_mfn: true, conversion_valuation_cap: { amount: "4000000", currency: "USD" }, conversion_timing: "POST_MONEY", exit_multiple: "1" });
  });
});

describe("the ledger given", () => {
  const deepFreeze = <T>(o: T): T => {
    if (o && typeof o === "object") {
      for (const v of Object.values(o)) deepFreeze(v);
      Object.freeze(o);
    }
    return o;
  };

  it("is read, never changed: a frozen ledger writes the same package", () => {
    const frozen = deepFreeze(structuredClone(kinds));
    expect(writeOcf(frozen, "2022-12-31")).toEqual(writeOcf(kinds, "2022-12-31"));
  });

  it("as of a day before its first event, writes its holders and nothing issued, which reads back to an empty table", () => {
    const out = written(quillfern, "2021-01-14");
    expect((out.files[4]!.content.items as Json[]).length).toBe(0);
    const imported = readOcf(out.files);
    expect(imported.cap_table).toMatchObject({ holders: [], securities: [], positions: [], unissued_pool: 0 });
    expect(ledgerAsOf(quillfern, "2021-01-14").event).toBeNull();
  });
});

// ---------- MD5 ----------

describe("MD5, for the manifest's checksums", () => {
  it.each(["", "a", "abc", "message digest", "a".repeat(55), "a".repeat(56), "a".repeat(64), "a".repeat(1000), "Quillfern — $1.20 ✓"])("of %j agrees with Node's", (text) => {
    expect(md5(text)).toBe(createHash("md5").update(text).digest("hex"));
  });
});

