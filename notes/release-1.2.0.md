# spillpoint 1.2.0: an Open Cap Format export, read with its history

1.2.0 adds to 1.1.0 and removes or renames nothing in it. Since 1.1.0:
- **An Open Cap Format export reads with its history,** as a company's ledger, each transaction a dated event: `readOcfLedger`.
- **`writeOcf` writes what a history needs to be read back,** so a ledger written and read again is the same ledger, but for what its notes name.
- **`readOcf` refuses packages 1.1.0 read, and gives some a different option pool.** In those, 1.1.0 could lose shares, make them, or count them twice, without a word.

**A package 1.1.0 opened can be refused by 1.2.0.** Most often that's one with a transfer that doesn't say where everything it moved went. What to do: the export has to name where the shares went. "Changed" below has each kind, with what 1.1.0 gave.

The version in `packages/engine/package.json` is 1.2.0. It's published from there, after 1.0.0 and 1.1.0 (Publishing, below).

Open Cap Format (OCF) is developed by the Open Cap Table Coalition: https://open-cap-table-coalition.github.io/Open-Cap-Format-OCF/. spillpoint reads and writes files in that format.

OCX is developed by the Open Cap Table Coalition: https://github.com/Open-Cap-Table-Coalition/ocx. spillpoint reads files in that format.

## Publishing: 1.0.0, then 1.1.0, then 1.2.0

All three go on npm once 1.0's second gate is met: a few outside users. Until then npm has 0.7.0, and the page at spillpoint.io runs main, its footer saying 1.2.0.
1. **1.0.0 first, from 27a697f,** 10m's merge commit, with `notes/review-10m.md`'s commands. Tag `v1.0.0`.
2. **Then 1.1.0, from 0bd9e6f,** 11o2's merge commit, with `notes/review-11o.md`'s commands. Tag `v1.1.0`.
3. **Then 1.2.0, from 12e's merge commit,** with `notes/review-12e.md`'s commands. Tag `v1.2.0`, and make its GitHub release the latest.

**Why in that order:** `pnpm publish` makes what it publishes npm's `latest`. So whichever is published last is what `npm install spillpoint` gives.

## Changed answers

**In the locked cases, none.** Every exit, round, OCF, OCX and ledger case gives what 1.1.0 gives, to every digit and in the same words. The three packages in `history-06-transfers-refused` are refused now and read on 1.1.0, but they were written for this release, as what `readOcf` should refuse.

**How that was checked:** each case run on 1.1.0's own packed build and on this one, and everything each returned compared exactly.

| What | How many |
|---|---:|
| Exit cases, each with every breakpoint and its payment schedules | 51 |
| Payouts, at every exit value the cases list | 500 |
| Cases built from rounds, every table and detail | 41 |
| OCF packages, refusals included | 117 |
| OCX workbooks, refusals included | 73 |
| Ledgers, refusals included | 103 |
| Their cap tables as of a date | 1,021 |
| Their recorded rounds, worked out | 119 |

**Outside the locked cases,** a package can read differently in the ways "Changed" lists, and in no other way found:
- **12g's sweep:** 41,226 packages, each a case's package with one field left out, emptied or pointed at nothing. 394 that 1.1.0 read are refused now, all for a transfer. No cap table changed, and two gained a note.
- **A wider one:** 233,672 packages, with values of the wrong kind and other objects' ids too. 4,092 that 1.1.0 read are refused now, for a transfer or a security made twice. No cap table changed.
- **Packages `writeOcf` writes:** 7,376 written by 1.1.0 and 7,376 by 1.2.0, from random ledgers. Both versions read, or refuse, each one the same.

## Changed

### `readOcf` refuses what could lose or make shares

Each of these read on 1.1.0. The examples are Quillfern's package (`cases/ocf-12-ledger`), changed.

**A transfer whose results aren't what it moved** (O5). OCF requires a transfer to list the securities it went to, in `resulting_security_ids`. This holds for stock, options, RSUs, warrants, SAFEs and notes.

