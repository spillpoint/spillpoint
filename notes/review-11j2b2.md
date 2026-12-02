# Review: 11j2b2 (the company, the plan, holders' kind and the papers)

Branch `11j2b2-company-plan-papers`, from main at `16b3b22` (#162 merged).
- **11j2b's second half,** as you chose: the Company and Equity plan cards, each holder's kind, and the papers each event comes from. 11j2c is next: a round as recorded, and "Record it from its papers".
- **No engine change** (your item 4). Nothing under `cases/`, `reference/` or `packages/` changes, and the cases lock is on.
- **No change to `.github/workflows/` or `.claude/`.**
- **Marked agreed (your 11j2b1 review):** P7, the ledger's events entered.

## What changed

All of it is on the Ledger, when the record is a company's events. Trial events in Modeling get none of it (P8).

**The Company card** (`apps/dashboard/src/RecordCards.tsx`; L1, L16), under Holders:
- **Its fields,** from the certificate of incorporation: legal name, state, date of incorporation, par value, and shares authorized by class. Each class is picked from the common stock and the series on the record's last table.
- **Closed, it's a summary:** "Not entered. Until it is, nothing checks the shares the charter authorizes or the date of incorporation." Once entered, it shows the name, "Incorporated in Delaware on Jan 15, 2021", the par value and "Authorized: 20,000,000 Common Stock". "Enter it" or "Edit" opens it.
- **Optional, field by field:**
  - Nothing is written until something is entered, and a field left blank is left out.
  - With every field cleared, there's no company record. "Remove the company's record" does the same, after asking.
- **Until it's entered, the checks that read it say nothing** (your item 1). With no company record, `no_authorized` is never given (L16, as the engine has it since 11h). With no date of incorporation, nothing is refused for coming before it (L1).
- **Once entered,** the checks give the engine's words. The legal name alone is a company record, so each class issued with no authorized shares gets `no_authorized`. Too few authorized gets `over_authorized`. A date of incorporation after an event refuses that event on its card: "2021-02-01 is before the company's incorporation on 2021-03-01".
- **Numbers as typed:** the field keeps what's typed, "$0.00001" or "20,000,000". The record gets the number as a ledger event's are (P7), "0.00001" and "20000000".

**The Equity plan card** (L4), under the Company card:
- **Its fields,** from the plan document: its name, and "Do cancelled grants and repurchased plan stock go back to the plan?", "Yes, they go back to the plan" or "No, they're retired".
- **Neither answer is preset.** Until it's answered, the question shows the engine's words: "Say whether cancelled grants and repurchased plan stock go back to the pool, from the plan document". Then a blank name says "The plan's name can't be blank."
- **Closed, not entered,** it says what that means: an option pool event sets the pool, and a grant can't be cancelled, nor plan stock repurchased, "whether their shares go back to the plan would be a guess".
- **Its id** is `plan`, or the file's. Its shares reserved are its events', the plan's reserve increased, as 11j2b1 enters them.

**A refusal on either card** marks its field with the engine's words, and the card opens to show it. The top of the events list says "The payouts can't update until this is fixed", and the payouts stay as they were, as for any event.

**Each holder's kind** (L20), on the record's Holders card, beside each name:
- **Choices:** "Not given", "A person" or "An organization". Not given, it's left out of the file.
- **A starting table's holders** get one too.

**The papers each event comes from** (answer 3; `apps/dashboard/src/papers.ts`):
- **On each of the record's events,** under its fields when it's open, "Its papers": the papers an event of its kind is usually recorded from. Each has "I have it" and a note.
  - **The lists** are our own general words, by the event's type, and for some by what it says. P8 lists them all. For example: an issue, "Stock purchase agreement" and "Board consent"; a cancellation, "Board consent", or "Grant notice" for an expiry and "Termination notice" for a forfeiture; a transfer of a SAFE, "Assignment".
  - **A starting table** lists none.
  - **A recorded round and a later closing** have papers too, though their own fields wait for 11j2c.
- **"Worth checking"** lists the papers not marked as had, under the line that these check what's entered and aren't legal advice. It's event by event: "Event 1, Common Stock issued: Stock purchase agreement, Board consent". Each event's link opens its form at its first unmarked paper. Marked, a paper leaves the list. These aren't the engine's warnings, and no payout or check changes.
- **"Worth checking" also says,** with no company record: "The company's record isn't entered, so nothing checks the shares its charter authorizes or its date of incorporation." Its "Enter it" goes to the Company card.
- **Moving and removing:** a paper's mark moves with its event, and goes when the event is removed.

**The file** (`file.ts`, C13): a version 8 file may carry `documents` after `events`.
- **What it holds:** the papers, keyed by event id, each `{"paper", "have", "note"}`, with the note only when there is one. It's written only when a paper is marked, in the events' order. Never a paper itself.
- **What's refused** as it opens, in plain words: a file whose `documents` names an event the record hasn't, lists a paper twice, or puts anything else in a paper (a file name, say).

**From the 11j2b1 review** (your item 3): a SAFE or note select with nothing chosen yet now says "Choose one", as a lot's does. That's a new "A SAFE amended", a new "A SAFE or note repaid or cancelled", and a transfer switched to "A SAFE or a note". "(not outstanding before this event)" is kept for an id the list hasn't, such as a SAFE ended before it's issued.

**Two fixes found on the way:**
- **A starting table's holders lost their kind** when the table was edited on the Ledger (11j2a's). They keep it now.
- **A transfer's new holder could be removed** from Holders while the transfer named them (11j2b1's). Now they're counted as named, as an issue's holder is.

