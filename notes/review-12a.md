# Review: 12a (a plan for an OCF import that keeps its history)

Branch `12a-plan-ocf-history`, from main at `44c7600` (#176 merged, no PR open). A plan only. There's no code and no case, and nothing changes under `cases/`, `reference/`, `apps/` or `packages/`. The lock stays on.

**CI and permissions:** no change to `.github/workflows/` or `.claude/`.

## What changed

- **`notes/plan-ocf-history.md`,** new: the plan, in your nine parts and a tenth, the questions. Your three corrections from today are written in:
  - **the Financing as OCF 1.2.0's round object:** section 3, and O1's and O10's lines in section 9
  - **stock conversions, vesting transactions, Financings and a consolidation:** section 2
  - **a date's events in `readOcf`'s order:** section 4
- **This note.**
- **Not `CLAUDE.md`.** "Where things stand" and the repo layout's `cases/` line get theirs in 12b, once you've answered, as 11a's did in 11b.

## What to look at first

1. **The shape: one new export, `readOcfLedger`, and nothing else changes** (section 1).
   - It runs `readOcf` first and refuses what that refuses.
   - It reads the transactions into ledger events and builds them with `buildLedger`.
   - It checks that the last table is `readOcf`'s.
   - What the history can't hold is a `HistoryRefusal` naming the first transaction, by date. The page then opens `readOcf`'s starting table, as today, saying why.
2. **Rounds are recorded rounds, found by the class or a Financing** (section 3). A preferred class's first issuance makes a round, as O14 already dates a series. A Financing, where there is one, names the round's issuances, its later closings and any series of its own. The round's date also takes that date's conversions into it, its pool adjustment and earlier series' new conversion prices. Question 2 asks whether to record them as rounds, so L14's check runs on them, or as separate issues and conversions.
3. **What Worth checking shows for a company whose record matches its papers** (section 3, (a)):
   - **Ledger-01's two warnings,** each a real thing to look at: a SAFE's shares carrying a preference above their price, and a conversion price lowered with no anti-dilution, since OCF has no field for it (O11).
   - **Within-rounding differences** where OCF's written prices are less exact than the counts.
   - **Then every event's papers, not marked as had:** 40 for Quillfern. That's why question 5 offers the starting table too.
4. **Order on one date is `readOcf`'s** (section 4): splits first, then file order, each event at its first transaction's place. The plan's adoption comes first on its date. A SAFE converting in a round on its own issue date, after the round's first transaction, is refused, since O14 counts it as issued after the series.
5. **What's refused** (section 5). Each is something the ledger doesn't hold today: several plans, RSUs, options transferred, stock converted, a conversion or a conversion price change outside a round, part of a SAFE moved, and the like. Larkspur's package has three of them, so it opens as a starting table. Section 5 also lists what only a real export can settle: how often a class gives its current conversion price with no adjustment saying when it changed.

## How to check it by behavior

**What it fixes, on spillpoint.io today:**
1. Choose "Open a cap table export" and pick the five `.ocf.json` files in `cases/ocf-12-ledger/package/`, then use it.
2. On Cap table, the Ledger has one event, the cap table it starts from, dated Dec 31, 2025.
3. On the Table, set the date to Dec 31, 2022: there's nothing in it. A table as of a date before any event is empty (L23).

That's your Dec 5 note. With the plan built, the same files open on the Ledger with 22 events, and the Table as of Dec 31, 2022 shows Quillfern after its Seed. I didn't open the page for this step: the steps are from your note and the rules.

**The plan's check, tried on today's engine.** Section 7's first check compares the ledger as of each transaction's date with `readOcf` on the package cut there. I ran it locally, with ledger-01's ledger standing in for the one `readOcfLedger` would give, since that's what history-01 is to equal. The script is in my scratchpad, not the repo. Across case 12's 18 transaction dates, I compared positions, the pool, each series' conversion price and the SAFEs outstanding:
- **Jan 15, Mar 8 and Sep 1, 2021:** `readOcf`'s pool is 1,000,000 and the ledger's is 0. `readOcf` counts the plan's reserve from the package's first day, and the ledger from its adoption on Oct 1. That's the second difference section 7 lists.
- **Mar 1, 2021:** the same, and `readOcf` also holds Employee D's 400,000 common, retracted on Mar 8, which the ledger never holds. That's the first difference.
- **The other 14 dates, Oct 1, 2021 to Mar 1, 2025:** the same, every one.

So the two notes section 7 allows for case 12 are exactly what differs, and nothing else does.

**Quillfern by hand,** against `cases/ledger-01-quillfern/inputs.json` and case 12's `package/Transactions.ocf.json`:
- **34 transactions become 22 events** (section 2's last paragraph):
  - D's issuance and its retraction are left out
  - 15 transactions are an event each
  - the Seed (tx-11 to tx-14) and the Series A (tx-26 to tx-29) are a round each
  - two exercises and two transfers carry their results
  - the plan's adoption on Oct 1, 2021 makes 22
- **Ledger-01 has 18 events on 17 dates.** Section 2 has the history's 22 on the same 17, so the two give the same tables date by date, but for event ids and the per-transaction events (question 4).
- **The rounds' ids are their series' ids,** `seed` and `series_a`, as ledger-01's are, so its two warnings land on the same events.

**The reasoning:** read the short version, then section 3, then section 5's table, then the questions.

I ran no test suite: nothing that runs has changed.

## Assumptions added

None in `docs/ASSUMPTIONS.md`. Section 9 proposes:
- **New rules:** O22 to O28 under the OCF section, renamed "OCF import (M6), export (11m) and history (12)"; C22, the history case folder (C20 is held for Carta's, and C21 is the ledger's); and P20, the page.
- **No L rule changes.**
- **Lines it changes:** O1 (no rounds; an earlier date), O10 (Financing), O13, O16 and P18 (a sixth file, if question 3 is yes).
- **The Later list:** the line it replaces, two it narrows and five it adds.

The defaults you might not expect:
- **A stock cancellation is read as a repurchase with no price.** It's the ledger's one event that takes shares out of a stock lot, and the table is the same.
- **A warrant's expiry before the package's date is a cancellation the day after,** reason "expired", so the ledger matches `readOcf` at every date. A ledger warrant has no expiry.
- **A plan's adoption is dated by its board approval,** then its stockholder approval, then the first transaction naming it.
- **A cancellation's reason is read only in `writeOcf`'s own words** ("Cancelled.", "Expired.", "Forfeited."). Any other words aren't kept, since picking a reason from them would be a guess.
- **Every SAFE's and note's terms are checked as if outstanding.** `readOcf` checks a convertible's terms only on the package's date. The history makes every earlier date a table to model from, so a long-converted SAFE with an exit multiple of 2 sends the import to a starting table.
- **The page's export answers come from the package** (question 9). So an export after the import asks only what the package didn't say.

## Open questions

The plan's ten, in its section 10, as first asked, each with my recommendation. All ten are answered, below:
1. **The export's name and shape:** `readOcfLedger` and a `HistoryRefusal`, the page then calling `readOcf`. I'd take that.
2. **A round:** a recorded round (I'd take this) or separate issues and conversions.
3. **`writeOcf` writes a Financing for each round,** a sixth file? I'd say yes, in 12c2.
4. **One event per OCF transaction** (I'd take this), or a date's transactions of one kind gathered.
5. **The founder's choice:** both on the review, history first (I'd take this); the history only; or the starting table first.
6. **Plan stock repurchased or cancelled under a plan that returns it:** back to the pool, as the ledger has it (I'd take this), or the history not read.
7. **Authorized shares the package changes:** each class's latest as of the package's date (I'd take this), the first, or the history not read.
8. **A consolidation:** refused unless one lot (I'd take this), or split across its sources.
9. **The export's answers from the package:** yes, in 12d, I'd say.
10. **Which release:** 1.2.0, its own step, 12e, published after 1.1.0 (I'd take this); into 1.1.0; or not released until needed.

## The second commit: your answers and the review

**Your answers,** every one as recommended, are in the plan's new "Your answers (2026-12-06)". They're written into sections 1 to 9, so each "question N" there is now "answer N". The plan's top says it's answered, and that 12b1 is next.

**From your review, four changes:**
1. **The issue order, as R25 reads it.** Checks 1 and 2 and `readOcfLedger`'s own check now compare whether each SAFE or note came before each series, as 11m's round trip compares a round case's (sections 1, 5 and 7). Check 3 does the same. History-02-millrace's last table is held to that, so it no longer ends in `last_table_differs`. You'll find it in section 7's check 1, with the reason: `readOcf` lists `seed_safes` then `seed`, as its classes file does, and a recorded round lists `seed` then `seed_safes`, as ledger-04 does.
2. **A purchase's amount** (section 3, "A purchase's amount"):
   - **Its `cost_basis`** when the package gives one above $0.
   - **Otherwise the shares × the price,** with `purchase_amounts_worked_out` in the import's report on the round. It says its purchases aren't checked and its form takes the papers' amounts.
   - **In 12c2,** `writeOcf` writes a recorded round's purchase amounts as `cost_basis`, its later closings' too.
   - **History-02-millrace** reads case 11's package with worked-out amounts, which has no `cost_basis`. One fixture of its own gives the papers' amounts, which check clean.

   I checked your figures against case 11's package:
   - **Shares × price,** as you had them: $2,499,999.79, $8,999,998.24 and $9,999,999.89. The fourth purchase, Harbor Lane's Series A, is $2,999,998.72 for $3,000,000.
   - **At the papers' amounts,** the four come to 5,393,570.45, 4,336,363.85, 1,445,454.62 and 9,241,189.10 shares, each recorded as its whole shares.
3. **No balance on an exercise** (section 2):
   - The warrant exercise row no longer says a balance stays in the lot. What wasn't exercised is a cancellation right after it, since OCF 1.2.0's exercise closes the warrant (O7).
   - The equity compensation exercise row says the rest stays in the grant (O18).
   - 12b2's fixture is "a warrant exercised in part", without a balance.
4. **Three small ones:**
   - **The issuer's state is its code** ("DE"), since 1.2.0 gives only `country_subdivision_of_formation` (section 2).
   - **An option's kind is read from `option_grant_type` too,** beside a compensation type of `OPTION`, as a 1.0 or 1.1 package can give it (section 2). There's a 12b2 fixture for it.
   - **Modeling starts as of the package's date,** so Payouts pays `readOcf`'s starting table exactly (section 6). The file keeps `modeling.from: {"as_of": …}`, which version 8 already reads (C13, P15). 12b2 gets a fixture with a grant expiring between the last transaction and the package's date, and 12d's tests pay it out.

**One thing your state point turned up, for 12c2.** `writeOcf` writes `country_subdivision_name_of_formation` when a state isn't a US state (`packages/engine/src/ocf-write.ts`, the issuer's lines). If 1.2.0's issuer has no such field, an export with a state like that wouldn't pass the schema. No case or test ledger has one, so 11m's schema check never met it. I've added a line under 12c2 to check it with `scripts/ocf-schema-check.py` on a ledger that has one. Nothing is changed here.

**Also added, to match the answers:**
- **12e,** the 1.2.0 release step, spelled out in section 8: `pnpm packed-check` extended for `readOcfLedger` and Quillfern's history.
- **A 12b2 fixture:** a `cost_basis` of $0, read as no amount.
- **O16's line** in section 9: the Financing and `cost_basis`.
- **O13's line:** Modeling starting as of the package's date.

Still a plan only. The lock stays on, and nothing under `cases/`, `reference/`, `apps/` or `packages/` changes.
