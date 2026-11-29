# Ledger case 02, refusals: derivation

**What each fixture is:** one small change to Quillfern's ledger (`ledger-01-quillfern`), for each refusal in `docs/ASSUMPTIONS.md` L1 to L22. A fixture is `{base, about, change}`, the change steps made in turn to the base's ledger (C21).

**What `expected.json` gives:** for each fixture, the event it's refused on, the field there (or none, for the event as a whole), and the engine's words. The words end with the rule, as the engine's messages do; the page takes the code off.

**A refusal stops the ledger:** no cap table, no warning. So each change is placed where nothing before it is refused. Each row below says why the event named is the first to be.

It's worked here by hand; the reference doesn't read ledgers yet.

## Dates (L1, L2)

| Fixture | The change | Refused on | Words |
|---|---|---|---|
| `dates-out-of-order` | `cancel_e1` dated Nov 1, 2022 | `cancel_e1`, `date` | 2022-11-01 is before 2022-11-15, the date of grant_d2 above it: a ledger's events are in date order (L2) |
| `before-incorporation` | the founders' stock dated Jan 14, 2021 | `founders`, `date` | 2021-01-14 is before the company's incorporation on 2021-01-15 (L1) |

**Why these events:**
- **`dates-out-of-order`:** the events above `cancel_e1` are unchanged and in order. `cancel_e1` is the first dated before the event above it, `grant_d2`.
- **`before-incorporation`:** the founders' stock is the first event.

## More than there is (L5, L6, L8, L9)

| Fixture | The change | Refused on | Words |
|---|---|---|---|
| `exercise-more-than-outstanding` | E exercises 60,000 | `exercise_e1`, `shares` | exercises 60,000 of opt-e1, which has 50,000 outstanding (L5) |
| `cancel-more-than-outstanding` | 200,000 of E's grant cancelled | `cancel_e1`, `shares` | cancels 200,000 of opt-e1, which has 150,000 outstanding (L6) |
| `transfer-more-than-the-lot` | A transfers 6,500,000 | `transfer_a_v`, `shares` | transfers 6,500,000 of cs-a1, which holds 6,000,000 (L9) |
| `repurchase-more-than-the-lot` | 900,000 of C's common repurchased | `repurchase_c1`, `shares` | repurchases 900,000 of cs-c1, which holds 800,000 (L8) |

**Where each lot stands, from ledger 01:**
- **`opt-e1`:** granted 150,000. It has 50,000 left after `cancel_e1`'s 100,000, and 150,000 at `cancel_e1` itself.
- **`cs-a1`:** 6,000,000 after the split.
- **`cs-c1`:** 800,000 after the split.

## What doesn't exist (L1, L3)

| Fixture | The change | Refused on | Words |
|---|---|---|---|
| `unknown-lot` | C's exercise names `opt-c9` | `exercise_c1`, `lot` | opt-c9 isn't a lot in this ledger (L3) |
| `unknown-holder` | A's transfer goes to `trust_w` | `transfer_a_v`, `to` | trust_w isn't one of the ledger's holders (L1) |
| `unknown-safe` | the Seed converts `safe-s9` | `seed`, `conversions[0].safe` | safe-s9 isn't a SAFE in this ledger (L1) |
| `unknown-note` | a note `note-n1` recorded as repaid, Jun 1, 2025, at the end | `repay_n1`, `note` | note-n1 isn't a note in this ledger (L1) |
| `safe-no-longer-outstanding` | Angel S's SAFE recorded as repaid on Jan 15, 2023, after `grant_d2` | `repay_s1`, `safe` | safe-s1 is no longer outstanding: it converted in seed (L1) |
| `duplicate-lot` | E's exercise puts its stock in a new lot called `cs-a1` | `exercise_e1`, `new_lot` | cs-a1 is already a lot in this ledger, from founders: lot ids are unique (L3) |

**Why these events:**
- **`unknown-safe`:** Angel S's SAFE, no longer named in the Seed, would stay outstanding, which is only a warning (L13). The unknown SAFE is refused first.
- **`safe-no-longer-outstanding`:** the SAFE exists, but converted in the Seed on Aug 1, 2022.

## Splits (L10)

**The words:** a split of a preferred series is refused first, by itself. Otherwise the words list everything on the class whose terms would need adjusting, in this order:
1. options outstanding
2. warrants outstanding
3. a SAFE (or SAFEs) outstanding
4. a convertible note (or notes) outstanding
5. preferred stock outstanding
6. shares reserved under the plan

The words then say "how it'd adjust", or "how they'd adjust" for more than one, or for a plural, "isn't modeled". A split that would leave a lot with part of a share names the first such lot, in issue order.

