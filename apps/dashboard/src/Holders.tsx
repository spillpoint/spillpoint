// Holders (11l2; notes/plan-2.0.md, "Each holder's history"; ASSUMPTIONS P16), the Cap table part's third tab: each
// holder the record names, one at a time, with every event that moved them, their grants and warrants, and their
// SAFEs and notes and what became of each, from holders.ts. Its CSV is a local file, made on this computer.
//
// Their payout is Modeling's (Jordan's answer 7 to 11j0): the line above the history says so, at Modeling's date or
// after its event, naming any trial rounds it counts. The history is the record's alone.

import type React from "react";
import { D } from "spillpoint";

import { ProblemFirst } from "./CapTableAsOf.tsx";
import type { AsOfProblem } from "./CapTableAsOf.tsx";
import { SelectField } from "./fields.tsx";
import { dateText, dollars, sharePrice, strikeText } from "./format.ts";
import { possessive, setBy } from "./holders.ts";
import type { ConvertibleHistory, EventName, GrantHistory, HolderHistory, HistoryLine } from "./holders.ts";

type Decimal = D;

const grouped = (n: Decimal) => n.abs().toFixed().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
/** A change as a founder reads it: "+3,000,000", "−500,000", "+$250,000". */
const change = (l: HistoryLine) => `${l.change.isNegative() ? "−" : "+"}${l.unit === "dollars" ? dollars(l.change.abs()) : grouped(l.change)}`;
const after = (l: HistoryLine) => (l.unit === "dollars" ? dollars(l.after) : grouped(l.after));
const on = (e: EventName) => (e.date ? dateText(e.date)! : "No date");
/** "event 7, Seed Preferred, recorded as issued". */
const eventWords = (e: EventName) => `event ${e.number}, ${e.title}`;

interface HoldersProps {
  /** Every holder's history, or why there are none: the ledger can't read the record. */
  histories: HolderHistory[] | { message: string };
  /** The holder shown, by id. */
  chosen: string;
  onChoose: (holder: string) => void;
  /** The record's problem, if it has one: the history is from before it. */
  problem: AsOfProblem | null;
  /** Modeling's payout for a holder, saying it's Modeling's, or null where Modeling has none to show. */
  payout: (holder: string) => React.ReactNode;
  onCsv: (history: HolderHistory) => void;
}

export function Holders({ histories, chosen, onChoose, problem, payout, onCsv }: HoldersProps) {
  const list = "message" in histories ? null : histories;
  const h = list?.find((x) => x.holder === chosen) ?? list?.[0] ?? null;
  return (
    <section className="card holders" aria-labelledby="holders-heading">
      <h2 id="holders-heading" tabIndex={-1}>
        Each holder's history
      </h2>
      <p className="card__intro">From the record: every event that moved them, their grants, and their SAFEs and notes and what became of each.</p>
      {problem && <ProblemFirst problem={problem} before={list != null} />}
      {"message" in histories && <p className="notice notice--problem">{histories.message}</p>}
      {list && list.length === 0 && <p>The record names no holders yet.</p>}
      {list && h && (
        <>
          <div className="event-form">
            <SelectField id="holder-pick" label="Holder" value={h.holder} options={list.map((x) => ({ value: x.holder, label: x.name }))} onChange={onChoose} error={null} />
          </div>
          <div className="holders__payout">{payout(h.holder)}</div>
          <History h={h} />
          {h.grants.length > 0 && <Grants grants={h.grants} />}
          {h.convertibles.length > 0 && <Convertibles convertibles={h.convertibles} />}
          <div className="as-of__actions">
            <button type="button" className="file-button" onClick={() => onCsv(h)} disabled={h.events.length === 0}>
              Download {possessive(h.name)} history as CSV
            </button>
          </div>
        </>
      )}
    </section>
  );
}

