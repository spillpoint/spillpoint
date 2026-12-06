# spillpoint 1.1.0: a cap table kept from its papers

1.1.0 adds to 1.0 and changes nothing in it, as the engine README's "Versions" says a minor release may. It's the engine's part of the first stage of 2.0 (`notes/plan-2.0.md`): first a SAFE's conversion at a chosen price, then a cap table a founder keeps. Since 1.0:
- **Six additions,** each a new name or field: a priced round at a stated price, a company's ledger, the cap table as of a date, a recorded round checked and worked out, the ledger written as an Open Cap Format package, and `readOcf` reading OCF 1.2.0's exit multiple.
- **Two changes in words** (11n2), no answer changed.

The version in `packages/engine/package.json` is 1.1.0; it is published from there, after 1.0.0 (Publishing, below).

Open Cap Format (OCF) is developed by the Open Cap Table Coalition: https://open-cap-table-coalition.github.io/Open-Cap-Format-OCF/. spillpoint reads and writes files in that format.

OCX is developed by the Open Cap Table Coalition: https://github.com/Open-Cap-Table-Coalition/ocx. spillpoint reads files in that format.

## Publishing: 1.0.0 first, then 1.1.0

Both go on npm once 1.0's second gate is met: a few outside users. Until then npm has 0.7.0, and the page at spillpoint.io runs main, its footer saying 1.1.0.
1. **1.0.0 first, from 27a697f,** 10m's merge commit, with `notes/review-10m.md`'s commands. A build of it packs to `c028ccef3df7f4e787394e944c7fa7c4128c2f99` today, as it did in 10m (checked in 11o). Tag `v1.0.0`.
2. **Then 1.1.0, from 11o2's merge commit,** with `notes/review-11o.md`'s commands. 11o2 came after 11o, to write the company's state of incorporation as OCF 1.2.0 takes it, so 1.1.0 is published from its merge commit, not 11o's. Tag `v1.1.0`, and make its GitHub release the latest.

**Why in that order:** `pnpm publish` makes what it publishes npm's `latest`. So 1.0.0 published after 1.1.0 would become what `npm install spillpoint` gives.

## Changed answers

**None.** Every exit and round case, OCF case and OCX case gives the same payouts, breakpoints, reasons and tables as 1.0, to every digit. A round given its pre-money builds as in 1.0. The two changes in words change a message's or a warning's text, never a number or a code.

## Added

1. **A priced round at a stated price** (11b, `docs/ASSUMPTIONS.md` R32).
   - **What:** a `priced_round` event may give `price_per_share` in place of `pre_money`, as a stock purchase agreement states the price. The round is worked out at that price by the rules that work out a round today (R3 to R28), with nothing to solve. Giving both is an `InputError`.
   - **Its details give `preMoney`.** At a stated price, it's the pre-money valuation the price implies: the price × the post-money fully diluted shares the round is priced on, less the new money. A round given its pre-money gives its own.
   - **At the price a round solves to, it builds the same table.** Every locked round case's priced rounds, at the exact price each solves to, build the case's tables. Every count is the same as a round given its pre-money, and every price and amount is within one part in 10^30.
   - **An example, Millrace's Series B at $1.082112,** six places, as a purchase agreement would write it. The solved price is $1.0821118…, so $1.082112 is a little above it:
     - Cobalt's $10,000,000 buys 9,241,187 shares, two fewer than the case's 9,241,189.
     - The price implies a $36,000,005.27 pre-money, where the case's is $36,000,000.
   - **Refused as a round is today:** at a stated price, a round refuses everything a round given its pre-money refuses. That includes a conversion counted in a series' A at its discount, in a round that adjusts the series (R25), although at a stated price its shares are fixed: no case settles that round at either.
   - **TypeScript reports:** nothing for code written for 1.0. `RoundDetails` has one more field, `preMoney`.
   - **JavaScript sees:**
     - a priced round's details with `preMoney`
     - `buildCapTables` reading `price_per_share`, which 1.0 refused as an unknown field
   - **What to change:** nothing.
   - **Changed answers:** none. A round given its pre-money builds as in 1.0, to every digit: the 191 tables the 41 cases with events build, and every detail but the new field.
