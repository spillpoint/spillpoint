// readOcfLedger (12c1; ASSUMPTIONS O22–O28; C22): an OCF package read with its history, as a ledger. Every history
// case that reads, exactly: history-01 (case 12's package, Quillfern's acceptance case), history-02 (case 11's,
// Millrace) and its fixture, and history-03's 29 fixtures, each one change to case 12's package. Each reading's ledger,
// blanks, counts, notes, export answers and sources; what its ledger builds; and O28's first two checks: the ledger as
// of each transaction's date against `readOcf` on the package cut at that date, allowing exactly what the notes name,
// and its last table against `readOcf` on the whole package. The refusals, history-04 to history-06, are 12c1b's.

import { describe, expect, it } from "vitest";

import { buildLedger, ledgerAsOf, readOcf, readOcfLedger } from "../src/index.ts";
import type { CapTableImport, OcfFile, OcfLedgerImport } from "../src/index.ts";
import {
  type CutAllowances, cutDifferences, fillImport, fillLedger, fixturePackage, fixtureReading, historyFixtureNames, leftOut, readCut, readHistoryCase,
  readHistoryFixture, transactionDates, without,
} from "./support/history.ts";
import { builtTable, comparableTable, comparableWarnings, expectedTableJson, ledgerTableJson, readLedgerCase, warningJson } from "./support/ledger.ts";
import { packageFiles } from "./support/ocf.ts";

type Json = Record<string, any>;

const sorted = (list: Json[]) => [...list].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

/** A reading as the case writes it: readOcfLedger's result, beside it each event's sources. */
function whole(r: OcfLedgerImport): Json {
  return JSON.parse(JSON.stringify(r)) as Json;
}

/** Every warning a ledger's events give, each once, as C21 compares them. */
function allWarnings(ledger: Json): Json[] {
  return comparableWarnings(buildLedger(ledger).flatMap((t) => t.warnings.map(warningJson)));
}

/**
 * O28: what the check allows, each from a note the reading gives: the plan's reserve before its adoption, a retracted
 * security, plan stock back in a plan that returns it, a SAFE or note named by its last id, a conversion price
 * readjusted at a later closing, and an issue price read from purchases.
 */
function allowances(files: OcfFile[], r: OcfLedgerImport): CutAllowances {
  const objects = files.flatMap((f) => ((f.content as Json).items ?? []) as Json[]);
  const byId = new Map(objects.map((o) => [o.id as string, o]));
  const events = r.ledger.events as Json[];
  const notes = r.report.notes;
  const subjects = (code: string) => notes.filter((n) => n.code === code).map((n) => n.subject!);
  const plan = r.ledger.plan as Json | undefined;
  const adoption = plan ? events.find((e) => e.id === plan.id) : undefined;
  const issuance = (sec: string) => objects.find((o) => o.security_id === sec && /ISSUANCE$/.test(o.object_type))!;
  const renamed: Record<string, string> = {};
  for (const last of subjects("convertible_named_by_last_id")) {
    let at = last;
    for (;;) {
      const t = objects.find((o) => o.object_type === "TX_CONVERTIBLE_TRANSFER" && (o.resulting_security_ids as string[]).includes(at));
      if (!t) break;
      at = t.security_id as string;
      renamed[at] = last;
    }
  }
  return {
    ...(adoption ? { adoption: { date: adoption.date, reserved: adoption.shares_reserved } } : {}),
    retracted: subjects("retracted_left_out").map((sec) => {
      const iss = issuance(sec);
      const retraction = objects.find((o) => /RETRACTION$/.test(o.object_type) && o.security_id === sec)!;
      return { holder: iss.stakeholder_id, security: iss.stock_class_id, shares: Number(iss.quantity), from: iss.date, to: retraction.date };
    }),
    returned: subjects("plan_stock_returned").map((tx) => ({ date: byId.get(tx)!.date, shares: Number(byId.get(tx)!.quantity) })),
    renamed,
    readjusted: subjects("later_closing_conversion_price").map((tx) => {
      const a = byId.get(tx)!;
      const round = r.sources.find((s) => s.from.includes(tx))!;
      return { security: a.stock_class_id, price: a.new_ratio_conversion_mechanism.conversion_price.amount, from: events.find((e) => e.id === round.event)!.date, to: a.date };
    }),
    issuePrice: Object.fromEntries(subjects("round_price_from_purchases").map((id) => {
      const round = events.find((e) => e.id === id)!;
      return [round.series.id, round.price_per_share];
    })),
  };
}

