# Review: 11g (the checks' fixtures)

Branch `11g-ledger-checks`, from main at `2cd5121` (#153 merged, no PR open).
- **The cases lock is lifted, by you, for this step,** the last cases step. One new folder, `cases/ledger-05-checks`. No other case folder changes: regenerating every case with the new reference gives byte-identical `expected.json` (below). It needs the cases label, and the lock goes back on before 11h.
- **Your local change to `.claude/settings.json`** isn't committed. No change to `.github/workflows/` or `.claude/`.
- **No engine or page code changed.** The engine's runner still skips `ledger-` folders until 11h.

## What changed

1. **`cases/ledger-05-checks`,** worked out by the reference:
   - **Three base ledgers,** `bases/<locked case>.json`: edge cases 14a, 15 and 16a recorded as issued. Each ends on its locked case's table.
   - **Nine fixtures** in 11e's format, each one thing wrong in a recorded round or a later closing, each `about` line saying which side of the band it's on and why.
   - **`expected.json`:** each base's tables, movements and warnings, and each fixture's warnings and tables.
   - **`DERIVATION.md`:** each base and fixture worked through, each with its band.
2. **The reference** (`reference/spillpoint_ref/ledger.py`):
   - **It learns `later_closing`** (L12): more of a recorded round's series, each purchase checked as the round's are, at the round's stated price and band. A later closing of anything but a recorded round is refused, in ledger-02's words.
   - **`apply_change`:** a fixture's steps (C21), with a step that changes nothing or names what isn't there an error.
   - **`run_fixture_case`:** works out a fixture case's bases and fixtures. **`reference/generate.py`** writes it, since the folder has `bases/`.
   - **A fix to the price a within-rounding purchase's words name** (look-first 2).
   - **The check's docstring** gives the adjusted conversion price's steps (doc fix 2).
3. **Tests:** `reference/tests/test_ledger_checks.py`, new, 14 tests (below).
4. **`docs/ASSUMPTIONS.md`:**
   - **11f's decisions agreed** (Jordan, 11f review):
     - the preference test
     - the five answers: B, every difference reported, the band's ends, the check's function, and "Other employees"
     - the toggles
     - the new comparisons' words (L15)
     - ledger-04's company record and dates (C21)
   - **Your three doc fixes** (below).
   - **New (11g):** L12's check, a count resting on another (L14), and a fixture case with its own bases (C21).
5. **`docs/SPEC.md`:** case 5 under "The ledger".
6. **`notes/plan-2.0.md`:** under 11j, within-rounding differences listed with the others, with both numbers, not collapsed or hidden.
7. **`CLAUDE.md`** ("Where things stand") and **`reference/README.md`** ("Method").

## Your three doc fixes

1. **C21** now says `worked_by` for a case worked by hand and `generated_by` for one the reference works out (11f, 11g), each with its derivation. The ledger section's opening line says the same: its cases are worked by hand, or, from 11f, by the reference.
2. **L14:** an adjusted conversion price isn't continuous.
   - **The sentence added:** it steps wherever the whole new-share count does, each share fewer raising it by about A × (CP1 − the price) ÷ (A + C)². It still rises with the price, and its steps, about 2 × 10⁻⁸ in Millrace's Series B and 9 × 10⁻⁸ in edge case 16a's, are far inside $0.0000005, so checking the band's ends still works.
   - **Why that's enough:** the gaps the steps leave are narrower than a whole unit in the sixth place, so a price within half a unit of the range between the ends is within half a unit of some price the band gives.
   - **A unit test** walks 61 prices across each band and finds both rising, with no gap near half a unit.
3. **`notes/plan-2.0.md`,** under 11j's "Worth checking" list: within-rounding differences are listed with the others, with both numbers, not collapsed or hidden.

## What to look at first

1. **How each fixture gets its base ledger:** a recorded version of each locked case it uses, kept in the folder as `bases/<locked case>.json`, rather than three more case folders.
   - **What they are:** each is a ledger as ledger-04's `inputs.json` is, with `locked_case`; 16a's gives `price_places` 6. A fixture's `base` is `bases/<file>`.
   - **What the reference checks:** each base's last table is its locked case's, exactly for 14a and 15 and each price to six places for 16a.
   - **The company record:** made up, Edge 14a, Inc., shared by all three since 15 and 16a are built on 14a's company. Authorized shares leave room for what the fixtures add, so none gives `over_authorized`.
   - **No dates were needed:** every event in these locked cases is dated.
2. **The fix to the named price** (`such_as`). A within-rounding purchase's words name a price in the band that gives the count.
   - **The bug:** for 1,999,999 shares at "2.500000", $5,000,000 ÷ 1,999,999 = $2.50000125 is outside the band, and the reference looked only below it, so it found none.
   - **Now:** it names the highest price in both ranges, $2.5000005, the band's high end.
   - **What it changes:** no word in ledger-04, whose prices it already found.
3. **The SAFE fixture changes only the shares:** 240,000 Series A Preferred (from SAFEs), $600,000 at $2.50, its series left at $2.00, so one thing is wrong and one warning fires. Recorded instead into Series A Preferred at $2.50, it would also give `conversion_preference_above_price`, as ledger-03 already shows.
4. **One fixture beyond the plan's list:** `conversion-price-to-the-cent`.
   - **What it is:** Series A's conversion price written $2.19, inside the band, since a price written to two places stands for half a cent either way.
   - **Why:** it's the inside side of the conversion price's band at two decimals, beside `conversion-price-at-full-ratchet` outside it. Drop it if you'd rather keep to the list.
5. **A count resting on another** (L14, New). Your fix to the adjusted conversion price applies to counts too:
   - **What steps:** the pool's top-up rests on the whole new shares, so it steps with them.
   - **By how much:** at most a share at a time while the target is under half the post-money shares, its slope being the target ÷ (1 − the target).
   - **So:** it still reaches every whole number between its ends. At 15%, the pool runs 1,499,295 to 1,500,707 across "2.50"'s band.

## The fixtures

| Fixture | Base | One thing wrong | The band allows | Side |
|---|---|---|---|---|
| `safe-at-the-round-price` | 15 | the SAFE's 240,000, at $2.50 not its $2.00 discount price (300,000) | 299,401 to 300,601 | outside |
| `pool-short-of-its-target` | 14a | a 1,425,000 pool, 15% of the shares before the top-up (1,500,000) | 1,499,295 to 1,500,707 | outside |
| `one-share-under-at-six-places` | 14a | 1,999,999 at "2.500000" | 1,999,999 to 2,000,000 | inside |
| `one-share-over-at-six-places` | 14a | 2,000,001 at "2.500000" | 1,999,999 to 2,000,000 | outside |
| `a-thousand-over-at-the-cent` | 14a | 2,001,000 at "2.50" | 1,996,007 to 2,004,008 | inside |
| `a-thousand-over-at-four-places` | 14a | 2,001,000 at "2.5000" | 1,999,960 to 2,000,040 | outside |
| `conversion-price-at-full-ratchet` | 16a | Series A at $1.167019, as full ratchet sets it ($2.1904762002) | within $0.0000005 of $2.1904759916 to $2.1904764087 | outside |
| `conversion-price-to-the-cent` | 16a | Series A at $2.19 | within half a cent of the same | inside |
| `later-closing` | 14a | Investor Z's $1,000,000 for 500,000, as if at $2.00 (400,000) | 399,201 to 400,801 | outside |

**Each is one warning,** `recorded_differs`, about the lot, the pool or the series. 16a's two also keep the base's pre-money difference, within rounding, since the Series B's price is to six places.

**The bases:** 14a and 15 check clean. 16a gives two differences, both within rounding: Series A's $2.190476 against $2.1904762002, and the pre-money, $11,999,999.73 against $12,000,000.

## Your tests

`reference/tests/test_ledger_checks.py`, 14 tests:
- **The bases:** each ends on its locked case's table. 14a and 15 check clean, and 16a gives only its two within-rounding differences.
- **The band on $5,000,000:** at "2.50", "2.5000" and "2.500000", a count at each end within rounding and one past it not. That's 1,996,007 to 2,004,008, 1,999,960 to 2,000,040, and 1,999,999 to 2,000,000. The price the words name is inside the band.
- **A later closing:**
  - its shares are the round's series, and it changes no pool
  - it's checked at its round's price and band: 400,801 inside at "2.50", 400,802 and, at "2.500000", 400,001 outside
  - it's refused when its round isn't a recorded one
- **The adjusted conversion price's steps:** in 16a's and Millrace's Series B, it rises across the band, the new-share count steps inside it, and no gap is near $0.0000005.
- **A fixture's steps:** `set` adds an array's next item and leaves the base as it was. A step that changes nothing, or names what isn't there, is an error.
- **Each fixture's `about`** says inside or outside, and matches its own difference's `within_rounding`.

## How to check it by behavior

1. **Regenerating every case changes nothing that's locked:**

   ```bash
   python3 reference/generate.py && git status --short cases/
   ```

   I got:
   - **It wrote 88:** the 86 locked exit and round cases, ledger-04 and ledger-05.
   - **`git status` lists only the new folder,** `?? cases/ledger-05-checks/`, before it's committed, and nothing after. `git diff --stat -- cases/` is empty.
2. **Run what CI runs:**

   ```bash
   pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference
   ```

   I got:
   - 3,938 engine tests
   - 836 page tests
   - 2,115 fund tests, 13 skipped
   - 838 fund page tests
   - the reference's 107 unit tests, 14 of them new, and 88 cases matching it: the 86 exit and round cases, ledger-04 and ledger-05
   - the fund reference's 125 unit tests, and its 41 cases
3. **Re-derive ledger-05** from its derivation: each base's counts from its locked case's details, and each fixture's band from the amount and the price's written places.

## Assumptions added, each New (11g)

- **L12, a later closing's check:** each purchase as its round's, at the round's price and band, in the same words, on the later closing's event. Nothing else is compared, so the round's pool target isn't checked again after it.
- **L14, a count resting on another** (look-first 5).
- **C21, a fixture case with its own bases** (look-first 1).

## Open questions

1. **A later closing and the pool target.** A later closing changes no pool (L12). So in `later-closing`, Investor Z's shares take the pool from 15% of the post-money to 1,500,000 ÷ 10,500,000, 14.3%, and nothing says so.
   - **Why it matters:** a term sheet often sizes the pool on the whole round, later closings included.
   - **Choices:** leave it as L12 has it; compare the pool with its target after each later closing; or work the round's check out with its later closings' purchases in.
   - **Until you say:** as L12 has it.
2. **`conversion_preference_above_price`'s words when the shares are wrong too.** They say the shares "were issued at" the conversion price by its terms.
   - **Where it reads wrong:** a SAFE recorded into Series A at $2.50, with $2.50's count, would read "240,000 … were issued at $2.00 a share", which they weren't.
   - **Not in these fixtures,** since the SAFE fixture keeps its series. It's a wording question for 11i, or for no change.

## Next

11h, the engine's ledger. The cases lock goes back on before it. I'm stopping here.
