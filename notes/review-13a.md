# Review: 13a (a class's price starts blank)

Branch `13a-blank-strikes`, from main at `c549430` (#191 merged, no other PR open). One page step, from the first outside user's report on Hacker News. **It goes live at spillpoint.io when it merges.**
- **The lock is on.** Nothing under `cases/`, `packages/` or `reference/` changes, so 1.2.0's tarball is still `a8a6d2ab…`.
- **No change to `.github/workflows/` or `.claude/`.**

## What changed

**1. An option class's strike, a warrant class's strike and a preferred series' original issue price start blank.** They were 0, 0 and 1. On a typed-in cap table each now does what P17 says of a blank in something just added:
- no error by the field until it's been left, then "New option class' strike price can't be blank."
- "Left to fill in: New option class' strike price." on the Ledger and on Payouts, and a save says the same
- the payouts held at before the change until it's typed

**2. A typed 0 is still a strike of 0.** The option strike's hint says "0 for RSUs." The hint pushed the option row out of line, so its fields now line up at the top, as the warrants' do.

**3. Files and imports keep their prices,** a 0 strike among them.

**4. A gap I found checking item 1: a typed-in or imported table with a trial round on it.** A blank there showed as a red error in the engine's words, `"" is not an exact number`, and Payouts said Modeling's trial events had the problem. A SAFE's blank amount already did this on main, and the three prices would have too. Now it's a blank like any other, named, and said to be the cap table's.
- **The Table and "Export to OCF" say so too.** Until now they gave the table from before the change without saying it was.

**Written down:** P17, both parts, New (13a).

## Every other number the page fills in

Everything the page's forms put in a new row or event. All of these stay; the last two are for you to decide.

| Where | What it fills in | Why it stays |
|---|---|---|
| A preferred series, and a round's new series | Preference of 1x, non-participating | The standard term, shown (your list) |
| A convertible note, typed in or in an event | Repaid at 1x | The standard term, shown (your list) |
| A carve-out's first recipient | 100% of it | Shown, and right for one recipient (your list). A second starts blank |
| A carve-out's first tier | From $0 | A carve-out starts at the first dollar. Its percentage is blank |
| Series that convert together | More than 50% | A plain majority, C4's default. It shows in the sentence once a series is ticked |
| A second note added to the same event | Its issue date, copied from the event's | A date rather than a number, but its interest runs from it. Someone typed it for the event, and it shows |
| **A new preferred series on a typed-in table** | **Paid first, ahead of the other series** | **There has to be some order, and "Who is paid first" says it in words. See question 1** |
| **"Type in a cap table" itself** | **Founder, with 10,000,000 common** | **It's how the start opens, not a new row. See question 2** |

- **Everything else starts blank:** shares, amounts, prices, caps, discounts, interest and dividend rates, percentages, pay-to-play ratios, split ratios, the plan's shares, and every number of an event recorded from its papers.
- **Some blanks mean something, and the field says so:** no shares, no discount, no cap on a note, no pool top-up, a conversion price equal to the issue price.
- **The $50M sale and the $0 to $100M range** are what's being looked at, not terms.
- **I looked only at this page,** not the fund's.

## How to check it

`pnpm --filter @spillpoint/dashboard dev`, then:

1. **The report.** "Type in a cap table". Give Founder 8,000,000, add a holder, and "Add an option class". The strike is blank, with "0 for RSUs." under it and no red. Give the new holder 2,000,000 options: the payouts don't move.
2. **Click into the strike and out again.** Its message shows.
3. **Type 0, and set the exit value to $1M:** the holder gets $200,000. **Type 1:** they get $0, since a share is worth $0.125.
4. **"Add a warrant class" and "Add a preferred series":** the line at the top names every blank, "what New warrant class buys" among them.
5. **With a trial round:** on Modeling, Rounds, "Add a round" and fill it in. Then add an option class on the Ledger. It behaves as in step 1.
6. **An old file:** open `apps/dashboard/test/fixtures/typed-in-saved-12e.json`, saved by main's page with all three left as filled in. Strikes of 0, an issue price of 1, and "At $50M you get $32M".

I went through 1 to 4 in the browser at desktop width, and the option row at 375 px: no sideways scroll and no console error. Steps 5 and 6 are checked by the tests.

## Tests

Everything CI runs passes here: 5,138 tests in the engine, 2,115 in the fund, 1,238 on the page and 838 on the fund page, and the reference's 283, with every locked case regenerating as it is. Packing the engine gives `a8a6d2abeceeaa5a9e1194ed2550e4f687aa06e0` again.

- **New, `blank-prices.test.tsx`, ten tests:** each of the three added and left blank, with its message, its name, the held payouts and the refused save, then filled in; all three at once; a table with a trial round on it; an imported table's Table and export; the report's numbers; a 0 strike saved and opened again; and the file saved before this step, which saves back byte for byte.
- **No earlier test relied on the old 0 or 1.** Each that adds a class already typed its price or never read it, so none changed.

## Open questions

1. **Should a new series on a typed-in table be paid first?** A trial round's new series ranks alongside the most senior one, "the most common" by its own hint. A typed-in series goes ahead of all the others. Nobody chose either, and they disagree. I'd make the typed-in one rank alongside too, in a step of its own.
2. **Should "Type in a cap table" start with 10,000,000 founder shares?** Nobody typed them, and they change the payouts once there's a second holder. If the cell were simply blank, blank means none there, and the page would say "At $50M you get $0". So it needs its own words, and I'd leave it until you've said what the start should show.
3. **Should a grant's strike on the Ledger and Rounds say "0 for RSUs." too?** It already starts blank. You asked for the option class's, so I left it.

## Seen and left alone

- **A SAFE added with no holder chosen lists its cap as "a field with no name":** "Left to fill in: a field with no name, SAFE 1's holder and Founder's SAFE amount." It's on main today, and choosing the holder fixes it. It also names Founder, who wasn't chosen: the page's stand-in for the holder shows.

## Next

Nothing. I haven't published or tagged.
