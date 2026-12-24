// "Export to OCF" on the Table (11n; notes/plan-2.0.md, section 4; ASSUMPTIONS P18), clicked through in a simulated
// browser.
//
// - **Quillfern exported as of Aug 1, 2024,** its blanks answered: the .zip read back by the page's own reader
//   (zip.ts), and `readOcf` on what it reads giving the Table's rows.
// - **The answers saved and opened again byte for byte,** and a second export asking nothing; an answer whose blank an
//   export no longer lists dropped on the next save.
// - **A holder's kind and the company's state answered on the export,** written to the record, not kept in the file.
// - **The download held** while a blank is left, and while the record has a problem; "Export to OCF" saying why, as
//   Save does.
// - **Privacy:** the export sends nothing anywhere and puts nothing in the address: the .zip is made here, a blob.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { D, ledgerAsOf, readCapTable, readOcf, writeOcf } from "spillpoint";
import type { CapTable, OcfFile } from "spillpoint";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../src/App.tsx";
import { questionsFor } from "../src/ocfExport.ts";
import { readZip } from "../src/zip.ts";
import { openTab, table } from "./parts.ts";

// The worked-out Millrace, which these tests need: the page opens on the recorded one since 12d4.
vi.mock("virtual:examples", () => import("./workedOut.ts"));

type Json = Record<string, unknown>;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const cases = resolve(import.meta.dirname, "../../../cases");

/** Quillfern's ledger, ledger-01's inputs as the engine reads them. */
const quillfern = (): Json => {
  const { case: _c, description: _d, ...l } = JSON.parse(readFileSync(resolve(cases, "ledger-01-quillfern/inputs.json"), "utf8")) as Json;
  return l;
};
/** It as a version 8 file, Modeling starting after its last event; `change` alters the record first. */
const quillfernFile = (change: (l: Json) => void = () => {}, extra: Json = {}): Json => {
  const l = quillfern();
  change(l);
  return {
    format: "spillpoint",
    version: 8,
    name: "Quillfern Labs, Inc.",
    ...l,
    ...extra,
    modeling: { from: { after_event: (l.events as Json[]).at(-1)!.id }, holders: [], rounds: [], range: ["0", "100000000"] },
  };
};

let downloads: { blob: Blob; name: string }[];
let blobs: Blob[];
beforeEach(() => {
  downloads = [];
  blobs = [];
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob: Blob) => (blobs.push(blob), "blob:saved") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: () => {} });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ blob: blobs.at(-1)!, name: this.download });
  });
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => vi.restoreAllMocks());

const openFile = async (name: string, text: string) => {
  fireEvent.change(screen.getByLabelText("Open a saved cap table"), { target: { files: [new File([text], name, { type: "application/json" })] } });
  await screen.findByText(`Opened ${name}.`);
};
const save = async (): Promise<{ json: Json; text: string }> => {
  click("Save");
  const text = await downloads.at(-1)!.blob.text();
  return { json: JSON.parse(text) as Json, text };
};

const exportPanel = () => document.querySelector<HTMLElement>(".ocf-export");
const openExport = (date: string) => {
  openTab("Table");
  type(document.getElementById("table-as-of")!, date);
  click("Export to OCF");
};
/** The hint under a field, as it's described to a screen reader too. */
const hintOf = (el: HTMLElement) => document.getElementById(`${el.id}-hint`)!.textContent;
const downloadButton = () => within(exportPanel()!).getByRole("button", { name: "Download the OCF package" }) as HTMLButtonElement;
const left = () => exportPanel()!.querySelector(".ocf-export__left")?.textContent ?? null;
/** Each question's field, by its label. */
const questions = () =>
  [...exportPanel()!.querySelectorAll<HTMLElement>("fieldset .field")].map((f) => ({
    label: f.querySelector("label")!.textContent!,
    el: f.querySelector<HTMLInputElement | HTMLSelectElement>("input, select")!,
    group: f.closest("fieldset")!.querySelector("legend")!.textContent!,
  }));

