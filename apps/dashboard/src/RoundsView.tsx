// The Rounds tab (M4i): each event that builds the cap table, what it did in
// plain sentences, and the cap table after it. The payouts run on the cap
// table after the event chosen at the top, the last one unless someone picks
// another, which is marked. Each event opens for editing in place (M4j), and
// can be moved or removed there; new events are added at the end (M4k). The
// list is the events as typed; what each one did is from the last rounds the
// engine built, so an event it hasn't built yet says so. On a phone each
// row's class moves under the holder's name, as the payouts table's shares
// do, so the table fits without scrolling sideways; the stylesheet shows one
// form or the other, never both. Each event that changes your fully diluted
// share says so, before and after (M4i review): founders open this tab to see
// what each round cost them. A SAFE or note that will still be outstanding at
// the sale says so on the event that creates it (M5k), and an event the engine
// can't build yet names the event whose problem it's waiting on, and links to it.
// A company whose rounds start from a cap table (R31, 0.5.0) has that table as
// its first event, which stays first; its cap table is edited on the Cap table
// tab. A cap table entered directly can start a company's rounds from here.
// Since 11c2 this is the one way to model the next round: a round's summary
// says what each SAFE and note it converts gets, and why (conversions.ts),
// and removing the last round after a starting table takes the cap table back
// to that one, with no rounds.
//
// Since 11j1a it shows one of two parts (notes/plan-2.0.md, "Changed before
// 11j"). The record is what happened: a company's events, where a worked-out
// round already there can be edited or removed but no new one added (Jordan's
// answer 4 to 11j0). The trial rounds are Modeling's, on the record's cap table
// where it starts, and are added with "Add a round"; nothing in them changes
// the record. Since 11j1b the record's events are the Ledger's, in the Cap
// table part, and the trial rounds are Modeling's Rounds tab, which also says
// where Modeling starts and where the sale's terms are (ModelingStart.tsx).

import { useState } from "react";
import { D, InputError, LedgerRefusal, workOutRecordedRound } from "spillpoint";
import type { LedgerWarning } from "spillpoint";
import type { TableAfter } from "./rounds.ts";

import { EventForm, RoundsHolders } from "./RoundsEditor.tsx";
import { RoundingNotes } from "./WorthChecking.tsx";
import { halfUp, percent, possessive, withoutCodes } from "./format.ts";
import { dateText } from "./rounds.ts";
import type { EventView } from "./rounds.ts";
import { EVENT_TYPES, LEDGER_EVENT_TYPES, LEDGER_FORMS, addEvent, buildRounds, draftTitle, eventFieldId, eventTitle, moveEvent, namingEvents, onlyBlanks, outstandingAtSale, recordFieldId, removeEvent } from "./roundsDraft.ts";
import { finishList } from "./blankNames.ts";
import { workedFor } from "./RecordedForms.tsx";
import type { Worked } from "./RecordedForms.tsx";
import { putBack, recordInPlace, stillBlank } from "./recordTrial.ts";
import { openBefore } from "./LedgerForms.tsx";
import { CompanyCard, EventPapers, PlanCard, PlanFields } from "./RecordCards.tsx";
import { firstPlanAt } from "./papers.ts";
import type { LedgerTable } from "spillpoint";
import type { Blank, EventDraft, EventType, RoundsDraft, RoundsProblem } from "./roundsDraft.ts";

interface Props {
  /** The record's events, or Modeling's trial rounds on it (11j1a). */
  part: "record" | "trials";
  /** What each event did, as last built; null when the cap table was entered directly. */
  events: EventView[] | null;
  /** The holder you are, by id. */
  you: string;
  /** The rounds as typed, and how to change them. */
  rounds: RoundsDraft | null;
  onRounds: (next: RoundsDraft) => void;
  problem: RoundsProblem | null;
  /** The cap table after each event, as last built. */
  tables: TableAfter[] | null;
  /** Which events are open for editing, by key. */
  editing: ReadonlySet<string>;
  onEditing: (update: (open: ReadonlySet<string>) => ReadonlySet<string>) => void;
  /** Opens the Ledger at the record's cap table, at a field if one is named. */
  onCapTable: (field?: string) => void;
  /** Starts the company's rounds on a cap table entered directly; null when there are rounds. */
  onAddRound: ((type?: EventType) => void) | null;
  /** Takes the cap table back to the one its rounds start from, with no rounds, when the last event after it goes. */
  onBackToTable: () => void;
  /**
   * A cap table entered directly or imported, with no rounds: whether it was imported, and the SAFEs and notes
   * outstanding on it in words ("its two SAFEs and its convertible note"), if any. Null when there are rounds.
   */
  direct: { imported: boolean; outstanding: string | null; many: boolean } | null;
  /**
   * Trial rounds on a record built from events: the part that shows the record, where their starting table is built
   * and changed. Absent when the record is a cap table entered directly or imported, edited on the Cap table tab.
   */
  onRecord?: () => void;
  /** The record's: each event's warnings from the engine's ledger, by its id (L15; 11j2a). */
  warnings?: ReadonlyMap<string, LedgerWarning[]>;
  /** The record's: an earlier file's event the ledger won't read, by its id, and why (11j2a). Its rounds still pay as before. */
  refusal?: { event: string; message: string } | null;
  /** Modeling's: "Record it from its papers" on a trial event, by its key (11j2c2, P10). */
  onRecordTrial?: (key: string) => void;
  /** The record's: Modeling's trial events, by name, while there are any, and the way to them (11j2c2). */
  trialNote?: { names: string[]; onGo: () => void } | null;
  /** The record's: the events after the Table's date, from this place on, greyed (11l1; L2). */
  later?: { from: number; date: string } | null;
}

