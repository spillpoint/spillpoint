# Review: 12d3 (a company formed outside the US)

Branch `12d3-state-outside-us`, from main at `8e7af4f` (#186 merged, no PR open). A small engine step before the release, so 12e stays only the release. **It goes live at spillpoint.io when it merges.**
- **The lock is on.** Nothing under `cases/` changes. No cases label.
- **No table, payout or check changes:** nothing reads the company's state but the OCF export.
- **No change to `reference/`, `.github/workflows/` or `.claude/`.**

## Second commit: the form named in two more places

Your answer to the open question: yes, both.
- **The export's question "The state it's incorporated in"** now has the Company card's hint, then where the answer goes, as before: "Delaware or DE, say. The OCF export reads a US state by its name or its code, and a place outside the US by its country's code and its own, like CA-ON for Ontario, Canada. Written to the Company card on the Ledger." The hint is one text in the code, `STATE_HINT` in `RecordCards.tsx`, and both fields show it.
- **`state_not_written`'s words** now name both forms: "The company's state of incorporation, recorded as Ontario, isn't written: OCF 1.2.0 takes a state only as its code. The export reads a US state by its name or its code, and a place outside the US by its country's code and its own, like CA-ON for Ontario, Canada." Its code, subject and field are the same, and so is when it's given.
- **Written down:** O17 has the note's two forms and P18 the question's hint. The README already named the form for the note. O17's and O22's 12d3 parts are marked agreed.
- **Tests:** the question's hint word for word, and the same as the card's; the note word for word, in the engine and on the page. No file the export writes changes.

**To see both:** on the page as it opens, with Millrace, go to Cap table, Table and "Export to OCF". The question is under "The company". Type "Ontario" and the note joins the list above, and the country is asked. Type "CA-ON" and both go. I looked at the question and the note at 375 px: no sideways scroll and no console error. "CA-ON" can wrap at its hyphen there.

**Checked again on this commit:** everything CI runs passes, with the same counts as below and nothing timing out.

## What changed in the first commit

**1. `readOcfLedger` keeps the country with the state.** An issuer in Brazil's SC is read with the state "BR-SC", as ISO 3166-2 writes it. A US issuer's is still its code, "DE". One with no subdivision still has no state, and its country is an export answer.

**2. `writeOcf` reads that form back** as the country and its subdivision, and writes both, so it asks nothing.
- **"US-DE"** is DE. **"US-"** before anything but a US state's or DC's code isn't written, with `state_not_written` as now.
- **Any other text** is as it was: "Ontario" isn't written and the country is asked, and so for "br-sc", "BR SC" or "State of BR-SC".

| The package gives | State before | Exported before | State now | Exported now |
|---|---|---|---|---|
| BR, SC | SC | **US, SC**, not asked | BR-SC | BR, SC |
| CA, ON | ON | CA, with ON lost | CA-ON | CA, ON |
| DE, BE | BE | DE, with BE lost | DE-BE | DE, BE |
| GB alone | none | GB | none | GB |
| US, DE | DE | US, DE | DE | US, DE |

**3. The Company card's hint:** "Delaware or DE, say. The OCF export reads a US state by its name or its code, and a place outside the US by its country's code and its own, like CA-ON for Ontario, Canada."

**4. Written down:** O17 and O22, each New (12d3); the engine README, marked *(1.2.0)*. O23 and P18 each had a sentence this made wrong, so I corrected those too. 12d2's New marks in P18 and P20, and the issuer's answers in O22, now say agreed.

## How to check it

`pnpm --filter @spillpoint/dashboard dev`. No case has a company outside the US, so make one:

1. Copy `cases/ocf-12-ledger/package` somewhere outside the repo. In the copy's `Manifest.ocf.json`, set `country_of_formation` to `"BR"` and `country_subdivision_of_formation` to `"SC"`.
2. Open its five files with "Open a cap table export", and Use it with its history. The Company card says "Incorporated in BR-SC on Jan 15, 2021".
3. Table, "Export to OCF": no question about a state or a country. The .zip's manifest has `BR` and `SC`.
4. Change the card's state to "Ontario". The export says it isn't written and asks the country, as today. Change it to "CA-ON", and it asks neither.

## Where the page shows the state

At 1280 px and 375 px unless it says otherwise. No sideways scroll at 375, and no console error.
- **The Company card, closed:** "Incorporated in BR-SC on Jan 15, 2021", at 1280.
- **The Company card's form:** the field and its hint.
- **The guided setup's step 1:** the same field and hint, at 375.
- **The export:** its questions and notes, at 375. Neither names the state for this company.
- **The import's review:** it doesn't name the state or the country.
- **The export's note for a state it can't read:** not looked at by eye in the first commit; its new words were, in the second.

## Tests

Everything CI runs passes here: 4,975 tests in the engine, 2,115 in the fund, 1,182 on the page and 838 on the fund page, and the reference's 283, with every locked case regenerating as it is.
- **Not in one go:** two tests ran out of time while the reference's tests ran beside them, and passed without that load. One is this step's checksum of the histories, 1.6 seconds alone, which now has a 60-second limit. The other is `table-as-of.test.tsx`'s 18 dates, 4.8 seconds alone against its 20-second limit, which I left as it is.

- **The five companies** in the table (`history.test.ts`): each read, written with its package's own answers and read again, twice, with the same country, subdivision, state and questions. On main's engine the first three fail, BR and SC among them.
- **What `writeOcf` takes and doesn't** (`ocf-write.test.ts`): 8 states in the form, 10 near it.
- **Every history case is unchanged** (`history-round-trip.test.ts`): 39 readings and their 619 packages, against a checksum worked out by main's own code before I changed anything. The ledger and round cases' 534 packages still match 12d2's checksum.
- **OCF 1.2.0's schemas,** run locally: 1,110 packages from 124 ledgers, all valid, the five companies' among them.
- **From the page** (`ocf-history-export.test.tsx`): a Brazilian company opened with its history, exported as BR and SC, and asked neither.
- **Changed expectations,** none under `cases/`: 12d2's test that CA and ON gives the country as an export answer, since it's now in the state; and the hint's words.

## Assumptions

- **Agreed (your 12d3 review):** O17's form and O22's reading.
- **Two details of mine in them, agreed too:**
  - **O17:** the form is read by its shape alone. spillpoint has no list of countries, so "XX-99" is written as XX and 99.
  - **O22:** a package with a subdivision and no country, which OCF requires, keeps the code as written, as today.

## Good to know

**A file saved before this** from such an export keeps the state it was read with, "SC" say, and still exports as US, SC. Open the export again, or type "BR-SC" on the Company card.

## Open questions

None. The first commit's, whether two more places should name the form, is answered in the second.
