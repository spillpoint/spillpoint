# Plan: 2.0, a cap table a founder keeps

Today the page answers one question: given a cap table, or the rounds that built it, who gets what at a sale. 2.0 makes it the place a founder **keeps** their cap table and **records in** it, from the incorporation papers on, still on their own computer. This plan is its first part. Hosting comes later. Everything stays in the founder's saved file, as it does now.

**Where this stands:** answered (2026-11-27, at the end), with one change of order: **the SAFE view comes first.** Next is 1.0's release step, then 11b, the engine's round at a stated price (section 6).

**Changed in 11c2 (2026-11-28): one way to model a round.** Two ways was confusing, so the SAFEs tab's parts moved into the Rounds tab and the tab went: "Add a round" takes a round by its price per share or its pre-money, and each round's summary explains every SAFE and note it converts. Rounds are recorded where they're modeled, so 11l's "Add it to the ledger" goes too. Sections 1, 3 and 6 and the release notes below say it that way now; the answers at the end are as given. In the 11c2 review the chart of each holder's percentage against the round's price came off this plan, onto the Later list in `docs/ASSUMPTIONS.md`.

**Changed before 11j (2026-12-01): the record and the modeling, two parts of the page** (Jordan). The plan put a trial round on the Ledger tab as a worked-out round, so trying "what if we raise at $20M" wrote an event into the founder's record. Instead:
- **"Cap table," the record:** the Ledger, the cap table as of a date and each holder's history (11l), and later the export. Only what happened, from the papers. A round is added here as recorded, from its closing papers.
- **"Modeling":** trial rounds, each with its summary of what its SAFEs and notes convert into, and Payouts. It starts from the record as of a date, today by default, and nothing in it changes the record. When a round closes, the founder records it on the Ledger from its papers.
- **One page and one file.** Version 8 keeps the two apart: the ledger's events, and the trial rounds and the sale's settings.
- **An earlier file** opens as section 4 says: its rounds become the record, each worked-out round with `worked_out_round`. A cap table entered directly or imported is the record's starting table.
- **11c2's "recorded where it's modeled"** becomes "modeled in Modeling, recorded on the Ledger." A trial round is never written into the record. It shows what a round would do, and the record gets the round from its closing papers.

Sections 1, 3, 4 and 6 and the release notes below say it that way now. Section 3 says how Modeling builds on the record, and where each kind of file opens. The answers at the end are as given.

**Jordan's answers to 11j0, and from its review** (2026-12-01), written into sections 3 and 6:
1. **"Record it from its papers":** yes, in 11j2. It fills in the series, its terms and the investors' names, and leaves every number blank, the price and each amount as well as the counts, each with the trial's number beside it. The check works from the recorded price and amounts, so a trial's number kept by mistake would make a wrong record check out clean.
2. **Modeling keeps its own date,** with "Model from this date" on the Table.
3. **As written:** an earlier file's rounds after the event its payouts used stay in the record, flagged `worked_out_round`. If one was a real round, moving it to Modeling would take it out of the record with nothing saying so, and a grant or SAFE after it would stay in the record without it.
4. **In 11j1 the Ledger doesn't add a worked-out round.** "Add a round" is Modeling's, and recording a round comes in 11j2. A worked-out round an earlier file brought in can still be edited or removed.
5. **The table beside the Ledger is the table after its last event,** not as of today. As of today, a cap table entered directly, being undated, gives an empty table (L2). The table as of a date is the Table's, in 11l.
6. **Modeling says where it starts,** "as of Dec 1, 2026" or "after the Series A". When the record has events after that, it says how many, with a way to start after the record's last event. Otherwise a founder who records a grant in an old file won't see it in the payouts.
7. **A holder's payout on Holders** (11l) says it's Modeling's, at its date and naming any trial rounds, so the record's view never shows a trial round's numbers as the record's.

**The short version:**
- **The ledger is the rounds the page already builds, grown up.** The engine builds a company from dated events today: shares issued, a pool, grants, warrants, SAFEs, notes, priced rounds. A ledger adds what happens between rounds (exercises, cancellations, repricings, repurchases, transfers, a split, a SAFE or note that ends unconverted) and makes every event dated. Each event leaves a cap table, as now. Payouts, breakpoints and every locked case are unchanged.
- **A round is recorded as issued, and checked against its terms.** Today's priced round is worked out from its terms. A founder's ledger has to match the papers: the price the stock purchase agreement states and the shares each investor and each SAFE actually got. So a recorded round takes those, and the engine works the same round out at the stated price and says where the two differ. That check is the "correctly" in "record each round correctly", and the same machinery is the SAFE view.
- **Problems that still leave a cap table are warnings, not refusals.** A grant beyond the pool, a SAFE with no cap or discount, a round its SAFEs don't convert in: each is recorded and flagged, in words that say what was entered and what usually holds, never legal advice. What leaves no cap table (exercising more options than were granted) is refused, as now.
- **The first case is one we already have.** Quillfern Labs' five years of OCF transactions (`ocf-12-ledger`) recorded as a ledger must give edge case 25's locked table. That ties the ledger, the OCF import and the reference's payouts together, and the OCF export's round trip later.
- **The views, in two parts of one page** (changed before 11j):
  - **"Cap table,"** the record: the Ledger, the cap table as of any date, and each holder's history.
  - **"Modeling":** trial rounds, each round's summary of what its SAFEs and notes convert into, and the payouts. It starts from the record as of a date and never changes it.
  - **The SAFE view came first,** on the tables the page builds today, since it doesn't need the ledger. Since 11c2 it's a round's summary on the Rounds tab, and from 11j a trial round's, in Modeling.
- **The file** goes to version 8, opens every earlier version as it does now, and exports to OCF.
- **15 steps,** 11b to 11o, with 11c2. First the round at a stated price (11b) and the SAFEs tab (11c), which 11c2 folded into the Rounds tab, then the ledger. Four are the ledger's cases and lift the lock: 11d to 11g.

## Where this comes from

**Your message:** what founders need, from a call with an operator who works with 80+ startups. Setting up a cap table from incorporation papers, recording each SAFE, grant and round correctly, knowing what they're missing, and seeing what their SAFEs mean when they convert.

**What I read for it:** the repo only. `docs/SPEC.md`, `docs/ASSUMPTIONS.md`, the engine's rounds (`packages/engine/src/rounds.ts`), the OCF reader's ledger (`ocf-ledger.ts`, O5, O6), the page's file (`apps/dashboard/src/file.ts`, C13) and rounds editor, and Quillfern's case. Nothing of any cap table tool's, and nothing of the Coalition's for this plan. The OCF export (step 11m) is written from OCF's spec, as the reader was (O12, hard rule 10).

**No real cap table.** Anything from the operator's companies goes in `local/` (hard rule 6), and no case or fixture is made from one.

## 1. The ledger

### What a ledger is

A company's papers, as dated events in the order they happened: the company itself, its holders, its plan, and every issuance, grant, exercise, cancellation, transfer, SAFE, note and round since. The engine builds the cap table after each event, as `buildCapTables` does today (C14, C17), and two things beside it: what each event moved, holder by holder, and what's worth checking.

It's a superset of today's events, so every company built from rounds is already a ledger: one with no company details, no plan, and perhaps some events with no date. A saved file with rounds opens as one (section 4).

