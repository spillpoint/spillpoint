// M2d: the breakpoint finder. For every exit case the engine runs it must find every
// breakpoint expected.json lists, each within $0.01 of its exact value, with
// the same reason codes, the same subjects (which series, tier or option
// class), and the same jump flags (E13). The wording of the reasons is the
// engine's own.

import { describe, expect, it } from "vitest";

import { D, findBreakpoints, prepare, readCapTable, solve } from "../src/index.ts";
import { readInputs } from "../src/case.ts";
import type { Breakpoint } from "../src/index.ts";
import { EXIT_CASES, readCaseFile } from "./support/cases.ts";

interface ExpectedBreakpoint {
  exit_value: string;
  exact: string;
  payouts_jump?: boolean;
  payouts_curve_below?: boolean;
  payouts_curve_above?: boolean;
  reasons: { code: string; security?: string; securities?: string[] }[];
}

const CENT = new D("0.01");

/** A reason as "code: subject", the subject being the securities it concerns. A group is named by its series joined with "+". */
function engineReasons(b: Breakpoint): string[] {
  return b.reasons.map((r) => `${r.code}: ${[...r.subject].sort().join("+")}`).sort();
}

function expectedReasons(b: ExpectedBreakpoint): string[] {
  return b.reasons
    .map((r) => `${r.code}: ${(r.securities ?? (r.security ? r.security.split("+") : [])).slice().sort().join("+")}`)
    .sort();
}

describe.each(EXIT_CASES)("%s", (name) => {
  const exit = readInputs(readCaseFile(name, "inputs.json"));
  const expected = (readCaseFile(name, "expected.json") as { exit: { breakpoints: ExpectedBreakpoint[] } }).exit.breakpoints;
  const found = findBreakpoints(prepare(exit.capTable, exit.exitDate), exit.range);

  it("finds the same breakpoints, each within a cent", () => {
    expect(found).toHaveLength(expected.length);
    found.forEach((b, i) => {
      const exact = new D(expected[i]!.exact.split("/")[0]!).div(expected[i]!.exact.split("/")[1] ?? "1");
      expect(b.exitValue.minus(exact).abs().lte(CENT), `${b.exitValue.toFixed(4)} vs ${expected[i]!.exit_value}`).toBe(true);
    });
  });

  it("gives the same reasons, jump flags and curve flags", () => {
    found.forEach((b, i) => {
      expect(engineReasons(b), expected[i]!.exit_value).toEqual(expectedReasons(expected[i]!));
      expect(b.jumps, expected[i]!.exit_value).toBe(expected[i]!.payouts_jump ?? false);
      expect([b.curveBelow, b.curveAbove], expected[i]!.exit_value).toEqual([expected[i]!.payouts_curve_below ?? false, expected[i]!.payouts_curve_above ?? false]);
      for (const r of b.reasons) expect(r.text.length).toBeGreaterThan(30);
    });
  });
});

