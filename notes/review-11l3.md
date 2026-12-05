# Review: 11l3 (fixes from a test pass of spillpoint.io)

Branch `11l3-test-pass-fixes`, from main at `c005cbf` (#171 merged).
- **A page step:** your 23 items, each below by its number.
- **The lock stays on:** nothing under `cases/`, `packages/engine` or `reference/` changes.
  - Where an engine message shows on the page, its words stay. The page only places it by its field, puts names for ids, or names the line it's about (item 7).
- **One change outside `apps/dashboard`:** item 23, in `apps/fund`, the chart's intro and its test.
- **No change to `.github/workflows/` or `.claude/`.**
- **Marked agreed (your 11l2 review):** P16, with your answers to the fix commit's two questions, and L25's `method`.
- **On the Later list** (ASSUMPTIONS): what you left out of this step, and the engine's words for a capped SAFE with no discount (your answer 2).

## What changed

### Errors and banners

**1. A new select starts unchosen** (`fields.tsx`, `roundsDraft.ts` `addEvent`, `draft.ts`, `RecordCards.tsx`).
- **Which:** every holder, class or series a new row or event names starts on "Choose one":
  - a trial round's investor (no longer Ana Ortiz), a purchase's investor
  - a grant's, an issue's, a SAFE's, a note's and a warrant's holder, and what a warrant buys
  - a split's class, a transfer's "To"
  - on the Ledger's cap table, a SAFE's and a note's holder, a new warrant class's "It buys"
  - a carve-out's recipients
  - the Company card's authorized class
- **One rule in the select itself:** a select whose value is blank always shows "Choose one", so it can't show a holder it hasn't chosen. That's the bug you hit: Alex Founder showing, the value blank.
- **Its blank is named by its line,** as its legend numbers it: "Holder 1 can't be blank.", "investor 1", "grant 1's options" until a holder is chosen.

**2. Blanks in something just added aren't errors yet** (`fields.tsx`, `roundsDraft.ts` `otherBlanks` and `standIn`, `draft.ts` `blanksAfter`).
- **By the field:** a blank shows once the field has been left. Any other message shows straight away, as before.
  - Which fields have been left is kept for the whole page, so a form closed and opened again, or a tab switched away from and back, still shows it.
- **Every blank, named:** the page finds each blank the engine needs, in any event, the record's or the trial events', the cap table's or the sale's terms'.
  - It fills each with a stand-in in a copy only it sees, and asks the engine again, as it did within one event since M4: a holder the record has, a lot or SAFE open before the event, a date no earlier than the events before it, 1 for a number.
- **While the only problems are blanks,** each banner says what's left, not that something has a problem, as a status, not an alert:
  - the event's card: "Left to fill in: investor 1, investor 1's investment in Series C Preferred and Series C Preferred's pre-money valuation. Until then, the payouts are from before this change."
  - Payouts: "Modeling's trial events aren't finished, so these payouts are from before your last change. Left to fill in: …" with "Finish it"
  - the Ledger's status line, the Table, Holders, step 8, a save
- **The payouts hold at before the change,** as before.
- **The authorized row** names its class: "Common Stock's shares authorized can't be blank." Before a class is chosen, "the class authorized" and "the shares authorized".
- **Checked:** a new trial round, carve-out, payment schedule, stock split, setup entry and authorized row.

**3. A setup step is "Entered" only once what's in it has no problem** (`Setup.tsx`).
- **"Not finished":** a step with something in it that has a problem, or comes after one the engine stopped at.
- **Your example:** a blank founder's stock reads "Not finished" until its holder and shares are filled in, then "Entered".

**4. The Payouts banner says where the change was** (`draft.ts` `where`, `App.tsx`).
- **The exit terms:** a problem in Exit values to explore, a carve-out or a payment schedule reads "Your last change to the exit terms, below, has a problem…".
- **The cap table:** only for the cap table.
- **Blanks in the exit terms** read "The exit terms, below, aren't finished, so these payouts are from before your last change." That's because a change elsewhere can make one: a note added on the Ledger asks for the sale's date.

**5. Exit values to explore** (`draft.ts`, `CapTableEditor.tsx`).
- **Under the field just changed:** From above To puts "The high end must be above the low end" under From.
- **In the exit box's words:** "lots" reads "Type an amount like 25000000, $25M or 2.5B."; "-5M" reads "The lowest exit value can't be below $0."
- **As the exit box shows amounts:** To shows "$300,000,000", with "$300M" under it. Open question 1.

**6. A ledger refusal from an edit is that edit's problem, said once** (`rounds.ts` `recordTables`, `refusalKey`; `App.tsx`).
- **Your example:** event 7 dated 2022-01-01 reads, by its date and on its card as an alert, "2022-01-01 is before 2022-06-30, the date of event 6, Seed Preferred, a priced round, above it: a ledger's events are in date order".
  - The payouts are from before it, and there's no "can't read" note anywhere.
  - Add −5 options: fix the date, and only the count's problem is left. Fix that, and it's gone.
- **The rule is the one the date of incorporation already had:** a refusal falls back to the rounds only for a file opened with it (11j2a), and keeps doing so through edits elsewhere.
- **The "can't read" note** names events as the Ledger does: "the date of event 5, Options granted, above it".
- **The papers list** names an event the engine hasn't built as its card does: "Event 11, Stock split", never "split".

**7. A count's error goes by its field** (`roundsDraft.ts` `locate`).
- **Your example:** −5 options shows by that grant's Options field, and on its card: "Other employees' options: share counts must be whole and not negative".
- **Where it applies:** any problem with one line of an event names the line this way, unless the engine's words already name its holder. Open question 2.

**8. The date help follows the part** (`RoundsEditor.tsx`).
- **On the Ledger:** a record's event keeps the Ledger's help ("From its papers. A ledger keeps its events in date order…") whether or not the ledger built it.
- **In Modeling:** a trial event's is Modeling's.

**9. The Company card's copy** (`RecordCards.tsx`): "From the certificate of incorporation. No payout reads it: the checks and the export do. Every event must be dated on or after the date of incorporation, so a date of incorporation after one stops the payouts until it's fixed."

**10. A stock split that can't run says so first** (`otherBlanks`'s `then`).
- **Behind the blanks:** where the engine's ledger, past an event's blanks, refuses the event as a whole, that refusal is its problem, said first at the top of its card as it's added.
- **On Millrace:** "Common Stock can't be split with options outstanding, preferred stock outstanding and shares reserved under the plan: how they'd adjust in the split isn't modeled". Its blank fields wait until they're left. L10 stands.
- **Only the ledger's own refusal of a whole event** counts here. A stand-in could cause another kind: a $1 pre-money did, in a test, before this was narrowed.

