// readOcfLedger (12c1; ASSUMPTIONS O22–O28; C22): an OCF package read with its history, as a ledger. Every history
// case that reads, exactly: history-01 (case 12's package, Quillfern's acceptance case), history-02 (case 11's,
// Millrace) and its fixture, and history-03's 29 fixtures, each one change to case 12's package. Each reading's ledger,
// blanks, counts, notes, export answers and sources; what its ledger builds; and O28's first two checks: the ledger as
// of each transaction's date against `readOcf` on the package cut at that date, allowing exactly what the notes name,
// and its last table against `readOcf` on the whole package. Since 12c1b, the refusals: history-04's 20, each term,
// transaction, date and words; history-06's three, `readOcf`'s from 12c1 (O5); and history-05's 70, every OCF case and
// fixture. And three fixes from Jordan's fuzz of readOcfLedger on writeOcf's packages (12c1b, items 4 to 6).

import { describe, expect, it } from "vitest";

import { HistoryRefusal, ImportRefusal, buildLedger, ledgerAsOf, readCapTable, readOcf, readOcfLedger, writeOcf } from "../src/index.ts";
import type { CapTableImport, OcfFile, OcfLedgerImport } from "../src/index.ts";
import {
  type CutAllowances, applyPackageChange, cutDifferences, fillImport, fillLedger, fixturePackage, fixtureReading, historyFixtureNames, leftOut, readCut,
  FORMED_IN, quillfernFormedIn, readHistoryCase, readHistoryFixture, transactionDates, without,
} from "./support/history.ts";
import { builtTable, comparableTable, comparableWarnings, expectedTableJson, ledgerTableJson, readLedgerCase, warningJson } from "./support/ledger.ts";
import { packageFiles, withFixture } from "./support/ocf.ts";
import { standIn } from "./support/ocf-write.ts";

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

// ---------- where the company was formed (O17, O22; 12d2, 12d3) ----------

describe("the company's state and country, read from the package's issuer, whatever its id", () => {
  // Both locked packages are Delaware companies, so no case has a company formed outside the US.
  const issuerOf = (files: readonly { content: unknown }[]) => (files.find((f) => (f.content as Json).file_type === "OCF_MANIFEST_FILE")!.content as Json).issuer as Json;
  const place = (issuer: Json) => ({ country: issuer.country_of_formation, subdivision: issuer.country_subdivision_of_formation });
  const answers = (r: OcfLedgerImport) => r.export_answers.filter((a) => a.id === "issuer");

  describe.each(FORMED_IN)("formed in $country, subdivision $subdivision", ({ country, subdivision, state }) => {
    const files = quillfernFormedIn({ country, subdivision });
    const asked = subdivision ? [] : [{ file: "Manifest.ocf.json", id: "issuer", field: "country_of_formation" }];

    it(`is read with the state ${state}, and the country an answer only where there's no state`, () => {
      const r = readOcfLedger(files);
      expect((r.ledger.company as Json).state).toBe(state);
      expect(answers(r)).toEqual(asked.map((b) => ({ ...b, value: country })));
    });

    it("is written with its own country and subdivision, asking only a country with no state, and read again the same", () => {
      let at = files;
      for (let k = 0; k < 2; k++) {
        const r = readOcfLedger(at);
        const blank = writeOcf(r.ledger, r.as_of);
        expect(blank.toFill.filter((b) => b.id === "issuer")).toEqual(asked);
        expect(blank.notes.map((n) => n.code)).not.toContain("state_not_written");
        const own = new Map(r.export_answers.map((a) => [JSON.stringify([a.file, a.id, a.field]), a.value]));
        const out = writeOcf(r.ledger, r.as_of, { fill: blank.toFill.map((b) => ({ ...b, value: own.get(JSON.stringify([b.file, b.id, b.field])) ?? standIn(b) })) });
        expect(place(issuerOf(out.files))).toEqual({ country, subdivision });
        const again = readOcfLedger(out.files);
        expect(again.ledger.company).toEqual(r.ledger.company);
        expect(answers(again)).toEqual(answers(r));
        at = out.files as OcfFile[];
      }
    });
  });

  it("is the code as written where the package gives no country, which OCF requires, and nothing where it gives neither", () => {
    const bare = (change: (issuer: Json) => void) => {
      const files = quillfernFormedIn({ country: "US", subdivision: "DE" });
      change(issuerOf(files));
      return readOcfLedger(files);
    };
    expect((bare((i) => delete i.country_of_formation).ledger.company as Json).state).toBe("DE");
    const neither = bare((i) => {
      delete i.country_of_formation;
      delete i.country_subdivision_of_formation;
    });
    expect([(neither.ledger.company as Json).state, answers(neither)]).toEqual([null, []]);
  });
});

