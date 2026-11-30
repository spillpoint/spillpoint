# Ledger case 03, warnings: derivation

**What each fixture is:** one small change to Quillfern's ledger (`ledger-01-quillfern`), for each warning code in `docs/ASSUMPTIONS.md` L15. A fixture is `{base, about, change}`, as in ledger case 02 (C21).

**What `expected.json` gives,** for each fixture:
- **Every warning the changed ledger gives,** each with its code, event, subject and exact words. That's the base's two where they still apply, or as they change, and the new one.
- **The tables it still builds:** the table after the event the warning is on, and after any event the change moves. For an expiry or a maturity, the table as of Dec 31, 2025.

A warning never stops the ledger or changes a table. Where a table differs from ledger 01's, it's because the change itself does. It's worked here by hand; the reference doesn't read ledgers yet.

**The base's two warnings,** from ledger 01, are called B1 and B2 below:
- **B1:** `conversion_preference_above_price`, on `seed`, `ps-s1`: Angel S's 260,416 Seed issued at $0.96 carry the Seed's $1.20 preference.
- **B2:** `conversion_price_without_anti_dilution`, on `series_a`, `seed`: the Seed's conversion price falls from $1.20 to $1.00 with no anti-dilution.

**How each warning's words go (L15):** what was entered, then what usually holds, then what to record if it happened. Each fixture's words are in `expected.json`.

## Dates

**`undated-event`:** D's $0.40 grant, `grant_d2`, has no date.
- **The warning:** `undated_event` on `grant_d2`, about `grant_d2` itself.
- **The order:** an undated event doesn't break it (L2). The events around it are still in date order.
- **The tables:** unchanged. The table after `grant_d2` is ledger 01's.
- **Warnings:** B1, the new one, B2.

## The plan's pool

**`over-pool`:** D's $0.40 grant is 1,600,000 options. After the Seed the plan has 2,000,000 reserved and 450,000 granted, so 1,550,000 left. The grant is 50,000 more.
- **The warning:** `over_pool` on `grant_d2`, about `opt-d2`. "Employee D's grant of 1,600,000 options is 50,000 more than the plan had left, 1,550,000."
- **After `grant_d2`:** D holds 1,600,000 at $0.40, and the pool shows 0 (L4).
- **After `cancel_e1`:** E's 100,000 cancelled go back, and cover the 50,000 shortfall first, so the pool is 50,000. Ledger 01 has 1,350,000 there; the difference is D's extra 1,300,000.
- **Warnings:** B1, the new one, B2.

## Authorized shares (L16)

**`over-authorized`:** common's authorized shares are 15,000,000.
- **What's counted against them:** common outstanding, options, warrants for common, the pool, each series as converted, and warrants for a series.
- **After the SAFE:** 10,800,000 common + 450,000 options + 550,000 pool = 11,800,000, within. SAFEs aren't counted.
- **After the Seed:** 10,800,000 + 450,000 + 1,550,000 + the Seed's 2,760,416 as converted = 15,560,416, over.
- **The warning:** `over_authorized` on `seed`, about `common`, and only there. It's given once, on the event that first takes a class over (L16), and the count stays over from then on:
  - grants and cancellations move shares between options and the pool
  - exercises, between options and common
  - the repurchase takes it to 15,360,416
  - the Series A to 20,412,499.2
- **The tables:** unchanged; authorized shares aren't in them. The table after the Seed is ledger 01's.
- **Warnings:** B1, the new one, B2.

**`no-authorized`:** the company record gives no authorized shares.
- **The warning:** `no_authorized` on `founders`, the first event to issue common, about `common`.
- **The Seed and Series A** give their own, so nothing else is warned.
- **The tables:** unchanged.
- **Warnings:** the new one, B1, B2.

## SAFEs

