// 12g (O5, O22, O27): on a package readOcf reads, readOcfLedger gives a ledger, or refuses with a HistoryRefusal, or
// with an ImportRefusal where the history needs something of the package that its cap table doesn't.
//
// - **The sweep:** each field of each kind of object in case 12's, case 11's and Larkspur's packages, once, left out,
//   emptied, or naming nothing the package has. `scripts/history-sweep.ts` tries every object's, locally.
// - **A transfer's results add up to what it moves,** of stock, options, a warrant, a SAFE and a note: short, with an empty
//   list, no list, a security the package doesn't have or of another kind, and one named twice. An option's stay in its
//   plan, and a warrant's price moves with it. A reissuance's results and a consolidation's sources are named once too.
// - **A plan's stock draws on its pool once,** when the plan first issues it, whatever its later certificates name (O6).
// - **What the history needs, field by field:** refused in words, left out, or left blank to be asked.
// - **A list with nothing in it, in words.**

import { describe, expect, it } from "vitest";

import { HistoryRefusal, ImportRefusal, buildLedger, ledgerAsOf, readOcf, readOcfLedger } from "../src/index.ts";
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

// ---------- O5: a transfer's results ----------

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

/** A warrant for common, as a package issues one. */
const warrant = (id: string, sec: string, date: string, holder: string, shares: string): Json => ({
  object_type: "TX_WARRANT_ISSUANCE", id, date, security_id: sec, custom_id: sec.toUpperCase(), stakeholder_id: holder, quantity: shares,
  exercise_price: { amount: "1.00", currency: "USD" }, purchase_price: { amount: "0", currency: "USD" }, security_law_exemptions: [],
  exercise_triggers: [
    {
      type: "ELECTIVE_AT_WILL", trigger_id: "at-will",
      conversion_right: { type: "WARRANT_CONVERSION_RIGHT", converts_to_stock_class_id: "common", conversion_mechanism: { type: "FIXED_AMOUNT_CONVERSION", converts_to_quantity: shares } },
    },
  ],
});

/** Trust V's warrant for 100,000 common, transferred whole to Fund U. */
const WARRANT_TRANSFERRED = applyPackageChange(QUILLFERN, [
  add("tx-34", warrant("tx-x1", "from", "2025-06-01", "trust_v", "100000")),
  add("tx-x1", { object_type: "TX_WARRANT_TRANSFER", id: "tx-x2", date: "2025-07-01", security_id: "from", quantity: "100000", resulting_security_ids: ["to"] }),
  add("tx-x2", warrant("tx-x3", "to", "2025-07-01", "fund_u", "100000")),
]);
/** A result's own shares, cut: a warrant's quantity is its conversion's too (O7). */
const holding = (tx: string, shares: string): Json[] => [
  set(`${tx}.quantity`, shares),
  set(`${tx}.exercise_triggers.0.conversion_right.conversion_mechanism.converts_to_quantity`, shares),
];
/** case 12's package with 50,000 of Employee D's options transferred to Trust V. */
const OPTIONS_TRANSFERRED = fixturePackage("history-04-refused", "option-transfer.json", "ocf-12-ledger");

