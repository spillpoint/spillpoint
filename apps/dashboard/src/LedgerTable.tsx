// The cap table beside the Ledger's events (11j1b; Jordan's answer 5 to 11j0): the table after the record's last event,
// as last built, not the table as of today. As of today, a cap table entered directly, being undated, would be empty
// (L2); the table as of a date is the Table tab's, in 11l. Where Modeling starts doesn't move it: it's the record's.

import { CapTableAfter } from "./RoundsView.tsx";
import type { EventView } from "./rounds.ts";

export function LedgerTable({ events }: { events: EventView[] | null }) {
  const last = events?.at(-1);
  if (!events || !last) return null;
  return (
    <section className="card ledger__table" aria-labelledby="ledger-table-heading">
      <h2 id="ledger-table-heading">
        The cap table after event {events.length}, {last.title}
      </h2>
      <p className="card__intro">{last.date ? `As it stood on ${last.date}, after the record's last event.` : "After the record's last event, which has no date."}</p>
      <CapTableAfter view={last} />
    </section>
  );
}