describe("a decision changing on a curve (X17; 0.3.0 work, 03f)", () => {
  // Case 8b's company: 8,000,000 common, Investor X's 2,000,000 Seed at $1.00, and a 10% carve-out alongside the
  // preferences, sharing the Seed's tier while it is short. A warrant for Seed shares joins that tier when exercised.
  const company = (warrants: [string, string, number][]) => {
    const inputs = readCaseFile("edge-08b-warrant-on-the-curve", "inputs.json") as { exit: { cap_table: { securities: unknown[]; positions: unknown[] } } };
    const ct = structuredClone(inputs.exit.cap_table);
    ct.securities = [...ct.securities.slice(0, 2), ...warrants.map(([id, strike]) => ({ id, name: `Warrant ${id}`, kind: "warrant", strike, underlying: "seed" }))];
    ct.positions = [...ct.positions.slice(0, 3), ...warrants.map(([id, , shares]) => ({ holder: "lender_l", security: id, shares }))];
    return prepare(readCapTable(ct), null);
  };
  const exact = (n: string, d: string) => new D(n).div(d);

  it("places 8b's kink to 30 digits: $20,000,000 ÷ 19", () => {
    const exit = readInputs(readCaseFile("edge-08b-warrant-on-the-curve", "inputs.json"));
    const [kink] = findBreakpoints(prepare(exit.capTable, exit.exitDate), exit.range);
    expect(kink!.exitValue.minus(exact("20000000", "19")).abs().lt("1e-30")).toBe(true);
  });

  it("places two warrants' kinks on one curve, one after the other", () => {
    // 100,000 at $0.50 comes in where (X + $50,000) ÷ ($2,100,000 + 0.1X) = $0.50: X = $1,000,000 ÷ 0.95.
    // 100,000 at $0.60 then comes in where (X + $110,000) ÷ ($2,200,000 + 0.1X) = $0.60: X = $1,210,000 ÷ 0.94.
    // The tier is still short there; it is paid in full where X + $110,000 = $2,200,000 + 0.1X: X = $2,090,000 ÷ 0.9.
    const found = findBreakpoints(company([["w1", "0.5", 100000], ["w2", "0.6", 100000]]), [new D(0), new D(3000000)]);
    expect(found.map((b) => b.reasons.map((r) => `${r.code}: ${r.subject.join("+")}`))).toEqual([
      ["warrant_in_the_money: w1", "payouts_curve: "],
      ["warrant_in_the_money: w2", "payouts_curve: "],
      ["tier_fully_paid: seed+carve_out", "payouts_curve: "],
    ]);
    const where = [exact("20000000", "19"), exact("121000000", "94"), exact("20900000", "9")];
    found.forEach((b, i) => expect(b.exitValue.minus(where[i]!).abs().lt("1e-30"), b.exitValue.toString()).toBe(true));
    expect(found.map((b) => [b.jumps, b.curveBelow, b.curveAbove])).toEqual([
      [false, true, true],
      [false, true, true],
      [false, true, false],
    ]);
  });

  it("still stops with the guard error where two decisions change at once", () => {
    // Two warrants at the same strike come into the money together, at $20,000,000 ÷ 19.
    expect(() => findBreakpoints(company([["w1", "0.5", 100000], ["w2", "0.5", 100000]]), [new D(0), new D(3000000)])).toThrow(
      /payouts curve, and a decision changes there/,
    );
  });
});

describe("a pivotal voter indifferent over a range (E13, sharpened in the M2c review)", () => {
  // s1 ($7.5M, 1x) and s0 ($15M, 3x, capped at 4x) share the senior tier; s2 ($9M, 3x)
  // is junior; s0 and s2 convert together by at least 50%, half each. Below $7.5M s2's
  // holder gets nothing either way; just above, converting pays it, so it carries the
  // vote. Its two outcomes separate rather than cross, and the jump sits at exactly $7.5M.
  // The full list matches the reference calculator's on the same range.
  const pc = prepare(
    readCapTable({
      holders: ["f", "h0", "h1", "h2"].map((id) => ({ id, name: id })),
      securities: [
        { id: "common", name: "Common Stock", kind: "common" },
        { id: "s0", name: "S0", kind: "preferred", original_issue_price: "5", preference_multiple: "3", participation: "participating_capped", cap_multiple: "4" },
        { id: "s1", name: "S1", kind: "preferred", original_issue_price: "3", preference_multiple: "1", participation: "non_participating", cap_multiple: null },
        { id: "s2", name: "S2", kind: "preferred", original_issue_price: "3", preference_multiple: "3", participation: "non_participating", cap_multiple: null },
      ],
      seniority: [["s1", "s0"], ["s2"]],
      conversion_groups: [{ series: ["s0", "s2"], vote_threshold_percent: "50", vote_rule: "at_least" }],
      positions: [
        { holder: "f", security: "common", shares: 4000000 },
        { holder: "h0", security: "s0", shares: 1000000 },
        { holder: "h1", security: "s1", shares: 2500000 },
        { holder: "h2", security: "s2", shares: 1000000 },
      ],
      unissued_pool: 0,
    }),
  );

  it("places the jump at exactly $7.5M, with the reference's other breakpoints", () => {
    const found = findBreakpoints(pc, [new D(0), new D(126000000)]);
    expect(found.map((b) => [b.exitValue.toFixed(2), b.jumps])).toEqual([
      ["7500000.00", true],
      ["25500000.00", true],
      ["31500000.00", false],
      ["46500000.00", false],
      ["61500000.00", false],
      ["76500000.00", true],
    ]);
    expect(found[0]!.exitValue.minus(7500000).abs().lt("1e-12")).toBe(true);
  });
});

