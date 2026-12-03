# spillpoint

Open-source exit waterfall engine and dashboard. Given a cap table, or the rounds that built it, and an exit value, spillpoint computes who gets what. It finds every breakpoint where the payoff curve bends and explains each one in plain English. Everything runs in the browser.

Owner: Jordan Roga. Jordan reviews behavior (tests, dashboard), not code. The first user is a founder weighing a term sheet.

Math rules live in `docs/SPEC.md`. The main worked case lives in `cases/millrace/CASE.md`.

## Hard rules

1. **Test cases are locked.** Once Jordan locks `cases/` at the end of M1, it is the source of truth. Never edit an expected value, tolerance, or input to make a test pass. If the engine disagrees with a case:
   - stop
   - write `notes/disagreement-<case>-<yyyy-mm-dd>.md` covering the case, the exit value, expected vs. actual, which side you think is wrong and why, and the charter or SAFE clause involved
   - wait for Jordan

   CI rejects any PR that touches `cases/` unless Jordan has added the `unlock-cases` label.
2. **No floating point in money or share math.** Use decimal.js throughout the engine. Convert to `number` only for chart rendering.
3. **Git.** Use one branch and one PR per step (`05c4-engine-safe-rules-and-speed`, ...). Commit freely and open a PR. Never push to `main`, never force-push, and never publish to npm. Jordan merges and publishes.
4. **Stop at every step boundary.** End each step with `notes/review-<step>.md`, covering:
   - what changed
   - how Jordan can check it by behavior: which cases, which exit values, what to click
   - assumptions added
   - open questions

   Then stop. Do not start the next step.
5. **Cap table data never leaves the user's machine.** No backend, no analytics, no runtime network requests, nothing in URLs. Saving means a local JSON file.
6. **No real cap tables in git.** Anything real goes in `local/`, which is gitignored.
7. **Write every modeling choice down.** If the spec or a case doesn't settle something, add it to `docs/ASSUMPTIONS.md` with the default and whether it's a toggle, and list it in the review note. Never pick silently.
8. **Comments explain the finance, not the TypeScript.** Name the clause or convention a function implements, e.g. "Post-money SAFE: Company Capitalization excludes the pool increase made in the financing."
9. **Flag changes to CI or permissions.** Any change to `.github/workflows/` or `.claude/` gets its own line in the review note.
10. **Nothing copied from the Open Cap Table Coalition.** ASSUMPTIONS O12's rule covers OCX as well as OCF: every file in either format in the repo is our own, written by hand from the spec. Nothing from the Coalition's published OCF or OCX material is copied into the repo: no samples, templates, schemas or documentation text. Their published examples are read and run only locally, in `local/`.
11. **Nothing from a Carta account or Carta's site.** `readCarta` is built only from reports founders export from their own Carta accounts and choose to share, and from what's written in `notes/plan-0.8.0.md`. No one working on spillpoint uses a Carta account, a free one included, to study Carta or to make exports for it. The rule covers Carta's site and help pages too: nothing else of Carta's is read to build `readCarta`. A founder's report stays on Jordan's machine: nothing from it is copied into the repo but Carta's own tab titles and header names, and no fixture is made from it.

## Steps

Work comes in steps, each named for the release it ships in: 05c4 went into 0.5.0, and 06a goes into 0.6.0. Each step is one branch and one PR (hard rules 3 and 4), sized so Jordan can review it in one evening; split any that won't fit.

A release usually goes:
- **The plan:** `notes/plan-<version>.md`, with the questions only Jordan can answer. Nothing is built until he answers.
- **Cases first,** wherever there's new math, worked by the reference with a `DERIVATION.md` to re-derive from. Jordan lifts the `cases/` edit rule for that step only, and has new cases re-derived independently, not by you, before he adds the label.
- **Then the engine, then the page.**
- **The release step:** the version in `packages/engine/package.json`, `notes/release-<version>.md`, both READMEs, and the packed build checked as below. Jordan publishes and tags.

