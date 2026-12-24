// An OCF export opened with its history, then exported from the page (12d2; notes/plan-ocf-history.md, answer 9 and
// section 6; ASSUMPTIONS P18, P20, O16), clicked through in a simulated browser.
//
// - **What it asks:** Quillfern, Millrace and each of history-03's fixtures, opened with its history and exported as of
//   the package's date, ask only what the package didn't say, and write what it did.
// - **The amounts worked out:** a purchase still marked is written with no amount paid, so it's marked again when it's
//   read back; one retyped, or said to be the papers', is written.
// - **"This is the amount in the papers":** one mark cleared, nothing else changed, kept through a save.
// - **The review's lines:** one for each kind of note, naming its series, in both choices; the summary's counts as before.

import { fireEvent, render, screen, within } from "@testing-library/react";
import { readOcfLedger } from "spillpoint";
import type { OcfFile } from "spillpoint";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { applyPackageChange, fixturePackage, historyFixtureNames, quillfernFormedIn } from "../../../packages/engine/test/support/history.ts";
import { packageFiles } from "../../../packages/engine/test/support/ocf.ts";
import { App } from "../src/App.tsx";
import { ocfSource } from "../src/importSources.ts";
import { importOcf, onceForSeries } from "../src/ocfImport.ts";
import { readZip } from "../src/zip.ts";
import { ANALYSIS_TIMEOUT } from "./analysis.ts";
import { asCapTable, ledger, openTab } from "./parts.ts";

type Json = Record<string, any>;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

const QUILLFERN = packageFiles("ocf-12-ledger");
const MILLRACE = packageFiles("ocf-11-millrace");
const LARKSPUR = packageFiles("ocf-01-larkspur");
const fixture = (name: string) => fixturePackage("history-03-read", name, "ocf-12-ledger");

let downloads: { blob: Blob; name: string }[];
beforeEach(() => {
  downloads = [];
  let made: Blob | null = null;
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob: Blob) => ((made = blob), "blob:saved") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: () => {} });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ blob: made!, name: this.download });
  });
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => vi.restoreAllMocks());

const upload = async (files: OcfFile[]) => {
  const company = (files.find((f) => (f.content as Json).file_type === "OCF_MANIFEST_FILE")!.content as Json).issuer.legal_name as string;
  fireEvent.change(screen.getByLabelText(/Open a cap table export/), { target: { files: files.map((f) => new File([JSON.stringify(f.content)], f.name, { type: "application/json" })) } });
  return screen.findByRole("region", { name: `Importing ${company}` });
};
const participates = (panel: HTMLElement) => fireEvent.click(within(within(panel).getByRole("group", { name: "Does Series B Preferred participate?" })).getByLabelText(/^Participating, without a cap/));
/** What a fixture asks before it's used, answered. */
const answerImport = (panel: HTMLElement) => {
  const plan = within(panel).queryByRole("group", { name: "Do cancelled grants and repurchased plan stock go back to the plan?" });
  if (plan) fireEvent.click(within(plan).getByLabelText("Yes, they go back to the plan"));
  const sale = within(panel).queryByLabelText("When is the sale?");
  if (sale) type(sale, "2026-06-30");
};
const use = async (files: OcfFile[], answer: (panel: HTMLElement) => void = answerImport) => {
  answer(await upload(files));
  click("Use this cap table");
  await screen.findByText(/^Imported .* with its history\./);
};
const openHistory = async (files: OcfFile[], answer?: (panel: HTMLElement) => void) => {
  const page = render(<App />);
  await use(files, answer);
  return page;
};
const save = async (): Promise<{ json: Json; text: string }> => {
  click("Save");
  const text = await downloads.at(-1)!.blob.text();
  return { json: JSON.parse(text) as Json, text };
};
const openFile = async (text: string) => {
  fireEvent.change(screen.getByLabelText("Open a saved cap table"), { target: { files: [new File([text], "saved.json", { type: "application/json" })] } });
  await screen.findByText("Opened saved.json.");
};

