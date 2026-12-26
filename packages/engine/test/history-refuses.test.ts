// 12g (O5, O22, O27): on a package readOcf reads, readOcfLedger gives a ledger, or refuses with a HistoryRefusal, or
// with an ImportRefusal where the history needs something of the package that its cap table doesn't.
//
// - **The sweep:** each field of each kind of object in case 12's, case 11's and Larkspur's packages, once, left out,
//   emptied, or naming nothing the package has. `scripts/history-sweep.ts` tries every object's, locally.
// - **A transfer that doesn't say where its shares went,** of stock, a SAFE and a note: with an empty list, no list, and
//   a security the package doesn't have.
// - **What the history needs, field by field:** refused in words, left out, or left blank to be asked.
// - **A list with nothing in it, in words.**

import { describe, expect, it } from "vitest";

import { HistoryRefusal, ImportRefusal, buildLedger, readOcf, readOcfLedger } from "../src/index.ts";
import type { OcfFile, OcfLedgerImport } from "../src/index.ts";
import { eachChange, sweepOutcome } from "./support/history-sweep.ts";
import { applyPackageChange, fixturePackage } from "./support/history.ts";
import { packageFiles } from "./support/ocf.ts";

type Json = Record<string, any>;

const QUILLFERN = packageFiles("ocf-12-ledger");
const PACKAGES = ["ocf-12-ledger", "ocf-11-millrace", "ocf-01-larkspur"];

/** What a call refused with: the refusal's kind of error, its term, what it's on and its words. */
function refusal(read: () => unknown): Json {
  try {
    read();
  } catch (e) {
    if (e instanceof HistoryRefusal) return { refusal: "history", term: e.term, on: e.transaction, message: e.message };
    if (e instanceof ImportRefusal) return { refusal: e.kind, term: e.term, on: e.subject, message: e.message };
    throw e;
  }
  throw new Error("it wasn't refused");
}

/** A package readOcf reads, with the steps made to it, and what its history gives. */
function quillfern(change: Json[], base: OcfFile[] = QUILLFERN): OcfFile[] {
  const files = applyPackageChange(base, change);
  expect(() => readOcf(files)).not.toThrow();
  return files;
}
const historyRefusal = (change: Json[], base?: OcfFile[]) => refusal(() => readOcfLedger(quillfern(change, base)));
const history = (change: Json[], base?: OcfFile[]) => readOcfLedger(quillfern(change, base));
const set = (path: string, value: unknown): Json => ({ op: "set", path, value });
const remove = (path: string): Json => ({ op: "remove", path });
const event = (r: OcfLedgerImport, id: string) => (r.ledger.events as Json[]).find((e) => e.id === id)!;
const codes = (r: OcfLedgerImport, subject: string) => r.report.notes.filter((n) => n.subject === subject).map((n) => n.code);
const add = (after: string, object: Json, file = "Transactions.ocf.json"): Json => ({ op: "add", file, after, object });

// ---------- the sweep ----------

describe("one field at a time, left out, emptied, or naming nothing (12g)", () => {
  // Each kind of object's fields are each tried once, on the first package to have one.
  const seen = new Set<string>();

  it.each(PACKAGES)("%s: readOcf refuses it, or its history is a ledger or a refusal, in words", (name) => {
    const wrong: string[] = [];
    let tried = 0;
    for (const t of eachChange(packageFiles(name), seen)) {
      tried++;
      const { wrong: how } = sweepOutcome(t.files);
      if (how) wrong.push(`${t.on}, ${t.what}: ${how}`);
    }
    expect(wrong).toEqual([]);
    expect(tried).toBeGreaterThan(0);
    // Hundreds of packages, each read twice: a few seconds, and more on a busy machine, as the round trip's.
  }, 60_000);
});

// ---------- O5: a transfer that doesn't say where its shares went ----------

