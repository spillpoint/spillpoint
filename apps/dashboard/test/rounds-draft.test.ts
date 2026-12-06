// The rounds as the editor holds them (M4j): every locked round case comes
// back from the editor exactly as written; percentages become exact
// fractions; typed amounts become the engine's numbers; an engine error
// finds the field it names; and which SAFEs and notes are outstanding, read
// from the events as typed, is what the engine builds (M5k).

import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import { buildCapTables } from "spillpoint";
import { describe, expect, it } from "vitest";

import type { Rounds } from "../src/rounds.ts";
import {
  addEvent, addHolder, asFraction, buildRounds, convertibles, draftFromRounds, eventFieldId, eventsNaming, holderFieldId, locate, outstandingAtSale,
  outstandingBefore, setEvent,
} from "../src/roundsDraft.ts";

const casesDir = resolve(import.meta.dirname, "../../../cases");
const roundsOf = (name: string): Rounds => {
  const inputs = JSON.parse(readFileSync(resolve(casesDir, name, "inputs.json"), "utf8"));
  const last = inputs.events.at(-1).id;
  return { holders: inputs.holders, events: inputs.events, after: inputs.exit?.cap_table_after_event ?? last };
};
const ROUND_CASES = readdirSync(casesDir, { withFileTypes: true })
  // OCF cases (C16) hold a package, and OCX cases (C18) a workbook, not inputs.json.
  .filter((d) => d.isDirectory() && !d.name.startsWith("ocf-") && !d.name.startsWith("ocx-"))
  .filter((d) => !d.name.startsWith("ledger-")) // C21: a ledger isn't a company the page builds from rounds yet (11j).
  .filter((d) => !d.name.startsWith("history-")) // C22: an OCF package read as a ledger, with no inputs.json.
  .map((d) => d.name)
  .filter((name) => JSON.parse(readFileSync(resolve(casesDir, name, "inputs.json"), "utf8")).events);

describe("loading rounds into the editor and building them back", () => {
  const fromFounding = ROUND_CASES.filter((name) => roundsOf(name).events[0]!.type !== "start");
  const fromATable = ROUND_CASES.filter((name) => !fromFounding.includes(name));

  it.each(fromFounding)("gives back %s exactly as written", (name) => {
    const rounds = roundsOf(name);
    expect(buildRounds(draftFromRounds(rounds))).toEqual(rounds);
  });

  // R31: the starting table is held as the cap table editor holds one, so it's written back as that editor writes a
  // table (shares as strings, a conversion price equal to the issue price left out): the same table to the engine.
  it.each(fromATable)("gives back %s as written, its starting table the same to the engine", (name) => {
    const rounds = roundsOf(name);
    const back = buildRounds(draftFromRounds(rounds));
    const { cap_table: table, ...start } = back.events[0]!;
    const { cap_table: given, ...written } = rounds.events[0]!;
    expect({ ...back, events: back.events.slice(1) }).toEqual({ ...rounds, events: rounds.events.slice(1) });
    expect(start).toEqual(written);
    const read = (t: unknown) => buildCapTables({ holders: rounds.holders, events: [{ ...written, cap_table: t }] })[0]!.capTable;
    expect(read(table)).toEqual(read(given));
  });

  it("holds discounts and interest rates as the percentages people type", () => {
    const safe = draftFromRounds(roundsOf("edge-15-safe-discount-beats-cap")).events.find((e) => e.json.type === "safes")!;
    expect((safe.json.safes as Record<string, unknown>[])[0]).toMatchObject({ discount: "20" });
    const note = draftFromRounds(roundsOf("edge-19a-note-converts-with-pool")).events.find((e) => e.json.type === "notes")!;
    expect((note.json.notes as Record<string, unknown>[])[0]).toMatchObject({ interest_rate: "6", discount: "20" });
  });

  it("names holders by the editor's keys, and gives a new one an id from its name", () => {
    const d = addHolder(draftFromRounds(roundsOf("millrace")));
    const fresh = d.holders.at(-1)!;
    const renamed = { ...d, holders: d.holders.map((h) => (h.key === fresh.key ? { ...h, name: "Bea Novak" } : h)) };
    expect(buildRounds(renamed).holders.at(-1)).toEqual({ id: "bea_novak", name: "Bea Novak" });
    expect(eventsNaming(renamed, fresh.key)).toBe(0);
    // Ana is named in the founding issue only.
    expect(eventsNaming(renamed, renamed.holders[0]!.key)).toBe(1);
  });
});

