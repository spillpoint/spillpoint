# History case 03, what case 12 doesn't use: derivation

29 fixtures, each one change to OCF case 12's package (`ocf-12-ledger`), for a rule of `readOcfLedger`'s that case 12 doesn't use (`docs/ASSUMPTIONS.md` O22 to O28; `notes/plan-ocf-history.md`, section 8). The base is history-01, case 12's package read as a ledger. Each fixture is worked by hand from it (C22).

**Its files:**
- `fixtures/<name>.json`: each `{about, change}`, the change in C22's steps to case 12's package. Every object a fixture adds is our own, written by hand from OCF's spec (O12).
- `read.json`: for each fixture, what its change changes in history-01's reading:
  - its `ledger_change`, C21's steps to history-01's ledger
  - its report's counts, and the notes it adds or removes
  - the export's answers it adds or removes
  - the `sources` of each event it adds or changes, and the transactions it leaves out
- `expected.json`: for each fixture, what its ledger builds: every warning its events give, and its table as of the package's date, Dec 31, 2025, with that date's warnings (and, for the two expiry fixtures, as of Mar 1, 2025 too).

**How each was checked,** as history-01 was (O28):
- **Check 1:** the fixture's ledger as of each of its package's transaction dates, against `readOcf` on the package cut at that date.
  - **In every fixture,** 4 dates differ as history-01's do, from case 12 itself: Jan 15, Mar 1, Mar 8 and Sep 1, 2021, by the plan's reserve before its adoption, and as of Mar 1, 2021 by Employee D's retracted stock.
  - **Every other date is the same,** but where a fixture says otherwise below, each time a difference a note names.
- **Check 2:** its table as of Dec 31, 2025 against `readOcf`'s on the whole package. It's the same in every fixture but two, again where a note names the difference.
- **From the files:** I checked the fixtures again from the committed files, each package rebuilt from its own steps:
  - its counts, and its notes against `readOcf`'s that still apply
  - its warnings and its tables
  - its sources, every transaction named
  - its export answers, which leave the export asking only what the package doesn't say

  I used the engine's locked `readOcf`, `buildLedger`, `ledgerAsOf` and `writeOcf`, through scripts that aren't committed.
- **The reference can't build these ledgers:** like history-01's, each has a split, exercises and transfers, which it doesn't read.
- **Every package is checked against OCF 1.2.0's schemas,** locally (below).

## Warrants

**`warrant-exercised-in-part`.** Seed Fund T holds a warrant for 100,000 common at $0.50 (tx-w1, Jan 10, 2023, expiring Jan 10, 2030). It exercises it on Mar 1, 2024 (tx-w2) for 40,000 common, `cs-t1` (tx-w3).
- **Events:**
  - `tx-w1`, `issue_warrants`, the warrant `wt-t1`
  - `tx-w2`, an `exercise` of 40,000 into `cs-t1` at $0.50
  - `tx-w2:rest`, a `cancel` of the 60,000 not exercised, right after it

  OCF 1.2.0's warrant exercise has no quantity and no balance, so it closes the warrant (O23).
- **Notes:** `warrant_rest_cancelled` for tx-w2, and `warrant_expiry_not_kept` for `wt-t1`, whose expiry is after the package's date.
- **The export's answers:** the warrant's purchase price, $0.00. The export's own warrant for the rest, `wt-t1#2`, has a purchase price and a cancellation reason the package doesn't say, so they stay unanswered.
- **Built:** Seed Fund T holds 40,000 more common; the pool is unchanged.
- **Checked:** 16 of 20 dates the same.

**`warrant-expired`.** Fund U holds a warrant for 50,000 common at $0.80 (tx-w4, Jan 10, 2022), which expires unexercised on Jun 30, 2024.
- **Events:** `tx-w4`, and `wt-u1:expired`, a `cancel` of its 50,000, reason `expired`, on Jul 1, 2024, the day after. A ledger warrant has no expiry, and `readOcf` leaves one out after its expiry date, so the cancellation matches it at every date.
- **Notes:** `warrant_expiry_cancelled`. `readOcf`'s `expired_warrant_left_out` doesn't apply: the ledger cancels it.
- **The export's answers:** its purchase price, $0.00.
- **Checked:** 15 of 19 dates the same, Aug 1, 2024 among them, after the expiry. As of Dec 31, 2025 the table is the base's.

