# Review: 11e (the ledger's refusals and warnings)

Branch `11e-ledger-refusals-and-warnings`, from main at `9943393` (#151 merged, no PR open).
- **The cases lock is lifted for this step, by you.** Two new folders, `cases/ledger-02-refused` and `cases/ledger-03-warnings`; nothing else under `cases/` changed. It needs the cases label before CI passes.
- **Your local change to `.claude/settings.json`** isn't committed. No change to `.github/workflows/` or `.claude/` is in this branch.
- **No code changed:** no engine, page or reference file, and no test. The case runners already skip `ledger-` folders (11d), and still do.

## What changed

1. **`cases/ledger-02-refused`:** 29 fixtures, one small change to Quillfern's ledger for each refusal in L1 to L22, the four 11d added among them. Each gives the event it's refused on, the field there, and the engine's words.
2. **`cases/ledger-03-warnings`:** 16 fixtures, one small change for each of L15's 13 warning codes, two more for `recorded_differs` (within the price's rounding, and a conversion), and one for where a preference warning stops. Each gives every warning the changed ledger gives, with its event, subject and exact words, and the tables it still builds.
3. **Each worked by hand in its `DERIVATION.md`.**
4. **`docs/ASSUMPTIONS.md`:**
   - **11d's New rules marked agreed** (Jordan, 11d): L21, L22, and the others marked New in 11d, in L1, L3, L4, L9, L10, L14, L16, L19 and C21.
   - **11e's own additions,** each marked New (11e), below.
   - **C21:** the fixture cases' format.
5. **`docs/SPEC.md`:** the two cases, under "The ledger".
6. **`CLAUDE.md`:** "Where things stand" has 11e, and 11f next.

## What to look at first

1. **The fixture format** (C21, New): as OCX's fixtures (C18), `{base, about, change}`. Its steps work on the ledger:
   - **`set` and `remove`,** by a path that names an event by its id: `events.seed.purchases[0].shares`.
   - **`insert_after`, `replace_event` and `move_after`.**
   - **A step that changes nothing,** or names what isn't there, is an error.

   Each fixture's change is one to four steps.
2. **The refusals' words.** The case pins them, as the engine's own, ending with the rule:
   - "exercises 60,000 of opt-e1, which has 50,000 outstanding (L5)"
   - "Common Stock can't be split with options outstanding and shares reserved under the plan: how they'd adjust in the split isn't modeled (L10)"
   - "the ledger has no plan, so whether opt-e1's cancelled options go back to the pool would be a guess (L4)"

   All 29 are in `ledger-02-refused/DERIVATION.md`, by kind.
3. **The warnings' words,** all of them in `expected.json`, following L15's rule: what was entered, what usually holds, what to record. Some to read:
   - **`over_pool`:** "Employee D's grant of 1,600,000 options is 50,000 more than the plan had left, 1,550,000. A plan increase approved before a grant usually covers it. If there was one, record it."
   - **`recorded_differs`, within rounding:** "Seed Fund T's purchase is recorded as 2,500,100 shares. At $1.20, its $3,000,000 usually buys 2,500,000, rounded down; at a price within half a cent of $1.20, such as $1.199952, it buys 2,500,100. If the purchase agreement states its price more exactly, record that."
   - **`mfn_later_terms`:** "Angel S's SAFE is marked MFN, and Fund U's later SAFE has a higher discount, 25% against its 20%. Under an MFN clause, the holder usually may take a later SAFE's better terms. If Angel S did, record the amendment."