### Payouts

**11. The exit box past To** (`ExitSlider.tsx`): "Type an amount between $0 and $300M. The top is set in Exit values to explore, below: change it there to go higher." The link goes to To; below From, to From, "to go lower".

**12. A $0 exit** (`PayoutTable.tsx`, `FounderView.tsx`): every share of the proceeds is a dash, each holder's, the left-over's and the Total's. The headline's line reads "That's — of the proceeds, for 12.9% of the company…". Share of the company is unchanged.

**13. A schedule that doesn't add up to the exit value** (`PaymentsView.tsx`).
- **The note:** "Its payments come to $110,000,000, $26,000,000 less than the $136,000,000 exit value. The takes below are on the payments, $110,000,000 if every one is paid. The headline, the slider, the curves and who gets what above are on the $136,000,000 exit value."
- **Not an error** (X8). It's gone when they agree.

**14. The chart's marks** (`PayoffChart.tsx`): the line under the chart starts "A filled number marks a breakpoint where Ana Ortiz's payout bends or jumps; a hollow one, where only others' payouts do."

### First look

**15. Millrace's line,** under its name: "A made-up company: its "Worth checking" notes and unmarked papers are there to show what the checks look for." Only on a made-up example with a record.

**16. A blank start opens on Cap table, Ledger:** "A blank cap table", and "A blank company, built from its rounds" too. Open question 3.

**17. The headline on a phone's first screen** (`styles.css`, under 640px).
- **Set tighter:** the masthead, the notice, the example's name and the tabs, and "Start from" beside its select. The headline is a size down. Nothing is hidden.
- **At 390 × 844,** in the browser pane: the headline was at 862 to 948px. It's now at 782 to 816px, with the item 15 line added above it, and nothing scrolls sideways.

**18. The Ledger's badge says why:**
- "Not in the Table as of Jan 1, 2023: it's dated after then"
- for an event with no date: "…: it has no date, and comes after the last event dated by then"

**19. Trial events are numbered from 1** (`RoundsView.tsx`).
- **"The payouts use the cap table after"** lists "The cap table it starts from", unnumbered, then "1. Series C Preferred, a priced round (the last event)".
- **Elsewhere:** the cards, "Remove event 1, …" and "Not built yet… event 1, …" are numbered the same way.
- **The record's events** are numbered as before.

### Words

