# Review: 12c2 (an import's history: the round trip)

Branch `12c2-history-round-trip`, from main at `3ff2487` (#183 merged, no PR open). The last engine step of an OCF import that keeps its history (`notes/plan-ocf-history.md`, section 8). After it, 12d, the page.
- **The lock is on.** `grep -c 'Edit(cases' .claude/settings.json` printed 1. Nothing under `cases/` changes: every case regenerates byte-identical (below). No cases label.
- **No change to `.github/workflows/` or `.claude/`.**
- **One page file changes, a test:** `apps/dashboard/test/ocf-export.test.tsx` now lists the sixth file. The page's "Export to OCF" zips whatever `writeOcf` gives, so once this merges, its download has `Financings.ocf.json` too (P18).

## Second commit: your review's answers, and a Financing's id

**Your answers to the three questions:**
1. **A round's own pool adjustment, then another on its date:** agreed, and O28 says so.
2. **The Financing's id:** the round's own id first, below.
3. **The repricing comment on a balance issued before the repricing:** right, and O18 says why.

**`writeOcf` names a round's Financing by the round's event id** when no other object in the package has it, else `financing:<event>` as before (O16).
- **What it fixes:** a history names a round by its Financing, so each export and reading added another `financing:`, up to `financing:financing:financing:seed` after three. Now a round's id holds from the second export on, and a round read from another tool's Financing keeps that Financing's id.
- **Quillfern's and Millrace's Financings don't change in the first export.** Their rounds are named as their series, so the class has the id already: `financing:seed`, as before. What changes is that they stay that way.
- **No table, warning or case changes,** and no blank is keyed by a Financing, so no saved export answer's id changes.

**Transaction ids wait, as you chose.** Naming an event's transaction by the event's id changes 11 export ids in history-01 to history-03's locked `read.json`, so I stopped and asked. It's on the Later list, a cases step first. I had it working before I asked, and it's back out, but three things it needs are written there:
- **The first transaction has to take the event's id, not only an only one.** With "only", Quillfern still grew: `cancel_e1` writes a cancellation and its balance, so it stayed `tx:cancel_e1:1`. In all, 18 of the 64 ledgers I put through three cycles still grew. With "first", every one I could put through held, and the kinds ledger showed the next point.
- **The reader's added ids need a guard.** A warrant exercised in part exports a cancellation named `<transaction>:rest`. Read back, the import adds one of the same name, and `buildLedger` stops on an id listed twice.
- **The page finds a transaction's event by `tx:<event>:<n>`,** to write a price paid or a reason to the record (P18).

Until then a transaction's id, and so a later closing's, still grows each time a history is exported and read back.

**New tests** (`history-round-trip.test.ts`): 7.
- Three cycles of Quillfern, Millrace recorded, Millrace's rounds and the later-closing fixture give the same Financing ids and recorded rounds' ids.
- Three cycles of a round named apart from its series keep its own id from the first export.
- `fin-seed`, from a history-03 fixture, keeps its id when exported.
- A holder, the common class, the plan, the issuer or a transaction with the round's id each keeps it, the Financing giving way.

## Two things check 4 found, and what you chose (2026-12-08)

I said I'd stop if check 3 turned up more than your three refused ledgers. Two kinds turned up, and I asked:
1. **A series a later round ranks anew.** For example, Series 2 ranks above Series 1, then Series 3's round makes them pari passu. OCF gives each class one seniority, so `writeOcf` writes the export date's ranking. The history then has that ranking from each series' first issuance. It came up in 63 of the 1,912 packages that read back, from 15 of seed 1's random ledgers.
   - **You chose: note it and allow it.** `writeOcf` now notes each such series, `seniority_as_of_date`, a new `OcfExportNoteCode`, and check 3 compares a table's tiers as the export ranks them (O21, O28).
2. **A starting table's RSUs** (edge-27, and the export tests' RSU ledger; 4 packages) come back refused, `rsu`. The ledger doesn't hold RSUs (L19); `readOcf` reads them.
   - **You chose: allow them,** as section 7's starting table whose series converts at another price is allowed.

