# Review: 11k1c (an option pool, recorded from its papers as the plan's adoption)

Branch `11k1c-record-the-option-pool`, from main at `492cb7d` (#167 merged).
- **The small step you asked for before 11k2.** It answers 11k1b's question about the pool with L4's own way, neither (a) nor (b).
- **No engine change** (your item 4). Nothing under `cases/`, `reference/` or `packages/` changes, and the cases lock is on.
- **No change to `.github/workflows/` or `.claude/`.**
- **Marked agreed (your 11k1b review):** P12, as P10 extended to the record's worked-out rounds.

## What changed

**On the Ledger, an option pool's card has "Record it from its papers"** (your item 1; `recordTrial.ts`, `RoundsView.tsx`; P13):
- **After asking,** the option pool becomes a plan's reserve in place: the plan's adoption, with its id and date, so the events after it still name it.
- **Its shares reserved are blank,** with "Worked out from its terms: 1,182,033" beside them, never filled in.
- **The plan comes first:**
  - **Why:** a plan's reserve needs the plan (L4).
  - **Where:** while the record's plan hasn't its name and its question's answer, the plan's reserve's form asks for them first, under "The plan, first", with the Equity plan card's fields.
  - **The card:** while they're asked there, the Equity plan card says "Being entered on event 4, the plan's reserve, above." and doesn't ask too, so no field is on the page twice.
  - **Any plan's reserve:** this holds for any plan's reserve on the record, not only one recorded in place.
- **Until it's typed,** the record has a problem: its words are the engine's, "Plan_increase needs the ledger's plan, and none is given", until the plan is entered. The payouts are from before, as with any record.
- **Typed with the worked-out count,** every table is the same as before, event by event. That's Millrace in the test.

**"Put back the option pool worked out from its terms"** (your item 2): while its shares reserved are blank, as for a round. The file is byte for byte as before. A plan record entered meanwhile stays.

**A round as recorded's pool top-up** (your item 3):
- **On a record with a plan and no option pool,** its form has "The plan's new total, if the round changes it". Beside it is the total `workOutRecordedRound` gives, never filled in: "With its 15% pool target, spillpoint works out 5,926,363 in all, an unissued pool of 4,336,363".
- **On a record whose option pool is still worked out,** it says instead: "Its pool's top-up can be recorded once the option pool, event 4, Option pool created, is recorded from its papers as the plan's adoption: the plan's new total then goes here." The event is a link to its card.

**Several plans, on the Later list** (your item 5; `docs/ASSUMPTIONS.md`), its line as you gave it:
- the record holds one plan, and an import adds each plan's pool up
- older companies often have a successor plan, since ISOs can be granted only within 10 years of a plan's adoption
- until then, a founder can enter two as one, the later adoption a plan's reserve to their combined total: right when both return cancelled shares, wrong when they differ
- for when a founder's papers show two

**Checked in the browser:** Millrace's option pool, recorded:
- its card is still event 4, dated Oct 1, 2021, now "Plan reserve increased"
- "The plan, first" asks for its name and question
- its shares are blank, with "Worked out from its terms: 1,182,033" beside them

## Tests

**New, `apps/dashboard/test/record-option-pool.test.tsx`** (5):
- **Millrace's option pool, recorded as the plan's adoption:**
  - in place, its shares blank with 1,182,033 beside them
  - "The plan, first" asking, and the Equity plan card saying so
  - the plan's name and question entered, and the shares typed
  - the saved event is `{"id": "option_pool", "date": "2021-10-01", "type": "plan_increase", "shares_reserved": "1182033"}`, beside the plan record
  - every table is the same as before, event by event
- **Then its Series A, recorded:**
  - its price, amounts, the 15% pool target typed from beside its field, and the plan's new total typed from the working beside it, 5,926,363, which says the pool will be 4,336,363
  - the table after it has every holder's shares as worked out and 4,336,363 unissued, as the worked-out one has
  - no `over_pool` on the grants after it
  - the last table the same
- **A round's top-up while the option pool is still worked out:** no plan's total field, the note word for word, and its link going to event 4's card.
- **Put back while blank:** the option pool as it was, and the file byte for byte as before.
- **Privacy:** recording the option pool, the plan's name among it, sends nothing anywhere, puts nothing in the address and keeps nothing in browser storage.

**Unchanged and passing:**
- **Every earlier file pays as before:**
  - `file.test.ts`: versions 1 to 7
  - `saved-0.6.0.test.tsx`
  - the 11j1a fixtures, to the cent
  - Quillfern's ledger, saved byte for byte
- **11k1b's tests:** Millrace's Series A recorded in place, without a plan, as before.
- **The acceptance tests** still give the README's numbers.
- **The built-page privacy test** passes on the new code.

**CI's commands all pass locally:**
- `pnpm typecheck` and `pnpm build`
- `pnpm test`: the engine's 4,325, the fund's 2,115 (13 skipped, as before), the page's 951 (946 before) and the fund page's 838
- `pnpm test:reference`: the reference's 139, every case regenerating unchanged, and the fund reference's 125

## How to check it by behavior

On spillpoint.io once merged, or `pnpm --filter @spillpoint/dashboard dev`:
1. **Millrace, Cap table, Ledger.** Open event 8, the Series A, and "Record it from its papers". Its form says the pool's top-up waits for the option pool, event 4. Use "Put back the round worked out from its terms".
2. **Event 4, "Option pool created": "Record it from its papers".** It's now "Plan reserve increased".
   - "The plan, first" asks for its name and question, and its shares say "Worked out from its terms: 1,182,033".
   - Type a name, choose an answer, and type 1,182,033. The payouts are as they were.
3. **Event 8, the Series A: "Record it from its papers".**
   - Type 2.075472, $9,000,000 and $3,000,000.
   - Under "From the term sheet, for the check", type the pool target, 15.
   - "The plan's new total" now has "spillpoint works out 5,926,363 in all, an unissued pool of 4,336,363" beside it. Type 5,926,363, then each count.
   - The cap table after it has the worked-out pool again, and "Worth checking" no longer lists its pool.

## Assumptions added

- **P13,** an option pool recorded as the plan's adoption, the plan asked first on any plan's reserve, and a round's top-up as the plan's new total: everything above. New, for review.
- **The Later list:** several equity plans.

## Open questions

None of my own.

## Next

11k2: steps 4 to 8, the review from `ledgerAsOf`, and the acceptance test. I'm stopping here.