const exportPanel = () => document.querySelector<HTMLElement>(".ocf-export")!;
const openExport = (date: string) => {
  openTab("Table");
  type(document.getElementById("table-as-of")!, date);
  click("Export to OCF");
};
const left = () => exportPanel().querySelector(".ocf-export__left")?.textContent ?? null;
const questions = () =>
  [...exportPanel().querySelectorAll<HTMLElement>("fieldset .field")].map((f) => ({
    label: f.querySelector("label")!.textContent!,
    el: f.querySelector<HTMLInputElement | HTMLSelectElement>("input, select")!,
    group: f.closest("fieldset")!.querySelector("legend")!.textContent!,
    problem: f.querySelector(".field-error")?.textContent ?? null,
  }));
/** The questions still blank, as the page asks them. */
const asked = () => questions().filter((q) => q.el.value === "").map((q) => `${q.group}: ${q.label}`);
/** The .zip downloaded, read back by the page's own reader, as the import reads a package. */
const downloaded = async (): Promise<OcfFile[]> => {
  click("Download the OCF package");
  const entries = await readZip(new Uint8Array(await downloads.at(-1)!.blob.arrayBuffer()));
  return entries.map((e) => ({ name: e.name, content: JSON.parse(new TextDecoder().decode(e.bytes)) as Json }));
};
const objects = (files: OcfFile[]) => files.flatMap((f) => ((f.content as Json).items ?? []) as Json[]);
/** Each issuance's amount paid, by its lot, where it's written. */
const costBasis = (files: OcfFile[]) => Object.fromEntries(objects(files).filter((o) => o.cost_basis).map((o) => [o.security_id, o.cost_basis.amount]));

const MARK = "Worked out from its shares and price. The export gave no amount.";
const card = (title: RegExp) => within(ledger()).getByRole("heading", { level: 3, name: title }).closest("li")!;
const marks = (li: Element) => [...li.querySelectorAll(".rounds__lines > li")].filter((l) => l.textContent!.includes(MARK)).map((l) => l.firstChild!.textContent);
const edit = (li: Element) => fireEvent.click(within(li as HTMLElement).getByRole("button", { name: /^Edit / }));
const IN_PAPERS = /^This is the amount in the papers/;
const buttons = (li: Element) => within(li as HTMLElement).queryAllByRole("button", { name: IN_PAPERS });

// ---------- what an export after the import asks ----------

/** What each package didn't say, by hand: everything else an export asks, every package says. */
const NOT_SAID: Record<string, string[]> = {
  // A stock cancellation gives no price, and it's read as a repurchase, whose price OCF asks for.
  "stock-cancellation.json": ["Founder B's 400,000 Common Stock repurchased: the price paid a share"],
  // An exercise in part: writeOcf writes the rest as a warrant of its own, then cancels it, and the package has neither.
  "warrant-exercised-in-part.json": ["the price paid for the warrant itself", ": why"],
};

