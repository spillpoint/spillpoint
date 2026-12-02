# Review: 11j2c2 ("Record it from its papers")

Branch `11j2c2-record-it-from-its-papers`, from main at `df17037` (#164 merged).
- **11j2c's second half, and the last of 11j:** "Record it from its papers" on any trial event, the trial leaving Modeling, the Ledger's note while Modeling has trial events, and your item 3 from the 11j2c1 review.
- **No engine change** (your item 4): the page needed nothing new from it. Nothing under `cases/`, `reference/` or `packages/` changes, and the cases lock is on.
- **No change to `.github/workflows/` or `.claude/`.**
- **Marked agreed (your 11j2c1 review):** L25 and P9.
- **A correction to P9 (from 11j2c1, found in this step):**
  - **What was wrong:** a recorded round's form showed "The round's price counts the anti-dilution adjustment shares" unticked when the round doesn't say. Its check works the round out as a priced round, where that's on.
  - **Now:** the box shows it on, as the check uses it, and P9 says so. Nothing else changed: a recorded round that doesn't give it was always checked with it on.

## What changed

**"Record it from its papers"** (`apps/dashboard/src/recordTrial.ts`, `App.tsx`; P10):
- **Where:** on each of Modeling's trial events, a button on its card, after asking.
- **What it does:** the event goes on the record as its last event.
  - **Filled in from the trial,** what isn't a number:
    - a round's series and its terms (preference, participation, cap, anti-dilution, dividends) and how it ranks
    - the holders' names
    - a SAFE's kind (its post- or pre-money cap, or none)
    - a note's interest method, cap type and conversion base
    - a class's name, and a warrant's underlying
  - **Left blank,** each with the trial's beside it as "In Modeling: …", never filled in: the date and every number. For example, "In Modeling: $20,000,000" beside an investor's blank amount, and "In Modeling: $2.352417" beside the round's blank price.
- **A trial round becomes a round as recorded** (L13):
  - Each investment becomes a purchase. Its count is blank with spillpoint's working beside it, once its price and amount are typed, as on any recorded round.
  - The record's SAFEs and notes the trial converted are listed to convert, as the trial had them.
  - The term sheet's pre-money and pool target show the trial's beside them, with nothing in the record until they're typed.
- **Stock for a percentage becomes an issue,** since its papers give the shares, with the trial's worked-out count beside them. SAFEs, notes, grants, warrants, an issue and an option pool keep their type.
- **Holders:** a holder the record has stays the record's. One only Modeling has, a new investor say, is added to the record's holders by name.
- **The trial leaves Modeling,** as your 11j2 answer has it. The plan said the trial stayed until the founder removed it; it now says this (P10).
  - **Why:** Modeling starts after the record's last event, so it would be counted twice.
  - **Where Modeling starts:** after the recorded event, if it started after the record's last one.
  - **The payouts:**
    - Until the recorded event's numbers are typed, the record has a problem, and the payouts are the record's alone. The event isn't counted at all.
    - Once they're typed, it's counted once, as the record's.
    - The test checks Fund Z's Series C in the payouts is the recorded count, once, and the headline is back to the trial's.
  - **Other trial events stay,** in their order.
- **Rounds says so,** while the event is on the record: "Now on the Ledger: Series C Preferred, to record from the papers. Its numbers are blank there, with the trial's beside each. It's no longer one of Modeling's trial events, so it isn't counted twice." Its "Go to it on the Ledger" opens the event's form at its date.
- **On a cap table entered directly or imported:** the table becomes the record's starting table, with the import's date and issue order, and the event goes after it.
- **The trial's numbers stay with the event** while the page is open. A save keeps the record, not them.

**The Ledger's note** (your item 2): while Modeling has trial events, "Add an event" says, for example: "Modeling has a trial event: Series C Preferred. If what you're adding is one of them, record it from its trial instead, with "Record it from its papers" on Modeling's Rounds, so it isn't entered twice." "Modeling's Rounds" goes there.

**Your item 3: numbers retyped, kept on every event** (`roundsDraft.ts`, P9).
- **The rule:** P9's rule for a recorded round now covers every event's form, on the record and in Modeling. A number the file gave as a JSON number, retyped to the same, is saved as the file had it. Millrace's `"shares": 4500000` retyped as "4,500,000" is 4500000 again, and any other count is as typed.
- **The test it changed:** `rounds-draft.test.ts` typed Ana's 5,500,000 where Millrace has the number, and expected a string. It now expects the number, with Dev's 4,500,001 as typed.

**Checked in the browser:**
- **On Millrace:** a trial Series C recorded. Its form on the Ledger has every number blank with the trial's beside it, and Rounds says it's on the Ledger.
- **The Ledger's note,** with a trial round.
- **Phone width:** at 375 pixels wide, a trial card with its "Record it from its papers" and Rounds' note fit with no sideways scroll.

## Tests

**New, `apps/dashboard/test/record-trial.test.tsx`** (8):
- **A trial round recorded,** on Millrace, its investor a new holder, Fund Z:
  - the button asks first
  - Rounds has no trial events, and says where it went
  - until its numbers are typed, the payouts are the record's alone
  - on the Ledger, its series, terms and investor filled in, its date, price, amount and count blank, the trial's beside each but the count, which gets the working
  - typed from the papers, it saves as a round as recorded, Fund Z a holder of the record's, Modeling with no trial events and starting after it
  - Fund Z's Series C in the payouts is the recorded count, once, and the headline is the trial's again
- **A trial round converting the record's SAFE:** the SAFE listed, its count and the purchase's blank, each with `workOutRecordedRound`'s working beside it.
- **A trial SAFE recorded:**
  - its holder and kind filled in, its date, amount, cap and discount blank with the trial's beside each: "Mar 1, 2026", "$750,000", "$60,000,000", "20%"
  - typed, it saves as a SAFE of the record's, and Modeling has none
- **On a cap table entered directly,** the table becomes the record's start, the SAFE after it.
- **The Ledger's note:** not there with no trial events, there with one, its link going to Rounds.
- **Millrace's and Quillfern's records,** every event's form opened and every field with a value cleared and retyped as it was: each saves byte for byte.
- **Privacy:** recording a trial and typing its numbers sends nothing anywhere, puts nothing in the address and keeps nothing in browser storage.

**Changed:** `rounds-draft.test.ts`, as above.

**After CI on #165: the two retype tests' own timeout.** GitHub's `test-node-22` job failed on "saves Quillfern's ledger byte for byte": it ran past the suite's 20-second timeout.
- **Why it's slow:** each of Quillfern's 95 fields is cleared and retyped, and each change builds the record's ledger again. Alone it takes about 12 seconds here. Millrace's, about 5, is next in line.
- **The fix:** both now have their own 120-second timeout. What they check is unchanged, and so is every other test's timeout.

**Unchanged and passing:**
- **Every earlier file pays as before:**
  - `file.test.ts`: versions 1 to 7
  - `saved-0.6.0.test.tsx`
  - the 11j1a fixtures, to the cent
  - Quillfern's ledger: its 18 events, two warnings and payouts, saved byte for byte
- **The acceptance tests** still give the README's numbers.
- **The built-page privacy test** passes on the new code.

**CI's commands all pass locally:**
- `pnpm typecheck` and `pnpm build`
- `pnpm test`: the engine's 4,325, the fund's 2,115 (13 skipped, as before), the page's 934 (926 before) and the fund page's 838
- `pnpm test:reference`: the reference's 139, every case regenerating unchanged, and the fund reference's 125

## How to check it by behavior

On spillpoint.io once merged, or `pnpm --filter @spillpoint/dashboard dev`:
1. **Millrace, Modeling, Rounds,** "Add a round". Give it a date, a $100M pre-money and $20M from Ana Ortiz.
2. **Cap table, Ledger.** "Add an event" says Modeling has a trial event, Series C Preferred, and to record it from its trial.
3. **Back on Rounds,** click "Record it from its papers" on the Series C, and say yes. The trial is gone, and the note says it's now on the Ledger. Payouts shows the record's own payouts, with a note that the record's last change has a problem.
4. **"Go to it on the Ledger."** Event 11's form:
   - its date, price, amount and count are blank
   - "In Modeling: …" shows beside the date, price and amount
   - its series and terms are filled in
5. **Type the trial's price and amount.** "spillpoint works out …" appears beside the count. Type that count: the round builds, and Payouts is back to the trial's numbers, now the record's.
6. **Save, and open the file again.** Modeling has no trial events and starts after the Series C.

## Assumptions added

- **P10,** "Record it from its papers": everything above. New, for review.
- **P9:** the toggle's default corrected, and numbers retyped kept on every event's form.

## What's left of 11j against the plan

Section 6's list for 11j2, each now on main or in this PR:
- every event dated, and the new events (11j2b1)
- a round as recorded and a later closing, with the working beside each count (11j2c1)
- "Record it from its papers" (here)
- "Worth checking", within-rounding differences listed with the rest (11j2a)
- the papers each event comes from (11j2b2)
- the privacy test covering the new fields

**What 11j leaves to the steps after it, as the plan has them:**
- **11k:** "Start from your company's papers", the guided setup.
- **11l:** the cap table as of a date and each holder's history, Modeling as of a date ("Model from this date"), and each holder's payout saying it's Modeling's. Until then a version 8 file whose Modeling starts `as_of` a date is refused, as 11j1a set.
- **11m and 11n:** `writeOcf` and "Export to OCF".
- **11o:** 1.1.0's release. The root README still describes the page's tabs before the two parts. The release step brings it up to date, with the engine's README, which already has `workOutRecordedRound`.

**Changed from the plan, by your answers along the way:**
- the trial leaving Modeling once recorded (above)
- no "I have it" for the certificate of incorporation until 11k (your 11j2b2 answer)
- no "Edit the cap table directly" beside trial rounds on an import (your 11j1a answer)

## What 11k needs from 11j

11k's eight steps write the same ledger events 11j enters on the Ledger, so it builds on what's here:
- **The forms:** every event's, today's and the ledger's own (11j2b1), a round as recorded and a later closing (11j2c1). Each step can use them as the Ledger does, its numbers kept as typed (P7, P9).
- **Step 1, the company:** the Company card's fields (11j2b2). Its certificate of incorporation's "I have it" is yours to place there (your 11j2b2 answer). `documents` is keyed by event id, and the company isn't an event, so 11k decides its key.
- **Step 2, founders' stock:** an issue's lot, price paid and "Delivered from the equity plan" (11j2b1), and each holder's kind (11j2b2).
- **Step 3, the equity plan:** the Equity plan card and its question (11j2b2, 11j2c1), and the plan's reserve as a `plan_increase`, the first its adoption.
- **Step 4, grants:** a grant's lot, expiry and ISO or NSO (11j2b1), then exercises, cancellations and repricings, each picking from the lots open before it.
- **Step 5, SAFEs and notes:** a SAFE's MFN and a note's maturity (11j2b1).
- **Step 6, priced rounds:** the round as recorded, with `workOutRecordedRound`'s working beside each count (11j2c1, L25), and any later closing.
- **Step 7, everything since:** transfers, repurchases, warrants, a split, a SAFE ended or amended (11j2b1).
- **Step 8, review:** "Worth checking" (11j2a), with the papers not marked as had (11j2b2).
- **Each step's papers:** P8's lists, by event type, and "I have it" with a note.
- **Where a new record opens:** Cap table, Ledger. A version 8 file's view has its part and tab (11j1b).
- **One thing 11k must settle:** a record with no events yet. Today a record needs at least one event, and a version 8 file with none is refused, so until the founders' stock is entered the setup has to hold its steps itself, or the page learns an empty record.
- **The acceptance test** (Quillfern's papers step by step to ledger-01's tables and warnings) needs nothing new: every field ledger-01 has is on a form now. The round trip of Quillfern's ledger through the forms is in this PR's tests.

## Open questions

1. **A trial SAFE's MFN.** Your list for what's filled in includes a SAFE's MFN. But Modeling's events are built as rounds, which don't read an MFN, so a trial SAFE has none to carry. Its record form has the box unticked, for the papers to settle.
   - **(a)** As built.
   - **(b)** An MFN box on a trial SAFE too, kept out of Modeling's working and carried when it's recorded.

   I'd take (a): MFN changes nothing in Modeling, and the papers say whether it's there.

## Next

11k, guided setup, once you've planned or answered what it needs. I'm stopping here.
