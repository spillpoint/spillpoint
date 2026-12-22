// A round as recorded, and a later closing, entered on the Ledger (11j2c1; notes/plan-2.0.md, sections 1 and 2; L12,
// L13, L14). A round that has closed is recorded from its closing papers: the price the stock purchase agreement
// states, and the shares each investor, SAFE and note got. Beside each count it asks for, the page shows what spillpoint
// works out at that price, the round's check's own working (`workOutRecordedRound`), and never fills it in: the count
// comes from the founder's papers, and the check compares the two. A count kept by mistake from the working would make
// a wrong record check out clean.
//
// Every number is kept as typed (roundsDraft.ts's asTypedAll): a price's places are what the check reads (L14).

import { InputError, LedgerRefusal, workOutRecordedRound } from "spillpoint";
import type { D, WorkedOutRound } from "spillpoint";

import { convertibleChoices } from "./LedgerForms.tsx";
import type { OpenBefore } from "./LedgerForms.tsx";
import { ANTI_DILUTION, PARTICIPATION, RoundDividend, seniorityChoice, seniorityFor } from "./RoundsEditor.tsx";
import type { Fields } from "./RoundsEditor.tsx";
import { dollars, dollarsAndCents, halfUp, parseDollars, possessive, sharePrice, withoutCodes } from "./format.ts";
import { buildRounds, eventTitle, holderNamer, setIn } from "./roundsDraft.ts";
import type { EventDraft, RoundsDraft } from "./roundsDraft.ts";
import { IN_THE_PAPERS, WORKED_OUT_AMOUNT } from "./workedOutAmounts.ts";

type Json = Record<string, unknown>;

/** What spillpoint works out for a recorded round, as last worked out; or why it can't yet; null for no form open. */
export type Worked = { ok: true; worked: WorkedOutRound } | { ok: false; why: string } | null;

/**
 * A recorded round's or later closing's working at its stated price, from the record as typed (11j2c1, L25): what its
 * form shows beside each count, on the Ledger and in the setup's step 6 (11k2). Null for any other event.
 */
export function workedFor(rounds: RoundsDraft, event: EventDraft, i: number): Worked {
  const type = String(event.json.type);
  if (type !== "recorded_round" && type !== "later_closing") return null;
  const { company, holders, plan, events } = buildRounds(rounds);
  const id = String(event.json.id);
  const round = type === "later_closing" ? String(event.json.round ?? "") : id;
  const at = rounds.events.findIndex((e) => String(e.json.id) === round && e.json.type === "recorded_round");
  if (at < 0 || at > i) return { ok: false, why: "spillpoint works each count out once the closing names a round recorded before it." };
  try {
    return { ok: true, worked: workOutRecordedRound({ ...(company ? { company } : {}), holders, ...(plan ? { plan } : {}), events }, id, "inputs") };
  } catch (e) {
    if (!(e instanceof InputError || e instanceof LedgerRefusal)) throw e;
    if (e instanceof InputError && /\.price_per_share$/.test(e.path)) return { ok: false, why: "spillpoint works each count out once the round has its price." };
    const k = /^inputs\.events\[(\d+)\]/.exec(e.path)?.[1];
    if (e instanceof LedgerRefusal || (k != null && Number(k) < at)) return { ok: false, why: "spillpoint works each count out once the events before the round build." };
    return { ok: false, why: `spillpoint can't work the round out yet: ${withoutCodes(e.message.replace(/^[^:]*: /, ""))}.` };
  }
}

const count = (n: D) => halfUp(n, 0).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
/** "spillpoint works out 2,500,000": beside a count, never in it. */
const worksOut = (n: D | null | undefined) => (n ? `spillpoint works out ${count(n)}` : undefined);

const RULES: Record<string, string> = {
  broad_based: "broad-based weighted average",
  narrow_based: "narrow-based weighted average",
  full_ratchet: "full ratchet",
};

/**
 * A purchase's amount. Until it's retyped, one an import worked out from its shares and price says so (12d1, P20), with a
 * button for when the papers give that very amount (12d2): $3,000,000 worked out where $3,000,000 was wired has nothing
 * to retype.
 */
