# Review: 11n2 (fixes from a second test pass: Millrace's rounds recorded from their papers)

Branch `11n2-test-pass-fixes`, from main at `c8bb6d9` (#174 merged).
- **One PR:** your nine items, a page step with two engine changes, items 5 and 9.
- **The cases lock is on.** Nothing under `cases/` changes, and every case regenerates unchanged.
  - **Item 9 changes the reference** (`reference/spillpoint_ref/ledger.py`) as you asked, with a test of its own.
  - **Item 5 doesn't touch it:** see the open question.
- **No change to `.github/workflows/` or `.claude/`.**
- **Marked agreed (your 11n review):** P18, with a stock issue's price paid, a cancellation's reason and a class's authorized shares on the record.

## What changed, item by item

Each is checked on Millrace's Ledger, with the Seed recorded from its papers at the prices its hints show ($0.463515, the SAFEs' series at $0.384930) and the counts spillpoint works out, as your test pass did.

1. **A difference within the rounding of a stated price.**
   - **In "Worth checking":** those notes sit under their own line, "Within the rounding of the papers' prices", after everything else. A line under it says: "The record matches its papers to the places they're written. Each of these differs from spillpoint's working only by the rounding of a price the papers state, so nothing needs doing."
   - **No count includes them:** with only those, the card still says "Nothing to check."
   - **On the event's card:** each reads as information, with a quiet "Within the price's rounding" tag in place of "Worth checking" and "The record matches its papers to the places they're written: nothing needs doing." at its end.
   - The engine's words and L14 are as they were.
2. **"From the term sheet, for the check"** opens by itself on a round recorded from its papers whose worked-out terms give a pre-money or a pool target, as the Seed's do.
   - **While the pool target is blank,** the implied pre-money says what it leaves out: "Its price implies $6,020,770, leaving out the pool's top-up while the option pool after the round is blank".
   - **Typed,** it's "Its price implies $7,500,002".
   - **A round recorded as issued from the start,** as Quillfern's are, keeps it closed.
3. **The option pool recorded from its papers** (event 4): its blanks are listed under "Left to fill in:", as 11l3 does: "the plan's name, whether cancelled grants go back to the pool and the plan's shares".
   - **Nothing shows as an alert,** and nothing as a field error until the field is left.
   - **The list updates as each is answered.** Once the plan's named, the engine's next objection is the plan's question. The page lists that the same way, wherever the record adopts the plan in an event.
   - **On the Equity plan card alone,** with no event adopting the plan, its question's words still show until it's answered, as you agreed in 11j2b2.
4. **Ids on the cards.**
   - **The Seed's lines** now read "Harbor Lane Ventures Fund I: plus 5,393,568 Seed Preferred, 5,393,568 after." and "Priya Shah's SAFE: less $300,000, $0 after."
   - **A lot the papers name still shows:** typed as "PS-1", the line reads "Harbor Lane Ventures Fund I, lot PS-1: …". The papers name a lot when some event in the record gives it as `lot` or `new_lot`; any other lot is spillpoint's.
   - **In the engine's words,** a SAFE or note named by its id is named as the page names one: "Noteholder N's note, $250,000, is still outstanding after this round", and "the amendment gives Angel S's SAFE, $100,000, a post-money cap …". An id the record doesn't have stays as it is.
5. **Possessives.** A name ending in s after a lowercase letter takes the apostrophe alone, in both the page's words and the engine's: "Other employees' grant of 1,100,000 options is 407,967 more than the pool had left". Every other name takes "'s".
   - **The engine:** one helper, `words.ts`'s `possessive`, used at all 83 places. It's internal, not in the API.
   - **The page:** one helper, `format.ts`'s `possessive`, used at all 84 places, `holders.ts`'s and `blankNames.ts`'s folded into it. `blankNames.ts` used a slightly different rule, any final "s"; it now has the one rule.
   - **No locked text changed:** all 4,466 engine tests passed on the change alone.
6. **Worth checking's links** open the event's form, as "Fix it" does, focused on the field the first of its notes that names one is about.
   - **The fields:** a recorded count, by its lot; the plan's new total, for the pool; an earlier series' recorded conversion price; the round's price, for its pre-money; a grant's shares, past the pool; an undated event's date. With none of those, its card is focused.
   - **Quillfern's Series A link** focuses "Seed Preferred's conversion price ($)".
   - **The Seed's rounding link** focuses Priya Shah's "Shares issued".
   - **No per-note links:** I tried one for each note too, but at 320 wide whole paragraphs read as links, so they're out.
