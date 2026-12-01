// "Worth checking" (11j2a; notes/plan-2.0.md, section 2): every warning the engine's ledger gives on the record (L15),
// in its words, by event, each linking to its event on the Ledger. A recorded number that differs from the one worked
// out is listed with the others, both numbers in its words, and marked when the stated price's own rounding explains it
// (L14): never collapsed or hidden. An earlier file's rounds the ledger won't read are said here too, since nothing in
// them is checked until they're fixed. The papers each event comes from join the list in 11j2b.

import type { LedgerTable } from "spillpoint";

import { withoutCodes } from "./format.ts";
import type { EventView, RecordTables } from "./rounds.ts";

interface Props {
  built: RecordTables;
  /** What each event is called, as last built. */
  events: EventView[];
  /** Opens an event's card on the Ledger, by its id. */
  onEvent: (id: string) => void;
}

/** The engine's words for an event's warning, without its assumption codes, as the page gives the engine's words. */
export const warningText = (text: string) => withoutCodes(text);

export function WorthChecking({ built, events, onEvent }: Props) {
  const name = (id: string) => {
    const at = events.findIndex((e) => e.id === id);
    return at < 0 ? id : `event ${at + 1}, ${events[at]!.title}`;
  };
  const tables = built.ledger ? (built.tables as LedgerTable[]) : [];
  const byEvent = tables.filter((t) => t.warnings.length > 0);
  const count = byEvent.reduce((n, t) => n + t.warnings.length, 0);
  const refused = built.refusal;
  const refusedAt = refused ? refusedEvent(refused, events) : null;
  return (
    <section className="card worth-checking" aria-labelledby="worth-checking-heading">
      <h2 id="worth-checking-heading">Worth checking</h2>
      <p className="card__intro">These check what's entered. They aren't legal advice, and the company's counsel's records decide.</p>
      {refused && (
        <p className="worth-checking__refused">
          The ledger can't read the record yet, so nothing in it is checked
          {refusedAt ? (
            <>
              {": "}
              <button type="button" className="link-button" onClick={() => onEvent(refusedAt)}>
                {name(refusedAt)}
              </button>
              {` says why.`}
            </>
          ) : (
            `: ${withoutCodes(refused.message)}`
          )}
        </p>
      )}
      {!refused && count === 0 && <p>Nothing to check.</p>}
      {byEvent.length > 0 && (
        <ul className="worth-checking__list">
          {byEvent.map((t) => (
            <li key={t.event}>
              <button type="button" className="link-button worth-checking__event" onClick={() => onEvent(t.event)}>
                {name(t.event).replace(/^e/, "E")}
              </button>
              <ul>
                {t.warnings.map((w, i) => (
                  <li key={i}>
                    {warningText(w.text)}
                    {w.withinRounding && <span className="tag worth-checking__rounding">Within the price's rounding</span>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The event the ledger's refusal is about, by id: the one it names, or the one its path points to. */
export function refusedEvent(refusal: Error, events: EventView[]): string | null {
  const named = (refusal as { event?: unknown }).event;
  if (typeof named === "string") return named;
  const at = /^inputs\.events\[(\d+)\]/.exec((refusal as { path?: string }).path ?? "");
  return at ? (events[Number(at[1])]?.id ?? null) : null;
}
