# spillpoint

Who gets what when a company is sold. Give spillpoint a cap table and an exit value, and it pays out the waterfall: preferences, cumulative dividends, participation, caps, conversions, options, warrants, management carve-outs, and SAFEs and convertible notes still outstanding at the sale. It also finds every **breakpoint** where the payout curve bends or jumps, and explains each one in plain English.

It can also build the cap table from the company's history: shares issued, the option pool, SAFEs and convertible notes, and priced rounds with their pool top-ups, pro-rata, anti-dilution and pay-to-play. Or it can read one from an Open Cap Format export *(0.4.0)* or an OCX workbook *(0.6.0)*, and build the next round on a cap table you already have *(0.5.0)*. Or it can keep the cap table as the company keeps it, a ledger of its papers as dated events, give it as of any date, check a round recorded from its closing papers against its terms, and write it as an Open Cap Format package *(1.1.0)*; or read that ledger from an Open Cap Format export, with its history *(1.2.0)*.

It runs entirely on your machine. There is no network access and no I/O; your cap table never leaves the process.

**1.0 is the stability release** *(1.0)*. It has 0.7.0's API, settled in its naming review, and from 1.0 nothing breaks code written for it before a 2.0 (see [Versions](#versions-10)). Four behaviors change in 1.0, all fixes: `prepare` works on its own frozen copy of the cap table, `toCents` can't show an amount that's exactly a half cent a cent low, post-money SAFEs that own the whole company or more are refused, and an explicit null `unissued_pool`, `conversion_price` or `conversion_base` is refused. And where a workbook's Financing History lacks a participation column, `readOcx` asks for each series' participation, where 0.7.0 refused the workbook or guessed. And the breakpoint search is faster on tables with many SAFEs and option strikes, with no answer changed (see [the 1.0 release notes](https://github.com/spillpoint/spillpoint/blob/main/notes/release-1.0.md)). The names code can match on are listed, each with what it means, under [Stable from 1.0](#stable-from-10).