/** A SAFE or note, as a package issues one. */
const issued = (id: string, sec: string, date: string, holder: string, type: "SAFE" | "NOTE"): Json => ({
  object_type: "TX_CONVERTIBLE_ISSUANCE", id, date, security_id: sec, custom_id: sec.toUpperCase(), stakeholder_id: holder, convertible_type: type,
  investment_amount: { amount: "100000", currency: "USD" }, seniority: 1, security_law_exemptions: [],
  conversion_triggers: [
    {
      type: "AUTOMATIC_ON_CONDITION", trigger_id: "financing", trigger_condition: "An equity financing.",
      conversion_right: {
        type: "CONVERTIBLE_CONVERSION_RIGHT", converts_to_future_round: true,
        conversion_mechanism:
          type === "SAFE"
            ? { type: "SAFE_CONVERSION", conversion_mfn: false, exit_multiple: { numerator: "1", denominator: "1" }, conversion_timing: "POST_MONEY", conversion_valuation_cap: { amount: "12000000", currency: "USD" } }
            : {
                type: "CONVERTIBLE_NOTE_CONVERSION", interest_rates: [{ rate: "0.06", accrual_start_date: "2025-06-01" }], day_count_convention: "ACTUAL_365",
                interest_payout: "DEFERRED", interest_accrual_period: "DAILY", compounding_type: "SIMPLE", conversion_discount: "0.20", exit_multiple: { numerator: "1", denominator: "1" },
              },
      },
    },
  ],
});

/** Trust V's SAFE or note, transferred whole to Fund U. */
const transferred = (type: "SAFE" | "NOTE"): Json[] => [
  add("tx-34", issued("tx-x1", "from", "2025-06-01", "trust_v", type)),
  add("tx-x1", { object_type: "TX_CONVERTIBLE_TRANSFER", id: "tx-x2", date: "2025-07-01", security_id: "from", amount: { amount: "100000", currency: "USD" }, resulting_security_ids: ["to"] }),
  add("tx-x2", issued("tx-x3", "to", "2025-07-01", "fund_u", type)),
];

describe("a transfer that doesn't say where its shares went (O5)", () => {
  const transfers: [string, Json[], string, string][] = [
    ["stock", [], "tx-33", "tx-33: it transfers 300,000 of ps-t1, but names no security they went to"],
    ["a SAFE", transferred("SAFE"), "tx-x2", "tx-x2: it transfers $100,000 of from, but names no security it went to"],
    ["a note", transferred("NOTE"), "tx-x2", "tx-x2: it transfers $100,000 of from, but names no security it went to"],
  ];

  describe.each(transfers)("of %s", (_, change, tx, words) => {
    const both = (step: Json, expected: Json) => {
      const files = applyPackageChange(QUILLFERN, [...change, step]);
      expect(refusal(() => readOcf(files))).toEqual(expected);
      expect(refusal(() => readOcfLedger(files))).toEqual(expected);
    };

    it("is read as the package has it", () => {
      expect(() => readOcf(applyPackageChange(QUILLFERN, change))).not.toThrow();
    });
    it("is refused with an empty list", () => {
      both(set(`${tx}.resulting_security_ids`, []), { refusal: "malformed", term: "quantities_dont_reconcile", on: tx, message: words });
    });
    it("is refused with no list", () => {
      both(remove(`${tx}.resulting_security_ids`), { refusal: "malformed", term: "missing_field", on: tx, message: `${tx} has no resulting_security_ids, which OCF requires` });
    });
    it("is refused naming a security the package doesn't have", () => {
      both(set(`${tx}.resulting_security_ids`, ["nowhere"]), { refusal: "malformed", term: "unknown_security", on: tx, message: `${tx} names nowhere, which no issuance in the package creates` });
    });
  });
});

// ---------- O27: what the history needs of the package, and readOcf doesn't ----------

