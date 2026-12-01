# Review: 11j0 (the record and the modeling, a plan change)

Branch `11j0-plan-record-and-modeling`, from main at `ebcc71f` (#157 merged).
- **The plan change only,** in `notes/plan-2.0.md`. Nothing is built. No engine, reference, page or case changes.
- **Also:** `docs/ASSUMPTIONS.md` marks 11i's last agreements, and `CLAUDE.md` gets its line.
- **The cases lock is on.** No change to `.github/workflows/` or `.claude/`.

## What changed in the plan

**A "Changed before 11j" note at the top,** as 11c2 has. It says the page has two parts of one page:
- **"Cap table,"** the record: only what happened, from the papers.
- **"Modeling":** trial rounds and Payouts, on the record as of a date, never in it.

It also says what 11c2's "recorded where it's modeled" becomes: "modeled in Modeling, recorded on the Ledger." A trial round is never written into the record, and when the round closes, the founder records it on the Ledger from its papers.

**Sections 1, 3, 4 and 6 to match, and the release notes:**
- **Section 1:** the worked-out round's row (a trial in Modeling; in a ledger only from an earlier file), and `ledgerAsOf`'s one addition.
- **Section 3:** the two parts. Modeling has its own date. A holder's payout is from Modeling. The SAFE view's "once the ledger comes". Two new subsections: "Modeling, on the record" and "The two parts, and where a file opens".
- **Section 4:** version 8 with `modeling` apart from the record, and how 7 becomes 8.
- **Section 6:** 11j split into 11j1 and 11j2. 11l and 11n are in the Cap table part, and 11l tests Modeling following its own date.

## Your four asks

**1. Written into the plan:** above.

**2. How Modeling builds on the record** (section 3, "Modeling, on the record"):
- **Where it starts:** the record as of Modeling's date, `ledgerAsOf(ledger, date)`: its cap table, grants past their expiry out, and its issue order. An earlier file starts after an event instead: the one its payouts used, or a table's `start`.
- **How it builds:** a `start` event holding that table and its issue order (R31), then the trial rounds, by price or pre-money (R32), built with `buildCapTables`. That's the path an import takes to "Add a round" today.
- **Where the trials live:** in the file's `modeling`, never in the ledger's events. A test holds every event byte for byte.
- **The engine needs one addition:** the issue order, on `ledgerAsOf`'s result and on each `buildLedger` table, as `readOcf` gives it (O14). It's additions only, and nothing 1.0 or 11h–11i built changes. The page has the rest: `capTableJson` writes a built table as engine input, and the `start` event and the round at a stated price exist.
- **Why an earlier file starts after an event, not on a date:** a record whose only event is undated, as a cap table entered directly is, has nothing dated on or before today (L2). As of today, Modeling would start from nothing. And the page today lets a founder choose which event's table the payouts use, so an earlier file's payouts can run on an event before its last.

**3. Labels, and where each kind of file opens** (section 3, "The two parts, and where a file opens"):
- **"Cap table":** "Ledger", "Table" and "Holders", with "Export to OCF" as a button there.
- **"Modeling":** "Rounds" and "Payouts".
- **Today's tabs move:** today's "Cap table" tab, the editor of a table entered directly, becomes the record's starting table on the Ledger. Its "Exit terms" card goes to Payouts.
- **Where each opens:**

  | What's opened | Opens on |
  |---|---|
  | A version 8 file | where it was saved, else Cap table, Ledger |
  | An earlier file with rounds | Modeling, Payouts, with the same payouts |
  | A cap table entered directly | Modeling, Payouts |
  | An import | Modeling, Payouts, after its review |
  | A new record from the papers (11k) | Cap table, Ledger |

  Each earlier kind opens where it does today, with the payouts it gives today.

**4. Where I'd split 11j** (section 6). Each half goes live on its own, and each stands alone:
- **11j1, the two parts and the file:**
  - the page in two parts with today's editors
  - version 8, every earlier version and import opening as above
  - the engine's issue order
  - **Tests:** payouts unchanged on every earlier file; a trial round leaving the record's events byte for byte; Modeling's tables equal to `buildCapTables` on the record's `start`; the privacy test.
- **11j2, the Ledger's events:**
  - every event dated, and the new events under "Add an event", a round as recorded among them
  - "Record it from its papers", if you agree to it
  - the "Worth checking" list
  - the papers each event comes from
  - the privacy test for the new fields

## Agreed, marked (Jordan, 11i review)

- **L14:** worked-out prices and amounts compared with the record's to 20 places, and a price written "a/b" as exact.
- **L23:** `over_authorized`'s count, whole or to two places.

## Open questions

1. **"Record it from its papers"** on a trial round.
   - **What it does:** opens a recorded round with the trial's series, terms and price filled in, every count blank, and the worked-out count beside each, never filled in (section 2).
   - **(a)** In 11j2. I'd take this: it's the step from a closed trial round to the record, and nothing of the trial's numbers lands in the record.
   - **(b)** Leave it out, so the two parts never meet.
2. **Modeling's date and the Table's.** The plan gives Modeling its own date, today by default, so viewing the record as of 2023 doesn't move the payouts.
   - **(a)** Separate, as written.
   - **(b)** Modeling follows the Table's date.

   I'd take (a), with a link from the Table, "Model from this date".
3. **An earlier file's rounds after the event its payouts used.**
   - **What happens, as you said:** an earlier file's rounds become the record. Rounds after that event, often a Series B being tried out, land in the record as worked-out rounds, flagged. The payouts don't change, since Modeling starts after the event they used.
   - **(a)** As written.
   - **(b)** Those later worked-out rounds become trial rounds in Modeling instead.

   I'd take (b) for them alone: they weren't what the payouts ran on, so they were never the company's record. But I've written (a), as you said.

## Next

Your review of the plan. Then 11j1. I'm stopping here.