**`safe-without-cap-or-discount`:** Angel S's SAFE has no discount, and no cap as before.
- **The warning:** `safe_without_cap_or_discount` on `safe_s`, about `safe-s1`.
- **The Seed:** the SAFE converts at the round's own $1.20, so the change also records its 208,333 shares, $250,000 ÷ $1.20 = 208,333.33 rounded down. That's what the check works out, so there's no `recorded_differs`.
- **B1 goes:** the Seed's $1.20 preference is no longer above the $1.20 it converted at.
- **The tables:** after `safe_s`, the SAFE outstanding with a 0 discount. After the Seed, Angel S holds 208,333 Seed.
- **Warnings:** the new one, B2.

**`mfn-later-terms`:** Angel S's SAFE is marked MFN. On May 1, 2022, Fund U buys a $100,000 SAFE with no cap and a 25% discount.
- **Fund U's SAFE in the Seed:** it converts at $1.20 × 75% = $0.90, into $100,000 ÷ $0.90 = 111,111.11, rounded down to 111,111 (`ps-u0`), as recorded.
- **The warning:** `mfn_later_terms` on `safe_u`, the later SAFE's event, about `safe-s1`, the MFN SAFE: its discount, 25%, is higher than Angel S's 20%.
- **A second preference warning:** Fund U's 111,111 Seed, issued at $0.90, carry the $1.20 preference, on `seed`, about `ps-u0`. The same as B1.
- **The tables:** after `safe_u`, Fund U holds its SAFE, so it's in that table, beside Angel S's SAFE. After the Seed, Fund U holds 111,111 Seed. The MFN mark isn't in a table: a table's SAFE has C8's fields.
- **Warnings:** the MFN one, B1, Fund U's preference one, B2.

**`not-converted-in-round`:** the Seed records no conversion.
- **The warnings:** Angel S's SAFE stays outstanding through the Seed and the Series A. `not_converted_in_round` is on each round, `seed` and `series_a`, about `safe-s1`.
- **B1 goes:** no shares came from the SAFE.
- **The tables:** after the Seed, the SAFE is outstanding and the Seed is Seed Fund T's alone. After the Series A, the same.
- **Warnings:** the two new ones, B2.

## Rounds

**`worked-out-round`:** the Series A is a `priced_round`, worked out at $1.00 a share, not recorded.
- **What it gives:** the same terms, seniority and authorized shares, and Fund U's $3,000,000 and Seed Fund T's $500,000 buy 3,000,000 and 500,000 shares. Its lots are named by event and holder (L3).
- **What changes:** a worked-out round has no plan increase or recorded conversion prices. The plan stays at 2,000,000, so the pool after it is 1,350,000, and the Seed's conversion price stays $1.20.
- **The warning:** `worked_out_round` on `series_a`, about `series_a`.
- **B2 goes:** nothing records the Seed's conversion price falling.
- **The table:** after the Series A, ledger 01's with the Seed at $1.20 and the pool at 1,350,000.
- **Warnings:** B1, the new one.

**`recorded-differs`:** Seed Fund T's Seed purchase is recorded as 2,600,000 shares. At $1.20, its $3,000,000 buys 2,500,000.
- **No rounding explains it** (L14). The price is written "1.2", fewer than two places, so the tolerance is half a cent: $1.195 to $1.205. The prices that give 2,600,000 are those above $3,000,000 ÷ 2,600,001 and up to $3,000,000 ÷ 2,600,000, about $1.1538, outside it.
- **The warning:** `recorded_differs` on `seed`, about `ps-t1`, with no `within_rounding`.
- **The table:** after the Seed, Seed Fund T holds 2,600,000 Seed.
- **Warnings:** the new one, B1, B2.

**`recorded-differs-within-rounding`:** the purchase is recorded as 2,500,100.
- **Rounding explains it.** The prices that give 2,500,100 run from just above $3,000,000 ÷ 2,500,101 = $1.19995152… up to $3,000,000 ÷ 2,500,100 = $1.19995200…, inside $1.195 to $1.205.
- **The example price:** $1.199952. $3,000,000 ÷ $1.199952 = 2,500,100.004, rounded down to 2,500,100.
- **The warning:** `recorded_differs` with `within_rounding: true`, and words that say so.
- **The table:** Seed Fund T holds 2,500,100 Seed.
- **Warnings:** the new one, B1, B2.

