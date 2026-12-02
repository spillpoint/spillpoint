# Review: 11j2c1 (a round as recorded, on the Ledger)

Branch `11j2c1-round-as-recorded`, from main at `39dd55f` (#163 merged).
- **11j2c's first half,** as you chose when I asked where to split it:
  - **11j2c1,** this step: the engine's addition, the two forms with the working beside each count, and your items 4 and 5 from the 11j2b2 review.
  - **11j2c2,** next: "Record it from its papers" on any trial event, the trial leaving Modeling, and the Ledger's note while Modeling has trial events.
- **One engine change, an addition** (your item 6): `workOutRecordedRound` (L25).
  - **Why the page needs it:** the engine worked a recorded round out only while building it, which needs every count entered. While a founder types a new round, its counts are blank, so there was nothing to show beside them.
  - **What changes in the engine:** `ledger.ts` gains the function and a reader that skips the counts; `ledger-check.ts` gains the check's working without its comparing. A private function's argument type is widened to match. No table, warning or locked case changes.
- **Nothing else outside the page changes:** nothing under `cases/` or `reference/`, and the cases lock is on.
- **No change to `.github/workflows/` or `.claude/`.**
- **Marked agreed (your 11j2b2 review):** P8, with your two answers. There's no "I have it" for the certificate of incorporation until 11k, and "Worth checking" shows every paper not marked as had, after the warnings, under its own heading.

## What changed

**The engine: `workOutRecordedRound(ledger, event)`** (`packages/engine/src/ledger.ts`, `ledger-check.ts`; L25):
- **What it does:** it works a recorded round out at its stated price, as the round's check does (L14). `event` can be the round or one of its later closings. Every event before the round is built first, so a refused one refuses this, as `buildLedger` would.
- **What it reads:** everything the round records but its counts. It never reads a count, so it gives the same with them or without.
- **What it gives:**
  - each purchase's shares, its amount ÷ the price, rounded down, for the round and each later closing
  - each conversion's price and shares, on the round's whole size, every closing in it (L12)
  - with a pool target, the unissued pool after the round, and the plan's total that gives it, when the ledger's plan sets the pool
  - each earlier series' conversion price, under its anti-dilution, counting the closings within 90 days
  - the pre-money the price implies
- **When it can't:** if a purchase or conversion isn't given in full, it says why. Each purchase that is given is still worked out. L15's `check_not_worked_out` reasons say why too.
- **In the API:** pinned in `api.test.ts`, its result's fields in `public-shapes.test.ts`, and in the engine's README (the ledger section and the API table), as 1.1.0's.

**On the Ledger,** "Add an event" offers, after today's events, two new events (P9):

*"A priced round, recorded from its closing papers"* (`recorded_round`, L13). Its form asks for, in order:
- **The date,** and the price per share, as the stock purchase agreement states it, every place it writes.
- **Each purchase:** its investor, amount, shares issued and lot.
- **Each SAFE or note it converted:**
  - which one, picked from those outstanding before the round
  - its shares issued and lot
  - the series it went into: the round's own, a series of its own already given on another conversion, or a new one with its name and issue price
- **The new series,** from the restated charter: name, preference, participation, cap, anti-dilution, shares authorized, dividends, and how it ranks.
- **The plan's new total,** when the ledger has a plan.
- **Each earlier series' conversion price** after the round, blank if it didn't change.
- **Closed, under "From the term sheet, for the check":** the term sheet's pre-money, the pool target, and L13's four toggles.

A new round is named as a priced round is, "Series A Preferred", and ranks alongside the most senior earlier series. Each SAFE and note outstanding before it is listed to convert, its count blank: the founder takes out any that didn't convert.

*"A later closing of a recorded round"* (`later_closing`, L12):
- **Its round,** picked from those recorded before it, the last by default.
- **Each purchase,** as a round's.
- **Its card's name:** "Series A Preferred, a later closing".

**The working beside each count, never filled in:**
- **Beside each count it asks for:**
  - a purchase's shares: "spillpoint works out 2,500,000"
  - a conversion's shares, with the price it converts at: "spillpoint works out 260,416, at $0.96 a share"
  - a new series of its own's issue price: the price it converts at
  - the plan's total for the pool target, with the unissued pool it gives
  - each earlier series' conversion price, under its anti-dilution or as before
  - the term sheet's pre-money: the pre-money the price implies
- **Each count stays blank** until the papers' count is typed, and the engine names it: "Fund F's shares issued in Series A Preferred can't be blank."
- **Until the round can be worked out,** its form says why once, at the top. For example: "spillpoint works each count out once the round has its price."
- **A count that isn't the working** is the check's `recorded_differs`, in "Worth checking", as before.

**Numbers as typed** (P7, P9):
- **A price keeps its places,** as the check reads them.
- **A number the file gave as a JSON number** (Quillfern's `"shares": 2500000`) and retyped to the same is saved as the file had it, so an event retyped as it was saves byte for byte. This holds for every ledger event's form.

**A blank field on a ledger event is named:** "Series A Preferred's price per share can't be blank." Until now a ledger event's blank field (11j2b1's forms too) said only "Expected an exact number as a string, got undefined", since a blank is left out of a ledger event.

**Your item 4, the Equity plan card:**
- **"Enter it" writes nothing:** it opens the form, and nothing is written until a name or an answer is entered, as the Company card does. Opened and closed with nothing typed, there's no plan, the payouts update and Save works.
- **Once a name is typed,** the question shows the engine's words until it's answered.

**Your item 5, Payouts names the part:**
- **On the record:** "Your last change to the record, on the Ledger, has a problem, so these payouts are from before it."
- **In Modeling:** "Your last change to Modeling's trial events has a problem, so these payouts are from before it."
- **Save says which, too:** "Not saved: the record has a problem to fix first", or "Modeling's trial events have a problem".

**The Ledger's lines** no longer say a round is never added there. The top line and "Add an event" now say: "A round that has closed is recorded here, from its closing papers. One you're weighing is tried in Modeling."

**Checked in the browser:**
- **On Millrace,** a new recorded round:
  - Before its price is typed, the form says it works each count out once the round has its price.
  - With $3.00 and $10,000,000, "spillpoint works out 3,333,333" shows beside the blank count.
  - Typed, it builds.
- **Quillfern's Seed,** from its Edit: Seed Fund T's 2,500,000 beside "spillpoint works out 2,500,000", and the SAFE's 260,416 beside "spillpoint works out 260,416, at $0.96 a share", with its preference warning above.
- **Phone width:** at 375 pixels wide, Quillfern's Seed and Series A forms open with no sideways scroll.

## Tests

**New, engine, `packages/engine/test/worked-out.test.ts`** (20):
- **Every locked ledger case with a recorded round:** ledger-01, ledger-04, ledger-05's three bases and twelve fixtures. For each round:
  - each purchase is its amount ÷ the price, rounded down, worked out in the test from the inputs alone
  - each conversion and the pool are what's recorded, or the number the check's `recorded_differs` says it usually is: the reference's working, through the locked warnings
  - the plan's total gives the recorded total where the pool has no warning
  - the pre-money is the term sheet's where the check has nothing to say about it
  - with its counts taken out, it works out the same, and from each later closing too
- **Before its counts are typed:** a purchase without its amount leaves the round waiting, the others worked out. An event refused before the round refuses it, and one after doesn't. It's asked only of a recorded round or a later closing.
- **Changed:** `api.test.ts` lists the new export. `public-shapes.test.ts` holds its result to exactly its fields on Quillfern's two rounds.

**New, page, `apps/dashboard/test/recorded-round.test.tsx`** (6):
- **A recorded round entered on the page,** on a small ledger with a SAFE outstanding:
  - The SAFE is listed to convert.
  - Before any count is typed, the price is named blank. Then each count's working shows beside it: `workOutRecordedRound`'s numbers, Fund F's 2,500,000 among them.
  - The count fields stay blank, and the engine names them.
  - Typed, it saves as exactly the ledger's fields, every number as typed, and pays on `buildLedger`'s last table.
- **A count other than the working** is in "Worth checking", in the engine's words.
- **A later closing:** its round picked by default, its card named by its series, its purchase's working beside, saved as typed, paying on `buildLedger`'s table.
- **Quillfern's two recorded rounds,** from their Edit:
  - every field with a value cleared and retyped as it was, and the record saves byte for byte, its JSON numbers kept
  - the Seed's working beside its counts
- **Payouts with a trial round's problem** names Modeling's trial events.

**Changed:**
- **`record-cards.test.tsx`:** the plan's question, for your item 4. Opened and closed with nothing typed, nothing is written and Save works. Then a name typed shows the question's words until it's answered.
- **`ledger.test.tsx`:** the privacy test also types a recorded round, its price to six places, a purchase's amount, shares and lot. Payouts' words, for your item 5.
- **`rounds-editor.test.tsx`:** Payouts' and Save's words, for your item 5.
- **`rounds.test.tsx` and `modeling.test.tsx`:** the Ledger's two lines, and its list of event types with the two new ones.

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
- `pnpm test`: the engine's 4,325 (4,304 before), the fund's 2,115 (13 skipped, as before), the page's 926 (920 before) and the fund page's 838
- `pnpm test:reference`: the reference's 139, every case regenerating unchanged, and the fund reference's 125

## How to check it by behavior

On spillpoint.io once merged, or `pnpm --filter @spillpoint/dashboard dev`:
1. **Millrace, Cap table, Ledger.** Under "Add an event", choose "A priced round, recorded from its closing papers" and "Add it at the end". Its price says it can't be blank, and the form says it works each count out once the round has its price.
2. **Type the date, $3.00 and Ana Ortiz's $10,000,000.** "spillpoint works out 3,333,333" shows under "Shares issued", which stays blank and says it can't be. Under each earlier series' conversion price, spillpoint's working shows too.
3. **Type 3,333,333.** The round builds, and the cap table beside it is after event 11. Type 3,400,000 instead: "Worth checking" says Ana Ortiz's purchase is recorded as 3,400,000, and $10,000,000 at $3.00 usually buys 3,333,333.
4. **Add "A later closing of a recorded round".** It's of the Series D, its card is "Series D Preferred, a later closing", and an amount typed shows its working beside its shares.
5. **Quillfern's ledger** (11j2a's review note says how to open it as a file). Edit event 7, the Seed. Each count shows spillpoint's working beside it, and the SAFE's preference warning stands above.
6. **The Equity plan card on Millrace:** "Enter it", then "Done". Nothing's written, and Save works.
7. **A problem on the record:** clear event 1's shares on the Ledger. Payouts says your last change to the record, on the Ledger, has a problem.

## Assumptions added

- **P9,** a round as recorded and a later closing, entered: everything above on the page, with numbers retyped kept as the file had them. New, for review.
- **L25,** the engine's `workOutRecordedRound`. New, for review.

## Open questions

None of my own.

## Next

11j2c2: "Record it from its papers" on any trial event, a round or a SAFE, note, grant or other: what isn't a number filled in, every number blank with the trial's beside it. Once it's recorded, the trial leaves Modeling, and Rounds says it's now on the Ledger. While Modeling has trial events, the Ledger's "Add an event" says to record one of them from its trial instead. I'm stopping here.