/** An answer for each question, as a founder might give it from the company's papers. */
function answerAll() {
  for (const { label, el } of questions()) {
    if (el.value) continue;
    if (el.tagName === "SELECT") type(el, (el as HTMLSelectElement).options[1]!.value);
    else if ((el as HTMLInputElement).type === "date") type(el, "2024-08-01");
    else if (/price paid a share|price a share|warrant itself/.test(label)) type(el, "0.0001");
    else if (/votes a share/.test(label)) type(el, "1");
    else if (/seniority/.test(label)) type(el, "1");
    else if (/charter authorizes/.test(label)) type(el, "50000000");
    else type(el, "Left the company.");
  }
}

/** The .zip downloaded, read back by the page's own reader, as the import reads a package. */
async function downloadedPackage(): Promise<{ name: string; files: OcfFile[] }> {
  const { blob, name } = downloads.at(-1)!;
  const entries = await readZip(new Uint8Array(await blob.arrayBuffer()));
  return { name, files: entries.map((e) => ({ name: e.name, content: JSON.parse(new TextDecoder().decode(e.bytes)) as Json })) };
}

const grouped = (n: D) => n.toFixed().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
/** A cap table's rows as the Table lays them out: each holder holding something, their shares by class and their options; then the pool. */
function rowsOf(ct: CapTable): string[][] {
  const stock = ct.securities.filter((s) => s.kind === "common" || s.kind === "preferred");
  const kind = (id: string) => ct.securities.find((s) => s.id === id)!.kind;
  const cell = (holder: string, test: (security: string) => boolean) => {
    const n = ct.positions.filter((p) => p.holder === holder && test(p.security)).reduce((a, p) => a.plus(p.shares), new D(0));
    return n.isZero() ? "" : grouped(n);
  };
  const holding = ct.holders.filter((h) => ct.positions.some((p) => p.holder === h.id));
  return [
    ...holding.map((h) => [h.name, ...stock.map((s) => cell(h.id, (id) => id === s.id)), cell(h.id, (id) => kind(id) === "option")]),
    ...(ct.unissuedPool.gt(0) ? [["Unissued option pool", ...stock.map(() => ""), grouped(ct.unissuedPool)]] : []),
  ];
}
const tableRows = () => {
  const holders = table().querySelector<HTMLTableElement>(".as-of__holders")!;
  const width = holders.querySelectorAll("thead th").length - 2;
  return [...holders.querySelectorAll("tbody tr")].map((tr) => [...tr.children].slice(0, width).map((c) => c.textContent ?? ""));
};

// ---------- the export ----------

