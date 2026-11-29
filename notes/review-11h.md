# Review: 11h (the engine's ledger)

Branch `11h-engine-ledger`, from main at `154baf5` (#154 merged).
- **It has three commits of work, and this note:**
  - **The first,** docs only: 11g's third-commit decisions marked agreed, and the rule past the 90 days written into L14, for 11i.
  - **The second** is the engine's ledger, its tests, the README's section, L23, and the local fuzz.
  - **Three commits** change only this note.
  - **The last,** after your 11h review:
    - `no_authorized` only with a company record
    - an amendment that would leave a SAFE with both caps, refused in words that say what to enter
    - two more choices written into L23
    - your answers for 11i

    See "After your 11h review", below.
- **The cases lock is on.** Nothing under `cases/` changes, and no locked case's answer changes.
- **No change to `.github/workflows/` or `.claude/`.**
- **Additions only.** `buildCapTables`, the cap table's shape, `prepare`, `solve`, `payout`, `findBreakpoints`, `paySchedule`, `readOcf` and `readOcx` don't change. `rounds.ts` gains only `export` on what the ledger shares with it, and two helpers lifted out of it unchanged: the option class's name and id, and the warrant class's id.

## After your 11h review, the last commit

1. **`no_authorized` only when the ledger has a `company` record** (your (b); L16 and L23, agreed, Jordan, 11h review).
   - **A company built from rounds,** read as a ledger, gets none.
   - **A ledger with a company record** and no authorized shares gets it once for common and once for each series, as before.
   - **Tests:** one each way on Quillfern, and one over the 41 round cases read as ledgers, none of which gets one.
2. **An `amend_safe` that would leave a SAFE with both caps** is a `LedgerRefusal`, on the amendment's event and the field it gives (R24, L11, L23). Until now it was an `InputError` with no event or field. The words:
   - **A post-money cap given to a SAFE with a pre-money cap:** "safe-s1 has a pre-money cap of $4,000,000, and a SAFE has one cap or the other (R24). To replace it, give pre_money_cap: null in the same amendment (L11)." The field is `post_money_cap`.
   - **The other way round:** "safe-s1 has a post-money cap of $10,000,000, and a SAFE has one cap or the other (R24). To replace it, give post_money_cap: null in the same amendment (L11)." The field is `pre_money_cap`.
   - **Both caps given in one amendment,** which you didn't ask about but is the same mistake: "the amendment gives safe-s1 a post-money cap and a pre-money cap, and a SAFE has one cap or the other (R24). Give the one it takes, and the other as null (L11)." The field is null, since it's about the amendment as a whole.
   - **Tests:** each of the three, and the amendment that gives the old cap as null, which replaces it.
3. **Two choices written into L23,** with a test each:
   - **A SAFE in the same `safes` event as an MFN SAFE** isn't a later SAFE, so it gives no `mfn_later_terms`.
   - **A repricing to the strike the lot already has** moves nothing: no movement lines.
4. **Unchanged:** every other table, warning and refusal. `ledger.test.ts` has 276 tests now, the 272 and these four. The fuzz's engine side, run again on the same 4,000 ledgers, gives the same counts in every kind. They always have a company record, and no `amend_safe` or `reprice`.

**What CI runs** (`pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference`), on this commit:
- 4,258 engine tests: the 4,254 before, and four new
- 836 page tests
- 2,115 fund tests, 13 skipped
- 838 fund page tests
- the reference's 121 unit tests, and 88 cases matching it
- the fund reference's 125 unit tests, and its 41 cases
- `git status --short cases/` empty

### For 11i (Jordan, 11h review)

- **A recorded round whose check can't be worked out** (open question 2, your (a)) builds from what's entered. It gets a warning of its own code, on the round and about its series, saying the check isn't worked out and why: R25's discounted conversion counted in a series' A, or no consistent solution.
- **An undated recorded round that converts a note** gets the same warning, since the note's interest needs the round's date.
- **The reference's gaps** (open question 3): 11i fixes all of them, yours and mine, and regenerating every case changes nothing. You said nine. As I list them here I count ten, with each of the three refusal wordings counted on its own, so here is every one, for 11i to fix:
  1. `over_pool`'s subject, null for a grant with no lot id (L3, L15: the default lot id)
  2. a holder's second line in one event with no lot id, named as the first and refused as a duplicate (L3: `:2`)
  3. no `mfn_later_terms`, since it drops the MFN mark
  4. no `not_converted_in_round` for a note (L13, L15)
  5. a `TypeError` on an undated recorded round when a note was issued before it (which the warning above now covers)
  6. a duplicate lot's words, which lack "from <event>" (ledger-02's words)
  7. an unknown holder's words, "unknown holder nobody" (ledger-02's: "nobody isn't one of the ledger's holders (L1)")
  8. a plan's total going down, whose words lack the two totals (ledger-02's words)
  9. a recorded round's `plan_shares_reserved` below the plan's total, which it builds and L4 refuses
  10. a `KeyError` in its check on a recorded purchase or conversion with no lot id