### The events, from the papers

| Event | Usually recorded from | What the engine builds today | What's new |
|---|---|---|---|
| **The company** | certificate of incorporation | nothing: the file's `name` | legal name, state, date of incorporation, authorized shares by class, par value. Used only by checks and the OCF export |
| **Founder stock** | stock purchase agreements, board consent | `issue` (common) | each issuance a **lot** with its own id (below); the price paid, as information |
| **Stock for a percentage** | | `issue_percent` (R1) | kept, for a company worked out from its terms |
| **The equity plan** | the plan, board and stockholder consents | `create_pool`, a percentage of fully diluted (R2) | a plan: shares reserved, and whether cancelled and repurchased shares go back to it. `plan_increase` to a new total, as a board consent words it |
| **Grants** | board consents, grant notices | `grant_options` (R14), refused beyond the pool | a grant id, an expiry date, ISO or NSO as information. Beyond the pool is a warning (L4) |
| **Exercises** | exercise notices | none | `exercise`: a grant's or warrant's shares become stock |
| **Cancellations, expiries, forfeitures** | board consents, termination | none | `cancel`: back to the pool or not, as the plan says |
| **Repricings** | board consent | none | `reprice`: a grant's outstanding options move to the new strike |
| **Repurchases** | repurchase notices | none | `repurchase`: stock retired, or back to the pool if it came from the plan |
| **Transfers** | stock powers, assignments | none | `transfer`: stock, SAFEs, notes, warrants |
| **Splits** | charter amendment | none | `split`: common, with nothing outstanding on it (as O5) |
| **Warrants** | the warrant | `issue_warrants` (R29) | ids, so they can be exercised and cancelled |
| **SAFEs** | the SAFE | `safes` (R4, R24, X1) | an MFN flag; an amendment, as when an MFN holder takes later terms; `end_convertible` for one repaid or cancelled |
| **Convertible notes** | note purchase agreement | `notes` (R23, X3) | a maturity date, as information; repaid or cancelled with `end_convertible` |
| **A priced round, worked out** | term sheet | `priced_round` (R3 to R28) | kept: a trial round in Modeling, on the record as of a date and never in it (changed before 11j). In a ledger only from an earlier file, whose rounds become the record, with a warning that it isn't recorded as issued |
| **A priced round, as issued** | stock purchase agreement, restated charter, closing cap table | none | `recorded_round`, with its check (below) |
| **A later closing** | joinder to the purchase agreement | none | `later_closing`: more of a round's series at its price |
| **Conversions at a round** | the closing | inside `priced_round` | as issued, inside `recorded_round` |
| **A starting table** | an import | `start` (R31, C17) | each position becomes a lot, so later events can name it |

The event names are working names. Each is settled in its step and pinned in `stable-names.test.ts`, as 0.7.0's names were.

### Dates and order

- **Every event has a date.** One without is recorded with a warning, `undated_event`, and stays where it sits in the list.
- **The list is in date order.** Dates out of order are refused. Events on one date keep the order they were entered in. The page inserts each new event by its date.
- **As of a date** means everything up to the last event dated on or before it. A grant past its expiry date leaves the table on that date, as an import reads it (O6), with a warning until the expiry is recorded. So the table as of a date can differ from the table after its last event, and the engine works it out: `ledgerAsOf(ledger, date)`, a working name.

### Lots: what later events name

The engine's cap table holds one position per holder and class, with options merged by strike. That's all a payout needs, and it stays so. A ledger also needs to know which issuance a repurchase or transfer comes from, and which grant is exercised. So:
- **Every stock issuance and every grant is a lot** with its own id. The page makes the id, and the founder may give it the certificate or grant number on their papers.
- **Later events name a lot.** A partial transfer or repurchase leaves the rest in the lot. The export writes OCF's balance securities from it (O5).
- **A lot from a worked-out event** (a priced round, a percentage issue) is named by its event and holder.
- **A starting table's positions are a lot each,** one per holder and class.

### The plan's pool

Today the pool is one number, and a grant beyond it is refused (`rounds.ts`, `grant_options`). A ledger keeps the plan's reserve instead, as an OCF import does (O6):

> unissued pool = shares reserved − grants outstanding − shares delivered by exercise or issued under the plan − cancelled shares that don't go back

- **A grant beyond the pool is recorded,** with a warning, `over_pool`, naming the shortfall. The table shows the pool at 0 and the options outstanding, which is what the papers say happened. A later increase covers the shortfall first.
- **Whether cancelled or repurchased shares go back** is asked when the plan is entered, from the plan document, never preset (O1's no-guess rule). One answer covers cancellations, expiries, forfeitures and repurchases of stock issued under the plan.
- **Quillfern checks it:** 3,000,000 reserved − 900,000 outstanding − 150,000 exercised = 1,950,000, edge case 25's pool.
- **One plan** in this part. Several plans are later.

### The other new events

- **`exercise`:** a grant's or a warrant's shares become stock of its underlying class, for its holder, in a new lot. The strike paid is information. Early exercise is an exercise. More than is outstanding is refused.
- **`cancel`:** reduces a grant or warrant. A grant's shares go back to the pool if the plan says so. More than is outstanding is refused.
- **`reprice`:** a grant's outstanding options move to the option class at the new strike, from its date.
- **`repurchase`:** reduces a stock lot. The shares are retired, or go back to the pool when the lot came from the plan and the plan returns them.
- **`transfer`:** moves all or part of a lot, a SAFE, a note or a warrant to another holder. Its class, terms and place in the issue order (R25, O14) don't change. A transfer of options is refused in this part: plans usually restrict it, and it's rare.
- **`split`:** multiplies every lot of common. With options, warrants, convertibles or preferred outstanding on the class it's refused, as an OCF import refuses it (O5), since how each adjusts would need its own rules.
- **`end_convertible`:** a SAFE or note repaid or cancelled, without converting.
- **`amend_safe`:** a SAFE's terms change from its date, as when an MFN holder takes a later SAFE's cap. The MFN clause itself isn't modeled (12h): the ledger records what the holder took.

### A round as recorded, and its check

**What's entered,** from the closing papers:
- the new series and its terms (preference multiple, participation, cap, seniority, anti-dilution, dividends), as `priced_round` takes them
- **the price per share, as the purchase agreement states it**
- each purchase: holder, amount paid, **shares issued**
- each SAFE and note converted: **the shares it got, and the series it went into**, which may be the round's own (Quillfern's SAFE went into the Seed) or one of its own ("Seed Preferred (from SAFEs)", R5)
- the plan's new total, if it changed
- each earlier series' conversion price after the round, if it changed
- optionally, the term sheet's pre-money valuation and pool target, which the check uses

**What the engine does:** builds the table from what was entered, then works the same round out **at the stated price**, by the rules that already work out a round (R3 to R28), and compares:
- each purchase's shares: amount ÷ price, rounded down (R3)
- each conversion: the lower of the cap price and the discount price (R4, R23, R24), the shares that gives, and the preference its series carries
- the pool against its target, when one is given (R16)
- each adjusted conversion price, under the series' own anti-dilution (R7 to R10, R25)
- the pre-money the price implies, against the term sheet's, when given