describe("Quillfern exported as of Aug 1, 2024", () => {
  it("asks for what the record doesn't have, grouped and in plain words, with nothing filled in", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openExport("2024-08-01");
    const asked = questions();
    // Quillfern's company record and holders' kinds are entered, so nothing is asked of them.
    expect([...new Set(asked.map((q) => q.group))]).toEqual([
      "Classes of stock",
      "Event 1, Common Stock issued",
      "Event 2, Common Stock issued",
      "Event 6, A SAFE",
      "Event 9, Cancelled",
      "Event 12, Transferred",
      "Event 13, Stock repurchased",
      "Event 15, Series A Preferred, recorded as issued",
    ]);
    expect(asked.map((q) => q.label)).toEqual([
      "Common Stock: votes a share",
      "Seed Preferred: votes a share",
      "Seed Preferred: how converting it rounds a fraction of a share",
      "Series A Preferred: votes a share",
      "Series A Preferred: how converting it rounds a fraction of a share",
      "Founder A's 3,000,000 Common Stock: the price paid a share",
      "Founder B's 2,000,000 Common Stock: the price paid a share",
      "Employee C's 400,000 Common Stock: the price paid a share",
      "Angel S's SAFE of $250,000: its seniority among the SAFEs and notes",
      "Employee E's 100,000 options cancelled: why",
      "Founder A's 5,500,000 Common Stock left after the transfer: the price paid a share",
      "Trust V's 500,000 Common Stock, transferred to them: the price paid a share",
      "Employee C's 600,000 Common Stock left after the repurchase: the price paid a share",
      "Employee C's 200,000 Common Stock repurchased: the price paid a share",
      "Seed Preferred's conversion price set to $1: how converting it rounds a fraction of a share",
    ]);
    // Nothing is filled in for the founder.
    expect(asked.map((q) => q.el.value)).toEqual(asked.map(() => ""));
    expect(left()).toBe("15 answers are left before the download.");
    expect(downloadButton().disabled).toBe(true);
    // The engine's notes, in its words, the event named as the Ledger names it, under the line saying what it carries.
    expect(within(exportPanel()!).getByText(/^The export carries what OCF has fields for\./).textContent).toBe(
      "The export carries what OCF has fields for. What it has none for, and how it wrote what it did:",
    );
    expect([...exportPanel()!.querySelectorAll(".ocf-export__notes li")].map((li) => li.textContent)).toEqual([
      "Employee D's grant opt-d2 is written at its new exercise price, $0.25, with its earlier one, $0.40, and the repricing's date in its comments, since OCF 1.2.0 has no repricing transaction.",
    ]);
  });

  it("downloads a .zip of stored entries that the page's own reader reads back, and readOcf reads to the Table's rows", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openExport("2024-08-01");
    answerAll();
    expect(left()).toBeNull();
    expect(downloadButton().disabled).toBe(false);
    const before = Date.now();
    click("Download the OCF package");
    expect(within(exportPanel()!).getByText("Exported as quillfern-labs-inc-ocf-2024-08-01.zip, in your downloads.")).toBeTruthy();
    const { name, files } = await downloadedPackage();
    expect(name).toBe("quillfern-labs-inc-ocf-2024-08-01.zip");
    expect(downloads.at(-1)!.blob.type).toBe("application/zip");
    expect(files.map((f) => f.name)).toEqual(["Manifest.ocf.json", "Stakeholders.ocf.json", "StockClasses.ocf.json", "StockPlans.ocf.json", "Transactions.ocf.json", "Financings.ocf.json"]);
    // generated_at is the export's time, stamped by the page, not asked.
    const manifest = files[0]!.content as Json;
    expect(Date.parse(String(manifest.generated_at))).toBeGreaterThanOrEqual(Math.floor(before / 1000) * 1000);
    expect(manifest.as_of).toBe("2024-08-01");
    // An answer is in its place: Founder A's price paid.
    const founders = ((files[4]!.content as Json).items as Json[]).find((t) => t.id === "tx:founders:1")!;
    expect(founders.share_price).toEqual({ amount: "0.0001", currency: "USD" });

    const imported = readOcf(files);
    expect(imported.to_fill).toEqual([]);
    expect(imported.as_of).toBe("2024-08-01");
    const back = rowsOf(readCapTable(imported.cap_table));
    expect(back).toEqual(rowsOf(ledgerAsOf(quillfern(), "2024-08-01").capTable));
    expect(back).toEqual(tableRows());
  });
});