**20. People aren't "it"** (labels, hints and the page's own lines; engine messages untouched).
- **The pro-rata box:** "Under their pro-rata right", its hint: "Only for an investor whose papers give them a pro-rata right: spillpoint works out the entitlement for anyone marked. No more than that entitlement; enter anything above it as a second, ordinary line."
- **The rest:**
  - pay-to-play's labels and lines ("each in proportion to what they hold", "keeps their preferred")
  - the pro-rata line ("their 28.7% of the company… They take…")
  - "Named in an event, so they can't be removed until they're taken out of it."
  - "Remove Ana Ortiz? Their 5,500,000 shares go too." (a class's stay "Its")

**21. In plain words:**
- **The lot's hint:** "If the papers give none, leave it blank: spillpoint names it after this event and the holder." (the investor, the new holder, the SAFE or note, where it's theirs).
- **The Ledger's line:** "The record is the company's 10 events, below, and the cap table after the last of them."; for one, "The record is the company's one event, below, and the cap table after it."

**22.** "with your changes Not saved": a space before the tag.

**23.** The fund page: "NAV marks the fund's net asset value on the distribution date (D)".

**Checked in the browser** (the dev server, Millrace and the papers start):
- items 1 to 7, 10 to 13 and 17
- the phone at 390 × 844, with no sideways scroll
- **Fixed after looking:** "Start from" wrapped onto two lines beside its select on a phone. It's one line now.

## Tests

**New, `test/test-pass.test.tsx`** (20), one or more for each item no earlier file covers:
- 1, a founder's stock added before its holder
- 2, a payment schedule and the authorized row
- 3, 4, 5, 6's papers list, 8, 9 and 10
- 12, 13, 14, 15
- 17, the phone rules in the stylesheet: jsdom lays nothing out, so the measurements above are the browser's
- 18's undated event, 19's select, 20's hint, 21, 22

**Changed, where a text changed or a new row now needs its holder chosen:**
- `rounds-editor` (items 1, 2, 7, 16, 19, 20)
- `editor` (1, 2, 16, 20)
- `ledger` (1; item 6 in two tests: a file opened with a refused event, and an edit that causes one, with item 7)
- `modeling`, `add-a-round`, `round-conversions`, `record-trial` (19, 16, 1)
- `record-cards` and `setup` (1, 2)
- `setup-acceptance`: Quillfern's papers through all eight steps, still ledger-01's 18 tables and two warnings
- `table-as-of` (2, 7, 18)
- `recorded-round`, `record-worked-out`, `acceptance` (2, 4)
- `rounds`, `rounds-draft` (21, 7, 1)
- `app` (11), `cents`, `exit-terms` (13)
- the fund page's `chart` (23)

**Unchanged and passing:** every earlier file pays as before, the acceptance tests give the README's numbers, and the privacy tests send nothing.

**CI's commands all pass locally**, with git status clean of anything but this step after:
- `pnpm install`, `pnpm typecheck` and `pnpm build`
- `pnpm test`: the engine's 4,328 (as before), the fund's 2,115 (13 skipped, as before), the page's 1,017 (996 before) and the fund page's 838
- `pnpm test:reference`: the reference's 139, every case regenerating unchanged, and the fund reference's 125

## How to check it by behavior

On spillpoint.io once merged, or `pnpm --filter @spillpoint/dashboard dev`, on Millrace:
1. **Modeling, Rounds, "Add a round":**
   - The investor is "Choose one", with no red until you leave a field.
   - The card and Payouts say "Left to fill in:" with all three blanks.
   - "The payouts use the cap table after" starts unnumbered.
2. **Ledger, event 7's Edit:**
   - Date it 2022-01-01: one problem, by the date, naming event 6. Payouts are from before.
   - Then −5 options and clear the date: the count's problem, by the field, "Other employees' options: …".
3. **Ledger, "A stock split", "Add it at the end":** the L10 reason at the top. "Worth checking" lists "Event 11, Stock split".
4. **Payouts, Exit values to explore:**
   - From "400M": the message under From, and the banner says the exit terms.
   - From "-5M", then "lots".
5. **Payouts, the exit box:** "1.5b", then the link. "0": dashes.
6. **Payouts, "Add a payment schedule":** 100M and 10M, then the exit box at 136M. The note.
7. **"Start from your company's papers," step 2:** "Add a founder's stock" then "Add a holder" Alex Founder. "Choose one", "Not finished"; then pick and fill: "Entered".
8. **The Company card, "Add a class":** pick Common Stock and leave the shares: "Common Stock's shares authorized can't be blank."
9. **On a phone, or the pane at 390 × 844:** the headline on the first screen.
10. **"A blank cap table":** opens on the Ledger.

## Assumptions added

- **P17:** this step's page rules, items 1 to 23. New, for review.
- **P6:** the fallback to the rounds is now only for a file opened with the refusal (item 6).
- **P16 and L25's `method`:** marked agreed.
- **Later:** your five items left out of this step, and the engine's words for a capped SAFE with no discount.