**Checking the packed build** (the release checklist):
1. **What CI runs:** `pnpm install && pnpm typecheck && pnpm build && pnpm test && pnpm test:reference`.
2. **What would be published:** from `packages/engine`, `pnpm pack --dry-run` lists the files and the version. It doesn't print a shasum, so for that run `pnpm pack`, then `shasum spillpoint-<version>.tgz`, then delete the tarball. Use pnpm, not npm: `pnpm publish` rewrites `package.json` (it drops `prepublishOnly` and reorders the scripts), and `pnpm pack` writes it the same way, so its shasum is npm's. `npm pack` gives a different one (checked on 0.5.0 in 06a).
3. **As a user would:** unpack the tarball into a throwaway project outside the repo, and run the README's examples from the packed README, the exports the API test pins, a TypeScript file typechecked under `nodenext`, and the cases the release is about on the packed build.
4. **Publishing and tagging are Jordan's.**

## Where things stand

- **Released through 0.7.0,** on npm and as GitHub releases. 0.7.0 is the naming review (`notes/plan-0.7.0.md`): every name in the API settled, the last release that breaks anything. 0.6.0 reads OCX in its 0.4/0.5 and 0.7 layouts. One Carta export has been tried, a founder's, in the 0.4/0.5 layout: 0.7.0 refused it because its Financing History had no Participating (Y/N) column, which the next release reads; whether the rest of it reads isn't known yet.
- **spillpoint-fund 0.6.0** (`packages/fund`, `notes/release-fund-0.6.0.md`): the fund waterfall; from 0.2.0 each LP's share (F19 to F21) with the page's LPs tab, card and CSV; from 0.3.0 LPs in classes, each class its own account with its own clawback, and later closes with their equalization (F22 to F28), with the page's classes card, clawback by class, and equalization card and CSV; from 0.4.0 management fees, entered as fee calls or worked out by a schedule, and a fee call before a later close each LP's own, with back fees to the manager (F29 to F32), with the page's Management fee on Terms, the schedule's calls on Cash flows and the equalization card's Back fees; from 0.5.0 a fund's investments, with `portfolio(fund)` on either basis, and carry deal by deal, before carry the cost of each investment exited or written off with its share of fees and expenses, everything paid in at the end (F33 to F37), with the page's "Carry is paid" on Terms, the Investments tab, From and Share sold on Cash flows and beside X, and the due under the split and on the classes card; from 0.6.0 management fees on invested capital, a fee step on the fund's net invested capital worked out day by day, with `netInvestedCapital(fund)` (F38 to F40), with the page's On on each fee step, the invested capital line and the note on Cash flows, and the terms line naming each step's base. Published from `packages/fund` and tagged `fund-v<version>` (`fund-v0.1.0` to `fund-v0.5.0`, then `fund-v0.6.0`); its page is at `spillpoint.io/fund/`.
- **1.0 is ready on main (10m),** and waits on its second gate (`notes/release-1.0.md`, `notes/review-10m.md`). Version 1.0.0, with 0.7.0's API. Since 0.7.0:
  - **The engine:** `prepare` on a frozen copy (10c); `toCents` that can't land a cent low (10d); post-money SAFEs that own the whole company or more refused at a sale, and an explicit null `unissued_pool`, `conversion_price` or `conversion_base` refused (08b0); `readOcx` reading a Financing History without a participation column (10f, 10g); a faster breakpoint search on many SAFEs and option strikes, taking less memory, with no answer changed (10j).
  - **The cases:** edge-12m (08b0), `outside-01-hustle-fund` (10i), edge-28 (10k).
  - **The page:** payouts as paid (10a), the logo (10b), spillpoint.io (10h) and the first visit (10l, `.github/ISSUE_TEMPLATE/export-wont-open.yml`, `ISSUE_URL` in `apps/site/links.ts`).
  - **Its gates:** the first, an outside waterfall that matches ours, is met by Hustle Fund's published example (10i). The second, a few outside users, is open.
  - **Publishing:** Jordan publishes from 10m's merge commit, not main's tip, once the second gate is met, with the commands in `notes/review-10m.md`. Until then npm has 0.7.0, while the page at spillpoint.io runs main.