/** The events the page has forms for; a ledger's own are shown, moved and removed, and edited from their papers in 11j2b. */
const FORMS = new Set(["start", ...EVENT_TYPES.map((t) => t.type), ...LEDGER_FORMS]);

/** L4: the record's plan has its name and its question's answer. */
const planComplete = (d: RoundsDraft) => d.plan != null && String(d.plan.name ?? "") !== "" && typeof d.plan.returns_to_pool === "boolean";

/** The open plan's reserve asking for the plan (11k1c), by its number, so the Equity plan card doesn't ask too. */
function planAskedOn(d: RoundsDraft, editing: ReadonlySet<string>): number | null {
  if (planComplete(d)) return null;
  const at = d.events.findIndex((e) => e.json.type === "plan_increase" && editing.has(e.key));
  return at < 0 ? null : at + 1;
}

/** "a SAFE and Series C Preferred": names in a sentence. */
const listed = (names: string[]) => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** The classes the charter can authorize, from the record's last table: its common stock and each series (L16). */
export function classesOf(tables: TableAfter[] | null): { id: string; name: string }[] {
  const last = tables?.at(-1)?.capTable;
  const classes = (last?.securities ?? []).filter((s) => s.kind === "common" || s.kind === "preferred").map((s) => ({ id: s.id, name: s.name }));
  // 11k1: common stock can be authorized before any is issued, as the certificate of incorporation does (L16).
  return last?.securities.some((s) => s.kind === "common") ? classes : [{ id: "common", name: "Common Stock" }, ...classes];
}

/** "Add a round" on a cap table with no rounds, which the Payouts tab's line about its SAFEs and notes goes to. */
const ADD_ROUND = "rounds-add-round";

const count = (n: D) => halfUp(n, 0).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const ZERO = new D(0);
const ADD_TYPE = "rounds-add-type";

