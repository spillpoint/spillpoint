// Files the page saved before 0.7.0 (07d2). 0.7.0 names the series a round's SAFEs convert into `<series>_safes`,
// where it was `<series>_shadow` (07b), and an older file names it wherever a round refers to it, so saved files move
// to version 7, renaming it as they open. The two fixtures were saved by the page at v0.6.0 (fixtures/README.md):
// the Millrace example as it opens, and a company built on the page, its Series A converting two SAFEs at two prices
// and a Series B after it. results-0.6.0.json is what 0.6.0's engine paid on each, as the page opened it. Since 11j1a
// the page saves version 8, the record and the modeling apart: each fixture's rounds are its record, as renamed.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { D, findBreakpoints, prepare, readExit, solve, toCents } from "spillpoint";
import { describe, expect, it } from "vitest";

import { App } from "../src/App.tsx";

import { VERSION, fileText, readFile } from "../src/file.ts";
import { exitOf, version7Text } from "./payouts.ts";

const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, "fixtures", name), "utf8");
interface Recorded {
  breakpoints: { exitValue: string; jumps: boolean; reasons: { code: string; subject: string[] }[] }[];
  payouts: Record<string, { holders: Record<string, string>; classes: Record<string, string> }>;
}
const recorded = JSON.parse(fixture("results-0.6.0.json")) as Record<string, Recorded>;
/** 0.6.0's id for a series from SAFEs, as 0.7.0 names it. */
const renamed = (id: string) => id.replace(/_shadow(_\d+)?$/, "_safes$1");
const totals = (m: Map<string, D>) => Object.fromEntries([...m].map(([k, v]) => [k, v.toString()]));

/** A file as the page opens it and saves it back. */
function savedBack(text: string): string {
  const opened = readFile(text);
  if (!opened.ok) throw new Error(opened.message);
  return fileText(opened.name, opened.draft, opened.view ?? undefined, opened.rounds, opened.origin, opened.trials);
}

it("saves files as version 8", () => {
  expect(VERSION).toBe(8);
});

describe.each(["millrace-saved-0.6.0.json", "company-saved-0.6.0.json"])("%s, saved by the page at v0.6.0", (name) => {
  const text = fixture(name);
  const want = recorded[name]!;

  it("names a series from SAFEs as 0.6.0 did", () => {
    expect(text).toMatch(/_shadow/);
    expect(JSON.parse(text).version).toBe(6);
  });

  it("opens, and gives 0.6.0's breakpoints, their reasons and jumps exactly and their exit values to the cent and within $10⁻¹⁵, and its payouts to all 40 digits", () => {
    const exit = readExit(exitOf(text));
    const pc = prepare(exit.capTable, exit.exitDate);
    const found = findBreakpoints(pc, exit.range);
    expect(found.map((b) => ({ jumps: b.jumps, reasons: b.reasons.map((r) => ({ code: r.code, subject: r.subject })) }))).toEqual(
      want.breakpoints.map((b) => ({ jumps: b.jumps, reasons: b.reasons.map((r) => ({ ...r, subject: r.subject.map(renamed) })) })),
    );
    // A breakpoint's exit value is worked out from readings the search takes near it, and since 10j it takes them in
    // other places, so past about its 27th digit it can differ from 0.6.0's (Jordan, 10j).
    found.forEach((b, i) => {
      const was = new D(want.breakpoints[i]!.exitValue);
      expect(toCents(b.exitValue), `breakpoint ${i}`).toBe(toCents(was));
      expect(b.exitValue.minus(was).abs().lte("1e-15"), `breakpoint ${i}: ${b.exitValue.toString()}, 0.6.0 ${was.toString()}`).toBe(true);
    });
    for (const [x, p] of Object.entries(want.payouts)) {
      const { payout } = solve(pc, new D(x)).answers[0]!;
      expect(totals(payout.holderTotals), `${x}: holders`).toEqual(p.holders);
      expect(totals(payout.classTotals), `${x}: classes`).toEqual(Object.fromEntries(Object.entries(p.classes).map(([k, v]) => [renamed(k), v])));
    }
  });

  it("opens on the page, which said its rounds couldn't be built before 07d2", async () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText("Open a saved cap table"), { target: { files: [new File([text], name, { type: "application/json" })] } });
    await screen.findByText(`Opened ${name}.`);
    expect(screen.queryAllByRole("alert").map((a) => a.textContent)).toEqual([]);
    fireEvent.click(screen.getByRole("tab", { name: "Rounds" }));
    expect(within(document.getElementById("panel-rounds")!).queryAllByRole("alert")).toEqual([]);
  });

  it("saves back as version 8, with no _shadow left, and opens again to the same", () => {
    const saved = savedBack(text);
    expect(JSON.parse(saved).version).toBe(8);
    // Its rounds are the record, as renamed; Modeling starts where its payouts ran, with no trial rounds.
    const opened = readFile(text);
    expect(opened.ok && [JSON.parse(saved).events, JSON.parse(saved).modeling.from]).toEqual(opened.ok && [opened.rounds!.events, { after_event: opened.rounds!.after }]);
    expect(saved).not.toMatch(/_shadow/);
    expect(saved).toMatch(/_safes/);
    expect(exitOf(saved)).toEqual(exitOf(text));
    expect(savedBack(saved)).toBe(saved);
  });
});

