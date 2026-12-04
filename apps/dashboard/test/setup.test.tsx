// "Start from your company's papers" (11k1; notes/plan-2.0.md, section 2; ASSUMPTIONS P11), clicked through in a
// simulated browser: the setup's frame and its first three steps, the empty record, and the certificate's mark.
//
// - **Where it starts:** beside "Open a cap table export", as prominent; the first visit still opens on Millrace's
//   example, on Modeling, Payouts. It opens on Cap table, Ledger, at step 1.
// - **The empty record:** a company and no events yet saves and opens again, byte for byte, on the Ledger; Payouts and
//   Rounds say there's nothing to pay out or model until stock is issued.
// - **The certificate's mark,** in a field of its own beside the events' papers, saved and opened again.
// - **A step skipped and come back to.**
// - **Quillfern's first papers,** its company, founders' stock and plan, entered in steps 1 to 3, each event placed by
//   its date, build what `buildLedger` builds on ledger-01's same events.
// - **Privacy:** the setup's fields go nowhere.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { buildLedger } from "spillpoint";
import type { CapTable } from "spillpoint";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../src/App.tsx";
import { ledger, openTab, shown } from "./parts.ts";

type Json = Record<string, unknown>;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const choose = (select: HTMLElement, label: string) => type(select, within(select).getByRole("option", { name: label }).getAttribute("value")!);
const setup = () => within(ledger()).getByRole("region", { name: "Start from your company's papers" });
const inSetup = () => within(setup());
const step = () => document.getElementById("setup-step-heading")!.textContent;
const statuses = () => [...setup().querySelectorAll(".setup__item")].map((li) => li.textContent);
const cases = resolve(import.meta.dirname, "../../../cases");
/** A cap table as plain strings, so two can be compared exactly. */
const plain = (ct: CapTable) => JSON.parse(JSON.stringify(ct, (_, v) => (v && typeof v === "object" && "d" in v && "e" in v ? v.toString() : v)));

let downloads: Blob[];
beforeEach(() => {
  downloads = [];
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob: Blob) => (downloads.push(blob), "blob:saved") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: () => {} });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());
const savedText = async () => {
  click("Save");
  return downloads.at(-1)!.text();
};
const save = async (): Promise<Json> => JSON.parse(await savedText());
const openFile = async (name: string, text: string) => {
  fireEvent.change(screen.getByLabelText("Open a saved cap table"), { target: { files: [new File([text], name, { type: "application/json" })] } });
  await screen.findByText(`Opened ${name}.`);
};
const recordIn = (f: Json) => ({ ...(f.company ? { company: f.company } : {}), holders: f.holders, ...(f.plan ? { plan: f.plan } : {}), events: f.events });

/** Step 1: Quillfern's certificate of incorporation, and the certificate marked as had. */
function enterCompany() {
  type(inSetup().getByLabelText("Legal name"), "Quillfern Labs, Inc.");
  type(inSetup().getByLabelText("State of incorporation"), "Delaware");
  type(inSetup().getByLabelText("Date of incorporation"), "2021-01-15");
  type(inSetup().getByLabelText("Par value ($ a share)"), "0.00001");
  fireEvent.click(inSetup().getByRole("button", { name: "Add a class" }));
  // 11l3, item 1: a new row's class starts unchosen, "Choose one".
  expect((inSetup().getByLabelText("Class") as HTMLSelectElement).selectedOptions[0]!.textContent).toBe("Choose one");
  fireEvent.change(inSetup().getByLabelText("Class"), { target: { value: "common" } });
  expect((inSetup().getByLabelText("Class") as HTMLSelectElement).selectedOptions[0]!.textContent).toBe("Common Stock");
  type(inSetup().getByLabelText("Shares authorized"), "30,000,000");
  fireEvent.click(inSetup().getByLabelText("Certificate of incorporation: I have it"));
  type(inSetup().getByLabelText("Certificate of incorporation: note"), "Signed copy in the minute book");
}

