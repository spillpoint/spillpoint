// What the record keeps beside its events (11j2b2; notes/plan-2.0.md, sections 1 and 2): the company, from its
// certificate of incorporation (L1, L16); the equity plan, from the plan document (L4); each holder's kind (L20); and the
// papers each event comes from (answer 3; P8). Each is optional. Until the company is entered the checks that read it,
// authorized shares and the date of incorporation, say nothing (L16); until the plan is, an option pool event sets the
// pool, and a cancellation or a repurchase of plan stock can't be recorded, since whether its shares go back would be a
// guess (L4). Each field keeps what's typed, and the record gets its numbers as typed, without "$" and commas, as the
// ledger's events do (P7), when it's built (roundsDraft.ts's buildRounds).

import { useState } from "react";

import { isBlankMessage } from "./blankNames.ts";
import { Field, SelectField } from "./fields.tsx";
import { dateText, possessive } from "./format.ts";
import { companyPapersFor, markIn, markPaper, papersFor } from "./papers.ts";
import type { Paper } from "./papers.ts";
import { asTypedAll, problemAt, recordFieldId } from "./roundsDraft.ts";
import type { EventDraft, RoundsDraft, RoundsProblem } from "./roundsDraft.ts";

type Json = Record<string, unknown>;

/** The company record's fields, in the order the certificate of incorporation gives them (L1). */
const COMPANY_FIELDS = ["legal_name", "state", "incorporated", "par_value", "authorized"] as const;

/** How the state of incorporation is typed, as `writeOcf` reads it (O17): under the card's field, and under the OCF export's question for it (P18). */
export const STATE_HINT =
  "Delaware or DE, say. The OCF export reads a US state by its name or its code, and a place outside the US by its country's code and its own, like CA-ON for Ontario, Canada.";

const grouped = (v: unknown) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** The engine's words for a card's field, when the problem names it, or a blank's, named (11l3, item 2). */
const errorFor = (problem: RoundsProblem | null, id: string) => problemAt(problem, id);
const names = (problem: RoundsProblem | null, card: "company" | "plan") =>
  (problem?.fields.some((f) => f.startsWith(`${card}-`)) ?? false) || (problem?.blanks?.some((b) => b.fields.some((f) => f.startsWith(`${card}-`))) ?? false);

/**
 * The record with one company field changed (L1): blank is left out, in the certificate's order, and a record with
 * nothing in it is no record. The Company card's, and the OCF export's for an answer whose home it is (11n).
 */
export function companyWith(draft: RoundsDraft, field: (typeof COMPANY_FIELDS)[number], value: unknown): RoundsDraft {
  const next: Json = { ...(draft.company ?? {}), [field]: value };
  if (value === "" || value == null || (Array.isArray(value) && value.length === 0)) delete next[field];
  // In the certificate's order, so a saved file reads the same however it was typed.
  const ordered = Object.fromEntries([...COMPANY_FIELDS.filter((k) => k in next).map((k) => [k, next[k]]), ...Object.entries(next).filter(([k]) => !(COMPANY_FIELDS as readonly string[]).includes(k))]);
  const { company: _was, ...rest } = draft;
  return Object.keys(ordered).length === 0 ? rest : { ...rest, company: ordered };
}

/** The record with one holder's kind given, or left out (L20): the Holders card's, and the OCF export's (11n). */
export function holderKindWith(draft: RoundsDraft, holderKey: string, kind: string): RoundsDraft {
  return {
    ...draft,
    holders: draft.holders.map((h) => {
      if (h.key !== holderKey) return h;
      const { kind: _was, ...rest } = h;
      return kind ? { ...rest, kind } : rest;
    }),
  };
}

/** A class the company can authorize shares of: its common stock and each series, as last built. */
export interface ClassOption {
  id: string;
  name: string;
}

/**
 * The company, from its certificate of incorporation (L1): legal name, state, date of incorporation, par value and
 * shares authorized by class (L16). Nothing is written until something is entered, so a record without it has no
 * company record, and `no_authorized` says nothing (Jordan, 11h review).
 */
