# Review: 12b2 (an import's history: the export's answers and what case 12 doesn't use)

Branch `12b2-history-fixtures`, from main at `d96433b` (#179 merged, no PR open). The second cases step of an OCF import that keeps its history (`notes/plan-ocf-history.md`, section 8).
- **The lock is lifted, by you, for this step.** Before writing anything under `cases/`, `grep -c 'Edit(cases' .claude/settings.json` printed 0. Every case file here went through the Write tool or a script after that check.
- **What changes under `cases/`:**
  - one new folder, `cases/history-03-read`
  - in `history-01-quillfern` and `history-02-millrace`, the export's answers you asked for, in each `read.json` and `DERIVATION.md`
  - no other case. Regenerating every case gives byte-identical files (below).

  It needs the cases label.
- **Your local change to `.claude/settings.json`** isn't committed. No change to `.github/workflows/` or `.claude/`.
- **No engine or page code changed.**

## The split: 12b2 was more than an evening

Case 12 doesn't use about 29 of the rules the plan lists, so `history-03-read` alone is 29 fixtures. Each has its package change, its reading, its results, its checks by date and its schema check. That's an evening's review on its own. So, as the plan says, the refusals go to 12b3:
- **`history-04-refused`,** one fixture for each `HistoryRefusal` term, each with its words, which are new and yours to read.
- **`history-05-every-ocf-case`,** which is mostly which refusal each existing OCF package meets. Larkspur's needs its consolidation worked out against its reissuance.

The plan's section 8 says so.

## What changed

1. **The export's answers** (your answer 3 to 12b1), `export_answers` in history-01's and history-02's `read.json`, by hand from each package.
   - **What's answered:** each blank `writeOcf` lists for the ledger, at any event's date or the package's: votes per share, conversion rounding, a SAFE's seniority, an adjustment's rounding, and in Quillfern's case the two cancellations' reasons.
   - **The value:** as the package writes it (`"1"`, `"NORMAL"`, `1`, the reason's words).
   - **`generated_at`** is never one: the page stamps it (P18).
   - **Checked:** filled with them, `writeOcf` asks nothing else at any of those dates. Each DERIVATION has a section on them.
2. **`cases/history-03-read`,** worked by hand: 29 fixtures, each one change to case 12's package.
   - **`fixtures/`:** each package change, in C22's steps. Every object a fixture adds is our own, written by hand from OCF's spec (O12).
   - **`read.json`:** for each fixture, what it changes in history-01's reading:
     - its ledger change
     - its report's counts and notes
     - its export answers
     - its sources
   - **`expected.json`:** for each fixture, every warning its ledger gives, and its table as of the package's date with that date's warnings.
   - **`DERIVATION.md`** walks each.
   - **The fixtures,** by what they're about:
     - **warrants:** exercised in part; expired
     - **stock:** a stock cancellation; a reissuance; plan stock repurchased; a transfer at its own price
     - **SAFEs and notes:** a SAFE changing hands twice; a SAFE repaid; a note
     - **rounds:** a later closing without a Financing and with one; a Financing dated otherwise; a `cost_basis` and one at $0; a series of its own; two rounds on one date; a conversion price readjusted at a later closing; a class with no price
     - **the plan:** a stockholder approval date; no approval date; `RETIRE`; `HOLD_AS_CAPITAL_STOCK`; `DEFINED_PER_PLAN_SECURITY` with every share returned and with none; no behavior and nothing cancelled
     - **the rest:** a grant past its expiry; a grant expiring after the last transaction; an option's kind in an OCF 1.1 package; authorized shares adjusted; every object `readOcf` sets aside
3. **`docs/SPEC.md`:** case 3 under "An import's history".
4. **`docs/ASSUMPTIONS.md`:**
   - **12b1's rules marked agreed:** O22 to O28, C22 and P20, the note codes, and `sources` (your answers).
   - **New (12b2):**
     - O22: the export's answers and the added events' sources
     - O23: free text on objects read
     - O25: a later closing's note
     - O26: two rounds on one date
     - O28: an issue price read from purchases
     - C22: a fixture's steps and reading, and a fixture case worked by hand
5. **`notes/plan-ocf-history.md`:** the 12c2 line about `country_subdivision_name_of_formation` is out, since 11o2 fixed it, and the split is noted.
6. **Tests:**
   - **`reference/tests/test_history.py`:** for the third folder, and a new test that each of history-03's fixtures has its reading and results, and each `ledger_change` applies to history-01's ledger, its sources naming its new events. 9 tests, one of them new.
   - **`packages/engine/test/cases.test.ts`:** lists the three folders.
7. **`CLAUDE.md`:** "Where things stand".

## What to look at first

1. **A blank `readOcf` leaves that the history settles** (`round-price-from-purchases`).
   - **`readOcf`:** a class with no price per share leaves its issue price blank, to fill.
   - **The history:** a recorded round needs a price, so it takes its purchases' share price where they agree, as the plan says (`round_price_from_purchases`). The checks then fill `readOcf`'s blank with that price.
   - **I added that to O28** as a difference the notes name. It's the one place the history reads what `readOcf` won't.
2. **Two rounds on one date** (`two-rounds-on-one-date`). The plan reads two rounds on one date, each by its class, but says nothing of whose that date's pool adjustment and ratio adjustments are. I gave them to the first round, by its place, and work the second out on the table after it (O26, New). Open question 2.
3. **The export's answers carry what the ledger doesn't.** Quillfern's two cancellations' reasons, "Unvested when Employee E left." and "Left before the one-year cliff.", aren't in the ledger (`text_not_carried`). But `writeOcf` asks a cancellation's reason, so they're answers, and an export after the import writes them back. Open question 3.
4. **The schema check found that the locked packages fail OCF 1.2.0** (below). I changed nothing locked, and say what each fixture adds.

## How I checked each fixture

For each fixture I built its package from case 12's with its steps, and its ledger from history-01's with its ledger change, through scripts in my scratchpad, not committed. Then, before writing its numbers, I checked it as 12b1's cases were (O28):
- **Check 1:** its ledger as of each of its package's transaction dates, against `readOcf` on the package cut at that date.
  - **In every fixture,** the base's 4 dates differ as history-01's do: the plan's reserve before Oct 1, 2021, and D's retracted stock as of Mar 1, 2021.
  - **Every other date is the same** but in four fixtures, each by a difference a note names:
    - `plan-stock-repurchased`: the pool, 20,000 above `readOcf`'s from Jun 15, 2023
    - `safe-changes-hands-twice`: the SAFE's id, its last, on Feb 1 and Mar 1, 2022
    - `later-closing-readjusts`: the Seed's conversion price on the round from May 1, 2024
    - `round-price-from-purchases`: Series A's issue price, from May 1, 2024
- **Check 2:** its table as of Dec 31, 2025, against `readOcf`'s on the whole package. The same in 27, and in the other 2 by those same differences.
- **The notes:** its notes against `readOcf`'s. Each fixture keeps exactly `readOcf`'s notes that still apply, and drops the four that become the ledger's own (`issued_at_other_price`, `left_out_stakeholder`, `expired_option_left_out`, `expired_warrant_left_out`).
- **From the committed files:** I checked every fixture again, each package rebuilt from its own fixture file:
  - its counts and notes
  - its warnings and its tables
  - its sources, every transaction in an event or left out
  - its export answers

  Filled with them, the export asks only what the package doesn't say. That's three blanks: the stock cancellation's price, and the price and reason of the warrant `writeOcf` writes for an exercise's rest.

The derivation gives each fixture's counts.

## Against OCF 1.2.0's schemas

I checked each package locally with `scripts/ocf-schema-check.py`'s own loader and checker, against OCF 1.2.0's schemas in `local/` (O12), every file and object. The script's `--export` mode also requires each file's MD5, which our hand-written packages never gave, so I ran its checker directly.

**Case 12's own package fails 1.2.0 in three ways,** and every fixture inherits them:
- **The manifest:** no MD5 for any file, which 1.2.0 requires. It also lacks the legend, vesting terms and valuations file lists, which 1.2.0 requires even when empty.
- **The SAFE's exit multiple:** written `"1"`, where 1.2.0 types it as a Ratio, as 11m's review found for the export.
- **The repricing,** tx-19, isn't in 1.2.0 (O18).

Case 11's package has the first two, for its two SAFEs. Both are locked, so I've changed neither. The SAFEs and the note the fixtures add write the exit multiple as a Ratio.

**What the fixtures use that 1.2.0 doesn't have, and why:**
- **`option-grant-type`** is an OCF 1.1 package, as you asked, so it says 1.1.0 and isn't a 1.2.0 package. `option_grant_type` is a 1.1 field that 1.2.0 still has, deprecated.
- **`set-aside`** has three things 1.2.0 doesn't:
  - **The two stakeholder change events,** `CE_STAKEHOLDER_STATUS` and `CE_STAKEHOLDER_RELATIONSHIP`: they aren't object types in OCF 1.2.0.
  - **`TX_ISSUER_AUTHORIZED_SHARES_ADJUSTMENT`:** an object type in 1.2.0, but 1.2.0's transactions file doesn't list it among the types it holds, so no 1.2.0 transactions file can carry one.

  They're there because `readOcf` sets each aside (`ocf-02`), and the fixture has one of every type `readOcf` sets aside. A warrant acceptance is the one it hasn't, since case 12 has no warrant.
- **New manifest entries** (the Financings and the `set-aside` files) have no MD5, as the base's don't.

**Nothing else fails:**
- the warrants
- the stock cancellation, reissuance, repurchase and return to pool
- the convertible transfers and cancellation
- the note
- the Financings
- the new classes
- the authorized-shares adjustments
- every acceptance and vesting transaction

## How to check it by behavior

1. **Regenerating every case changes nothing that's locked:**

   ```bash
   python3 reference/generate.py && python3 reference/history.py && git status --short cases/
   ```

   I got:
   - **`generate.py`** wrote its 88 cases, leaving out the three `history-` folders.
   - **`history.py`** wrote `history-02-millrace`, unchanged.
   - **`git status`** under `cases/` lists only this step's: the new folder, and the two `read.json` and two `DERIVATION.md` files with the export's answers. No `expected.json` changes.
2. **Run what CI runs:**

   ```bash
   pnpm install --frozen-lockfile && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference
   ```

   I got:
   - **The engine:** 4,492 tests, 1 of them new, history-03's files.
   - **The fund engine:** 2,115, 13 skipped as before.
   - **The page:** 1,059.
   - **The fund page:** 838.
   - **The reference:** its 155 unit tests, 1 of them new, and its 88 cases matching it.
   - **The fund reference:** its 125, and its 41 cases.
3. **Re-derive the fixtures** from the derivation: each change to case 12's package, what it changes in history-01's reading, and its table as of Dec 31, 2025 against `readOcf`'s import of the changed package.

## Assumptions added, each New (12b2)

- **O22:** the export's answers, every blank `writeOcf` lists at any event's date or the package's, as the package writes it, `generated_at` never, and none where the package says nothing.
- **O22:** `sources`: an event the import adds names the transaction it comes from, so that transaction is named twice. `left_out` is every transaction in no event: retracted, set aside, read into the plan's answer, or kept in a lot.
- **O23:** `text_not_carried` only on objects counted in `read`, not those set aside.
- **O25:** `purchase_amounts_worked_out` on a later closing names the later closing.
- **O26:** two rounds on one date: that date's adjustments are the first round's.
- **O28:** an issue price `readOcf` leaves blank, read from the purchases, is a difference the notes name.
- **C22:**
  - a fixture's `add_file` step and the manifest's fields by `manifest.<field>`
  - a fixture that isn't OCF 1.2.0 saying `ocf_version`
  - a fixture's reading: its ledger change, fill, counts, notes, export answers and sources
  - a fixture case worked by hand: its warnings and its tables as of dates
  - each package checked against 1.2.0's schemas locally, with its failures beyond its base's in the review note
- **`plan-no-behavior-nothing-cancelled`:** the plan's blank is filled with true to build the tables, since nothing goes back either way.

## Open questions

1. **The history reads an issue price `readOcf` leaves blank** (look-first 1). Keep it, or leave it a blank in the history too? A blank price can't make a recorded round, so the round would need refusing (`no_round_price`) unless it's asked. I'd keep it: the purchases say the price.
2. **Two rounds on one date** (look-first 2): their adjustments the first round's, or refused as `round_unclear` unless a Financing places them? I'd keep the first round's. A Financing can't place an adjustment either, since it names only issuances.
3. **A free-text reason as an export answer** (look-first 3). In 12d, the page asks a cancellation's reason as a choice, cancelled, expired or forfeited, written on its event (P18). Should an answer in the package's own words stay in `ocf_answers`, so the export writes it back, or be left for the founder to choose? I'd keep it: it's what the package says.
4. **A stock cancellation read as a repurchase** leaves the export asking its price, which the package doesn't give. Is it $0, a cancellation paying nothing? I left it unanswered, as nothing is guessed.
5. **The locked OCF packages fail OCF 1.2.0's schemas** (above): no MD5s, missing file lists and the SAFEs' exit multiples as strings. `readOcf` reads them as they are. Should a later cases step bring them to 1.2.0, or leave them, since real exports vary as much? I'd leave them, and keep the fixtures' own additions valid.

## Next

12b3, the refusals: `cases/history-04-refused`, one fixture for each `HistoryRefusal` term but the last two, each with its term, transaction and words; and `cases/history-05-every-ocf-case`. I'm stopping here.
