# History case 04, the refusals: derivation

20 fixtures, one for each `HistoryRefusal` term but the last two (`docs/ASSUMPTIONS.md` O27). Each is one change to OCF case 12's package (`ocf-12-ledger`), worked by hand.
- **`fixtures/<name>.json`:** each `{about, change}`, the change in C22's steps. Every object a fixture adds is our own, written by hand from OCF's spec (O12).
- **`expected.json`:** for each fixture, `refused`: its `term`, the OCF id it's `on` (`transaction`), that `date`, and its words (`message`).

The last two terms have no fixture, as the plan says:
- **`ledger_refused`** is the ledger's own refusal, in its words.
- **`last_table_differs`** is a safety net no case should reach.

**The words** follow the plan's example: the OCF id, its date, what it does, then what spillpoint's ledger holds, and the rule in brackets. None uses "must", "invalid", "illegal" or "you should" (L15), which a test holds.

**What each refusal is on** (O27): the first thing, by date in O26's order, that the history can't hold. Most are on a transaction. Four aren't plainly one transaction, and I settled them here (New, 12b3):
- **`several_plans`:** on the second plan's adoption, named by the plan's id, as its adoption event would be (O24), and dated as its adoption is (O23). Until then the ledger has one plan.
- **`plan_returns_mixed`:** on the first cancellation, by date, whose shares aren't all returned, the plan having returned another's.
- **`round_unclear`:** on the Financing, by its id, dated by its first issuance, as its round would be (O25).
- **`no_round_price`:** on the purchase whose price differs from the first.

**How each was checked,** before writing its result, as 12b2's fixtures were:
- **`readOcf` reads its package,** so the refusal is the history's, not `readOcf`'s. All 20 do, and will after 12c1's change to `readOcf` (O5), which none of them meets.
- **The history up to the refused date reads:** history-01's ledger, with what the fixture adds before that date, against `readOcf` on the package cut at each earlier transaction date.
  - **Every date but those below is the same.**
  - **The base's differ as history-01's do:** the plan's reserve before Oct 1, 2021, and D's retracted stock as of Mar 1, 2021.
  - **Three fixtures differ beyond those,** each as a note names (O28):
    - `several-plans`: the second plan's reserve before its adoption
    - `several-common-classes`: the second common class, which `readOcf` lists from the start
    - `named-before-retraction`: D's stock until its retraction
- **For three of the refusals,** the engine's locked ledger refuses the same event, in its words: a split with shares reserved under the plan (L10), a plan's total going down (L4), and a transfer of options (L9).
- **For `outstanding_terms`,** `readOcf` itself refuses the package cut at the SAFE's issuance, while it's outstanding.

I checked these through scripts in my scratchpad, not committed, and again from the committed fixture files.

## The plan and the classes

**`several-plans`:** a second stock plan, the 2023 Advisor Plan (`plan-2023`), approved Jan 1, 2023, reserving 200,000.
- **Refused:** `several_plans` on `plan-2023`, Jan 1, 2023.
- **The words:** "plan-2023, the 2023 Advisor Plan, adopted on Jan 1, 2023, is a second stock plan beside the 2021 Stock Plan, and spillpoint's ledger holds one plan (L4)."

**`several-common-classes`:** a second common class, Class B Common Stock, first issued on Jan 10, 2023 (tx-r1, 1,000,000 to Founder A).
- **Refused:** `several_common_classes` on its first issuance, tx-r1. An exercise, a split and `over_authorized` each take the ledger's one common class (O23).
- **The words:** "tx-r1, on Jan 10, 2023, issues Class B Common Stock, a second common class beside Common Stock, and spillpoint's ledger holds one common class (O23)."

**`split-with-the-plan-reserved`:** the plan's board approval moved to Aug 15, 2021, so its 1,000,000 are reserved when common splits on Sep 1.
- **`readOcf`** reads the split: no options are outstanding (O5).
- **The ledger** refuses it: shares are reserved under the plan (L10).
- **Refused:** `split` on tx-06.

**`plan-total-down`:** the plan's shares reserved set to 2,500,000 on Jun 1, 2025 (tx-r1), below the 3,000,000 set at the Series A. `readOcf` reads it, with a pool of 1,450,000. Refused: `plan_total_down` on tx-r1 (L4).

**`plan-returns-mixed`:** the plan decides grant by grant (`DEFINED_PER_PLAN_SECURITY`).
- **What's returned:** a return to pool (tx-r1) gives back all of the 100,000 tx-16 cancelled. Nothing gives back the 120,000 tx-32 cancels.
- **Why it's refused:** some cancelled shares go back and some don't, and the plan holds one answer (L4).
- **Refused:** `plan_returns_mixed` on tx-32, Jan 31, 2025.

## Grants

**`grant-outside-plan`:** Employee F granted 50,000 options at $0.40 on Jan 10, 2023 (tx-r1), naming no plan. `readOcf` draws it on no pool (O6). Refused: `grant_outside_plan`; with one plan, every grant draws on it (L4).

**`rsu`:** Employee F granted 50,000 RSUs under the plan on Jan 10, 2023 (tx-r1). Refused: `rsu` (L19).

**`option-transfer`:** Employee D transfers 50,000 of `opt-d1` to Trust V on Jan 10, 2023 (tx-r1, its result `opt-v0`, its balance `opt-d1b`). Refused: `option_transfer` (L9).

## Stock