**Without asking, I widened your third line** after more seeds. Seeds 2 and 3 gave two more shapes of one cause: two pool adjustments on one date. The round takes the date's last (O26), so its own, read after it, takes the plan's total down (`ledger_refused`). It comes about where an undated round or plan increase is dated to its predecessor's day (O19), giving:
- two recorded rounds on one date, each with a pool adjustment (5 packages)
- a round's own adjustment, then a plan increase (1 package)

I folded both into one allowance, "a round's own pool adjustment followed on its date by another", in O28 (since agreed). Your third line, two rounds with the second changing the first's conversion price, also arises from an undated round (6 packages), and my check now dates events as the export does to see it.

## What changed

**`writeOcf` (`packages/engine/src/ocf-write.ts`):**
- **A Financing for each round** (answer 3), in a sixth file, `Financings.ocf.json`, which the manifest lists with its MD5.
  - **Its content:** the series' name and the round's date, naming each issuance the round made: its purchases, its conversions' results and its later closings' purchases.
  - **Its id:** the round's event's when no other object in the package has it, else `financing:<event>` (second commit).
  - **None for a round with nothing issued by the date,** since OCF 1.2.0 requires a Financing to name an issuance.
  - **Readers:** `readOcf` sets it aside (O10), its table unchanged; `readOcfLedger` reads each round by it.
- **A recorded round's purchase amounts as `cost_basis`,** a later closing's too. So a history read back has the papers' amounts, and the round's check can question them: no `purchase_amounts_worked_out`.
- **A repriced grant (O18, your item 3):** every security of it, its first issuance and each balance, at its new strike, each with the earlier strike and date in its comments. A grant partly cancelled before its repricing now reads back at its new strike from its grant date, as the note says. Before, the history repriced it on the balance's date (`balance_repriced`).
- **`seniority_as_of_date`:** above.

**`scripts/ocf-schema-check.py`:** it already checked every file the manifest lists and every object by its type, so the Financing and `cost_basis` go through it unchanged. It now counts them in its output. Its packages come from the same ledgers as check 3.

**Check 3 in the suite** (`packages/engine/test/history-round-trip.test.ts`, `test/support/history-round-trip.ts`):
- **What it does:** every ledger the export's round trip runs on, written at each event's date with its blanks filled, read by `readOcfLedger` and built. Each history is compared with the original's `ledgerAsOf` on every date up to the export's, as 11m's round trip compares a table.
- **What it allows,** each tied to an export note or to what the ledger holds:
  - the issue order as R25 reads it
  - undated events dated (O19)
  - a repricing written as issued
  - a SAFE's amendment
  - what OCF has no field for
  - a starting table's renamed classes and order
  - `seniority_as_of_date`
- **What it does with a package that isn't read:** it names which allowed refusal it is, by what the ledger or export holds, never by the refusal alone. Anything else fails.
- **A test that it catches a real difference:** a history one share short fails.

**Check 4, `scripts/history-fuzz.ts`:** runs check 3 on 11h's random ledgers, then gives each ledger's whole history to the reference.
- **`scripts/ledger-fuzz.py`'s new `--build` mode** builds given ledgers with the reference's `build_ledger`.
- **`scripts/ledger-fuzz.ts`** compares engine and reference, as 11h's does.

**Also:**
- **12c1b's fix-6 test** used `writeOcf`'s old package. It now builds the balance at another price by hand from case 12. A new test shows `writeOcf`'s repriced grant reads back with no `balance_repriced`.
- **The engine README:** the export section names the Financing, `cost_basis`, the repricing and the seniority note, and `seniority_as_of_date` is on its list.

**Docs:**
- `docs/ASSUMPTIONS.md`: O16, O18, O21, O22's sources line, O24, O28 and P18 (below)
- `CLAUDE.md`: its line, and `scripts/`'s

## How to check it by behavior

```bash
pnpm --filter spillpoint exec vitest run test/history-round-trip.test.ts
```

122 tests, about 8 seconds:
- **Check 3 on 77 ledgers, 534 packages:**
  - 33 ledger cases and fixtures, 41 round cases, and the export tests' three
  - 517 read back, 3,264 tables compared, no difference
  - 17 refused, each allowed: pay-to-play 10, a starting table's RSUs 4, a starting table's series at another price 2, an overdrawn plan 1