| The transfer's results | On 1.1.0 | On 1.2.0 |
|---|---|---|
| Don't add up: 300,000 Seed, whose result holds 250,000 | Read, and 50,000 shares gone | `quantities_dont_reconcile` |
| Options 1,000 short | Read, and the 1,000 back in the pool | `quantities_dont_reconcile` |
| The list left out | Read. The table was right only if the new certificate was in the package | `missing_field` |
| The list empty | The same | `quantities_dont_reconcile` |
| One named twice: 300,000 whose one result, named twice, holds 150,000 | Read, and half the shares gone | `quantities_dont_reconcile` |
| One the package doesn't have, or that's another kind of security | Read | `unknown_security` |
| The list holds something that isn't an id, such as a number | Read | `bad_value` |
| Stock in another class, or a warrant for another class | Read, and Seed became common | `quantities_dont_reconcile` |
| Options that leave their plan: 50,000 under no plan | Read, and the pool 50,000 too big | `quantities_dont_reconcile` |

**A security named twice in a reissuance or a consolidation** (O5). `quantities_dont_reconcile`.
- **Reissued,** naming one new certificate twice: 300,000 shares became 150,000.
- **Consolidated,** naming one old certificate twice: 20,000 shares became 30,000.

**A security two transactions make** (O5). `quantities_dont_reconcile`.
- **What it covers:** one named by two transactions, as either's result or balance, or by one as both its result and its balance.
- **On 1.1.0:** each transaction added up by itself, and the shares were there once. A transfer of half of 300,000 shares, naming one certificate as both what went and what stayed, lost 150,000.
- **Still read:** several exercises, releases or conversions onto one certificate. `writeOcf` writes some cases that way, and no shares are lost.

**A plan overdrawn once a split is counted** (O6). `pool_overdrawn`, which 1.1.0 has too. A plan of 100,000 with 60,000 issued, then a 2-for-1 split and no pool adjustment, is 120,000 out of 100,000. 1.1.0 read it with a pool of 40,000. The message says OCF doesn't record how a split changes a plan's total.

**What to do about any of them:**
- **The package:** the export has to name where the shares went: each transfer's resulting securities, each once, adding up to what moved. Export it again, or have whoever keeps the cap table correct the transaction. The message names it, what it moves and what its results hold.
- **Your code:** nothing, if it already catches `ImportRefusal`, as reading any package needs. The terms are all on 1.0's list.
- **TypeScript reports:** nothing.

**A few packages both versions refuse have another term now.** Where a transfer's result names no stock class, or one the package doesn't have, the transfer is refused first: `quantities_dont_reconcile`, on the transfer, where 1.1.0 gave `missing_field`, `bad_value` or `unknown_stock_class` on the result.

### `readOcf` gives a plan's pool right in three cases

Only `unissued_pool` differs, and what's worked out from it: a round built on the import, and a note still outstanding at a sale whose cap counts the pool. No other payout counts the unissued pool.

**1. Stock a plan issued draws on its pool once** (O6). 1.1.0 counted it again on every later certificate that named the plan. 1.2.0 counts it when the plan first issues it.

| Quillfern's pool, after | 1.1.0 | 1.2.0 |
|---|---:|---:|
| 10,000 shares issued under the plan | 1,940,000 | 1,940,000 |
| Then transferred, the new certificate naming the plan | 1,930,000 | 1,940,000 |
| Reissued as two, then consolidated into one | 1,920,000 | 1,940,000 |
| An exercise's 50,000 shares transferred the same way | 1,900,000 | 1,950,000 |

Counting twice could also overdraw a plan. A package 1.1.0 refused for that, `pool_overdrawn`, now reads: 1,000,000 issued under Quillfern's plan and then transferred leaves 950,000.

**2. Retracted stock goes back to the plan** (O6). It was never issued.

| Quillfern's pool, after | 1.1.0 | 1.2.0 |
|---|---:|---:|
| 10,000 issued under the plan, then retracted | 1,940,000 | 1,950,000 |
| An exercise's 50,000 shares retracted | 1,950,000 | 2,000,000 |

An RSU release's stock goes back the same way. The option or RSU stays exercised or released, since OCF has no transaction that takes that back.

**3. A split multiplies what already left the plan** (O6): the shares delivered, and those cancelled or expired that don't go back. 1.1.0 split the stock outstanding and left these as they were. For a plan of 100,000 with 10,000 out, then a 2-for-1 split:

| The plan's total | 1.1.0 | 1.2.0 |
|---|---:|---:|
| Adjusted to 200,000 on the split's date or after | 190,000 | 180,000 |
| Not adjusted on or after it | 90,000 | 80,000, with a note |