describe("the securities a transaction names (O27, 12g)", () => {
  const WARRANT = fixturePackage("history-03-read", "warrant-exercised-in-part.json", "ocf-12-ledger");
  const STOCK_CONVERSION = fixturePackage("history-04-refused", "stock-conversion.json", "ocf-12-ledger");
  const transactions: [string, OcfFile[], string, string, string][] = [
    [
      "a SAFE's conversion", QUILLFERN, "tx-13", "conversion_in_part",
      "tx-13, on Aug 1, 2022, converts Angel S's SAFE, but names no security it became, and spillpoint's ledger converts a SAFE or note whole into one lot (L13).",
    ],
    [
      "an option's exercise", QUILLFERN, "tx-17", "results_dont_add_up",
      "tx-17, on Apr 15, 2023, exercises 50,000 of Employee E's options, but names no stock they became, and spillpoint's ledger turns exactly the options exercised into stock (L5).",
    ],
    [
      "a warrant's exercise", WARRANT, "tx-w2", "results_dont_add_up",
      "tx-w2, on Mar 1, 2024, exercises Seed Fund T's warrant for common, but names no stock it became, and spillpoint's ledger turns a warrant into its own class's shares (L5).",
    ],
    [
      "a stock conversion", STOCK_CONVERSION, "tx-r1", "stock_conversion",
      "tx-r1, on Jun 1, 2025, converts Fund U's 300,000 Seed Preferred, and spillpoint's ledger doesn't hold stock converting outside a sale or a round (L19).",
    ],
  ];

  describe.each(transactions)("%s", (_, base, tx, term, words) => {
    it("is refused with no list, and naming a security the package doesn't have", () => {
      expect(historyRefusal([remove(`${tx}.resulting_security_ids`)], base)).toEqual({
        refusal: "malformed", term: "missing_field", on: tx, message: `${tx} has no resulting_security_ids, which OCF requires`,
      });
      expect(historyRefusal([set(`${tx}.resulting_security_ids`, ["nowhere"])], base)).toEqual({
        refusal: "malformed", term: "unknown_security", on: tx, message: `${tx} names nowhere, which no stock issuance in the package creates`,
      });
    });
    it("is refused with an empty list, which OCF allows, in words", () => {
      expect(historyRefusal([set(`${tx}.resulting_security_ids`, [])], base)).toEqual({ refusal: "history", term, on: tx, message: words });
    });
  });

  it("refuses a stock issuance whose own security no longer has the id a transaction names", () => {
    expect(historyRefusal([set("tx-14.security_id", "nowhere")])).toEqual({
      refusal: "malformed", term: "unknown_security", on: "tx-13", message: "tx-13 names ps-s1, which no stock issuance in the package creates",
    });
  });

  it("refuses a result of another kind, and one named twice", () => {
    expect(historyRefusal([set("tx-13.resulting_security_ids", ["opt-d1"])])).toMatchObject({ term: "unknown_security", on: "tx-13" });
    expect(historyRefusal([set("tx-17.resulting_security_ids", ["cs-e1", "cs-e1"])])).toEqual({
      refusal: "malformed", term: "bad_value", on: "tx-17", message: "tx-17 names cs-e1 twice among the securities it became",
    });
  });

  it("says a transfer of options names none, which readOcf reads", () => {
    const base = fixturePackage("history-04-refused", "option-transfer.json", "ocf-12-ledger");
    expect(historyRefusal([set("tx-r1.resulting_security_ids", [])], base)).toEqual({
      refusal: "malformed", term: "bad_value", on: "tx-r1", message: "tx-r1: it transfers 50,000 of opt-d1, but names no security they went to",
    });
  });
});

