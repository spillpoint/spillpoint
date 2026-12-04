# Review: 11l2 (Holders: each holder's history)

Branch `11l2-holders`, from main at `ab23150` (#170 merged).
- **11l's second half:** your items 1 and 2, Holders, with the 11l1 review's items 3 and 4.
- **One addition to the engine** (your item 5): each conversion `workOutRecordedRound` works out now says whether its cap or its discount set its price, `method`.
  - A round recorded from its papers records each conversion's shares but not which set the price. The page can't tell without working out the cap price itself.
  - A round worked out from its terms already says so in its details.
  - Nothing else in the engine changes, and nothing under `cases/` or `reference/`. The cases lock is on.
- **No change to `.github/workflows/` or `.claude/`.**
- **Marked agreed (your 11l1 review):** P15, with your three answers written into it, and L16's authorized shares as of a date.
- **A second commit, after your review** ("After your review", below): the two bugs you found, and your answers to the three questions, the second one built.

## What changed

**Holders** (your item 1; `holders.ts`, `Holders.tsx`; P16). It's the Cap table part's third tab, after the Ledger and the Table.
- **Who's listed:** every holder the record names, in its order, picked from "Holder", one at a time. That includes Angel S, whose only holding before the Seed is a SAFE, and Employee F, who holds nothing after the cancellation.
- **Where it comes from:** the engine's ledger, on the same record the Table reads. It's the record's alone: Modeling's date, its trial rounds and its sale don't change it.
- **Every event that moved them:**
  - in the record's order, which is date order
  - for each class they hold, the change and their balance after: "+3,000,000" and "6,000,000" for Founder A at the split
  - a SAFE or note in dollars, its amount outstanding
  - an exercise is two lines, the options out and the common in
  - a repricing is two lines, the old strike's class and the new one's
- **Their grants and warrants,** a row for each:
  - granted (date and event), its strike now and any repricing that set it, granted, exercised, cancelled, outstanding, and its expiry
  - Employee D's second grant: "$0.25", repriced from $0.40 on Jun 1, 2023, event 11
  - Employee E's: 150,000 granted, 100,000 cancelled, 50,000 exercised, none outstanding
  - Once today is past a grant's expiry, what was outstanding has expired: "Expired Oct 1, 2031", with how many lapsed unexercised, and outstanding 0 (your answer 2, below).
  - A grant with no number in the record, as Millrace's have none, says "No number given".
- **Their SAFEs and notes,** each with its amount, the event that issued it, its terms, any amendment, and what became of it:
  - converted (into what, at what price, and which set it), repaid, cancelled, or outstanding
  - Angel S: "Converted Aug 1, 2022 in event 7, Seed Preferred, recorded as issued, into 260,416 shares of Seed Preferred at $0.96 a share, set by its discount, with no cap."
  - From a round recorded from its papers, the shares are the papers'. The price and which set it are spillpoint's working at the round's price, from `workOutRecordedRound`, and the page says so.
  - From a round worked out from its terms, all three are the round's own. On Millrace, Priya Shah's SAFE converts at $0.384930, set by its cap, with no discount.
- **"Download <holder>'s history as CSV":** the holder shown, as a local file, `quillfern-labs-inc-angel-s-history.csv`.
  - It opens with a line saying what it is, through which event.
  - Then every event that moved them, a line per class, with its unit (shares or $).
  - Then their grants and warrants, then their SAFEs and notes.
  - Exact numbers and the record's own dates. No payout: that's Modeling's.

**A holder's payout** (your item 2). Above the history: "Modeling's payout: at a $50M sale, on the record as of Mar 1, 2024, after event 14, Exercised, and counting its trial event, Series A Preferred, Founder A gets $…. That's Modeling's, with the sale's terms on Payouts and its trial rounds on Rounds. The history below is the record's alone."
- **The amount** is what Payouts pays them, to the cent.
- **"On the record …"** reads as "Where Modeling starts" does: after its event, or as of its date and after which event.

**Reserved, rounded up to a whole share** (your item 3).
- **The change:** the Table's "By class" and its CSV round what's reserved up to a whole share, after rounding to 20 places, so a count whole in exact arithmetic isn't taken a share up.
- **Quillfern:** 9,662,500 reserved and 9,587,500 available.
- **ledger-04:** 31,871,174 reserved.
- **Below zero:** available is whole, and below zero exactly when `over_authorized` is given. The footnote says reserved is rounded up, and says why a number is below zero when one is.

**A refusal naming an event as the Ledger does** (your item 4; `namingEvents` in `roundsDraft.ts`).
- **The example:** "2025-01-01 is before 2025-03-01, the date of event 18, Transferred, above it" now reads that way on the event's card, on the Table and in step 8.
- **Where else:** every engine refusal that names an event by its id:
  - the date order (L2)
  - the plan's reserve and the pool (L4)
  - a lot id already used (L3)
  - a SAFE or note already converted, repaid or cancelled (L1)
  - a later closing's round (L12)
- **What's left alone:** only those phrasings change, so an id that's also a class's, as Quillfern's "seed" is, is left alone elsewhere.

**Checked in the browser** (the dev server, Millrace):
- Holders for every holder
- Priya Shah's and Marcus Lee's SAFEs set by their cap
- Other employees' three grants with no numbers
- the payout line beside Payouts' own figure
- phone width, with the history table scrolling in its frame and no page scroll
- no console errors
- **Fixed after looking:**
  - A capped SAFE with no discount said its price was "the lower of its cap and discount prices". It now says "set by its cap, with no discount".
  - Millrace's grants showed the ledger's ids, `grants_a_to_b:dev`. They now say "No number given".

## Tests

**New, `apps/dashboard/test/holders.test.tsx`** (20), on Quillfern's ledger against DERIVATION.md's tables:
- **Who's listed:** Holders lists all ten holders, Angel S and Employee F among them.
- **Founder A,** through the split and the transfer, and Trust V's side of it.
- **Employee C,** through the split, the repurchase, the exercise (two lines) and the later grant, with both grants.
- **Angel S's SAFE** through its conversion into the Seed: $250,000 at $0.96, its discount, no cap, 260,416 shares.
- **Employee F's grant** through its cancellation.
- **Employee D's repricing,** and Employee E's grant cancelled in part and exercised for the rest.
- **Every holder's last balances** against the last table's positions.
- **Millrace:** a SAFE converted in a round worked out from its terms, set by its cap, and grants with no number.
- **The wording of which set the price,** each case, and a holder's name as a possessive: "Other employees'".
- **The payout:**
  - After event 18, it's Payouts' figure for Founder A.
  - As of Mar 1, 2024 with a trial Series A, it names both, and changes from before the trial.
  - The history stays the record's: the transfer after the date is in it, the trial round isn't.
- **The CSV:** Angel S's and Employee D's, exactly, their names and type, `text/csv`, and no payout in them.
- **Item 3:**
  - Quillfern's 9,662,500 and 9,587,500 on the Table and in its CSV.
  - ledger-04's 31,871,174.
  - Available against `over_authorized` at three authorized counts: 20,412,499 gives −1 and the warning, 20,412,500 gives 0 and none, 20,000,000 gives −412,500 and the warning.
- **Item 4:**
  - A grant dated before event 18, its words on the card, the Table, Holders and step 8.
  - `namingEvents` on the other phrasings, and "seed" as a class left alone.
- **Privacy:** a holder chosen and the CSV send nothing anywhere, put nothing in the address and keep nothing in browser storage. The CSV is a blob made here.

**Also new or changed:**
- **`worked-out.test.ts`** (2 new, and a check in the existing loop): each conversion's `method` against the discount price, on every locked ledger case with a recorded round. Angel S's is the discount, at $0.96, and both methods occur among the cases.
- **`public-shapes.test.ts`:** a conversion's `method`.
- **Changed for the new tab:** `round-conversions.test.tsx` lists the Holders tab. `file.test.ts` names three tabs in a view's refusal. `test/parts.ts` has `openTab("Holders")`.
- **Changed for item 3:** `table-as-of.test.tsx` has Quillfern's reserved rounded up.

**Unchanged and passing:**
- **Every earlier file pays as before:** `file.test.ts` for versions 1 to 8, `saved-0.6.0.test.tsx`, the 11j1a fixtures to the cent, and Quillfern's ledger saved byte for byte.
- **The acceptance tests** still give the README's numbers.
- **The built-page privacy test** passes on the new code.

**CI's commands all pass locally:**
- `pnpm typecheck` and `pnpm build`
- `pnpm test`: the engine's 4,328 (4,326 before), the fund's 2,115 (13 skipped, as before), the page's 991 (971 before) and the fund page's 838
- `pnpm test:reference`: the reference's 139, every case regenerating unchanged, and the fund reference's 125

## How to check it by behavior

On spillpoint.io once merged, or `pnpm --filter @spillpoint/dashboard dev`:
1. **Cap table, then Holders.** Millrace's first holder, Ana Ortiz. Above the history is Modeling's payout at the sale on Payouts.
2. **Pick Priya Shah.** Her SAFE, $300,000, converted in the Seed into 779,362 shares at $0.384930, set by its cap.
3. **Pick Other employees.** Three grants, each with its strike, none exercised.
4. **"Download Other employees' history as CSV":** the file opens in any spreadsheet.
5. **Open a saved Quillfern file** (ledger-01's inputs as a version 8 file).
   - Pick Employee C: the split, the repurchase, the exercise and the later grant.
   - Pick Angel S: the SAFE and the Seed.
6. **On the Table,** "By class": reserved and available are whole.
7. **On Quillfern's Ledger,** add an event at the end dated before Mar 1, 2025. Its card says "the date of event 18, Transferred, above it".
8. **After your review:**
   - **Open ledger-04's inputs as a version 8 file** and pick Priya Shah on Holders. Her SAFE converted "into 779,362 shares of Seed Preferred (from SAFEs)". Download her CSV: "Into" says the same.
   - **On any Ledger,** give a grant still outstanding an expiry before today on its card, then pick its holder on Holders. Its row says "Expired" with that date and how many lapsed unexercised, outstanding 0. The Table as of today leaves it out, saying so.

## Assumptions added

- **P16:** Holders.
  - who's listed, the history from the ledger's movements
  - grants by lot, with "No number given" where the record has none
  - a grant past its expiry by today expired, outstanding 0, with what lapsed (your answer 2); one with nothing outstanding by then as before
  - SAFEs and notes, with what became of each and which set the price, the round's price where a cap with no discount was higher
  - the payout, Modeling's
  - the CSV, for the holder shown
  - items 3 and 4

  New, for review.
- **L25:** `workOutRecordedRound`'s conversions say which set the price.
- **C13:** a view's tab may be `holders`.
- **P15 and L16:** marked agreed.

## After your review

A second commit on the same branch: the two bugs you found, and your answers.

**1. The series a SAFE converts into, named** (`holders.ts`, `outcomeOf`).
- **The bug:** a round recorded from its papers gives a conversion's series itself where it's a series of its own, the first time, and names it by its id after (L13). The page read only the id, so the first read "[object Object]".
- **Now:** both are named, on the page and in the CSV's "Into":
  - Priya Shah's on ledger-04: "into 779,362 shares of Seed Preferred (from SAFEs) at $0.384930 a share, set by its cap, with no discount."
  - Investor S's on ledger-05's safe-at-the-round-price: "into 240,000 shares of Series A Preferred (from SAFEs) at $2.00 a share".
  - Marcus Lee's, whose conversion names the series by id, reads as before.

**2. The round's price, where it set the price** (`setBy`).
- **The bug:** the words followed only which terms the SAFE has. A SAFE with a cap and no discount always read "set by its cap", even where the engine's `method` said "discount", the round's own price with no discount (R4).
- **Now:** a SAFE or note with a cap and no discount that converts at the round's price reads "set by the round's price, its cap price being higher". That holds on a round worked out from its terms and on one recorded from its papers, and in the CSV's "Price set by".
  - "Higher" holds because the engine takes the cap price on a tie (R4, R23, R24), so "discount" with a cap means the cap price was above.
  - Your example: a $250,000 SAFE with an $8,000,000 post-money cap and no discount, its cap price about $0.775, into a Seed at $0.52, gives 480,769 shares "at $0.52 a share, set by the round's price, its cap price being higher".
  - A $100,000 note with an $8,000,000 pre-money cap and no discount, its cap price $0.80, reads the same in the same Seed: 192,307 shares of Seed Preferred (from notes).

**Your answers to the three questions:**
1. **The CSV is the holder shown,** as built.
2. **A grant past its expiry by today has expired** (built; P16, L18).
   - **The row:** "Expired" with the date, a hint giving how many lapsed unexercised, and outstanding 0, as the Table as of today leaves it out.
   - **On the expiry date itself** it's as before: L18 keeps it in on the date.
   - **The CSV** has an Expired column, between Cancelled and Outstanding, so granted is exercised, cancelled, expired and outstanding added up.
   - **The history** lists the record's events only, as before.
   - **"Today"** is the computer's date, the same as the Table's first date.
3. **A recorded conversion's price is spillpoint's working** at the round's price, said so beside it, as built. Your answer's "Worth checking" point is written into P16.

**Checked in the browser** (the dev server, Millrace): Lena Fischer's $0.05 grant, given an expiry of Jun 1, 2025 on its card, reads "Expired Jun 1, 2025" with "40,000 unexercised" under it and outstanding 0, and the Table as of today leaves her 40,000 options out, saying so. No console errors.
- **Fixed after looking:** the "unexercised" hint, and the "Repriced from" hint from the first commit, ran on after the date or strike in the same line. Each is now on its own line under it (`styles.css`).

**Tests for this commit** (`holders.test.tsx`, 5 new, 2 changed):
- **Priya Shah's and Marcus Lee's lines and CSVs** on ledger-04, both naming Seed Preferred (from SAFEs).
- **Investor S's line and CSV** on ledger-05's safe-at-the-round-price, naming Series A Preferred (from SAFEs).
- **A capped SAFE and a capped note with no discount** at the round's price, on a round worked out from its terms: the line and the CSV.
- **The same SAFE in a round recorded from its papers.**
- **A grant past its expiry,** with today fixed:
  - on Oct 1, 2031, Employee D's opt-d1 as before
  - on Oct 2, it's expired, with 200,000 unexercised and outstanding 0, its CSV line `200000,0` in Expired and Outstanding
  - opt-d2 still outstanding
  - the history unchanged
  - Employee C's opt-c1, exercised in full, as before
  - the Table's `grant_past_expiry` line
- **`setBy`** with a cap, no discount and the round's price.
- **Today fixed for the whole file,** Dec 3, 2026, so Quillfern's tests don't change once 2031 passes. Only `Date` is faked, not the timers.
- **Changed:** Employee D's CSV gets its Expired column.

**CI's commands all pass locally after this commit:**
- `pnpm typecheck` and `pnpm build`
- `pnpm test`: the engine's 4,328, the fund's 2,115 (13 skipped), the page's 996 (991 before it) and the fund page's 838
- `pnpm test:reference`: the reference's 139 and the fund reference's 125

## Open questions

1. **A grant with nothing outstanding at its expiry** (exercised or cancelled in full, as Employee C's opt-c1) reads as before, its expiry date only, not "Expired": nothing lapsed. Your answer said "once today is past a grant's expiry, its row says it expired". I read it as the options that lapse, as the Table's: say if every grant past its date should say "Expired" too.
2. **The engine's own `recorded_differs` words have the second bug's wording.** For a SAFE with a cap and no discount, recorded with a different count, the engine says "At $0.52 it converts at its discount price, $0.52, the lower of its cap price and its discount price". That's true by R4's definition, its discount price being the round's, but reads oddly for a SAFE with no discount.
   - Those words are the engine's (`convertsAt` in `ledger-check.ts`), and the locked cases word their warnings the same way, so I left them.
   - Changing them would be an engine change to warning text. Say if you want it in a later step.

## What's next

11l is done. Next on the plan is 11m, `writeOcf`, the export and its round trip. I'm stopping here.
