// Where Modeling starts (11j1a; Jordan's answer 6 to 11j0), at the top of Modeling's Rounds tab since 11j1b. The
// payouts and any trial rounds use the record's cap table: after one of a company's events, the last unless someone
// picks an earlier one, or the cap table entered directly or imported. When the record has events after where
// Modeling starts, this says how many, and offers to start after the last: otherwise a founder who records a grant in
// an old file, after where its payouts ran, wouldn't see it in them. It also says where the sale's terms are, which
// are Modeling's, on the Payouts tab.
//
// Since 11l1 Modeling can start as of a date, Modeling's own, set by "Model from this date" on the Table (answer 2
// to 11j0; P15): the record as of it, grants past their expiry out (L2, L18). Choosing an event here, or "Start after
// the record's last event", starts it after that event again.

import { dateText, lastOnOrBefore } from "./rounds.ts";
import { startsAfter } from "./modeling.ts";
import { draftTitle } from "./roundsDraft.ts";
import type { RoundsDraft } from "./roundsDraft.ts";

/** The button that moves Modeling to the record's last event, and the event it starts after. */
export const START_AT_LAST = "modeling-start-at-last";
const START_AFTER = "modeling-start-after";

interface Props {
  /** A record built from events, and how to change where Modeling starts in it; null for a cap table entered directly or imported. */
  record: { rounds: RoundsDraft; onRounds: (next: RoundsDraft) => void } | null;
  /** A cap table entered directly or imported: the date it stands at, if it has one, and whether it was imported. */
  table: { date: string; imported: boolean } | null;
  /** Opens the Payouts tab at the sale's terms. */
  onExitTerms: () => void;
}

export function ModelingStart({ record, table, onExitTerms }: Props) {
  return (
    <section className="card rounds__modeling" aria-labelledby="modeling-start-heading">
      <h2 id="modeling-start-heading" tabIndex={-1}>
        Where Modeling starts
      </h2>
      {record ? <AfterAnEvent record={record.rounds} onRecord={record.onRounds} /> : <OnATable table={table} />}
      {/* The sale's terms aren't events: they're Modeling's, beside the payouts (M5 plan, item 13; 11j1b). */}
      <p className="rounds__terms">
        The sale's terms (date, management carve-out, earnout or escrow) are on the Payouts tab, under{" "}
        <button type="button" className="link-button" onClick={onExitTerms}>
          Exit terms
        </button>
        .
      </p>
    </section>
  );
}

/** The select's value for Modeling's own date, set from the Table. */
const AS_OF = "as-of";

/** Starting after an event again: Modeling's date goes. */
function afterEvent(record: RoundsDraft, after: string): RoundsDraft {
  const { asOf: _asOf, ...rest } = record;
  return { ...rest, after };
}

/** A record built from events: the event Modeling starts after, chosen here, or its date; and how many come after it. */
function AfterAnEvent({ record, onRecord }: { record: RoundsDraft; onRecord: (next: RoundsDraft) => void }) {
  const asOf = record.asOf;
  // As of Modeling's date, the last event dated on or before it (L2).
  const at = asOf ? lastOnOrBefore(record.events.map((e) => e.json), asOf) : record.events.findIndex((e) => String(e.json.id) === record.after);
  const event = record.events[at];
  const last = record.events.at(-1)!;
  const later = record.events.length - at - 1;
  const where = event
    ? startsAfter({ number: at + 1, title: draftTitle(event.json), ...(asOf ? { asOf } : {}) })
    : asOf
      ? `as of ${dateText(asOf)}, before any event the record dates`
      : "after the record's last event";
  return (
    <>
      <p>
        Modeling starts {where}
        {event && later === 0 && !asOf ? ", the record's last event" : ""}.{asOf ? " That's the record as of then, grants past their expiry out, set from the Table." : ""} The payouts
        and the trial rounds use the record's cap table there.
        {event && later > 0 && ` The record has ${later === 1 ? "1 event" : `${later} events`} after it, which Modeling leaves out.`}
      </p>
      <div className="field">
        <label htmlFor={START_AFTER} className="field__label">
          Modeling starts after
        </label>
        <select id={START_AFTER} value={asOf ? AS_OF : record.after} onChange={(e) => e.target.value !== AS_OF && onRecord(afterEvent(record, e.target.value))}>
          {asOf && <option value={AS_OF}>As of {dateText(asOf)}, from the Table</option>}
          {record.events.map((e, i) => (
            <option key={e.key} value={String(e.json.id)}>
              {i + 1}. {draftTitle(e.json)}
              {i === record.events.length - 1 ? " (the last event)" : ""}
            </option>
          ))}
        </select>
        <span className="field__hint">The record's last event, unless you choose an earlier one: then events added to the record later don't change it.</span>
      </div>
      {event && later > 0 && (
        <button
          type="button"
          className="add"
          id={START_AT_LAST}
          onClick={() => {
            onRecord(afterEvent(record, String(last.json.id)));
            // The button goes once it's done its work: the keyboard stays on the card.
            setTimeout(() => document.getElementById("modeling-start-heading")?.focus(), 0);
          }}
        >
          Start after the record's last event
        </button>
      )}
    </>
  );
}

/** A cap table entered directly or imported: the record's one event, which Modeling starts from. */
function OnATable({ table }: { table: Props["table"] }) {
  const when = table?.date ? ` as of ${dateText(table.date)}` : "";
  const how = table?.imported ? `, imported${when}` : when ? `,${when}` : ", entered directly";
  return <p>Modeling starts from the record's cap table{how}. The payouts and the trial rounds use it.</p>;
}
