# Ledger case 04, Millrace recorded as issued: derivation

**What it is:** Millrace Robotics' events, recorded as a founder records them from the papers (`docs/ASSUMPTIONS.md` L13). Each priced round is a `recorded_round`:
- **the price** the purchase agreement states, Millrace's solved price rounded to six places
- **the counts** Millrace's locked tables issued
- **the term sheet's** pre-money and pool target, so every part of the check (L14) runs

**Who works it out:** `expected.json` comes from the reference (`reference/generate.py`), which learns the round at a stated price (R32) and the recorded round's check in 11f.

**What it shows:** its last table is Millrace's locked table, each price to six places, every count exact. The check reports every count and price that a six-place price moves, each within its rounding.

## The company, its holders and its plan

- **The company:** Millrace Robotics, Inc., a Delaware corporation incorporated on Feb 1, 2021, its founding date, with a $0.00001 par value. Millrace's case gives none of this, so it's made up for the case.
- **Authorized shares,** made up as well, each charter authorizing what's issued under it:
  - 60,000,000 common, against at most 42,509,470.73 counted against it, after the Series B: common, options, the pool, and each series as converted
  - each series exactly the shares it issues: the Seed 5,393,570, Seed Preferred (from SAFEs) 1,169,043, Series A 5,781,817 and Series B 9,241,189

  So neither `over_authorized` nor `no_authorized` applies.
- **The holders:** Millrace's nine, each a person or an organization (L20):
  - **Persons:** the founders, Lena, Priya and Marcus.
  - **Organizations:** the three funds and Cobalt.
  - **"Other employees":** a person. It's employees holding options together, and OCF records an employee's grants to an individual.
- **The plan:** the 2021 Equity Incentive Plan. Cancelled grants go back to the pool (`returns_to_pool: true`). Nothing is cancelled here, so it changes no table, but L4 asks it.

## The events

| # | Date | Event | Recorded | From Millrace's locked case |
|---:|---|---|---|---|
| 1 | Feb 1, 2021 | `founding` | Ana 5,500,000 common (`cs-1`), Dev 4,500,000 (`cs-2`) | the same `issue` |
| 2 | Jun 1, 2021 | `early_hire` | Lena 638,297 common (`cs-3`) | its `issue_percent`, 6%, gave 638,297 (R1). Recorded as the shares issued |
| 3 | Sep 15, 2021 | `pre_seed_safes` | Priya's $300,000 and Marcus's $150,000 SAFEs, each with a $5,000,000 post-money cap | the same |
| 4 | Oct 1, 2021 | `option_pool` | the plan reserves 1,182,033 | its `create_pool`, 10%, made 1,182,033 (R2). Recorded as the shares reserved |
| 5 | Oct 1, 2021 | `grants_at_pool_creation` | options at $0.05: Lena 40,000 (`opt-1`), other employees 450,000 (`opt-2`) | the same |
| 6 | Jun 30, 2022 | `seed` | the Seed, recorded (below) | the Seed's locked details |
| 7 | Oct 3, 2022 | `grants_seed_to_a` | other employees 1,100,000 at $0.11 (`opt-3`) | the same, undated there (R14) |
| 8 | Sep 30, 2023 | `series_a` | the Series A, recorded (below) | its locked details |
| 9 | Jan 2, 2024 | `grants_a_to_b` | at $0.42: Dev 250,000, Lena 300,000, other employees 2,250,000 (`opt-4` to `opt-6`) | the same, undated there |
| 10 | Mar 31, 2025 | `series_b` | the Series B, recorded (below) | its locked details |

**The two dates** (L2 asks every event for one). Millrace leaves the two later grant events undated (R14). Each is dated the first business day of the quarter after the round before it:
- **Oct 3, 2022:** after the Seed of Jun 30, 2022.
- **Jan 2, 2024:** after the Series A of Sep 30, 2023.

**Why then:** a grant's strike is usually the common stock's value in the latest 409A valuation, and a new one usually follows a priced round within a few months. Their strikes, $0.11 and $0.42, are higher than 2021's $0.05, as valuations after the Seed and the Series A would be.

**Any date between the same two rounds** builds the same tables. The date only places the grant for a table as of a date.

## The rounds as recorded

Each round records the following; the series' terms are Millrace's, and each takes `authorized_shares`:
- **its price,** Millrace's exact solved price to six places, half up
- **the counts** its locked details give
- **the plan's new total:** the pool after it, plus every grant so far
- **the term sheet's** pre-money and pool target, Millrace's own

| Round | Price | Purchases | Conversions | Plan's total | Pre-money, target |
|---|---|---|---|---|---|
| Seed | $0.463515 (exact 0.4635148503…) | Harbor Lane $2,500,000 for 5,393,570 (`ps-1`) | Priya 779,362 (`ps-2`), Marcus 389,681 (`ps-3`), into Seed Preferred (from SAFEs) at $0.384930 (exact 0.3849300316…), a series of its own (R5), ranking with the Seed | 3,883,370 + 490,000 = 4,373,370 | $7,500,000, 18% |
| Series A | $2.075472 (exact 2.0754715977…) | Ridgeline $9,000,000 for 4,336,363 (`pa-1`), Harbor Lane $3,000,000 for 1,445,454 (`pa-2`) | none | 4,336,363 + 1,590,000 = 5,926,363 | $48,000,000, 15% |
| Series B | $1.082112 (exact 1.0821118250…) | Cobalt $10,000,000 for 9,241,189 (`pb-1`) | none | 5,101,136 + 4,390,000 = 9,491,136 | $36,000,000, 12% |

