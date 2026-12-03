// "Start from your company's papers" (11k1, then 11k2; notes/plan-2.0.md, section 2; ASSUMPTIONS P11): the guided
// setup. It goes through a company's papers in the order a company usually signs them, eight steps, each naming the
// papers it reads from. Every step can be skipped and come back to, from the list of steps. What it enters is the
// record's, written with the forms the Ledger has, each event placed by its date (L2); afterwards it's all on the Ledger,
// and changed there.
//
// 11k1 built the setup's frame and its first three steps: the company, from its certificate of incorporation; the
// founders' stock, from their stock purchase agreements; and the equity plan, from the plan and its approvals. 11k2
// builds steps 4 to 7, grants and what became of them, SAFEs and notes, priced rounds as recorded and any later closing,
// and everything since, each on the Ledger's forms, and step 8, the review: the cap table as of a date, today's by
// default (ledgerAsOf, L2), and "Worth checking", the papers not marked as had among it.

import type React from "react";
import { useState } from "react";
import { InputError, LedgerRefusal, ledgerAsOf } from "spillpoint";
import type { D, LedgerAsOf } from "spillpoint";

import { openBefore } from "./LedgerForms.tsx";
import { workedFor } from "./RecordedForms.tsx";
import { Field } from "./fields.tsx";
import { dateText, dollars, halfUp, withoutCodes } from "./format.ts";
import { CompanyFields, EventPapers, PlanFields } from "./RecordCards.tsx";
import type { ClassOption } from "./RecordCards.tsx";
import { EventForm, RoundsHolders } from "./RoundsEditor.tsx";
import { firstPlanAt } from "./papers.ts";
import type { TableAfter } from "./rounds.ts";
import { addEvent, buildRounds, eventTitle, holderNamer, placeByDate, removeEvent } from "./roundsDraft.ts";
import type { EventDraft, EventType, RoundsDraft, RoundsProblem } from "./roundsDraft.ts";
import type { LedgerTable } from "spillpoint";

/** The eight steps, in the order a company usually signs its papers (notes/plan-2.0.md, section 2), and what each reads. */
export const STEPS = [
  { title: "The company", papers: "The certificate of incorporation" },
  { title: "Founders' stock", papers: "Each founder's stock purchase agreement" },
  { title: "The equity plan", papers: "The plan, and the consents that approved it" },
  { title: "Grants, and what became of them", papers: "Board consents, grant notices and exercise notices" },
  { title: "SAFEs and notes", papers: "Each SAFE and note" },
  { title: "Priced rounds", papers: "The purchase agreement, the restated charter and the closing cap table" },
  { title: "Everything since", papers: "Stock powers, repurchase notices and warrants" },
  { title: "Review", papers: null },
] as const;

/** Where the setup is: its step, from 1, the steps skipped, and whether the company has no plan yet (step 3). */
export interface SetupState {
  step: number;
  skipped: number[];
  noPlan: boolean;
}
export const SETUP_START: SetupState = { step: 1, skipped: [], noPlan: false };

/** Steps 4 to 7 (11k2): the events each enters, on the Ledger's own forms, what it asks, and the way to add each. */
const LATER: Record<number, { types: EventType[]; hint: string; adds: { type: EventType; label: string }[] }> = {
  4: {
    types: ["grant_options", "exercise", "cancel", "reprice"],
    hint: "Each grant: its holder, date, shares, strike, expiry, and ISO or NSO. Then any exercise, cancellation, expiry or repricing, each placed by its date. Add each holder first.",
    adds: [
      { type: "grant_options", label: "Add grants" },
      { type: "exercise", label: "Add an exercise" },
      { type: "cancel", label: "Add a cancellation, expiry or forfeiture" },
      { type: "reprice", label: "Add a repricing" },
    ],
  },
  5: {
    types: ["safes", "notes"],
    hint: "Each SAFE: its holder, date, amount, cap and discount, and whether it's an MFN SAFE. Each note: its principal, rate, maturity, cap, discount, what its cap divides by, and repayment multiple.",
    adds: [
      { type: "safes", label: "Add SAFEs" },
      { type: "notes", label: "Add convertible notes" },
    ],
  },
  6: {
    types: ["recorded_round", "later_closing"],
    hint: "Each round from its closing papers: the series and its terms, the price per share, each investor's amount and shares, each SAFE's and note's shares, the plan's new total, and earlier series' new conversion prices. spillpoint's working shows beside each count, never in it. Then any later closing.",
    adds: [
      { type: "recorded_round", label: "Add a priced round, from its closing papers" },
      { type: "later_closing", label: "Add a later closing" },
    ],
  },
  7: {
    types: ["transfer", "repurchase", "issue_warrants", "split", "end_convertible", "amend_safe"],
    hint: "Transfers, repurchases, warrants, a stock split, and a SAFE or note repaid, cancelled or amended, each placed by its date.",
    adds: [
      { type: "transfer", label: "Add a transfer" },
      { type: "repurchase", label: "Add a repurchase" },
      { type: "issue_warrants", label: "Add warrants" },
      { type: "split", label: "Add a stock split" },
      { type: "end_convertible", label: "Add a SAFE or note repaid or cancelled" },
      { type: "amend_safe", label: "Add a SAFE amended" },
    ],
  },
};