describe("a field the history needs is refused in words (O27, 12g)", () => {
  const authorized: Json = { object_type: "TX_STOCK_CLASS_AUTHORIZED_SHARES_ADJUSTMENT", id: "tx-au1", date: "2024-04-15", stock_class_id: "common", new_shares_authorized: "40000000" };
  const { new_shares_authorized: _new, ...unsaid } = authorized;
  const refused: [string, Json[], string, string, string][] = [
    ["a plan with no name", [remove("plan.plan_name")], "missing_field", "plan", "plan has no plan_name, which OCF requires"],
    ["a plan with an empty name", [set("plan.plan_name", "")], "bad_value", "plan", "plan's plan_name is empty, where OCF writes text"],
    ["an approval date that isn't one", [set("plan.board_approval_date", "Oct 1")], "bad_value", "plan", "plan's board_approval_date, \"Oct 1\", isn't a date written YYYY-MM-DD"],
    ["a repurchase with no price", [remove("tx-23.price")], "missing_field", "tx-23", "tx-23 has no price, which OCF requires"],
    ["a repurchase whose price is empty", [set("tx-23.price.amount", "")], "bad_value", "tx-23", "tx-23's price.amount is empty, where OCF writes a number"],
    ["authorized shares that aren't a number", [set("common.initial_shares_authorized", "many")], "bad_value", "common", "common's initial_shares_authorized, \"many\", isn't a number written as OCF writes one"],
    ["authorized shares adjusted to nothing", [add("tx-25", unsaid)], "missing_field", "tx-au1", "tx-au1 has no new_shares_authorized, which OCF requires"],
    ["authorized shares adjusted to an empty number", [add("tx-25", { ...authorized, new_shares_authorized: "" })], "bad_value", "tx-au1", "tx-au1's new_shares_authorized is empty, where OCF writes a number"],
    ["a company's formation date that isn't one", [set("issuer-quillfern.formation_date", "2021")], "bad_value", "issuer-quillfern", "issuer-quillfern's formation_date, \"2021\", isn't a date written YYYY-MM-DD"],
    [
      "a purchase at $0 with no amount paid", [set("tx-12.share_price.amount", "0")], "missing_field", "tx-12",
      "tx-12 issues 2,500,000 Seed Preferred at $0 a share and gives no cost_basis, so nothing says what was paid for them",
    ],
  ];

  it.each(refused)("%s", (_name, change, term, on, message) => {
    expect(historyRefusal(change)).toEqual({ refusal: "malformed", term, on, message });
  });
});

describe("a field the history can do without is read as not given (O22, 12g)", () => {
  const original = readOcfLedger(QUILLFERN);

  it.each([["left out", remove("common.initial_shares_authorized")], ["empty", set("common.initial_shares_authorized", "")], ["UNLIMITED", set("common.initial_shares_authorized", "UNLIMITED")], ["NOT APPLICABLE", set("common.initial_shares_authorized", "NOT APPLICABLE")]])(
    "a class's authorized shares, %s: the company gives none, and no_authorized says so",
    (_, step) => {
      const r = history([step]);
      expect((r.ledger.company as Json).authorized).toEqual([]);
      const without = (x: OcfLedgerImport) => buildLedger(x.ledger).flatMap((t) => t.warnings).filter((w) => w.code === "no_authorized");
      expect(without(original)).toEqual([]);
      expect(without(r)).toHaveLength(1);
      expect({ ...r.ledger, company: null }).toEqual({ ...original.ledger, company: null });
    },
  );

  it.each([["empty", [set("tx-12.cost_basis", { amount: "", currency: "USD" })]], ["with no amount", [set("tx-12.cost_basis", { currency: "USD" })]], ["null", [set("tx-12.cost_basis", null)]]])(
    "a purchase's cost_basis, %s: its amount is worked out, as with none",
    (_, change) => {
      const r = history(change);
      expect(r.ledger).toEqual(original.ledger);
      expect(r.report.notes).toEqual(original.report.notes);
    },
  );

  it("an empty approval date: the plan's adoption is dated by the next thing that says", () => {
    const stockholders = history([set("plan.board_approval_date", ""), set("plan.stockholder_approval_date", "2021-09-15")]);
    expect(event(stockholders, "plan").date).toBe("2021-09-15");
    expect(stockholders.report.notes).toContainEqual({ code: "plan_adoption_dated", subject: "plan", field: "stockholder_approval_date" });
    const neither = history([set("plan.board_approval_date", "")]);
    expect(neither.ledger).toEqual(history([remove("plan.board_approval_date")]).ledger);
    expect(codes(neither, "plan")).toContain("plan_adoption_dated");
  });

  it("the company's name, state and formation date, empty: the record has none", () => {
    const r = history([set("issuer-quillfern.legal_name", ""), set("issuer-quillfern.formation_date", ""), set("issuer-quillfern.country_subdivision_of_formation", "")]);
    expect(r.ledger.company).toMatchObject({ legal_name: null, incorporated: null, state: null });
    expect({ ...r.ledger, company: null }).toEqual({ ...original.ledger, company: null });
  });

  it("an empty field says nothing an export would ask, so it isn't one of the export answers", () => {
    const was = original.export_answers.filter((a) => a.field === "legal_name" || a.field === "initial_shares_authorized");
    const r = history([set("common.initial_shares_authorized", "")]);
    expect(r.export_answers.every((a) => a.value !== "" && a.value != null)).toBe(true);
    expect(was.every((a) => a.value !== "")).toBe(true);
  });
});

