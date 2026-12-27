// 12g's last commit (O5, O6): three things readOcf got wrong in a plan's pool or a holder's shares.
//
// - **A retraction** of a plan's stock takes it back off what the plan delivered, and so does one of an exercise's or a
//   release's stock.
// - **A split** multiplies what already left the plan, whose total stays as given, with a note where no pool adjustment
//   says it's in the new shares.
// - **One maker:** a security two transactions name, or one names twice over, is refused, whatever kind it is.
//
// Case 12's package for the first and last, since its history reads. Its split comes before its plan, so the split's
// own tests are a small company made up here, Sedgewick Tools: a founder's 1,000,000 shares and a plan of 100,000.

import { describe, expect, it } from "vitest";

import { HistoryRefusal, ImportRefusal, ledgerAsOf, readOcf, readOcfLedger } from "../src/index.ts";
import type { OcfFile } from "../src/index.ts";
import { applyPackageChange } from "./support/history.ts";
import { packageFiles } from "./support/ocf.ts";

type Json = Record<string, any>;

const pool = (files: OcfFile[]) => (readOcf(files).cap_table as Json).unissued_pool as number;
const held = (files: OcfFile[], holder: string) =>
  Object.fromEntries(((readOcf(files).cap_table as Json).positions as Json[]).filter((p) => p.holder === holder).map((p) => [p.security, p.shares]));
const planNotes = (r: { report: { notes: Json[] } }) => r.report.notes.filter((n) => n.code === "plan_total_at_split");

/** What a call refused with: which refusal, its term, what it's on and its words. */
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

/** The history: its events and its own pool as of the package's date, or its refusal's term and transaction. */
function history(files: OcfFile[]): Json {
  try {
    const r = readOcfLedger(files);
    return { events: (r.ledger.events as Json[]).length, pool: ledgerAsOf(r.ledger, r.as_of).capTable.unissuedPool.toNumber() };
  } catch (e) {
    if (e instanceof HistoryRefusal) return { term: e.term, on: e.transaction };
    throw e;
  }
}

// ---------- each transaction, as OCF writes it ----------

const usd = (amount: string) => ({ amount, currency: "USD" });
const certificate = (id: string, sec: string, quantity: string, date: string, holder: string, more: Json = {}): Json => ({
  object_type: "TX_STOCK_ISSUANCE", id, date, security_id: sec, custom_id: sec.toUpperCase(), stakeholder_id: holder, stock_class_id: "common",
  share_price: usd("0.0001"), quantity, security_law_exemptions: [], stock_legend_ids: [], ...more,
});
const option = (id: string, sec: string, quantity: string, date: string, holder: string, more: Json = {}): Json => ({
  object_type: "TX_EQUITY_COMPENSATION_ISSUANCE", id, date, security_id: sec, custom_id: sec.toUpperCase(), stakeholder_id: holder, stock_plan_id: "plan",
  compensation_type: "OPTION_NSO", quantity, exercise_price: usd("0.10"), expiration_date: "2031-01-01", termination_exercise_windows: [], security_law_exemptions: [], ...more,
});
const tx = (type: string, id: string, date: string, sec: string, more: Json = {}): Json => ({ object_type: `TX_${type}`, id, date, security_id: sec, ...more });
const retraction = (id: string, date: string, sec: string) => tx("STOCK_RETRACTION", id, date, sec, { reason_text: "Issued in error." });
const exercise = (id: string, date: string, sec: string, quantity: string, results: string[]) =>
  tx("EQUITY_COMPENSATION_EXERCISE", id, date, sec, { quantity, resulting_security_ids: results });
const cancellation = (id: string, date: string, sec: string, quantity: string) => tx("EQUITY_COMPENSATION_CANCELLATION", id, date, sec, { quantity, reason_text: "Forfeited." });
const repurchase = (id: string, date: string, sec: string, quantity: string, balance?: string) =>
  tx("STOCK_REPURCHASE", id, date, sec, { quantity, price: usd("0.0001"), ...(balance ? { balance_security_id: balance } : {}) });
const transfer = (id: string, date: string, sec: string, quantity: string, results: string[], balance?: string) =>
  tx("STOCK_TRANSFER", id, date, sec, { quantity, resulting_security_ids: results, ...(balance ? { balance_security_id: balance } : {}) });
const PLAN = { stock_plan_id: "plan" };

// ---------- 1: a retraction ----------

