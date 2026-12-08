# Review: 12c1b (an import's history: the refusals)

Branch `12c1b-history-refusals`, from main at `f7d16ca` (#182 merged, no PR open). The second half of 12c1, `readOcfLedger` (`notes/plan-ocf-history.md`, section 8). After it, 12c1 is done and 12c2, the round trip, is next.
- **The lock is on.** `grep -c 'Edit(cases' .claude/settings.json` printed 1, at the start and before committing. Nothing under `cases/` changes, so no cases label.
- **No change to `.github/workflows/` or `.claude/`.**
- **No page change.**

## What changed

**Your three answers to 12c1a, in the engine and in ASSUMPTIONS:**
1. **A series of its own whose rights differ from its round's** stays `round_unclear`. It's now on the conversion that issues that series, not the round's first conversion. Its words name the right that differs, for example: "tx-13, on Aug 1, 2022, converts Angel S's SAFE into Seed Preferred (from SAFEs), a series of its own in the Seed Preferred round, with a 1.5x preference, where Seed Preferred's is 1x, and spillpoint's ledger gives a series of its own its round's rights but its price (L13)." Where it's participation that differs, the words say so: "participating up to a 3x cap, where Seed Preferred's is non-participating". O27's "What a refusal is on" has the line.
2. **Later closings of one round on one date** stay one `later_closing`, marked agreed in O25.
3. **An exercise with several results** is one exercise for each, at its result's quantity, marked agreed in O24. Results that aren't its quantity of common stay `results_dont_add_up`.

**history-04: all 20 in their words.** Three needed changing from 12c1a:
- **`named-before-retraction`:** an event naming a security the history leaves out as retracted made `buildLedger` refuse first, as `ledger_refused`. Now that refusal is the retraction's, `named_before_retraction` on tx-05, as the case has it (O27).
- **`outstanding-terms`:** the exit multiple's words give its value, "2", where 12c1a wrote OCF's Ratio, "2/1". Each of `readOcf`'s convertible refusals now has words of its own here, not `readOcf`'s message.
- **`plan-total-down`:** "the 2021 Stock Plan's shares reserved".

**`readOcf` checks a transfer's results (O5).** A stock transfer's results have to add up to its shares and stay in its class. A SAFE's or note's results have to add up to its amount. Otherwise `readOcf` refuses the package, `quantities_dont_reconcile`, in history-06's words. That's the one change to an existing export's behavior. Every locked case and fixture reads to the same table as before.

**history-05: all 70.** Each is read with its event count, refused with its term, transaction and date, or refused by `readOcf`, history-06's three included. The nine that read also get checks 1 and 2, with the count of dates the same that history-05's derivation gives for each.

**Three fixes from your fuzz:**
- **4, the last table read as a starting table.** `readOcfLedger`'s own check now reads `readOcf`'s table with `readStartingTable` (R31), not `readCapTable`. The sale's limits (X13 to X15, X18) no longer throw on a package that's only being read.
- **5, a split dated on or before its class's first issuance.** It multiplies nothing, so it's left out, in `left_out`, with `split_before_issued`, its subject the transaction (O26).
- **6, a balance at another exercise price than its lot's.** It's read as a `reprice` of the lot right after its transaction, `<transaction>:reprice`, with `balance_repriced`, its subject the balance (O24). A warrant's is a repricing `buildLedger` refuses (L7), so `ledger_refused`, in its words: "tx-w2, on Mar 1, 2024, is read as the ledger's event tx-w2:reprice, which spillpoint's ledger refuses: wt-t1 is a warrant: repricing a warrant isn't modeled (L7)".

**Two refusals no case had, now read on every date, as O23 says:**
- **a SAFE or note ranked at another seniority than one outstanding beside it** (O8)
- **a warrant `readOcf` can't read** (O7)

Both are `outstanding_terms`. A split with a SAFE or note outstanding is now `split` (L10), where 12c1a would have given `ledger_refused`.

**The names:** `balance_repriced` and `split_before_issued`, in `stable-names.ts` and the README's list.

**The engine README:**
- a section, "Reading an Open Cap Format export with its history", with a worked example (its tenth, run by `readme.test.ts`)
- `readOcfLedger`'s row in the API table
- `HistoryRefusal` under Errors
- the Names line

**The Later list:** a net exercise in the ledger, refused today at it (`results_dont_add_up`), where `readOcf` reads it.

## How to check it by behavior

```bash
pnpm --filter spillpoint exec vitest run test/history.test.ts
```

307 tests, 12c1a's 190 and these:
- **history-04:** each of the 20 read by `readOcf` and refused by `readOcfLedger`, in the case's term, transaction, date and words.
- **history-06:** each of the three refused by `readOcf` in the case's words, and by `readOcfLedger` with the same refusal.
- **history-05:** each of the 70 as listed, and checks 1 and 2 on the nine that read.
- **A series of its own** with a 1.5x preference, and one with a 3x cap.
- **The two refusals no case had:** a SAFE ranked apart, and a warrant `readOcf` can't read, cancelled before the package's date.
- **Fix 4:** each of its three setups outstanding on the package's date. A sale's read refuses each (`several_safes`, `pre_money_safe_with_preferred`, `note_with_safe_or_carve_out`), and `readOcfLedger` reads each, checks 1 and 2 holding.
- **Fix 5:** `writeOcf`'s package of a ledger with an undated issue and then an undated split. It reads, the split left out with its note, and its last table is `readOcf`'s and the ledger's own.
- **Fix 6, a grant's:** `writeOcf`'s package of a grant partly cancelled, then repriced. The lot is repriced right after the cancellation, and check 1 holds on every date, the silent difference gone.
- **Fix 6, a warrant's:** an older package's warrant exercise with a balance at another price, `ledger_refused` in its words.

**The whole CI sequence:** `pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference`, all passing (below).

## Assumptions added, each New (12c1b)

In `docs/ASSUMPTIONS.md`:
- **O23:**
  - outstanding terms on every date: a SAFE or note ranked apart from one beside it, and a warrant `readOcf` can't read
  - a split with a SAFE or note outstanding is `split`
- **O24, fix 6:** a balance at another exercise price as a reprice, `<transaction>:reprice`. Its sources are the transaction and the balance's issuance; I chose those, since O22 has an added event name what it comes from.
- **O26, fix 5:** a split on or before its class's first issuance left out.
- **O27, first by date:** a retraction's refusal before the ledger refusal it causes. The 12c1a line is reworded as done.
- **O28, fix 4: in O28, not O23, O24 or O26.** It's about the run-time check, which O28 describes, so that's where I put it. Move it if you'd rather.

## Checked

**A mini-fuzz of my own, not committed.** `writeOcf`'s packages of every ledger case and fixture, at each event's date, read back with `readOcfLedger`:
- every blank filled with a plain value
- ledger-05 left out, its bases being its own
- 332 of 333 read
- the other is `readOcf`'s own `pool_overdrawn`, an overdrawn plan (O20)
- nothing crashed, and nothing reached `last_table_differs`

It's not your 1,111-package fuzz.

**The CI sequence passes:**
- `pnpm typecheck`, `pnpm build` and `pnpm test`, all four packages
- the engine's own run is 4,806 tests
- `pnpm test:reference`

## Open questions

1. **Fix 4's rule** is written in O28, not O23, O24 or O26, as above. All right?
2. **The reprice's id and sources:** `<transaction>:reprice`, from the transaction and the balance's issuance. Agreed?
3. **`writeOcf` and a repriced grant's balance** (fix 6). `writeOcf` writes the balance at the new strike from the cancellation's date, so the history reprices it there, earlier than the repricing really was. That's 12c2's to look at, as you said. I've touched nothing there.

## Next

12c2, the round trip, once this merges.
