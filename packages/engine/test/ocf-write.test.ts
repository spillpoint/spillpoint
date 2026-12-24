// Writing a ledger as an OCF package (11m; O16–O21): the round trip, readOcf(writeOcf(ledger, date)), gives the
// ledger's table as of that date, issue order included, but for what OCF has no field for (O11). It runs on every
// ledger case and fixture the engine builds, at each event's date; Quillfern's gives edge case 25's locked table, and
// Millrace's prices come back to OCF's 10 places, as OCF case 11's import reads them. No package is committed: each
// is written and read back here. `scripts/ocf-schema-check.py` checks the same packages against OCF 1.2.0's schemas,
// locally (O12).

import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { ImportRefusal, buildLedger, ledgerAsOf, readOcf } from "../src/index.ts";
import { md5 } from "../src/md5.ts";
import { type OcfExport, writeOcf } from "../src/ocf-write.ts";
import { readCaseFile } from "./support/cases.ts";
import { applyLedgerChange, comparableTable, withPricesAt } from "./support/ledger.ts";
import { packageFiles } from "./support/ocf.ts";
import { LEDGERS, ROUND_CASES, eventDates, filledExport, kinds, lapsedPool, millraceRecorded, quillfern, roundCaseLedger, rsus } from "./support/ocf-write.ts";
import { capTableJson } from "./support/write.ts";

type Json = Record<string, unknown>;

// ---------- the round trip ----------

/** The export with every blank filled in by a stand-in, as the page will ask for each (11n). */
function written(ledger: unknown, date: string): OcfExport {
  const out = filledExport(ledger, date);
  expect(out.toFill).toEqual([]);
  return out;
}

/** The notes without their words, to compare by code, subject and field. */
const bare = (notes: OcfExport["notes"]) => notes.map(({ text: _, ...n }) => n);

/** The package's transactions. */
const transactionsOf = (out: OcfExport): Json[] => out.files.find((f) => f.name === "Transactions.ocf.json")!.content.items as Json[];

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
    expect(bare(out.notes)).toEqual(expect.arrayContaining([{ code: "price_rounded", subject: "series_a", field: "price_per_share" }]));
  });
});

// ---------- every round case, read as a ledger ----------

describe("every round case, read as a ledger (L1), round-trips at each event's date too", () => {
  it("covers its 41 round cases", () => expect(ROUND_CASES).toHaveLength(41));

  it.each(ROUND_CASES)("%s", (name) => {
    const ledger = roundCaseLedger(name);
    for (const date of eventDates(ledger)) expectRoundTrip(ledger, date, "as R25 reads it");
  });

  it("an imported starting table's order, a SAFE before a series, is noted: on one date OCF counts a series first (O14)", () => {
    const { holders, events } = readCaseFile("edge-27-safes-and-note-convert-on-an-imported-table", "inputs.json") as { holders: Json[]; events: Json[] };
    expect(bare(writeOcf({ holders, events }, "2025-06-30").notes)).toContainEqual({ code: "start_issue_order", subject: "start" });
  });
});

// ---------- the files ----------

