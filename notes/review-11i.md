# Review: 11i (a recorded round's check)

Branch `11i-recorded-round-check`, from main at `996f8f5` (#156 merged).
- **One PR, not split.** It's about 11h's size.
- **Three commits:**
  - **The first** is the engine's check, its runner and tests. It was written from L12, L14, L15 and the cases' words, before I opened the reference's check code.
  - **The second** fixes the reference's gaps, and brings the engine and the reference to one set of words where no case fixes them. It also has the fuzz and this note.
  - **The third,** after your 11i review: the two engine bugs, your two answers, and the "no consistent solution" words tested directly (below, "After your 11i review").
- **The cases lock is on.** Nothing under `cases/` changes, and regenerating every case changes nothing.
- **No change to `.github/workflows/` or `.claude/`.**
- **Additions only, as in 11h:**
  - `buildCapTables`, the cap table's shape, `prepare`, `solve`, `payout`, `findBreakpoints`, `paySchedule` and both imports don't change.
  - The ledger's warnings gain an optional `withinRounding`.
  - `LEDGER_WARNING_CODES` gains five codes: the check's four and `check_not_worked_out`.

## After your 11i review, the third commit

**The engine moved for both bugs.** The reference didn't need to for the first, and moved too for the second, so the two read an exact price the same way.

1. **An exact record got a within-rounding difference** (engine). The implied pre-money, a series of its own's issue price against its conversion's price, and an adjusted conversion price against the record's were compared exactly at 40 digits. A price that doesn't divide evenly left the worked-out number a hair off.
   - **The fix:** each compares to 20 places, as E10 rounds to 20 places first (L14, agreed). So does the price the term sheet's pre-money works out to against the band, and the record against the band's ends.
   - **Tests:** your four, each giving no warning:
     - $1,000,000 at $0.60 for 1,666,666 shares on a $6,000,000 pre-money
     - $0.70, for 1,428,571 on $7,000,000
     - $0.75, for 1,333,333 on $7,500,000
     - a series of its own recorded at $0.300000 for a $1,000,000 SAFE with a $4,000,000 cap on 10,000,000 common, whose cap price is exactly $0.30
   - **Each test fails** against the second commit's `ledger-check.ts` and passes with the fix.
2. **A price written "a/b" crashed** (engine; the reference moved too). `asWritten` built a `Decimal` from "2/3".
   - **The fix:** a price written "a/b" is exact, with no written place, so no rounding of its own. Any difference with it is outside rounding, and the words write it as an exact price, "$0.666667" (L14, New).
   - **The reference** read "2/3" as a price written to no places, half a cent either way. It now reads it the same way as the engine.
   - **Tests, in both:**
     - a round at 2/3 with a purchase a share over: `recorded_differs`, not within rounding, "At $0.666667, its $1,000,000 usually buys 1,500,000"
     - a series of its own at 25/26, above a SAFE's $0.96: outside rounding, so it's `conversion_preference_above_price`, its preference $0.961538
3. **Open question 1, (a): the reference takes L23's words** (the reference moved; agreed, Jordan, 11i review):
   - `over_pool` with no plan says "the pool"
   - `over_pool` on stock issued under the plan, in its own words
   - `over_authorized` names only what its count includes, and a series has words of its own
   - **One engine change for it:** a count with part of a share, as common counting preferred as converted can be, is written to two places, as the reference's `count` writes one. The engine wrote every digit, which could run to 40. L23 says so, New.
   - **Tests:** in `test_ledger_fixes.py`.
4. **Open question 2, (a): `check_not_worked_out`'s R25 words cover a cap conversion too** (both moved; agreed, Jordan, 11i review): "a SAFE or note in it counts in a series' anti-dilution A at a price that moves with the round's, in a round that adjusts that series, which spillpoint doesn't work out at a stated price (R25)". The reasons now sit in one place in the engine, `NOT_WORKED_OUT`.
5. **The "no consistent solution" reason, tested from its words:**
   - **In the engine:** built directly with `notWorkedOut` and `NOT_WORKED_OUT.noConsistentAnswer`, since no input reaches it.
   - **In the reference:** built from the message its round raises.

**The fuzz, run again** on this commit, both sides fresh: 4,000 ledgers, seeds 1 and 2, 3,626 built by both and 373 refused by both, comparing 34,346 tables.
- **3,997 ledgers agree in everything:** every table, movement, pool change and refusal, and every warning's code, event, subject, words and `within_rounding`.
- **11h's L23 word differences are gone,** all 5,869, now the reference takes L23's words.
- **What's left is the three ledgers the note already gives:**
  - the two seed-2 rounds where 11b's round at a stated price refuses a cap conversion counted in A, and the reference works it out. The engine's `check_not_worked_out` there now says "at a price that moves with the round's".
  - the one seed-1 ledger that took the reference more than 20 seconds.
- **Neither bug shows in the fuzz,** before or after. Its pre-moneys are whole millions, which a random round rarely implies exactly, and it writes no "a/b" price. Your four rounds and the two "a/b" tests are what catch them.

**What CI runs,** on the third commit:
- 4,301 engine tests: the 4,294, and the seven new ones (your four rounds, the two "a/b" ones, and the "no consistent solution" words)
- 836 page tests
- 2,115 fund tests, 13 skipped
- 838 fund page tests
- the reference's 139 unit tests: the 134, five new in `test_ledger_fixes.py`, and 88 cases matching it
- the fund reference's 125 unit tests, and its 41 cases
- regenerating every case changes nothing under `cases/`

## Agreed, marked (Jordan, 11i0 review)

- **L15:** 11i0's words, and a count off only within the price's rounding taking them too. It's tested here, since no case has one.

## What changed

1. **The engine's check,** `packages/engine/src/ledger-check.ts`, called from the ledger's `recorded_round` and `later_closing`.
   - **How the round is worked out:** again at its stated price (R32, 11b's round), on the table before it as the ledger has it, converting exactly what the record converts. It's worked out on its whole size, every closing in it (L12). An earlier series' conversion price counts only the closings within 90 days of the first.
   - **The band:** the round is worked out at each end of the band too, and what's within rounding lies between them (L14).
   - **What it compares:** each purchase, each conversion (its shares, and a series of its own's issue price), the pool against its target counted either way, each earlier series' conversion price, and the pre-money. Each comparison sits on its event, about its subject, as L15 gives them.
   - **The round's own fields are used from here** (L13): `pre_money`, `pool_target_unissued_percent_post` and the toggles.
   - **`check_not_worked_out`** (L15, New): where the round can't be worked out at its price, or is undated and converts a note. It's on the round, about its series, and says why. Its purchases, and any conversion price recorded without anti-dilution, are still checked; nothing else is.
2. **The runner:** `CHECK_CODES_11I` is gone. ledger-04 and ledger-05 come in, with `locked_case` and `price_places` dropped first by `ledgerOf`. Every ledger-01 to ledger-05 result is compared exactly, words and `within_rounding` included.
3. **The reference's gaps, fixed** (`reference/spillpoint_ref/ledger.py`), each with its test in `reference/tests/test_ledger_fixes.py`:
   1. `over_pool`'s subject is the grant's default lot id
   2. a holder's second line with no lot id is `:2`
   3. it keeps the MFN mark: `mfn_later_terms`, and none for a SAFE in the MFN SAFE's own event
   4. `not_converted_in_round` for a note
   5. an undated recorded round after a note gives `check_not_worked_out`, where it raised a `TypeError`
   6. a duplicate lot's words name its event
   7. an unknown holder's words are ledger-02's
   8. a plan's total going down gives both totals
   9. a recorded round's `plan_shares_reserved` below the plan's total is refused
   10. a recorded line with no lot id is checked about its default lot, where it raised a `KeyError`
   - **And:** `check_not_worked_out` where its check refused. One more gap the fuzz found: `dollars` rounded an exact half cent to the even cent, where amounts round half up (E10). The engine has always rounded half up. It has its own test.
   - **Also brought to the rules agreed since 11h:** 11i0's words, `no_authorized` only with a company record, and the round worked out only when there's something to compare (L14, New).
4. **One set of words** where no case fixes them, settled one way or the other. Each change came from a difference in the fuzz, except three I made on reading the reference (below):
   - **The engine took the reference's,** where they're its implementation of the words agreed in 11g:
     - "at some price within…" for a conversion's or the pool's count
     - the pool on whole shares at a band end
     - "On its first closing alone" for an earlier series' conversion price
     - "the later closings are why" when there are several
     - "counting its later closing's $X within 90 days of its first"
     - a conversion price the record doesn't give: "isn't recorded as changing", never rounding. L14 has this now, New: only a price the record writes has rounding of its own.
     - **Number formats:** a price worked out to the cent when that's exact, else to six places; within rounding, exact when it ends within ten places, else to ten.
   - **The reference took the engine's:**
     - a note's conversion named as 11h's note warnings name one, "its note note-n1", its amount "of principal and interest"
     - "leaves it at" for a series the round doesn't adjust
5. **The docs:**
   - **L14,** New: the round is worked out only when there's something to compare; when it can't be worked out, what's still checked; a band end that doesn't work out stands at the stated price; and a conversion price the record doesn't give.
   - **L15:** `check_not_worked_out`, its event, subject and words, New. The words no case gives, New. How numbers are written.
   - **The engine README:** the check, and the five codes under `LedgerWarningCode`.
   - **`notes/release-1.1.0.md`,** and **`CLAUDE.md`'s** line.

## Look at first

1. **The order of the work.** The engine's check was written first, from the docs and the cases' words, and committed (`f738463`) before I read the reference's check. Reading it, I saw three places where the engine strayed from L14. I fixed them only after the fuzz showed each one:
   - a conversion price the record doesn't give, counted as within rounding
   - the pool's whole-share words
   - "On its first closing alone" for a conversion price

   The engine's numbers (every count, price and band) were never changed on the reference's account. Every change after `f738463` is to words, number formats, or which branch applies.
2. **`check_not_worked_out`'s "no consistent solution" reason** has no engine test. The engine's round reaches it only through a `NoAnswerError` guard that no input I could build trips. It's tested in the reference, which reaches its own version.
3. **Every ledger-04 and ledger-05 result matches exactly,** words included. Their last tables are Millrace's and each edge case's, with prices to six places where `price_places` is given.

## The fuzz

11h's fuzz, run again, now with a recorded round's check compared too: its four codes and `check_not_worked_out`, each by its event and subject, its words, and `within_rounding`.

**What it covered:**
- **The seven events the reference reads,** as in 11h: `issue` 8,499, `plan_increase` 6,787, `grant_options` 8,615, `safes` 4,294, `notes` 4,221, `recorded_round` 4,184, `later_closing` 1,654.
- **New since 11h:**
  - recorded purchases and conversions with no lot id, since the reference no longer raises on them
  - pool targets
  - prices written to two, four and six places
  - more term-sheet pre-moneys
- **As before:**
  - later closings, some more than 90 days on
  - series with broad-based anti-dilution
  - series of their own, given in full or named by id
  - SAFEs with and without caps and discounts, and notes
  - one refusal put in about one ledger in ten

**How many:** 4,000 ledgers, 2,000 each from seeds 1 and 2.
- **Built by both:** 3,626, comparing 34,346 tables.
- **Refused by both:** 373, every one on the same event in the same words.
- **The check's warnings on the tables compared,** the engine's:
  - `recorded_differs` 10,705
  - `conversion_preference_above_price` 1,557
  - `conversion_price_without_anti_dilution` 204
  - `later_closing_past_90_days` 37
  - `check_not_worked_out` 103
- **Differences:** 2,124 ledgers agree in everything, and 1,876 differ in something.

**Every cap table, movement and pool change agrees,** in all 34,346 tables. So does every check warning's code, event, subject, words and `within_rounding`, but in the two rounds below. What differs:

1. **11h's word choices in L23,** which the reference still words its own way (open question 1):
   - `over_pool` with no plan: 3,661
   - `over_authorized` for a series: 1,095
   - `over_authorized` for common: 913
   - `over_pool` on stock issued under the plan: 200
2. **Two rounds where 11b's round at a stated price refuses and the reference works it out:** #26 and #579 in seed 2.
   - **The round:** each converts a SAFE at its cap that was issued before the series the round adjusts, so it counts in that series' A. Its Company Capitalization counts a SAFE converting at its discount beside it, so its cap price moves with the round's price.
   - **The engine:** 11b's round refuses that (R25's `discounted_conversion_in_anti_dilution_a`: from a pre-money its price would be a quadratic's root), so the engine gives `check_not_worked_out`.
   - **The reference** refuses only a conversion that's itself at its discount. So it checks the round, giving 11 `recorded_differs` and 6 `conversion_preference_above_price`.
   - "Additions only" keeps 11b's rule, so the engine stays as it is. Open question 2 is about the warning's words for it.
3. **One ledger took the reference more than 20 seconds** (#793, seed 1), the fuzz's limit for one. The engine built it, and it wasn't compared.

**What the fuzz found along the way, and what changed for it.** Each was a difference in an earlier run, fixed where L14, L15 or E10 settles it, and gone in the run above:
- **In the engine:**
  - **A conversion price the record doesn't give,** taken as within rounding: now never rounding (L14).
  - **The pool's whole-share words** at a band end.
  - **"On its first closing alone"** for an earlier series' conversion price, and "the later closings are why".
  - **"Counting … within 90 days of its first",** and "at some price within…".
  - **Number formats:** "$0.384930", not "$0.38493"; exact values within ten places.
  - **A whole amount** held a hair off whole at 40 digits, written with cents.
  - **An exact half cent** held a hair under at 40 digits, a cent low: now through `toCents`, as 1.0 fixed it for payouts.
- **In the reference:**
  - **A note's conversion** named as the engine and 11h's note warnings name one.
  - **"Leaves it at"** for a series the round doesn't adjust.
  - **An exact half cent** rounded to the even cent by Python's `round`: now half up (E10), with its test.

## How to check it by behavior

1. **Run what CI runs:**

   ```bash
   pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference
   ```

   I got:
   - 4,294 engine tests, 312 of them `ledger.test.ts`'s
   - 836 page tests
   - 2,115 fund tests, 13 skipped
   - 838 fund page tests
   - the reference's 134 unit tests, 13 of them `test_ledger_fixes.py`'s, and 88 cases matching it
   - the fund reference's 125 unit tests, and its 41 cases
   - `git status --short cases/` empty after regenerating
2. **The ledger's tests:**

   ```bash
   pnpm --filter spillpoint exec vitest run test/ledger.test.ts
   ```

   - "ledger-04, Millrace recorded as issued": its 10 tables, its eight within-rounding differences, and its last table, Millrace's.
   - "ledger-05, the checks": its three bases, each ending on its edge case's table, and its twelve fixtures.
   - "a recorded round whose check can't be worked out": each reason.
   - "11i0's words on a conversion off only within the price's rounding".
3. **The reference's fixes:**

   ```bash
   python3 -m unittest reference/tests/test_ledger_fixes.py
   ```

4. **Regenerating every case changes nothing:**

   ```bash
   python3 reference/generate.py && git status --short cases/
   ```

5. **The fuzz,** about four minutes a seed:

   ```bash
   python3 scripts/ledger-fuzz.py --seed 1 --count 2000 --out local/ledger-fuzz-1.jsonl
   ```

   ```bash
   node scripts/ledger-fuzz.ts local/ledger-fuzz-1.jsonl
   ```

## Assumptions, New (11i)

- **L14:**
  - the round is worked out only when there's something to compare with it
  - when it can't be worked out, only its purchases and a conversion price recorded without anti-dilution are checked
  - a band end that doesn't work out stands at the stated price
  - a conversion price the record doesn't give is never within rounding
- **L15:**
  - `check_not_worked_out`, its event (the round), subject (its series), reasons and words
  - the words no case gives, as above
  - how numbers are written in the words

## Open questions, answered (Jordan, 11i review)

Both are answered, (a) each, in the third commit (above).

1. **11h's word choices in L23,** which the reference still words its own way, and the fuzz still reports:
   - `over_pool` with no plan
   - `over_authorized`'s count
   - `over_pool` on stock issued under the plan

   They aren't among the gaps you listed, so I left them.
   - **(a)** Bring the reference to L23's words.
   - **(b)** Leave them.

   I'd take (a), as a few lines and their tests, so the fuzz reports nothing that's known.
2. **`check_not_worked_out`'s R25 words, for a cap conversion counted in A** whose cap price moves with the round's price. That's the fuzz's two rounds. 11b's round refuses it as `discounted_conversion_in_anti_dilution_a`, and the warning then says "a SAFE or note in it converts at its discount and counts in a series' anti-dilution A". For these two, the SAFE in A converts at its cap.
   - **(a)** Word it for both: "a SAFE or note in it counts in a series' anti-dilution A at a price that moves with the round's, in a round that adjusts that series, which spillpoint doesn't work out at a stated price (R25)". One line, and the tests' words.
   - **(b)** Leave it, since it's the refusal 11b named.

   I'd take (a). Which rounds are refused isn't in question here, since that's 11b's rule and stays.

## Next

11j, the file and the Ledger tab. I'm stopping here.
