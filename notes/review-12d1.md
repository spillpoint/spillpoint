# Review: 12d1 (an export opened with its history)

Branch `12d1-open-with-history`, from main at `4bdc64c` (#184 merged, no PR open). The page's first half of an OCF import that keeps its history (`notes/plan-ocf-history.md`, sections 6 and 8; P20). **It goes live at spillpoint.io when it merges.**
- **The lock is on.** Nothing under `cases/` changes. No cases label.
- **No change to `packages/engine`, `reference/`, `.github/workflows/` or `.claude/`.**
- **No split.** I sized it as one evening's review. The one place to cut it was the worked-out amounts' mark, and that has to land with Use: a history saved before the mark existed would have lost it for good.
- **A bug fixed on the way, older than this step:** an export opened while another's review was still open took on that one's choices, answers and exit values. More under "What I saw".

## What changed

**The review (`ImportReview.tsx`, `importSources.ts`, new `ocfHistory.ts`):**
- **Two choices at the top,** under "This export has its history: 22 events, from Jan 15, 2021 to Mar 1, 2025.": "Open it with its history", chosen to start, and "Open it as a cap table as of Dec 31, 2025", today's import.
- **Each choice has its own notes, counts and questions.** Changing the choice keeps an answer both ask for.
- **Under the history's notes:** "Once it's opened, what's worth checking shows on the Ledger."

**A history that can't be read:** today's review, with a line at its top. Larkspur's:

> Opened as a cap table as of Jun 30, 2025. Its history can't be read as events: tx-24, on Apr 1, 2024, consolidates sec-b3 and sec-b4, two of Founder B's lots, into one security, and spillpoint's ledger doesn't join lots.

**The summary to share, and `scripts/ocf-check.mjs`,** gain the history, in counts and codes:
- Larkspur: `History: refused, consolidation (TX_STOCK_CONSOLIDATION)`
- Quillfern: `History: read, 22 events`, then its note codes and its blanks, each with a count

**Use, with its history,** writes the version 8 record: the company, holders, plan and events as `readOcfLedger` gives them, no paper marked as had, Modeling starting as of the package's date. It opens on Cap table, Ledger.

**Worked-out purchase amounts stay marked** (new `workedOutAmounts.ts`):
- **On the round's card,** by each such purchase: "Ridgeline Capital Fund III's purchase of 4,336,363 shares: $8,999,998.24. Worked out from its shares and price. The export gave no amount." The amount's field in the form says the same.
- **The mark goes** when the amount is retyped or the purchase is removed. Changing the purchase's investor, shares or lot keeps it, since the amount is still the worked-out one.
- **In the file:** `worked_out_amounts`, beside `documents`, by event and lot. Written only when there are any. A file without it opens and saves as before.

**Plain words for every note `readOcfLedger` can give,** 22 of its own, and four of `readOcf`'s reworded where a history has another place for the answer.
- A transaction is said as what it did, whose and when: "Angel S's SAFE conversion on Aug 1, 2022". No note shows its code or a transaction's id. The one that names a field is today's, for a field spillpoint doesn't know.
- Reasons and comments the ledger has no place for can be on every transaction, so more than one is a single line with a count that opens to say which.

## How to check it

`pnpm --filter @spillpoint/dashboard dev`, then "Open a cap table export" with all the files of a case's `package/` folder:

1. **Quillfern, `cases/ocf-12-ledger/package`.**
   - The choice, with the history selected. Then "Use this cap table".
   - Cap table, Ledger: 22 events. Worth checking has ledger-01's two warnings, events 10 and 18, then the papers not marked as had.
   - The Table as of Dec 31, 2022 shows the company after its Seed. Payouts starts as of Dec 31, 2025.
2. **Millrace, `cases/ocf-11-millrace/package`.**
   - Answer the Series B participation question, then Use. 15 events.
   - Event 11, Series A: both purchases marked, $8,999,998.24 and $2,999,998.72. Edit, type 9,000,000 for Ridgeline: its mark goes, Harbor Lane's stays.
   - Save and open the file: the same marks.
3. **Larkspur, `cases/ocf-01-larkspur/package`.** The line above, nothing to choose, then today's review.
4. **The other choice,** on Quillfern: "Open it as a cap table as of Dec 31, 2025" gives today's import.

## What I saw in the browser

On the dev server, at 1211 px and at 375 px. No sideways scroll at 375 on any screen I measured, and no console error from the final code.

- **Quillfern:** the review, its notes and "Which ones" as above. After Use: "Quillfern Labs, Inc., imported from 5 files, built from its 22 events", Not saved, on the Ledger, its two warnings first. Its Series A card (event 18) shows two marks.
- **Millrace:** 15 events, the one question. Both Series A marks, in the card and the form. On a phone I retyped Ridgeline's amount as 9,000,000: its mark went, Harbor Lane's stayed. Rounds says "Modeling starts as of Mar 31, 2025, after event 15, Series B Preferred, recorded as issued."
- **Larkspur:** the line at the top, then today's review. After Use it's a cap table on the Ledger, its headline "At $50M, Founder A gets $15.3M" on the answers I gave its questions.

**Two things I found there and fixed:**
- **The stale review.** Opening Quillfern over Larkspur's open review came up on the cap table choice, with Larkspur's exit values. Before this step it already kept answers and exit values from one export to the next, OCX workbooks too. Each export now gets a review of its own, with a test.
- **The choices' labels** wrapped under their buttons on a phone. They now line up.

**Two things I noticed and left:**
- **"You are" on Payouts lists past holders too** with a history, such as Quillfern's Employee F. The payouts list every holder a record names, as they do for any ledger; a cap table names only who holds now.
- **One older line of the review** writes its date long, "December 31, 2025", beside the new "Dec 31, 2025".

## Tests

New `apps/dashboard/test/ocf-history.test.tsx`:
- **Quillfern:** 22 events, ledger-01's table at each of its 17 dates, its two warnings then the papers.
- **Millrace:** the marks, kept through a save, gone on a retype or a removal and no other's. Its cost-basis fixture shows none.
- **Larkspur:** a cap table with its why.
- **The other choice** gives today's import exactly, and both choices pay the same, on case 12, case 11 and the fixture with a grant expiring before the package's date.
- **Saved and opened again,** unchanged.
- **An export of an imported history,** its events named `tx:<event>:<n>`: each question under its event's title, the answers written to the record, and the package read back as the same history.
- **The questions:** the plan's, a series of its own's asked once with its round's, a note's sale date, and a pre-money SAFE beside preferred, offered a round.
- **Every note's words,** checked over every history case and fixture for codes, field names and ids.

Existing files:
- **`ocf-check.test.ts`:** the history's lines, all 20 refusals' term and type, and no name, id, amount or date in the summary for any history-03 or history-04 fixture.
- **`privacy.test.ts`:** the built scripts it checks include the new path. `ocf-history.test.tsx` also opens a history with `fetch` and `XMLHttpRequest` stubbed: no request, nothing in the address.
- **Four older test files** now pick the cap table choice first, since they test a starting table: `add-a-round`, `modeling`, `ledger`, `ocf-import`. Their expected values are unchanged.

## Assumptions added or changed

In `docs/ASSUMPTIONS.md`, each marked **New (12d1)** where you haven't settled it:
- **C13:** `worked_out_amounts`, its shape and what's refused.
- **P20:**
  - the mark, and when it goes (your instruction)
  - **an export with no transactions** has no history, so it gives no choice and no line
  - **a series of its own** that SAFEs converted into isn't asked about apart from its round's series, whose rights it has (L13); the question says so
  - **the notes** on dividends and anti-dilution point to the round on the Ledger, and a carve-out's to Payouts; series that must convert together have no place in a record of events, so that note points to the cap table choice
  - **a sale that can't be worked out yet** offers "Use it to add a round", the history the record and the round a trial round
  - **an error of spillpoint's own** in reading a history doesn't stop the import: it opens as a cap table, saying the error is spillpoint's. No case reaches it
  - **each export opened** gets a review of its own
- **O15:** the history's lines in the summary, and "with its history" when Use stops.

## Checked

- **`pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference`:** all pass, on the final code. The page's own run is 1,137 tests, in 50 files; the engine's is 4,930, unchanged.
- **`git status` shows nothing changed** under `cases/`, `packages/`, `reference/`, `.github/` or `.claude/`.

## Open questions

1. **Should an export leave out the amounts spillpoint worked out?** Today it doesn't, and I haven't changed it.
   - **What happens:** `writeOcf` writes each recorded purchase's amount as `cost_basis` (12c2). So "Export to OCF" on an imported Millrace writes 8999998.2438171651 as what Ridgeline paid. The next tool reads that as the papers' amount, and so does spillpoint: opened again, the purchase has no mark.
   - **I'd say yes, in 12d2:** leave `cost_basis` out for a purchase still marked, so the export says nothing where the papers haven't. 12d2 is on the export already.
   - **It's yours to settle** because the ledger the page passes to `writeOcf` has no mark, so either the page takes the amount out of the package or `writeOcf` takes an option.

## Next

12d2, `ocf_answers` from the package, once this merges. I haven't started it.