interface Props {
  draft: RoundsDraft;
  onDraft: (next: RoundsDraft) => void;
  problem: RoundsProblem | null;
  /** The record's tables, as last built: what's open before each event, for its form. */
  tables: TableAfter[] | null;
  classes: ClassOption[];
  state: SetupState;
  onState: (next: SetupState) => void;
  /** Closes the setup: the Ledger shows the record's events. */
  onClose: () => void;
  /** Step 8's "Worth checking", the record's, its links closing the setup and going to the event (11k2). */
  review: React.ReactNode;
}

export function Setup({ draft, onDraft, problem, tables, classes, state, onState, onClose, review }: Props) {
  const has = (types: string[]) => draft.events.some((e) => types.includes(String(e.json.type)));
  /** A step's entered when the record has what it reads: the company, a stock issue, the plan, and so on. */
  const entered = (n: number): boolean => {
    if (n === 1) return draft.company != null || (draft.companyPapers ?? []).some((p) => p.have);
    if (n === 2) return has(["issue"]);
    if (n === 3) return state.noPlan || draft.plan != null || has(["plan_increase", "create_pool"]);
    return LATER[n] ? has(LATER[n].types) : false;
  };
  const go = (n: number) => {
    onState({ ...state, step: n });
    setTimeout(() => document.getElementById("setup-step-heading")?.focus(), 0);
  };
  /** On to the next step: one left with nothing entered is skipped, to come back to. "No plan yet" enters step 3. */
  const next = (also: Partial<SetupState> = {}) => {
    const done = entered(state.step) || also.noPlan === true;
    const skipped = done || state.skipped.includes(state.step) ? state.skipped.filter((n) => !done || n !== state.step) : [...state.skipped, state.step];
    onState({ ...state, ...also, step: Math.min(STEPS.length, state.step + 1), skipped });
    setTimeout(() => document.getElementById("setup-step-heading")?.focus(), 0);
  };
  const step = STEPS[state.step - 1]!;
  const status = (n: number) => (entered(n) ? "Entered" : state.skipped.includes(n) ? "Skipped" : "");
  return (
    <section className="card setup" aria-labelledby="setup-heading">
      <h2 id="setup-heading">Start from your company's papers</h2>
      <p className="card__intro">
        It goes through the company's papers in the order a company usually signs them, a step at a time. Each step names the papers it reads from. Skip
        any, and come back to it from this list. Everything it enters is on the Ledger, to change there afterwards.
      </p>
      <ol className="setup__steps">
        {STEPS.map((s, i) => {
          const n = i + 1;
          return (
            <li key={n} className="setup__item">
              <button type="button" className="link-button" aria-current={n === state.step ? "step" : undefined} onClick={() => go(n)}>
                {n}. {s.title}
              </button>
              {status(n) && <span className="tag setup__status">{status(n)}</span>}
            </li>
          );
        })}
      </ol>
      <div className="setup__step">
        <h3 id="setup-step-heading" tabIndex={-1}>
          Step {state.step} of {STEPS.length}: {step.title}
        </h3>
        {step.papers && <p className="setup__papers">From: {step.papers}.</p>}
        {problem && !problem.event && (
          <p className="notice notice--problem" role="alert">
            <strong>The record has a problem, so the payouts can't update:</strong> {problem.message}
          </p>
        )}
        <StepBody n={state.step} draft={draft} onDraft={onDraft} problem={problem} tables={tables} classes={classes} next={next} review={review} />
        <div className="setup__actions">
          <button type="button" className="add" disabled={state.step === 1} onClick={() => go(state.step - 1)}>
            Back
          </button>
          {state.step < STEPS.length && (
            <button type="button" className="add" onClick={() => next()}>
              {entered(state.step) ? "Next step" : "Skip for now"}
            </button>
          )}
          <button type="button" className="file-button" onClick={onClose}>
            Close the setup
          </button>
        </div>
      </div>
    </section>
  );
}

