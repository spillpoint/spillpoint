# Review: 12e (the 1.2.0 release step)

Branch `12e-release-1.2.0`, from main at `85fc265` (#190 merged, no other PR open). This is the last step of 12.
- **The cases lock is on.** Nothing under `cases/` changes, and every case regenerates unchanged.
- **No engine or page behavior changes.** Under `packages/engine` there's only the version and the README. Nothing under `apps/` changes, and the page's footer reads the engine's version, so it says 1.2.0.
- **I haven't published, tagged or pushed to main.** You publish 1.0.0, then 1.1.0, then 1.2.0 from this step's merge commit, once the second gate is met, with the commands below.
- **1.2.0's tarball:** 87 files, 283,900 bytes, shasum `a8a6d2abeceeaa5a9e1194ed2550e4f687aa06e0`. It replaces `5b54bc84…`.
- **CI and permissions:** no change to `.github/workflows/` or `.claude/`.

## One thing for you to check

**Your list of what `readOcf` now refuses covers every kind of package that stopped reading, but for one refinement.** A transfer whose `resulting_security_ids` isn't a list of ids, such as a number or a list with a number in it, is refused as `bad_value`. I read that as your "left out" or "aren't in the package", so I didn't stop. The release note has its own line for it.

## What changed

1. **The version:** 1.2.0 in `packages/engine/package.json`. It's the only place that states it.
2. **`notes/release-1.2.0.md`,** in 1.1.0's shape, with 12g under "Changed":
   - **What `readOcf` refuses that 1.1.0 read,** each with what 1.1.0 gave: how many shares went, or what the pool became.
   - **The three changes in a plan's pool,** each with 1.1.0's number and 1.2.0's.
   - **Near the top, plainly:** a package 1.1.0 opened can be refused by 1.2.0, and the export has to name where the shares went.
3. **Both READMEs:** "1.2.0 is ready too", with the same warning. Every *(1.2.0)* mark in the engine's is checked against the names 1.1.0's build doesn't have. Its Versions section names 1.2.0.
4. **`pnpm packed-check`** covers what your paste lists, and now also:
   - an `ImportRefusal` from `readOcfLedger` alone, on a package `readOcf` reads
   - `plan_total_at_split` and the `transaction` it names
5. **Marked agreed:** P9's and P19's 12d4 lines, 12f's in P11 and P15, and every 12g line in O5 and O6, with the shared certificate as your answer. No "New (12d4)", "New (12f)" or "New (12g)" is left.
6. **`CLAUDE.md`'s "Where things stand",** and `notes/plan-ocf-history.md`, its 12e marked done.

## 1.1.0 against today, on changed packages (your item 2)

I ran both versions' `readOcf` on 12g's sweep, every field of every object in the 32 OCF packages left out, emptied or pointed at nothing:

| 41,226 changed packages | How many |
|---|---:|
| Read the same | 13,766 |
| Refused the same | 16,347 |
| Refused for the same term, in 12g's words for an empty field | 10,534 |
| Refused for another term | 183 |
| Read the same table, with the new note | 2 |
| **Read on 1.1.0, refused now** | **394** |

**All 394 are transfers,** of stock, options, a warrant or a SAFE, and each kind is in the release note:

| What was changed | Refused as | How many |
|---|---|---:|
| Its results left out | `missing_field` | 66 |
| Its results empty | `quantities_dont_reconcile` | 132 |
| A result that's blank or isn't in the package | `unknown_security` | 195 |
| An option's result under no plan | `quantities_dont_reconcile` | 1 |

**The 183** are a transfer's result whose stock class is missing or unknown. Both versions refuse them, 1.2.0 on the transfer first. The release note says so.

**The sweep can't try everything on your list,** so I ran three more:
- **233,672 wider changes,** with values of the wrong kind, zeros, negatives and other objects' ids. 4,092 stopped reading:

  | Why | How many |
  |---|---:|
  | A transfer's result that isn't in the package | 2,557 |
  | Results that don't add up, change class or leave the plan, or none | 582 |
  | Results that aren't a list of ids | 483 |
  | A security two transactions name | 198 |
  | Results left out | 138 |
  | A security named twice | 132 |
  | One named as both result and balance | 2 |

- **12g's own tests' packages:** 72 stopped reading and 50 changed only the pool, all in ways on your list. The overdrawn plan and the pool's three changes come from here.
- **7,376 random sound packages** from each version's `writeOcf`: both versions gave the same on every one.

No cap table changed on the sweep or the wider run, and nothing crashed.

**The other direction:** one kind of package 1.1.0 refused now reads, a pool overdrawn only because its stock was counted twice. The release note has it.

## How to check it by behavior

1. **A package 1.1.0 read, refused.** It's Quillfern's, with a 300,000-share transfer made to hold 250,000:

   ```bash
   mkdir -p local && cp -R cases/ocf-12-ledger/package local/short-transfer
   ```

   ```bash
   sed -i '' '486s/300000/250000/' local/short-transfer/Transactions.ocf.json && pnpm ocf-check local/short-transfer
   ```

   It should end "Import: refused, malformed quantities_dont_reconcile". On 1.1.0 the same command says "Import: read".
2. **On the page:** `pnpm dev`, then "Open a cap table export", and choose the five files in `local/short-transfer`. It should say "tx-33: it transfers 300,000 of ps-t1, but its result, ps-u1, holds 250,000." I opened them as a .zip in the built page and saw that. The footer says "spillpoint 1.2.0".
3. **The packed build:** `pnpm packed-check`. It should print the shasum above, every line "ok", then "Done."
4. **Nothing locked moved:** this should print nothing:

   ```bash
   git diff --stat 85fc265 -- cases reference packages/fund packages/engine/src apps
   ```

## Tests

CI's commands, `pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference`, all pass. After them `git status` showed only this step's own files.

| Suite | Tests |
|---|---|
| The engine | 5,138, as on main |
| The fund engine | 2,115, 13 skipped |
| The page | 1,228, as on main |
| The fund page | 838 |
| The reference | 158 |
| The fund reference | 125 |

- **I ran them before the last edit to the READMEs,** which softened one sentence in each. After it I reran the README's and the API's tests, and `packed-check`.
- **`pnpm packed-check` from a clean clone** of this branch, after `pnpm install --frozen-lockfile`: every line "ok", and the same shasum.
- **No changed answer in a locked case.** I ran each on 1.1.0's own build, from 0bd9e6f, and on this one, and compared everything they returned. Only `history-06-transfers-refused`'s three differ, which are this release's. The release note has the counts.
- **1.0.0's and 1.1.0's commands still work from main as it is now.** Their searches find 27a697f and 0bd9e6f. In a fresh clone of each, the checks passed and the tarballs' shasums are the recorded ones, `c028ccef…` and `ebaca18e…`.

## Publishing 1.2.0, from this step's merge commit

**1.0.0 first,** from 27a697f, with `notes/review-10m.md`'s commands. **Then 1.1.0,** from 0bd9e6f, with `notes/review-11o.md`'s. Then this. Each publish becomes npm's latest, so the order matters. From the repo root, on a clean checkout:

1. **Check 1.1.0 is out:**

   ```bash
   npm view spillpoint@1.1.0 version
   ```

   It should print `1.1.0`. If it prints nothing, publish 1.1.0 first.
2. **Find 12e's merge commit** and check that it's this step's:

   ```bash
   git fetch origin
   ```

   ```bash
   MERGE=$(git log origin/main --format=%H --grep='^12e: the 1.2.0 release step' -n 1) && git show --no-patch --oneline "$MERGE"
   ```

   It should print 12e's commit, "12e: the 1.2.0 release step (#…)". That's this PR's title, so keep it when you merge.
3. **Check it out**, detached:

   ```bash
   git switch --detach "$MERGE"
   ```

   ```bash
   git status --short && grep '"version"' packages/engine/package.json
   ```

   It should print nothing from `git status`, then `"version": "1.2.0",`.
4. **Rerun the checks** on that commit:

   ```bash
   pnpm install --frozen-lockfile && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference
   ```

5. **Check the tarball:**

   ```bash
   pnpm packed-check
   ```

   It should say `spillpoint@1.2.0, 87 files`, then shasum `a8a6d2abeceeaa5a9e1194ed2550e4f687aa06e0`, then "Done.". If the shasum differs, stop: the commit isn't what was reviewed.
6. **Publish,** from `packages/engine`:

   ```bash
   cd packages/engine && pnpm publish --no-git-checks
   ```

   - **Why `--no-git-checks`:** as for 1.0, a detached commit has no branch, and step 3's `git status` did the check that matters.
   - **`prepublishOnly`** builds and tests again first.
   - **If npm asks for a one-time code,** pnpm prompts for it, or add `--otp <code>`.
7. **Check npm has what you checked:**

   ```bash
   npm view spillpoint@1.2.0 version dist.shasum
   ```

   It should print `1.2.0` and `a8a6d2abeceeaa5a9e1194ed2550e4f687aa06e0`.
8. **Tag v1.2.0,** a lightweight tag on the merge commit, as the others are:

   ```bash
   cd ../.. && git tag v1.2.0 "$MERGE" && git push origin v1.2.0
   ```

9. **The GitHub release,** titled from the notes' first line, with the rest as its body, after 1.1.0's:

   ```bash
   tail -n +3 notes/release-1.2.0.md > /tmp/release-1.2.0-body.md
   ```

   ```bash
   gh release create v1.2.0 --verify-tag --latest --title "spillpoint 1.2.0: an Open Cap Format export, read with its history" --notes-file /tmp/release-1.2.0-body.md && rm /tmp/release-1.2.0-body.md
   ```

10. **Back to main:**

    ```bash
    git switch main
    ```

**After publishing,** these still say the three releases wait, and each needs a line changed in a small step of its own:
- the root README's "1.0 is ready", "1.1.0 is ready too" and "1.2.0 is ready too", and the line under them saying npm has 0.7.0
- `CLAUDE.md`'s three lines, one for each release

Tell me when they're out.

## Known, and left alone in `readOcf`

From 12g's review note, not fixed here, as you said. Neither is a crash or a wrong number on a sound package:
- **A transfer's result that's later retracted leaves its shares with nobody.** The transfer moved them, and the retraction voids where they went. The same for a reissuance's.
- **A transfer that names the certificate it takes from, or one already used up, as its result** loses the shares. Only a broken package does this.

I found nothing more in `readOcf` in this step.

## Assumptions

None added. No modeling choice changed.

## Open questions

None.

## Next

Nothing, until you publish. I'm stopping here.
