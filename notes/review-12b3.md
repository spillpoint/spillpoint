# Review: 12b3 (an import's history: the refusals, and every OCF case)

Branch `12b3-history-refusals`, from main at `a60997d` (#180 merged, no PR open). The last cases step of an OCF import that keeps its history (`notes/plan-ocf-history.md`, section 8). After it merges, the lock goes back on for 12c1.
- **The lock is lifted, by you, for this step.** Before writing anything under `cases/`, `grep -c 'Edit(cases' .claude/settings.json` printed 0, and again before the second batch of files.
- **Under `cases/`:** two new folders, `cases/history-04-refused` and `cases/history-05-every-ocf-case`, and no other case changes. Regenerating every case gives byte-identical files (below). It needs the cases label.
- **Your local change to `.claude/settings.json`** isn't committed. No change to `.github/workflows/` or `.claude/`.
- **No engine or page code changed.**

## Second commit: your answers, and readOcf's transfer gap

**Your answers:**
1. **`several_plans`** stays on the second plan's adoption.
2. **Two refusals' words** are yours, as written:
   - `plan_returns_mixed`: "… and none goes back to its pool, though the options tx-16 cancelled did, …"
   - `named_before_retraction`: "… and spillpoint's ledger leaves out a retracted security only when nothing named it before its retraction (O24)."

**The gap:** `readOcf` read a transfer whose results didn't add up, losing or making shares without a word.
- **The rule, O5 (New, 12b3):** a stock transfer's results and balance add up to its shares and stay in its class, and a SAFE's or note's add up to its amount. Otherwise the package is refused, `quantities_dont_reconcile`, as a reissuance that doesn't add up is.
- **What stays unchecked:** an exercise's and a conversion's results, since a net exercise delivers fewer shares than it exercises.
- **Where the change goes:** it's engine work for 12c1, beside `readOcfLedger`, and the plan's 12c1 says so. 1.1.0 isn't cut again.

**`cases/history-06-transfers-refused`, new:** the three cases, each one change to case 12's package that `readOcf` refuses from 12c1, with its words. No `read.json`.
- **`stock-transfer-short`:** history-04's former `results-dont-add-up`. 300,000 moved, the result 250,000.
- **`stock-transfer-into-another-class`:** the same transfer, its result in Common Stock.
- **`safe-transfer-short`:** a $100,000 SAFE transferred whole, its result $90,000.

**Where they sit, and how the runners leave them out until 12c1:** a `history-` folder, which every case runner leaves out today (C22): the engine's (`cases.test.ts` and `support/cases.ts`), the page's round cases, and `generate.py`. 12c1's history test reads every `history-` folder: here, `readOcf` and `readOcfLedger` each refuse each package. So 12c1 changes nothing under `cases/`: it changes `readOcf`, and its own test reads this folder. An `ocf-` folder would have needed 12c1 to drop a line excluding it from the OCF runner, and C16's one-file fixtures can't change a transaction already in the package, as these three do.

**history-04:**
- **The transfer fixture is out.** In its place is `net-exercise`: Employee E exercises 50,000 options and, as a net exercise, receives 30,000 common. `readOcf` reads it, since an exercise's results stay unchecked, and the history refuses it, `results_dont_add_up` on tx-17.
- **`results_dont_add_up` stays in O27** for what `readOcf` still reads: an exercise whose results aren't its quantity of common, as a net exercise's, or a warrant's exercise into another class. A transfer's are `readOcf`'s to refuse (O5, O23 and O27 say so).

**history-05** lists the three new packages as `readOcf`'s refusals: 70 entries, 40 of them `readOcf`'s.

**Checked as before:**
- **`readOcf` on this branch reads all 23 history-04 and history-06 packages,** each rebuilt from its own fixture file. history-06's three are the gap. The net exercise's history reads up to tx-17, its earlier dates differing only as history-01's do.
- **What the gap does today:** on this branch, `readOcf` gives Fund U 250,000 Seed, then 300,000 common, then a $90,000 SAFE, with no note.
- **No new schema failures.**
- **No forbidden word** in any refusal's words, which the tests hold.

**Tests:**
- **`reference/tests/test_history.py`,** 12 tests, one of them new: history-06's three are `readOcf`'s refusals, each `quantities_dont_reconcile` on its transfer, its words naming it first, and history-05 listing each.
- **`cases.test.ts`:** lists the six folders.

**Also changed:**
- **`docs/SPEC.md`:** case 6, and case 5's count.
- **`docs/ASSUMPTIONS.md`:**
  - O5's transfer rule
  - O23's transfer lines
  - O27's `results_dont_add_up`
  - C22's form for a case of `readOcf`'s refusals
- **`notes/plan-ocf-history.md`:** 12c1's `readOcf` change.
- **`CLAUDE.md`.**

**Regenerated:**
- **`generate.py`** wrote its 88 cases, unchanged.
- **`history.py`** wrote `history-02-millrace`, unchanged.
- **`git status`:** clean under `cases/` once committed (below).

## What changed

1. **`cases/history-04-refused`,** worked by hand: 20 fixtures, one for each `HistoryRefusal` term but the last two (O27), each one change to case 12's package.
   - **`expected.json`:** for each fixture, `refused`: its term, the OCF id it's on, that date, and its words.
   - **`DERIVATION.md`** walks each.
   - **No `read.json`:** a refusal has no reading.
2. **`cases/history-05-every-ocf-case`,** worked by hand: what each of the 67 OCF cases and fixtures gives.
   - **Read, 9:** the six locked cases in OCF, Millrace's and Quillfern's packages, and ocf-13's note beside Quillfern's history.
   - **Refused, 21:** at Larkspur's consolidation, `consolidation` on tx-24, Apr 1, 2024: Larkspur and its 20 fixtures `readOcf` reads.
   - **`readOcf`'s own refusal, 37:** ocf-03's, each as ocf-03's `expected.json` has it.
3. **`docs/ASSUMPTIONS.md`:**
   - **12b2's lines agreed:** O22, O23, O25, O26, O28 and C22's, and `plan-no-behavior-nothing-cancelled`'s fill.
   - **C16's line** (your answer 5): the OCF cases' packages aren't all valid OCF 1.2.0, on purpose, naming what case 11's and case 12's lack.
   - **New (12b3):**
     - in O27, what each refusal is on
     - in C22, the refusal case's form and the every-case list's
4. **`docs/SPEC.md`:** cases 4 and 5 under "An import's history". **`CLAUDE.md`:** "Where things stand".
5. **Tests:**
   - **`reference/tests/test_history.py`:** two new tests, 11 in all:
     - history-04 has one fixture for each of the twenty terms, each refusal's words starting with its OCF id, giving its date, and using none of L15's forbidden words
     - history-05 names every OCF case and fixture once, with ocf-03's refusals as its own case has them, and Millrace's and Quillfern's event counts as history-02 and history-01 have them
   - **`packages/engine/test/cases.test.ts`:** lists the five folders, `read.json` required only where a case reads a package.

## What to look at first

1. **The words of the 20 refusals,** which are new: `expected.json`, or the derivation by term. Each follows the plan's example:
   - the OCF id, its date and what it does
   - then what spillpoint's ledger holds
   - the rule in brackets

   For example: "tx-r1, on Jan 10, 2023, transfers 50,000 of Employee D's options to Trust V, and spillpoint's ledger doesn't hold a transfer of options (L9)." None uses "must", "invalid", "illegal" or "you should".
2. **What four refusals are on** (O27, New). O27 says the first thing by date the history can't hold, but four aren't plainly one transaction:
   - **`several_plans`:** on the second plan's adoption, named by the plan's id and dated as its adoption is. The ledger holds one plan until then.
   - **`plan_returns_mixed`:** on the first cancellation, by date, whose shares aren't all returned, the plan having returned another's.
   - **`round_unclear`:** on the Financing, dated by its first issuance.
   - **`no_round_price`:** on the purchase whose price differs.
3. **Larkspur is refused at its consolidation,** not its RSU, transfer of options or stock conversion as the plan guessed.
   - **The two lots:** `sec-b3` is the result of A's transfer to B, a lot of its own. `sec-b4` is the balance of a repurchase from `sec-b2`, which is B's `sec-b1` reissued after the split, so it stays in lot `sec-b1`. Two lots, so the consolidation on Apr 1, 2024 is refused.
   - **Why it's the first:** it comes before the RSU (Jun 1, 2024), the transfer of options (Jul 1, 2024), the second plan's adoption (Jan 1, 2025) and the stock conversion (Mar 1, 2025).
   - **Before it, the history reads.** I wrote it by hand and checked it against `readOcf` by date.

## How I checked each

**history-04, each refusal,** before writing its result:
- **`readOcf` reads its package,** so the refusal is the history's, not `readOcf`'s. All 20 do.
- **The history up to the refused date reads:** history-01's ledger, with what the fixture adds before that date, against `readOcf` on the package cut at each earlier transaction date.
  - **Every date is the same** but the base's 4, as history-01's differ (the plan's reserve before Oct 1, 2021, and D's retracted stock as of Mar 1, 2021).
  - **Three fixtures differ beyond those,** each by what a note names:
    - `several-plans`: the second plan's reserve before its adoption
    - `several-common-classes`: Class B Common, which `readOcf` lists from the start
    - `named-before-retraction`: D's stock until its retraction
- **The engine's own refusals:** the engine's locked ledger refuses three of them in its own words:
  - "Common Stock can't be split with shares reserved under the plan … (L10)"
  - "2,500,000 is below the plan's 3,000,000 reserved … (L4)"
  - "opt-d1 is a grant of options: transferring options isn't modeled (L9)"
- **`readOcf`'s own refusal:** for `outstanding-terms`, it refuses the package cut at the SAFE's issuance, while it's outstanding ("safe-s1 has an exit multiple of 2/1 …").

**history-05:**
- **Larkspur:** checked as above. Every date before Apr 1, 2024 differs only by the two plans' reserves before their adoptions and Investor Y's retracted stock on Mar 1, 2024.
- **Larkspur's 20 fixtures `readOcf` reads:** their additions are set aside, or dated after the consolidation (ocf-04's, Jun 15, 2025), or the OCF 1.0 manifest, which differs only in its version.
- **ocf-03's 37:** `readOcf` refuses each as ocf-03's `expected.json` says.
- **The six locked cases:** each read into a ledger by hand and checked by date and as of its date. Every date is the same but those before a plan's adoption, and in ocf-10 common before its first issuance.
- **ocf-13's note:** checked as history-03's fixtures were.

