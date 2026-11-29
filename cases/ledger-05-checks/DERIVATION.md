# Ledger case 05, the checks: derivation

**What it is:** a recorded round's check (`docs/ASSUMPTIONS.md` L14) and a later closing's (L12), one thing wrong at a time. Three locked round cases are recorded as issued, each a base ledger here, and twelve fixtures each change one of them.

**Who works it out:** `expected.json` comes from the reference (`reference/generate.py`), through `check_recorded_round` and, for a later closing, the purchase check it shares with the round. A round with a later closing is checked on its whole size, every closing's purchases in (L12), with its own comparisons on its last closing (L14). For each base it gives every event's table, movements and warnings, as ledger-04 does; for each fixture, every warning the changed ledger gives and the table after each event a warning is on (C21).

## Where each fixture's base ledger comes from

**A recorded version of each locked case it uses, kept in this folder,** as ledger-04 is Millrace's: `bases/<locked case>.json`. A fixture's `base` names one, `bases/<file>`. Each base's last table is its locked case's.

- **`bases/edge-14a-pool-top-up.json`:** edge case 14a, a $5,000,000 Series A at $2.50 with the pool topped up to 15%.
- **`bases/edge-15-safe-discount-beats-cap.json`:** edge case 15, 14a's company with a post-money SAFE converting at its discount.
- **`bases/edge-16a-broad-based.json`:** edge case 16a, 14a's company with Series A's anti-dilution broad-based, then a down-round Series B.

**Why here and not three more case folders:** the bases are the fixtures' starting points, and none of them is a new case of the ledger. Ledger-04 already shows a whole company recorded as issued. These three are the smallest companies each check needs, kept beside the fixtures that use them.

## What all three bases share

