# spillpoint math spec

These are the defaults. Wherever a charter or an instrument could reasonably differ, the default becomes a toggle and is listed in `ASSUMPTIONS.md`. Follow the actual NVCA model documents and the YC post-money SAFE text where they apply, and quote the clause in a comment.

## Exit waterfall

- **Tiers.** Preferred series are grouped into seniority tiers and paid top-down. Series within a tier are pari passu: if the tier can't be paid in full, it is split pro rata by preference amount.
- **Preference amount.** Shares × original issue price × multiple. In M5, accrued unpaid cumulative dividends are added on top.
- **Participation types.**
  - **Non-participating.** The series takes its preference or converts to common.
  - **Participating.** The series takes its preference and then shares pro rata as converted to common, with no limit. It never converts.
  - **Participating, capped.** The series takes its preference and shares pro rata until its total reaches the cap. The cap is a multiple of the original issue price, and the preference counts toward it. Past the cap, the series converts if converting pays more.
- **Conversion decisions.** Each series that can convert decides on its own, using the charter's greater-of test: whichever pays more, its preference (plus any capped participation) or its payout as converted to common.
  - One series' choice changes everyone else's payout, so solve until no series wants to switch.
  - If more than one stable answer exists and they pay holders differently, stop with a plain message naming what could go either way. Never pick one (Jordan, after #73; reporting both is on the later list).
  - Toggle: a group of series that must convert together, as when a class vote forces conversion.
- **Options and warrants.**
  - Full vesting is assumed.
  - An instrument is exercised if it's in the money, and the strike cash is added to proceeds.
  - Out-of-the-money options and warrants get nothing.
  - Whether an option is in the money depends on the common payout, which depends on who exercises. Solve this together with the conversion decisions.
- **Who shares the residual.** Common stock, exercised options and warrants, converted preferred, and participating preferred on an as-converted basis.
- **The unissued pool never participates.**

## Breakpoints

A breakpoint is any exit value where any holder's payout formula changes, which on a straight stretch is a slope change. Payouts are usually straight lines between breakpoints; where one curves, as when a carve-out paid alongside the preferences shares a tier that isn't paid in full (`ASSUMPTIONS.md` X17), the curved stretch is flagged. Report every breakpoint in the analysis range, exact to $0.01, each with a plain-English reason. Possible reasons:
- a tier's preference is fully paid
- a series converts
- a capped series hits its cap
- an option or warrant strike goes into the money
- a carve-out tier starts or ends
- an unconverted SAFE or note switches between payout methods

A group of series that must convert together is named in a reason by its series, listed ("Series A and Series B"), and a reason about its conversion concerns every series in it. Where SAFEs switch because the group converted, each SAFE's reason concerns that SAFE alone and names the group's series as what it follows.

## Rounds (M4)

- **Priced round.** Price = post-money valuation ÷ post-money fully diluted shares. Post-money fully diluted shares include:
  - existing stock and issued options
  - the unissued pool at its target size
  - converting SAFEs and notes
  - the new shares
  - by default, any anti-dilution adjustment shares the round triggers

  The price depends on the share count and the share count depends on the price, so solve the circularity.
- **A round at a stated price** (1.1.0, `ASSUMPTIONS.md` R32). A round may give its price per share in place of its pre-money, as a stock purchase agreement states it. Then there's no circularity: every count follows from the price by the rules below, and the round gives the pre-money valuation the price implies, the price × its post-money fully diluted shares less the new money. At the price a round solves to, it builds the same cap table.
- **Pool top-up.** The target is stated as the unissued pool's percentage of post-money fully diluted shares. The increase sits in the pre-money, so it dilutes only existing holders.
- **Post-money SAFE (YC).**
  - It converts at the lower of the cap price and the discount price. Cap price = post-money valuation cap ÷ Company Capitalization.
  - Company Capitalization includes all stock, converting securities, issued and promised options, and the unissued pool. It excludes any pool increase made in the financing, except to the extent promised options exceed the pool that existed before.
  - The SAFE converts into a series of its own, named for the new series "(from SAFEs)", with the new series' rights and preference multiple. Its per-share preference and conversion price are based on the SAFE's own conversion price.
- **Pre-money SAFEs and convertible notes.** Inputs: principal, simple interest, cap, and discount.
  - A note converts principal plus simple interest, at the lower of its cap price and its discount price. Its pre-money cap divides by the share count just before the round, with the pool as it stood then; what that count includes is a toggle.
  - A pre-money SAFE follows the YC text: its Company Capitalization counts the pool including the increase made in the financing, and no SAFE or note.
  - Each converts into a series of its own, with the new series' rights, priced at its conversion price.
- **Pro-rata rights.** NVCA definition: the investor may buy a share of the new round equal to its pre-round fully diluted percentage. It is not the amount needed to hold that percentage after the round. When a pool top-up sits in the pre-money, the investor ends below its pre-round percentage.
- **Anti-dilution.**
  - Broad-based weighted average is the default. Narrow-based weighted average and full ratchet are the alternatives.
  - Weighted average uses the NVCA formula: CP2 = CP1 × (A + B) ÷ (A + C), where:
    - CP1 is the conversion price in effect immediately before the new issue.
    - A is the number of common shares outstanding immediately before the new issue, as converted. It counts outstanding common, all outstanding options (as if exercised), and all outstanding preferred and other convertible securities (as if converted). It excludes the unissued pool, including any pool increase made in the same financing. Toggle: include the unissued pool in A.
    - B is the aggregate consideration received for the new issue ÷ CP1.
    - C is the number of new shares issued, as converted.
    - Narrow-based A counts only the outstanding preferred, as converted.
  - Anti-dilution changes the conversion ratio, never the preference amount.
- **Pay-to-play.** Holders who don't take their pro-rata at the round have their preferred converted to common at a ratio given as an input, one per series.
  - A holder's pro-rata is its share, as converted, of the listed series' shares × the amount the round offers them. A holder in several listed series has one total requirement.
  - A holder that buys only part of its pro-rata converts all its preferred of the listed series, or, under a toggle, the fraction it didn't buy.
  - The conversion comes before anti-dilution: holders who convert get no adjustment, and A counts the cap table after the conversion.

## Exit terms (M5)

- **Cumulative dividends.** Inputs: rate, simple or compounding, accrual start date, and exit date. Unpaid dividends add to the preference. By default they're forfeited on conversion, as a toggle.
- **Warrants.** Treated like options, but can be for common or for a preferred series.
- **Management carve-out.** A percentage of proceeds, flat or tiered by exit value, paid to listed people before preferences. Toggle: paid alongside preferences instead.
- **Escrow and earnouts.** Proceeds come as a schedule: a closing payment plus later payments. Run the waterfall on cumulative proceeds, so each later payment goes where it would have gone if it had been paid at closing. Show each holder's take per payment.
- **Unconverted post-money SAFE at exit (Liquidity Event).** The holder gets the greater of the purchase amount or the as-converted value at the Liquidity Price. Take the priority order from the YC text.
- **Unconverted note at exit.** Repayment (a multiple of principal plus interest) or conversion, per the note's terms, which are inputs.

## Rounding

- Prices are exact.
- Share counts round down to whole shares at every issuance and conversion in a financing.
- At exit, as-converted shares are exact (fractional), with no rounding. This is economically the same as an actual conversion, which rounds down and pays cash in lieu of the fraction. Rounding down without cash in lieu would short the holder by up to one share's value, which exceeds the $0.01 tolerance.
- Payouts stay exact internally and display to the cent.
- Test tolerances: payouts within $0.01, shares within 1, breakpoints within $0.01.

## Edge cases (M1)

Each edge case isolates one behavior before Millrace combines them. Where a case has variants, it uses the same inputs with one term changed.

1. Common stock only.
2. One series, 1x non-participating: the conversion point.
3. One series, 1x participating, uncapped.
4. One series, participating and capped: the cap is hit, then the series converts.
5. Two series, stacked vs. pari passu.
6. Two non-participating series in one tier with different per-share preferences: per-series conversion vs. forced class conversion. 6d: a conversion group whose pivotal voter is indifferent over a range, then prefers converting (E13).
7. Options at several strikes: in-the-money thresholds and strike cash.
8. A warrant for preferred. 8b adds a carve-out alongside the preferences, so the warrant comes into the money on the curve.
9. Cumulative dividends: they accrue, then are forfeited on conversion. 9b compounds them; 9c pays them on conversion.
10. A management carve-out. 10b pays it alongside the preferences.
11. An earnout: a closing payment plus one later payment. 11b's earnout crosses a group-conversion jump, so it lowers the founders' running totals: their takes are negative.
12. An unconverted post-money SAFE at exit. 12b adds a discount to the cap; 12c has a discount and no cap; 12d sits alongside two tiers of preferred, and 12e ranks its Cash-Out Amount with the senior one. 12f has two SAFEs; 12g is a pre-money SAFE, built from rounds; 12h is an MFN SAFE; 12i has a discount and no cap, alongside capped participating preferred. 12j is Larkspur's imported table without its note: two post-money SAFEs beside a non-participating Seed, where the SAFEs' greater-of comes last (E20, 0.5.0). 12k has two equal post-money SAFEs beside common only, which convert together where each would only if the other does (E20's tie). 12l is case 8's table, a warrant for a non-participating series at a strike below its preference, beside a post-money SAFE whose count leaves out the warrant's shares while the series keeps its preference (X1). 12m has six post-money SAFEs at two caps beside two tiers of preferred, the most open SAFEs any case has: each cap's three convert together, on one Liquidity Capitalization (X13, E20).
13. A convertible note at exit, before conversion, with its cap's base counted with the pool (13a), without it (13b), and as common only (13c). 13d adds a discount to the cap; 13e has a discount and no cap; 13f sits alongside preferred. 13g has two notes; 13h has a discount and no cap, alongside capped participating preferred. 13i sits beside a post-money SAFE, with common only (X18, 0.5.0); 13j is Larkspur's imported table, its note beside two post-money SAFEs and preferred (X18, E20).
14. An option pool top-up in the pre-money.
15. A post-money SAFE converting in a round that tops up the pool, with a discount that beats the cap.
16. One down round under three anti-dilution methods: broad-based, narrow-based, and full ratchet. 16e counts the unissued pool in A; 16f rounds the adjusted conversion price to $0.0001. 16g converts a bridge SAFE in it, counted in the adjustment; 16h exempts that conversion; 16i converts a note at its discount below the Seed in a round priced above it; 16j converts a note and a SAFE issued before the Seed and left outstanding through its round, counted in A instead.
17. Pay-to-play: a holder that doesn't pay (17a, 17b), one that pays part of its pro-rata (17c, 17d), in a round that triggers anti-dilution (17e, 17f), and on two series (17g, 17h). 17i also converts a SAFE and a note; 17j converts a SAFE in 17e's round, which triggers anti-dilution.
18. Pro-rata rights in a round that converts a SAFE. 18b counts the unissued pool in the pro-rata base; 18c invests beyond the entitlement as an ordinary investment.
19. A convertible note converting in a priced round, with its cap's base counted with the pool (19a), without it (19b), and as common only (19c).
20. A pre-money SAFE converting in a priced round.
21. A note and a pre-money SAFE converting in the same round. 21b converts a post-money SAFE beside a note; 21c, beside a pre-money SAFE; 21d, beside a note at its discount, whose shares depend on the round's price.
22. Warrants issued, counted like options in a priced round's price, its pool top-up and a converting SAFE's Company Capitalization.
23. Cumulative dividends on a priced round's series, carried by its series from SAFEs on its own issue price, followed by a sale.
24. A management carve-out given as a term of the sale, on the exit, for a company built from its rounds.
25. A cap table read from an OCF ledger (OCF case 12), at a sale: a senior Series A, participating with a 2.5x cap, over a non-participating Seed whose conversion price fell in a down round, with options at two strikes.
26. A round on a starting cap table (0.5.0, 05b1): case 25's table, the one Quillfern's ledger imports to, then a Series B with a new lead investor, Fund U's pro-rata and a pool top-up, followed by a sale.
27. A round on a starting cap table that converts its SAFEs and note (0.5.0, 05b1): Larkspur's import (OCF case 01), its two blanks filled, then a Series B that converts its two post-money SAFEs and its note and tops up the pool, followed by a sale.
28. A conversion group beside a post-money SAFE (10k): where the group converts, the SAFE switches to its Conversion Amount with it (E17, E20), and payouts jump.

Cases 14–24, 26 and 27 are round cases, so their expected outputs are cap tables; 23, 24, 26 and 27 also run an exit on their last one, as Millrace and 12g do. Cases 26 and 27 start from a cap table, not from founding (R31). The rest are exit cases. Each exit case lists its exit values in `inputs.json` and expects a payout per holder at each value, plus the full breakpoint list.

## Outside cases (10i)

Waterfalls someone else worked out and published, entered as they state them, so the engine is checked against arithmetic that isn't ours. As with every case, the reference writes `expected.json`; each `DERIVATION.md` sets the published figures beside it. Each is an exit case.

1. **Hustle Fund's published example** (`outside-01-hustle-fund`): Brian Nichols, ["Waterfall modeling for startup exits: A step-by-step guide"](https://www.hustlefund.vc/post/exit-waterfall-modeling), August 10, 2026. A senior Series A, 1x participating with its total capped at 2x, over a junior 1x non-participating Seed, with founders' and employees' common. All 20 of its payouts and its five breakpoints match.

## OCF import (M6)

An import reads an Open Cap Format package into a cap table, as `docs/ASSUMPTIONS.md` O1–O12 describe: the cap table as of the package's date, the terms OCF leaves open to fill in, and a report of what was read, set aside and noted. Anything that would change payouts and isn't modeled is refused by name. Every OCF-format file in `cases/` is our own, written by hand (O12).

1. **Larkspur Instruments** (`ocf-01-larkspur`): a small fictional company that uses every kind of object the importer reads. 66 transactions: issuances, transfers, cancellations, a repurchase, retractions, a split with its reissuance, a consolidation, a conversion and a ratio adjustment; options exercised, repriced, transferred, cancelled, expired and returned to a pool; RSUs released; warrants exercised, transferred and cancelled; SAFEs converted, transferred and retracted; and notes.
2. **Set aside** (`ocf-02-not-needed`): one small file for each kind of object read and set aside, because it doesn't change payouts (legends, vesting, valuations, financings, documents, acceptances, authorized shares, stakeholder changes), each added to Larkspur's package. Plus a manifest at OCF 1.0.0, read as before.
3. **Refused** (`ocf-03-refused`): one small file for each refusal, each added to Larkspur's package: 22 where it's valid OCF that spillpoint doesn't model yet, and 14 where the files disagree with each other or with OCF.
4. **To fill in** (`ocf-04-to-fill`): valid OCF that leaves a term open, each added to Larkspur's package: a SAFE whose cap gives no pre- or post-money timing, and a note whose capitalization rules don't say what its cap divides by.
5. **Locked cases in OCF** (`ocf-05` to `ocf-10`): edge cases 4, 5a, 7, 8, 12b and 13a, each written by hand as an OCF package whose import is the locked case's cap table, so the locked payouts and breakpoints are its own. Case 08 names its warrant class as the engine does, where edge case 8 named it by hand.
6. **Millrace in OCF** (`ocf-11-millrace`): Millrace's cap table after its Series B, as an OCF package. OCF writes numbers to at most 10 places, so each price is written to 10, rounded to nearest, as an export would. The import is the locked table with those prices, and Millrace's locked payouts and breakpoints are its own to within a cent. Series A's ratio, as written, agrees with its conversion price only within that rounding, so it is read with a report line.
7. **A ledger** (`ocf-12-ledger`): a fictional company's five years of transactions, a split, a SAFE converting, a down round adjusting the Seed's conversion price, exercises, cancellations back to the pool, a repricing, a retraction, a repurchase and two transfers, worked by hand into a cap table that settles every term. That table is edge case 25, so its payouts and breakpoints come from the reference.
8. **A note's base that counts other converting securities** (`ocf-13-note-base`, 0.5.0): a note with nothing else outstanding beside it, added to case 12's package, read with a report line (O9). Beside a SAFE or note it's refused, in case 03. The engine reads it since 05c2.

### An import's history (12)

`readOcf` reads a package into one cap table, as of its date. `readOcfLedger` reads the same package into a ledger, its history as dated events (`docs/ASSUMPTIONS.md` O22–O28, `notes/plan-ocf-history.md`). So the Table works at any date, each holder has a history, and each round is checked as a round recorded from its papers is. `readOcf`, `buildLedger` and every locked case are unchanged, and the ledger's table as of the package's date is `readOcf`'s.

- **What it gives.**
  - The ledger as `buildLedger` reads it: company, holders, plan and events, each blank `null`.
  - The blanks to fill, listed as `readOcf` lists them, for every SAFE, note and series in the history, converted ones too, and the plan's question where OCF doesn't settle it.
  - The report: what was read and set aside, `readOcf`'s notes that still apply, and the history's own.

  `readOcf` runs first, and what it refuses is refused.
- **One event for each transaction.** Where OCF writes one thing as several transactions, they're one event: an exercise and the stock it issues; a transfer, its results and its balance; a round. A retracted issuance is left out with its retraction. A lot is named by its first OCF security, and a balance stays in its lot. Free text isn't carried.
- **A round is a recorded round** (L13): a preferred class's first issuances, the SAFEs and notes converting into it, and that date's new plan total and conversion prices, gathered by a Financing where the package has one. Its price is the class's, as written. A purchase's amount is its `cost_basis`; without one, it's the shares × the price, and the report says so. So the round's check (L14) runs on it, and Worth checking says what it says on any round recorded from its papers.
- **Order on one date** is `readOcf`'s (O2): splits first, then file order. Each event takes its first transaction's place, and the plan's adoption comes first after the splits.
- **What the ledger can't hold** is a `HistoryRefusal`, naming the transaction and the rule. What it needs and the package leaves out or gets wrong, though its cap table reads, is an `ImportRefusal`, or a blank to fill where OCF lets it be left out (O22, O27). The page then opens the package as a starting table, as `readOcf` reads it.
- **Checked three ways:**
  - the ledger as of each transaction's date, against `readOcf` on the package cut at that date, but for what the notes name
  - the last table against `readOcf`'s, every time, the issue order as R25 reads it
  - `writeOcf`'s packages read back to the same tables

1. **Quillfern's history** (`history-01-quillfern`, 12b1): OCF case 12's package read as a ledger, by hand. Its 34 transactions are 22 events: two are left out, an issuance and its retraction, and the plan's adoption is an event of its own. The report leaves no blanks. As of each of ledger-01's 17 dates, its table is ledger-01's, and it gives ledger-01's two warnings in the same words: Quillfern's five years entered by hand and read from its export agree. Worked by hand. The acceptance case.
2. **Millrace's history** (`history-02-millrace`, 12b1): OCF case 11's package read as a ledger, by hand: 23 transactions as 15 events, the plan's adoption among them.
   - **What it has:** a Seed with a series of its own for its two SAFEs, a pool adjustment in each round, and Series A's conversion price lowered in the Series B, every price to ten places. One blank, Series B's participation.
   - **Its tables and warnings** come from the reference: the SAFEs' conversion prices within the rounding of their ten places, and the conversion price lowered with no anti-dilution. Its last table is case 11's import.
   - **Its amounts:** the package gives no `cost_basis`, so its purchases' amounts are worked out. One fixture gives the four their papers' amounts, and they check clean.
3. **What case 12 doesn't use** (`history-03-read`, 12b2): 29 fixtures, each one change to case 12's package, worked by hand. Each gives what it changes in history-01's reading (its events, notes, sources and export answers) and what its ledger builds (its warnings and its table as of the package's date).
   - **Warrants:** one exercised in part, and one expired.
   - **Stock:** a stock cancellation, a reissuance, plan stock repurchased, and a transfer at its own price.
   - **SAFEs and notes:** a SAFE changing hands twice, a SAFE repaid, and a note.
   - **Rounds:** a later closing with and without a Financing, a Financing dated otherwise, a purchase's `cost_basis` and one at $0, a series of its own, two rounds on one date, a conversion price readjusted at a later closing, and a class with no price.
   - **The plan:** each cancellation behavior, a plan with no board approval date and one with none at all, and a plan's question asked.
   - **The rest:** grants past their expiry, an option's kind in an OCF 1.1 package, authorized shares adjusted, and each object `readOcf` sets aside.
4. **The refusals** (`history-04-refused`, 12b3): one fixture for each `HistoryRefusal` term but the last two, each one change to case 12's package that `readOcf` reads, with its term, the transaction it's on, its date and its words. Worked by hand. For three of them, the ledger itself refuses the same event: a split with shares reserved under the plan, a plan's total going down, and a transfer of options.
5. **Every OCF case and fixture** (`history-05-every-ocf-case`, 12b3): what each of the 67 gives, and each of case 6's three, worked by hand.
   - **Read, 9:** the six locked cases in OCF, Millrace's and Quillfern's packages, and case 13's note beside Quillfern's history.
   - **Refused at Larkspur's consolidation, 21:** Larkspur and its 20 fixtures `readOcf` reads. The consolidation is of two lots, a transfer's result and the balance of a reissued lot, on Apr 1, 2024, before its RSU, transfer of options and stock conversion.
   - **`readOcf`'s own refusal, 40:** ocf-03's 37, and case 6's three.
6. **Transfers that don't add up** (`history-06-transfers-refused`, 12b3): three packages `readOcf` refuses from 12c1, each one change to case 12's package. A stock transfer whose result is short, one whose result is in another class, and a SAFE's transfer whose result is short. Until the 12b3 review, `readOcf` read each, losing or making shares without a word (O5). Worked by hand.


## The ledger (2.0)

A ledger is a company's papers as dated events, and the cap table after each one: what a founder keeps and records in (`docs/ASSUMPTIONS.md` L1–L22, `notes/plan-2.0.md`). It's today's events with each issuance and grant named, plus the events that happen between rounds. Payouts, breakpoints and every locked case are unchanged: a ledger only builds the cap tables they run on.

- **Dated, in order.** Every event has a date, and the list is in date order. The table as of a date runs every event up to the last one dated on or before it, less grants past their expiry, and gives each class of stock's authorized shares recorded by then.
- **Lots.** Every stock issuance, grant and warrant is a lot with an id, which later events name. The cap table holds one position per holder and class, the sum of their lots.
- **The plan's pool.** Unissued pool = shares reserved − grants outstanding − shares delivered from the plan − cancelled and repurchased shares that don't go back. Whether they go back is the plan's, never preset. A grant beyond the pool is recorded, with a warning, the pool at 0.
- **Between rounds.** An exercise turns options or warrants into stock. A cancellation reduces a grant, its shares back to the pool if the plan says so. A repricing moves a grant to the option class at its new strike. A repurchase retires stock, or returns plan stock to the pool. A transfer moves all or part of a lot, a SAFE or a note to another holder, terms unchanged. A split multiplies every lot of common, with nothing outstanding whose terms would need adjusting. A SAFE or note can end unconverted, and a SAFE's terms can be amended.
- **A round as recorded.** The price per share the purchase agreement states, and each purchase's and conversion's shares as issued, build the table. The engine also works the round out at that price by the round rules above, at a stated price, and every difference is a warning with its size. A later closing adds more of the round's series at its price, and the round is checked on its whole size, every closing in it, as a term sheet prices it. An earlier series' conversion price counts the closings within 90 days of the first as one issuance.
- **Warnings, not refusals.** Whatever leaves a cap table is recorded. What's worth a look is a warning in plain words: what was entered, what usually holds, and what to record if it happened. Never legal advice. Only what leaves no cap table is refused: dates out of order, more exercised, cancelled, transferred or repurchased than there is, and the like.
- **What each event moved.** Each lot's change, holder by holder, and the pool's: what a holder's history and an OCF export read.
- **Export to OCF** (11m). The ledger as of a date, written as an OCF package, every lot an issuance and every event its transactions. The import reads it back to the table as of that date, issue order included, but for what OCF has no field for, which the export lists, as the import does. What OCF asks for and the ledger doesn't record is left out and listed to fill in, never guessed (`docs/ASSUMPTIONS.md` O16–O21). No case of its own: the round trip runs on the locked ones, and locally, its packages are checked against OCF 1.2.0's own schemas (`scripts/ocf-schema-check.py`, O16).

1. **Quillfern's ledger** (`ledger-01-quillfern`, 11d): OCF case 12's five years as 18 dated events. A split; grants exercised, cancelled back into the pool and repriced; a SAFE converting in a Seed recorded as issued; a down-round Series A recorded at its stated price, with the Seed's conversion price falling to $1.00; a repurchase and two transfers. Its last table is edge case 25's, and it expects two warnings: the SAFE's shares carry the Seed's $1.20 preference, issued at $0.96, and the Seed's conversion price fell with no anti-dilution recorded. Worked by hand.
2. **Refusals** (`ledger-02-refused`, 11e): one small change to Quillfern's ledger for each refusal in L1 to L22, each with the event it's refused on and the engine's words. 29 fixtures: dates, more than there is, what doesn't exist, eight kinds of split, options transferred, pay-to-play in a recorded round, a warrant repriced, a later closing of no recorded round, and five about the plan. Worked by hand.
3. **Warnings** (`ledger-03-warnings`, 11e): one small change for each warning code in L15, each with its event, its subject, its words and the tables it still builds. 16 fixtures, three for `recorded_differs` (a purchase, one within the price's rounding, a conversion) and two for a conversion's preference (above its price, and a series of its own, where it isn't). Worked by hand.
4. **Millrace recorded** (`ledger-04-millrace-recorded`, 11f): Millrace's events recorded as issued, each priced round a recorded round at its price to six places, with the counts its locked tables issued and each round's term-sheet pre-money and pool target. Its last table is Millrace's, each price to six places. Worked out by the reference, which learns the round at a stated price and the recorded round's check in 11f: eight differences, every one within the prices' rounding.
5. **The checks** (`ledger-05-checks`, 11g): edge cases 14a, 15 and 16a recorded as issued, each a base ledger whose last table is its locked case's, and ten fixtures, each one thing wrong in a recorded round or a later closing: a SAFE converted at the round's price in place of its discount price, a pool short of its target, a purchase one share off and a thousand off on either side of the band its price's written places allow, a down round's conversion price stated at full ratchet under broad-based and to the cent, a later closing at a price other than its round's, in a round priced on both its closings, a later closing the round wasn't priced on, a pool counted on the whole shares issued, and a later closing more than 90 days after the first, whose effect on a conversion price isn't checked. Worked out by the reference: five of the twelve inside the band, seven outside.
