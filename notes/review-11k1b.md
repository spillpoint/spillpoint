# Review: 11k1b ("Record it from its papers" on a round worked out from its terms)

Branch `11k1b-record-a-worked-out-round`, from main at `a233686` (#166 merged).
- **The small step you asked for before 11k2.** I've called it 11k1b, as it comes between 11k1 and 11k2.
- **No engine change** (your item 5): `workOutRecordedRound` gives the working. Nothing under `cases/`, `reference/` or `packages/` changes, and the cases lock is on.
- **No change to `.github/workflows/` or `.claude/`.**
- **Marked agreed (your 11k1 review):** P11.

## What changed

**On the Ledger, a priced round's card has "Record it from its papers"** (your item 1; `recordTrial.ts`'s `recordInPlace`, `RoundsView.tsx`; P12):
- **After asking,** the round becomes a round as recorded in place. It keeps the same id, date and place, so the events after it still name it. Its form opens at the price.
- **Filled in,** as P10 does (your item 2):
  - its series and terms (name, preference, participation, cap, anti-dilution, dividends) and how it ranks
  - its investors, each a purchase
  - the SAFEs and notes it converted, into its series or a series of its own, as it worked them out
  - the toggles it sets
- **Left blank,** each with the worked-out number beside it:
  - the price: "Worked out from its terms: $2.075472"
  - each investment's amount: "Worked out from its terms: $9,000,000"
  - the term sheet's pre-money and pool target, beside theirs
  - each count: spillpoint's working beside it, once the price and amounts are typed
- **Its papers** stay with it.
- **Until its numbers are typed** (your item 3), the record has a problem, and the payouts are from before, as with P10.

**"Put back the round worked out from its terms"** (your item 3): on its card while the page is open and its numbers are still blank. It's the round as it was, and the file is byte for byte as before. Once a number is typed, it's gone; cleared again, it's back.

**What doesn't get it** (your item 4):
- **A round as recorded** doesn't.
- **A priced round in Modeling** has P10's "Record it from its papers", which puts it on the record and takes it out of Modeling.
- **A priced round with pay-to-play** doesn't either, since a round as recorded doesn't model pay-to-play (L13).

**One thing to know, on Millrace, which has no equity plan** (question 1):
- **The problem:** Millrace's pool is set by an option pool event. A round as recorded changes the pool only through the plan's new total, so its pool target's top-up can't be recorded.
- **What it does to the Series A:** recorded with spillpoint's counts, every holder's shares are the same after it and at the end. But the table right after it has 2,783,370 unissued in place of 4,336,363, and the check says so: a `recorded_differs` on the pool.
- **At the end:** the Series B, worked out to its own 12% target, makes it up, so the last table's pool is the same too.
- **The payouts** move only by the price written to six places, the few dollars you expected. The headline, to its rounding, is the same.

**Checked in the browser:** Millrace's Series A, recorded in place:
- its card is still event 8, dated Sep 30, 2023
- its price is blank, with "Worked out from its terms: $2.075472" beside it, and each blank is named
- the old "worked out from its terms" warning shows on the card until it's typed, as warnings are the last build's

## Tests

**New, `apps/dashboard/test/record-worked-out.test.tsx`** (4):
- **Millrace's Series A, recorded from its papers:**
  - **In place:** the record's ten events in the same order, event 8 now "recorded as issued", its date kept.
  - **Filled in:** its name, preference, cap and anti-dilution, and its two investors.
  - **Blank:** its price, amounts and counts, the worked-out ones beside: $2.075472, $9,000,000 and $3,000,000, the $48,000,000 pre-money and the 15% pool target.
  - **Payouts:** the record's problem said, and the headline as before.
  - **Typed** with the price to six places, the amounts, and the counts as spillpoint works them out:
    - the saved events keep their ids and order, and every other event is byte for byte as before
    - every holder's shares are the same after the Series A and at the end
    - the headline is the same
- **Put back while blank:** a typed price takes the button away, and clearing it brings it back. Put back, the file is byte for byte as before.
- **Not on a round as recorded:** Quillfern's Seed has no "Record it from its papers".
- **Privacy:** recording it in place and typing its numbers, a lot among them, sends nothing anywhere, puts nothing in the address and keeps nothing in browser storage.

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
- `pnpm test`: the engine's 4,325, the fund's 2,115 (13 skipped, as before), the page's 946 (942 before) and the fund page's 838
- `pnpm test:reference`: the reference's 139, every case regenerating unchanged, and the fund reference's 125

## How to check it by behavior

On spillpoint.io once merged, or `pnpm --filter @spillpoint/dashboard dev`:
1. **Millrace, Cap table, Ledger.** Event 8, "Series A Preferred, a priced round", has "Record it from its papers". Click it and say yes.
2. **Event 8 is now "Series A Preferred, recorded as issued",** dated Sep 30, 2023, still eighth.
   - Its price, amounts and counts are blank, with "Worked out from its terms: $2.075472" beside the price.
   - Its name, terms and investors are as they were.
   - Payouts says the record's last change has a problem.
3. **"Put back the round worked out from its terms":** it's the round it was.
4. **Record it again, and type** 2.075472, $9,000,000 and $3,000,000, then each count spillpoint works out.
   - The round builds, and the payouts are back.
   - "Worth checking" lists its pool and its pre-money: the pool for the reason in the question below, the pre-money from the price written to six places.

## Assumptions added

- **P12,** a round worked out from its terms, recorded from its papers in place: everything above, Millrace's pool among it. New, for review.

## Open questions

1. **Recording a worked-out round's pool top-up without a plan.** On a record with no equity plan, its pool set by an option pool event, a round as recorded can't add to the pool. The plan's new total needs a plan (L4), and a plan beside an option pool event is refused, since which sets the pool would be a guess. So Millrace's recorded Series A has 1,552,993 fewer unissued shares after it than its terms give, with the check's warning, until the Series B makes it up.
   - **(a)** As built. The warning says it, and a founder who keeps a plan records it as the plan's new total.
   - **(b)** A later engine step: a round as recorded on a record without a plan may give the pool's increase itself, so the table after it matches its terms.

   I'd take (a) for now. Real records keep a plan, as Quillfern's does, and the warning stops a mismatch passing unseen. (b) is the cleaner fix if earlier files are to be recorded round by round.

## Next

11k2: steps 4 to 8, the review from `ledgerAsOf`, and the acceptance test. I'm stopping here.