- **The company,** made up, since edge cases have no company record (C21, as ledger-04's is): Edge 14a, Inc., a Delaware corporation incorporated on Jan 10, 2022, its founding date, with a $0.00001 par value. Edge cases 15 and 16a are built on 14a's company, so all three share it.
- **Authorized shares,** made up too, with room for what the fixtures add, so no fixture gives `over_authorized`:
  - **Common: 20,000,000.** The most counted against it in any fixture is 14,855,072.39, after the Series B in `conversion-price-at-full-ratchet`, with Series A converting at $1.167019: 6,000,000 common, 500,000 options, the 1,500,000 pool, 4,284,420.39 Series A as converted and 2,570,652 Series B.
  - **Each series:** Series A 3,000,000, against at most 2,518,633 (in `later-closing`); Series A Preferred (from SAFEs) 400,000, against 300,000; Series B 3,000,000, against 2,570,652.
- **The holders,** each a person or an organization (L20): the founders and Employee C are persons, and the investors organizations.
- **The plan:** the 2022 Equity Incentive Plan, its cancelled grants going back to the pool (`returns_to_pool: true`). Nothing is cancelled, but L4 asks it.
- **The first three events,** as edge case 14a's:

| # | Date | Event | Recorded | From the locked case |
|---:|---|---|---|---|
| 1 | Jan 10, 2022 | `founding` | Founder A 4,500,000 common (`cs-1`), Founder B 1,500,000 (`cs-2`) | the same `issue` |
| 2 | Mar 1, 2022 | `option_pool` | the plan reserves 1,500,000 | its `create_pool`, 20% of 6,000,000 (R2). Recorded as the shares reserved |
| 3 | Mar 1, 2022 | `grants` | Employee C 500,000 options at $0.25 (`opt-1`), expiring Mar 1, 2032 | the same, with a ten-year term |

Every event is dated in the locked cases, so nothing is dated here.

## The three bases

### Edge case 14a

The Series A, Jun 30, 2023, recorded:
- **Its price,** $2.50, written "2.50", exactly the locked case's solved price.
- **Investor X:** $5,000,000 for 2,000,000 shares (`pa-1`).
- **The plan's new total:** the 1,500,000 pool after it plus the 500,000 granted, 2,000,000.
- **The term sheet:** a $20,000,000 pre-money and a 15% pool target.

**The check finds nothing.** At $2.50:
- $5,000,000 ÷ $2.50 = 2,000,000, as recorded.
- The post-money fully diluted shares are 10,000,000: 6,500,000 common and options, 2,000,000 new shares, and a pool of 15% of the total, 1,500,000. That's the pool recorded.
- The price implies a pre-money of 10,000,000 × $2.50 − $5,000,000 = $20,000,000, the term sheet's.

Its last table is edge case 14a's, exactly.

### Edge case 15

Before the Series A, on Sep 1, 2022: Investor S's $600,000 post-money SAFE, an $18,000,000 cap and a 20% discount (`safe_s`).

The Series A, Jun 30, 2023, recorded at $2.50:
- **Investor X:** $5,000,000 for 2,000,000 shares (`pa-1`).
- **Investor S's SAFE** converts into 300,000 Series A Preferred (from SAFEs) (`pa-2`), a series of its own at $2.00 (R5), ranked with the Series A.
- **The plan's new total:** the 1,200,000 pool plus 500,000 granted, 1,700,000.
- **The term sheet:** a $20,000,000 pre-money and a 12% pool target.

**The check finds nothing.** At $2.50:
- **The SAFE's discount price** is $2.50 × 80% = $2.00.
- **Its cap price** is $18,000,000 ÷ its Company Capitalization, 7,758,620.69 (225,000,000 ÷ 29, the locked case's), so $2.32.
- **The lower is the discount,** and $600,000 ÷ $2.00 = 300,000 shares. Its series is recorded at $2.00, its conversion price, so no preference is above it.
- **The rest:** 2,000,000 shares for Investor X; a pool of 12% of 10,000,000, 1,200,000; and a $20,000,000 pre-money.

Its last table is edge case 15's, exactly.

### Edge case 16a

The Series A is 14a's, with Series A's anti-dilution broad-based weighted average, A counting outstanding common, options and preferred as converted (R7).

The Series B, Mar 31, 2025, recorded:
- **Its price,** $1.167019: the locked case's 552 ÷ 473 = $1.1670190275…, to six places, as a purchase agreement states it.
- **Investor Y:** $3,000,000 for 2,570,652 shares (`pb-1`).
- **Series A's conversion price after it:** $2.190476, the locked case's $2.1904762066… to six places.
- **The plan:** unchanged, and no pool target. The locked case's 0% target tops up nothing, so the record leaves it out.
- **The term sheet:** a $12,000,000 pre-money.
- **Its toggles,** the locked case's: the anti-dilution shares in the post-money, and the unissued pool left out of A (L13).

**The check finds two differences, both within rounding.** At $1.167019:
- **Investor Y's purchase:** $3,000,000 ÷ $1.167019 = 2,570,652.06, so 2,570,652, as recorded.
- **Series A's conversion price** (R8, as L14 takes B):
  - A is 8,500,000: 6,000,000 common, 500,000 options and 2,000,000 Series A.
  - C is 2,570,652, and B the cash paid for them, 2,570,652 × $1.167019 = $2,999,999.73, ÷ $2.50 = 1,199,999.89.
  - CP2 = $2.50 × (8,500,000 + 1,199,999.89) ÷ (8,500,000 + 2,570,652) = **$2.1904762002**.
  - Recorded as $2.190476: within half a unit in its sixth place. A `recorded_differs`, within rounding.
- **The pre-money:** $1.167019 implies $11,999,999.73 against the term sheet's $12,000,000. That pre-money works out to $1.1670190275, inside the band, $1.1670185 to $1.1670195. A `recorded_differs`, within rounding.

Its last table is edge case 16a's, each price to six places (`price_places` 6). The Series B is at $1.167019 and Series A converts at $2.190476.

**Both differences are the base's,** so they're in each 16a fixture that leaves them standing.

## The band at two decimals, and past them

L14's band is half a unit either way in the stated price's last written place, both ends in, or half a cent when the price is written to fewer than two places. Edge cases 14a, 15 and 16a price their Series A at exactly $2.50. On Investor X's $5,000,000, each count rounded down:

| Written | The price stands for | $5,000,000 buys |
|---|---|---|
| "2.50" | $2.495 to $2.505 | 1,996,007 to 2,004,008 |
| "2.5000" | $2.49995 to $2.50005 | 1,999,960 to 2,000,040 |
| "2.500000" | $2.4999995 to $2.5000005 | 1,999,999 to 2,000,000 |

Each count falls as the price rises, so the counts the band allows are those between its ends: $5,000,000 ÷ the high end, and ÷ the low end.

## The twelve fixtures

Each `about` line says what's changed, which side of the band the difference is on, and why.

| Fixture | Base | Changed | Worked out | The band allows | Side |
|---|---|---|---|---|---|
| `safe-at-the-round-price` | 15 | Investor S's SAFE converts into 240,000 | 300,000, at its $2.00 discount price | 299,401 to 300,601 | outside |
| `pool-short-of-its-target` | 14a | the plan's new total 1,925,000, the pool 1,425,000 | 1,500,000 | 1,499,295 to 1,500,707 | outside |
| `one-share-under-at-six-places` | 14a | the price "2.500000", Investor X's 1,999,999 | 2,000,000 | 1,999,999 to 2,000,000 | inside |
| `one-share-over-at-six-places` | 14a | the price "2.500000", Investor X's 2,000,001 | 2,000,000 | 1,999,999 to 2,000,000 | outside |
| `a-thousand-over-at-the-cent` | 14a | Investor X's 2,001,000 | 2,000,000 | 1,996,007 to 2,004,008 | inside |
| `a-thousand-over-at-four-places` | 14a | the price "2.5000", Investor X's 2,001,000 | 2,000,000 | 1,999,960 to 2,000,040 | outside |
| `conversion-price-at-full-ratchet` | 16a | Series A's conversion price $1.167019 | $2.1904762002 | within $0.0000005 of $2.1904759916 to $2.1904764087 | outside |
| `conversion-price-to-the-cent` | 16a | Series A's conversion price $2.19 | $2.1904762002 | within half a cent of $2.1904759916 to $2.1904764087 | inside |
| `later-closing` | 14a, as a $6,000,000 round in two closings | Investor Z's later closing, $1,000,000 for 500,000 | 403,726, at the round's $2.476923 | 403,726 | outside |
| `pool-counted-on-whole-shares` | 14a, as the $6,000,000 round in two closings | the plan's new total 2,074,533, a 1,574,533 pool, 15% on the whole shares issued | 1,574,534, with the new shares in fractions (R3) | 1,574,534 in fractions; 1,574,533 to 1,574,534 on whole shares | inside |
| `later-closing-past-90-days` | 16a, its Series B in two closings, 106 days apart | Series A's conversion price $2.276339, the first closing's adjustment alone; the later closing's own effect not checked | $2.2763391353 | within $0.0000005 of $2.2763390514 to $2.2763393278 | inside |
| `later-closing-unplanned` | 14a | Investor Z's later closing, a correct $1,000,000 for 400,000, in a round priced on $5,000,000 | on all $6,000,000: a 1,570,588 pool, a $20,176,470.59 pre-money | pool 1,569,742 to 1,571,436; pre-money, a price of $2.495 to $2.505 | outside |

Each warning's words are in `expected.json`. An inside one names a price in the band that gives the count recorded, and says to record the price more exactly if the purchase agreement states it. An outside one says to record a different price or amount if the papers give one.

### A SAFE converted at the round's price (edge case 15)

**The record:** Investor S's $600,000 converting into 240,000 Series A Preferred (from SAFEs), $600,000 ÷ $2.50, as if the SAFE converted at the round's price.

**At $2.50:** its discount price is $2.00, below its $2.32 cap price, so it converts at $2.00 into 300,000.

**The band:** "2.50" is $2.495 to $2.505. There, its discount price is $1.996 to $2.004, still below the cap price, and its shares $600,000 ÷ $2.004 = 299,401 to $600,000 ÷ $1.996 = 300,601. 240,000 is outside.

**One warning:** `recorded_differs` on `pa-2`.

**Its series** stays at $2.00, as edge case 15 has it, so the record's only error is the shares. Recorded instead into Series A Preferred itself, at the round's $2.50, it would also give `conversion_preference_above_price`, as `ledger-03-warnings`' fixture of that name shows.

### A pool short of its target (edge case 14a)

**The record:** the plan's new total is 1,925,000, so the pool after the round is 1,925,000 − 500,000 granted = 1,425,000.
- **How that comes about:** 15% of the 9,500,000 fully diluted shares counted without the top-up, the 7,500,000 before the round and the 2,000,000 new.
- **What the target is of:** the post-money fully diluted shares, the top-up included (R16).

**At $2.50:** the pool is 15% of 10,000,000, 1,500,000.

**The band:**
- **At $2.495,** Investor X's $5,000,000 buys 2,004,008. The pool is 15% of (6,500,000 + 2,004,008) ÷ 85% = 1,500,707.
- **At $2.505,** it buys 1,996,007, and the pool is 1,499,295.

1,425,000 is outside.

**One warning:** `recorded_differs` on the pool.

### One share off, at six places (edge case 14a)

Both fixtures write the Series A's price "2.500000", as a purchase agreement might, and change Investor X's shares. "2.500000" stands for $2.4999995 to $2.5000005, where $5,000,000 buys 1,999,999 to 2,000,000.

- **1,999,999, inside:** at $2.5000005, the band's high end, $5,000,000 buys 1,999,999.6, rounded down to 1,999,999.
  - **The price the words name:** $5,000,000 ÷ 1,999,999 is $2.50000125, outside the band, so the warning names the highest price in both ranges, $2.5000005. Before 11g the reference found no price to name here, since it looked only at prices up to $5,000,000 ÷ 1,999,999; ledger-04's words don't change.
- **2,000,001, outside:** $5,000,000 ÷ $2.4999995, the band's low end, is 2,000,000.4, rounded down to 2,000,000. No price in the band buys 2,000,001.

### A thousand off, at the cent and at four places (edge case 14a)

- **At "2.50", 2,001,000 is inside:** $2.495 to $2.505 buys 1,996,007 to 2,004,008, half a cent either way.
  - **The price the warning names:** $2.49875, where $5,000,000 buys 2,001,000.5, so 2,001,000.
  - **Why that's inside:** half a cent in $2.50 is 0.2%, about 4,000 shares on 2,000,000, so a thousand is inside it. Recording the price as the papers write it to more places narrows the band.
- **At "2.5000", 2,001,000 is outside:** $2.49995 to $2.50005 buys 1,999,960 to 2,000,040.

### A down round's conversion price stated wrong, under broad-based (edge case 16a)

Both fixtures change only Series A's recorded conversion price after the Series B.

**The prices broad-based gives:**
- **At $1.167019,** $2.1904762002.
- **Across the band, $1.1670185 to $1.1670195,** from $2.1904759916 to $2.1904764087.
- **How it moves:** it rises with the price. It steps wherever Investor Y's whole shares do, 2,570,653 to 2,570,651 across the band, each share fewer raising it by about 9 × 10⁻⁸. That's far inside half a unit in the sixth place, so its ends serve (L14).

**The fixtures:**
- **$1.167019, outside:** the Series B's own price, as a full ratchet would set it (edge case 16c's rule).
  - **Against broad-based:** $1.167019 is more than a dollar below $2.1904759916 to $2.1904764087, so it isn't within half a unit, $0.0000005, of any of them.
  - **The words:** a `recorded_differs` on Series A, saying broad-based usually lowers it to $2.190476.
- **$2.19, inside:** to the cent.
  - **Its own band:** a price written to two places stands for half a cent either way, $2.185 to $2.195, and $2.1904759916 to $2.1904764087 is inside it.
  - **The words:** a `recorded_differs` within rounding, saying to record the price more exactly if the papers state it.

**The pre-money's within-rounding difference** is the base's, and stays in both.

### A later closing, in a round priced on both its closings (edge case 14a)

**The round, as the fixture's own steps make it** (L12): edge case 14a's Series A as a $6,000,000 round, priced on its whole size, with the term sheet's $20,000,000 pre-money and 15% pool.
- **Its price:** $26,000,000 post-money ÷ the post-money fully diluted shares. Solved, 161 ÷ 65 = $2.4769230769…, written "2.476923".
- **The post-money fully diluted shares** at $2.476923 (R3, the new shares counted fractionally in the solve): (6,500,000 + $6,000,000 ÷ $2.476923) ÷ 85% = 10,496,894.50.
- **Investor X,** at the first closing: $5,000,000 ÷ $2.476923 = 2,018,633.60, so 2,018,633.
- **The pool:** 15% of 10,496,894.50 = 1,574,534.17, so 1,574,534 (R3), and the plan's new total 1,574,534 + 500,000 granted = 2,074,534.
  - **Why not 2,074,533:** that's the pool on whole shares, 15% of (6,500,000 + 2,018,633 + 403,726) ÷ 85% = 1,574,533.94. R3 floors the target on the solved post-money, where the new shares count fractionally. At every price in the band it's 1,574,534, so 1,574,533 would be a difference beyond rounding.
- **Investor Z** is added as a holder, an organization, and a later closing of the Series A on Aug 15, 2023, `series_a_closing_2`, is inserted after the round.

**The one thing wrong:** Investor Z's $1,000,000 recorded as 500,000 Series A (`pa-2`), as if at $2.00.

**At the round's price:** a later closing is more of the round's series at its price. $1,000,000 ÷ $2.476923 = 403,726.72, so 403,726.

**The band:** "2.476923" stands for $2.4769225 to $2.4769235, where $1,000,000 buys 403,726.80 and 403,726.64, so 403,726 at both ends. 500,000 is outside.

**The round on its whole size,** both closings in, on the later closing (L14):
- **The pool:** 1,574,534, as recorded.
- **The pre-money:** $2.476923 implies 10,496,894.50 × $2.476923 − $6,000,000 = $19,999,999.41, against the term sheet's $20,000,000. That pre-money solves to $2.4769230769, inside the band: a `recorded_differs` within rounding, the six-place price's, as 16a's base has.

**On its first closing alone,** as L12 had it in 11g, the round would warn twice with nothing wrong:
- **The pool:** 15% of (6,500,000 + $5,000,000 ÷ $2.476923) ÷ 85% = 1,503,288, against 1,574,534.
- **The pre-money:** $19,823,528.82, against $20,000,000.

**Its warnings,** both on the later closing's event: Investor Z's purchase, outside, in the round's purchase words, and the pre-money, within rounding. Nothing is on the round's own event.

**The table after it:** Investor Z holds 500,000 Series A. The pool stays 1,574,534, since a later closing changes no pool.

### A later closing the round wasn't priced on (edge case 14a)

**The record:** edge case 14a's round as it is, priced on $5,000,000 at $2.50, and Investor Z's $1,000,000 added in a later closing on Aug 15, 2023, at a correct 400,000 shares: $1,000,000 ÷ $2.50.

**Its purchase checks:** 400,000, as recorded.

**The round on its whole size,** $6,000,000 at $2.50, on the later closing:
- **The post-money fully diluted shares:** (6,500,000 + 2,400,000) ÷ 85% = 10,470,588.24.
- **The pool:** 15% of that, 1,570,588, against the 1,500,000 recorded.
  - **The band:** at $2.495 and $2.505 it's 1,571,436 and 1,569,742, so 1,500,000 is outside.
- **The pre-money:** 10,470,588.24 × $2.50 − $6,000,000 = $20,176,470.59, against the term sheet's $20,000,000.
  - **The band:** the term sheet's pre-money on $6,000,000 solves to $2.4769230769, below $2.495, so it's outside.

**On its first closing alone,** the round gives what's recorded: a 1,500,000 pool and a $20,000,000 pre-money. So the later closing is why, and each warning's words say so: "On its first closing alone, the target makes it 1,500,000: the later closing is why", and "On its first closing alone, the price implies $20,000,000: the later closing is why".

**Its warnings:** two `recorded_differs`, the pool and the pre-money, both outside the band and on the later closing's event. Their words name the round, "the Series A Preferred round", and say they count "its later closing's $1,000,000".

**The table after it:** Investor Z holds 400,000 Series A, and the pool stays 1,500,000.

### A pool counted on the whole shares issued (edge case 14a)

**The record:** the $6,000,000 round in two closings, as in `later-closing`, with Investor Z's later closing at a correct 403,726 and the plan's new total 2,074,533. So the pool after the round is 1,574,533.

**Two ways of counting it** (L14):
- **With the new shares in fractions,** as the round is worked out (R3): 15% of the solved post-money fully diluted shares, 10,496,894.50, is 1,574,534.17, so 1,574,534.
- **On the whole shares issued,** as a closing cap table often counts it: the other post-money shares are 6,500,000 + 2,018,633 + 403,726 = 8,922,359, and 15% ÷ 85% of that is 1,574,533.94, so 1,574,533.

**The band:** "2.476923" stands for $2.4769225 to $2.4769235.
- **In fractions:** 1,574,534 at both ends.
- **On whole shares:** at $2.4769225 Investor X's $5,000,000 buys 2,018,634, so the pool is 15% ÷ 85% of 8,922,360 = 1,574,534.12, so 1,574,534. At $2.4769235 it's 1,574,533.
- 1,574,533 is inside the whole-share range, so it's rounding, counted that way.

**Its warnings,** both within rounding, on the later closing:
- **The pool,** whose words say how it's counted: "counted on the whole shares issued, 8,922,359 besides the pool, as a closing cap table often counts it, it makes it 1,574,533."
- **The pre-money,** the six-place price's, as in `later-closing`.

### A later closing more than 90 days after the first (edge case 16a)

**The record:** edge case 16a's Series B in two closings.
- **The first,** Mar 31, 2025: Investor Y's $2,000,000 for 1,713,768 (`pb-1`), $2,000,000 ÷ $1.167019 = 1,713,768.16.
- **The later,** `series_b_closing_2`, Jul 15, 2025, 106 days on: its $1,000,000 for 856,884 (`pb-2`), $1,000,000 ÷ $1.167019 = 856,884.08.
- **Series A's conversion price** on the round: $2.276339, the first closing's adjustment alone to six places.

**What counts which closings** (L12):
- **The pre-money** counts both, the whole $3,000,000, as the base's single closing does: $11,999,999.73, within rounding.
- **Series A's conversion price** counts only the closings within 90 days of the first. The later closing is 106 days on, so only the first counts.
  - A is 8,500,000. C is 1,713,768, and B the cash paid for them, 1,713,768 × $1.167019 = $1,999,999.82, ÷ $2.50 = 799,999.93.
  - CP2 = $2.50 × (8,500,000 + 799,999.93) ÷ (8,500,000 + 1,713,768) = **$2.2763391353**.
  - Across the band, $2.2763390514 to $2.2763393278. The recorded $2.276339 is within $0.0000005 of it, so a `recorded_differs` within rounding.
  - Counting both closings, it would be $2.1904762002, as the base has it, and $2.276339 would be far outside.

**The later closing's own effect:** as its own issuance, it would lower Series A's conversion price again, from $2.276339, which the ledger doesn't work out yet. So it gets `later_closing_past_90_days`, about Series A, saying its effect on the conversion price isn't checked. The price after it is the one recorded on the round, $2.276339.

**Its warnings,** all on the later closing: Series A's conversion price, within rounding; `later_closing_past_90_days`; and the pre-money, within rounding.

## What the check finds the same, in every fixture

**What's left exact in each:** everything the fixture doesn't change. That's each other purchase, the SAFE's conversion where it isn't changed, the pool where the plan's total isn't changed, and the pre-money in 14a and 15, $20,000,000 at $2.50 whatever its written places.

**The new prices written to more places:** "2.5000" and "2.500000" change no other count, since every count is worked out at $2.50 exactly. They only narrow the band.