function purchaseAmount(f: Fields, i: number) {
  const path = `purchases[${i}].amount`;
  const marked = f.amountsWorkedOut.includes(i);
  const paid = marked ? parseDollars(f.value(path)) : null;
  const whose = f.holderName(f.value(`purchases[${i}].holder`));
  return (
    <div className="purchase-amount">
      {f.text(path, "Amount ($)", marked ? { numeric: true, hint: `${paid ? `${dollarsAndCents(paid)}. ` : ""}${WORKED_OUT_AMOUNT}` } : { numeric: true, money: true })}
      {marked && (
        <button
          type="button"
          className="file-button"
          aria-label={`${IN_THE_PAPERS}: purchase ${i + 1}${whose ? `, ${whose}` : ""}`}
          onClick={() => {
            f.confirmAmount(i);
            // The button goes with the mark, so the focus goes to the amount it was about.
            document.getElementById(f.id(path))?.focus();
          }}
        >
          {IN_THE_PAPERS}
        </button>
      )}
    </div>
  );
}

/** What a round can't show yet, said once at the top of its form. */
function WorkedNote({ worked }: { worked: Worked }) {
  const why = worked && !worked.ok ? worked.why : worked?.ok && worked.worked.notWorkedOut ? `spillpoint can't work the round out at its price: ${worked.worked.notWorkedOut}.` : null;
  return why ? <p className="field__hint recorded__note">{why}</p> : null;
}