/** O28's first check on every transaction date: the dates that differ without the allowances, and what's left with them (none). */
function checkOne(files: OcfFile[], r: OcfLedgerImport, fill: Json[]): { differing: string[]; left: string[] } {
  const ledger = fillLedger(r.ledger, fill);
  const allow = allowances(files, r);
  const differing: string[] = [];
  const left: string[] = [];
  for (const date of transactionDates(files)) {
    const asOf = ledgerAsOf(ledger, date);
    const imp = readCut(files, date);
    if (imp instanceof Error) {
      // O28: a pool readOcf refuses as overdrawn on a cut is 0 in the ledger, with over_pool.
      const overdrawn = (imp as Json).term === "pool_overdrawn" && asOf.capTable.unissuedPool.isZero() && asOf.warnings.some((w) => w.code === "over_pool");
      if (!overdrawn) left.push(`${date}: readOcf refuses the cut: ${imp.message}`);
      differing.push(date);
      continue;
    }
    if (cutDifferences(asOf, imp, date, fill, {}).length > 0) differing.push(date);
    for (const d of cutDifferences(asOf, imp, date, fill, allow)) left.push(`${date}: ${d}`);
  }
  return { differing, left };
}

/** O28's second check, as the test makes it: the last table against readOcf's whole, the issue order as R25 reads it. */
function checkTwo(files: OcfFile[], r: OcfLedgerImport, fill: Json[]): string[] {
  const imp = readOcf(files);
  return cutDifferences(ledgerAsOf(fillLedger(r.ledger, fill), imp.as_of), imp, imp.as_of, fill, allowances(files, r));
}

// ---------- history-01: Quillfern, the acceptance case ----------

describe("history-01, case 12's package read as a ledger, by hand", () => {
  const files = packageFiles("ocf-12-ledger");
  const read = readHistoryCase("history-01-quillfern", "read.json");
  const expected = readHistoryCase("history-01-quillfern", "expected.json");
  const r = readOcfLedger(files);

  it("reads to its ledger, blanks, report, export answers and sources exactly", () => {
    expect(read.package).toBe("ocf-12-ledger");
    expect(whole(r)).toEqual({ ...read.result, sources: read.sources });
  });

  it("leaves out only D's retracted issuance and its retraction", () => {
    expect(leftOut(files, r.sources)).toEqual(read.left_out);
  });

  it("as of each of ledger-01's 17 dates, its table is ledger-01's", () => {
    expect(expected.tables_as_of.ledger_case).toBe("ledger-01-quillfern");
    const ledger01 = readLedgerCase("ledger-01-quillfern", "inputs.json");
    const theirs = { company: ledger01.company, holders: ledger01.holders, plan: ledger01.plan, events: ledger01.events };
    for (const date of expected.tables_as_of.dates as string[]) {
      expect(builtTable(ledgerAsOf(r.ledger, date).capTable), date).toEqual(builtTable(ledgerAsOf(theirs, date).capTable));
    }
  });

  it("gives ledger-01's two warnings, in the same words", () => {
    expect(allWarnings(r.ledger)).toEqual(comparableWarnings(expected.warnings));
  });

  it("check 1: 14 of its 18 dates the same, the other 4 by the plan's reserve and D's retracted stock alone", () => {
    const { differing, left } = checkOne(files, r, []);
    expect(differing).toEqual(["2021-01-15", "2021-03-01", "2021-03-08", "2021-09-01"]);
    expect(transactionDates(files)).toHaveLength(18);
    expect(left).toEqual([]);
  });

  it("check 2: its last table is case 12's import", () => {
    expect(checkTwo(files, r, [])).toEqual([]);
    expect(builtTable(ledgerAsOf(r.ledger, r.as_of).capTable)).toEqual(comparableTable(readOcf(files).cap_table));
  });
});

// ---------- history-02: Millrace ----------