const QUILLFERN = packageFiles("ocf-12-ledger");
/** Case 12's package with these after its last transaction, in this order. */
const then = (...objects: Json[]) =>
  applyPackageChange(QUILLFERN, objects.map((object, i) => ({ op: "add", file: "Transactions.ocf.json", after: i === 0 ? "tx-34" : objects[i - 1]!.id, object })));

describe("a retraction of a plan's stock takes it back off what the plan delivered (O6, 12g)", () => {
  // Quillfern's pool is 1,950,000, and its history 22 events. Its plan returns what's cancelled, but no repurchase here.
  const ISSUED = certificate("tx-p1", "cs-p1", "10000", "2025-06-01", "founder_a", PLAN);
  const RETRACTED = retraction("tx-p2", "2025-06-02", "cs-p1");

  it("10,000 issued and retracted: the pool is 1,950,000 again, and the history leaves both out", () => {
    expect(pool(then(ISSUED))).toBe(1940000);
    expect(pool(then(ISSUED, RETRACTED))).toBe(1950000);
    expect(history(then(ISSUED, RETRACTED))).toEqual({ events: 22, pool: 1950000 });
  });

  it("then issued again on a right certificate: counted once", () => {
    const files = then(ISSUED, RETRACTED, certificate("tx-p3", "cs-p2", "10000", "2025-06-02", "founder_a", PLAN));
    expect(pool(files)).toBe(1940000);
    expect(history(files)).toEqual({ events: 23, pool: 1940000 });
  });

  it("a founder's own stock retracted: no plan issued it, so the pool doesn't move", () => {
    const files = then(certificate("tx-p1", "cs-p1", "10000", "2025-06-01", "founder_a"), RETRACTED);
    expect(pool(files)).toBe(1950000);
    expect(history(files)).toEqual({ events: 22, pool: 1950000 });
  });

  it.each<[string, Json[], number, Json]>([
    ["4,000 repurchased first: the other 6,000 come back", [repurchase("tx-p3", "2025-07-01", "cs-p1", "4000"), retraction("tx-p4", "2025-08-01", "cs-p1")], 1946000, { term: "named_before_retraction", on: "tx-p4" }],
    [
      "the same with its balance on a new certificate, naming no plan",
      [repurchase("tx-p3", "2025-07-01", "cs-p1", "4000", "cs-p2"), certificate("tx-p5", "cs-p2", "6000", "2025-07-01", "founder_a"), retraction("tx-p4", "2025-08-01", "cs-p2")],
      1946000, { term: "last_table_differs", on: "2025-12-31" },
    ],
    [
      "transferred first: the same shares on a new certificate",
      [transfer("tx-p3", "2025-07-01", "cs-p1", "10000", ["cs-p2"]), certificate("tx-p5", "cs-p2", "10000", "2025-07-01", "fund_u"), retraction("tx-p4", "2025-08-01", "cs-p2")],
      1950000, { term: "last_table_differs", on: "2025-12-31" },
    ],
    [
      "joined first with 5,000 no plan issued: which it voids would be a guess, so nothing comes back",
      [
        certificate("tx-p6", "cs-p6", "5000", "2025-06-01", "founder_a"),
        { object_type: "TX_STOCK_CONSOLIDATION", id: "tx-p3", date: "2025-07-01", security_ids: ["cs-p1", "cs-p6"], resulting_security_id: "cs-p2" },
        certificate("tx-p5", "cs-p2", "15000", "2025-07-01", "founder_a"), retraction("tx-p4", "2025-08-01", "cs-p2"),
      ],
      1940000, { term: "consolidation", on: "tx-p3" },
    ],
  ])("%s", (_what, steps, left, read) => {
    expect(pool(then(ISSUED, ...steps))).toBe(left);
    expect(history(then(ISSUED, ...steps))).toEqual(read);
  });

  describe("an exercise's or a release's stock", () => {
    // Employee E's 50,000 exercised in tx-17 are cs-e1, and they drew on the pool then.
    it("retracted: its 50,000 come back, the options still exercised, and the history, whose exercise keeps its lot, is refused", () => {
      const files = then(retraction("tx-p1", "2025-06-01", "cs-e1"));
      expect(pool(files)).toBe(2000000);
      const [before, after] = [held(QUILLFERN, "employee_e"), held(files, "employee_e")];
      expect(before.common).toBe(50000);
      expect(after).toEqual({ ...before, common: undefined });
      expect(history(files)).toEqual({ term: "last_table_differs", on: "2025-12-31" });
    });

    const GRANT = option("tx-g1", "opt-p1", "10000", "2025-01-01", "employee_e");
    const JUN = "2025-06-01";
    const stock = (id: string, sec: string, quantity: string, date = JUN) => certificate(id, sec, quantity, date, "employee_e");

    it.each<[string, Json[], number]>([
      ["its 10,000", [exercise("tx-x1", JUN, "opt-p1", "10000", ["cs-p1"]), stock("tx-x2", "cs-p1", "10000"), RETRACTED], 1950000],
      ["the same, the retraction before the exercise in the file on one day", [stock("tx-x2", "cs-p1", "10000"), retraction("tx-p2", JUN, "cs-p1"), exercise("tx-x1", JUN, "opt-p1", "10000", ["cs-p1"])], 1950000],
      ["a net exercise's 8,000: those come back, and the 2,000 withheld don't", [exercise("tx-x1", JUN, "opt-p1", "10000", ["cs-p1"]), stock("tx-x2", "cs-p1", "8000"), RETRACTED], 1948000],
      ["12,000 issued in error for 10,000: no more than the exercise drew", [exercise("tx-x1", JUN, "opt-p1", "10000", ["cs-p1"]), stock("tx-x2", "cs-p1", "12000"), RETRACTED], 1950000],
      [
        "the exercise naming the certificate that replaced it too: its shares are delivered once",
        [exercise("tx-x1", JUN, "opt-p1", "10000", ["cs-p1", "cs-p2"]), stock("tx-x2", "cs-p1", "10000"), RETRACTED, stock("tx-x3", "cs-p2", "10000", "2025-06-02")], 1940000,
      ],
    ])("retracted, %s", (_what, steps, left) => {
      expect(pool(then(GRANT, ...steps))).toBe(left);
    });

    it("an RSU's release is read the same way", () => {
      const rsu = option("tx-g1", "rsu-p1", "10000", "2025-01-01", "employee_e", { compensation_type: "RSU", exercise_price: undefined });
      const release = tx("EQUITY_COMPENSATION_RELEASE", "tx-x1", JUN, "rsu-p1", { quantity: "10000", release_price: usd("1"), settlement_date: JUN, resulting_security_ids: ["cs-p1"] });
      expect(pool(then(rsu, release, stock("tx-x2", "cs-p1", "10000")))).toBe(1940000);
      expect(pool(then(rsu, release, stock("tx-x2", "cs-p1", "10000"), RETRACTED))).toBe(1950000);
    });
  });
});