describe("a transfer's results add up to what it moves (O5)", () => {
  interface Transfer {
    base: OcfFile[];
    /** The transfer, its result, and the kind of issuance its result should be. */
    tx: string;
    result: string;
    kind: string;
    /** What it moves, as a refusal says it, and how its words end where it names none. */
    moves: string;
    none: string;
    /** Its result with less than it moved, and how the refusal says that. */
    short: Json[];
    holds: string;
    /** Its result with half of it, which its list could name twice to seem whole. */
    half: Json[];
  }
  const convertible = (type: "SAFE" | "NOTE"): Transfer => ({
    base: applyPackageChange(QUILLFERN, transferred(type)), tx: "tx-x2", result: "to", kind: "SAFE or note", moves: "$100,000 of from", none: "it went to",
    short: [set("tx-x3.investment_amount.amount", "90000")], holds: "is $90,000",
    half: [set("tx-x3.investment_amount.amount", "50000")],
  });
  const transfers: [string, Transfer][] = [
    [
      "stock",
      {
        base: QUILLFERN, tx: "tx-33", result: "ps-u1", kind: "stock", moves: "300,000 of ps-t1", none: "they went to",
        short: [set("tx-34.quantity", "299000")], holds: "holds 299,000", half: [set("tx-34.quantity", "150000")],
      },
    ],
    [
      "options",
      {
        base: OPTIONS_TRANSFERRED, tx: "tx-r1", result: "opt-v0", kind: "option", moves: "50,000 options of opt-d1", none: "they went to",
        short: [set("tx-r2.quantity", "49000")], holds: "holds 49,000", half: [set("tx-r2.quantity", "25000")],
      },
    ],
    [
      "a warrant",
      {
        base: WARRANT_TRANSFERRED, tx: "tx-x2", result: "to", kind: "warrant", moves: "100,000 warrants of from", none: "they went to",
        short: holding("tx-x3", "99000"), holds: "holds 99,000", half: holding("tx-x3", "50000"),
      },
    ],
    ["a SAFE", convertible("SAFE")],
    ["a note", convertible("NOTE")],
  ];

  describe.each(transfers)("of %s", (_, t) => {
    /** Refused by readOcf, so by readOcfLedger too, on the transfer, in the same words. */
    const refused = (steps: Json[], term: string, message: string) => {
      const files = applyPackageChange(t.base, steps);
      const expected = { refusal: "malformed", term, on: t.tx, message };
      expect(refusal(() => readOcf(files))).toEqual(expected);
      expect(refusal(() => readOcfLedger(files))).toEqual(expected);
    };
    const results = (...named: string[]) => set(`${t.tx}.resulting_security_ids`, named);

    it("is read as the package has it", () => {
      expect(() => readOcf(t.base)).not.toThrow();
    });
    it("is refused with a result that holds less", () => {
      refused(t.short, "quantities_dont_reconcile", `${t.tx}: it transfers ${t.moves}, but its result, ${t.result}, ${t.holds}`);
    });
    it("is refused with an empty list", () => {
      refused([results()], "quantities_dont_reconcile", `${t.tx}: it transfers ${t.moves}, but names no security ${t.none}`);
    });
    it("is refused with no list", () => {
      refused([remove(`${t.tx}.resulting_security_ids`)], "missing_field", `${t.tx} has no resulting_security_ids, which OCF requires`);
    });
    it("is refused naming a security the package doesn't have, or one of another kind", () => {
      const other = t.kind === "stock" ? "opt-d1" : "cs-a1";
      for (const sec of ["nowhere", other]) refused([results(sec)], "unknown_security", `${t.tx} names ${sec}, which no ${t.kind} issuance in the package creates`);
    });
    it("is refused naming a result twice, whole or with half", () => {
      const words = `${t.tx}: it transfers ${t.moves}, but names ${t.result} twice among the securities ${t.none}`;
      refused([results(t.result, t.result)], "quantities_dont_reconcile", words);
      refused([...t.half, results(t.result, t.result)], "quantities_dont_reconcile", words);
    });
  });

  it("refuses a warrant's result that's for another class, as stock's in another class is", () => {
    const files = applyPackageChange(WARRANT_TRANSFERRED, [set("tx-x3.exercise_triggers.0.conversion_right.converts_to_stock_class_id", "seed")]);
    expect(refusal(() => readOcf(files))).toEqual({
      refusal: "malformed", term: "quantities_dont_reconcile", on: "tx-x2", message: "tx-x2: it transfers 100,000 warrants of from, for common, but its result, to, is for seed",
    });
    // One for a class the package doesn't have is refused on its own issuance, as any warrant for one is (O7).
    for (const cls of ["nowhere", ""]) {
      const unknown = applyPackageChange(WARRANT_TRANSFERRED, [set("tx-x3.exercise_triggers.0.conversion_right.converts_to_stock_class_id", cls)]);
      expect(refusal(() => readOcf(unknown))).toMatchObject({ term: "unknown_stock_class", on: "tx-x3" });
    }
  });

  it("adds up two results, and a transfer's balance is still what's left", () => {
    const two = [
      set("tx-r1.resulting_security_ids", ["opt-v0", "opt-u0"]), set("tx-r2.quantity", "30000"),
      add("tx-r2", { ...((OPTIONS_TRANSFERRED.flatMap((f) => (f.content as Json).items ?? []) as Json[]).find((o) => o.id === "tx-r2")!), id: "tx-r9", security_id: "opt-u0", custom_id: "OPT-U0", stakeholder_id: "fund_u", quantity: "20000" }),
    ];
    const at = (files: OcfFile[]) => (readOcf(files).cap_table.positions as Json[]).filter((p) => p.holder === "trust_v" || p.holder === "fund_u").filter((p) => String(p.security).startsWith("options"));
    expect(at(applyPackageChange(OPTIONS_TRANSFERRED, two)).map((p) => [p.holder, p.shares])).toEqual(expect.arrayContaining([["trust_v", 30000], ["fund_u", 20000]]));
    expect(refusal(() => readOcf(applyPackageChange(OPTIONS_TRANSFERRED, [...two, set("tx-r9.quantity", "19000")])))).toMatchObject({
      term: "quantities_dont_reconcile", message: "tx-r1: it transfers 50,000 options of opt-d1, but its results, opt-v0 and opt-u0, hold 49,000",
    });
  });

  it("says RSUs where they're what moved", () => {
    const grants = (OPTIONS_TRANSFERRED.flatMap((f) => (f.content as Json).items ?? []) as Json[]).filter((o) => /^opt-(d1|d1b|v0)/.test(String(o.security_id)) && o.object_type === "TX_EQUITY_COMPENSATION_ISSUANCE");
    expect(grants).toHaveLength(3);
    const files = applyPackageChange(OPTIONS_TRANSFERRED, [...grants.flatMap((g) => [set(`${g.id}.compensation_type`, "RSU"), remove(`${g.id}.exercise_price`)]), set("tx-r1.resulting_security_ids", [])]);
    expect(refusal(() => readOcf(files)).message).toBe("tx-r1: it transfers 50,000 RSUs of opt-d1, but names no security they went to");
  });

  // Another exercise price is a price, not a count, so the shares still add up. The ledger's transfer keeps its lot's.
  it("reads a result at another exercise price, whose history is refused where it moves", () => {
    const price = { amount: "0.50", currency: "USD" };
    const options = applyPackageChange(OPTIONS_TRANSFERRED, [set("tx-r2.exercise_price", price)]);
    expect(readOcf(options).cap_table.positions).toContainEqual({ holder: "trust_v", security: "options_0.5", shares: 50000 });
    expect(refusal(() => readOcfLedger(options))).toMatchObject({ refusal: "history", term: "option_transfer", on: "tx-r1" });

    const words = {
      refusal: "history", term: "ledger_refused", on: "tx-x2",
      message: "tx-x2, on Jul 1, 2025, transfers from to to at another exercise price, and spillpoint's ledger keeps a warrant's price when it moves (L9).",
    };
    const warrants = applyPackageChange(WARRANT_TRANSFERRED, [set("tx-x3.exercise_price", price)]);
    expect(readOcf(warrants).cap_table.positions).toContainEqual({ holder: "fund_u", security: "warrants_common_0.5", shares: 100000 });
    expect(refusal(() => readOcfLedger(warrants))).toMatchObject(words);
    // Cancelled before the package's date, both last tables have no warrant, but the ledger's had the old price until then.
    const cancelled = add("tx-x3", { object_type: "TX_WARRANT_CANCELLATION", id: "tx-x4", date: "2025-08-01", security_id: "to", quantity: "100000", reason_text: "Given up." });
    expect(refusal(() => readOcfLedger(applyPackageChange(warrants, [cancelled])))).toMatchObject(words);
    // The same price written another way is the same price.
    for (const same of ["1.0", "1"]) {
      expect(event(readOcfLedger(applyPackageChange(WARRANT_TRANSFERRED, [set("tx-x3.exercise_price.amount", same)])), "tx-x2")).toMatchObject({ type: "transfer", lot: "from", new_lot: "to" });
    }
  });

  // As a balance does (O5). Under no plan, the 50,000 would have gone back to the plan's pool.
  it("keeps an option's transfer in its plan", () => {
    const refused = (steps: Json[], from: string, to: string) => {
      const files = applyPackageChange(OPTIONS_TRANSFERRED, steps);
      const expected = {
        refusal: "malformed", term: "quantities_dont_reconcile", on: "tx-r1",
        message: `tx-r1: it transfers 50,000 options of opt-d1, ${from}, but its result, opt-v0, is ${to}`,
      };
      expect(refusal(() => readOcf(files))).toEqual(expected);
      expect(refusal(() => readOcfLedger(files))).toEqual(expected);
    };
    const second = add("plan", { object_type: "STOCK_PLAN", id: "plan-2", plan_name: "2023 Stock Plan", initial_shares_reserved: "500000", stock_class_ids: ["common"] }, "StockPlans.ocf.json");
    refused([remove("tx-r2.stock_plan_id")], "under plan", "under no plan");
    refused([second, set("tx-r2.stock_plan_id", "plan-2")], "under plan", "under plan-2");
    // From outside a plan into one, the plan's pool would shrink by them.
    const d = (OPTIONS_TRANSFERRED.flatMap((f) => (f.content as Json).items ?? []) as Json[]).filter((o) => o.stock_plan_id != null && /^opt-d1/.test(String(o.security_id)));
    const outside = d.map((o) => remove(`${o.id}.stock_plan_id`));
    refused(outside, "under no plan", "under plan");
    // Outside a plan all along, it reads: OCF allows options with no plan, and they draw on no pool.
    expect(() => readOcf(applyPackageChange(OPTIONS_TRANSFERRED, [...outside, remove("tx-r2.stock_plan_id")]))).not.toThrow();
    // A plan the package doesn't have is refused where the result is issued, as for any grant.
    expect(refusal(() => readOcf(applyPackageChange(OPTIONS_TRANSFERRED, [set("tx-r2.stock_plan_id", "nowhere")])))).toMatchObject({ term: "unknown_stock_plan", on: "tx-r2" });
  });

  it("can't add up a warrant that gives no number of shares, but its list is still needed (O7)", () => {
    // A warrant for 5% of the company: spillpoint reads none, and refuses one only if it's still outstanding.
    const percent = (id: string): Json[] => [
      remove(`${id}.quantity`),
      set(`${id}.exercise_triggers.0.conversion_right.conversion_mechanism`, { type: "FIXED_PERCENT_OF_CAPITALIZATION_CONVERSION", converts_to_percent: "0.05" }),
    ];
    const cancelled = [add("tx-x3", { object_type: "TX_WARRANT_RETRACTION", id: "tx-x4", date: "2025-08-01", security_id: "to", reason_text: "Never signed." })];
    const base = [...percent("tx-x1"), ...percent("tx-x3"), set("tx-x2.balance_security_id", "rest"), add("tx-x3", { ...warrant("tx-x5", "rest", "2025-07-01", "trust_v", "1") }), ...cancelled];
    expect(() => readOcf(applyPackageChange(WARRANT_TRANSFERRED, base))).not.toThrow();
    expect(refusal(() => readOcf(applyPackageChange(WARRANT_TRANSFERRED, [...base, set("tx-x2.resulting_security_ids", [])])))).toMatchObject({
      term: "quantities_dont_reconcile", message: "tx-x2: it transfers 100,000 warrants of from, but names no security they went to",
    });
    expect(refusal(() => readOcf(applyPackageChange(WARRANT_TRANSFERRED, base.filter((c) => c !== cancelled[0]))))).toMatchObject({ refusal: "unsupported", term: "warrant_mechanism" });
  });
});