// ---------- history-04: the refusals ----------

/** What readOcfLedger throws, as a case writes a refusal: `refused` for a HistoryRefusal, `import_refused` for readOcf's. */
function outcome(files: OcfFile[]): Json {
  try {
    const r = readOcfLedger(files);
    return { read: { events: (r.ledger.events as Json[]).length } };
  } catch (e) {
    if (e instanceof HistoryRefusal) return { refused: { term: e.term, transaction: e.transaction, date: e.date, message: e.message } };
    if (e instanceof ImportRefusal) return { import_refused: { kind: e.kind, term: e.term, subject: e.subject, message: e.message } };
    throw e;
  }
}

describe("history-04, a fixture for each HistoryRefusal term but the last two, by hand", () => {
  const expected = readHistoryCase("history-04-refused", "expected.json");
  const names = historyFixtureNames("history-04-refused");

  it("has 20 fixtures, each one change to case 12's package", () => {
    expect(expected.base).toBe("history-01-quillfern");
    expect(expected.package).toBe("ocf-12-ledger");
    expect(names).toHaveLength(20);
    expect(Object.keys(expected.fixtures).sort()).toEqual(names);
  });

  it.each(names)("%s: readOcf reads it, and its history is refused on the case's transaction, date and words", (name) => {
    const files = fixturePackage("history-04-refused", name, "ocf-12-ledger");
    expect(() => readOcf(files)).not.toThrow();
    expect(outcome(files)).toEqual({ refused: expected.fixtures[name].refused });
  });

  it("covers every term but ledger_refused and last_table_differs, which no case reaches", () => {
    const terms = new Set(Object.values(expected.fixtures as Record<string, Json>).map((f) => f.refused.term));
    expect(terms.has("ledger_refused") || terms.has("last_table_differs")).toBe(false);
    expect(terms.size).toBe(20);
  });
});

// ---------- history-06: transfers that don't add up, readOcf's refusals from 12c1 (O5) ----------

describe("history-06, three transfers readOcf refuses from 12c1, by hand", () => {
  const expected = readHistoryCase("history-06-transfers-refused", "expected.json");
  const names = historyFixtureNames("history-06-transfers-refused");

  it("has its three fixtures", () => {
    expect(names).toEqual(Object.keys(expected.fixtures).sort());
    expect(names).toHaveLength(3);
  });

  it.each(names)("%s: readOcf refuses it in the case's words, and so does readOcfLedger, with the same refusal", (name) => {
    const files = fixturePackage("history-06-transfers-refused", name, "ocf-12-ledger");
    let refused: unknown;
    try {
      readOcf(files);
    } catch (e) {
      refused = e;
    }
    expect(refused).toBeInstanceOf(ImportRefusal);
    const e = refused as ImportRefusal;
    expect({ kind: e.kind, term: e.term, subject: e.subject, message: e.message }).toEqual(expected.fixtures[name].import_refused);
    expect(outcome(files)).toEqual({ import_refused: expected.fixtures[name].import_refused });
  });
});

// ---------- history-05: every OCF case and fixture ----------

