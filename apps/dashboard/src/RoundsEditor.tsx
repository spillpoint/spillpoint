// Editing a company's rounds (M4j): the holders, and every field of every
// event, in place on the Rounds tab. Every change is built by the engine
// straight away; when it says no, its own message appears next to the field
// it names and at the top of the event, and the payouts stay on the last
// rounds it accepted. Adding, removing and reordering events comes in M4k.
// A round's SAFEs-and-notes section follows the events as typed (M5k), so it
// stays while an earlier event has a problem the engine can't build past.

import type React from "react";
import type { CapTableAfterEvent, Participation } from "spillpoint";

import { LedgerFields } from "./LedgerForms.tsx";
import { LaterClosingFields, RecordedRoundFields } from "./RecordedForms.tsx";
import type { Worked } from "./RecordedForms.tsx";
import { HolderKind } from "./RecordCards.tsx";
import type { OpenBefore } from "./LedgerForms.tsx";
import { CheckField, Field, SelectField } from "./fields.tsx";
import { amountHint, dateText, dollars, dollarsAndCents, parseDollars, sharePrice } from "./format.ts";
import { LEDGER_FORMS, addHolder, antiDilutionBefore, confirmAmount, eventFieldId, eventsNaming, getIn, holderFieldId, outstandingBefore, problemAt, setEvent, setIn } from "./roundsDraft.ts";
import type { EventDraft, RoundsDraft, RoundsProblem } from "./roundsDraft.ts";

type Json = Record<string, unknown>;
// ---------- holders ----------

/**
 * The holders the events can name. A starting table's are its own (R31): a cap table entered directly or imported names
 * them on the Ledger, and trial rounds on a record built from events have the record's, named there (11j1a).
 */