// ---------- O27: what the history needs of the package, and readOcf doesn't ----------

describe("a reissuance's results and a consolidation's sources, each named once (O5, 12g)", () => {
  const FUND_U = (QUILLFERN.flatMap((f) => (f.content as Json).items ?? []) as Json[]).find((o) => o.object_type === "TX_STOCK_ISSUANCE" && o.security_id === "ps-u1")!;
  /** Fund U's 300,000 Seed on another certificate, on Dec 1, 2025. */
  const certificate = (id: string, sec: string, shares: string): Json => ({ ...FUND_U, id, date: "2025-12-01", security_id: sec, custom_id: sec.toUpperCase(), quantity: shares });
  const reissued = (named: string[], ...shares: string[]) =>
    applyPackageChange(QUILLFERN, [
      add("tx-34", { object_type: "TX_STOCK_REISSUANCE", id: "tx-y1", date: "2025-12-01", security_id: "ps-u1", resulting_security_ids: named, reason_text: "New certificates." }),
      ...shares.map((q, i) => add("tx-y1", certificate(`tx-y${i + 2}`, `ps-u${i + 2}`, q))),
    ]);
  /** Those two certificates of 150,000 joined into one. */
  const joined = (sources: string[], shares: string) =>
    applyPackageChange(reissued(["ps-u2", "ps-u3"], "150000", "150000"), [
      add("tx-y2", { object_type: "TX_STOCK_CONSOLIDATION", id: "tx-z1", date: "2025-12-02", security_ids: sources, resulting_security_id: "ps-u9" }),
      add("tx-z1", { ...certificate("tx-z2", "ps-u9", shares), date: "2025-12-02" }),
    ]);
  const seed = (files: OcfFile[]) => (readOcf(files).cap_table.positions as Json[]).find((p) => p.holder === "fund_u" && p.security === "seed")!.shares;
  const refused = (files: OcfFile[], on: string, message: string) => {
    const expected = { refusal: "malformed", term: "quantities_dont_reconcile", on, message };
    expect(refusal(() => readOcf(files))).toEqual(expected);
    expect(refusal(() => readOcfLedger(files))).toEqual(expected);
  };

  it("reads each named once, the shares unchanged", () => {
    expect(seed(QUILLFERN)).toBe(300000);
    expect(seed(reissued(["ps-u2", "ps-u3"], "150000", "150000"))).toBe(300000);
    expect(seed(joined(["ps-u2", "ps-u3"], "300000"))).toBe(300000);
  });
  it("refuses a reissuance that names a result twice, which would lose half its shares", () => {
    refused(reissued(["ps-u2", "ps-u2"], "150000"), "tx-y1", "tx-y1: it reissues ps-u1, but names ps-u2 twice among the securities it became");
  });
  it("refuses a consolidation that names a source twice, which would make shares", () => {
    refused(joined(["ps-u2", "ps-u3", "ps-u3"], "450000"), "tx-z1", "tx-z1: it names ps-u3 twice among the securities it joins");
  });
});