/** A history-05 package: an OCF case's own, an OCF fixture on its case's (C16), or a history case's fixture on case 12's. */
function history05Files(key: string): OcfFile[] {
  const [c, f] = key.split("/") as [string, string | undefined];
  if (c.startsWith("history-")) return fixturePackage(c, f!, "ocf-12-ledger");
  return f ? withFixture(c, f) : packageFiles(c);
}

/** O28's first check on history-05's packages that read, as its derivation counts it: the dates that differ before the allowances. */
const HISTORY_05_DIFFERING: Record<string, string[]> = {
  "ocf-05-edge-04": [],
  "ocf-06-edge-05a": [],
  "ocf-07-edge-07": ["2022-01-10"],
  "ocf-08-edge-08": [],
  "ocf-09-edge-12b": ["2022-01-10"],
  "ocf-10-edge-13a": ["2022-01-01", "2022-01-10"],
  "ocf-11-millrace": ["2021-02-01", "2021-06-01", "2021-09-15"],
  "ocf-12-ledger": ["2021-01-15", "2021-03-01", "2021-03-08", "2021-09-01"],
  "ocf-13-note-base/note-alone-counts-other-convertibles.ocf.json": ["2021-01-15", "2021-03-01", "2021-03-08", "2021-09-01"],
};

describe("history-05, what each of the 70 OCF cases, fixtures and history-06's packages gives, by hand", () => {
  const expected = readHistoryCase("history-05-every-ocf-case", "expected.json").packages as Record<string, Json>;
  const keys = Object.keys(expected);

  it("lists 70: 9 read, 21 refused at Larkspur's consolidation, 40 readOcf's own refusals", () => {
    expect(keys).toHaveLength(70);
    expect(keys.filter((k) => expected[k]!.read)).toHaveLength(9);
    expect(keys.filter((k) => expected[k]!.refused)).toHaveLength(21);
    expect(keys.filter((k) => expected[k]!.import_refused)).toHaveLength(40);
    expect(Object.keys(HISTORY_05_DIFFERING).sort()).toEqual(keys.filter((k) => expected[k]!.read).sort());
  });

  it.each(keys)("%s", (key) => {
    const want = expected[key]!;
    const got = outcome(history05Files(key));
    if (want.read) {
      const { history_case: _, ...events } = want.read;
      expect(got).toEqual({ read: events });
    } else if (want.refused) {
      expect({ term: got.refused?.term, transaction: got.refused?.transaction, date: got.refused?.date }).toEqual(want.refused);
    } else {
      const { message: _, ...refusal } = got.import_refused ?? {};
      expect(refusal).toEqual(want.import_refused);
    }
  });

  it.each(Object.keys(HISTORY_05_DIFFERING))("%s: checks 1 and 2, as its derivation counts them", (key) => {
    const files = history05Files(key);
    const r = readOcfLedger(files);
    const want = expected[key]!.read;
    if (want.history_case) expect(whole(r)).toEqual({ ...readHistoryCase(want.history_case, "read.json").result, sources: readHistoryCase(want.history_case, "read.json").sources });
    const fill = want.history_case ? (readHistoryCase(want.history_case, "read.json").fill ?? []) : [];
    const { differing, left } = checkOne(files, r, fill);
    expect(differing).toEqual(HISTORY_05_DIFFERING[key]);
    expect(left).toEqual([]);
    expect(checkTwo(files, r, fill)).toEqual([]);
  });
});

// ---------- the round_unclear placement (Jordan, 12c1a review, answer 1) ----------

