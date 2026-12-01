# Review: 11j2a (the Ledger reads a ledger)

Branch `11j2a-ledger-reads-a-ledger`, from main at `395c83f` (#160 merged).
- **11j2's first part of three,** as you chose when I asked where to split it:
  - **11j2a,** this one: the Ledger reads a ledger.
  - **11j2b:** the new events entered.
  - **11j2c:** a round as recorded, and "Record it from its papers".
- **No engine change** (your item 8): the page needed nothing new from it. Nothing under `cases/`, `reference/` or `packages/` changes, and the cases lock is on.
- **No change to `.github/workflows/` or `.claude/`.**
- **Marked agreed (your 11j1b review):** P5, the page's two parts, and C13's view part and tab.

## What changed

**The record is built by the engine's ledger** (`apps/dashboard/src/rounds.ts`, `recordTables` and `fromRecord`; P6). Until now `buildCapTables` built a company's rounds; now `buildLedger` builds the record. That gives its tables, what each event moved, and its warnings. Modeling's trial events are still built by `buildCapTables`.
- **The payouts list every holder the record names.** A ledger's table lists only holders who hold something (L21), and `buildCapTables` lists them all. So every earlier file pays exactly as it did, and a holder who holds nothing can still be you.
- **A grant beyond the plan's pool is recorded, not refused.** The pool goes to 0, with a warning (L4), as the ledger records it.
  - **Before:** on the record, `rounds-editor.test.tsx`'s "catches a move the rounds can't take" moved the Seed's grants before the Seed and got the rounds' refusal.
  - **Now:** the same click-through records the grant, with "Worth checking". The test is rewritten in place to say so.
  - **Modeling's trial events** still refuse a grant beyond the pool, as rounds do.
- **An earlier file's rounds the ledger won't read** still pay as they did (below).

**Version 8 reads a whole ledger** (`file.ts`, C13):
- a `company` and a `plan`, before and after `holders`
- each holder's `kind`
- the ledger's own events: `split`, `plan_increase`, `exercise`, `cancel`, `reprice`, `repurchase`, `transfer`, `end_convertible`, `amend_safe`, `recorded_round` and `later_closing`

All of it is kept exactly as given and written back as it came. A recorded price's places are what its check reads (L14), so the page never normalises a ledger's own events. `documents` comes with the papers, in 11j2b.

**On the Ledger:**
- **Each ledger event** has a title: "Stock split", "Plan reserve increased", "Exercised", "Seed Preferred, recorded as issued", and so on. It says what it moved, lot by lot, with the pool's change: "Employee E, lot opt-e1: less 50,000 Options ($0.10 strike), 0 after." Until 11j2b gives each its form, its Edit opens "This event's details can't be changed on the page yet. It can be moved or removed here."
- **"Worth checking"** heads the Ledger, above the events:
  - **The line** "These check what's entered. They aren't legal advice, and the company's counsel's records decide." comes from the engine's README.
  - **Every warning the ledger gives,** in its words, by event. Each event's name links to its card, and the warning shows on the card too.
  - **A recorded number within the price's rounding** is listed with the others, both numbers in the engine's words, and marked "Within the price's rounding".
  - **Millrace** now shows its three worked-out rounds and its two undated grant events there.
- **The rule codes** in the ledger's words ("(L1)") are left out, as the page leaves out R, E, C and X codes (`format.ts`'s `withoutCodes` learns L).

**Your item 6, the Ledger's top line,** on a cap table entered directly or imported:
- With no trial events it's as before: "At $9M, Founder A gets $4.63M."
- With trial events it says whose it is: "In Modeling, with its trial event, Series B Preferred: at $9M, Founder A gets …", with the trial's numbers. With several, they're named in order: "its 2 trial events, a SAFE and Series B Preferred".

**Your item 7, trial events without a round:**
- **Where:** Modeling's Rounds, with no trial events yet, has "Add a round" first. Beside it are "Or try another event first", a SAFE by default, and "Try it".
- **What it starts:** a trial SAFE, or grants, with no round, on the record's cap table where Modeling starts.

## How a refused event shows, and what the founder can do next