4. **Rules 11e added, each New (11e):**
   - **L1:** naming a SAFE or note no longer outstanding is refused ("safe-s1 is no longer outstanding: it converted in seed").
   - **L4:** `plan_increase`, and a recorded round's `plan_shares_reserved`, need the plan. `create_pool` beside `plan_increase` is refused on the later of the two.
   - **L10:** a split's words list everything that blocks it, in a fixed order. A preferred series' split is refused first, by itself. A lot left with part of a share is the first in issue order.
   - **L12:** a later closing that names an event that isn't a recorded round is refused.
   - **L13:** a conversion's series of its own can give its authorized shares, and ranks in the round's tier when left out of the seniority (R28).
   - **L14:** `within_rounding`'s tolerance is half a unit in the stated price's last written place, or half a cent when it's written to fewer than two places. Without that, a price written "1.2" would allow ±5 cents, and "1" ±50.
   - **L15:** each code's event and subject, and when `mfn_later_terms` applies: a later SAFE, while the MFN one is outstanding, with a higher discount, a lower post-money cap, or a cap where the MFN one has none.
   - **L16:** `over_authorized` is given once, on the event that first takes a class over, and again only after one brings it back within. Without that, Quillfern at 15,000,000 authorized would be warned on every event from the Seed on. A worked-out round's series can give its authorized shares.
5. **Where the fixtures have side effects,** `expected.json` lists every warning, not only the new one:
   - **B1 goes** where its cause does: the SAFE with no discount converts at the round's own price, and a SAFE not converted has no shares.
   - **B2 goes** where nothing records the Seed's conversion price falling: the worked-out Series A.
   - **Fund U's later SAFE,** for the MFN warning, converts in the Seed and gets a preference warning of its own.
   - **`not_converted_in_round`** is given on each round the SAFE stays outstanding through: two.

   B1 is the base's preference warning, on the Seed; B2 its conversion price warning, on the Series A.

## Your tests

1. **ledger-02-refused:** one fixture for each refusal in L1 to L22, the four 11d added among them:
   - a plan's total going down
   - `create_pool` beside the plan
   - a cancellation, and a repurchase of plan stock, with no plan
   - a split with plan shares reserved

   Each gives its event and the engine's words. Each change is placed where nothing before it is refused, and the derivation says why that event is the first.
2. **ledger-03-warnings:** one fixture for each code in L15, each with its event, its subject, its exact words, and the tables it still builds.
3. **Worked by hand.** The case runners still skip `ledger-` folders.
4. **11d's New rules agreed.**

**My own check, not the reference, not committed:** a throwaway model of L1 to L22, in Python with exact fractions. It plays each fixture's change on ledger 01 and gives each refused event, field and words, and each warning's code, event, subject and words, with its tables. All 45 fixtures, and ledger 01 again, agree with the hand-worked `expected.json`. It caught one slip of mine: the SAFE's own series ranks with the Seed under R28, which my first table left out. It's in the derivation now. Re-deriving them independently is yours to arrange, as before.

## How to check it by behavior

1. **Re-derive** from each `DERIVATION.md`: the refusals by kind, and each warning with its numbers.
2. **Nothing else under `cases/` changed:**

   ```bash
   git diff --stat main -- cases/
   ```

   It lists the two new folders only.
3. **Run what CI runs:**

   ```bash
   pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference
   ```

   I got:
   - 3,938 engine tests
   - 836 page tests
   - 2,115 fund tests, 13 skipped
   - 838 fund page tests
   - the reference's 79 unit tests, and all 86 exit and round cases matching it
   - the fund reference's 125 unit tests, and its 41 cases

   Every count is as on main, since the new folders are skipped.

## Assumptions added

- **11d's rules marked agreed** (Jordan, 11d).
- **New (11e):** in L1, L4, L10, L12, L13, L14, L15 and L16 (look-first 4), and C21's fixture cases.

## Decisions for you to check

1. **The fixture format** (look-first 1).
2. **The refusals' and warnings' words** (look-first 2 and 3).
3. **The rules added** (look-first 4), above all `within_rounding`'s half cent and `over_authorized` once per class.

## Next

11f, a recorded round's check: the reference learns the stated-price round and the recorded round's check, with `ledger-04-millrace-recorded`. It lifts the lock again. I'm stopping here.