**`recorded-differs-on-a-conversion`:** Angel S's SAFE is recorded as converting into 262,000 Seed. At $1.20 it converts at $0.96 into 260,416.
- **No rounding explains it:** at the tolerance's lowest price, $1.195, its price is $0.956 and it gives 261,506.
- **The warnings:** `recorded_differs` on `seed`, about `ps-s1`. B1 is still given, with the count as recorded, in its words for a conversion whose recorded shares aren't what its price by its terms gives (L15; 11i0). The 262,000 weren't issued at $0.96, since $250,000 at $0.96 gives 260,416, so the words name the price as the SAFE's by its terms, not as the price the shares were issued at:
  > Angel S's 262,000 Seed Preferred, from its SAFE, carry Seed Preferred's $1.20 preference, but by its terms the SAFE converts at $0.96 a share. A SAFE's shares often go into a series of their own, with a preference at the price they converted at. If these did, record that series in the round.

  Until 11i0 its first sentence was B1's, at the recorded count: "Angel S's 262,000 Seed Preferred, from its SAFE, were issued at $0.96 a share but carry Seed Preferred's $1.20 preference."
- **The table:** Angel S holds 262,000 Seed.
- **Warnings:** the new one, B1 with 262,000 in the words above, B2.

## Conversions

**`conversion-preference-above-price`:** the Seed's preference is 1.5x.
- **B1's words change:** each Seed share's preference is $1.20 × 1.5 = $1.80, above the $0.96 Angel S's SAFE converted at.
- **The table:** after the Seed, the Seed's preference multiple is 1.5.
- **Warnings:** B1 with $1.80, B2.

**`conversion-into-a-series-of-its-own`:** Angel S's SAFE converts into a series of its own, "Seed Preferred (from SAFEs)" (`seed_safes`), at $0.96, with 300,000 authorized (L13).
- **No B1:** its preference is $0.96 × 1 = $0.96, not above the $0.96 it converted at (L14). That's the boundary B1 has.
- **Its rank:** the round's seniority leaves it out, so it ranks with the Seed (R28). The Series A's seniority, which the change also sets, ranks it with the Seed below Series A.
- **The tables:** after the Seed, the new series at $0.96 issue and conversion price, with the Seed's other terms; Angel S holds 260,416 of it; seniority `[seed, seed_safes]`. After the Series A, the Seed's conversion price falls to $1.00 as before; `seed_safes`' stays $0.96, since nothing records it changing.
- **Warnings:** B2.

**`conversion-price-without-anti-dilution`:** the Seed's conversion price is recorded as $1.10 after the Series A, not $1.00.
- **B2's words change:** "from $1.20 to $1.10".
- **The table:** after the Series A, the Seed converts at $1.10.
- **Warnings:** B1, B2 with $1.10.

## As of a date

**`grant-past-expiry`:** D's $0.10 grant, `opt-d1`, expires on Jun 30, 2025. The cap table is as of Dec 31, 2025.
- **The tables after each event:** don't apply expiry (L18), and are ledger 01's.
- **As of Dec 31, 2025,** the grant's 200,000 are out, counted as cancelled:
  - the plan returns them, so the pool is 1,950,000 + 200,000 = 2,150,000
  - D holds only its 300,000 at $0.25
  - the $0.10 class has nothing outstanding, so it isn't in the table (L21)
- **The warning:** `grant_past_expiry` on the grant's own event, `first_grants`, about `opt-d1`.
- **Warnings:** B1, B2, the new one.

**`note-past-maturity`:** Angel S lends $100,000 on a note on Apr 1, 2025, at 6% simple, with a $20,000,000 pre-money cap and a 20% discount, maturing Oct 1, 2025. No round converts it.
- **As of Dec 31, 2025,** it's past its maturity and outstanding.
- **The warning:** `note_past_maturity` on the note's own event, `note_s`, about `note-s1`.
- **The table:** as of Dec 31, 2025, ledger 01's last, with the note in `unconverted_notes` (C9's fields; its maturity isn't one). Angel S is already in the table, for its Seed.
- **Not counted against authorized shares:** a note isn't.
- **Warnings:** B1, B2, the new one.