describe("the package", () => {
  const out = written(quillfern, "2025-12-31");

  it("is a manifest and the five files it lists, each with its text's MD5, its Financings the sixth (12c2)", () => {
    expect(out.files.map((f) => f.name)).toEqual(["Manifest.ocf.json", "Stakeholders.ocf.json", "StockClasses.ocf.json", "StockPlans.ocf.json", "Transactions.ocf.json", "Financings.ocf.json"]);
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

  // O17 (11o2): OCF 1.2.0's issuer takes the state of formation only as a code, country_subdivision_of_formation, and
  // allows no other field. Checked against OCF 1.2.0's schemas with scripts/ocf-schema-check.py on each of these.
  describe("the state of incorporation, written only as its code (11o2, 12d3)", () => {
    const withState = (state: string) => {
      const ledger = { ...(quillfern as Json), company: { ...((quillfern as Json).company as Json), state } };
      const blank = writeOcf(ledger, "2025-12-31");
      return { blank, issuer: blank.files[0]!.content.issuer as Json };
    };

    it.each([
      ["Delaware", "DE"],
      ["DE", "DE"],
      ["de", "DE"],
      ["State of Delaware", "DE"],
      ["state of delaware", "DE"],
      ["Commonwealth of Massachusetts", "MA"],
      ["Commonwealth of Pennsylvania", "PA"],
      ["District of Columbia", "DC"],
    ])("%s, as a US state or DC, is written as its code, %s, the country US, with no note", (state, code) => {
      const { blank, issuer } = withState(state);
      expect(issuer.country_of_formation).toBe("US");
      expect(issuer.country_subdivision_of_formation).toBe(code);
      expect(issuer).not.toHaveProperty("country_subdivision_name_of_formation");
      expect(blank.toFill).not.toContainEqual(expect.objectContaining({ field: "country_of_formation" }));
      expect(blank.notes.map((n) => n.code)).not.toContain("state_not_written");
    });

    it.each(["Deleware", "Ontario", "Cayman Islands", "State of Ontario"])(
      "%s isn't written: the country is asked, and a note names the state as the record has it",
      (state) => {
        const { blank, issuer } = withState(state);
        expect(issuer).not.toHaveProperty("country_subdivision_of_formation");
        expect(issuer).not.toHaveProperty("country_subdivision_name_of_formation");
        expect(issuer).not.toHaveProperty("country_of_formation");
        expect(blank.toFill).toContainEqual({ file: "Manifest.ocf.json", id: "issuer", field: "country_of_formation" });
        expect(blank.notes.filter((n) => n.code === "state_not_written")).toEqual([
          {
            code: "state_not_written",
            subject: "issuer",
            field: "country_subdivision_of_formation",
            text: `The company's state of incorporation, recorded as ${state}, isn't written: OCF 1.2.0 takes a state only as its code. The export reads a US state by its name or its code, and a place outside the US by its country's code and its own, like CA-ON for Ontario, Canada.`,
          },
        ]);
      },
    );

    it("names the state without the spaces around it, and gives no note for a state left blank", () => {
      expect(withState("  Ontario ").blank.notes.find((n) => n.code === "state_not_written")!.text).toContain("recorded as Ontario, isn't");
      const { blank, issuer } = withState("  ");
      expect(issuer).not.toHaveProperty("country_subdivision_of_formation");
      expect(blank.notes.map((n) => n.code)).not.toContain("state_not_written");
    });

    // 12d3: a place as ISO 3166-2 writes it, as readOcfLedger reads a company formed outside the US (O22).
    it.each([
      ["BR-SC", "BR", "SC"],
      ["CA-ON", "CA", "ON"],
      ["DE-BE", "DE", "BE"],
      ["GB-ENG", "GB", "ENG"],
      ["AT-9", "AT", "9"],
      ["  FR-75 ", "FR", "75"],
      ["US-DE", "US", "DE"],
      ["US-DC", "US", "DC"],
    ])("%s is written as the country %s and its subdivision %s, with no note and no country asked", (state, country, subdivision) => {
      const { blank, issuer } = withState(state);
      expect([issuer.country_of_formation, issuer.country_subdivision_of_formation]).toEqual([country, subdivision]);
      expect(blank.toFill.map((b) => b.field)).not.toContain("country_of_formation");
      expect(blank.notes.map((n) => n.code)).not.toContain("state_not_written");
    });

    it.each(["US-ON", "US-PR", "US-1", "br-sc", "BR SC", "BR-", "BR-ABCD", "BRA-SC", "State of BR-SC", "BR-SC, Brazil"])(
      "%s isn't a US state or a place in that form: it isn't written, a note names it, and the country is asked",
      (state) => {
        const { blank, issuer } = withState(state);
        expect(issuer).not.toHaveProperty("country_of_formation");
        expect(issuer).not.toHaveProperty("country_subdivision_of_formation");
        expect(blank.toFill).toContainEqual({ file: "Manifest.ocf.json", id: "issuer", field: "country_of_formation" });
        expect(blank.notes.filter((n) => n.code === "state_not_written").map((n) => n.text)).toEqual([expect.stringContaining(`recorded as ${state}, isn't written`)]);
      },
    );

    it("never writes country_subdivision_name_of_formation, which OCF 1.2.0's issuer doesn't have", () => {
      for (const state of ["Delaware", "State of Delaware", "Deleware", "Ontario", "Cayman Islands", "Commonwealth of Massachusetts"]) {
        expect(JSON.stringify(withState(state).blank.files[0]!.content), state).not.toContain("country_subdivision_name_of_formation");
      }
    });

    it("reads back through readOcf, its blanks filled, to the same table whatever the state", () => {
      const back = (state: string) => {
        const ledger = { ...(quillfern as Json), company: { ...((quillfern as Json).company as Json), state } };
        return readOcf(written(ledger, "2025-12-31").files.map((f) => ({ name: f.name, content: f.content })));
      };
      const delaware = back("Delaware");
      for (const state of ["State of Delaware", "Ontario"]) expect(back(state), state).toEqual(delaware);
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
    expect(bare(out.notes)).toEqual(
      expect.arrayContaining([
        { code: "no_anti_dilution_field", subject: "series_a" },
        { code: "no_participation_field", subject: "series_b" },
      ]),
    );
  });
});

// ---------- every kind of event ----------

describe("every kind of event the ledger records, round-tripped at each event's date", () => {
  it("builds", () => expect(buildLedger(kinds)).toHaveLength(18));

  it.each(eventDates(kinds))("as of %s", (date) => expectRoundTrip(kinds, date));

  it("notes how it wrote each, and what OCF has no field for", () => {
    const out = writeOcf(kinds, "2022-12-31");
    expect(bare(out.notes)).toEqual(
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
    expect(mechanism).toEqual({ type: "SAFE_CONVERSION", conversion_mfn: true, conversion_valuation_cap: { amount: "4000000", currency: "USD" }, conversion_timing: "POST_MONEY", exit_multiple: { numerator: "1", denominator: "1" } });
  });
});

describe("each note's words, for the page to show before the download (11n)", () => {
  it("are given for every note of every ledger, at each event's date", () => {
    for (const [name, ledger] of [...LEDGERS, ["kinds", kinds] as [string, Json], ["lapsed", lapsedPool] as [string, Json]]) {
      for (const date of eventDates(ledger)) {
        for (const n of writeOcf(ledger, date).notes) expect(n.text, `${name} as of ${date}: ${n.code}`).toMatch(/^[A-Z].*\.$/);
      }
    }
  });

  it("name holders and classes as the record does, and events by their ids", () => {
    const words = (ledger: Json, date: string) => Object.fromEntries(writeOcf(ledger, date).notes.map((n) => [`${n.code} ${n.subject ?? ""}${n.field ? ` ${n.field}` : ""}`, n.text]));
    expect(words(kinds, "2022-12-31")).toMatchObject({
      "undated_event_dated late_entry": "Event late_entry has no date, so it's written on 2020-03-01, the date of the event above it.",
      "split_date_quantities b_stock":
        "What event b_stock issued or moved on 2020-03-01 is written in the shares after that day's split, since OCF applies a date's splits before its other transactions.",
      "warrant_rest_issued W-1#2": "What Lender L's warrant exercise left, 60,000 shares, is written as a warrant of its own, W-1#2, since OCF's exercise closes a warrant.",
      "transferred_convertible_ids SAFE-1": "The SAFE SAFE-1 changed hands, so it's written as a security for each holder, joined by the transfers, the last with its id.",
      "no_amendment_field SAFE-1": "OCF has no transaction for amending Angel S's SAFE: it's written with its terms as amended.",
      "no_maturity_field NOTE-1": "OCF has no field for Noteholder N's note's maturity.",
      "pool_written_as_plan pool": "The option pool has no plan, so it's written as a plan of its own, pool, its name to fill in.",
    });
    expect(words(quillfern, "2023-06-01")).toMatchObject({
      "repricing_written_as_issued opt-d2":
        "Employee D's grant opt-d2 is written at its new exercise price, $0.25, with its earlier one, $0.40, and the repricing's date in its comments, since OCF 1.2.0 has no repricing transaction.",
    });
    expect(words(lapsedPool, "2023-01-01")["pool_written_as_plan pool default_cancellation_behavior"]).toBe(
      "The option pool has no plan, so it's written as a plan of its own, pool, its name to fill in. A grant has expired by 2023-01-01, so it's written as retiring cancelled grants: with no plan, expired options don't go back to the pool.",
    );
    const millrace = roundCaseLedger("millrace");
    expect(words(millrace, "2025-03-31")).toMatchObject({
      "no_anti_dilution_field series_a": "OCF has no field for Series A Preferred's anti-dilution: its conversion price after each adjustment is written.",
      "price_rounded series_a price_per_share": expect.stringMatching(/^The price per share of Series A Preferred has more than OCF's 10 decimal places, so it's written rounded half up, as \d+\.\d{10}\.$/),
    });
  });
});

// ---------- what OCF 1.2.0's schemas found (the 11m review) ----------

describe("a SAFE's and a note's exit multiple, a Ratio in OCF 1.2.0 (O8, O9)", () => {
  const mechanismOf = (t: Json) => ((t.conversion_triggers as Json[])[0]!.conversion_right as Json).conversion_mechanism as Json;

  it("is written as a Ratio: a SAFE's 1 over 1, a note's repayment multiple over 1", () => {
    const convertibles = transactionsOf(writeOcf(kinds, "2021-12-31")).filter((t) => t.object_type === "TX_CONVERTIBLE_ISSUANCE");
    expect(convertibles.map((t) => [t.convertible_type, mechanismOf(t).exit_multiple])).toEqual([
      ["SAFE", { numerator: "1", denominator: "1" }],
      ["SAFE", { numerator: "1", denominator: "1" }],
      ["SAFE", { numerator: "1", denominator: "1" }],
      ["NOTE", { numerator: "1", denominator: "1" }],
    ]);
  });

  it("reads back: a note repaid at 1.5 times comes back at 1.5", () => {
    const ledger = structuredClone(kinds);
    const note = (ledger.events as Json[]).find((e) => e.id === "note")!;
    (note.notes as Json[])[0]!.repayment_multiple = "1.5";
    const out = written(ledger, "2021-12-31");
    const issued = transactionsOf(out).find((t) => t.security_id === "NOTE-1")!;
    expect(mechanismOf(issued).exit_multiple).toEqual({ numerator: "1.5", denominator: "1" });
    expect((readOcf(out.files).cap_table as { unconverted_notes: Json[] }).unconverted_notes[0]!.repayment_multiple).toBe("1.5");
    expectRoundTrip(ledger, "2021-12-31");
  });
});

describe("a repricing, which OCF 1.2.0 has no transaction for (L7, O18)", () => {
  it("is written into the grant's issuance: its new strike, and its earlier one and the date in its comments", () => {
    const out = writeOcf(quillfern, "2023-06-01");
    expect(transactionsOf(out).filter((t) => t.object_type === "TX_EQUITY_COMPENSATION_REPRICING")).toEqual([]);
    expect(transactionsOf(out).find((t) => t.security_id === "opt-d2")).toMatchObject({
      object_type: "TX_EQUITY_COMPENSATION_ISSUANCE", date: "2022-11-15", exercise_price: { amount: "0.25", currency: "USD" },
      comments: ["Repriced on 2023-06-01: its exercise price was $0.40 a share before then."],
    });
    expect(bare(out.notes)).toContainEqual({ code: "repricing_written_as_issued", subject: "opt-d2" });
  });

  it("isn't written before its date: the grant is at its earlier strike, with no comment", () => {
    const out = writeOcf(quillfern, "2023-05-31");
    const grant = transactionsOf(out).find((t) => t.security_id === "opt-d2")!;
    expect(grant.exercise_price).toEqual({ amount: "0.4", currency: "USD" });
    expect(grant).not.toHaveProperty("comments");
    expect(out.notes.map((n) => n.code)).not.toContain("repricing_written_as_issued");
  });

  it("isn't in any of Quillfern's packages, at any date, and each reads back to its table", () => {
    for (const date of eventDates(quillfern)) {
      expect(transactionsOf(writeOcf(quillfern, date)).map((t) => t.object_type)).not.toContain("TX_EQUITY_COMPENSATION_REPRICING");
      expectRoundTrip(quillfern, date);
    }
  });

  it("writes every security of a grant at its new strike, its first issuance and the balance a cancellation left (O18, 12c2)", () => {
    // Employee E's opt-e1 is cancelled in part on Mar 1, 2023, so it's opt-e1 and its balance; then the grant is repriced.
    const ledger = applyLedgerChange(quillfern, [{ op: "insert_after", event: "cancel_e1", new: { id: "e_reprice", date: "2023-03-15", type: "reprice", lot: "opt-e1", strike: "0.05" } }]);
    const out = writeOcf(ledger, "2023-03-15");
    const grant = transactionsOf(out).filter((t) => t.object_type === "TX_EQUITY_COMPENSATION_ISSUANCE" && String(t.security_id).startsWith("opt-e1"));
    expect(grant.map((t) => t.security_id)).toEqual(["opt-e1", "opt-e1#2"]);
    for (const t of grant) {
      expect(t.exercise_price, String(t.security_id)).toEqual({ amount: "0.05", currency: "USD" });
      expect(t.comments).toEqual(["Repriced on 2023-03-15: its exercise price was $0.10 a share before then."]);
    }
  });

  it("is still read from a newer package that has the transaction, as OCF case 12's does", () => {
    const files = packageFiles("ocf-12-ledger");
    const transactions = files.find((f) => f.name.endsWith("Transactions.ocf.json"))!.content as { items: Json[] };
    expect(transactions.items.map((t) => t.object_type)).toContain("TX_EQUITY_COMPENSATION_REPRICING");
    expect(() => readOcf(files)).not.toThrow();
  });
});

describe("an RSU's release, whose price and settlement date OCF 1.2.0 requires (O17)", () => {
  it("lists both to fill in, and leaves them out until they are", () => {
    const out = writeOcf(rsus, "2024-07-01");
    expect(out.toFill).toEqual(
      expect.arrayContaining([
        { file: "Transactions.ocf.json", id: "tx:released:1", field: "release_price" },
        { file: "Transactions.ocf.json", id: "tx:released:1", field: "settlement_date" },
      ]),
    );
    const release = transactionsOf(out).find((t) => t.object_type === "TX_EQUITY_COMPENSATION_RELEASE")!;
    expect(release).toMatchObject({ security_id: "start:e:rsus", quantity: "10000", resulting_security_ids: ["CS-R1"] });
    expect(release).not.toHaveProperty("release_price");
    expect(release).not.toHaveProperty("settlement_date");
    const filled = writeOcf(rsus, "2024-07-01", {
      fill: [
        { file: "Transactions.ocf.json", id: "tx:released:1", field: "release_price", value: { amount: "0", currency: "USD" } },
        { file: "Transactions.ocf.json", id: "tx:released:1", field: "settlement_date", value: "2024-07-03" },
      ],
    });
    expect(transactionsOf(filled).find((t) => t.id === "tx:released:1")).toMatchObject({ release_price: { amount: "0", currency: "USD" }, settlement_date: "2024-07-03" });
  });

  it.each(eventDates(rsus))("round-trips as of %s, the RSUs back as RSUs", (date) => expectRoundTrip(rsus, date));
});

describe("a pool with no plan after a grant's expiry (L18, L23, O20)", () => {
  it("is written as a plan retiring cancelled grants once a grant has expired, and says so", () => {
    const plan = (date: string) => writeOcf(lapsedPool, date).files.find((f) => f.name === "StockPlans.ocf.json")!.content.items as Json[];
    expect(plan("2022-03-01")[0]).not.toHaveProperty("default_cancellation_behavior");
    expect(bare(writeOcf(lapsedPool, "2022-03-01").notes)).toContainEqual({ code: "pool_written_as_plan", subject: "pool" });
    expect(plan("2022-03-02")[0]).toMatchObject({ default_cancellation_behavior: "RETIRE" });
    expect(bare(writeOcf(lapsedPool, "2022-03-02").notes)).toContainEqual({ code: "pool_written_as_plan", subject: "pool", field: "default_cancellation_behavior" });
  });

  it("reads back to the pool the ledger has: the expired shares stay out of it", () => {
    const out = written(lapsedPool, "2022-03-02");
    expect(readOcf(out.files).cap_table.unissued_pool).toBe(990000);
    expect(capTableJson(ledgerAsOf(lapsedPool, "2022-03-02").capTable).unissued_pool).toBe("990000");
  });

  it.each([...eventDates(lapsedPool), "2022-03-02"])("round-trips as of %s", (date) => expectRoundTrip(lapsedPool, date));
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

