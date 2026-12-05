# Review: 11n ("Export to OCF" on the page)

Branch `11n-export-to-ocf`, from main at `3e7a40f` (#173 merged).
- **One PR, not split.** The page's export, the engine's one addition it needs, and their tests.
- **The cases lock is on.** Nothing under `cases/` or `reference/` changes, and no table, warning or locked case.
- **No change to `.github/workflows/` or `.claude/`.**
- **Marked agreed (your 11m review):** O16 to O21, `writeOcf`, with RETIRE written only once a grant has expired (O20) and a note's exit multiple as its multiple over 1.

- **A second commit, from your review,** puts three more answers on the record's forms and writes the repricing's prices to the cent. It's the next section; the rest of the note is the first commit's, with your answers to its questions at the end.

## After your review: three more homes, and "$0.40"

**What changed:**
1. **Three more answers go on the record,** each on the form that already holds it, as the company's and holders' do (your answer 1):
   - **A stock issue's price paid,** on its line. "Written to its line on the Ledger." The balances and transfers that carry its price are answered with it, so they're no longer asked: answering Founder A's price on event 1 takes away "Founder A's 5,500,000 Common Stock left after the transfer" and "Trust V's 500,000 Common Stock, transferred to them".
   - **A cancellation's reason,** cancelled, expired or forfeited, on its event, as the Ledger's cancel form lists them. "Written to its event on the Ledger."
   - **A class's authorized shares,** on the Company card, a row of its "Shares authorized", where the Table's by-class row reads them. "Written to the Company card on the Ledger."
   - **How a number is written:** once it's whole, and it's left out when cleared. A half-typed price, "0.", shows its error under the field and isn't written, so the record never has a problem while it's typed.
   - **A pool's plan name stays in the file,** as you said: a plan record changes how the pool works (L4).
   - `ocf_answers` now holds none of these. 1.1.0 is the first release with it, so no saved file has them there.
2. **The repricing's prices to the cent:** "with its earlier one, $0.40" in the note, and "its exercise price was $0.40 a share before then." in the issuance's comments. It's `strikeInName`, as the engine's option class names write a strike.

**How to check it:**
- **On the page,** with Quillfern's export as of Aug 1, 2024 open:
  1. Type Founder A's price paid. The two questions above leave, and the count drops by three.
  2. On the Ledger, open event 1: its line's "Price paid ($ a share)" holds it.
  3. Choose Employee E's cancellation reason: event 9 has it.
- **Authorized shares** with a series' authorized shares left out of its round: answering "Series A Preferred: shares its charter authorizes" fills its "Authorized" on the Table's By class at once, and puts a row on the Company card.
- **The tests** (`ocf-export.test.tsx`, 15 now):
  - **Price paid:** the founder's price paid goes on event 1's line in the saved file, the balance and transfer aren't asked, a half-typed price isn't written, and the Ledger's line shows it.
  - **Reason:** a cancellation's reason goes on its event.
  - **Authorized shares:** Series A's go on the Company card, and the Table's by-class row shows them.
  - **What's kept:** the saved `ocf_answers` holds the other 8, no price paid among them.
  - **"$0.40":** in the page's note.
- **The engine's tests** have "$0.40" in the note and the comments.
- **Nothing scrolls sideways** at 320 or 375 with the reason's list, its longest choice "Forfeited, as when someone leaves before vesting", in the browser pane.

**One thing I noticed, not changed:** the Ledger's cancel form shows "Cancelled" when no reason is recorded: its list falls back to it (11j2b1). So the Ledger can show a reason the record doesn't hold, while the export asks for one. Should the form start on "Choose one" there, as 11l3's selects do?

## What changed in the first commit

**"Export to OCF" on the Table,** beside "Download as CSV" (`apps/dashboard/src/OcfExport.tsx`, `ocfExport.ts`; P18).
- **Where it opens:** below the Table's actions, for the record as of the Table's date. It waits while nothing is issued or reserved as of the date, as the CSV does.
- **What it carries:**
  - a line, "The export carries what OCF has fields for. What it has none for, and how it wrote what it did:"
  - `writeOcf`'s notes in the engine's own words, an event named as the Ledger names it ("Event 7, Options granted, has no date, …")
  - numbers rounded to OCF's 10 places folded into one line that opens to each, since there can be many: Millrace has 20
- **What OCF asks for,** each blank `writeOcf` lists as of the date, in plain words and grouped:
  - the company, holders, classes of stock, the plan, then each transaction under its event: "Event 1, Common Stock issued" over "Founder A's 3,000,000 Common Stock: the price paid a share"
  - what's left of a lot, and what a transfer or exercise gives, say so: "Founder A's 5,500,000 Common Stock left after the transfer", "Trust V's 500,000 Common Stock, transferred to them". Without that, the same stock reads as asked twice.
- **Nothing is filled in for the founder.** Each field starts blank, a list on "Choose one". Each kind of answer is checked:
  - a price is dollars, to at most 10 places
  - a seniority is a whole number
  - votes are a number
  - a conversion's rounding is down, to the nearest or up
  - a country is its two-letter code

  Anything else says why under its field, and isn't an answer.
- **An answer with a home in the record is written there,** as it's typed, as the Company card and Holders card write theirs:
  - the company's legal name, date of incorporation and state, to the Company card
  - a holder's kind, to the holder

  Each says "Written to the Company card on the Ledger." or "…to the holder on the Ledger." and stays in view while the export is open, showing what's on the record. Where the record has no state, the country's blank is asked as the state; a state that isn't a US state leaves the country to ask.
- **Every other answer is kept in the file,** in `ocf_answers` beside `company_documents` (C13): `[{"file", "id", "field", "value"}]`, each the blank it fills, its value as OCF writes it. The next export doesn't ask again, and no payout reads it.
- **A save drops an answer whose blank is no longer listed,** and keeps the rest in the order listed.
  - **"Listed" means at any event's date:** an export as of any other date lists what one as of the event before it does, so an answer given for an earlier date isn't dropped by a save while the Table shows a later one.
  - **A record the ledger won't read** (an earlier file's rounds) keeps every answer as it is.
