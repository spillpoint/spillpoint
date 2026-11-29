# Review: 11i0 (conversion_preference_above_price's words, when a conversion's shares are wrong too)

Branch `11i0-conversion-preference-words`, from main at `fbe5df2` (#155 merged).
- **Cases and docs only.** No engine, reference or page code changes.
- **The cases lock is lifted, by you, for this step.** One text in one case file changes, `cases/ledger-03-warnings/expected.json`, beside its `DERIVATION.md`, and nothing else under `cases/`. It needs the cases label, and the lock goes back on before 11i.
- **Your local change to `.claude/settings.json`** isn't committed. No change to `.github/workflows/` or `.claude/`.

## Why

The plan's 11i line changes `conversion_preference_above_price`'s words when a conversion's shares are wrong too (Jordan, 11g review), and a locked case already had those words. In ledger-03's `recorded-differs-on-a-conversion`, Angel S's SAFE is recorded as converting into 262,000 Seed, where $250,000 at its $0.96 discount price gives 260,416. Its warning said the 262,000 "were issued at $0.96 a share", which a record at 262,000 wasn't. With the lock on, 11i couldn't both match that case and change its words, so they change first.

## The words, old and new

The one text, in `recorded-differs-on-a-conversion`, about `ps-s1` on `seed`:

| | |
|---|---|
| **Old** | Angel S's 262,000 Seed Preferred, from its SAFE, **were issued at $0.96 a share but carry Seed Preferred's $1.20 preference.** A SAFE's shares often go into a series of their own, with a preference at the price they converted at. If these did, record that series in the round. |
| **New** | Angel S's 262,000 Seed Preferred, from its SAFE, **carry Seed Preferred's $1.20 preference, but by its terms the SAFE converts at $0.96 a share.** A SAFE's shares often go into a series of their own, with a preference at the price they converted at. If these did, record that series in the round. |

- **The rule** (L15): when a conversion's recorded shares aren't what its price by its terms gives, the first sentence names the price as the SAFE's or note's by its terms. It doesn't say the shares were issued at it.
- **The rest of the warning keeps its shape:** the holder, the recorded count and the series, "from its SAFE", the series' preference, and the same second and third sentences.
- **A note's** say "from its note" and "the note converts".
- **At the count its terms give, the words are as before.** ledger-01's, at 260,416, stay: "Angel S's 260,416 Seed Preferred, from its SAFE, were issued at $0.96 a share but carry Seed Preferred's $1.20 preference. …" So do the other 13 warnings of that code in ledger-03, in 12 fixtures (`mfn-later-terms` has two: Angel S's and Fund U's), each at the count its terms give.

**What else says it.** I searched every ledger case for `conversion_preference_above_price` beside a `recorded_differs` on the same lot. `recorded-differs-on-a-conversion` is the only one. ledger-04 and ledger-05 have no `conversion_preference_above_price` at all, so nothing they say changes.

## What changed

1. **`cases/ledger-03-warnings/expected.json`:** the one text above. `git diff --stat` shows that one line in that one case file.
2. **`cases/ledger-03-warnings/DERIVATION.md`:** that fixture's entry gives the new words, why they changed, and its old first sentence.
3. **`docs/ASSUMPTIONS.md`:**
   - **L15:** the rule and its words, New (11i0).
   - **L23's status:** your agreement (Jordan, 11h review) on its two new lines and the one I added:
     - a SAFE in the MFN SAFE's own `safes` event gives no `mfn_later_terms`
     - a repricing to the same strike moves nothing
     - an amendment giving both caps is refused on the amendment itself, with no field
4. **`notes/plan-2.0.md`:** the 11i line says the words were settled here, and 11i builds them.

## How to check it by behavior

1. **The one change:**

   ```bash
   git diff main --stat -- cases/
   ```

   That's 2 files: the one line in `expected.json`, and the derivation.
2. **Run what CI runs:**

   ```bash
   pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference
   ```

   I got:
   - 4,258 engine tests
   - 836 page tests
   - 2,115 fund tests, 13 skipped
   - 838 fund page tests
   - the reference's 121 unit tests, and 88 cases matching it
   - the fund reference's 125 unit tests, and its 41 cases

   The engine's ledger test still leaves the check's four codes out of ledger-03, as 11h left it, so it reads the new words in 11i, when that filter goes.
3. **Regenerating every case changes nothing:**

   ```bash
   python3 reference/generate.py && git status --short cases/
   ```

   ledger-03 is worked by hand, so the reference passes it by, and nothing else under `cases/` changes.

## Assumptions, New (11i0)

- **L15:** the words for a conversion whose recorded shares aren't what its price by its terms gives (above).
- **A count within the price's rounding takes the new words too.** It's still not the count the price by its terms gives at the stated price. Say if you'd rather such a count keep the old words: no locked case has one, so it's settled either way here or in 11i.

## Open questions

None, unless you'd rather the within-rounding count keep the old words (above).

## Next

The lock goes back on, then 11i: the recorded round's check, these words included, with every ledger-01 to ledger-05 result compared exactly. I'm stopping here.