- **Your three refused ledgers, and the fourth shape,** each a small ledger, refused as allowed: the no-reserve cancel, the SAFE after the pool adjustment (its words naming `tx:pool_up:1`), the two rounds on one date, and the pool adjustment after a round's own.
- **The Financing's id:** held over three cycles, above.
- **The Financing:** Quillfern's two, by name, date and issuances; Millrace's series of its own placed by it; `readOcf` setting it aside; `readOcfLedger` reading it.
- **`cost_basis`:** each of Millrace-recorded's purchases has its papers' amount.
- **The re-ranked series:** noted, allowed, and a difference without the allowance.
- **The repriced grant,** at every date.

**The schema check**, run locally:

```bash
python3 -I scripts/ocf-schema-check.py
```

It printed: "534 packages, 2670 files and 12881 objects checked against OCF v1.2.0's schemas; 6310 blanks listed. Among them, 416 Financings and 378 stock issuances with a cost basis (12c2). Every package passes."

**Check 4**, run locally, as 11h's is:

```bash
python3 scripts/ledger-fuzz.py --seed 1 --count 300 --out local/ledger-fuzz-12c2.jsonl
```

```bash
node scripts/history-fuzz.ts local/ledger-fuzz-12c2.jsonl
```

| Seed | Ledgers that ran (of 300) | Packages | Tables compared | Read | Refused, allowed, by term | Differ | The reference |
|---|---:|---:|---:|---:|---|---:|---|
| 1 | 257 | 2,330 | 9,940 | 1,912 | 418 `pool_overdrawn` | 0 | agrees on all 186 histories |
| 2 | 273 | 2,456 | 10,214 | 1,992 | 453 `pool_overdrawn`; 6 `conversion_price_not_issue_price` (two rounds on one date); 5 `ledger_refused` (a pool adjustment after a round's own) | 0 | agrees on all 197 |
| 3 | 268 | 2,590 | 11,927 | 2,152 | 437 `pool_overdrawn`; 1 `ledger_refused` (a pool adjustment after a round's own) | 0 | agrees on all 200 |

- **The ledgers left out:** 43, 27 and 32 of the 300 are ones the engine refuses, as 11h's generator draws one in ten.
- **Your three refused ledgers:** none of the no-reserve cancel or the SAFE after a pool adjustment came up in these seeds, so each is a test of its own.
- **`pool_overdrawn` is common** because 11h's generator often grants past the pool.
- **The reports** are in `local/`, not committed.

## Assumptions added or changed

In `docs/ASSUMPTIONS.md`:
- **O16:** the Financing's id (Jordan, 12c2 review), and none for a round with nothing issued by the date.
- **O18:** every security of a repriced grant at its new strike, the comment on each (agreed, 12c2 review).
- **O21:** `seniority_as_of_date` (Jordan, 12c2).
- **O22, the sources line:** a balance's reprice names its transaction and the balance's issuance (Jordan, 12c1b review, answer 2), and O24's line is marked agreed.
- **O28:**
  - fix 4's line marked agreed (answer 1)
  - check 3's allowances, written out
  - its refused-not-read list, a line each, your three among them, the starting table's RSUs, and the pool adjustment after a round's own (agreed, 12c2 review)
  - check 4's comparison
- **P18:** six files.
- **The Later list:** an event's transaction named by the event's id, a cases step first (Jordan, 12c2 review).

## Checked

- **`pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference`:** all pass. The engine's own run is 4,930 tests, in 31 files, 7 of them new in the second commit. All of it was run again for that commit, with the schema check (534 packages, unchanged counts) and check 4 on seed 1 (the table's first row, unchanged).
- **Every case regenerates byte-identical:** `reference/generate.py`, `reference/history.py` (history-02) and the fund's `generate.py`. `git status` shows nothing changed under `cases/` or `packages/fund/cases/`.

## Open questions

None left: your answers to the three are at the top.

## Next

12d, the page, once this merges.