## Open questions

1. **To's amount, item 5.** You wrote "show it as the exit box shows amounts ($300M)". The exit box shows "$100,000,000", so I followed it: To shows "$300,000,000", with "$300M" in the hint under it, exact always. Say if you want the short form in the field. It would be exact only where three digits are: $137.5M reads "$138M" short, so the field would show the full amount there.
2. **Naming the line, item 7.** It applies to any problem with one line of an event, not only a count. "Harbor Lane Ventures Fund I's investment in Seed Preferred: "a lot" is not an exact number…" is said so too. Say if you'd keep it to counts.
3. **"A blank company, built from its rounds," item 16,** opens on the Ledger too, by the same reasoning: it's entered there. Say if it should stay on Payouts.
4. **Every class select starts unchosen, item 1,** even with one choice: a split's class on a company with only Common Stock, a warrant's "It buys". Say if one with a single choice should start on it.
5. **A blank the page can't stand in for ends the list there.** A founder's stock added before any holder lists "holder 1" alone: with no holder yet, nothing can stand in, so the engine isn't asked past it. Once there's a holder, the list is whole.

## After your review

A second commit on the same branch: the two things from your review, and your answers.

**1. Notes from before a held change** (`App.tsx` `heldEvents`, `WorthChecking.tsx`; P17).
- **The bug:** while the record's last change is held, its notes come from the last build, before the change. Event 7 dated 2022-01-01 kept "This event has no date…" on its card, beside a date field with a date in it.
- **Now, while a change is held:**
  - The events it changed keep their own notes off their cards. They're the events whose entry differs from the last build's, so a change that makes another event's problem still hides only the changed event's notes.
  - "Worth checking" says at its top: "These are from the record as it was before your last change, which has a problem to fix first. They're checked again once it's fixed." Where the change is only blanks: "…which isn't finished. They're checked again once it is."
  - Its list is still the last build's, under that line.
- **Once the change builds,** the notes are the new build's, as before. Event 7 dated Jul 15, 2022 has no note. Cleared again, its no-date note is back.

**2. The phone headline** (`App.tsx` `useNarrow`, `firstVisit.ts`, `styles.css`; P17).
- **Under 640px, on Payouts:** the notice ("The charter and the signed documents govern…") comes right after the payouts card, in full.
  - It's one notice on the page, moved, never two copies.
  - On every other tab it stays at the top.
  - The page reads a phone's width with `matchMedia`, the stylesheet's own 640px.
- **The start buttons' lines,** under 640px, are a line each, still saying which file to bring and that nothing leaves the browser:
  - "Carta's OCX report or an OCF export, never uploaded."
  - "A step at a time. Nothing leaves this browser."
  - The full lines stay on wider screens.
- **Tighter:** the gap around "or", Millrace's line under its name (0.75rem), and the tabs. Nothing leaves the page.
- **Measured in the browser pane, Millrace on Payouts:**
  - **390 × 844:** the headline's top is at 575px (784 before this commit), its bottom at 609. The notice follows the payouts card at 752.
  - **375 × 667:** the top is at 575px, the headline two lines to 642, inside the window.
  - **320 wide:** nothing scrolls sideways, on Payouts, the Ledger, the Table, Holders or Rounds.

**Your answers to the five questions,** all as built, written into P17:
1. **To** shows the full amount, "$300,000,000", with "$300M" under it: a field shows what it holds, exactly.
2. **Naming the line** applies to any problem with one line of an event.
3. **"A blank company, built from its rounds"** opens on the Ledger too.
4. **A class select with one choice** starts on "Choose one" too: one rule.
5. **"holder 1" alone,** before any holder exists, is fine: the step's "Add a holder" is beside it.

**Tests for this commit** (`test-pass.test.tsx`, 4 new, 1 changed):
- **Event 7's held change:**
  - its no-date note off its card while held, and Worth checking's line, with the list still there
  - built again, no note and no line
  - undated again, the new build's note
- **Worth checking's line** for a change that's only blanks.
- **A phone's width,** `matchMedia` given as a phone's:
  - one notice, right after the payouts card on Payouts, in full, and before the workspace on the Ledger
  - the short start lines
- **The short lines' words.**
- **Changed:** the phone rules in the stylesheet, with this commit's.

**CI's commands all pass locally after this commit,** git status clean after:
- `pnpm typecheck` and `pnpm build`
- `pnpm test`: the engine's 4,328, the fund's 2,115 (13 skipped), the page's 1,021 (1,017 before it) and the fund page's 838
- `pnpm test:reference`: the reference's 139 and the fund reference's 125

## What's next

11m, `writeOcf`, after this merges. I'm stopping here.
