# Review: 11l2 (Holders: each holder's history)

Branch `11l2-holders`, from main at `ab23150` (#170 merged).
- **11l's second half:** your items 1 and 2, Holders, with the 11l1 review's items 3 and 4.
- **One addition to the engine** (your item 5): each conversion `workOutRecordedRound` works out now says whether its cap or its discount set its price, `method`.
  - A round recorded from its papers records each conversion's shares but not which set the price. The page can't tell without working out the cap price itself.
  - A round worked out from its terms already says so in its details.
  - Nothing else in the engine changes, and nothing under `cases/` or `reference/`. The cases lock is on.
- **No change to `.github/workflows/` or `.claude/`.**
- **Marked agreed (your 11l1 review):** P15, with your three answers written into it, and L16's authorized shares as of a date.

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

## Assumptions added

- **P16:** Holders.
  - who's listed, the history from the ledger's movements
  - grants by lot, with "No number given" where the record has none
  - a grant past its expiry still outstanding here, with its expiry beside it
  - SAFEs and notes, with what became of each and which set the price
  - the payout, Modeling's
  - the CSV, for the holder shown
  - items 3 and 4

  New, for review.
- **L25:** `workOutRecordedRound`'s conversions say which set the price.
- **C13:** a view's tab may be `holders`.
- **P15 and L16:** marked agreed.

## Open questions

1. **The CSV is the holder shown,** one file each. A file of every holder's history at once would be one long file with a section each. Say if you'd rather have that, or both.
2. **A grant past its expiry** stays outstanding in the history, with its expiry beside it. The record never expires a grant itself: only the Table as of a later date leaves it out (L18). The other way is to say "expired" beside it once today is past its expiry date.
3. **A recorded round's conversion price** is spillpoint's working at the round's price, not the papers'. Where the papers' shares differ from the working, the Ledger's `recorded_differs` says so. The other way is to show the price as the amount over the recorded shares, $0.959999 for Angel S, which the papers rarely state.

## What's next

11l is done. Next on the plan is 11m, `writeOcf`, the export and its round trip. I'm stopping here.