**One thing to know:** the Company and Equity plan cards close when you go to another tab and come back, as the Ledger's lists are built again. An event's form stays open, as before. A card with a problem on it opens itself.

**Checked in the browser:**
- **On Millrace:** the company, its date and par value as typed, and "Add a class" with its shares blank, named.
- **A date of incorporation after Millrace's first event** refuses that event on its card. Set back, it builds again.
- **"Worth checking"** shows Millrace's ten events' papers under its warnings, with the company line.
- **Phone width:** at 375 pixels wide, the Company card with a class, the Equity plan card and an event's papers fit with no sideways scroll.

## Tests

**New, `apps/dashboard/test/record-cards.test.tsx`** (18):
- **Saved and opened again byte for byte,** on Millrace's Ledger: the company, its par value typed "$0.00001" and its common's authorized "40,000,000", the plan, two holders' kinds, and two papers, one had and one with only a note.
  - The file is `format, version, name, company, holders, plan, events, documents, modeling, view`, each as the ledger has it.
  - The events are as before, the last table is the same, and the payouts are unchanged.
  - Opened again, it opens on the Ledger with all of it shown, and saves byte for byte.
- **Removing:** a company's fields all cleared leaves no `company`. An event's papers move with it and go with it.
- **The checks that read the company** say nothing until it's entered, then give the engine's words: `no_authorized` once the legal name is in, `over_authorized` with too few authorized, each compared with `buildLedger` on the saved file. An event dated before incorporation is refused on its card in the engine's words, with the payouts as they were.
- **The plan's question** is not preset, and shows the engine's words until it's answered. Then a blank name is named.
- **A paper not marked as had** is in "Worth checking", under the line. Its link focuses the first paper's box, and once both are marked the event leaves the list. Quillfern's ledger lists its plan adoption's, a recorded round's, a transfer's and its cancellations' papers. Each type's list by what it says is checked too.
- **A SAFE or note not chosen yet** says "Choose one" on each of the three new events. One ended before it's issued is still marked.
- **A file's papers:** opened with them, and refused for an event it hasn't, a paper twice, a `have` that isn't true or false, and a field it doesn't read.
- **The two fixes:** a starting table's holder keeps their kind as the table is edited, and a transfer's new holder counts as named.

**Changed, `apps/dashboard/test/ledger.test.tsx`:**
- **The privacy test** also changes the company's legal name, the plan's name and a holder's kind, and marks a paper with a note on the exercise it types. It saves them, and nothing is sent anywhere, in the address or in browser storage.
- **Two clicks on a warning's link** now look among the warnings only, since the papers' list links to the same events.

**Unchanged and passing:**
- **Every earlier file pays as before:**
  - `file.test.ts`: versions 1 to 7
  - `saved-0.6.0.test.tsx`
  - the 11j1a fixtures, to the cent
  - Quillfern's ledger: its 18 events, two warnings and payouts, saved byte for byte
- **The acceptance tests** still give the README's numbers.
- **The built-page privacy test** passes on the new code.

**CI's commands all pass locally:**
- `pnpm typecheck` and `pnpm build`
- `pnpm test`: the engine's 4,304, the fund's 2,115 (13 skipped, as before), the page's 920 (902 before) and the fund page's 838
- `pnpm test:reference`: the reference's 139, every case regenerating unchanged, and the fund reference's 125

## How to check it by behavior

On spillpoint.io once merged, or `pnpm --filter @spillpoint/dashboard dev`:
1. **Millrace, Cap table, Ledger.** "Worth checking" lists, after its warnings, "Papers not marked as had", one line for each of its ten events, and says the company's record isn't entered.
2. **Click "Event 1, Common Stock issued"** there. Its form opens at "Its papers". Tick "Stock purchase agreement: I have it" and type a note. The line now names only "Board consent".
3. **The Company card** (below Holders), "Enter it". Type a legal name. "Worth checking" now says Common Stock and each series have no authorized shares recorded. "Add a class", Common Stock, 1,000,000: it says Common Stock's shares are more than its 1,000,000 authorized.
4. **Set the date of incorporation to 2021-03-01.** Event 1 says it's before the company's incorporation, and the payouts are unchanged. Set it to 2021-01-15.
5. **The Equity plan card,** "Enter it". The question shows the engine's words until you choose. Then type a name.
6. **Holders:** set Ana Ortiz to "A person". Save, open the file again, and everything is as you left it, on the Ledger.
7. **Add "A SAFE amended"** at the end: "SAFE amended" says "Choose one".

## Assumptions added

- **P8,** the company, the plan, holders' kind and the papers, entered: everything above, with every paper list. New, for review.
- **C13:** a version 8 file's `documents`, and the company's numbers written as typed without "$" and commas.

## Open questions

1. **The certificate of incorporation as a paper.** `documents` is keyed by event id, as the plan has it, and the company record isn't an event, so the Company card has no "I have it" of its own.
   - **(a)** As built: none until 11k, whose first step reads the certificate.
   - **(b)** A box on the Company card, kept in `documents` under `company`, with an event of that id refused.

   I'd take (a), and settle it with 11k's setup.
2. **How much "Worth checking" shows on a first visit.** On Millrace it now lists ten events' papers, under five warnings.
   - **(a)** As built: every line shown.
   - **(b)** The papers closed under "Papers not marked as had: 10 events", opened with a click.

   I'd take (a): knowing what's missing is what the list is for, and it's on the Ledger, not on Payouts, where a founder weighing a term sheet starts.

## Next

11j2c: `recorded_round` and `later_closing` entered, with the worked-out counts beside each, and "Record it from its papers" on any trial event. I'm stopping here.
