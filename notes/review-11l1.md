# Review: 11l1 (the cap table as of a date: the Table)

Branch `11l1-table-as-of-a-date`, from main at `913b2ac` (#169 merged).
- **11l's first half.** You split 11l in two before it started:
  - **11l1, the Table:** your items 1, 2, 5, 6 and 7.
  - **11l2, Holders:** items 3 and 4, each holder's history and a holder's payout saying it's Modeling's.
- **One addition to the engine** (your item 8): `ledgerAsOf` gives each class of stock's authorized shares recorded by then, for the Table's "By class". Nothing else in the engine changes, and nothing under `cases/` or `reference/`. The cases lock is on.
- **No change to `.github/workflows/` or `.claude/`.**
- **Marked agreed (your 11k2 review):** P14, with its line on a new round's letter noted as changed here (item 6).

## What changed

**The Table** (your item 1; `CapTableAsOf.tsx`, `asOfTable.ts`; P15). It's the Cap table part's second tab, beside the Ledger.
- **Its date:** today's, where the founder is, until another is chosen. Under it, a line saying which event it runs to: "As of Mar 1, 2024, after event 14, Exercised. The 4 events after it are greyed on the Ledger."
- **What's in it:** the engine's `ledgerAsOf` on the record (L2). That's every event up to the last one dated on or before the date, undated ones among them, with grants past their expiry left out (L18).
- **The holders' table:**
  - one row per holder holding something, in the record's order
  - a column per class of stock, then options and warrants
  - the unissued pool on its own row, then the totals
  - each holder's share of the shares outstanding and of the fully diluted shares
- **How the shares are counted:** as R2 counts fully diluted, and as the page has since M3.
  - Preferred counts as converted, and a warrant for a series at that series' ratio (R29).
  - Outstanding is the stock issued.
  - Fully diluted adds every option, warrant and the pool.
  - On Quillfern after event 18, the Seed's 2,760,416 shares count as 3,312,499.2, converting at $1.20 into $1.00.
- **SAFEs and notes,** below the table, each with its holder, amount and terms: "Angel S's SAFE, $250,000: no cap, 20% discount." They aren't shares yet, so they're in neither share.
- **By class:**
  - Each class's authorized shares as recorded by then (L16), what's outstanding, what's reserved against it, and what's available.
  - Reserved is what `over_authorized` counts. For common, that's every option, warrant and preferred share as converted, plus the pool. For a series, it's the warrants for it.
  - Where nothing is recorded, it says "Not recorded", and a line says where to record it.
- **Greyed on the Ledger:** each event after the date, tagged "Not in the Table as of Mar 1, 2024".
- **"Download as CSV":** a local file made on this computer, `quillfern-labs-inc-cap-table-2024-03-01.csv`.
  - It opens with a line saying what it is.
  - Then the holders, with exact numbers and percentages to four places, the pool and the totals.
  - Then the SAFEs and notes, and by class.
  - Each part has its own header line, after a blank line.

**How step 8 relates to the Table** (your item 1).
- **The same table:** step 8 shows the Table's own table, drawn by the same component, `AsOfTables`, from the same `ledgerAsOf` through the same function, `recordAsOf`. On the same date the two can't differ.
- **Separate dates:** step 8 keeps its own date field, as in 11k2. Changing one doesn't change the other.
- **What step 8 gave up:** the table 11k2 drew for it, which listed each holder's shares by class but no shares of the company and no by-class figures. It now has both.

**"Model from this date"** (your item 2).
- **What it does:** on the Table, it sets Modeling's date to the Table's and opens Rounds. "Where Modeling starts" then says: "Modeling starts as of Mar 1, 2024, after event 14, Exercised. That's the record as of then, grants past their expiry out, set from the Table."
- **The payouts and the trial rounds** start from `ledgerAsOf`'s table on that date.
- **When the record changes,** the event Modeling starts after is worked out again from the date (L2).
- **What moves Modeling's date:**
  - Moving the Table's date alone doesn't.
  - Choosing an event under "Modeling starts after", or "Start after the record's last event", starts Modeling after that event and drops the date.
- **Where it's offered:** only on a record of events, and only once some event is dated on or before the date. A cap table entered directly or imported is the record's one event, and Modeling starts from it whatever the date. There the Table says so in place of the button.
- **In a saved file:** `"modeling": {"from": {"as_of": "2024-03-01"}, …}` (C13). A file is refused in plain words when:
  - the date isn't one
  - it's beside a cap table entered directly or imported
  - no event is dated on or before the date
- **Not saved:** the Table's own date. It's today's again when a file opens.

**A record with a problem** (your item 5).
- **Step 8 before:** in 11k2, step 8 ran `ledgerAsOf` on the record as typed. With Employee D's strike blank, it gave the input check's words: "expected an exact number as a string, got null".
- **Now:** the Table and step 8 both say "The record has a problem to fix first, on event 5, Options granted: Employee D's option strike price can't be blank." Those are the card's own words.
- **The link:** "event 5, Options granted" goes to the field, as Payouts' "Fix it" does. From step 8 it closes the setup first.
- **The table under it:**
  - The Table keeps the record's last good table under the notice and says so: "This table is the record's from before your last change."
  - Step 8 shows no table.

**A new round's default name** (your item 6; `addEvent` in `roundsDraft.ts`).
- **The rule:** the letter after the last "Series X" named, or "Series A" when there's none. Rounds aren't counted.
  - A round recorded after a "Seed Preferred" is offered "Series A Preferred".
  - Millrace's Ledger (Seed, Series A, Series B) offers "Series C Preferred", as Modeling's "Add a round" does.
- **Ids stay unique:** a round whose id is taken steps past it, as `series_a_2`.
- **How I read "the record or Modeling names":** the names in the part the round is added to.
  - On the Ledger, that's the record's events.
  - In Modeling, it's the record's table where Modeling starts and the trial events.
  - So a round recorded on the Ledger doesn't see a trial round's "Series C" and is offered Series C too. That's usually right: the trial is often the round that later gets recorded. See open question 1.

**A SAFE's or note's label** (your item 7; `convertibleChoices` in `LedgerForms.tsx`).
- **The label:** in a conversion's or transfer's list, "Angel S's SAFE, $250,000".
- **The id:** it ends with " (safes_1)" only where two would otherwise read the same.
- **Where:** the Ledger's forms and a recorded round's conversions use the same function.

**The engine** (your item 8; `packages/engine/src/ledger.ts`, by addition only).
- **What's new:** `LedgerAsOf` gains `authorized`, each class of stock's authorized shares recorded by the date, `[{security, shares}]`. They come from the company's charter for common and from a recorded round for its series (L16).
- **Why:** the Table's "By class" needs it. The page can't work it out without reading the ledger's rules itself.
- **Docs:** SPEC's "The ledger", L16 and the README's API table say so.
- **Compatibility:** nothing that read `LedgerAsOf` before changes.

**Checked in the browser** (the dev server):
- Millrace's Table, today's and as of earlier dates
- the Ledger greyed after the date
- "Model from this date" and what Rounds says after it
- a trial round's name offered after it
- the CSV
- phone width with no page scroll
- no console errors
- **Fixed after looking:**
  - The footnote no longer says SAFEs are "listed below" when there are none.
  - An undated event's tag no longer reads oddly.
  - "By class" now says why "Available" is blank where nothing is recorded.

## Tests

**New, `apps/dashboard/test/table-as-of.test.tsx`** (16):
- **Quillfern's Table on each date ledger-01's DERIVATION.md lists:** the date of each event, 17 dates for 18 events, since events 4 and 5 share Oct 1, 2021.
  - On each date: the header, every holder's shares by class and options, and the pool, against `ledgerAsOf`.
  - The line naming the event it runs to, its title written out by hand.
  - The number of events greyed on the Ledger, each with its tag.
- **Before the first event:** nothing in it, every event greyed, and neither "Model from this date" nor the CSV offered.
- **After event 18, worked by hand** from DERIVATION.md's last table:
  - each holder's share of outstanding and of fully diluted (Founder A 31.3% and 26.9%), and the totals
  - by class: common 30,000,000 authorized, 10,750,000 outstanding, 9,662,499.2 reserved, 9,587,500.8 available
  - the Seed's 1,239,584 available, and Series A's 1,500,000
- **Angel S's SAFE** listed as of Feb 1, 2022, with no row, and gone after the Seed.
- **Employee D's first grant** in on Oct 1, 2031, its expiry date, and out the day after.
- **Modeling following "Model from this date"** (as of Dec 31, 2031, past Employee D's first grant's expiry):
  - Rounds says where Modeling starts.
  - The saved file's `from` is `{"as_of": "2031-12-31"}`, with the events byte for byte.
  - The payouts' positions and pool are `ledgerAsOf`'s, the expired grant out.
  - Moving the Table's date doesn't move Modeling's.
  - Choosing event 15 on Rounds saves `{"after_event": "series_a"}`.
  - On a cap table entered directly, the button isn't offered.
- **The CSV as of Feb 1, 2022:** its exact text, worked by hand, its name and its type, `text/csv`.
- **Item 5:**
  - A blank strike on event 5 gives the card's words on the Table and in step 8, never the input check's.
  - Each link goes to the field, step 8's after closing the setup.
- **Item 6:**
  - Series C after Millrace's three rounds, both for a recorded round and for a priced one.
  - Series A after a Seed alone and after nothing, then Series B.
  - Ids unique when `series_a` is taken.
  - Millrace's Ledger offering "Series C Preferred".
- **Item 7:** labels without ids, and with them where two read the same.
- **Privacy:**
  - The Table's date, "Model from this date", the CSV and a save send nothing anywhere, put nothing in the address and keep nothing in browser storage.
  - The CSV is a blob made here.

**Also new or changed:**
- **The engine's `ledger.test.ts`** (1 new): authorized shares on Quillfern's dates, and none on Millrace.
- **`public-shapes.test.ts`:** `authorized`'s shape.
- **`file.test.ts`** (1 new): Millrace as of 2024-01-01 opens after the Series A, its payouts `ledgerAsOf`'s, saved as of the date with its events byte for byte. Plus the refusals for `as_of`.
- **`setup-acceptance.test.tsx`:** step 8 now checked through the Table's own table, its rows against `ledgerAsOf`.
- **Labels without ids** (item 7) in five tests that named SAFEs by their labels.
- **The tabs listed** in `round-conversions.test.tsx`.
- **`test/parts.ts`:** `openTab("Table")`, and a `table()` panel. `openTab("Ledger")` now clicks the Ledger tab too, since the Cap table part has two.

**Unchanged and passing:**
- **Every earlier file pays as before:** `file.test.ts` for versions 1 to 8, `saved-0.6.0.test.tsx`, the 11j1a fixtures to the cent, and Quillfern's ledger saved byte for byte.
- **The acceptance tests** still give the README's numbers.
- **The built-page privacy test** passes on the new code.

**CI's commands all pass locally:**
- `pnpm typecheck` and `pnpm build`
- `pnpm test`: the engine's 4,326 (4,325 before), the fund's 2,115 (13 skipped, as before), the page's 971 (954 before) and the fund page's 838
- `pnpm test:reference`: the reference's 139, every case regenerating unchanged, and the fund reference's 125

## How to check it by behavior

On spillpoint.io once merged, or `pnpm --filter @spillpoint/dashboard dev`:
1. **Cap table, then Table.** Millrace's cap table as of today, with each holder's share of outstanding and fully diluted, then "By class".
2. **Change "As of" to Jan 1, 2024.** The line says the table runs to the Series A. On the Ledger, the Series B is greyed, "Not in the Table as of Jan 1, 2024".
3. **Back on the Table, "Model from this date".** Rounds says Modeling starts as of Jan 1, 2024. "Add a round" offers Series B, the letter after the Series A. Payouts pays on that table.
4. **Change the Table's date again.** Modeling's doesn't move: Rounds still says Jan 1, 2024.
5. **"Download as CSV":** a file opens in any spreadsheet.
6. **On the Ledger, blank a strike price on an options grant.** The Table says "The record has a problem to fix first, on event …" in the card's words. Its link goes to the field.
7. **"A priced round, recorded from its closing papers" on Millrace's Ledger** is offered as Series C Preferred.

## Assumptions added

- **P15:** the Table, from `ledgerAsOf`.
  - its rows and columns
  - outstanding and fully diluted counted as converted, as R2 and R29 count them
  - SAFEs and notes in neither
  - by class, as `over_authorized` counts
  - the greyed events
  - "Model from this date" and Modeling's date, only on a record of events, kept in a file and not moved by the Table's date
  - the CSV
  - step 8 sharing the table
  - items 5 to 7

  New, for review.
- **P4 and C13:** say Modeling can start as of a date, and how a file keeps it.
- **P14:** marked agreed, its line on a new round's letter noted as changed by P15.

## Open questions

1. **A new round's letter, the record and Modeling** (item 6). I read "the letter after the last 'Series X' the record or Modeling names" as the names in the part the round is added to. So the Ledger doesn't look at trial rounds. The other reading counts both parts' names, so a round recorded on the Ledger beside a trial "Series C" would be offered Series D. I think the first is right, since a trial round is often the round that gets recorded. Say if you'd rather have the other.
2. **Who gets a row.** One row per holder holding shares, options or warrants. A holder with only a SAFE or a note, like Angel S before the Seed, has no row: their SAFE is listed below the table. A holder whose shares are all gone, like Employee F after event 17, is left out, as ledger-01's tables leave F out. The alternative is a row of blanks for each.
3. **Outstanding, as converted.** Your item said "as R2 counts it". R2 defines fully diluted, so I counted outstanding the same way, preferred as converted, so the two columns compare. The other way is outstanding as issued, share for share, which makes a Seed share count one, not 1.2.

## What's next

11l2, Holders: each holder's history, their grants, their SAFEs and notes and what each converted into, its CSV, and a holder's payout saying it's Modeling's. I'm stopping here.
