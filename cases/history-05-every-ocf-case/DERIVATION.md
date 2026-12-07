# History case 05, every OCF case and fixture: derivation

What `readOcfLedger` gives for each OCF case's package and each of its fixtures (C16), and for `history-06-transfers-refused`'s packages: 70 in all, worked by hand. `expected.json`'s `packages` gives each, by its case's name, or its case and fixture, one of:
- **`read`:** the history reads, with how many events it has. Where a history case already reads it, it names that case (`history_case`).
- **`refused`:** a `HistoryRefusal`, by its term, the OCF id it's on and its date (O27). The words are history-04's to pin, so they aren't repeated here.
- **`import_refused`:** `readOcf` refuses the package, so `readOcfLedger` does too, with the same `ImportRefusal` (O22), as the OCF case's own `expected.json` has it.

| | Packages | Outcome |
|---|---:|---|
| Larkspur (`ocf-01-larkspur`) | 1 | refused, `consolidation`, tx-24, Apr 1, 2024 |
| Its fixtures set aside (`ocf-02-not-needed`) | 18 | the same |
| Its fixtures to fill in (`ocf-04-to-fill`) | 2 | the same |
| Its fixtures refused (`ocf-03-refused`) | 37 | `readOcf`'s own refusal, each as ocf-03 has it |
| Transfers that don't add up (`history-06-transfers-refused`) | 3 | `readOcf`'s own refusal, `quantities_dont_reconcile`, from 12c1 (O5) |
| The locked cases in OCF (`ocf-05` to `ocf-10`) | 6 | read |
| Millrace (`ocf-11-millrace`) | 1 | read: history-02 |
| Quillfern (`ocf-12-ledger`) | 1 | read: history-01 |
| A note beside case 12's history (`ocf-13-note-base`) | 1 | read |

## Larkspur: refused at its consolidation

Larkspur's package uses every kind of object `readOcf` reads. The history is refused at the first thing, by date in O26's order, that it can't hold.

**Its consolidation and its reissuance.** On Apr 1, 2024, tx-24 consolidates `sec-b3` and `sec-b4` into `sec-b5`. Whether they're one lot (O23, answer 8) comes from where each came from (O24):
- **`sec-b3`** is the result of Founder A's transfer of 500,000 to Founder B on Jan 15, 2024 (tx-13), so it's a lot of its own, `sec-b3`.
- **`sec-b4`** is the balance of the 100,000 repurchased from `sec-b2` on Feb 1, 2024 (tx-16), so it stays in `sec-b2`'s lot.
- **`sec-b2`** is the result of `sec-b1`'s reissuance after the split on Feb 1, 2023 (tx-04): the same holder, class and total, no event. It stays in Founder B's first lot, `sec-b1`.

So `sec-b4` is in lot `sec-b1` and `sec-b3` is its own: two lots, and the consolidation is refused, `consolidation` on tx-24.

**Nothing before it is refused.** Before Apr 1, 2024:
- **Its stock:** the founders' stock, the split 2 for 1 with nothing outstanding on common and nothing reserved yet, and the reissuance kept in its lot.
- **Its plans:** the 2023 Stock Plan adopted Mar 1, 2023. Its second plan, the 2025 Advisor Plan, is adopted Jan 1, 2025, so `several_plans` would come later.
- **Its options:** four grants under the plan, and an exercise.
- **Its SAFE:** $100,000 at a $4,000,000 post-money cap with a 20% discount. It gives no exit multiple, so it's read as 1 (O8), and it converts in the Seed.
- **The transfer and the repurchase.**
- **The Seed on Mar 1, 2024:** at its class's $1.00, with Investor Y's retracted `sec-y0` left out (nothing named it before its retraction on Mar 2).

I wrote that history by hand and checked it against `readOcf` on the package cut at each date before Apr 1, 2024. Every date differs only as the notes name it (O28):
- **The two plans' reserves,** counted by `readOcf` from the first day: the 2023 plan's until its adoption, and the 2025 plan's 100,000 throughout.
- **Investor Y's retracted 500,000** on Mar 1, 2024, before its retraction.

**After it:** its RSU (Jun 1, 2024), its transfer of options (Jul 1, 2024), its second plan (Jan 1, 2025), a conversion price adjusted with no round (Feb 1, 2025) and its stock conversion (Mar 1, 2025) would each refuse the history too. The consolidation comes first.

**Its fixtures:**
- **The 18 set-aside fixtures (`ocf-02`):** each adds an object `readOcf` sets aside, or replaces the manifest with an OCF 1.0 one that differs only in its version. None is an event or a refusal, so each is refused where Larkspur is.
- **The two to-fill fixtures (`ocf-04`):** each adds a SAFE or a note on Jun 15, 2025, leaving a blank, which isn't a refusal. So the same.
- **The 37 refused fixtures (`ocf-03`):** each is refused by `readOcf`, as ocf-03's `expected.json` has it, so `readOcfLedger` refuses it too.

**`history-06-transfers-refused`'s three packages:** `readOcf` refuses each from 12c1, a transfer whose results don't add up or leave its class (O5), so `readOcfLedger` does too.

## The packages whose history reads

Each I read into a ledger by hand, as O23 to O26 read one, and checked against `readOcf` on its package cut at each transaction date, and as of its date.

**The six locked cases in OCF:**

| Case | Events | Checked |
|---|---:|---|
| `ocf-05-edge-04` | 3: the founders' stock, and the Seed at $1.50 with two purchases | the same at each of its 2 dates and as of Jan 1, 2024 |
| `ocf-06-edge-05a` | 4: the founders' stock, the Series A at $2.00, the Series B at $4.00 | the same at each of its 3 dates and as of Jan 1, 2024 |
| `ocf-07-edge-07` | 7: the founders' stock, the plan's adoption on Mar 1, 2022, four grants at three strikes | 3 of 4 the same; Jan 10, 2022 differs only by the plan's reserve before its adoption |
| `ocf-08-edge-08` | 4: the founders' stock, the Seed at $1.00, and a warrant for 200,000 Seed at $0.50 | the same at each of its 3 dates and as of Jan 1, 2024 |
| `ocf-09-edge-12b` | 5: the founders' stock, the plan's adoption, a grant and a SAFE outstanding | 2 of 3 the same; Jan 10, 2022 differs only by the plan's reserve |
| `ocf-10-edge-13a` | 5: a note on Jan 1, 2022, the founders' stock, the plan's adoption and a grant | 1 of 3 the same; Jan 1 and Jan 10, 2022 differ only by the plan's reserve, and on Jan 1 by common, which `readOcf` lists before its first issuance |

**More on those:**
- **No round needs a pool or a conversion,** and each series' conversion price is its price.
- **No blank is left** in any of them.
- **`ocf-08`'s warrant** expires after the package's date, so its expiry isn't kept (`warrant_expiry_not_kept`).
- **Each one's table as of its date** is `readOcf`'s import.

**The two whole packages:** `ocf-11-millrace` is history-02, 15 events, and `ocf-12-ledger` is history-01, 22 events.

**`ocf-13-note-base`'s fixture** adds Fund U's note, $500,000 from Sep 30, 2025, to case 12's package. Its history is history-01's with one more event, the note, read as `readOcf` reads it outstanding (O9): 23 events.
- **Check 1:** history-01's 4 differences, and every other date the same.
- **Check 2:** as of Dec 31, 2025, the table, the note in it, is `readOcf`'s.