**`stock-conversion`:** Fund U converts its 300,000 Seed Preferred, `ps-u1`, into 360,000 common on Jun 1, 2025 (tx-r1, the Seed's ratio of 6 for 5 since the Series A). Refused: `stock_conversion` (L13, L19).

**`consolidation`:** Employee C's `cs-c1` and `cs-c2` consolidated into `cs-c3` on Jun 1, 2025 (tx-r1).
- **Two lots:** `cs-c1` from C's own stock, and `cs-c2` from C's exercise.
- **Why it's refused:** no ledger event joins two lots (O23, answer 8).
- **Refused:** `consolidation` on tx-r1.

**`named-before-retraction`:** 100,000 of D's `cs-d0` repurchased on Mar 5, 2021 (tx-r1), three days before tx-05 retracts `cs-d0`.
- **What `readOcf` does:** it voids what's left of `cs-d0`.
- **Why it's refused:** "as if never issued" can't hold for a security something named (O24). The history can only tell when the retraction comes.
- **Refused:** `named_before_retraction` on tx-05, Mar 8, 2021.

**`net-exercise`:** Employee E exercises 50,000 options on Apr 15, 2023 (tx-17) and, as a net exercise, receives 30,000 common (tx-18), paying for the rest in options.
- **What `readOcf` does:** it reads it. An exercise's results aren't checked, since a net exercise delivers fewer shares than it exercises (O5).
- **Why it's refused:** the ledger turns exactly the options exercised into stock (L5).
- **Refused:** `results_dont_add_up` on tx-17, Apr 15, 2023.

Until this step's second commit, this fixture was a transfer whose result didn't add up (`results-dont-add-up`). From 12c1, `readOcf` refuses a transfer like that itself (O5), so it's now `readOcf`'s refusal, in `history-06-transfers-refused`. `results_dont_add_up` stays a history refusal for an exercise like this one, and for a warrant's exercise into another class (O23, O27).

## Rounds

**`conversion-price-outside-a-round`:** the Seed's conversion price adjusted to $1.10, a ratio of 12 for 11, on Jan 10, 2023 (tx-r1), with no round that day. Refused: `conversion_price_outside_round` (L12, L13).

**`conversion-price-not-issue-price`:** Series A's class converts at $0.95, a ratio of 20 for 19, where its price is $1.00.
- **Why it's refused:** a recorded round issues a series at its price (L13).
- **Refused:** `conversion_price_not_issue_price` on its first issuance, tx-27, May 1, 2024.

**`conversion-outside-a-round`:** Trust V's SAFE, $100,000 with a 20% discount from Mar 1, 2022 (tx-r1), converts into 104,166 Seed Preferred at $0.96 on Jun 1, 2023 (tx-r2, tx-r3), with no round that day.
- **Before the conversion,** the SAFE is outstanding through the Seed without converting, a warning, not a refusal (`not_converted_in_round`, L15). The history up to Jun 1, 2023 reads.
- **Refused:** `conversion_outside_round` on tx-r2 (L13).

**`conversion-in-part`:** Angel S's SAFE converts in the Seed into two securities, `ps-s1` for 200,000 and `ps-s2` for 60,416. Refused: `conversion_in_part` on tx-13; a SAFE or note converts whole into one lot (L13).

**`convertible-in-part`:** Trust V's SAFE, $100,000 at an $8,000,000 post-money cap from Jan 10, 2023 (tx-r1), is transferred in part on Jun 1, 2023 (tx-r2): $40,000 to Fund U, the $60,000 balance kept by Trust V. Refused: `convertible_in_part` on tx-r2 (L9, L11).

**`round-unclear`:** a Financing, "Seed and Series A" (`fin-x`), names the Seed's purchase (tx-12) and the Series A's two (tx-27, tx-28).
- **Why it's refused:** a round is one class's purchases (O25).
- **Refused:** `round_unclear` on `fin-x`, dated by its first issuance, Aug 1, 2022.

**`no-round-price`:** Series A's class gives no price, and its purchases disagree: Fund U's at $1.00 (tx-27), Seed Fund T's at $1.10 (tx-28).
- **What `readOcf` does:** it leaves the issue price blank.
- **Why it's refused:** with the purchases disagreeing, there's no price to record the round at (O25).
- **Refused:** `no_round_price` on tx-28, May 1, 2024.

## Terms

**`outstanding-terms`:** Angel S's SAFE has an exit multiple of 2, a Ratio of 2 to 1.
- **The package as a whole:** `readOcf` reads it, since on the package's date the SAFE has converted, and it checks a convertible's terms only then (O8).
- **On a date it's outstanding:** `readOcf` refuses it, as it does the package cut at Feb 1, 2022 ("safe-s1 has an exit multiple of 2/1; spillpoint pays a SAFE its purchase amount at a sale").
- **Refused:** `outstanding_terms` on tx-10, Feb 1, 2022.

## Against OCF 1.2.0's schemas

Each package was checked locally against OCF 1.2.0's schemas, as 12b2's were. Beyond case 12's own three failures (history-03's derivation lists them), two fixtures fail:
- **`consolidation`:** `TX_STOCK_CONSOLIDATION` isn't an object type in OCF 1.2.0. `readOcf` reads one from a newer package, as Larkspur's has, and the history refuses one of several lots, so it's here.
- **`round-unclear`:** its Financings file's manifest entry has no MD5, as none of the base's entries have.