// ---------- O22: what OCF lets a class leave out, asked ----------

describe("a price or a conversion price a class doesn't give is a blank (O22, 12g)", () => {
  const OWN = fixturePackage("history-03-read", "series-of-its-own.json", "ocf-12-ledger");

  it("a series of its own's issue price: null in its conversion, and asked", () => {
    const r = history([remove("seed_safes.price_per_share")], OWN);
    expect(r.to_fill).toEqual([{ security: "seed_safes", field: "original_issue_price" }]);
    const own = (event(r, "seed").conversions as Json[])[0]!.series as Json;
    expect(own.original_issue_price).toBeNull();
    own.original_issue_price = "0.96";
    expect(r.ledger).toEqual(readOcfLedger(OWN).ledger);
    expect(() => buildLedger(r.ledger)).not.toThrow();
  });

  it("the price of a series with purchases is theirs, so it isn't asked", () => {
    const r = history([remove("seed.price_per_share")]);
    expect(r.to_fill).toEqual([]);
    expect(event(r, "seed").price_per_share).toBe("1.20");
    expect(codes(r, "seed")).toContain("round_price_from_purchases");
  });

  // Case 12's Series A closing lowers the Seed's conversion price, which a class with no conversion right can't have.
  const seedAlone = [remove("tx-29")];
  it("a conversion price: asked, with nothing null in the ledger, whose round converts at its issue price (L13)", () => {
    const r = history([...seedAlone, remove("seed.conversion_rights")]);
    expect(r.to_fill).toEqual([{ security: "seed", field: "conversion_price" }]);
    expect(event(r, "seed")).toEqual(event(history(seedAlone), "seed"));
    expect(buildLedger(r.ledger)).toEqual(buildLedger(history(seedAlone).ledger));
    const blank = readOcf(quillfern([...seedAlone, remove("seed.conversion_rights")])).to_fill;
    expect(blank).toEqual([{ security: "seed", field: "conversion_price" }]);
  });

  it("both of a series of its own's", () => {
    const r = history([remove("seed_safes.price_per_share"), remove("seed_safes.conversion_rights")], OWN);
    expect(r.to_fill).toEqual([{ security: "seed_safes", field: "original_issue_price" }, { security: "seed_safes", field: "conversion_price" }]);
  });
});

// ---------- a list with nothing in it, in words ----------

