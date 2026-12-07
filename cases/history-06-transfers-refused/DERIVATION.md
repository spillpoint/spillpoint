# History case 06, transfers that don't add up: derivation

Three packages `readOcf` refuses from 12c1, each one change to OCF case 12's package (`ocf-12-ledger`), worked by hand: a transfer whose results don't add up to what it moves, or leave its class (`docs/ASSUMPTIONS.md` O5, New in 12b3). `readOcfLedger` runs `readOcf` first, so it refuses them too, with the same `ImportRefusal` (O22).

**Its files** (C22):
- **`fixtures/<name>.json`:** each `{about, change}`, the change in C22's steps. Every object a fixture adds is our own, written by hand from OCF's spec (O12).
- **`expected.json`:** for each fixture, `import_refused`: the kind, the term, the transaction it's on and the words, `<id>: <what doesn't add up>`, as `readOcf` words a reissuance or a balance that doesn't reconcile. None uses "must", "invalid", "illegal" or "you should".

**Why the cases are here.** Until 12c1, `readOcf` reads each of these packages, as O5 had it until now: a transfer's `resulting_security_ids` were "informational there, not checked". Every case runner leaves `history-` folders out until 12c1 (C22). In 12c1, `readOcf` learns the check, and the history case runner reads this folder, both `readOcf` and `readOcfLedger` refusing each package. So nothing under `cases/` changes in 12c1.

**What `readOcf` does with them today,** on this branch's engine, without a word:
- **The short transfer:** Seed Fund T's lot drops by 300,000, Fund U holds 250,000, and the Seed's total falls by 50,000.
- **The result in another class:** Fund U holds 300,000 common, from Seed Fund T's Seed Preferred.
- **The short SAFE transfer:** Fund U's SAFE reads $90,000, where $100,000 moved.

## The three

**`stock-transfer-short`:** Seed Fund T transfers 300,000 of `ps-t1` to Fund U on Mar 1, 2025 (tx-33), but its result, `ps-u1`, is 250,000. It's history-04's `results-dont-add-up` until this step's second commit.
- **Refused:** `malformed`, `quantities_dont_reconcile`, on tx-33.
- **The words:** "tx-33: it transfers 300,000 of ps-t1, but its result, ps-u1, holds 250,000".

**`stock-transfer-into-another-class`:** the same transfer, its result `ps-u1` issued as Common Stock where `ps-t1` is Seed Preferred.
- **Refused:** `quantities_dont_reconcile`, on tx-33.
- **The words:** "tx-33: it transfers 300,000 of ps-t1, in seed, but its result, ps-u1, is in common".

**`safe-transfer-short`:** Trust V's SAFE, $100,000 at an $8,000,000 post-money cap from Jan 10, 2023 (tx-r1), is transferred whole to Fund U on Jun 1, 2023 (tx-r2), but its result, `safe-x9`, is $90,000.
- **Refused:** `quantities_dont_reconcile`, on tx-r2.
- **The words:** "tx-r2: it transfers $100,000 of safe-v1, but its result, safe-x9, is $90,000".

**What stays unchecked** (O5): an exercise's and a conversion's results. A net exercise delivers fewer shares than it exercises, so `readOcf` reads one, and the history refuses it (`results_dont_add_up`, history-04's `net-exercise`). A warrant's transfer that doesn't add up is already refused.

## Against OCF 1.2.0's schemas

Each package was checked locally against OCF 1.2.0's schemas, as history-03's and history-04's were. None fails beyond case 12's own three failures (C16): a transfer whose results don't add up is valid OCF.
