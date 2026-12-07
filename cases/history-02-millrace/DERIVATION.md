# History case 02, Millrace Robotics: derivation

Millrace Robotics is fictional, the main worked case (`cases/millrace/CASE.md`). OCF case 11 (`ocf-11-millrace`) writes its cap table after the Series B as an OCF package, every price to ten places, rounded to nearest, as an export would. `readOcf` reads it, as of Mar 31, 2025, into Millrace's locked table at those prices. Ledger case 04 (`ledger-04-millrace-recorded`) records Millrace as issued, its prices to six places, with each round's term sheet. This case reads case 11's package into a ledger (`docs/ASSUMPTIONS.md` O22 to O28): what `readOcfLedger` gives, read here by hand.

**Its files** (C22):
- `read.json`, by hand: what `readOcfLedger` gives, `result`, and each event's OCF transactions (`sources`). With them:
  - `fill`: the one blank, filled as Millrace's locked case has it, for building the tables.
  - `fixtures`: what its fixture changes in the reading.
- `fixtures/cost-basis.json`: one change to case 11's package, the four purchases' amounts from their papers.
- `expected.json`, by the reference (`reference/history.py`, `tables_generated_by`): every event's table, movements, pool change and warnings, from the ledger with its blank filled, as `build_ledger` gives them for a ledger case (C21). For the fixture, every warning and the table after each event a warning is on, as ledger-05's fixtures give them.

The reference doesn't read OCF (C16), so the reading is by hand and the tables are the reference's. Every event here is one the reference reads (`issue`, `safes`, `plan_increase`, `grant_options`, `recorded_round`).

## The company, its holders and its plan

From the package (O23):
- **The company:** Millrace Robotics, Inc.; incorporated Jan 15, 2021, the issuer's formation date; its state `DE`; par value $0.00001, the common class's.
- **Authorized shares:** common's 60,000,000 in the company record, and each series' 20,000,000 with its round, the package's.
- **Holders:** the nine stakeholders, by id and legal name. Ana, Dev, Lena, Priya and Marcus are `INDIVIDUAL`, so people. Harbor Lane, Ridgeline, Cobalt and "Other employees" are `INSTITUTION`, so organizations.
- **The plan:** the 2021 Equity Incentive Plan, `RETURN_TO_POOL`, so `returns_to_pool` is true. Its adoption, the 1,182,033 it reserves, is dated Oct 1, 2021, its board approval date (`plan_adoption_dated`).

## The events

Lots keep the package's security ids, and events their transactions' ids, a round its series' and the adoption the plan's (O24). The package has no Financing.

| # | Date | Event | From | What it records | Pool after |
|---:|---|---|---|---|---:|
| 1 | Feb 1, 2021 | `tx-01` | tx-01 | Ana 5,500,000 common, `sec-01`, at $0.00001 | 0 |
| 2 | Feb 1, 2021 | `tx-02` | tx-02 | Dev 4,500,000 common, `sec-02`, the same | 0 |
| 3 | Jun 1, 2021 | `tx-03` | tx-03 | Lena 638,297 common, `sec-03`, the same | 0 |
| 4 | Sep 15, 2021 | `tx-04` | tx-04 | Priya's SAFE, `safe_priya`: $300,000, a $5,000,000 post-money cap, no discount | 0 |
| 5 | Sep 15, 2021 | `tx-05` | tx-05 | Marcus's SAFE, `safe_marcus`: $150,000, the same terms | 0 |
| 6 | Oct 1, 2021 | `plan` | the plan | the plan's adoption: 1,182,033 reserved | 1,182,033 |
| 7 | Oct 1, 2021 | `tx-06` | tx-06 | Lena 40,000 options at $0.05, `opt-06`, expiring Oct 1, 2031, an ISO | 1,142,033 |
| 8 | Oct 1, 2021 | `tx-07` | tx-07 | Other employees 450,000 at $0.05, `opt-07`, the same | 692,033 |
| 9 | Jun 30, 2022 | `seed` | tx-08 to tx-13 | the Seed, a recorded round (below) | 3,883,370 |
| 10 | Jan 15, 2023 | `tx-14` | tx-14 | Other employees 1,100,000 at $0.11, `opt-14`, expiring Jan 15, 2033 | 2,783,370 |
| 11 | Sep 30, 2023 | `series_a` | tx-15 to tx-17 | the Series A, a recorded round | 4,336,363 |
| 12 | Jun 1, 2024 | `tx-18` | tx-18 | Dev 250,000 at $0.42, `opt-18`, expiring Jun 1, 2034 | 4,086,363 |
| 13 | Jun 1, 2024 | `tx-19` | tx-19 | Lena 300,000 at $0.42, `opt-19`, the same | 3,786,363 |
| 14 | Jun 1, 2024 | `tx-20` | tx-20 | Other employees 2,250,000 at $0.42, `opt-20`, the same | 1,536,363 |
| 15 | Mar 31, 2025 | `series_b` | tx-21 to tx-23 | the Series B, a recorded round | 5,101,136 |