describe("where it starts", () => {
  it("is beside \"Open a cap table export\", as prominent, while the first visit still opens on Millrace's example", () => {
    render(<App />);
    expect(shown()).toEqual(["Modeling", "Payouts"]);
    expect((screen.getByLabelText("Start from") as HTMLSelectElement).value).toBe("millrace");
    const start = within(screen.getByRole("banner")).getByRole("group", { name: "Start" });
    const [exported, papers] = within(start).getAllByRole("button");
    expect([exported!.textContent, papers!.textContent]).toEqual(["Open a cap table export", "Start from your company's papers"]);
    expect(papers!.className).toBe(exported!.className);
  });

  it("opens an empty record on Cap table, Ledger, at step 1, with nothing to pay out or model until stock is issued", () => {
    render(<App />);
    click("Start from your company's papers");
    expect(shown()).toEqual(["Cap table", "Ledger"]);
    expect(step()).toBe("Step 1 of 8: The company");
    expect(setup().querySelector(".setup__papers")!.textContent).toBe("From: The certificate of incorporation.");
    expect(statuses()).toEqual(["1. The company", "2. Founders' stock", "3. The equity plan", "4. Grants, and what became of them", "5. SAFEs and notes", "6. Priced rounds", "7. Everything since", "8. Review"]);
    expect(screen.getByRole("note").textContent).toContain("The record has no events yet.");
    openTab("Payouts");
    expect(screen.getByRole("heading", { name: "Nothing to pay out yet" })).toBeTruthy();
    expect(screen.getByText(/There's nothing to pay out until stock is issued: the record has none yet\./)).toBeTruthy();
    openTab("Rounds");
    expect(screen.getByRole("heading", { name: "Nothing to model yet" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add a round" })).toBeNull();
  });
});

describe("the empty record (Jordan, before 11k)", () => {
  it("saves after step 1, a company and no events, and opens again on the Ledger, byte for byte", async () => {
    render(<App />);
    click("Start from your company's papers");
    enterCompany();
    const text = await savedText();
    const saved = JSON.parse(text) as Json;
    expect(Object.keys(saved)).toEqual(["format", "version", "name", "company", "holders", "events", "company_documents", "modeling"]);
    expect(saved.company).toEqual({ legal_name: "Quillfern Labs, Inc.", state: "Delaware", incorporated: "2021-01-15", par_value: "0.00001", authorized: [{ class: "common", shares: "30000000" }] });
    expect([saved.holders, saved.events]).toEqual([[], []]);
    // The certificate's mark, in a field of its own beside the events' papers (Jordan's answer 1).
    expect(saved.company_documents).toEqual([{ paper: "Certificate of incorporation", have: true, note: "Signed copy in the minute book" }]);
    expect((saved.modeling as Json).from).toEqual({ after_event: null });

    await openFile("quillfern.json", text);
    expect(shown()).toEqual(["Cap table", "Ledger"]);
    openTab("Payouts");
    expect(screen.getByRole("heading", { name: "Nothing to pay out yet" })).toBeTruthy();
    openTab("Ledger");
    expect(await savedText()).toBe(text);
  });

  it("saves and opens again with nothing in it at all", async () => {
    render(<App />);
    click("Start from your company's papers");
    const text = await savedText();
    expect(JSON.parse(text)).toMatchObject({ holders: [], events: [], modeling: { from: { after_event: null }, holders: [], rounds: [] } });
    await openFile("empty.json", text);
    expect(await savedText()).toBe(text);
  });
});

describe("the certificate's mark on a company's record (Jordan's answer 1)", () => {
  it("is on the Company card, saved beside the events' papers and opened again; not had, it's in \"Worth checking\"", async () => {
    const { case: _c, description: _d, ...l } = JSON.parse(readFileSync(resolve(cases, "ledger-01-quillfern/inputs.json"), "utf8")) as Json;
    const file = { format: "spillpoint", version: 8, name: "Quillfern", ...l, modeling: { from: { after_event: "transfer_t_u" }, holders: [], rounds: [], range: ["0", "100000000"] } };
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(file));
    openTab("Ledger");
    const worth = within(ledger()).getByRole("region", { name: "Worth checking" });
    const lines = () => [...worth.querySelectorAll(".worth-checking__papers li")].map((li) => li.textContent);
    expect(lines()[0]).toBe("The company: Certificate of incorporation");
    const company = within(ledger()).getByRole("region", { name: "Company" });
    fireEvent.click(within(company).getByRole("button", { name: "Edit" }));
    fireEvent.click(within(company).getByLabelText("Certificate of incorporation: I have it"));
    expect(lines()[0]).not.toBe("The company: Certificate of incorporation");
    const text = await savedText();
    const saved = JSON.parse(text) as Json;
    expect(saved.company_documents).toEqual([{ paper: "Certificate of incorporation", have: true }]);
    expect("documents" in saved).toBe(false);
    expect(JSON.stringify(recordIn(saved))).toBe(JSON.stringify(recordIn(file)));
    await openFile("quillfern-marked.json", text);
    expect(await savedText()).toBe(text);
  });
});

describe("a step skipped, and come back to", () => {
  it("says it's skipped, and takes it up again from the list", () => {
    render(<App />);
    click("Start from your company's papers");
    fireEvent.click(inSetup().getByRole("button", { name: "Skip for now" }));
    expect(step()).toBe("Step 2 of 8: Founders' stock");
    expect(statuses()[0]).toBe("1. The companySkipped");
    fireEvent.click(inSetup().getByRole("button", { name: "Skip for now" }));
    expect(statuses().slice(0, 2)).toEqual(["1. The companySkipped", "2. Founders' stockSkipped"]);
    // Back to step 1 from the list: entered, it's no longer skipped.
    fireEvent.click(inSetup().getByRole("button", { name: "1. The company" }));
    expect(step()).toBe("Step 1 of 8: The company");
    type(inSetup().getByLabelText("Legal name"), "Quillfern Labs, Inc.");
    expect(statuses()[0]).toBe("1. The companyEntered");
    fireEvent.click(inSetup().getByRole("button", { name: "Next step" }));
    expect(step()).toBe("Step 2 of 8: Founders' stock");
    // "No plan yet" enters step 3 with nothing written.
    fireEvent.click(inSetup().getByRole("button", { name: "3. The equity plan" }));
    fireEvent.click(inSetup().getByRole("button", { name: "No plan yet" }));
    expect(step()).toBe("Step 4 of 8: Grants, and what became of them");
    expect(statuses()[2]).toBe("3. The equity planEntered");
    // Closed, the Ledger shows the record; the setup opens again from it.
    fireEvent.click(inSetup().getByRole("button", { name: "Close the setup" }));
    expect(within(ledger()).queryByRole("region", { name: "Start from your company's papers" })).toBeNull();
    fireEvent.click(within(ledger()).getByRole("button", { name: "Go through them with the guided setup" }));
    expect(step()).toBe("Step 1 of 8: The company");
  });
});

describe("Quillfern's first papers, in steps 1 to 3", () => {
  it("build what buildLedger builds on ledger-01's same events, each placed by its date", async () => {
    const quillfern = JSON.parse(readFileSync(resolve(cases, "ledger-01-quillfern/inputs.json"), "utf8")) as Json;
    render(<App />);
    click("Start from your company's papers");
    enterCompany();
    fireEvent.click(inSetup().getByRole("button", { name: "Next step" }));

    // Step 2: the holders, then Employee C's stock, then the founders', dated before it.
    const holders = within(within(setup()).getByRole("region", { name: "Holders" }));
    for (const name of ["Founder A", "Founder B", "Employee C"]) {
      fireEvent.click(holders.getByRole("button", { name: "Add a holder" }));
      type(holders.getAllByLabelText("Holder name").at(-1)!, name);
      choose(holders.getByLabelText(`${name}: a person or an organization`), "A person");
    }
    const lastEvent = () => [...setup().querySelectorAll<HTMLElement>(".setup__event")].at(-1)!;
    fireEvent.click(inSetup().getByRole("button", { name: "Add a founder's stock" }));
    type(within(lastEvent()).getByLabelText("Date"), "2021-03-01");
    choose(within(lastEvent()).getByLabelText("Holder"), "Employee C");
    type(within(lastEvent()).getByLabelText("Shares"), "400,000");
    type(within(lastEvent()).getByLabelText("Lot (certificate number)"), "cs-c1");
    fireEvent.click(inSetup().getByRole("button", { name: "Add a founder's stock" }));
    const founders = lastEvent();
    type(within(founders).getByLabelText("Date"), "2021-01-15");
    // Placed by its date: before Employee C's.
    expect(setup().querySelectorAll(".setup__event")[0]).toBe(founders);
    // 11l3, item 1: its holder starts unchosen.
    choose(within(founders).getByLabelText("Holder"), "Founder A");
    type(within(founders).getByLabelText("Shares"), "3,000,000");
    type(within(founders).getByLabelText("Lot (certificate number)"), "cs-a1");
    fireEvent.click(within(founders).getByRole("button", { name: "Add a holder" }));
    choose(within(founders).getAllByLabelText("Holder")[1]!, "Founder B");
    type(within(founders).getAllByLabelText("Shares")[1]!, "2,000,000");
    type(within(founders).getAllByLabelText("Lot (certificate number)")[1]!, "cs-b1");
    fireEvent.click(inSetup().getByRole("button", { name: "Next step" }));

    // Step 3: the plan, and its adoption.
    expect(step()).toBe("Step 3 of 8: The equity plan");
    type(inSetup().getByLabelText("Name"), "2021 Stock Plan");
    fireEvent.click(inSetup().getByLabelText("Yes, they go back to the plan"));
    fireEvent.click(inSetup().getByRole("button", { name: "Add the plan's adoption" }));
    type(within(lastEvent()).getByLabelText("Date"), "2021-10-01");
    type(within(lastEvent()).getByLabelText("Shares the plan reserves, in all"), "1,000,000");
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    expect(statuses().slice(0, 3)).toEqual(["1. The companyEntered", "2. Founders' stockEntered", "3. The equity planEntered"]);

    const saved = await save();
    // ledger-01's same events, without the split, which is step 7's: the same tables, event by event.
    const events = (quillfern.events as Json[]).filter((e) => ["founders", "employee_c_stock", "plan_adopted"].includes(String(e.id)));
    const theirs = buildLedger({ company: quillfern.company, holders: quillfern.holders, plan: quillfern.plan, events });
    const ours = buildLedger(recordIn(saved));
    expect(ours.map((t) => plain(t.capTable))).toEqual(theirs.map((t) => plain(t.capTable)));
    expect(saved.plan).toEqual(quillfern.plan);
    expect((saved.holders as Json[]).map((h) => [h.name, h.kind])).toEqual([["Founder A", "person"], ["Founder B", "person"], ["Employee C", "person"]]);
    // Each event as ledger-01 has it but its id, each number as typed.
    const withoutIds = (list: Json[]) => list.map(({ id: _id, ...rest }) => JSON.parse(JSON.stringify(rest, (_, v) => (typeof v === "number" ? String(v) : v))));
    expect(withoutIds(saved.events as Json[])).toEqual(withoutIds(events));
    // Once stock is issued, there's something to pay out.
    openTab("Payouts");
    expect(screen.queryByRole("heading", { name: "Nothing to pay out yet" })).toBeNull();
  });
});

describe("the setup stays on this computer", () => {
  it("sends nothing anywhere, puts nothing in the address, and keeps nothing in browser storage", async () => {
    const sent: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => (sent.push(String(input)), Promise.reject(new Error("no requests"))));
    vi.spyOn(XMLHttpRequest.prototype, "open").mockImplementation(function (_method: string, url: string | URL) {
      sent.push(String(url));
    });
    const address = window.location.href;
    render(<App />);
    click("Start from your company's papers");
    enterCompany();
    fireEvent.click(inSetup().getByRole("button", { name: "Next step" }));
    const holders = within(within(setup()).getByRole("region", { name: "Holders" }));
    fireEvent.click(holders.getByRole("button", { name: "Add a holder" }));
    type(holders.getByLabelText("Holder name"), "Founder A");
    fireEvent.click(inSetup().getByRole("button", { name: "Add a founder's stock" }));
    type(inSetup().getByLabelText("Date"), "2021-01-15");
    choose(inSetup().getByLabelText("Holder"), "Founder A");
    type(inSetup().getByLabelText("Shares"), "3000000");
    fireEvent.click(inSetup().getByLabelText("Stock purchase agreement: I have it"));
    type(inSetup().getByLabelText("Stock purchase agreement: note"), "In the data room");
    const saved = await save();
    expect(saved.documents).toEqual({ issue: [{ paper: "Stock purchase agreement", have: true, note: "In the data room" }] });
    expect(sent).toEqual([]);
    expect(window.location.href).toBe(address);
    expect([window.location.search, window.location.hash]).toEqual(["", ""]);
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
  });
});
