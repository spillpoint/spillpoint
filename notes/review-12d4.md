# Review: 12d4 (the example on the page)

Branch `12d4-example`, from main at `e7811bc` (#187 merged, no PR open). One page step before 12e. **It goes live at spillpoint.io when it merges.**
- **The lock is on.** Nothing under `cases/` or `packages/` changes. No cases label.
- **No change to `reference/`, `.github/workflows/` or `.claude/`.**

## What changed

**1. Millrace opens as recorded from its papers.** The page reads `cases/ledger-04-millrace-recorded`'s inputs as they are: every event dated, its company and plan entered, its three rounds as issued. The exit's terms and range are still `cases/millrace`'s. It still opens on Modeling, Payouts, as Ana Ortiz. The holders' names and the picker's name are the same.

**2. Its papers are all marked as had,** by the page and not in the case: the 23 its ten events usually come from, and its certificate of incorporation. So its Ledger says "Nothing to check."

**3. The line under its name is gone.** "Fictional example" stays.

**4. Two lists on the Ledger start closed, for every company.** Each shows one line with its count:
- "40 papers not marked as had" (Quillfern's, opened with its history). It counts papers, not events, the certificate among them.
- "8 differences within the rounding of the papers' prices" (Millrace's).

Click the line, or press Enter or Space on it, to open the list. "Worth checking" notes stay open above them. The guided setup's step 8 shows the same lists, so they start closed there too.

**5. The "Simple example" is gone from the list,** which now has Millrace and the two blank starts. Its case stays. The README and the docs never named it. The screenshots script had a shot of it, which I removed.

**Written down:** P8 and P19 for the two lists and P11 for the example, each New (12d4), with P6, P14, P17 and P20 brought in line. The README says Millrace is recorded from its papers, and that the papers are in a list you open. Its only pictures are the logo, so none shows the old example.

## Second commit, from the review

Both items are in. Item 2 touches only the two recorded events' lines: I compared the lines of all 298 events that the cases give a page, before and after, and only the 18 recorded rounds differ.

**6. An event's rounding differences are behind one closed line on its card,** "4 differences within the rounding of the papers' prices", after what the event did and just above "The cap table after it". It's the Ledger's list's wording. "Worth checking" notes stay open at the top. The guided setup doesn't show these cards, only the Ledger's list in step 8, so nothing changes there.

**7. A round as recorded, and a later closing, say what happened.** Millrace's Seed:

- $2,500,000 raised at $0.463515 a share.
- Harbor Lane Ventures Fund I invests $2,500,000 for 5,393,570 shares of Seed Preferred.
- Priya Shah's SAFE converts into 779,362 shares of Seed Preferred (from SAFEs).
- Marcus Lee's SAFE converts into 389,681 shares of Seed Preferred (from SAFEs).
- The pool is topped up by 3,191,337 shares, to 3,883,370 unissued.

Its Series B ends with "Series A Preferred's conversion price goes from $2.075472 to $1.824752."

What your words left open, each in P9:
- **The worked-out mark** sits under its purchase's line. The round's total isn't marked itself.
- **The total is the purchases' sum, each to the cent,** so it's what the lines add up to. An import's worked-out amounts run past the cent: on Millrace's own export, the exact sum would have shown a cent more than its two purchases.
- **Amounts show cents** only when they have them.
- **A round with no purchases,** which the ledger takes, says "Priced at $1.25 a share, with no new money."
- **A conversion price recorded within the rounding of the one before** gets no line, since it's no change (L14).

**Fixed on the way:** above the cap table after the last event, a later closing was named "undefined, a later closing". It now names its round's series, as its card did.

## The payouts, before and after

**The headline is the same:** "At $100M you get $9.75M", 9.8% of the proceeds for 12.9% of the company, and "You get nothing below $39.4M." Every share count is the same, and so is the pool, 5,101,136.

**At $100M,** before each payment is rounded down to the cent:

| Holder | Before | Now | Change |
|---|---|---|---|
| Ana Ortiz | $9,750,989.67 | $9,750,988.41 | −$1.26 |
| Dev Patel | $8,316,309.26 | $8,316,308.17 | −$1.09 |
| Lena Fischer | $1,606,429.81 | $1,606,429.58 | −$0.22 |
| Other employees | $5,648,547.41 | $5,648,546.54 | −$0.87 |
| Priya Shah | $1,381,736.51 | $1,381,736.33 | −$0.18 |
| Marcus Lee | $690,868.26 | $690,868.17 | −$0.09 |
| Harbor Lane Ventures Fund I | $16,227,060.38 | $16,227,060.10 | −$0.28 |
| Ridgeline Capital Fund III | $19,994,288.31 | $19,994,291.17 | +$2.86 |
| Cobalt Family Office LLC | $36,383,770.41 | $36,383,771.53 | +$1.12 |

Checked at every $1M from $0 to $300M, the largest change to anyone's payout is $5.90, Ridgeline's at $300M.

**The ten breakpoints,** in the same order and for the same reasons:

| # | Before | Now | Change |
|---|---|---|---|
| 1 | $19,999,999.79 | $20,000,003.02 | +$3.23 |
| 2 | $34,999,996.00 | $35,000,002.14 | +$6.14 |
| 3 | $39,424,995.32 | $39,425,002.62 | +$7.30 |
| 4 | $40,747,781.34 | $40,747,788.71 | +$7.37 |
| 5 | $42,364,524.56 | $42,364,532.01 | +$7.45 |
| 6 | $51,058,697.87 | $51,058,705.74 | +$7.87 |
| 7 | $55,913,661.49 | $55,913,668.11 | +$6.62 |
| 8 | $59,687,473.06 | $59,687,488.54 | **+$15.49** |
| 9 | $136,069,894.04 | $136,069,902.55 | +$8.51 |
| 10 | $206,396,062.86 | $206,396,070.44 | +$7.58 |

**The cause is the prices recorded to six places,** and nothing else: put only those prices into the old table, and it gives the ten new breakpoints exactly. Breakpoint 8, which I stopped to ask about, is where Seed Preferred converts: once common is worth its preference, 1.5 times its price, about $0.70 a share. Rounding that price by less than a millionth of a dollar moves what common must reach, for every share taking part.

## How to check it

`pnpm --filter @spillpoint/dashboard dev`, then:

1. **A fresh visit:** "At $100M you get $9.75M", with "Fictional example" and no line under the name. "Start from" lists Millrace, "A blank cap table" and "A blank company, built from its rounds".
2. **Cap table, Ledger:** "Nothing to check.", then one closed line, "8 differences within the rounding of the papers' prices". Tab to it and press Enter: Events 6, 8 and 10. Then those three cards: what each round did, and its own closed line with 4, 1 and 3 differences.
3. **Edit any event:** its papers are all ticked. Untick one, and "1 paper not marked as had" appears in "Worth checking".
4. **An export with its history:** open `apps/dashboard/test/fixtures/quillfern-macos.zip` with "Open a cap table export" and Use it. Its two notes are open, then "40 papers not marked as had", closed. Events 10 and 18 say what each round did, each worked-out amount marked, with its note open at the top and no line for rounding, since neither has any.
5. **An older file:** open `apps/dashboard/test/fixtures/millrace-saved-12d3.json`, the old example saved from main's page. It has its five notes and its old payouts, as before.

I looked at the fresh visit, the Ledger, the Table and Holders at 1280 px and 375 px, and at Quillfern's Ledger at both, opening each list from the keyboard. No sideways scroll and no console error from the page. For the second commit I looked at both companies' recorded rounds again at both widths, and opened a card's list with Enter.

## Tests

Everything CI runs passes here: 4,975 tests in the engine, 2,115 in the fund, 1,204 on the page and 838 on the fund page, and the reference's 283, with every locked case regenerating as it is. Nothing timed out.

- **New, `example.test.tsx`:** the example is ledger-04's inputs, pays what ledger-04's locked last table pays at every breakpoint, and has nothing to check, nothing unsaved and room for a trial round. The two lists are tested on Quillfern's and Millrace's exports, their counts worked out by hand from the history cases' events. Files saved from both old examples open as before, pay what they paid and save back byte for byte.
- **New in the second commit, `recorded-words.test.tsx`:** every line of Millrace's three rounds and Quillfern's two, the pools' numbers by hand from the plan's totals; where the closed line sits and that its notes are the Ledger's list's; Millrace's own export; a later closing; two purchases by one investor; a note's conversion; a round with no purchases. Four tests expected the old cards and now expect these: the second test pass's items 1 and 4, and the two in `ocf-history.test.tsx` that read a marked amount's line.
- **The keyboard** is checked as focus and a click in the tests, since the simulated browser has no Enter or Space on such a line. I pressed both in a real one.
- **Tests that need the worked-out Millrace** get it from `cases/` through `test/workedOut.ts`: 19 files, their own assertions unchanged but in two. Those are the second test pass's first item, whose list this step changes, and the first test pass's items 15 and 17, which tested the line that's gone.
- **New numbers** in the two files about the page as it opens, `app.test.tsx` and `curves-ui.test.tsx`: the breakpoints and payouts above. Nothing under `cases/`.

## Assumptions

**Agreed in your review, and marked so:**

- **P8, P19:** the two lists closed until opened, each with its count, in the guided setup's step 8 too. The papers' count is of papers, not events. "The company's record isn't entered" isn't in either list, so it stays open.
- **P11:** the example is ledger-04's inputs with `cases/millrace`'s exit, its papers marked as had by the page.

**New (12d4, second commit):**

- **P19:** an event's differences behind one closed line on its card.
- **P9:** what a recorded round's and a later closing's card says it did, with the choices listed above. P6 and P20 are brought in line.

## Open questions

None. You answered the first commit's: yes, the differences on the event cards close too (6 above).

## Next

12e, 1.2.0, only the release. I haven't started it.
