# Review: 12g (a history that can't be read says why)

Branch `12g-history-refuses-in-words`, from main at `86d5c69` (#189 merged, no PR open). A step before 12e, whose work so far waits on its own branch, `12e-release-1.2.0`, with no PR. **The page's part goes live at spillpoint.io when it merges.**
- **The lock is on.** Nothing under `cases/` changes. No cases label.
- **The last commit** counts a plan's stock once against its pool, in the next section. What your two earlier reviews asked for is in the two after it.
- **No change to `reference/`, `packages/fund`, `apps/fund`, `.github/workflows/` or `.claude/`.**

## After your third review: the pool

**A plan's stock draws on its pool once, when the plan first issues it** (O6, agreed). A certificate that another transaction makes from it isn't a new issue, whatever plan it names. That's a transfer's, reissuance's, consolidation's or conversion's result, and any balance. An exercise's and a release's stock stays out as before, and now so do the certificates later made from it.

With 10,000 shares issued under Quillfern's plan, the pool is 1,940,000. Then, with the new certificates naming the plan:

| What happens to the 10,000 | Pool before | Pool now | The history |
|---|---|---|---|
| 4,000 repurchased, or cancelled, with a balance | 1,934,000 | 1,940,000 | Reads, its pool 1,944,000 with `plan_stock_returned` |
| All transferred | 1,930,000 | 1,940,000 | Reads |
| 4,000 transferred, with a balance | 1,930,000 | 1,940,000 | Reads |
| Reissued as two | 1,930,000 | 1,940,000 | Reads |
| Reissued as two, then consolidated into one | 1,920,000 | 1,940,000 | Reads |
| Transferred twice | 1,920,000 | 1,940,000 | Reads |
| Issued as 6,000 and 4,000, then consolidated | 1,930,000 | 1,940,000 | Refused, `consolidation` |
| Issued as Seed, then converted into common | 1,930,000 | 1,940,000 | Refused, `stock_conversion` |

- **Naming no plan,** each gives the same pool and the same history as naming it.
- **The two refusals aren't about the pool.** The ledger doesn't join two lots (O23), or convert stock outside a sale or a round (L19). Both were refused before, in the same words.
- **An exercise's stock, transferred:** the pool stays 1,950,000, and the history reads. It was 1,900,000, since the 50,000 counted twice.
- **A second issue under the plan still counts:** 5,000 more gives 1,935,000, before or after the first is transferred.
- **Nothing else about the pool changes.** A repurchase still gives nothing back in `readOcf`.

**Still refused as `last_table_differs`:** stock that names the plan but came from a warrant's exercise or a SAFE's or note's conversion, or that the plan issued as preferred. `readOcf` counts it against the pool, as it did, and the ledger doesn't draw on the plan for it.

**Found on the way: three more wrong numbers in `readOcf`,** on main too. I haven't fixed them. See the open question.

## After your second review

**1. A security named twice in a reissuance or a consolidation is refused,** `quantities_dont_reconcile` (O5):
- "tx-y1: it reissues ps-u1, but names ps-u2 twice among the securities it became"
- "tx-z1: it names ps-u3 twice among the securities it joins"

**2. An option's transfer stays in its plan** (O5). A result under another plan or under none is `quantities_dont_reconcile`, and so is one under a plan when the options were under none, as a balance already is:
- "tx-r1: it transfers 50,000 options of opt-d1, under plan, but its result, opt-v0, is under no plan"
- Options outside a plan all along still read.
- A plan the package doesn't have is still refused on the grant that names it, `unknown_stock_plan`.

**3. A warrant's transfer at another exercise price is refused where it's read** (O23), `ledger_refused`:
- "tx-w2, on Jul 1, 2025, transfers war-v1 to war-u1 at another exercise price, and spillpoint's ledger keeps a warrant's price when it moves (L9)." Those are your words, plus the date, which every refusal on a transaction gives.
- **It also stops a wrong price.** If the warrant was cancelled before the package's date, the last tables agreed, so the history read. Its tables in between had the warrant at $1.00 where the package said $0.50.

**4. Marked agreed:** O5's result named twice and warrant's class, with 1 and 2 above, and 3 in O23.

**Added to the Later list,** neither a crash nor a wrong number:
- A warrant's balance priced "1.0" where the warrant says "1.00" is refused as not on the same terms, because `readOcf` compares the two as text. A transfer's result written that way reads.
- `last_table_differs` says "its pool differ" where the pool is what differs.

## After your first review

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
- **A warrant's** was refused as `last_table_differs`, in words that didn't say it was the price. The last commit changed that: 3, above.

**Three things you didn't ask for,** the first two since agreed:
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
| A result named twice by an exercise or a conversion | `bad_value` |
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
| A warrant for a series before any of it is issued, or one transferred to another exercise price | `ledger_refused` |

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
7. `7-options-transfer-1000-short.zip`: not opened. "tx-r1: it transfers 50,000 options of opt-d1, but its result, opt-v0, holds 49,000."
8. `8-warrant-transferred-at-another-price.zip`: opens as a cap table, "tx-w2, on Jul 1, 2025, transfers war-v1 to war-u1 at another exercise price, and spillpoint's ledger keeps a warrant's price when it moves."
9. `9-certificate-named-twice.zip`: not opened. "tx-y1: it reissues ps-u1, but names ps-u2 twice among the securities it became."
10. `10-options-transferred-out-of-the-plan.zip`: not opened. "tx-r1: it transfers 50,000 options of opt-d1, under plan, but its result, opt-v0, is under no plan."
11. `11-plan-stock-part-repurchased.zip`: opens with its history, 24 events, or as a cap table with an unissued pool of 1,940,000. Until the last commit it opened only as a cap table, with 1,934,000. The report says the 4,000 repurchased go back to the plan in the history.

These three are the open question's, and open with the wrong number:

12. `12-plan-stock-retracted.zip` (new): a pool of 1,940,000, where it should be 1,950,000.
13. `13-plan-stock-before-a-split.zip` (new): a pool of 1,940,000, where it should be 1,930,000.
14. `14-one-certificate-made-twice.zip` (new): Fund U has 150,000 Seed, where it had 300,000 and sold none.

I opened 11 to 14 on the last commit, and used number 11 with its history. The other ten I opened on the earlier ones, number 5's question at 1280 px and 375 px. No console error.

## Tests

Everything CI runs passes here: 5,083 tests in the engine (108 new), 2,115 in the fund, 1,225 on the page (8 new) and 838 on the fund page, and the reference's 283, with every locked case regenerating as it is.

The new sweep test timed out once, at the usual 5 seconds with the machine busy. It now has 60, as the round trip's test does. Nothing else timed out.

**New:**
- **`packages/engine/test/history-refuses.test.ts`:** each transfer refusal for stock, options, a warrant, a SAFE and a note; two results that add up; a warrant's result for another class; another exercise price, and what the history does with it; an option's result under another plan, under none, and into one; a reissuance and a consolidation that name a security twice; the pool after each row of the table above, naming the plan and naming none, 11 of which fail without the last commit; every field in the tables above, with its term and words; and your sweep, each field of each kind of object once in case 12's, case 11's and Larkspur's packages, 847 changes in about 5 seconds.
- **`scripts/history-sweep.ts`:** the whole sweep, run locally, in parts if you like (`1/8`). On all 32 packages it tried 41,226 changes: `readOcf` refused 27,458, 11,753 gave a ledger, and 2,015 were refused by the history (1,327 as a `HistoryRefusal`, 688 as an `ImportRefusal`). None ended any other way, and no message had ", ,", "undefined" or "NaN" in it.
- **`ocf-history.test.tsx`:** the page's line and summary for five of these, a real crash still saying it's spillpoint's, and the two questions.

**What `readOcf` refuses that main read,** 13 of the sweep's 41,226 changes, with nothing newly read:
- **None from the last commit,** which refuses nothing new.
- **1 from the one before it:** Larkspur's transferred options, tx-32, issued under no plan.
- **12 from the second commit:** Larkspur's two transfers, tx-31 of options and tx-51 of a warrant, six each: the list emptied, its one id removed, the list missing, its id blank or unknown, and the result itself issued under another id.
- **None for a security named twice.** The sweep doesn't try that. The tests above do.
- **A wider run,** 233,672 changes with wrong types, zeros, negatives and other objects' ids: 4 more from your second review's commit, all an option's result under no plan, and 175 from your first's, all on a transfer of options or a warrant.

**Against main:**
- **Every locked case is unchanged,** and every case package gives the same table, report, history and refusal, words included. I compared both engines' whole results on every exit, round, OCF, OCX, ledger and history case, and on `writeOcf`'s 534 packages.
- **On the sweep's 41,226 changes,** `readOcf` ends the same way as main's on all but those 13. Main's `readOcfLedger` threw another error on 717 of them. 325 of those now give a ledger and 392 a refusal.

**Wider, once, on the first commit, not in the repo:** 226,507 changes, with values of the wrong type, zeros, negatives, huge numbers and other objects' ids. Nothing ended in another error. I ran 76,233 of them on main's engine too, which is how I know what stopped reading.

## Assumptions added

O6 has your rule as agreed. I added two sentences to it for what the rule doesn't settle, marked New (12g):
- **Stock no plan issued, put on a certificate that names the plan by a transfer,** isn't a new issue either. No shares were issued. Until now it drew on the pool.
- **New stock from a warrant's exercise, or from a SAFE's or note's conversion,** still counts when its certificate names the plan, as it did. These are new shares, and "an exercise's results" in your rule reads as an option's. The ledger's warrants draw on no plan (L4), so you may want it the other way.

Everything else 12g added, in O5, O15, O22, O23, O25, O27 and P20, is marked agreed or asked for.

## Open question

**Should these three be fixed before 12e?** Each is a wrong number in `readOcf`, on main too. The history refuses all three, so the page opens the cap table with the number wrong. No locked package has any of them.

1. **Plan stock issued and then retracted still draws on the pool.** O5 says a retraction voids a certificate as if never issued. 10,000 issued under Quillfern's plan in error and retracted leaves 1,940,000, where it should be 1,950,000. If they're issued again on a right certificate, they count twice.
2. **What left the plan before a split isn't split.** Take a plan of 100,000 with 10,000 issued, then a 2-for-1 split, with the plan's total adjusted to 200,000. `readOcf` gives 190,000, but 20,000 shares are out, so it should be 180,000. Options exercised before the split do the same, and so do options cancelled under a plan that retires them. If that stock is reissued for the split on a certificate naming the plan, main gives 170,000; with the last commit it's 190,000 too.
3. **One certificate made twice loses shares.** If a transfer names one certificate as both its result and its balance, or two transfers name the same result, each adds up alone and the certificate is counted once. Fund U's 300,000 Seed becomes 150,000. Only a broken package does this.

I'd fix all three before 12e. The first gives the draw back when the stock is retracted. The third is refused as `quantities_dont_reconcile`, as a certificate named twice in one list is. The second needs a rule from you: I'd multiply what left the plan before the split, as the split multiplies the stock, and keep the plan's total as the package gives it.

## Next

12e goes on once this merges, rebased on its merge commit, with a new shasum. I haven't touched it.