- **The note** is `plan_total_at_split`, new. OCF doesn't record how a split changes a plan's total. Where no pool adjustment is dated on or after the split, the total may still be in the shares before it, so the pool may be too small, or too big after a reverse split.
- **After a reverse split** the pool is bigger than 1.1.0's: a plan of 100,000 with 10,000 cancelled that don't go back, then a 1-for-3 split and the total adjusted to 33,333, has 29,999, where 1.1.0 gave 23,333. A part of a share is counted up to a whole one.

**What to change:** nothing in code. If you kept a pool that 1.1.0 read from a package like these, read the package again.

### `writeOcf` writes more

On the 534 packages the locked cases' ledgers give, nothing differs but the new file, the manifest's line for it and its checksums, and `cost_basis` on 378 stock issuances.

1. **A sixth file, `Financings.ocf.json`** (O16): a Financing for each round, named by its series and dated by the round, listing its purchases, conversions and later closings. It's last in `files`, so the others keep their places, and `readOcf` sets it aside. The manifest lists it, so its text and checksums differ from 1.1.0's.
   - **What to change:** write every file in `files`. Code that lists 1.1.0's five by name leaves out one the manifest names, and a reader that checks the manifest, `readOcf` among them, refuses the package.
2. **What each purchase paid** (O16): a recorded round's or later closing's purchase has its amount as its `cost_basis`, the total paid.
   - **What to change:** if an amount was worked out from the shares and the price, not read from the papers, name its purchase in the new `workedOutAmounts` and none is written.
   - **An amount past OCF's 10 decimal places** is rounded, with a `price_rounded` note.
3. **A repriced grant at its new price in every security of it** (O18). A grant partly exercised or cancelled before its repricing is written as more than one, its first issuance and each balance. 1.1.0 wrote the ones from before the repricing at the old price. Now each has the new one, with the old one in its comments.
4. **`seniority_as_of_date`,** a new note (O21): a series a later round ranks anew is written as it ranks on the export's date, since OCF has one seniority for each class. 1.1.0 wrote the same ranking and didn't say.
5. **A company formed outside the US** (O17). A state recorded as ISO 3166-2 writes it, "BR-SC" or "CA-ON", is written as its country and its code. 1.1.0 left it out with `state_not_written`, and asked for the country.
   - **What to change:** give `fill` only what `toFill` lists. For such a company the country is no longer asked, so an answer kept from 1.1.0 for `country_of_formation` is an `InputError`.

**TypeScript reports:** nothing for code written for 1.1.

### In words

- **A field that's empty is said to be empty.** `readOcf` wrote "tx-13's date should be text", or quoted an empty value, and now writes "tx-13's date is empty, where OCF writes text". The terms are the same.
- **`state_not_written`'s words** name the form for a place outside the US.

## Added

1. **`readOcfLedger(files)`** (12c, `docs/ASSUMPTIONS.md` O22 to O28, `docs/SPEC.md` "An import's history").
   - **What:** it reads the package `readOcf` reads, and gives a ledger that `buildLedger` and `ledgerAsOf` take. So the cap table works as of any date, not only the package's. Where OCF writes one thing as several transactions, an exercise and the stock it issues, or a round, they're one event.
   - **What it gives,** an `OcfLedgerImport`: `as_of`, the `ledger`, the blanks `to_fill`, a `report`, `export_answers` (what the package says that `writeOcf` would ask, to pass as its `fill`), and `sources`, each event's OCF ids.
   - **A ledger, a `HistoryRefusal` or an `ImportRefusal`, and nothing else** (O27). It refuses what `readOcf` refuses, in the same words. On a package `readOcf` reads, it gives the ledger, a `HistoryRefusal` where the ledger can't hold the history, or an `ImportRefusal` where the package leaves out something only the history needs, such as a repurchase's price.
   - **Checked every time:** the ledger's cap table as of the package's date has to be `readOcf`'s, but for what its notes name.
   - **What to do with a refusal:** catch both, and fall back to `readOcf`, which gives the cap table as of the package's date.
2. **`HistoryRefusal`,** with its `term`, the OCF `transaction` it's on, its `date`, and words naming the transaction and the rule. Its 22 terms, `HistoryTerm`, are under "Still refused".
3. **`writeOcf`'s `workedOutAmounts`** (O16): the purchases whose amounts were worked out, by event and lot. They're written with no `cost_basis`, so an export never says a sum was paid that the papers didn't. An event or lot that isn't a recorded purchase's is an `InputError`.
4. **23 codes for an import's notes.** 22 are the history's, such as `purchase_amounts_worked_out` and `plan_adoption_dated`. The other, `plan_total_at_split`, `readOcf` gives too.
5. **Two optional fields:** an `ImportNote`'s `transaction`, the split a plan's total may not follow, and an `ImportBlank`'s `plan`, for the history's question on whether cancelled shares go back to the plan.