I checked all of it through scripts in my scratchpad, not committed, and again from the committed files: each history-04 package rebuilt from its own fixture file and read by `readOcf`, its terms the twenty, and history-05's packages every OCF case and fixture.

## Against OCF 1.2.0's schemas

Each history-04 package was checked locally against OCF 1.2.0's schemas, as 12b2's were. Beyond case 12's own three failures, now in C16:
- **`consolidation`:** `TX_STOCK_CONSOLIDATION` isn't an object type in OCF 1.2.0. `readOcf` reads one from a newer package, as Larkspur's has, and the history refuses one of several lots, so it's here.
- **`round-unclear`:** its Financings file's manifest entry has no MD5, as none of the base's entries have.

One fault of my own, which I fixed: `conversion-outside-a-round`'s conversion lacked `reason_text`, which OCF 1.2.0 requires on a convertible conversion. It has one now. history-05 adds no package.

## How to check it by behavior

1. **Regenerating every case changes nothing that's locked:**

   ```bash
   python3 reference/generate.py && python3 reference/history.py && git status --short cases/
   ```

   I got:
   - **`generate.py`** wrote its 88 cases, leaving out the five `history-` folders.
   - **`history.py`** wrote `history-02-millrace`, unchanged.
   - **`git status`** under `cases/` lists only the two new folders. `git diff --stat -- cases/` is empty.