// ---------- 2: a split ----------

describe("a split multiplies what already left the plan (O6, 12g)", () => {
  const plan = (more: Json = {}): Json => ({
    object_type: "STOCK_PLAN", id: "plan", plan_name: "2021 Stock Plan", initial_shares_reserved: "100000", board_approval_date: "2020-02-01", stock_class_ids: ["common"],
    default_cancellation_behavior: "RETIRE", ...more,
  });
  const common = (id: string, name: string): Json => ({
    object_type: "STOCK_CLASS", id, name, class_type: "COMMON", default_id_prefix: "CS-", initial_shares_authorized: "10000000", votes_per_share: 1, seniority: "1",
  });
  const file = (name: string, type: string, items: Json[]): OcfFile => ({ name: `${name}.ocf.json`, content: { file_type: `OCF_${type}_FILE`, items } });
  /** Sedgewick Tools: its founder's 1,000,000 shares, or 999,999 for a split by three, and these transactions. */
  const sedgewick = (transactions: Json[], { plans = [plan()], founder = "1000000", classes = [common("common", "Common")] }: { plans?: Json[]; founder?: string; classes?: Json[] } = {}): OcfFile[] => [
    {
      name: "Manifest.ocf.json",
      content: {
        file_type: "OCF_MANIFEST_FILE", ocf_version: "1.2.0", as_of: "2025-12-31", generated_at: "2025-12-31T00:00:00Z",
        issuer: { object_type: "ISSUER", id: "sedgewick", legal_name: "Sedgewick Tools, Inc.", formation_date: "2020-01-01", country_of_formation: "US", country_subdivision_of_formation: "DE", tax_ids: [] },
        stakeholders_files: [{ filepath: "Stakeholders.ocf.json", md5: "" }], stock_classes_files: [{ filepath: "StockClasses.ocf.json", md5: "" }],
        stock_plans_files: [{ filepath: "StockPlans.ocf.json", md5: "" }], transactions_files: [{ filepath: "Transactions.ocf.json", md5: "" }],
      },
    },
    file("Stakeholders", "STAKEHOLDERS", ["founder", "employee"].map((id) => ({ object_type: "STAKEHOLDER", id, name: { legal_name: id }, stakeholder_type: "INDIVIDUAL" }))),
    file("StockClasses", "STOCK_CLASSES", classes),
    file("StockPlans", "STOCK_PLANS", plans),
    file("Transactions", "TRANSACTIONS", [certificate("tx-1", "cs-1", founder, "2020-01-01", "founder"), ...transactions]),
  ];
  const split = (to: string, from: string, more: Json = {}): Json => ({
    object_type: "TX_STOCK_CLASS_SPLIT", id: "tx-split", date: "2022-01-01", stock_class_id: "common", split_ratio: { numerator: to, denominator: from }, ...more,
  });
  const total = (shares: string, date = "2022-01-01", id = "tx-total"): Json => ({ object_type: "TX_STOCK_PLAN_POOL_ADJUSTMENT", id, date, stock_plan_id: "plan", shares_reserved: shares });
  const NOTE = { code: "plan_total_at_split", subject: "plan", transaction: "tx-split" };

  const ISSUED = [certificate("tx-2", "cs-2", "10000", "2021-01-01", "employee", PLAN)];
  const GRANT = option("tx-2", "opt-1", "10000", "2021-01-01", "employee");
  const EXERCISED = [GRANT, exercise("tx-3", "2021-06-01", "opt-1", "10000", ["cs-2"]), certificate("tx-4", "cs-2", "10000", "2021-06-01", "employee")];
  const CANCELLED = [GRANT, cancellation("tx-3", "2021-06-01", "opt-1", "10000")];
  /** The ledger doesn't split a class with shares reserved under the plan (L10), so none of these has a history. */
  const REFUSED = { term: "split", on: "tx-split" };

  describe.each<[string, Json[]]>([["10,000 issued by the plan", ISSUED], ["10,000 options exercised", EXERCISED], ["10,000 options cancelled, which the plan retires", CANCELLED]])("%s, then 2-for-1", (_what, before) => {
    it.each<[string, Json[], number, Json[]]>([
      ["the total adjusted to 200,000 on the split's date: 180,000", [total("200000")], 180000, []],
      ["the same, before the split in the file", [], 180000, []],
      ["adjusted two months after it: 180,000", [total("200000", "2022-03-01")], 180000, []],
      ["with no adjustment: 80,000, and a note that the total may be in the old shares", [], 80000, [NOTE]],
      ["adjusted only before it: 80,000, and the note", [total("100000", "2021-12-01")], 80000, [NOTE]],
    ])("%s", (name, after, left, notes) => {
      const files = sedgewick(name.startsWith("the same") ? [...before, total("200000"), split("2", "1")] : [...before, split("2", "1"), ...after]);
      expect(pool(files)).toBe(left);
      expect(planNotes(readOcf(files))).toEqual(notes);
      expect(history(files)).toEqual(REFUSED);
    });
  });

  it("the stock outstanding splits as it did", () => {
    expect(held(sedgewick([...EXERCISED, split("2", "1"), total("200000")]), "employee")).toEqual({ common: 20000 });
  });

  it("options cancelled under a plan that returns them never left it", () => {
    expect(pool(sedgewick([...CANCELLED, split("2", "1"), total("200000")], { plans: [plan({ default_cancellation_behavior: "RETURN_TO_POOL" })] }))).toBe(200000);
  });

  it("under a plan that decides grant by grant, 4,000 of 10,000 returned: the other 6,000 are 12,000", () => {
    const returned = tx("STOCK_PLAN_RETURN_TO_POOL", "tx-5", "2021-06-01", "opt-1", { stock_plan_id: "plan", quantity: "4000", reason_text: "Returned." });
    expect(pool(sedgewick([...CANCELLED, returned, split("2", "1"), total("200000")], { plans: [plan({ default_cancellation_behavior: "DEFINED_PER_PLAN_SECURITY" })] }))).toBe(188000);
  });

  it("stock reissued for the split, on its date, naming the plan: still counted once", () => {
    const files = sedgewick([...ISSUED, split("2", "1"), total("200000"), tx("STOCK_REISSUANCE", "tx-5", "2022-01-01", "cs-2", { resulting_security_ids: ["cs-3"] }), certificate("tx-6", "cs-3", "20000", "2022-01-01", "employee", PLAN)]);
    expect(pool(files)).toBe(180000);
  });

  it("stock retracted after it: all of it comes back, in the new shares", () => {
    expect(pool(sedgewick([...ISSUED, split("2", "1"), total("200000"), retraction("tx-5", "2022-06-01", "cs-2")]))).toBe(200000);
  });

  describe("1-for-3, which leaves parts of a share", () => {
    const three = (before: Json[], after: Json[]) => sedgewick([...before, split("1", "3"), ...after], { founder: "999999" });

    it("9,999 still held are 3,333", () => {
      expect(pool(three([certificate("tx-2", "cs-2", "9999", "2021-01-01", "employee", PLAN)], [total("33333")]))).toBe(30000);
    });
    it("10,000 cancelled are 3,333⅓, counted as 3,334", () => {
      expect(pool(three(CANCELLED, [total("33333")]))).toBe(29999);
    });
    it("10,000 exercised, all but 3 since repurchased, are 3,334 too", () => {
      const files = three([...EXERCISED, repurchase("tx-5", "2021-07-01", "cs-2", "9997")], [total("33333")]);
      expect(pool(files)).toBe(29999);
      expect(held(files, "employee")).toEqual({ common: 1 });
    });
    it("with no adjustment, the note", () => {
      const files = three(CANCELLED, []);
      expect(pool(files)).toBe(96666);
      expect(planNotes(readOcf(files))).toEqual([NOTE]);
      expect(history(files)).toEqual(REFUSED);
    });
  });

  it("two splits: each multiplies, and only the one no adjustment follows is noted", () => {
    const files = sedgewick([...ISSUED, split("2", "1"), total("200000"), split("3", "1", { id: "tx-split-2", date: "2023-01-01" })]);
    expect(pool(files)).toBe(140000);
    expect(planNotes(readOcf(files))).toEqual([{ ...NOTE, transaction: "tx-split-2" }]);
  });

  it("a split of another common class changes nothing in the plan", () => {
    const files = sedgewick([...ISSUED, split("2", "1", { stock_class_id: "common-b" })], { classes: [common("common", "Common"), common("common-b", "Class B Common")] });
    expect(pool(files)).toBe(90000);
    expect(planNotes(readOcf(files))).toEqual([]);
  });

  it("a plan over two classes, each split the same day: each class's shares are multiplied once", () => {
    const files = sedgewick([...ISSUED, split("2", "1"), split("2", "1", { id: "tx-split-2", stock_class_id: "common-b" }), total("200000")], {
      classes: [common("common", "Common"), common("common-b", "Class B Common")], plans: [plan({ stock_class_ids: ["common", "common-b"] })],
    });
    expect(pool(files)).toBe(180000);
  });

  describe("whether the plan was there at the split", () => {
    const after = certificate("tx-2", "cs-2", "10000", "2022-06-01", "employee", PLAN);

    it.each([["2022-01-01"], ["2022-02-01"]])("approved %s, on or after the split: its total is in the new shares, so there's no note", (approved) => {
      const files = sedgewick([split("2", "1"), after], { plans: [plan({ board_approval_date: approved })] });
      expect(pool(files)).toBe(90000);
      expect(planNotes(readOcf(files))).toEqual([]);
      expect(history(files)).toEqual({ events: 4, pool: 90000 });
    });

    it("no approval date: nothing says, so it's noted, in the history's report too", () => {
      const files = sedgewick([split("2", "1"), after], { plans: [plan({ board_approval_date: undefined })] });
      expect(pool(files)).toBe(90000);
      expect(planNotes(readOcf(files))).toEqual([NOTE]);
      expect(planNotes(readOcfLedger(files))).toEqual([NOTE]);
    });

    it("approved after the split, but stock issued under it before: it was there, so it's noted", () => {
      const files = sedgewick([...ISSUED, split("2", "1")], { plans: [plan({ board_approval_date: "2022-02-01" })] });
      expect(pool(files)).toBe(80000);
      expect(planNotes(readOcf(files))).toEqual([NOTE]);
      // The ledger's plan has no shares reserved yet, so it takes the split, and doesn't split what the plan had issued.
      expect(history(files)).toEqual({ term: "last_table_differs", on: "2025-12-31" });
    });
  });

  it("60,000 of 100,000 issued, then 2-for-1 with no adjustment: overdrawn, and it says why the two may not match", () => {
    expect(refusal(() => readOcf(sedgewick([certificate("tx-2", "cs-2", "60000", "2021-01-01", "employee", PLAN), split("2", "1")])))).toEqual({
      refusal: "malformed", term: "pool_overdrawn", on: "plan",
      message:
        "plan's pool is overdrawn: 100,000 reserved − 0 outstanding − 120,000 delivered is -20,000. OCF doesn't record how a split changes a plan's total, " +
        "and no pool adjustment follows tx-split, so plan's total may be in the shares before it",
    });
  });
});

