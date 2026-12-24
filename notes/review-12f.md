# Review: 12f (what's reserved for common, and two choices in "Start from")

Branch `12f-reserved-for-common`, from main at `82aaa47` (#188 merged, no PR open). One page step before 12e. **It goes live at spillpoint.io when it merges.**
- **The lock is on.** Nothing under `cases/` or `packages/` changes. No cases label.
- **No change to `reference/`, `.github/workflows/` or `.claude/`.**

## What changed

**1. The Table's "By class" says what's reserved for common.** It's one line under the table, closed to start. Millrace's, opened:

> What's reserved for common: 31,871,174 shares
> - Seed Preferred, if it converts: 5,393,570
> - Seed Preferred (from SAFEs), if it converts: 1,169,043
> - Series A Preferred, if it converts: 6,576,236. Its 5,781,817 shares convert at 1.1374 common each, since its conversion price fell from $2.075472 to $1.824752.
> - Series B Preferred, if it converts: 9,241,189
> - Options granted: 4,390,000
> - The unissued option pool: 5,101,136

- **The guided setup's step 8 shows it too,** since it draws the same table.
- **The footnote** now says of common's Reserved only "what could become common, rounded up to a whole share".
- **The CSV is unchanged.**

**2. "A blank company, built from its rounds" is gone from "Start from".** I checked first whether it did anything the papers' start can't once the setup is closed. It doesn't:
- I built the README's example on both starts, with the setup closed: founder's stock with no date, a 10% option pool, a SAFE and a trial Series A. The two saved files differ only in ids, which the page never shows, and give the same payouts.
- The Ledger offers the same events on both.
- What's different is what you asked for: the papers' start has no founder in it, so there's nothing to pay out or model until stock is entered.

**3. "A blank cap table" is now "Type in a cap table".** It opens as it did. The line under the masthead still says "Your own cap table, started blank".

**Written down:** P15 for the list and P11 for the picker, each New (12f), with P5 and P17 brought in line. The root README has both changes. SPEC and the engine's README never named either start: their "a company built from its rounds" is the engine's input. So neither changes, and the engine's couldn't anyway, being under `packages/`.

**Also:** three shots in the screenshots script started from the choice that's gone. They'd been out of date since 11j, when "Add a round" replaced the clicks they made. They work again. No picture under `notes/` changes.

## A split never changes a series' price on the Ledger

You asked for a split's wording, and it's built, but it can't come from a split on the Ledger: the engine refuses a split of common with preferred outstanding (L10). It shows on a cap table imported or typed in, where a series' two prices differ and the record doesn't say why:

> Seed Preferred, if it converts: 2,000,000. Its 1,000,000 shares convert at 2 common each: its issue price is $1.00 and its conversion price $0.50.

The page says "fell" only where the record shows it: the series was issued converting one for one, and only rounds have changed its price since.

## How to check it

`pnpm --filter @spillpoint/dashboard dev`, then:

1. **A fresh visit, Cap table, Table:** the line under "By class", closed. Open it by click, Enter or Space. The table doesn't move.
2. **"Start from"** lists Millrace and "Type in a cap table".
3. **Quillfern with its history:** open `apps/dashboard/test/fixtures/quillfern-macos.zip` with "Open a cap table export" and use it. On the Table: 9,662,500 shares, the Seed's line saying its 2,760,416 shares convert at 1.2, "since its conversion price fell from $1.20 to $1.00".
4. **The same export as a cap table instead of its history:** the Seed's line gives the two prices and doesn't say "fell".
5. **A warrant:** on Quillfern's Ledger, add "Warrants issued", for common. The Table has a "Warrants for common" line.
6. **An old file:** open `apps/dashboard/test/fixtures/blank-company-built-12d4.json`, saved from the start that's gone. "At $50M you get $34.6M", as it was.

I looked at Millrace's and Quillfern's lists at 1280 px and 375 px, step 8's at 1280, and "Type in a cap table" at 375, and opened a list with Enter. No sideways scroll, the table stayed where it was, and no console error.

## Tests

Everything CI runs passes here: 4,975 tests in the engine, 2,115 in the fund, 1,217 on the page and 838 on the fund page, and the reference's 283, with every locked case regenerating as it is. Nothing timed out.

- **New, `reserved-for-common.test.tsx`:** the list on Millrace and on Quillfern opened with its history, every number by hand; Quillfern's step 8, and its export opened as a cap table; a warrant for common and one for a series, whose parts come to a share more than the total; a company after a split, and one a round has lowered since; a price recorded within its rounding; the CSV, line by line.
- **New in `example.test.tsx`:** the picker's two choices. Two files saved from the start that's gone, one as it opened and one built on, open as before, pay what they paid and save back byte for byte.
- **Tests that started from it** build that record themselves through `test/companyFromPapers.ts`, from the papers' start with the setup closed: `acceptance.test.tsx`, `rounds-editor.test.tsx` and `test-pass.test.tsx`. Their numbers are unchanged. One now expects the line under the masthead to name the papers' start.

## Assumptions added

All in P15 but the last, each New (12f):

- **Warrants for a series** get a line of their own, "Warrants for Seed Preferred, if exercised and converted". You named only warrants for common, but Reserved counts these too, so without the line the parts wouldn't add up.
- **"Options granted"** includes RSUs, as the table's Options column does.
- **The rate** is to four places, or as many as show it isn't one for one.
- **A price within the rounding of the issue price** (L14) gets no sentence where it reserves the same shares. Where it reserves more, both prices are given in full.
- **When the parts don't add up,** the line reads: "Each line is rounded up to a whole share, so together they come to 9,724,502. The total is rounded up once, so it's 9,724,501."
- **No line at all** when nothing is reserved, or no common is issued.
- **P11:** the picker's two choices.

## Open questions

1. P9 and P19 still say New (12d4, second commit). #188 is merged: shall I mark them agreed, with this step's?

## Next

12e, 1.2.0, only the release. I haven't started it.