**On a ledger, or anything with a company record, plan, holder's kind or ledger event:**
- **What shows:**
  - The event's card says "This event has a problem, so the payouts can't update:" and the engine's words. For example: "2021-01-01 is before the company's incorporation on 2021-01-15".
  - Its field is marked, if the page has a form for it.
  - Payouts says "Your last change to the rounds has a problem, so these payouts are from before it." with "Fix it", which goes to the event. The payouts stay on the record as it was.
  - Save is refused until it's fixed.
- **What the founder can do:**
  - Change the field back, or to what the papers say.
  - Move the event, from its card, to where its date puts it.
  - Remove it.
  - Until 11j2b, a ledger event's own fields can't be changed on the page. Moving or removing it, or fixing the earlier event that left it nothing to act on, is the way.

**On an earlier file's rounds the ledger won't read** (dated out of order, say, which `buildCapTables` never checked):
- **What shows:**
  - The payouts still use them, as they did.
  - The refused event says "The ledger can't read this event yet:" and the engine's words, then "The payouts still use the events as they did, but nothing in them is checked until it's fixed."
  - "Worth checking" says "The ledger can't read the record yet, so nothing in it is checked: event 6, Seed Preferred, a priced round says why."
- **What the founder can do:** correct the date, or move the event where it belongs. Then the ledger reads it, and its warnings appear.

## Your item 1: the company, plan and holders' kind before 11k

**In 11j2a,** they come only from a file: a version 8 file carrying them, as ledger-01 does. Nothing on the page enters them yet.

**In 11j2b,** the Ledger gets them, each optional, as the ledger has them:
- a "Company" card: legal name, state, date of incorporation, authorized shares by class, par value
- an "Equity plan" card: its name, and whether cancelled and repurchased shares go back to it
- a kind beside each holder: person or organization

Before 11k's guided setup, that's how a founder enters them. Until then, the checks that need them (`no_authorized`, `over_authorized`, an event before incorporation) say nothing, and the rest check as they do now.

## Tests

**New, `apps/dashboard/test/ledger.test.tsx`** (8 tests):
- **Quillfern's ledger** (ledger-01), opened as a version 8 file:
  - its 18 events on the Ledger, the ledger's own among them, an exercise's two lines word for word
  - its two warnings in "Worth checking", in the engine's words, on their cards too, their links going to them
  - the table after event 18 beside them
  - the payouts on the ledger's last table, every holder listed
  - saved again: its company, holders, plan and events byte for byte, in the plan's key order
- **A refused event:** Employee C's stock dated before incorporation. Its card has the engine's words, and the payouts stay as they were. Fixed, it builds again.
- **Millrace's rounds dated out of order:** the payouts stay at $9.75M at $100M for Ana. The refused Seed says so, and "Worth checking" says nothing is checked.
- **The Ledger's top line:** on Quillfern's import, the record's own, then Modeling's, naming the trial Series B.
- **A trial SAFE added first, with no round.** The record stays byte for byte, and a round after it is added as usual. On a cap table entered directly, the offer sits beside "Add a round".
- **Privacy:** a ledger with a company, plan and holders' kinds makes no request, puts nothing in the address and keeps nothing in browser storage. The built-page privacy test, unchanged, passes on the new code.

**Changed:**
- **`rounds-editor.test.tsx`:** the grant beyond the pool, above.

**Unchanged and passing:**
- **Every earlier file and fixture pays as before:**
  - `file.test.ts`: versions 1 to 7, opened and saved as version 8
  - `saved-0.6.0.test.tsx`
  - `modeling.test.tsx`: the two 11j1a fixtures, to the cent against `results-11j1a.json`, and where each kind of file opens
- **The acceptance tests** still give the README's numbers.

**CI's commands all pass locally:**
- `pnpm typecheck` and `pnpm build`
- `pnpm test`: the engine's 4,304, the fund's 2,115 (13 skipped, as before), the page's 887 (879 before) and the fund page's 838
- `pnpm test:reference`: the reference's 139, every case regenerating unchanged, and the fund reference's 125

**Left for 11j2b and 11j2c,** as the split has them:
- "each new event type added from the page builds what `buildLedger` builds"
- "Record it from its papers" on a trial round and a trial SAFE

