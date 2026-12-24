// "Export to OCF" on the Table (11n; notes/plan-2.0.md, section 4; ASSUMPTIONS P18): before the download, what the
// export carries, the engine's notes in its own words (O21), and what OCF asks for that the record doesn't have,
// grouped and in plain words (O17). The download waits until every blank is answered, with a count of what's left,
// and while the record has a problem or a change held. It's a .zip made on this computer: nothing leaves the browser.
//
// An answer with a home in the record is written there as it's typed, on the form that holds it (Jordan, 11n review):
// the company's legal name, date and state of incorporation and a class's authorized shares on the Company card, a
// holder's kind, a stock issue's price paid on its line, and a cancellation's reason on its event. A number is written
// once it's whole, so a half-typed one never gives the record a problem. Its question stays in view while the panel is
// open, so nothing moves under the founder's hands; a price paid also answers the balances and transfers that follow
// it, which then aren't asked. Every other answer is kept in the file (`ocf_answers`, C13), so the next export doesn't
// ask again.

import { useMemo, useRef, useState } from "react";

import { Field, SelectField } from "./fields.tsx";
import { dateText, pageDates } from "./format.ts";
import { CHOICES, HINTS, blankKey, leftToAnswer, questionsFor, typedOf, valueOf, writeRecord } from "./ocfExport.ts";
import type { OcfAnswer, Question, WorkedOutAmounts } from "./ocfExport.ts";
import { STATE_HINT, companyWith, holderKindWith } from "./RecordCards.tsx";
import { holderKeyById, setEvent, titlesOf } from "./roundsDraft.ts";
import type { RoundsDraft } from "./roundsDraft.ts";

type Json = Record<string, unknown>;

interface Props {
  /** The record as the Table reads it, the engine's ledger input (L1). */
  ledger: Json;
  asOf: string;
  /** The purchases whose amounts are still an import's working (P20), written with no amount paid. */
  workedOutAmounts: WorkedOutAmounts | undefined;
  /** The answers kept in the file. */
  answers: readonly OcfAnswer[];
  onAnswers: (next: OcfAnswer[]) => void;
  /** A company's events, whose Company card and holders' kinds are homes for answers; null for a cap table entered directly or imported. */
  record: { draft: RoundsDraft; onDraft: (d: RoundsDraft) => void } | null;
  /** Why the download waits, the record's problem or a change held, in the words Save uses; null when it doesn't. */
  waits: string | null;
  onDownload: () => void;
  /** What the last download said. */
  status: string | null;
  onClose: () => void;
}

/**
 * "event 7, Options granted", as the Ledger names an event, wherever the engine's words name one by its id, in one pass
 * so a title put in is never read again; mid-sentence the title is set off by a comma, as the Ledger's refusals have it.
 */