| Fixture | The change | Refused on | Words |
|---|---|---|---|
| `split-with-options` | common splits again on Jan 1, 2022 | `split_2` | Common Stock can't be split with options outstanding and shares reserved under the plan: how they'd adjust in the split isn't modeled (L10) |
| `split-with-warrants` | Fund U gets warrants for 100,000 common at $0.10 on Jun 1, 2021 | `split` | Common Stock can't be split with warrants outstanding: how they'd adjust in the split isn't modeled (L10) |
| `split-with-a-safe` | Angel S's SAFE dated Jun 1, 2021, before the split | `split` | Common Stock can't be split with a SAFE outstanding: how it'd adjust in the split isn't modeled (L10) |
| `split-with-a-note` | Angel S's $100,000 note on Jun 1, 2021 | `split` | Common Stock can't be split with a convertible note outstanding: how it'd adjust in the split isn't modeled (L10) |
| `split-with-preferred` | a Pre-Seed recorded on Jun 1, 2021: Seed Fund T 200,000 at $0.50 | `split` | Common Stock can't be split with preferred stock outstanding: how it'd adjust in the split isn't modeled (L10) |
| `split-with-plan-reserve` | common splits again on Oct 1, 2021, after the plan and before any grant | `split_2` | Common Stock can't be split with shares reserved under the plan: how they'd adjust in the split isn't modeled (L10) |
| `split-of-preferred` | the Seed splits 2 for 1 on Jan 1, 2023 | `split_seed`, `security` | Seed Preferred is a preferred series: splitting one isn't modeled (L10) |
| `split-leaving-part-of-a-share` | common splits 4 for 3 | `split`, `ratio` | a 4/3 split would leave cs-b1 with 2,666,666 and 2/3 shares: a lot holds whole shares (L10) |

**Why each lists what it does:**
- **One thing each,** for five of them. Warrants, a SAFE, a note, preferred and the plan's reserve each come before the split with nothing else outstanding. In ledger 01 the split, on Sep 1, 2021, has only common.
- **`split-with-options`:** options can't come without the plan in Quillfern. A grant draws on it (L4), so its words name both.
- **`split-leaving-part-of-a-share`:** `cs-a1`'s 3,000,000 × 4/3 is 4,000,000, whole. `cs-b1`'s 2,000,000 × 4/3 is 2,666,666⅔, so the split names `cs-b1`.

## The rest

| Fixture | The change | Refused on | Words |
|---|---|---|---|
| `transfer-of-options` | A's transfer is of 50,000 of C's `opt-c1` | `transfer_a_v`, `lot` | opt-c1 is a grant of options: transferring options isn't modeled (L9) |
| `pay-to-play-in-a-recorded-round` | the Series A offers the Seed's holders $1,000,000 under pay-to-play | `series_a`, `pay_to_play` | pay-to-play in a recorded round isn't modeled (L13) |
| `warrant-repricing` | Fund U's warrants for 100,000 common at $1.00, Mar 1, 2022, repriced to $0.50 on Apr 1 | `reprice_wa`, `lot` | wa-u1 is a warrant: repricing a warrant isn't modeled (L7) |
| `later-closing-of-no-recorded-round` | a later closing on Sep 1, 2022 names `first_grants` | `seed_closing_2`, `round` | first_grants isn't a recorded round (L12) |

**Why these events:**
- **`transfer-of-options`:** `opt-c1` is outstanding on Sep 1, 2023; C exercises it in Feb 2024. Its 50,000 are within its 100,000, so the options are what's refused.

## The plan (L4)

The four refusals 11d added are all here:
- a plan's total going down
- `create_pool` beside the plan
- a cancellation, or a repurchase of plan stock, with no plan
- a split with shares reserved under the plan, under Splits above


| Fixture | The change | Refused on | Words |
|---|---|---|---|
| `plan-total-going-down` | the plan set to 1,500,000 on Jan 1, 2023 | `plan_cut`, `shares_reserved` | 1,500,000 is below the plan's 2,000,000 reserved: a plan's total going down isn't modeled (L4) |
| `create-pool-beside-the-plan` | a 10% option pool on Oct 1, 2021, after the plan's adoption | `option_pool` | the plan's shares are reserved by plan_adopted: with create_pool as well, which sets the pool would be a guess (L4) |
| `cancel-without-a-plan` | no plan, a 10% option pool in its place, and 100,000 of E's options cancelled on Dec 1, 2021 | `cancel_e0` | the ledger has no plan, so whether opt-e1's cancelled options go back to the pool would be a guess (L4) |
| `repurchase-without-a-plan` | no plan, a 10% option pool in its place; E exercises 50,000 on Dec 1, 2021, repurchased on Dec 15 | `repurchase_e0` | the ledger has no plan, so whether cs-e0's repurchased shares, plan stock, go back to the pool would be a guess (L4) |
| `plan-increase-without-a-plan` | no plan, its `plan_increase` left in | `plan_adopted` | plan_increase needs the ledger's plan, and none is given (L4) |

**Why these events:**
- **`plan-total-going-down`:** the plan has 2,000,000 from the Seed on.
- **`create-pool-beside-the-plan`:** with both, the later of the two is refused. Here that's the option pool, after the plan's adoption the same day.
- **Without a plan,** in the next two, a 10% option pool takes the plan's place, as a company built from rounds has one (R2). It's 10% of 10,800,000 ÷ 90% = 1,200,000 shares, and the October grants draw on it as they do today. Then:
  - **The cancellation** is refused: whether its shares go back would be a guess.
  - **The repurchase** is refused the same way. It's of `cs-e0`, plan stock from E's exercise (L4).
  - **The Seed** carries `plan_shares_reserved`, which also needs a plan, but these refusals come before it.
- **`plan-increase-without-a-plan`** is new in 11e: L4 now says `plan_increase` and a recorded round's `plan_shares_reserved` need the plan.