## How to check it by behavior

On spillpoint.io once merged, or `pnpm --filter @spillpoint/dashboard dev`:
1. **Millrace, Cap table, Ledger.** "Worth checking" lists the Seed, Series A and Series B as worked out from their terms, and the two undated grant events. Each link goes to its card.
2. **On Millrace's Ledger,** open event 5, "Options granted", and set its date to 2023-01-01. The Seed's card says the ledger can't read it, and "Worth checking" says nothing is checked. The payouts are unchanged. Set it back to 2021-10-01, and the warnings come back.
3. **Make ledger-01 a version 8 file.** Take `cases/ledger-01-quillfern/inputs.json` without `case` and `description`, with `"format": "spillpoint", "version": 8, "name": "Quillfern"` and `"modeling": {"from": {"after_event": "transfer_t_u"}, "holders": [], "rounds": [], "range": ["0", "100000000"]}`. Open it, then go to Cap table. There are 18 events, the split, the plan's reserve, exercises, a cancellation, a repricing, transfers and two rounds recorded as issued, with its two warnings at the top.
4. **Modeling, Rounds** on Millrace. Choose "SAFEs" under "Or try another event first" and click "Try it". A trial SAFE opens, with no round.
5. **Import Quillfern's export, then add a round in Modeling.** The Ledger's top line names the trial round.

## Assumptions added

- **P6,** the Ledger reads a ledger: everything above. New, for review, but for the trial events' start and the top line, which are yours.
- **C13:** a version 8 file's company, plan, holders' kind and ledger events.

## Open questions

1. **An earlier file's rounds the ledger won't read pay as before** (P6), with the refusal shown and nothing checked. Their dates out of order were never checked before.
   - **(a)** As built: they keep paying, and the Ledger says what to fix.
   - **(b)** Refuse them, as the ledger does any other record.

   I'd take (a): every earlier file keeps paying as before, and the founder sees why it isn't checked.

## Next

11j2b, the new events entered: a form for each ledger event, lots by id, the company, plan and holders' kind, every event's date asked, and the papers each event comes from, with the missing ones in "Worth checking". I'm stopping here.

## After your 11j2a review: one more commit

**Your answer:** (a). An earlier file's rounds the ledger won't read keep paying, and the Ledger says what to fix. It's recorded in P6.

**1. A SAFE's or note's line follows the ledger** (`roundsDraft.ts`'s `convertibles`, P6).
- **The bug:** `convertibles` counted only a priced round as converting. So ledger-01's SAFE said "isn't converted by any later round in the record", though the Seed recorded as issued converts it. The same went for ledger-04's two SAFEs, 14 of ledger-03's fixtures and ledger-05's safe-at-the-round-price.
- **Now:** a round as recorded converts the SAFEs and notes its conversions name (L13), and `end_convertible` ends the one it names (L11).
  - **Before where Modeling starts:** no line.
  - **After it:** the line names the event: "Angel S's SAFE converts in event 7, after where Modeling starts (event 6), so it's outstanding there", or "Angel's SAFE ends in event 3, …".
- **The same list** tells a priced round's form which SAFEs and notes are still outstanding before it, so that's right on a ledger too.

**2. Modeling's Rounds fits a phone** (`styles.css`).
- **The bug:** "Or try another event first" took the width of its longest option, and the page scrolled sideways, to 407 pixels on a 375-pixel screen.
- **Now:** its field shrinks to the row, and the select with it. "Add an event"'s row does the same.
- **Checked in the browser** at 375 and 320 pixels wide: no sideways scroll, with no trial events and with one. At 320 the select ends at 293 pixels.

**Tests,** in `ledger.test.tsx`:
- ledger-01's SAFE card has no outstanding line.
- With Modeling starting after the SAFE, it names event 7, the Seed.
- A SAFE ended by `end_convertible` has no line when Modeling starts after the ending. When Modeling starts before it, the line names event 3, "A SAFE ended".

`ledger.test.tsx`, `rounds-editor.test.tsx` and `acceptance.test.tsx` pass: 47 tests. I didn't run the whole suite again for this commit; CI on the PR will.