2. **A company's ledger** (11h, `docs/ASSUMPTIONS.md` L1 to L25, `docs/SPEC.md` "The ledger").
   - **What:** `buildLedger(ledger)` reads a company's record, its holders, its plan and its dated events. Those are today's events and the ledger's own: `plan_increase`, `exercise`, `cancel`, `reprice`, `repurchase`, `transfer`, `split`, `end_convertible`, `amend_safe`, `recorded_round` and `later_closing`. After each event it gives:
     - the cap table, the same kind an exit runs on
     - what the event worked out
     - its movements, lot by lot
     - the pool's change
     - its warnings
     - its `issueOrder` (11j1a, L24)
   - **Lots and the plan's pool:** every stock issuance, grant and warrant is a lot with an id, and the pool is the plan's reserve less what's drawn on it. A grant beyond it is recorded with a warning, the pool at 0.
   - **Warnings, not refusals:** what still leaves a cap table is recorded, with a warning that has a stable code, `LedgerWarningCode`. Each says what was entered, what usually holds, and what to record if it happened.
   - **`LedgerRefusal`:** what leaves no cap table is refused, naming the event, by its id, and the field there. That covers dates out of order, an event before the company's incorporation, more exercised, cancelled, transferred or repurchased than there is, and a lot, SAFE, note or holder that doesn't exist. `cases/ledger-02-refused` has a fixture for each.
   - **Every company built from rounds is a ledger:** `buildLedger` gives `buildCapTables`' tables, except that each lists only the holders holding something. `buildCapTables` is unchanged, and still refuses a grant beyond the pool.
   - **The issue order:** each table's `issueOrder` lists its series, SAFEs and notes, earliest issued first, as `readOcf` gives it, for a `start` event's `issue_order`. `buildCapTables` started from any ledger table with it rebuilds the tables after it exactly.
   - **TypeScript reports:** nothing for code written for 1.0.
   - **Changed answers:** none.
3. **The cap table as of a date** (11h, 11l1; L2, L16, L18).
   - **What:** `ledgerAsOf(ledger, date)` gives:
     - its `event`, the last one dated on or before the date, or null before the first
     - its `capTable`, without grants past their expiry
     - the warnings that depend on the date, `grant_past_expiry` and `note_past_maturity`
     - its `issueOrder`
     - `authorized`: each class of stock's authorized shares recorded by then
   - **TypeScript reports:** nothing for code written for 1.0.
   - **Changed answers:** none.
4. **A recorded round, checked and worked out** (11i, 11j2c1, 11l2; L12 to L14, L25).
   - **A round recorded as issued** (`recorded_round`) is built from what its closing papers give: the price per share the purchase agreement states, and each investor's, SAFE's and note's shares. A later closing (`later_closing`) adds more of its series at its price.
   - **Its check:** spillpoint works the same round out at its stated price, on its whole size, every closing in it. Each difference is a `recorded_differs` warning with both numbers, and `withinRounding` says when the stated price's own rounding explains it. Where the round can't be worked out at its price, `check_not_worked_out` says why.
   - **`workOutRecordedRound(ledger, event)`** gives that working from everything the round records but its counts, so it works before they're entered:
     - each purchase's shares
     - each conversion's price and shares, and its `method`, whether its cap or its discount set the price
     - the pool against its target, and the plan's total that gives it
     - each earlier series' conversion price
     - the pre-money the price implies
   - **TypeScript reports:** nothing for code written for 1.0.
   - **Changed answers:** none.