**23 transactions:**
- 11 are an event each.
- 12 make the three rounds: six, three and three.
- None is left out.

The SAFEs are read as `readOcf` reads one outstanding (O8): their timing is `POST_MONEY`, and with no discount given, the discount is 0. Each grant is an ISO, `OPTION_ISO`.

## The rounds, as recorded

A preferred class's first issuance makes a round on its date (O25).

**The Seed** (`seed`, Jun 30, 2022, at tx-08's place):
- **Its price:** $0.4635148503, the class's, as written.
- **Its purchase:** Harbor Lane's `sec-09`, 5,393,570 shares.
- **The series of its own:** Seed Preferred (from SAFEs) is first issued that day only by conversion, tx-10's and tx-12's results, so it's a series of its own in the round (R5, L13). It's `seed_safes`, at $0.3849300316, with 20,000,000 authorized and the Seed's rights, 1.5x non-participating. Priya's `sec-11` is 779,362 shares and Marcus's `sec-13` 389,681.
- **Its seniority:** both classes are seniority 2, one tier, `[["seed_safes", "seed"]]`, in the classes file's order (O25).
- **Its plan:** tx-08's 4,373,370 as `plan_shares_reserved`.

**The Series A** (`series_a`, Sep 30, 2023):
- **Its price:** $2.0754715977.
- **Its purchases:** Ridgeline's `sec-16`, 4,336,363 shares, and Harbor Lane's `sec-17`, 1,445,454.
- **Its series:** 1.25x, participating with a 2.75x cap.
- **The rest:** seniority 3 over the Seed's tier; tx-15's 5,926,363 as `plan_shares_reserved`.

**The Series B** (`series_b`, Mar 31, 2025):
- **Its price:** $1.0821118250, as written, with its last zero.
- **Its purchase:** Cobalt's `sec-22`, 9,241,189 shares.
- **Its series:** 2x. Its participation is a blank: the class gives no participation cap, and OCF has no field saying a series participates without one (O4), so `readOcf` lists it to fill, as this does.
- **The rest:** seniority 4; tx-21's 9,491,136 as `plan_shares_reserved`; and tx-23's adjustment of Series A as `conversion_prices`, `{"series_a": "1.8247520242"}`.

Every series has no anti-dilution, since OCF has no field for it (O11). Each round gets `no_term_sheet_field`: OCF gives no pre-money or pool target.

**The purchases' amounts.** The package gives no `cost_basis`, so each amount is its shares × its round's price, exactly, and each round gets `purchase_amounts_worked_out`:

| Purchase | Shares × price | Its papers' amount |
|---|---:|---:|
| Harbor Lane, Seed | 5,393,570 × $0.4635148503 = $2,499,999.791132571 | $2,500,000 |
| Ridgeline, Series A | 4,336,363 × $2.0754715977 = $8,999,998.2438171651 | $9,000,000 |
| Harbor Lane, Series A | 1,445,454 × $2.0754715977 = $2,999,998.7227818558 | $3,000,000 |
| Cobalt, Series B | 9,241,189 × $1.0821118250 = $9,999,999.893959925 | $10,000,000 |

Each worked-out amount ÷ its price gives back its shares exactly, so the check can't question it.

## The export's answers

`export_answers` (12b2) is what the package says that an export of this ledger would ask (O22), at any event's date or Mar 31, 2025:
- **Each class's votes per share,** `"1"`, and each series' conversion rounding, `"NORMAL"`: common, `seed`, `seed_safes`, `series_a` and `series_b`.
- **Each SAFE's seniority,** `1`, from tx-04 and tx-05, as `writeOcf`'s `tx:tx-04:1` and `tx:tx-05:1`.
- **The rounding of Series A's conversion price adjusted in the Series B,** `"NORMAL"`, from tx-23, as `writeOcf`'s `tx:series_b:2`.

With them filled in, the export asks nothing else but `generated_at`, which the page stamps (P18).

## The blank, and how the tables fill it

`to_fill` has one blank, Series B's participation, as `readOcf`'s import has. No blank changes a count. To build the tables, `fill` gives it Millrace's own, `participating`, with no cap (the locked case's Series B), and the last table is compared with case 11's import with the same blank filled.

## The report

**`read` and `not_needed`** are case 11's import's. Its empty legend, vesting and valuation files hold nothing to set aside.

**`readOcf`'s notes, all of which still apply:**
- the four fields OCF has no field for
- convertible seniority ignored
- each series' anti-dilution and conversion rounding
- the participation cap read as including the preference, for the three series with one
- Series A's conversion ratio rounded

**The history's own:**
- `plan_adoption_dated`, the plan, field `board_approval_date`
- `text_not_carried` for tx-10's and tx-12's "Converted in the Seed."
- `purchase_amounts_worked_out` and `no_term_sheet_field` for each round

## The tables, from the reference