describe("a series of its own whose rights differ from its round's", () => {
  it("is round_unclear on the conversion that issues it, naming the right that differs", () => {
    // history-03's series-of-its-own, its series of its own given a 1.5x preference where the Seed's is 1x.
    const base = fixturePackage("history-03-read", "series-of-its-own.json", "ocf-12-ledger");
    // Its cap moves with it, so it's still non-participating and readOcf reads it (O4).
    const files = applyPackageChange(base, [
      { op: "set", path: "seed_safes.liquidation_preference_multiple", value: "1.5" },
      { op: "set", path: "seed_safes.participation_cap_multiple", value: "1.5" },
    ]);
    expect(outcome(files)).toEqual({
      refused: {
        term: "round_unclear", transaction: "tx-13", date: "2022-08-01",
        message:
          "tx-13, on Aug 1, 2022, converts Angel S's SAFE into Seed Preferred (from SAFEs), a series of its own in the Seed Preferred round, " +
          "with a 1.5x preference, where Seed Preferred's is 1x, and spillpoint's ledger gives a series of its own its round's rights but its price (L13).",
      },
    });
  });

  it("names its participation where that's what differs", () => {
    const base = fixturePackage("history-03-read", "series-of-its-own.json", "ocf-12-ledger");
    const files = applyPackageChange(base, [{ op: "set", path: "seed_safes.participation_cap_multiple", value: "3" }]);
    expect(outcome(files).refused.message).toContain("participating up to a 3x cap, where Seed Preferred's is non-participating");
  });
});

// ---------- outstanding_terms with no case of its own (O27) ----------

describe("terms readOcf refuses for one outstanding, on a date one was", () => {
  it("a SAFE ranked apart from one outstanding beside it (O8)", () => {
    // Trust V's SAFE at seniority 2, beside Angel S's at 1 until the Seed converts it; readOcf sees only Trust V's.
    const mechanism = { type: "SAFE_CONVERSION", conversion_mfn: false, exit_multiple: "1", conversion_valuation_cap: { amount: "8000000", currency: "USD" }, conversion_timing: "POST_MONEY" };
    const change = convertible("tx-y1", "safe-y1", "2022-03-01", "trust_v", "SAFE", mechanism);
    (change.object as Json).seniority = 2;
    const files = applyPackageChange(packageFiles("ocf-12-ledger"), [{ ...change, after: "tx-10" }]);
    expect(() => readOcf(files)).not.toThrow();
    expect(outcome(files)).toEqual({
      refused: {
        term: "outstanding_terms", transaction: "tx-y1", date: "2022-03-01",
        message:
          "tx-y1, on Mar 1, 2022, issues Trust V a SAFE ranking at seniority 2 among the convertibles, where Angel S's SAFE, outstanding beside it, ranks at 1, " +
          "and spillpoint ranks outstanding convertibles together (O8).",
      },
    });
  });

  it("a warrant readOcf can't read, cancelled before the package's date (O7)", () => {
    const files = applyPackageChange(packageFiles("ocf-12-ledger"), [
      {
        op: "add", file: "Transactions.ocf.json", after: "tx-15",
        object: {
          object_type: "TX_WARRANT_ISSUANCE", id: "tx-w1", date: "2023-01-10", security_id: "wt-t1", custom_id: "WT-T1", stakeholder_id: "seed_fund_t", quantity: "100000",
          exercise_price: { amount: "0.50", currency: "USD" }, purchase_price: { amount: "0.00", currency: "USD" }, security_law_exemptions: [],
          exercise_triggers: [
            { type: "ELECTIVE_AT_WILL", trigger_id: "wt-t1-exercise", conversion_right: { type: "WARRANT_CONVERSION_RIGHT", converts_to_stock_class_id: "common", conversion_mechanism: { type: "VALUATION_BASED_CONVERSION", valuation_type: "ACTUAL" } } },
          ],
        },
      },
      { op: "add", file: "Transactions.ocf.json", after: "tx-25", object: { object_type: "TX_WARRANT_CANCELLATION", id: "tx-w2", date: "2024-03-01", security_id: "wt-t1", quantity: "100000", reason_text: "Cancelled." } },
    ]);
    expect(() => readOcf(files)).not.toThrow();
    expect(outcome(files)).toEqual({
      refused: {
        term: "outstanding_terms", transaction: "tx-w1", date: "2023-01-10",
        message:
          "tx-w1, on Jan 10, 2023, issues Seed Fund T a warrant that isn't for a fixed number of shares of one class, with one exercise trigger, " +
          "outstanding until Mar 1, 2024, and spillpoint models a warrant only as one (O7).",
      },
    });
  });
});

