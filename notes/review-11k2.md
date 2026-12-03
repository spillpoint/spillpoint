# Review: 11k2 (the guided setup's steps 4 to 8, and its acceptance test)

Branch `11k2-setup-steps-4-to-8`, from main at `6b85a73` (#168 merged).
- **11k's second half,** and the last of 11k. It fit in one PR: steps 4 to 7 reuse the Ledger's forms, as steps 1 to 3 do.
- **No engine change** (your item 4): `ledgerAsOf` and `workOutRecordedRound` give what step 8 and step 6 show. Nothing under `cases/`, `reference/` or `packages/` changes, and the cases lock is on.
- **No change to `.github/workflows/` or `.claude/`.**
- **Marked agreed (your 11k1c review):** P13.

## What changed

**Steps 4 to 7, on the Ledger's own forms** (your item 1; `Setup.tsx`; P14). Each has:
- the Holders card, to add the holders it names
- a line on what it asks
- each event with its papers, placed by its date as the date is typed
- its buttons:

| Step | Its buttons |
|---|---|
| 4. Grants, and what became of them | "Add grants" (one event can hold several), "Add an exercise", "Add a cancellation, expiry or forfeiture", "Add a repricing" |
| 5. SAFEs and notes | "Add SAFEs", "Add convertible notes" |
| 6. Priced rounds | "Add a priced round, from its closing papers", with spillpoint's working beside each count and the plan's new total (P9, P13); "Add a later closing" |
| 7. Everything since | "Add a transfer", "Add a repurchase", "Add warrants", "Add a stock split", "Add a SAFE or note repaid or cancelled", "Add a SAFE amended" |

"Add grants" and "Add SAFEs" aren't "Add a grant" and "Add a SAFE": those are the forms' own buttons for another line.

**Step 8, the review** (your item 2):
- **"As of":** a date, today's until another is chosen.
- **The cap table as of it,** from `ledgerAsOf`: "The cap table as of Dec 31, 2025, after event 18, Transferred". It lists each holder's shares by class, the unissued pool, the SAFEs and notes outstanding, and what's worth checking as of that date, such as a grant past its expiry.
- **"Worth checking"** for the whole record, the papers not marked as had among it. Its links close the setup and go to what they name on the Ledger.

**From the 11k1c review** (your item 3):
- **a. The plan's words:** a plan's reserve with no plan yet now says, in the page's words, "Enter the plan's name and its question first: a plan's reserve needs the plan."
  - **Where:** on its card, on the plan's name field that asks for it, and on Payouts. It used to be the engine's "Plan_increase needs the ledger's plan, and none is given".
  - **The payouts** still wait until it's entered.
- **b. "Plan adopted":** the record's first plan's reserve is titled "Plan adopted", as the Equity plan card and step 3 call it. Later ones read "Plan reserve increased", as before. That's on the Ledger, in "Worth checking", the table's heading and the setup.

**Two fixes the acceptance test found:**
- **A holder added on the page was named by its id in a lot's or SAFE's label:** "angel_s's SAFE, $250,000". The forms looked a holder up by the id a file gave them, and one added on the page has none until the record is built. They now use the ids the record is built with: "Angel S's SAFE, $250,000".
- **A second round as recorded was lettered "Series A" again,** since only worked-out rounds were counted. Recorded rounds count now, so a second is Series B.

**Checked in the browser:**
- **Step 6:** its line on what it asks, the Holders card, and its two buttons.
- **Step 8,** on a new record: today's date, "no event is dated on or before it", and "Worth checking" saying the company's record isn't entered.

## Tests

**New, `apps/dashboard/test/setup-acceptance.test.tsx`** (3):

**The acceptance test** (the plan's 11k): Quillfern's papers entered step by step through all eight steps.
- **Entered:**
  - **Step 1:** the company.
  - **Step 2:** the founders' and Employee C's stock.
  - **Step 3:** the plan and its adoption.
  - **Step 4:** the three grants events, their exercises, cancellations and repricing, out of date order.
  - **Step 5:** Angel S's SAFE.
  - **Step 6:** the Seed and the Series A as recorded, every count typed from Quillfern's papers, the Seed's conversion of the SAFE among them.
  - **Step 7:** the split, placed by its date before the plan, then the transfers and the repurchase.
- **The result:**
  - **No problem left.**
  - **Step 8,** as of Dec 31, 2025: after event 18, every row the same as `ledgerAsOf` on Quillfern's ledger at that date.
  - **Its "Worth checking":** two warnings.
  - **Saved:** ledger-01's 18 tables, its two warnings by place, code and words, and its events' dates and types in order.
- **Compared by name:**
  - **Why:** a round entered on the page gets a series id the page makes ("series_a" where Quillfern's ledger has "seed"), and a SAFE its id, neither of them typed by a founder.
  - **What each table is compared by:**
    - each holder's shares in each class, by their names
    - each class and its terms
    - how the series rank
    - the unissued pool
    - the SAFEs and notes outstanding
  - **Lots** are the certificate and grant numbers typed, as Quillfern's papers give them.
- **Privacy:** every step's fields are covered. Nothing is sent anywhere, put in the address, or kept in browser storage.
- **Its timeout** is 120 seconds, as the retype tests have. It takes about 4 seconds here.

**3a's words:**
- **On Millrace's option pool recorded:** on its card, on the plan's name field, and on Payouts.
- **In step 3,** on an adoption added before the plan.

**3b's title:** on Quillfern, "4. Plan adopted", and a plan's reserve added at the end, "19. Plan reserve increased".

**Changed,** for 3b's title:
- `record-option-pool.test.tsx` (Millrace's option pool, recorded, is "4. Plan adopted")
- `ledger.test.tsx`
- `record-cards.test.tsx` (Quillfern's event 4)

**Unchanged and passing:**
- **Every earlier file pays as before:**
  - `file.test.ts`: versions 1 to 7
  - `saved-0.6.0.test.tsx`
  - the 11j1a fixtures, to the cent
  - Quillfern's ledger, saved byte for byte
- **The acceptance tests** still give the README's numbers.
- **The built-page privacy test** passes on the new code.

**CI's commands all pass locally:**
- `pnpm typecheck` and `pnpm build`
- `pnpm test`: the engine's 4,325, the fund's 2,115 (13 skipped, as before), the page's 954 (951 before) and the fund page's 838
- `pnpm test:reference`: the reference's 139, every case regenerating unchanged, and the fund reference's 125

## How to check it by behavior

On spillpoint.io once merged, or `pnpm --filter @spillpoint/dashboard dev`:
1. **"Start from your company's papers",** then pick "4. Grants, and what became of them" from the list. Add a holder and "Add grants", with a date, options and a strike. "5. SAFEs and notes", "6. Priced rounds" and "7. Everything since" each have their buttons the same way.
2. **In step 6,** "Add a priced round, from its closing papers". Type a price and an amount: spillpoint's working shows beside the count.
3. **"8. Review":** the cap table as of today. Change "As of" to an earlier date: the table is the record's as of then.
4. **Millrace's option pool, recorded from its papers** (Cap table, Ledger, event 4). It's titled "Plan adopted". Its problem says "Enter the plan's name and its question first: a plan's reserve needs the plan."

## Assumptions added

- **P14,** the setup's steps 4 to 8, the plan's reserve's words and title, holders named by the record's ids, a second recorded round's letter, and the acceptance test compared by name. New, for review.

## Open questions

None of my own.

## What's next

11k is done. Next on the plan is 11l: the cap table as of a date and each holder's history, with "Model from this date". I'm stopping here.