**Each difference is a warning, `recorded_differs`,** with its size: "Investor S's SAFE got 260,000 shares. At $0.96, the lower of its cap price and its discount price, its $250,000 gives 260,416." A count that the stated price's own rounding explains, one that comes out right at some price within half of the price's last written place, says so, `within_rounding`: a purchase agreement that states $1.0821 can issue a share or two more than $1.0821 exactly gives.

**Why a stated price helps:** with the price given, there's no circularity to solve. The new shares, the SAFEs' shares and the pool follow from it. The same function prices a round given its price on the Rounds tab (section 3), so it comes first, in 11b (R32). The round worked out from its pre-money stays as it is.

**Not in a recorded round in this part:** pay-to-play's conversions (R17 to R22). The worked-out round keeps it, for a round being modeled.

### What the engine would need

All of it adds to the API. Nothing in 1.0's changes.

1. **`buildLedger`** (working name): reads a ledger, the company, holders, plan and events, and gives each event's cap table and details as `buildCapTables` does, with its movements and warnings. `buildCapTables` stays as it is for case files and existing code: there a grant beyond the pool is still refused.
2. **The new events** above, sharing `buildCapTables`' handlers for the old ones.
3. **Lots and the plan's reserve** inside the company the events build. The cap table it gives out is unchanged.
4. **A priced round at a stated price** (R32, first, in 11b), and the check built on it (11i).
5. **The price where a SAFE's or note's cap takes over** (R33, 11c), for a round's summary (11c2).
6. **`ledgerAsOf`:** the table as of a date, expired grants out (L18), and the warnings that depend on the date. From 11j, it and each table `buildLedger` gives also give the order the table's series, SAFEs and notes were issued in, as `readOcf` gives it (O14), so Modeling can start from the record (section 3; changed before 11j).
7. **Warnings** as a result type of their own, a code, the event, the subject and plain words, with stable codes, as import notes have (O10).
8. **`writeOcf`:** the ledger as of a date, as OCF files (section 4).

**What it doesn't change:** the cap table's shape, `prepare`, `solve`, `payout`, `findBreakpoints`, `paySchedule`, either import, and every locked case's answer.

### Quillfern, the first case

Quillfern Labs (`cases/ocf-12-ledger`) is a fictional company written by hand as 34 OCF transactions over five years. Its import is edge case 25's locked table. Recorded as a ledger, `cases/ledger-01-quillfern`, it's about 20 events:

| Date | Event |
|---|---|
| Jan 15, 2021 | founder stock, A 3,000,000 and B 2,000,000 |
| Mar 1, 2021 | C 400,000 common |
| Sep 1, 2021 | common splits 2 for 1 |
| Oct 1, 2021 | the plan reserves 1,000,000, cancelled grants go back; options at $0.10 to C, D and E |
| Feb 1, 2022 | Angel S's SAFE: $250,000, a 20% discount, no cap |
| Aug 1, 2022 | the plan to 2,000,000; the Seed as recorded: T 2,500,000 at $1.20, the SAFE into 260,416 Seed |
| Nov 15, 2022 | D 300,000 at $0.40 |
| Mar 1, 2023 | 100,000 of E's grant cancelled |
| Apr 15, 2023 | E exercises 50,000 |
| Jun 1, 2023 | D's $0.40 grant repriced to $0.25 |
| Sep 1, 2023 | A transfers 500,000 to Trust V |
| Dec 1, 2023 | 200,000 of C's common repurchased |
| Feb 1, 2024 | C exercises 100,000 |
| May 1, 2024 | the plan to 3,000,000; the Series A as recorded at $1.00: U 3,000,000, T 500,000; the Seed's conversion price to $1.00 |
| Aug 1, 2024 | options at $0.25 to C and F |
| Jan 31, 2025 | all of F's grant cancelled |
| Mar 1, 2025 | T transfers 300,000 Seed to U |

**D's 400,000 entered and retracted in March 2021** isn't in the ledger: a ledger corrects a mistake by deleting the event. The case gives what OCF didn't: the formation date and authorized shares.

**Its warnings,** which the case expects:
- **Angel S's 260,416 Seed** were issued at $0.96 and carry the Seed's $1.20 preference, O5's report line as a warning
- **The Seed's conversion price fell to $1.00** with no anti-dilution recorded, as edge case 25's table has it (O11), in R31's words: "If its charter gives it some, record it."

## 2. Guided setup

### The order

A new way to start, beside "Open a cap table export": **"Start from your company's papers."** It walks through the papers in the order a company usually signs them. Each step names the papers it reads from, can be skipped and come back to, and writes ledger events, each placed by its date. Afterwards everything is edited on the Ledger tab.

| Step | The papers | What the page asks |
|---|---|---|
| 1. The company | certificate of incorporation | legal name, state, date of incorporation, authorized common shares, par value |
| 2. Founders' stock | stock purchase agreements | each founder: name, person or organization, shares, date, price paid, certificate number if any |
| 3. The equity plan | the plan, its approvals | name, date adopted, shares reserved, whether cancelled and repurchased shares go back. Or "no plan yet" |
| 4. Grants, and what became of them | board consents, grant notices, exercise notices | each grant: holder, date, shares, strike, expiry, ISO or NSO. Then any exercise, cancellation, expiry or repricing |
| 5. SAFEs and notes | each SAFE or note | holder, date, amount. A SAFE: post- or pre-money, cap, discount, MFN. A note: rate, maturity, cap, discount, what its cap divides by, repayment multiple |
| 6. Priced rounds | purchase agreement, restated charter, closing cap table | the series and its terms, the price per share, each investor's amount and shares, each SAFE's and note's shares and series, the plan's new total, earlier series' new conversion prices, the authorized preferred. Then any later closing |
| 7. Everything since | stock powers, repurchase notices, warrants | transfers, repurchases, warrants, a split |
| 8. Review | | the cap table as of today, and what's worth checking |

The page shows the worked-out count beside each count a recorded round asks for ("spillpoint works out 2,500,000"), but never fills it in: the count comes from the founder's papers.

### The checks

Each is a warning on the event it's about, in a "Worth checking" list on the Ledger tab, and in the review step. None stops anything.

| Code | When | What it says, roughly |
|---|---|---|
| `undated_event` | an event has no date | It has no date, so the cap table as of a date can't place it. |
| `over_pool` | grants beyond the plan's shares left | These grants are 5,000 more than the plan had left. A plan increase approved before them would usually cover it. |
| `over_authorized` | a class's shares, and what's reserved for it, beyond what the charter authorizes | Common outstanding, plus options, warrants, the pool and preferred as converted, comes to more than the 10,000,000 authorized. |
| `no_authorized` | no authorized shares given | The export to OCF needs it, and it's in the certificate of incorporation. |
| `safe_without_cap_or_discount` | a SAFE with neither | It converts at the round's own price. If it's an MFN SAFE, mark it. |
| `mfn_later_terms` | an MFN SAFE, and a later SAFE on better terms | A later SAFE has a lower cap. Under its MFN clause, the holder may have taken those terms; if so, record the amendment. |
| `not_converted_in_round` | a SAFE or note outstanding through a priced round | A priced round usually converts SAFEs. If it converted, record its shares. |
| `worked_out_round` | a round worked out from its terms, not recorded | Its shares are spillpoint's working, not your closing papers'. |
| `recorded_differs` | a recorded count or price differs from the terms at the stated price | above, with its size, and `within_rounding` where the price's rounding explains it |
| `conversion_preference_above_price` | a SAFE's or note's shares carry a preference above what it paid per share | O5's line: if they should be a series with a lower preference, record that. |
| `conversion_price_without_anti_dilution` | a series' conversion price changed, with no anti-dilution recorded | R31's words. |
| `grant_past_expiry` | a grant outstanding past its expiry date | It left the cap table on its expiry date. Record the expiry, or correct the date. |
| `note_past_maturity` | a note outstanding past its maturity, as of the date shown | Its maturity has passed with no conversion or repayment recorded. |

