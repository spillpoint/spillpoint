# Review: 11k1 ("Start from your company's papers": the start, the empty record, and steps 1 to 3)

Branch `11k1-setup-company-founders-plan`, from main at `e9d51ea` (#165 merged).
- **11k's first half,** as you chose when I asked where to split it:
  - **11k1,** this step: the empty record, the certificate's mark in its own field, the button, and the setup's frame with steps 1 to 3.
  - **11k2,** next: steps 4 to 8, the review from `ledgerAsOf`, and the acceptance test, Quillfern's papers step by step to ledger-01's 18 tables and two warnings.
- **No engine change** (your item 5). The engine builds an empty ledger, giving no tables, so the page asks it and needs nothing new. Nothing under `cases/`, `reference/` or `packages/` changes, and the cases lock is on.
- **No change to `.github/workflows/` or `.claude/`.**
- **Marked agreed (your 11j2c2 review):** P10, with (a) on a trial SAFE's MFN.

## What changed

**"Start from your company's papers"** (`App.tsx`, `firstVisit.ts`; P11):
- **Where:** a button right under "Open a cap table export", drawn the same, each with its line, then "or" and the examples. Its line: "Goes through your company's papers a step at a time, from the certificate of incorporation on. Nothing you enter leaves this browser."
- **The first visit** still opens on Millrace's example, on Modeling, Payouts. Both ways to start your own come before the example's picker.
- **What it starts:** a new record with nothing in it, opened on Cap table, Ledger, with the guided setup open at step 1. The example picker reads "Your company, from its papers".

**The setup** (`apps/dashboard/src/Setup.tsx`), on the Ledger:
- **Its eight steps,** in the plan's order, listed at its top, the open one below them. Each names its papers: "From: The certificate of incorporation."
- **Moving through them:**
  - "Skip for now" moves on, and marks a step left with nothing entered as skipped. "Next step" moves on from one entered.
  - "Back" goes to the step before, and any step can be picked from the list to come back to it.
  - A step reads "Entered" once the record has what it reads.
- **Step 1, the company:** the Company card's fields, and the certificate of incorporation's "I have it" and note.
- **Step 2, founders' stock:**
  - the Holders card, each holder's kind beside their name
  - each stock issue on the Ledger's own form, with its lot, price paid, "Delivered from the equity plan" and papers
  - "Add a founder's stock" to add one
- **Step 3, the equity plan:**
  - its name and its question, never preset
  - its adoption on the Ledger's form for the plan's reserve, with its papers, which "Add the plan's adoption" adds
  - or "No plan yet", which enters the step with nothing written
- **Each event is placed by its date:** as its date is typed, after every event dated on or before it. In the test, the founders' stock is entered after Employee C's and moves before it.
- **Steps 4 to 7, until 11k2,** list what the Ledger's "Add an event" enters for each, with any events the record already has on their forms. **Step 8** says the Ledger's "Worth checking" and the table beside it are the review for now.
- **"Close the setup"** shows the Ledger's events. "Go through them with the guided setup", on any record of a company's events, opens it again at step 1.
- **While it's open,** the Ledger shows it in place of the events and "Worth checking", with the cap table after the last event beside it, so no event's form is on the page twice.

**The empty record** (your answer 2):
- **The engine:** a record with no stock issued yet, no events even, is built by the engine as any record is. It gives no tables, or none holding stock, so there's nothing for the page to pay out. A refusal, a blank authorized count say, is said as any record's.
- **Payouts and Rounds** say "Nothing to pay out yet" and "Nothing to model yet": "There's nothing to pay out until stock is issued: the record has none yet. Enter the founders' stock on the Ledger, from their stock purchase agreements." Once stock is issued, the payouts are back.
- **The Ledger's line** says "The record has no events yet", without "Edit the cap table directly".
- **Saved, and opened again** (C13):
  - `events` is `[]`, and Modeling starts after none, `{"after_event": null}`.
  - It keeps no view, and opens on the Ledger.
  - It can't have trial rounds, which need stock to start from.

**The certificate's mark** (your answer 1): on the Company card and in step 1, "Certificate of incorporation: I have it" and a note.
- **In the file:** a field of its own, `company_documents`, beside `documents`, so no event's id can clash with it. A version 8 file without it opens as before.
- **In "Worth checking":** with a company record and the certificate not marked, it lists "The company: Certificate of incorporation" first among the papers, its link going to the Company card.

**Authorized common before any is issued:** the Company card's classes include Common Stock when the record has none yet, as a certificate of incorporation authorizes it first.

**Checked in the browser:**
- **The two buttons** beside each other at desktop width, one under the other at 375 pixels wide, with no sideways scroll.
- **A record started from the papers:** a company and a founder's stock entered. The steps read "Entered", the cap table after the issue shows beside the setup, and Payouts goes from "Nothing to pay out yet" to the payouts.
- **The setup at 375 pixels wide,** with no sideways scroll.

## Tests

**New, `apps/dashboard/test/setup.test.tsx`** (8):
- **Where it starts:**
  - the first visit on Millrace, Modeling, Payouts
  - the button beside "Open a cap table export", the same class
  - started, an empty record on Cap table, Ledger, at step 1, its papers named, the eight steps listed
  - Payouts and Rounds saying there's nothing to pay out or model until stock is issued
- **The empty record:**
  - **After step 1,** Quillfern's certificate of incorporation, its authorized common typed "30,000,000", and the certificate marked with a note: the file is `format, version, name, company, holders, events, company_documents, modeling`, with no events and Modeling starting after none. Opened again, it opens on the Ledger, says nothing to pay out, and saves byte for byte.
  - **Nothing in it at all** saves and opens again byte for byte.
- **The certificate's mark on Quillfern's ledger:**
  - it's in "Worth checking" until marked on the Company card
  - saved in `company_documents`, with the record as it was
  - opened again, byte for byte
- **A step skipped and come back to:**
  - steps 1 and 2 skipped and said to be
  - step 1 picked from the list and entered, no longer skipped
  - "No plan yet" entering step 3
  - closed, and opened again from the Ledger
- **Quillfern's first papers in steps 1 to 3:**
  - **Entered:** its company, its three holders as persons, Employee C's stock, then the founders' stock, dated before it and placed there, then its plan and adoption.
  - **The tables:** the same, event by event, as `buildLedger`'s on ledger-01's same three events.
  - **The events:** as ledger-01's but their ids, each number as typed.
  - **Payouts:** there once stock is issued.
- **Privacy:** the setup's fields, a stock purchase agreement's note among them, go nowhere: no request, nothing in the address, nothing in browser storage.

**Changed:** `first-visit.test.tsx`'s Start group, which now has the new button and its line between the export's and "or", the same class.

**Unchanged and passing:**
- **Every earlier file pays as before:**
  - `file.test.ts`: versions 1 to 7, and version 8's problems named where they are
  - `saved-0.6.0.test.tsx`
  - the 11j1a fixtures, to the cent
  - Quillfern's ledger: its 18 events, two warnings and payouts, saved byte for byte
- **The acceptance tests** still give the README's numbers.
- **The built-page privacy test** passes on the new code.

**CI's commands all pass locally:**
- `pnpm typecheck` and `pnpm build`
- `pnpm test`: the engine's 4,325, the fund's 2,115 (13 skipped, as before), the page's 942 (934 before) and the fund page's 838
- `pnpm test:reference`: the reference's 139, every case regenerating unchanged, and the fund reference's 125

## How to check it by behavior

On spillpoint.io once merged, or `pnpm --filter @spillpoint/dashboard dev`:
1. **The first visit** opens on Millrace's payouts. Under the title, "Open a cap table export" and "Start from your company's papers" sit together, then "or" and the examples.
2. **Click "Start from your company's papers".** It opens on Cap table, Ledger, at "Step 1 of 8: The company", from the certificate of incorporation. Modeling's Payouts and Rounds say there's nothing to pay out or model until stock is issued.
3. **Type a legal name, and tick "Certificate of incorporation: I have it".** Save, then open the file: it opens on the Ledger, the same.
4. **"Next step".** Add a holder and "Add a founder's stock", with a date and shares. The cap table appears beside the setup, and Payouts has payouts.
5. **Skip step 3, then pick "1. The company" from the list,** and "3. The equity plan" again: each is where you left it.
6. **On Millrace's Ledger,** "Go through them with the guided setup" opens the setup on Millrace's record.

## Assumptions added

- **P11,** "Start from your company's papers": the start, the setup's frame and steps 1 to 3, the empty record, the certificate's mark, and authorized common before any is issued. New, for review.
- **C13:** `company_documents`, and a record with no stock or events yet.

## Open questions

None of my own.

## Next

11k2: steps 4 to 8 on their own forms (grants and what became of them, SAFEs and notes, priced rounds as recorded with the working beside, everything since), the review from `ledgerAsOf` with "Worth checking", and the acceptance test. I'm stopping here.