// ---------- 3: one maker ----------

describe("a security comes from one transaction (O5, 12g)", () => {
  const DEC = "2025-12-01";
  const issued = (sec: string): Json => (QUILLFERN.flatMap((f) => (f.content as Json).items ?? []) as Json[]).find((o) => /_ISSUANCE$/.test(o.object_type) && o.security_id === sec)!;
  /** Another issuance like one of case 12's, on Dec 1, 2025, with a new id, security and size. */
  const like = (sec: string, id: string, made: string, size: Json): Json => ({ ...issued(sec), id, date: DEC, security_id: made, custom_id: made.toUpperCase(), ...size });
  const said = (files: OcfFile[]) => {
    const r = refusal(() => readOcf(files));
    // What readOcf refuses, the history refuses in the same words.
    expect(refusal(() => readOcfLedger(files))).toEqual(r);
    expect(r).toMatchObject({ refusal: "malformed", term: "quantities_dont_reconcile" });
    return r.message;
  };

  it("stock: a transfer's result and its balance, which would lose half of Fund U's 300,000 Seed", () => {
    const files = then(transfer("tx-y1", DEC, "ps-u1", "150000", ["ps-u2"], "ps-u2"), like("ps-u1", "tx-y2", "ps-u2", { quantity: "150000" }));
    expect(said(files)).toBe("tx-y1: it names ps-u2 as both its result and its balance, and one security can't be both");
  });

  const TWO = [certificate("tx-p1", "cs-p1", "10000", "2025-06-01", "founder_a"), certificate("tx-p2", "cs-p2", "10000", "2025-06-01", "founder_a")];

  it("stock: two transfers with one result", () => {
    const files = then(...TWO, transfer("tx-y1", DEC, "cs-p1", "10000", ["cs-y"]), transfer("tx-y2", DEC, "cs-p2", "10000", ["cs-y"]), certificate("tx-y3", "cs-y", "10000", DEC, "fund_u"));
    expect(said(files)).toBe("tx-y2: it names cs-y as its result, but tx-y1 already names it as its result, and a security comes from one transaction");
  });

  it("stock: one's balance and another's result, and a consolidation's result and a reissuance's", () => {
    const balance = then(...TWO, repurchase("tx-y1", DEC, "cs-p1", "4000", "cs-y"), transfer("tx-y2", DEC, "cs-p2", "6000", ["cs-y"]), certificate("tx-y3", "cs-y", "6000", DEC, "founder_a"));
    expect(said(balance)).toBe("tx-y2: it names cs-y as its result, but tx-y1 already names it as its balance, and a security comes from one transaction");
    const joined = then(
      ...TWO, certificate("tx-p3", "cs-p3", "20000", "2025-06-01", "founder_a"),
      { object_type: "TX_STOCK_CONSOLIDATION", id: "tx-y1", date: DEC, security_ids: ["cs-p1", "cs-p2"], resulting_security_id: "cs-y" },
      tx("STOCK_REISSUANCE", "tx-y2", DEC, "cs-p3", { resulting_security_ids: ["cs-y"] }), certificate("tx-y3", "cs-y", "20000", DEC, "founder_a"),
    );
    expect(said(joined)).toBe("tx-y2: it names cs-y as its result, but tx-y1 already names it as its result, and a security comes from one transaction");
  });

  it("options: a transfer's result and its balance", () => {
    const files = then(tx("EQUITY_COMPENSATION_TRANSFER", "tx-y1", DEC, "opt-d1", { quantity: "100000", resulting_security_ids: ["opt-y"], balance_security_id: "opt-y" }), like("opt-d1", "tx-y2", "opt-y", { quantity: "100000" }));
    expect(said(files)).toBe("tx-y1: it names opt-y as both its result and its balance, and one security can't be both");
  });

  it("a warrant: two transfers with one result", () => {
    const warrant = (id: string, sec: string, date: string): Json => ({
      object_type: "TX_WARRANT_ISSUANCE", id, date, security_id: sec, custom_id: sec, stakeholder_id: "fund_u", quantity: "5000", exercise_price: usd("1.00"), purchase_price: usd("0"), security_law_exemptions: [],
      exercise_triggers: [{
        type: "ELECTIVE_AT_WILL", trigger_id: "any", conversion_right: { type: "WARRANT_CONVERSION_RIGHT", converts_to_stock_class_id: "common", conversion_mechanism: { type: "FIXED_AMOUNT_CONVERSION", converts_to_quantity: "5000" } },
      }],
    });
    const moved = (id: string, sec: string) => tx("WARRANT_TRANSFER", id, DEC, sec, { quantity: "5000", resulting_security_ids: ["war-y"] });
    const files = then(warrant("tx-w1", "war-1", "2025-06-01"), warrant("tx-w2", "war-2", "2025-06-01"), moved("tx-y1", "war-1"), moved("tx-y2", "war-2"), warrant("tx-y3", "war-y", DEC));
    expect(said(files)).toBe("tx-y2: it names war-y as its result, but tx-y1 already names it as its result, and a security comes from one transaction");
  });

  it("a SAFE: a transfer's result and its balance", () => {
    const safe = { ...issued("safe-s1"), id: "tx-s1", date: "2025-06-01", security_id: "safe-1", custom_id: "SAFE-1" };
    const half = { investment_amount: usd("125000") };
    const files = then(safe, tx("CONVERTIBLE_TRANSFER", "tx-y1", DEC, "safe-1", { amount: usd("125000"), resulting_security_ids: ["safe-y"], balance_security_id: "safe-y" }), like("safe-s1", "tx-y2", "safe-y", half));
    expect(said(files)).toBe("tx-y1: it names safe-y as both its result and its balance, and one security can't be both");
  });

  it("an exercise's certificate that a transfer also names", () => {
    const files = then(
      TWO[0]!, option("tx-g1", "opt-p1", "10000", "2025-01-01", "employee_e"), exercise("tx-y1", DEC, "opt-p1", "10000", ["cs-y"]), transfer("tx-y2", DEC, "cs-p1", "10000", ["cs-y"]),
      certificate("tx-y3", "cs-y", "10000", DEC, "employee_e"),
    );
    expect(said(files)).toBe("tx-y2: it names cs-y as its result, but tx-y1 already names it as its result, and a security comes from one transaction");
  });

  it("two exercises onto one certificate still read: its own issuance counts its shares, and none of them is added up to it", () => {
    const grants = [option("tx-g1", "opt-p1", "10000", "2025-01-01", "employee_e"), option("tx-g2", "opt-p2", "5000", "2025-01-01", "employee_e")];
    const both = [exercise("tx-y1", DEC, "opt-p1", "10000", ["cs-y"]), exercise("tx-y2", DEC, "opt-p2", "5000", ["cs-y"]), certificate("tx-y3", "cs-y", "15000", DEC, "employee_e")];
    const files = then(...grants, ...both);
    expect(pool(files)).toBe(1935000);
    expect(held(files, "employee_e").common).toBe(65000);
    expect(history(files)).toEqual({ term: "results_dont_add_up", on: "tx-y1" });
    // Retracted, both grants' shares come back.
    expect(pool(then(...grants, ...both, retraction("tx-y4", DEC, "cs-y")))).toBe(1950000);
  });

  it("one id on a stock certificate and an option is two securities, each made once", () => {
    const files = then(
      TWO[0]!, transfer("tx-y1", DEC, "cs-p1", "10000", ["same"]), certificate("tx-y2", "same", "10000", DEC, "fund_u"),
      tx("EQUITY_COMPENSATION_TRANSFER", "tx-y3", DEC, "opt-d1", { quantity: issued("opt-d1").quantity, resulting_security_ids: ["same"] }), like("opt-d1", "tx-y4", "same", {}),
    );
    expect(() => readOcf(files)).not.toThrow();
  });
});