/** L13: a round as its closing papers record it, with spillpoint's working beside each count. */
export function RecordedRoundFields(props: {
  f: Fields;
  draft: RoundsDraft;
  open: OpenBefore;
  /** The company's series before the round, in rank order, by id and name: what it ranks against. */
  before: { seniority: string[][]; names: Map<string, string>; preferred: { id: string; name: string; antiDilution: string }[] };
  worked: Worked;
}) {
  const { f, draft, open, before, worked } = props;
  const json = f.json;
  const series = (json.series as Json | undefined) ?? {};
  const seriesId = String(series.id);
  const w = worked?.ok ? worked.worked : null;
  const purchases = (json.purchases as Json[] | undefined) ?? [];
  const conversions = (json.conversions as Json[] | undefined) ?? [];
  // The series of its own a conversion goes into (R5's shape), given in full on one conversion and named by id on others.
  const own = conversions.flatMap((c) => (typeof c.series === "object" && c.series !== null ? [c.series as Json] : []));
  const ownIds = own.map((o) => String(o.id));
  const choice = seniorityChoice(json, seriesId, before.seniority, ownIds);
  const describe = (tiers: string[][]) => tiers.map((t) => t.map((id) => before.names.get(id) ?? (id === seriesId ? String(series.name) : id)).join(" and ")).join(", then ");
  const seniorityOptions = [
    { value: "alongside", label: `Alongside ${before.names.get(before.seniority[0]?.[0] ?? "") ?? "the earlier series"}${before.seniority[0] && before.seniority[0].length > 1 ? " and the rest of its tier" : ""} (pari passu)` },
    { value: "senior", label: "Senior to every earlier series" },
    ...(choice === "written" ? [{ value: "written", label: `As written: ${describe((json.seniority as string[][] | undefined) ?? [])}` }] : []),
  ];
  const target = json.pool_target_unissued_percent_post;
  const noTarget = target == null || String(target).trim() === "";
  // The worked-out terms' pre-money and pool target, beside the blank ones, when it was recorded from its papers (11k1b).
  const termsGive = f.trial != null && (f.trial.pre_money != null || f.trial.pool_target_unissued_percent_post != null);
  // The record's option pool still worked out from a percentage, if it has one (R2): it, not the plan, sets the pool.
  const at = draft.events.findIndex((e) => e.json.type === "create_pool");
  const pool = at < 0 ? null : { key: draft.events[at]!.key, n: at + 1, json: draft.events[at]!.json };
  const toCard = (key: string) => {
    const el = document.getElementById(`round-${key}`);
    el?.scrollIntoView?.({ block: "center" });
    el?.focus();
  };
  return (
    <>
      <p className="field__hint recorded__intro">
        From the closing papers: the price the stock purchase agreement states, and the shares each investor, SAFE and note got. Beside each count is
        what spillpoint works out at that price, never filled in: the count comes from the papers, and the check compares the two.
      </p>
      <WorkedNote worked={worked} />

      <h4>The round, as its papers state it</h4>
      <div className="series__grid">
        {f.text("price_per_share", "Price per share ($)", { numeric: true, hint: "As the stock purchase agreement states it, every place it writes: the check reads them." })}
      </div>
      {f.rows("purchases", "Purchase", { holder: "", amount: "", shares: "" }, (i) => (
        <>
          {f.holder(`purchases[${i}].holder`, "Investor")}
          {purchaseAmount(f, i)}
          {f.text(`purchases[${i}].shares`, "Shares issued", { numeric: true, hint: worksOut(w?.purchases.find((p) => p.event === String(json.id) && p.index === i)?.shares) })}
          {f.text(`purchases[${i}].lot`, "Lot (certificate number)", { hint: "If the papers give none, leave it blank: spillpoint names it after this event and the investor." })}
        </>
      ))}

      {(conversions.length > 0 || open.safes.length > 0 || open.notes.length > 0) && (
        <>
          <h4>SAFEs and notes it converted</h4>
          <p className="field__hint recorded__intro">
            Those outstanding before the round are listed. Take out any it didn't convert: one left out stays outstanding, and is worth checking.
          </p>
          {f.rows("conversions", "Conversion", { safe: "", shares: "", series: seriesId }, (i) => (
            <ConversionFields f={f} i={i} row={conversions[i]!} open={open} draft={draft} seriesId={seriesId} seriesName={String(series.name ?? "")} own={own} worked={w} />
          ))}
        </>
      )}

      <h4>The new series, from the restated charter</h4>
      <div className="series__grid">
        {f.text("series.name", "Name")}
        {f.text("series.preference_multiple", "Preference (× the issue price)", { numeric: true })}
        {f.select("series.participation", "Participation", PARTICIPATION, {
          onChange: (v) => {
            const next = setIn(json, "series.participation", v);
            f.update(setIn(next, "series.cap_multiple", v === "participating_capped" ? (series.cap_multiple ?? "") : null));
          },
        })}
        {series.participation === "participating_capped" && f.text("series.cap_multiple", "Cap (× the issue price, preference included)", { numeric: true })}
        {f.select("series.anti_dilution", "Anti-dilution", ANTI_DILUTION, {
          fallback: "none",
          onChange: (v) => f.update(setIn(setIn(json, "series.anti_dilution", v), "series.anti_dilution_a", null)),
        })}
        {f.text("series.authorized_shares", "Shares authorized", { numeric: true, hint: "As the restated charter gives them. Blank if it doesn't say." })}
      </div>
      <RoundDividend f={f} series={series} />
      {before.seniority.length > 0 &&
        f.select("seniority", "How it ranks against the earlier series", seniorityOptions, {
          value: choice,
          hint: "As the restated charter ranks it. Its series of its own from SAFEs and notes rank with it.",
          onChange: (v) => v !== "written" && f.set("seniority", seniorityFor(v as "alongside" | "senior", seriesId, before.seniority)),
        })}

      {/* 11k1c (P13): an option pool still worked out from a percentage sets the pool, so a plan's new total waits for it. */}
      {pool ? (
        <>
          <h4>The equity plan</h4>
          <p className="field__hint recorded__intro">
            Its pool's top-up can be recorded once the option pool,{" "}
            <button type="button" className="link-button" onClick={() => toCard(pool.key)}>
              event {pool.n}, {eventTitle(draft, pool.json)}
            </button>
            , is recorded from its papers as the plan's adoption: the plan's new total then goes here.
          </p>
          {json.plan_shares_reserved != null && f.text("plan_shares_reserved", "The plan's new total, if the round changes it", { numeric: true })}
        </>
      ) : (
        (draft.plan != null || json.plan_shares_reserved != null) && (
          <>
            <h4>The equity plan</h4>
            {f.text("plan_shares_reserved", "The plan's new total, if the round changes it", {
              numeric: true,
              hint:
                w?.pool?.sharesReserved != null
                  ? `With its ${String(target)}% pool target, spillpoint works out ${count(w.pool.sharesReserved)} in all, an unissued pool of ${count(w.pool.unissued)}`
                  : "As the board and stockholder consents give it, in all. Blank if it doesn't change.",
            })}
          </>
        )
      )}

      {before.preferred.length > 0 && (
        <>
          <h4>The earlier series' conversion prices</h4>
          <p className="field__hint recorded__intro">After the round, as its papers record them. Blank for one that didn't change.</p>
          <div className="series__grid">
            {before.preferred.map((s) => {
              const price = w?.conversionPrices.find((c) => c.series === s.id)?.price;
              const how = s.antiDilution === "none" ? ", as before: it has no anti-dilution" : `, under its ${RULES[s.antiDilution] ?? s.antiDilution} anti-dilution`;
              return (
                <div key={s.id}>
                  {f.text(`conversion_prices.${s.id}`, `${possessive(s.name)} conversion price ($)`, { numeric: true, hint: price ? `spillpoint works out ${sharePrice(price)}${how}` : undefined })}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* 11n2, item 2: open by itself on a round recorded from its papers whose worked-out terms give a pre-money or a pool target. */}
      <details className="event-form__more" open={termsGive || undefined}>
        <summary>From the term sheet, for the check</summary>
        <p className="field__hint recorded__intro">Optional. Given, the check compares the round with them.</p>
        <div className="series__grid">
          {f.text("pre_money", "Pre-money valuation ($)", {
            numeric: true,
            hint: w?.preMoney
              ? noTarget
                ? `Its price implies ${dollars(w.preMoney)}, leaving out the pool's top-up while the option pool after the round is blank`
                : `Its price implies ${dollars(w.preMoney)}`
              : undefined,
          })}
          {f.text("pool_target_unissued_percent_post", "Option pool after the round (% of the company)", { numeric: true })}
        </div>
        {f.check("anti_dilution_include_unissued_pool_in_a", "Anti-dilution base includes the unused option pool", false)}
        {f.check("anti_dilution_exempts_conversions", "SAFE and note conversions in this round don't count toward anti-dilution", false)}
        {/* The check works the round out as a priced round, whose default this is (R25): on (from 11j2c2). */}
        {f.check("anti_dilution_shares_in_post", "The round's price counts the anti-dilution adjustment shares", true)}
        {f.select(
          "anti_dilution_cp2_rounding",
          "An adjusted conversion price is rounded",
          [
            { value: "exact", label: "Not at all: exact" },
            { value: "0.0001", label: "To the nearest $0.0001" },
            { value: "0.01", label: "To the nearest cent" },
          ],
          { fallback: "exact" },
        )}
      </details>
    </>
  );
}

/** One SAFE's or note's conversion (L13): which, its shares, its lot, and the series it goes into. */
function ConversionFields(props: {
  f: Fields;
  i: number;
  row: Json;
  open: OpenBefore;
  draft: RoundsDraft;
  seriesId: string;
  seriesName: string;
  own: Json[];
  worked: WorkedOutRound | null;
}) {
  const { f, i, row, open, draft, seriesId, seriesName, own, worked } = props;
  const at = `conversions[${i}]`;
  const name = holderNamer(draft);
  // A SAFE or note by its own id, as `{safe}` or `{note}`: "Choose one" until one is (11j2b2).
  const named = (id: unknown) => id != null && String(id) !== "";
  const value = named(row.safe) ? `safe:${String(row.safe)}` : named(row.note) ? `note:${String(row.note)}` : "";
  const options = [{ value: "", label: "Choose one" }, ...convertibleChoices(open, name, false)];
  if (value && !options.some((o) => o.value === value)) options.push({ value, label: `${value.slice(5)} (not outstanding before this round)` });
  const conversions = (f.json.conversions as Json[]).map((c, k) => {
    if (k !== i) return c;
    const { safe: _s, note: _n, ...rest } = c;
    return rest;
  });
  const choose = (v: string) => {
    const [kind, id] = [v.slice(0, 4), v.slice(5)];
    const next = conversions.map((c, k) => (k === i ? (v ? { [kind]: id, ...c } : { safe: "", ...c }) : c));
    f.set("conversions", next);
  };
  // Into the round's series, a series of its own given on an earlier conversion, or a new one given here.
  const into = typeof row.series === "object" && row.series !== null ? "new" : row.series === seriesId ? "round" : `own:${String(row.series ?? "")}`;
  const earlierOwn = own.filter((o) => o !== row.series);
  const intoOptions = [
    { value: "round", label: seriesName || "This round's series" },
    ...earlierOwn.map((o) => ({ value: `own:${String(o.id)}`, label: `${String(o.name ?? o.id)}, a series of its own` })),
    { value: "new", label: "A new series of its own, at its own price" },
    ...(into.startsWith("own:") && !earlierOwn.some((o) => `own:${String(o.id)}` === into) ? [{ value: into, label: into.slice(4) }] : []),
  ];
  const which = String(row.safe ?? row.note ?? "");
  const setInto = (v: string) =>
    f.set(
      `${at}.series`,
      v === "round" ? seriesId : v === "new" ? { id: `${seriesId}_${which || i + 1}`, name: `${seriesName || "Its series"} (${name(holderOf(open, row) ?? "") || "converted"})`, original_issue_price: "" } : v.slice(4),
    );
  const done = worked?.conversions.find((c) => c.index === i);
  return (
    <>
      {f.select(`${at}.${named(row.note) ? "note" : "safe"}`, "SAFE or note", options, { value, onChange: choose })}
      {f.text(`${at}.shares`, "Shares issued", { numeric: true, hint: done ? `spillpoint works out ${count(done.shares)}, at ${sharePrice(done.price)} a share` : undefined })}
      {f.text(`${at}.lot`, "Lot (certificate number)", { hint: "If the papers give none, leave it blank: spillpoint names it after this event and the SAFE or note." })}
      {f.select(`${at}.series`, "Into", intoOptions, { value: into, onChange: setInto })}
      {into === "new" && (
        <>
          {f.text(`${at}.series.name`, "Its series' name")}
          {f.text(`${at}.series.original_issue_price`, "Its issue price ($ a share)", {
            numeric: true,
            hint: done ? `It converts at ${sharePrice(done.price)}: spillpoint works it out from its terms` : "As the restated charter gives it, usually the price it converts at.",
          })}
        </>
      )}
    </>
  );
}

/** A conversion's holder, by the record's id: whose SAFE or note it is. */
function holderOf(open: OpenBefore, row: Json): string | null {
  if (row.safe != null) return open.safes.find((s) => s.id === row.safe)?.holder ?? null;
  if (row.note != null) return open.notes.find((n) => n.id === row.note)?.holder ?? null;
  return null;
}

/** L12: a later closing, more of a recorded round's series at its price, from the joinder to the purchase agreement. */
export function LaterClosingFields(props: { f: Fields; draft: RoundsDraft; event: EventDraft; worked: Worked }) {
  const { f, draft, event, worked } = props;
  const json = f.json;
  const w = worked?.ok ? worked.worked : null;
  const at = draft.events.findIndex((e) => e.key === event.key);
  const rounds = draft.events.slice(0, Math.max(0, at)).flatMap((e, k) =>
    e.json.type === "recorded_round" ? [{ value: String(e.json.id), label: `${String((e.json.series as Json | undefined)?.name ?? e.json.id)}, event ${k + 1}` }] : [],
  );
  const options: { value: string; label: string }[] = [{ value: "", label: "Choose one" }, ...rounds];
  const round = String(json.round ?? "");
  if (round && !rounds.some((r) => r.value === round)) options.push({ value: round, label: `${round} (not a round recorded before this closing)` });
  return (
    <>
      <p className="field__hint recorded__intro">
        More of a recorded round's series, at its price, from the joinder to the purchase agreement. The round is checked on its whole size, every closing in
        it.
      </p>
      <WorkedNote worked={worked} />
      {f.select("round", "Of the round", options, { value: round })}
      {f.rows("purchases", "Purchase", { holder: "", amount: "", shares: "" }, (i) => (
        <>
          {f.holder(`purchases[${i}].holder`, "Investor")}
          {purchaseAmount(f, i)}
          {f.text(`purchases[${i}].shares`, "Shares issued", { numeric: true, hint: worksOut(w?.purchases.find((p) => p.event === String(json.id) && p.index === i)?.shares) })}
          {f.text(`purchases[${i}].lot`, "Lot (certificate number)", { hint: "If the papers give none, leave it blank: spillpoint names it after this event and the investor." })}
        </>
      ))}
    </>
  );
}