export function RoundsHolders(props: { draft: RoundsDraft; onDraft: (d: RoundsDraft) => void; problem: RoundsProblem | null; fromRecord?: boolean; kinds?: boolean }) {
  const { draft, onDraft, problem, fromRecord = false, kinds = false } = props;
  const rename = (key: string, name: string) => onDraft({ ...draft, holders: draft.holders.map((h) => (h.key === key ? { ...h, name } : h)) });
  return (
    <section className="card" aria-labelledby="rounds-holders-heading">
      <h2 id="rounds-holders-heading">Holders</h2>
      <p className="card__intro">
        Everyone the events can name. Add someone here before naming them in an event.
        {kinds && " Whether each is a person or an organization is optional: the export to OCF reads it."}
      </p>
      <ul className="edit-rows">
        {draft.holders.map((h) => {
          const named = eventsNaming(draft, h.key);
          const id = holderFieldId(h.key);
          // R31: the starting table's holders are its own, named and removed on the Ledger (the Cap table tab until 11j1b).
          if (h.fromStart) {
            return (
              <li key={h.key} className="edit-row">
                <span id={id} className="edit-row__name">
                  {h.name || "Unnamed holder"}
                </span>
                {kinds && <HolderKind draft={draft} onDraft={onDraft} holderKey={h.key} name={h.name} />}
                <span className="field__hint">
                  {fromRecord ? "In the record: rename or remove them there." : "In the cap table the company starts from: rename or remove them on the Ledger."}
                </span>
              </li>
            );
          }
          return (
            <li key={h.key} className="edit-row">
              <Field id={id} label="Holder name" hiddenLabel value={h.name} onChange={(v) => rename(h.key, v)} error={problemAt(problem, id)} />
              {kinds && <HolderKind draft={draft} onDraft={onDraft} holderKey={h.key} name={h.name} />}
              <button
                type="button"
                className="remove"
                disabled={named > 0}
                aria-label={`Remove ${h.name || "this holder"}`}
                aria-describedby={named > 0 ? `${id}-named` : undefined}
                onClick={() => onDraft({ ...draft, holders: draft.holders.filter((x) => x.key !== h.key) })}
              >
                Remove
              </button>
              {named > 0 && (
                <span id={`${id}-named`} className="field__hint">
                  Named in {named === 1 ? "an event" : `${named} events`}, so they can't be removed until they're taken out of {named === 1 ? "it" : "them"}.
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" className="add" onClick={() => onDraft(addHolder(draft))}>
        Add a holder
      </button>
    </section>
  );
}

// ---------- events ----------

export interface EventFormProps {
  event: EventDraft;
  draft: RoundsDraft;
  onDraft: (d: RoundsDraft) => void;
  problem: RoundsProblem | null;
  /** The company just before this event, as last built: the series a round can rank against or name for pay-to-play. */
  before: Pick<CapTableAfterEvent, "event" | "capTable"> | null;
  /** The series this event created from its SAFEs and notes, as last built (R28: they rank with its new series). */
  conversions: string[];
  /**
   * The record's event, on a ledger (11j2b1): what's open just before it, for the lots, SAFEs and notes a ledger event
   * names, and the ledger's fields on today's events (a lot's id, a grant's expiry, a SAFE's MFN). Absent for a
   * trial event, which is built as a round, and for an earlier file's rounds the ledger won't read.
   */
  ledger?: OpenBefore | null;
  /** A recorded round's or later closing's working at its stated price, beside each count it asks for (11j2c1). */
  worked?: Worked;
  /** The record's event, on the Ledger or in the setup, whether or not the ledger built it (11l3, item 8); else Modeling's. */
  record?: boolean;
}

/** One event's fields. */
export function EventForm(props: EventFormProps) {
  const { event, draft, onDraft, problem, ledger } = props;
  const json = event.json;
  const f = fieldsFor(event, draft, onDraft, problem);
  const type = String(json.type);
  // A ledger asks for every event's date, from its papers (L2; 11j2b1). The record's, on the Ledger, whether or not the
  // ledger has built it; a trial event's is Modeling's (11l3, item 8).
  const dateHint = (props.record ?? !!ledger)
    ? "From its papers. A ledger keeps its events in date order; one without a date is worth checking."
    : "Leave blank if it has none. A round that converts notes needs one, for their interest.";
  return (
    <div className="event-form">
      {f.text("date", "Date", { type: "date", hint: dateHint })}
      {type === "issue" && (
        <>
          {f.text("security.name", "Class")}
          {f.rows("issues", "Holder", { holder: "", shares: "" }, (i) => (
            <>
              {f.holder(`issues[${i}].holder`, "Holder")}
              {f.text(`issues[${i}].shares`, "Shares", { numeric: true })}
              {ledger && (
                <>
                  {f.text(`issues[${i}].lot`, "Lot (certificate number)", { hint: "If the papers give none, leave it blank: spillpoint names it after this event and the holder." })}
                  {f.check(`issues[${i}].under_plan`, "Delivered from the equity plan", false)}
                  {f.text(`issues[${i}].price_paid`, "Price paid ($ a share)", { numeric: true, hint: "For the record: it changes no payout." })}
                </>
              )}
            </>
          ))}
        </>
      )}
      {type === "issue_percent" && (
        <>
          {f.text("security.name", "Class")}
          {f.holder("holder", "Holder")}
          {f.text("percent", "Percent of the issued stock after the issue", { numeric: true })}
        </>
      )}
      {type === "create_pool" && f.text("percent", "Percent of the fully diluted shares after it", { numeric: true })}
      {type === "grant_options" &&
        f.rows("grants", "Grant", { holder: "", shares: "", strike: "" }, (i) => (
          <>
            {f.holder(`grants[${i}].holder`, "Holder")}
            {f.text(`grants[${i}].shares`, "Options", { numeric: true })}
            {f.text(`grants[${i}].strike`, "Strike ($ a share)", { numeric: true })}
            {ledger && (
              <>
                {f.text(`grants[${i}].lot`, "Lot (grant number)", { hint: "If the papers give none, leave it blank: spillpoint names it after this event and the holder." })}
                {f.text(`grants[${i}].expires`, "Expires", { type: "date" })}
                {f.select(`grants[${i}].kind`, "ISO or NSO", GRANT_KINDS, { narrow: true })}
              </>
            )}
          </>
        ))}
      {type === "issue_warrants" && <WarrantRows f={f} draft={draft} event={event} before={props.before} ledger={!!ledger} />}
      {type === "safes" && <SafeRows f={f} json={json} draft={draft} ledger={!!ledger} />}
      {type === "notes" && <NoteRows f={f} json={json} draft={draft} ledger={!!ledger} />}
      {type === "priced_round" && <RoundFields {...props} f={f} />}
      {ledger && LEDGER_FORMS.has(type) && <LedgerFields f={f} type={type} draft={draft} open={ledger} />}
      {/* L13, L12 (11j2c1): a round as recorded and a later closing, the working beside each count. */}
      {ledger && type === "recorded_round" && <RecordedRoundFields f={f} draft={draft} open={ledger} before={earlierSeries(props.before)} worked={props.worked ?? null} />}
      {ledger && type === "later_closing" && <LaterClosingFields f={f} draft={draft} event={event} worked={props.worked ?? null} />}
    </div>
  );
}

/** The series before a round, as last built: how they rank, their names, and each preferred series' anti-dilution (11j2c1). */
function earlierSeries(before: Pick<CapTableAfterEvent, "event" | "capTable"> | null | undefined) {
  const securities = before?.capTable.securities ?? [];
  return {
    seniority: before?.capTable.seniority ?? [],
    names: new Map(securities.map((s) => [s.id, s.name])),
    preferred: securities.flatMap((s) => (s.kind === "preferred" ? [{ id: s.id, name: s.name, antiDilution: s.antiDilution }] : [])),
  };
}

/** L18: a grant's kind, as information. Blank for not given. */
const GRANT_KINDS = [
  { value: "", label: "Not given" },
  { value: "iso", label: "ISO" },
  { value: "nso", label: "NSO" },
];

/** A unique id for a new SAFE or note, from its event's id. */
function newId(draft: RoundsDraft, base: string): string {
  const taken = new Set(draft.events.flatMap((e) => [...((e.json.safes as Json[] | undefined) ?? []), ...((e.json.notes as Json[] | undefined) ?? [])].map((x) => String(x.id))));
  let n = 1;
  while (taken.has(`${base}_${n}`)) n++;
  return `${base}_${n}`;
}

export type Fields = ReturnType<typeof fieldsFor>;

const MONEY = new Set(["amount", "purchase_amount", "post_money_cap", "pre_money_cap", "valuation_cap", "principal", "pre_money"]);
const PRICES = new Set(["price_per_share", "strike", "original_issue_price"]);
const PERCENTS = new Set(["discount", "interest_rate", "percent", "pool_target_unissued_percent_post"]);

/** A trial's number as the page writes it, beside the blank one (11j2c2): "$20,000,000", "$1.50", "20%", "Jun 30, 2026". */
export function trialText(path: string, v: unknown): string | null {
  if (v == null || v === "") return null;
  const key = path.replace(/^.*\./, "");
  const raw = String(v);
  if (key === "date" || key === "issue_date") return dateText(raw);
  const n = parseDollars(raw);
  if (n == null) return raw;
  if (MONEY.has(key)) return n.isInteger() ? dollars(n) : dollarsAndCents(n);
  if (PRICES.has(key)) return sharePrice(n);
  if (PERCENTS.has(key)) return `${raw.replace(/%$/, "")}%`;
  if (key === "shares" || key === "shares_reserved") return dollars(n).slice(1);
  if (key === "repayment_multiple") return `${raw}×`;
  return raw;
}

/** The field makers for one event: each reads and writes its value by path, and shows the engine's message when it names the field. */
function fieldsFor(event: EventDraft, draft: RoundsDraft, onDraft: (d: RoundsDraft) => void, problem: RoundsProblem | null) {
  const json = event.json;
  const update = (next: Json) => onDraft(setEvent(draft, event.key, next));
  const set = (path: string, value: unknown) => update(setIn(json, path, value));
  const id = (path: string) => eventFieldId(event.key, path);
  // The other fields the engine needs filled, all marked at once (M4 review's polish), each named (05e), wherever they
  // are (11l3, item 2): a blank's message shows by its field once it's been left.
  // Each field's id names its event, so another event's problem never lands here.
  const errorFor = (path: string) => problemAt(problem, id(path));
  const value = (path: string) => {
    const v = getIn(json, path);
    return v == null ? "" : String(v);
  };
  type SelectOptions = { hint?: React.ReactNode; fallback?: string; value?: string; onChange?: (v: string) => void; narrow?: boolean };
  const select = (path: string, label: string, options: { value: string; label: string }[], opts: SelectOptions = {}) => (
    <SelectField
      id={id(path)}
      label={label}
      value={opts.value ?? (value(path) || opts.fallback || "")}
      options={options}
      onChange={opts.onChange ?? ((v) => set(path, v))}
      error={errorFor(path)}
      hint={opts.hint}
      wide={!opts.narrow}
    />
  );
  return {
    json,
    /** The numbers a round worked out from its terms gave, beside the blank ones once it's recorded from its papers (11k1b). */
    trial: event.trial ?? null,
    /** The purchases, by place, whose amounts an import worked out, until each is retyped or confirmed (12d1, 12d2). */
    amountsWorkedOut: event.amountsWorkedOut ?? [],
    /** A worked-out amount is the papers' own: its mark goes, and the amount stays (12d2). */
    confirmAmount: (i: number) => onDraft(confirmAmount(draft, event.key, i)),
    holderName: (key: unknown) => draft.holders.find((h) => h.key === key)?.name || "",
    set,
    update,
    id,
    errorFor,
    value,
    text(path: string, label: string, opts: { numeric?: boolean; hint?: React.ReactNode; type?: "text" | "date"; money?: boolean } = {}) {
      const v = value(path);
      const hint = opts.hint ?? (opts.money ? amountHint(v) : undefined);
      // 11j2c2 (P10): recorded from a trial, the trial's number beside the blank one, never in it.
      const tried = event.trial ? trialText(path, getIn(event.trial, path)) : null;
      return (
        <Field
          id={id(path)}
          label={label}
          value={v}
          numeric={opts.numeric}
          type={opts.type}
          onChange={(t) => set(path, t)}
          error={errorFor(path)}
          hint={
            tried ? (
              <>
                {hint ? <>{hint}{typeof hint === "string" && /[.!?]$/.test(hint) ? " " : ". "}</> : null}
                {event.trialLabel ?? "In Modeling"}: {tried}
              </>
            ) : (
              hint
            )
          }
        />
      );
    },
    select,
    check(path: string, label: string, fallback: boolean, hint?: React.ReactNode) {
      const v = getIn(json, path);
      return <CheckField id={id(path)} label={label} checked={typeof v === "boolean" ? v : fallback} onChange={(c) => set(path, c)} error={errorFor(path)} hint={hint} />;
    },
    holder(path: string, label: string) {
      const options = draft.holders.map((h) => ({ value: h.key, label: h.name || "Unnamed holder" }));
      return select(path, label, options, { narrow: true });
    },
    /** A list of lines (investors, grants, SAFEs, notes), each in its own group, with Add and Remove. */
    rows(list: string, noun: string, fresh: Json, render: (i: number) => React.ReactNode) {
      const items = (json[list] as Json[] | undefined) ?? [];
      return (
        <div className="event-form__rows">
          {items.map((row, i) => {
            const who = draft.holders.find((h) => h.key === row.holder)?.name || "";
            const name = `${noun} ${i + 1}${who ? `: ${who}` : ""}`;
            return (
              <fieldset key={i} className="series" id={id(`${list}[${i}]`)} tabIndex={-1}>
                <legend>{name}</legend>
                <div className="series__grid">{render(i)}</div>
                <button type="button" className="remove" aria-label={`Remove ${name}`} onClick={() => set(list, items.filter((_, j) => j !== i))}>
                  Remove
                </button>
              </fieldset>
            );
          })}
          <button type="button" className="add" onClick={() => set(list, [...items, fresh])}>
            Add {/^[AEIOU]/.test(noun) ? "an" : "a"} {noun.toLowerCase()}
          </button>
        </div>
      );
    },
  };
}

/**
 * C15: each line is warrants for common or for a preferred series already
 * issued, by the events before it as typed, and as last built for the series
 * a round made from its SAFEs and notes.
 */
function WarrantRows(props: { f: Fields; draft: RoundsDraft; event: EventDraft; before: Pick<CapTableAfterEvent, "event" | "capTable"> | null; ledger: boolean }) {
  const { f, draft, event, before, ledger } = props;
  const at = draft.events.findIndex((e) => e.key === event.key);
  const typed = draft.events.slice(0, at).flatMap((e) => {
    const series = e.json.type === "priced_round" ? (e.json.series as Json | undefined) : undefined;
    return series?.id ? [{ value: String(series.id), label: String(series.name ?? series.id) }] : [];
  });
  const built = (before?.capTable.securities ?? []).filter((s) => s.kind === "preferred" && !typed.some((t) => t.value === s.id)).map((s) => ({ value: s.id, label: s.name }));
  const underlyings = [{ value: "common", label: "Common stock" }, ...typed, ...built];
  return f.rows("warrants", "Warrant", { holder: "", shares: "", strike: "", underlying: "" }, (i) => (
    <>
      {f.holder(`warrants[${i}].holder`, "Holder")}
      {f.text(`warrants[${i}].shares`, "Shares", { numeric: true })}
      {f.text(`warrants[${i}].strike`, "Strike ($ a share)", { numeric: true })}
      {f.select(`warrants[${i}].underlying`, "It buys", underlyings, { narrow: true })}
      {ledger && f.text(`warrants[${i}].lot`, "Lot (warrant number)", { hint: "If the papers give none, leave it blank: spillpoint names it after this event and the holder." })}
    </>
  ));
}

const CAPS = [
  { value: "post", label: "A post-money valuation cap" },
  { value: "pre", label: "A pre-money valuation cap" },
  { value: "none", label: "No cap: it converts at its discount" },
];

function SafeRows({ f, json, draft, ledger }: { f: Fields; json: Json; draft: RoundsDraft; ledger: boolean }) {
  const rows = (json.safes as Json[] | undefined) ?? [];
  const fresh = { id: newId(draft, String(json.id)), holder: "", purchase_amount: "", post_money_cap: "", discount: "" };
  return f.rows("safes", "SAFE", fresh, (i) => {
    const row = rows[i]!;
    const kind = row.post_money_cap != null ? "post" : row.pre_money_cap != null ? "pre" : "none";
    const capPath = kind === "pre" ? `safes[${i}].pre_money_cap` : `safes[${i}].post_money_cap`;
    // Switching the kind of cap keeps the amount typed, under the new kind.
    const setKind = (k: string) => {
      const cap = row.post_money_cap ?? row.pre_money_cap ?? "";
      const { post_money_cap: _post, pre_money_cap: _pre, ...rest } = row;
      const next = k === "post" ? { ...rest, post_money_cap: cap } : k === "pre" ? { ...rest, pre_money_cap: cap } : rest;
      f.set(`safes[${i}]`, next);
    };
    return (
      <>
        {f.holder(`safes[${i}].holder`, "Holder")}
        {f.text(`safes[${i}].purchase_amount`, "Amount ($)", { numeric: true, money: true })}
        {f.select(`safes[${i}].cap`, "Cap", CAPS, { onChange: setKind, value: kind })}
        {kind !== "none" && f.text(capPath, "Valuation cap ($)", { numeric: true, money: true })}
        {f.text(`safes[${i}].discount`, "Discount (%)", { numeric: true, hint: "Blank for none." })}
        {/* L11: marked, for when a later SAFE has better terms; the clause itself isn't modeled. */}
        {ledger && f.check(`safes[${i}].mfn`, "Most favored nation (MFN)", false)}
      </>
    );
  });
}

const BASES = [
  { value: "with_pool", label: "Shares outstanding and the option pool" },
  { value: "without_pool", label: "Shares outstanding, without the option pool" },
  { value: "common_only", label: "Common stock only" },
];

function NoteRows({ f, json, draft, ledger }: { f: Fields; json: Json; draft: RoundsDraft; ledger: boolean }) {
  const fresh = {
    id: newId(draft, String(json.id)),
    holder: "",
    principal: "",
    interest_rate: "",
    interest_method: "simple",
    issue_date: String(json.date ?? ""),
    valuation_cap: "",
    cap_type: "pre_money",
    conversion_base: "with_pool",
    discount: "",
    repayment_multiple: "1",
  };
  return f.rows("notes", "Note", fresh, (i) => (
    <>
      {f.holder(`notes[${i}].holder`, "Holder")}
      {f.text(`notes[${i}].principal`, "Principal ($)", { numeric: true, money: true })}
      {f.text(`notes[${i}].interest_rate`, "Simple interest (% a year)", { numeric: true })}
      {f.text(`notes[${i}].issue_date`, "Issued", { type: "date" })}
      {f.text(`notes[${i}].valuation_cap`, "Pre-money valuation cap ($)", { numeric: true, money: true, hint: "Blank for none." })}
      {f.select(`notes[${i}].conversion_base`, "The cap divides by", BASES, { fallback: "with_pool" })}
      {f.text(`notes[${i}].discount`, "Discount (%)", { numeric: true, hint: "Blank for none." })}
      {f.text(`notes[${i}].repayment_multiple`, "Repaid at a sale (× principal and interest)", { numeric: true })}
      {/* L17: for the record, and for what's worth checking. */}
      {ledger && f.text(`notes[${i}].maturity`, "Matures", { type: "date" })}
    </>
  ));
}

const GIVEN_BY = [
  { value: "pre_money", label: "Its pre-money valuation" },
  { value: "price", label: "Its price per share" },
];

export const PARTICIPATION: { value: Participation; label: string }[] = [
  { value: "non_participating", label: "Non-participating: its preference or converting, whichever pays more" },
  { value: "participating", label: "Participating: its preference, then a share as common too" },
  { value: "participating_capped", label: "Participating up to a cap, then converting if that pays more" },
];

export const ANTI_DILUTION = [
  { value: "none", label: "None" },
  { value: "broad_based", label: "Broad-based weighted average" },
  { value: "narrow_based", label: "Narrow-based weighted average" },
  { value: "full_ratchet", label: "Full ratchet" },
];

/**
 * How a round's new series ranks against the earlier preferred (M4j plan,
 * answer 2): alongside the most senior earlier series by default, pari passu,
 * which is still the most common; or senior to every earlier series, common in
 * down rounds and later stages. The series its SAFEs and notes convert into
 * rank with it (R28). A seniority loaded from a file that is neither stays as
 * written until someone chooses.
 */
export function seniorityFor(choice: "alongside" | "senior", series: string, before: string[][]): string[][] {
  if (before.length === 0) return [[series]];
  return choice === "senior" ? [[series], ...before] : [[series, ...before[0]!], ...before.slice(1)];
}

export function seniorityChoice(json: Json, series: string, before: string[][], conversions: string[]): "alongside" | "senior" | "written" {
  const written = ((json.seniority as string[][] | undefined) ?? []).map((t) => t.filter((id) => !conversions.includes(id))).filter((t) => t.length > 0);
  const same = (a: string[][]) => JSON.stringify(a) === JSON.stringify(written);
  if (same(seniorityFor("alongside", series, before))) return "alongside";
  if (same(seniorityFor("senior", series, before))) return "senior";
  return "written";
}

function RoundFields({ f, before, conversions, draft, event }: EventFormProps & { f: Fields }) {
  const json = f.json;
  const series = (json.series as Json | undefined) ?? {};
  const seriesId = String(series.id);
  const earlier = before?.capTable.seniority ?? [];
  const names = new Map((before?.capTable.securities ?? []).map((s) => [s.id, s.name]));
  const earlierPreferred = earlier.flat();
  const choice = seniorityChoice(json, seriesId, earlier, conversions);
  const describe = (tiers: string[][]) => tiers.map((t) => t.map((id) => names.get(id) ?? (id === seriesId ? String(series.name) : id)).join(" and ")).join(", then ");
  const seniorityOptions = [
    { value: "alongside", label: `Alongside ${names.get(earlier[0]?.[0] ?? "") ?? "the earlier series"}${earlier[0] && earlier[0].length > 1 ? " and the rest of its tier" : ""} (pari passu)` },
    { value: "senior", label: "Senior to every earlier series" },
    ...(choice === "written" ? [{ value: "written", label: `As written: ${describe((json.seniority as string[][] | undefined) ?? [])}` }] : []),
  ];
  const p2p = json.pay_to_play as Json | undefined;
  // From the events as typed, not as last built: an earlier event the engine can't build yet still creates its SAFE or note.
  const waiting = outstandingBefore(draft, event.key);
  const outstandingSafes = waiting.some((c) => c.kind === "safe");
  const outstandingNotes = waiting.some((c) => c.kind === "note");
  // Settings that matter only here (Jordan, 03h review), each also shown while it's on, so a saved setting is never hidden.
  const protectedBefore = antiDilutionBefore(draft, event.key);
  const converting = (outstandingSafes && json.convert_safes !== false) || (outstandingNotes && json.convert_notes === true);
  const poolInAApplies = protectedBefore.has("broad_based");
  const exemptApplies = converting && protectedBefore.size > 0;
  const showPoolInA = poolInAApplies || json.anti_dilution_include_unissued_pool_in_a === true;
  const showExempt = exemptApplies || json.anti_dilution_exempts_conversions === true;
  // R6: the pool in the pro-rata base matters only with an investment under a pro-rata right (the naming review, item 6).
  const proRataApplies = ((json.investments as Json[] | undefined) ?? []).some((inv) => inv.pro_rata === true);
  const showProRataPool = proRataApplies || json.pro_rata_base_includes_unissued_pool === true;
  const notHere = (label: string, applies: boolean) => (applies ? label : `${label} (doesn't apply to this round)`);
  // R32: a round is given by its pre-money valuation, as a term sheet states it, or by its price per share, as a stock
  // purchase agreement does. Switching starts the other blank: one isn't the other in different units.
  const byPrice = "price_per_share" in json;
  const givenBy = (v: string) => {
    const { pre_money: _pre, price_per_share: _price, ...rest } = json;
    f.update(v === "price" ? { ...rest, price_per_share: "" } : { ...rest, pre_money: "" });
  };
  return (
    <>
      <h4>The round</h4>
      <div className="series__grid">
        {f.select("priced_by", "The round is given by", GIVEN_BY, { value: byPrice ? "price" : "pre_money", onChange: givenBy })}
        {byPrice
          ? f.text("price_per_share", "Price per share ($)", { numeric: true, hint: "As the stock purchase agreement or term sheet states it." })
          : f.text("pre_money", "Pre-money valuation ($)", { numeric: true, money: true })}
        {f.text("pool_target_unissued_percent_post", "Option pool after the round (% of the company)", { numeric: true, hint: "The pool is topped up to this, before the new money. Blank for no top-up." })}
      </div>
      {f.rows("investments", "Investor", { holder: "", amount: "" }, (i) => (
        <>
          {f.holder(`investments[${i}].holder`, "Investor")}
          {f.text(`investments[${i}].amount`, "Amount ($)", { numeric: true, money: true })}
          {f.check(`investments[${i}].pro_rata`, "Under their pro-rata right", false, "Only for an investor whose papers give them a pro-rata right: spillpoint works out the entitlement for anyone marked. No more than that entitlement; enter anything above it as a second, ordinary line.")}
        </>
      ))}

      <h4>The new series</h4>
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
          // A new method drops any definition of A written for the old one (C10).
          onChange: (v) => f.update(setIn(setIn(json, "series.anti_dilution", v), "series.anti_dilution_a", null)),
        })}
      </div>
      <RoundDividend f={f} series={series} />
      {earlierPreferred.length > 0 &&
        f.select("seniority", "How it ranks against the earlier series", seniorityOptions, {
          value: choice,
          hint: "Alongside (pari passu) is the most common. Senior is common in down rounds and at later stages. Its series from SAFEs and notes rank with it.",
          onChange: (v) => v !== "written" && f.set("seniority", seniorityFor(v as "alongside" | "senior", seriesId, earlier)),
        })}

      {(outstandingSafes || outstandingNotes) && <h4>SAFEs and notes</h4>}
      {outstandingSafes && f.check("convert_safes", "Converts the SAFEs still outstanding", true)}
      {outstandingNotes && f.check("convert_notes", "Converts the convertible notes still outstanding", false)}

      {earlierPreferred.length > 0 && (
        <>
          <h4>Pay-to-play</h4>
          <CheckField
            id={f.id("pay_to_play")}
            label="Holders of earlier series must buy their share of an amount, or convert to common"
            checked={p2p != null}
            onChange={(on) => f.set("pay_to_play", on ? { series: [earlierPreferred[0]], offered_amount: "", conversion_ratio: { [earlierPreferred[0]!]: "" } } : null)}
            error={f.errorFor("pay_to_play")}
          />
          {p2p && <PayToPlayFields f={f} p2p={p2p} earlier={earlierPreferred} names={names} />}
        </>
      )}

      <details className="event-form__more">
        <summary>More terms</summary>
        {showProRataPool &&
          f.check(
            "pro_rata_base_includes_unissued_pool",
            notHere("Pro-rata base includes the unused option pool (smaller pro-rata rights for earlier investors)", proRataApplies),
            false,
          )}
        {showPoolInA &&
          f.check(
            "anti_dilution_include_unissued_pool_in_a",
            notHere("Anti-dilution base includes the unused option pool (smaller adjustments for earlier investors)", poolInAApplies),
            false,
          )}
        {showExempt &&
          f.check(
            "anti_dilution_exempts_conversions",
            notHere("SAFE and note conversions in this round don't count toward anti-dilution (a charter carve-out or waiver)", exemptApplies),
            false,
          )}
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

const DIVIDEND_METHODS = [
  { value: "simple", label: "Simple: the same each year" },
  { value: "compounding", label: "Compounding once a year" },
];
const ON_CONVERSION = [
  { value: "forfeited", label: "Gives them up: converting forfeits them" },
  { value: "paid", label: "Is still paid them, in its own place in the order" },
];

/**
 * R30: the new series' cumulative dividends, with no start date of their own:
 * they accrue from the round's date, on this series and on the series its
 * SAFEs and notes convert into, each on its own issue price.
 */
export function RoundDividend({ f, series }: { f: Fields; series: Json }) {
  const on = series.cumulative_dividend != null;
  return (
    <>
      <CheckField
        id={f.id("series.cumulative_dividend")}
        label="Cumulative dividends"
        checked={on}
        onChange={(c) => f.set("series.cumulative_dividend", c ? { rate: "", method: "simple", on_conversion: "forfeited" } : null)}
        error={f.errorFor("series.cumulative_dividend")}
        hint={on ? "They accrue from the round's date, so the round needs one, on this series and on its series from SAFEs and notes." : undefined}
      />
      {on && (
        <div className="series__grid">
          {f.text("series.cumulative_dividend.rate", "Rate (% of the issue price a year)", { numeric: true })}
          {f.select("series.cumulative_dividend.method", "They accrue", DIVIDEND_METHODS, { fallback: "simple" })}
          {f.select("series.cumulative_dividend.on_conversion", "If it converts, it", ON_CONVERSION, { fallback: "forfeited" })}
        </div>
      )}
    </>
  );
}

function PayToPlayFields({ f, p2p, earlier, names }: { f: Fields; p2p: Json; earlier: string[]; names: Map<string, string> }) {
  const listed = (p2p.series as string[] | undefined) ?? [];
  const given = p2p.conversion_ratio;
  const ratioOf = (id: string) => (typeof given === "object" && given ? String((given as Json)[id] ?? "") : listed.length === 1 && id === listed[0] ? String(given ?? "") : "");
  // Ratios are kept one per named series once edited (R22), which the engine reads for one series too.
  const ratios = (): Json => Object.fromEntries(listed.map((id) => [id, ratioOf(id)]));
  const setP2p = (next: Json) => f.set("pay_to_play", next);
  const toggle = (id: string, on: boolean) => {
    const series = on ? earlier.filter((s) => s === id || listed.includes(s)) : listed.filter((s) => s !== id);
    setP2p({ ...p2p, series, conversion_ratio: Object.fromEntries(series.map((s) => [s, ratioOf(s)])) });
  };
  return (
    <div className="event-form__p2p">
      <fieldset className="series" id={f.id("pay_to_play.series")} tabIndex={-1}>
        <legend>Which series</legend>
        {earlier.map((id) => (
          <label key={id} className="check">
            <input type="checkbox" checked={listed.includes(id)} onChange={(e) => toggle(id, e.target.checked)} />
            {names.get(id) ?? id}
          </label>
        ))}
        {f.errorFor("pay_to_play.series") && <span className="field-error">{f.errorFor("pay_to_play.series")}</span>}
      </fieldset>
      <div className="series__grid">
        {f.text("pay_to_play.offered_amount", "Amount offered to them ($)", { numeric: true, money: true, hint: "Each must buy their share of this, by what they hold." })}
        {listed.map((id) => (
          <Field
            key={id}
            id={f.id(`pay_to_play.conversion_ratio.${id}`)}
            label={`Common for each ${names.get(id) ?? id} share, if they don't buy`}
            numeric
            value={ratioOf(id)}
            onChange={(t) => setP2p({ ...p2p, conversion_ratio: { ...ratios(), [id]: t } })}
            error={f.errorFor(`pay_to_play.conversion_ratio.${id}`) ?? f.errorFor("pay_to_play.conversion_ratio")}
          />
        ))}
        {f.select(
          "pay_to_play.partial_participation",
          "A holder who buys only part of their share",
          [
            { value: "convert_all", label: "Converts all their preferred" },
            { value: "convert_proportionally", label: "Converts the part they didn't buy" },
          ],
          { fallback: "convert_all" },
        )}
      </div>
      {f.check("pay_to_play.priced_after_conversion", "The round is priced after the conversion", true, "Some deals price it on the shares before the conversion instead.")}
    </div>
  );
}
