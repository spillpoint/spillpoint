# Review: 11o (the 1.1.0 release step)

Branch `11o-release-1-1-0`, from main at `88660a5` (#175 merged, no PR open).
- **The cases lock is on.** Nothing under `cases/` changes, and every case regenerates unchanged.
- **No engine code changed.** Under `packages/engine` there's only the version, the README and two tests.
- **I haven't published, tagged or pushed to main.** You publish 1.0.0 from 27a697f first, then 1.1.0 from this step's merge commit, both once the second gate is met, with the commands below.
- **Marked agreed (your 11n2 review):** P19, and L14's band for a conversion price whose series has no anti-dilution.
- **Two commits:** the step, then your answers to its questions and three things from your review, in the next section.

**CI and permissions:** no change to `.github/workflows/` or `.claude/`. The root `package.json` gains one script, `packed-check`, which CI doesn't run.

## Your answers, and the second commit

**Your answers to 11o's questions:**
1. **The tab's title follows the line, shortened:** `<title>` is now "spillpoint: your cap table and who gets what when the company is sold".
   - **Its test,** `apps/dashboard/test/title-line.test.tsx`, holds the line in all three places: the tab's title, the description with its full stop, and the masthead's label without one.
   - **The release notes' "On the page"** names it.
2. **The full stops, as built:** none on the masthead's label, one on the description.
3. **The alert names events by their ids, as built.** Written into P19, with your reason: the file can't be opened, so there's no Ledger to number them from.
4. **The headline's top, back within 600px at 390 × 844.**
   - **The fix:** under 640px the tagline is set at the links' size, 0.875rem, with a line-height of 1.35. It's still two lines at 390, but 37.8px tall instead of 48. At wider sizes it's unchanged: at 1024 it's 16px and one line. Written into P17.
   - **Measured in the browser pane,** on Millrace's Payouts as the page opens, the headline's top:

     | Window | This commit | Before it | Main |
     |---|---|---|---|
     | 390 × 844 | **589.1** | 599.3 (yours: 601) | 575.3 (yours: 577) |
     | 375 × 812 | 589.1 | 599.3 | |
     | 320 × 700 | 670.5, the tagline in two lines | 705, in three | |

     The pane measures about 1.7px less than your browser, so 589.1 here should be about 591 there. The "Main" column puts main's one-line tagline into today's page to measure it.
   - **Nothing scrolls sideways:** the page is exactly the window's width at 375 and at 320, on Payouts, Rounds, the Ledger, the Table and Holders. No console errors.
5. **The release's title** is "spillpoint 1.1.0: a cap table kept from its papers": the release notes' first line, and step 9's `gh release create` below.

**From your review:**

6. **`pnpm packed-check` installs with `--prefer-offline`:** decimal.js from pnpm's store when the store has it, and from the npm registry otherwise.
   - **Why:** on a clean checkout, `pnpm install --frozen-lockfile` leaves no metadata for decimal.js in the store, so `--offline` fails with `ERR_PNPM_NO_OFFLINE_META`. I couldn't reproduce that here: this machine's store has decimal.js's metadata, which is why `--offline` passed for me.
   - **Where it's said:**
     - the script's comments
     - its install line, now "Installing it into a clean project, the store first", with its "ok" naming the decimal.js installed
     - `CLAUDE.md`'s release checklist, step 3
     - the root README's scripts line
     - the release notes' "How it's tested"
7. **The release notes speak to anyone:** "from a second test pass of spillpoint.io (11n2)", and "23 items" for 11l3's.
8. **`pnpm packed-check` after these changes:** `spillpoint@1.1.0, 83 files, 235,604 bytes packed`, shasum `af4a185642315fbfbec3b430b35ee575a1c41174`, every check "ok". Nothing packed changed: this commit doesn't touch `packages/engine`.

## What changed, item by item

1. **The reference writes possessives by the engine's rule** (your answer 1).
   - **The rule:** "Other employees'" for a name ending in s after a lowercase letter, "'s" for every other name.
   - **Where:** `reference/spillpoint_ref/words.py`'s `possessive`, used at all 48 places the reference writes one: 24 in `ledger.py`, 20 in `breakpoints.py`, 2 in `model.py`, and one each in `rounds.py` and `waterfall.py`.
   - **No case changes:** `reference/generate.py --check` gives "ok" for all 88 cases, as you said.
   - **Its test,** `reference/tests/test_possessive.py`, has three parts:
     - the rule itself
     - the engine's 11n2 ledger, giving "Other employees' grant of 150,000" and "Angel S's grant of 1,000"
     - a SAFE held by "Seed Angels", whose two breakpoint reasons both say "Seed Angels' SAFE"
   - **The engine's own test** of that SAFE is in `packages/engine/test/breakpoints.test.ts`. The engine's reasons are worded for founders (M2d) and the reference's aren't, so the two tests compare whose SAFE it is, not the whole sentence.

   **The page's fix:** when a saved file can't be opened, the engine's words in the alert have their dates as the page writes them: "Couldn't open small.json. Its record can't be built. Jan 5, 2023 is before Jan 10, 2023, the date of plan_adopted above it…".
   - **How:** one helper, `format.ts`'s `pageDates`, now used by 11n2's `namingEvents`, the export's notes, and every place `file.ts` passes on the engine's words. The page's own message naming a file's Modeling date writes it the same way: "Its modeling starts as of Dec 31, 2020, and no event…".
   - **What stays as it is:** the page's own hints about the file's format, such as "it should be a date, like 2024-03-01", since that's how the file writes a date.
   - **Its test** is in `apps/dashboard/test/save-open.test.tsx`. It fails with the fix taken out.
   - **Two tests updated to the new words,** in `apps/dashboard/test/file.test.ts`. Each compared an open-file message with a date in it:
     - "Its modeling starts as of Dec 31, 2020, …"
     - "file.exit_date: Dec 31, 2022 is before note_z was issued, Jan 1, 2023"
2. **The engine at 1.1.0, and `notes/release-1.1.0.md` finished.**
   - **`packages/engine/package.json`:** version **1.1.0**.
   - **The title:** "spillpoint 1.1.0: a cap table kept from its papers" (your answer 5; it was "a company's ledger").
   - **Publishing** (your item 6): 1.0.0 from 27a697f first, then 1.1.0 from this step's merge commit, both once the second gate is met. Until then npm has 0.7.0, and the page runs main. It says why the order matters: `pnpm publish` makes what it publishes npm's `latest`.
   - **"Changed answers":** none.
   - **"Added," six items,** each a new name or field, each with what TypeScript reports and what changes:
     1. a priced round at a stated price, as 11b wrote it
     2. `buildLedger`, its events, warnings and `LedgerRefusal`
     3. `ledgerAsOf`
     4. a recorded round's check, and `workOutRecordedRound`
     5. `writeOcf`
     6. `readOcf` reading an exit multiple as a Ratio, which 1.0 refused with `bad_value`
   - **"Changed in words":** `conversion_price_without_anti_dilution` not given for a price within its rounding, and possessives of names ending in s. "Seed Angels's SAFE" on 1.0 is "Seed Angels' SAFE" now.
   - **"Stable from 1.0":** the two new lists, `LedgerWarningCode` (15) and `OcfExportNoteCode` (20), and the other new names.
   - **"The API, against 1.0":** new (section 2 below).
   - **"On the page":** everything since 11k1c, from 11l1 to 11o.
   - **"How it's tested" and "Still refused":** new.
3. **Both READMEs.**
   - **The engine's:**
     - **A 1.1.0 paragraph at the top,** and "or keep it as a ledger…" in the second.
     - **Three new examples,** each with its Output block, which `packages/engine/test/readme.test.ts` runs (nine examples now):
       - a `LedgerRefusal`
       - `workOutRecordedRound` on a Series Seed before its counts are typed
       - `writeOcf`: three blanks listed, filled in, and the package read back by `readOcf` to the table as of its date
     - **Already there from 11h and 11m:** the ledger built, and its table as of a date.
     - **"What it covers"** gains the ledger and the OCF export.
     - **OCF's line** says spillpoint "reads and writes files in that format".
   - **The repo's:**
     - **"Try it,"** rewritten around the page's two parts:
       - **Cap table:** "Start from your company's papers" with its eight steps, the Ledger with its recorded rounds and "Worth checking", the Table, Holders, and "Export to OCF"
       - **Modeling:** Rounds and Payouts
       - **Other ways to start:** an export, the example, and saving
     - **"1.1.0 is ready too":** both versions go on npm once the second gate is met, 1.0.0 first.
     - **The engine's paragraph** gains the ledger.
     - **The scripts list** gains `packed-check.mjs`.
4. **The page's title line:** "Your cap table, kept from your papers, and who gets what when the company is sold".
   - **In the masthead,** without a full stop, as the tagline has been.
   - **In the page's description**, `<meta name="description">`, with one.
   - **In the tab's title,** shortened (your answer 1): "spillpoint: your cap table and who gets what when the company is sold".
   - **In the browser pane:**
     - **At 1280 wide,** it's one line, with the links at its right end.
     - **At 390 × 844,** it's two lines. The headline's top was at 599.3, and after your review it's at 589.1 (your answer 4).
     - **At 320 and 375 wide,** nothing runs past the window, and nothing scrolls sideways.
     - **No console errors.**
5. **The packed build, checked as a script:** `pnpm packed-check` (`scripts/packed-check.mjs`). It works in a temp folder of its own, deleted afterwards unless `--keep` is given.
   - **It packs and installs:**
     - **Packs the engine** with pnpm, as `pnpm publish` would, and prints its name, version, file count and shasum.
     - **Installs it into a clean project,** `pnpm install --prefer-offline`, with decimal.js from pnpm's own store when the store has it, and from the npm registry otherwise (your review, item 6).
   - **Then, from the installed package alone:**
     - **The exports:** 23, as the API test pins them, and `spillpoint/dist/ledger.js` refused with `ERR_PACKAGE_PATH_NOT_EXPORTED`.
     - **Each new export, once, as ESM** (`check.mjs`):
       - **`buildLedger`** on Quillfern's papers gives `cases/ledger-01-quillfern`'s 18 tables: each position, the pool, what moved, the pool's change and the warnings.
       - **`ledgerAsOf`** on each of its 17 dates gives the table after the last event on or before it, and before the first, none.
       - **`workOutRecordedRound`** on its two recorded rounds gives the counts recorded.
       - **A `LedgerRefusal`.**
       - **`writeOcf`** as of its last date: 17 blanks filled, and read back by `readOcf` to the last table.
       - **A note's exit multiple** written as the Ratio 1.5 over 1, and read back as 1.5.
     - **The same in TypeScript** (`check.ts`), using the package's types, typechecked under `nodenext` against its declarations, decimal.js's included, then run. It adds a round at a stated price, whose details give the $16,000,000 pre-money the price implies, and a `switch` on `LedgerWarningCode` with a default.
     - **The packed README's nine examples,** each printing exactly its Output block.
   - **The test can fail:** with one README Output line changed, it fails on that example and still deletes its folder.
6. **The publishing order,** in the release notes (item 2), and in the commands below.

**Also:**
- **`docs/ASSUMPTIONS.md`:**
  - **P19:** agreed, with the alert's dates added (New, 11o) and the reference's possessive.
  - **L14's band:** agreed.
- **`CLAUDE.md`:**
  - **"Where things stand":** 1.1.0 is ready on main, with the publishing order, and 11o's line.
  - **The release checklist's step 3:** names `pnpm packed-check`.
  - **The scripts line:** gains it.

## 1. The packed build

**From `packages/engine`, `pnpm pack --dry-run`** lists `spillpoint@1.1.0` and 83 files.

**The tarball, `spillpoint-1.1.0.tgz`:**
- **shasum:** `af4a185642315fbfbec3b430b35ee575a1c41174`. `pnpm packed-check` printed the same on four runs, the last two after your review's changes.
- **Size:** 235,604 bytes packed, against 1.0's 170,266.
- **Where:** packed into a temp folder, not the repo.

## 2. The API, against 1.0

**The baseline is 1.0's own build.** I took `packages/engine` and `tsconfig.base.json` from 27a697f with `git archive`, into my scratchpad. Built with the same TypeScript, it packs to `c028ccef3df7f4e787394e944c7fa7c4128c2f99`, the shasum 10m recorded. Nothing came from npm this time.

**What differs:**
- **The files:** 1.0's 73 are all there, and 10 are new: `ledger`, `ledger-check`, `md5`, `ocf-write` and `words`, each `.js` and `.d.ts`.
- **The entry point only gains lines:**
  - **`dist/index.js`:** the five new runtime exports.
  - **`dist/index.d.ts`:** those, and the new types.
  - **`dist/model.d.ts`** is 1.0's, byte for byte.
- **One type gains a field:** `RoundDetails`' `preMoney`.
- **Two lists are added,** `LEDGER_WARNING_CODES` and `OCF_EXPORT_NOTE_CODES`. The other five are as in 1.0: 11, 50, 34, 34 and 13.
- **Internal:** the rest of `rounds.d.ts`'s changes, its builders exported for the ledger, aren't re-exported from the entry point.
- **On 1.0's build, against today's sources:**
  - "Seed Angels's SAFE" (now "Seed Angels'")
  - a note's Ratio exit multiple refused with `bad_value` (now read as 1.5)

## How to check it by behavior

1. **Run what CI runs:**

   ```bash
   pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference
   ```

   I got the counts in the CI table below.
2. **The packed build:**

   ```bash
   pnpm packed-check
   ```

   It should end "Done." after its checks, each "ok". Its shasum line should be `af4a185642315fbfbec3b430b35ee575a1c41174`.
3. **The reference's possessive:**

   ```bash
   python3 -m unittest reference/tests/test_possessive.py
   ```

4. **On the page, once merged:**
   - **The title line** under the wordmark reads "Your cap table, kept from your papers, and who gets what when the company is sold".
   - **The tab** reads "spillpoint: your cap table and who gets what when the company is sold".
   - **On a phone, 390 × 844,** the headline "At $100M you get $9.75M" is on the first screen, its top within 600px.
   - **The footer** says "spillpoint 1.1.0".
   - **A saved file with an event dated before the one above it:** save Millrace's record, change an event's `date` in the file to a day before the event above it, and open it. The alert gives both dates as "Jan 5, 2023" does.
5. **1.0's tarball still builds to its shasum,** from a folder outside the repo:

   ```bash
   mkdir v1 && git -C <repo> archive 27a697f packages/engine tsconfig.base.json | tar -x -C v1
   ```

   ```bash
   ln -s <repo>/packages/engine/node_modules v1/packages/engine/node_modules && cd v1/packages/engine && pnpm build && pnpm pack && shasum spillpoint-1.0.0.tgz
   ```

   It should be `c028ccef3df7f4e787394e944c7fa7c4128c2f99`.

## Publishing 1.1.0, from 11o2's merge commit

**Since 11o2** (`notes/review-11o2.md`): 1.1.0 is published from 11o2's merge commit, not this step's. 11o2 writes the company's state of incorporation as OCF 1.2.0 takes it, only as a US state's code, so its tarball, and the shasum below, are its own. The steps are as before, but for steps 2, 5 and 7.

**1.0.0 first,** from 27a697f, with `notes/review-10m.md`'s commands, then this. From the repo root, on a clean checkout:

1. **Check 1.0.0 is out:**

   ```bash
   npm view spillpoint@1.0.0 version
   ```

   It should print `1.0.0`. If it prints nothing, publish 1.0.0 first.
2. **Find 11o2's merge commit** and check that it's 11o2's:

   ```bash
   git fetch origin
   ```

   ```bash
   MERGE=$(git log origin/main --format=%H --grep='^11o2: the OCF export' -n 1) && git show --no-patch --oneline "$MERGE"
   ```

   It should print 11o2's commit, "11o2: the OCF export's state of incorporation (#…)".
3. **Check it out**, detached:

   ```bash
   git switch --detach "$MERGE"
   ```

   ```bash
   git status --short && grep '"version"' packages/engine/package.json
   ```

   It should print nothing from `git status`, then `"version": "1.1.0",`.
4. **Rerun the checks** on that commit:

   ```bash
   pnpm install --frozen-lockfile && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference
   ```

5. **Check the tarball:**

   ```bash
   pnpm packed-check
   ```

   It should say `spillpoint@1.1.0, 83 files`, then shasum `ebaca18e1c2ab33731dc6dde3deec8ce9a2d672b`, then "Done.". If the shasum differs, stop: the commit isn't what was reviewed. (11o's own was `af4a185642315fbfbec3b430b35ee575a1c41174`.)
6. **Publish,** from `packages/engine`:

   ```bash
   cd packages/engine && pnpm publish --no-git-checks
   ```

   - **Why `--no-git-checks`:** as for 1.0, a detached commit has no branch, and step 3's `git status` did the check that matters.
   - **`prepublishOnly`** builds and tests again first.
   - **If npm asks for a one-time code,** pnpm prompts for it, or add `--otp <code>`.
7. **Check npm has what you checked:**

   ```bash
   npm view spillpoint@1.1.0 version dist.shasum
   ```

   It should print `1.1.0` and `ebaca18e1c2ab33731dc6dde3deec8ce9a2d672b`.
8. **Tag v1.1.0,** a lightweight tag on the merge commit, as `v1.0.0` is:

   ```bash
   cd ../.. && git tag v1.1.0 "$MERGE" && git push origin v1.1.0
   ```

9. **The GitHub release,** titled from the notes' first line, with the rest as its body, after 1.0.0's:

   ```bash
   tail -n +3 notes/release-1.1.0.md > /tmp/release-1.1.0-body.md
   ```

   ```bash
   gh release create v1.1.0 --verify-tag --latest --title "spillpoint 1.1.0: a cap table kept from its papers" --notes-file /tmp/release-1.1.0-body.md && rm /tmp/release-1.1.0-body.md
   ```

10. **Back to main:**

    ```bash
    git switch main
    ```

**After publishing,** these still say npm has 0.7.0, and each needs a line changed in a small step of its own:
- the root README's "1.0 is ready" and "1.1.0 is ready too"
- the engine README's top
- `CLAUDE.md`'s two lines

Tell me when they're out.

## Assumptions added or changed

- **P19:** the alert when a saved file can't be opened writes the engine's dates as the page does, its format hints as the file does, and names events by their ids (agreed, your 11o review). The reference writes possessives as the engine does. Agreed otherwise (your 11n2 review).
- **P17:** on a phone, the tagline at the links' size, 0.875rem, keeping the headline's top within 600px at 390 wide; 320 wide isn't held (New, your 11o review, item 4).
- **L14:** a conversion price within the rounding of the one before is no change, agreed (your 11n2 review).

No modeling choice changed.

## Open questions

The first commit's five are answered, in "Your answers, and the second commit" above. None is new.

## CI

CI's commands, `pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference`, all pass, run again on the second commit:

| Suite | Tests |
|---|---|
| The engine | 4,473: 4 more than main, the breakpoint reason's possessive and the README's three new examples |
| The fund engine | 2,115, 13 skipped, as before |
| The page | 1,057: 4 more than main, the saved file's alert and the title line's three (`title-line.test.tsx`); two in `file.test.ts` updated to page dates |
| The fund page | 838 |
| The reference | 145: 3 more, `test_possessive.py` |
| The fund reference | 125 |

`reference/generate.py --check` gives "ok" for all 88 cases: every case regenerates unchanged.

## Next

Nothing, until you publish. I'm stopping here.
