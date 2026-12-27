# Review: 12g (a history that can't be read says why)

Branch `12g-history-refuses-in-words`, from main at `86d5c69` (#189 merged, no PR open). A step before 12e, whose work so far waits on its own branch, `12e-release-1.2.0`, with no PR. **The page's part goes live at spillpoint.io when it merges.**
- **The lock is on.** Nothing under `cases/` changes. No cases label.
- **The last commit** is your fourth review's: a retraction, a split, and one maker for each security, in the next section. What your three earlier reviews asked for is in the three after it.
- **No change to `reference/`, `packages/fund`, `apps/fund`, `.github/workflows/` or `.claude/`.**

## After your fourth review: a retraction, a split, one maker

**1. A retraction of plan stock takes it back off what the plan delivered** (O6, agreed). 10,000 issued under Quillfern's plan and retracted leaves 1,950,000, and the history reads. Issued again on a right certificate, they count once: 1,940,000.
- **A retracted exercise's or release's stock did the same wrong thing.** The shares went and the pool still counted them as delivered. Now they come back too: Employee E's 50,000 exercised shares, retracted, leave 2,000,000. The option stays exercised, because OCF has no transaction that takes an exercise back. The history refuses that one, `last_table_differs`, as it did.
- **What comes back is what the retraction voids,** on whatever certificate the shares are by then. If 4,000 of the 10,000 were repurchased first, 6,000 come back.

**2. A split multiplies what already left the plan** (O6, agreed). For a plan of 100,000 with 10,000 out, whether issued by the plan, exercised, or cancelled under a plan that retires them, then a 2-for-1 split:

| The plan's total | Pool before | Pool now | The note |
|---|---|---|---|
| Adjusted to 200,000 on the split's date, before or after it in the file | 190,000 | 180,000 | No |
| Adjusted to 200,000 two months after | 190,000 | 180,000 | No |
| Never adjusted | 90,000 | 80,000 | Yes |
| Adjusted only before the split | 90,000 | 80,000 | Yes |

- **The note** is `plan_total_at_split`, its subject the plan and its new `transaction` field the split. The page says: "Common Stock split 2-for-1 on September 1, 2021. OCF doesn't record how a split changes a plan's total, and no pool adjustment follows this one. If the 2021 Stock Plan's total also split, the pool shown is too small."
- **1-for-3:** 9,999 held become 3,333. 10,000 cancelled or exercised are 3,333⅓, counted as 3,334. What was delivered and what was cancelled are each rounded up by themselves.
- **Its history** is refused as `split` in every row, since the ledger doesn't split a class with shares reserved under the plan (L10).
- **Options still open at the split** are refused by `readOcf`, `split_with_derivatives`, as before. That includes options past their expiry that no transaction cancels.

**3. A security has one maker** (O5, agreed), in all five kinds:
- "tx-y1: it names ps-u2 as both its result and its balance, and one security can't be both"
- "tx-y2: it names cs-y as its result, but tx-y1 already names it as its balance, and a security comes from one transaction"

**One exception, where your rule as written would have refused spillpoint's own exports.** Several exercises, releases or conversions can still deliver onto one certificate. `writeOcf` writes `edge-17g` and `edge-17h` that way: an investor's Seed and Series A both convert, in a pay-to-play, into one common certificate. No shares are lost there, because the certificate's own issuance counts them and nothing is added up to it. An exercise and a transfer naming one certificate are refused.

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

**Found on the way: three more wrong numbers in `readOcf`,** on main too. The last commit fixes them.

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

The last commit's, all on Quillfern's package. 12 to 14 were your three examples, and opened with the wrong number until now:

12. `12-plan-stock-retracted.zip`: opens with its history, 22 events, or as a cap table with an unissued pool of 1,950,000. It was 1,940,000.
13. `13-plan-stock-before-a-split.zip`: opens as a cap table, with the history's refusal of the split above it, and an unissued pool of 1,930,000. It was 1,940,000. No note, because pool adjustments follow the split.
14. `14-one-certificate-made-twice.zip`: not opened. "tx-y1: it names ps-u2 as both its result and its balance, and one security can't be both." It opened with half of Fund U's 300,000 Seed gone.
15. `15-a-split-no-total-follows.zip` (new): opens either way, with the note above among the review's lines.

I opened 12 to 15 on the last commit, 15 as a cap table at 375 px too. The others I opened on the earlier ones, using number 11 with its history and number 5's question at 1280 px and 375 px. No console error.

## Tests

Everything CI runs passes here: 5,138 tests in the engine (163 new), 2,115 in the fund, 1,228 on the page (11 new) and 838 on the fund page, and the reference's 283, with every locked case regenerating as it is.

The new sweep test timed out once, at the usual 5 seconds with the machine busy. It now has 60, as the round trip's test does. Nothing else timed out.

**New in the last commit:**
- **`packages/engine/test/ocf-pool.test.ts`,** 55 tests. The retractions, on Quillfern's package. The splits, on a small made-up company: each row of the table above for each way shares leave a plan, the 1-for-3, two splits, a split of another class, and when the plan was approved. One maker, for stock, options, a warrant and a SAFE. Each pool test has its history's result, except a few that only vary one already checked.
- **`ocf-history.test.tsx`,** 3 more: the note on both ways of opening, in the summary by its code alone, after a reverse split, and for a plan with no name.

**New in the earlier ones:**
- **`packages/engine/test/history-refuses.test.ts`:** each transfer refusal for stock, options, a warrant, a SAFE and a note; two results that add up; a warrant's result for another class; another exercise price, and what the history does with it; an option's result under another plan, under none, and into one; a reissuance and a consolidation that name a security twice; the pool after each row of the table above, naming the plan and naming none, 11 of which fail without the last commit; every field in the tables above, with its term and words; and your sweep, each field of each kind of object once in case 12's, case 11's and Larkspur's packages, 847 changes in about 5 seconds.
- **`scripts/history-sweep.ts`:** the whole sweep, run locally, in parts if you like (`1/8`). On all 32 packages it tried 41,226 changes: `readOcf` refused 27,458, 11,753 gave a ledger, and 2,015 were refused by the history (1,327 as a `HistoryRefusal`, 688 as an `ImportRefusal`). None ended any other way, and no message had ", ,", "undefined" or "NaN" in it.
- **`ocf-history.test.tsx`:** the page's line and summary for five of these, a real crash still saying it's spillpoint's, and the two questions.

**What `readOcf` refuses that main read,** 13 of the sweep's 41,226 changes, with nothing newly read:
- **None from the last two commits.** The sweep doesn't try a certificate named in two places. The tests above do.
- **1 from the one before them:** Larkspur's transferred options, tx-32, issued under no plan.
- **12 from the second commit:** Larkspur's two transfers, tx-31 of options and tx-51 of a warrant, six each: the list emptied, its one id removed, the list missing, its id blank or unknown, and the result itself issued under another id.
- **None for a security named twice.** The sweep doesn't try that. The tests above do.
- **A wider run,** 233,672 changes with wrong types, zeros, negatives and other objects' ids: 4 more from your second review's commit, all an option's result under no plan, and 175 from your first's, all on a transfer of options or a warrant. The last commit refuses 200 more, each because the change makes two transactions name one certificate, or one name it twice. It changes no table that still reads, and nothing ends in another error.

**Against main:**
- **Every locked case is unchanged,** and every case package gives the same table, report, history and refusal, words included. I compared both engines' whole results on every exit, round, OCF, OCX, ledger and history case, and on `writeOcf`'s 534 packages.
- **On the sweep's 41,226 changes,** `readOcf` ends the same way as main's on all but those 13. Two more read the same table with the new note: Larkspur's 2025 plan with its approval date emptied or left out. Main's `readOcfLedger` threw another error on 717 of them. 325 of those now give a ledger and 392 a refusal.

**Wider, once, on the first commit, not in the repo:** 226,507 changes, with values of the wrong type, zeros, negatives, huge numbers and other objects' ids. Nothing ended in another error. I ran 76,233 of them on main's engine too, which is how I know what stopped reading.

## Assumptions added

O5 and O6 have your three rules as agreed, and O6's two New (12g) sentences from the last commit are marked agreed. These are mine, for what the rules don't settle, each marked **New (12g)**:
- **Several exercises, releases or conversions onto one certificate still read** (O5). See the open question.
- **What a retraction gives back is what it voids,** after a repurchase or on a later certificate (O6).
- **An exercise that names a retracted certificate and the one that replaced it** delivered its shares once (O6).
- **Plan stock consolidated with stock no plan issued, then retracted,** gives nothing back, since which of the two it voids would be a guess (O6). The pool can only be too small.
- **After a reverse split the note says "too big"** (O6). Your words say "too small", which is wrong when shares are combined.
- **A plan approved on or after the split's date, that nothing had named before it, gets no note** (O6). It was adopted in the new shares (O23, O26). Without this, Larkspur's locked report would gain the note, and so would Quillfern's if it had no pool adjustments.
- **A pool overdrawn because of the split says so** (O6). 60,000 issued of 100,000, then 2-for-1 with no adjustment, is 120,000 out of 100,000. Main read it with a pool of 40,000. It's refused as `pool_overdrawn`, its message ending "OCF doesn't record how a split changes a plan's total, and no pool adjustment follows tx-split, so plan's total may be in the shares before it".

**One case nothing can catch:** an exercise's certificate retracted, and replaced by one that names neither the plan nor the exercise. The pool is too big by its shares, since nothing in the package ties them to the plan.

Everything else 12g added, in O5, O15, O22, O23, O25, O27 and P20, is marked agreed or asked for.

## Open question

**Is it right that several exercises or conversions can share one certificate?** Your rule refuses a security named by two transactions, and I left these out of it. Refusing them too would mean refusing a package `writeOcf` writes from two locked cases, or changing what it writes, and OCF allows them. I'd keep the exception.

## Next

12e goes on once this merges, rebased on its merge commit, with a new shasum. I haven't touched it.

**For 12e's review note,** two things I found in `readOcf` and left alone. Neither is a crash or a wrong number on a sound package:
- **A transfer's result that's later retracted leaves its shares with nobody.** The transfer moved them, and the retraction voids where they went. The same for a reissuance's.
- **A transfer that names the certificate it takes from, or one already used up, as its result** loses the shares. Only a broken package does this.
