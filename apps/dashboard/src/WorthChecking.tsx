// "Worth checking" (11j2a; notes/plan-2.0.md, section 2): every warning the engine's ledger gives on the record (L15),
// in its words, by event, each linking to its event's form on the Ledger, at the field it's about (11n2, item 6). A
// recorded number that differs from the one worked out is listed, both numbers in its words. One the stated price's own
// rounding explains (L14) isn't something to fix: since 11n2 (item 1) those are under a heading of their own, after the
// rest, saying the record matches its papers to the places they're written, and they're in no count of what's worth
// checking. An earlier file's rounds the ledger won't read are said here too, since nothing in them is checked until
// they're fixed.
//
// Since 11j2b2 the papers each event usually comes from that the founder hasn't marked as had are listed too, event by
// event, under the same line (notes/plan-2.0.md, answer 3; P8), and a record without the company's says what that
// leaves unchecked. Neither is one of the engine's warnings: the checks that read the company say nothing until it's
// entered (L16).
//
// Since 12d4 those two lists, the papers and the differences within a price's rounding, start closed, each with its
// count on the line that opens it, so the notes a founder should read aren't lost among them. The notes stay open.

import type { ReactNode } from "react";
import type { LedgerTable, LedgerWarning } from "spillpoint";

import { withoutCodes } from "./format.ts";
import type { EventView, RecordTables } from "./rounds.ts";

interface Props {
  built: RecordTables;
  /** What each event is called, as last built. */
  events: EventView[];
  /** Opens an event's form on the Ledger, by its id, at the field the first of its notes that names one is about (11n2, item 6). */
  onEvent: (id: string, warnings?: LedgerWarning[]) => void;
  /** The papers not marked as had, event by event, and opening an event's form at them (11j2b2). */
  papers?: { id: string; papers: string[] }[];
  onPapers?: (id: string) => void;
  /** When the record has no company record: going to the Company card, to enter it (11j2b2). */
  onCompany?: (() => void) | null;
  /** 11k1: the company's own papers not marked as had, its certificate of incorporation, and the way to them. */
  companyPapers?: string[];
  onCompanyPapers?: () => void;
  /**
   * 11l3, item 6: an event as its card names it, "event 11, Stock split", from the record as typed, so one the engine
   * hasn't built yet is named too; and the engine's words with events named so. Without them, the last build's names.
   */
  nameOf?: (id: string) => string | null;
  naming?: (text: string) => string;
  /**
   * 11l3 review, item 1: while the record's last change is held, these are from before it, the last build's: "problem"
   * when it has one to fix, "finish" when it isn't finished.
   */
  held?: "problem" | "finish" | null;
}

/** The engine's words for an event's warning, without its assumption codes, as the page gives the engine's words. */
export const warningText = (text: string) => withoutCodes(text);

/**
 * The differences within a stated price's rounding (L14), closed until opened, with their count on the line that opens
 * them and once, for them all, that nothing needs doing (12d4): the record's here, and an event's own on its card.
 */
export function RoundingNotes({ count, children }: { count: number; children: ReactNode }) {
  return (
    <details className="worth-checking__fold worth-checking__rounding-notes">
      <summary>{count === 1 ? "1 difference" : `${count} differences`} within the rounding of the papers' prices</summary>
      <p className="field__hint">
        The record matches its papers to the places they're written. Each of these differs from spillpoint's working only by the rounding of a price the
        papers state, so nothing needs doing.
      </p>
      {children}
    </details>
  );
}

export function WorthChecking({ built, events, onEvent, papers = [], onPapers, onCompany = null, companyPapers = [], onCompanyPapers, nameOf, naming = (t) => t, held = null }: Props) {
  const name = (id: string) => {
    const typed = nameOf?.(id);
    if (typed) return typed;
    const at = events.findIndex((e) => e.id === id);
    return at < 0 ? id : `event ${at + 1}, ${events[at]!.title}`;
  };
  const tables = built.ledger ? (built.tables as LedgerTable[]) : [];
  // 11n2, item 1: a difference within the rounding of a stated price apart, and in no count.
  const split = (rounding: boolean) =>
    tables.map((t) => ({ event: t.event, warnings: t.warnings.filter((w) => (w.withinRounding === true) === rounding) })).filter((t) => t.warnings.length > 0);
  const byEvent = split(false);
  const rounding = split(true);
  const countOf = (groups: { warnings: LedgerWarning[] }[]) => groups.reduce((n, t) => n + t.warnings.length, 0);
  const count = countOf(byEvent);
  const roundings = countOf(rounding);
  const unmarked = papers.reduce((n, e) => n + e.papers.length, companyPapers.length);
  const list = (groups: { event: string; warnings: LedgerWarning[] }[]) => (
    <ul className="worth-checking__list">
      {groups.map((t) => (
        <li key={t.event}>
          <button type="button" className="link-button worth-checking__event" onClick={() => onEvent(t.event, t.warnings)}>
            {name(t.event).replace(/^e/, "E")}
          </button>
          <ul>
            {t.warnings.map((w, i) => (
              <li key={i}>{naming(warningText(w.text))}</li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
  const refused = built.refusal;
  const refusedAt = refused ? refusedEvent(refused, events) : null;
  return (
    <section className="card worth-checking" aria-labelledby="worth-checking-heading">
      <h2 id="worth-checking-heading">Worth checking</h2>
      <p className="card__intro">These check what's entered. They aren't legal advice, and the company's counsel's records decide.</p>
      {held && (
        <p className="worth-checking__held" role="note">
          {held === "problem"
            ? "These are from the record as it was before your last change, which has a problem to fix first. They're checked again once it's fixed."
            : "These are from the record as it was before your last change, which isn't finished. They're checked again once it is."}
        </p>
      )}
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
            `: ${naming(withoutCodes(refused.message.replace(/^inputs\.[^:]*: /, "")))}`
          )}
        </p>
      )}
      {!refused && count === 0 && unmarked === 0 && <p>Nothing to check.</p>}
      {byEvent.length > 0 && list(byEvent)}
      {unmarked > 0 && (
        <details className="worth-checking__fold">
          {/* Not a heading: the Ledger's third-level headings are its events. */}
          <summary>{unmarked === 1 ? "1 paper" : `${unmarked} papers`} not marked as had</summary>
          <p className="field__hint">Each event lists the papers an event like it usually comes from. These aren't marked as had yet.</p>
          <ul className="worth-checking__papers">
            {companyPapers.length > 0 && (
              <li>
                <button type="button" className="link-button worth-checking__event" onClick={onCompanyPapers}>
                  The company
                </button>
                : {companyPapers.join(", ")}
              </li>
            )}
            {papers.map((e) => (
              <li key={e.id}>
                <button type="button" className="link-button worth-checking__event" onClick={() => (onPapers ?? onEvent)(e.id)}>
                  {name(e.id).replace(/^e/, "E")}
                </button>
                : {e.papers.join(", ")}
              </li>
            ))}
          </ul>
        </details>
      )}
      {onCompany && (
        <p className="worth-checking__company">
          The company's record isn't entered, so nothing checks the shares its charter authorizes or its date of incorporation.{" "}
          <button type="button" className="link-button" onClick={onCompany}>
            Enter it
          </button>
        </p>
      )}
      {roundings > 0 && <RoundingNotes count={roundings}>{list(rounding)}</RoundingNotes>}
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