describe("an export after the import asks only what the package didn't say", () => {
  it.each([["Quillfern", QUILLFERN], ["Millrace", MILLRACE], ...historyFixtureNames("history-03-read").map((n) => [n, fixture(n)])] as [string, OcfFile[]][])(
    "%s",
    async (name, files) => {
      await openHistory(files, name === "Millrace" ? participates : answerImport);
      openExport(readOcfLedger(files).as_of);
      const want = NOT_SAID[name] ?? [];
      const blank = asked();
      expect(blank).toHaveLength(want.length);
      want.forEach((w, i) => expect(blank[i]).toContain(w));
      expect(left()).toBe(want.length === 0 ? null : `${want.length === 1 ? "1 answer is" : `${want.length} answers are`} left before the download.`);
      expect(questions().flatMap((q) => q.problem ?? [])).toEqual([]);
      if (want.length > 0) return;
      // What it writes is what the package said: each class's votes a share, and how a conversion rounds.
      const out = await downloaded();
      const said = (from: OcfFile[]) =>
        objects(from)
          .filter((o) => o.object_type === "STOCK_CLASS")
          .map((o) => [o.id, o.votes_per_share, o.conversion_rights?.[0]?.conversion_mechanism?.rounding_type ?? null])
          .sort();
      const written = said(out);
      expect(said(files).filter(([id]) => written.some(([w]) => w === id))).toEqual(written);
    },
    ANALYSIS_TIMEOUT,
  );

  it("writes the package's own answers, not a usual one: its votes, its rounding, its cancellation's words, its country", async () => {
    const files = applyPackageChange(QUILLFERN, [
      { op: "set", path: "series_a.votes_per_share", value: "10" },
      { op: "set", path: "seed.conversion_rights[0].conversion_mechanism.rounding_type", value: "CEILING" },
      { op: "set", path: "tx-10.seniority", value: 3 },
    ]);
    const issuer = (files.find((f) => (f.content as Json).file_type === "OCF_MANIFEST_FILE")!.content as Json).issuer as Json;
    Object.assign(issuer, { country_of_formation: "CA" });
    delete issuer.country_subdivision_of_formation;
    await openHistory(files);
    openExport("2025-12-31");
    expect(asked()).toEqual([]);
    // With no state on the record the export would ask for one: the package's country is the answer instead.
    const country = questions().find((q) => /country/.test(q.label))!;
    expect([country.label, country.el.value]).toEqual(["The country it's incorporated in, by its two-letter code", "CA"]);
    expect(questions().some((q) => q.label === "The state it's incorporated in")).toBe(false);

    const out = await downloaded();
    const byId = new Map(objects(out).map((o) => [o.id, o]));
    expect(byId.get("series_a")!.votes_per_share).toBe("10");
    expect(byId.get("seed")!.conversion_rights[0].conversion_mechanism.rounding_type).toBe("CEILING");
    expect(objects(out).find((o) => o.object_type === "TX_CONVERTIBLE_ISSUANCE")!.seniority).toBe(3);
    expect(objects(out).filter((o) => o.object_type === "TX_EQUITY_COMPENSATION_CANCELLATION").map((o) => o.reason_text)).toEqual([
      "Unvested when Employee E left.",
      "Left before the one-year cliff.",
    ]);
    expect((out.find((f) => f.name === "Manifest.ocf.json")!.content as Json).issuer.country_of_formation).toBe("CA");
  }, ANALYSIS_TIMEOUT);

  it("keeps a Brazilian company's country with its state: BR-SC on the Company card, BR and SC in the export, neither asked (12d3)", async () => {
    await openHistory(quillfernFormedIn({ country: "BR", subdivision: "SC" }));
    openTab("Ledger");
    const card = screen.getByRole("region", { name: "Company" });
    expect(card.textContent).toContain("Incorporated in BR-SC on Jan 15, 2021");
    fireEvent.click(within(card).getByRole("button", { name: "Edit" }));
    expect((within(card).getByLabelText("State of incorporation") as HTMLInputElement).value).toBe("BR-SC");

    openExport("2025-12-31");
    expect(asked()).toEqual([]);
    expect(questions().filter((q) => /country|state/.test(q.label))).toEqual([]);
    expect(exportPanel().textContent).not.toContain("state of incorporation");
    const { issuer } = (await downloaded()).find((f) => f.name === "Manifest.ocf.json")!.content as Json;
    expect([issuer.country_of_formation, issuer.country_subdivision_of_formation]).toEqual(["BR", "SC"]);
  }, ANALYSIS_TIMEOUT);

  it("shows a cancellation's reason in the package's words, to change or clear in place, and says where answers came from", async () => {
    await openHistory(QUILLFERN);
    openExport("2025-12-31");
    expect(exportPanel().textContent).toContain("Any filled in already are your own answers, or what the export this was opened from says; nothing else is filled in for you.");
    const why = () => questions().find((q) => /^Employee E's .* cancelled: why$/.test(q.label))!;
    expect([why().el.tagName, why().el.value]).toEqual(["INPUT", "Unvested when Employee E left."]);
    type(why().el, "");
    expect([why().el.tagName, left()]).toEqual(["INPUT", "1 answer is left before the download."]);
    type(why().el, "Left in February.");
    expect(left()).toBeNull();
    const kept = (await save()).json.ocf_answers as Json[];
    expect(kept.filter((a) => a.field === "reason_text").map((a) => a.value)).toEqual(["Left in February.", "Left before the one-year cliff."]);
  }, ANALYSIS_TIMEOUT);

  it("keeps in the file nothing the record has a place for", () => {
    for (const files of [QUILLFERN, MILLRACE, ...historyFixtureNames("history-03-read").map(fixture)]) {
      const fields = readOcfLedger(files).export_answers.map((a) => a.field.split(".").at(-1));
      // P18's homes: the Company card's, a class's authorized shares, a holder's kind, an issue's price paid.
      for (const home of ["legal_name", "formation_date", "initial_shares_authorized", "stakeholder_type", "share_price"]) expect(fields).not.toContain(home);
    }
  });
});

// ---------- the amounts worked out ----------

describe("a purchase whose amount was worked out, exported", () => {
  const amounts = (json: Json) => (json.events as Json[]).filter((e) => e.type === "recorded_round").map((e) => e.purchases.map((p: Json) => [p.lot, p.amount]));
  const FOUR = { seed: ["sec-09"], series_a: ["sec-16", "sec-17"], series_b: ["sec-22"] };

  it("is written with no amount paid, and is marked again, at the same amount, when the export is opened: Millrace's four", async () => {
    const page = await openHistory(MILLRACE, participates);
    const first = (await save()).json;
    expect(first.worked_out_amounts).toEqual(FOUR);
    openExport("2025-03-31");
    // Nothing is noted about an amount that isn't written.
    expect(exportPanel().textContent).not.toMatch(/cost basis|amount paid/i);
    const out = await downloaded();
    expect(costBasis(out)).toEqual({});
    page.unmount();

    await openHistory(out, participates);
    const again = (await save()).json;
    // The same four lots. A round read back is named by its Financing, whose id can't be its series' (O16, O24).
    expect(again.worked_out_amounts).toEqual({ "financing:seed": FOUR.seed, "financing:series_a": FOUR.series_a, "financing:series_b": FOUR.series_b });
    expect(amounts(again)).toEqual(amounts(first));
    expect(marks(card(/Series A Preferred, recorded as issued$/))).toHaveLength(2);
  }, ANALYSIS_TIMEOUT);

  it("is written once it's retyped, and no other is: Ridgeline's $9,000,000", async () => {
    await openHistory(MILLRACE, participates);
    const seriesA = () => card(/Series A Preferred, recorded as issued$/);
    edit(seriesA());
    type(within(seriesA()).getAllByLabelText("Amount ($)")[0]!, "9,000,000");
    openExport("2025-03-31");
    expect(costBasis(await downloaded())).toEqual({ "sec-16": "9000000" });
  }, ANALYSIS_TIMEOUT);
});

describe("This is the amount in the papers", () => {
  const seed = () => card(/Seed Preferred, recorded as issued$/);
  const seriesA = () => card(/Series A Preferred, recorded as issued$/);

  it("clears that purchase's mark and nothing else, keeps it cleared through a save, and has its amount written", async () => {
    await openHistory(QUILLFERN);
    const before = await save();
    expect(screen.queryByText("Not saved")).toBeNull();
    edit(seed());
    expect(buttons(seed()).map((b) => [b.textContent, b.getAttribute("aria-label")])).toEqual([
      ["This is the amount in the papers", "This is the amount in the papers: purchase 1, Seed Fund T"],
    ]);
    const amount = within(seed()).getAllByLabelText("Amount ($)")[0] as HTMLInputElement;
    // Worked out at exactly what was wired: pasting the papers' own number over it changes nothing, so the mark stays.
    expect(amount.value).toBe("3000000");
    type(amount, "3000000");
    expect(marks(seed())).toHaveLength(1);

    fireEvent.click(buttons(seed())[0]!);
    expect([marks(seed()), buttons(seed())]).toEqual([[], []]);
    expect(within(seed()).queryByText(new RegExp(MARK.slice(0, 30)))).toBeNull();
    expect(amount.value).toBe("3000000");
    // The button is gone, and the focus is on the amount it was about.
    expect(document.activeElement).toBe(amount);
    expect(marks(seriesA())).toHaveLength(2);

    // It's an edit like any other: the record is "Not saved" until it's saved, leaving the page asks first, and a save keeps it.
    expect(screen.getByText("Not saved")).toBeTruthy();
    const leaving = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(leaving);
    expect(leaving.defaultPrevented).toBe(true);
    const after = await save();
    expect(screen.queryByText("Not saved")).toBeNull();
    expect(after.json).toEqual({ ...before.json, worked_out_amounts: { series_a: ["pa-u1", "pa-t1"] } });
    await openFile(after.text);
    expect([marks(seed()).length, marks(seriesA()).length]).toEqual([0, 2]);
    expect((await save()).text).toBe(after.text);

    openExport("2025-12-31");
    expect(costBasis(await downloaded())).toEqual({ "ps-t1": "3000000" });
  }, ANALYSIS_TIMEOUT);

  it("is beside each marked purchase, one at a time, and goes with the last mark", async () => {
    await openHistory(QUILLFERN);
    edit(seriesA());
    expect(buttons(seriesA())).toHaveLength(2);
    fireEvent.click(buttons(seriesA())[1]!);
    expect(marks(seriesA())).toHaveLength(1);
    expect((await save()).json.worked_out_amounts).toEqual({ seed: ["ps-t1"], series_a: ["pa-u1"] });
    fireEvent.click(buttons(seriesA())[0]!);
    edit(seed());
    fireEvent.click(buttons(seed())[0]!);
    expect((await save()).json.worked_out_amounts).toBeUndefined();
  }, ANALYSIS_TIMEOUT);

  it("is on a later closing's purchase too, and on none whose amount the export gives", async () => {
    await openHistory(fixture("later-closing.json"));
    const closing = () => card(/later closing/i);
    edit(closing());
    fireEvent.click(buttons(closing())[0]!);
    expect(marks(closing())).toEqual([]);
    edit(seed());
    expect(buttons(seed())).toHaveLength(1);
  }, ANALYSIS_TIMEOUT);
});

// ---------- one line for each kind of note ----------

const read = async (files: OcfFile[]) => {
  const r = await importOcf(files.map((f) => ({ name: f.name, bytes: new TextEncoder().encode(JSON.stringify(f.content)) })));
  if (!r.ok) throw new Error(r.message);
  return r;
};
const ALL_FOUR = "Seed Preferred (from SAFEs), Seed Preferred, Series A Preferred and Series B Preferred";
const BOTH = "Seed Preferred and Series A Preferred";
const NO_ANTI_DILUTION = (all: string) => `OCF has no field for the anti-dilution of ${all}, so each is read as having none. A sale doesn't need it: any adjustment is already in the conversion price.`;
const NO_ANTI_DILUTION_ON_LEDGER = (all: string) =>
  `OCF has no field for the anti-dilution of ${all}, so each is read as having none. If the charter gives any of them some, set it on that series' round on the Ledger: ` +
  "the check of a later round reads it. A sale doesn't need it: any adjustment is already in the conversion price.";
const ROUNDING = (all: string) => `The conversions of ${all} say how to round converted shares. spillpoint converts without rounding, so a payout can differ by a fraction of a share.`;

describe("the review says each kind of note once, naming its series", () => {
  const lines = (panel: HTMLElement) => [...panel.querySelectorAll(".import__lines > li")].map((li) => li.firstChild!.textContent!);
  const about = (panel: HTMLElement, what: RegExp) => lines(panel).filter((l) => what.test(l));

  it("Millrace, in both choices: four series on anti-dilution and on rounding, one line each", async () => {
    render(<App />);
    const panel = await upload(MILLRACE);
    expect(about(panel, /anti-dilution/)).toEqual([NO_ANTI_DILUTION_ON_LEDGER(ALL_FOUR)]);
    expect(about(panel, /how to round/)).toEqual([ROUNDING(ALL_FOUR)]);
    // The three rounds' terms sheets, once; the purchases, the two rounds with one apart from the round with two.
    expect(about(panel, /term sheet/)).toEqual([
      "OCF has no field for the term sheet's pre-money or option pool, so the Seed Preferred, Series A Preferred and Series B Preferred rounds have neither. Add them to each on the Ledger, and its check compares the round with them.",
    ]);
    expect(about(panel, /no amount paid/)).toEqual([
      "The export gives no amount paid for the purchase in each of the Seed Preferred and Series B Preferred rounds, so each is worked out from its shares and price. The Ledger marks each until you enter or confirm the amount from the papers.",
      "The export gives no amount paid for the 2 purchases in the Series A Preferred round, so each is worked out from the shares and price. The Ledger marks each until you enter or confirm the amount from the papers.",
    ]);
    const CAPS = [
      "The participation caps of Seed Preferred (from SAFEs) and Seed Preferred equal their preferences, so each series is read as non-participating. OCF doesn't say whether a cap includes the preference.",
      "Series A Preferred's participation cap is read as including its preference, so it gets at most 2.75x its issue price in all. OCF doesn't say which.",
    ];
    expect(about(panel, /participation cap/)).toEqual(CAPS);

    asCapTable();
    expect(about(panel, /anti-dilution/)).toEqual([NO_ANTI_DILUTION(ALL_FOUR)]);
    expect(about(panel, /how to round/)).toEqual([ROUNDING(ALL_FOUR)]);
    expect(about(panel, /participation cap/)).toEqual(CAPS);
    expect(new Set(lines(panel)).size).toBe(lines(panel).length);
  });

  it("Quillfern, in both choices, and Larkspur, which has only the one", async () => {
    render(<App />);
    let panel = await upload(QUILLFERN);
    expect(about(panel, /anti-dilution/)).toEqual([NO_ANTI_DILUTION_ON_LEDGER(BOTH)]);
    expect(about(panel, /how to round/)).toEqual([ROUNDING(BOTH)]);
    // One cap is the preference and the other isn't, so they say different things.
    expect(about(panel, /participation cap/)).toHaveLength(2);
    asCapTable();
    expect(about(panel, /anti-dilution/)).toEqual([NO_ANTI_DILUTION(BOTH)]);
    expect(about(panel, /how to round/)).toEqual([ROUNDING(BOTH)]);
    panel = await upload(LARKSPUR);
    expect(about(panel, /anti-dilution/)).toEqual([NO_ANTI_DILUTION(BOTH)]);
    expect(about(panel, /how to round/)).toEqual([ROUNDING(BOTH)]);
    // Two holders who left aren't series: each keeps a line.
    expect(about(panel, /holds nothing/)).toHaveLength(2);
  });

  it("keeps the summary to share's counts, one for each note", async () => {
    const summary = ocfSource(await read(MILLRACE), "1.1.0").share();
    const [table, history] = [summary.find((l) => l.startsWith("Notes: "))!, summary.find((l) => l.startsWith("History notes: "))!];
    for (const line of [table, history]) {
      expect(line).toContain("no_anti_dilution_field 4");
      expect(line).toContain("conversion_rounding_not_modeled 4");
      expect(line).toContain("participation_cap_includes_preference 3");
    }
    expect(history).toContain("purchase_amounts_worked_out 3");
  });

  it("joins the kinds no case gives for two series, in words for both, and only where nothing but the series differs", async () => {
    const r = await read(QUILLFERN);
    if (!r.history.ok) throw new Error("refused");
    const tx = (id: string, object_type: string, stock_class_id: string, date: string) => ({ id, object_type, stock_class_id, date });
    const added = [
      tx("x1", "TX_STOCK_CLASS_CONVERSION_RATIO_ADJUSTMENT", "seed", "2024-06-15"),
      tx("x2", "TX_STOCK_CLASS_CONVERSION_RATIO_ADJUSTMENT", "series_a", "2024-06-15"),
      tx("x3", "TX_STOCK_CLASS_SPLIT", "seed", "2021-01-15"),
      tx("x4", "TX_STOCK_CLASS_SPLIT", "series_a", "2021-01-15"),
      tx("x5", "TX_STOCK_CLASS_SPLIT", "common", "2021-01-16"),
    ];
    const files = [...r.files, { name: "More.ocf.json", content: { file_type: "OCF_TRANSACTIONS_FILE", items: added } }];
    const history = r.history.result;
    const said = (notes: { code: string; subject: string; field?: string }[]) =>
      ocfSource({ ...r, files, history: { ok: true, result: { ...history, report: { ...history.report, notes: notes as never } } } }, "1.1.0").history!.lines;
    const two = (code: string, field?: string) => ["seed", "series_a"].map((subject) => ({ code, subject, ...(field ? { field } : {}) }));

    expect(said([{ code: "later_closing_conversion_price", subject: "x1" }, { code: "later_closing_conversion_price", subject: "x2" }])).toEqual([
      `The conversion price changes of ${BOTH} on Jun 15, 2024 came at a later closing. The Ledger has each on the round itself, as the price after its last closing.`,
    ]);
    // The third is another day's, so it stays apart.
    expect(said(["x3", "x4", "x5"].map((subject) => ({ code: "split_before_issued", subject })))).toEqual([
      `The splits of ${BOTH} on Jan 15, 2021 are left out: no shares of theirs had been issued before that day, so they changed nothing.`,
      "Common Stock's split on Jan 16, 2021 is left out: none had been issued before that day, so it changed nothing.",
    ]);
    expect(said(two("authorized_as_of"))).toEqual([
      `The authorized shares of ${BOTH} changed along the way. The Ledger holds one number for each class, so each is the one as of Dec 31, 2025.`,
    ]);
    expect(said(two("conversion_ratio_rounded"))).toEqual([
      `The conversion ratios of ${BOTH} agree with their prices only to the places they're written to. spillpoint uses each one's conversion price, the charter's defined term.`,
    ]);
    expect(said(two("common_preference_ignored"))).toEqual([`${BOTH} are common stock but give a liquidation preference. Common has none, so it's ignored.`]);
    // The same field on two classes is one line; another field, or a holder with it, is another.
    expect(said([...two("unrecognized_field", "board"), { code: "unrecognized_field", subject: "seed", field: "notes" }, { code: "unrecognized_field", subject: "angel_s", field: "board" }])).toEqual([
      `${BOTH} each have a field spillpoint doesn't know, "board". It's ignored.`,
      `Seed Preferred has a field spillpoint doesn't know, "notes". It's ignored.`,
      `Angel S has a field spillpoint doesn't know, "board". It's ignored.`,
    ]);
    // Two rounds at two prices say different things.
    expect(said(two("round_price_from_purchases"))).toHaveLength(2);
  });

  it("keeps the notes' order, each joined line where its first note stood, and names a series once", () => {
    const each = (series: string, rest = "") => ({ series, words: (s: string[]) => `${s.join(" + ")}${rest}` });
    expect(
      onceForSeries([
        { code: "a", said: each("One") },
        { code: "b", said: "Between." },
        { code: "a", said: each("Two") },
        { code: "a", said: each("Three", " at 2x") },
        { code: "c", said: each("One") },
        { code: "a", said: each("One") },
      ]),
    ).toEqual(["One + Two", "Between.", "Three at 2x", "One"]);
  });
});