## Stock

**`stock-cancellation`.** 400,000 of Founder B's `cs-b1` cancelled on Mar 1, 2024 (tx-sc1), "Unvested shares forfeited when Founder B left."
- **Event:** `tx-sc1`, a `repurchase` with no price paid (`stock_cancellation_as_repurchase`), the ledger's one event that takes shares out of a stock lot. B's stock isn't the plan's, so it's retired, as `readOcf` has it.
- **Notes:** that one, and `text_not_carried` for its reason.
- **The export's answers:** the repurchase's price is asked, and the package says none, so it's unanswered.
- **Built:** B holds 3,600,000.
- **Checked:** 15 of 19 dates the same.

**`reissuance`.** B's `cs-b1` is reissued as `cs-b2` on Jan 20, 2023 (tx-ri1, tx-ri2), and 250,000 of `cs-b2` are repurchased at $0.25 on Mar 1, 2024 (tx-ri3).
- **Events:** the reissuance moves no shares, so it's no event. `cs-b2` stays in B's lot `cs-b1` (`kept_in_lot`), and tx-ri3 is a `repurchase` of `cs-b1` (O24).
- **Sources:** tx-ri1 and tx-ri2 are in `left_out`.
- **Built:** B holds 3,750,000.
- **Checked:** 16 of 20 dates the same.

**`plan-stock-repurchased`.** Employee F is issued 50,000 common under the plan at $0.10 on Jan 10, 2022 (tx-ps1, naming the plan), and 20,000 are repurchased at $0.10 on Jun 15, 2023 (tx-ps2).
- **Events:** `tx-ps1`, an `issue` `under_plan`, and `tx-ps2`, a `repurchase`. The plan returns what's cancelled, so the 20,000 go back to the pool (answer 6, L4, L8): `plan_stock_returned`.
- **Built:** F holds 30,000 common, and the pool is 1,920,000, where `readOcf`'s is 1,900,000, since it retires them (O6).
- **Checked:**
  - **Check 1:** 8 of 20 dates the same. The 12 that differ are the base's 4 and every date from Jun 15, 2023 on, each by the pool's 20,000 alone.
  - **Check 2:** differs by the same 20,000.

  Both are the difference O28 names for plan stock returned to the pool.

**`transfer-at-its-own-price`.** Trust V's 500,000 from Founder A (tx-21) are issued at $0.50, what it paid, where A's were $0.0001.
- **Reading:** a transfer moves shares at their terms, so the price isn't kept, `transfer_price_not_kept`, about `cs-v1`. Nothing else changes.
- **Checked:** 14 of 18 dates the same.

## SAFEs and notes

**`safe-changes-hands-twice`.** Angel S transfers the SAFE whole to Trust V on Mar 1, 2022 (tx-st1, its result `safe-s2` in tx-st2), and Trust V to Fund U on May 1, 2022 (tx-st3, `safe-s3` in tx-st4). It converts in the Seed for Fund U (tx-13 and tx-14, changed to name them).
- **Reading:** one SAFE, named by its last id, `safe-s3`, from its issuance on Feb 1, 2022 (`convertible_named_by_last_id`, O24).
- **Events:** two `transfer`s of it, `tx-st1` and `tx-st3`, and the Seed converting `safe-s3`.
- **The export's answers:** each transferred SAFE's seniority, `1`.
- **Built:**
  - **The Seed's warning** is about Fund U: "Fund U's 260,416 Seed Preferred, from its SAFE, …"
  - **Fund U holds** 560,416 Seed.
- **Checked:** 14 of 20 dates the same. Feb 1 and Mar 1, 2022 differ only by the SAFE's id, `safe-s1` and `safe-s2` in `readOcf`'s, `safe-s3` in the ledger's (O28). Its date in the issue order is its first issuance's in both.

**`safe-repaid`.** Trust V's SAFE, $100,000 at a $6,000,000 post-money cap (tx-sv1, Mar 1, 2022), is cancelled on Jun 1, 2022 (tx-sv2), "Repaid."
- **Events:** `tx-sv1`, a `safes` event, and `tx-sv2`, `end_convertible`, reason `repaid`, `writeOcf`'s word for it, so no text is lost.
- **The export's answers:** its seniority, `1`.
- **Checked:** 16 of 20 dates the same, with it outstanding between the two. As of Dec 31, 2025, the table is the base's.

