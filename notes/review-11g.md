# Review: 11g (the checks' fixtures)

Branch `11g-ledger-checks`, from main at `2cd5121` (#153 merged), as PR #154.
- **It has three commits:**
  - **The first** is the step as opened.
  - **The second,** after your 11g review: a round is checked on its whole size, its later closings in, and the later-closing fixtures follow (below, "The second commit").
  - **The third,** after your answers to its open questions: a pool counted on whole shares is within rounding, and the 90 days for an earlier series' conversion price (below, "The third commit").
- **The cases lock is lifted, by you, for this step,** the last cases step. One new folder, `cases/ledger-05-checks`. No other case folder changes: regenerating every case with the new reference gives byte-identical `expected.json` (below). It needs the cases label, and the lock goes back on before 11h.
- **Your local change to `.claude/settings.json`** isn't committed. No change to `.github/workflows/` or `.claude/`.
- **No engine or page code changed.** The engine's runner still skips `ledger-` folders until 11h.

## The third commit

### Agreed, marked (Jordan, 11g review)

- **The plan total:** 2,074,534 is R3's.
- **What's recorded for a round in closings:** the pool the round sets, and each earlier series' conversion price on the round, as readjusted at its last closing (now: its last within the 90 days).
- **The second commit's later-closing rules:**
  - the round on its whole size
  - where each comparison sits
  - their words with a later closing in them

### A pool counted on the whole shares issued is within rounding (L14)

- **The rule, as you put it:** a recorded pool is within rounding when the target gives it at some price in the band, counted either way. One way counts the new shares in fractions, as R3 does; the other counts the whole shares issued.
- **How the whole-share count is taken (New):** the target ÷ (1 − the target) × every other post-money fully diluted share after the round, rounded down, and never below the pool before the round (R16).
- **Its words** say how it's counted:

  > The unissued pool after the Series A Preferred round is recorded as 1,574,533 shares. At $2.476923, its 15% target, counting its later closing's $1,000,000, usually makes it 1,574,534, rounded down; counted on the whole shares issued, 8,922,359 besides the pool, as a closing cap table often counts it, it makes it 1,574,533. The round is worked out with its new shares in fractions of a share, so either count is rounding. If the papers count it another way, record what they give.

- **Where the whole count doesn't match at the stated price** but does somewhere in the band, the words say "at some price within" the band, as the fractional ones do.
- **The fixture, `pool-counted-on-whole-shares`:** the $6,000,000 round in two closings, Investor Z at a correct 403,726, and your 2,074,533.
  - **It gives the pool's difference, within rounding, counted on whole shares.**
  - **Look at first:** it also gives the pre-money's within-rounding difference, from the six-place "2.476923", as `later-closing` does. So that's two warnings, not the one you described. Any six-place writing of $2.4769230769… gives that one, so I left it.

### The 90 days (L12)

- **The pool and the pre-money** count every later closing, whatever its date.
- **An earlier series' conversion price** counts only the closings within 90 days of the first, the 90th day included, as one issuance.
- **A later closing after that:** for each earlier series the round adjusts, it gets a warning, `later_closing_past_90_days`, on itself and about that series. It says its effect on the conversion price isn't checked, rather than a number:

  > This closing, on Jul 15, 2025, is more than 90 days after the Series B Preferred round's first, on Mar 31, 2025. A multiple-closings clause usually counts only the closings within 90 days of the first as one issuance, so this one can lower Series A Preferred's conversion price again, on its own, under its broad-based weighted average anti-dilution. That isn't worked out here, so its effect on Series A Preferred's conversion price isn't checked: the price shown after it is the one recorded on the round.

- **The conversion price's own words** say which closings they count: "on its first closing, the only one within 90 days", or "counting its later closing's $X within 90 days of its first".
- **New:**
  - the code's name, subject and words
  - an undated later closing counting as within the 90 days
- **The fixture, `later-closing-past-90-days`:** 16a's Series B in two closings, Investor Y's $2,000,000 on Mar 31, 2025, and $1,000,000 on Jul 15, 2025, 106 days on.
  - **Series A's conversion price** is recorded as the first closing alone adjusts it, $2.276339, against $2.2763391353: within rounding.
  - **The later closing** gets `later_closing_past_90_days`.
  - **The pre-money** counts both closings, within rounding, as the base's.

### Its tests

`reference/tests/test_ledger_checks.py` has 28 tests now, 7 new:
- **The pool counted on whole shares:**
  - 2,074,533 is within rounding, on the later closing, and the words say how it's counted
  - 2,074,534 checks clean, and 2,074,532 is beyond rounding either way
  - across the band, it's 1,574,534 in fractions at both ends, and on whole shares 1,574,534 to 1,574,533
- **The 90 days, on 16a's Series B in two closings:**
  - 90 days on (Jun 29, 2025), the conversion price counts both closings, $2.190476 within rounding, and there's no new warning
  - 91 days on (Jun 30, 2025), it counts the first alone, $2.276339 within rounding, with the warning on the later closing, and the pre-money still counts both
  - 91 days on, the whole round's $2.190476 is beyond rounding
  - a round that adjusts no earlier series gives no such warning

**No other case output changes:** only the two new fixtures are new in ledger-05, and every other case is byte-identical (below).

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

## What the step changed, all three commits

1. **`cases/ledger-05-checks`,** worked out by the reference:
   - **Three base ledgers,** `bases/<locked case>.json`: edge cases 14a, 15 and 16a recorded as issued. Each ends on its locked case's table.
   - **Twelve fixtures** in 11e's format, each one thing wrong in a recorded round or a later closing, each `about` line saying which side of the band it's on and why.
   - **`expected.json`:** each base's tables, movements and warnings, and each fixture's warnings and tables.
   - **`DERIVATION.md`:** each base and fixture worked through, each with its band.
2. **The reference** (`reference/spillpoint_ref/ledger.py`):
   - **It learns `later_closing`** (L12): more of a recorded round's series, each purchase checked at the round's stated price and band. A later closing of anything but a recorded round is refused, in ledger-02's words.
   - **A recorded round is checked on its whole size,** its own comparisons on its last closing (second commit).
   - **A pool within rounding counted either way, and the 90 days** for an earlier series' conversion price (third commit).
   - **`apply_change`:** a fixture's steps (C21), with a step that changes nothing or names what isn't there an error.
   - **`run_fixture_case`:** works out a fixture case's bases and fixtures. **`reference/generate.py`** writes it, since the folder has `bases/`.
   - **The named price fix** (`such_as`): a within-rounding purchase's words name a price inside the band.
   - **The check's docstring** gives the adjusted conversion price's steps.
3. **Tests:** `reference/tests/test_ledger_checks.py`, new, 28 tests.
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
   - **L12 and L14 for the whole size, L14 for the pool counted either way, L12 for the 90 days, and L15's new code.**
5. **`docs/SPEC.md`:** case 5, and a sentence on later closings under "A round as recorded".
6. **`notes/plan-2.0.md`:** under 11j, within-rounding differences listed with both numbers. Under 11i, the whole size, the pool counted either way and the 90 days, and the preference warning's words.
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
| `pool-counted-on-whole-shares` | 14a as a $6,000,000 round | a 1,574,533 pool, 15% on the whole shares issued (1,574,534 in fractions) | 1,574,534 in fractions; 1,574,533 to 1,574,534 on whole shares | inside |
| `later-closing-past-90-days` | 16a, two closings 106 days apart | Series A at $2.276339, the first closing's adjustment, the later closing's own effect not checked | within $0.0000005 of $2.2763390514 to $2.2763393278 | inside |
| `later-closing-unplanned` | 14a | a correct later closing in a round priced on $5,000,000: the pool and the pre-money on $6,000,000 | pool 1,569,742 to 1,571,436; a price of $2.495 to $2.505 | outside |

**The warnings:** each is a `recorded_differs`, one per fixture, except two:
- **`later-closing-unplanned`** gives two, the pool and the pre-money.
- **`later-closing-past-90-days`** gives its conversion price's and a `later_closing_past_90_days`.

Every fixture on 16a or on the $6,000,000 round also gives a pre-money difference within rounding, from its six-place price.

**The bases:** 14a and 15 check clean. 16a gives two differences, both within rounding: Series A's $2.190476 against $2.1904762002, and the pre-money, $11,999,999.73 against $12,000,000.

## The tests, all three commits

`reference/tests/test_ledger_checks.py`, 28 tests:
- **The bases:** each ends on its locked case's table. 14a and 15 check clean, and 16a gives only its two within-rounding differences.
- **The band on $5,000,000:** at "2.50", "2.5000" and "2.500000", a count at each end within rounding and one past it not. That's 1,996,007 to 2,004,008, 1,999,960 to 2,000,040, and 1,999,999 to 2,000,000. The price the words name is inside the band.
- **A later closing:**
  - its shares are the round's series, and it changes no pool
  - each purchase is checked at its round's price and band
  - it's refused when its round isn't a recorded one
- **The round on its whole size:** the second commit's seven tests.
- **The pool counted on whole shares, and the 90 days:** the third commit's seven tests.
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
   - **Nothing outside ledger-05 changes:** `git diff --stat -- cases/` is empty for every other folder, after each commit.
   - **The second commit's run** changes, in ledger-05, only `later-closing` and the new `later-closing-unplanned`: each base's tables and the other eight fixtures' results are as the first commit left them.
   - **The third commit's run** adds only `pool-counted-on-whole-shares` and `later-closing-past-90-days`: each base's tables and the other ten fixtures' results are as the second commit left them.
2. **Run what CI runs:**

   ```bash
   pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference
   ```

   I got, after the third commit:
   - 3,938 engine tests
   - 836 page tests
   - 2,115 fund tests, 13 skipped
   - 838 fund page tests
   - the reference's 121 unit tests, 28 of them this step's, and 88 cases matching it: the 86 exit and round cases, ledger-04 and ledger-05
   - the fund reference's 125 unit tests, and its 41 cases
3. **Re-derive ledger-05** from its derivation: each base's counts from its locked case's details, and each fixture's band from the amount and the price's written places. The later-closing fixtures show the round on its whole size and on its first closing alone.

## Assumptions, New (11g)

- **L12, an undated later closing** counts as within the 90 days.
- **L14, how the whole-share pool is counted:** the target ÷ (1 − the target) × the other post-money shares, rounded down, never below the pool before; and its words.
- **L15, `later_closing_past_90_days`:** its name, its subject (each earlier series the round adjusts) and its words.

## Open questions

None outstanding. The second commit's two are answered by the third. The one thing to look at is `pool-counted-on-whole-shares` giving two within-rounding differences, not one (the third commit, above).

## Next

11h, the engine's ledger. The cases lock goes back on before it. I'm stopping here.
