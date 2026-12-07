# History case 01, Quillfern Labs: derivation

Quillfern Labs is fictional. OCF case 12 (`ocf-12-ledger`) writes its five years as an OCF package of 34 transactions, and `readOcf` reads it into one cap table as of Dec 31, 2025, edge case 25's. Ledger case 01 (`ledger-01-quillfern`) records the same five years by hand, as 18 events. This case reads case 12's package into a ledger (`docs/ASSUMPTIONS.md` O22 to O28): what `readOcfLedger` gives, worked here by hand.

**Its files** (C22):
- `read.json`: what `readOcfLedger` gives, `result`: the ledger, its blanks and its report. Beside it, each event's OCF transactions (`sources`) and the two left out (`left_out`).
- `expected.json`: what the ledger builds. As of each of ledger-01's 17 dates, its table is ledger-01's table after its last event that date. Its events give ledger-01's two warnings, in the same words.

**The acceptance case:** read from its export, Quillfern's history gives the tables a founder recorded by hand from its papers.

The reference doesn't read splits, exercises, cancellations, repricings, repurchases or transfers yet, so like ledger-01 this case is worked by hand (C21, C22).

## The company, its holders and its plan

From the package (O23):
- **The company:** Quillfern Labs, Inc., the issuer's legal name; incorporated Jan 15, 2021, its formation date; its state `DE`, as OCF 1.2.0 writes it, a code; par value $0.00001, the common class's.
- **Authorized shares:** common's 30,000,000 in the company record; the Seed's 4,000,000 and Series A's 5,000,000 with each round's series (L16). No adjustment changes them. The issuer gives none of its own.
- **Holders:** the ten stakeholders, by id and legal name. Founders A and B and Employees C to F and Angel S are `INDIVIDUAL`, so people. Seed Fund T, Fund U and Trust V are `INSTITUTION`, so organizations. Employee F, who ends with nothing, is kept (L21).
- **The plan:** the 2021 Stock Plan, `plan`. Its cancellation behavior is `RETURN_TO_POOL`, so `returns_to_pool` is true, and nothing is left to ask.
- **The plan's adoption** is its initial reserve, 1,000,000, a `plan_increase` with the plan's id, `plan`. It's dated Oct 1, 2021, its board approval date (`plan_adoption_dated`, field `board_approval_date`).

## The events

One event for each transaction, but where OCF writes one thing as several (O23). Each event's id is its first transaction's, a round's its series', and the adoption's the plan's (O24). Lots keep the package's security ids.

