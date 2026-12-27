# <picture><source media="(prefers-color-scheme: dark)" srcset="docs/brand/lockup-dark.svg"><img src="docs/brand/lockup-light.svg" alt="spillpoint" height="48"></picture>

Open-source exit waterfall engine and dashboard. Given a cap table and an exit value, spillpoint works out who gets what: preferences, participation and caps, conversions and options. It also finds every breakpoint where the payout curve bends or jumps, and explains each one in plain English.

## Try it

**[spillpoint.io](https://spillpoint.io/)** runs in your browser. It keeps your cap table from your company's papers, and shows who gets what when the company is sold. The page has two parts.

**Cap table** is the record, what happened:
- **Start from your company's papers.** A guided setup goes through them in the order they're signed, eight steps, each naming its papers and each skippable:
  1. the company, from its certificate of incorporation
  2. the founders' stock
  3. the equity plan
  4. grants, and what became of them
  5. SAFEs and notes
  6. priced rounds, as recorded from their closing papers
  7. everything since
  8. a review: the cap table as of a date, and what's worth checking
- **The Ledger** holds every event from the papers, each placed by its date: stock issued, the plan and its increases, grants, exercises, cancellations, repricings, repurchases, transfers, a split, SAFEs and notes and what became of them, and priced rounds. Each event says what it did, and the cap table after the last is beside them.
  - **A round recorded from its closing papers** is checked against its terms: beside each count, spillpoint's own working at the round's price, never filled in.
  - **"Worth checking"** lists what may need a second look: a grant beyond the plan, a class over its authorized shares, a count that differs from the working, and, in a list you open, the papers an event usually comes from that aren't marked as had. These check what's entered. They aren't legal advice.
- **The Table** is the cap table as of any date, each class with its authorized shares, and a list you open of what's reserved for common: each series if it converts, options, warrants and the pool. Download it as a CSV, or "Model from this date" to start Modeling there.
- **Holders** gives each holder's history: every event that moved what they hold, their grants, and their SAFEs and notes and what each converted into. Download it as a CSV.
- **"Export to OCF"** on the Table writes the record as of its date as an Open Cap Format package, a .zip other cap table tools read. It asks in plain words for what OCF needs that the record doesn't hold, and lists what OCF has no field for.

**Modeling** is what might happen, on the record and never in it:
- **Rounds:** try the next round on the cap table where Modeling starts, by its price per share or its pre-money. Each round explains every SAFE and note it converts: its cap and discount prices, which applies, its shares and its share after the round. Once a trial round has happened, "Record it from its papers" puts it on the Ledger.
- **Payouts:** see what you get at any exit value, against your share of the company, and where your payout starts. Follow the payoff curves by holder or by class, with every breakpoint marked and explained, including how it changes your payout. Set the sale's terms:
  - its date, which notes' interest and cumulative dividends accrue up to
  - a management carve-out, in tiers, paid before the preferences or alongside them
  - escrow and earnouts, as a schedule of payments, with each holder's take of each payment

**Other ways to start:**
- **Open an export from your cap table software:** in Open Cap Format, as a .zip or its files, or an OCX workbook (.xlsx). The page shows what it read, and asks about anything the format doesn't say, such as the order the preferred is paid in, before the cap table is used. An Open Cap Format export opens with its history where the Ledger can hold it, each transaction an event, or as a cap table as of its date. "Copy a summary to share" copies what the page found as counts and codes, never a name, an amount or a date, so you can ask for help with an export without sharing your cap table.
- **The fictional example,** Millrace Robotics, is a company recorded from its papers, ten events from its founders' stock to its Series B. Or type in a cap table: holders, common, options and warrants at each strike, preferred series with their terms, and SAFEs and notes.
- **Save** to a file on your computer, and open it again where you left off.

Your cap table stays in your browser. GitHub Pages serves the page, and sees the visit as it would for any site. After that, the page makes no network requests and tells the browser to block any it might try. Nothing is kept anywhere unless you save a file.

The page doesn't build a few combinations within a round: the engine's README lists them. Anything it doesn't handle is refused with a message saying so, never quietly ignored.

> The charter and the signed documents govern, not this tool.

Using spillpoint? [Leave your email to hear about releases.](https://docs.google.com/forms/d/e/1FAIpQLSeox1r7zWW1dLCC9aTBAuRbSfourgSA4lulE5bpLWC0D2sDFA/viewform) Optional, and your cap table never leaves your computer.

## The engine

The engine is on npm as [`spillpoint`](packages/engine/README.md). It runs entirely on your machine, with no network access, so your cap table never leaves it. From version 0.1.0 it also builds a cap table from a company's rounds: SAFEs and notes converting, priced rounds with their pool top-ups, pro-rata, anti-dilution and pay-to-play. From 0.2.0 it also pays warrants, cumulative dividends, management carve-outs, escrow and earnouts, and SAFEs and notes still outstanding at a sale. From 0.3.0 it also converts SAFEs and notes in a round that triggers anti-dilution or has pay-to-play, and a post-money SAFE beside notes or other SAFEs; and it takes a carve-out as a term of the sale. From 0.4.0 it also reads an Open Cap Format export into a cap table, with a report of what it read and the terms the format leaves open. From 0.5.0 it also builds the next round on a cap table you already have, entered or imported, and pays SAFEs beside a capped note at a sale; where the documents leave two answers open, it says so rather than pick one. From 0.6.0 it also reads an OCX workbook, the Open Cap Table Coalition's spreadsheet format, in its 0.4/0.5 and 0.7 layouts. One Carta export has been tried, a founder's, in the 0.4/0.5 layout: 0.7.0 refused it because its Financing History had no Participating (Y/N) column, which 1.0 reads; whether the rest of it reads isn't known yet. And its refusals say what isn't modeled, no longer when it might be. From 0.7.0 its names are settled: everything it hands back holds only what its types list, and 0.7.0 is the last release that can break code written for an earlier one. From 1.1.0 it also keeps a company's ledger, its papers as dated events, gives the cap table as of any date, checks a round recorded from its closing papers against its terms, and writes the ledger as an Open Cap Format package. From 1.2.0 it also reads an Open Cap Format export with its history, as a ledger, each transaction a dated event. Its README lists what it still refuses, and every name code can match on, each stable from 1.0.

Open Cap Format (OCF) is developed by the Open Cap Table Coalition: https://open-cap-table-coalition.github.io/Open-Cap-Format-OCF/. spillpoint reads and writes files in that format.

OCX is developed by the Open Cap Table Coalition: https://github.com/Open-Cap-Table-Coalition/ocx. spillpoint reads files in that format.

spillpoint reproduces a published outside waterfall exactly: [Hustle Fund's worked example](https://www.hustlefund.vc/post/exit-waterfall-modeling) (Brian Nichols, August 2026) gives the same payouts at all five of its exit values, and the same five breakpoints. It's a locked case, [`outside-01-hustle-fund`](cases/outside-01-hustle-fund/DERIVATION.md).

**1.0 is ready,** the stability release: the same API as 0.7.0, with no breaking changes after it before a 2.0. Four behaviors change, all fixes: `prepare` works on its own frozen copy of the cap table, `toCents` can't show an amount that's exactly a half cent a cent low, post-money SAFEs that own the whole company or more are refused, and an explicit null `unissued_pool`, `conversion_price` or `conversion_base` is refused. And where a workbook's Financing History lacks a participation column, `readOcx` asks for each series' participation, where 0.7.0 refused the workbook or guessed (see [`notes/release-1.0.md`](notes/release-1.0.md)). Its first gate, an outside waterfall that matches spillpoint's, is the one above.

**1.1.0 is ready too,** adding to 1.0 and changing nothing in its API: a priced round at a stated price, a company's ledger (`buildLedger`, `ledgerAsOf`, `workOutRecordedRound`), and `writeOcf`, the ledger as of a date as an Open Cap Format package (see [`notes/release-1.1.0.md`](notes/release-1.1.0.md)).

**1.2.0 is ready too,** adding `readOcfLedger`, an Open Cap Format export read with its history, as a ledger: each transaction a dated event, so the cap table works as of any date. `writeOcf` writes a Financing for each round and what each purchase paid, so a history written is a history read back. A package 1.1.0 read can be refused: `readOcf` refuses one whose transfer doesn't say where everything it moved went, where 1.1.0 could lose or make shares without a word. And it gives a plan's pool right where plan stock moved, was retracted or was split (see [`notes/release-1.2.0.md`](notes/release-1.2.0.md)). The page above runs it.

All three go on npm once a few outside users have tried them, 1.0's second gate: 1.0.0 first, then 1.1.0, then 1.2.0. Until then npm has 0.7.0, and the page runs main.

## The fund waterfall

**[spillpoint.io/fund](https://spillpoint.io/fund/)** does the same for a fund: how a distribution splits between its LPs and its GP, tier by tier, with every breakpoint explained and, at the fund's last distribution, any clawback the GP owes. From 0.2.0, with the fund's LPs listed, it gives each LP's share: rounded down to the cent as it would be paid, and downloadable as a CSV. From 0.3.0 LPs can be in classes, each with its own fee rate and carry and running the waterfall on its own, with its own clawback; and can join at later closes, with the equalization between the LPs at each close worked out and downloadable too. From 0.4.0 it works out management fees, entered as fee calls or from a schedule, a rate on commitments with steps by date, its calls listed beside the cash flows; and a fee call before a later close is each LP's own, the joining LP paying its back fees to the manager. From 0.5.0 it lists a fund's investments, with their checks, exits and write-offs, and their table on either basis; and can pay carry deal by deal, the LPs getting back the cost of each investment exited or written off, with its share of fees and expenses, before carry. From 0.6.0 a management fee step can be on the fund's net invested capital instead of commitments, worked out day by day, so a fee can switch at the end of the investment period, or an SPV charge on invested capital from the start. Its engine is on npm as [`spillpoint-fund`](packages/fund/README.md) *(0.6.0)*. It runs in your browser too, and the fund's documents govern, not the tool.

## In this repository

- [`packages/engine`](packages/engine): the `spillpoint` npm package.
- [`packages/fund`](packages/fund): the `spillpoint-fund` npm package, with its own rules, cases and reference.
- [`apps/fund`](apps/fund): the fund page. Run it locally with `pnpm --filter @spillpoint/fund dev`.
- [`apps/dashboard`](apps/dashboard): the page above. Run it locally with `pnpm install && pnpm dev`.
- [`cases`](cases): the locked test cases, each with its inputs, expected values and a plain-English derivation.
- [`reference`](reference): an independent calculator, using exact fractions and a different method, that produced the expected values.
- [`docs`](docs): the rules ([`SPEC.md`](docs/SPEC.md)) and every modeling choice with its default ([`ASSUMPTIONS.md`](docs/ASSUMPTIONS.md)).
- [`scripts/ocf-check.mjs`](scripts/ocf-check.mjs): checks an Open Cap Format export, `pnpm ocf-check export.zip`, or an OCX workbook, `pnpm ocf-check export.xlsx` *(0.6.0)*, and prints only counts and codes, never a name, an id, an amount or a date, so what it prints can be shared without the cap table. Needs Node 22.18 or later.
- [`scripts/packed-check.mjs`](scripts/packed-check.mjs): the engine's packed build, checked as a user would get it, `pnpm packed-check`: packed as `pnpm publish` packs it, installed into a clean folder (decimal.js from pnpm's store when the store has it, from the npm registry otherwise), each export new in 1.1.0 and 1.2.0 run from it as ESM and in TypeScript typechecked under `nodenext`, and the packed README's examples run *(1.1.0)*. Needs Node 22.18 or later.
- [`scripts/ocx-structure.mjs`](scripts/ocx-structure.mjs): what kinds of cell an OCX workbook's columns hold, `pnpm ocx-structure export.xlsx`, as counts and kinds only, never a value, so it can be shared without the cap table. Needs Node 22.18 or later.

Licensed under Apache-2.0.