- **`generated_at`** is the export's time, stamped by the page, never asked.
- **The download:** "Download the OCF package" waits until every blank is answered, with a count: "3 answers are left before the download."
  - **A problem in the record, or a change held:** "Export to OCF" says why and doesn't open, in Save's words: "Not exported: the record has a problem to fix first." and the engine's words. An open export says "The download waits:" the same, and its button waits.
- **The file:** `<name>-ocf-<date>.zip`, named as the CSV is. It holds the package's five files, stored entries at its top, each with its CRC-32 and the export's time. It's made in this browser and downloaded from memory: nothing leaves the browser.
- **A new Table date asks afresh:** the questions are the date's.

**The zip writer** (`zip.ts`'s `writeZip`), beside the page's reader: stored entries, uncompressed, which every unzip tool reads.

**The engine's one addition** (O21): each export note's `text`, the note in words, naming holders and classes as the record does and events by their ids. It's in 1.1.0's unreleased API; the README says so, and the shapes test pins it.

**The schema check's `--export`** (`scripts/ocf-schema-check.py`, local only): it checks one .zip the page downloaded against OCF 1.2.0's schemas, for your look at a few exports (the plan's "You validate a few exports").

## How to check it by behavior

**On the page,** with Millrace (the first visit's example, a company's events with no Company card and no holders' kinds):
1. Go to Cap table, then Table, and set "As of" to Mar 31, 2025, Millrace's last event. "Export to OCF" is beside "Download as CSV".
2. **Click it.** It lists:
   - **Millrace's notes, in the engine's words:**
     - its two undated grants, "Event 7, Options granted, has no date, so it's written on 2022-06-30, the date of the event above it."
     - its pool written as a plan
     - Series A's anti-dilution
     - Series B participating with no cap
     - "20 numbers are written rounded half up to OCF's 10 decimal places.", which opens to each: "The share price of Harbor Lane Ventures Fund I's Seed Preferred has more than OCF's 10 decimal places, …"
   - **Then 33 questions:**
     - the company's legal name, date of incorporation and state
     - each holder's kind
     - each class's authorized shares, votes a share and conversion's rounding
     - the plan's name
     - the founders' prices paid
     - each SAFE's seniority
     - the rounding of Series A's conversion price as the Series B round sets it
   - "33 answers are left before the download.", with the button greyed
3. **Type the legal name.** It goes on the Company card as you type, and the question stays where it is.
   - Choose a holder's kind: it's on the Ledger's Holders card too.
4. **Type "first" for a seniority.** "A whole number, 1 or more." shows under it, and the count doesn't move.
5. **Answer the rest,** then "Download the OCF package": `millrace-robotics-fictional-ocf-2025-03-31.zip` lands in Downloads. Unzip it: five `.ocf.json` files.
6. **Save, then open the saved file:** "Export to OCF" opens with every answer in place and the download ready.
7. **Give the Company card a date of incorporation after the first event.** The open export says "The download waits: the record has a problem to fix first…"; closed, "Export to OCF" says "Not exported: …" and doesn't open.
8. **Check an export against OCF's schemas:**

   ```bash
   python3 -I scripts/ocf-schema-check.py --export ~/Downloads/millrace-robotics-fictional-ocf-2025-03-31.zip
   ```

   Here it says "The export passes" on two packages the page's own code made (`ocfExport.ts`'s `packageOf` and `zipOf`), each answer typed as a founder would:
   - Quillfern as of Aug 1, 2024: 15 answers, 45 objects
   - Millrace as of Mar 31, 2025: 33 answers, 39 objects

**The tests** (`pnpm --filter @spillpoint/dashboard exec vitest run test/ocf-export.test.tsx test/zip.test.ts test/privacy.test.ts`):
- **Quillfern exported as of Aug 1, 2024** (`ocf-export.test.tsx`). Its 15 questions are in their groups and words, every field blank, and the repricing's note is in the engine's words.
  - **Answered and downloaded:** the zip, read back by `zip.ts`, holds the five files. `readOcf` on them leaves nothing to fill in, and gives the Table's rows, which are `ledgerAsOf`'s.
  - **The stamp:** `generated_at` is the time of the download.
- **The answers:**
  - saved, opened again and saved: byte for byte the same file
  - the second export asks nothing: every field answered, the download ready
  - an answer whose blank isn't listed is dropped by the next save
  - a malformed `ocf_answers` is refused in plain words
- **Millrace's notes on the first visit:**
  - an event named as the Ledger names it, mid-sentence: "Event 7, Options granted, has no date, …"
  - its 20 rounded numbers folded into one line that opens to each, a series' adjusted conversion price among them
- **Homes:** Angel S's kind and the company's state, both answered on the export, are on the holder and the Company card in the saved file, and nothing is kept in `ocf_answers`.
- **The download held:**
  - with one blank left: "1 answer is left", and clicking does nothing
  - with a half-typed seniority: its error shows
  - with a problem in the record: an incorporation date after the first event gives the engine's words, the button waits, and "Export to OCF" says "Not exported: …"
- **Questions:**
  - a new date asks afresh
  - a record with no Company card or kinds keeps every answer in the file (Millrace's questions read by `questionsFor` both ways)
- **The zip writer** (`zip.test.ts`): read back byte for byte; stored, with its CRC-32 and the date and time in the format's own fields; empty.
- **Privacy:**
  - the export test spies on `fetch` and `XMLHttpRequest`: nothing is sent, the address and its query and hash are unchanged, and browser storage is empty; the .zip is a blob
  - `privacy.test.ts` checks the built page's scripts hold the export, so its scans (no way to send anything, no storage, no address but the three links out) cover it
- **The engine** (`ocf-write.test.ts`): every note of every ledger, at each date, has its words; holders, classes and events are named as the record names them.
- **Nothing scrolls sideways at 320 or 375** in the browser pane, with Quillfern's export open, its questions answered and one wrong:
  - `scrollWidth` equals `clientWidth`
  - no element of the export runs past the window
  - closing returns focus to "Export to OCF"

## Assumptions added

- **P18 (New):** the export on the page, as above.
- **C13 (New):** `ocf_answers`.
- **O21:** each note's words.

## Your answers to the first commit's questions

1. **Other homes:** on the record's forms: a stock issue's price paid, a cancellation's reason, a class's authorized shares. A pool's plan name stays in the file. Done in the review's commit, above.
2. **A home answer starting a company record:** as built, as the card would, the export saying it's written there.
3. **Answered by date:** as built. An answer is kept while any event's date lists its blank.
4. **Times:** as built.

## CI

CI's commands, `pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference`, all pass with the review's commit:

| Suite | Tests |
|---|---|
| The engine | 4,466: 2 more than main, for the notes' words |
| The fund engine | 2,115, 13 skipped, as before |
| The page | 1,040: 19 more than main, 15 in `ocf-export.test.tsx` (3 from the review's commit), 3 in `zip.test.ts`, 1 in `privacy.test.ts` |
| The fund page | 838 |
| The reference | 139 |
| The fund reference | 125 |

The schema check (`scripts/ocf-schema-check.py`) is local, not in CI. Its round-trip run still passes on every package, now with the notes' words.