// ---------- three fixes from the fuzz (Jordan, 12c1b, items 4 to 6) ----------

/** A SAFE or note issued from case 12's package, outstanding on its date (C22's `add` step). */
function convertible(id: string, sec: string, date: string, holder: string, type: "SAFE" | "NOTE", mechanism: Json): Json {
  return {
    op: "add", file: "Transactions.ocf.json", after: null,
    object: {
      object_type: "TX_CONVERTIBLE_ISSUANCE", id, date, security_id: sec, custom_id: sec.toUpperCase(), stakeholder_id: holder, convertible_type: type,
      investment_amount: { amount: "200000", currency: "USD" }, seniority: 1, security_law_exemptions: [],
      conversion_triggers: [
        { type: "AUTOMATIC_ON_CONDITION", trigger_id: "financing", trigger_condition: "An equity financing.", conversion_right: { type: "CONVERTIBLE_CONVERSION_RIGHT", converts_to_future_round: true, conversion_mechanism: mechanism } },
      ],
    },
  };
}
const safeMechanism = (timing: string | null, cap: string | null): Json => ({
  type: "SAFE_CONVERSION", conversion_mfn: false, exit_multiple: { numerator: "1", denominator: "1" }, conversion_discount: "0.20",
  ...(cap ? { conversion_valuation_cap: { amount: cap, currency: "USD" } } : {}), ...(timing ? { conversion_timing: timing } : {}),
});
const noteMechanism: Json = {
  type: "CONVERTIBLE_NOTE_CONVERSION", interest_rates: [{ rate: "0.06", accrual_start_date: "2025-07-01" }], day_count_convention: "ACTUAL_365",
  interest_payout: "DEFERRED", interest_accrual_period: "DAILY", compounding_type: "SIMPLE", conversion_discount: "0.20", exit_multiple: { numerator: "1", denominator: "1" },
};

describe("item 4: the last table read as a starting table (R31), not a sale's", () => {
  const setups: [string, Json[], string, Json[]][] = [
    ["two SAFEs, one with no post-money cap", [convertible("tx-x1", "safe-x1", "2025-06-01", "trust_v", "SAFE", safeMechanism("POST_MONEY", "12000000")), convertible("tx-x2", "safe-x2", "2025-07-01", "fund_u", "SAFE", safeMechanism(null, null))], "several_safes", []],
    ["a pre-money SAFE beside preferred stock", [convertible("tx-x1", "safe-x1", "2025-06-01", "trust_v", "SAFE", safeMechanism("PRE_MONEY", "12000000"))], "pre_money_safe_with_preferred", []],
    ["a note with no cap beside a SAFE", [convertible("tx-x1", "safe-x1", "2025-06-01", "trust_v", "SAFE", safeMechanism("POST_MONEY", "12000000")), convertible("tx-x2", "note-x2", "2025-07-01", "fund_u", "NOTE", noteMechanism)], "note_with_safe_or_carve_out", [{ note: "note-x2", field: "conversion_base", value: "with_pool" }]],
  ];

  it.each(setups)("%s, outstanding on the package's date, reads, its last table readOcf's", (_, change, saleTerm, fill) => {
    const files = applyPackageChange(packageFiles("ocf-12-ledger"), change);
    // What a sale's read refuses (X13–X15, X18): the limits the run-time check read readOcf's table under in 12c1a.
    expect(() => readCapTable(fillImport(readOcf(files), fill))).toThrow(expect.objectContaining({ term: saleTerm }));
    const r = readOcfLedger(files);
    expect(checkTwo(files, r, fill)).toEqual([]);
    expect(checkOne(files, r, fill).left).toEqual([]);
  });
});