**`note`.** Trust V's convertible note, $200,000 from Jan 15, 2025 (tx-n1): 6% simple interest, Actual/365, a 20% discount, a $15,000,000 cap and a repayment multiple of 1, its base with the pool.
- **Event:** `tx-n1`, a `notes` event, the note as `readOcf` reads one outstanding (O9), its interest from its issue date.
- **Notes:** `readOcf`'s `note_cap_read_as_pre_money`, which still applies.
- **The export's answers:** its seniority, `1`.
- **Built:** the note is outstanding on Dec 31, 2025, in `unconverted_notes`.
- **Checked:** 15 of 19 dates the same.

## Rounds

**`later-closing`.** Trust V buys 250,000 more Series A at $1.00 on Jun 15, 2024 (tx-lc1), 45 days after the round's first closing.
- **Event:** `tx-lc1`, a `later_closing` of `series_a` (O25, L12). Its amount is worked out, $250,000, so `purchase_amounts_worked_out` names the later closing.
- **The round's check:** on its whole size, and it gives the same warning as the base, on `series_a`.
- **Checked:** 15 of 19 dates the same.

**`later-closing-in-a-financing`.** The same later closing, with a Financing, "Series A", naming tx-27, tx-28 and tx-lc1.
- **Ids:** the round takes the Financing's id, `fin-series-a`, and the later closing names it.
- **The report:** `FINANCING` counts as read.
- **Notes:**
  - `financing_name_not_kept`
  - the round's `purchase_amounts_worked_out` and `no_term_sheet_field` now name `fin-series-a`
  - the later closing's `purchase_amounts_worked_out`
- **Sources:** `fin-series-a`'s are the Financing and tx-26 to tx-29.
- **The export's answers:** the Seed's adjusted rounding is now asked as `tx:fin-series-a:3`, in place of `tx:series_a:3`.
- **Built:** the base's warnings, the Series A's on `fin-series-a`.
- **Checked:** 15 of 19 dates the same.

**`financing-dated-otherwise`.** A Financing, "Seed", naming tx-12 and tx-14, dated Jul 29, 2022, where its issuances are dated Aug 1, 2022.
- **Reading:** the round is read by its issuances' dates (`financing_date_differs`), its id the Financing's, `fin-seed`, its name not kept. The Seed's notes and warning name `fin-seed`.
- **Checked:** 14 of 18 dates the same. Nothing happens on Jul 29.

**`cost-basis`.** The Seed's purchase (tx-12) gives a `cost_basis` of $3,000,000, and Fund U's Series A purchase (tx-27) one of $0.00.
- **The Seed's purchase:** the first is its amount, so the Seed's `purchase_amounts_worked_out` goes. It's the amount the base worked out, $3,000,000, so the ledger doesn't change.
- **Fund U's:** one at $0 is read as no amount, so its amount is worked out, and the Series A keeps its note (O25).
- **Checked:** 14 of 18 dates the same.

**`series-of-its-own`.** Angel S's SAFE converts into a class of its own, Seed Preferred (from SAFEs), `seed_safes`, at $0.96, with the Seed's rights and seniority and 300,000 authorized, first issued only by its conversion.
- **The round:** it's a series of its own in the Seed (R5, L13), `{id, name, original_issue_price: "0.96", authorized_shares: 300000}`, in the Seed's tier, after `seed` as the classes file lists them.
- **Notes:** `readOcf`'s three for `seed_safes`: anti-dilution, the participation cap, and the conversion rounding.
- **The export's answers:** its votes and rounding.
- **Built:** the preference warning goes. Angel S's shares carry a preference at their own price, $0.96, so there's nothing to say (L14).
- **Checked:** 14 of 18 dates the same.