describe("the answers, kept in the file", () => {
  it("are saved and open again byte for byte, and a second export asks nothing", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openExport("2024-08-01");
    answerAll();
    const first = await save();
    const answers = first.json.ocf_answers as Json[];
    // The prices paid on the issues' lines and the cancellation's reason went on the record, and the balance and transfer
    // that follow those prices aren't asked; the other eight are kept, in the order listed.
    expect(answers).toHaveLength(8);
    expect(answers[0]).toEqual({ file: "StockClasses.ocf.json", id: "common", field: "votes_per_share", value: "1" });
    expect(answers.find((a) => a.field === "seniority")).toEqual({ file: "Transactions.ocf.json", id: "tx:safe_s:1", field: "seniority", value: 1 });
    expect(answers.map((a) => a.field)).not.toContain("share_price");
    // Beside the company's papers, before Modeling (C13); no payout reads them.
    const keys = Object.keys(first.json);
    expect(keys.indexOf("ocf_answers")).toBe(keys.indexOf("modeling") - 1);

    await openFile("quillfern-answered.json", first.text);
    openExport("2024-08-01");
    // Each question shows its answer; nothing is left, so the download is ready.
    expect(questions().every((q) => q.el.value !== "")).toBe(true);
    expect(left()).toBeNull();
    expect(downloadButton().disabled).toBe(false);
    const again = await save();
    expect(again.text).toBe(first.text);
  });

  it("drop one whose blank an export no longer lists, on the next save", async () => {
    render(<App />);
    const gone = { file: "Transactions.ocf.json", id: "tx:no_such_event:1", field: "share_price", value: { amount: "1", currency: "USD" } };
    const kept = { file: "StockClasses.ocf.json", id: "common", field: "votes_per_share", value: "1" };
    await openFile("quillfern.json", JSON.stringify(quillfernFile(undefined, { ocf_answers: [gone, kept] })));
    expect((await save()).json.ocf_answers).toEqual([kept]);
  });

  it("refuse a file whose answers aren't a list of {file, id, field, value}", async () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText("Open a saved cap table"), {
      target: { files: [new File([JSON.stringify(quillfernFile(undefined, { ocf_answers: [{ file: "x", field: "y" }] }))], "bad.json", { type: "application/json" })] },
    });
    expect(await screen.findByText("Couldn't open bad.json. Its OCF export answers, ocf_answers, should be a list of {file, id, field, value}.")).toBeTruthy();
  });
});

describe("an answer with a home in the record", () => {
  it("is written there: a holder's kind to the holder, the company's state to the Company card, and neither kept in the file", async () => {
    render(<App />);
    const file = quillfernFile((l) => {
      delete ((l.holders as Json[]).find((h) => h.id === "angel_s") as Json).kind;
      delete (l.company as Json).state;
    });
    await openFile("quillfern.json", JSON.stringify(file));
    openExport("2024-08-01");
    const asked = questions();
    const kind = asked.find((q) => q.label === "Angel S: a person or an organization")!;
    const state = asked.find((q) => q.label === "The state it's incorporated in")!;
    expect([kind.group, state.group]).toEqual(["Holders", "The company"]);
    expect(within(kind.el.closest(".field") as HTMLElement).getByText("Written to the holder on the Ledger.")).toBeTruthy();
    // 12d3 review: the state's question says how it's typed, a place outside the US too, then where it's written.
    const stateHint = hintOf(state.el);
    expect(stateHint).toBe(
      "Delaware or DE, say. The OCF export reads a US state by its name or its code, and a place outside the US by its country's code and its own, like CA-ON for Ontario, Canada. Written to the Company card on the Ledger.",
    );
    type(kind.el, "person");
    type(state.el, "Delaware");
    // Each question stays in view, showing what's now on the record.
    expect((questions().find((q) => q.label === "Angel S: a person or an organization")!.el as HTMLSelectElement).value).toBe("person");
    expect(questions().find((q) => q.label === "The state it's incorporated in")!.el.value).toBe("Delaware");
    expect(left()).toBe("15 answers are left before the download.");
    const saved = await save();
    expect((saved.json.holders as Json[]).find((h) => h.id === "angel_s")).toEqual({ id: "angel_s", name: "Angel S", kind: "person" });
    expect((saved.json.company as Json).state).toBe("Delaware");
    expect(saved.json).not.toHaveProperty("ocf_answers");
    // The Company card gives the same hint, word for word.
    openTab("Ledger");
    const card = screen.getByRole("region", { name: "Company" });
    fireEvent.click(within(card).getByRole("button", { name: "Edit" }));
    expect(`${hintOf(within(card).getByLabelText("State of incorporation"))} Written to the Company card on the Ledger.`).toBe(stateHint);
  });
});