export function CompanyCard({ draft, onDraft, problem, classes }: { draft: RoundsDraft; onDraft: (d: RoundsDraft) => void; problem: RoundsProblem | null; classes: ClassOption[] }) {
  const [opened, setOpened] = useState(false);
  const company = draft.company;
  const open = opened || names(problem, "company");
  const authorized = Array.isArray(company?.authorized) ? (company.authorized as Json[]) : [];
  const nameOf = (id: string) => classes.find((c) => c.id === id)?.name ?? id;

  const remove = () => {
    if (!window.confirm("Remove the company's record? The checks that read it say nothing until it's entered again.")) return;
    const { company: _was, ...rest } = draft;
    onDraft(rest);
    setOpened(false);
  };
  const text = (v: unknown) => (v == null ? "" : String(v));

  const summary = company ? (
    <ul className="record-card__summary">
      <li>{text(company.legal_name) || "Legal name not entered"}</li>
      {(company.state != null || company.incorporated != null) && (
        <li>
          Incorporated{company.state != null ? ` in ${text(company.state)}` : ""}
          {company.incorporated != null ? ` on ${dateText(text(company.incorporated))}` : ""}
        </li>
      )}
      {company.par_value != null && <li>Par value ${text(asTypedAll(company.par_value))} a share</li>}
      <li>
        {authorized.length === 0
          ? "No shares authorized entered"
          : `Authorized: ${authorized.map((a) => `${a.shares == null ? "?" : grouped(asTypedAll(a.shares))} ${text(a.class) ? nameOf(text(a.class)) : "of a class not chosen yet"}`).join(", ")}`}
      </li>
    </ul>
  ) : (
    <p>Not entered. Until it is, nothing checks the shares the charter authorizes or the date of incorporation.</p>
  );

  return (
    <section className="card record-card" aria-labelledby="company-heading">
      <div className="record-card__heading">
        <h2 id="company-heading">Company</h2>
        <button type="button" className="file-button" aria-expanded={open} aria-controls="company-form" onClick={() => setOpened(!open)}>
          {open ? "Done" : company ? "Edit" : "Enter it"}
        </button>
      </div>
      <p className="card__intro">
        From the certificate of incorporation. No payout reads it: the checks and the export do. Every event must be dated on or after the date of
        incorporation, so a date of incorporation after one stops the payouts until it's fixed.
      </p>
      {!open && summary}
      {open && (
        <div id="company-form" className="event-form">
          <CompanyFields draft={draft} onDraft={onDraft} problem={problem} classes={classes} />
          {company && (
            <div className="event-form__actions">
              <button type="button" className="remove" onClick={remove}>
                Remove the company's record
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * The company's fields, from its certificate of incorporation (L1, L16), and the certificate itself, "I have it" and a
 * note (11k1): on the Company card, and in the setup's step 1. Blank is left out, and nothing in it is no record.
 */
export function CompanyFields({ draft, onDraft, problem, classes }: { draft: RoundsDraft; onDraft: (d: RoundsDraft) => void; problem: RoundsProblem | null; classes: ClassOption[] }) {
  const company = draft.company;
  const authorized = Array.isArray(company?.authorized) ? (company.authorized as Json[]) : [];
  const nameOf = (id: string) => classes.find((c) => c.id === id)?.name ?? id;
  const text = (v: unknown) => (v == null ? "" : String(v));
  /** The record with one field changed: blank is left out, and a record with nothing in it is no record. */
  const set = (field: (typeof COMPANY_FIELDS)[number], value: unknown) => onDraft(companyWith(draft, field, value));
  const row = (i: number, change: Json) => set("authorized", authorized.map((a, j) => (j === i ? { ...a, ...change } : a)));
  const unlisted = classes.filter((c) => !authorized.some((a) => a.class === c.id));
  // 11k1: the certificate's mark, kept apart from the events' papers.
  const mark = (paper: string, change: { have?: boolean; note?: string }) => onDraft({ ...draft, companyPapers: markIn(draft.companyPapers, paper, change) });
  return (
    <>
      <Field id={recordFieldId("company", "legal_name")} label="Legal name" value={text(company?.legal_name)} onChange={(v) => set("legal_name", v.trim() === "" ? "" : v)} error={errorFor(problem, recordFieldId("company", "legal_name"))} />
      <Field id={recordFieldId("company", "state")} label="State of incorporation" value={text(company?.state)} onChange={(v) => set("state", v.trim() === "" ? "" : v)} error={errorFor(problem, recordFieldId("company", "state"))} hint={STATE_HINT} />
      <Field
        id={recordFieldId("company", "incorporated")}
        type="date"
        label="Date of incorporation"
        value={text(company?.incorporated)}
        onChange={(v) => set("incorporated", v)}
        error={errorFor(problem, recordFieldId("company", "incorporated"))}
        hint="No event can be dated before it."
      />
      <Field id={recordFieldId("company", "par_value")} numeric label="Par value ($ a share)" value={text(company?.par_value)} onChange={(v) => set("par_value", v.trim() === "" ? "" : v)} error={errorFor(problem, recordFieldId("company", "par_value"))} />
      <h4>Shares authorized</h4>
      <p className="field__hint">By class, as the charter gives them. The checks compare each class's shares, and what's reserved for it, with these.</p>
      {authorized.length > 0 && (
        <ul className="edit-rows">
          {authorized.map((a, i) => {
            const cls = text(a.class);
            const options = [...(cls === "" || classes.some((c) => c.id === cls) ? [] : [{ id: cls, name: cls }]), ...classes].map((c) => ({ value: c.id, label: c.name }));
            return (
              <li key={i} className="edit-row">
                <SelectField id={recordFieldId("company", `authorized[${i}].class`)} label="Class" value={cls} options={options} onChange={(v) => row(i, { class: v })} error={errorFor(problem, recordFieldId("company", `authorized[${i}].class`))} />
                <Field
                  id={recordFieldId("company", `authorized[${i}].shares`)}
                  numeric
                  label="Shares authorized"
                  value={text(a.shares)}
                  onChange={(v) => row(i, { shares: v.trim() === "" ? null : v })}
                  error={errorFor(problem, recordFieldId("company", `authorized[${i}].shares`))}
                />
                <button type="button" className="remove" aria-label={cls ? `Remove ${possessive(nameOf(cls))} authorized shares` : `Remove row ${i + 1} of the shares authorized`} onClick={() => set("authorized", authorized.filter((_, j) => j !== i))}>
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {/* 11l3, item 1: a new row's class starts unchosen, "Choose one". */}
      <button type="button" className="add" disabled={unlisted.length === 0} onClick={() => set("authorized", [...authorized, { class: "", shares: null }])}>
        Add a class
      </button>
      <PapersBox
        id="papers-company"
        idOf={(i) => `paper-company-${i}`}
        intro="The company's record comes from its certificate of incorporation. Mark it if you have it, with a note if you like, such as where it's kept. The file keeps only this, never the certificate."
        papers={companyPapersFor(draft.companyPapers)}
        onMark={mark}
      />
    </>
  );
}

/**
 * The equity plan, from the plan document (L4): its name, and whether cancelled grants and repurchased plan stock go
 * back to it, asked and never preset. Its shares reserved are its events', `plan_increase`, the first its adoption.
 */
export function PlanCard(props: { draft: RoundsDraft; onDraft: (d: RoundsDraft) => void; problem: RoundsProblem | null; elsewhere?: number | null }) {
  const { draft, onDraft, problem, elsewhere = null } = props;
  const [opened, setOpened] = useState(false);
  const plan = draft.plan;
  // 11k1c: while a plan's reserve asks for the plan on its own form, the card says so, and doesn't ask too.
  const open = elsewhere == null && (opened || names(problem, "plan"));
  const remove = () => {
    if (!window.confirm("Remove the equity plan? Its shares reserved are its events', which need it: remove or change those too.")) return;
    const { plan: _was, ...rest } = draft;
    onDraft(rest);
    setOpened(false);
  };
  const returns = plan?.returns_to_pool;

  return (
    <section className="card record-card" aria-labelledby="plan-heading">
      <div className="record-card__heading">
        <h2 id="plan-heading">Equity plan</h2>
        <button type="button" className="file-button" aria-expanded={open} aria-controls="plan-form" disabled={elsewhere != null} onClick={() => setOpened(!open)}>
          {open ? "Done" : plan ? "Edit" : "Enter it"}
        </button>
      </div>
      <p className="card__intro">From the plan document. The shares it reserves are its events: the plan's reserve increased, the first its adoption.</p>
      {elsewhere != null && <p className="field__hint">Being entered on event {elsewhere}, the plan's reserve, above.</p>}
      {!open &&
        (plan ? (
          <ul className="record-card__summary">
            <li>{String(plan.name ?? "") || "Name not entered"}</li>
            <li>
              {returns === true
                ? "Cancelled grants and repurchased plan stock go back to it."
                : returns === false
                  ? "Cancelled grants and repurchased plan stock don't go back to it: they're retired."
                  : "Whether cancelled grants and repurchased plan stock go back to it isn't entered."}
            </li>
          </ul>
        ) : (
          <p>
            Not entered. Without it, an option pool event sets the pool, and a grant can't be cancelled, nor plan stock repurchased: whether their shares go
            back to the plan would be a guess.
          </p>
        ))}
      {open && (
        <div id="plan-form" className="event-form">
          <PlanFields draft={draft} onDraft={onDraft} problem={problem} />
          {plan && (
            <div className="event-form__actions">
              <button type="button" className="remove" onClick={remove}>
                Remove the plan
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** The plan's fields (L4): its name, and its question, never preset; on the Equity plan card and in the setup's step 3. */
export function PlanFields({ draft, onDraft, problem }: { draft: RoundsDraft; onDraft: (d: RoundsDraft) => void; problem: RoundsProblem | null }) {
  const plan = draft.plan;
  /**
   * The plan with one field changed, in the plan document's order: its id, its name, and whether shares go back. As
   * the Company card does (from the 11j2b2 review), nothing is written until something is entered, and with its name
   * cleared and nothing answered there's no plan again.
   */
  const set = (change: Json) => {
    const next: Json = { ...(plan ?? { id: "plan" }), ...change };
    const ordered = Object.fromEntries([...["id", "name", "returns_to_pool"].filter((k) => k in next).map((k) => [k, next[k]]), ...Object.entries(next).filter(([k]) => !["id", "name", "returns_to_pool"].includes(k))]);
    const entered = Object.keys(ordered).some((k) => k !== "id" && !(k === "name" && ordered.name === ""));
    const { plan: _was, ...rest } = draft;
    onDraft(entered ? { ...rest, plan: ordered } : rest);
  };
  const returns = plan?.returns_to_pool;
  const returnsId = recordFieldId("plan", "returns_to_pool");
  // A blank is listed as what's left to finish, on the event that adopts the plan (11n2, item 3), not said here.
  const asked = errorFor(problem, returnsId);
  const returnsError = asked && !isBlankMessage(asked) ? asked : null;
  return (
    <>
      <Field
        id={recordFieldId("plan", "name")}
        label="Name"
        value={String(plan?.name ?? "")}
        onChange={(v) => set({ name: v })}
        error={errorFor(problem, recordFieldId("plan", "name"))}
        hint="As the plan document gives it: 2021 Stock Plan, say."
      />
      <fieldset className="import__question record-card__question" aria-invalid={returnsError ? true : undefined} aria-describedby={returnsError ? `${returnsId}-error` : undefined}>
        <legend>Do cancelled grants and repurchased plan stock go back to the plan?</legend>
        <p className="field__hint">From the plan document. It's asked, never assumed. One answer covers cancellations, expiries, forfeitures and repurchases.</p>
        <label className="import__choice">
          <input id={returnsId} type="radio" name="plan-returns" checked={returns === true} onChange={() => set({ returns_to_pool: true })} /> Yes, they go back to the plan
        </label>
        <label className="import__choice">
          <input type="radio" name="plan-returns" checked={returns === false} onChange={() => set({ returns_to_pool: false })} /> No, they're retired
        </label>
        {returnsError && (
          <span id={`${returnsId}-error`} className="field-error">
            {returnsError}
          </span>
        )}
      </fieldset>
    </>
  );
}

/** L20: a holder's kind, a person or an organization, optional, for the export to OCF. */
export const KINDS = [
  { value: "", label: "Not given" },
  { value: "person", label: "A person" },
  { value: "organization", label: "An organization" },
];

/** One holder's kind, beside their name on the record's Holders card. Not given, it's left out. */
export function HolderKind({ draft, onDraft, holderKey, name }: { draft: RoundsDraft; onDraft: (d: RoundsDraft) => void; holderKey: string; name: string }) {
  const holder = draft.holders.find((h) => h.key === holderKey);
  const value = typeof holder?.kind === "string" ? holder.kind : "";
  const choose = (v: string) => onDraft(holderKindWith(draft, holderKey, v));
  return (
    <select className="edit-row__kind" aria-label={`${name || "This holder"}: a person or an organization`} value={value} onChange={(e) => choose(e.target.value)}>
      {KINDS.map((k) => (
        <option key={k.value} value={k.value}>
          {k.label}
        </option>
      ))}
    </select>
  );
}

/** The DOM id of a paper's "I have it" box on an event's form. */
export const paperFieldId = (eventKey: string, i: number) => `paper-${eventKey}-${i}`;

/**
 * The papers an event usually comes from, on its form (answer 3; P8): a box for each, "I have it", and a note. The
 * file keeps only this, never the papers.
 */
export function EventPapers({ event, draft, onDraft, firstPlan }: { event: EventDraft; draft: RoundsDraft; onDraft: (d: RoundsDraft) => void; firstPlan: boolean }) {
  const papers = papersFor(event, firstPlan);
  if (papers.length === 0) return null;
  const mark = (paper: string, change: { have?: boolean; note?: string }) =>
    onDraft({ ...draft, events: draft.events.map((e) => (e.key === event.key ? { ...e, papers: markPaper(e, paper, change) } : e)) });
  return (
    <PapersBox
      id={`papers-${event.key}`}
      idOf={(i) => paperFieldId(event.key, i)}
      intro="An event like this usually comes from these. Mark the ones you have, with a note if you like, such as where it's kept. The file keeps only this, never the papers."
      papers={papers}
      onMark={mark}
    />
  );
}

/** A list of papers, each with "I have it" and a note: an event's (answer 3) or the company's (11k1). */
function PapersBox(props: {
  id: string;
  idOf: (i: number) => string;
  intro: string;
  papers: { paper: string; marked: Paper | undefined }[];
  onMark: (paper: string, change: { have?: boolean; note?: string }) => void;
}) {
  const { id, idOf, intro, papers, onMark: mark } = props;
  return (
    <fieldset className="papers" id={id}>
      <legend>Its papers</legend>
      <p className="field__hint">{intro}</p>
      <ul className="papers__list">
        {papers.map(({ paper, marked }, i) => (
          <li key={paper} className="papers__row">
            <span className="papers__name">{paper}</span>
            <label className="check">
              <input id={idOf(i)} type="checkbox" aria-label={`${paper}: I have it`} checked={marked?.have ?? false} onChange={(e) => mark(paper, { have: e.target.checked })} /> I have it
            </label>
            <input
              className="papers__note"
              type="text"
              aria-label={`${paper}: note`}
              placeholder="Note"
              value={marked?.note ?? ""}
              onChange={(e) => mark(paper, { note: e.target.value })}
              spellCheck={false}
              autoComplete="off"
            />
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
