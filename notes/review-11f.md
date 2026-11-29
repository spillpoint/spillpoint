# Review: 11f (a recorded round's check)

Branch `11f-recorded-round-check`, from main at `a2b5fb5` (#152 merged, no PR open).
- **The cases lock is lifted, by you, through 11g.** One new folder, `cases/ledger-04-millrace-recorded`. No other case folder changes: regenerating every locked case with the new reference gives byte-identical `expected.json` (below). It needs the cases label.
- **Your local change to `.claude/settings.json`** isn't committed. No change to `.github/workflows/` or `.claude/`.
- **No engine or page code changed.** The engine's runner still skips `ledger-` folders until 11h.

## What changed

1. **The reference learns R32, a priced round at a stated price** (`reference/spillpoint_ref/rounds.py`):
   - **The price:** a round may give `price_per_share` in place of `pre_money`, never both. Each branch's count is still affine in the post-money fully diluted shares, so it's solved as before, with the price given. The round's details then give the pre-money the price implies.
   - **The refusal:** it refuses what the engine refuses at a stated price: a SAFE or note at its discount, counted in a series' A, in a round that adjusts the series with the adjustment shares in its price.
   - **Every locked case** gives what it gave, byte for byte.
2. **The reference learns L14, a recorded round's check, and the ledger it runs in** (`reference/spillpoint_ref/ledger.py`, new):
   - **`build_ledger`** reads the events a company records issuing, granting and pricing from: `issue`, `plan_increase`, `grant_options`, `safes`, `notes` and `recorded_round`. After each it gives the table, the movements, the pool's change and the warnings (C21). The events between rounds that move lots wait for 11h; ledger cases 01 to 03 stay worked by hand.
   - **`check_recorded_round(before, round, holders, pool_after)`** is the check, a function of the table before the round and the recorded round alone, so 11g's fixtures can call it.
3. **`reference/generate.py`** writes a ledger case's `expected.json` unless it's worked by hand. **`reference/README.md`** describes the stated price and the ledger under "Method".
4. **`cases/ledger-04-millrace-recorded`,** worked out by the reference: Millrace's events recorded as issued, each priced round a `recorded_round`, with a `DERIVATION.md`.
   - **Prices** are to six places.
   - **The two undated grant events** are dated, each with its reason.
   - **Each round** gives its term-sheet pre-money and pool target.
5. **Tests** (`reference/tests/`):
   - **`test_stated_price.py`, new, 3 tests:** the 67 locked priced rounds.
   - **`test_recorded_round.py`, new, 11 tests:** R32, L14's band and conversions, and ledger-04's last table.
6. **`docs/ASSUMPTIONS.md`:**
   - 11e's three decisions marked agreed (Jordan, 11e review).
   - R32 is in the reference.
   - New (11f) in L13, L14, L20 and C21: the five answers below, and one change, look-first 1.
7. **`docs/SPEC.md`:** case 4 under "The ledger". **`CLAUDE.md`:** "Where things stand".

## What to look at first

1. **The preference warning's test changed** (L14, New). 11d's words compared a converted share's preference per share, its issue price × its multiple, with the price it converted at.
   - **Why it changed:** R5's series of their own carry the round's multiple at their own price. Millrace's Seed Preferred (from SAFEs) is 1.5x at $0.384930, so the old test would warn on exactly the series the warning tells a founder to record.
   - **The test now:** the issue price is above the conversion price, beyond rounding. The words still give the preference per share.
   - **What it changes:** no case's warnings. Quillfern's $1.20 against $0.96 still warns, at 1x and 1.5x, and a series of its own at $0.96 still doesn't.
   - **It changes an agreed rule,** so it's yours to confirm.
2. **The words for the new comparisons,** in `expected.json` and the derivation's table: a conversion's price, an adjusted conversion price, the pool and the pre-money. Each gives both numbers and what rounding explains. The purchase words are 11e's, with "within $0.0000005 of $1.082112" where a price has six places, in place of "half a cent".

## Your five questions

1. **R8's B at a stated price.** For Series A's adjustment, the check takes B as the whole shares the worked-out round issues × the stated price:
   - **The numbers:** 9,241,187 × $1.082112 = $9,999,999.35, ÷ CP1.
   - **Why:** that's R8 as confirmed: the cash actually paid for the whole shares issued, never more than was paid. The engine's 11b round takes the same B.
   - **Not the recorded shares × the stated price:** 9,241,189 × $1.082112 = $10,000,001.51, $1.51 more than the $10,000,000 paid.
   - **Not the $10,000,000 itself:** R8 says it isn't the headline round size. The 65 cents left over bought no whole share.

   The check works the round out from its terms, independent of what's recorded, then compares. Here it gives $1.8247524097 against the recorded $1.824752, within the rounding of its sixth place.
2. **What `within_rounding` covers: every comparison,** as you'd treat them. Any difference, a count or a price, is `recorded_differs`, with `within_rounding: true` when rounding explains it:
   - **A conversion price written to six places:** `recorded_differs` within rounding when it's within half a unit in its own sixth place of a price the band gives. Priya's and Marcus's Seed Preferred (from SAFEs) at $0.384930, against $0.3849300316, is one.
   - **An adjusted conversion price:** the same test. Series A's $1.824752 after the Series B is one.
   - **The pre-money:** within rounding when the price the term sheet's pre-money solves to, on the same table, is in the band. All three rounds are: $7,500,002.24, $48,000,008.89 and $36,000,005.51, against $7,500,000, $48,000,000 and $36,000,000.
   - **The pool against its target:** compared as a count.

   Nothing within rounding goes unreported.
3. **The band's ends are both in it.**
   - **Why:** a purchase agreement's rounding rule isn't known, half up or half even, so a price exactly half a unit away may be the one that was rounded.
   - **The unit tests at each end:** a count exactly at the low end's price, and exactly at the high end's, is within rounding; one share past either isn't. A price written "1.2" takes half a cent ($1.195 to $1.205), not five cents. A count at $1.1538 is within five cents of $1.20 and isn't within rounding.
   - **The reference checks only the ends.** Each count falls or stays as the price rises:
     - **A purchase:** its amount ÷ the price.
     - **A discount conversion:** what converts ÷ (the price × (1 − discount)).
     - **A cap conversion:** with only post-money SAFEs, its Company Capitalization, and so its shares, don't depend on the price. Beside notes, pre-money SAFEs or SAFEs at a discount, their shares fall as the price rises, so the Company Capitalization falls and its cap price rises. A pre-money SAFE's counts the pool's increase, which falls (next). A note's base doesn't move. It converts at the lower of two prices, each rising or still, so its price rises or stays and its shares fall or stay.
     - **The pool top-up:** the target × the post-money fully diluted shares, every part of which falls or stays, the adjustment shares too: CP2 = CP1 × (A + B) ÷ (A + C), with B the same at every price and C falling.
   - **Why the ends are enough:** each count is the floor of a quantity continuous in the price (the lower of two continuous prices is continuous), so it takes every whole value between its ends. An adjusted conversion price rises with the price, by the same formula.
   - **The pre-money isn't searched:** it goes through the solver, so it needs no monotone argument.
   - **A unit test where the cap takes over inside the band:** at $1.195 the discount sets the price, 1,115,760 shares. At $1.205, and at $1.20 itself, a tie going to the cap, it's 1,111,111. A count between is within rounding.
4. **The check is a function of the table before the round and the recorded round:** `check_recorded_round(before, round, holders, pool_after)`.
   - **The table before** is the ledger's own: built from what's recorded, its prices to six places.
   - **On it, the round is worked out** at the stated price and at the band's ends, converting exactly the SAFEs and notes the record converts. The others stay outstanding, with `not_converted_in_round`.
   - **The term sheet's pre-money** is solved on the same table.
   - **`pool_after`** is the record's own pool after the round, the plan's new total less what's been granted, for the pool comparison.
5. **Millrace's "Other employees" is a person** (L20): employees holding options together. OCF records an employee's grants to an individual, and 11m's export round-trips it as one.

## Also settled, each New (11f)

- **A recorded round can carry a priced round's toggles** (L13), which the check works the round out under. Millrace's Series B gives its two.
- **Each purchase is compared on its own,** and the pool only when the record gives a target.
- **ledger-04's own choices,** in its derivation:
  - **The company record and authorized shares** are made up, since Millrace has none. Common's 60,000,000 cover the most counted against it, 42,509,470.73; each series' authorized is what it issues.
  - **The two grant dates:** Oct 3, 2022 and Jan 2, 2024, each the first business day of the quarter after its round, when a 409A would usually be in.
  - **Harbor Lane's pro-rata mark** isn't carried, since a recorded purchase has none.

## Your tests

1. **Unit tests for R32 and L14** (`test_recorded_round.py`, 11 tests):
   - a count exactly at each end of the band, and one past each
   - a price written "1.2", and the half cent
   - a conversion at its discount price, one at its cap price, and one where the cap takes over inside the band
   - R32's counts and pre-money, and a price beside a pre-money refused
2. **The reference's stated-price round on all 67 locked priced rounds** (`test_stated_price.py`). Each round is on the case's own table before it:
   - **At the solved price:** each gives its locked counts, conversions and adjustments, and the pre-money it implies is the case's own.
   - **At ×0.5, 0.9, 1.1 and 2, written to six places:** 266 of the 268 give the same counts as the reference's own round from the pre-money the price implies, which solves back to the same price.
   - **The other two refuse,** edge-16h and 16j at half price, as the engine does.
   - **Not here:** the engine's 11b test also refuses six pro-rata investments at those multiples. It rebuilds the rest of the case after the changed round, so a later round's entitlement moves. Here each round is on its own table, where no pro-rata limit is reached.
3. **Against the engine's 11b round on the same 268 prices,** not in CI. I ran it with a throwaway engine test, writing each round's counts, and a script comparing them with the reference's:
   - **266 give the same counts:** every new share count, conversion's method, shares and series, pool top-up, position and pool.
   - **2 are refused by both:** edge-16h and 16j at half price.
   - **0 differ.**
4. **ledger-04's last table equals Millrace's** with each price rounded to six places, every count exact (`test_recorded_round.Ledger04`), as C16 compares a package at `price_places`. Its derivation lists its eight warnings, both numbers each.

## How to check it by behavior

1. **Regenerating every case with the new reference changes nothing that's locked:**

   ```bash
   python3 reference/generate.py && git status --short cases/
   ```

   I got:
   - **It wrote 87:** the 86 locked exit and round cases, and ledger-04.
   - **`git status` lists only the new folder,** `?? cases/ledger-04-millrace-recorded/`. `git diff --stat -- cases/` is empty: no locked `expected.json` changes by a byte.
   - **On this branch, once ledger-04 is committed,** it lists nothing.
2. **Run what CI runs:**

   ```bash
   pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference
   ```

   I got:
   - 3,938 engine tests
   - 836 page tests
   - 2,115 fund tests, 13 skipped
   - 838 fund page tests
   - the reference's 93 unit tests, 14 of them new, and 87 cases matching it: the 86 exit and round cases, and ledger-04
   - the fund reference's 125 unit tests, and its 41 cases
3. **Re-derive ledger-04** from its derivation: each count from Millrace's locked details, each price rounded, and each warning's two numbers.

## Decisions for you to check

1. **The preference warning's test** (look-first 1): it changes an agreed rule, though no case's warnings change.
2. **Your five questions,** answered above:
   - B is the worked-out round's whole shares × the stated price
   - every difference is reported
   - both ends of the band are in
   - the check is a function of the table before the round and the record
   - "Other employees" is a person
3. **The new comparisons' words** (look-first 2).
4. **ledger-04's made-up company record, and its two dates.**

## Next

11g, the checks' fixtures: `cases/ledger-05-checks`, each a recorded round from a locked round case with one thing wrong, worked out by the reference through `check_recorded_round`. I'm stopping here.