- **11i's runner** drops `locked_case` and `price_places` from ledger-04's and ledger-05's inputs before `buildLedger` reads them. `buildLedger` reads only a ledger's own fields, and `case` and `description`.

## Your corrected split, as built

- **11h reads `recorded_round` and `later_closing` as entered:**
  - the table built from what's recorded (L13)
  - a later closing's purchases as more of its round's series (L12)
  - their refusals: pay-to-play in a recorded round, a SAFE or note that isn't outstanding, and a later closing of an event that isn't a recorded round
- **`not_converted_in_round` and `worked_out_round` are here.**
- **The check is 11i's:** `recorded_differs`, `conversion_preference_above_price`, `conversion_price_without_anti_dilution` and `later_closing_past_90_days`.
- **The filter is in one place,** `packages/engine/test/support/ledger.ts`, `CHECK_CODES_11I`, with a comment that 11i removes it. ledger-01 to ledger-03's warnings are compared without those four codes. Everything else is compared exactly: tables, movements, pool changes, refusals with their words, and every other warning's words.
- **ledger-04 and ledger-05 stay out of the runner** until 11i.

## Agreed, marked (Jordan, 11g review), the first commit

- **L14:** a pool counted on whole shares, with its words and how the whole-share count is taken.
- **L12:** an undated later closing counts as within the 90 days.
- **L15:** `later_closing_past_90_days`, its code, subject and words.

**L14's new rule, for 11i** (Jordan, 11h): past the 90 days, the recorded conversion price is checked on the closings within them alone. The pre-money and the pool are still worked out on the whole round, with the whole round's adjustment shares in the post: $11,999,999.73 in `later-closing-past-90-days`, where the first closing's adjustment alone would give $11,899,520.06. I took the $11,899,520.06 from your message and didn't work it out again.

## What changed, the second commit

1. **The engine,** `packages/engine/src/ledger.ts`:
   - **`buildLedger(ledger)`:** after each event, its `capTable` (L21), its `details`, its `movements` (L22), its `poolChange` and its `warnings` (L15).
     - **Today's events** go through `buildCapTables`' own handlers, on the same `Company`, so their tables and details are the ones `buildCapTables` gives.
     - **The ledger keeps beside it** each lot (L3) and the plan's reserve (L4). The table's pool is the reserve less what's drawn on it, and 0 when grants go past it.
   - **`ledgerAsOf(ledger, date)`:** the table as of a date (L2), grants past their expiry out (L18), with `grant_past_expiry` and `note_past_maturity`.
   - **`LedgerRefusal`** (`errors.ts`): `event`, `field`, `path`, and the message in the engine's words.
   - **`LEDGER_WARNING_CODES`** (`stable-names.ts`): the 10 codes 11h raises. 11i adds the check's four.
2. **The tests:**
   - **`test/ledger.test.ts`,** 272 tests:
     - ledger-01's 18 tables
     - Quillfern's last table against edge-25 and ocf-12's import
     - ledger-02's 29 refusals
     - ledger-03's 16 fixtures
     - the table as of a date
     - the 41 round cases as ledgers, and the 148 splits
     - each choice in L23
     - the words test
   - **`test/support/ledger.ts`:** C21's fixture steps, and C21's comparison.
   - **`public-shapes.test.ts`:** every ledger table and as-of table has exactly its type's fields.
   - **`api.test.ts`** pins `buildLedger`, `ledgerAsOf` and `LedgerRefusal`.
   - **`stable-names.test.ts`** holds `LEDGER_WARNING_CODES` to the README's new list.
   - **`readme.test.ts`** expects six worked examples.