describe("what people type", () => {
  it("turns percentages into exact fractions, never through floating point", () => {
    expect(asFraction("6.5")).toBe("0.065");
    expect(asFraction("6.5%")).toBe("0.065");
    expect(asFraction("20")).toBe("0.2");
    // 0.1 + 0.2 in floating point is 0.30000000000000004; exactly, it's 0.3.
    expect(asFraction("30.000000000000001")).toBe("0.30000000000000001");
    expect(asFraction("")).toBe("");
    expect(asFraction("a fifth")).toBe("a fifth");
  });

  it("reads typed amounts, share counts, percentages and multiples as the engine's numbers", () => {
    const d = draftFromRounds(roundsOf("millrace"));
    const seed = d.events.find((e) => e.json.id === "seed")!;
    const founding = d.events.find((e) => e.json.id === "founding")!;
    const edited = setEvent(
      setEvent(d, seed.key, { ...seed.json, pre_money: "$7.5M", pool_target_unissued_percent_post: "18%", series: { ...(seed.json.series as object), preference_multiple: "1x" } }),
      founding.key,
      { ...founding.json, issues: [{ holder: d.holders[0]!.key, shares: "5,500,000" }, { ...(founding.json.issues as object[])[1], shares: "4,500,001" }] },
    );
    const built = buildRounds(edited);
    const builtSeed = built.events.find((e) => e.id === "seed")!;
    expect(builtSeed).toMatchObject({ pre_money: "7500000", pool_target_unissued_percent_post: "18", series: { preference_multiple: "1" } });
    // P9 (11j2c2): "5,500,000" typed where the file had the number 5500000 is that number again; another count is as typed.
    expect(built.events[0]!.issues).toEqual([{ holder: "ana", shares: 5500000 }, { holder: "dev", shares: "4500001" }]);
  });

  it("leaves out a field typed blank: a SAFE with no discount, an event with no date", () => {
    const d = draftFromRounds(roundsOf("edge-15-safe-discount-beats-cap"));
    const safe = d.events.find((e) => e.json.type === "safes")!;
    const blank = setEvent(d, safe.key, { ...safe.json, date: "", safes: [{ ...(safe.json.safes as Record<string, unknown>[])[0], discount: "" }] });
    const built = buildRounds(blank).events.find((e) => e.type === "safes")!;
    expect(built.date).toBeNull();
    expect((built.safes as Record<string, unknown>[])[0]!.discount).toBeNull();
  });
});

describe("where the engine's message goes", () => {
  const d = draftFromRounds(roundsOf("millrace"));
  const seed = d.events[5]!;

  it("finds the event and the field a path names, and the fields above it", () => {
    // 11l3, item 7: a problem with one line of an event names the line, its holder's investment here.
    expect(locate(d, "inputs.events[5].investments[0].amount", 'inputs.events[5].investments[0].amount: "a lot" is not an exact number (an integer, a decimal, or "a/b")')).toEqual({
      message: 'Harbor Lane Ventures Fund I\'s investment in Seed Preferred: "a lot" is not an exact number (an integer, a decimal, or "a/b")',
      event: seed.key,
      fields: [eventFieldId(seed.key, "investments[0].amount"), eventFieldId(seed.key, "investments[0]"), eventFieldId(seed.key, "investments")],
    });
    expect(eventFieldId(seed.key, "series.preference_multiple")).toBe(`ev-${seed.key}-series-preference_multiple`);
  });

  it("finds a holder, and keeps the path of a message that names no field", () => {
    expect(locate(d, "inputs.holders[2].name", "inputs.holders[2].name: expected a non-empty string").fields).toEqual([holderFieldId(d.holders[2]!.key)]);
    expect(locate(d, "exit.cap_table_after_event", "exit.cap_table_after_event: no event x in inputs.events")).toEqual({
      message: "exit.cap_table_after_event: No event x in inputs.events",
      event: null,
      fields: [],
    });
  });
});

