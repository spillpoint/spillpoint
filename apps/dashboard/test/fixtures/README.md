# Test zips

Zips of OCF case 12's package (Quillfern Labs, `cases/ocf-12-ledger/package`), our own fictional company, for the
page's zip reader (`test/zip.test.ts`, M6 plan, answer 11):

- `quillfern-macos.zip`: made by macOS's `ditto -c -k --sequesterRsrc --keepParent`, as Finder's Compress makes one.
  One file carried an extended attribute, so the zip has a `__MACOSX` resource fork beside it, as a downloaded file's
  would. Its entries use data descriptors, so their sizes are only in the zip's directory.
- `quillfern-zip.zip`: made by the `zip` command, `zip -r -X`.
- `quillfern-windows.zip`: written to match what Windows' `Compress-Archive` (PowerShell 5) and .NET's older
  `ZipFile` write: "\" between folders, made on MS-DOS, deflated. It was synthesized with Python's `zipfile`, since the
  machine that made these can't run Windows. A zip made on Windows itself can replace it.

# A test workbook

- `hollis-mill.xlsx`: OCX case 06, Hollis Mill Robotics (`cases/ocx-06-hollis-mill/workbook.json`), our own fictional
  company, written by `xlsxOf` in `test/workbooks.ts` with each formula's saved value only, so a spreadsheet app that
  opens it has nothing to work out (06g). `test/saved-workbook.test.ts` checks it's what the writer writes today.
- `hollis-mill-saved.xlsx`: that file opened in ONLYOFFICE 8.1 and saved again as .xlsx, unchanged, so the page's
  reader is tested on XML a spreadsheet app wrote (0.6.0 plan, answer 13). ONLYOFFICE rewrote every part and added
  `docProps/app.xml`, `docProps/core.xml` and a theme, with the same 473 cells and the same text. The author fields in
  `docProps/core.xml` were checked before it was committed: there's no `dc:creator`, and `cp:lastModifiedBy` is empty,
  so nothing needed blanking. The reader never reads `docProps/`.

# Files saved by the page at v0.6.0

Saved with the page as tag v0.6.0 has it (`apps/dashboard` at that tag, in a scratch worktree, clicked through by a
scratch test like `test/acceptance.test.tsx`), for `test/saved-0.6.0.test.tsx` (07d2). Each names a series from SAFEs
as 0.6.0 did, `<series>_shadow`, which 0.7.0 calls `<series>_safes`. Fictional names only.

- `millrace-saved-0.6.0.json`: the Millrace example, saved as it opens. Its Seed, Series A and Series B list
  `seed_shadow` in their seniority.
- `company-saved-0.6.0.json`: "My company", built on a blank company: Founder A's 8,000,000 common, a 10% pool, two
  $500,000 post-money SAFEs capped at $6M and $10M (Investor P and Investor Q), a Series A of $5M from Fund R at a $20M
  pre-money valuation that converts them at two prices, and a Series B of $15M from Fund S at $60M. The page filled the
  Series B's seniority from the table before it: `series_b`, `series_a`, `series_a_shadow` and `series_a_shadow_2`.
- `results-0.6.0.json`: what 0.6.0's engine paid on each file as the page opened it: every breakpoint, with its exact
  exit value and its reasons' codes and subjects, and every holder's and class's payout, to 40 digits, at each
  breakpoint and at six round exit values.

# Files saved by the page at 11j1a

Saved with the page as main had it at `b549281` (11j1a, #159), clicked through by a scratch test like
`test/modeling.test.tsx`, deleted once run, for `test/modeling.test.tsx`'s "version 8 files saved by 11j1a" (11j1b).
Each is version 8 with no part in its view, which 11j1a didn't write. Fictional names only.

- `millrace-saved-11j1a.json`: the Millrace example, its ten events the record, with a trial Series C on it, Modeling
  starting after the Series B: Fund Z's $20,000,000 at a $100,000,000 pre-money on 2026-06-30, Fund Z a holder only
  the trial round names. Saved with Cobalt Family Office LLC as you, at $100M.
- `quillfern-saved-11j1a.json`: Quillfern's export (`quillfern-macos.zip`), imported and saved as it opens: its cap
  table the record's one event, dated Dec 31, 2025 with its issue order.
- `results-11j1a.json`: what the 11j1a page paid on each file: its breakpoints, and every holder's and class's payout
  at each, to the cent.

# Files saved by the page at 12d3

Saved with the page as main had it at `e7811bc` (12d3, #187), the last with the examples it replaced in 12d4, in a
scratch worktree by a scratch test, deleted once run, for `test/example.test.tsx`'s "a file saved from an example the
page had until 12d4". Each is an example saved as it opens. Fictional names only.

- `millrace-saved-12d3.json`: Millrace, built from its rounds worked out from their terms (`cases/millrace`), with no
  company record, no plan and no paper marked as had.
- `simple-example-saved-12d3.json`: the "Simple example", case 4 (`cases/edge-04-participating-capped`), a cap table
  entered directly.
- `results-12d3.json`: what that page showed and paid on each: its headline, its breakpoints, and every holder's and
  class's payout at each, to the cent.

# Files saved by the page at 12d4

Saved with the page as main had it at `82aaa47` (12d4, #188), the last with "A blank company, built from its rounds" in
"Start from", which 12f took out, by a scratch test, deleted once run, for `test/example.test.tsx`'s "a file saved from
the blank company the page had until 12f". Fictional names only.

- `blank-company-saved-12d4.json`: that start, saved as it opens: "My company", its one event Founder's 10,000,000
  common, undated.
- `blank-company-built-12d4.json`: the engine README's rounds example built on it, as `test/acceptance.test.tsx` builds
  it: a 10% option pool and a $1,000,000 SAFE capped at $10,000,000 on the record, and a trial Series A of $5,000,000 at a
  $20,000,000 pre-money that converts it. Saved on Payouts.
- `results-12d4.json`: what that page showed and paid on each, as `results-12d3.json` gives it.

# A file saved by the page at 12e

Saved with the page as main had it at `c549430` (12e, #191), the last to fill in a new class's price, by a scratch test,
deleted once run, for `test/blank-prices.test.tsx`'s "a file saved before 13a". Fictional names only.

- `typed-in-saved-12e.json`: "Type in a cap table", with Founder's 8,000,000 common, Employees' 1,500,000 options,
  Lender L's 500,000 warrants for common and Investor X's 2,500,000 preferred, each class's price left as the page filled
  it in: strikes of 0 and an original issue price of 1. Saved on Payouts, at $50M.
