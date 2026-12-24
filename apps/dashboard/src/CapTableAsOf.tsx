// The Table (11l1; notes/plan-2.0.md, section 3, "The cap table as of any date"; ASSUMPTIONS P15), on the Cap table
// part beside the Ledger: the record as of a date, today's until another is chosen, from the engine's `ledgerAsOf`
// (L2), as asOfTable.ts lays it out. Events after the date are greyed on the Ledger. "Model from this date" sets
// Modeling's date to it (Jordan's answer 2 to 11j0); moving this date alone doesn't move Modeling's. "Download as
// CSV" saves it as a local file, made on this computer.
//
// Step 8 of the guided setup shows the same table, `AsOfTables`, from the same `ledgerAsOf` (11k2). A record with a
// problem says so first, in its event card's words, with a link to the event (from the 11k2 review, item 5).

import { D } from "spillpoint";
import type React from "react";

import { Field } from "./fields.tsx";
import { dateText, dollars, halfUp, percent, possessive, withoutCodes } from "./format.ts";
import { hasAnything } from "./asOfTable.ts";
import type { AsOfView, ReservedForCommon } from "./asOfTable.ts";

type Decimal = D;

/** Today, YYYY-MM-DD, where the founder is: the Table's date, and step 8's, until another is chosen. */
export function today(): string {
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** A date as the date field gives one, whole. */
export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/** The record's problem, as its event's card says it, and the way to it (11k2 review, item 5). */
export interface AsOfProblem {
  message: string;
  /** 11l3, item 2: blanks still to fill in, every one named ("A, B and C"): what's left to finish, not a mistake. */
  finish?: string | null;
  /** The event it's on, by its number and title as the Ledger names it; null when it names none. */
  event: { number: number; title: string } | null;
  onFix: () => void;
}

/**
 * "The record has a problem to fix first, on event 5, Options granted: Employee D's option strike price can't be
 * blank.", the event a link to it, as Payouts' "Fix it" is. `before` says the table shown is from before it.
 */
export function ProblemFirst({ problem, before }: { problem: AsOfProblem; before: boolean }) {
  if (problem.finish) {
    // 11l3, item 2: blanks still to fill in, said as what's left to finish.
    return (
      <p className="notice notice--problem notice--finish as-of__problem" role="status">
        <strong>The record isn't finished</strong>
        {problem.event && (
          <>
            , on{" "}
            <button type="button" className="link-button" onClick={problem.onFix}>
              event {problem.event.number}, {problem.event.title}
            </button>
          </>
        )}
        . Left to fill in: {problem.finish}.
        {!problem.event && (
          <>
            {" "}
            <button type="button" className="link-button" onClick={problem.onFix}>
              Finish it
            </button>
          </>
        )}
        {before && " This table is the record's from before your last change."}
      </p>
    );
  }
  const words = /[.!?]$/.test(problem.message) ? problem.message : `${problem.message}.`;
  return (
    <p className="notice notice--problem as-of__problem" role="status">
      <strong>The record has a problem to fix first</strong>
      {problem.event ? (
        <>
          , on{" "}
          <button type="button" className="link-button" onClick={problem.onFix}>
            event {problem.event.number}, {problem.event.title}
          </button>
          : {words}
        </>
      ) : (
        <>
          : {words}{" "}
          <button type="button" className="link-button" onClick={problem.onFix}>
            Fix it
          </button>
        </>
      )}
      {before && " This table is the record's from before your last change."}
    </p>
  );
}

const grouped = (n: Decimal, places = 0) => {
  const [whole, frac] = halfUp(n, places).toFixed().split(".");
  return `${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${frac ? `.${frac}` : ""}`;
};
/** Shares as a founder reads them; a count as converted can have a fraction, shown to two places. */
const shares = (n: Decimal) => grouped(n, 2);
const blankIfZero = (n: Decimal) => (n.isZero() ? "" : shares(n));

/**
 * What common's Reserved is made of (12f), closed until opened, on a line of its own under the table so the table never
 * moves. The total is the table's own. Each part is rounded up to a whole share, as the total is once, so where fractions
 * make the parts come to more, it says so and changes neither.
 */
function ReservedList({ reserved }: { reserved: ReservedForCommon }) {
  return (
    <details className="worth-checking__fold as-of__reserved">
      <summary>
        What's reserved for common: {shares(reserved.total)} {reserved.total.eq(1) ? "share" : "shares"}
      </summary>
      <ul>
        {reserved.parts.map((p, i) => (
          <li key={i}>
            {p.label}: {shares(p.shares)}
            {p.rate && `. ${p.rate}`}
          </li>
        ))}
      </ul>
      {!reserved.sum.eq(reserved.total) && (
        <p className="field__hint">
          Each line is rounded up to a whole share, so together they come to {shares(reserved.sum)}. The total is rounded up once, so it's {shares(reserved.total)}.
        </p>
      )}
    </details>
  );
}

/**
 * The cap table as of a date: holders by class, options, warrants and the pool, with each one's share of the
 * shares outstanding and of the fully diluted shares; the SAFEs and notes outstanding; and each class of stock by
 * what its charter authorizes. `level` is its sub-headings' level, under whatever heading it sits.
 */
export function AsOfTables({ view, level }: { view: AsOfView; level: 3 | 5 }) {
  const H = `h${level}` as "h3" | "h5";
  if (!hasAnything(view)) return <p>Nothing is issued or reserved yet.</p>;
  const columns = view.stock.length + (view.options ? 1 : 0) + (view.warrants ? 1 : 0);
  return (
    <>
      {(view.rows.length > 0 || view.pool.shares.gt(0)) && (
        <>
          <div className="table-scroll">
            <table className="payouts as-of__holders">
              <thead>
                <tr>
                  <th scope="col">Holder</th>
                  {view.stock.map((s) => (
                    <th key={s.id} scope="col" className="num">
                      {s.name}
                    </th>
                  ))}
                  {view.options && (
                    <th scope="col" className="num">
                      Options
                    </th>
                  )}
                  {view.warrants && (
                    <th scope="col" className="num">
                      Warrants
                    </th>
                  )}
                  <th scope="col" className="num">
                    Outstanding
                  </th>
                  <th scope="col" className="num">
                    Fully diluted
                  </th>
                </tr>
              </thead>
              <tbody>
                {view.rows.map((r) => (
                  <tr key={r.holder}>
                    <th scope="row">{r.name}</th>
                    {r.stock.map((n, i) => (
                      <td key={i} className="num">
                        {blankIfZero(n)}
                      </td>
                    ))}
                    {view.options && <td className="num">{blankIfZero(r.options)}</td>}
                    {view.warrants && <td className="num">{blankIfZero(r.warrants)}</td>}
                    <td className="num">{percent(r.outstanding)}</td>
                    <td className="num">{percent(r.fullyDiluted)}</td>
                  </tr>
                ))}
                {view.pool.shares.gt(0) && (
                  <tr>
                    <th scope="row">Unissued option pool</th>
                    {view.stock.map((s) => (
                      <td key={s.id} />
                    ))}
                    {view.options && <td className="num">{shares(view.pool.shares)}</td>}
                    {view.warrants && <td />}
                    <td />
                    <td className="num">{percent(view.pool.fullyDiluted)}</td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Total</th>
                  {view.total.stock.map((n, i) => (
                    <td key={i} className="num">
                      {shares(n)}
                    </td>
                  ))}
                  {view.options && <td className="num">{shares(view.total.options)}</td>}
                  {view.warrants && <td className="num">{shares(view.total.warrants)}</td>}
                  <td className="num">{view.rows.length > 0 ? percent(new D(1)) : ""}</td>
                  <td className="num">{percent(new D(1))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="footnote">
            {columns > 1 ? "Shares in each class, as issued. " : ""}Outstanding: the stock issued, preferred as converted. Fully diluted: that, with every
            option and warrant and the unissued option pool.{" "}
            {view.convertibles.length > 0 ? "SAFEs and notes aren't shares yet, so they're in neither: they're listed below." : "SAFEs and notes, once there are any, aren't shares yet, so they're in neither."}
          </p>
        </>
      )}
      {view.convertibles.length > 0 && (
        <section className="as-of__convertibles" aria-label="SAFEs and notes outstanding">
          <H>SAFEs and notes outstanding</H>
          <ul>
            {view.convertibles.map((c) => (
              <li key={c.id}>
                {possessive(c.name)} {c.kind === "safe" ? "SAFE" : "note"}, {dollars(c.amount)}
                {c.kind === "note" ? " of principal" : ""}: {c.terms.charAt(0).toLowerCase() + c.terms.slice(1)}.
              </li>
            ))}
          </ul>
        </section>
      )}
      {view.classes.length > 0 && (
        <section className="as-of__classes" aria-label="By class">
          <H>By class</H>
          <div className="table-scroll">
            <table className="payouts">
              <thead>
                <tr>
                  <th scope="col">Class</th>
                  <th scope="col" className="num">
                    Authorized
                  </th>
                  <th scope="col" className="num">
                    Outstanding
                  </th>
                  <th scope="col" className="num">
                    Reserved
                  </th>
                  <th scope="col" className="num">
                    Available
                  </th>
                </tr>
              </thead>
              <tbody>
                {view.classes.map((c) => (
                  <tr key={c.id}>
                    <th scope="row">{c.name}</th>
                    <td className="num">{c.authorized ? shares(c.authorized) : "Not recorded"}</td>
                    <td className="num">{shares(c.outstanding)}</td>
                    <td className="num">{shares(c.reserved)}</td>
                    <td className="num">{c.available ? shares(c.available) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {view.reserved && <ReservedList reserved={view.reserved} />}
          <p className="footnote">
            Authorized: what the certificate of incorporation authorizes, as recorded. Reserved, for common: what could become common, rounded up to a
            whole share. For a series: the warrants for it. Available: what's left{view.classes.some((c) => c.available?.isNegative()) ? ", below zero where more is counted against a class than its charter authorizes" : ""}.
            {view.classes.some((c) => !c.authorized) &&
              " Where no authorized shares are recorded there's nothing to count against: common's go on the Ledger's Company card, a series' with its round."}
          </p>
        </section>
      )}
      {view.warnings.length > 0 && (
        <ul className="as-of__warnings">
          {view.warnings.map((w, i) => (
            <li key={i}>
              <span className="tag">Worth checking</span> {withoutCodes(w.text)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

interface TableProps {
  /**
   * The table, or why there isn't one; null while the date isn't a whole date yet. `line` says what it runs to: "As of
   * Mar 1, 2024, after event 14, Exercised." and how many events after it are greyed on the Ledger. `canModel`: an
   * event is dated on or before the date, so Modeling can start there.
   */
  table: { view: AsOfView; line: string; canModel: boolean } | { message: string } | null;
  asOf: string;
  onAsOf: (date: string) => void;
  /** The record's problem, if it has one: the table is from before it. */
  problem: AsOfProblem | null;
  /**
   * "Model from this date": sets Modeling's date to it (answer 2 to 11j0). Null on a cap table entered directly or
   * imported, where Modeling starts from the table whatever the date (P15).
   */
  onModelFrom: (() => void) | null;
  /** Modeling's own date, when it starts as of one. */
  modelingAsOf: string | null;
  onCsv: () => void;
  /** "Export to OCF" (11n): opens the export below the actions, or says why it waits, as Save does. */
  onExport: () => void;
  exporting: boolean;
  /** Why the last "Export to OCF" waited, in Save's words. */
  exportStatus: string | null;
  /** The export, while it's open. */
  children?: React.ReactNode;
}

/** The Table tab: the date, where the table runs to, "Model from this date", the CSV, and the table. */
export function CapTableAsOf({ table, asOf, onAsOf, problem, onModelFrom, modelingAsOf, onCsv, onExport, exporting, exportStatus, children }: TableProps) {
  const ok = table && "view" in table ? table : null;
  return (
    <section className="card as-of" aria-labelledby="as-of-heading">
      <h2 id="as-of-heading" tabIndex={-1}>
        The cap table as of a date
      </h2>
      <div className="event-form">
        <Field
          id="table-as-of"
          type="date"
          label="As of"
          value={asOf}
          onChange={onAsOf}
          error={isDate(asOf) ? null : "Choose a whole date."}
          hint="Every event dated on or before it, and those with no date among them; grants past their expiry are out."
        />
      </div>
      {problem && <ProblemFirst problem={problem} before={ok != null} />}
      {table && "message" in table && <p className="notice notice--problem">{table.message}</p>}
      {ok && (
        <>
          <p className="as-of__where" id="as-of-where">
            {ok.line}
          </p>
          <div className="as-of__actions">
            {onModelFrom &&
              (modelingAsOf === asOf ? (
                <p className="as-of__modeling" role="status">
                  Modeling starts as of this date.
                </p>
              ) : (
                <button type="button" className="add" id="as-of-model" onClick={onModelFrom} disabled={!ok.canModel} aria-describedby="as-of-where">
                  Model from this date
                </button>
              ))}
            <button type="button" className="file-button" onClick={onCsv} disabled={!hasAnything(ok.view)}>
              Download as CSV
            </button>
            <button type="button" className="file-button" id="as-of-export" onClick={onExport} disabled={!hasAnything(ok.view)} aria-expanded={exporting} aria-controls="ocf-export">
              Export to OCF
            </button>
          </div>
          {exportStatus && (
            <p className="file-status file-status--problem" role="status">
              {exportStatus}
            </p>
          )}
          {exporting && <div id="ocf-export">{children}</div>}
          {!onModelFrom && <p className="field__hint">Modeling starts from this cap table whatever the date, so there's no date to model from here.</p>}
          <AsOfTables view={ok.view} level={3} />
        </>
      )}
    </section>
  );
}