describe("SAFEs and notes, read from the events as typed (M5k)", () => {
  /** The ids of the SAFEs and notes the page says are outstanding after each event. */
  const predicted = (d: ReturnType<typeof draftFromRounds>) => {
    const at = (key: string | null) => (key === null ? Infinity : d.events.findIndex((e) => e.key === key));
    return d.events.map((_, k) => convertibles(d).filter((c) => at(c.event) <= k && at(c.convertedBy) > k).map((c) => c.id).sort());
  };

  // Against the locked case's own record of each cap table, from the reference calculator: independent of the
  // engine, and there for the cases the engine reads only from 03g. A starting table's SAFEs and notes count from
  // the start (R31, 05b3).
  it.each(ROUND_CASES)("%s: the SAFEs and notes outstanding after each event are the ones the locked case records", (name) => {
    const rounds = roundsOf(name);
    const expected = JSON.parse(readFileSync(resolve(casesDir, name, "expected.json"), "utf8")) as {
      cap_tables: { cap_table: { unconverted_safes?: { id: string }[]; unconverted_notes?: { id: string }[] } }[];
    };
    const recorded = expected.cap_tables.map((t) => [...(t.cap_table.unconverted_safes ?? []), ...(t.cap_table.unconverted_notes ?? [])].map((x) => x.id).sort());
    expect(predicted(draftFromRounds(rounds))).toEqual(recorded);
  });

  it("follows each round's choice: SAFEs convert unless it says not to, notes only when it says so", () => {
    const d = draftFromRounds(roundsOf("edge-19a-note-converts-with-pool"));
    const round = d.events.find((e) => e.json.type === "priced_round")!;
    expect(convertibles(d).map((c) => [c.kind, c.convertedBy])).toEqual([["note", round.key]]);
    const declined = setEvent(d, round.key, { ...round.json, convert_notes: false });
    expect(convertibles(declined).map((c) => c.convertedBy)).toEqual([null]);
    // Still outstanding just before that round, so the round can still choose to convert it.
    expect(outstandingBefore(declined, round.key)).toHaveLength(1);
    expect(outstandingAtSale(declined)).toHaveLength(1);
  });

  it("is outstanding at the sale when the payouts use a cap table from before the round that converts it", () => {
    const d = draftFromRounds(roundsOf("millrace"));
    expect(outstandingAtSale(d)).toEqual([]);
    const early = { ...d, after: "option_pool" };
    const seed = d.events.find((e) => e.json.id === "seed")!;
    expect(outstandingAtSale(early).map((c) => c.convertedBy)).toEqual([seed.key, seed.key]);
  });

  it("starts a new priced round converting the notes still outstanding, as it does the SAFEs", () => {
    const d = addEvent(draftFromRounds(roundsOf("millrace")), "priced_round", null);
    expect(d.events.at(-1)!.json.convert_notes).toBe(true);
    expect(d.events.at(-1)!.json.convert_safes).toBeUndefined();
  });
});

describe("warrants and a round's dividends, as typed (M5k2)", () => {
  it("holds case 23's dividend rate as the percentage people type, and gives it back exactly", () => {
    const d = draftFromRounds(roundsOf("edge-23-dividends-from-a-round"));
    const round = d.events.find((e) => e.json.type === "priced_round")!;
    expect((round.json.series as Record<string, Record<string, unknown>>).cumulative_dividend).toMatchObject({ rate: "8" });
    expect(buildRounds(d)).toEqual(roundsOf("edge-23-dividends-from-a-round"));
  });

  it("names case 22's lender in its warrants event, so the lender can't be removed while named", () => {
    const d = draftFromRounds(roundsOf("edge-22-warrants-issued"));
    const lender = d.holders.find((h) => h.fileId === "lender_l")!;
    expect(eventsNaming(d, lender.key)).toBe(1);
  });

  it("adds warrants with their holder and what they buy not chosen yet, and their amounts blank (11l3, item 1)", () => {
    const d = addEvent(draftFromRounds(roundsOf("millrace")), "issue_warrants", null);
    expect(d.events.at(-1)!.json).toEqual({ id: "warrants", date: "", type: "issue_warrants", warrants: [{ holder: "", shares: "", strike: "", underlying: "" }] });
  });
});
