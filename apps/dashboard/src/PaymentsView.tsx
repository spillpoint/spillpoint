// Paid over time (M5 plan, item 14): for each payment schedule in the Exit
// terms, each payment and each holder's take of it. The slider and the curves
// stay on the price in all. The waterfall runs on cumulative proceeds, so a
// payment goes where it would have gone had it all been paid at closing, and
// a holder's take is its payout after the payment less before it (X8). A
// payment that lowers a holder's running total says so plainly, on that
// payment, not just in the number (X8, Jordan, M3 planning).

import { D, NoAnswerError, paySchedule } from "spillpoint";
import type { PaymentSchedule, PaymentTake, PreparedCapTable } from "spillpoint";

import { outstandingNames } from "./capTable.ts";
import { dollars, dollarsAndCents, withoutCodes } from "./format.ts";
import { paid } from "./paid.ts";

type Decimal = D;

interface Props {
  pc: PreparedCapTable;
  schedules: readonly PaymentSchedule[];
  you: string;
  /** The exit value the rest of the page is on: a schedule's payments may add up to something else (X8, 11l3 item 13). */
  exitValue: Decimal;
}

/** A take to the cent, as it would be paid (P1), with a true minus sign where it's negative (X8). */
function take(amount: Decimal): string {
  const shown = dollarsAndCents(amount);
  return shown.startsWith("-") ? `−${shown.slice(1)}` : shown;
}

