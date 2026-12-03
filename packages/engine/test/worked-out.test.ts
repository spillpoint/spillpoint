// A recorded round worked out at its stated price, from what it records but its counts (11j2c1; L13, L14): what the
// page shows beside each count a recorded round asks for, never in its place. Held to the locked ledger cases:
//
// - **Each purchase** is its amount ÷ the stated price, rounded down (R3), worked out here from the inputs alone.
// - **Each conversion and the pool** are what's recorded where the case has no `recorded_differs` about them, and the
//   number the warning says "usually" where it has one: the check's own working, which the reference worked out.
// - **The plan's total** gives the recorded total where the pool has no warning.
// - **No count is read:** with its counts taken out, a round works out the same.
// - **A later closing** works out its round, its purchases at the round's price.

import { describe, expect, it } from "vitest";

import { D, grouped } from "../src/decimal.ts";
import { InputError, LedgerRefusal, buildLedger, workOutRecordedRound } from "../src/index.ts";
import type { LedgerWarning, WorkedOutRound } from "../src/index.ts";
import { applyLedgerChange, fixtureNames, ledgerOf, readFixture, readLedgerCase } from "./support/ledger.ts";

type Json = Record<string, unknown>;

/** Every ledger the locked cases give with a recorded round in it, by name: ledger-01's and ledger-04's, ledger-05's bases and fixtures. */
function ledgers(): [string, Json][] {
  const out: [string, Json][] = [
    ["ledger-01-quillfern", ledgerOf(readLedgerCase("ledger-01-quillfern", "inputs.json"))],
    ["ledger-04-millrace-recorded", ledgerOf(readLedgerCase("ledger-04-millrace-recorded", "inputs.json"))],
  ];
  const bases = new Map<string, Json>();
  for (const base of ["edge-14a-pool-top-up", "edge-15-safe-discount-beats-cap", "edge-16a-broad-based"]) {
    const ledger = ledgerOf(readLedgerCase("ledger-05-checks", `bases/${base}.json`));
    bases.set(`bases/${base}.json`, ledger);
    out.push([`ledger-05 ${base}`, ledger]);
  }
  for (const f of fixtureNames("ledger-05-checks")) {
    const fixture = readFixture("ledger-05-checks", f);
    out.push([`ledger-05 ${f}`, applyLedgerChange(bases.get(fixture.base)!, fixture.change)]);
  }
  return out;
}

/** Every count a recorded round and its later closings record, taken out: what the page has before they're typed. */
function withoutCounts(ledger: Json, round: string): Json {
  const events = (ledger.events as Json[]).map((e) => {
    if (e.type === "recorded_round" && e.id === round) {
      const { plan_shares_reserved: _p, conversion_prices: _c, ...rest } = e;
      return {
        ...rest,
        purchases: (e.purchases as Json[]).map(({ shares: _s, ...p }) => p),
        ...(e.conversions ? { conversions: (e.conversions as Json[]).map(({ shares: _s, ...c }) => c) } : {}),
      };
    }
    if (e.type === "later_closing" && e.round === round) return { ...e, purchases: (e.purchases as Json[]).map(({ shares: _s, ...p }) => p) };
    return e;
  });
  return { ...ledger, events };
}

const floor = (amount: unknown, price: unknown) => new D(String(amount)).div(new D(String(price))).toDecimalPlaces(0, D.ROUND_DOWN);