2. **Run what CI runs:**

   ```bash
   pnpm install --frozen-lockfile && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference
   ```

   I got:
   - **The engine:** 4,494 tests, 2 of them new, the two folders' files.
   - **The fund engine:** 2,115, 13 skipped as before.
   - **The page:** 1,059.
   - **The fund page:** 838.
   - **The reference:** its 157 unit tests, 2 of them new, and its 88 cases matching it.
   - **The fund reference:** its 125, and its 41 cases.
3. **Re-derive:** each refusal from its fixture and O27, and Larkspur's lots from its transactions (history-05's derivation).

## Assumptions added, each New (12b3)

- **O27:** what each refusal is on, the four above, `several_common_classes` on the second common class's first issuance, and `named_before_retraction` on the retraction.
- **C22:** a refusal case, `expected.json`'s `refused` for each fixture and no `read.json`; and the every-case list, `packages`, each `read`, `refused` or `import_refused`.

## Open questions

1. **`several_plans` on the second plan's adoption,** not before any event. Until it's adopted, the ledger can hold the first plan's history, and a founder's export with an old successor plan would be refused at its adoption, naming it. Keep it there? I'd keep it.
2. **The words.** Each names its OCF id and date first, as the plan's example does, so a founder can find it in their export. They read plainly, but they're yours to read before the lock goes back on.

## Next

The lock goes back on. 12c1, `readOcfLedger`: the reading, the order and the run-time check, `HistoryRefusal` and the history's note codes in `stable-names.ts`, with every history case exactly, checks 1 and 2 on every one that reads, and `sources` (your answer 2 to 12b1). I'm stopping here.