const list = (items: string[]) => (items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

export function PaymentsView({ pc, schedules, you, exitValue }: Props) {
  if (schedules.length === 0) return null;
  return (
    <section className="card" aria-labelledby="paid-over-time-heading">
      <h2 id="paid-over-time-heading">Paid over time</h2>
      <p className="card__intro">
        Each payment goes where it would have gone had it all been paid at closing: the payouts are worked out on the amount paid so far, and a
        holder's take of a payment is the difference it makes. The slider and the curves above are on the price in all.
      </p>
      {schedules.map((schedule) => (
        <Schedule key={schedule.id} pc={pc} schedule={schedule} you={you} exitValue={exitValue} />
      ))}
      <p className="footnote">Each take is rounded down to the cent, as payments usually are, so a row's takes add up to its total; the cents left over aren't paid to any holder.</p>
    </section>
  );
}

function Schedule({ pc, schedule, you, exitValue }: { pc: PreparedCapTable; schedule: PaymentSchedule; you: string; exitValue: Decimal }) {
  const name = schedule.description ?? schedule.id;
  let takes: PaymentTake[];
  try {
    takes = paySchedule(pc, schedule);
  } catch (e) {
    if (!(e instanceof NoAnswerError)) throw e;
    return (
      <div className="payments">
        <h3>{name}</h3>
        <p className="card card--quiet">These takes can't be worked out: {withoutCodes(e.message)}</p>
      </div>
    );
  }
  const holderName = (id: string) => pc.capTable.holders.find((h) => h.id === id)?.name ?? id;
  // Everyone with a take in some payment, in the cap table's order.
  const holders = pc.capTable.holders.filter((h) => takes.some((t) => !t.holderTotals.get(h.id)?.isZero() && t.holderTotals.has(h.id)));
  // Each take as it would be paid (P1): every holder's take for each class rounded down to the cent, a holder's the sum of those.
  const paidTakes = takes.map((t) => paid(t.lines));
  const total = (id: string) => paidTakes.reduce((sum, p) => sum.plus(p.holderTotals.get(id) ?? 0), new D(0));
  return (
    <div className="payments">
      <h3>{name}</h3>
      <TotalNote total={takes.at(-1)!.cumulative} exitValue={exitValue} />
      {takes.map((t, k) => (t.lowered.length > 0 ? <Lowered key={k} pc={pc} take={t} before={takes[k - 1] ?? null} holderName={holderName} /> : null))}
      <div className="table-scroll">
        <table className="payouts payments__table">
          <thead>
            <tr>
              <th scope="col">Holder</th>
              {takes.map((t, k) => (
                <th key={k} scope="col" className="num">
                  {t.label}
                  <span className="payments__amount">{dollars(t.amount)}</span>
                </th>
              ))}
              <th scope="col" className="num">
                In all
                <span className="payments__amount">{dollars(takes.at(-1)!.cumulative)}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {holders.map((h) => (
              <tr key={h.id} className={h.id === you ? "is-you" : undefined}>
                <th scope="row">
                  {h.name}
                  {h.id === you && <span className="you-tag"> (you)</span>}
                </th>
                {takes.map((t, k) => {
                  const v = paidTakes[k]!.holderTotals.get(h.id) ?? new D(0);
                  const lowered = t.lowered.includes(h.id);
                  return (
                    <td key={k} className={`num${lowered ? " payments__lowered" : ""}`}>
                      {take(v)}
                      {lowered && <span className="visually-hidden"> (lowers the running total)</span>}
                    </td>
                  );
                })}
                <td className="num">{take(total(h.id))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * 11l3, item 13: a schedule whose payments don't add up to the exit value. Not an error (X8: a payment can go unpaid, and
 * the earlier takes stand), but said where it's seen: the payments' total, the difference, and which amount each part of
 * the page is on.
 */
function TotalNote({ total, exitValue }: { total: Decimal; exitValue: Decimal }) {
  if (total.eq(exitValue)) return null;
  const gap = total.minus(exitValue).abs();
  return (
    <p className="notice payments__total">
      <strong>
        Its payments come to {dollars(total)}, {dollars(gap)} {total.lt(exitValue) ? "less" : "more"} than the {dollars(exitValue)} exit value.
      </strong>{" "}
      The takes below are on the payments, {dollars(total)} if every one is paid. The headline, the slider, the curves and who gets what above are on
      the {dollars(exitValue)} exit value.
    </p>
  );
}

/**
 * X8's warning: this payment lowers some holders' running totals. Says by how
 * much, and why: at the amount paid so far the decisions are made again, as
 * if it had all been paid at closing, and here some change.
 */
function Lowered({ pc, take: t, before, holderName }: { pc: PreparedCapTable; take: PaymentTake; before: PaymentTake | null; holderName: (id: string) => string }) {
  const outstanding = outstandingNames(pc);
  const className = (id: string) => pc.capTable.securities.find((s) => s.id === id)?.name ?? outstanding.get(id) ?? id;
  const was = before?.decisions.converted ?? new Set<string>();
  const now = t.decisions.converted;
  const converting = [...now].filter((id) => !was.has(id)).map(className);
  const reverting = [...was].filter((id) => !now.has(id)).map(className);
  const changed = [
    converting.length > 0 ? `${list(converting)} ${converting.length === 1 ? "converts" : "convert"}` : null,
    reverting.length > 0 ? `${list(reverting)} no longer ${reverting.length === 1 ? "converts" : "convert"}` : null,
  ].filter((x): x is string => x !== null);
  const paying = paid(t.lines);
  const giving = t.lowered.map((id) => `${holderName(id)} gives back ${dollarsAndCents(paying.holderTotals.get(id)!.neg())}`);
  const why = changed.length > 0 && before ? `At ${dollars(t.cumulative)} paid in all, ${list(changed)}, unlike at ${dollars(before.cumulative)}. ` : "";
  return (
    <div className="notice notice--problem payments__warning" role="note">
      <strong>
        The payment “{t.label}” lowers what {list(t.lowered.map(holderName))} {t.lowered.length === 1 ? "has" : "have"} been paid so far.
      </strong>{" "}
      {list(giving)}. {why}Each payment's takes are worked out on everything paid so far, as if it had all been paid at closing, so a later payment
      can take back part of an earlier one.
    </div>
  );
}
