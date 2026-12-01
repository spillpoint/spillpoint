# Review: 11j1b (the two parts)

Branch `11j1b-two-parts`, from main at `b549281` (#159 merged).
- **11j1's second half:** 11j1a's pieces regrouped into the page's two parts, as the plan's section 3 and section 6 list them.
- **No engine change.** Nothing in `packages/`, `reference/` or `cases/` changes. The cases lock is on.
- **No change to `.github/workflows/` or `.claude/`.**

## Your answers, and what's marked agreed

- **Your answers to 11j1a's questions,** in P4 and the plan's section 3:
  - Trial rounds hold any event "Add an event" offers. A bridge SAFE before the round is a trial too.
  - No "Edit the cap table directly" beside trial rounds on an import. Until 11j2, a closed round reaches the record only from its papers.
- **Marked agreed (your 11j1a review):** L24, the issue order of a ledger's tables; P4, the record and Modeling apart; C13's version 8.

## What changed

**The page in two parts** (`apps/dashboard/src/App.tsx`, P5):
- **At the top,** "Cap table" and "Modeling". Each part has its own tabs under it, and opens on the tab it was last on.
- **Cap table, Ledger: the record.**
  - The name of the cap table.
  - **A cap table entered directly or imported** is edited here, as the Cap table tab edited it before. With trial rounds on it, the note says "This is the cap table the company starts from, on Dec 31, 2025. The trial round in Modeling is built on it. Change it here and it's built again."
  - **A company's events** are listed with today's editors. "A priced round" still isn't among the event types (answer 4). The note above them says "The record is the company's 10 events, below, with the cap table after the last beside them. A round is tried in Modeling, never added here," with "Edit the cap table directly".
  - **The cap table after the record's last event** sits beside the events (answer 5): "The cap table after event 10, Series B Preferred, a priced round", as it stood on Mar 31, 2025. It sits beside them where the screen is 1,100 pixels wide or more, and under them otherwise. Where Modeling starts and trial rounds don't move it. A new event in the record does.
  - **A company's events that start from a cap table** (an earlier file saved after "Add a round") have both: that table edited at the top, and the events under it.
  - **Table and Holders** come in 11l, so the Ledger is the part's one tab for now.
- **Modeling, Rounds:**
  - **"Where Modeling starts"** (answer 6). On a company's events it has the "Modeling starts after" select, moved here from the record, with "Start after the record's last event" when there are events after it. On a cap table it says "Modeling starts from the record's cap table, imported as of Dec 31, 2025" or "…, entered directly."
  - **The line pointing to the sale's terms** moved here too: "…are on the Payouts tab, under Exit terms."
  - **The trial rounds,** with "Add a round". On a company's events, their first card links to the record on the Ledger. On a cap table, it says its table is "edited at the top of the Ledger".
- **Modeling, Payouts:** the payouts as before. After them come the sale's terms, the Exit terms card and the range, which were on the Cap table tab.
- **Getting around:**
  - **"Fix it"** opens the tab its field is on, then the field: a problem in the table goes to the Ledger, and one in the sale's terms stays on Payouts. A problem in the record's events goes to the Ledger, and one in the trial rounds to Rounds.
  - **"Exit terms"** on Rounds opens Payouts at the card.
  - **The arrow keys, Home and End** move along either row of tabs.
- **One list of events shows at a time,** the record's on the Ledger or the trial rounds' on Rounds. That keeps their fields' ids from clashing. The record's list is drawn afresh each time you come back to the Ledger, though which events are open is kept.

**Where a file opens** (section 3's table; P5):

| What's opened | Opens on |
|---|---|
| An example, a blank cap table or a blank company | Modeling, Payouts, as before |
| A file of version 1 to 7 | Modeling, Payouts, with the payouts it gives today |
| An import | Modeling, Payouts, after its review |
| An import used to add a round | Modeling, Rounds, as it opened on the Rounds tab before |
| A version 8 file saved since 11j1b | where it was saved |
| A version 8 file saved by 11j1a, with no part in its view | Modeling, Payouts, as it did (your instruction) |

**The file** (C13):
- A version 8 file's view now says where it was saved: `{"part": "modeling", "tab": "payouts", "exit_value": …, "you": …}`. The part is `cap_table` or `modeling`, and the tab is `ledger`, `rounds` or `payouts`.
- **Both or neither,** each checked against the other, with plain refusals.
- **A version 7 view with them is refused,** as any unknown field is.
- **The plan's table, amended:** it said a version 8 file with no part opens on the Ledger. Now a file with no part opens on Modeling, Payouts, as you said for 11j1a's files. A hand-written file without a view is treated the same.

## Tests

**The 11j1a tests, renamed to match:**
- **`modeling.test.tsx`:** the trial rounds on Modeling's Rounds tab, the record on the Ledger, and where Modeling starts chosen on Rounds.
- **`rounds.test.tsx`, `rounds-editor.test.tsx` and `acceptance.test.tsx`:** the record's events on the Ledger, and the trial rounds on Rounds.
- **`editor.test.tsx`, `exit-terms.test.tsx`, `save-open.test.tsx` and `add-a-round.test.tsx`:** the table on the Ledger, and the sale's terms and range on Payouts.
- **`round-conversions.test.tsx`:** the page's tabs, now two parts and three tabs.
- **`test/parts.ts`:** one helper, `openTab("Ledger" | "Rounds" | "Payouts")`, opens the part, then the tab, as a founder clicks them. `shown()` says which part and tab are showing.

**What changed in what they check:**
- **Millrace's Cap table tab** showed its table locked, from the rounds. Its Ledger shows the events and the table after the last, with no table fields to lock. `rounds.test.tsx`'s test says so.
- **"Shows how the payments are ordered"** (`editor.test.tsx`) edits Millrace's table directly first, since its record is its events.
- **The two "Fill this in" lines:** with the sale's date beside the payouts, a missing date is said twice on Payouts, at the top and beside the field. Two tests count both.
- **The keyboard tests** move along the two rows.

**New in `modeling.test.tsx`:**
- **Where each kind of file opens:**
  - every example and blank start
  - each version 1 to 7, rounds and table, on Modeling, Payouts, paying as before
  - both 0.6.0 fixtures
  - an import
  - a version 8 file saved on each of the three tabs, reopened there
- **A version 8 file saved by 11j1a:** two fixtures, saved with 11j1a's page before anything changed: Millrace with a trial Series C, and Quillfern as imported (`test/fixtures/README.md`).
  - Each opens on Modeling, Payouts, and pays what 11j1a paid at every breakpoint, to the cent (`results-11j1a.json`).
  - Saved again, each is the same file but for the part and tab now in its view.
  - Millrace's trial Series C is on Rounds, and its ten events are on the Ledger.
- **Answer 5:**
  - **Millrace's Ledger table** is the table after event 10, each holder's shares in each class as `buildCapTables` gives them.
  - **It stays put** when Modeling starts after the Series A and a round is tried there. A grant added to the record makes it the table after event 11.
  - **On Quillfern's import,** the Ledger has the table's editor and no second table.
- **Where Modeling starts on a cap table:** imported as of Dec 31, 2025, or entered directly.
- **Privacy:** a trial round typed and saved, moving between the parts and tabs too, makes no request, puts nothing in the address and keeps nothing in browser storage. The built-page privacy test, unchanged, passes on the new code.

**New elsewhere:**
- **`file.test.ts`:** the view's part and tab written and read on each tab. A file with neither reads as before. A part without a tab, a part or tab that isn't the page's, and a part on a version 7 file are each refused.
- **`add-a-round.test.tsx`:** an import used to add a round opens on Modeling, Rounds.

**CI's commands all pass locally:**
- `pnpm typecheck` and `pnpm build`
- `pnpm test`: the engine's 4,304, the fund's 2,115 (13 skipped, as before), the page's 879 (859 before) and the fund page's 838
- `pnpm test:reference`: the reference's 139, every case regenerating unchanged, and the fund reference's 125

## How to check it by behavior

On spillpoint.io once merged, or `pnpm --filter @spillpoint/dashboard dev`:
1. **Millrace opens on Modeling, Payouts,** at $100M, Ana getting $9.75M, as before. The Exit terms card and the range are below the breakpoints.
2. **Click "Cap table".** The Ledger has the name, the note with "Edit the cap table directly", the ten events, and beside them on a wide screen "The cap table after event 10, Series B Preferred, a priced round". "Type of event" has no "A priced round".
3. **Click "Modeling", then "Rounds".** "Where Modeling starts" says event 10, the record's last. Set "Modeling starts after" to 8. Series A: it says the record has 2 events after it, with the button, and the Ledger's table doesn't move. Click the button, and it's back to event 10.
4. **"Add a round" on Rounds.** The trial Series C opens under "1. The record's cap table". Its "the record" link goes to the Ledger.
5. **Save on the Rounds tab, move to the Ledger, and open the file.** It opens on Modeling, Rounds, where it was saved.
6. **Open `apps/dashboard/test/fixtures/millrace-saved-11j1a.json`.** It opens on Modeling, Payouts with Cobalt at $100M, its trial Series C on Rounds.
7. **Start from "A blank cap table",** type "lots" in a Common Stock cell on the Ledger, then go to Payouts and click "Fix it". It goes back to the Ledger, at that cell.

## Assumptions added

- **P5,** the page's two parts: what each tab holds, getting around, where a file opens, and the list shown only on its own tab. New, for review, but for where an 11j1a file opens, which is yours.
- **C13:** a version 8 view's part and tab.
- **Two choices P5 records:**
  - **The Ledger's table on a cap table entered directly or imported:** none beside the editor, since the table being edited is the table after the record's one event.
  - **The sale's terms come after the payouts** on Payouts, not before.

## Open questions

None of my own.

**For the release step (11o), not this one:** the root README still describes the page before 11j1a. It builds the cap table "on the Rounds tab", with priced rounds in the history. The release step updates both READMEs, as CLAUDE.md lists, so I've left it.

## Next

11j2, the Ledger's events: every event dated, the new events under "Add an event", a round as recorded, "Record it from its papers", the "Worth checking" list and the papers each event comes from. I'm stopping here.