describe("history-02, case 11's package read as a ledger, its tables by the reference", () => {
  const files = packageFiles("ocf-11-millrace");
  const read = readHistoryCase("history-02-millrace", "read.json");
  const expected = readHistoryCase("history-02-millrace", "expected.json");
  const r = readOcfLedger(files);
  const filled = fillLedger(r.ledger, read.fill);

  it("reads to its ledger, blanks, report, export answers and sources exactly", () => {
    expect(read.package).toBe("ocf-11-millrace");
    expect(whole(r)).toEqual({ ...read.result, sources: read.sources });
    expect(leftOut(files, r.sources)).toEqual(read.left_out);
  });

  it("with Series B's participation filled, builds the reference's 15 tables exactly", () => {
    expect(expected.generated_by).toBe("reference/history.py");
    const tables = buildLedger(filled);
    expect(tables.map((t) => t.event)).toEqual((expected.cap_tables as Json[]).map((t) => t.after_event));
    tables.forEach((t, i) => expect(ledgerTableJson(t), t.event).toEqual(expectedTableJson(expected.cap_tables[i])));
  });

  it("check 1: 6 of its 9 dates the same, the other 3 by the plan's reserve before Oct 1, 2021", () => {
    const { differing, left } = checkOne(files, r, read.fill);
    expect(differing).toEqual(["2021-02-01", "2021-06-01", "2021-09-15"]);
    expect(transactionDates(files)).toHaveLength(9);
    expect(left).toEqual([]);
  });

  it("check 2: its last table is case 11's import, the blank filled the same", () => {
    expect(checkTwo(files, r, read.fill)).toEqual([]);
  });

  describe.each(historyFixtureNames("history-02-millrace"))("its fixture %s", (name) => {
    const fxFiles = fixturePackage("history-02-millrace", name, "ocf-11-millrace");
    const fx = read.fixtures[name];
    const got = readOcfLedger(fxFiles);
    const want = fixtureReading(read, fx);

    it("reads as history-02 with its change", () => {
      expect(whole(got)).toEqual({ ...want.reading, report: { ...want.reading.report, notes: got.report.notes } });
      expect(without(got.report.notes as Json[], want.notesAdded)).toEqual(want.reading.report.notes);
    });

    it("builds its tables and warnings exactly, and checks 1 and 2 hold", () => {
      const e = expected.fixtures[name];
      const tables = buildLedger(fillLedger(got.ledger, read.fill));
      // Its tables after the rounds its change touches, as the reference builds them.
      expect((e.cap_tables as Json[]).map((t) => t.after_event)).toEqual(["seed", "series_b"]);
      for (const t of e.cap_tables as Json[]) expect(builtTable(tables.find((x) => x.event === t.after_event)!.capTable), t.after_event).toEqual(comparableTable(t.cap_table));
      expect(allWarnings(fillLedger(got.ledger, read.fill))).toEqual(comparableWarnings(e.warnings));
      expect(checkOne(fxFiles, got, read.fill).left).toEqual([]);
      expect(checkTwo(fxFiles, got, read.fill)).toEqual([]);
    });
  });
});

// ---------- history-03: what case 12 doesn't use ----------

/** Check 1 as history-03's derivation counts it, fixture by fixture: how many of its package's transaction dates are the same before what the notes name is allowed. */
const SAME_DATES: Record<string, [same: number, of: number]> = {
  "authorized-shares-adjusted.json": [15, 19], "cost-basis.json": [14, 18], "financing-dated-otherwise.json": [14, 18],
  "grant-expiring-after-the-last-transaction.json": [14, 18], "grant-past-expiry.json": [14, 18], "later-closing-in-a-financing.json": [15, 19],
  "later-closing-readjusts.json": [14, 19], "later-closing.json": [15, 19], "note.json": [15, 19], "option-grant-type.json": [14, 18],
  "plan-defined-all-returned.json": [14, 18], "plan-defined-none-returned.json": [14, 18], "plan-hold-as-capital-stock.json": [14, 18],
  "plan-no-approval-date.json": [14, 18], "plan-no-behavior-nothing-cancelled.json": [12, 16], "plan-retire.json": [14, 18],
  "plan-stock-repurchased.json": [8, 20], "plan-stockholder-approval.json": [14, 18], "reissuance.json": [16, 20],
  "round-price-from-purchases.json": [10, 18], "safe-changes-hands-twice.json": [14, 20], "safe-repaid.json": [16, 20],
  "series-of-its-own.json": [14, 18], "set-aside.json": [21, 25], "stock-cancellation.json": [15, 19], "transfer-at-its-own-price.json": [14, 18],
  "two-rounds-on-one-date.json": [14, 18], "warrant-exercised-in-part.json": [16, 20], "warrant-expired.json": [15, 19],
};