3. **The engine README:**
   - "A company's ledger *(1.1.0)*", with a worked example the README test runs
   - two API rows
   - `LedgerRefusal` under Errors
   - `LedgerWarningCode` under Stable from 1.0
4. **The docs:**
   - **L23,** New: what the engine settles that L1 to L22 leave open (below).
   - **C21's runner sentence**, for 11h and 11i.
   - **`notes/release-1.1.0.md`:** the ledger as Added item 2, and the new stable list.
   - **`CLAUDE.md`'s "Where things stand":** 11h's line.
5. **The fuzz,** `scripts/ledger-fuzz.py` and `scripts/ledger-fuzz.ts`. Local only: CI doesn't run them, and their output goes in `local/` (below).

## Look at first

1. **ledger-04 found a rule L13 doesn't state, and the engine follows it.** Millrace's recorded Seed gives `seed_safes` in full on Priya's conversion, then names it by its id on Marcus's. My first build refused that, so I made the engine read it, and L23 says so. I found it by building ledger-04's and ledger-05's tables as entered, locally, outside the runner. With that, they all match:
   - **ledger-04:** all 10 tables, movements and pool changes
   - **ledger-05's three bases:** all 14
   - **ledger-05's fixtures:** the tables all 12 put their warnings on

   So 11i should have only the check to build.
2. **Default lot ids count a holder's lines with no id given** (L23). The first such line is `<event>:<holder>` even after a line with an id, and the second is `:2`. My first build counted every line, given an id or not. The fuzz showed that names a lone default line `:2`, so I changed it.
3. **`no_authorized` without a company record.** Answered, your (b): it's given only with a company record (above, "After your 11h review").

## The fuzz

`python3 scripts/ledger-fuzz.py` writes random ledgers, each with what the reference's `build_ledger` gives for it. `node scripts/ledger-fuzz.ts` runs `buildLedger` on each and compares every table, movement, pool change and warning (code, event and subject, and the words where those match) and every refusal, leaving out the four codes that are 11i's.

**What it covered:**
- **Events:** the seven the reference reads, and nothing else, as you asked: `issue` (8,452, some `under_plan`), `plan_increase` (6,616), `grant_options` (8,547), `safes` (4,214, some marked MFN, some with no cap and no discount), `notes` (4,222, some with a maturity), `recorded_round` (4,287) and `later_closing` (1,611).
- **Most of what those events can carry:**
  - lots given and left out, and a holder's second line in one event
  - undated events
  - grants beyond the pool, with and without a plan
  - a series of its own, given in full or named by its id
  - seniority listing those series or leaving them out
  - `plan_shares_reserved` and `conversion_prices`
  - authorized shares on the company and on a series, or none
- **About one ledger in ten has one refusal put in:**
  - a date out of order
  - an event before the incorporation
  - a later closing of an event that isn't a recorded round
  - a plan's total going down, or a `plan_increase` with no plan
  - a lot id used twice
  - an unknown holder
- **Not covered:** `start`, `issue_percent`, `create_pool`, `issue_warrants`, `priced_round`, `exercise`, `cancel`, `reprice`, `repurchase`, `transfer`, `split`, `end_convertible` and `amend_safe`, which the reference doesn't read. Those are left to your replay. The cases (ledger-01 to ledger-03, the round cases and the splits) and L23's tests are what 11h has for them.
- **A lot id on every recorded purchase and conversion.** The reference's check reads a lot wherever a count differs, and raises `KeyError: 'lot'` on a line with none, where L3 gives a default (`check_recorded_round`'s `b["lot"]` and `c["lot"]`). That's a gap in 11i's check, so the generator always gives one there.

**How many:** 4,000 ledgers, 2,000 each from seeds 1 and 2.
- **Built by both:** 3,172, comparing 29,306 tables.
- **Refused by both:** 359.
- **The rest** are the reference failing where the engine builds (below).
- **Differences:** 917 ledgers agree in everything; 3,083 differ in something.

**Every cap table, every movement and every pool change agrees,** in all 29,306 tables. Every difference is in a warning, a refusal, or a ledger the reference can't build. Each is one of these:

**Your five gaps in the reference.** The engine follows L3, L13 and L15:
- **`over_pool`'s subject,** null in the reference for a grant with no lot id, the default id in the engine: 3,186 warnings.
- **A holder's second line in one event with no lot id:** in 376 ledgers the reference names it as the first, `<event>:<holder>`, and refuses it as a duplicate where the engine builds. In 26 more, both refuse, the reference there and the engine on the refusal put in later.
- **No `mfn_later_terms`:** 321 warnings.
- **No `not_converted_in_round` for a note:** 571 warnings.
- **A `TypeError` on an undated recorded round after a note:** 42 ledgers the engine builds. In 3 more, both refuse, the engine on the refusal put in.

**Gaps in the reference I found.** The engine follows ledger-02's words and L4:
- **A duplicate lot's words** lack "from <event>": 64 refusals.
- **An unknown holder's words** are "unknown holder nobody", where ledger-02 has "nobody isn't one of the ledger's holders (L1)": 50 refusals.
- **A plan's total going down:** its words lack the two totals, "1,500,000 is below the plan's 2,000,000 reserved": 21 refusals.
- **A recorded round's `plan_shares_reserved` below the plan's total:** the reference builds it, and the engine refuses it under L4, as it refuses a `plan_increase`: 2 ledgers (#326 and #1376, seed 1).
- **The `KeyError` on a recorded line with no lot,** above.

**The engine's own choices,** in L23, where no case fixes the words:
- **`over_pool` with no plan** says "the pool had left" and "An increase to the pool". The reference says "the plan" with no plan: 3,031 warnings.
- **`over_authorized` for common** names only what its count includes. The reference always says "counting options, the pool and preferred as converted", also when there are none, and leaves out warrants when there are some: 757 warnings.
- **`over_authorized` for a series:** "…'s 5,100,000 shares, counting warrants for it, are more than… enough of each series for every share issued in it". The reference has "…'s 5,100,000 shares outstanding are more than… enough of a series for every share issued": 985 warnings.
- **`over_pool` for stock issued `under_plan`** beyond what's left: the engine warns, and the reference doesn't. The pool and the tables agree either way: 167 warnings.
- **No `safe_without_cap_or_discount` for a SAFE marked MFN:** given by the reference, which drops the mark: 157 warnings.

**The check's, which is 11i's.** The reference works out every recorded round, and the engine doesn't yet:
- **47 ledgers the reference refuses:** in 46, working the round out at its stated price hits `discounted_conversion_in_anti_dilution_a` (R25). In 1 (#1297, seed 2) it finds no consistent solution. The engine builds each from what's entered (open question 2).
- **3 ledgers took the reference more than 20 seconds,** the fuzz's limit for one ledger. The engine built each, and they weren't compared.

**Nothing else differs.** The comparison files anything its known kinds don't explain under "other". The only entries there are the three timeouts and #1297's check, both above.

## How to check it by behavior

1. **Run what CI runs:**

   ```bash
   pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference
   ```

   I got, on the second commit:
   - 4,254 engine tests, 272 of them `ledger.test.ts`'s
   - 836 page tests
   - 2,115 fund tests, 13 skipped
   - 838 fund page tests
   - the reference's 121 unit tests, and 88 cases matching it: the 86 exit and round cases, ledger-04 and ledger-05
   - the fund reference's 125 unit tests, and its 41 cases
   - `git status --short cases/` empty
2. **The ledger's own tests,** by name:

   ```bash
   pnpm --filter spillpoint exec vitest run test/ledger.test.ts
   ```

   - **"ledger-01, Quillfern's ledger":** each of the 18 events' table, movements, pool change and warnings. Its last table is edge-25's, and ocf-12's import.
   - **"ledger-02, its refusals":** each of the 29, on its event and field, in its words.
   - **"ledger-03, its warnings":** each of the 16 fixtures, its warnings and the tables it lists, as of 2025-12-31 for `grant-past-expiry` and `note-past-maturity`.
   - **"every round case read as a ledger":** the 41 cases and 148 splits.
3. **The fuzz,** about four minutes a seed:

   ```bash
   python3 scripts/ledger-fuzz.py --seed 1 --count 2000 --out local/ledger-fuzz-1.jsonl
   ```

   ```bash
   node scripts/ledger-fuzz.ts local/ledger-fuzz-1.jsonl
   ```

4. **The README's example** prints each event's pool and lots. Ben's 1,200,000-option grant is 200,000 past the plan's 1,000,000, so it's recorded with `over_pool` and the pool shows 0. The table as of Dec 31, 2023 runs to the grant.

## Assumptions, New (11h): L23

- **A worked-out round's lots:**
  - each investor's new shares are `<event>:<holder>`, and a conversion is `<event>:<SAFE or note id>`
  - under pay-to-play, the common a holder gets is its next line, `:2` beside its new shares
  - pay-to-play's conversion takes the holder's lots of the series earliest first
- **A worked-out round's pool:** with a top-up, the pool is what the round sets, and the plan's reserve rises to it, covering any shortfall. With none, the pool and any shortfall stay as they were.
- **Default lot ids** count only a holder's lines with no id given (above). A recorded round's conversion with no lot is `<event>:<SAFE or note id>`.
- **A SAFE or note transferred** moves as two lines.
- **No `safe_without_cap_or_discount`** for a SAFE marked MFN.
- **`over_pool` for stock issued `under_plan`** beyond what's left, in its own words. Without a plan, its words say "the pool".
- **`not_converted_in_round`** for a worked-out round too, and for a note, in its own words.
- **`no_authorized`** only when the ledger has a company record (agreed, Jordan, 11h review).
- **An `amend_safe` that would leave a SAFE with both caps** is refused, in words that say what to enter (agreed, Jordan, 11h review).
- **A SAFE in the same `safes` event as an MFN SAFE** gives no `mfn_later_terms`.
- **A repricing to the strike the lot already has** moves nothing.
- **`over_authorized`'s words** name only what common's count includes; a series has words of its own.
- **`mfn_later_terms`** is one warning for each better later SAFE, listing each term.
- **A grant past its expiry with no plan** leaves the table, its shares not back in the pool.
- **As of a date before any event,** the table is empty and its event null; a ledger refused anywhere is refused as of every date.
- **A split's "shares reserved under the plan"** is anything reserved for the pool. A starting table's reserve is its pool and its options.
- **An exercise of options before any common** makes "Common Stock", id `common`.
- **Refusals no case gives words to:** a SAFE's or note's id used twice; the wrong kind of lot exercised, cancelled, repriced or repurchased; a recorded conversion into another series; `plan_increase` after `create_pool`; a SAFE or note named after it was repaid or cancelled.
- **A recorded round's check fields** are read and not used until 11i.
- **A series of its own named by its id** on a second conversion (look at first, 1).

## Open questions, answered (Jordan, 11h review)

Each answer is with its question, and what it means for 11i is under "For 11i", above.


1. **`no_authorized` on a company built from rounds,** with no company record. Today a file with rounds would open on the Ledger tab (11j) with one `no_authorized` per class, beside its `undated_event`s and `worked_out_round`s.
   - **(a)** Keep it, as L16 reads. This is what's built.
   - **(b)** Give it only when the ledger has a `company` record. A file with rounds then lists only what the plan says it does.

   I'd take (b): the export to OCF, which is why `no_authorized` exists, comes after the founder enters the company, and a file with rounds has no company to enter yet. **Answered: (b),** in the last commit.
2. **A recorded round whose check can't be worked out** (47 ledgers in the fuzz). The reference refuses a recorded round when working it out at its stated price hits `discounted_conversion_in_anti_dilution_a` (R25, R32), or finds no consistent solution. In 11h the engine builds the table from what's entered, since the check is 11i's. In 11i, should that recorded round:
   - **(a)** still build, with no check, or a warning saying the check isn't worked out? I'd take this: the papers govern, and the table exists.
   - **(b)** be refused, as the reference does?

   **Answered: (a),** with a warning of its own code, in 11i.
3. **The reference's gaps** (below, in the fuzz). You said you'd fuzz the other events against your own replay. Do you want the reference's gaps fixed in 11i, which extends the reference for the check anyway, or left as they are? **Answered: fixed, all of them,** in 11i.

## Next

11i: the recorded round's check and `later_closing`'s check, with every ledger-01 to ledger-05 result compared exactly and the filter gone; the check's new warning; the reference's ten gaps; and the runner dropping `locked_case` and `price_places`. I'm stopping here.
