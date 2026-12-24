// A company of its own for the tests to build on: one founder, "Founder", with 10,000,000 common in an event with no
// date. Until 12f the picker's "A blank company, built from its rounds" opened on it. These tests build it themselves, as
// a founder would: "Start from your company's papers", the setup closed, a holder and "Shares issued" on the Ledger.
//
// It's the same record the removed start had, but for its event's id, "issue", which was "founding":
// test/example.test.tsx checks it against a file saved from that start.

import { fireEvent, screen, within } from "@testing-library/react";

import { ledger } from "./parts.ts";

export function startCompany() {
  fireEvent.click(screen.getByRole("button", { name: "Start from your company's papers" }));
  fireEvent.click(screen.getByRole("button", { name: "Close the setup" }));
  const holders = within(within(ledger()).getByRole("heading", { name: "Holders" }).closest("section")!);
  fireEvent.click(holders.getByRole("button", { name: "Add a holder" }));
  fireEvent.change(holders.getByRole("textbox", { name: "Holder name" }), { target: { value: "Founder" } });
  const pick = (select: HTMLElement, name: string) => fireEvent.change(select, { target: { value: (within(select).getByRole("option", { name }) as HTMLOptionElement).value } });
  pick(within(ledger()).getByLabelText("Type of event"), "Shares issued");
  fireEvent.click(screen.getByRole("button", { name: "Add it at the end" }));
  const line = within(ledger()).getByRole("group", { name: "Holder 1" });
  pick(within(line).getByLabelText("Holder"), "Founder");
  fireEvent.change(within(line).getByLabelText("Shares"), { target: { value: "10,000,000" } });
  // Its form closed, as the page opens a record's events.
  fireEvent.click(screen.getByRole("button", { name: "Done Common Stock issued" }));
}