describe("the range", () => {
  it("reports only breakpoints strictly inside it (SPEC)", () => {
    // Edge case 2: the preference is paid at $3M and Seed converts at $15M.
    const exit = readInputs(readCaseFile("edge-02-non-participating", "inputs.json"));
    const pc = prepare(exit.capTable, exit.exitDate);
    const at = (lo: number, hi: number) => findBreakpoints(pc, [new D(lo), new D(hi)]).map((b) => b.exitValue.toFixed(2));
    expect(at(0, 20000000)).toEqual(["3000000.00", "15000000.00"]);
    expect(at(3000000, 15000000)).toEqual([]);
    expect(at(3000000, 15000001)).toEqual(["15000000.00"]);
  });
});

describe("reason wording for founders (M2d review)", () => {
  const reasonsFor = (name: string) => {
    const exit = readInputs(readCaseFile(name, "inputs.json"));
    return findBreakpoints(prepare(exit.capTable, exit.exitDate), exit.range);
  };

  // Jordan, 03a review: the Seed participates in the residual too, so the room a SAFE or note with no cap needs is
  // what is left after the preferences, not what is left for common and the SAFE or note.
  it.each([
    ["edge-12i-discount-safe-with-capped-participation", "4250000.00", "safe_switches"],
    ["edge-13h-discount-note-with-capped-participation", "4400000.00", "note_switches"],
  ])("%s: at %s the switch names what is left after the preferences", (name, at, code) => {
    const b = reasonsFor(name).find((p) => p.exitValue.toFixed(2) === at)!;
    const text = b.reasons.find((r) => r.code === code)!.text;
    expect(text).toContain("what is left after the preferences");
    expect(text).not.toMatch(/what is left for common/);
  });

  it.each(EXIT_CASES)(
    "%s: no assumption codes or jargon in the text",
    (name) => {
      for (const b of reasonsFor(name)) {
        for (const r of b.reasons) {
          expect(r.text).not.toMatch(/\b[CERX]\d{1,2}\b/);
          expect(r.text).not.toMatch(/original issue price|sharing what's left/);
        }
      }
    },
  );

  it("6b: the vote in two sentences, then what each class gains or loses", () => {
    const jump = reasonsFor("edge-06b-forced-class")[1]!;
    expect(jump.reasons.map((r) => r.text)).toEqual([
      "Seed-1 Preferred and Seed-2 Preferred convert together if holders of more than half their shares vote for it. " +
        "Above $30,000,000 Investor X and Investor Y both do better converting, so the vote passes.",
      "Payouts jump here instead of bending: Common Stock drops from $26,000,000 to $24,000,000 and " +
        "Seed-1 Preferred rises from $1,000,000 to $3,000,000. At exactly $30,000,000 the outcome from below " +
        "still holds; the new one applies just above it.",
    ]);
  });

  it("options lead with the event", () => {
    expect(reasonsFor("millrace")[3]!.reasons[0]!.text).toBe(
      "Options at a $0.05 strike (490,000) come into the money here. Above this, exercising pays, and the strike money joins the proceeds.",
    );
  });

  it("names the one class that takes the residual", () => {
    expect(reasonsFor("edge-02-non-participating")[0]!.reasons[0]!.text).toBe(
      "Seed Preferred's preference is paid in full here: $3,000,000. Above this exit value, the next dollar goes to Common Stock.",
    );
  });

  it("names who shares the residual", () => {
    expect(reasonsFor("millrace")[2]!.reasons[0]!.text).toMatch(
      /the next dollar is shared as common by Common Stock, Series A Preferred and Series B Preferred\.$/,
    );
  });
});

describe("two changes closer than $0.0001 (E18)", () => {
  it("are one breakpoint that keeps both reasons", () => {
    // 1M common; 1M options at $1.00 and 1,000 at $1.000000000025. The first class comes
    // into the money at $1,000,000; with it exercised, a share is worth (E + $1M) ÷ 2M,
    // which reaches the second strike at $1,000,000.00005. The finder reads each stretch
    // $0.0001 above its start, so both changes land in one breakpoint, with both reasons.
    const pc = prepare(
      readCapTable({
        holders: ["f", "a", "b"].map((id) => ({ id, name: id })),
        securities: [
          { id: "common", name: "Common Stock", kind: "common" },
          { id: "oa", name: "Options A", kind: "option", strike: "1" },
          { id: "ob", name: "Options B", kind: "option", strike: "1.000000000025" },
        ],
        seniority: [],
        positions: [
          { holder: "f", security: "common", shares: 1000000 },
          { holder: "a", security: "oa", shares: 1000000 },
          { holder: "b", security: "ob", shares: 1000 },
        ],
        unissued_pool: 0,
      }),
    );
    const found = findBreakpoints(pc, [new D(0), new D(3000000)]);
    expect(found).toHaveLength(1);
    expect(found[0]!.exitValue.toFixed(2)).toBe("1000000.00");
    expect(found[0]!.reasons.map((r) => `${r.code}: ${r.subject.join("+")}`).sort()).toEqual([
      "option_in_the_money: oa",
      "option_in_the_money: ob",
    ]);
  });
});

describe("warrants (E4, E12, R29; M5d)", () => {
  // 1M common and a warrant for 100,000 common at $1.00. It decides for itself (E4):
  // exercising pays once a share is worth more than the strike, (E + $100k) ÷ 1.1M > $1,
  // so above $1,000,000.
  const pc = prepare(
    readCapTable({
      holders: ["f", "l"].map((id) => ({ id, name: id })),
      securities: [
        { id: "common", name: "Common Stock", kind: "common" },
        { id: "w", name: "Warrants for Common Stock ($1.00 strike)", kind: "warrant", strike: "1", underlying: "common" },
      ],
      seniority: [],
      positions: [
        { holder: "f", security: "common", shares: 1000000 },
        { holder: "l", security: "w", shares: 100000 },
      ],
      unissued_pool: 0,
    }),
  );

  it("a warrant for common comes into the money like an option", () => {
    const found = findBreakpoints(pc, [new D(0), new D(3000000)]);
    expect(found.map((b) => [b.exitValue.toFixed(2), engineReasons(b)])).toEqual([["1000000.00", ["warrant_in_the_money: w"]]]);
    expect(found[0]!.reasons[0]!.text).toBe(
      "The warrant for 100,000 common shares at a $1.00 strike comes into the money here: each common share is worth the strike. " +
        "Above this, exercising pays: the strike money joins the proceeds, and the new shares share the residual as common.",
    );
  });

  it("is paid net of its strike, sharing the residual as common", () => {
    // At $2.1M: ($2.1M + $100k) ÷ 1.1M = $2 a share, so the warrant nets 100,000 × $2 − $100,000.
    const [answer] = solve(pc, new D(2100000)).answers;
    expect([...answer!.decisions.exercised]).toEqual(["w"]);
    expect(answer!.payout.classTotals.get("w")!.toString()).toBe("100000");
    expect(answer!.payout.classTotals.get("common")!.toString()).toBe("2000000");
  });

  it("a warrant for preferred joins its series: case 8's shares, preference and conversion", () => {
    const exit = readInputs(readCaseFile("edge-08-preferred-warrant", "inputs.json"));
    const [, , converts] = findBreakpoints(prepare(exit.capTable, exit.exitDate), exit.range);
    expect(converts!.reasons[0]!.text).toMatch(/^Seed Preferred converts to common here\. Its 2,200,000 as-converted shares are worth \$2,200,000/);
  });
});

describe("a holder's name ending in s, in a breakpoint's reasons (11n2, item 5; 11o)", () => {
  it("takes the apostrophe alone, as the reference writes it (reference/tests/test_possessive.py)", () => {
    // A $200,000 post-money SAFE at an $8,000,000 cap beside 6,000,000 common: its Cash-Out Amount paid in full at
    // $200,000, and its switch to the Conversion Amount at $8,000,000. The engine's reasons are worded for founders
    // (M2d), the reference's as it was, so only whose SAFE it is is compared.
    const capTable = readCapTable({
      holders: [{ id: "founder", name: "Founder" }, { id: "angels", name: "Seed Angels" }],
      securities: [{ id: "common", name: "Common Stock", kind: "common" }],
      seniority: [],
      positions: [{ holder: "founder", security: "common", shares: 6000000 }],
      unconverted_safes: [{ id: "safe_1", holder: "angels", purchase_amount: "200000", post_money_cap: "8000000" }],
    });
    const found = findBreakpoints(prepare(capTable), [new D(0), new D(20000000)]);
    expect(found.flatMap((b) => b.reasons.map((r) => [b.exitValue.toFixed(), r.text.split(" SAFE ")[0]]))).toEqual([
      ["200000", "Seed Angels'"],
      ["8000000", "Seed Angels'"],
    ]);
  });
});
