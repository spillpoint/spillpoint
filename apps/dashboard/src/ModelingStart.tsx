// Where Modeling starts, on a record built from events (11j1a; Jordan's answer 6 to 11j0). The payouts and any trial
// rounds use the record's cap table after one of its events, the last unless someone picks an earlier one. When the
// record has events after it, this says how many, and offers to start after the last: otherwise a founder who records
// a grant in an old file, after where its payouts ran, wouldn't see it in them.

import { startsAfter } from "./modeling.ts";
import { draftTitle } from "./roundsDraft.ts";
import type { RoundsDraft } from "./roundsDraft.ts";

/** The button that moves Modeling to the record's last event. */
export const START_AT_LAST = "modeling-start-at-last";

export function ModelingStart({ record, onRecord }: { record: RoundsDraft; onRecord: (next: RoundsDraft) => void }) {
  const at = record.events.findIndex((e) => String(e.json.id) === record.after);
  const event = record.events[at];
  const last = record.events.at(-1)!;
  const later = record.events.length - at - 1;
  const where = event ? startsAfter({ number: at + 1, title: draftTitle(event.json) }) : "after the record's last event";
  return (
    <section className="card rounds__modeling" aria-labelledby="modeling-start-heading">
      <h2 id="modeling-start-heading" tabIndex={-1}>
        Where Modeling starts
      </h2>
      <p>
        Modeling starts {where}
        {event && later === 0 ? ", the record's last event" : ""}. The payouts and the trial rounds use the record's cap table there.
        {event && later > 0 && ` The record has ${later === 1 ? "1 event" : `${later} events`} after it, which Modeling leaves out.`}
      </p>
      {event && later > 0 && (
        <button
          type="button"
          className="add"
          id={START_AT_LAST}
          onClick={() => {
            onRecord({ ...record, after: String(last.json.id) });
            // The button goes once it's done its work: the keyboard stays on the card.
            setTimeout(() => document.getElementById("modeling-start-heading")?.focus(), 0);
          }}
        >
          Start after the record's last event
        </button>
      )}
    </section>
  );
}