describe("what the migration leaves alone", () => {
  it("opens a version 6 file saved since 0.7.0's names, already with _safes, unchanged", () => {
    const opened7 = readFile(fixture("company-saved-0.6.0.json"));
    if (!opened7.ok) throw new Error(opened7.message);
    const current = { ...JSON.parse(version7Text(opened7.name, opened7.draft, undefined, opened7.rounds)), version: 6 };
    const opened = readFile(JSON.stringify(current));
    if (!opened.ok) throw new Error(opened.message);
    expect(opened.rounds!.events).toEqual(current.events);
  });

  it("leaves a series the file declares itself, though its id ends in _shadow: a holder's Seed Shadow", () => {
    const file = {
      format: "spillpoint", version: 6, name: "Declared",
      holders: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }],
      events: [
        { id: "founding", date: null, type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ holder: "a", shares: "1000000" }] },
        {
          id: "earlier", date: null, type: "issue",
          security: { id: "seed_shadow", name: "Seed Shadow", kind: "preferred", original_issue_price: "1", preference_multiple: "1", participation: "non_participating" },
          issues: [{ holder: "b", shares: "100000" }],
        },
        {
          id: "seed", date: null, type: "priced_round",
          series: { id: "seed", name: "Seed Preferred", kind: "preferred", preference_multiple: "1", participation: "non_participating", cap_multiple: null, anti_dilution: "none" },
          pre_money: "5000000", investments: [{ holder: "c", amount: "1000000" }], pool_target_unissued_percent_post: null,
          seniority: [["seed", "seed_shadow"]],
        },
      ],
      cap_table_after_event: "seed", range: ["0", "20000000"],
    };
    const opened = readFile(JSON.stringify(file));
    if (!opened.ok) throw new Error(opened.message);
    expect(opened.rounds!.events.at(-1)!.seniority).toEqual([["seed", "seed_shadow"]]);
    expect(savedBack(JSON.stringify(file))).toContain('"seed_shadow"');
  });

  it("opens a version 6 file with no rounds as before", () => {
    const file = {
      format: "spillpoint", version: 6, name: "Entered",
      cap_table: {
        holders: [{ id: "a", name: "A" }, { id: "b", name: "B" }],
        securities: [
          { id: "common", name: "Common Stock", kind: "common" },
          { id: "seed", name: "Seed Preferred", kind: "preferred", original_issue_price: "1.5", preference_multiple: "1", participation: "non_participating" },
        ],
        seniority: [["seed"]],
        positions: [{ holder: "a", security: "common", shares: 8000000 }, { holder: "b", security: "seed", shares: 2000000 }],
      },
      range: ["0", "60000000"],
    };
    const asSix = readFile(JSON.stringify(file));
    const asSeven = readFile(JSON.stringify({ ...file, version: 7 }));
    if (!asSix.ok || !asSeven.ok) throw new Error("both should open");
    expect(asSix.draft).toEqual(asSeven.draft);
    expect(savedBack(JSON.stringify(file))).toEqual(savedBack(JSON.stringify({ ...file, version: 7 })));
  });
});