**The Series B** also records Series A's conversion price after it: $1.824752, its locked 1.8247520242… to six places.

**What's left out:** Harbor Lane's Series A line is marked pro-rata in Millrace. A recorded round's purchase doesn't carry that (L13), and the check doesn't compare a pro-rata entitlement.

**What the tables are built from (L13):**
- each series at its six-place price
- each count as recorded
- the plan's totals
- Series A at $1.824752 after the Series B

So the pool is the plan's total less every grant: 692,033 after the first grants, then 3,883,370, 2,783,370, 4,336,363, 1,536,363 and 5,101,136. Those are Millrace's.

## The check (L14)

**How it works:** the check works each round out on the ledger's own table before it, at the stated price (R32). Wherever that differs from the record, it works the round out again at both ends of the band the price's rounding allows, half a unit in the sixth place, $0.0000005, either way. Every count falls or stays as the price rises, so the counts the band allows are those between its ends.

**B for Series A's adjustment** (R8) is the whole shares the worked-out round issues × the stated price: 9,241,187 × $1.082112 = $9,999,999.35. That's the cash paid for them, never more than the $10,000,000 paid. The recorded 9,241,189 × $1.082112 would be $10,000,001.51, more than was paid.

Eight differences, all `recorded_differs` with `within_rounding: true`:

| Round | Subject | Recorded | Worked out at the stated price | Why rounding explains it |
|---|---|---|---|---|
| Seed | Harbor Lane's purchase, `ps-1` | 5,393,570 | 5,393,568: $2,500,000 ÷ $0.463515 = 5,393,568.6 | at $0.46351488, inside $0.4635145 to $0.4635155, it's 5,393,570 |
| Seed | Priya's conversion's price, `ps-2` | $0.384930 | $0.3849300316…, its cap price: $5,000,000 ÷ the Company Capitalization, 12,989,373.63 | within half a unit in its sixth place. With only post-money SAFEs converting, the cap price doesn't move with the round's price (R33) |
| Seed | Marcus's conversion's price, `ps-3` | $0.384930 | the same | the same |
| Seed | the pre-money, `seed` | the term sheet's $7,500,000 | $0.463515 implies $7,500,002.24 | the term sheet's pre-money solves to $0.4635148503…, inside the band |
| Series A | the pre-money, `series_a` | $48,000,000 | $2.075472 implies $48,000,008.89 | $48,000,000 solves to $2.0754715977…, inside the band |
| Series B | Cobalt's purchase, `pb-1` | 9,241,189 | 9,241,187: $10,000,000 ÷ $1.082112 = 9,241,187.4 | at $1.0821118, inside $1.0821115 to $1.0821125, it's 9,241,189 |
| Series B | Series A's conversion price, `series_a` | $1.824752 | $1.8247524097…: from $2.075472 by broad-based weighted average, A 27,372,727, B $9,999,999.35 ÷ $2.075472, C 9,241,187 | within half a unit in its sixth place of the prices the band gives |
| Series B | the pre-money, `series_b` | $36,000,000 | $1.082112 implies $36,000,005.51 | $36,000,000 solves to $1.0821118172…, inside the band |

Each warning's words are in `expected.json`. They give both numbers, the price rounding explains it at, and what to record if the papers state the price more exactly.

**What the check finds the same:**
- **Priya's and Marcus's shares,** 779,362 and 389,681: at their cap, $300,000 and $150,000 × 12,989,373.63 ÷ $5,000,000, the same at any price (R33).
- **Both Series A purchases:** $9,000,000 ÷ $2.075472 = 4,336,363.006 and $3,000,000 ÷ $2.075472 = 1,445,454.34, rounded down to the counts recorded.
- **Every pool:** at each round's stated price the target gives the pool recorded: 3,883,370, 4,336,363 and 5,101,136.

**Why Series B's term-sheet price is $1.0821118172 here,** where Millrace's is $1.0821118250: the check works on the ledger's own table. Series A is there at $2.075472, not its exact $2.0754715977, and that moves Series A's adjustment, and so the price, in the eighth place. Both are inside the band.

## Nothing else

- **`conversion_preference_above_price`:** the SAFEs go into a series of their own at the price they converted at (R5). Its issue price is that price, within rounding, so it isn't above it (L14, as 11f words it). Its preference per share is 1.5 × $0.384930, the round's multiple, as Millrace's is.
- **`conversion_price_without_anti_dilution`:** no recorded conversion price changes for a series without anti-dilution. Only Series A's changes, and it has broad-based.
- **`not_converted_in_round`:** both SAFEs convert in the Seed.
- **Nothing else applies:** every event has a date, the plan always covers its grants, every class's authorized shares cover it, and every SAFE has a cap.

## The last table, against Millrace's

After the Series B, the table is Millrace's locked one, compared as C16 compares a package at `price_places` 6:
- **Holders, classes and positions** in no order, and **seniority** in order.
- **Every count exact:** the positions are the locked counts, recorded, and the pool is the plan's 9,491,136 less 4,390,000 granted, 5,101,136.
- **Each price to six places:**
  - the Seed at $0.463515
  - Seed Preferred (from SAFEs) at $0.384930
  - Series A issued at $2.075472, converting at $1.824752
  - Series B at $1.082112

  Each is Millrace's exact price rounded half up to six places.

The reference's unit test `test_recorded_round.Ledger04` holds the reference's ledger to that.