`expected.json` is `reference/history.py`'s, from the ledger with its blank filled. The pool after each event is in the events' table above.

**The warnings,** three:
- **Two on the Seed, each within rounding** (`recorded_differs`, `within_rounding`): Priya's `sec-11` and Marcus's `sec-13`. The cap price is the work:
  - Company Capitalization is the stock, options and pool before the round, 10,638,297 + 490,000 + 692,033 = 11,820,330, ÷ (1 − $450,000 ÷ $5,000,000), which is 12,989,373.63 (R4).
  - The cap price is $5,000,000 ÷ that, $0.38493003156…, below the round's $0.4635148503 with no discount. Written to ten places it's $0.3849300316, the series' price.
  - The recorded price is within half a unit in its tenth place of it, and the shares agree: $300,000 and $150,000 at it are 779,362.4 and 389,681.2, rounded down to 779,362 and 389,681.

  So the check gives only the price's rounding, as ledger-04's eight differences are at six places.
- **One on the Series B, about Series A** (`conversion_price_without_anti_dilution`): its conversion price recorded as falling from $2.075472 to $1.8247520242 with no anti-dilution recorded. OCF has no anti-dilution field, so Series A has none here, where ledger-04 records Millrace's broad-based weighted average and its check works the price out. Setting it on the round's form, as Millrace's charter gives it, turns this into the check proper.

**The words' prices:**
- **The earlier price,** a table's conversion price, is written to six places, as every warning writes one (`$2.075472`).
- **The recorded price** is written as entered (`$1.8247520242`), as the engine writes it.

The reference wrote it to six places, `$1.824752`, until this step. No earlier case records a conversion price past six places, so no case changed (12b1's review note).

**The last table** is case 11's import, Series B's participation filled the same:
- every holder, class, position and price
- the tiers `[["series_b"], ["series_a"], ["seed_safes", "seed"]]`
- the pool 5,101,136

**Its issue order** is `seed`, `seed_safes`, `series_a`, `series_b`, where `readOcf` lists `seed_safes` first, as its classes file does. A recorded round lists its own series before a series of its own (O14, L24). Series on one date are in no order: R25 asks only whether a SAFE or note came before a series, and none is outstanding. So the two are the same as R25 reads them (O28).

## The fixture: the purchases' papers' amounts

`fixtures/cost-basis.json` gives tx-09, tx-16, tx-17 and tx-22 a `cost_basis`, OCF 1.2.0's total paid for an issuance: $2,500,000, $9,000,000, $3,000,000 and $10,000,000.

**Read** (`read.json`'s `fixtures`): each is its purchase's amount (O25), and the three `purchase_amounts_worked_out` notes go. Nothing else changes.

**Built** (`expected.json`'s `fixtures`): the base's three warnings and no others. Each purchase checks clean, its amount ÷ its price rounded down being its shares:
- $2,500,000 ÷ $0.4635148503 = 5,393,570.45
- $9,000,000 ÷ $2.0754715977 = 4,336,363.85
- $3,000,000 ÷ $2.0754715977 = 1,445,454.62
- $10,000,000 ÷ $1.0821118250 = 9,241,189.10

The amounts change no table.

## How it was checked

**Against the package, as the plan's check 1 has it** (O28): the ledger as of each of the package's 9 transaction dates, against `readOcf` on the package cut at that date, each blank filled the same, the issue order as R25 reads it.
- **6 dates are the same.**
- **The other 3, Feb 1, Jun 1 and Sep 15, 2021,** differ only by the plan's reserve: `readOcf` counts its 1,182,033 from the package's first day, the ledger from its adoption on Oct 1, 2021.

**Check 2:** as of Mar 31, 2025, the ledger's table equals `readOcf`'s on the whole package.

**The engine agrees with the reference:** its locked `buildLedger` gives every one of the 15 tables, with its movements, pool change and warnings, and the fixture's warnings and tables, exactly as `expected.json` has them. I checked it through a script that isn't committed.

## What differs from ledger-04, and why

The last tables agree but for the prices' places: ledger-04's is Millrace's at six, this one case 11's import at ten. What differs is what OCF case 11's package says:
- **Prices** are to ten places, not six.
- **The company** is incorporated Jan 15, 2021, the package's formation date, where ledger-04 made up Feb 1, 2021. Its state is `DE`.
- **Authorized shares** are the package's: 20,000,000 for each series, where ledger-04 made up each series' shares as issued.
- **The grants** are dated as the package dates them: Jan 15, 2023 and Jun 1, 2024, where ledger-04 made up Oct 3, 2022 and Jan 2, 2024. Each is its own event, and each is an ISO.
- **"Other employees"** is an organization, the package's `INSTITUTION`, where ledger-04 has a person (L20). This changes no table.
- **No term sheet:** each round has no pre-money or pool target, so its check compares its purchases, its conversions and Series A's conversion price only. Series A has no anti-dilution (O11).
- **The purchases' amounts** are worked out, or with the fixture its papers'.