| # | Date | Event | From | What it records |
|---:|---|---|---|---|
| 1 | Jan 15, 2021 | `tx-01` | tx-01 | Founder A 3,000,000 common, `cs-a1`, at $0.0001 |
| 2 | Jan 15, 2021 | `tx-02` | tx-02 | Founder B 2,000,000 common, `cs-b1`, at $0.0001 |
| 3 | Mar 1, 2021 | `tx-03` | tx-03 | Employee C 400,000 common, `cs-c1`, at $0.0001 |
| | Mar 1, 2021 | | tx-04 | Employee D 400,000 common, `cs-d0`: left out with its retraction |
| | Mar 8, 2021 | | tx-05 | `cs-d0` retracted: left out (`retracted_left_out`) |
| 4 | Sep 1, 2021 | `tx-06` | tx-06 | common splits 2 for 1, ratio 2 ÷ 1 |
| 5 | Oct 1, 2021 | `plan` | the plan | the plan's adoption: 1,000,000 reserved |
| 6 | Oct 1, 2021 | `tx-07` | tx-07 | C 100,000 options at $0.10, `opt-c1`, expiring Oct 1, 2031, an ISO |
| 7 | Oct 1, 2021 | `tx-08` | tx-08 | D 200,000 options at $0.10, `opt-d1`, the same |
| 8 | Oct 1, 2021 | `tx-09` | tx-09 | E 150,000 options at $0.10, `opt-e1`, the same |
| 9 | Feb 1, 2022 | `tx-10` | tx-10 | Angel S's SAFE, `safe-s1`: $250,000, a 20% discount, no cap |
| 10 | Aug 1, 2022 | `seed` | tx-11 to tx-14 | the Seed, a recorded round (below) |
| 11 | Nov 15, 2022 | `tx-15` | tx-15 | D 300,000 options at $0.40, `opt-d2`, expiring Nov 15, 2032, an ISO |
| 12 | Mar 1, 2023 | `tx-16` | tx-16 | 100,000 of `opt-e1` cancelled, with no reason (below) |
| 13 | Apr 15, 2023 | `tx-17` | tx-17, tx-18 | E exercises 50,000 of `opt-e1`: `cs-e1`, at $0.10 |
| 14 | Jun 1, 2023 | `tx-19` | tx-19 | `opt-d2` repriced to $0.25 |
| 15 | Sep 1, 2023 | `tx-20` | tx-20 to tx-22 | A transfers 500,000 of `cs-a1` to Trust V, `cs-v1`. The balance, `cs-a2`, stays in `cs-a1` (`kept_in_lot`) |
| 16 | Dec 1, 2023 | `tx-23` | tx-23 | 200,000 of `cs-c1` repurchased at $0.00005 |
| 17 | Feb 1, 2024 | `tx-24` | tx-24, tx-25 | C exercises 100,000 of `opt-c1`: `cs-c2`, at $0.10 |
| 18 | May 1, 2024 | `series_a` | tx-26 to tx-29 | the Series A, a recorded round (below) |
| 19 | Aug 1, 2024 | `tx-30` | tx-30 | C 400,000 options at $0.25, `opt-c3`, expiring Aug 1, 2034, an ISO |
| 20 | Aug 1, 2024 | `tx-31` | tx-31 | F 120,000 options at $0.25, `opt-f1`, the same |
| 21 | Jan 31, 2025 | `tx-32` | tx-32 | all 120,000 of `opt-f1` cancelled, with no reason |
| 22 | Mar 1, 2025 | `tx-33` | tx-33, tx-34 | Seed Fund T transfers 300,000 of `ps-t1` to Fund U, `ps-u1` |

**34 transactions:**
- 15 are an event each: tx-01, 02, 03, 06, 07, 08, 09, 10, 15, 16, 19, 23, 30, 31 and 32.
- 17 make 6 events: the Seed and the Series A, four each; the two exercises, two each; the two transfers, three and two.
- Two are left out: D's issuance and its retraction.

The plan's adoption is the 22nd event, from the plan, not a transaction.