describe("item 5: a split dated on or before its class's first issuance (O26)", () => {
  const holders = [{ id: "ana", name: "Ana", kind: "person" }, { id: "ben", name: "Ben", kind: "person" }];
  const common = { id: "common", name: "Common Stock", kind: "common" };
  // An undated issue and an undated split, which writeOcf dates to the same day as the first dated event (O19).
  const ledger = {
    holders,
    events: [
      { id: "founders", type: "issue", security: common, issues: [{ lot: "a1", holder: "ana", shares: 1000000, price_paid: "0.0001" }] },
      { id: "split", type: "split", security: "common", ratio: "2" },
      { id: "later", date: "2024-03-01", type: "issue", security: common, issues: [{ lot: "b1", holder: "ben", shares: 500000, price_paid: "0.001" }] },
    ],
  };
  const files = writeOcf(ledger, "2024-06-30").files;

  it("writeOcf's package dates the split on its class's first issuance", () => {
    const items = files.find((f) => f.name === "Transactions.ocf.json")!.content.items as Json[];
    const split = items.find((t) => t.object_type === "TX_STOCK_CLASS_SPLIT")!;
    const first = items.find((t) => t.object_type === "TX_STOCK_ISSUANCE")!;
    expect(split.date).toBe(first.date);
  });

  it("reads, the split left out with split_before_issued, its last table readOcf's and the ledger's own", () => {
    const r = readOcfLedger(files);
    expect((r.ledger.events as Json[]).map((e) => e.type)).toEqual(["issue", "issue"]);
    expect(leftOut(files, r.sources)).toEqual(["tx:split:1"]);
    expect(r.report.notes).toContainEqual({ code: "split_before_issued", subject: "tx:split:1" });
    expect(checkTwo(files, r, [])).toEqual([]);
    expect(builtTable(ledgerAsOf(r.ledger, "2024-06-30").capTable)).toEqual(builtTable(ledgerAsOf(ledger, "2024-06-30").capTable));
  });
});

