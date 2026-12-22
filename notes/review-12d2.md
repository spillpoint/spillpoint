# Review: 12d2 (what the package says, kept for an export)

Branch `12d2-export-answers`, from main at `42fabfc` (#185 merged, no PR open). The page's second half of an OCF import that keeps its history (`notes/plan-ocf-history.md`, answer 9 and section 6; P20). **It goes live at spillpoint.io when it merges.**
- **The lock is on.** Nothing under `cases/` changes. No cases label.
- **`packages/engine` changes:** `writeOcf`'s new option, and one gap in `readOcfLedger`'s answers (below). Both ship in 1.2.0.
- **No change to `reference/`, `.github/workflows/` or `.claude/`.**
- **No split.** I sized it as one evening's review.

## What changed

**1. An export after the import asks only what the package didn't say.** Opened with its history, an OCF export's own answers go into the file's `ocf_answers`: votes a share, how a conversion rounds, a SAFE's seniority, a warrant's price, a cancellation's reason in the package's words.
- **What has a home in the record is on it already,** as P18 has it: the company's name, date and state, authorized shares, holders' kinds, an issue's price paid.
- **A cancellation's reason stays in the file.** Its event holds only cancelled, expired or forfeited, and choosing one of those for "Unvested when Employee E left." would be a guess. The export shows the words in a text field.
- **The export says where answers came from:** "Any filled in already are your own answers, or what the export this was opened from says; nothing else is filled in for you."
- **The cap table choice** is today's import exactly, with no answers.

**2. `writeOcf(ledger, date, { workedOutAmounts })`** names purchases by event and lot, as `worked_out_amounts` does, and writes no `cost_basis` for them. The page passes its marks.
- **An event or lot that isn't a recorded purchase** is an `InputError`. The names are checked against the whole ledger, so a purchase after the export's date is fine.
- **No note added.** One goes: an amount that isn't written no longer gets `price_rounded`.
- **Without the option** every package is byte for byte main's.

**3. "This is the amount in the papers",** a button under a marked amount in the form, on a recorded round and a later closing. It clears that purchase's mark and nothing else, and the focus moves to the amount.
- **Save** treats it as any edit: "Not saved" until it's saved, and leaving the page asks first.
- **Undo:** the page has no undo of its own for any edit, so there's none for this one either. Opening the last saved file brings the mark back.

**4. The review says each kind of note once,** in both choices, where the first of them stood. Millrace's four lines on anti-dilution and four on rounding are one each. The summary to share keeps its counts.
- **Also joined:** participation caps read the same way, the rounds with no term sheet terms, the rounds with one unpriced purchase, conversion ratios, authorized shares, and splits or conversion price changes on one date.
- **Apart, since more than the name differs:** a cap at another multiple, a round with two purchases beside one with one, another date.
- **An OCX workbook's review is unchanged.**

**A gap in the engine, found on the way:** the package's country of formation was never one of its answers, because `writeOcf` names the issuer by an id of its own. A company formed outside the US was asked for a country its package gives. No locked case shows it, since both packages are Delaware companies.

## How to check it

`pnpm --filter @spillpoint/dashboard dev`, then "Open a cap table export" with all the files of a case's `package/` folder:

1. **Quillfern, `cases/ocf-12-ledger/package`.**
   - The review has one line on anti-dilution and one on rounding, each naming Seed Preferred and Series A Preferred.
   - Use it. On event 10, the Seed, Edit: click "This is the amount in the papers" under $3,000,000. That mark goes; event 18's two stay.
   - Table, "Export to OCF": nine questions, all filled in, and the download is ready. In the .zip's Transactions file, only the Seed's purchase has a `cost_basis`.
2. **Millrace, `cases/ocf-11-millrace/package`.**
   - Answer the Series B question, then Use. Export: nothing left to answer, and no `cost_basis` anywhere.
   - Open that .zip as an export: the same four purchases are marked, at the same amounts.
   - On event 11, type 9,000,000 for Ridgeline and export again: its `cost_basis` is 9000000, the other three have none.
3. **Larkspur, `cases/ocf-01-larkspur/package`.** One line on anti-dilution and one on rounding.

**What the 29 history-03 fixtures still ask:** nothing, but for two.
- `stock-cancellation.json`: the price paid for the shares cancelled, which OCF's cancellation doesn't give.
- `warrant-exercised-in-part.json`: the price and the reason for the rest of the warrant, which the package doesn't have.

## What I saw in the browser

On the dev server, at 1280 px and 375 px. No sideways scroll at 375, and no console error.
- **Quillfern:** everything in check 1. The .zip had one `cost_basis`, 3000000, and both cancellations in the package's words. On the phone I cleared Fund U's mark, and Seed Fund T's stayed.
- **Millrace and Larkspur:** their reviews, on the phone. Millrace's export is checked by the tests, not by hand.

## Tests

What CI runs, run here: `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm build`, `pnpm test` and `pnpm test:reference`, all passing. That's 4,947 tests in the engine, 2,115 in the fund, 1,181 on the page and 838 on the fund page. The reference's own tests pass and every locked case regenerates as it is.

- **New `apps/dashboard/test/ocf-history-export.test.tsx`:** your list for the page. Quillfern, Millrace and all 29 fixtures exported; Millrace's marks there and back; Ridgeline retyped; the button; the joined lines on all three companies, in both choices.
- **`history-round-trip.test.ts`:** the option, its errors, check 3 with it on both histories, and all 534 packages without it against a checksum worked out by main's own code.
- **OCF 1.2.0's schemas,** run locally (`scripts/ocf-schema-check.py`): 940 packages from 114 ledgers, all valid. That now includes every ledger with recorded purchases written again with all of them marked, and both histories.
- **Changed expectations in `ocf-history.test.tsx`,** none under `cases/`: the reasons' line is two lines, and "until you enter the amount" is "until you enter or confirm the amount".

## Assumptions

- **Agreed in your 12d1 review, and marked so:** 12d1's New in C13, O15 and P20.
- **O16, P20:** the option, the button and the joined lines, as you asked for them.
- **O22:** the issuer's answers.
- **New (12d2), for you to agree:**
  - **P18:** an answer the file has when the export opens is shown as the file has it, not on the record's form. So a cancellation's reason is a text field, and a company with a country but no state isn't asked for its state.
  - **P20:** the reasons the file keeps for an export are a line of their own in the review, apart from those nothing keeps. "Isn't kept" was no longer true of them.

## Open question

**A state's code from outside the US.** The history reads the issuer's subdivision as the company's state, whatever the country. A Brazilian company in "SC" gets the state "SC", and an export then writes it as South Carolina, US, and never asks. This is from 12c1, not this step, and no case shows it. I'd keep the country with it when it isn't the US, "BR-SC", so the export asks. Should I do that in 12e, or give it a cases step first?