function StepBody(props: Omit<Props, "onClose" | "state" | "onState"> & { n: number; next: (also?: Partial<SetupState>) => void }) {
  const { n, draft, onDraft, problem, tables, classes, next, review } = props;
  switch (n) {
    case 1:
      return (
        <>
          <p className="field__hint setup__hint">Its legal name, state and date of incorporation, the shares it authorizes, and the par value. Each is optional.</p>
          <div className="event-form">
            <CompanyFields draft={draft} onDraft={onDraft} problem={problem} classes={classes} />
          </div>
        </>
      );
    case 2:
      return (
        <>
          <p className="field__hint setup__hint">
            Each founder, and the stock their purchase agreement issued: its date, shares, price paid and certificate number. Add each founder as a holder
            first, a person or an organization.
          </p>
          <RoundsHolders draft={draft} onDraft={onDraft} problem={problem} kinds />
          <StepEvents draft={draft} onDraft={onDraft} problem={problem} tables={tables} types={["issue"]} adds={[{ type: "issue", label: "Add a founder's stock" }]} />
        </>
      );
    case 3:
      return (
        <>
          <p className="field__hint setup__hint">
            The plan's name, and whether cancelled grants and repurchased plan stock go back to it. Then its adoption: the date, and the shares it reserves.
          </p>
          <div className="event-form">
            <PlanFields draft={draft} onDraft={onDraft} problem={problem} />
          </div>
          <StepEvents
            draft={draft}
            onDraft={onDraft}
            problem={problem}
            tables={tables}
            types={["plan_increase", "create_pool"]}
            adds={draft.events.some((e) => e.json.type === "plan_increase" || e.json.type === "create_pool") ? [] : [{ type: "plan_increase", label: "Add the plan's adoption" }]}
          />
          {!draft.plan && !draft.events.some((e) => e.json.type === "plan_increase" || e.json.type === "create_pool") && (
            <p className="setup__no-plan">
              <button type="button" className="link-button" onClick={() => next({ noPlan: true })}>
                No plan yet
              </button>{" "}
              Nothing is entered, and the step counts as done.
            </p>
          )}
        </>
      );
    case 8:
      return <Review draft={draft} review={review} />;
    default: {
      const later = LATER[n]!;
      return (
        <>
          <p className="field__hint setup__hint">{later.hint}</p>
          <RoundsHolders draft={draft} onDraft={onDraft} problem={problem} kinds />
          <StepEvents draft={draft} onDraft={onDraft} problem={problem} tables={tables} types={later.types} adds={later.adds} />
        </>
      );
    }
  }
}

/**
 * A step's events, each on the form the Ledger has for it, with its papers, and the way to add one. Each is placed by
 * its date as it's entered (L2): after every event dated on or before it.
 */
