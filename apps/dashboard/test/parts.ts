// Getting around the page's two parts (11j1b; notes/plan-2.0.md, section 3): "Cap table", whose Ledger holds the
// record, whose Table holds the cap table as of a date (11l1) and whose Holders hold each holder's history (11l2), and "Modeling", whose Rounds tab holds the trial
// rounds and whose Payouts tab holds the payouts and the sale's terms. A tab is in one part, so opening it opens its
// part first, as a founder clicks them.

import { fireEvent, screen } from "@testing-library/react";

export type TabName = "Ledger" | "Table" | "Holders" | "Rounds" | "Payouts";

/** Opens a tab, and the part it's in. */
export function openTab(name: TabName) {
  fireEvent.click(screen.getByRole("tab", { name: name === "Ledger" || name === "Table" || name === "Holders" ? "Cap table" : "Modeling" }));
  fireEvent.click(screen.getByRole("tab", { name }));
}

/** On the review of an OCF export opened with its history, the other choice: its cap table alone, as every export opened until 12d1. */
export const asCapTable = () => fireEvent.click(screen.getByRole("radio", { name: /^Open it as a cap table as of / }));

/** The part and the tab shown: ["Modeling", "Payouts"]. */
export function shown(): [string, string] {
  const part = screen.getByRole("tablist", { name: "Part" }).querySelector('[aria-selected="true"]')!.textContent!;
  const tab = screen.getByRole("tablist", { name: part }).querySelector('[aria-selected="true"]')!.textContent!;
  return [part, tab];
}

/** The Ledger, the record's events and table; the Table; the Rounds tab, Modeling's trial rounds; the Payouts tab. */
export const ledger = () => document.getElementById("panel-ledger")!;
export const table = () => document.getElementById("panel-table")!;
export const rounds = () => document.getElementById("panel-rounds")!;
export const payouts = () => document.getElementById("panel-payouts")!;
