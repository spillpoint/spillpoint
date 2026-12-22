// What the OCF export's round trip (test/ocf-write.test.ts) and its local schema check (scripts/ocf-schema-check.py,
// through scripts/ocf-schema-packages.ts) share: the ledgers it runs on, the dates it writes each as of, and a
// stand-in for each blank the export lists (O17), so every package is complete before it's read or checked.

import type { OcfBlank, OcfExport, WriteOcfOptions } from "../../src/ocf-write.ts";
import { writeOcf } from "../../src/ocf-write.ts";
import { ALL_CASES, OCF_CASES, OCX_CASES, readCaseFile } from "./cases.ts";
import { applyLedgerChange, fixtureNames, ledgerOf, readFixture, readLedgerCase } from "./ledger.ts";

type Json = Record<string, unknown>;

/** A stand-in for each blank the export lists (O17), of the type OCF 1.2.0 asks for: none changes a table. */
export function standIn(b: OcfBlank): unknown {
  const field = b.field.slice(b.field.lastIndexOf(".") + 1);
  if (field === "share_price" || field === "price" || field === "purchase_price" || field === "release_price") return { amount: "0", currency: "USD" };
  if (field === "seniority") return 1;
  if (field === "rounding_type") return "NORMAL";
  if (field === "stakeholder_type") return "INDIVIDUAL";
  if (field === "votes_per_share" || field === "initial_shares_authorized") return "1";
  if (field === "formation_date" || field === "settlement_date") return "2000-01-01";
  if (field === "generated_at") return "2026-12-04T00:00:00Z";
  if (field === "country_of_formation") return "US";
  return "Stand-in";
}

/** The export with every blank filled in by a stand-in, as the page will ask for each (11n), and any other option given. */
export function filledExport(ledger: unknown, date: string, options: Omit<WriteOcfOptions, "fill"> = {}): OcfExport {
  const first = writeOcf(ledger, date, options);
  return writeOcf(ledger, date, { ...options, fill: first.toFill.map((b) => ({ ...b, value: standIn(b) })) });
}

/** Every recorded purchase of a ledger, by event and lot, as `workedOutAmounts` takes them (12d2); null with none, or where one names no lot. */
export function everyPurchase(ledger: Json): Record<string, string[]> | null {
  const rounds = (ledger.events as Json[]).filter((e) => (e.type === "recorded_round" || e.type === "later_closing") && (e.purchases as Json[]).length > 0);
  if (rounds.length === 0 || rounds.some((e) => (e.purchases as Json[]).some((p) => p.lot == null))) return null;
  return Object.fromEntries(rounds.map((e) => [e.id as string, (e.purchases as Json[]).map((p) => p.lot as string)]));
}

/** Each date an event of the ledger is dated. */
export function eventDates(ledger: Json): string[] {
  return [...new Set((ledger.events as Json[]).map((e) => e.date).filter((d): d is string => typeof d === "string"))];
}

export const quillfern = ledgerOf(readLedgerCase("ledger-01-quillfern", "inputs.json"));
export const millraceRecorded = ledgerOf(readLedgerCase("ledger-04-millrace-recorded", "inputs.json"));

/** Every ledger the engine builds: ledger-01, ledger-04, ledger-05's bases, and each of ledger-03's and ledger-05's fixtures. */
export const LEDGERS: [string, Json][] = [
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

/** Every round case, its holders and events read as a ledger (L1). */
export const ROUND_CASES = ALL_CASES.filter((name) => !OCF_CASES.includes(name) && !OCX_CASES.includes(name) && !name.startsWith("ledger-") && (readCaseFile(name, "inputs.json") as Json).events);

export function roundCaseLedger(name: string): Json {
  const { holders, events } = readCaseFile(name, "inputs.json") as { holders: Json[]; events: Json[] };
  return { holders, events };
}

/** A ledger with what no case has: warrants, a SAFE moved twice, a note with a maturity, an amendment, a split on a date with stock issued before it, an undated event, and a pool with no plan. */
export const kinds: Json = {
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

/** An imported starting table's RSUs (O6), part released: OCF 1.2.0 asks for a release's price and settlement date (O17). */
export const rsus: Json = {
  holders: [
    { id: "a", name: "Founder A", kind: "person" },
    { id: "e", name: "Employee E", kind: "person" },
  ],
  events: [
    {
      id: "start", date: "2024-01-01", type: "start",
      cap_table: {
        holders: [{ id: "a", name: "Founder A" }, { id: "e", name: "Employee E" }],
        securities: [
          { id: "common", name: "Common Stock", kind: "common" },
          { id: "rsus", name: "RSUs (no strike)", kind: "option", strike: "0" },
        ],
        seniority: [],
        positions: [
          { holder: "a", security: "common", shares: 9000000 },
          { holder: "e", security: "rsus", shares: 40000 },
        ],
        unissued_pool: 960000,
      },
    },
    { id: "released", date: "2024-07-01", type: "exercise", lot: "start:e:rsus", shares: 10000, new_lot: "CS-R1" },
  ],
};

/** A pool with no plan, its one grant expiring: from then its shares stay out of the pool (L18, L23; O20). */
export const lapsedPool: Json = {
  holders: [
    { id: "a", name: "Founder A", kind: "person" },
    { id: "e", name: "Employee E", kind: "person" },
  ],
  events: [
    { id: "founders", date: "2020-01-01", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ lot: "CS-1", holder: "a", shares: 9000000, price_paid: "0.0001" }] },
    { id: "pool", date: "2020-02-01", type: "create_pool", percent: "10" },
    { id: "grants", date: "2020-03-01", type: "grant_options", grants: [{ lot: "OPT-1", holder: "e", shares: 10000, strike: "0.05", expires: "2022-03-01" }] },
    { id: "later", date: "2023-01-01", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ lot: "CS-2", holder: "a", shares: 1000, price_paid: "0.01" }] },
  ],
};

/** Every ledger the round trip runs on, by name, with the dates it's written as of: each event's date. */
export function roundTripLedgers(): { name: string; ledger: Json; dates: string[] }[] {
  const extra = { "the kinds ledger": kinds, "the RSU ledger": rsus, "the lapsed pool": lapsedPool };
  return [
    ...LEDGERS.map(([name, ledger]) => ({ name, ledger, dates: eventDates(ledger) })),
    ...ROUND_CASES.map((name) => {
      const ledger = roundCaseLedger(name);
      return { name, ledger, dates: eventDates(ledger) };
    }),
    ...Object.entries(extra).map(([name, ledger]) => ({ name, ledger, dates: eventDates(ledger) })),
  ];
}