**`two-rounds-on-one-date`.** On May 1, 2024, Trust V also buys 200,000 of a second class, Series A-2 Preferred, at $1.10 (tx-a2), with Series A's seniority, 1x non-participating.
- **Two rounds:** each class first issued that day is a round, in file order: `series_a`, then `series_a2`.
- **That date's adjustments:** its pool adjustment and the Seed's conversion price are the first round's (O26, New in 12b2). The second is worked out on the table after it, its tier `[["series_a", "series_a2"], ["seed"]]`.
- **Notes:** `readOcf`'s three for `series_a2`, its `purchase_amounts_worked_out` and `no_term_sheet_field`.
- **Built:** no new warning. $220,000 at $1.10 is 200,000 exactly, and the Seed's conversion price, $1.00 after the Series A, is the second round's to keep.
- **Checked:** 14 of 18 dates the same.

**`later-closing-readjusts`.** The later closing on Jun 15, 2024, with the Seed's conversion price readjusted that day to $0.98, a ratio of 60 for 49 (tx-lc2).
- **The round's conversion price:** within its 90 days, it's the round's as readjusted at its last closing, `{"seed": "0.98"}` (`later_closing_conversion_price`, O23, L12).
- **Sources:** tx-lc2 is among the round's sources.
- **Built:** the warning reads "falling from $1.20 to $0.98".
- **Checked:** 14 of 19 dates the same.
  - **May 1, 2024** differs also by the Seed's conversion price, $0.98 in the ledger from the round, $1.00 in `readOcf`'s until Jun 15: the difference O28 names.
  - **From Jun 15 on,** they agree.

**`round-price-from-purchases`.** Series A's class gives no price per share.
- **The history:** its purchases agree on $1.00, so that's its price (`round_price_from_purchases`, O25).
- **`readOcf`:** it leaves the issue price blank, to fill.
- **Checked:**
  - **Check 1:** 10 of 18 dates the same.
  - **The other 8:** the base's 4, and each date from May 1, 2024, where `readOcf`'s table has the blank and the ledger's $1.00.
  - **Check 2:** with the blank filled with $1.00, the same. That's the difference O28 now names (New in 12b2).
  - **No blank** is left in the history.

## The plan

**`plan-stockholder-approval`.** The plan gives no board approval date, only a stockholder approval date, Sep 15, 2021.
- **Reading:** the adoption is dated Sep 15 (`plan_adoption_dated`, field `stockholder_approval_date`).
- **Checked:** 14 of 18 dates the same, `readOcf`'s reserve still counted from the start.

**`plan-no-approval-date`.** The plan gives no approval date. Its adoption is dated by the first transaction naming it, tx-07's grant on Oct 1, 2021: `plan_adoption_dated`, with no field. The ledger doesn't change. 14 of 18 dates the same.

**Each cancellation behavior,** O23. The base's is `RETURN_TO_POOL`.
- **`plan-retire`** and **`plan-hold-as-capital-stock`:** cancelled grants don't go back, so `returns_to_pool` is false. The 220,000 cancelled stay out of the pool, 1,730,000 on Dec 31, 2025, as `readOcf` has it. 14 of 18 dates the same.
- **`plan-defined-all-returned`:** `DEFINED_PER_PLAN_SECURITY`, with a return to pool after each cancellation for all of its shares (tx-rp1, tx-rp2). Every cancelled share is returned, so it's true (`plan_answer_from_returns`).
  - **The returns:** they're in no event, read into the plan's answer, so they're in `left_out`.
  - **Notes:** their words aren't carried (`text_not_carried`).
  - **Checked:** 14 of 18 dates the same.
- **`plan-defined-none-returned`:** the same behavior with no returns. None is returned, so it's false (`plan_answer_from_returns`). The pool is 1,730,000. 14 of 18 dates the same.
- **`plan-no-behavior-nothing-cancelled`:** no behavior, and the two cancellations (tx-16, tx-32) taken out, so nothing under the plan is cancelled.
  - **The plan's question:** OCF doesn't settle it, so `returns_to_pool` is a blank and asked, `{plan, field: "returns_to_pool"}` (L4).
  - **The fill:** nothing goes back either way, so it changes no table. The case fills it with true to build its tables.
  - **What goes with the cancellations:** their events (removed by their places, `events[20]` and `events[11]`), their sources, their reasons' notes and their export answers.
  - **Built:** E keeps 100,000 options and F 120,000, and the pool is 1,730,000, as `readOcf` has it.
  - **Checked:** 12 of 16 dates the same.

## The rest