describe("an answer with a home on the Ledger's forms (Jordan, 11n review)", () => {
  const field = (label: string) => questions().find((q) => q.label === label)!;

  it("a founder's price paid goes on its issue's line, and answers the balance and transfer that follow it", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openExport("2024-08-01");
    const balance = "Founder A's 5,500,000 Common Stock left after the transfer: the price paid a share";
    const transferred = "Trust V's 500,000 Common Stock, transferred to them: the price paid a share";
    expect(questions().map((q) => q.label)).toEqual(expect.arrayContaining([balance, transferred]));
    const price = field("Founder A's 3,000,000 Common Stock: the price paid a share");
    expect(within(price.el.closest(".field") as HTMLElement).getByText("Written to its line on the Ledger.")).toBeTruthy();
    // Half typed is kept as typed, not written: the record has no problem while it's typed.
    type(price.el, "0.");
    expect(within(price.el.closest(".field") as HTMLElement).getByText("A price in dollars, like 0.0001, to at most 10 decimal places.")).toBeTruthy();
    expect(exportPanel()!.querySelector(".notice--problem")).toBeNull();
    type(price.el, "0.0001");
    // The balance and the transfer carry Founder A's price, so they're answered too, and no longer asked.
    expect(questions().map((q) => q.label)).not.toContain(balance);
    expect(questions().map((q) => q.label)).not.toContain(transferred);
    expect(field("Founder A's 3,000,000 Common Stock: the price paid a share").el.value).toBe("0.0001");
    expect(left()).toBe("12 answers are left before the download.");
    const saved = await save();
    const founders = (saved.json.events as Json[])[0]!;
    expect(founders.issues).toEqual([
      { lot: "cs-a1", holder: "founder_a", shares: 3000000, price_paid: "0.0001" },
      { lot: "cs-b1", holder: "founder_b", shares: 2000000 },
    ]);
    expect(saved.json).not.toHaveProperty("ocf_answers");
    // On the Ledger, event 1's line shows it, where it's corrected.
    openTab("Ledger");
    fireEvent.click(within(document.getElementById("panel-ledger")!).getAllByRole("button", { name: "Edit Common Stock issued" })[0]!);
    expect((within(document.getElementById("panel-ledger")!).getAllByLabelText("Price paid ($ a share)") as HTMLInputElement[]).map((i) => i.value)).toContain("0.0001");
  });

  it("a cancellation's reason goes on its event", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openExport("2024-08-01");
    const why = field("Employee E's 100,000 options cancelled: why");
    expect(within(why.el.closest(".field") as HTMLElement).getByText("Written to its event on the Ledger.")).toBeTruthy();
    expect(why.el.value).toBe("");
    type(why.el, "forfeited");
    expect(field("Employee E's 100,000 options cancelled: why").el.value).toBe("forfeited");
    expect(left()).toBe("14 answers are left before the download.");
    const saved = await save();
    expect((saved.json.events as Json[]).find((e) => e.id === "cancel_e1")).toEqual({ id: "cancel_e1", date: "2023-03-01", type: "cancel", lot: "opt-e1", shares: 100000, reason: "forfeited" });
  });

  it("a class's authorized shares go on the Company card, and the Table's by-class row shows them", async () => {
    render(<App />);
    // Series A's round without its authorized shares: as of Aug 1, 2024 the export asks for them.
    const file = quillfernFile((l) => delete (((l.events as Json[]).find((e) => e.id === "series_a") as Json).series as Json).authorized_shares);
    await openFile("quillfern.json", JSON.stringify(file));
    openExport("2024-08-01");
    const byClass = () => [...table().querySelectorAll(".as-of__classes tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent));
    expect(byClass().find((r) => r[0] === "Series A Preferred")![1]).toBe("Not recorded");
    const shares = field("Series A Preferred: shares its charter authorizes");
    expect(within(shares.el.closest(".field") as HTMLElement).getByText("Written to the Company card on the Ledger.")).toBeTruthy();
    type(shares.el, "5,000,000");
    expect(byClass().find((r) => r[0] === "Series A Preferred")![1]).toBe("5,000,000");
    expect(field("Series A Preferred: shares its charter authorizes").el.value).toBe("5,000,000");
    const saved = await save();
    expect((saved.json.company as Json).authorized).toEqual([
      { class: "common", shares: 30000000 },
      { class: "series_a", shares: "5000000" },
    ]);
    expect(saved.json).not.toHaveProperty("ocf_answers");
  });
});