describe("a recorded round worked out, on every locked ledger case with one", () => {
  for (const [name, ledger] of ledgers()) {
    it(name, () => {
      const tables = buildLedger(ledger);
      const events = ledger.events as Json[];
      const warnings = tables.flatMap((t) => t.warnings);
      for (const round of events.filter((e) => e.type === "recorded_round")) {
        const id = String(round.id);
        const worked = workOutRecordedRound(ledger, id);
        expect(worked.round).toBe(id);
        expect(worked.price.eq(new D(String(round.price_per_share)))).toBe(true);
        const closings = events.filter((e) => e.type === "later_closing" && e.round === id);

        // Each purchase, the round's and each later closing's: its amount ÷ the price, rounded down.
        const recorded = [round, ...closings].flatMap((e) => (e.purchases as Json[]).map((p, index) => ({ event: String(e.id), index, p })));
        expect(worked.purchases.map((p) => [p.event, p.index, p.shares.toFixed()])).toEqual(recorded.map(({ event, index, p }) => [event, index, floor(p.amount, round.price_per_share).toFixed()]));

        // No count is read: the round works out the same with every one taken out, and from each later closing.
        expect(plainWorked(workOutRecordedRound(withoutCounts(ledger, id), id))).toEqual(plainWorked(worked));
        for (const c of closings) expect(plainWorked(workOutRecordedRound(ledger, String(c.id)))).toEqual(plainWorked(worked));

        if (worked.notWorkedOut) {
          expect(warnings.some((w) => w.code === "check_not_worked_out" && w.event === id)).toBe(true);
          continue;
        }
        // Each conversion: as recorded, or the number its warning says it usually gives.
        (round.conversions as Json[] | undefined ?? []).forEach((c, k) => {
          const lot = String(c.lot ?? `${id}:${String(c.safe ?? c.note)}`);
          const shares = worked.conversions.find((x) => x.index === k)!.shares;
          const differs = warnings.find((w) => w.code === "recorded_differs" && w.subject === lot && w.text.includes("is recorded as converting into"));
          if (differs) expect(differs.text).toContain(`usually gives ${grouped(shares)}, rounded down`);
          else expect(shares.toFixed()).toBe(new D(String(c.shares)).toFixed());
          // 11l2: which set the price. The discount price is the round's price less the discount (R4, R23): a conversion
          // set by its discount is at exactly that; one set by its cap, which it has, at no more.
          const before = tables[tables.findIndex((t) => t.event === id) - 1]!.capTable;
          const terms = c.safe != null ? before.unconvertedSafes!.find((f) => f.id === c.safe)! : before.unconvertedNotes!.find((n) => n.id === c.note)!;
          const discountPrice = worked.price.times(new D(1).minus(terms.discount));
          const converted = worked.conversions.find((x) => x.index === k)!;
          if (converted.method === "discount") expect(converted.price.eq(discountPrice), `${id} ${lot}`).toBe(true);
          else {
            const capped = "valuationCap" in terms ? terms.valuationCap : (terms.postMoneyCap ?? terms.preMoneyCap);
            expect(capped, `${id} ${lot}`).not.toBeNull();
            expect(converted.price.lte(discountPrice), `${id} ${lot}`).toBe(true);
          }
        });
        // The pool, against its target, and the plan's total that gives it.
        if (round.pool_target_unissued_percent_post != null) {
          const last = String((closings.at(-1) ?? round).id);
          const differs: LedgerWarning | undefined = warnings.find((w) => w.code === "recorded_differs" && w.subject === "pool" && w.event === last);
          const pool = tables.find((t) => t.event === last)!.capTable.unissuedPool;
          if (differs) expect(differs.text).toContain(`usually makes it ${grouped(worked.pool!.unissued)}`);
          else {
            expect(worked.pool!.unissued.toFixed()).toBe(pool.toFixed());
            if (round.plan_shares_reserved != null) expect(worked.pool!.sharesReserved!.toFixed()).toBe(new D(String(round.plan_shares_reserved)).toFixed());
          }
        } else {
          expect(worked.pool).toBeNull();
        }
        // The pre-money the price implies: the term sheet's, to 20 places, where the check has nothing to say about it.
        expect(worked.preMoney).not.toBeNull();
        const seriesId = String((round.series as Json).id);
        const preMoneyDiffers = warnings.some((w) => w.code === "recorded_differs" && w.subject === seriesId && w.text.includes("pre-money valuation"));
        if (round.pre_money != null && !preMoneyDiffers) expect(worked.preMoney!.toDecimalPlaces(20).eq(new D(String(round.pre_money)).toDecimalPlaces(20))).toBe(true);
      }
    });
  }
});

/** A worked-out round with its numbers as text, to compare two exactly. */
function plainWorked(w: WorkedOutRound) {
  return JSON.parse(JSON.stringify(w, (_, v) => (v && typeof v === "object" && "d" in v && "e" in v ? v.toString() : v)));
}

describe("which set a conversion's price (11l2)", () => {
  it("is the discount for Angel S's SAFE in Quillfern's Seed, with no cap: $1.20 less 20%, $0.96", () => {
    const worked = workOutRecordedRound(ledgerOf(readLedgerCase("ledger-01-quillfern", "inputs.json")), "seed");
    expect(worked.conversions.map((c) => [c.index, c.method, c.price.toFixed(), c.shares.toFixed()])).toEqual([[0, "discount", "0.96", "260416"]]);
  });

  it("is the cap and the discount each somewhere among the locked cases' conversions", () => {
    const methods = new Set(
      ledgers().flatMap(([, ledger]) =>
        (ledger.events as Json[]).filter((e) => e.type === "recorded_round").flatMap((e) => workOutRecordedRound(ledger, String(e.id)).conversions.map((c) => c.method)),
      ),
    );
    expect([...methods].sort()).toEqual(["cap", "discount"]);
  });
});

describe("a recorded round worked out, before its counts are typed", () => {
  const millrace = ledgerOf(readLedgerCase("ledger-04-millrace-recorded", "inputs.json"));
  const events = millrace.events as Json[];
  const at = events.findIndex((e) => e.id === "seed");

  it("works out each purchase given, and waits for the rest of the round when one isn't", () => {
    const seed = structuredClone(events[at]!);
    (seed.purchases as Json[]).push({ holder: "ana" });
    const ledger = { ...millrace, events: [...events.slice(0, at), seed] };
    const worked = workOutRecordedRound(ledger, "seed");
    expect(worked.purchases).toHaveLength(1);
    expect(worked.conversions).toEqual([]);
    expect(worked.notWorkedOut).toBe("every purchase needs its holder and amount first");
  });

  it("works out only the events before the round: one refused there refuses it, one after doesn't", () => {
    const after = { ...millrace, events: [...events.slice(0, at + 1), { id: "bad", date: "2022-07-01", type: "exercise", lot: "nothing", shares: "1" }] };
    expect(workOutRecordedRound(after, "seed").notWorkedOut).toBeNull();
    const before = { ...millrace, events: [{ id: "bad", date: "2021-01-01", type: "exercise", lot: "nothing", shares: "1" }, ...events.slice(0, at + 1)] };
    expect(() => workOutRecordedRound(before, "seed")).toThrow(LedgerRefusal);
  });

  it("is asked only of a recorded round or a later closing", () => {
    expect(() => workOutRecordedRound(millrace, "founding")).toThrow(InputError);
    expect(() => workOutRecordedRound(millrace, "no_such_event")).toThrow("no_such_event isn't a recorded round or a later closing in the ledger (L12, L13)");
  });
});
