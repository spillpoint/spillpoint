# Review: 11m (`writeOcf`, the ledger as an OCF package)

Branch `11m-write-ocf`, from main at `81ff278` (#172 merged).
- **One PR, not split.** It's the engine's alone, one new module and its tests, about 11h's size. The page's button is 11n.
- **Nothing in 1.0's API changes,** and no table, warning or locked case. Nothing under `cases/` or `reference/` changes. The cases lock is on.
- **No change to `.github/workflows/` or `.claude/`.**
- **Marked agreed (your 11l3 review):** P17, the fixes from the test pass, and P6 as 11l3 narrowed it.

## What changed

**`writeOcf(ledger, date, { fill }?)`** (`packages/engine/src/ocf-write.ts`; O16). It writes the ledger as of a date as an OCF 1.2 package: every event up to and including the last one dated on or before the date, undated ones among them, as `ledgerAsOf` takes them.
- **Five files:**
  - the manifest, with the issuer: legal name, formation date, and the state as a US state's code
  - stakeholders, a person `INDIVIDUAL` and an organization `INSTITUTION`
  - stock classes, each with its authorized shares
  - the plan
  - the transactions
- **Every lot an issuance,** its security id and custom id the lot's own id, which the papers' certificate or grant number can be (L3).
- **Every event's transactions:**
  - exercises, and releases for an imported table's RSUs
  - cancellations, with their reasons, and repricings
  - repurchases, at their price paid
  - transfers with their balance securities
  - splits
  - the plan's adoption and each new total
  - SAFEs and notes with their conversion terms, their conversions into their lots, and their ends
  - each round's issuances at its price, and each earlier series' new conversion price as a conversion ratio adjustment
- **What it gives:**
  - each file's JSON and its text
  - the manifest lists each file with the MD5 of its text, as OCF requires, from a small MD5 in the engine (`md5.ts`), checked against Node's
  - `notes`, by code
  - `toFill`
- **The API additions:**
  - `writeOcf`, and the types `OcfExport`, `OcfWrittenFile`, `OcfBlank`, `OcfFill`, `OcfExportNote`, `WriteOcfOptions` and `OcfExportNoteCode`
  - in the engine README, a short section, the API table's row, and the export's 19 note codes under "Stable from 1.0", which the stable-names test checks against the code
  - 11o, the release, finishes the READMEs
- **Inside the engine only:** `ledger.ts` exports its builder, its reader, a split's ratio and a lot's type to the writer, and the builder gives its pool's state. None of it is in `index.ts`, and the API test pins that.

**What OCF asks for and the record doesn't give is left out and listed, never guessed** (O17; your answer 4 from the M6 plan, for the export).
- **Each blank,** in `toFill` as `{file, id, field}`, is left out of its object.
- **`fill`** writes in the values given, with the checksums to match, and refuses one for a field it doesn't list.
- **Quillfern has 17 blanks:**
  - `generated_at`, since the engine has no clock
  - votes per share for each class, never recorded
  - each conversion's rounding: the Seed's, Series A's, and the Series A round's adjustment to the Seed
  - the founders' and Employee C's share price, with no price paid entered, and the balances and transfer that carry it
  - the repurchase's price
  - two cancellations' reasons
  - the SAFE's seniority among convertibles
- **Written without asking, as structure:**
  - each class's id prefix, its id in capitals
  - empty lists of exemptions, legends and termination windows
  - each SAFE's and note's trigger, an equity financing

**What OCF has no field for, the export lists** (O21), as the import does:
- anti-dilution, with the conversion price it produced written
- dividends
- conversion groups
- a series participating without a cap
- a note's maturity
- a SAFE's amendment, the SAFE written with its terms as amended
- a SAFE's Cash-Out rank
- a note's common-only base
- a recorded round's term-sheet numbers

The other notes say how it wrote what it did (O18 to O20):
- a price rounded to 10 places
- an undated event's date
- quantities on a split's date written in the split's shares, since OCF applies a date's splits first
- a SAFE moved between holders, written as a security for each
- a warrant's unexercised rest, written as a warrant of its own
- a pool with no plan, written as a plan
- plan stock repurchased back to the pool
- a plan overdrawn as of the date
- a starting table's order or class names that can't come back

## How to check it by behavior

`pnpm --filter spillpoint test -- ocf-write` runs `packages/engine/test/ocf-write.test.ts`, 117 tests.

1. **The round trip, on every ledger case and fixture the engine builds, at each event's date:**
   - ledger-01, Quillfern
   - ledger-04, Millrace recorded
   - ledger-05's three bases
   - the 16 fixtures of ledger-03 and the 12 of ledger-05

   That's 33 ledgers. At each date, the export, its blanks filled with stand-ins, reads back to `ledgerAsOf`'s table and issue order. Three things are set aside, each said in O16:
   - O11's terms
   - prices beyond 10 places, compared at 10
   - the order of series within one tier, since they're pari passu
   - **ledger-03's `over-pool`:** where grants run past the plan, the export notes `plan_overdrawn` and the import refuses it (`pool_overdrawn`, O6). The test expects that refusal on exactly those dates.
2. **Quillfern as of Dec 31, 2025, gives edge case 25's locked table.** No blanks are left in the import, and the issue order is OCF case 12's import's.
3. **Millrace:**
   - **Recorded (ledger-04):** its prices are stated to six places, so they come back exactly, with nothing rounded.
   - **Millrace's own rounds, read as a ledger:** their prices don't terminate. The export reads back to OCF case 11's import: the same table, prices to 10 places rounded half up as case 11 writes them, with the same blank (Series B's participation) and the same issue order.