- **On main, unreleased, for 1.1.0 (11b, 11c, 11c2):** a priced round at a stated price (R32, `notes/review-11b.md`, `notes/release-1.1.0.md`): `price_per_share` in place of `pre_money`, worked out by the round rules as they stand, with the pre-money it implies as the details' `preMoney`. At the price each solves to, every locked round case builds the same tables.
- **One way to model a round, on the Rounds tab (11c, then 11c2, `notes/review-11c2.md`):** "Add a round" by its price per share or its pre-money, and each round's summary explaining every SAFE and note it converts, its working closed until opened: its cap and discount prices, which applies, a note's interest, its shares and share after the round, its series' preference, and where its cap takes over where that's exact (R33, P3). On a cap table entered directly or imported, the Rounds tab says adding a round shows this and removing it takes it back, and the Payouts tab points there. 11c's SAFEs tab and its trial are gone, and so is 11l's "Add it to the ledger": rounds are recorded where they're modeled. The plan's chart of percentage against price is on the Later list.
- **The ledger,** in 2.0's first part (`notes/plan-2.0.md`, answered): 11d to 11o, whose cases (11d to 11g) lift the lock. 11d (`notes/review-11d.md`): the ledger's rules, SPEC's "The ledger" and ASSUMPTIONS L1 to L22 and C21, and Quillfern's ledger, `cases/ledger-01-quillfern`, worked by hand, its last table edge-25's. 11e (`notes/review-11e.md`): `cases/ledger-02-refused` and `cases/ledger-03-warnings`, a fixture for each refusal and each warning code, worked by hand; 11d's rules agreed. The case runners leave `ledger-` folders out until 11h. 11f (`notes/review-11f.md`): the reference learns a round at a stated price (R32) and a recorded round's check (L14), and works out `cases/ledger-04-millrace-recorded`; every locked case regenerates byte-identical. 11g (`notes/review-11g.md`): `cases/ledger-05-checks`, edge cases 14a, 15 and 16a recorded as issued, its own bases, and twelve fixtures each with one thing wrong in a recorded round or a later closing, on either side of the band, worked out by the reference, which learns `later_closing` and checks a round on its whole size, every closing in it, an earlier series' conversion price counting those within 90 days; 11f's and 11g's decisions agreed. It's the last cases step: the lock goes back on before 11h, the engine's ledger. 11h (`notes/review-11h.md`): `buildLedger` and `ledgerAsOf` (`packages/engine/src/ledger.ts`), lots, the plan's reserve, every event, and the warnings but a recorded round's check, which is 11i's; `recorded_round` and `later_closing` read as entered; L23 for what L1 to L22 leave open; `packages/engine/test/ledger.test.ts` runs ledger-01 to ledger-03, their warnings without the check's four codes until 11i; `scripts/ledger-fuzz.py` and `scripts/ledger-fuzz.ts` fuzz the engine against the reference's `build_ledger`, locally. 11i0 (`notes/review-11i0.md`): `conversion_preference_above_price`'s words when a conversion's shares aren't its terms'. 11i (`notes/review-11i.md`): a recorded round's check (`packages/engine/src/ledger-check.ts`), every ledger-01 to ledger-05 result compared exactly, `check_not_worked_out` where the round can't be worked out at its price, and the reference's ledger gaps fixed (`reference/tests/test_ledger_fixes.py`). Before 11j (11j0, `notes/review-11j0.md`): the page in two parts, "Cap table", the record, and "Modeling", trial rounds and payouts on the record and never in it (`notes/plan-2.0.md`, "Changed before 11j"); 11j splits into 11j1, the two parts and the file, and 11j2, the Ledger's events. 11j1 splits in two (Jordan): 11j1a (`notes/review-11j1a.md`), the record and Modeling apart under today's tabs, a trial round never in the record, version 8 files with `modeling` apart, and the engine's `issueOrder` on each ledger table (L24, P4, C13; agreed in its review). 11j1b (`notes/review-11j1b.md`): the two parts, "Cap table" (the Ledger: the record, the table after its last event beside it) and "Modeling" (Rounds, with where Modeling starts; Payouts, with the sale's terms), a version 8 file opening where it was saved (P5; agreed in its review). 11j2, the Ledger's events, splits in three (Jordan): 11j2a (`notes/review-11j2a.md`), the Ledger reads a ledger (the record built by `buildLedger`, a ledger's company, plan and events in version 8, "Worth checking", refusals on their events, P6); 11j2b, the new events entered, splits in two: 11j2b1 (`notes/review-11j2b1.md`), a form for each ledger event on the Ledger, lots picked from those open before it, numbers kept as typed (P7); 11j2b2 (`notes/review-11j2b2.md`), the Company and Equity plan cards, each holder's kind, and the papers each event comes from, with those not marked as had in "Worth checking" (P8; agreed). 11j2c splits in two (Jordan): 11j2c1 (`notes/review-11j2c1.md`), a round as recorded and a later closing entered on the Ledger, with spillpoint's working beside each count from the engine's new `workOutRecordedRound` (P9, L25); 11j2c2 (`notes/review-11j2c2.md`), "Record it from its papers" on any trial event, the trial leaving Modeling, and the Ledger's note while Modeling has trial events (P10), the last of 11j (agreed). 11k, guided setup, splits in two (Jordan): 11k1 (`notes/review-11k1.md`), "Start from your company's papers" beside "Open a cap table export", the empty record (nothing to pay out until stock is issued), the certificate's mark in `company_documents`, and the setup's frame with steps 1 to 3 (P11; agreed); 11k1b (`notes/review-11k1b.md`), "Record it from its papers" on a round worked out from its terms already in the record, in place, with its put back (P12; agreed); 11k1c (`notes/review-11k1c.md`), an option pool worked out from a percentage recorded from its papers as the plan's adoption, so a recorded round's pool top-up is the plan's new total (P13; agreed), and several plans on the Later list; 11k2 (`notes/review-11k2.md`), steps 4 to 8 on the Ledger's forms, step 8's review from `ledgerAsOf`, the plan's reserve in the page's words and "Plan adopted", and the acceptance test, Quillfern's papers through all eight steps giving ledger-01's 18 tables and two warnings by name (P14; agreed). 11l splits in two (Jordan): 11l1 (`notes/review-11l1.md`), the Table, the record as of a date from `ledgerAsOf`, with each class's authorized shares added to it, "Model from this date" setting Modeling's date (`modeling.from: {"as_of"}`), its CSV, and the 11k2 review's items 5 to 7 (P15); next is 11l2, each holder's history on Holders.
- **`readCarta` when one of two things happens:** a second, current Carta report's structure comes in, or a founder needs to import one. Reading Carta's own cap table report, the Excel file a founder takes when leaving Carta, is planned and answered in `notes/plan-0.8.0.md`: 08b the cases (in parts), 08c `readCarta`, 08d the page, 08e the release. It rests on one report from 2022 and no founder needs the import yet, so 08b and after wait. Its release is 0.8.0, or a minor release after 1.0 if 1.0 comes first.