describe("a plan's stock draws on its pool once, when the plan first issues it (O6, 12g)", () => {
  const COMMON = (QUILLFERN.flatMap((f) => (f.content as Json).items ?? []) as Json[]).find((o) => o.object_type === "TX_STOCK_ISSUANCE" && o.stock_class_id === "common")!;
  /** A certificate of common, naming the plan or no plan. */
  const certificate = (id: string, sec: string, shares: string, date: string, plan: boolean, holder = "founder_a"): Json => ({
    ...COMMON, id, date, security_id: sec, custom_id: sec.toUpperCase(), quantity: shares, stakeholder_id: holder, ...(plan ? { stock_plan_id: "plan" } : {}),
  });
  /** What's done to certificate cs-p1 on Jul 1, 2025. */
  const done = (type: string, fields: Json): Json => ({ object_type: `TX_STOCK_${type}`, id: "tx-p2", date: "2025-07-01", security_id: "cs-p1", ...fields });
  /** Case 12's package with these after its last transaction, in this order. */
  const then = (...objects: Json[]) => applyPackageChange(QUILLFERN, objects.map((o, i) => add(i === 0 ? "tx-34" : objects[i - 1]!.id, o)));
  const pool = (files: OcfFile[]) => (readOcf(files).cap_table as Json).unissued_pool;
  /** The history's own pool as of the package's date, and how many events it has. */
  const read = (files: OcfFile[]) => {
    const r = readOcfLedger(files);
    return { events: (r.ledger.events as Json[]).length, pool: ledgerAsOf(r.ledger, r.as_of).capTable.unissuedPool.toNumber(), returned: r.report.notes.some((n) => n.code === "plan_stock_returned") };
  };
  // Quillfern's pool is 1,950,000 of its plan's shares, and its history 22 events.
  const ISSUED = certificate("tx-p1", "cs-p1", "10000", "2025-06-01", true);
  const JUL = "2025-07-01";
  const reissuance = (plan: boolean) => [
    done("REISSUANCE", { resulting_security_ids: ["cs-p2", "cs-p3"] }),
    certificate("tx-p3", "cs-p2", "7000", JUL, plan), certificate("tx-p4", "cs-p3", "3000", JUL, plan),
  ];

  it("Quillfern's plan issues 10,000 shares, and its pool is 10,000 less", () => {
    expect(pool(QUILLFERN)).toBe(1950000);
    expect(pool(then(ISSUED))).toBe(1940000);
    expect(read(then(ISSUED))).toEqual({ events: 23, pool: 1940000, returned: false });
  });

  describe.each([["naming the plan", true], ["naming no plan", false]])("then each, its new certificates %s", (_naming, plan) => {
    // A repurchase gives nothing back in readOcf; the history gives it back, as Quillfern's plan does (O28).
    it.each<[string, Json[], ReturnType<typeof read>]>([
      ["4,000 repurchased, a balance of 6,000", [done("REPURCHASE", { quantity: "4000", price: { amount: "0.0001", currency: "USD" }, balance_security_id: "cs-p2" }), certificate("tx-p3", "cs-p2", "6000", JUL, plan)], { events: 24, pool: 1944000, returned: true }],
      ["4,000 cancelled, a balance of 6,000", [done("CANCELLATION", { quantity: "4000", reason_text: "Forfeited.", balance_security_id: "cs-p2" }), certificate("tx-p3", "cs-p2", "6000", JUL, plan)], { events: 24, pool: 1944000, returned: true }],
      ["all of it transferred", [done("TRANSFER", { quantity: "10000", resulting_security_ids: ["cs-p2"] }), certificate("tx-p3", "cs-p2", "10000", JUL, plan, "fund_u")], { events: 24, pool: 1940000, returned: false }],
      [
        "4,000 transferred, a balance of 6,000",
        [done("TRANSFER", { quantity: "4000", resulting_security_ids: ["cs-p2"], balance_security_id: "cs-p3" }), certificate("tx-p3", "cs-p2", "4000", JUL, plan, "fund_u"), certificate("tx-p4", "cs-p3", "6000", JUL, plan)],
        { events: 24, pool: 1940000, returned: false },
      ],
      ["reissued as two", reissuance(plan), { events: 23, pool: 1940000, returned: false }],
      [
        "reissued as two, then consolidated into one",
        [...reissuance(plan), { object_type: "TX_STOCK_CONSOLIDATION", id: "tx-p5", date: "2025-08-01", security_ids: ["cs-p2", "cs-p3"], resulting_security_id: "cs-p4" }, certificate("tx-p6", "cs-p4", "10000", "2025-08-01", plan)],
        { events: 23, pool: 1940000, returned: false },
      ],
      [
        "transferred, then transferred again",
        [
          done("TRANSFER", { quantity: "10000", resulting_security_ids: ["cs-p2"] }), certificate("tx-p3", "cs-p2", "10000", JUL, plan, "fund_u"),
          { object_type: "TX_STOCK_TRANSFER", id: "tx-p4", date: "2025-08-01", security_id: "cs-p2", quantity: "10000", resulting_security_ids: ["cs-p3"] }, certificate("tx-p5", "cs-p3", "10000", "2025-08-01", plan, "trust_v"),
        ],
        { events: 25, pool: 1940000, returned: false },
      ],
    ])("%s: the pool is 1,940,000, and the history reads", (_what, steps, history) => {
      expect(pool(then(ISSUED, ...steps))).toBe(1940000);
      expect(read(then(ISSUED, ...steps))).toEqual(history);
      // The same with each new certificate written before what makes it, which OCF allows on one date.
      const certificates = steps.filter((o) => o.object_type === "TX_STOCK_ISSUANCE");
      expect(pool(then(ISSUED, ...certificates, ...steps.filter((o) => !certificates.includes(o))))).toBe(1940000);
    });

    it("two issues of it consolidated into one: the pool is 1,940,000, and the history doesn't join two lots (O23)", () => {
      const files = then(
        certificate("tx-p1", "cs-p1", "6000", "2025-06-01", true), certificate("tx-p2", "cs-p2", "4000", "2025-06-01", true),
        { object_type: "TX_STOCK_CONSOLIDATION", id: "tx-p3", date: JUL, security_ids: ["cs-p1", "cs-p2"], resulting_security_id: "cs-p3" }, certificate("tx-p4", "cs-p3", "10000", JUL, plan),
      );
      expect(pool(files)).toBe(1940000);
      expect(refusal(() => readOcfLedger(files))).toMatchObject({ refusal: "history", term: "consolidation", on: "tx-p3" });
    });

    it("a series the plan issued, converted into common: the pool is 1,940,000", () => {
      const seed = (QUILLFERN.flatMap((f) => (f.content as Json).items ?? []) as Json[]).find((o) => o.security_id === "ps-u1")!;
      const files = then(
        { ...ISSUED, stock_class_id: seed.stock_class_id, share_price: seed.share_price },
        done("CONVERSION", { quantity_converted: "10000", resulting_security_ids: ["cs-p2"] }), certificate("tx-p3", "cs-p2", "10000", JUL, plan),
      );
      expect(pool(files)).toBe(1940000);
      expect(refusal(() => readOcfLedger(files))).toMatchObject({ refusal: "history", term: "stock_conversion", on: "tx-p2" });
    });

    it("an exercise's stock, transferred: the exercise drew on the pool, so it stays 1,950,000", () => {
      // tx-17 exercised 50,000 of Employee E's options into cs-e1.
      const files = then({ ...done("TRANSFER", { quantity: "50000", resulting_security_ids: ["cs-p2"] }), security_id: "cs-e1" }, certificate("tx-p3", "cs-p2", "50000", JUL, plan, "fund_u"));
      expect(pool(files)).toBe(1950000);
      expect(read(files)).toEqual({ events: 23, pool: 1950000, returned: false });
    });

    it("a second issue under the plan still counts", () => {
      const second = certificate("tx-p9", "cs-p9", "5000", "2025-08-01", true, "trust_v");
      expect(pool(then(ISSUED, second))).toBe(1935000);
      const files = then(ISSUED, done("TRANSFER", { quantity: "10000", resulting_security_ids: ["cs-p2"] }), certificate("tx-p3", "cs-p2", "10000", JUL, plan, "fund_u"), second);
      expect(pool(files)).toBe(1935000);
      expect(read(files)).toEqual({ events: 25, pool: 1935000, returned: false });
    });
  });

  it("stock no plan issued, transferred onto a certificate naming the plan: nothing new is issued", () => {
    const files = then({ ...ISSUED, stock_plan_id: undefined }, done("TRANSFER", { quantity: "10000", resulting_security_ids: ["cs-p2"] }), certificate("tx-p3", "cs-p2", "10000", JUL, true, "fund_u"));
    expect(pool(files)).toBe(1950000);
    expect(read(files)).toEqual({ events: 24, pool: 1950000, returned: false });
  });

  it("a warrant's exercise issues new stock, so one naming the plan still counts, and the history, whose warrants draw on no plan (L4), refuses it", () => {
    const files = then(
      warrant("tx-p1", "war-p1", "2025-06-01", "trust_v", "10000"),
      { object_type: "TX_WARRANT_EXERCISE", id: "tx-p2", date: JUL, security_id: "war-p1", trigger_id: "at-will", resulting_security_ids: ["cs-p2"] }, certificate("tx-p3", "cs-p2", "10000", JUL, true, "trust_v"),
    );
    expect(pool(files)).toBe(1940000);
    expect(refusal(() => readOcfLedger(files))).toMatchObject({ refusal: "history", term: "last_table_differs" });
  });

  it("still refuses a new certificate naming a plan the package doesn't have", () => {
    const files = then(ISSUED, done("TRANSFER", { quantity: "10000", resulting_security_ids: ["cs-p2"] }), { ...certificate("tx-p3", "cs-p2", "10000", JUL, true, "fund_u"), stock_plan_id: "nowhere" });
    expect(refusal(() => readOcf(files))).toMatchObject({ term: "unknown_stock_plan", on: "tx-p3" });
  });
});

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