**TypeScript reports:** nothing for code written for 1.1. A `switch` on a note's code needs a default, as the README's "Stable from 1.0" says.

## Stable from 1.0

**One new list, marked *(1.2.0)* in the README:** `HistoryTerm`, 22 terms.

**Two lists gain names:**
- the import's note codes, 34 to 57
- `OcfExportNoteCode`, 21 to 22 (`seniority_as_of_date`)

**No other list changes.** Nothing new is refused with `UnsupportedTermError`, and `ImportRefusal`'s terms are 1.0's, 50 for OCF and 34 for OCX.

## The API, against 1.1.0

Checked on the packed build against 1.1.0's, built from 0bd9e6f, 11o2's merge commit. Its tarball's shasum, `ebaca18e1c2ab33731dc6dde3deec8ce9a2d672b`, is the one 11o2 recorded.
- **The exports:** 23 at runtime become 25, with `HistoryRefusal` and `readOcfLedger`.
- **The types:** three more, `HistoryTerm`, `OcfLedgerImport` and `OcfLedgerSource`.
- **Three types gain an optional field:** `ImportNote`'s `transaction`, `ImportBlank`'s `plan` and `WriteOcfOptions`' `workedOutAmounts`.
- **The files:** 1.1.0's 83 are all there. The four new ones are `ocf-history` and `ocf-history-import`, each `.js` and `.d.ts`.
- **Nothing is removed or renamed.** TypeScript written for 1.1 typechecks as it did.

## On the page

- **An export opened with its history** (12d1, 12d2; ASSUMPTIONS P20). "Open a cap table export" offers an OCF export two ways: with its history, every transaction an event on the Ledger, or as a cap table as of its date, as before.
  - **Where the history can't be read,** the review says why above the cap table, "Its history can't be read as events: …", and the cap table opens. That holds for an `ImportRefusal` of the history's own too (12g).
  - **An amount the import worked out** is marked until it's retyped, or until "This is the amount in the papers" is clicked. "Export to OCF" writes no amount for a marked one.
  - **"Export to OCF" asks only what the package didn't say.** What it did say is kept in the file.
  - **A question on a series' conversion price** takes only its issue price, since the Ledger can't hold another. Any other answer says to open the cap table, which can (12g).
- **An export 1.1.0's page opened may be refused** (12c1, 12g), for "Changed"'s reasons, in the engine's words. The note on a plan's total at a split names the plan and the split's date.
- **The example is Millrace, recorded from its papers** (12d4; P11). Ten events, from its founders' stock to its Series B, its papers all marked as had, so its Ledger has nothing to check. Every share count is the same. Its prices are now as its papers give them, to six decimal places, so at a sale of up to $300M a payout moves by $5.90 at most, and a breakpoint by $15.49 at most.
- **The Ledger's lists start closed** (12d4; P8, P19): the papers not marked as had, and the differences within a price's rounding, each one line with its count. On an event's card its own differences are the same.
- **A round as recorded says what happened** (12d4; P9): "$2,500,000 raised at $0.463515 a share.", each investor and what they bought, each SAFE and note and what it converted into, and the pool.
- **What's reserved for common** (12f; P15): under the Table's "By class", closed until opened, each series, the options granted, the warrants and the unissued pool, as the common each could become.
- **"Start from" has two choices** (12f; P11): Millrace, and "Type in a cap table". "Start from your company's papers" is the way to build a company from nothing.
- **The Company card's state** says how a place outside the US is written, "CA-ON for Ontario, Canada" (12d3).
- **The footer** says spillpoint 1.2.0, from 12e's merge.
- **The page still sends nothing.**

## How it's tested