**1.1.0 adds a company's ledger** *(1.1.0)*, and changes nothing in 1.0's API, as [Versions](#versions-10) says a minor release may: a priced round at a stated price, `price_per_share` in place of `pre_money`; [`buildLedger`](#a-companys-ledger-110) and its events, warnings and `LedgerRefusal`; `ledgerAsOf`, the cap table as of a date; `workOutRecordedRound`, a round recorded from its closing papers worked out at its stated price; and [`writeOcf`](#writing-a-ledger-as-an-open-cap-format-package-110), the ledger as of a date as an Open Cap Format package. `readOcf` reads a SAFE's or note's exit multiple written as OCF 1.2.0's Ratio. No answer changes: two things change in words, a name ending in s takes the apostrophe alone ("Other employees' grant"), and a conversion price recorded within the rounding of the one before is no change (see [the 1.1.0 release notes](https://github.com/spillpoint/spillpoint/blob/main/notes/release-1.1.0.md)).

**1.2.0 reads an Open Cap Format export with its history** *(1.2.0)*: [`readOcfLedger`](#reading-an-open-cap-format-export-with-its-history-120) reads the package as a company's ledger, each transaction a dated event, or stops with a `HistoryRefusal` naming the transaction the ledger can't hold. `writeOcf` writes what a history needs to be read back: a Financing for each round, a recorded purchase's amount as its `cost_basis`, a repriced grant's every security at its new price, and a company formed outside the US with its country. **A package 1.1.0 read can be refused by 1.2.0:** one whose transfer doesn't say where everything it moved went, or that makes one security twice, where 1.1.0 could lose or make shares without a word. The export has to name where the shares went. And `readOcf` gives a plan's pool right in three cases 1.1.0 had wrong: plan stock that moved to a new certificate, was retracted, or was issued before a split. No other answer changes (see [the 1.2.0 release notes](https://github.com/spillpoint/spillpoint/blob/main/notes/release-1.2.0.md)).

> **The charter and the signed documents govern, not this tool.** spillpoint models common terms with documented defaults. Your documents may differ, and where they do, they win.

## Install

```bash
npm install spillpoint
```

It needs Node 22 or later.

### Versions *(1.0)*

From 1.0, spillpoint follows semantic versioning:
- **A patch release** only fixes.
- **A minor release** can also add: a function, a field, or a name on one of the lists under [Stable from 1.0](#stable-from-10). Code written for 1.0 keeps working.
- **Anything that would break code written for 1.0** waits for 2.0.

Since 1.0, two minor releases: **1.1.0** adds a company's ledger, and **1.2.0** adds reading an Open Cap Format export with its history. Each removes and renames nothing.

Every release's notes say whether any answer changed, and why.

## A worked example: an exit

A founder holds 8,000,000 common. A seed fund holds 2,000,000 Seed Preferred bought at $1.50, which carries a $3,000,000, 1x non-participating preference.

```js
import { findBreakpoints, prepare, readExit, solve, toCents } from "spillpoint";

const exit = readExit({
  cap_table: {
    holders: [
      { id: "ana", name: "Ana (founder)" },
      { id: "fund", name: "Seed Fund" },
    ],
    securities: [
      { id: "common", name: "Common Stock", kind: "common" },
      {
        id: "seed",
        name: "Seed Preferred",
        kind: "preferred",
        original_issue_price: "1.5",
        preference_multiple: "1",
        participation: "non_participating",
      },
    ],
    seniority: [["seed"]],
    positions: [
      { holder: "ana", security: "common", shares: 8000000 },
      { holder: "fund", security: "seed", shares: 2000000 },
    ],
  },
  range: ["0", "60000000"],
  exit_values: ["10000000", "20000000"],
});

const table = prepare(exit.capTable, exit.exitDate);

// Who gets what at each exit value. The engine decides who converts.
for (const value of exit.exitValues) {
  const [answer] = solve(table, value).answers;
  const converts = [...answer.decisions.converted].join(", ") || "nobody";
  console.log(`At $${toCents(value)} (converts: ${converts}):`);
  for (const line of answer.payout.lines) {
    console.log(`  ${line.holder} on ${line.security}: $${toCents(line.amount)}`);
  }
}

// Every breakpoint, with its reasons.
for (const b of findBreakpoints(table, exit.range)) {
  console.log(`Breakpoint at $${toCents(b.exitValue)}:`);
  for (const r of b.reasons) console.log(`  ${r.text}`);
}
```

Output:

```
At $10000000.00 (converts: nobody):
  ana on common: $7000000.00
  fund on seed: $3000000.00
At $20000000.00 (converts: seed):
  ana on common: $16000000.00
  fund on seed: $4000000.00
Breakpoint at $3000000.00:
  Seed Preferred's preference is paid in full here: $3,000,000. Above this exit value, the next dollar goes to Common Stock.
Breakpoint at $15000000.00:
  Seed Preferred converts to common here. Its 2,000,000 as-converted shares are worth $3,000,000 at $1.50 each, the same as its 1x preference of $3,000,000. Below this exit value keeping its preference pays more; above it, converting does.
```

- **At $10M:** the fund takes its $3M preference, and the founder gets the rest.
- **At $20M:** the fund does better converting. It holds 20% as common, which is worth $4M.
- **The switch happens at $15M,** where 20% of the exit equals the $3M preference.

## A worked example: from rounds to an exit

A founder holds 9,000,000 common. The company creates a 10% option pool, then sells a $1,000,000 post-money SAFE capped at $10,000,000. A $5,000,000 Series A at a $20,000,000 pre-money valuation converts the SAFE and tops the pool up to 10%. Then the company is sold.

```js
import { buildCapTables, findBreakpoints, prepare, readInputs, solve, toCents } from "spillpoint";

const company = {
  holders: [
    { id: "ana", name: "Ana (founder)" },
    { id: "seed", name: "Seed Fund" },
    { id: "lead", name: "Series A Fund" },
  ],
  events: [
    {
      id: "founding",
      date: "2023-01-10",
      type: "issue",
      security: { id: "common", name: "Common Stock", kind: "common" },
      issues: [{ holder: "ana", shares: 9000000 }],
    },
    { id: "pool", date: "2023-01-10", type: "create_pool", percent: "10" },
    {
      id: "safe",
      date: "2023-06-01",
      type: "safes",
      safes: [{ id: "seed_safe", holder: "seed", purchase_amount: "1000000", post_money_cap: "10000000" }],
    },
    {
      id: "series_a",
      date: "2024-09-30",
      type: "priced_round",
      series: {
        id: "series_a",
        name: "Series A Preferred",
        kind: "preferred",
        preference_multiple: "1",
        participation: "non_participating",
        anti_dilution: "broad_based",
      },
      pre_money: "20000000",
      investments: [{ holder: "lead", amount: "5000000" }],
      pool_target_unissued_percent_post: "10",
      // The SAFE converts into "Series A Preferred (from SAFEs)", id series_a_safes.
      seniority: [["series_a", "series_a_safes"]],
    },
  ],
};

// The cap table after each event.
for (const { event, capTable, details } of buildCapTables(company)) {
  console.log(`After ${event}:`);
  if (details.kind === "priced_round") {
    console.log(`  priced at $${details.price.toFixed(6)}; the pool tops up by ${details.poolTopUp}`);
    for (const c of details.safeConversions) {
      console.log(`  ${c.safe} converts at its ${c.method}, $${c.conversionPrice.toFixed(6)}, into ${c.shares} shares`);
    }
  }
  for (const p of capTable.positions) console.log(`  ${p.holder} on ${p.security}: ${p.shares}`);
  console.log(`  unissued pool: ${capTable.unissuedPool}`);
  for (const f of capTable.unconvertedSafes ?? []) console.log(`  ${f.id} outstanding: $${toCents(f.purchaseAmount)}`);
}

// An exit on the cap table after the Series A.
const exit = readInputs({
  ...company,
  exit: { cap_table_after_event: "series_a", range: ["0", "100000000"], exit_values: ["20000000", "60000000"] },
});
const table = prepare(exit.capTable, exit.exitDate);
for (const value of exit.exitValues) {
  const [answer] = solve(table, value).answers;
  console.log(`At $${toCents(value)}:`);
  for (const [holder, amount] of answer.payout.holderTotals) console.log(`  ${holder}: $${toCents(amount)}`);
}
for (const b of findBreakpoints(table, exit.range)) {
  console.log(`Breakpoint at $${toCents(b.exitValue)}:`);
  for (const r of b.reasons) console.log(`  ${r.text}`);
}
```

Output:

```
After founding:
  ana on common: 9000000
  unissued pool: 0
After pool:
  ana on common: 9000000
  unissued pool: 1000000
After safe:
  ana on common: 9000000
  unissued pool: 1000000
  seed_safe outstanding: $1000000.00
After series_a:
  priced at $1.730769; the pool tops up by 444444
  seed_safe converts at its cap, $0.900000, into 1111111 shares
  ana on common: 9000000
  seed on series_a_safes: 1111111
  lead on series_a: 2888888
  unissued pool: 1444444
At $20000000.00:
  ana: $13351649.87
  seed: $1648351.67
  lead: $4999998.46
At $60000000.00:
  ana: $41538464.73
  seed: $5128205.01
  lead: $13333330.26
Breakpoint at $5999998.36:
  The preferences of Series A Preferred and Series A Preferred (from SAFEs) are paid in full here: $5,999,998.36. Above this exit value, the next dollar goes to Common Stock.
Breakpoint at $14099998.36:
  Series A Preferred (from SAFEs) converts to common here. Its 1,111,111 as-converted shares are worth $999,999.90 at $0.90 each, the same as its 1x preference of $999,999.90. Below this exit value keeping its preference pays more; above it, converting does.
Breakpoint at $22499998.27:
  Series A Preferred converts to common here. Its 2,888,888 as-converted shares are worth $4,999,998.46 at $1.730769 each, the same as its 1x preference of $4,999,998.46. Below this exit value keeping its preference pays more; above it, converting does.
```

- **The pool** is 10% of the 10,000,000 fully diluted shares after it: 1,000,000.
- **The SAFE converts at its cap.** Its Company Capitalization counts the stock, the pool as it stood before the round, and the SAFE itself: 11,111,111.11 shares. $10,000,000 ÷ 11,111,111.11 is $0.90 a share, so its $1,000,000 buys 1,111,111 shares of "Series A Preferred (from SAFEs)", with the Series A's rights.
- **The SAFE and the pool top-up sit in the pre-money.** So the Series A Fund's $5,000,000 buys a fifth of the company as the round prices it ($5M of $25M post-money): 2,888,888 shares at $1.730769. The founder bears the dilution.
- **At $20M** the SAFE's series has converted to common, and the Series A still takes its preference. **At $60M** both have converted.
- **SAFEs and notes still outstanding** come with the cap table after their event, as `capTable.unconvertedSafes` and `capTable.unconvertedNotes` *(0.2.0)*, and an exit on it pays them.

## A worked example: an earnout

The same company is sold for $10,000,000 at closing, with a $10,000,000 earnout to follow. The waterfall runs on cumulative proceeds, so each payment goes where it would have gone had it all been paid at closing, and every decision is re-made at each step.

```js
import { paySchedule, prepare, readExit, toCents } from "spillpoint";

const exit = readExit({
  cap_table: {
    holders: [
      { id: "ana", name: "Ana (founder)" },
      { id: "fund", name: "Seed Fund" },
    ],
    securities: [
      { id: "common", name: "Common Stock", kind: "common" },
      {
        id: "seed",
        name: "Seed Preferred",
        kind: "preferred",
        original_issue_price: "1.5",
        preference_multiple: "1",
        participation: "non_participating",
      },
    ],
    seniority: [["seed"]],
    positions: [
      { holder: "ana", security: "common", shares: 8000000 },
      { holder: "fund", security: "seed", shares: 2000000 },
    ],
  },
  range: ["0", "60000000"],
  exit_values: [],
  payment_schedules: [
    {
      id: "deal",
      description: "$10M at closing, then a $10M earnout",
      payments: [
        { label: "closing", amount: "10000000" },
        { label: "earnout", amount: "10000000" },
      ],
    },
  ],
});

const table = prepare(exit.capTable, exit.exitDate);

// Each payment's take: the cumulative payout after it, less before it.
for (const take of paySchedule(table, exit.paymentSchedules[0])) {
  const converts = [...take.decisions.converted].join(", ") || "nobody";
  console.log(`${take.label}: $${toCents(take.amount)}, $${toCents(take.cumulative)} so far (converts: ${converts})`);
  for (const line of take.lines) console.log(`  ${line.holder} on ${line.security}: $${toCents(line.amount)}`);
  if (take.lowered.length > 0) console.log(`  running total falls for: ${take.lowered.join(", ")}`);
}
```

Output:

```
closing: $10000000.00, $10000000.00 so far (converts: nobody)
  ana on common: $7000000.00
  fund on seed: $3000000.00
earnout: $10000000.00, $20000000.00 so far (converts: seed)
  ana on common: $9000000.00
  fund on seed: $1000000.00
```

- **The closing** pays the fund its $3M preference, and the founder the rest.
- **The earnout** brings the total to $20M, past the $15M where the fund does better converting. At $20M the fund's 20% as common is worth $4M, so the earnout adds $1M for the fund and $9M for the founder.
- **A take can be negative.** If a later payment tips a series into converting and that takes from someone what an earlier payment gave them, their take is negative. It is reported as is, and `lowered` names them.

## A company's ledger *(1.1.0)*

`buildLedger(ledger)` builds a company's cap table from its papers, as dated events, the way a founder keeps it: the company's record, its holders, its equity plan, and every issuance, grant, exercise, cancellation, repricing, repurchase, transfer, split, SAFE, note and round since. After each event it gives the cap table, the same one an exit runs on, what the event moved, lot by lot, the pool's change, and what's worth checking.

- **Every company built from rounds is a ledger.** `buildLedger` reads `buildCapTables`' events, and gives the same tables, except that a table lists only the holders holding something after its event. `buildCapTables` is unchanged.
- **Lots.** Each stock issuance, grant and warrant has an id, its `lot`, which later events name. Give it the certificate or grant number from the papers. Left out, it's the event's id and the holder's, `founding:ana`.
- **The plan's pool** is the shares the plan reserves, less grants outstanding, shares delivered from it, and cancelled or repurchased shares that don't go back. The `plan` says whether they go back (`returns_to_pool`), from the plan document: spillpoint never presets it.
- **Warnings, not refusals.** A grant beyond what the plan has left is recorded, with the pool at 0, and a warning. So is an event with no date, a class over its authorized shares, a SAFE with no cap and no discount, and the rest listed under [`LedgerWarningCode`](#ledgerwarningcode). Each warning says what was entered, what usually holds, and what to record if it happened. These check what's entered. They aren't legal advice, and the company's counsel's records decide.
- **What's refused** is what leaves no cap table: dates out of order, an event before the company's incorporation, more exercised, cancelled, transferred or repurchased than there is, a lot, SAFE, note or holder that doesn't exist, and the splits and transfers spillpoint doesn't model. A `LedgerRefusal` names the event and its field (an example is below).
- **A round recorded as issued** (`recorded_round`) is built from its closing papers: the price per share the purchase agreement states, and the shares each investor, SAFE and note got. A later closing (`later_closing`) adds more of its series at its price.
- **A recorded round is checked** against its terms: spillpoint works the same round out at the stated price, on its whole size, every closing in it, and gives each difference with both numbers. Its `withinRounding` says when the price's own rounding explains it, as when $1.0821 can issue a share or two more than $1.0821 exactly. An earlier series' conversion price counts only the closings within 90 days of the first.
- **A recorded round worked out.** `workOutRecordedRound(ledger, event)` works a recorded round, or a later closing's round, out at its stated price as its check does, from everything it records but its counts: each purchase's shares, each conversion's price and shares and whether its cap or its discount set the price, the pool against its target and the plan's total that gives it, each earlier series' conversion price, and the pre-money the price implies. It never reads a count, so it works before they're entered. spillpoint's page shows each beside the count from the papers, and never fills one in.
- **As of a date,** `ledgerAsOf(ledger, date)` gives the cap table after the last event dated on or before it, with grants past their expiry out of it, the warnings that depend on the date, and each class of stock's `authorized` shares recorded by then.
- **The issue order.** Each table, and `ledgerAsOf`'s result, gives its `issueOrder`: the table's preferred series, SAFEs and notes, earliest issued first, as `readOcf` gives it. It's what a `start` event takes as its `issue_order`, so rounds built on a ledger's table read "issued before the series" as the ledger has it.

The rules behind each event are in [`docs/ASSUMPTIONS.md`](https://github.com/spillpoint/spillpoint/blob/main/docs/ASSUMPTIONS.md), L1 to L25.

```js
import { buildLedger, ledgerAsOf } from "spillpoint";

const ledger = {
  company: { legal_name: "Ana Labs, Inc.", incorporated: "2023-01-10", authorized: [{ class: "common", shares: "12000000" }] },
  holders: [
    { id: "ana", name: "Ana (founder)", kind: "person" },
    { id: "ben", name: "Ben (engineer)", kind: "person" },
    { id: "seed", name: "Seed Fund", kind: "organization" },
  ],
  plan: { id: "plan", name: "2023 Stock Plan", returns_to_pool: true },
  events: [
    {
      id: "founding",
      date: "2023-01-10",
      type: "issue",
      security: { id: "common", name: "Common Stock", kind: "common" },
      issues: [{ lot: "CS-1", holder: "ana", shares: 9000000 }],
    },
    { id: "plan", date: "2023-02-01", type: "plan_increase", shares_reserved: 1000000 },
    {
      id: "grant",
      date: "2023-02-01",
      type: "grant_options",
      grants: [{ lot: "OPT-1", holder: "ben", shares: 1200000, strike: "0.05", expires: "2033-02-01" }],
    },
    { id: "exercise", date: "2024-03-01", type: "exercise", lot: "OPT-1", shares: 200000, new_lot: "CS-2" },
    {
      id: "safe",
      date: "2024-06-01",
      type: "safes",
      safes: [{ id: "seed_safe", holder: "seed", purchase_amount: "1000000", post_money_cap: "10000000" }],
    },
  ],
};

for (const t of buildLedger(ledger)) {
  const lots = t.movements.filter((m) => m.kind === "lot").map((m) => `${m.lot} ${m.shares.toFixed()}`);
  console.log(`${t.event}: pool ${t.capTable.unissuedPool.toFixed()}; lots ${lots.join(", ") || "none"}`);
  for (const w of t.warnings) console.log(`  ${w.code}: ${w.text}`);
}

const dated = ledgerAsOf(ledger, "2023-12-31");
console.log(`As of 2023-12-31, after ${dated.event}:`);
for (const p of dated.capTable.positions) console.log(`  ${p.holder} ${p.shares.toFixed()} ${p.security}`);
```

Output:

```
founding: pool 0; lots CS-1 9000000
plan: pool 1000000; lots none
grant: pool 0; lots OPT-1 1200000
  over_pool: Ben (engineer)'s grant of 1,200,000 options is 200,000 more than the plan had left, 1,000,000. A plan increase approved before a grant usually covers it. If there was one, record it.
exercise: pool 0; lots OPT-1 -200000, CS-2 200000
safe: pool 0; lots none
As of 2023-12-31, after grant:
  ana 9000000 common
  ben 1200000 options_0.05
```

- **The grant** is 200,000 more than the plan's 1,000,000, so it's recorded with `over_pool`, and the pool shows 0.
- **The exercise** takes 200,000 from Ben's grant, `OPT-1`, into a new lot of common, `CS-2`. The pool doesn't move: the shares stay counted against the plan, delivered.
- **As of the end of 2023,** the table runs to the grant, the last event on or before that date.

**A refusal** names the event, by its id, and its field. Here a transfer moves more than its lot holds:

```js
import { LedgerRefusal, buildLedger } from "spillpoint";

const ledger = {
  holders: [{ id: "ana", name: "Ana (founder)" }, { id: "ben", name: "Ben (engineer)" }],
  events: [
    {
      id: "founding",
      date: "2023-01-10",
      type: "issue",
      security: { id: "common", name: "Common Stock", kind: "common" },
      issues: [{ lot: "CS-1", holder: "ana", shares: 9000000 }],
    },
    { id: "gift", date: "2023-06-01", type: "transfer", lot: "CS-1", shares: 10000000, to: "ben" },
  ],
};

try {
  buildLedger(ledger);
} catch (e) {
  if (!(e instanceof LedgerRefusal)) throw e;
  console.log(`${e.event}, ${e.field}: ${e.message}`);
}
```

Output:

```
gift, shares: transfers 10,000,000 of CS-1, which holds 9,000,000 (L9)
```

**A recorded round, worked out** before its counts are typed. `workOutRecordedRound` gives what the round's terms give at its stated price, to check against the closing papers. Here the Series Seed at $1.0821, converting the Seed Fund's SAFE, with the term sheet's 10% pool target:

```js
import { workOutRecordedRound } from "spillpoint";

const ledger = {
  holders: [
    { id: "ana", name: "Ana (founder)" },
    { id: "seed", name: "Seed Fund" },
    { id: "lead", name: "Lead Ventures" },
  ],
  plan: { id: "plan", name: "2023 Stock Plan", returns_to_pool: true },
  events: [
    {
      id: "founding",
      date: "2023-01-10",
      type: "issue",
      security: { id: "common", name: "Common Stock", kind: "common" },
      issues: [{ holder: "ana", shares: 9000000 }],
    },
    { id: "plan", date: "2023-02-01", type: "plan_increase", shares_reserved: 1000000 },
    {
      id: "safe",
      date: "2024-06-01",
      type: "safes",
      safes: [{ id: "seed_safe", holder: "seed", purchase_amount: "1000000", post_money_cap: "10000000" }],
    },
    {
      id: "series_seed",
      date: "2025-03-01",
      type: "recorded_round",
      series: {
        id: "series_seed",
        name: "Series Seed Preferred",
        kind: "preferred",
        preference_multiple: "1",
        participation: "non_participating",
        cap_multiple: null,
        anti_dilution: "broad_based",
      },
      price_per_share: "1.0821",
      // Each purchase's and each conversion's shares come from the closing papers, once they're in hand.
      purchases: [{ holder: "lead", amount: "4000000" }],
      conversions: [{ safe: "seed_safe" }],
      seniority: [["series_seed"]],
      // From the term sheet, for the check.
      pool_target_unissued_percent_post: "10",
    },
  ],
};

const w = workOutRecordedRound(ledger, "series_seed");
console.log(`At $${w.price.toFixed()} a share:`);
for (const p of w.purchases) console.log(`  purchase ${p.index + 1}: ${p.shares.toFixed()} shares`);
for (const c of w.conversions) console.log(`  conversion ${c.index + 1}: ${c.shares.toFixed()} shares at $${c.price.toFixed(6)}, set by its ${c.method}`);
console.log(`  pool after the round: ${w.pool.unissued.toFixed()}, the plan's total ${w.pool.sharesReserved.toFixed()}`);
console.log(`  pre-money the price implies: $${w.preMoney.toFixed(2)}`);
```

Output:

```
At $1.0821 a share:
  purchase 1: 3696516 shares
  conversion 1: 1111111 shares at $0.900000, set by its cap
  pool after the round: 1534180, the plan's total 1534180
  pre-money the price implies: $12601370.37
```

- **The purchase:** $4,000,000 ÷ $1.0821, rounded down.
- **The SAFE** converts at its cap's price, $0.90, below the round's, so its cap sets it.
- **The pool:** the plan's total that leaves 10% of the company unissued after the round. A round's papers usually give it as the plan's new total, recorded as the round's `plan_shares_reserved`.
- **Recorded with its counts,** the same round is checked against this working when `buildLedger` builds it: each count that differs is a `recorded_differs` warning with both numbers.

## Writing a ledger as an Open Cap Format package *(1.1.0)*

`writeOcf(ledger, date)` writes the ledger as of a date as an [Open Cap Format](https://open-cap-table-coalition.github.io/Open-Cap-Format-OCF/) 1.2.0 package, the files another cap table tool reads: the manifest, with the company's name, incorporation date and state; each holder; each class of stock with its authorized shares; the plan; every lot as an issuance; every event up to the date as its transactions, from the first issuance on; and *(1.2.0)* a Financing for each round, naming the issuances it made.

- **What it gives:** each file's JSON (`content`) and its `text`, which the manifest's checksum is of, ready to zip. `readOcf` reads the files back to the ledger's table as of the date, with its issue order.
- **What OCF has no field for** is listed in `notes`, as an import lists it: anti-dilution, cumulative dividends, series that must convert together, a series participating without a cap, a note's maturity, a SAFE's amendment (its terms are written as amended). So is each choice the export makes, under [`OcfExportNoteCode`](#ocfexportnotecode). Each note also says it in words, its `text`, naming holders and classes by name and events by their ids.
- **What OCF asks for and the ledger doesn't record** is never guessed. Votes per share, a price paid that wasn't entered, a holder's kind, how a conversion rounds and the like are left out and listed in `toFill`, each by its file, its object's id and its field. Give them as `writeOcf(ledger, date, { fill })`, each with its `value`, and they're written in, with the checksums to match. Until each is filled in the package isn't complete OCF.
- **Numbers** are written to OCF's 10 decimal places at most: a price with more is rounded half up, and noted.
- **As OCF 1.2.0 has it:** a SAFE's and a note's exit multiple is a ratio, and a grant repriced by the date is written at its new exercise price, every security of it, its first issuance and each balance *(1.2.0)*, its earlier one and the repricing's date in its comments, since 1.2.0 has no repricing transaction. A recorded round's purchase is written with its amount as its `cost_basis` *(1.2.0)*, the total paid for it, and each series as it ranks on the date, since OCF gives a class one seniority. `readOcf` reads an exit multiple written either way, and a repricing transaction from a later OCF.
- **Where the company was formed** is written as its country and its state's code: a US state by its name or its code, "Delaware" or "DE", and *(1.2.0)* a place outside the US as ISO 3166-2 writes it, the country's code, a hyphen and the subdivision's, "BR-SC" or "CA-ON". Any other state isn't written, `state_not_written`, and the country is left to fill in.
- **An amount that was worked out, not paid** *(1.2.0)*: `readOcfLedger` works a purchase's amount out from its shares and price where a package gives none, which can be a dollar or two off what was wired. Name those purchases and they're written with no `cost_basis`, so the export doesn't say a sum was paid that the papers didn't: `writeOcf(ledger, date, { workedOutAmounts: { series_a: ["PA-1", "PA-2"] } })`, each round's or later closing's event id with its purchases' lots. Read again, the same amounts are worked out. An event or a lot that isn't a recorded purchase's is an `InputError`. Without the option every recorded purchase's amount is written.

The rules are in [`docs/ASSUMPTIONS.md`](https://github.com/spillpoint/spillpoint/blob/main/docs/ASSUMPTIONS.md), O16 to O21.

```js
import { readOcf, writeOcf } from "spillpoint";

const ledger = {
  company: { legal_name: "Ana Labs, Inc.", state: "DE", incorporated: "2023-01-10", authorized: [{ class: "common", shares: "12000000" }] },
  holders: [
    { id: "ana", name: "Ana (founder)", kind: "person" },
    { id: "ben", name: "Ben (engineer)", kind: "person" },
    { id: "seed", name: "Seed Fund", kind: "organization" },
  ],
  plan: { id: "plan", name: "2023 Stock Plan", returns_to_pool: true },
  events: [
    {
      id: "founding",
      date: "2023-01-10",
      type: "issue",
      security: { id: "common", name: "Common Stock", kind: "common" },
      issues: [{ lot: "CS-1", holder: "ana", shares: 9000000, price_paid: "0.0001" }],
    },
    { id: "plan", date: "2023-02-01", type: "plan_increase", shares_reserved: 1500000 },
    {
      id: "grant",
      date: "2023-02-01",
      type: "grant_options",
      grants: [{ lot: "OPT-1", holder: "ben", shares: 1200000, strike: "0.05", expires: "2033-02-01" }],
    },
    {
      id: "safe",
      date: "2024-06-01",
      type: "safes",
      safes: [{ id: "seed_safe", holder: "seed", purchase_amount: "1000000", post_money_cap: "10000000" }],
    },
  ],
};

const written = writeOcf(ledger, "2024-12-31");
console.log(written.files.map((f) => f.name).join(", "));
for (const b of written.toFill) console.log(`to fill: ${b.file}, ${b.id ?? "the package"}, ${b.field}`);

// What the papers say, for each blank the export lists.
const answers = { seniority: 1, votes_per_share: "1", generated_at: "2025-01-02T00:00:00Z" };
const filled = writeOcf(ledger, "2024-12-31", { fill: written.toFill.map((b) => ({ ...b, value: answers[b.field] })) });
console.log(`Left to fill: ${filled.toFill.length}`);

const read = readOcf(filled.files);
console.log(`Read back as of ${read.as_of}:`);
for (const p of read.cap_table.positions) console.log(`  ${p.holder} ${p.shares} ${p.security}`);
for (const s of read.cap_table.unconverted_safes) console.log(`  ${s.holder} SAFE $${s.purchase_amount}`);
console.log(`  unissued pool ${read.cap_table.unissued_pool}`);
```

Output:

```
Manifest.ocf.json, Stakeholders.ocf.json, StockClasses.ocf.json, StockPlans.ocf.json, Transactions.ocf.json, Financings.ocf.json
to fill: Transactions.ocf.json, tx:safe:1, seniority
to fill: StockClasses.ocf.json, common, votes_per_share
to fill: Manifest.ocf.json, the package, generated_at
Left to fill: 0
Read back as of 2024-12-31:
  ana 9000000 common
  ben 1200000 options_0.05
  seed SAFE $1000000
  unissued pool 300000
```

- **Three blanks:** how the SAFE ranks among SAFEs and notes, the common's votes per share, and when the package was made. None is in the ledger, so the export asks rather than guess.
- **Filled in,** each is written where it belongs, with the manifest's checksums to match, and nothing is left to fill.
- **Read back,** the package gives the ledger's table as of the date: the founder's common, the grant, the SAFE and the plan's 300,000 left.

## Reading an Open Cap Format export *(0.4.0)*

Open Cap Format (OCF) is developed by the Open Cap Table Coalition: https://open-cap-table-coalition.github.io/Open-Cap-Format-OCF/. spillpoint reads and writes files in that format.

`readOcf(files)` reads an OCF package, versions 1.0 to 1.2, and gives the cap table as of its date. OCF records a ledger of what was issued and what happened to it, not how a round was priced, so an import builds no rounds. You pass the package's files, each already parsed from JSON; opening a .zip is up to you.

```js
import { D, prepare, readCapTable, readOcf, solve, toCents } from "spillpoint";

const usd = (amount) => ({ amount, currency: "USD" });
const ratio = { numerator: "1", denominator: "1" };
const files = [
  {
    name: "Manifest.ocf.json",
    content: {
      file_type: "OCF_MANIFEST_FILE",
      ocf_version: "1.2.0",
      as_of: "2025-06-30",
      issuer: { object_type: "ISSUER", id: "example", legal_name: "Example, Inc." },
      stakeholders_files: [{ filepath: "Stakeholders.ocf.json" }],
      stock_classes_files: [{ filepath: "StockClasses.ocf.json" }],
      transactions_files: [{ filepath: "Transactions.ocf.json" }],
    },
  },
  {
    name: "Stakeholders.ocf.json",
    content: {
      file_type: "OCF_STAKEHOLDERS_FILE",
      items: [
        { object_type: "STAKEHOLDER", id: "ana", name: { legal_name: "Ana (founder)" }, stakeholder_type: "INDIVIDUAL" },
        { object_type: "STAKEHOLDER", id: "fund", name: { legal_name: "Seed Fund" }, stakeholder_type: "INSTITUTION" },
      ],
    },
  },
  {
    name: "StockClasses.ocf.json",
    content: {
      file_type: "OCF_STOCK_CLASSES_FILE",
      items: [
        {
          object_type: "STOCK_CLASS", id: "common", name: "Common Stock", class_type: "COMMON",
          default_id_prefix: "CS-", initial_shares_authorized: "20000000", votes_per_share: "1", seniority: "1",
        },
        {
          object_type: "STOCK_CLASS", id: "seed", name: "Seed Preferred", class_type: "PREFERRED",
          default_id_prefix: "PS-", initial_shares_authorized: "2000000", votes_per_share: "1", seniority: "2",
          price_per_share: usd("1.50"), liquidation_preference_multiple: "1",
          conversion_rights: [
            {
              type: "STOCK_CLASS_CONVERSION_RIGHT",
              converts_to_stock_class_id: "common",
              conversion_mechanism: { type: "RATIO_CONVERSION", conversion_price: usd("1.50"), ratio, rounding_type: "NORMAL" },
            },
          ],
        },
      ],
    },
  },
  {
    name: "Transactions.ocf.json",
    content: {
      file_type: "OCF_TRANSACTIONS_FILE",
      items: [
        {
          object_type: "TX_STOCK_ISSUANCE", id: "tx-1", date: "2022-01-10", security_id: "cs-1", custom_id: "CS-1",
          stakeholder_id: "ana", stock_class_id: "common", share_price: usd("0.0001"), quantity: "8000000", security_law_exemptions: [],
        },
        {
          object_type: "TX_STOCK_ISSUANCE", id: "tx-2", date: "2023-05-01", security_id: "ps-1", custom_id: "PS-1",
          stakeholder_id: "fund", stock_class_id: "seed", share_price: usd("1.50"), quantity: "2000000", security_law_exemptions: [],
        },
      ],
    },
  },
];

const imported = readOcf(files);
console.log(`as of ${imported.as_of}`);
for (const note of imported.report.notes) console.log(`report: ${note.code}${note.subject ? ` (${note.subject})` : ""}`);
for (const blank of imported.to_fill) console.log(`to fill in: ${blank.security}'s ${blank.field}`);

// OCF has no participation flag, and Seed gives no cap, so you say which it is.
imported.cap_table.securities.find((s) => s.id === "seed").participation = "non_participating";
const { answers } = solve(prepare(readCapTable(imported.cap_table)), new D("20000000"));
for (const line of answers[0].payout.lines) console.log(`${line.holder} on ${line.security}: $${toCents(line.amount)}`);
```

Output:

```
as of 2025-06-30
report: conversion_rounding_not_modeled (seed)
report: no_anti_dilution_field (seed)
report: no_dividend_field
report: no_conversion_group_field
report: no_carve_out_field
report: no_sale_date_field
to fill in: seed's participation
ana on common: $16000000.00
fund on seed: $4000000.00
```

- **The report** says what OCF couldn't carry, so the import read it a set way: the engine converts without rounding, and Seed has no anti-dilution. And OCF has no field at all for dividends, series that must convert together, a carve-out or the sale's date.
- **Seed's participation is blank.** OCF gives Seed no participation cap, which could mean non-participating or participating without a cap. Once you say which, the cap table reads like any other.
- **At $20M the fund converts:** its 20% as common is $4M, more than its $3M preference.

**What an import gives,** a `CapTableImport` *(0.6.0: the name both imports share; 0.7.0: its old name, `OcfImport`, is gone)*:
- `as_of`: the package's date.
- `cap_table`: the cap table in the input format below, with `null` wherever OCF doesn't settle a term. OCF has no participation flag, no anti-dilution, no cumulative dividends and no conversion groups, so those are left blank or noted.
- `issue_order` *(0.5.0)*: its preferred series, SAFEs and notes, earliest issued first, ready to pass as a `start` event's `issue_order` when you build a round on the import. A series is dated by its first issuance, and a SAFE or note by its own, or by the one it came from by a transfer. One dated the same day as a series counts as issued after it.
- `to_fill`: each blank, for you to fill in before `readCapTable`, which refuses a table with one left *(1.0)*.
- `report`: what was read, by object type; what was read and set aside, because it doesn't change payouts (`not_needed`), such as vesting, valuations and legends; and a `notes` line, by code, for each choice the import made. Each has a `code`, and where it's about something a `subject`, a `field` or a `transaction` *(1.2.0)*.

**Anything it won't read is refused** with an `ImportRefusal` *(0.6.0; 0.7.0: before, `readOcf` threw an `OcfRefusal`, a subclass, which is gone)*, carrying:
- its `format`: `"ocf"`
- its `kind`: `"unsupported"` for valid OCF that spillpoint doesn't model, or `"malformed"` for files that disagree with each other or with OCF
- a `term` naming the problem
- the `subject` it's about

**A transfer says where everything it moves went** *(1.2.0)*, or the package is refused:
- **Its `resulting_security_ids` add up** to its shares, options or warrants, or to a SAFE's or note's amount. OCF requires the list, with at least one security in it, each named once and issued in the package.
- **Stock stays in its class,** a warrant for its class, and options under their plan.
- **A security comes from one transaction.** One named by two, or as both a transaction's result and its balance, is refused. Several exercises, releases or conversions can deliver onto one certificate.

**A plan's pool** is what the plan reserves, less grants outstanding, shares delivered, and cancelled or expired grants that don't go back. From 1.2.0:
- **Its stock counts once,** when the plan first issues it, not again on a later certificate that names the plan. Stock retracted goes back.
- **A split multiplies what already left the plan.** The plan's total is as the package gives it. Where no pool adjustment is dated on or after the split, the total may still be in the old shares, and the note `plan_total_at_split` says so.

Nothing is skipped. The rules, each with its default, are O1 to O14 in [`docs/ASSUMPTIONS.md`](https://github.com/spillpoint/spillpoint/blob/main/docs/ASSUMPTIONS.md).

## Reading an Open Cap Format export with its history *(1.2.0)*

`readOcfLedger(files)` reads the same package as a company's ledger, each transaction a dated event, as [A company's ledger](#a-companys-ledger-110) has them. So the cap table works as of any date, not only the package's, each holder has a history, and each round is checked as a round recorded from its closing papers is. It takes the files as `readOcf` does.

```js
import { ledgerAsOf, readOcfLedger } from "spillpoint";

const usd = (amount) => ({ amount, currency: "USD" });
const ratio = { numerator: "1", denominator: "1" };
const files = [
  {
    name: "Manifest.ocf.json",
    content: {
      file_type: "OCF_MANIFEST_FILE",
      ocf_version: "1.2.0",
      as_of: "2025-06-30",
      issuer: {
        object_type: "ISSUER", id: "example", legal_name: "Example, Inc.",
        formation_date: "2022-01-03", country_of_formation: "US", country_subdivision_of_formation: "DE",
      },
      stakeholders_files: [{ filepath: "Stakeholders.ocf.json" }],
      stock_classes_files: [{ filepath: "StockClasses.ocf.json" }],
      transactions_files: [{ filepath: "Transactions.ocf.json" }],
    },
  },
  {
    name: "Stakeholders.ocf.json",
    content: {
      file_type: "OCF_STAKEHOLDERS_FILE",
      items: [
        { object_type: "STAKEHOLDER", id: "ana", name: { legal_name: "Ana (founder)" }, stakeholder_type: "INDIVIDUAL" },
        { object_type: "STAKEHOLDER", id: "fund", name: { legal_name: "Seed Fund" }, stakeholder_type: "INSTITUTION" },
      ],
    },
  },
  {
    name: "StockClasses.ocf.json",
    content: {
      file_type: "OCF_STOCK_CLASSES_FILE",
      items: [
        {
          object_type: "STOCK_CLASS", id: "common", name: "Common Stock", class_type: "COMMON",
          default_id_prefix: "CS-", initial_shares_authorized: "20000000", votes_per_share: "1", seniority: "1",
        },
        {
          object_type: "STOCK_CLASS", id: "seed", name: "Seed Preferred", class_type: "PREFERRED",
          default_id_prefix: "PS-", initial_shares_authorized: "2000000", votes_per_share: "1", seniority: "2",
          price_per_share: usd("1.50"), liquidation_preference_multiple: "1", participation_cap_multiple: "1",
          conversion_rights: [
            {
              type: "STOCK_CLASS_CONVERSION_RIGHT",
              converts_to_stock_class_id: "common",
              conversion_mechanism: { type: "RATIO_CONVERSION", conversion_price: usd("1.50"), ratio, rounding_type: "NORMAL" },
            },
          ],
        },
      ],
    },
  },
  {
    name: "Transactions.ocf.json",
    content: {
      file_type: "OCF_TRANSACTIONS_FILE",
      items: [
        {
          object_type: "TX_STOCK_ISSUANCE", id: "tx-1", date: "2022-01-10", security_id: "cs-1", custom_id: "CS-1",
          stakeholder_id: "ana", stock_class_id: "common", share_price: usd("0.0001"), quantity: "8000000", security_law_exemptions: [],
        },
        {
          object_type: "TX_STOCK_ISSUANCE", id: "tx-2", date: "2023-05-01", security_id: "ps-1", custom_id: "PS-1",
          stakeholder_id: "fund", stock_class_id: "seed", share_price: usd("1.50"), quantity: "2000000",
          cost_basis: usd("3000000"), security_law_exemptions: [],
        },
      ],
    },
  },
];

const history = readOcfLedger(files);
for (const event of history.ledger.events) {
  const from = history.sources.find((s) => s.event === event.id).from;
  console.log(`${event.date} ${event.id}: ${event.type}, from ${from.join(", ")}`);
}
for (const note of history.report.notes) if (note.subject) console.log(`report: ${note.code} (${note.subject})`);
for (const date of ["2022-12-31", history.as_of]) {
  const { capTable } = ledgerAsOf(history.ledger, date);
  console.log(`as of ${date}: ${capTable.positions.map((p) => `${p.holder} ${p.shares} ${p.security}`).join(", ")}`);
}
```

Output:

```
2022-01-10 tx-1: issue, from tx-1
2023-05-01 seed: recorded_round, from tx-2
report: no_anti_dilution_field (seed)
report: participation_cap_includes_preference (seed)
report: conversion_rounding_not_modeled (seed)
report: no_term_sheet_field (seed)
as of 2022-12-31: ana 8000000 common
as of 2025-06-30: ana 8000000 common, fund 2000000 seed
```

- **Each transaction is an event,** under its id. Where OCF writes one thing as several transactions, they're one event: an exercise and the stock it issues, a transfer and its results, a round. Each event's `sources` name what it was read from.
- **The Seed is a recorded round,** the class's first issuance at its stated price, its purchase's amount the issuance's `cost_basis`. OCF has no field for the term sheet's pre-money or pool target, so the round's check (`buildLedger`'s warnings) compares what the closing papers give.
- **As of Dec 31, 2022,** the table is Ana's alone. `readOcf` gives only the package's date.

**What it gives,** an `OcfLedgerImport`, snake_case like `readOcf`'s, since it's case-file data:
- `as_of`: the package's date.
- `ledger`: what `buildLedger` and `ledgerAsOf` read: `company`, `holders`, `plan` and `events`, with `null` for each blank. The company's `state` is its subdivision's code, "DE", with its country's before it outside the US, "BR-SC", as `writeOcf` reads it.
- `to_fill`: the blanks, as `readOcf` lists them, for every series, SAFE and note in the history, and the plan's question where OCF doesn't settle it, `{plan, field: "returns_to_pool"}`. Two differ from `readOcf`'s:
  - `original_issue_price` is asked only for a series of its own that SAFEs or notes converted into, `null` in its round's conversion. A round's own price is its purchases' where its class gives none.
  - `conversion_price`, where a class gives no conversion right, has nothing `null` in the ledger: a recorded round issues a series converting at its issue price. If it converts at any other, the ledger can't hold it, so use `readOcf`'s table.
- `report`: `readOcf`'s counts, a Financing read; `readOcf`'s notes that still apply, and the history's own, listed under [Stable from 1.0](#stable-from-10).
- `export_answers`: what the package says that `writeOcf` would ask of this ledger, `{file, id, field, value}`, to pass as `fill`.
- `sources`: each event's OCF ids, `{event, from}`, each an `OcfLedgerSource`.

**How it reads and checks:**
- **`readOcf` runs first:** what it refuses, this refuses, with the same `ImportRefusal`.
- **What only the history needs** is an `ImportRefusal` too, on a package `readOcf` reads: a plan with no name, a repurchase with no price, or a conversion naming a security the package doesn't have. The terms are `readOcf`'s, such as `missing_field`, `bad_value` and `unknown_security`. An empty field the ledger can do without is read as one left out.
- **Then the history:** its events by date, a date's splits first, then file order.
- **Then a check, every time:** the ledger's cap table as of the package's date has to be `readOcf`'s, but for what its notes name, such as plan stock back in a plan that returns it.

**What the ledger can't hold is a `HistoryRefusal`:**
- its `term`, a `HistoryTerm`, listed under [Stable from 1.0](#stable-from-10)
- the OCF `transaction` it's on
- its `date`
- words naming the transaction and the rule

Some examples: options transferred, RSUs, stock converted outside a round, or a Financing naming two classes' purchases. The package still reads with `readOcf`, as a starting table, so catch both refusals and fall back to it. The rules are O22 to O28 in [`docs/ASSUMPTIONS.md`](https://github.com/spillpoint/spillpoint/blob/main/docs/ASSUMPTIONS.md).

## Reading an OCX workbook *(0.6.0)*

OCX is developed by the Open Cap Table Coalition: https://github.com/Open-Cap-Table-Coalition/ocx. spillpoint reads files in that format.

`readOcx(workbook)` reads an OCX workbook, the Coalition's spreadsheet layout of a cap table, and gives the cap table as of its as-of date. It reads two layouts, told apart by their tabs and headers, not by the version written in the workbook:
- **0.4/0.5,** the Coalition's reference workbooks: `Summary Snapshot`, `Stakeholder Snapshot` and `Context`, with each series' terms in Context's Financing History.
- **0.7,** as one real export lays it out, from a cap table app other than Carta: `Summary View`, `Stakeholder View`, a ledger for each class and plan, and a `Warrants Ledger` and `SAFEs Ledger`. That export had no preferred stock, so 0.7's preferred is read by the same rules as its common, and no real export has shown it yet.

**One Carta export has been tried,** a founder's, in the 0.4/0.5 layout. 0.7.0 refused it because its Financing History had no `Participating (Y/N)` column, which 1.0 reads *(1.0)*, asking each preferred series' participation. Whether the rest of it reads isn't known yet.

The engine never opens a spreadsheet. You pass each tab's cells as the .xlsx stored them, as an `OcxWorkbook`: the date system, and each tab's name and cells, each with its address, its kind, its text exactly as stored and whether it holds a formula. A number is the text the spreadsheet stored, never a JavaScript number. Opening the .xlsx is up to you; the page's reader is in the repository, [`apps/dashboard/src/xlsx.ts`](https://github.com/spillpoint/spillpoint/blob/main/apps/dashboard/src/xlsx.ts), not in the package.

```js
import { D, prepare, readCapTable, readOcx, solve, toCents } from "spillpoint";

// A tab as rows of cells, each cell's text as the spreadsheet stored it.
const tab = (name, rows) => ({
  name,
  cells: rows.flatMap((row, r) =>
    row.flatMap((text, c) =>
      text === "" ? [] : [{ address: `${"ABCDEFGHI"[c]}${r + 1}`, kind: /^\d+(\.\d+)?$/.test(text) ? "number" : "text", text, formula: false }],
    ),
  ),
});

const workbook = {
  dateSystem: 1900,
  sheets: [
    tab("Summary Snapshot", [
      ["As of 2025.06.30"],
      ["Share Class", "Outstanding Shares", "Liquidation Preference", "Security Type", "# of Securities", "Outstanding Amount", "Discount", "Valuation Cap"],
      ["Common Stock"],
      ["Common Stock", "8000000", "N/A"],
      ["Preferred Stock"],
      ["Seed Preferred", "2000000", "3000000"],
    ]),
    tab("Stakeholder Snapshot", [
      ["As of 2025.06.30"],
      ["Stakeholder", "Stakeholder Group", "Common Stock", "Seed Preferred (outstanding) (1.0000)", "Total Stock (outstanding)"],
      ["Ana (founder)", "", "8000000", "0", "8000000"],
      ["Seed Fund", "", "0", "2000000", "2000000"],
    ]),
    tab("Context", [
      ["Financing History"],
      ["Round", "Initial Closing Date", "Original Issue Price", "Adjusted Conversion Price", "Conversion Ratio", "Liquidation Multiple", "Participating (Y/N)", "Participation Cap"],
      ["Seed", "2023.05.01", "1.5", "1.5", "1", "1", "N", "N/A"],
      [],
      ["Stock Plan Details"],
      ["Plan Name", "Outstanding RSUs", "Shares Available for Grant"],
    ]),
  ],
};

const imported = readOcx(workbook);
console.log(`as of ${imported.as_of}`);
for (const note of imported.report.notes) console.log(`report: ${note.code}${note.subject ? ` (${note.subject})` : ""}`);
for (const blank of imported.to_fill) console.log(`to fill in: ${blank.security ?? "the cap table"}'s ${blank.field}`);

// OCX has no seniority, so you give the order the preferred is paid in.
imported.cap_table.seniority = [["seed_preferred"]];
const { answers } = solve(prepare(readCapTable(imported.cap_table)), new D("20000000"));
for (const line of answers[0].payout.lines) console.log(`${line.holder} on ${line.security}: $${toCents(line.amount)}`);
```

Output:

```
as of 2025-06-30
report: no_dividend_field
report: no_conversion_group_field
report: no_carve_out_field
report: no_sale_date_field
report: no_seniority_field
report: no_anti_dilution_field (seed_preferred)
to fill in: the cap table's seniority
ana_founder on common_stock: $16000000.00
seed_fund on seed_preferred: $4000000.00
```

- **The workbook** is the OCF example's company, in 0.4/0.5's layout, cut to the tabs and headers the reader needs. Seed's terms come from its Financing History row.
- **Seniority is always blank** where there's preferred stock, since no OCX layout has it. Once you give it, the cap table reads like any other.
- **Ids** are made from names, since OCX has none: "Ana (founder)" is `ana_founder`.

**What an import gives** is a `CapTableImport`, as `readOcf` gives (above): `as_of`, `cap_table` with `null` wherever the workbook doesn't settle a term, `issue_order`, `to_fill` and `report`. Nothing is guessed. Besides seniority, what a workbook can leave blank:
- **In either layout:** a convertible note's interest rate, issue date, base and repayment multiple, since a note comes from the summary's convertibles table, which gives only its amount, cap and discount.
- **In 0.4/0.5:** each option, award and warrant column's strike, since the layout heads a column by plan or class, never by strike. One strike can't be right for a column whose grants have several, so the project's page asks whether they share one, and stops if they don't.
- **In 0.7:** a SAFE's kind of cap, where its ledger doesn't say "Post Money" or "Pre Money". And without Financing History, a series' conversion price, multiple and participation, and its issue price too, unless its certificates all have the same one.

**SAFEs:** in 0.7, each SAFE with its holder, from the `SAFEs Ledger`. In 0.4/0.5, each row of the summary's convertibles table is one SAFE for the row's total, held by a holder made for it and named for it ("Post-money SAFEs, $12,000,000 cap (2)"), since the table gives no holders. For a row of identical SAFEs, a reference test shows this pays the row what its SAFEs would get one by one, post-money or pre-money.

**Numbers** are read to 15 significant digits, a spreadsheet's precision, from the text it stored, so 0.20000000000000001 is 0.2. **Dates** may be day counts, in the 1900 or 1904 date system, or text: `YYYY-MM-DD`, `YYYY.MM.DD`, or 0.7's "As of Fri, 31 Oct 2025". **A total that's a formula with no saved value,** as some exports write, isn't checked, and the report says so (`formula_totals_skipped`).

**Anything it won't read is refused** with an `ImportRefusal`, its `format` `"ocx"`, its `kind` `"unsupported"` or `"malformed"`, and a `term`. Its `subject` is the workbook's own text, since OCX has no ids: a holder's or class's name, a row's certificate number, a tab, or a tab and header, "Common Stock Ledger: No. Shares Outstanding". The rules, each with its default, are OX1 to OX14 in [`docs/ASSUMPTIONS.md`](https://github.com/spillpoint/spillpoint/blob/main/docs/ASSUMPTIONS.md).

## What it covers

Items marked *(0.2.0)*, *(0.3.0)*, *(0.4.0)*, *(0.5.0)*, *(0.6.0)*, *(0.7.0)*, *(1.0)*, *(1.1.0)* or *(1.2.0)* are new in that version.

**The exit waterfall** on an existing cap table:
- **Seniority tiers.** Series in the same tier are paid pari passu, and a shortfall is shared by preference amount.
- **Preferences** of any multiple.
- **Participation:** non-participating, participating, and participating with a cap.
- **Conversion:** each series converts when that pays it more. Series that must convert together decide by a class vote.
- **Cumulative dividends** *(0.2.0)*, added to the preference at 1x, on top of its multiple:
  - **Simple,** Actual/365 on the original issue price, or **compounding** annually on the accrual start's anniversaries, with the part-year after the last one simple.
  - **On conversion** they are forfeited, or, under a toggle, paid in cash in the series' own tier.
  - **The exit needs an `exit_date`,** the day they accrue to.
- **SAFEs still outstanding at the sale** *(0.2.0)*, each taking the greater of its Cash-Out Amount and its Conversion Amount (YC):
  - **The Cash-Out Amount,** its purchase amount, is paid ahead of common. Alongside preferred it ranks with the most junior tier, or with the series it names (`cash_out_ranks_with`).
  - **The Conversion Amount:** a post-money SAFE converts at its cap ÷ one Liquidity Capitalization for the company, which counts every SAFE that converts and leaves out series keeping their preference, with any warrant shares exercised into one *(0.5.0)*. A pre-money SAFE's count leaves out the pool, the SAFEs and the notes. A discount applies only with no cap, at the sale's common price less the discount, where that price exists.
  - **With no cap, converting is worth exactly** its purchase amount ÷ (1 − discount), taken out of what is left after the preferences first. That holds beside capped participating preferred too, which stops at its cap in what remains *(0.3.0)*.
  - **Several SAFEs** share a shortfall pro rata. A SAFE takes its Conversion Amount only when that strictly pays more.
  - **The SAFEs decide last** *(0.5.0)*: the series, warrants and notes decide first, each weighing its choice with the SAFEs then paid as their terms pay them, and the SAFEs take the greater of their two amounts after. Where several SAFEs could each convert only because the others do, they convert: a post-money SAFE is promised a fixed share once they all do. Before 0.5.0, a non-participating series near its conversion beside post-money SAFEs could stop the breakpoint search with "went round in a circle", and two equal SAFEs could have two answers over a range of exit values.
- **Convertible notes still outstanding at the sale** *(0.2.0)*, each taking the greater of repayment and conversion:
  - **Repayment,** a multiple of principal plus simple interest to the exit date, is debt, paid ahead of all equity. Several notes share a shortfall pro rata.
  - **Conversion:** principal plus interest converts at the pre-money cap ÷ the share count just before the sale (with the pool, without it, or common only), leaving out the notes. With no cap it converts at the sale's common price less its discount, where that price exists, worth exactly principal plus interest ÷ (1 − discount), beside capped participating preferred too *(0.3.0)*. A note with neither is only repaid.
  - **A note converts only when that strictly pays more.**
  - **Beside SAFEs** *(0.5.0)*: a note with a cap beside SAFEs with post-money caps. Its repayment is paid first, and once it converts, its shares count in the SAFEs' Liquidity Capitalization; its own base counts no SAFE.
- **Escrow and earnouts** *(0.2.0)*: proceeds paid over time. `paySchedule` pays each payment's take on cumulative proceeds, as if everything so far had been paid at closing, with every decision re-made at each step.
  - **A take is negative** when a later payment lowers a holder's running total, as when it tips a series into converting. It is reported as is, and `lowered` names the holders it falls for.
- **Management carve-outs** *(0.2.0)*: a percentage of the exit value, in marginal tiers like tax brackets, paid to listed people under the security `"carve_out"`.
  - **Before the preferences,** the default.
  - **Alongside them,** sharing the most senior tier pro rata by claim. While that tier isn't paid in full, payouts curve. A breakpoint on a curve is where the formula changes, and the breakpoints either side of a curved stretch say so (`curveBelow`, `curveAbove`). That includes where a warrant for a series in that tier comes into the money, a kink on the curve *(0.3.0)*; any other decision changing on a curve stops the breakpoint finder with a `NoAnswerError`.
  - **A term of the sale** *(0.3.0)*: the exit input can carry it, so a company built from its rounds can have one. It may still be on the cap table instead, but not on both.
- **Options at any number of strikes,** exercised once they're in the money. The strike money joins the proceeds, and option payouts are reported net of strike.
- **Warrants** *(0.2.0)*, for common or for a preferred series:
  - **Each warrant decides for itself** whether to exercise: once what it buys is worth more than the strike. Where exercising pays it nothing more, it isn't exercised, even where that changes what the SAFEs get *(0.5.0)*.
  - **A warrant for a series** adds its shares to the series, with the series' preference per share, participation, cap and conversion.
  - **The strike money joins the proceeds,** and warrant payouts are reported net of strike.
- **Breakpoints with plain-English reasons:**
  - a tier paid in full
  - a cap reached
  - options or a warrant coming into the money
  - a carve-out's tier ending *(0.2.0)*
  - a SAFE's Cash-Out Amount paid in full, or the SAFE switching to its Conversion Amount *(0.2.0)*
  - a note repaid in full, or switching to conversion *(0.2.0)*
  - a series or a group converting
  - payouts jumping when a group's vote flips, or when a series or note converting moves the SAFEs *(0.5.0)*
- **A faster breakpoint search** *(0.5.0)*: with the decisions fixed, every amount moves in a straight line until the formula changes, so the search reuses its work from one exit value to the next. A table with many SAFEs no longer takes minutes.

**Building a cap table from a company's events,** each event giving the cap table after it:
- **A starting cap table** *(0.5.0)*: the first event may be the cap table the company stands at, entered or imported, and the events after it build on it. Beside it goes the order its series, SAFEs and notes were issued in, which decides whether a SAFE or note converting in a down round counts against a series. With none given, its SAFEs and notes count as issued after its series.
- **Shares issued,** including a percentage of the company after the issue.
- **The option pool:** created at a percentage of fully diluted shares. Grants come out of it, one option class per strike.
- **Cumulative dividends on a priced round's series** *(0.2.0)*: they accrue from the round's date. The series its SAFEs and notes convert into carry the same terms, on their own issue price.
- **Warrants issued** *(0.2.0)*: counted like options everywhere a count includes issued options. That covers a round's price and pool top-up, a SAFE's Company Capitalization, a note's base, the pro-rata base and broad-based anti-dilution. They aren't drawn from the pool, and issuing them never triggers anti-dilution.
- **Priced rounds:**
  - **The price** is solved exactly, with the pool topped up to its target in the pre-money. Only the shares actually issued are rounded down.
  - **Or the price is given** *(1.1.0)*, as a purchase agreement states it, in place of the pre-money. The round is then worked out at that price by the same rules, with nothing to solve, and gives the pre-money valuation the price implies: the price × the post-money fully diluted shares the round is priced on, less the new money. At the price a round solves to, it builds the same table.
  - **One issuance per holder** in a round, however many investment lines it has.
- **SAFEs:**
  - **Post-money (YC):** its cap divides by a Company Capitalization that counts the pool before the round and the SAFEs themselves. It also counts the notes and other SAFEs converting beside it, at their exact conversion shares, solved together with the round's price *(0.3.0)*.
  - **Pre-money:** its Company Capitalization counts the pool's increase and no SAFE or note.
  - **Either kind** converts at the lower of its cap price and its discount price, into "… (from SAFEs)".
- **Convertible notes:**
  - **What converts:** principal plus simple interest, Actual/365, to the round's date.
  - **The price:** the lower of the cap price and the discount price.
  - **The base** the cap divides by: with the pool, without it, or common only.
  - **They convert into** "… (from notes)".
- **Pro-rata entitlements** (NVCA): converting SAFEs and notes count in the base at their whole shares. An investment above the entitlement is refused, with the amount to mark pro-rata and the rest to enter as an ordinary investment.
- **Anti-dilution in a down round:**
  - **Methods:** broad-based weighted average, narrow-based weighted average, and full ratchet.
  - **Toggles:** the unissued pool in A, the adjustment shares in the round's price, and rounding the new conversion price to $0.0001 or $0.01.
  - **With SAFEs and notes converting** *(0.3.0)*: each conversion is a piece of the round of its own, tested at the price it converts at, as the new money is at the round's price. A series is adjusted when any piece is priced below its conversion price, and only those pieces count in B and C: what was paid (a SAFE's purchase amount, a note's principal plus interest) and their shares. Each adjustment reports its `pieces`, each with its `kind` (`"new_money"`, `"safe"` or `"note"`), its `id` (null for the new money), its `price`, whether it was `counted`, and its shares `inA` where it counted there instead *(0.7.0: before, a `piece` field, "new money" or an id)*.
  - **A conversion that doesn't count against a series** goes into its A at the shares it receives: when the round exempts conversions (`anti_dilution_exempts_conversions`, a charter carve-out or a waiver), or when the SAFE or note was issued before the series *(0.3.0)*.
- **Pay-to-play:**
  - **Each holder's requirement** is its share of the named series × the amount offered.
  - **A holder that doesn't buy it** converts to common, all of its preferred or, under a toggle, the fraction it didn't buy.
  - **Several series** may be named, each with its own ratio.
  - **The price:** the round is priced after the conversion, or before it under a toggle.
  - **SAFEs and notes converting in the round** *(0.3.0)*: a SAFE's Company Capitalization and a note's base count the cap table the round is priced on.

Each round reports what it worked out: the price, each SAFE's and note's conversion, the pro-rata entitlements, each anti-dilution adjustment, and each pay-to-play holder's outcome.

**An Open Cap Format export** *(0.4.0)*, read into a cap table: stakeholders, stock classes, the share ledger, plans and the unissued pool, options and RSUs, warrants, and SAFEs and notes still outstanding. See [Reading an Open Cap Format export](#reading-an-open-cap-format-export-040).

**The same export with its history** *(1.2.0)*, read into a company's ledger: each transaction a dated event, each round checked as one recorded from its closing papers is, the cap table as of any date, and what the package says that an export of the ledger would ask. See [Reading an Open Cap Format export with its history](#reading-an-open-cap-format-export-with-its-history-120).

**An OCX workbook** *(0.6.0)*, in its 0.4/0.5 or 0.7 layout, read into a cap table: holders, classes with their terms, holdings, options, warrants, the unissued pool, and SAFEs and notes still outstanding. See [Reading an OCX workbook](#reading-an-ocx-workbook-060).

**A company's ledger** *(1.1.0)*: its papers as dated events, today's and the ledger's own (a plan's reserve increased, exercises, cancellations, repricings, repurchases, transfers, a split, a SAFE or note repaid, cancelled or amended, a round recorded from its closing papers and its later closings), with the cap table after each, what each moved lot by lot, the pool's change and what's worth checking; the cap table as of any date; and a recorded round checked against its terms at its stated price. See [A company's ledger](#a-companys-ledger-110).

**An Open Cap Format package** *(1.1.0)*, written from the ledger as of a date, with a Financing for each round *(1.2.0)*, what OCF has no field for noted and what OCF asks for that the ledger doesn't record listed to fill in. See [Writing a ledger as an Open Cap Format package](#writing-a-ledger-as-an-open-cap-format-package-110).

## What it refuses

**Nothing is ever ignored.** A term the engine doesn't model is refused with an `UnsupportedTermError`, which names the term. Don't assume anything below is supported. An import refuses with an `ImportRefusal` instead *(0.4.0 for OCF, 0.6.0 for OCX; the name since 0.6.0)*: see [Reading an Open Cap Format export](#reading-an-open-cap-format-export-040) and [Reading an OCX workbook](#reading-an-ocx-workbook-060). An export whose history the ledger can't hold is refused with a `HistoryRefusal` *(1.2.0)*, and still reads with `readOcf`.

**Not settled yet.** No worked test case settles these, so they're refused:
- **Full-ratchet or narrow-based anti-dilution in a round that converts SAFEs or notes** *(0.3.0: before, any anti-dilution there)*.
- **A SAFE or note converting at its discount and counted in a series' anti-dilution A,** because the round exempts conversions or it was issued before the series, in a round that adjusts that series with the adjustment shares in its price. The price would be the root of a quadratic, not exact. Where nothing adjusts the series, it builds.
- More than one group of series that must convert together.
- Notes with compound interest, or with a post-money cap.
- Cumulative dividends added to what converts, rather than paid in cash on conversion.
- At a sale *(0.2.0)*: more than one SAFE unless each has a post-money cap; a pre-money SAFE alongside preferred stock; more than one note unless each has a cap; a note alongside a carve-out; and a note alongside a SAFE, unless the note has a cap and every SAFE a post-money cap *(0.5.0: before, any note alongside a SAFE)*. Since 0.5.0 `readInputs` refuses these on a cap table built from rounds too; before, it didn't check one.
- Cumulative dividends on a series issued by an `issue` event, rather than a priced round.

**Refused by design,** with an `InputError`:
- a pro-rata investment above the investor's entitlement (the message gives the amount to mark pro-rata, and says to enter the rest as an ordinary investment)
- a pro-rata investment in a round where a SAFE or note stays outstanding
- a pro-rata investment in a pay-to-play round, where the pay-to-play requirement takes the place of pro-rata (enter it as an ordinary investment)

**Stopped rather than guessed,** with a `NoAnswerError` *(0.5.0)*:
- **More than one stable answer** that pays holders differently, such as two non-participating series at the same price beside post-money SAFEs. spillpoint doesn't pick one. Reporting both is planned.
- **More than 12 SAFEs at a sale** whose answer doesn't settle from "every SAFE converts": there are too many to weigh every combination.

**Where a second answer could go unseen** *(0.5.0)*:
- **With more than 12 series, warrants and notes deciding,** not every combination is checked. Where solving from both ends reaches the same answer, that one is given.
- **Where payouts curve,** with a carve-out alongside the preferences, the breakpoint search checks for a second answer only at the exit values it reads.

## Inputs

**An exit input** is plain JSON:
- `cap_table`, with:
  - `holders`
  - `securities` (`common`, `option` with a `strike`, `warrant` with a `strike` and an `underlying`, `"common"` or a preferred series, and `preferred` with its terms, including an optional `cumulative_dividend`: `rate`, `method` (`simple` or `compounding`), `accrual_start` and `on_conversion` (`forfeited` or `paid`))
  - `seniority`: the preference tiers, most senior first
  - optional `conversion_groups`
  - `positions`: shares held, per holder and security
  - optional `unissued_pool`: left out, there's none. An explicit `null` is refused, as it is for a preferred series' `conversion_price`, where leaving it out means the issue price, and a note's `conversion_base`, where it means `with_pool` *(1.0)*
  - optional `unconverted_safes` *(0.2.0)*: SAFEs still outstanding, each with an `id`, `holder`, `purchase_amount`, `post_money_cap` or `pre_money_cap`, `discount`, and optionally `cash_out_ranks_with`. Post-money SAFEs whose purchase amounts ÷ caps add up to 1 or more are refused at a sale and by `prepare`: they'd own the whole company, so a cap may be mistyped *(1.0)*
  - optional `unconverted_notes` *(0.2.0)*: notes still outstanding, with the fields of the `notes` event below; the exit then needs an `exit_date`
  - optional `carve_out` *(0.2.0)*: `timing` (`before_preferences` or `alongside_preferences`), `tiers` (`from`, `to`, `percent`) and `allocation` (`holder`, `percent`)
- `range`: the exit values to analyse
- `exit_values`: the points to report
- `exit_date`, as `YYYY-MM-DD`: needed when a series has cumulative dividends or a note is outstanding *(0.2.0)*
- optional `payment_schedules` *(0.2.0)*: each with an `id`, a `description`, and `payments`, each a `label` and an `amount`
- optional `carve_out` *(0.3.0)*: a carve-out as a term of the sale, in the same fields as the cap table's, which then must not have one. It works on a cap table built from rounds (`cap_table_after_event`).

**A company built from its rounds** (`buildCapTables`, `readInputs`) is `holders` and `events`, each event with an `id`, a `date` and a `type`:

| `type` | Fields |
|---|---|
| `start` *(0.5.0)* | The first event only. `cap_table`, in the exit input's format above, with no `carve_out`, since a carve-out is a term of the sale. Its holders must be in `holders`, by the same names. The at-a-sale limits on SAFEs and notes don't apply to it, since a round after it may convert them. Optional: `issue_order`, each preferred series, SAFE and note in it once, earliest issued first |
| `issue` | `security`, and `issues`: `holder` and `shares` |
| `issue_percent` | `security`, `holder`, and `percent` of the company after the issue |
| `create_pool` | `percent` of fully diluted shares after it |
| `grant_options` | `grants`: `holder`, `shares` and `strike` |
| `issue_warrants` *(0.2.0)* | `warrants`: `holder`, `shares`, `strike` and `underlying`, `"common"` or a preferred series already issued |
| `safes` | `safes`: `id`, `holder`, `purchase_amount`, `post_money_cap` or `pre_money_cap`, and `discount` |
| `notes` | `notes`: `id`, `holder`, `principal`, `interest_rate`, `issue_date`, `valuation_cap`, `conversion_base`, `discount` and `repayment_multiple` |
| `priced_round` | `series` (which may have a `cumulative_dividend` with no `accrual_start`, *0.2.0*), `pre_money` or, in its place, `price_per_share` *(1.1.0)*, `investments` (`holder`, `amount`, and `pro_rata`), `pool_target_unissued_percent_post` and `seniority`. The seniority may leave out the series the round's SAFEs and notes convert into; they then rank alongside its new series. Optional: `convert_safes`, `convert_notes`, `pay_to_play`, and the pro-rata and anti-dilution toggles, `anti_dilution_exempts_conversions` among them *(0.3.0)* |

`readInputs` takes `holders`, `events` and an `exit` with `cap_table_after_event` naming the event whose cap table the exit runs on. The project's [`cases`](https://github.com/spillpoint/spillpoint/tree/main/cases) folder has a worked input for each term, with its expected results.

**Exact numbers are strings:** `"1.5"`, or `"2867562476/1309104599"` for a value whose decimal repeats. Share counts may be plain integers. Floats are refused, because they may already have lost the exact value.

`readExit`, `readCapTable`, `readInputs` and `buildCapTables` check everything. A malformed input throws an `InputError` naming the field. Unknown fields are errors too, so a misspelt term can't be silently ignored.

Every modeling choice the engine makes is written down, with its default, in the project's [`docs/ASSUMPTIONS.md`](https://github.com/spillpoint/spillpoint/blob/main/docs/ASSUMPTIONS.md). The rules themselves are in [`docs/SPEC.md`](https://github.com/spillpoint/spillpoint/blob/main/docs/SPEC.md).

## Numbers

All money and share math uses [decimal.js](https://github.com/MikeMcl/decimal.js) at 40 significant digits, never floating point. Amounts are reported as Decimals: use `toCents` to round half-up to the cent, or `new D("20000000")` to make one. `toCents` rounds to 20 places first *(1.0)*: 40-digit arithmetic can leave an amount that's exactly a half cent a hair under it, and before 1.0 that showed a cent low. The engine is checked against an independent calculator that uses exact fractions, and agrees with it to the cent.

**`D` is decimal.js's `Decimal`,** at 40 significant digits with half-up rounding *(0.7.0: said here)*. Every amount, price and share count the API takes or returns is one, so it's part of the API: a major decimal.js release that changes `Decimal` would be a major spillpoint release. spillpoint stays on decimal.js 10 (`^10.6.0`), and moves to a new major only with a new major of its own.

## API

| Function | What it does |
|---|---|
| `readExit(json)`, `readCapTable(json)` | Read and check an input. |
| `buildCapTables(company)` | Build the cap table after each event, with what the event worked out. The SAFEs and notes still outstanding are on its `capTable` *(0.7.0: no longer also beside it)*. A priced round's details give its `preMoney` *(1.1.0)*: its own, or the one its `price_per_share` implies. |
| `readInputs(json)` | Read `holders`, `events` and an `exit` on the cap table after one of the events. SAFEs and notes still outstanding there are paid *(0.2.0)*. |
| `readOcf(files)` *(0.4.0)* | Read an Open Cap Format package: the cap table as of its date, the terms to fill in, and a report. |
| `readOcfLedger(files)` *(1.2.0)* | Read an Open Cap Format package with its history, as a ledger: `as_of`, the `ledger`, the terms `to_fill`, a `report`, the `export_answers` and each event's `sources`. See [Reading an Open Cap Format export with its history](#reading-an-open-cap-format-export-with-its-history-120). |
| `readOcx(workbook)` *(0.6.0)* | Read an OCX workbook, given as its tabs' cells: the cap table as of its as-of date, the terms to fill in, and a report. |
| `buildLedger(ledger)` *(1.1.0)* | Build a company's ledger: after each event its `capTable`, its `details`, its `movements` (each a lot's, a SAFE's or a note's change, with what's left after), its `poolChange`, its `warnings` and its `issueOrder`. See [A company's ledger](#a-companys-ledger-110). |
| `workOutRecordedRound(ledger, event)` *(1.1.0)* | A recorded round, or a later closing's round, worked out at its stated price from what it records but its counts, as its check works it out: its `purchases`, `conversions` (each with its `method` since 1.1.0's 11l2, whether its cap or its discount set its price), `pool`, `conversionPrices` and `preMoney`, or, where it can't be yet, `notWorkedOut` saying why, with the purchases given still worked out. Every event before the round is built first. |
| `ledgerAsOf(ledger, date)` *(1.1.0)* | The ledger's cap table as of a date: its `event`, the last one dated on or before it, or null; its `capTable`, grants past their expiry out; the `warnings` that depend on the date; its `issueOrder`; and `authorized`, each class of stock's authorized shares recorded by then, `{security, shares}`, in the table's order, a class with none recorded left out. |
| `writeOcf(ledger, date, { fill, workedOutAmounts }?)` *(1.1.0)* | The ledger as of a date as an Open Cap Format package: its `files`, the manifest first, each with its `content` and `text`; its `notes`, what OCF has no field for and how it wrote what it did; and `toFill`, what OCF asks for that the ledger doesn't record, `{file, id, field}`, filled in by `fill`. `workedOutAmounts` *(1.2.0)* names the purchases whose amounts were worked out, not read from the papers, by event and lot: they're written with no `cost_basis`. See [Writing a ledger as an Open Cap Format package](#writing-a-ledger-as-an-open-cap-format-package-110). |
| `prepare(capTable, exitDate)` | Prepare a cap table for exit values, to pass to `solve`, `payout`, `findBreakpoints` and `paySchedule`. The engine works out the fixed quantities once, and keeps them inside: what you get back shows `capTable` and `exitDate` *(0.7.0: before, 13 working quantities besides)*. Each series' preference, accrued dividends, cap and as-converted shares are on a payout's `series`. `exitDate` is needed only for dividends and notes. It works on its own frozen copy of the cap table *(1.0)*: changing your table afterwards changes nothing it gives, and assigning to anything in what it returns throws a `TypeError`. To change a table, edit yours and prepare it again. A table you write yourself, `{ capTable, exitDate }`, works too, worked out afresh on each call. |
| `solve(table, exitValue)` | Decide who converts and who exercises, and pay out. Returns `{ exitValue, answers }`, where `answers` holds the one stable answer: its `decisions` and its `payout`, with its lines, holder totals and class totals. Where a second stable answer pays holders differently, it stops with a `NoAnswerError` instead. *(0.7.0: no `complete` field, and no third argument.)* |
| `payout(table, exitValue, decisions)` | Pay out with decisions you choose. A payout has its `lines`, `holderTotals` and `classTotals`, each series as it stands (`series`), each SAFE and note, the tiers, and what's held at a cap. *(0.7.0: no `bySecurity`, which `classTotals` gives to the cent, and none of the breakpoint finder's workings: `structure`, `capRoom`, and a SAFE's or note's `room`.)* |
| `paySchedule(table, schedule)` *(0.2.0)* | Each payment's take: `cumulative`, the `decisions` there, the take per holder × security in `lines`, holder and class totals, and `lowered`, the holders whose running total falls. |
| `findBreakpoints(table, [low, high])` | Every breakpoint strictly inside the range. Each has `exitValue`, `jumps`, `curveBelow` and `curveAbove` *(0.2.0)*, and `reasons`, where each reason has a `code` (listed under [Stable from 1.0](#stable-from-10)), a `subject`, whether it `starts` (converts, comes into the money) or stops, and its `text`. |
| `D`, `parseExact(value, where?)`, `toCents` | Make and format the engine's Decimals. `parseExact` reads an exact number as the input format writes it, an integer, a decimal or "a/b"; `where` is the path its error names *(0.7.0: optional)*. |

**What the API hands back has exactly the fields its type lists** *(0.7.0)*, and nothing else: `console.log` and `JSON.stringify` show only those, and only they are part of the API.

**Names:** what reads an input (`readExit`, `readInputs`, `readCapTable`, `buildCapTables`) returns the engine's own objects, in camelCase. `readOcf`, `readOcx` and `readOcfLedger` *(1.2.0)* return case-file JSON, in the input format's snake_case, since what they give is input: to save, to fill in and read with `readCapTable` or `buildLedger`, or to pass on as a `start` event's fields.

**Errors:**
- `InputError`: the input is malformed. `prepare` throws it too, for post-money SAFEs that own the whole company or more, and so do `solve`, `payout`, `findBreakpoints` and `paySchedule` on a prepared table written by hand *(1.0)*.
- `UnsupportedTermError`: the input uses a term that isn't modeled. It carries the `term`, one of those listed under [Stable from 1.0](#stable-from-10), and the `path` to it in the input, and its message says what isn't modeled. *(0.6.0: the `milestone` field and the `Milestone` type are gone, as 0.2.0's deprecation note said they would be by 1.0, and the message no longer says when a term might be supported.)*
- `NoAnswerError`: the engine stopped rather than guess, for example if no set of decisions is stable. *(0.5.0)* Also where more than one is stable and they pay holders differently, as two non-participating series at the same price can be beside post-money SAFEs: its message names them, says either could convert and the documents don't say which, and that spillpoint doesn't pick one. Both `solve` and `findBreakpoints` stop there; the search follows which answers are stable between the exit values it reads, so it can't step past a second one.
- `ImportRefusal` *(0.6.0)*: an import won't read an export. It carries the `format`, `"ocf"` or `"ocx"`, the `kind`, `"unsupported"` or `"malformed"`, the `term`, listed under [Stable from 1.0](#stable-from-10), and the `subject`. `readOcf` and `readOcx` both throw it, and so does `readOcfLedger` *(1.2.0)*, for what `readOcf` refuses and for what only a history needs. *(0.7.0: `OcfRefusal`, which `readOcf` threw from 0.4.0 to 0.6.0, is gone, and so are the type names `OcfImport`, `OcfReport`, `OcfToFill` and `OcfNote`: use `ImportRefusal`, `CapTableImport`, `ImportReport`, `ImportBlank` and `ImportNote`, which 0.6.0 added beside them.)*
- `LedgerRefusal` *(1.1.0)*: `buildLedger` or `ledgerAsOf` won't build a ledger, because one of its events leaves no cap table. It carries the `event`, by its id, the `field` there, or null when it's about the event as a whole, and the `path`; its message is the engine's words, ending with the rule they follow.
- `HistoryRefusal` *(1.2.0)*: `readOcfLedger` won't read a package's history, which `readOcf` still reads as a starting table. It carries the `term`, listed under [Stable from 1.0](#stable-from-10), the OCF `transaction` it's on and its `date`; its message names the transaction and the rule.

**Types for the OCX import** *(0.6.0)*: `OcxWorkbook`, `OcxSheet` and `OcxCell`, what `readOcx` takes: the date system, and each tab's cells with their kind, their text as stored and whether each holds a formula. See [Reading an OCX workbook](#reading-an-ocx-workbook-060).

## Stable from 1.0

Code can match on these names, as the project's page and check script do: the terms the engine and the imports refuse with, the codes an import's report notes, and the reasons a breakpoint gives. From 1.0 a name is never renamed or reused for something else: that would wait for 2.0 (see [Versions](#versions-10)). A list here can gain a new name in a minor release, and so can `ImportRefusal.format`, when spillpoint comes to read a new format. So code that switches on any of them needs a default: an exhaustive `switch`, or a `Record` keyed by one, stops compiling when a name is added. A name stops being raised when spillpoint comes to model what it refuses; it stays here, marked as no longer raised. A test fails if the engine can raise a name this list doesn't have. The rules behind each are in [`docs/ASSUMPTIONS.md`](https://github.com/spillpoint/spillpoint/blob/main/docs/ASSUMPTIONS.md).

### `UnsupportedTermError`'s terms

What the engine doesn't model in an input it reads:
- `anti_dilution_with_conversions`: full-ratchet or narrow-based anti-dilution in a round that converts SAFEs or notes (R25).
- `conversion_groups`: more than one group of series that must convert together (E17).
- `cumulative_dividend_in_rounds`: cumulative dividends on a series issued by an `issue` event, not a priced round.
- `discounted_conversion_in_anti_dilution_a`: a SAFE or note converting at its discount and counted in a series' anti-dilution A, in a round that adjusts that series with the adjustment shares in its price (R25).
- `dividends_added_to_conversion`: accrued dividends added to what converts, rather than forfeited or paid (X5).
- `note_compounding_interest`: a note with interest other than simple (R23).
- `note_post_money_cap`: a note with a post-money cap (R23).
- `note_with_safe_or_carve_out`: at a sale, a note beside a carve-out, or beside a SAFE unless the note has a cap and every SAFE a post-money cap (X12, X18).
- `pre_money_safe_with_preferred`: at a sale, a pre-money SAFE beside preferred stock (X14).
- `several_notes`: at a sale, more than one note, unless each has a cap (X15).
- `several_safes`: at a sale, more than one SAFE, unless each has a post-money cap (X13, X14).

### `ImportRefusal`'s terms for OCF

An Open Cap Format package `readOcf` won't read, its `format` `"ocf"`, with each term's `kind`:
- `after_as_of` *(malformed)*: a transaction dated after the package's as-of date.
- `ambiguous_file` *(malformed)*: two files of one name, so which the manifest means can't be told.
- `bad_value` *(malformed)*: a value OCF doesn't allow there, such as a class type other than COMMON or PREFERRED.
- `cancellation_behavior_missing` *(unsupported)*: a plan with shares cancelled or expired that gives no cancellation behavior, so whether they return to the pool would be a guess.
- `cap_below_preference` *(unsupported)*: a participation cap below the class's preference multiple, which makes sense only as a cap that leaves the preference out.
- `class_conversion_mechanism` *(unsupported)*: a class that converts by a mechanism other than a ratio.
- `closed_security` *(malformed)*: a transaction naming a security after it was closed.
- `common_conversion_right` *(unsupported)*: a common class with a conversion right.
- `compensation_type` *(unsupported)*: a grant other than an option or an RSU.
- `conversion_into_preferred` *(unsupported)*: a class that converts into another preferred class.
- `conversion_ratio_mismatch` *(malformed)*: a class's conversion ratio that doesn't agree with its issue price ÷ conversion price, even allowing for how the numbers are written.
- `convertible_mechanism_mismatch` *(malformed)*: a SAFE or note without its kind's conversion mechanism on every trigger.
- `convertible_security` *(unsupported)*: a convertible of OCF's general kind, neither a SAFE nor a note.
- `convertible_seniority` *(unsupported)*: outstanding convertibles at different seniorities.
- `convertible_triggers_differ` *(unsupported)*: a convertible that converts on different terms at different triggers.
- `currency` *(unsupported)*: an amount in a currency other than US dollars.
- `duplicate_id` *(malformed)*: two objects with one id.
- `duplicate_security` *(malformed)*: two issuances of one security.
- `fractional_shares` *(unsupported)*: a share count that isn't whole.
- `grant_of_preferred` *(unsupported)*: options over a preferred class.
- `missing_field` *(malformed)*: a field OCF requires, missing.
- `missing_file` *(malformed)*: a file the manifest lists that isn't in the package.
- `no_manifest` *(malformed)*: a package with no manifest.
- `not_an_ocf_file` *(malformed)*: a file with no `file_type`.
- `note_accrual_period` *(unsupported)*: a note whose interest accrues other than daily.
- `note_base_counts_other_convertibles` *(unsupported)*: a note whose cap counts other converting securities, with another SAFE or note outstanding beside it.
- `note_cash_interest` *(unsupported)*: a note that pays its interest in cash, rather than deferring it.
- `note_compounding` *(unsupported)*: a note with compounding interest.
- `note_day_count` *(unsupported)*: a note whose interest counts days other than Actual/365.
- `note_mfn` *(unsupported)*: a most-favored-nation note.
- `note_rate_periods` *(unsupported)*: a note with more than one interest rate, or a rate for a set period.
- `ocf_version` *(unsupported)*: an OCF version other than 1.0 to 1.2; the subject is the version.
- `pool_overdrawn` *(malformed)*: a plan whose grants and deliveries come to more than it reserves, *(1.2.0)* a split multiplying what was delivered before it.
- `quantities_dont_reconcile` *(malformed)*: a transaction whose quantities don't add up for the security it acts on, or *(1.2.0)* a transfer whose results don't add up to what it moves, are for another class or under another plan, or aren't named; a transfer, a reissuance or a consolidation that names a security twice; or a security two transactions name as a result or a balance, or one names as both. Several exercises, releases or conversions can still deliver onto one certificate.
- `return_to_pool_conflict` *(unsupported)*: a return to a pool whose plan's own rule already decides what returns.
- `safe_exit_multiple` *(unsupported)*: a SAFE with an exit multiple other than 1, written as a number or, as OCF 1.2.0 types it, a ratio.
- `several_conversion_rights` *(unsupported)*: a class with more than one conversion right.
- `several_manifests` *(malformed)*: a package with more than one manifest.
- `split_of_preferred` *(unsupported)*: a split of a preferred class, since OCF doesn't record how its terms adjust.
- `split_with_derivatives` *(unsupported)*: a split of a class while something that converts into it or is exercised for it is outstanding.
- `stock_appreciation_right` *(unsupported)*: a stock appreciation right.
- `too_many_shares` *(unsupported)*: a share count larger than a cap table here can hold exactly.
- `unknown_file_type` *(unsupported)*: a file whose `file_type` isn't an OCF file type.
- `unknown_object_type` *(unsupported)*: an object of a type spillpoint doesn't read.
- `unknown_security` *(malformed)*: a transaction naming a security no issuance creates, or before it's issued.
- `unknown_stakeholder` *(malformed)*: an issuance to someone who isn't a stakeholder in the package.
- `unknown_stock_class` *(malformed)*: a stock class the package doesn't have.
- `unknown_stock_plan` *(malformed)*: a stock plan the package doesn't have.
- `warrant_mechanism` *(unsupported)*: an outstanding warrant whose exercise isn't one fixed-amount conversion into a stock class.
- `warrant_quantity` *(malformed)*: a warrant whose quantity and its conversion's differ.

### `ImportRefusal`'s terms for OCX

An OCX workbook `readOcx` won't read, its `format` `"ocx"`, with each term's `kind`:
- `bad_date` *(malformed)*: a date the reader doesn't read, or an as-of date whose weekday is wrong.
- `bad_number` *(malformed)*: a value the import needs that's blank or not a number, or a discount that isn't a fraction below 1.
- `cap_below_preference` *(unsupported)*: a participation cap below the preference multiple, which makes sense only as a cap that leaves the preference out.
- `class_without_round` *(malformed)*: a preferred class with no round in Financing History.
- `conversion_ratio_mismatch` *(malformed)*: a series' prices that don't give its conversion ratio, even allowing for a spreadsheet's 15 digits.
- `convertibles_mismatch` *(malformed)*: the summary's convertibles table disagreeing with the SAFEs ledger, by count or amount.
- `currency` *(unsupported)*: an amount in a currency other than US dollars.
- `duplicate_stakeholder` *(malformed)*: two holder rows with one name.
- `formula_without_value` *(malformed)*: a value the import needs that's a formula with no saved value.
- `fractional_shares` *(malformed)*: a holding that isn't a whole number of shares.
- `grant_for_unknown_class` *(malformed)*: a grant whose share class the summary doesn't list.
- `grant_of_preferred` *(unsupported)*: a grant over a preferred class.
- `holdings_mismatch` *(malformed)*: a holder's holdings disagreeing between tabs.
- `ledger_without_class` *(malformed)*: a class ledger whose tab name and title name no class the summary lists.
- `liquidation_preference_mismatch` *(malformed)*: a class's liquidation preference on the summary that isn't its outstanding shares × issue price × multiple, within a cent.
- `missing_header` *(malformed)*: a header the layout needs, missing; the subject is the tab and header.
- `missing_tab` *(malformed)*: a tab the layout needs, a class's ledger among them, missing.
- `mixed_layout` *(malformed)*: a tab of another OCX layout beside this one's.
- `non_plan_awards` *(unsupported)*: in 0.7, non-plan awards outstanding, which no ledger the reader knows holds.
- `ocx_layout` *(unsupported)*: a layout spillpoint doesn't read, 0.3's among them; the subject is the version label's version.
- `pool_mismatch` *(malformed)*: a pool row that doesn't agree with the plans' shares available for grant.
- `round_without_class` *(malformed)*: a Financing History round with no preferred class of its name.
- `rsus_not_separated` *(unsupported)*: in 0.4/0.5, a plan with RSUs outstanding, which its option columns don't tell apart from options.
- `several_notes_in_row` *(unsupported)*: a convertibles row of several notes, which can't be combined exactly.
- `status_mismatch` *(malformed)*: a grant or warrant with shares outstanding whose status isn't "Outstanding".
- `stock_appreciation_right` *(unsupported)*: a stock appreciation right.
- `total_mismatch` *(malformed)*: a total with a saved value that isn't what its rows add up to.
- `unknown_class_heading` *(unsupported)*: a class with no holdings column the reader recognizes.
- `unknown_holdings_header` *(unsupported)*: a holdings column of a kind the reader doesn't know.
- `unknown_security_type` *(unsupported)*: a convertibles row of a type OCX doesn't list.
- `unknown_stakeholder` *(malformed)*: a ledger naming a holder who isn't on the per-holder tab.
- `unknown_status` *(unsupported)*: a status, or a Y or N, the reader doesn't know.
- `warrant_for_future_series` *(unsupported)*: warrants for a series not yet issued.
- `warrant_for_unknown_class` *(unsupported)*: a warrant for a class the workbook doesn't have.

### `HistoryRefusal`'s terms

*(1.2.0)* An Open Cap Format package `readOcfLedger` reads as a starting table but not with its history, each term with what the history holds that spillpoint's ledger doesn't (`docs/ASSUMPTIONS.md` O27):
- `consolidation`: several lots consolidated into one security, which the ledger doesn't join.
- `conversion_in_part`: a SAFE or note converted with a balance left, into several securities, or naming none.
- `conversion_outside_round`: a SAFE or note converted with no round that day, or into common or a series first issued earlier.
- `conversion_price_not_issue_price`: a series whose conversion price, when it's first issued, isn't its price.
- `conversion_price_outside_round`: a conversion price changed on a date with no round, and no later closing within its round's 90 days.
- `convertible_in_part`: part of a SAFE or note transferred or cancelled.
- `grant_outside_plan`: a grant naming no plan, where the package has one.
- `last_table_differs`: the history's cap table as of the package's date isn't `readOcf`'s: a safety net no case reaches.
- `ledger_refused`: `buildLedger` refuses an event the history gives, in its words, or a warrant is for a series none of which had been issued yet, or moves to one at another exercise price.
- `named_before_retraction`: a security a transaction named, then retracted.
- `no_round_price`: a series whose class gives no price and whose purchases differ in price, or are at $0.
- `option_transfer`: options transferred.
- `outstanding_terms`: a SAFE's, note's or warrant's terms `readOcf` refuses for one outstanding, on a date it was.
- `plan_returns_mixed`: under a plan that decides grant by grant, some cancelled shares returned to its pool and some not.
- `plan_total_down`: a pool adjustment below the plan's total.
- `results_dont_add_up`: an exercise whose results aren't its quantity of common, as a net exercise's, or that names none, or a warrant's exercise into another class.
- `round_unclear`: a round the history can't place: a Financing naming purchases of two classes, a class issued only by conversion on a date with two rounds, or more of a class sold after conversions alone first issued it.
- `rsu`: restricted stock units granted or released.
- `several_common_classes`: a second common class issued.
- `several_plans`: a second stock plan.
- `split`: a split the ledger refuses that `readOcf` reads: with shares reserved under the plan, or a SAFE or note outstanding.
- `stock_conversion`: stock converted outside a sale or a round.

### An import's report-note codes

What an import's `report.notes` say, with the format each comes from, and *(OCF history)* for those an import with its history adds *(1.2.0)*:
- `authorized_as_of` *(OCF history)* *(1.2.0)*: a class's authorized shares, changed by a transaction, read as its latest as of the package's date.
- `balance_repriced` *(OCF history)* *(1.2.0)*: a grant's balance issued at another exercise price than its lot's, read as a repricing of the lot right after the transaction that leaves it.
- `common_named_preferred` *(OCX)*: a class under Common Stock whose name says Preferred, read as common.
- `common_preference_ignored` *(OCF)*: a preference on a common class, which changes nothing at a sale, ignored.
- `conversion_ratio_rounded` *(both)*: a conversion ratio that agrees with its prices only within how they're written; the prices are read.
- `conversion_rounding_not_modeled` *(OCF)*: a class's rounding of converted shares, which the engine doesn't model: it converts without rounding.
- `convertible_named_by_last_id` *(OCF history)* *(1.2.0)*: a SAFE or note that changed hands whole, read as one, named by its last security's id.
- `convertible_seniority_ignored` *(OCF)*: the convertibles' seniority among themselves, the same for each, isn't used; spillpoint ranks them as it ranks any SAFE or note.
- `expired_option_left_out` *(both)*: an option past its expiration date, left out.
- `expired_warrant_left_out` *(both)*: a warrant past its expiration date, left out.
- `financing_date_differs` *(OCF history)* *(1.2.0)*: a Financing whose own date isn't its first issuance's; the round is dated by its issuances.
- `financing_name_not_kept` *(OCF history)* *(1.2.0)*: a Financing's name, not kept: a round is named by its series.
- `formula_totals_skipped` *(OCX)*: a total or check that's a formula with no saved value, so not checked.
- `issue_order_default` *(OCX)*: a SAFE or note placed after every series in the issue order, the default, with no date to place it by.
- `issue_price_from_ledger` *(OCX)*: in 0.7 without Financing History, a series' issue price read from its ledger.
- `issued_at_other_price` *(OCF)*: preferred shares issued at a price other than their class's, which still carry the class's terms.
- `issuer_authorized_set_aside` *(OCF history)* *(1.2.0)*: the issuer's own authorized shares, set aside: the ledger holds them by class.
- `kept_in_lot` *(OCF history)* *(1.2.0)*: a balance, or a reissuance's results, kept in the lot it came from, under the lot's id.
- `later_closing_conversion_price` *(OCF history)* *(1.2.0)*: a conversion price changed at a later closing within its 90 days, read as the round's.
- `left_out_stakeholder` *(both)*: a holder with nothing outstanding, left out.
- `left_out_stock_class` *(OCF)*: a class with nothing outstanding, left out.
- `no_anti_dilution_field` *(both)*: a preferred series' anti-dilution, which neither format records, read as none.
- `no_carve_out_field` *(both)*: neither format has a field for a carve-out.
- `no_conversion_group_field` *(both)*: neither format has a field for series that must convert together.
- `no_dividend_field` *(both)*: neither format has a field for cumulative dividends.
- `no_financing_history` *(OCX)*: a 0.7 workbook without Financing History, so a series' conversion price, multiple and participation are blank.
- `no_participation_column` *(OCX)* *(1.0)*: a workbook whose Financing History has no `Participating (Y/N)` or no `Participation Cap` column, the one missing as its subject, so each preferred series' participation is blank to fill. In either layout; a 0.7 workbook with no Financing History gets `no_financing_history` instead.
- `no_sale_date_field` *(both)*: neither format has a field for the sale's date.
- `no_seniority_field` *(OCX)*: OCX has no seniority, so it's blank to fill.
- `no_strike_field` *(OCX)*: in 0.4/0.5, an option, award or warrant column with no strike, blank to fill.
- `no_term_sheet_field` *(OCF history)* *(1.2.0)*: a round's term-sheet pre-money and pool target, which OCF has no field for, left out; its check compares what the closing papers give.
- `not_in_manifest` *(OCF)*: a file the manifest doesn't list, read anyway.
- `note_base_other_convertibles_ignored` *(OCF)*: a note whose cap counts other converting securities, with none outstanding beside it, so the setting changes nothing.
- `note_cap_read_as_pre_money` *(both)*: a note's cap, whose kind neither format records, read as pre-money.
- `note_from_convertibles_row` *(OCX)*: a note read from the summary's convertibles table, its interest rate, issue date, base and repayment multiple blank.
- `participation_cap_includes_preference` *(both)*: a participation cap read as including the preference.
- `plan_adoption_dated` *(OCF history)* *(1.2.0)*: the plan's adoption, dated by its board approval, its stockholder approval, or, with neither, the first transaction naming it, the date's field its `field`.
- `plan_answer_from_returns` *(OCF history)* *(1.2.0)*: under a plan that decides grant by grant, whether cancelled grants go back to the pool, read from its returns to pool.
- `plan_stock_returned` *(OCF history)* *(1.2.0)*: plan stock repurchased or cancelled, back in the pool of a plan that returns it, where `readOcf` retires it.
- `plan_total_at_split` *(OCF)* *(1.2.0)*: a plan whose total may be in the shares before a split, since OCF doesn't record how a split changes it and no pool adjustment is dated on or after it. Its subject is the plan and its `transaction` the split. If the total also split, the pool is too small, or too big after a reverse split.
- `purchase_amounts_worked_out` *(OCF history)* *(1.2.0)*: a round's or later closing's purchase amounts worked out as the shares × the price, since the package gives no cost basis, so its check can't question them.
- `retracted_left_out` *(OCF history)* *(1.2.0)*: a retracted security left out with its retraction, as if never issued.
- `round_price_from_purchases` *(OCF history)* *(1.2.0)*: a round's price, which its class doesn't give, read from its purchases' share price.
- `rsu_as_option` *(both)*: an RSU read as an option at a $0 strike.
- `safe_exit_multiple_read_as_1` *(OCF)*: a SAFE that gives no exit multiple, paid its purchase amount, a multiple of 1.
- `safes_combined` *(OCX)*: a convertibles row of SAFEs read as one SAFE for its total, held by a holder made for it.
- `split_before_issued` *(OCF history)* *(1.2.0)*: a split dated on or before its class's first issuance, which multiplies nothing, left out.
- `stock_cancellation_as_repurchase` *(OCF history)* *(1.2.0)*: a stock cancellation read as a repurchase with no price paid.
- `text_not_carried` *(OCF history)* *(1.2.0)*: an object's free text, its `field` (comments, a reason or consideration), which the ledger has no field for.
- `transfer_price_not_kept` *(OCF history)* *(1.2.0)*: a transfer's result issued at a price other than its source's, which the ledger's transfer doesn't carry.
- `unrecognized_field` *(both)*: a field or header the import doesn't know, set aside.
- `unrecognized_tab` *(OCX)*: a tab no layout names, not read.
- `version_label` *(OCX)*: the workbook's version label, as written, which decides nothing.
- `warrant_counts_are_maximums` *(OCX)*: the workbook's warrant counts, the most each warrant can buy.
- `warrant_expiry_cancelled` *(OCF history)* *(1.2.0)*: a warrant expiring before the package's date, cancelled the day after its expiry.
- `warrant_expiry_not_kept` *(OCF history)* *(1.2.0)*: a warrant's expiry on or after the package's date, not kept: a ledger warrant has none.
- `warrant_rest_cancelled` *(OCF history)* *(1.2.0)*: what a warrant's exercise didn't take, cancelled right after it, since OCF 1.2.0's exercise closes the warrant.

### `ReasonCode`

What a breakpoint's reason, `reasons[i].code`, is about:
- `tier_fully_paid`: a seniority tier's preferences are paid in full.
- `cap_reached`: a capped participating series reaches its cap.
- `option_in_the_money`: an option class comes into the money and is exercised.
- `warrant_in_the_money`: a warrant comes into the money and is exercised.
- `series_converts`: a series, or a group of series, converts to common.
- `safe_cash_out_paid`: the SAFEs' Cash-Out Amounts are paid in full.
- `safe_switches`: a SAFE switches between its Cash-Out Amount and its Conversion Amount.
- `note_repayment_paid`: the notes' repayment is paid in full.
- `note_switches`: a note switches between repayment and conversion.
- `carve_out_tier`: a carve-out's tier ends.
- `payouts_jump`: payouts jump rather than bend.
- `payouts_curve`: payouts curve on one side or both, with a carve-out alongside the preferences (X17).
- `other`: a safety net, "Payout slopes change here.", where payouts bend and no specific reason is found. No case produces it.

### `LedgerWarningCode`

What a ledger's warning, `warnings[i].code`, is about *(1.1.0)*. Each warning also has the `event` it's on, its `subject` and its `text`:
- `undated_event`: an event has no date, so the cap table as of a date can't place it.
- `over_pool`: a grant, or stock issued under the plan, is more than the plan had left. It's recorded, and the pool shows 0.
- `over_authorized`: a class's shares, counting what could become them, are more than its authorized shares.
- `no_authorized`: a class has no authorized shares recorded, in a ledger with a company record.
- `safe_without_cap_or_discount`: a SAFE not marked MFN has no cap and no discount.
- `mfn_later_terms`: an MFN SAFE is outstanding when a later SAFE comes with a higher discount, a lower post-money cap, or a cap where it has none.
- `not_converted_in_round`: a SAFE or note is still outstanding after a priced round.
- `worked_out_round`: a round is worked out from its terms, not recorded from its closing papers.
- `recorded_differs`: a recorded round's count or price differs from what its terms give at its stated price. `withinRounding` is true when the price's rounding explains it.
- `conversion_preference_above_price`: a SAFE's or note's shares carry a preference above the price it converts at by its terms.
- `conversion_price_without_anti_dilution`: a series' conversion price is recorded as changing in a round, with no anti-dilution recorded.
- `later_closing_past_90_days`: a later closing more than 90 days after its round's first, whose effect on an earlier series' conversion price isn't checked.
- `check_not_worked_out`: a recorded round can't be worked out at its stated price, so it isn't checked; its table is what's recorded.
- `grant_past_expiry`: as of a date, a grant is past its expiry, so it's out of the cap table.
- `note_past_maturity`: as of a date, a note is past its maturity, still outstanding.

### `OcfExportNoteCode`

What a line of an OCF export's `notes`, `notes[i].code`, says *(1.1.0)*. Each also has its `subject`, an id, sometimes a `field`, and its `text`, the note in words. What OCF has no field for:
- `no_anti_dilution_field`: a series' anti-dilution. Its conversion price after each adjustment is written.
- `no_dividend_field`: a series' cumulative dividends.
- `no_conversion_group_field`: a series that must convert with others.
- `no_participation_field`: a series participating without a cap, which OCF writes the same as one that doesn't participate. An import asks which.
- `no_maturity_field`: a note's maturity.
- `no_amendment_field`: a SAFE's amendment. The SAFE is written with its terms as amended.
- `no_cash_out_rank_field`: the series a SAFE's Cash-Out Amount ranks with at a sale.
- `no_note_base_field`: a note's cap dividing by common only.
- `no_term_sheet_field`: a recorded round's term-sheet pre-money and pool target, which its check reads.

How it wrote what it did:
- `price_rounded`: a number with more than OCF's 10 decimal places, rounded half up.
- `undated_event_dated`: an event with no date, written on the date of the last dated event above it.
- `split_date_quantities`: what an event before a split on the split's date issued or moved, written in the split's shares, since OCF applies a date's splits first.
- `transferred_convertible_ids`: a SAFE or note that changed hands, written as a security for each holder, the last with its id.
- `warrant_rest_issued`: what a warrant's exercise left, written as a warrant of its own, since OCF's exercise closes a warrant.
- `pool_written_as_plan`: a pool with no plan, written as a plan of its own. With `field` `default_cancellation_behavior`: once a grant has expired by the date, the plan is written as retiring cancelled grants, the pool the ledger has, since with no plan expired shares don't go back to it.
- `repricing_written_as_issued`: a grant repriced by the date, written as issued at its new exercise price, in every security of it *(1.2.0)*, its earlier one and the repricing's date in its comments, since OCF 1.2.0 has no repricing transaction.
- `repurchase_return_left_out`: plan stock repurchased back to the pool, which OCF's repurchase can't say as spillpoint reads it.
- `seniority_as_of_date` *(1.2.0)*: a series whose ranking a later round changed, written as it ranks on the export's date, since OCF has one seniority for each class.
- `plan_overdrawn`: as of the date, grants are more than the plan reserves. OCF records it; `readOcf` refuses an overdrawn plan.
- `start_issue_order`: a starting table's order puts a SAFE or note before a series, which can't come back from one date.
- `start_class_renamed`: a starting table's option or warrant class with a name other than an import gives it.
- `state_not_written`: the company's state of incorporation, left out because the export doesn't read it as a US state, by its name or its code, or *(1.2.0)* as a place outside the US in ISO 3166-2's form, "CA-ON". OCF 1.2.0 takes a state only as its code. The country is left to fill in.

## License

Apache-2.0.