/** Every event that moved them, in date order, class by class. */
function History({ h }: { h: HolderHistory }) {
  if (h.events.length === 0) {
    return (
      <section className="holders__history" aria-label="Every event that moved them">
        <h3>Every event that moved them</h3>
        <p>Nothing in the record has moved {possessive(h.name)} holdings yet.</p>
      </section>
    );
  }
  return (
    <section className="holders__history" aria-label="Every event that moved them">
      <h3>Every event that moved them</h3>
      <div className="table-scroll">
        <table className="payouts holders__events">
          <thead>
            <tr>
              <th scope="col">Event</th>
              <th scope="col">Date</th>
              <th scope="col">Class</th>
              <th scope="col" className="num">
                Change
              </th>
              <th scope="col" className="num">
                After
              </th>
            </tr>
          </thead>
          <tbody>
            {h.events.flatMap((e) =>
              e.lines.map((l, k) => (
                <tr key={`${e.event.id}:${l.of}`} className={k === 0 ? "holders__first" : undefined}>
                  {k === 0 && (
                    <>
                      <th scope="row" rowSpan={e.lines.length}>
                        {e.event.number}. {e.event.title}
                      </th>
                      <td rowSpan={e.lines.length}>{on(e.event)}</td>
                    </>
                  )}
                  <td>{l.name}</td>
                  <td className="num">{change(l)}</td>
                  <td className="num">{after(l)}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
      <p className="footnote">The change in each class, and what they hold in it after the event, every lot of theirs together. A SAFE or note is its amount outstanding.</p>
    </section>
  );
}

/** Their grants and warrants, lot by lot. */
function Grants({ grants }: { grants: GrantHistory[] }) {
  const warrants = grants.some((g) => g.kind === "warrant");
  const heading = warrants ? (grants.every((g) => g.kind === "warrant") ? "Warrants" : "Grants and warrants") : "Grants";
  return (
    <section className="holders__grants" aria-label={heading}>
      <h3>{heading}</h3>
      <div className="table-scroll">
        <table className="payouts">
          <thead>
            <tr>
              <th scope="col">{warrants ? "Grant or warrant" : "Grant"}</th>
              <th scope="col">Granted</th>
              <th scope="col">Strike</th>
              <th scope="col" className="num">
                Granted
              </th>
              <th scope="col" className="num">
                Exercised
              </th>
              <th scope="col" className="num">
                Cancelled
              </th>
              <th scope="col" className="num">
                Outstanding
              </th>
              <th scope="col">Expires</th>
            </tr>
          </thead>
          <tbody>
            {grants.map((g) => (
              <tr key={g.lot}>
                <th scope="row">
                  {g.numbered ? g.lot : "No number given"}
                  {g.kind === "warrant" ? `, warrants for ${g.of}` : ""}
                </th>
                <td>
                  {on(g.grantedIn)}, event {g.grantedIn.number}
                </td>
                <td>
                  {g.strike ? strikeText(g.strike) : ""}
                  {g.repricings.map((r) => (
                    <span key={r.in.id} className="field__hint holders__repriced">
                      Repriced from {strikeText(r.from)}, {on(r.in)}, event {r.in.number}
                    </span>
                  ))}
                </td>
                <td className="num">{grouped(g.granted)}</td>
                <td className="num">{grouped(g.exercised)}</td>
                <td className="num">{grouped(g.cancelled)}</td>
                <td className="num">{grouped(g.outstanding)}</td>
                <td>
                  {/* L18: once today is past its expiry, what was outstanding has expired (Jordan's answer 2 to 11l2). */}
                  {g.expired.gt(0) ? (
                    <>
                      Expired {dateText(g.expires!)}
                      <span className="field__hint holders__expired">{grouped(g.expired)} unexercised</span>
                    </>
                  ) : g.expires ? (
                    dateText(g.expires)
                  ) : (
                    ""
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Their SAFEs and notes, and what became of each. */
function Convertibles({ convertibles }: { convertibles: ConvertibleHistory[] }) {
  const alike = (c: ConvertibleHistory) => convertibles.filter((x) => x.kind === c.kind).length > 1;
  return (
    <section className="holders__convertibles" aria-label="SAFEs and notes">
      <h3>SAFEs and notes</h3>
      <ul>
        {convertibles.map((c) => (
          <li key={`${c.kind}:${c.id}`}>
            <strong>
              {c.kind === "safe" ? "SAFE" : "Note"}
              {alike(c) ? ` ${c.id}` : ""}, {dollars(c.amount)}
              {c.kind === "note" ? " of principal" : ""}
            </strong>
            , issued {on(c.issuedIn)} in {eventWords(c.issuedIn)}. {c.terms}.
            {c.amendments.map((a) => (
              <span key={a.in.id}>
                {" "}
                Amended {on(a.in)} in {eventWords(a.in)}: {a.terms.charAt(0).toLowerCase() + a.terms.slice(1)}.
              </span>
            ))}{" "}
            {outcomeWords(c)}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What became of a SAFE or note, in a sentence. */
export function outcomeWords(c: ConvertibleHistory): string {
  const o = c.outcome;
  if (o.kind === "outstanding") return "Outstanding: no round has converted it yet.";
  if (o.kind !== "converted") return `${o.kind === "repaid" ? "Repaid" : "Cancelled"} ${on(o.in)} in ${eventWords(o.in)}.`;
  const into = `Converted ${on(o.in)} in ${eventWords(o.in)}, into ${grouped(o.shares)} shares of ${o.series}`;
  if ("why" in o.price) return `${into}. spillpoint can't work out its price: ${o.price.why}.`;
  const price = `${into} at ${sharePrice(o.price.price)} a share, set by ${setBy(o.price).charAt(0).toLowerCase() + setBy(o.price).slice(1)}.`;
  return o.recorded ? `${price} The shares are as the round's papers record them; the price is spillpoint's working at the round's price.` : price;
}