**How a warning reads:** what was entered, then what usually holds, then what to record if it happened. Never "must", "invalid", "illegal" or "you should", and nothing about what the founder ought to do legally. A test holds every warning's words to that. The Ledger tab says once, at the top of the list: these check what you've entered, not legal advice, and your counsel's records decide.

**The papers each event comes from** (answer 3): each event lists the papers it's usually recorded from, such as "Board consent" or "Stock purchase agreement". Each paper has a box for "I have it" and a note. The ones the founder doesn't have show in "Worth checking", under the same line that this isn't legal advice. The lists are our own words, general, and say "usually". They're the page's alone (section 4), and the file never holds a paper.

**What's refused,** because no cap table exists: dates out of order, an event before the company's date, exercising, cancelling, transferring or repurchasing more than there is, naming a lot or holder that doesn't exist, a split with options or preferred on the class, a transfer of options, and pay-to-play in a recorded round. Each in the engine's words on its event, as rounds are now.

### Starting from an import

An OCF or OCX import opens as it does now, a starting table (R31), as of its date. "Record what happens from here" adds dated events after it. Rebuilding an import's history before that date stays on the Later list, where your 06e review put it.

## 3. The views

**Two parts of one page** (changed before 11j; until then, today's three tabs, Payouts, Cap table and Rounds):
- **"Cap table," the record:**
  - **Ledger:** the events, from the papers.
  - **Table:** the cap table as of a date.
  - **Holders:** each holder's history.
  - Later, **"Export to OCF"**.

  Only what happened. A round is added here as recorded, from its closing papers (`recorded_round`).
- **"Modeling":**
  - **Rounds:** trial rounds, each with its summary of what its SAFEs and notes convert into.
  - **Payouts,** with the sale's terms.

  It starts from the record as of a date, today by default, and nothing in it changes the record.

The exact layout is the page steps'.

### The cap table as of any date

- **A date,** defaulting to today. Events after it are greyed on the Ledger tab.
- **One row per holder,** a column per class, then options, warrants and the pool, with each holder's share of shares outstanding and of fully diluted, as R2 counts it: stock, options, warrants and the pool, SAFEs and notes left out and listed below with their amounts and caps.
- **By class:** authorized, outstanding, reserved, available.
- **Modeling has its own date,** the date of the record it starts from, today by default (changed before 11j). So "what would a sale pay on the cap table as of March 2024" is one change there. Moving this table's date doesn't move Modeling's, but "Model from this date" here sets Modeling's to it (Jordan, answer 2 to 11j0).
- **Download as CSV,** a local file.

### Each holder's history

- **Every event that moved them,** in date order: what happened, the change, and the balance after, class by class.
- **Their grants:** granted, exercised, cancelled, outstanding, by grant.
- **Their SAFEs and notes,** and what each converted into: the shares, the price, and whether the cap or the discount set it.
- **Their payout** at the exit value chosen in Modeling. It says it's Modeling's, at Modeling's date, and names any trial rounds it counts, so the record's view never shows a trial round's numbers as the record's (Jordan, 11j0 review). The history is the record's alone.
- **Download as CSV.**

### A SAFE's conversion at a chosen price

**It comes first** (your answers). It's what founders asked for most, and it doesn't need the ledger.
- **Where it works:** from 11c, on every table the page builds today: a company built from rounds, a cap table entered directly, and an import.
- **Where it is, since 11c2:** on the Rounds tab, the one way to model a round. On a cap table entered directly or imported, "Add a round" starts the company's rounds from it, as R31 does, so an import keeps its date and issue order (O14). The Rounds tab says that adding a round shows what its SAFEs and notes convert into, and that removing the round takes it back. Where SAFEs or notes are outstanding, the Payouts tab has one line pointing there.
- **Once the ledger comes** (changed before 11j): a round is modeled in Modeling, as a trial round on the record as of a date, and is never written into the record. When it closes, the founder records it on the Ledger from its papers, as a `recorded_round`, whose check compares it with its terms (L14). 11c2's "recorded where it's modeled" now reads "modeled in Modeling, recorded on the Ledger."

In each priced round's summary, every SAFE and note it converts, since post-money SAFEs count each other (R4):
- **The founder gives the round:** its price per share, or its pre-money valuation; the amount raised; the pool target after it, if any; and the new series' terms, as "Add a round" fills them.
- **For each SAFE and note,** the engine works out (R32): its cap price, its discount price, which one applies, its shares, its percentage after the round, the series it goes into, and that series' preference. A note's interest to the round's date too. Its line (its shares, at which price, into which series) shows; the rest is in a section closed until opened.
- **The price where the cap takes over** (R33): the exact price per share above which the cap, not the discount, sets its price.
  - **Where it's given:** a SAFE or note whose cap price is the same at any round price. That's every note, every post-money SAFE with nothing beside it converting at a discount or without a cap, and a pre-money SAFE in a round that doesn't top up the pool.
  - **Where it's left out:** where the cap price moves with the round's price, as a pre-money SAFE's does in a round that tops up the pool. There the summary says which one sets the price at the round's. The general case is on the Later list.
- **The payouts** follow the round, as they follow any trial round in Modeling.

It says what the SAFE's text gives at that price by spillpoint's reading (R4, R23, R24), naming the rule, and nothing more.

### Modeling, on the record (changed before 11j)

**How it builds:**
- **Where it starts:** the record as of Modeling's date, `ledgerAsOf(ledger, date)`. That's its cap table, grants past their expiry out (L18), and the order its series, SAFEs and notes were issued in. An earlier file starts after an event instead (section 4): the one its payouts used, or a table's `start`. Its table is that event's in `buildLedger`, with its issue order.
- **Its trial rounds:** priced rounds, by their price per share or their pre-money, as "Add a round" takes them today (R32), and any other event "Add an event" offers: a bridge SAFE before the round is a trial too (Jordan, 11j1a review). Each is dated on or after the date Modeling starts from.
- **Built together:** `buildCapTables` on a `start` event holding that table and its issue order (R31, C17), then the trial rounds. That's the path an import takes to "Add a round" today, and 11h's split test holds a ledger's tables to `buildCapTables`' from any table. The payouts run on the last table, or on the record's own when there's no trial.
- **Never saved into the record:** the trial rounds are saved in the file's `modeling`, apart from the ledger's events (section 4). Adding, changing or removing one changes nothing in `events`, and a test holds every event byte for byte.
- **The record's warnings stay the record's.** A trial round gets none of the ledger's: it isn't recorded, so `worked_out_round` would say nothing new. Its own summary says what it is.
- **An undated event after the last dated one** isn't in the table as of any date (L2). Starting as of today leaves it out, and the Ledger's `undated_event` says why.
- **It says where it starts** (Jordan, 11j0 review): "as of Dec 1, 2026" or "after the Series A". When the record has events after that, it says how many, with "Start after the record's last event". Otherwise a founder who records a grant in an old file wouldn't see it in the payouts.

**What the engine needs:** one addition, the issue order.
- **What it is:** `ledgerAsOf` gives it, and so does each `buildLedger` table, as `readOcf` gives it: the table's preferred series, SAFEs and notes, earliest issued first (O14).
- **The page has the rest:** the table as engine input (`capTableJson`), the `start` event, and the round at a stated price.
- **Nothing that 1.0 or 11h–11i built changes.**

**From a trial to the record:** when the round closes, the founder records it on the Ledger. On a trial round, "Record it from its papers" (Jordan, answer 1 to 11j0; 11j2):
- **What it fills in:** the series, its terms and the investors' names.
- **What it leaves blank:** every number. That's the price and each amount as well as each count, each with the trial's number beside it, never filled in (section 2). The check works from the recorded price and amounts, so a trial's number kept by mistake would make a wrong record check out clean.
- **The trial leaves Modeling** once it's recorded (Jordan, 11j2 and 11j2c2, in place of "the trial stays in Modeling until the founder removes it"): Modeling starts after the record's last event, so it would be counted twice. Rounds says it's now on the Ledger (ASSUMPTIONS P10).

### The two parts, and where a file opens (changed before 11j)

**The Ledger in 11j1** (Jordan, 11j0 review):
- **No worked-out round is added there.** "Add a round" is Modeling's, and recording a round comes in 11j2. A worked-out round an earlier file brought in can still be edited or removed.
- **The table beside it is the table after the record's last event,** not as of today: as of today, a cap table entered directly, being undated, gives an empty table (L2). The table as of a date is the Table's, in 11l.

**Labels:**
- **"Cap table" and "Modeling":** the page's two parts, switched at the top.
- **Within Cap table:** "Ledger", "Table" and "Holders" (11l), with "Export to OCF" as a button there (11n).
- **Within Modeling:** "Rounds" and "Payouts".
- **Today's tabs move:** today's "Cap table" tab, the editor of a table entered directly, becomes the record's starting table on the Ledger. Its "Exit terms" card goes to Payouts.

**Where each kind of file opens:**

| What's opened | What it becomes | Opens on |
|---|---|---|
| A version 8 file | as saved | where it was saved (`view.part`, `view.tab`). One with no part in its view, as 11j1a saved them, opens on Modeling, Payouts, as it did (Jordan, 11j1b) |
| An earlier file with rounds | its holders and events are the record, each worked-out round flagged, those after the event its payouts used too (Jordan, answer 3 to 11j0). Its sale's terms are Modeling's, starting after the event its payouts used | Modeling, Payouts, as it opened before, with the same payouts |
| A cap table entered directly: an earlier file without rounds, or "Enter a cap table" | the record's starting table, undated until the founder dates it. Modeling starts after it | Modeling, Payouts, as before |
| An import, OCF or OCX | the record's starting table, dated as of the export, with its issue order (O14). Modeling starts after it | Modeling, Payouts, after the import's review, as now |
| A new record from the company's papers (11k) | the record, event by event | Cap table, Ledger |

Each earlier kind opens where it does today, with the payouts it gives today. Only a version 8 file saved on the Ledger, or a record started from the papers, opens there.

## 4. The file

### Version 8

C13's file grows, and keeps the record and the modeling apart (changed before 11j). Every company saves:

```json
{
  "format": "spillpoint", "version": 8, "name": "...",
  "company": {"legal_name": "...", "state": "Delaware", "incorporated": "2021-01-04",
              "authorized": [{"class": "common", "shares": "20000000"}], "par_value": "0.00001"},
  "holders": [{"id": "...", "name": "...", "kind": "person"}],
  "plan": {"id": "plan", "name": "2021 Stock Plan", "returns_to_pool": true},
  "events": [...],
  "documents": {"<event id>": [{"paper": "Board consent", "have": true, "note": "..."}]},
  "modeling": {"from": {"as_of": null}, "holders": [...], "rounds": [...],
               "range": [...], "exit_date": "...", "carve_out": {...}, "payment_schedules": [...]},
  "view": {"part": "modeling", "tab": "payouts", "as_of": "2026-12-01", "exit_value": "...", "you": "..."}
}
```

- **The record** is `company`, `holders`, `plan` and `events`: a ledger, engine input as it stands. `company`, `plan` and holders' `kind` are optional, so every earlier file's holders and events are already one without them. The checks and the export read them.
- **`documents`** is the page's alone, keyed by event (answer 3). It says whether the founder has each paper and holds a note. It never holds the papers themselves.
- **`modeling`** is the page's, apart from the record:
  - **`from`,** where it starts: `{"as_of": date}`, null for today, or `{"after_event": id}` for an earlier file (below).
  - **`rounds`,** its trial rounds, priced rounds as `buildCapTables` reads them.
  - **`holders`,** the holders only the trial rounds name, a new investor say (11j1a). A trial round's holders are never added to the record's.
  - **The sale's terms,** which version 7 kept at the top: `range`, `exit_date`, `carve_out` and `payment_schedules`.

  The record and `modeling` together build the cap table the payouts use (section 3). Nothing in `modeling` is ever written into `events`.
- **`cap_table`, `as_of`, `issue_order` and `cap_table_after_event`** go. A table entered directly or imported is the record's `start` event, with its date and issue order (C17). Where Modeling starts is `modeling.from`.
- **`view`** gains the part and tab the file was saved on.
- **The record stays valid engine input,** as C13 says, read without the page's own fields.

### Opening every earlier version

- **Versions 1 to 7** migrate forward as they do now (`file.ts`'s `MIGRATIONS`), then 7 to 8 (changed before 11j):
  - **A file with rounds:** its holders and events become the record, a ledger with no company or plan. Its undated events are listed as `undated_event`, Millrace's two grant events among them, and its worked-out rounds as `worked_out_round`. Its sale's terms go to `modeling`, which starts after the event its payouts used, `cap_table_after_event`, the last event or an earlier one. It has no trial rounds, so its payouts are unchanged.
  - **A cap table entered directly or imported:** the record's `start` event, with the `as_of` and `issue_order` version 7 kept beside it. `modeling` starts after it, with the file's sale terms.
- **A version 8 file on an older page** is refused as newer, as now.
- **Tests:**
  - each version opened from a file, a fixture saved by the page before 11j (as `saved-0.6.0.test.tsx` does for 0.6.0), and Millrace's sample, every payout the same as before
  - the record's events as the file had them, byte for byte

### Export to OCF

**"Export to OCF"** writes the ledger as of the date shown as an OCF package, a .zip of .ocf.json files, downloaded as a local file.
- **What's written:** the manifest (issuer, formation date and state, the as-of date), stakeholders, stock classes with their authorized shares, the plan, every lot as an issuance, and the transactions: exercises, cancellations, repricings, repurchases, transfers with their balance securities, splits, pool adjustments, conversions, and SAFEs and notes with their conversion terms.
- **What OCF has no field for** (O11): anti-dilution, cumulative dividends, series that must convert together. The export lists each, as the import does.
- **The round trip is the test:** `readOcf(writeOcf(ledger, date))` must give the ledger's table as of that date, issue order included, but for O11's terms. Quillfern's must give edge case 25's locked table, the one its hand-written package imports to.
- **Written from OCF's spec, by hand** (O12, hard rule 10). No generated package is committed as a fixture. You validate exports against the Coalition's published schemas locally, in `local/`, as their examples are run now.

## 5. What stays out of this part

| Out | Where it would attach later |
|---|---|
| **Hosting and accounts** | The version 8 file is the unit a host would keep, and event ids would let two copies merge event by event. It needs hard rule 5 changed, which is yours. Nothing in this part assumes a server. |
| **E-signing** | An event's papers: a paper to sign before the event is recorded. |
| **Sending documents** | The same place. The file never holds a paper, only whether the founder has it. |
| **409A valuations** | A valuation event, its date and the common stock's fair market value, and a warning on a grant whose strike is below the last one. |
| **Tax forms** | The lots: an 83(b) election's date on a stock issuance or early exercise, ISO limits and Form 3921 on ISO exercises, QSBS on issuances. Shown in each holder's history. |
| **Vesting** (answer 2) | Each lot and grant: a schedule, a cliff and any acceleration, the vested count as of a date, and OCF's vesting terms in the export. Payouts keep E1's full vesting. |
| **Also later** | several plans; RSUs; transfers of options; pay-to-play in a recorded round; preferred converting to common outside a sale or a round; splits with options, warrants or preferred outstanding; OCX export; rebuilding an import's history as events; more than one company at once, as an operator would want |

## 6. The steps

Each is one branch and one PR, a review note, then a stop. **The SAFE view comes first** (your answers), then the ledger: its cases, its engine, its page, its export. **Each page step goes live on spillpoint.io when it merges** (`pages.yml` deploys main, and the page builds from the engine's sources), so each one has to stand on its own.

**Before 11b, 1.0's release step** (answer 1), a step of its own, 10m say. 11b is now the first step that adds to the engine's API, so answer 1's reason reaches it too: 1.0 is 0.7.0's API, and should be cut before a name that never had a naming review. You publish 1.0 from its tag when the second gate is met. If you'd rather 11b go first and 1.0 carry its one addition, only this paragraph changes.

**Which steps lift the cases lock:** 11d, 11e, 11f and 11g, the ledger's cases. 11b and 11c add no case: they test against cases already locked. No step changes anything already in `cases/`: only new folders.

**The cases** are worked as OCF's and OCX's were. An event that adds or takes away shares has no new math, so 11d and 11e are worked by hand, with a `DERIVATION.md` each. 11f and 11g check recorded rounds at prices no case solves to, so the reference works them. You have each re-derived independently before the cases label goes on.

### The SAFE view

- **11a, this plan.**
- **11b, a priced round at a stated price** (R32): the engine works a round out with its price given in place of its pre-money, by R3 to R28, with no circularity to solve, and reports the pre-money the price implies. `docs/ASSUMPTIONS.md` gets R32, and `docs/SPEC.md` a line under Rounds. How it's called is settled in the step: a `price` on a priced round in place of `pre_money`, or a function of its own. Tests:
  - **Every locked round case's priced rounds,** rebuilt at the price each solves to, give the same tables exactly, every detail included: the 40 with one, every variant of cases 14 to 24, then 26, 27 and Millrace.
    - **Each price is the case's exact value,** `a/b` where it repeats (C1).
    - **Rounding down follows E14,** so a count that's whole in exact arithmetic isn't a share short at 40 digits.
  - **At other prices,** half, nine tenths, eleven tenths and twice each case's, the stated-price round agrees with today's round given the pre-money the stated-price round implies: the same counts, and prices within E14's one part in 10^30. The SAFE view runs at prices no case solves to, and this ties them to the solve the locked cases check.
  - **The reference doesn't need to learn it here.** The locked tables are already its own, so matching them is an independent check. It learns the stated-price round in 11f, where the recorded round's check needs values at prices no case solves to.
  - **`api.test.ts`** pins the new way in.
- **11c, the SAFEs tab,** on the tables the page builds today: a company built from rounds, a cap table entered directly, an import. It has the trial round, by its price or its pre-money, each SAFE's and note's conversion, the price where the cap takes over (R33), and "See the payouts after this round". Tests:
  - **edge-15's round at its own price** gives its locked table.
  - **Larkspur's import,** its blanks filled as case 27's, with a trial at case 27's Series B price, gives case 27's locked table: the import's path.
  - **The price where the cap takes over** on edge-15's SAFE equals its post-money cap (`inputs.json`) ÷ its Company Capitalization (`expected.json`) ÷ (1 − its discount), worked from the case, not the engine.
  - **The payouts after a trial** match `buildCapTables` and `solve` on the same events.
  - **The privacy test** covers the trial: its numbers go nowhere, and in no URL.
- **11c2, one way to model a round:** the SAFEs tab's parts move into the Rounds tab, and the tab, its trial and its banner go. "Add a round" takes a round by its price per share or its pre-money. Each round's summary explains every SAFE and note it converts, as the SAFEs tab did. On a cap table entered directly or imported, the Rounds tab says that adding a round shows what its SAFEs and notes convert into and that removing it takes it back, and the Payouts tab has a line pointing there. Tests, carried over to the Rounds path:
  - **Larkspur's import with case 27's Series B added as a round,** by its price per share, gives case 27's locked table, and pays as case 27 does at every breakpoint, saved and opened again.
  - **edge-15's crossover,** from the case's own numbers, and its round's summary saying it.
  - **The 67-round check** of the price that applies.

### The ledger, in the order planned

- **11d, the ledger's rules and Quillfern** (lifts the lock):
  - **`docs/SPEC.md`:** a section, "The ledger".
  - **`docs/ASSUMPTIONS.md`:** a section, "The ledger", L1 onward (below), and C21, the ledger case folder. 0.8.0's plan holds C20 for Carta's.
  - **`cases/ledger-01-quillfern`:** the table after each event, each event's movements, and the two warnings, worked by hand.
  - **The case runners** (`packages/engine/test/cases.test.ts`, `reference/generate.py`) leave `ledger-` folders out until 11h, one line each, as the runner already sets `ocf-` and `ocx-` folders apart.
- **11e, refusals and warnings** (lifts the lock): `cases/ledger-02-refused` and `cases/ledger-03-warnings`, worked by hand. Each is one small change to Quillfern's ledger for each refusal and each warning, as `ocf-03` is for the import.
- **11f, a recorded round's check** (lifts the lock): the reference learns the stated-price round and the recorded round's check, `within_rounding` included, with its unit tests.
  - **`cases/ledger-04-millrace-recorded`:** Millrace's events recorded as issued, from its locked tables.
  - **Its prices are to six places,** as a purchase agreement would state them (R8's $1.082112 for the Series B).
  - **Its two undated grant events** are dated by the case.
  - **Its tables must equal Millrace's,** and the reference says which counts come out `within_rounding`.
- **11g, the checks** (lifts the lock): `cases/ledger-05-checks`, worked by the reference. Each is a recorded round from a locked round case with one thing wrong:
  - a SAFE converted at the round's price instead of its discount price (edge-15)
  - a pool short of its target (14a)
  - an investor one share off, and one a thousand off
  - a down round's conversion price stated wrong under broad-based (16a)
  - a later closing

  11f and 11g may be one step if 11f is small.
- **11h, the engine's ledger:** `buildLedger`, lots, the plan's reserve, the events, the warnings, `ledgerAsOf`. Tests:
  - every `ledger-01` to `ledger-03` result, exactly
  - Quillfern's last table equals edge case 25's and `ocf-12`'s import
  - every round case read as a ledger gives `buildCapTables`' tables exactly, as `start.test.ts` splits them
  - every warning's words avoid "must", "invalid", "illegal" and "you should"
  - `api.test.ts` and `stable-names.test.ts` pin the new names, and the engine README gets a section
- **11i, the recorded round and its check:** `recorded_round` and `later_closing`, and the check, on 11b's round at a stated price. Tests: every `ledger-04` and `ledger-05` result, exactly.
  - **the round on its whole size,** its later closings' purchases in, its own comparisons on its last closing (L12, L14; Jordan, 11g review)
  - **a recorded pool within rounding counted either way,** and **the 90 days** for an earlier series' conversion price, with `later_closing_past_90_days` (L12, L14, L15; Jordan, 11g review)
  - **`conversion_preference_above_price`'s words** when a conversion's shares are wrong too: they say the shares "were issued at" the price by its terms, which a record at another count wasn't (Jordan, 11g review). Settled in 11i0, a cases step of its own, since a locked case had those words: they name the price by its terms without saying the shares were issued at it (L15); 11i builds them.
- **11j1, the two parts and the file** (changed before 11j):
  - **The page in two parts,** Cap table and Modeling, labeled as section 3 says.
    - **The Ledger** lists the record's events with today's editors, without adding a worked-out round (answer 4), and the table after its last event beside them (answer 5).
    - **Modeling** has today's Rounds, as trial rounds on the record, and Payouts. It says where it starts and how many of the record's events come after that, with a way to start after the last (answer 6).
  - **Version 8,** its `modeling` apart from the record, and every earlier version and import opening as sections 3 and 4 say.
  - **The engine's one addition:** the issue order on `ledgerAsOf` and on each `buildLedger` table (section 1, item 6). Additions only.
  - **Tests:**
    - every earlier version, the fixture saved before 11j, and Millrace's sample, paying out as before
    - a trial round added, changed and removed, leaving the record's events byte for byte
    - Modeling's tables equal to `buildCapTables` on the record's `start`
    - answers 4, 5 and 6
    - the issue order against O14's rules, on a ledger with a SAFE transfer and a SAFE dated the same day as a series
    - the privacy test
    - any test that uses today fixes the date
- **11j1 splits in two** (Jordan, 11j1), each going live on its own:
  - **11j1a, the record and Modeling apart, under today's tabs:**
    - the page holds the record and Modeling's trial rounds separately, and a trial round never changes the record
    - version 8, and every earlier file opening with the payouts it gives today
    - the Rounds tab shows the record's events, where no round is added (answer 4), apart from the trial rounds, which "Add a round" starts, and says where Modeling starts (answer 6)
    - the engine's issue order
    - **Its tests:** the list above but answer 5, which is the Ledger's.
  - **11j1b, the two parts:** the same pieces regrouped as Cap table (Ledger, its table after the last event beside it, answer 5) and Modeling (Rounds, and Payouts with the sale's terms), labeled and opening as section 3 says, with the tests renamed to match. No engine change. A version 8 file's view gains `part` and `tab`; one saved by 11j1a, with neither, opens on Modeling, Payouts (Jordan, 11j1b).
- **11j2 splits in three** (Jordan, 11j2), each going live on its own:
  - **11j2a, the Ledger reads a ledger:** the record built by the engine's ledger; version 8 reading a ledger's company, plan, holders' kind and every event; each event on the Ledger with what it moved; a refused event on its card; "Worth checking"; the Ledger's top line saying it's Modeling's (from the 11j1b review); Modeling's trial events starting with any event (Jordan, before 11j2).
  - **11j2b, the new events entered:** a form for each ledger event, lots by id, the company, the plan and holders' kind, every event's date asked, and the papers each event comes from. It splits in two (Jordan, 11j2b): **11j2b1,** the ledger events' forms, lots by id and every event's date asked; **11j2b2,** the Company and Equity plan cards, each holder's kind, and the papers each event comes from.
  - **11j2c, a round as recorded, and a trial into the record:** `recorded_round` and `later_closing` with the worked-out counts beside, and "Record it from its papers" on any trial event. It splits in two (Jordan, 11j2c): **11j2c1,** the engine's addition that works a recorded round out from everything but its counts (L25), the two forms with the working beside each count, and the 11j2b2 review's plan card and Payouts words; **11j2c2,** "Record it from its papers" on any trial event, the trial leaving Modeling, and the Ledger's note while Modeling has trial events.
- **11j2, the Ledger's events:**
  - every event dated, and the new events under "Add an event"
  - **a round as recorded** (`recorded_round`, `later_closing`), with the worked-out count beside each count it asks for, never filled in (section 2)
  - "Record it from its papers" on a trial round (section 3; answer 1): the series, its terms and the investors' names filled in, every number blank with the trial's beside it
  - the "Worth checking" list
    - **within-rounding differences are listed with the others,** each with both numbers, not collapsed or hidden (Jordan, 11g)
  - the papers each event comes from (answer 3)
  - the privacy test covers the new fields: nothing leaves the page, nothing goes in a URL
- **11k1b, before 11k2** (Jordan): "Record it from its papers" on a round worked out from its terms that's already in the record, in place, with "Put back the round worked out from its terms" (ASSUMPTIONS P12).
- **11k1c, before 11k2** (Jordan, 11k1b review): an option pool worked out from a percentage recorded from its papers as the plan's adoption, in place, so a round as recorded can give its pool's top-up as the plan's new total (ASSUMPTIONS P13).
- **11k, guided setup:** "Start from your company's papers", its eight steps and their checks. It splits in two (Jordan, 11k): **11k1,** the empty record (a company and no events, saved and opened, nothing to pay out until stock is issued), the certificate of incorporation's mark in a field of its own, the button, and the setup's frame with steps 1 to 3; **11k2,** steps 4 to 8, the review from `ledgerAsOf`, and the acceptance test, which compares its tables with ledger-01's by name (ASSUMPTIONS P14). An acceptance test enters Quillfern's papers step by step and gets `ledger-01`'s tables and warnings.
- **11l, the cap table as of a date and each holder's history,** in the Cap table part, with their CSVs, "Model from this date" on the Table (answer 2), and each holder's payout saying it's Modeling's (answer 7). "Add it to the ledger" was dropped in 11c2. Since 11j, a round is modeled in Modeling and recorded on the Ledger. It splits in two (Jordan, 2026-12-03): **11l1** (`notes/review-11l1.md`), the Table, the cap table as of a date, with "Model from this date", its CSV, and the 11k2 review's items 5 to 7 (P15); **11l2** (`notes/review-11l2.md`), Holders, each holder's history and its CSV, and a holder's payout saying it's Modeling's, with the 11l1 review's items 3 and 4 (P16). Tests:
  - Quillfern on each date its derivation lists
  - Founder A's history through the split and the transfer
  - Employee C's history through the repurchase and both exercises
  - Modeling following its own date
- **11m, `writeOcf`:** the export, and its round trip on Quillfern, Millrace recorded and every `ledger-` case. Millrace's prices come back to OCF's 10 places, as `ocf-11` reads them. No new locked case: the round trip runs against ones already locked.
- **11n, "Export to OCF" on the page,** in the Cap table part: a .zip writer of stored entries, read back by the page's own reader (`zip.ts`) in its test. You validate a few exports against OCF's schemas in `local/`.
- **11o, the release:** 1.1.0 (answer 1), `notes/release-1.1.0.md`, both READMEs, and the packed build checked. You publish and tag. Nothing here needs the SAFE view's engine part on npm sooner. If you want it there, a release step can follow 11c.

11j splits in two, 11j1 and 11j2 (changed before 11j). `CLAUDE.md`'s "Where things stand" gets its line in 11b, and the repo layout's `cases/` line in 11d.

### For the assumptions file

**Two round rules, under "Rounds and cap tables":**

| ID | What | Default |
|---|---|---|
| R32 | A priced round at a stated price (11b) | R3 to R28, with the price given in place of solving it. Shares round down as R3 says, within E14's tolerance at 40 digits. The pre-money it implies is reported. |
| R33 | The price where a SAFE's or note's cap takes over (11c) | Its cap price ÷ (1 − its discount), where the cap price is the same at every round price: a note; a post-money SAFE with nothing beside it converting at a discount or without a cap; a pre-money SAFE in a round that doesn't top up the pool. Elsewhere the cap price moves with the round's price, so none is given, and the tab says which sets the price at the price chosen. That case is on the Later list. |

R32 was this plan's L15. It's a round's rule, and it lands before the ledger, so it sits with the round rules. The L items after it move up one.

**The ledger's, in a new section (11d):**

| ID | What | Default |
|---|---|---|
| L1 | What a ledger is | Today's events and the new ones, each leaving a cap table; warnings beside it; refused only where no cap table exists |
| L2 | Dates and order | Every event dated, else `undated_event`. In date order, else refused. One date keeps entry order. As of a date, up to the last event on or before it |
| L3 | Lots | Every stock issuance and grant has an id; later events name it; a worked-out event's lots are named by event and holder; a starting table's positions are a lot each |
| L4 | The plan's pool | O6's formula. One plan. Whether cancelled and repurchased shares go back, asked, never preset. Beyond the pool, `over_pool`, the pool at 0 |
| L5 to L12 | Each new event | As in section 1 |
| L13 | A round as recorded | What's entered, as in section 1 |
| L14 | Its check | At the stated price, by R32; every difference with its size; `within_rounding` when some price within half the stated price's last place gives the recorded count |
| L15 | Warnings | Codes, the wording rule above, never legal advice |
| L16 | Authorized shares | From the charter, by class; used by `over_authorized` and the export |
| L17 | A note's maturity | Information, and `note_past_maturity`; payouts unchanged (X3) |
| L18 | A grant's expiry | Out of the table on its expiry date, as O6 reads an import, with `grant_past_expiry` |
| L19 | What a ledger leaves out | Vesting (answer 2), valuations, the papers themselves, tax; E1 holds |
| L20 | Holder kinds | Person or organization, which the OCF export needs |

The page's rules join "The page" as P3 onward, and the export's join "OCF import" as O16 onward, each in its step.

## 7. Questions for you

1. **Which release, and 1.0 first.** Everything the engine gains here is new names: `buildLedger`, its events, its warnings, `ledgerAsOf`, `writeOcf`. Nothing in 1.0's API changes, so under Stable from 1.0 it's a minor release, 1.1.0, and "2.0" names this stage of the page, not an npm major. But 1.0 has to be cut before 11d merges, or it ships names that never had 0.7.0's naming review. The page doesn't wait either way: it builds from main.
   - **(a)** 1.0's release step lands on main before 11d, and you publish from its tag whenever the second gate is met. 11b to 11c2, cases and docs only, go ahead meanwhile.
   - **(b)** The engine goes to 2.0.0 to mark the stage, though nothing breaks. Still 1.0 first.
   - **(c)** 1.0 waits and carries the ledger, after a naming pass over the new names.

   I'd take (a).
2. **Vesting, out of this part?** It changes no count here and no payout (E1), and it brings rules of its own: monthly or not, cliffs, rounding, acceleration. A founder records a repurchase's shares from the repurchase notice, so nothing here needs the vested count. In, it's a cases step and an engine-and-page step before the export. I'd leave it out, attached to lots later.
3. **The papers each event comes from?** On each event, the papers it's usually recorded from ("Board consent", "Stock purchase agreement"), each with a box for "I have it" and a note, in the file and never the papers themselves, with the missing ones in "Worth checking". It's what "knowing what they're missing" most often means, and it's the page's alone. The lists would be our own words, general, and say "usually". I'd include it, in 11f.

The step names in these questions are the plan's first lettering, before your answers re-sequenced it.

## Your answers (2026-11-27)

**The plan is right, with one change of order.**

1. **(a).** 1.0's release step lands on main before the ledger's engine step, and you publish 1.0 when the second gate is met. With the new order, 11b is the first step to add to the engine's API, so the release step lands before it (section 6).
2. **Vesting stays out of this part.**
3. **Yes,** to the papers each event comes from, in our own general words with "usually", under the line that this isn't legal advice (section 2).

**The recorded round, as planned.** The counts come from the founder's papers and the engine checks them, because the papers govern.

**The change: the SAFE view first.** It's what founders asked for most, it's the most the page can show soonest, and it doesn't need the ledger. So section 6 now runs:
- **11b,** the engine's round at a stated price, tested by rebuilding every locked round case's priced rounds at the price they solve to and getting the same tables exactly. The reference doesn't need to learn it for that check (11b, above).
- **11c,** the SAFEs tab on the tables the page builds today: rounds, a cap table entered directly, an import. It has the trial round, the price where the cap takes over, and the payouts after it. "Add it to the ledger" waits for the ledger.
- **Then the ledger's steps,** in the planned order, re-lettered 11d to 11o. Its cases, 11d to 11g, are the steps that lift the lock.

## For the release notes

- **Added:**
  - a priced round at a stated price, and the price where a SAFE's or note's cap takes over
  - `buildLedger` and its events, warnings with their codes, and `ledgerAsOf`
  - a recorded round's check
  - `writeOcf`

  Each name joins Stable from 1.0's lists.
- **Unchanged:** `buildCapTables`, which still refuses a grant beyond the pool, and every answer every locked case gives.
- **The page:**
  - first, a round by its price per share, and each round's summary saying what each SAFE and note converts into and why
  - then a cap table a founder keeps, in two parts of one page: the record ("Cap table": the Ledger, the cap table as of a date, each holder's history, and export to OCF, with guided setup to start one) and "Modeling" (trial rounds and payouts, on the record and never in it)
  - saved files are version 8, and every earlier version opens