Deferred work lives in the "Later" section of `docs/ASSUMPTIONS.md`.

## The fund workstream

A second package, `packages/fund` (`spillpoint-fund`): the fund-level waterfall, how a distribution splits between LPs and GP. Its rules are `packages/fund/docs/SPEC.md` (F1 to F40) and `ASSUMPTIONS.md` beside it.

- **The engine comes first.** If an engine step comes up, Jordan says whether to finish or park the fund step. The two never have PRs open at once.
- **On npm from 0.1.0, and on the site** (f01n). Its releases are checked as the engine's are ("Checking the packed build", above), from `packages/fund`, and Jordan publishes and tags them `fund-v<version>`.
  - **Its page is `apps/fund`** (`@spillpoint/fund`, a private app; `notes/plan-fund-page.md`). Pages copies its build into the dashboard's as `fund/` before the upload, so it's at `spillpoint.io/fund/`. `apps/fund/test/site.test.ts` checks the two together.
  - **Nothing in `apps/dashboard` but the footer link** to `./fund/`. The fund page links back with `../`.
- **No `spillpoint` import** until engine 1.0.
- **Steps** are named f01a, f01b and so on for its 0.1.0, f02a, f02b and so on for its 0.2.0 (each LP's share, F19 to F21: f02a the spec, reference and cases; f02b the engine; f02c the page; f02d the release), f03a, f03b and so on for its 0.3.0 (LPs in classes and later closes, F22 to F28: f03a the spec, reference and cases; f03b the engine; f03c the page; f03d the release; f03b or f03c may split in two), f04a, f04b and so on for its 0.4.0 (management fees, F29 to F32: f04a the spec, reference and cases; f04b the engine; f04c the page; f04d the release; f04b or f04c may split in two), f05a, f05b and so on for its 0.5.0 (investments and carry deal by deal, F33 to F37: f05a the spec, reference and cases; f05b the engine; f05c the page; f05d the release; f05b or f05c may split in two), and f06a, f06b and so on for its 0.6.0 (fees on invested capital, F38 to F40: f06a the spec, reference and cases; f06b the engine; f06c the page; f06d the release; f06b or f06c may split in two). The same hard rules: one branch and one PR each, a review note, then stop.
- **Everything fund lives under `packages/fund`:**
  - its docs in `docs/`
  - its cases in `cases/`
  - its reference in `reference/`, with the same discipline as spillpoint's `reference/`

  Its page is the one exception, in `apps/fund`, above. Nothing in `packages/engine`, `apps/dashboard` (but its footer link), `reference/` or `cases/` changes for it. If something there seems to need a change, stop and ask. `files` in its `package.json` keeps the cases and the reference out of a publish.
- **The fund cases are locked like `cases/`** (hard rule 1):
  - `cases-locked.yml` fails a PR that touches `packages/fund/cases/` without Jordan's label.
  - `.claude/settings.json` denies `Edit(packages/fund/cases/**)`.
  - Jordan lifts the lock for a step by removing that one entry locally, as with `cases/`.
- **Nothing from published waterfall material** goes in the repo: ILPA's model LPA, law-firm templates, anything else. The same rule as hard rule 10.

## Repo layout (pnpm workspace)

- `packages/engine`: the npm package `spillpoint`. Pure functions, no UI, no I/O.
- `packages/fund`: the npm package `spillpoint-fund`, with its own docs, cases and reference ("The fund workstream", above).
- `apps/fund`: the fund page, `@spillpoint/fund`, deployed under `/fund/` ("The fund workstream", above).
- `apps/site`: what both pages share, not a package: `links.ts`, with `FORM_URL` (the release-email form, linked from both headers and footers and the root README) and `REPO_URL` (the header's star link) (10h), and `ISSUE_URL` (a new issue from the template for an export that won't open, linked on the main page where an import is refused) (10l).
- `cases/`: one folder per case, each with `expected.json` and `DERIVATION.md` (a plain-English walk-through of the answer). An exit or round case has `inputs.json`; an OCF case has an OCF package or one-file fixtures instead (ASSUMPTIONS C16); a ledger case has a ledger as its `inputs.json`, worked by hand (C21). Locked (hard rule 1).
- `reference/`: a standalone Python brute-force calculator that produced the expected values. The engine never imports it. It exists so expected values don't come from the code they test, and it uses a different method from the engine: at each exit value it tries every combination of conversion and exercise decisions and keeps the stable ones.
- `apps/dashboard`: Vite + React, deployed to GitHub Pages at `spillpoint.io` (until 10h `spillpoint.github.io/spillpoint`, which redirects there).
- `docs/`: `SPEC.md` and `ASSUMPTIONS.md`.
- `notes/`: plans, release notes, step reviews and disagreement write-ups.
- `scripts/`: `ocf-check.mjs`, which checks an OCF export and prints only counts and codes.
- `local/`: gitignored.

## Stack

TypeScript (strict), pnpm, Vitest, decimal.js, Vite + React, and Recharts unless it can't mark breakpoints cleanly. Deploy through GitHub Actions. The reference calculator is plain Python 3 with `fractions` for exact math and no dependencies.