4. **Beyond what you asked: every round case read as a ledger (41) round-trips at each event's date too.** That covers pay-to-play, notes and SAFEs converting, warrants for preferred, dividends and the two imported starting tables.
   - **Two allowances,** said in O16 and O21:
     - **A SAFE and a note issued on one date:** the import lists SAFEs first (O14). So the issue order is compared as R25 reads it, which series came before each SAFE and note. Edge case 21 has one.
     - **Edge case 27's starting table** puts SAFEs before Series A on one date. OCF can't say that, so the export notes it (`start_issue_order`) and the series' order is compared.
   - **Its RSUs** come back as RSUs.
5. **Every kind of event,** in a ledger no case has (`kinds` in the test), round-trips at each of its 14 dates:
   - a transfer before a split on the split's date, with a balance
   - an undated event, and a pool with no plan
   - a warrant partly exercised, then transferred, then partly cancelled
   - an MFN SAFE moved to another holder and back, then amended
   - a note with a maturity, repaid
   - a partial exercise of a grant at its price paid

   Its own tests check the split's quantities, the SAFE's three securities with its amended terms, and each note.
6. **The files:** the manifest's checksums match each file's text, every number has at most 10 decimal places, a frozen ledger writes the same package, and a date before the first event writes the holders and nothing else.
7. **The tests can fail:** I broke the writer twice to see it. Writing a split's date's quantities unscaled failed the `kinds` dates. Dropping the conversion ratio adjustments failed 38 tests: Quillfern, Millrace recorded and edge 16a, the 19 fixtures on them whose rounds change a conversion price, and the round cases with anti-dilution.

**OCF's required fields** came from OCF's published schema reference, read for which fields each object requires. Nothing was copied (O12, hard rule 10). The files are written as our own hand-written packages in `cases/` write them. Validating exports against OCF's schemas in `local/` is 11n's, as the plan has it.

## Assumptions added (all New, for review)

- **O16:** what the export writes, the round trip and its test.
- **O17:** what OCF asks for and the record doesn't give: left out, listed, filled in when given.
- **O18:** lots as OCF securities: balances, a grant's and a warrant's partial exercise, a transfer's price, a SAFE or note moved whole.
- **O19:** an undated event's date, and a split's date.
- **O20:** the plan and its pool: when it's written, its cancellation behavior, a pool with no plan, plan stock repurchased, a plan overdrawn.
- **O21:** what the export lists, and a starting table.
- **The Later list:** what the export writes that `readOcf` can't read back (O20's two), a SAFE's amendment as a transaction of its own, and vesting in the export.
- **SPEC's ledger section:** a line on the export.

## Open questions

1. **Blanks or stand-ins.** The export leaves out what the record doesn't give and lists it (O17), as an import does. So the literal `readOcf(writeOcf(ledger, date))` refuses wherever a share price is blank: OCF and the import both require one, and Quillfern's founders entered no price paid. The tests fill each blank with a stand-in first, as 11n's page will ask for it.
   - **The other way:** write stand-ins ($0 for a price, 1 vote a share) and list them. The literal round trip then works, but a package handed on carries numbers nobody entered.
   - **Either way, some are never recorded:** votes per share, a conversion's rounding, convertible seniority, a warrant's purchase price. Should any of those be a stated convention instead, such as 1 vote a share for common, or every SAFE and note at seniority 1 as spillpoint ranks them? As built, all are asked.
2. **The API's shape:**
   - `writeOcf(ledger, date, { fill })` returns `{asOf, files, notes, toFill}` in camelCase, as the ledger's functions do; the import's result is snake_case because it's case-file data.
   - Each file has its `content` and its `text`, so `readOcf` reads `files` as they are and the page zips the text.
   - `generated_at` is a blank, so the page stamps it.

   Is that the shape you want to stand from 1.1.0?
3. **Repricing.** OCF's published reference, as read for this step, didn't list `TX_EQUITY_COMPENSATION_REPRICING` among 1.2's transactions. `readOcf` reads it, and our Quillfern package uses it. 11n's schema check will say whether a repricing needs writing another way.
4. **What `readOcf` can't read back** (O20): plan stock repurchased to a plan that returns it, and an overdrawn plan. Each is written as recorded and noted, and on the Later list, since reading them needs O6's import to change, a cases step first. No case has the first. ledger-03's `over-pool` has the second.
5. **Par value** is written on common only: the company record has one, and OCF's is per class. Should every class carry it?
6. **An RSU's release** is written with its quantity and result. OCF's required fields for a release weren't in what I checked, and only an imported starting table can hold RSUs.

## CI

CI's commands, `pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference`, all pass, with git status clean after:

| Suite | Tests |
|---|---|
| The engine | 4,447, 119 more than main: 117 in `ocf-write.test.ts`, the rest the shapes and stable-names tests' new entries |
| The fund engine | 2,115, 13 skipped, as before |
| The page | 1,021 |
| The fund page | 838 |
| The reference | 139 |
| The fund reference | 125 |
