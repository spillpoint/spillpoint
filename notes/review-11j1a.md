# Review: 11j1a (the record and Modeling apart)

Branch `11j1a-record-and-modeling-apart`, from main at `f6d9efb` (#158 merged).
- **11j1's first half,** as you chose when I asked where to split it: the record and Modeling apart, under today's tabs. 11j1b regroups the same pieces into the two parts.
- **The cases lock is on.** Nothing under `cases/` or `reference/` changes, and regenerating every case changes nothing.
- **No change to `.github/workflows/` or `.claude/`.**
- **The engine:** additions only, the issue order. Nothing 1.0 or 11h to 11i built changes.

## Your seven answers, in the plan

Written into `notes/plan-2.0.md`, in a block under "Changed before 11j" and where each lands (sections 3 and 6):
1. "Record it from its papers" is 11j2's: the series, terms and investors' names filled in, every number blank with the trial's beside it.
2. Modeling keeps its own date, with "Model from this date" on the Table (11l).
3. An earlier file's rounds after the event its payouts used stay in the record, flagged `worked_out_round`.
4. In 11j1 the record adds no worked-out round. "Add a round" is Modeling's. A worked-out round already there can be edited or removed.
5. The table beside the Ledger is the one after its last event, not as of today (11j1b's).
6. Modeling says where it starts, how many of the record's events come after, and offers to start after the last.
7. A holder's payout on Holders says it's Modeling's, at its date, naming any trial rounds (11l).

Also in the plan: section 6 says how 11j1 splits, and section 4's `modeling` gains `holders`, the holders only the trial rounds name (below).

## What changed

**The engine: the issue order** (`packages/engine/src/ledger.ts`, L24).
- **What:** each `buildLedger` table and `ledgerAsOf`'s result give `issueOrder`, the table's preferred series, SAFEs and notes, earliest issued first, as `readOcf` gives it. That's what a `start` event takes, so trial rounds on the record read R25's "issued before the series" as the record has it.
- **The order:** a starting table's own first, as given. Then by the date of the event that first issued each, an undated event taking the last date above it. On one date, a series before a SAFE or note (O14). Then the events' order, then the table's own. A transferred SAFE or note keeps its place.

**The page: the record and the trial rounds, held apart.**
- **The record** is what happened: a company's events, or a cap table entered directly or imported. **Trial rounds** are Modeling's: a company of their own whose first event is the record's cap table where Modeling starts, with the ledger's issue order, then the trials. Nothing done to a trial round changes the record.
- **The Rounds tab, on a company built from events,** has:
  - **"Where Modeling starts"** (answer 6): "Modeling starts after event 10, Series B Preferred, a priced round, the record's last event." When an earlier event is chosen it adds "The record has 2 events after it, which Modeling leaves out," with **"Start after the record's last event"**.
  - **Two buttons, "The record" and "Trial rounds (1)",** showing one list at a time.
  - **The record:** its events with today's editors. "Add an event" offers everything but "A priced round" (answer 4), with a line saying a round is tried in Modeling. Its worked-out rounds, Millrace's Seed, A and B, can still be edited or removed. The select is now "Modeling starts after", and the card it marks says "Modeling starts after this event."
  - **Trial rounds:** "Add a round" when there are none. Once there are, their first card is "The record's cap table", dated as the record's event, which says it's built by the record's events and links to "the record". It has no Edit button.
- **A cap table entered directly or imported** works as before: "Add a round" starts the trial rounds, and the starting table is edited on the Cap table tab. Its trial rounds' list is headed "Trial rounds".
- **When the record changes,** the trial rounds are built again on its new table, matched by id. Edit Millrace's Series B and the Series C tried after it moves with it.
- **"Edit the cap table directly"** keeps the record's cap table where Modeling starts, never a trial round's, and drops the trial rounds with the record's events.
- **On the record, a SAFE's or note's line** says it's outstanding "where Modeling starts", since a trial round after it may convert it.
- **The page's label** adds ", with 1 trial round".

**The file: version 8** (`apps/dashboard/src/file.ts`, C13).

```json
{
  "format": "spillpoint", "version": 8, "name": "...",
  "holders": [...], "events": [...],
  "modeling": {"from": {"after_event": "series_b"}, "holders": [...], "rounds": [...],
               "range": [...], "exit_date": "...", "carve_out": {...}, "payment_schedules": [...]},
  "view": {"exit_value": "...", "you": "..."}
}
```

- **The record** is `holders` and `events`, engine input as it stands. A cap table entered directly or imported is its one event, the `start` table, with the import's date and issue order in it. It's written as `buildRounds` writes a starting table, so it's byte for byte the same with trial rounds on it or without.
- **`modeling`:**
  - `from` says where Modeling starts.
  - `holders` lists the holders only the trial rounds name, a new investor say. This field is new to the plan.
  - `rounds` holds the trial rounds.
  - The sale's terms are here.
- **What isn't read yet:**
  - **`from` as of a date** is refused until Modeling has its own date (11l).
  - **The plan's `company`, `plan` and `documents`** are refused as unknown fields until 11j2 and 11k.
- **A problem says where it is:**
  - `file.events[0].cap_table…` in a starting table
  - `file.modeling.exit_date` in the sale's terms
  - "Its record" or "Its trial rounds" for events
- **Versions 1 to 7 open as they always have.**
  - A company's rounds are the record, with Modeling starting after the event its payouts used. Rounds after that event stay in the record (answer 3).
  - A cap table, with the date and issue order kept beside it, is the record.
  - Saved again, the file is version 8.

## Behavior that changed, and the tests that changed with it

1. **The record adds no priced round** (answer 4), so tests that added one to a company built from events now add it as a trial round:
   - **The two acceptance tests** (`acceptance.test.tsx`): the README's Series A and M5k's Series A are added with "Add a round" under Trial rounds. The numbers are the same: the README's three breakpoints, reasons and payouts at $20M and $60M to the cent, and M5k's note converting into 662,500 shares at $50M.
   - **`rounds-editor.test.tsx`:** "adds each type" no longer adds a priced round. The blank-fields test uses "Add a round". The two note-before-round tests try the note among the trial rounds, moved above the round.
2. **"Edit the cap table directly" isn't offered beside trial rounds on an import.** Before, it kept the table after the round as the one entered directly, which writes a trial round into the record. `add-a-round.test.tsx`'s test for it is now "never makes the trial round's table the record". It checks that the button is gone and that removing the round gives back the file saved before it.
3. **The record's select and tag** read "Modeling starts after". Updated in `rounds.test.tsx`, `rounds-editor.test.tsx` and `acceptance.test.tsx`.
4. **The record's at-sale lines** read "…isn't converted by any later round in the record, so it's outstanding where Modeling starts" and "…converts in event 6, after where Modeling starts (event 4), so it's outstanding there." Among the trial rounds they read as before.
5. **Saved files are version 8.** Tests that read `cap_table`, `cap_table_after_event` or `as_of` from a saved file now read the record or `modeling`. Tests that build an older file use the tests' own version 7 writer, `version7Text` in `test/payouts.ts`, since the page's writer writes version 8.

## How to check it by behavior

**The tests.** CI's commands all pass:
- `pnpm typecheck` and `pnpm build`
- `pnpm test`: the engine's 4,304, the fund's 2,115 (13 skipped, as before), the page's 859 and the fund page's 838
- `pnpm test:reference`: the reference's 139, every case regenerating unchanged (`generate.py --check`), and the fund reference's 125

What to read:
- **`apps/dashboard/test/modeling.test.tsx`** (new, 10 tests):
  - **A trial Series C on Millrace,** added, changed and removed: the saved record's holders and events are byte for byte the same each time. Once removed, the whole file is what was saved before it was added.
  - **Modeling's tables equal `buildCapTables`** on a `start` holding the record's table after the Series B and the ledger's issue order, worked out in the test from the engine alone. That start alone is the record's own table, and the payouts are the table after the trial. Opened again, it's the same file and the same payouts.
  - **When the record's Series B changes,** the trial is built again on it, and the payouts follow.
  - **Answer 4:** the record's types have no priced round, and Trial rounds' do. Millrace's Series B, a worked-out round, is removed after asking.
  - **Answer 6:** the card's words at event 10 and at event 8 ("The record has 2 events after it"). Adding an event after it counts up to 3. "Start after the record's last event" goes back to event 10, with the payouts as before. A trial round added after the Series A is a trial Series B, starting on Sep 30, 2023.
  - **Quillfern imported:** a trial Series B added and removed leaves the record's one event, dated Dec 31, 2025 with its issue order, byte for byte. There's no "Edit the cap table directly" beside it.
  - **Privacy:** a trial round typed and saved makes no request, puts nothing in the address and keeps nothing in browser storage. The built-page privacy test, unchanged, still passes on the new code.
- **`file.test.ts`, "version 8":**
  - **Versions 1 to 7** of Millrace, its rounds and its table, pay what Millrace's locked table pays. Saved as version 8, the rounds come back byte for byte, open to the same payouts, and save to the same file.
  - **Earlier choices kept:** a payouts event before the last, and a version 7 file with a round on an import (answer 3), whose round stays in the record with the same payouts.
  - **Every refusal.** Trial rounds opened with a holder of their own save back to the same file.
- **`saved-0.6.0.test.tsx`:** the two files the page saved at 0.6.0 give 0.6.0's breakpoints and payouts, save back as version 8 with their rounds as the record, and open again to the same.
- **`packages/engine/test/ledger.test.ts`, "the issue order":**
  - A SAFE transferred keeps its place, and one dated the Seed's day counts after it: `["safe-s", "seed", "safe-w"]`.
  - Every starting table's own order comes back as given.
  - On every round case, `buildCapTables` started from any ledger table with its issue order rebuilds the rest exactly: 148 starts.
- **No test uses today's date:** Modeling has none until 11l.

**On the page** (spillpoint.io once merged, or `pnpm --filter @spillpoint/dashboard dev`):
1. **Millrace, Rounds tab.** "Where Modeling starts" says event 10, the record's last. "The record" lists the ten events, and "Type of event" has no "A priced round".
2. **"Trial rounds", then "Add a round".** You get "1. The record's cap table, Mar 31, 2025" and "2. Series C Preferred", open. Add a holder, Fund Z, then fill in 2026-06-30, a $100,000,000 pre-money and Fund Z's $20,000,000. The payouts change, and the page says ", with 1 trial round".
3. **Save.** The file's `holders` and `events` are Millrace's own, and `modeling.rounds` has the Series C.
4. **"The record", then "Modeling starts after" set to 8. Series A.** The card says the record has 2 events after it, with the button. Click it, and it's back to event 10.
5. **Remove the trial Series C.** Ana gets $9.75M at $100M again, and Save writes what it wrote before the trial.
6. **Open a file saved before** (for example `apps/dashboard/test/fixtures/millrace-saved-0.6.0.json`). It pays as before, and Save writes version 8.

## Assumptions added

- **L24,** the issue order of a ledger's tables (above). New, for review.
- **P4,** the record and Modeling apart, with each rule above. New, for review. P3 gets two sentences pointing to it.
- **C13,** version 8.
- **What each P4 rule settles:**
  - **Trial rounds may hold any event "Add an event" offers,** as rounds on an import could before (open question 1).
  - **Modeling starts only after an event until 11l.** An earlier file starts after the event its payouts used.
  - **When the record changes,** the trial rounds are built again from what's typed, matched by id. A field typed in one shows as the engine reads it afterwards: "20M" becomes "20000000".
  - **A holder only a trial round names** keeps its id. If the record comes to list a holder with that id, the page's id from the same name, the trial round names the record's.
  - **While the record has a problem,** the trial rounds stay on its last good table.
  - **A record the engine's ledger won't read,** dates out of order say, still pays out as before, but "Add a round" says why it can't start trial rounds yet.

## Open questions

1. **Trial rounds hold any of today's events.** Section 3 calls them priced rounds, but an import's "Add a round" has always let a founder try a SAFE or a grant before the round, and the two M5k tests do.
   - **(a)** Keep any event.
   - **(b)** Priced rounds only, and SAFEs and notes are tried as the record's.

   I'd take (a): "a bridge SAFE, then the A" is a trial, and it never touches the record.
2. **No "Edit the cap table directly" beside trial rounds on an import.** It used to be how a founder made a modeled round their table once it closed. Until 11j2's "Record it from its papers", nothing does that: they edit the starting table by hand.
   - **(a)** As built.
   - **(b)** Keep it there until 11j2, saying it writes the trial round's numbers in as the record's.

   I'd take (a), for your answer 1's reason: a trial's numbers kept by mistake would make a wrong record look right.

## Next

11j1b, the two parts. The same pieces regroup into Cap table (the Ledger, with the table after its last event beside it, answer 5) and Modeling (Rounds, and Payouts with the sale's terms), labeled and opening as section 3 says, and the tests are renamed to match. I'm stopping here.