5. **A ledger written as an Open Cap Format package** (11m, 11n; O16 to O21).
   - **What:** `writeOcf(ledger, date, { fill }?)` writes the ledger as of a date as an OCF 1.2.0 package: the manifest, holders, classes with their authorized shares, the plan, every lot as an issuance, and every event up to the date as its transactions. Each file comes with its JSON and its `text`, the manifest's MD5s of those texts, ready to zip. `readOcf` reads it back to the ledger's table as of the date, with its issue order.
   - **Never guessed:** what OCF asks for and the ledger doesn't record is left out and listed in `toFill`, by file, object and field, and written in with `fill`. Examples are votes per share, a price paid that wasn't entered, and a holder's kind.
   - **Its notes:** what OCF has no field for is listed in `notes` with a stable code, `OcfExportNoteCode`, and so is each choice the export makes. Each note has its `text` (11n).
   - **As OCF 1.2.0 has it:** a SAFE's and a note's exit multiple is written as a Ratio. A grant repriced by the date is written at its new price, its earlier one in its comments.
   - **The company's state of incorporation** (11o2) is written only as a US state's or DC's code, read from its name or its code. "State of Delaware" and "Commonwealth of Massachusetts", as a certificate of incorporation words them, are `DE` and `MA`. OCF 1.2.0 takes a state only as its code, so any other state isn't written, with a note, `state_not_written`, naming it as the record has it.
   - **TypeScript reports:** nothing for code written for 1.0.
   - **Changed answers:** none. Every ledger case and fixture, and every round case read as a ledger, comes back through `readOcf` as its table, at each event's date (`packages/engine/test/ocf-write.test.ts`).