describe("history-03, 29 fixtures, each one change to case 12's package, by hand", () => {
  const base = readHistoryCase("history-01-quillfern", "read.json");
  const read = readHistoryCase("history-03-read", "read.json");
  const expected = readHistoryCase("history-03-read", "expected.json");
  const names = historyFixtureNames("history-03-read");

  it("has a reading and a build for each of its 29 fixtures, on history-01", () => {
    expect(Object.keys(SAME_DATES).sort()).toEqual(names);
    expect(read.base).toBe("history-01-quillfern");
    expect(expected.base).toBe("history-01-quillfern");
    expect(names).toHaveLength(29);
    expect(Object.keys(read.fixtures).sort()).toEqual(names);
    expect(Object.keys(expected.fixtures).sort()).toEqual(names);
  });

  describe.each(names)("%s", (name) => {
    const files = fixturePackage("history-03-read", name, "ocf-12-ledger");
    const fx = read.fixtures[name];
    const fill = (fx.fill ?? []) as Json[];
    const e = expected.fixtures[name];
    let got: OcfLedgerImport;
    const reading = () => (got ??= readOcfLedger(files));
    const want = fixtureReading(base, fx);

    it("reads its ledger, blanks, counts and sources exactly", () => {
      const r = whole(reading());
      expect(r.as_of).toBe(want.reading.as_of);
      expect(r.ledger).toEqual(want.reading.ledger);
      expect(r.to_fill).toEqual(want.reading.to_fill);
      expect(r.report.read).toEqual(want.reading.report.read);
      expect(r.report.not_needed).toEqual(want.reading.report.not_needed);
      expect(r.sources).toEqual(want.reading.sources);
      expect(sorted(leftOut(files, reading().sources).map((id) => ({ id })))).toEqual(sorted(want.leftOut.map((id) => ({ id }))));
    });

    it("notes history-01's notes less those it removes, in their order, and those it adds", () => {
      const notes = reading().report.notes as Json[];
      expect(sorted(notes)).toEqual(sorted([...want.reading.report.notes, ...want.notesAdded]));
      expect(without(notes, want.notesAdded)).toEqual(want.reading.report.notes);
    });

    it("answers the export as history-01 does, less what it removes, with what it adds", () => {
      const answers = reading().export_answers as Json[];
      expect(sorted(answers)).toEqual(sorted([...want.reading.export_answers, ...want.answersAdded]));
      expect(without(answers, want.answersAdded)).toEqual(want.reading.export_answers);
    });

    it("builds its warnings, and its table as of the package's date, exactly", () => {
      const ledger = fillLedger(reading().ledger, fill);
      expect(allWarnings(ledger)).toEqual(comparableWarnings(e.warnings));
      const last = ledgerAsOf(ledger, e.as_of.date);
      expect(builtTable(last.capTable)).toEqual(comparableTable(e.as_of.cap_table));
      expect(comparableWarnings(last.warnings.map(warningJson))).toEqual(comparableWarnings(e.as_of.warnings));
      for (const t of (e.tables_as_of ?? []) as Json[]) {
        const at = ledgerAsOf(ledger, t.as_of);
        expect(builtTable(at.capTable), t.as_of).toEqual(comparableTable(t.cap_table));
        expect(comparableWarnings(at.warnings.map(warningJson)), t.as_of).toEqual(comparableWarnings(t.warnings ?? []));
      }
    });

    it("check 1: every transaction date the same as readOcf on the package cut there, but for what its notes name", () => {
      const { differing, left } = checkOne(files, reading(), fill);
      expect(left).toEqual([]);
      const [same, of] = SAME_DATES[name]!;
      expect(transactionDates(files)).toHaveLength(of);
      expect(differing).toHaveLength(of - same);
      // history-01's four, from case 12 itself, differ in every fixture.
      for (const d of ["2021-01-15", "2021-03-01", "2021-03-08", "2021-09-01"]) if (transactionDates(files).includes(d)) expect(differing).toContain(d);
    });

    it("check 2: its last table is readOcf's, but for what its notes name", () => {
      expect(checkTwo(files, reading(), fill)).toEqual([]);
    });
  });
});

// ---------- the API ----------

describe("readOcfLedger beside readOcf", () => {
  it("refuses what readOcf refuses, with the same ImportRefusal", () => {
    const files = packageFiles("ocf-12-ledger");
    const broken = files.map((f) => ((f.content as Json).file_type === "OCF_MANIFEST_FILE" ? { ...f, content: { ...(f.content as Json), ocf_version: "2.0.0" } } : f));
    let a: unknown;
    let b: unknown;
    try {
      readOcf(broken);
    } catch (e) {
      a = e;
    }
    try {
      readOcfLedger(broken);
    } catch (e) {
      b = e;
    }
    expect(b).toBeInstanceOf(Error);
    expect({ ...(b as object), message: (b as Error).message }).toEqual({ ...(a as object), message: (a as Error).message });
  });

  it("leaves readOcf's import of every package it reads as it was", () => {
    for (const name of ["ocf-11-millrace", "ocf-12-ledger"]) {
      const files = packageFiles(name);
      const before: CapTableImport = readOcf(files);
      readOcfLedger(files);
      expect(readOcf(files)).toEqual(before);
    }
  });

  it("fills a blank the page asks about in the ledger as it fills readOcf's", () => {
    const read = readHistoryCase("history-02-millrace", "read.json");
    const r = readOcfLedger(packageFiles("ocf-11-millrace"));
    const series = (fillLedger(r.ledger, read.fill).events as Json[]).find((e) => e.id === "series_b")!.series;
    const theirs = (fillImport(readOcf(packageFiles("ocf-11-millrace")), read.fill).securities as Json[]).find((s) => s.id === "series_b")!;
    expect(series.participation).toBe(theirs.participation);
  });
});