describe("the download waits", () => {
  it("while a blank is left, with a count of what's left", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openExport("2024-08-01");
    answerAll();
    const seniority = questions().find((q) => /seniority/.test(q.label))!.el;
    type(seniority, "");
    expect(left()).toBe("1 answer is left before the download.");
    expect(downloadButton().disabled).toBe(true);
    // Half typed isn't an answer, and says why.
    type(seniority, "first");
    expect(within(seniority.closest(".field") as HTMLElement).getByText("A whole number, 1 or more.")).toBeTruthy();
    expect(left()).toBe("1 answer is left before the download.");
    fireEvent.click(downloadButton());
    expect(downloads).toEqual([]);
  });

  it("while the record has a problem, and Export to OCF says why, as Save does", async () => {
    render(<App />);
    const file = quillfernFile((l) => delete (l.company as Json).incorporated);
    await openFile("quillfern.json", JSON.stringify(file));
    openExport("2024-08-01");
    answerAll();
    // A date of incorporation after the first event is the record's problem (L1).
    const incorporated = questions().find((q) => q.label === "Its date of incorporation")!.el;
    type(incorporated, "2030-01-01");
    const waits = within(exportPanel()!).getByText(/^The download waits: the record has a problem to fix first\./);
    expect(waits.textContent).toBe("The download waits: the record has a problem to fix first. Jan 15, 2021 is before the company's incorporation on Jan 1, 2030.");
    expect(downloadButton().disabled).toBe(true);
    fireEvent.click(downloadButton());
    expect(downloads).toEqual([]);
    // Closed, "Export to OCF" says why it waits, and doesn't open.
    click("Close");
    click("Export to OCF");
    expect(exportPanel()).toBeNull();
    expect(within(table()).getByText(/^Not exported: the record has a problem to fix first\./)).toBeTruthy();
  });
});

describe("the notes, in the engine's words", () => {
  it("name an event as the Ledger does, and fold numbers rounded to 10 places into one line: Millrace's, on the first visit", () => {
    render(<App />);
    openTab("Table");
    click("Export to OCF");
    const notes = exportPanel()!.querySelector(".ocf-export__notes")!;
    expect([...notes.querySelectorAll(":scope > li")].map((li) => li.querySelector("summary")?.textContent ?? li.textContent)).toEqual([
      "Event 7, Options granted, has no date, so it's written on Jun 30, 2022, the date of the event above it.",
      "Event 9, Options granted, has no date, so it's written on Sep 30, 2023, the date of the event above it.",
      "The option pool has no plan, so it's written as a plan of its own, pool, its name to fill in.",
      "OCF has no field for Series A Preferred's anti-dilution: its conversion price after each adjustment is written.",
      "OCF has no field for Series B Preferred participating with no cap: it's written with no participation cap, and an import asks whether it participates.",
      "20 numbers are written rounded half up to OCF's 10 decimal places.",
    ]);
    const rounded = [...notes.querySelectorAll("details li")].map((li) => li.textContent);
    expect(rounded).toHaveLength(20);
    expect(rounded[0]).toBe("The share price of Harbor Lane Ventures Fund I's Seed Preferred has more than OCF's 10 decimal places, so it's written rounded half up, as 0.4635148503.");
    expect(rounded).toContain(
      "The conversion price of Series A Preferred, after event 10, Series B Preferred, a priced round, has more than OCF's 10 decimal places, so it's written rounded half up, as 1.8247520242.",
    );
    expect(left()).toBe("33 answers are left before the download.");
  });

  // 11o2: OCF 1.2.0's issuer takes the state of formation only as its code (O17).
  it("say when the company's state isn't written, naming it as the record has it, and the country is asked", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile((l) => ((l.company as Json).state = "Ontario"))));
    openExport("2024-08-01");
    const notes = [...exportPanel()!.querySelectorAll(".ocf-export__notes > li")].map((li) => li.textContent);
    expect(notes).toContain(
      "The company's state of incorporation, recorded as Ontario, isn't written: OCF 1.2.0 takes a state only as its code. The export reads a US state by its name or its code, and a place outside the US by its country's code and its own, like CA-ON for Ontario, Canada.",
    );
    expect(questions().map((q) => q.label)).toContain("The country it's incorporated in, by its two-letter code");
  });

  it("write a state worded as its certificate of incorporation words it, State of Delaware, as DE, with no note and no country asked", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile((l) => ((l.company as Json).state = "State of Delaware"))));
    openExport("2024-08-01");
    const notes = [...exportPanel()!.querySelectorAll(".ocf-export__notes > li")].map((li) => li.textContent ?? "");
    expect(notes.filter((n) => n.includes("state of incorporation"))).toEqual([]);
    expect(questions().map((q) => q.label)).not.toContain("The country it's incorporated in, by its two-letter code");
    answerAll();
    click("Download the OCF package");
    const { files } = await downloadedPackage();
    const issuer = (files.find((f) => f.name === "Manifest.ocf.json")!.content as Json).issuer as Json;
    expect([issuer.country_of_formation, issuer.country_subdivision_of_formation]).toEqual(["US", "DE"]);
  });
});