- **Every locked case,** on this build against 1.1.0's (Changed answers, above). No case file has changed since 1.1.0. `cases/` has only gained the history cases' 68 files.
- **The history, against cases worked by hand:**
  - **`history-01-quillfern` and `history-02-millrace`:** two whole packages read as ledgers, each event and note compared exactly, and their tables on every date.
  - **`history-03-read`:** 29 packages, one change each, for what those two don't use.
  - **`history-04-refused`:** 20 of the 22 `HistoryRefusal` terms, each in its words. The other two, `ledger_refused` and `last_table_differs`, have tests of their own.
  - **`history-05-every-ocf-case`:** what each of the 70 OCF cases and fixtures gives: 9 a history, 21 a `HistoryRefusal`, 40 `readOcf`'s refusal.
  - **`history-06-transfers-refused`:** three transfers that don't add up.
- **The reference,** Python and a different method, works out Millrace's history, `reference/history.py`.
- **The round trip:** every ledger case and round case written by `writeOcf` at each event's date, 534 packages, read back by `readOcfLedger` and compared with the original on every date (`packages/engine/test/history-round-trip.test.ts`). The same on 900 random ledgers' 7,376 packages, run locally on this build, each whole history built by the reference too (`scripts/history-fuzz.ts`).
- **The sweep** (12g): 41,226 changed packages, each ending in a ledger or a refusal and none in any other error (`scripts/history-sweep.ts`, run locally). CI tries each field of each kind of object once.
- **The packed build,** `pnpm packed-check`, its tarball's shasum `a8a6d2abeceeaa5a9e1194ed2550e4f687aa06e0`:
  - the engine packed as `pnpm publish` packs it, and installed into a clean folder
  - its 25 exports as the API test pins them, and nothing inside reachable
  - everything 1.1.0's check ran
  - Quillfern's package read to its 22 events, with `ledger-01`'s table on each of its 17 dates
  - a `HistoryRefusal`, an `ImportRefusal` of the history's own, and a transfer that doesn't add up refused
  - that history written and read back, its Financings and its purchases' amounts among it, and again with `workedOutAmounts`
  - `plan_total_at_split` naming its split, and a company formed in BR-SC written and read back
  - the new names and fields in TypeScript, typechecked under `nodenext` and run
  - the packed README's ten examples, each printing its Output block

## Still refused

**What 1.1.0 refuses is refused as it was:** the engine's list (its README's "What it refuses"), and the OCF and OCX deferrals. The one exception is a pool overdrawn only by counting shares twice ("Changed").

**A history the ledger can't hold** is a `HistoryRefusal`, and the package still opens with `readOcf` as a cap table (O27). Its terms:
- **Plans and grants:**
  - `several_plans`: a second stock plan
  - `grant_outside_plan`: a grant naming no plan, where there's one
  - `rsu`: restricted stock units
  - `option_transfer`: options transferred
  - `plan_total_down`: a plan's total cut
  - `plan_returns_mixed`: some cancelled shares returned to the plan and some not
- **Stock:**
  - `several_common_classes`: a second common class
  - `stock_conversion`: stock converted outside a sale or a round
  - `consolidation`: several lots joined into one
  - `split`: a split with shares reserved under the plan, or a SAFE or note outstanding
- **Rounds:**
  - `round_unclear`: a round the history can't place
  - `no_round_price`: a series whose price nothing gives
  - `conversion_price_not_issue_price`: a series first issued at another conversion price than its price
  - `conversion_price_outside_round`: a conversion price changed with no round that day
- **SAFEs, notes and warrants:**
  - `conversion_outside_round`: a SAFE or note converted with no round that day
  - `conversion_in_part`: one converted in part, or into several securities or none
  - `convertible_in_part`: one transferred or cancelled in part
  - `outstanding_terms`: terms `readOcf` refuses, on a date it was outstanding
- **Any transaction:**
  - `results_dont_add_up`: an exercise that doesn't give its quantity of common, a net exercise among them
  - `named_before_retraction`: a security something was done to, then retracted
  - `ledger_refused`: an event `buildLedger` refuses, in its words
  - `last_table_differs`: the safety net, where the history's last table isn't `readOcf`'s

## Known, and left for later

- **Transaction ids grow each time a history is exported and read back.** `writeOcf` names an event's transactions after it, "tx:tx-10:1", and `readOcfLedger` names an event by its transaction, so each round adds to the name. Nothing else changes. Naming a transaction by its event alone changes ids in locked cases, so it waits for a cases step.
- **A net exercise** isn't in the ledger, which turns exactly the options exercised into stock. A history with one is refused, `results_dont_add_up`, and the package opens as a cap table.

Both are on the Later list in `docs/ASSUMPTIONS.md`.
