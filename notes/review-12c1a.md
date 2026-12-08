# Review: 12c1a (an import's history: the reading)

Branch `12c1a-history-reading`, from main at `5940595` (#181 merged, no PR open). The first engine step of an OCF import that keeps its history (`notes/plan-ocf-history.md`, section 8).
- **12c1 is in two, as you chose:** 12c1a, the reading, is this step. 12c1b is the refusals: history-04's terms and words, history-05's 67, `readOcf`'s transfer check (O5, history-06), the engine README's section, and the net exercise on the Later list. The plan's section 8 says so.
- **The lock is on.** `grep -c 'Edit(cases' .claude/settings.json` printed 1. Nothing under `cases/` changes, so no cases label.
- **No change to `.github/workflows/` or `.claude/`.**
- **No page change.** The page reads histories in 12d.

## What changed

**`readOcfLedger(files)`, a new export** (`packages/engine/src/ocf-history.ts`, `ocf-history-import.ts`). It reads an OCF package `readOcf` reads into a ledger `buildLedger` builds, each transaction a dated event. It gives `{as_of, ledger, to_fill, report, export_answers, sources}`, as O22 has it, with `sources` beside the ledger (your answer 2 to 12b1).
- **It runs `readOcf` first.** What that refuses, this refuses, with the same `ImportRefusal`.
- **Then it reads the history** (O23 to O26): one event per transaction, a round as a recorded round, lots and balances, the plan's adoption, and the O26 order (by date, splits first, then file order).
- **Then it checks itself** (O28's second check): it builds the ledger and compares its table as of the package's date with `readOcf`'s, the issue order as R25 reads it. A difference is a `HistoryRefusal`, `last_table_differs`. No case reaches it.
- **The export's answers:** what the package says that `writeOcf` would ask of this ledger, at any event's date or the package's.

**`HistoryRefusal`, a new error** beside `ImportRefusal` and `LedgerRefusal`: its `term`, the OCF `transaction`, its `date`, and the words. The reading throws one wherever it can't go on. Their words and places are checked in 12c1b, against history-04.

**The names** (`stable-names.ts`, and the README's "Stable from 1.0" lists, which `stable-names.test.ts` holds them to):
- `HISTORY_TERMS`, O27's 22 terms, a new list
- the history's 20 note codes, added to an import's report-note codes, each marked *(OCF history)*

**Two additions to types already out:** `ImportBlank` can name a `plan`, for the plan's question (O22), and the index exports `OcfLedgerImport`, `OcfLedgerSource` and `HistoryTerm`.

**`readOcf` reads every package as before.** Two changes inside it, none in what it gives:
- a SAFE's or note's terms are read by a function, `convertibleTerms`, which the history shares
- its set-aside list is exported

Every locked case gives the same.

**Tests:**
- **`packages/engine/test/history.test.ts`:** 190 tests.
- **`test/support/history.ts`:** a fixture's change made to its package, and the check as of a cut date.
- **`api.test.ts`, `public-shapes.test.ts` and `stable-names.test.ts`:** they pin the new names and shapes. The stable-names test now walks the history cases' refusals and notes too.
- **`cases.test.ts`:** says `history.test.ts` reads every `history-` folder.

**Docs:**
- `docs/ASSUMPTIONS.md`: O22 to O28, the choices below, each New (12c1)
- `notes/plan-ocf-history.md`: the split
- `CLAUDE.md`: its line

## What to look at first

1. **history-01, Quillfern, reads exactly.** The ledger's 22 events, the report's 22 notes in their order, the nine export answers and every event's sources are the case's, field for field. As of each of ledger-01's 17 dates, its table is ledger-01's, and it gives ledger-01's two warnings in the same words.
2. **history-02, Millrace, reads exactly too.** With Series B's participation filled, its 15 tables are the reference's, exactly, and so are its fixture's.
3. **All 29 of history-03's fixtures read exactly:**
   - their ledgers, blanks, counts and sources
   - their notes and export answers, history-01's in their order, with what each adds
   - every warning they build, and their tables as of the package's date
4. **Check 1 matches each derivation's count.** That's the ledger as of every transaction date against `readOcf` on the package cut there:
   - history-01: 14 of 18 dates the same
   - history-02: 6 of 9
   - each history-03 fixture: what its derivation says, from 8 of 20 (plan stock repurchased) to 21 of 25 (the set-aside objects)
   
   With the differences O28's notes name allowed, every date is the same.

## How it works

**One pass, in O26's order.** First the reader finds:
- the rounds, by Financing or by class
- each lot's balances
- each SAFE's last id
- the plan's answer

Then it walks the transactions by date, splits first, then file order, with the plan's adoption first on its date and each warrant's expiry the day after it. Each event comes out at its first transaction's place.

**The notes:**
- `readOcf`'s that still apply come first, in one order: O11's four, then convertible seniority, then each series' anti-dilution, participation cap, rounding and ratio rounding.
- Then the company's and the plan's.
- Then each event's in the ledger's order.

history-01 and history-02 pin that order, and it's written into O22.

**While it checks, the blanks are set aside** at values that read: 1x, participation from the cap, a post-money cap, a base with the pool, a repayment at 1x, and a plan that doesn't return. `readOcf`'s blanks are filled the same, so no blank makes a difference (O22 left how to 12c).

## How to check it by behavior

**Run the history tests:**

```bash
pnpm --filter spillpoint exec vitest run test/history.test.ts
```

190 tests:
- one block each for history-01, history-02 and its fixture
- each of history-03's 29 fixtures by name, six tests each
- three tests of `readOcfLedger` beside `readOcf`

**See your Dec 5 note answered:** Quillfern's table as of Dec 31, 2022, from case 12's package, read with its history:

```bash
cd packages/engine && node --input-type=module -e 'const { readOcfLedger, ledgerAsOf } = await import("./src/index.ts"); const { readdirSync, readFileSync } = await import("node:fs"); const dir = "../../cases/ocf-12-ledger/package"; const files = readdirSync(dir).sort().map((f) => ({ name: f, content: JSON.parse(readFileSync(dir + "/" + f, "utf8")) })); const r = readOcfLedger(files); const t = ledgerAsOf(r.ledger, "2022-12-31").capTable; console.log(r.ledger.events.length, "events;", t.positions.map((p) => `${p.holder} ${p.shares} ${p.security}`).join(", "), "; pool", t.unissuedPool.toFixed());'
```

It prints 22 events and the table after the Seed:
- A 6,000,000 and B 4,000,000 common, C 800,000 common
- C, D and E their options at $0.10, and D 300,000 at $0.40
- Seed Fund T 2,500,000 Seed and Angel S 260,416
- the pool 1,250,000

`readOcf` alone has only Dec 31, 2025.

**The whole CI sequence:** `pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference`, all passing (below).

## Assumptions added, each New (12c1)

In `docs/ASSUMPTIONS.md`:
- **O22: the blanks set aside while checking,** as above. Also:
  - the notes' order
  - which package object answers an export blank: a class, stakeholder or plan by its id; for a transaction, the one of the same type among those its event came from, the k-th for the k-th
- **O23, the edges no case has:**
  - a stakeholder that's neither an individual nor an institution has no kind
  - an `OPTION` with no ISO or NSO grant type has no kind
  - a plan with nothing to date its adoption by is adopted on the package's date
  - a warrant wholly exercised, cancelled or transferred before its expiry gets no cancel and no note
  - an older package's warrant exercise with a balance keeps the rest in the lot
  - a note's base that counts other convertibles is refused if any other SAFE or note is outstanding beside it at any point
- **O24: an exercise with several results** is an `exercise` for each, the second `<transaction>:2`, as a transfer's results are.
- **O25, three more choices:**
  - later closings of one round on one date are one `later_closing`
  - a conversion price adjustment of a series on the date it's first issued is refused as `conversion_price_not_issue_price` where it isn't the series' price
  - a series of its own whose rights differ from its round's is refused as `round_unclear`
- **O27: first by date.** Where `buildLedger` refuses an event read before a reading refusal, that's the refusal given. history-04 makes one exception: an event naming a security later retracted is the retraction's refusal. 12c1b does that.
- **O28: what the run-time check allows,** of the notes' differences, those that can still hold on the package's date:
  - plan stock back in a plan that returns it
  - a class with nothing outstanding
  - an issue price read from purchases

## What 12c1b has left

I ran history-04 to history-06 through `readOcfLedger` to see where the refusals stand. Nothing here tests them.
- **history-05:** all 67 already give what the case says: read with their event counts, refused by term, transaction and date, or `readOcf`'s refusal.
- **history-04:** 17 of 20 already match exactly in term, transaction, date and words. Three are left:
  - **`named-before-retraction`:** the ledger refuses tx-r1 first, so it's given as `ledger_refused`, where the case has `named_before_retraction` on the retraction.
  - **`outstanding-terms`:** the exit multiple's words say "2/1" where the case says "2".
  - **`plan-total-down`:** the words say "the 2021 Stock Plan shares reserved" where the case says "the 2021 Stock Plan's shares reserved".
- **history-06:** `readOcf` still reads all three, so this step's safety net catches them as `last_table_differs`. 12c1b's change to `readOcf` refuses them first, `quantities_dont_reconcile`.
- **The README section and the Later line.**
- **A warrant `readOcf` can't read, closed before the package's date:** the history should refuse it as `outstanding_terms`. No case has one.

## Checked

- **`pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference`:** all pass. The engine's own run is 4,688 tests, 190 of them new.
- **`readOcf` before and after,** on cases 11 and 12: equal, and every locked OCF case and fixture gives the same import.

## Open questions

1. **A series of its own whose rights differ from its round's:** O25 refuses it, and O27 gives it no term. I used `round_unclear`. Keep that, or give it a term of its own in 12c1b?
2. **Later closings of one round on one date** are one event here, its purchases each an issuance. One per issuance would follow answer 4 more literally. Which?
3. **An exercise with several results** is several events here, as a transfer's are, rather than refused. Agreed?

## Next

12c1b, the refusals, once this merges.