describe("item 6: a balance at another exercise price than its lot's", () => {
  it("a grant's: a package whose cancellation leaves its balance at another price reads with the lot repriced right after it", () => {
    // Case 12's tx-16 cancels 100,000 of Employee E's opt-e1 at $0.10, leaving its 50,000 as opt-e2 at $0.05, which
    // tx-17 then exercises. writeOcf wrote one so until 12c2 (item 3); an export from elsewhere still can.
    const files = applyPackageChange(packageFiles("ocf-12-ledger"), [
      { op: "set", path: "tx-16.balance_security_id", value: "opt-e2" },
      {
        op: "add", file: "Transactions.ocf.json", after: "tx-16",
        object: {
          object_type: "TX_EQUITY_COMPENSATION_ISSUANCE", id: "tx-e2", date: "2023-03-01", security_id: "opt-e2", custom_id: "OPT-E2", stakeholder_id: "employee_e",
          stock_plan_id: "plan", compensation_type: "OPTION_ISO", quantity: "50000", exercise_price: { amount: "0.05", currency: "USD" }, expiration_date: "2031-10-01",
          termination_exercise_windows: [], security_law_exemptions: [],
        },
      },
      { op: "set", path: "tx-17.security_id", value: "opt-e2" },
    ]);
    const r = readOcfLedger(files);
    const events = r.ledger.events as Json[];
    const at = events.findIndex((e) => e.id === "tx-16");
    expect(events[at + 1]).toEqual({ id: "tx-16:reprice", date: "2023-03-01", type: "reprice", lot: "opt-e1", strike: "0.05" });
    expect(r.sources.find((s) => s.event === "tx-16:reprice")!.from).toEqual(["tx-16", "tx-e2"]);
    expect(r.report.notes).toContainEqual({ code: "balance_repriced", subject: "opt-e2" });
    // From the cancellation on, the history's strike is readOcf's, on every date.
    const { left } = checkOne(files, r, []);
    expect(left).toEqual([]);
    expect(checkTwo(files, r, [])).toEqual([]);
  });

  it("a grant's that writeOcf repriced: every security at its new strike from its grant date, so no balance_repriced (O18, 12c2)", () => {
    const ledger = {
      holders: [{ id: "ana", name: "Ana", kind: "person" }, { id: "ben", name: "Ben", kind: "person" }],
      plan: { id: "plan", name: "2021 Plan", returns_to_pool: true },
      events: [
        { id: "f", date: "2021-01-01", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ lot: "a1", holder: "ana", shares: 1000000, price_paid: "0.0001" }] },
        { id: "p", date: "2021-02-01", type: "plan_increase", shares_reserved: 500000 },
        { id: "g", date: "2021-03-01", type: "grant_options", grants: [{ lot: "o1", holder: "ben", shares: 100000, strike: "0.5", expires: "2031-03-01", kind: "iso" }] },
        { id: "c", date: "2022-01-01", type: "cancel", lot: "o1", shares: 40000 },
        { id: "r", date: "2023-01-01", type: "reprice", lot: "o1", strike: "0.2" },
      ],
    };
    const r = readOcfLedger(writeOcf(ledger, "2024-06-30").files);
    expect(r.report.notes.map((n) => n.code)).not.toContain("balance_repriced");
    expect((r.ledger.events as Json[]).find((e) => e.type === "grant_options")!.grants[0].strike).toBe("0.2");
    expect((r.ledger.events as Json[]).map((e) => e.type)).not.toContain("reprice");
  });

  it("a warrant's: a reprice buildLedger refuses (L7), so ledger_refused in its words", () => {
    const warrant = (id: string, sec: string, date: string, q: string, price: string): Json => ({
      object_type: "TX_WARRANT_ISSUANCE", id, date, security_id: sec, custom_id: sec.toUpperCase(), stakeholder_id: "seed_fund_t", quantity: q,
      exercise_price: { amount: price, currency: "USD" }, purchase_price: { amount: "0.00", currency: "USD" }, security_law_exemptions: [], warrant_expiration_date: "2030-01-10",
      exercise_triggers: [{ type: "ELECTIVE_AT_WILL", trigger_id: `${sec}-exercise`, conversion_right: { type: "WARRANT_CONVERSION_RIGHT", converts_to_stock_class_id: "common", conversion_mechanism: { type: "FIXED_AMOUNT_CONVERSION", converts_to_quantity: q } } }],
    });
    // An older package's warrant exercise, its rest a balance at $0.40 where the warrant is at $0.50.
    const files = applyPackageChange(packageFiles("ocf-12-ledger"), [
      { op: "add", file: "Transactions.ocf.json", after: "tx-15", object: warrant("tx-w1", "wt-t1", "2023-01-10", "100000", "0.50") },
      { op: "add", file: "Transactions.ocf.json", after: "tx-25", object: { object_type: "TX_WARRANT_EXERCISE", id: "tx-w2", date: "2024-03-01", security_id: "wt-t1", trigger_id: "wt-t1-exercise", resulting_security_ids: ["cs-t1"], balance_security_id: "wt-t2" } },
      {
        op: "add", file: "Transactions.ocf.json", after: "tx-w2",
        object: { object_type: "TX_STOCK_ISSUANCE", id: "tx-w3", date: "2024-03-01", security_id: "cs-t1", custom_id: "CS-T1", stakeholder_id: "seed_fund_t", stock_class_id: "common", share_price: { amount: "0.50", currency: "USD" }, quantity: "40000", security_law_exemptions: [], stock_legend_ids: [] },
      },
      { op: "add", file: "Transactions.ocf.json", after: "tx-w3", object: warrant("tx-w4", "wt-t2", "2024-03-01", "60000", "0.40") },
    ]);
    expect(() => readOcf(files)).not.toThrow();
    expect(outcome(files)).toEqual({
      refused: {
        term: "ledger_refused", transaction: "tx-w2", date: "2024-03-01",
        message: "tx-w2, on Mar 1, 2024, is read as the ledger's event tx-w2:reprice, which spillpoint's ledger refuses: wt-t1 is a warrant: repricing a warrant isn't modeled (L7)",
      },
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