6. **`readOcf` reads an exit multiple written as a Ratio** (11m's review; O8, O9).
   - **What:** OCF 1.2.0 types a SAFE's and a note's exit multiple as a Ratio, `{numerator, denominator}`. `readOcf` reads one as its numerator ÷ its denominator, and a plain number as before.
   - **New refusals,** both `ImportRefusal` `bad_value`, which 1.0's list has: a Ratio dividing by zero, and, for a note, a Ratio that doesn't come out to a decimal, such as 4/3, since a repayment multiple is one.
   - **TypeScript reports:** nothing. No type changed.
   - **JavaScript sees:** an import where 1.0 refused a package with a Ratio: `bad_value`, "isn't a number written as OCF writes one".
   - **What to change:** nothing.
   - **Changed answers:** none. The locked OCF cases write the multiple as a number, and read as they did.

## Changed in words

Two changes to what the engine says, from a second test pass of spillpoint.io (11n2). Neither changes a number.

1. **A conversion price recorded within the rounding of the one before is no change** (L14).
   - **What:** a recorded round's check gives `conversion_price_without_anti_dilution` when an earlier series with no anti-dilution has its conversion price recorded as changing. A price written to the papers' places that's within L14's band of the one before is the same price, so it now gives none. The band is half a unit in the price's last written place, or half a cent when it's written to fewer than two. "$0.384930" recorded for $0.3849300316… is the same price.
   - **In the reference too,** `reference/spillpoint_ref/ledger.py`, so the two agree.
   - **Against 1.0:** the warning is new in 1.1.0. From 11i to 11n2, main gave it for such a price.
   - **Changed answers:** none. No locked case records such a price.
2. **A possessive of a name ending in s** takes the apostrophe alone: "Other employees' grant of 1,100,000 options". A name ending in s after a lowercase letter takes it; every other name takes "'s": "Angel S's", "Fund III's".
   - **Where:** wherever the engine names something by its possessive. That covers a ledger's warnings and refusals, the export's notes, breakpoint reasons, and `InputError` and `ImportRefusal` messages.
   - **In the reference too** (11o), so the two agree: `reference/tests/test_possessive.py`.
   - **JavaScript sees:** "Seed Angels' SAFE switches …" where 1.0 wrote "Seed Angels's SAFE switches …". A reason's or a warning's `code` is unchanged. Code should match on those, not on the words.
   - **Changed answers:** none. No locked case's expected text has a possessive of a name ending in s.

## Stable from 1.0

**Two new lists, each marked *(1.1.0)* in the README:**
- `LedgerWarningCode`, the 15 codes a ledger's warnings carry (11h, 11i)
- `OcfExportNoteCode`, the 21 codes an OCF export's notes carry (11m; `state_not_written`, 11o2)

No other list changes: nothing new is refused with `UnsupportedTermError` or `ImportRefusal`.

**The other new names:**
- **Functions:** `buildLedger`, `ledgerAsOf`, `workOutRecordedRound` and `writeOcf`
- **An error:** `LedgerRefusal`
- **Types:** `LedgerTable`, `LedgerDetails`, `LedgerMovement`, `LotMovement`, `SafeMovement`, `NoteMovement`, `LedgerWarning`, `LedgerAsOf`, `WorkedOutRound`, `OcfExport`, `OcfWrittenFile`, `OcfBlank`, `OcfFill`, `OcfExportNote` and `WriteOcfOptions`
- **An input field:** `price_per_share`
- **A field of a round's details:** `preMoney`

## The API, against 1.0

Checked on the packed build (11o) against 1.0's, built from 27a697f, 10m's merge commit. Its tarball's shasum, `c028ccef3df7f4e787394e944c7fa7c4128c2f99`, is the one 10m recorded.
- **The exports:** 18 at runtime become 23: `LedgerRefusal`, `buildLedger`, `ledgerAsOf`, `workOutRecordedRound` and `writeOcf`. `dist/index.js` and `dist/index.d.ts` differ from 1.0's only by the lines exporting the new names, and `dist/model.d.ts` is 1.0's byte for byte.
- **One type gains a field:** `RoundDetails`' `preMoney` (Added, 1).
- **Two lists are added** (above). The other five keep their names: 11 terms, 50 OCF terms, 34 OCX terms, 34 report-note codes and 13 reason codes.
- **Nothing is removed:**
  - **1.0's 73 files are all there.** The 10 new ones are `ledger`, `ledger-check`, `md5`, `ocf-write` and `words`, each `.js` and `.d.ts`.
  - **Every 1.0 export and type keeps its name:** `dist/index.d.ts` only gains lines.
- **Everything else that differs in `dist/*.d.ts` is internal.** It's in modules the package's one entry point doesn't re-export, and `exports` lists only that one, so no code can import it:
  - `rounds.js` exports what the ledger builds on
  - `words.js` has the possessive
  - comments

## On the page

- **One way to model the next round, on the Rounds tab** (11c, 11c2; ASSUMPTIONS R33 and P3). "Add a round" takes the round by its price per share or its pre-money valuation, and each round's summary explains every SAFE and note it converts. Its line, its shares at which price into which series, shows; under it, in a section closed until opened: its cap price and discount price and which applies, a note's interest to the round's date, its shares and its share after the round, its series and that series' preference, and, where it's exact, the price where its cap takes over. On a cap table entered directly or imported, the Rounds tab says a round added there shows what its SAFEs and notes convert into and that removing it takes it back, and the Payouts tab points there. 11c's SAFEs tab, never released, was folded into it in 11c2.
- **The record and Modeling, apart** (11j1a, 11j1b; ASSUMPTIONS P4, P5, C13). The record is what happened: a company's events, or a cap table entered directly or imported. A round is tried in Modeling, as a trial round on the record's cap table where Modeling starts, never written into the record. The page has two parts:
  - **"Cap table":** its Ledger holds the record's events, with the cap table after the last beside them, or the cap table entered directly or imported.
  - **"Modeling":** its Rounds tab says where Modeling starts, with a way to start after the record's last event, and holds the trial rounds. Its Payouts tab holds the payouts and the sale's terms.

  Saved files are version 8, the record and the modeling apart, opening where they were saved. Every earlier file opens on Modeling, Payouts, with the payouts it gave.
- **The Ledger reads a ledger** (11j2a; ASSUMPTIONS P6). The record is built by the engine's ledger: a ledger's company record, plan, holders' kinds and its own events open from a file, each event saying what it moved. "Worth checking" lists every warning in the engine's words, and an event the ledger refuses says so on its card. Trial events can start with a SAFE or a grant as well as a round.
- **What happens between rounds, entered on the Ledger** (11j2b1; ASSUMPTIONS P7): the plan's reserve increased, exercises, cancellations, repricings, repurchases, transfers, a split, a SAFE or note repaid or cancelled, and a SAFE amended, each from its papers. Each picks the lot, SAFE or note it acts on from those open before it, and keeps its numbers as typed.
- **A round as recorded, on the Ledger** (11j2c1; ASSUMPTIONS P9, L25). A round that has closed is entered from its closing papers: its price, each purchase's and each SAFE's or note's shares, its series, and any later closing. Beside each count is what spillpoint works out at the round's price, never filled in. The engine's new `workOutRecordedRound` gives that working, before any count is entered.
- **"Start from your company's papers"** (11k1, 11k2; ASSUMPTIONS P11, P14). Beside "Open a cap table export", a guided setup that goes through a company's papers in the order they're signed, eight steps, each naming its papers and each skippable: the company and its certificate of incorporation, the founders' stock, the equity plan, grants and what became of them, SAFEs and notes, priced rounds as recorded, everything since, each event placed by its date, and a review: the cap table as of a date, and what's worth checking. A company with no stock yet saves and opens again, with nothing to pay out until stock is issued.
- **A worked-out round, recorded in place** (11k1b; ASSUMPTIONS P12). An earlier file's priced round, worked out from its terms, is recorded from its papers where it stands, its id, date and place kept so the events after it still name it: its series, terms and investors filled in, every number blank with the worked-out one beside it, and put back while they're blank.
- **An option pool, recorded as the plan's adoption** (11k1c; ASSUMPTIONS P13). An earlier file's option pool, worked out from a percentage, is recorded from its papers as the plan's adoption, in place, its shares reserved typed from the plan's papers with the worked-out number beside them; the plan's name and question come first. A round recorded after it then gives its pool's top-up as the plan's new total, worked out beside it.
- **"Record it from its papers"** (11j2c2; ASSUMPTIONS P10). Once a trial event in Modeling has happened, a round or a SAFE, note, grant or other, it goes on the Ledger from its papers: what isn't a number filled in from the trial, every number blank with the trial's beside it. It then leaves Modeling, so it's never counted twice, and Rounds says where it went.
- **The company, the plan, holders' kind and the papers, on the Ledger** (11j2b2; ASSUMPTIONS P8). A Company card, from the certificate of incorporation, and an Equity plan card, from the plan document, each optional, with each holder's kind beside their name: the checks that read the company say nothing until it's entered. Each event lists the papers it's usually recorded from, with "I have it" and a note, and those not marked as had are in "Worth checking". The file keeps only the marks and notes, never the papers.
- **The cap table as of a date, the Table** (11l1; ASSUMPTIONS P15). In the Cap table part, the record as of any date, worked out by `ledgerAsOf`, each class of stock with its authorized shares recorded by then, and the events after the date greyed on the Ledger. "Model from this date" starts Modeling there (version 8's `modeling.from: {"as_of"}`). "Download as CSV" saves the table as a file made on this computer.
- **Holders** (11l2; ASSUMPTIONS P16). Each holder's history from the ledger's movements: every event that moved what they hold, their grants, and their SAFEs and notes with what each converted into and whether its cap or its discount set its price. Its CSV too. A holder's payout says it's Modeling's.
- **Fixes from a test pass of spillpoint.io** (11l3; ASSUMPTIONS P17): 23 items, among them selects that start on "Choose one", blanks shown once a field is left and listed as what's left to finish, a ledger refusal from an edit shown as that edit's problem, and the headline on a phone's first screen.
- **"Export to OCF"** (11n, 11o2; ASSUMPTIONS P18, O16 to O21, C13). On the Table, the record as of its date, written by `writeOcf` and downloaded as a .zip made on this computer. What OCF asks for that the record doesn't hold is asked in plain words, grouped. An answer with a home in the record is written there: a stock issue's price paid, a cancellation's reason, a class's authorized shares. The rest is kept in the saved file as `ocf_answers`. The export's notes are the engine's, in its words. The Company card's state says the export reads a US state by its name or its code (11o2).
- **Fixes from a second test pass,** recording Millrace's rounds from their papers (11n2; ASSUMPTIONS P19, L14):
  - a difference within the rounding of a stated price listed apart in "Worth checking", in no count, and read as information on its event's card
  - "From the term sheet, for the check" open on a round recorded from its papers
  - the plan's blanks listed as what's left to finish
  - ids and dates in the engine's words written as the page writes them
  - "Other employees'"
  - "Worth checking"'s links opening the event's form at the field its note is about
  - a cancellation's reason starting on "Not recorded"
- **The title line** (11o): "Your cap table, kept from your papers, and who gets what when the company is sold", in the masthead and the page's description, and shortened in the tab's title, "spillpoint: your cap table and who gets what when the company is sold". On a phone it's set a size smaller, so the headline stays on the first screen. A saved file that can't be opened says the engine's dates as the page writes them.
- **The footer** says spillpoint 1.1.0, from 11o's merge.
- **The page still sends nothing.** The CSVs and the OCF export are files made on this computer, and nothing from the record goes in a URL.

## How it's tested

- **Every locked case:**
  - the 86 exit and round cases, the 13 OCF and the 12 OCX, each giving what it gave on 1.0
  - the five ledger cases, `ledger-01` to `ledger-05`, every table, movement, warning and refusal compared exactly (11h, 11i)

  No case file has changed since 1.0: `cases/` has only gained the ledger cases' 72 files.
- **The reference** matches all 86 exit and round cases, and works out `ledger-04` and `ledger-05` (11f, 11g). It writes possessives and reads a conversion price's band as the engine does (11n2, 11o).
- **Every round case, at the price it solves to,** builds the same tables at a stated price (11b).
- **The export's round trip** (11m): every ledger case and fixture, and every round case read as a ledger, written and read back as its table at each event's date. Every package from the round trip was checked against OCF 1.2.0's schemas, locally, in `local/` (`scripts/ocf-schema-check.py`).
- **The fuzz:** the ledger against the reference's `build_ledger`, locally (`scripts/ledger-fuzz.py`, `scripts/ledger-fuzz.ts`).
- **The packed build** (11o, again in 11o2), `pnpm packed-check` (`scripts/packed-check.mjs`), its tarball's shasum `ebaca18e1c2ab33731dc6dde3deec8ce9a2d672b`:
  - the engine packed as `pnpm publish` packs it and installed into a clean folder, with decimal.js from pnpm's store when the store has it and from the npm registry otherwise
  - its 23 exports as the API test pins them, and nothing inside reachable
  - each new export run once from the tarball, as ESM and in TypeScript typechecked under `nodenext`:
    - Quillfern's 18 tables and its 17 dates
    - its two recorded rounds worked out to the counts recorded
    - a refusal
    - its OCF package read back to its last table
    - a note's Ratio read back as 1.5
    - a round at a stated price's pre-money
  - the packed README's nine examples, each printing its Output block

## Still refused

Unchanged from 1.0: the engine's list (its README's "What it refuses"), and the OCF and OCX deferrals. A ledger adds `LedgerRefusal`, for an event that leaves no cap table (L1), and keeps today's refusals for the events it shares with `buildCapTables`, but for a grant beyond the pool, which it records with a warning.
