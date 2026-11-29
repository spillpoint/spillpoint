# Review: 11g (the checks' fixtures)

Branch `11g-ledger-checks`, from main at `2cd5121` (#153 merged), as PR #154.
- **It has two commits:**
  - **The first** is the step as opened.
  - **The second,** after your 11g review: a round is checked on its whole size, its later closings in, and the later-closing fixtures follow (below, "The second commit").
- **The cases lock is lifted, by you, for this step,** the last cases step. One new folder, `cases/ledger-05-checks`. No other case folder changes: regenerating every case with the new reference gives byte-identical `expected.json` (below). It needs the cases label, and the lock goes back on before 11h.
- **Your local change to `.claude/settings.json`** isn't committed. No change to `.github/workflows/` or `.claude/`.
- **No engine or page code changed.** The engine's runner still skips `ledger-` folders until 11h.

## The second commit

### Agreed, marked (Jordan, 11g review)

- **The bases inside the folder** (C21).
- **The SAFE fixture** changing only the shares.
- **The extra fixture,** `conversion-price-to-the-cent`, kept.
- **The L14 rule** on a count resting on another.
- **The `such_as` fix** (L15): a within-rounding purchase's words name a price inside the band.
- **The preference warning's words** go to 11i, now a line under 11i in `notes/plan-2.0.md`.

### A round checked on its whole size (L12, L14)

**Your third choice:** a recorded round's check is worked out with its later closings' purchases in.
- **What it covers:** the pool against its target, the pre-money, and each earlier series' conversion price.
- **Conversions too,** since a pre-money SAFE's Company Capitalization counts the pool's increase, which a target sizes on every closing. A unit test shows one whose count changes with a later closing.

**Where each comparison sits:**
- **Each purchase:** on the event that records it, the round's or a later closing's. A later closing's is checked at the round's price and band, as before.
- **Each conversion:** on the round's event, where its lot is.
- **The round's own comparisons:** the pool, earlier series' conversion prices and the pre-money sit on its last closing in the ledger, as you suggested, or on the round itself when it has none. So a round with no later closing checks as before, on its own event, in the same words.

**Their words with a later closing in them:**
- **They name the round:** "after the Series A Preferred round", where they say "after this round" without one.
- **They say what they count:** "counting its later closing's $1,000,000", or "its 2 later closings' $1,000,000".
- **When the later closing is why:** a difference beyond rounding, where the round on its first closing alone gives what's recorded, adds what that gives and says so. `later-closing-unplanned`'s pool:

  > The unissued pool after the Series A Preferred round is recorded as 1,500,000 shares. At $2.50, its 15% target, counting its later closing's $1,000,000, usually makes it 1,570,588, rounded down. On its first closing alone, the target makes it 1,500,000: the later closing is why. A round's pool target usually counts every closing. If the papers give a different target or total, record those.

  The pre-money's: "On its first closing alone, the price implies $20,000,000: the later closing is why. A term sheet's pre-money usually prices every closing." An earlier series' conversion price: "An adjustment usually counts every closing of the round."

**What's recorded for it (New):**
- **The pool:** the round sets it, and a later closing doesn't change it.
- **An earlier series' conversion price:** recorded on the round, as readjusted at its last closing, as the multiple-closings clause has it.

### Look at first: your $6,000,000 round's plan total is 2,074,534, not 2,074,533

- **What I found:** at "2.476923" the reference makes the pool 1,574,534.
- **Why:** R3 floors 15% of the solved post-money fully diluted shares, 10,496,894.50, in which the new shares count fractionally: 1,574,534.17.
- **Where 2,074,533 comes from:** the pool on whole shares, 15% of (6,500,000 + 2,018,633 + 403,726) ÷ 85% = 1,574,533.94.
- **Why it matters here:** at every price in "2.476923"'s band the pool is 1,574,534, so 1,574,533 would warn beyond rounding, and Investor Z's 500,000 wouldn't be the one thing wrong. The fixture uses 2,074,534.
- **The rest of your numbers match:** on its first closing alone the round gives 1,503,288 and $19,823,528.82.
- **Open question 1** below asks whether a pool counted on whole shares should be within rounding.

### The two later-closing fixtures

- **`later-closing`,** rebased by its own steps, with no fourth base:
  - **The round:** edge case 14a's Series A as the $6,000,000 round, at "2.476923". Investor X has 2,018,633 at the first closing, and the plan's new total is 2,074,534.
  - **The one thing wrong:** Investor Z's $1,000,000 recorded as 500,000 in a later closing, against 403,726. The band allows only 403,726, so it's outside.
  - **What it doesn't warn on:** nothing sits on the round's own event, and the pool checks. The only other warning is the pre-money's six-place rounding: $19,999,999.41, within rounding, on the later closing, as 16a's base has.
- **`later-closing-unplanned`,** new:
  - **The round:** 14a's as it is, priced on $5,000,000 at $2.50.
  - **The later closing:** Investor Z's $1,000,000, at a correct 400,000.
  - **What warns, counting it:** the pool, 1,570,588 against 1,500,000, outside the band's 1,569,742 to 1,571,436. And the pre-money, $20,176,470.59 against $20,000,000, which on $6,000,000 solves to $2.476923, below the band.
  - **The words** say the later closing is why.

### Its tests

`reference/tests/test_ledger_checks.py` has 21 tests now, 7 new:
- **Two closings that check clean:** the $6,000,000 round with Investor Z's 403,726 has nothing on the round's event, and only the pre-money's within-rounding difference on the later closing.
- **The first closing alone,** as L12 had it, gives 1,503,288 and $19,823,528.82.
- **Two later closings:** the round's comparisons sit on the second, "counting its 2 later closings' $1,000,000".
- **An unplanned later closing:** the pool and the pre-money are beyond rounding, on the later closing, and their words name it as why.
- **An earlier series adjusted on the whole round:** 16a's Series B in two closings, Investor Y's $2,000,000 and $1,000,000.
  - **Recorded at $2.190476:** within rounding, on the later closing.
  - **Recorded as the first closing alone adjusts it:** outside, with the later closing named as why.
- **A pre-money SAFE's conversion** counts the whole round's pool, and is compared on the round's event.
- **A round with no later closing** checks on its own event, in the words it had.

Every existing case's output is byte-identical (below).

## What the step changed, both commits

1. **`cases/ledger-05-checks`,** worked out by the reference:
   - **Three base ledgers,** `bases/<locked case>.json`: edge cases 14a, 15 and 16a recorded as issued. Each ends on its locked case's table.
   - **Ten fixtures** in 11e's format, each one thing wrong in a recorded round or a later closing, each `about` line saying which side of the band it's on and why.
   - **`expected.json`:** each base's tables, movements and warnings, and each fixture's warnings and tables.
   - **`DERIVATION.md`:** each base and fixture worked through, each with its band.
2. **The reference** (`reference/spillpoint_ref/ledger.py`):
   - **It learns `later_closing`** (L12): more of a recorded round's series, each purchase checked at the round's stated price and band. A later closing of anything but a recorded round is refused, in ledger-02's words.
   - **A recorded round is checked on its whole size,** its own comparisons on its last closing (second commit).
   - **`apply_change`:** a fixture's steps (C21), with a step that changes nothing or names what isn't there an error.
   - **`run_fixture_case`:** works out a fixture case's bases and fixtures. **`reference/generate.py`** writes it, since the folder has `bases/`.
   - **The named price fix** (`such_as`): a within-rounding purchase's words name a price inside the band.
   - **The check's docstring** gives the adjusted conversion price's steps.
3. **Tests:** `reference/tests/test_ledger_checks.py`, new, 21 tests.
4. **`docs/ASSUMPTIONS.md`:**
   - **11f's decisions agreed** (Jordan, 11f review):
     - the preference test
     - the five answers
     - the toggles
     - the new comparisons' words
     - ledger-04's company record and dates
   - **11g's agreed** (Jordan, 11g review), as above.
   - **Your three doc fixes:**
     - C21's `worked_by` and `generated_by`
     - L14's adjusted conversion price, which steps but whose ends still serve
     - 11j's within-rounding line in the plan
   - **L12 and L14 for the whole size.**
5. **`docs/SPEC.md`:** case 5, and a sentence on later closings under "A round as recorded".
6. **`notes/plan-2.0.md`:** under 11j, within-rounding differences listed with both numbers. Under 11i, the whole size, and the preference warning's words.
7. **`CLAUDE.md`** ("Where things stand") and **`reference/README.md`** ("Method").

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
| `later-closing` | 14a as a $6,000,000 round | Investor Z's $1,000,000 for 500,000, as if at $2.00 (403,726) | 403,726 | outside |
| `later-closing-unplanned` | 14a | a correct later closing in a round priced on $5,000,000: the pool and the pre-money on $6,000,000 | pool 1,569,742 to 1,571,436; a price of $2.495 to $2.505 | outside |

**The warnings:** each is a `recorded_differs`, one per fixture, except `later-closing-unplanned`'s two, the pool and the pre-money. 16a's two fixtures and `later-closing` also give a pre-money difference within rounding, from their six-place prices.

**The bases:** 14a and 15 check clean. 16a gives two differences, both within rounding: Series A's $2.190476 against $2.1904762002, and the pre-money, $11,999,999.73 against $12,000,000.

## The tests, both commits

`reference/tests/test_ledger_checks.py`, 21 tests:
- **The bases:** each ends on its locked case's table. 14a and 15 check clean, and 16a gives only its two within-rounding differences.
- **The band on $5,000,000:** at "2.50", "2.5000" and "2.500000", a count at each end within rounding and one past it not. That's 1,996,007 to 2,004,008, 1,999,960 to 2,000,040, and 1,999,999 to 2,000,000. The price the words name is inside the band.
- **A later closing:**
  - its shares are the round's series, and it changes no pool
  - each purchase is checked at its round's price and band
  - it's refused when its round isn't a recorded one
- **The round on its whole size:** the seven tests above.
- **The adjusted conversion price's steps:** in 16a's and Millrace's Series B, it rises across the band, the new-share count steps inside it, and no gap is near $0.0000005.
- **A fixture's steps:** `set` adds an array's next item and leaves the base as it was. A step that changes nothing, or names what isn't there, is an error.
- **Each fixture's own differences,** listed in the test. Its `about` says inside or outside to match.

## How to check it by behavior

1. **Regenerating every case changes nothing that's locked:**

   ```bash
   python3 reference/generate.py && git status --short cases/
   ```

   I got:
   - **It wrote 88:** the 86 locked exit and round cases, ledger-04 and ledger-05.
   - **Nothing outside ledger-05 changes:** `git diff --stat -- cases/` is empty for every other folder, after either commit.
   - **The second commit's run** changes, in ledger-05, only `later-closing` and the new `later-closing-unplanned`: each base's tables and the other eight fixtures' results are as the first commit left them.
2. **Run what CI runs:**

   ```bash
   pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference
   ```

   I got, after the second commit:
   - 3,938 engine tests
   - 836 page tests
   - 2,115 fund tests, 13 skipped
   - 838 fund page tests
   - the reference's 114 unit tests, 21 of them this step's, and 88 cases matching it: the 86 exit and round cases, ledger-04 and ledger-05
   - the fund reference's 125 unit tests, and its 41 cases
3. **Re-derive ledger-05** from its derivation: each base's counts from its locked case's details, and each fixture's band from the amount and the price's written places. The later-closing fixtures show the round on its whole size and on its first closing alone.

## Assumptions, New (11g)

- **L12, a later closing's check:** each purchase as its round's, at the round's price and band, in the same words, on the later closing's event.
- **L12, what's recorded for a round in closings:** the pool the round sets, and each earlier series' conversion price as readjusted at its last closing.
- **L12, every later closing counts,** whatever its date. The multiple-closings clause's 90 days aren't modeled.
- **L14, where each comparison sits and their words** with a later closing in them.

## Open questions

1. **A pool counted on whole shares.** R3 floors the target on the solved post-money, where the new shares count fractionally. A closing cap table often counts it on the whole shares issued, which can be a share less, as your $6,000,000 round's 1,574,533 is.
   - **As L14 has it:** that's a difference beyond rounding.
   - **The choice:** count the whole-share pool as within rounding too, or leave it.
   - **Until you say:** as L14 has it.
2. **Later closings more than 90 days on.** The multiple-closings clause readjusts the conversion price as if on the first date only for issuances within 90 days. Past that, a later closing is a new issuance, adjusted on its own.
   - **Here:** every later closing counts in the round, whatever its date.
   - **The choice:** count only those within 90 days of the round for the anti-dilution, or leave it.
   - **Until you say:** every one counts.

## Next

11h, the engine's ledger. The cases lock goes back on before it. I'm stopping here.
