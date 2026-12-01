# Review: 11j2b1 (the ledger's events, entered)

Branch `11j2b1-ledger-events-entered`, from main at `f5b64ab` (#161 merged).
- **11j2b's first half,** as you chose when I asked where to split it: the ledger events' forms. 11j2b2 has the Company and Equity plan cards, holders' kind and the papers.
- **No engine change** (your item 4). Nothing under `cases/`, `reference/` or `packages/` changes, and the cases lock is on.
- **No change to `.github/workflows/` or `.claude/`.**
- **Marked agreed (your 11j2a review):** P6, with an earlier file's rounds the ledger won't read paying as before.

## What changed

**The Ledger's "Add an event"** offers, after today's events but a priced round, what happens between rounds (P7):

| It says | The event | Its form asks for |
|---|---|---|
| The plan's reserve increased | `plan_increase` (L4) | the plan's new total |
| Options or warrants exercised | `exercise` (L5) | the grant or warrant, shares, the stock's new lot, the price paid |
| Options or warrants cancelled, expired or forfeited | `cancel` (L6) | the grant or warrant, shares, why |
| Options repriced | `reprice` (L7) | the grant, the new strike |
| Stock repurchased | `repurchase` (L8) | the stock lot, shares, the price paid |
| Stock, warrants, a SAFE or a note transferred | `transfer` (L9) | stock or warrants from a lot, shares, to whom, their new lot; or a SAFE or note, whole, to whom |
| A stock split | `split` (L10) | the common class, new shares for each share |
| A SAFE or note repaid or cancelled | `end_convertible` (L11) | the SAFE or note, how it ended |
| A SAFE amended | `amend_safe` (L11) | the SAFE, and its new post-money cap, pre-money cap or discount, only what changes |

- **Each form's date comes first,** asked of every event on the record: "From its papers. A ledger keeps its events in date order; one without a date is worth checking."
- **Trial events in Modeling** don't offer these, since they're built as rounds. A round as recorded and a later closing are 11j2c's.

**What a form names** (`apps/dashboard/src/LedgerForms.tsx`):
- **A lot:** picked from those open just before the event, each by id, holder, class and shares. For example: "opt-1: Ben, 100,000 Options ($0.10 strike)". They come from what each earlier event moved (L22), as the ledger last built them.
- **Only the kinds the event acts on:**
  - options or warrants to exercise or cancel
  - options to reprice
  - stock to repurchase
  - stock or warrants to transfer
- **A SAFE or note:** by its own id, from those outstanding before the event: "Ivy Fund's SAFE, $500,000 (safe-1)".
- **One the list hasn't,** refused or from a file, still shows, marked "(not open before this event)", so it can be changed.

**Lots by id, and the ledger's fields on today's events.** These show on the record's forms when the ledger builds the record, and never on a trial's:
- each issue line, grant and warrant takes its lot id, the certificate or grant number, left blank for L3's default
- an issue line: its price paid, and whether it's delivered from the plan
- a grant: its expiry, and ISO or NSO
- a SAFE: its MFN
- a note: its maturity

**Numbers as typed** (`roundsDraft.ts`'s `asTypedAll`):
- **Places are kept:** "0.10" stays "0.10", where the round forms write "0.1". Only "$", commas and spaces come out: "1,000,000" is "1000000".
- **A blank field is left out,** as not given.
- **An amended SAFE's discount** is typed as a percentage, as a SAFE's own is, and saved as the exact fraction: "20" is "0.2".
- **Why:** a price's places are what a recorded round's check reads (L14), so no ledger event's number is rewritten.

**A ledger event's Edit opens its form.** A refused event's field is marked where the engine names it, with the engine's words beside it, and fixed there. For example, exercising 150,000 of a 100,000-option grant marks "Shares exercised": "Exercises 150,000 of opt-1, which has 100,000 outstanding". Until now, a ledger event's Edit said its details couldn't be changed. Now only a round as recorded and a later closing say that, until 11j2c.

**Checked in the browser:**
- **On Millrace:** an exercise of Lena Fischer's grant builds, its two lines from the ledger. The same exercise refused marks its shares field.
- **Phone width:** at 375 pixels wide, three new forms open on the Ledger with no sideways scroll, the long lot names inside their selects.

## Tests

**New in `apps/dashboard/test/ledger.test.tsx`** (12), on a small ledger: Ana's founder stock, the plan, Ben's grant and Ivy Fund's SAFE, with Trust T holding nothing.
- **Each of the nine events, added from its form,** in ten tests, a transfer of stock and of a SAFE each its own. In each:
  - the saved event equals the ledger's fields exactly, each number as typed: "0.10", "$0.0001" as "0.0001", "1,000,000" as "1000000"
  - the payouts use `buildLedger`'s last table on the saved record, every holder listed
  - the split runs on the founder stock alone, since L10 refuses a split with a plan reserve, options or a SAFE outstanding
- **A refused event's field fixed on its form:** an exercise of more than the grant. `buildLedger` names the event and its `shares`, and the page marks "Shares exercised" with the engine's words. Typing a number the grant covers clears it.
- **Quillfern's exercise,** opened from its Edit: its lot, shares and new lot as the papers gave them. Saved unchanged, its events come back byte for byte.

**Changed:**
- **The privacy test** also types an exercise on its form, its shares and price paid, and saves it.
- **`modeling.test.tsx`'s list** of the Ledger's event types gains the nine.

**Still passing:**
- **Every earlier file pays as before:**
  - `file.test.ts`: versions 1 to 7
  - `saved-0.6.0.test.tsx`
  - the 11j1a fixtures, to the cent
  - Quillfern's ledger: its 18 events, two warnings and payouts, saved byte for byte
- **The acceptance tests** still give the README's numbers.

**CI's commands all pass locally:**
- `pnpm typecheck` and `pnpm build`
- `pnpm test`: the engine's 4,304, the fund's 2,115 (13 skipped, as before), the page's 902 (890 before) and the fund page's 838
- `pnpm test:reference`: the reference's 139, every case regenerating unchanged, and the fund reference's 125

**For 11j2b2:** the company, plan, holders' kinds and documents saved and opened again byte for byte, and the papers' notes in the privacy test.

## How to check it by behavior

On spillpoint.io once merged, or `pnpm --filter @spillpoint/dashboard dev`:
1. **Millrace, Cap table, Ledger.** Under "Add an event", choose "Options or warrants exercised" and "Add it at the end". Pick "grants_at_pool_creation:lena: Lena Fischer, 40,000 Options ($0.05 strike)" and type 1,000 shares. Its card says Lena's options went down 1,000 and her common stock up 1,000, and the cap table beside the events is now the one after event 11.
2. **Make it 100,000.** The shares field says "Exercises 100,000 of grants_at_pool_creation:lena, which has 40,000 outstanding", and the payouts stay as they were. Make it 1,000 again.
3. **A transfer.** Choose "Stock, warrants, a SAFE or a note transferred", pick a lot of Ana's common, type the shares, and choose who gets them. To move a SAFE whole instead, choose "A SAFE or a note" under "What moves".
4. **Quillfern's ledger** (11j2a's review note says how to open it as a file). Edit event 10, "Exercised", to see its lot, shares and new lot.

## Assumptions added

- **P7,** the ledger's events entered: everything above. New, for review.

## Open questions

None of my own.

## Next

11j2b2: the Company and Equity plan cards, each holder's kind, and the papers each event comes from, with the missing ones in "Worth checking". I'm stopping here.
