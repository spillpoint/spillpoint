# Plan: an OCF import that keeps its history

**Where this stands:** done (12e, 2026-12-27). Every step is merged, 12a to 12g, and 1.2.0 is ready to publish after 1.1.0, once 1.0's second gate is met (`notes/release-1.2.0.md`). The questions were answered as recommended (2026-12-06; section 10, "Your answers"). What the steps changed from this plan is in their review notes, `notes/review-12b1.md` to `notes/review-12g.md`, and in O5, O6 and O22 to O28.

**Changed from your review (2026-12-06), in the second commit:**
- **The issue order is compared as R25 reads it:** whether each SAFE or note came before each series. That applies in checks 1 and 2 and in `readOcfLedger`'s own check of its last table (sections 1, 5 and 7). Compared exactly, Millrace's package would end in `last_table_differs`. `readOcf` lists the Seed's two series as its classes file does, `seed_safes` then `seed`. A recorded round lists its series before a series of its own, `seed` then `seed_safes`, as ledger-04's tables do. The order of series on one date changes nothing (O14).
- **A purchase's amount is its `cost_basis`** when the package gives one above $0 (section 3). Otherwise it's the shares × the price, with a note on the round that its purchases aren't checked. In 12c2, `writeOcf` writes a recorded round's purchase amounts as `cost_basis`.
- **A warrant's exercise has no balance** in OCF 1.2.0, and neither has an equity compensation exercise (section 2).
- **Three small ones:**
  - the issuer's state is its code
  - an option's kind is also read from `option_grant_type`
  - Modeling starts as of the package's date, so Payouts pays `readOcf`'s starting table exactly (sections 2 and 6)

**Your three corrections (2026-12-06), checked against OCF's v1.2.0 schemas, are written in:**
- **OCF 1.2.0 has a round object,** the optional Financing: a name, a date and its issuances' ids, with no price or terms. Section 3 says how a round is found with one and without, and whether `writeOcf` should write one. O1's "an import builds no rounds" and O10's Financing line are among the lines this plan changes (section 9).
- **Section 2 also covers** stock conversions, the vesting transactions and Financings `readOcf` sets aside, and a consolidation, which `readOcf` reads and Larkspur's package has, though OCF 1.2.0 has no consolidation transaction, as it has no repricing.
- **A date's events follow `readOcf`'s order** (O2): its splits first, then file order (section 4). Case 12 has 10 dates with more than one transaction.

## Where this comes from

- **Today `readOcf` replays a package's transactions** to reach its cap table as of the manifest's date, and the page opens that one table as where the company starts (R31). OCF case 12's 34 transactions, from Jan 15, 2021 to Mar 1, 2025, become one table as of Dec 31, 2025, so the Table as of any earlier date has nothing in it: a table as of a date before any event is empty (L23). You noticed it on Dec 5: "it may block looking back to previous events".
- **The ledger can now hold that history** (2.0, 11d to 11o): dated events, Worth checking, the Table at any date, each holder's history, and the export back to OCF.
- **It moves a line off the Later list,** "Rebuilding an import's history as events", which your 06e review put there to wait for a user who asks. You're asking.
- **OCX stays a starting table.** Carta's report is a snapshot. Reading OCX 0.7's ledgers by issue date stays on the Later list.
- **Quillfern has both sides already:** `ocf-12-ledger`'s package, and `ledger-01-quillfern`, the same five years recorded by hand as a ledger in 11d. So the first case's answer is known before anything is built: case 12's package, read as a ledger, has to give ledger-01's tables, date by date, and its two warnings.

## The short version

- **A new engine export, `readOcfLedger(files)`.** It reads a package into a ledger that `buildLedger` builds: company, holders, plan and events. It gives O10's report and a note for each thing the ledger can't hold. `readOcf` and every locked case are unchanged.
- **One ledger event for each OCF transaction.** Some things OCF writes as several transactions are one ledger event: an exercise and the stock it issues; a transfer, its results and its balance; a round.
- **A round is a recorded round** (L13), so L14's check runs on it. It's a new preferred class's issuances, the SAFEs and notes converting into it, and that date's new plan total and conversion prices. A Financing, where the package has one, names the round's issuances.
- **On one date, `readOcf`'s order:** splits first, then file order, each event at its first transaction's place.
- **When the history can't be read,** the import opens as a starting table, as now, saying why. `readOcfLedger` throws a `HistoryRefusal` naming the first transaction it can't hold, and the page calls `readOcf`.
- **On the page,** an export with history opens on the Ledger as a version 8 record, its papers not marked as had. The founder can choose a starting table instead.
- **Checked three ways:**
  - the ledger as of each transaction's date, against `readOcf` on the package cut at that date
  - the last table, against `readOcf` on the whole package
  - `writeOcf`'s packages, read back into ledgers that build the same tables
- **Five steps:** 12b, the cases (in two parts); 12c, the engine (in two); 12d, the page; 12e, a release.

## 1. What the engine gives

**`readOcfLedger(files: readonly OcfFile[]): OcfLedgerImport`**, the files as `readOcf` takes them:

```ts
interface OcfLedgerImport {
  /** The manifest's date. The ledger's table as of it equals readOcf's. */
  as_of: string;
  /** What buildLedger reads: company, holders, plan and events, each blank null. */
  ledger: { company: object; holders: object[]; plan?: object; events: object[] };
  /** The blanks to fill in, listed as readOcf lists them (O1), with the plan's question. */
  to_fill: ImportBlank[];
  /** O10's report: what was read and set aside, readOcf's notes that still apply, and the history's own. */
  report: ImportReport;
  /** What the package says that a later export would ask, by the blank writeOcf lists for it (answer 9). */
  export_answers: OcfFill[];
}
```