describe("no message has a list or a date that came out empty (12g)", () => {
  it("a second plan with an empty approval date is said by its first transaction, or the package's date", () => {
    const base = fixturePackage("history-04-refused", "several-plans.json", "ocf-12-ledger");
    const dated = historyRefusal([], base);
    const undated = historyRefusal([set("plan-2023.board_approval_date", "")], base);
    expect(dated).toMatchObject({ refusal: "history", term: "several_plans", on: "plan-2023" });
    expect(undated).toMatchObject({ refusal: "history", term: "several_plans", on: "plan-2023" });
    expect(undated.message).toBe(dated.message.replace("Jan 1, 2023", "Dec 31, 2025"));
  });

  it("a SAFE converted in part, with no result, still says its balance", () => {
    const base = fixturePackage("history-04-refused", "conversion-in-part.json", "ocf-12-ledger");
    const tx = (base.flatMap((f) => ((f.content as Json).items ?? []) as Json[])).find((o) => o.object_type === "TX_CONVERTIBLE_CONVERSION" && (o.resulting_security_ids.length > 1 || o.balance_security_id))!;
    const { message } = historyRefusal([set(`${tx.id}.resulting_security_ids`, [])], base);
    expect(message).not.toMatch(/, ,|undefined|NaN/);
    expect(message).toContain("but names no security it became");
  });

  // Each of these reads as a cap table and, until 12g, stopped its history with an error of spillpoint's own.
  it("more of a series of its own, sold later, is refused: only a round's series has a later closing (L12)", () => {
    const base = fixturePackage("history-03-read", "series-of-its-own.json", "ocf-12-ledger");
    const bought = {
      object_type: "TX_STOCK_ISSUANCE", id: "tx-l1", date: "2022-09-01", security_id: "l1", custom_id: "L1", stakeholder_id: "trust_v", stock_class_id: "seed_safes",
      share_price: { amount: "0.96", currency: "USD" }, quantity: "100000", security_law_exemptions: [], stock_legend_ids: [],
    };
    expect(historyRefusal([add("tx-15", bought)], base)).toEqual({
      refusal: "history", term: "round_unclear", on: "tx-l1",
      message:
        "tx-l1, on Sep 1, 2022, issues Trust V 100,000 Seed Preferred (from SAFEs), first issued only by conversion, in the Seed Preferred round, " +
        "and spillpoint's ledger sells more of a round only in the series its purchases bought (L12).",
    });
  });

  it("a warrant for a series before any of it is issued is refused", () => {
    const base = fixturePackage("history-03-read", "warrant-exercised-in-part.json", "ocf-12-ledger");
    expect(historyRefusal([set("tx-w1.exercise_triggers[0].conversion_right.converts_to_stock_class_id", "series_a")], base)).toEqual({
      refusal: "history", term: "ledger_refused", on: "tx-w1",
      message:
        "tx-w1, on Jan 10, 2023, issues Seed Fund T a warrant for Series A Preferred, none of which had been issued yet, " +
        "and spillpoint's ledger holds a warrant only for common or a series already issued (O23).",
    });
  });

  it("two issuances with one security id, of different kinds, and a note named as a class is, are refused", () => {
    const warrant = fixturePackage("history-03-read", "warrant-exercised-in-part.json", "ocf-12-ledger");
    expect(historyRefusal([set("tx-30.security_id", "wt-t1")], warrant)).toEqual({
      refusal: "malformed", term: "duplicate_security", on: "tx-30", message: "tx-30 issues wt-t1, which another issuance already issued",
    });
    const note = fixturePackage("history-03-read", "note.json", "ocf-12-ledger");
    expect(historyRefusal([set("tx-n1.security_id", "common")], note)).toEqual({
      refusal: "malformed", term: "duplicate_id", on: "tx-n1", message: "tx-n1 issues common, which is a stock class's id",
    });
  });

  it("transfers that go round to a security already transferred end, refused or read", () => {
    const [issue, transfer, to] = transferred("SAFE");
    const back = add("tx-x3", { ...transfer!.object, id: "tx-x4", date: "2025-08-01", security_id: "to", resulting_security_ids: ["from"] });
    expect(sweepOutcome(applyPackageChange(QUILLFERN, [issue!, transfer!, to!, back])).wrong).toBeNull();
  });
});