**Each event as it's read** (O23):
- **A common issuance** is an `issue` of one line. Its `price_paid` is its share price, and it names no plan, so it isn't `under_plan`.
- **A grant's** `kind` is `iso`, from `OPTION_ISO`.
- **An exercise's** `price_paid` is its result's share price.
- **A cancellation** has no reason. "Unvested when Employee E left." and "Left before the one-year cliff." aren't `writeOcf`'s "Cancelled.", "Expired." or "Forfeited.", so the words aren't kept (`text_not_carried`).
- **A transfer** names its result as the new lot. Its result's share price is its source's, $0.0001 and $1.20, so nothing is lost there (`transfer_price_not_kept` isn't given).
- **The SAFE** is read as `readOcf` reads one outstanding (O8): its amount, its discount, and no cap field, since it has none.

**Numbers** are as `readOcf` writes them, in plain form: the strikes "0.1", "0.4" and "0.25", an exercise's price "0.1", the discount "0.2". A round's price and its conversion price stay as written, "1.20" and "1.00", since L14 reads a stated price by its places (O22).

**Order on one date** is `readOcf`'s (O26): file order, a split first, which Sep 1, 2021 has alone.
- **Jan 15, 2021:** A's stock, then B's.
- **Oct 1, 2021:** the adoption comes first, then the three grants.
- **The Seed's date:** the round takes tx-11's place, its first transaction.
- **The Series A's:** tx-26's place.

## The rounds, as recorded

A preferred class's first issuance makes a round on its date (O25); the package has no Financing.

**The Seed** (`seed`, Aug 1, 2022):
- **Its series:** Seed Preferred, 1x. Its participation cap equals its preference, so it's non-participating (O4), with no anti-dilution (O11) and 4,000,000 authorized.
- **Its price:** $1.20, the class's, written `1.20`.
- **Its purchase:** Seed Fund T's `ps-t1`, 2,500,000 shares. The package gives no `cost_basis`, so the amount is the shares × the price, $3,000,000 (`purchase_amounts_worked_out`).
- **Its conversion:** tx-13 converts `safe-s1` into tx-14's `ps-s1`, 260,416 shares of the Seed.
- **The rest:** its seniority `[["seed"]]`, and tx-11's 2,000,000 as `plan_shares_reserved`.
- **Its check:** the class's conversion price as first issued is $1.20, its price, so it's read.

**The Series A** (`series_a`, May 1, 2024):
- **Its series:** Series A Preferred, 1x, participating with a cap of 2.5x, with no anti-dilution and 5,000,000 authorized.
- **Its price:** $1.00, written `1.00`.
- **Its purchases:** Fund U's `pa-u1`, 3,000,000 shares, and Seed Fund T's `pa-t1`, 500,000, at $3,000,000 and $500,000, worked out (`purchase_amounts_worked_out`).
- **The rest:** its seniority by class seniority, 3 over 2, `[["series_a"], ["seed"]]`; tx-26's 3,000,000 as `plan_shares_reserved`; and tx-29's adjustment of the Seed as `conversion_prices`, `{"seed": "1.00"}`.

**Neither round has a term sheet's pre-money or pool target** in OCF, so each gets `no_term_sheet_field`. These are ledger-01's two rounds, but for the prices' written places and the amounts worked out, which give the same amounts.

## The report

**`read` and `not_needed`** are case 12's import's: every object type counted as `readOcf` counts it, and nothing set aside. The package has no Financing.

**`readOcf`'s notes that still apply** (O22):
- the four fields OCF has no field for: dividends, conversion groups, a carve-out and the sale's date
- convertible seniority ignored
- for each series, its anti-dilution, its participation cap read as including the preference, and its conversion rounding

**Two of `readOcf`'s notes are gone:**
- `issued_at_other_price` for `ps-s1` is now the Seed's warning (below).
- `left_out_stakeholder` for Employee F is gone because the ledger keeps every holder (L21).

**The history's own:**
- `plan_adoption_dated`, the plan, field `board_approval_date`
- `retracted_left_out`, `cs-d0`
- `text_not_carried` for tx-05, tx-13, tx-16 and tx-32, each field `reason_text`
- `kept_in_lot`, `cs-a2`
- `purchase_amounts_worked_out` and `no_term_sheet_field` for each round

**No blanks:** the plan says what happens to cancelled grants, the SAFE has no cap whose timing is missing, and each series' participation is settled by its cap.

## The export's answers

`export_answers` (12b2, Jordan's answer 3 to 12b1) is what the package says that an export of this ledger would ask (O22). `writeOcf` lists its blanks at each event's date and at Dec 31, 2025; each answer is the blank as it lists it and the value as the package writes it:

| The export asks | It's `writeOcf`'s | The package says |
|---|---|---|
| common's votes per share | `common` | `"1"` |
| the SAFE's seniority | `tx:tx-10:1`, its issuance | `1`, tx-10's |
| the Seed's votes per share and conversion rounding | `seed` | `"1"`, `"NORMAL"` |
| the reason for the cancellation of 100,000 of `opt-e1` | `tx:tx-16:1` | "Unvested when Employee E left.", tx-16's |
| the rounding of the Seed's conversion price adjusted in the Series A | `tx:series_a:3` | `"NORMAL"`, tx-29's |
| Series A's votes per share and conversion rounding | `series_a` | `"1"`, `"NORMAL"` |
| the reason for the cancellation of `opt-f1` | `tx:tx-32:1` | "Left before the one-year cliff.", tx-32's |

With them filled in, the export asks nothing else at any of those dates but `generated_at`, which the page stamps and never asks (P18). The reasons' words aren't in the ledger (`text_not_carried`), but an export after the import writes them back.

## The tables

**As of each of ledger-01's 17 dates, this ledger's table is ledger-01's,** its table after its last event that date. Each event here moves what ledger-01's event of the same date moves:
- **Jan 15, 2021:** tx-01 and tx-02 together are ledger-01's `founders`.
- **Oct 1, 2021:** tx-07 to tx-09 are its `first_grants`.
- **Aug 1, 2024:** tx-30 and tx-31 are its `grants_c3_f1`.
- **The rest,** event for event.

None of the grants has expired by any of these dates, the first expiry being Oct 1, 2031, so a table as of a date is the table after its last event (L2, L18).

**The last of them, Mar 1, 2025:**
- A 5,500,000, B 4,000,000, C 700,000 common and 400,000 options at $0.25
- D 200,000 options at $0.10 and 300,000 at $0.25, E 50,000 common
- Angel S 260,416 Seed
- Seed Fund T 2,200,000 Seed and 500,000 Series A, Fund U 300,000 Seed and 3,000,000 Series A, Trust V 500,000 common
- the pool 1,950,000

That's edge case 25's table, and so case 12's import as of Dec 31, 2025, the package's date: nothing happens after Mar 1, 2025.

**The warnings** are ledger-01's two, in the same words:
- **The Seed, about `ps-s1`:** Angel S's 260,416 Seed Preferred, from its SAFE, issued at $0.96 a share but carrying Seed Preferred's $1.20 preference (`conversion_preference_above_price`).
- **The Series A, about the Seed:** its conversion price falling from $1.20 to $1.00 with no anti-dilution recorded (`conversion_price_without_anti_dilution`).

Each price in the words is written to the cent at least: the Seed's `1.20` and ledger-01's `1.2` both read "$1.20", and the Series A's `1.00` and ledger-01's `1` both read "$1.00". No count differs from the round worked out at its price:
- 2,500,000 is $3,000,000 ÷ $1.20 exactly.
- 260,416 is $250,000 ÷ $0.96, rounded down.
- 3,000,000 and 500,000 are their amounts ÷ $1.00.

So there's no `recorded_differs`, and no other warning, as in ledger-01.

## How it was checked

**Against the package, as the plan's check 1 has it** (O28): the ledger as of each of the package's 18 transaction dates, against `readOcf` on the package cut at that date, compared as C16 compares an import, the issue order as R25 reads it.
- **14 dates are the same.**
- **The other 4 differ only as the notes say:**

  | As of | `readOcf` cut there | This ledger | Why |
  |---|---|---|---|
  | Jan 15, 2021 | the pool 1,000,000 | 0 | `readOcf` counts the plan's reserve from the package's first day; the ledger from its adoption on Oct 1, 2021 (`plan_adoption_dated`) |
  | Mar 1, 2021 | the pool 1,000,000; Employee D 400,000 common | 0; no D | the reserve, and D's stock, which `readOcf` holds until its retraction on Mar 8 and the ledger never does (`retracted_left_out`) |
  | Mar 8, 2021 | the pool 1,000,000 | 0 | the reserve |
  | Sep 1, 2021 | the pool 1,000,000 | 0 | the reserve |

**Check 2:** as of Dec 31, 2025, the ledger's table equals `readOcf`'s on the whole package, case 12's import, its issue order `seed`, `series_a` in both.

**Against ledger-01:** as of each of its 17 dates, this ledger's table equals ledger-01's, and its warnings are ledger-01's, exactly. I checked both with the engine's locked `buildLedger`, `ledgerAsOf` and `readOcf`, through a script that isn't committed. The derivation above is what they're checked against.

## What differs from ledger-01's events, and why

The tables don't differ; the events do. Each difference is the package's, read as O23 reads it:
- **One event per transaction** (answer 4): the founders' stock is two events, not one, and so are each date's grants.
- **Ids:**
  - each event is named by its transaction
  - the adoption by the plan, `plan`
  - the rounds by their series, `seed` and `series_a`, as in ledger-01
- **The state** is `DE`, the package's code, where ledger-01 has "Delaware".
- **What the package says that ledger-01 left out:**
  - each common issuance's and exercise's price paid
  - the repurchase's price, $0.00005
  - each grant's kind, an ISO

  None of them changes a table.
- **Prices:** the rounds' prices and the Seed's new conversion price are as written, `1.20`, `1.00` and `1.00`, where ledger-01 has `1.2`, `1` and `1`. A strike is in plain form, `0.1`, as in ledger-01.
- **The SAFE** has no `post_money_cap` field, where ledger-01's is `null`. Both mean no cap.
