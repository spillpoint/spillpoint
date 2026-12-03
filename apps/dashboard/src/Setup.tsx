// "Start from your company's papers" (11k1, then 11k2; notes/plan-2.0.md, section 2; ASSUMPTIONS P11): the guided
// setup. It goes through a company's papers in the order a company usually signs them, eight steps, each naming the
// papers it reads from. Every step can be skipped and come back to, from the list of steps. What it enters is the
// record's, written with the forms the Ledger has, each event placed by its date (L2); afterwards it's all on the Ledger,
// and changed there.
//
// 11k1 builds the setup's frame and its first three steps: the company, from its certificate of incorporation; the
// founders' stock, from their stock purchase agreements; and the equity plan, from the plan and its approvals. Steps 4
// to 8, and the review, are 11k2's: until then each says what to enter on the Ledger.

import { openBefore } from "./LedgerForms.tsx";
import { CompanyFields, EventPapers, PlanFields } from "./RecordCards.tsx";
import type { ClassOption } from "./RecordCards.tsx";
import { EventForm, RoundsHolders } from "./RoundsEditor.tsx";
import { firstPlanAt } from "./papers.ts";
import type { TableAfter } from "./rounds.ts";
import { addEvent, eventTitle, placeByDate, removeEvent } from "./roundsDraft.ts";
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

/** The events each later step enters, until its own form comes (11k2): what the Ledger's "Add an event" offers for it. */
const LATER: Record<number, { types: EventType[]; words: string }> = {
  4: { types: ["grant_options", "exercise", "cancel", "reprice"], words: "Options granted; options or warrants exercised; options cancelled, expired or forfeited; options repriced" },
  5: { types: ["safes", "notes"], words: "SAFEs; convertible notes" },
  6: { types: ["recorded_round", "later_closing"], words: "A priced round, recorded from its closing papers; a later closing" },
  7: { types: ["transfer", "repurchase", "issue_warrants", "split", "end_convertible", "amend_safe"], words: "Transfers, repurchases, warrants issued, a stock split, a SAFE or note ended or amended" },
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
}

export function Setup({ draft, onDraft, problem, tables, classes, state, onState, onClose }: Props) {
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
        <StepBody n={state.step} draft={draft} onDraft={onDraft} problem={problem} tables={tables} classes={classes} next={next} />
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
  const { n, draft, onDraft, problem, tables, classes, next } = props;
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
          <StepEvents draft={draft} onDraft={onDraft} problem={problem} tables={tables} types={["issue"]} add={{ type: "issue", label: "Add a founder's stock" }} />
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
            add={draft.events.some((e) => e.json.type === "plan_increase" || e.json.type === "create_pool") ? null : { type: "plan_increase", label: "Add the plan's adoption" }}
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
      return (
        <p>
          The review, the cap table as of today with what's worth checking, comes in the setup's next part. Until then, close the setup: the Ledger's
          "Worth checking" and the cap table beside it are the review.
        </p>
      );
    default: {
      const later = LATER[n]!;
      return (
        <>
          <p>
            This step's own form comes in the setup's next part. Until then, close the setup and enter these on the Ledger, with "Add an event": {later.words}.
          </p>
          <StepEvents draft={draft} onDraft={onDraft} problem={problem} tables={tables} types={later.types} add={null} />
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
  add: { type: EventType; label: string } | null;
}) {
  const { draft, onDraft, problem, tables, types, add } = props;
  const built = new Map((tables ?? []).map((t) => [t.event, t]));
  const ledgerTables = tables && tables.length > 0 && "movements" in tables[0]! ? (tables as LedgerTable[]) : [];
  const ids = draft.events.map((e) => String(e.json.id));
  const mine = draft.events.map((e, i) => ({ e, i })).filter(({ e }) => types.includes(String(e.json.type)));
  const adding = () => {
    if (!add) return;
    const last = draft.events.at(-1);
    const next = addEvent(draft, add.type, (last && built.get(String(last.json.id))?.capTable) ?? null);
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
            />
            <EventPapers event={e} draft={draft} onDraft={onDraft} firstPlan={firstPlanAt(draft, i)} />
            <button type="button" className="remove" aria-label={`Remove ${eventTitle(draft, e.json)}`} onClick={() => removing(e)}>
              Remove
            </button>
          </div>
        );
      })}
      {add && (
        <button type="button" className="add" onClick={adding}>
          {add.label}
        </button>
      )}
    </div>
  );
}