7. **Dates in the engine's words** are written the page's way: "Jan 1, 2025 is before Mar 1, 2025, the date of event 18, Transferred, above it". That holds wherever the page already names events for ids, and in the export's notes ("written on Jun 30, 2022").
8. **A cancellation's reason** starts on "Not recorded" when the record has none. It's information, so it gives no error, and the hint says it changes no payout. A reason chosen is written to the record; choosing "Not recorded" again takes it out.
9. **The engine and the reference:** an earlier series' conversion price with no anti-dilution, recorded within the rounding of the one before, is no change, so there's no `conversion_price_without_anti_dilution`.
   - **The band** is L14's: half a unit in the recorded price's last written place, or half a cent when it's written to fewer than two places. So "$0.384930" recorded for $0.3849300316… is the same price.
   - **On the page:** recording Millrace's Series B from its papers, each earlier series' price typed as its hint shows, gives no such note.
   - **Outside the band,** the words are as before: "rising from $0.333333 to $0.333334".
   - **In L14.**

## How to check it by behavior

**On the page, with Millrace (the first visit):**
1. Go to Cap table, then Ledger, and on event 6, Seed Preferred, click "Record it from its papers".
   - **"From the term sheet, for the check"** is open.
   - **Type the price, $0.463515; the amount, $2,500,000; and the SAFEs' series' issue price, $0.384930.** Then type each "Shares issued" as its hint shows.
   - **Leave the pre-money and the pool target blank.** The pre-money's hint says it leaves out the pool's top-up. Type 18 for the target, and it says $7,500,002. Type $7,500,000 for the pre-money.
2. **Worth checking:**
   - The Seed's pool note is with the rest.
   - Under "Within the rounding of the papers' prices", at the end, are the two SAFEs' notes and the pre-money's.
   - Event 7 reads "Other employees' grant of 1,100,000 options …".
3. **On the Seed's card,** those three read "Within the price's rounding … nothing needs doing.", and the pool's "Worth checking". Its lines have no "lot seed:harbor_lane" and no "safe_priya".
4. **Click "Done"** on the Seed, then "Event 6, Seed Preferred, recorded as issued" under the rounding line. The form opens on Priya Shah's "Shares issued".
5. **Click "Record it from its papers" on event 4.** The card says "Left to fill in: the plan's name, whether cancelled grants go back to the pool and the plan's shares." with no alert. Name the plan, and the list drops it.
6. **Record event 10, Series B, from its papers,** typing every number as its hint shows. No note says a conversion price is recorded as falling or rising.
7. **On Quillfern** (ledger-01 opened as a file), open event 9, Cancelled. "Why" reads "Not recorded".
8. **At 320 and 375 wide** in the browser pane, with the Seed recorded and Worth checking's rounding notes and the Seed's card on screen:
   - `scrollWidth` equals `clientWidth`
   - no element of Worth checking or the cards runs past the window
   - no console errors

**The tests:**
- **Each item's** (`apps/dashboard/test/test-pass-2.test.tsx`, 13 tests), each on the flow above.
- **Item 3's** is in `setup-acceptance.test.tsx`, rewritten from 11k1c's message to the list, both on the Ledger and in step 3.
- **The engine:** in `packages/engine/test/ledger.test.ts`, item 9 within and outside the band, and item 5's "Other employees'" beside "Angel S's".
- **The reference:** `reference/tests/test_conversion_price_band.py`, item 9 on the same ledger.
- **The tests can fail:** with the engine's old exact comparison put back, item 9's page test and engine test fail.
- **Tests updated to the new words:**
  - the page's dates, and Angel S's SAFE named, where a test compared the engine's words as the page showed them (`holders`, `ledger`, `record-cards`, `ocf-export`)
  - Quillfern's Worth checking link focusing the field it's about (`ledger`)

## Assumptions

- **L14:** a conversion price recorded within the rounding of the one before is no change (New).
- **P19 (New):** the page's fixes, items 1 to 8, and your "as built, and why".

## Open questions

1. **The reference's possessives.** Item 5 changes the engine's words for a name ending in s, but not the reference's, which still writes "employees's". No case has such a name, and the fuzz's holders ("Holder 0", …) never end in s, so nothing compares the two today. Should the reference write it the same way, a cases step? Its words are what a case's expected warnings hold.
2. **Several notes on one event:** its link goes to the first note that names a field. Is that enough, or should each note link to its own field?
3. **Item 4's naming in the export's notes:** the export's "The SAFE SAFE-1 changed hands … the last with its id" keeps the id on purpose, since the id is what that note is about. As built.

## CI

CI's commands, `pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference`, all pass:

| Suite | Tests |
|---|---|
| The engine | 4,469: 3 more than main, item 9's two and item 5's one |
| The fund engine | 2,115, 13 skipped, as before |
| The page | 1,053: 13 more than main, in `test-pass-2.test.tsx`; item 3's in `setup-acceptance.test.tsx` rewritten |
| The fund page | 838 |
| The reference | 142: 3 more, `test_conversion_price_band.py` |
| The fund reference | 125 |

`reference/generate.py --check` gives "ok" for all 88 cases: every case regenerates unchanged.