function StepEvents(props: {
  draft: RoundsDraft;
  onDraft: (next: RoundsDraft) => void;
  problem: RoundsProblem | null;
  tables: TableAfter[] | null;
  types: string[];
  adds: { type: EventType; label: string }[];
}) {
  const { draft, onDraft, problem, tables, types, adds } = props;
  const built = new Map((tables ?? []).map((t) => [t.event, t]));
  const ledgerTables = tables && tables.length > 0 && "movements" in tables[0]! ? (tables as LedgerTable[]) : [];
  const ids = draft.events.map((e) => String(e.json.id));
  const mine = draft.events.map((e, i) => ({ e, i })).filter(({ e }) => types.includes(String(e.json.type)));
  const adding = (type: EventType) => {
    const last = draft.events.at(-1);
    const next = addEvent(draft, type, (last && built.get(String(last.json.id))?.capTable) ?? null);
    onDraft(next);
    setTimeout(() => document.getElementById(`ev-${next.events.at(-1)!.key}-date`)?.focus(), 0);
  };
  const removing = (event: EventDraft) => {
    if (!window.confirm(`Remove ${eventTitle(draft, event.json)}? What it did goes, and the events after it are built again without it.`)) return;
    onDraft(removeEvent(draft, event.key));
  };
  return (
    <div className="setup__events">
      {mine.map(({ e, i }) => {
        const previous = draft.events[i - 1];
        return (
          <div key={e.key} className="setup__event" id={`setup-event-${e.key}`}>
            <h4>{eventTitle(draft, e.json)}</h4>
            {problem?.event === e.key && (
              <p className="rounds__problem" role="alert">
                <strong>This event has a problem, so the payouts can't update:</strong> {problem.message}
              </p>
            )}
            <EventForm
              event={e}
              draft={draft}
              onDraft={(next) => onDraft(placeByDate(next, e.key))}
              problem={problem}
              before={previous ? (built.get(String(previous.json.id)) ?? null) : null}
              conversions={[]}
              ledger={openBefore(ledgerTables, ids, i)}
              worked={workedFor(draft, e, i)}
            />
            <EventPapers event={e} draft={draft} onDraft={onDraft} firstPlan={firstPlanAt(draft, i)} />
            <button type="button" className="remove" aria-label={`Remove ${eventTitle(draft, e.json)}`} onClick={() => removing(e)}>
              Remove
            </button>
          </div>
        );
      })}
      {adds.length > 0 && (
        <div className="setup__adds">
          {adds.map((a) => (
            <button key={a.type} type="button" className="add" onClick={() => adding(a.type)}>
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Today, YYYY-MM-DD, where the founder is: the review's date until another is chosen. */
function today(): string {
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/**
 * Step 8, the review (11k2; notes/plan-2.0.md, section 2): the cap table as of a date, today's until another is chosen,
 * as the engine's ledger has it then (ledgerAsOf, L2), grants past their expiry out of it (L18), with what's worth
 * checking as of that date; then "Worth checking" for the whole record, the papers not marked as had among it.
 */
function Review({ draft, review }: { draft: RoundsDraft; review: React.ReactNode }) {
  const [asOf, setAsOf] = useState(today);
  let table: LedgerAsOf | null = null;
  let why: string | null = null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(asOf)) {
    try {
      const { company, holders, plan, events } = buildRounds(draft);
      table = ledgerAsOf({ ...(company ? { company } : {}), holders, ...(plan ? { plan } : {}), events }, asOf, "inputs");
    } catch (e) {
      if (!(e instanceof InputError || e instanceof LedgerRefusal)) throw e;
      why = `The record has a problem to fix first: ${withoutCodes(e.message.replace(/^[^:]*: /, ""))}.`;
    }
  }
  const ct = table?.capTable;
  const namer = holderNamer(draft);
  const name = (id: string) => ct?.holders.find((h) => h.id === id)?.name ?? namer(id);
  const className = (id: string) => ct?.securities.find((x) => x.id === id)?.name ?? id;
  const after = table?.event ? draft.events.find((e) => String(e.json.id) === table!.event) : undefined;
  const at = after ? draft.events.indexOf(after) + 1 : 0;
  return (
    <>
      <p className="field__hint setup__hint">The cap table as the record has it on a date, today's unless you choose another, and what's worth checking.</p>
      <div className="event-form">
        <Field id="setup-as-of" type="date" label="As of" value={asOf} onChange={setAsOf} error={null} hint="Every event dated on or before it, and those with no date among them; grants past their expiry are out." />
      </div>
      {why && <p className="notice notice--problem">{why}</p>}
      {table && ct && (
        <section className="setup__as-of" aria-labelledby="setup-as-of-heading">
          <h4 id="setup-as-of-heading">
            The cap table as of {dateText(asOf)}
            {after ? `, after event ${at}, ${eventTitle(draft, after.json)}` : ": no event is dated on or before it"}
          </h4>
          {ct.positions.length > 0 || ct.unissuedPool.gt(0) ? (
            <div className="table-scroll">
              <table className="payouts">
                <thead>
                  <tr>
                    <th scope="col">Holder</th>
                    <th scope="col">Class</th>
                    <th scope="col" className="num">
                      Shares
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ct.positions.map((p) => (
                    <tr key={`${p.holder}/${p.security}`}>
                      <th scope="row">{name(p.holder)}</th>
                      <td>{className(p.security)}</td>
                      <td className="num">{count(p.shares)}</td>
                    </tr>
                  ))}
                  {ct.unissuedPool.gt(0) && (
                    <tr>
                      <th scope="row">Unissued option pool</th>
                      <td />
                      <td className="num">{count(ct.unissuedPool)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <p>Nothing is issued or reserved yet.</p>
          )}
          {((ct.unconvertedSafes ?? []).length > 0 || (ct.unconvertedNotes ?? []).length > 0) && (
            <ul className="setup__outstanding">
              {(ct.unconvertedSafes ?? []).map((f) => (
                <li key={f.id}>
                  {name(f.holder)}'s SAFE, {dollars(f.purchaseAmount)}, outstanding
                </li>
              ))}
              {(ct.unconvertedNotes ?? []).map((n) => (
                <li key={n.id}>
                  {name(n.holder)}'s note, {dollars(n.principal)} of principal, outstanding
                </li>
              ))}
            </ul>
          )}
          {table.warnings.length > 0 && (
            <ul className="setup__as-of-warnings">
              {table.warnings.map((w, i) => (
                <li key={i}>
                  <span className="tag">Worth checking</span> {withoutCodes(w.text)}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {review}
    </>
  );
}

const count = (n: D) => halfUp(n, 0).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