**`grant-past-expiry`.** Employee D's first grant, `opt-d1`, 200,000 at $0.10, expires on Dec 31, 2024.
- **As of a date after it,** the grant is out, its 200,000 back in the pool (L18): 2,150,000 on Mar 1 and Dec 31, 2025, with `grant_past_expiry` as of each.
- **The table after the last event** still has it, as every table after an event does (L2).
- **`readOcf`'s `expired_option_left_out`** is the ledger's warning, not a note (O22).
- **Checked:** 14 of 18 dates the same.

**`grant-expiring-after-the-last-transaction`.** The same grant expires on Jun 30, 2025, after the last transaction (Mar 1, 2025) and before the package's date.
- **As of Mar 1, 2025:** it's in the table, the pool 1,950,000.
- **As of Dec 31, 2025:** it's out, the pool 2,150,000, with `grant_past_expiry`.
- **Modeling** starts as of the package's date, so Payouts pays `readOcf`'s table (P20).
- **Checked:** 14 of 18 dates the same.

**`option-grant-type`.** An OCF 1.1 package: Employee D's grant of Nov 15, 2022 (tx-15) is an `OPTION` whose `option_grant_type` is `NSO`.
- **Reading:** its `kind` is `nso` (O23).
- **Checked:** 14 of 18 dates the same.

**`authorized-shares-adjusted`.** Common's authorized shares raised to 40,000,000 and the Seed's to 5,000,000 on Apr 15, 2024 (tx-au1, tx-au2).
- **Reading:** each class's are its latest as of the package's date (answer 7): common's 40,000,000 in the company record, the Seed's 5,000,000 on its round's series (`authorized_as_of`, each class).
- **The adjustments** are set aside, counted in `not_needed` as `readOcf` counts them, and in `left_out`.
- **Checked:** 15 of 19 dates the same.

**`set-aside`.** One of each object `readOcf` sets aside (O10, O23), added to case 12's package:
- **Their own files, each listed in the manifest:** a legend template, vesting terms, a valuation and a document.
- **On the issuer:** its authorized shares (`issuer_authorized_set_aside`).
- **Among the transactions:**
  - a stock, an equity compensation, a plan security and a convertible acceptance
  - a vesting start, event and acceleration
  - two stakeholder change events
  - the issuer's authorized shares adjusted

None is an event, so they're all in `not_needed` and their transactions in `left_out`. The acceleration's reason isn't noted, since an object set aside isn't read (O23). A warrant acceptance needs a warrant, which case 12 hasn't, so it's not among them; `ocf-02` sets one aside for `readOcf`, and the history counts it as `readOcf` does. 21 of 25 dates the same.

## Against OCF 1.2.0's schemas

Each package was checked locally against OCF 1.2.0's schemas (O12: fetched into `local/`, never committed), with `scripts/ocf-schema-check.py`'s own loader and checker, file by file and object by object. Case 12's own package, unchanged since 04c, fails 1.2.0's schemas in three ways, and every fixture has them:
- **Its manifest** gives no MD5 for each file, which 1.2.0 requires, and doesn't list the legend, vesting terms and valuations files, which 1.2.0 requires even when empty.
- **The SAFE's exit multiple** is written `"1"`, where 1.2.0 types it as a Ratio (11m's review). The SAFEs and the note the fixtures add write it as a Ratio.
- **The repricing,** tx-19, isn't in OCF 1.2.0 (O18). `readOcf` reads it from a newer package.

Beyond those, the fixtures fail only where they say:
- **The Financings fixtures and `set-aside`:** each new manifest entry has no MD5, as every one of the base's.
- **`option-grant-type`** is an OCF 1.1 package, so 1.2.0's schemas don't check it. Its version is 1.1.0, and `option_grant_type` is an OCF 1.1 field that 1.2.0 still has.
- **`set-aside`** has three things 1.2.0 doesn't:
  - **The two stakeholder change events,** `CE_STAKEHOLDER_STATUS` and `CE_STAKEHOLDER_RELATIONSHIP`: not object types in OCF 1.2.0.
  - **`TX_ISSUER_AUTHORIZED_SHARES_ADJUSTMENT`:** an object type in 1.2.0, but its transactions file doesn't list it among the types it holds.

  `readOcf` sets all three aside (`ocf-02`), so the history counts them as it does.