- **Snake_case, as `CapTableImport` is.** It's case-file data, saved in the file as the record (C13). The name follows `readOcf`, `readOcx`, `buildLedger` and `ledgerAsOf` (answer 1).
- **It runs `readOcf` first.** What `readOcf` refuses, it refuses, with the same `ImportRefusal`. The history is checked against `readOcf`'s table, and the page needs that table when the history can't be read.
- **Then it reads the history** (sections 2 to 4), builds it with `buildLedger`, and compares its last table with `readOcf`'s (section 7). It compares the issue order as R25 reads it, whether each SAFE or note came before each series, since the order of series on one date changes nothing (O14). Anything it can't hold, a refusal from `buildLedger`, or a last table that differs, is a **`HistoryRefusal`** (section 5). That's a new error class beside `ImportRefusal` and `LedgerRefusal`: a `term`, the OCF `transaction` id, its `date`, and words naming the transaction and the rule.
- **Blanks** are the terms `readOcf` leaves to fill: a SAFE's cap with no timing, a note's base, a series' participation with no cap, a missing preference multiple. Here they're asked for every SAFE, note and series in the history, converted ones too, since a round's check reads a converted SAFE's terms. The plan's question is asked when OCF doesn't settle it (section 2): "Do cancelled grants under the 2021 Stock Plan go back to the pool?" (L4: asked, never preset). No blank changes a count. So the build that checks the history needs only the counts; how it sets the blanks aside is for 12c to settle.
- **The report.** `read` and `not_needed` count objects as `readOcf`'s do, but the Financing moves to `read` (section 3). Its notes are one line each, by code, stable from the release:
  - **Kept from `readOcf`'s:**
    - what OCF has no field for (O11): dividends, conversion groups, a carve-out, the sale's date and anti-dilution
    - a participation cap read as including the preference, and conversion rounding
    - convertible seniority ignored, a SAFE's exit multiple read as 1, a note's cap read as pre-money, and a note base that counts other convertibles
    - the conversion ratio rounded
    - a file the manifest doesn't list, and an unrecognized field
  - **Now the ledger's own warnings, not notes:**
    - A preferred share issued at another price (O5) is the round's check: `conversion_preference_above_price`, or `recorded_differs` (L14).
    - An expired grant left out (O6) is `grant_past_expiry` (L18).
    - Nothing is "left out" as a stakeholder or class: the ledger keeps every holder, and each table lists those holding something (L21).
  - **The history's own,** each in section 2 or 3 where it comes up. Working names, settled in 12c as 11m's were: `retracted_left_out`, `kept_in_lot`, `stock_cancellation_as_repurchase`, `warrant_rest_cancelled`, `warrant_expiry_cancelled`, `warrant_expiry_not_kept`, `plan_adoption_dated`, `plan_answer_from_returns`, `authorized_as_of`, `issuer_authorized_set_aside`, `convertible_named_by_last_id`, `plan_stock_returned`, `transfer_price_not_kept`, `text_not_carried`, `financing_name_not_kept`, `financing_date_differs`, `round_price_from_purchases`, `purchase_amounts_worked_out`, `later_closing_conversion_price` and `no_term_sheet_field`.

**Additions only.** `readOcf`, `buildLedger`, `ledgerAsOf`, every locked case and every test of them stay as they are. `writeOcf` gains two additions to its package (answer 3, in 12c2): a Financing for each round, and each of a recorded round's purchases' amounts as its `cost_basis`.

## 2. Each OCF object and transaction

Each row says what it becomes in the ledger, and why. **Set aside** means counted in `not_needed`, as `readOcf` counts it. **Refused** means the history isn't read and the import opens as a starting table (section 5).

**The objects:**

| OCF | In the ledger | Why |
|---|---|---|
| The manifest's issuer | `company`: legal name; `incorporated` from its formation date; `state`, its `country_subdivision_of_formation`, the code as written ("DE"); par value from the common class | L1. OCF 1.2.0's issuer gives the state of formation only as a code, so there's no name to read. The record has no country field. A US state's code gives `US` back in the export (O17), and another country is noted. |
| Its `initial_shares_authorized` | Set aside, `issuer_authorized_set_aside` | The ledger holds authorized shares by class (L16). |
| Stakeholder | A holder, by its id and legal name. `INDIVIDUAL` is a person, `INSTITUTION` an organization | L20, as `writeOcf` writes them. Every stakeholder is kept, since tables list only those holding something (L21). |
| Stock class, common | The `security` of its `issue` events, with its authorized shares in `company.authorized` | L16. **More than one common class is refused:** a grant's exercise, a split and `over_authorized` each take the ledger's one common class. |
| Stock class, preferred | The `series` of the round that first issues it (section 3), with O4's reading of its terms, `anti_dilution` "none" (O11), and its authorized shares | L13. Its seniority sets each round's `seniority`. |
| Stock plan | `plan`: its id, its name, and `returns_to_pool`: `RETURN_TO_POOL` true; `RETIRE` and `HOLD_AS_CAPITAL_STOCK` false; none given, a blank to fill. `DEFINED_PER_PLAN_SECURITY` is true when every cancelled share is returned, false when none is, refused when it's some (`plan_answer_from_returns`), and a blank to fill when nothing is cancelled | L4: one answer for the plan. **More than one plan is refused** (L4; "Several equity plans" is on the Later list). |
| Its initial reserve | The plan's adoption, a `plan_increase` with its id. It's dated by board approval, else stockholder approval, else the first transaction naming the plan (`plan_adoption_dated`) | L4: the first `plan_increase` is the adoption. `readOcf` counts the reserve from the package's first day, but the ledger counts it from the adoption's date (section 7). |
| Financing | Read, no longer set aside: it names a round's issuances (section 3). Its name isn't kept (`financing_name_not_kept`) | A round is named by its series. |
| Legend templates, vesting terms, valuations, documents, stakeholder change events | Set aside, as now | Out of the ledger (L19). A document isn't read as one of an event's papers had: which paper it is would be a guess (P8). |

**The transactions,** with OCF 1.0's `TX_PLAN_SECURITY_*` names read as `TX_EQUITY_COMPENSATION_*`, as `readOcf` reads them:

| OCF | In the ledger | Why |
|---|---|---|
| `TX_STOCK_ISSUANCE` | Common: an `issue`, one line, its lot the security id, `price_paid` its share price, `under_plan` when it names the plan. Preferred: a round's purchase, or a later closing, its amount its `cost_basis` when that's above $0 (section 3). An issuance that's another transaction's result or balance is part of that transaction's event | L3, L4, L13, L12 |
| `TX_STOCK_REPURCHASE` | `repurchase`, `price_paid` its price | L8 |
| `TX_STOCK_CANCELLATION` | `repurchase` with no price paid (`stock_cancellation_as_repurchase`) | The ledger's one event that takes shares out of a stock lot. The table is the same: the shares are retired, or go back to a plan that returns plan stock (answer 6). |
| `TX_STOCK_TRANSFER` | A `transfer` for each result: `to` its stakeholder, `new_lot` its security id. A balance stays in the lot (below). The transferee's price isn't kept (`transfer_price_not_kept`, O18). **Refused** when the results don't add up to the quantity, or are in another class | L9. `readOcf` doesn't check results (O5), but the ledger moves exactly what's transferred. |
| `TX_STOCK_CONVERSION` | **Refused** | Stock converting outside a sale or a round is out (L19), and so is pay-to-play in a recorded round (L13). |
| `TX_STOCK_RETRACTION` | The issuance and its retraction are left out (`retracted_left_out`). **Refused** when something named the security in between | O5: void, as if never issued, which is how a ledger corrects a mistake (ledger-01 leaves out D's 400,000). "As if never issued" can't hold for a security something happened to. |
| `TX_STOCK_REISSUANCE` | No event: its results stay in the lot (`kept_in_lot`) | It moves no shares. `readOcf` already checks the results are the same holder, class and total (O5). |
| `TX_STOCK_CONSOLIDATION` (not in OCF 1.2.0) | No event when its sources are one lot. **Refused** when they're several | Lots are the ledger's own, and no ledger event joins two. A later transaction naming the result could be split across its sources, earliest first, as pay-to-play takes lots (L23), but that's one OCF transaction becoming several events. Refused until an export has one (answer 8). |
| `TX_STOCK_ACCEPTANCE` | Set aside | O10 |
| `TX_STOCK_CLASS_SPLIT` | `split`, its ratio as numerator ÷ denominator, first on its date (section 4). **Refused** where L10 refuses one that `readOcf` reads: with a SAFE or note outstanding, or shares reserved under the plan | L10 |
| `TX_STOCK_CLASS_CONVERSION_RATIO_ADJUSTMENT` | On a round's date, the round's `conversion_prices`. On a later closing's date within its 90 days, the round's, as readjusted at its last closing (`later_closing_conversion_price`). **Refused** on any other date | L12, L13. A conversion price changes only in a round. |
| `TX_STOCK_CLASS_AUTHORIZED_SHARES_ADJUSTMENT` | Set aside. The class's authorized shares are its latest as of the package's date (`authorized_as_of`; answer 7) | L16 holds one number per class. A change to authorized shares is later. |
| `TX_ISSUER_AUTHORIZED_SHARES_ADJUSTMENT` | Set aside | As the issuer's own count |
| `TX_STOCK_PLAN_POOL_ADJUSTMENT` | `plan_increase` to its total. On a round's date, the round's `plan_shares_reserved`. **Refused** when the total goes down | L4. The round's pool is its own, so a post-money SAFE's Company Capitalization leaves it out (R4). |
| `TX_STOCK_PLAN_RETURN_TO_POOL` | Into the plan's one answer (the stock plan row) | O6, L4 |
| `TX_EQUITY_COMPENSATION_ISSUANCE` | `grant_options`, one grant: its strike, `expires`, and `kind` "iso" or "nso" from the compensation type, or from `option_grant_type` beside a compensation type of `OPTION`. That's how an OCF 1.0 or 1.1 package can give it, and 1.2.0 still allows it, though deprecated. **Refused:** an RSU; a grant naming no plan when the package has one | L18, L19. With one plan, every grant draws on it, where `readOcf` draws one with no plan on none (O6). |
| `..._EXERCISE` | `exercise`: its quantity, `new_lot` its result, `price_paid` the result's share price. The rest stays in the grant. **Refused** when its results aren't its quantity of common | L5. OCF 1.2.0's exercise has no balance, so what's left is the grant's (O18). |
| `..._RELEASE` | **Refused** | An RSU's (L19) |
| `..._CANCELLATION` | `cancel`. Its reason is "cancelled", "expired" or "forfeited" when its words are `writeOcf`'s "Cancelled.", "Expired." or "Forfeited."; otherwise none, and the words aren't kept (`text_not_carried`) | L6. The reason is information only, and reading another's would be a guess. |
| `..._TRANSFER` | **Refused** | A transfer of options (L9) |
| `..._RETRACTION` | Left out, as stock's is | O5, O6 |
| `..._ACCEPTANCE` | Set aside | O10 |
| `TX_EQUITY_COMPENSATION_REPRICING` (not in OCF 1.2.0) | `reprice` to its new exercise price | L7. `readOcf` reads one from a newer package, as case 12's is (O18). |
| `TX_WARRANT_ISSUANCE` | `issue_warrants`, one warrant: its holder, shares, strike, and its class as underlying. Its expiry, if before the package's date, is a `cancel`, reason "expired", the day after (`warrant_expiry_cancelled`). One on or after it isn't kept (`warrant_expiry_not_kept`) | C15, O7. A ledger warrant has no expiry (L18 is a grant's). `readOcf` leaves one out after its expiry date, so the cancel matches it at every date up to the package's. |
| `TX_WARRANT_EXERCISE` | `exercise`: its results' shares, `new_lot` its result. What wasn't exercised is a `cancel` right after it (`warrant_rest_cancelled`). **Refused** when a result isn't its underlying class | O7: OCF 1.2.0's warrant exercise has no quantity and no balance, and its schema allows no other fields, so it closes the warrant. |
| `TX_WARRANT_CANCELLATION`, `TX_WARRANT_TRANSFER` | `cancel`, `transfer` | L6, L9 |
| `TX_WARRANT_RETRACTION` | Left out | O7 |
| `TX_WARRANT_ACCEPTANCE` | Set aside | O10 |
| `TX_CONVERTIBLE_ISSUANCE` | `safes` or `notes`, one each, read as `readOcf` reads one outstanding (O8, O9), `mfn: true` for an MFN SAFE. A note's `issue_date` is its interest's start, as `readOcf` has it. **Refused** where `readOcf` would refuse its terms were it outstanding (an exit multiple other than 1, an MFN note, compounding interest and the like), on any date it was outstanding | L11. `readOcf` checks a convertible's terms only on the package's date (O8). The history makes every earlier date a table that can be paid out or modeled from, so it checks them on every date. |
| `TX_CONVERTIBLE_CONVERSION` | A round's conversion (section 3). **Refused:** on a date with no round; into common or a class first issued earlier; with a balance; into several securities | L13: a SAFE or note converts in a round, whole, into one lot. |
| `TX_CONVERTIBLE_CANCELLATION` | `end_convertible`, reason "repaid" when its words are `writeOcf`'s "Repaid.", else "cancelled". **Refused** when part of one is cancelled | L11. OCF's transaction is a cancellation, and a SAFE or note ends whole. |
| `TX_CONVERTIBLE_TRANSFER` | `transfer`, the whole SAFE or note. **Refused** when part of one is transferred | L9 moves one whole. |
| `TX_CONVERTIBLE_RETRACTION` | Left out | O8 |
| `TX_CONVERTIBLE_ACCEPTANCE` | Set aside | O10 |
| `TX_VESTING_START`, `TX_VESTING_EVENT`, `TX_VESTING_ACCELERATION` | Set aside | Vesting is out of the ledger (L19), and E1 holds. |

Any other object type is refused by `readOcf`, by name, as now.

**Lots, balances and ids.**
- **A lot's id is its first OCF security's id** (L3), as ledger-01 names Quillfern's (`cs-a1`).
- **A balance stays in its lot.** Where a transaction names a balance or a reissuance's results, they stay in the lot, and a later transaction naming one names that lot (`kept_in_lot`). The ledger leaves the rest of a lot in it (L3), so a certificate number given to what's left isn't kept. `writeOcf` writes a balance as `<lot>#2` (O18), so its own packages read back to the same lots.
- **A SAFE or note that changed hands whole** is one SAFE or note, named by its last security's id (`convertible_named_by_last_id`). `writeOcf` gives the last one the ledger's id (O18), so it reads back as it was written.
- **An event's id:**
  - most events take their transaction's id (`tx-07`)
  - a round takes its Financing's id, or with none, its series' id
  - the plan's adoption takes the plan's id
  - what the import adds takes its transaction's id with a suffix: `tx-41:rest`, a transfer's second result `tx-20:2`, and an expiry `<warrant>:expired`

  OCF ids are unique in a package (O2), so these are unique in the ledger.
- **Free text isn't carried.** `comments`, `reason_text` and `consideration_text` have no field in the ledger. One line counts them (`text_not_carried`).

**For Quillfern:** 34 transactions become 22 events. D's issuance and its retraction are left out. 15 transactions are an event each. 17 make 6 events: the Seed and the Series A (four each), two exercises (two each), and two transfers (three and two). The plan's adoption on Oct 1, 2021 is the 22nd.

## 3. Rounds

**OCF's round object.** OCF 1.2.0's Financing is optional. It gives a name, a date and its issuances' ids, and no price or terms. `readOcf` sets it aside (O10), and `writeOcf` writes none until 12c2 (answer 3). A round is still mostly what the transactions show: a new preferred class's issuances, and the conversions into it. O1's "an import builds no rounds" is a line this plan changes (section 9).

**Finding a round.**
- **With a Financing** naming stock issuances of a preferred class: those issuances are the round. Its date is the earliest of them, and its series is the class first issued there.
  - Its issuances on that date are purchases, or conversions' results where a convertible conversion names them as its result.
  - Its issuances on later dates are later closings (L12).
  - A class first issued in it only by conversions is a series of its own (R5, L13).
  - A Financing whose class was first issued in an earlier round gives later closings of that round.
  - What else it names (common, warrants, SAFEs, notes) are their own events, on their own dates.
  - A Financing whose own date isn't its issuances' first date is read by its issuances' dates, with `financing_date_differs`. `readOcf` applies transactions by their dates, and the cut check (section 7) compares by them too.
- **Without a Financing:** a preferred class's first issuance not retracted makes a round on its date. That's O14's date for a series.
  - Every issuance of that class on that date is in it.
  - A class first issued that date only by conversion is a series of its own in it, when that date has one round.
  - A later issuance of the class, not another transaction's result, is a later closing.
- **Either way, on the round's date, it also takes:**
  - each convertible conversion whose result is in its series or its series of its own
  - the plan's pool adjustment, as `plan_shares_reserved`
  - each ratio adjustment of an earlier series, as `conversion_prices`
- **Refused** (section 5):
  - two classes with purchases in one Financing
  - a class issued only by conversion on a date with two rounds and no Financing naming it
  - a series of its own whose rights differ from its round's, other than its price (L13)
  - a series whose conversion price at its first issuance isn't its price per share, since a recorded round issues a series at its price
  - a series with no price per share whose purchases differ in price
- **Two rounds on one date are read**, each by its class, in file order (section 4).

**The round's fields from OCF:**

| `recorded_round` | From OCF |
|---|---|
| `series` | The class: id, name, preference multiple, participation (O4), `anti_dilution` "none" (O11), `authorized_shares` |
| `price_per_share` | The class's price per share, as written (L14 reads its places). With none, its purchases' share price when they agree (`round_price_from_purchases`) |
| `purchases` | Each issuance's lot, holder and shares. Its `amount` is its `cost_basis`, the total paid, when the package gives one above $0. Otherwise it's the shares × its share price (below) |
| `conversions` | Each conversion's SAFE or note, its result's lot and shares, and its series: the round's, or a series of its own, `{id, name, original_issue_price}` |
| `seniority` | Every series issued by then, in tiers by class seniority, the highest first (O4) |
| `plan_shares_reserved`, `conversion_prices` | That date's pool adjustment and ratio adjustments |
| `pre_money`, `pool_target_unissued_percent_post`, the toggles | Not in OCF (below) |

**A purchase's amount** (from your review). OCF 1.2.0's stock issuance has an optional `cost_basis`, the total paid. It's read as the purchase's amount when the package gives one above $0, a later closing's purchases too.
- **Without one,** the amount is the shares × the share price. That's an amount on no paper. Millrace's package gives none, so its purchases would read:

  | Purchase | The papers | Shares × price |
  |---|---|---|
  | Harbor Lane, Seed | $2,500,000 | $2,499,999.79 |
  | Ridgeline, Series A | $9,000,000 | $8,999,998.24 |
  | Harbor Lane, Series A | $3,000,000 | $2,999,998.72 |
  | Cobalt, Series B | $10,000,000 | $9,999,999.89 |

  The round's card would show these amounts, and the export would write them back. The check can never question such a purchase, since its amount ÷ the price gives back its recorded shares.
- **So such a round gets `purchase_amounts_worked_out`,** a note in the import's report about the round. It says its amounts are worked out from the shares and the price, not read, so its purchases aren't checked, and that the round's form takes the papers' amounts. It shows on the review before Use, as the report's notes do (section 6). It isn't a warning, since nothing in the record is wrong.
- **With the papers' amounts, Millrace's four check clean** at its 10-place prices: $9,000,000 at $2.0754715977 is 4,336,363.85 shares, recorded as 4,336,363. The other three come out 5,393,570.45, 1,445,454.62 and 9,241,189.10, each recorded as its whole shares.
- **In 12c2, `writeOcf` writes `cost_basis`:** each of a recorded round's purchases' amounts, its later closings' too. So its own packages read back with the record's amounts.

**A recorded round, or separate issues and conversions** (answer 2: (a)). With either, the tables are the same. What differs is what the round's events are, and what Worth checking says.
- **(a) A recorded round.** L14's check runs on it, as on any round recorded from its papers. For a company whose record matches its papers, Worth checking shows:
  - **`conversion_price_without_anti_dilution`** on each round that lowers an earlier series' conversion price. OCF has no anti-dilution field, so every series reads as having none (O11). That's ledger-01's second warning on Quillfern's Series A, and Millrace's Series B would show one too. Setting the series' anti-dilution on its round's form, as its charter gives it, turns this into the check proper. The later round then works out the adjustment, and a recorded price that matches says nothing.
  - **`conversion_preference_above_price`** where a SAFE or note converts into the round's own series below its price. That's ledger-01's first warning, Angel S's 260,416 Seed at $0.96 carrying the $1.20 preference. It's O5's report line, kept where the founder will see it again.
  - **`recorded_differs` within rounding** where a count was worked out at a price more exact than the one OCF writes; beyond rounding only where the papers really differ. Millrace's prices are written to 10 places. Its four purchases check clean at the papers' amounts (above), and 12b works out its conversions.
  - **The rest only where they apply:** `not_converted_in_round` for a SAFE or note outstanding through a round, `check_not_worked_out` where the round can't be worked out at its price, `over_pool` where grants come before the increase that covers them, and `no_authorized` where a class gives no number.
  - **Then the papers not marked as had** (P8), event by event: 40 for Quillfern's 22 events, with its certificate of incorporation.
- **(b) Separate issues and conversions.** The series' shares as an `issue` of preferred, which the ledger takes. But it has no event for a SAFE converting outside a round, or a conversion price changing outside one. Both would be new ledger events, with rules and cases of their own. Worth checking would show none of the check's warnings, so a record whose counts differ from the terms would say nothing. Nor would Angel S's preference above the price paid for those shares, which today's import reports.

You took (a).

**What a recorded round asks for that OCF doesn't give:** the term sheet's pre-money, the pool target, and the toggles the round is worked out under (L13). They're optional, for the check, and they're left out. The round's check then compares its purchases, its conversions and each earlier series' conversion price, but not the pre-money or the pool against a target. Each round gets `no_term_sheet_field`, the code the export gives the same terms (O21), saying so. Its form on the Ledger has the fields (P9), for a founder who has the term sheet. Nothing is asked at the import: they're the term sheet's, not the closing papers', and a round recorded from its papers needs neither.

**`writeOcf` writing a Financing for each round** (answer 3: yes, in 12c2). Without one, `writeOcf`'s packages still read back as rounds, by the class. With one, a series of its own on a date with two rounds is placed, the one case the class can't settle. The package also says all OCF can say about a round.
- **What it writes:** one Financing for each round, recorded or worked out, naming its purchases' issuances, its conversions' results and its later closings' issuances. Its name is the series' name, and its date the round's.
- **Where:** a sixth file, `Financings.ocf.json`, listed in the manifest.
- **What reads it:** `readOcf` counts it in `not_needed`, as now, so its table doesn't change. `readOcfLedger` reads it, and `scripts/ocf-schema-check.py` checks it against OCF 1.2.0's schemas, locally.
- **With it, `cost_basis`** on each of a recorded round's purchases (above).
- **Lines that change:** O16 ("five files", and a purchase's `cost_basis`) and P18 (a .zip of "the package's five files").

## 4. Order on one date

OCF doesn't order a date's transactions. `readOcf` applies them in O2's order: a date's splits first, then the rest in file order. **The ledger's events on one date follow the same order,** or its last table can't equal `readOcf`'s. A split multiplies only what's outstanding from earlier dates (O5). So an issuance on a split's date that the ledger put before the split would be split too.

- **Each event takes the place of the first of its transactions:**
  - an exercise, the first of the exercise and its result's issuance
  - a transfer, the first of the transfer, its results and its balance
  - a round, the first of its date's issuances, conversions and adjustments
- **The plan's adoption** isn't a transaction. It comes first on its date, after the splits. `readOcf` counts the reserve from the start, so this is as close as a date allows.
- **What the import adds** comes right after the event it belongs to: a warrant's rest cancelled after its exercise, and an expiry on its own date.

**What each transaction needs comes from the same order.** `readOcf` already refuses a transaction naming a security before its issuance in that order (O5). Once a package reads, every security is issued before anything names it. The ledger needs three more things:
- **A round's conversions need their SAFEs or notes issued before the round's place.** A SAFE issued on the round's date after the round's first transaction is refused. O14 counts a SAFE dated the day of a series as issued after it, so the two can't both hold.
- **A ratio adjustment** belongs to its date's round, wherever it sits.
- **A pool adjustment on a round's date** is the round's, wherever it sits. With two that date, the last is the round's, and an earlier one is a `plan_increase` at its place.

**What the order sets:**
- **Across dates,** the tables as of each date. The checks compare those (section 7).
- **Within a date,** the table after each event, the warnings that count as they go (`over_pool`, `over_authorized`), and the table a round is checked on: everything before it in the order, its date's earlier transactions included.

**Case 12:** 18 dates, 10 with more than one transaction. On each, the file order gives ledger-01's order:
- the two founders' stock on Jan 15, 2021, and C's on Mar 1 (D's is left out)
- the plan's adoption before the three grants on Oct 1
- each round's pool adjustment, issuances and conversion together, as one event
- each exercise or transfer with its results, as one event

## 5. When the history can't be read

The import then opens as a starting table, as now, saying why.

**`readOcf` refuses the package:** refused as now. There's no starting table either.

**`readOcfLedger` throws a `HistoryRefusal`** for the first thing by date, in section 4's order, that the history can't hold. Its words name the transaction and the rule, for example: "tx-41, on Mar 3, 2024, transfers options, and spillpoint's ledger doesn't hold a transfer of options (L9)." The terms, working names:

| Term | When | Rule |
|---|---|---|
| `several_plans` | More than one stock plan | L4 |
| `several_common_classes` | More than one common class | The ledger's one common class (section 2) |
| `grant_outside_plan` | A grant naming no plan, beside a plan | L4 |
| `rsu` | An RSU granted or released | L19 |
| `option_transfer` | Options transferred | L9 |
| `stock_conversion` | Stock converted | L13, L19 |
| `consolidation` | Several lots consolidated | Section 2 |
| `split` | A split L10 refuses that `readOcf` reads | L10 |
| `plan_total_down` | A pool adjustment below the plan's total | L4 |
| `plan_returns_mixed` | Some cancelled shares returned under `DEFINED_PER_PLAN_SECURITY`, and some not | L4 |
| `conversion_price_outside_round` | A ratio adjustment on a date with no round or later closing | L12, L13 |
| `conversion_price_not_issue_price` | A series whose conversion price at its first issuance isn't its price | L13 |
| `conversion_outside_round` | A conversion with no round on its date, or into common or an earlier class | L13 |
| `conversion_in_part` | A conversion with a balance, or into several securities | L13 |
| `convertible_in_part` | Part of a SAFE or note transferred or cancelled | L9, L11 |
| `round_unclear` | Section 3's rounds it can't place | L13 |
| `no_round_price` | A series with no price whose purchases differ | L13, L25 |
| `named_before_retraction` | A security named, then retracted | O5 |
| `results_dont_add_up` | An exercise's or transfer's results that aren't its quantity, or are in another class | L5, L9 |
| `outstanding_terms` | A SAFE's, note's or warrant's terms `readOcf` refuses for one outstanding, on a date it was | O7 to O9 |
| `ledger_refused` | `buildLedger` refuses an event: one before the issuer's formation date (L1), say | The ledger's words, naming the transactions the event came from |
| `last_table_differs` | The ledger's last table isn't `readOcf`'s, but for the notes, its issue order compared as R25 reads it | Section 7. A safety net: no case should reach it |

**What isn't a refusal:**
- **A plan overdrawn on some earlier date.** The ledger records it with `over_pool`, the pool at 0 (L4). That's what Worth checking is for.
- **A plan with no answer to the plan's question,** which is asked (section 1).
- **No plan at all.** Each grant is then `over_pool`, the pool 0 as `readOcf` has it, and Worth checking says so.

**Two of `readOcf`'s refusals a ledger could answer** are `pool_overdrawn` on the package's date (L4's `over_pool`) and `cancellation_behavior_missing` (the plan's question). They stay refused here: the history is checked against `readOcf`'s table, and a starting table is what it falls back to. Both go on the Later list (section 9).

**What only a real export can settle:** how often a package's history reads. These are the guesses a run on real exports would count:
- a series whose class gives its current conversion price, with no ratio adjustment to say when it changed (refused, `conversion_price_not_issue_price`)
- a stock cancellation where a repurchase is meant
- a consolidation
- a Financing naming two classes

## 6. The page

**Opening an export** ("Open a cap table export", O13). An OCF package goes to `readOcfLedger`:
- **Its history reads.** The review says "This export has its history: 22 events, from Jan 15, 2021 to Mar 1, 2025," with two choices (answer 5):
  - "Open it with its history", chosen to start
  - "Open it as a cap table as of Dec 31, 2025", today's import

  The report follows, its notes in plain words, then the questions: the history's blanks with the first choice, `readOcf`'s with the second.
- **A `HistoryRefusal`.** The page calls `readOcf` and shows today's review, with a line at its top: "Opened as a cap table as of Dec 31, 2025. Its history can't be read as events: " and the refusal's words. "Copy a summary to share" carries the refusal's term and its transaction's type, never an id, a date or an amount (O15). `scripts/ocf-check.mjs` prints the same.
- **An `ImportRefusal`:** as now.

**With its history, Use** writes a version 8 record:
- **What's in it:**
  - the company: legal name, date and state of incorporation, par value and authorized shares
  - each holder with their kind
  - the plan, with its answer
  - the events, each as `readOcfLedger` gives it and kept as given (P6)
  - nothing in `documents`, so its papers aren't marked as had
  - `ocf_answers` from `export_answers` (answer 9)
  - `modeling.from: {"as_of": <the package's date>}` (below)

  Everything in it is version 8's (C13), so there's no new file version.
- **Where it opens:** Cap table, Ledger.
  - The events, each with what it moved.
  - Worth checking: the ledger's warnings, then the papers not marked as had (P8), the certificate of incorporation first.
  - The table after the last event beside them.
  - **Modeling starts as of the package's date** (from your review), as "Model from this date" would start it (P15), not after the last event. So Payouts pays `readOcf`'s starting table exactly, and Rounds says it starts "as of Dec 31, 2025".
    - **Why it matters:** a grant expiring between the last transaction and the package's date counts in the table after the last event, but not in the table as of the date (O6, L18).
    - **Not in the two packages:** case 12's and case 11's grants expire from 2031, so neither shows it. A 12b2 fixture does (section 8).
  - The Table at any date (P15) and each holder's history (P16) work as on any record. The Table as of Dec 31, 2022 shows Quillfern after its Seed, where today it shows nothing (your Dec 5 note).
- **The import's report (O10)** shows on the review before Use, as now, and isn't saved, as now. What's worth a second look later is in Worth checking as the ledger's own warnings. The review says so under its notes: "Once it's opened, what's worth checking shows on the Ledger."
- **The export's answers (P18).**
  - **With a home in the record:** a stock issue's price paid, holders' kinds, the company record, authorized shares, and a cancellation's reason in `writeOcf`'s words. They're on the record already (sections 2 and 3).
  - **With none,** what the package says that the record has no field for: each class's votes per share, each conversion's rounding, each SAFE's and note's seniority, a warrant's purchase price, and the manifest's issuer details beyond the company record. These go into `ocf_answers`, by the blank `writeOcf` lists for each. So an export after the import asks only what the package didn't say.
- **Files saved from earlier imports open as before,** as a starting table. A file doesn't hold the package, so there's no history to read. Opening the export again reads it.
- **OCX imports are unchanged.**
- **Nothing leaves the browser** (hard rule 5). The privacy test covers the new path.

## 7. The checks

**1. As of each transaction's date.**
- **What's compared:** for every date the package has a transaction on, `ledgerAsOf(ledger, date)` against `readOcf` on the package cut at that date. The cut sets its manifest's `as_of` to the date and leaves out every transaction dated after it, keeping its other objects.
- **How:** as C16 compares an import: holders, classes and positions in no order; tiers in order; the pool; SAFEs and notes. Each blank is filled the same in both.
- **The issue order as R25 reads it** (from your review): whether each SAFE or note came before each series, as 11m's round trip compares a round case's. The order of series on one date changes nothing (O14), and compared exactly, Millrace's package would fail. `readOcf` lists the Seed's two series as its classes file does, `seed_safes` then `seed`. A recorded round lists its series before a series of its own, `seed` then `seed_safes`, as ledger-04's tables do.
- **But for what the notes say.** Each of these is a difference a note names, and the check allows exactly that:
  - **A retracted security.** `readOcf`, cut between its issuance and its retraction, holds it. The ledger never does. Case 12: D's 400,000 as of Mar 1, 2021.
  - **A plan's reserve before its adoption's date.** `readOcf` counts a plan's initial reserve from the package's first day. Case 12: a pool of 1,000,000 as of Jan 15, Mar 1, Mar 8 and Sep 1, 2021, where the ledger's is 0 until Oct 1.
  - **A pool `readOcf` refuses as overdrawn on a cut.** The ledger has it at 0, with `over_pool`.
  - **Plan stock repurchased or cancelled under a plan that returns it,** back to the pool (answer 6).
  - **A SAFE or note transferred:** named by its last id.
  - **A series whose shares have all gone,** repurchased, which `readOcf` leaves out (O4) and the ledger lists from its first issuance (L21). Likewise common before its first issuance, which `readOcf` lists from the start.
  - **A ratio adjustment at a later closing,** which the ledger puts on the round (L12).

**2. The last one.** `ledgerAsOf(ledger, as_of)` equals `readOcf(files)`, its issue order as R25 reads it, but for the same notes. `readOcfLedger` checks this every time, the same way, as its safety net (section 5).

**3. `writeOcf`'s round trip.**
- **The runs:** every ledger case and fixture the engine builds, and every round case read as a ledger, at each event's date. `writeOcf(ledger, date)` with its blanks filled, read by `readOcfLedger` and built by `buildLedger`, has to give the original's `ledgerAsOf` at every date up to the export's, its issue order as R25 reads it, as in checks 1 and 2.
- **Compared as of dates, not event by event.** The events differ in shape:
  - an `issue` of two lines comes back as two events (answer 4)
  - undated events come back dated (O19)
  - a split's date's quantities are written as O19 writes them
- **But for what `writeOcf`'s own notes say it writes differently:**
  - **A repricing written as issued** (O18, `repricing_written_as_issued`): the grant is at its new strike from its grant date.
  - **RETIRE on a no-plan pool** (O20, `pool_written_as_plan`): a plan where the record had none, its name filled in. The tables are the same.
  - **A SAFE's amendment** (`no_amendment_field`): its last terms from its issue.
  - **What OCF has no field for** (O21): dividends, conversion groups, participation without a cap (filled in the same), a cash-out rank and a note's common-only base. Anti-dilution comes back as none. The conversion prices it set are written as adjustments, so the tables are the same, though the warnings differ.
  - **A warrant's rest** (`warrant_rest_issued`): a new warrant lot, with the rest of the old one cancelled. The positions are the same.
  - **A starting table** (R31; `start_issue_order`, `start_class_renamed`) comes back as its date's events, its series as rounds. One whose series converts at other than its issue price, as case 26's Seed does at $1.00 against $1.20, comes back as `readOcf`'s starting table, compared as 11m's round trip compares it.
  - **Pay-to-play** (a stock conversion) and **an overdrawn plan** (`plan_overdrawn`) come back as `readOcf` reads them, as in 11m's round trip.
- **No longer differences:**
  - Plan stock repurchased back to a plan that returns it (O20's `repurchase_return_left_out`) comes back as recorded (answer 6).
  - A SAFE that changed hands keeps its id.
  - With the Financing (answer 3), a series of its own comes back in its round on any date.
  - With `cost_basis` (answer 3), a recorded round's purchases come back with their amounts. A worked-out round's come back as the shares × the price, with `purchase_amounts_worked_out`, which changes no table.
- **Prices** are compared at 10 places, as 11m's are (`price_rounded`).

**4. The fuzz** (12c2, run locally, as 11h's is). Random dated ledgers from 11h's generator go through check 3's round trip. Each ledger read back is also built by the reference's `build_ledger`, and the two are compared as 11h's fuzz compares them.

## 8. The steps

Each is one branch and one PR, a review note, then a stop. The page builds from main, so 12d goes live when it merges.

**12b, the cases** (lifts the lock), in two parts, as 11d and 11e were:
- **The packages** are written by hand from OCF's spec (O12). The ledgers are worked by hand, each with a `DERIVATION.md`.
- **The reference doesn't read OCF** (C16). It builds a hand-worked ledger's tables and warnings where a recorded round's check needs working out, as for ledger-04.
- **You have each re-derived independently** before the cases label goes on. Nothing already in `cases/` changes: only new folders.
- **12b1, the rules and the two whole packages:**
  - `docs/SPEC.md`, a section under "OCF import": "An import's history".
  - `docs/ASSUMPTIONS.md`: section 9's lines.
  - **`cases/history-01-quillfern`:** case 12's package, read as a ledger by hand. Its 22 events, its report and no blanks. As of each of ledger-01's 17 dates, ledger-01's table, and ledger-01's two warnings in the same words. The acceptance case.
  - **`cases/history-02-millrace`:** case 11's package, read as a ledger by hand. Its tables and warnings come from that ledger by the reference's `build_ledger` (`generated_by`, as ledger-04), and its last table is case 11's import, its issue order compared as R25 reads it.
    - **What it has:** a Seed with a series of its own for its two SAFEs, a pool adjustment in each round, and Series A's conversion price lowered in the Series B. Its warnings show what Worth checking says with prices to 10 places.
    - **Its amounts:** case 11's package gives no `cost_basis`, so its purchases' amounts are worked out, with `purchase_amounts_worked_out` on each round.
    - **One fixture of its own** gives its four purchases their papers' amounts as `cost_basis`, and they check clean (section 3).
  - **The case runners** (`packages/engine/test/cases.test.ts`, `reference/generate.py`) leave `history-` folders out, one line each, as 11d did for `ledger-`.
- **12b2, the fixtures,** each one change to case 12's package, as `ocf-03` is to Larkspur's:
  - **`cases/history-03-read`:** one for each rule case 12 doesn't use:
    - a warrant exercised in part
    - a warrant expired
    - a stock cancellation
    - a reissuance
    - a SAFE changing hands twice, then converting
    - a SAFE cancelled
    - a note
    - a later closing, with and without a Financing
    - a round's purchases with a `cost_basis`, and one at $0, read as no amount
    - a Financing with a date of its own
    - a series of its own
    - two rounds on one date
    - a ratio adjustment at a later closing
    - a plan with no approval date
    - each cancellation behavior
    - an authorized-shares adjustment
    - plan stock repurchased (answer 6)
    - a grant past its expiry by the package's date
    - a grant expiring between the last transaction and the package's date: in the table after the last event, out of the table as of the date, which Modeling starts from (section 6)
    - an option's kind given as `option_grant_type`, in an OCF 1.1 package
    - each set-aside type

    Each gives what it adds to or changes in the base's ledger, and its notes.
  - **`cases/history-04-refused`:** one for each `HistoryRefusal` term but the last two, each with its term, transaction and words.
  - **`cases/history-05-every-ocf-case`:** what each existing OCF case and fixture gives: its history read, refused by term, or `readOcf`'s own refusal. Larkspur's is refused at whatever comes first by date: it has an RSU, a transfer of options and a stock conversion, each of which refuses a history. Its consolidation joins two securities that may be one lot after its reissuance; 12b2 works that out.
- **C22**, the history case folder. 0.8.0's plan holds C20 for Carta's, and C21 is the ledger's.
- **Where it splits:** if 12b1 is more than an evening, Millrace moves to 12b2. If 12b2 is, the refusals go to a 12b3. It was (12b2's review note): 12b2 is `export_answers` in the two whole packages and `history-03-read`, and 12b3 is `history-04-refused` and `history-05-every-ocf-case`, which is mostly which refusal each existing package meets.

**12c, the engine** (the lock back on), in two parts:
- **12c1, `readOcfLedger`:**
  - the reading, the order and the run-time check
  - **`readOcf` checks a transfer's results** (O5, from the 12b3 review): a stock transfer's results and balance add up to its shares and stay in its class, and a SAFE's or note's add up to its amount, else `quantities_dont_reconcile`. `readOcfLedger` runs `readOcf` first. `history-06-transfers-refused` holds the cases, which the runners leave out until then. 1.1.0 isn't cut again: only a malformed package reaches the gap, 1.0.0 has it too, and the page runs main, so 12c1's merge fixes it there.
  - `HistoryRefusal`, and the history's note codes in `stable-names.ts`
  - **Tests:** every history case exactly; checks 1 and 2 on every history case and fixture that reads; `api.test.ts` and `stable-names.test.ts` pin the new names; and the engine README gets a section.
- **12c2, the round trip:**
  - `writeOcf`'s Financing for each round, and each recorded round's purchase amounts as `cost_basis` (answer 3)
  - check 3 on every ledger case, fixture and round case
  - `scripts/ocf-schema-check.py` taking the Financing file and `cost_basis`
  - check 4's fuzz, `scripts/history-fuzz.ts`
- **Where it splits:** 12c1 is the evening's. 12c2 is where a surprise in the round trip would show. 12c1 was more than an evening, so it splits in two (Jordan, 2026-12-07), at the cases' own seam:
  - **12c1a, the reading:** `readOcfLedger` on history-01, history-02 and history-03 exactly, checks 1 and 2 on each, the run-time check of the last table, `HistoryRefusal`'s class and every name in `stable-names.ts`, and `api.test.ts`
  - **12c1b, the refusals:** history-04's terms and words, history-05's 67, `readOcf`'s transfer check (O5, history-06), the engine README's section, and the net exercise on the Later list

**12d, the page:** section 6.
- **Tests:**
  - **Case 12's package with its history:** the Ledger's 22 events; ledger-01's table on the Table at each of its dates; Worth checking's two warnings, then the papers.
  - **The starting-table choice** gives today's import exactly.
  - **Larkspur's package** opens as a starting table with its why.
  - **Millrace's package** opens with its history.
  - **Earlier files** open as before.
  - **Saved and opened again**, unchanged.
  - **An export after the import** asks only what the package didn't say (answer 9).
  - **Modeling starts as of the package's date,** and Payouts pays `readOcf`'s starting table exactly, on case 12, case 11 and 12b2's fixture with a grant expiring before the package's date.
  - **The summary to share**, codes only.
  - **The privacy test.**
- **Where it splits:** 12d1, opening with history; 12d2, `ocf_answers` from the package.

**12e, the release (done, `notes/review-12e.md`):** 1.2.0, published after 1.1.0 (answer 10). It covers the version, `notes/release-1.2.0.md`, both READMEs, and the packed build checked as the release checklist has it, `pnpm packed-check` extended for `readOcfLedger` and Quillfern's history.

`CLAUDE.md`'s "Where things stand" gets its line in 12b, and the repo layout's `cases/` line too.

## 9. ASSUMPTIONS

**New rules, under "OCF import (M6) and export (11m)", renamed "OCF import (M6), export (11m) and history (12)":**

| ID | What |
|---|---|
| O22 | What `readOcfLedger` gives: the ledger, its blanks, its report and the export's answers; `readOcf` first; `HistoryRefusal` (section 1) |
| O23 | Each object and transaction as an event, set aside or refused (section 2) |
| O24 | Lots, balances, retractions and ids (section 2) |
| O25 | Rounds, with a Financing and without; what OCF doesn't give a recorded round (section 3) |
| O26 | Order on one date (section 4) |
| O27 | When the history isn't read (section 5) |
| O28 | The checks: as of each date, the last table and the round trip (section 7) |

**Elsewhere:**
- **C22:** the history case folder (12b).
- **P20:** the page's history import (12d).
- **No L rule changes.** The ledger is as it is, and the import writes what it reads.

**Lines this plan changes:**
- **O1:** "OCF records a ledger of issuances and the like, not how a round was priced, so an import builds no rounds" becomes "`readOcf` builds no rounds; `readOcfLedger` reads a package's rounds as recorded rounds (O25)". And "Importing as of an earlier date is on the later list" becomes "a package whose history reads gives the Table at any date (O22)".
- **O10:** Financing leaves the history's set-aside list; `readOcf` still sets it aside.
- **O13:** the review's choice between history and a starting table, the refusal's line, and an import with history starting Modeling as of the package's date.
- **O16:** a Financing for each round, and six files; a recorded round's purchase amounts as `cost_basis` (answer 3).
- **P18:** "the package's five files" becomes six.

**The Later list:**
- **Replaced:** "Rebuilding an import's history as events, from OCF's ledger, or from OCX 0.7's ledgers by issue date, as a company built from rounds…" becomes "Rebuilding an OCX 0.7 import's history from its ledgers by issue date. OCX stays a starting table, since Carta's report is a snapshot. For when a user asks."
- **Narrowed:**
  - "OCF import as of an earlier date (O1)", to a package whose history isn't read.
  - "What the OCF export can't say as `readOcf` reads it": plan stock repurchased back to a returning plan reads back right through `readOcfLedger` (answer 6). An overdrawn plan doesn't.
- **Added:**
  - a consolidation of several lots
  - a warrant's expiry in the ledger
  - `pool_overdrawn` and `cancellation_behavior_missing` read as the ledger would
  - more than one common class in a ledger
  - a series whose conversion price isn't its issue price from its first issuance, if real exports show one

## 10. Questions for you

1. **The export's name and shape.**
   - (a) `readOcfLedger(files)`, giving `{as_of, ledger, to_fill, report, export_answers}`, and a `HistoryRefusal` when the history can't be read, the page then calling `readOcf`.
   - (b) One call giving both, the ledger or why not, with `readOcf`'s import beside it.
   - (c) An option on `readOcf`.

   I'd take (a). (c) changes `readOcf`'s return type. (b) puts two answers in one result, where a caller wants one.
2. **A round:**
   - (a) a recorded round, so L14's check runs on it
   - (b) separate issues and conversions, with two new ledger events

   I'd take (a). Worth checking then shows a lowered conversion price with no anti-dilution, and a SAFE's shares carrying a preference above their price: ledger-01's two warnings, both worth a founder's look (section 3).
3. **Should `writeOcf` write a Financing for each round,** so its own packages read back as rounds by their Financing too? A sixth file, O16 and P18 changing. I'd say yes, in 12c2.
4. **One event per OCF transaction,** a Financing gathering a round, or a date's transactions of one kind gathered into one event, as ledger-01 gathers Quillfern's founders? I'd take one per transaction. Each event is then one fact from the package, under its id. The guided setup already enters a founder's stock one event each (P11), and gathering would need a rule OCF doesn't give.
5. **The founder's choice:**
   - (a) both on the review, history first
   - (b) the history only, when it reads
   - (c) the starting table first, the history offered

   I'd take (a). The payouts are the same either way. A founder who only wants them can keep today's simpler record, without 40 papers in Worth checking.
6. **Plan stock repurchased or cancelled under a plan that returns cancelled grants:**
   - (a) back to the pool, as the ledger has it (L4, L8), its difference from `readOcf`'s pool noted
   - (b) the history not read where it happens

   I'd take (a). The plan's one answer covers both (L4), the founder can change it on the Equity plan card, and it reads 11m's own packages back right.
7. **Authorized shares the package changes:**
   - (a) each class's latest as of the package's date, every table measured against it
   - (b) its first, with `over_authorized` where a later table passes it
   - (c) the history not read

   I'd take (a). Companies raise authorized shares before rounds, and (b) would flag a record that matches its papers. A change to authorized shares as its own event is later (L16).
8. **A consolidation** (not in OCF 1.2.0):
   - (a) refused, unless its sources are one lot
   - (b) read, a later transaction naming its result taking from its sources earliest first, as events of their own

   I'd take (a) until an export has one.
9. **The export's answers from the package:** fill `ocf_answers` from what the package says, so an export after the import asks only what it didn't? I'd say yes, in 12d. Without it, the first export asks for votes per share, each conversion's rounding and each convertible's seniority again.
10. **Which release.**
    - (a) 1.2.0, its own release step, 12e, after 12d. You publish it after 1.1.0, once 1.0's second gate is met.
    - (b) Into 1.1.0, before it's published, redoing 11o's packed check.
    - (c) Not released until a user needs it on npm.

    I'd take (a): 1.1.0's tarball is checked and waiting, and the page doesn't wait on npm either way.

## Your answers (2026-12-06)

**Every question as recommended,** written into sections 1 to 9:
1. **(a):** `readOcfLedger(files)` and a `HistoryRefusal`, the page then calling `readOcf`.
2. **(a):** a round is a recorded round, so L14's check runs on it.
3. **Yes:** `writeOcf` writes a Financing for each round, in 12c2, and each of a recorded round's purchases' amounts as its `cost_basis` (section 3).
4. **One event per OCF transaction.**
5. **(a):** both on the review, history first.
6. **(a):** back to the pool, as the ledger has it, its difference from `readOcf`'s pool noted.
7. **(a):** each class's latest authorized shares as of the package's date.
8. **(a):** a consolidation refused unless its sources are one lot.
9. **Yes:** `ocf_answers` from the package, in 12d.
10. **(a):** 1.2.0, its own release step, 12e, published after 1.1.0.

**And from your review,** each where it applies:
1. **The issue order is compared as R25 reads it** in checks 1 and 2 and in `readOcfLedger`'s own check (sections 1, 5 and 7): whether each SAFE or note came before each series, as 11m's round trip compares a round case's. Exactly, Millrace's package would fail. `readOcf` lists `seed_safes` then `seed`, as its classes file does. A recorded round lists `seed` then `seed_safes`, as ledger-04 does. The order of series on one date changes nothing (O14). Check 3 compares it the same way.
2. **A purchase's amount is its `cost_basis`** when the package gives one above $0. Otherwise it's the shares × the price, with `purchase_amounts_worked_out` on the round (section 3). With the papers' amounts, Millrace's four purchases check clean at its 10-place prices. `writeOcf` writes them in 12c2.
3. **No balance on an exercise.** OCF 1.2.0's warrant exercise has no quantity and no balance, so its row no longer says a balance stays in the lot, and 12b2's fixture is a warrant exercised in part, without one. An equity compensation exercise leaves the rest in the grant (O18).
4. **Three small ones:**
   - the issuer's state is its code, as 1.2.0 gives only that (section 2)
   - an option's kind is read from `option_grant_type` too (section 2)
   - Modeling starts as of the package's date, so Payouts pays `readOcf`'s starting table exactly, with a 12b2 fixture for a grant that expires before it (sections 6 and 8)