describe("the questions", () => {
  it("are the Table's date's: a new date asks afresh", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openExport("2024-08-01");
    expect(questions()).toHaveLength(15);
    type(document.getElementById("table-as-of")!, "2021-03-01");
    expect(questions().map((q) => q.label)).toEqual([
      "Common Stock: votes a share",
      "Founder A's 3,000,000 Common Stock: the price paid a share",
      "Founder B's 2,000,000 Common Stock: the price paid a share",
      "Employee C's 400,000 Common Stock: the price paid a share",
    ]);
  });

  it("on a record with no Company card or holders' kinds to write to, keep every answer in the file", () => {
    const { holders, events } = JSON.parse(readFileSync(resolve(cases, "millrace/inputs.json"), "utf8")) as Json;
    const out = writeOcf({ holders, events }, "2025-03-31");
    const asked = questionsFor(out, { record: false, state: null, events: events as Json[] });
    const company = asked.filter((q) => q.group === "company");
    expect(company.map((q) => [q.label, q.input, q.home ?? null])).toEqual([
      ["The company's legal name", "text", null],
      ["Its date of incorporation", "date", null],
      ["The country it's incorporated in, by its two-letter code", "country", null],
    ]);
    const kinds = asked.filter((q) => q.group === "holders");
    expect(kinds).toHaveLength((holders as Json[]).length);
    expect(kinds.every((q) => q.input === "stakeholder" && q.home === undefined && q.blank?.field === "stakeholder_type")).toBe(true);
    // With homes, the same blanks are the record's to answer.
    const homed = questionsFor(out, { record: true, state: null, events: events as Json[] }).filter((q) => q.group === "company" || q.group === "holders");
    expect(homed.every((q) => q.home !== undefined)).toBe(true);
    expect(homed.find((q) => q.label === "The state it's incorporated in")?.home).toEqual({ company: "state" });
    // A class's authorized shares go on the Company card; a founder's price paid on its issue's line.
    const all = questionsFor(out, { record: true, state: null, events: events as Json[] });
    expect(all.find((q) => q.label === "Common Stock: shares its charter authorizes")?.home).toEqual({ authorized: "common" });
    expect(all.find((q) => q.label === "Ana Ortiz's 5,500,000 Common Stock: the price paid a share")?.home).toEqual({ issue: "founding", line: 0 });
  });
});

// ---------- privacy ----------

describe("the export stays on this computer", () => {
  it("sends nothing anywhere, puts nothing in the address, and keeps nothing in browser storage: the .zip is made here", async () => {
    const sent: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => (sent.push(String(input)), Promise.reject(new Error("no requests"))));
    vi.spyOn(XMLHttpRequest.prototype, "open").mockImplementation(function (_method: string, url: string | URL) {
      sent.push(String(url));
    });
    const address = window.location.href;
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openExport("2024-08-01");
    answerAll();
    click("Download the OCF package");
    // A file from memory: a blob, not an address.
    expect(downloads.at(-1)!.blob).toBeInstanceOf(Blob);
    await save();
    expect(sent).toEqual([]);
    expect(window.location.href).toBe(address);
    expect([window.location.search, window.location.hash]).toEqual(["", ""]);
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
  });
});
