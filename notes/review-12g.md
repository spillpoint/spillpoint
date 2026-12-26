# Review: 12g (a history that can't be read says why)

Branch `12g-history-refuses-in-words`, from main at `86d5c69` (#189 merged, no PR open). A step before 12e, whose work so far waits on its own branch, `12e-release-1.2.0`, with no PR. **The page's part goes live at spillpoint.io when it merges.**
- **The lock is on.** Nothing under `cases/` changes. No cases label.
- **Two commits' worth of changes:** the first is what you reviewed, the second is what your review asked for, in the next section.
- **No change to `reference/`, `packages/fund`, `apps/fund`, `.github/workflows/` or `.claude/`.**

## After your review

**`readOcf` checks an option's and a warrant's transfer as it checks stock's** (O5, all five kinds now):

| The transfer's list of results | Refused as | Words, for a warrant |
|---|---|---|
| Doesn't add up | `quantities_dont_reconcile` | "tx-x2: it transfers 100,000 warrants of from, but its result, to, holds 99,000" |
| Empty | `quantities_dont_reconcile` | "tx-x2: it transfers 100,000 warrants of from, but names no security they went to" |
| Missing | `missing_field` | "tx-x2 has no resulting_security_ids, which OCF requires" |
| Names one the package doesn't have, or another kind | `unknown_security` | "tx-x2 names cs-a1, which no warrant issuance in the package creates" |

Options say "options", and RSUs say "RSUs".

**A result at another exercise price** still reads in `readOcf`, as you said. The history refuses both, so the page opens the cap table with the reason above it:
- **An option's** is refused as `option_transfer`. The ledger holds no transfer of options (L9), so the price makes no difference.
- **A warrant's** is refused as `last_table_differs`. The ledger's transfer keeps the warrant's price, so its last table has the old price where `readOcf`'s has the new one. The words are only "its securities differ". They don't say it's the price.

**Three things you didn't ask for,** the first two New (12g) in O5:
- **A transfer that names a result twice is refused,** `quantities_dont_reconcile`, in all five kinds. Stock's check had this gap too: 300,000 shares with one result of 150,000, named twice, added up, and half the shares were lost. OCF's schema asks for each result once, so no valid package is refused for it.
- **A warrant's result has to be for the same class,** as stock's has to be in the same class. Otherwise a warrant for common could become one for Seed.
- **The unknown-security message names the kind** for any result or balance, stock's, SAFEs' and notes' too: "no stock issuance" where it said "no issuance", since the package may have another kind by that id.

**The rest of 12g's New lines are marked agreed:** O15, O22, O23, O25, O27 and P20.

## What changed in the first commit

**1. On a package `readOcf` reads, `readOcfLedger` gives a ledger or a refusal, never another error** (O27). It's a `HistoryRefusal`, or an `ImportRefusal` where the package leaves out or gets wrong something the ledger needs and its cap table doesn't. No new terms.

**2. The page opens such a package as a cap table and says why** (P20), as it does for a `HistoryRefusal`:

> Opened as a cap table as of Dec 31, 2025. Its history can't be read as events: tx-23 has no price, which OCF requires.

"Something went wrong in spillpoint" is left for a real crash. The summary to share says "History: refused, missing_field (TX_STOCK_REPURCHASE)", with no id, name, date or amount.

**3. An empty list, in words:**
- "tx-33: it transfers 300,000 of ps-t1, but names no security they went to". A SAFE's and a note's say the same with the amount.
- "tx-13, on Aug 1, 2022, converts Angel S's SAFE, but names no security it became, and spillpoint's ledger converts a SAFE or note whole into one lot (L13)."
- "exercises … options, but names no stock they became", and a warrant's the same.
- A second plan with an empty approval date is dated by the next thing that says, or the package's date, so "undefined NaN" is gone.
- `readOcf`'s own messages that quoted an empty value now say it's empty. The first commit changed nothing it refuses.

**4. O5 covers the three transfer refusals,** and that OCF requires the list, with at least one in it. It also had a sentence that wasn't true, that a warrant's transfer was already checked. Now it is.

## Each field: refused, asked or read as not given

**Asked, as a blank in `to_fill`,** where OCF lets a class leave it out:

| Field | What happens |
|---|---|
| `price_per_share` of a series SAFEs converted into | Asked, `original_issue_price`, null in its round's conversion. |
| `price_per_share` of a series with purchases | Not asked: it's what its purchases paid, as before. |
| A class's missing `conversion_rights` | Asked, `conversion_price`. The ledger can only hold the issue price: see below. |

**Read as not given,** an empty one the same as one left out:

| Field | What happens |
|---|---|
| The issuer's name, state and formation date | Null in the company record. |
| The common class's par value | Null in the company record. |
| `initial_shares_authorized`, also "UNLIMITED" and "NOT APPLICABLE" | None recorded, and Worth checking says so. |
| A plan's approval dates | The next that says dates the adoption. |
| `cost_basis` | The amount is worked out and marked, as when it's left out. |

**Refused as an `ImportRefusal`:**

| Field | Term |
|---|---|
| A plan's name | `missing_field`, or `bad_value` if empty |
| A repurchase's price | `missing_field` or `bad_value` |
| A price or strike below zero | `bad_value` |
| `new_shares_authorized`, and that adjustment's date and class | `missing_field`, `bad_value` or `unknown_stock_class` |
| The list of securities a transaction became, left out | `missing_field` |
| A result or balance the package doesn't have, or of another kind | `unknown_security` |
| A result named twice, by anything but a transfer | `bad_value` |
| One security id on two kinds of security | `duplicate_security` |
| A SAFE or note with a class's id | `duplicate_id` |
| A purchase at $0 a share with no `cost_basis` | `missing_field`, since nothing says what was paid |
| Any of these holding something OCF doesn't write there, such as a date "Oct 1" | `bad_value` |

**Refused as a `HistoryRefusal`:**

| What | Term |
|---|---|
| A SAFE's or note's conversion that names no result | `conversion_in_part` |
| An option's or a warrant's exercise that names no result | `results_dont_add_up` |
| A series with no price whose purchases are all at $0 | `no_round_price` |
| More of a series SAFEs converted into, sold after its round | `round_unclear` |
| A warrant for a series before any of it is issued | `ledger_refused` |

The last three, the duplicate ids, the prices below zero and the $0 purchase aren't in your list. A wider sweep found them, trying zeros, negatives, huge numbers and other objects' ids as well.

**Two things to know:**
- **A conversion price other than the issue price stops Use** when the export is opened with its history, since a round on the Ledger issues a series converting at its issue price (L13). The question has a button for the usual answer, "Its issue price, $1.00". Any other answer says the ledger can't hold it and to choose the cap table, which can.
- **A warrant's exercise with no result was read until now,** as the whole warrant cancelled. It's refused now, since nothing in the package tells the two apart. Of everything I tried, it's the only valid OCF package that read on main and doesn't here. The others that stopped reading break OCF, such as an authorized shares adjustment with no date.

## How to check it

`pnpm --filter @spillpoint/dashboard dev`, then "Open a cap table export" on each of these. I made them from the cases' made-up packages, one change each, in `local/12g/` on this machine, which git ignores:

1. `1-transfer-to-nobody.zip`: not opened, and the message names tx-33 and its 300,000 shares.
2. `2-plan-with-no-name.zip`: opens as a cap table, "plan's plan_name is empty, where OCF writes text."
3. `3-repurchase-with-no-price.zip`: opens as a cap table, "tx-23 has no price, which OCF requires." Its "Copy a summary to share" names the term and the type of transaction.
4. `4-safe-that-became-nothing.zip`: opens as a cap table, with tx-13's sentence above.
5. `5-series-a-with-no-conversion-right.zip`: opens with its history, 22 events, and asks Series A's conversion price. Type 0.90 and Use stops, saying why. Click "Its issue price, $1.00" and it opens, with Quillfern's usual two warnings.
6. `6-seed-from-safes-with-no-price.zip`: opens with its history, 15 events, and asks the Seed from SAFEs' issue price.
7. `7-options-transfer-1000-short.zip` (new): not opened. "tx-r1: it transfers 50,000 options of opt-d1, but its result, opt-v0, holds 49,000."
8. `8-warrant-transferred-at-another-price.zip` (new): opens as a cap table, "its history gives a different cap table from its starting table: its securities differ."

I opened all eight, number 5's question at 1280 px and 375 px. No console error.

## Tests

Everything CI runs passes here: 5,053 tests in the engine (78 new), 2,115 in the fund, 1,225 on the page (8 new) and 838 on the fund page, and the reference's 283, with every locked case regenerating as it is.

The new sweep test timed out once, at the usual 5 seconds with the machine busy. It now has 60, as the round trip's test does. Nothing else timed out.

**New:**
- **`packages/engine/test/history-refuses.test.ts`:** each transfer refusal for stock, options, a warrant, a SAFE and a note; two results that add up; a warrant's result for another class; another exercise price, and what the history does with it; every field in the tables above, with its term and words; and your sweep, each field of each kind of object once in case 12's, case 11's and Larkspur's packages, 847 changes in about 5 seconds.
- **`scripts/history-sweep.ts`:** the whole sweep, run locally, in parts if you like (`1/8`). On all 32 packages it tried 41,226 changes: `readOcf` refused 27,457, 11,753 gave a ledger, and 2,016 were refused by the history (1,328 as a `HistoryRefusal`, 688 as an `ImportRefusal`). None ended any other way, and no message had ", ,", "undefined" or "NaN" in it.
- **`ocf-history.test.tsx`:** the page's line and summary for five of these, a real crash still saying it's spillpoint's, and the two questions.

**The sweep, last commit against this one:**
- **`readOcf` now refuses 12 of the 41,226 changes that it read before,** and reads nothing it refused before. All 12 are Larkspur's two transfers, tx-31 of options and tx-51 of a warrant, six each: the list emptied, its one id removed, the list missing, its id blank or unknown, and the result itself issued under another id.
- **A wider run,** 233,672 changes with wrong types, zeros, negatives and other objects' ids: 175 newly refused, all on a transfer of options or a warrant, and none newly read.

**Against main:**
- **Every locked case is unchanged,** and every case package gives the same table, report, history and refusal, words included. I compared both engines' whole results on every exit, round, OCF, OCX, ledger and history case, and on `writeOcf`'s 534 packages.
- **On the sweep's 41,226 changes,** `readOcf` ends the same way as main's on all but those 12. Main's `readOcfLedger` threw another error on 717 of them. 325 of those now give a ledger and 392 a refusal.

**Wider, once, on the first commit, not in the repo:** 226,507 changes, with values of the wrong type, zeros, negatives, huge numbers and other objects' ids. Nothing ended in another error. I ran 76,233 of them on main's engine too, which is how I know what stopped reading.

## Assumptions added

**New (12g), for you to agree:** the two in O5, a transfer that names a result twice and a warrant's result for another class. O5's check of options and warrants is marked as asked for in your review.

**Agreed** (Jordan, 12g review): everything else 12g added, in O5, O15, O22, O23, O25, O27 and P20.

## Open questions

Both of these read in `readOcf` today and change the share count or the pool without a word. Neither is in a locked package. I changed nothing.

1. **Should a reissuance's results and a consolidation's sources be refused when one is named twice?** They have the gap transfers had. On case 12's package, Fund U's 300,000 Seed reissued as one certificate of 150,000, named twice, reads as 150,000. Consolidated into one certificate of 600,000, with that one source named twice, it reads as 600,000. The history refuses both. I'd say yes, before 12e: it's the same check in the same file.
2. **Should an option's transfer have to stay in its plan?** 50,000 options whose result is under no plan read, and the pool grows by 50,000, from 1,950,000 to 2,000,000. A balance already has to stay in its plan. I'd say yes, with the first.

## Next

12e goes on once this merges, rebased on its merge commit, with a new shasum. I haven't touched it.