export function namingEvents(text: string, events: Json[]): string {
  const titles = titlesOf(events);
  const at = new Map(events.map((e, i) => [String(e.id ?? ""), i] as const).filter(([id]) => id !== ""));
  if (at.size === 0) return pageDates(text);
  const ids = [...at.keys()].sort((a, b) => b.length - a.length).map((id) => id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const named = text.replace(new RegExp(`\\b([Ee])vent (${ids.join("|")})(?=['\\s,.:;]|$)( (?=[a-z]))?`, "g"), (_, e: string, id: string, more: string | undefined) => {
    const i = at.get(id)!;
    return `${e}vent ${i + 1}, ${titles[i]}${more ? ", " : ""}`;
  });
  // 11n2, item 7: dates as the page writes them.
  return pageDates(named);
}

/** The engine's notes in its words, with numbers rounded to OCF's 10 places apart: there can be many of those. */
function Notes({ notes, events }: { notes: { code: string; text: string }[]; events: Json[] }) {
  const rounded = notes.filter((n) => n.code === "price_rounded");
  const rest = notes.filter((n) => n.code !== "price_rounded");
  return (
    <ul className="ocf-export__notes">
      {rest.map((n, i) => (
        <li key={i}>{namingEvents(n.text, events)}</li>
      ))}
      {rounded.length > 0 && (
        <li>
          <details>
            <summary>
              {rounded.length === 1 ? "A number is" : `${rounded.length} numbers are`} written rounded half up to OCF's 10 decimal places.
            </summary>
            <ul>
              {rounded.map((n, i) => (
                <li key={i}>{namingEvents(n.text, events)}</li>
              ))}
            </ul>
          </details>
        </li>
      )}
    </ul>
  );
}

export function OcfExportPanel({ ledger, asOf, workedOutAmounts, answers, onAnswers, record, waits, onDownload, status, onClose }: Props) {
  const events = (ledger.events as Json[] | undefined) ?? [];
  const out = useMemo(() => writeRecord(ledger, asOf, workedOutAmounts), [ledger, asOf, workedOutAmounts]);
  const company = (record?.draft.company ?? null) as Json | null;
  const state = typeof company?.state === "string" && company.state.trim() ? company.state : null;
  // What the file answers as the panel opens, from an earlier export or the package it was opened from (12d2). Set once,
  // so an answer cleared to be typed again is still asked in the same words, in the same place.
  const [kept] = useState<ReadonlySet<string>>(() => new Set(answers.map(blankKey)));
  const current = questionsFor(out, { record: record != null, state, events, kept });
  // A question answered on the record stays in view while the panel is open, though its blank is gone once it's
  // answered, so nothing moves under the founder's hands. Any other is asked while its blank is listed: an answer kept
  // in the file doesn't change what's listed.
  const seen = useRef(new Map<string, Question>());
  for (const q of current) seen.current.set(q.key, q);
  const asked = new Set(current.map((q) => q.key));
  const shown = [...seen.current.values()].filter((q) => q.home || asked.has(q.key));
  const left = leftToAnswer(out, answers).length;

  // The answers as typed, until they're whole: a price half typed isn't kept.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const byKey = new Map(answers.map((a) => [blankKey(a), a]));
  const setAnswer = (q: Question, text: string) => {
    setTyped((t) => ({ ...t, [q.key]: text }));
    const b = q.blank!;
    const v = valueOf(q.input, text);
    const rest = answers.filter((a) => blankKey(a) !== q.key);
    onAnswers(v && "value" in v ? [...rest, { file: b.file, id: b.id, field: b.field, value: v.value }] : rest);
  };
  const keyOf = useMemo(() => (record ? holderKeyById(record.draft) : new Map<string, string>()), [record]);

  const field = (q: Question, i: number) => {
    const id = `ocf-q-${i}`;
    if (q.home && record) {
      const home = q.home;
      if ("holder" in home) {
        const h = record.draft.holders.find((x) => x.key === keyOf.get(home.holder));
        const value = typeof h?.kind === "string" ? h.kind : "";
        return (
          <SelectField
            id={id}
            label={q.label}
            value={value}
            options={CHOICES.kind!}
            onChange={(v) => h && record.onDraft(holderKindWith(record.draft, h.key, v))}
            error={null}
            hint="Written to the holder on the Ledger."
            wide
          />
        );
      }
      if ("cancel" in home) {
        const ev = record.draft.events.find((e) => String(e.json.id) === home.cancel);
        const value = typeof ev?.json.reason === "string" ? ev.json.reason : "";
        const choose = (v: string) => {
          if (!ev) return;
          const { reason: _was, ...rest } = ev.json;
          record.onDraft(setEvent(record.draft, ev.key, v ? { ...rest, reason: v } : rest));
        };
        return <SelectField id={id} label={q.label} value={value} options={CHOICES.reason!} onChange={choose} error={null} hint="Written to its event on the Ledger." wide />;
      }
      if ("issue" in home || "authorized" in home) {
        // A number: written to the record once it's whole, left out when it's cleared, and kept as typed until then.
        const ev = "issue" in home ? record.draft.events.find((e) => String(e.json.id) === home.issue) : undefined;
        const lines = (ev?.json.issues as Json[] | undefined) ?? [];
        const authorized = Array.isArray(company?.authorized) ? (company.authorized as Json[]) : [];
        const recorded = "issue" in home ? lines[home.line]?.price_paid : authorized.find((a) => a.class === home.authorized)?.shares;
        const text = typed[q.key] ?? (recorded == null ? "" : String(recorded));
        const v = valueOf(q.input, text);
        const write = (t: string) => {
          setTyped((was) => ({ ...was, [q.key]: t }));
          const next = valueOf(q.input, t);
          if (next && "error" in next) return;
          const given = next == null ? null : q.input === "money" ? typedOf(next.value) : String(next.value);
          if ("issue" in home) {
            if (!ev) return;
            const issues = lines.map((l, k) => {
              if (k !== home.line) return l;
              const { price_paid: _was, ...rest } = l;
              return given == null ? rest : { ...rest, price_paid: given };
            });
            record.onDraft(setEvent(record.draft, ev.key, { ...ev.json, issues }));
          } else {
            const others = authorized.filter((a) => a.class !== home.authorized);
            const at = authorized.findIndex((a) => a.class === home.authorized);
            const row = { class: home.authorized, shares: given };
            const next = given == null ? others : at >= 0 ? authorized.map((a, k) => (k === at ? row : a)) : [...authorized, row];
            record.onDraft(companyWith(record.draft, "authorized", next));
          }
        };
        return (
          <Field
            id={id}
            label={q.label}
            value={text}
            onChange={write}
            error={v && "error" in v ? v.error : null}
            hint={"issue" in home ? "Written to its line on the Ledger." : "Written to the Company card on the Ledger."}
            numeric
          />
        );
      }
      const value = company?.[home.company] == null ? "" : String(company[home.company]);
      return (
        <Field
          id={id}
          label={q.label}
          type={q.input === "date" ? "date" : "text"}
          value={value}
          onChange={(v) => record.onDraft(companyWith(record.draft, home.company, v))}
          error={null}
          hint={`${home.company === "state" ? `${STATE_HINT} ` : ""}Written to the Company card on the Ledger.`}
        />
      );
    }
    const text = typed[q.key] ?? typedOf(byKey.get(q.key)?.value);
    const v = valueOf(q.input, text);
    // An answer the file came with is said back as it is; what's typed over it is checked.
    const error = v && "error" in v && q.key in typed ? v.error : null;
    const choices = CHOICES[q.input];
    return choices ? (
      <SelectField id={id} label={q.label} value={text} options={choices} onChange={(t) => setAnswer(q, t)} error={error} hint={HINTS[q.input]} wide />
    ) : (
      <Field
        id={id}
        label={q.label}
        type={q.input === "date" ? "date" : "text"}
        value={text}
        onChange={(t) => setAnswer(q, t)}
        error={error}
        hint={HINTS[q.input]}
        numeric={q.input === "money" || q.input === "count" || q.input === "votes" || q.input === "seniority"}
      />
    );
  };

  // Groups in the order the export's files give them: the company, holders, classes, the plan, then each event.
  const order = ["company", "holders", "classes", "plan", ...events.map((e) => String(e.id))];
  const titles = titlesOf(events);
  const groupTitle = (g: string) => {
    if (g === "company") return "The company";
    if (g === "holders") return "Holders";
    if (g === "classes") return "Classes of stock";
    if (g === "plan") return "The plan";
    const at = events.findIndex((e) => String(e.id) === g);
    return at >= 0 ? `Event ${at + 1}, ${titles[at]}` : g;
  };
  const groups = order.map((g) => ({ g, qs: shown.map((q, i) => ({ q, i })).filter(({ q }) => q.group === g) })).filter((x) => x.qs.length > 0);

  return (
    <section className="ocf-export" aria-labelledby="ocf-export-heading">
      <h3 id="ocf-export-heading" tabIndex={-1}>
        Export to OCF, as of {dateText(asOf)}
      </h3>
      <p className="card__intro">
        The record as of this date, as an Open Cap Format package: a .zip of its files, made on this computer. Nothing leaves this browser.
      </p>
      <h4>What it carries</h4>
      <p>The export carries what OCF has fields for.{out.notes.length > 0 ? " What it has none for, and how it wrote what it did:" : ""}</p>
      {out.notes.length > 0 && <Notes notes={out.notes} events={events} />}
      <h4>What OCF asks for</h4>
      {shown.length === 0 ? (
        <p>Nothing: the record has everything OCF asks for.</p>
      ) : (
        <>
          <p>
            OCF asks for these, and the record doesn't have them.{" "}
            {kept.size > 0 ? "Any filled in already are your own answers, or what the export this was opened from says; nothing else is filled in for you." : "Nothing is filled in for you."}{" "}
            The company's and holders' answers go on the record; the rest are kept in the file when it's saved, so the next export doesn't ask again. No payout reads
            them.
          </p>
          {groups.map(({ g, qs }) => (
            <fieldset key={g} className="event-form ocf-export__group">
              <legend>{groupTitle(g)}</legend>
              {qs.map(({ q, i }) => (
                <div key={q.key}>{field(q, i)}</div>
              ))}
            </fieldset>
          ))}
        </>
      )}
      <div className="ocf-export__actions">
        {waits ? (
          <p className="notice notice--problem" role="status">
            {waits}
          </p>
        ) : (
          left > 0 && (
            <p className="ocf-export__left" role="status">
              {left === 1 ? "1 answer is left" : `${left} answers are left`} before the download.
            </p>
          )
        )}
        <button type="button" className="add" onClick={onDownload} disabled={waits != null || left > 0}>
          Download the OCF package
        </button>
        <button type="button" className="file-button" onClick={onClose}>
          Close
        </button>
        {status && (
          <p className="file-status" role="status">
            {status}
          </p>
        )}
      </div>
    </section>
  );
}
