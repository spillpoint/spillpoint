# spillpoint 1.1.0

Started in 11b. The release step, 11o, finishes it.

1.1.0 adds to 1.0 and changes nothing in it, as the engine README's "Versions" says a minor release may. It's the engine's part of the first stage of 2.0 (`notes/plan-2.0.md`): first a SAFE's conversion at a chosen price, then a cap table a founder keeps.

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

2. **A company's ledger** (11h, `docs/ASSUMPTIONS.md` L1 to L24, `docs/SPEC.md` "The ledger").
   - **What:** `buildLedger(ledger)` reads a company's record, holders, plan and dated events, today's and the ledger's own (`plan_increase`, `exercise`, `cancel`, `reprice`, `repurchase`, `transfer`, `split`, `end_convertible`, `amend_safe`, `recorded_round`, `later_closing`). After each event it gives the cap table, what the event worked out, its movements, lot by lot, the pool's change, and its warnings. `ledgerAsOf(ledger, date)` gives the cap table as of a date, grants past their expiry out, with the warnings that depend on the date.
   - **Lots and the plan's pool:** every stock issuance, grant and warrant is a lot with an id, and the pool is the plan's reserve less what's drawn on it. A grant beyond it is recorded with a warning, the pool at 0.
   - **Warnings, not refusals:** what still leaves a cap table is recorded, with a warning that has a stable code. What leaves none is a `LedgerRefusal`, naming the event and field.
   - **A recorded round** is built from what's entered, and checked against its terms (11i): the same round worked out at its stated price, on its whole size, each difference a `recorded_differs` with both numbers and whether the price's own rounding explains it. Where the round can't be worked out at its price, `check_not_worked_out` says why.
   - **Every company built from rounds is a ledger:** `buildLedger` gives `buildCapTables`' tables, except that each lists only the holders holding something. `buildCapTables` is unchanged, and still refuses a grant beyond the pool.
   - **The issue order** (11j1a, L24): each table, and `ledgerAsOf`'s result, gives its `issueOrder`, the table's series, SAFEs and notes earliest issued first, as `readOcf` gives it, for a `start` event's `issue_order`. `buildCapTables` started from any ledger table with it rebuilds the tables after it exactly.
   - **TypeScript reports:** nothing for code written for 1.0.
   - **Changed answers:** none.

## Stable from 1.0

**One new list, `LedgerWarningCode`** (11h, 11i): the codes a ledger's warnings carry. The README's "Stable from 1.0" lists each with what it means. No other list changes: nothing new is refused with `UnsupportedTermError` or `ImportRefusal`. The other new names are `buildLedger`, `ledgerAsOf` and `LedgerRefusal`, the input field `price_per_share` and the field `preMoney`, each marked *(1.1.0)* in the README.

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