export function RoundsView(props: Props) {
  const { part, events, you, rounds, onRounds, problem, tables, editing, onEditing, onCapTable, onAddRound, onBackToTable, direct, onRecord, warnings, refusal, onRecordTrial, trialNote, later } = props;
  // Jordan's answer 4 to 11j0: a round is added in Modeling, never worked out into the record.
  // The record adds no worked-out round (answer 4), and adds what happens between rounds (11j2b1); trial events are rounds.
  const types = part === "record" ? [...EVENT_TYPES.filter((t) => t.type !== "priced_round"), ...LEDGER_EVENT_TYPES] : EVENT_TYPES;
  const [adding, setAdding] = useState<EventType>(part === "record" ? "grant_options" : "priced_round");
  if ((!events || !rounds) && onRecord) {
    // 11j1a: no trial rounds yet on a record built from events.
    return (
      <section className="card" aria-labelledby="rounds-heading">
        <h2 id="rounds-heading">Trial rounds</h2>
        <p>
          Try the company's next round on the record's cap table where Modeling starts. A trial round is Modeling's, never the record's: remove it, and the
          payouts are the record's again.
        </p>
        {onAddRound && <StartTrials onAdd={onAddRound} />}
      </section>
    );
  }
  if (!events || !rounds) {
    // 11c2: a round added here is how a founder sees what the SAFEs and notes convert into, and removing it undoes it.
    const outstanding = direct?.outstanding ?? null;
    return (
      <section className="card" aria-labelledby="rounds-heading">
        <h2 id="rounds-heading">Trial rounds</h2>
        <p>This cap table was {direct?.imported ? "imported" : "entered directly"}, not built from the company's rounds, so there are no rounds to show.</p>
        {onAddRound && (
          <>
            <p>
              {outstanding
                ? `To see what ${outstanding} ${direct?.many ? "convert" : "converts"} into, add the next round. Its summary here gives ${direct?.many ? "each one's" : "its"} cap price and discount price, which applies, and the shares and series it gets.`
                : "To model the company's next round on it, add one."}{" "}
              This cap table becomes the one the round starts from. Remove the round, and you're back to this cap table, with no rounds.
            </p>
            <StartTrials onAdd={onAddRound} />
          </>
        )}
      </section>
    );
  }
  // What the engine last built, by event id: events added, moved or edited since are matched by id.
  const views = new Map(events.map((e) => [e.id, e]));
  const built = new Map((tables ?? []).map((t) => [t.event, t]));
  // The record's tables, when the engine's ledger built them (11j2a): what's open before each event, for its form (11j2b1).
  const ledgerTables = part === "record" && tables && tables.length > 0 && "movements" in tables[0]! ? (tables as LedgerTable[]) : null;
  const ids = rounds.events.map((e) => String(e.json.id));
  const idOf = (e: EventDraft) => String(e.json.id);
  // From the latest state, so quick clicks on several events each open their own.
  const toggle = (key: string) => onEditing((open) => (open.has(key) ? new Set([...open].filter((k) => k !== key)) : new Set([...open, key])));

  const add = () => {
    const last = rounds.events.at(-1);
    const next = addEvent(rounds, adding, (last && built.get(idOf(last))?.capTable) ?? null);
    const key = next.events.at(-1)!.key;
    onRounds(next);
    onEditing((open) => new Set([...open, key]));
    // Straight to the new event's first field.
    setTimeout(() => document.getElementById(eventFieldId(key, "date"))?.focus(), 0);
  };
  // Moving a card can take focus off its button as the list reorders: put it back, or on the other button once it's at the end.
  const move = (event: EventDraft, by: -1 | 1) => {
    onRounds(moveEvent(rounds, event.key, by));
    setTimeout(() => {
      const same = document.getElementById(`move-${by < 0 ? "earlier" : "later"}-${event.key}`) as HTMLButtonElement | null;
      const other = document.getElementById(`move-${by < 0 ? "later" : "earlier"}-${event.key}`);
      (same && !same.disabled ? same : other)?.focus();
    }, 0);
  };
  // What's still outstanding at the sale, by the event that creates it, from the events as typed.
  const atSale = outstandingAtSale(rounds);
  // 11l3, item 19: Modeling's trial events are numbered from 1, as "1 event tried" counts them, and the cap table they
  // start from isn't numbered. The record's events are numbered from 1 as the Ledger has them, its start among them.
  const numbered = part === "trials" && rounds.events[0]?.json.type === "start";
  const shownNumber = (i: number): number | null => (numbered ? (i === 0 ? null : i) : i + 1);
  const number = (key: string) => shownNumber(rounds.events.findIndex((e) => e.key === key)) ?? 0;
  const holderName = (key: string) => rounds.holders.find((h) => h.key === key)?.name || "An unnamed holder";
  const saleIndex = rounds.events.findIndex((e) => idOf(e) === rounds.after);
  const atSaleLines = (event: EventDraft) =>
    atSale
      .filter((c) => c.event === event.key)
      .map((c) => {
        // A holder not chosen yet (11l3, item 1): the SAFE or note itself.
        const what = c.holder ? `${possessive(holderName(c.holder))} ${c.kind === "safe" ? "SAFE" : "convertible note"}` : `This ${c.kind === "safe" ? "SAFE" : "convertible note"}`;
        // 11j1a: the record says what's outstanding where Modeling starts; a trial round after it may convert it. In a
        // ledger (11j2a), a round as recorded converts one and end_convertible ends one, as a priced round converts it.
        if (part === "record") {
          return c.convertedBy === null
            ? `${what} isn't converted by any later round in the record, so it's outstanding where Modeling starts.`
            : `${what} ${c.ends ? "ends" : "converts"} in event ${number(c.convertedBy)}, after where Modeling starts (event ${saleIndex + 1}), so it's outstanding there.`;
        }
        return c.convertedBy === null
          ? `${what} isn't converted by any later round, so it will be outstanding at the sale.`
          : `${what} converts in event ${number(c.convertedBy)}, after the cap table the payouts use (${shownNumber(saleIndex) === null ? "the cap table it starts from" : `event ${shownNumber(saleIndex)}`}), so it will be outstanding at the sale.`;
      });
  // An event the engine hasn't built is waiting on the problem: name the event it's in, and go to it.
  const goTo = (id: string) => {
    const el = document.getElementById(id);
    el?.scrollIntoView?.({ block: "center" });
    el?.focus();
  };
  const waitingOn = (event: EventDraft) => {
    if (!problem) return <>Not built yet.</>;
    const target = `round-problem-${problem.event ?? "rounds"}`;
    const link = (text: string) => (
      <button type="button" className="link-button" onClick={() => goTo(target)}>
        {text}
      </button>
    );
    // 11l3, item 2: blanks still to fill in are finished, not fixed.
    const done = onlyBlanks(problem) ? "is finished" : "is fixed";
    if (problem.event === event.key) return <>Not built yet: the engine builds it once {link(onlyBlanks(problem) ? "this event" : "this event's problem")} {done}.</>;
    const at = rounds.events.findIndex((e) => e.key === problem.event);
    const n = at < 0 ? null : shownNumber(at);
    if (at < 0) return <>Not built yet: the engine builds it once {link(onlyBlanks(problem) ? "what's at the top of the list" : "the problem at the top of the list")} {done}.</>;
    const named = n === null ? draftTitle(rounds.events[at]!.json) : `event ${n}, ${draftTitle(rounds.events[at]!.json)}`;
    return onlyBlanks(problem) ? <>Not built yet: the engine builds it once {link(named)}, {done}.</> : <>Not built yet: the engine builds it once the problem in {link(named)}, {done}.</>;
  };
  const remove = (event: EventDraft, n: number) => {
    const next = removeEvent(rounds, event.key);
    // 11c2: the last trial round after a starting table takes the cap table back to that one, with no rounds (R31). On
    // the record, the starting table stays its one event (11j1a).
    const back = part === "trials" && next.start !== null && next.events.length === 1;
    const what = !back
      ? "What it did goes, and the events after it are built again without it."
      : onRecord
        ? "What it did goes, and the payouts are the record's again."
        : "What it did goes, and you're back to the cap table the round started from, with no rounds.";
    if (!window.confirm(`Remove event ${n}, ${draftTitle(event.json)}? ${what}`)) return;
    if (back) onBackToTable();
    else onRounds(next);
    setTimeout(() => document.getElementById(back ? ADD_ROUND : ADD_TYPE)?.focus(), 0);
  };

  // 11j2c1: a recorded round's or later closing's working at its stated price, from the record as typed, for its form.
  const worked = (event: EventDraft, i: number): Worked => (part === "record" && editing.has(event.key) ? workedFor(rounds, event, i) : null);

  // The trial rounds after the table they start from.
  const tried = rounds.events.length - 1;
  return (
    <div className="rounds">
      <section className="card" aria-labelledby="rounds-heading">
        <h2 id="rounds-heading">{part === "record" ? "The company's events" : "Trial rounds"}</h2>
        {part === "record" ? (
          <p>
            {rounds.events.length === 1 ? "1 event" : `${rounds.events.length} events`}, in order. Open any event's cap table to see who held what after it,
            or edit an event to change it.
          </p>
        ) : (
          <p>
            {tried === 1 ? "1 event" : `${tried} events`} tried on the record's cap table, in order. They're Modeling's: nothing in them changes the record.
            Open any event's cap table to see who held what after it, or edit an event to change it.
          </p>
        )}
        {/* 11j1b: where Modeling starts is chosen in Modeling (ModelingStart.tsx); the trial rounds' payouts here. */}
        {part === "trials" && (
        <div className="field">
          <label htmlFor="rounds-after" className="field__label">
            The payouts use the cap table after
          </label>
          <select id="rounds-after" value={rounds.after} onChange={(e) => onRounds({ ...rounds, after: e.target.value })}>
            {rounds.events.map((e, i) => (
              <option key={e.key} value={idOf(e)}>
                {shownNumber(i) === null ? "" : `${shownNumber(i)}. `}
                {draftTitle(e.json)}
                {i === rounds.events.length - 1 ? " (the last event)" : ""}
              </option>
            ))}
          </select>
          <span className="field__hint">The last event, unless you choose an earlier one: then events added later don't change it.</span>
        </div>
        )}
      </section>
      {problem && !problem.event && (
        <ProblemLine problem={problem} id="round-problem-rounds" className="notice notice--problem" blanks={(problem.blanks ?? []).filter((b) => b.event === null)} />
      )}
      <ol className="rounds__list">
        {rounds.events.map((event, i) => {
          const id = idOf(event);
          const view = views.get(id);
          const previous = rounds.events[i - 1];
          const before = previous ? (built.get(idOf(previous)) ?? null) : null;
          // The series this event made from its SAFEs and notes, as last built (R28): they rank with its new series.
          const series = String((event.json.series as { id?: string } | undefined)?.id ?? "");
          const made = (built.get(id)?.capTable.securities ?? []).map((s) => s.id).filter((s) => s !== series && !before?.capTable.securities.some((b) => b.id === s));
          const start = event.json.type === "start";
          // 11j1a: trial rounds on a record built from events start from the record's own cap table.
          const title = start && onRecord ? "The record's cap table" : eventTitle(rounds, event.json);
          const open = editing.has(event.key);
          const formId = `round-form-${event.key}`;
          const notes = warnings?.get(id) ?? [];
          const roundings = notes.filter((w) => w.withinRounding).map((w) => namingEvents(rounds, withoutCodes(w.text)));
          const date = typeof event.json.date === "string" && event.json.date ? dateText(event.json.date) : null;
          return (
            <li key={event.key} className={`card rounds__event${later && i >= later.from ? " rounds__event--later" : ""}`}>
              <div className="rounds__heading">
                <h3 id={`round-${event.key}`} tabIndex={-1}>
                  {shownNumber(i) !== null && (
                    <>
                      <span className="rounds__number">{shownNumber(i)}.</span>{" "}
                    </>
                  )}
                  {title}
                </h3>
                <span className="rounds__date">{date ?? "No date"}</span>
                {/* 11l1: after the Table's date, or undated after the last event before it, so not in its table (L2): said, as well as greyed. */}
                {/* 11l3, item 18: and why, its date after the Table's, or no date after the last event dated by then. */}
                {later && i >= later.from && (
                  <span className="tag tag--quiet rounds__later">
                    Not in the Table as of {dateText(later.date)}: {date ? "it's dated after then" : "it has no date, and comes after the last event dated by then"}
                  </span>
                )}
                {!(start && onRecord) && (
                  <button
                    type="button"
                    className="file-button rounds__edit"
                    aria-label={`${open ? "Done" : "Edit"} ${title}`}
                    aria-expanded={open}
                    aria-controls={formId}
                    onClick={() => toggle(event.key)}
                  >
                    {open ? "Done" : "Edit"}
                  </button>
                )}
              </div>
              {/* 11j2a: an earlier file's event the engine's ledger won't read. Its rounds still build as they did. */}
              {refusal?.event === id && (
                <p className="rounds__refused" role="note">
                  <strong>The ledger can't read this event yet:</strong> {refusal.message}. The payouts still use the events as they did, but nothing in
                  them is checked until it's fixed.
                </p>
              )}
              {/* 11n2, item 1: a difference within the rounding of a stated price is information, not a problem: under what the event did, below (12d4). */}
              {notes
                .filter((w) => !w.withinRounding)
                .map((w, k) => (
                  <p key={k} className="rounds__warning">
                    <span className="tag">Worth checking</span> {namingEvents(rounds, withoutCodes(w.text))}
                  </p>
                ))}
              {problem && (problem.event === event.key || problem.blanks?.some((b) => b.event === event.key)) && (
                <ProblemLine
                  problem={problem}
                  id={`round-problem-${event.key}`}
                  className="rounds__problem"
                  own={problem.event === event.key}
                  blanks={(problem.blanks ?? []).filter((b) => b.event === event.key)}
                  onTable={problem.onTable ? () => onCapTable(problem.fields[0]) : null}
                />
              )}
              {start && onRecord && (
                <p className="rounds__start">
                  The cap table the record's events build, where Modeling starts. To change it, change{" "}
                  <button type="button" className="link-button" onClick={onRecord}>
                    the record
                  </button>
                  .
                </p>
              )}
              {start && !onRecord && (
                <p className="rounds__start">
                  Its cap table is the record's, edited at the top of the{" "}
                  <button type="button" className="link-button" onClick={() => onCapTable()}>
                    Ledger
                  </button>
                  . It stays the first event.
                </p>
              )}
              {open && (
                <div id={formId}>
                  {/* L4 (11k1c): a plan's reserve needs the plan: its name and its question first, as the Equity plan card asks them. */}
                  {part === "record" && event.json.type === "plan_increase" && !planComplete(rounds) && (
                    <div className="event-form rounds__plan-first">
                      <h4>The plan, first</h4>
                      <p className="field__hint recorded__intro">A plan's reserve needs the plan: its name, and whether cancelled grants and repurchased plan stock go back to it, from the plan document.</p>
                      <PlanFields draft={rounds} onDraft={onRounds} problem={problem} />
                    </div>
                  )}
                  {FORMS.has(String(event.json.type)) ? (
                    <EventForm
                      event={event}
                      draft={rounds}
                      onDraft={onRounds}
                      problem={problem}
                      before={before}
                      conversions={made}
                      ledger={ledgerTables ? openBefore(ledgerTables, ids, i) : null}
                      worked={worked(event, i)}
                      record={part === "record"}
                    />
                  ) : (
                    <p className="field__hint">This event's details can't be changed on the page yet. It can be moved or removed here.</p>
                  )}
                  {/* 11j2b2: the papers a record's event comes from, never a trial's. */}
                  {part === "record" && <EventPapers event={event} draft={rounds} onDraft={onRounds} firstPlan={firstPlanAt(rounds, i)} />}
                  <div className="event-form__actions">
                    <button
                      type="button"
                      className="add"
                      id={`move-earlier-${event.key}`}
                      aria-label={`Move ${title} earlier`}
                      disabled={i === 0 || start || previous?.json.type === "start"}
                      onClick={() => move(event, -1)}
                    >
                      Move earlier
                    </button>
                    <button
                      type="button"
                      className="add"
                      id={`move-later-${event.key}`}
                      aria-label={`Move ${title} later`}
                      disabled={i === rounds.events.length - 1 || start}
                      onClick={() => move(event, 1)}
                    >
                      Move later
                    </button>
                    <button type="button" className="remove" aria-label={`Remove ${title}`} disabled={rounds.events.length === 1 || start} onClick={() => remove(event, shownNumber(i) ?? 0)}>
                      Remove this event
                    </button>
                  </div>
                </div>
              )}
              {/* 11j2c2 (P10): once it's happened, a trial event goes on the record from its papers, and leaves Modeling. */}
              {part === "trials" && !start && onRecordTrial && (
                <div className="rounds__record-it">
                  <button
                    type="button"
                    className="file-button"
                    aria-label={`Record ${title.replace(/^A /, "a ")} from its papers`}
                    onClick={() => {
                      if (!window.confirm(`Record ${title.replace(/^A /, "a ")} from its papers? It goes on the Ledger as the record's last event, every number blank with this trial's beside it, and leaves Modeling.`)) return;
                      onRecordTrial(event.key);
                    }}
                  >
                    Record it from its papers
                  </button>
                  <span className="field__hint">Once it's happened. Every number is then entered from its papers.</span>
                </div>
              )}
              {/* 11k1b (P12): a round worked out from its terms, already in the record, recorded from its papers in place. */}
              {/* 11k1c (P13): an option pool worked out from a percentage, recorded from its papers as the plan's adoption. */}
              {part === "record" && event.json.type === "create_pool" && (
                <div className="rounds__record-it">
                  <button
                    type="button"
                    className="file-button"
                    aria-label={`Record ${title} from its papers`}
                    onClick={() => {
                      if (
                        !window.confirm(
                          `Record ${title} from its papers? From its papers, it's the plan's adoption: the shares the plan reserves, where it is, with its id and date, so the events after it still name it. Its shares reserved are blank, with the worked-out number beside them.`,
                        )
                      )
                        return;
                      onRounds(recordInPlace(rounds, event.key, tables));
                      onEditing((open) => new Set([...open, event.key]));
                      // L4: a plan's reserve needs the plan, its name and question first, when there isn't one yet.
                      setTimeout(() => document.getElementById(planComplete(rounds) ? eventFieldId(event.key, "shares_reserved") : recordFieldId("plan", "name"))?.focus(), 0);
                    }}
                  >
                    Record it from its papers
                  </button>
                  <span className="field__hint">From the plan and the consents that adopted it. Its shares reserved are then entered from them.</span>
                </div>
              )}
              {part === "record" && event.json.type === "priced_round" && event.json.pay_to_play == null && (
                <div className="rounds__record-it">
                  <button
                    type="button"
                    className="file-button"
                    aria-label={`Record ${title} from its papers`}
                    onClick={() => {
                      if (
                        !window.confirm(
                          `Record ${title} from its papers? It stays where it is, with its id and date, so the events after it still name it. Its series, terms and investors are kept, and every number is blank, with the worked-out one beside it.`,
                        )
                      )
                        return;
                      onRounds(recordInPlace(rounds, event.key, tables));
                      onEditing((open) => new Set([...open, event.key]));
                      setTimeout(() => document.getElementById(eventFieldId(event.key, "price_per_share"))?.focus(), 0);
                    }}
                  >
                    Record it from its papers
                  </button>
                  <span className="field__hint">Once it's closed. Every number is then entered from its papers.</span>
                </div>
              )}
              {part === "record" && event.workedOut && stillBlank(event) && (
                <div className="rounds__record-it">
                  <button
                    type="button"
                    className="add"
                    onClick={() => {
                      onRounds(putBack(rounds, event.key));
                      setTimeout(() => document.getElementById(`round-${event.key}`)?.focus(), 0);
                    }}
                  >
                    {event.workedOut.type === "create_pool" ? "Put back the option pool worked out from its terms" : "Put back the round worked out from its terms"}
                  </button>
                  <span className="field__hint">While its numbers are still blank: it's {event.workedOut.type === "create_pool" ? "the option pool" : "the round"} as it was.</span>
                </div>
              )}
              {id === rounds.after && <p className="tag rounds__used">{part === "record" ? "Modeling starts after this event." : "The payouts use the cap table after this event."}</p>}
              {view ? (
                <Built view={view} previous={previous ? views.get(idOf(previous)) : undefined} you={start ? null : you} atSale={atSaleLines(event)} roundings={roundings} />
              ) : (
                <>
                  <p className="rounds__unbuilt">{waitingOn(event)}</p>
                  <AtSale lines={atSaleLines(event)} />
                </>
              )}
            </li>
          );
        })}
      </ol>
      <section className="card rounds__add" aria-labelledby="rounds-add-heading">
        <h2 id="rounds-add-heading">Add an event</h2>
        <div className="rounds__add-row">
          <div className="field">
            <label htmlFor={ADD_TYPE} className="field__label">
              Type of event
            </label>
            <select id={ADD_TYPE} value={adding} onChange={(e) => setAdding(e.target.value as EventType)}>
              {types.map((t) => (
                <option key={t.type} value={t.type}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <button type="button" className="add" onClick={add}>
            Add it at the end
          </button>
        </div>
        <p className="field__hint">
          It opens for you to fill in. Move it earlier from its own card.
          {part === "record" && " A round that has closed is recorded here, from its closing papers. One you're weighing is tried in Modeling, under Trial rounds."}
        </p>
        {/* 11j2c2: an event Modeling already has as a trial is recorded from its trial, so it isn't entered twice. */}
        {part === "record" && trialNote && (
          <p className="rounds__trial-note">
            Modeling has {trialNote.names.length === 1 ? "a trial event" : `${trialNote.names.length} trial events`}: {listed(trialNote.names)}. If what you're adding is
            one of them, record it from its trial instead, with "Record it from its papers" on{" "}
            <button type="button" className="link-button" onClick={trialNote.onGo}>
              Modeling's Rounds
            </button>
            , so it isn't entered twice.
          </p>
        )}
      </section>
      <RoundsHolders draft={rounds} onDraft={onRounds} problem={problem} fromRecord={onRecord !== undefined} kinds={part === "record"} />
      {/* 11j2b2: the company and its equity plan, beside the record's holders. */}
      {part === "record" && (
        <>
          <CompanyCard draft={rounds} onDraft={onRounds} problem={problem} classes={classesOf(tables)} />
          <PlanCard draft={rounds} onDraft={onRounds} problem={problem} elsewhere={planAskedOn(rounds, editing)} />
        </>
      )}
    </div>
  );
}

/**
 * How Modeling's trial events start (11j2a; Jordan, before 11j2): "Add a round" first, and any other event beside it, so
 * a bridge SAFE or new grants can be tried without a round, or before one, as trial events can once there are some.
 */
function StartTrials({ onAdd }: { onAdd: (type?: EventType) => void }) {
  const [other, setOther] = useState<EventType>("safes");
  return (
    <div className="rounds__start-trials">
      <button type="button" className="add" id={ADD_ROUND} onClick={() => onAdd()}>
        Add a round
      </button>
      <div className="rounds__add-row">
        <div className="field">
          <label htmlFor="rounds-try-type" className="field__label">
            Or try another event first
          </label>
          <select id="rounds-try-type" value={other} onChange={(e) => setOther(e.target.value as EventType)}>
            {EVENT_TYPES.filter((t) => t.type !== "priced_round").map((t) => (
              <option key={t.type} value={t.type}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="add" onClick={() => onAdd(other)}>
          Try it
        </button>
      </div>
    </div>
  );
}

/**
 * An event's problem, at the top of its card (or of the list, for one in no event): the engine's words, the payouts
 * held from before the change. While all it has are blanks still to fill in (11l3, item 2), it says what's left to
 * finish, every blank named, and isn't an alert: nothing's wrong yet. `own` is whether the problem itself is this
 * event's, not only some of its blanks. Shared with the setup's events (Setup.tsx).
 */
export function ProblemLine(props: { problem: RoundsProblem; id?: string; className: string; own?: boolean; blanks: Blank[]; onTable?: (() => void) | null }) {
  const { problem, id, className, own = true, blanks, onTable = null } = props;
  const fix = onTable && (
    <>
      {" "}
      <button type="button" className="link-button" onClick={onTable}>
        Fix it on the Ledger
      </button>
    </>
  );
  if (onlyBlanks(problem) || !own) {
    if (blanks.length === 0) return null;
    return (
      <p className={`${className} rounds__problem--finish`} role="status" id={id} tabIndex={-1}>
        <strong>Left to fill in:</strong> {finishList(blanks.map((b) => b.name))}. Until then, the payouts are from before this change.{fix}
      </p>
    );
  }
  return (
    <p className={className} role="alert" id={id} tabIndex={-1}>
      <strong>{className.includes("notice") ? "The payouts can't update until this is fixed:" : "This event has a problem, so the payouts can't update:"}</strong> {problem.message}
      {fix}
    </p>
  );
}

/** The sentences under a line that explain it. */
function Details({ lines }: { lines: string[] }) {
  return (
    <ul className="rounds__details">
      {lines.map((detail, k) => (
        <li key={k}>{detail}</li>
      ))}
    </ul>
  );
}

/** The SAFEs and notes an event creates that will still be outstanding at the sale, one line each. */
function AtSale({ lines }: { lines: string[] }) {
  return lines.map((line) => (
    <p key={line} className="rounds__at-sale">
      {line}
    </p>
  ));
}

/**
 * What an event did, as last built: the "For you" line, the sentences, what's still outstanding at the sale, its
 * differences within a stated price's rounding, closed until opened (12d4), and the cap table after it. A starting
 * table has no before, so no "For you" line (`you` null).
 */
function Built({ view: e, previous, you, atSale, roundings }: { view: EventView; previous: EventView | undefined; you: string | null; atSale: string[]; roundings: string[] }) {
  return (
    <>
      {you !== null && forYou(previous?.stakes.get(you) ?? ZERO, e.stakes.get(you) ?? ZERO)}
      <ul className="rounds__lines">
        {e.lines.map((line, j) =>
          typeof line === "string" ? (
            <li key={j}>{line}</li>
          ) : (
            <li key={j}>
              {line.text}
              {/* A SAFE's or note's working sits in a section closed until opened (11c2); an adjustment's pieces show. */}
              {line.fold ? (
                <details className="rounds__working">
                  <summary>{line.fold}</summary>
                  <Details lines={line.details} />
                </details>
              ) : (
                <Details lines={line.details} />
              )}
            </li>
          ),
        )}
      </ul>
      <AtSale lines={atSale} />
      {roundings.length > 0 && (
        <RoundingNotes count={roundings.length}>
          <ul className="rounds__details">
            {roundings.map((text, k) => (
              <li key={k}>{text}</li>
            ))}
          </ul>
        </RoundingNotes>
      )}
      <details className="rounds__table">
        <summary>The cap table after it</summary>
        <CapTableAfter view={e} />
      </details>
    </>
  );
}

/**
 * The cap table after an event, as last built: each holder's shares in each class and fully diluted share, the
 * unissued pool, and what's not yet converted. The Ledger shows the one after the record's last event (11j1b).
 */
export function CapTableAfter({ view: e }: { view: EventView }) {
  return (
    <>
        <div className="table-scroll">
          <table className="payouts">
            <thead>
              <tr>
                <th scope="col">Holder</th>
                <th scope="col" className="rounds__class">
                  Class
                </th>
                <th scope="col" className="num">
                  Shares
                </th>
                <th scope="col" className="num">
                  Fully diluted
                </th>
              </tr>
            </thead>
            <tbody>
              {e.rows.map((r, j) => (
                <tr key={j}>
                  <th scope="row">
                    {r.holder}
                    <span className="rounds__class-under">{r.security}</span>
                  </th>
                  <td className="rounds__class">{r.security}</td>
                  <td className="num">{count(r.shares)}</td>
                  <td className="num">{percent(r.fullyDiluted)}</td>
                </tr>
              ))}
              {e.pool.shares.gt(0) && (
                <tr>
                  <th scope="row">Unissued option pool</th>
                  <td className="rounds__class" />
                  <td className="num">{count(e.pool.shares)}</td>
                  <td className="num">{percent(e.pool.fullyDiluted)}</td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td className="rounds__class" />
                <td />
                <td className="num">{percent(new D(1))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="footnote">Fully diluted: every share, option and preferred share as converted, and the unissued option pool.</p>
        {e.outstanding.length > 0 && <p className="rounds__outstanding">Not yet converted: {e.outstanding.join("; ")}.</p>}
    </>
  );
}

/**
 * "For you: 46.5% → 25.5% fully diluted.", when an event changes your share.
 * Shown to one decimal place, or more when one place would show the same
 * figure twice.
 */
function forYou(before: D, after: D) {
  if (before.eq(after)) return null;
  let places = 1;
  const shown = (x: D) => `${halfUp(x.times(100), places).toFixed(places)}%`;
  while (places < 4 && shown(before) === shown(after)) places++;
  return <p className="rounds__yours">For you: {shown(before)} → {shown(after)} fully diluted.</p>;
}
