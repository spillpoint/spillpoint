# Review: 11m (`writeOcf`, the ledger as an OCF package)

Branch `11m-write-ocf`, from main at `81ff278` (#172 merged).
- **One PR, not split.** It's the engine's alone, one new module and its tests, about 11h's size. The page's button is 11n.
- **Nothing in 1.0's API changes,** and no table, warning or locked case. Nothing under `cases/` or `reference/` changes. The cases lock is on.
- **No change to `.github/workflows/` or `.claude/`.**
- **Marked agreed (your 11l3 review):** P17, the fixes from the test pass, and P6 as 11l3 narrowed it.
- **A second commit, from your review,** fixes what OCF 1.2.0's schemas and the round trip on random ledgers found, and adds the schema check as a local script. It's the next section; the rest of the note is the first commit's, with your answers to its questions at the end.

## After your review: what OCF 1.2.0's schemas found

**What changed:**
1. **The exit multiple is a Ratio.**
   - **Written:** a SAFE's as `{"numerator": "1", "denominator": "1"}`, a note's as its repayment multiple over 1, so 1.5 is `1.5` over `1`.
   - **Read** (`ocf-convertibles.ts`): a Ratio as its numerator ÷ its denominator, and a plain number as before, so the locked OCF cases read as they did.
   - **New refusals,** both `bad_value`: a Ratio dividing by zero, and for a note, a Ratio that doesn't come out to a decimal, such as 4/3, since a repayment multiple is a decimal.
   - In O8 and O9.
2. **A repricing is written into the grant's issuance.**
   - The grant is written at its strike as of the date, with no repricing transaction, and the earlier strike and the repricing's date in its `comments`: "Repriced on 2023-06-01: its exercise price was $0.4 a share before then."
   - It's noted as `repricing_written_as_issued`, a new code, the export's 20th.
   - As of a date before the repricing, the grant is at its earlier strike.
   - The security repriced is the one open at the repricing: a balance issued after it carries the new strike.
   - `readOcf` still reads the transaction from a newer package, as OCF case 12's has it.
   - In O18.
3. **An RSU's release** lists `release_price` and `settlement_date` in `toFill` (O17).
4. **A pool with no plan, after a grant's expiry,** is written with `default_cancellation_behavior` `RETIRE`, so the import reads the pool the ledger has. Its `pool_written_as_plan` note then carries `field` `default_cancellation_behavior`.
   - **Before any expiry,** the pool is still written with no behavior, as the record has none. That's how I read your "there".
   - **Only an expiry triggers it:** with no plan, the ledger refuses a grant's cancellation (L4), so no cancellation can.
   - In O20.
5. **The schema check** (`scripts/ocf-schema-check.py`, with `scripts/ocf-schema-packages.ts`). It's local only, run with Python's `jsonschema` 4.18 or later, which this Mac's Python has.
   - **The schemas:** the first time it runs, it clones OCF's v1.2.0 tag into `local/ocf-1.2.0`, which git ignores. Every `$ref` is resolved from those files, and nothing is fetched while checking.
   - **The packages:** every one the round-trip tests write, written twice: with the tests' stand-ins filled in, and with the blanks left out.
   - **The checks:**
     - every MD5 against its file's text
     - each file against its file schema, and each object against its own type's schema
     - with the blanks left out, that the schemas find missing exactly what `toFill` lists
   - **`--ledgers`** adds random ledgers, in the form `scripts/ledger-fuzz.py` writes them, or bare.

The test ledgers moved into `test/support/ocf-write.ts`, so the tests and the script write the same packages. Two were added:
- **An RSU ledger:** an imported table's RSUs, part released.
- **A lapsed pool:** a pool with no plan whose one grant expires.

**How to check it:**
- `pnpm --filter spillpoint exec vitest run test/ocf-write.test.ts test/ocf.test.ts` runs each fix's tests and the round trip: 133 tests in `ocf-write.test.ts`, 256 with the reader's. They cover:
  - the exit multiple as a Ratio, and a note at 1.5 times reading back at 1.5
  - Quillfern's repriced grant as of Jun 1, 2023 and the day before, and every Quillfern date round-tripping with no repricing transaction
  - the release's two blanks, listed, left out and filled
  - the lapsed pool on its expiry date, the day after, and at each of its events' dates
  - in `ocf.test.ts`, the reader with each form of exit multiple and each refusal
- **The tests can fail:** run on the writer before this commit, 10 of them fail, the lapsed pool's round trip among them.
- **The schema check,** from the repo's root:

  ```bash
  python3 -I scripts/ocf-schema-check.py
  ```

  It takes about half a minute. Here it gives 534 packages, from 77 ledgers at each of their events' dates: the 33 ledger cases and fixtures, the 41 round cases, and the kinds, RSU and lapsed-pool ledgers. That's 2,136 files and 12,465 objects, with 6,310 blanks listed. It ends "Every package passes".
  - **On the writer before this commit,** it fails as your review did: the exit multiple on 706 convertible issuances, 137 repricing transactions, and the release's two fields, missing and not listed.
- **With random ledgers:**

  ```bash
  python3 -I scripts/ocf-schema-check.py --ledgers local/your-ledgers.jsonl
  ```

  I ran it on 300 of `ledger-fuzz.py`'s ledgers (`--seed 11`). Of those, 269 the engine builds, and 3,025 packages pass. Those ledgers hold only the events the reference reads, with no expiries, so your own 300 are the better test of the lapsed pool.

**CI:** no change to `.github/workflows/` or `.claude/`. The schema check isn't in CI.

## What changed in the first commit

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
  - cancellations, with their reasons, and repricings (since the review's commit, written into the grant's issuance)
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

`pnpm --filter spillpoint exec vitest run test/ocf-write.test.ts` runs `packages/engine/test/ocf-write.test.ts`: 117 tests in the first commit, 133 with the review's.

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

## Your answers to the first commit's questions

1. **Blanks or stand-ins:** as built. Every blank is asked, none written as a stand-in or a convention, and 11n's page asks for them (O17's status).
2. **The API's shape:** as built. `writeOcf(ledger, date, { fill })` gives `{asOf, files, notes, toFill}` (O16's status).
3. **Repricing:** settled by your item 2, above.
4. **What `readOcf` can't read back:** as built, noted and on the Later list (O20's status, and the Later item).
5. **Par value:** as built, on common only. OCF's is optional per class, and the record holds one (O16).
6. **An RSU's release:** settled by your item 3, above.

No new questions. Two choices to look at:
- the no-plan pool's `RETIRE` written only once a grant has expired (item 4)
- a note's Ratio written as its multiple over 1, not in lowest terms (item 1)

## CI

CI's commands, `pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference`, all pass with the review's commit, and change no file:

| Suite | Tests |
|---|---|
| The engine | 4,464 after the review's commit, 136 more than main: 133 in `ocf-write.test.ts`, 1 in `ocf.test.ts` (the exit multiple), the rest the shapes and stable-names tests' new entries. The first commit had 4,447 |
| The fund engine | 2,115, 13 skipped, as before |
| The page | 1,021 |
| The fund page | 838 |
| The reference | 139 |
| The fund reference | 125 |
