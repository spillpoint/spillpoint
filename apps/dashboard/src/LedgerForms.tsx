// The ledger's own events, entered on the Ledger (11j2b1; notes/plan-2.0.md, section 6; L4 to L11): what happens
// between rounds, from the papers. Each names what it acts on from what's open just before it: a lot (L3) of options,
// warrants or stock, by its id, or a SAFE or a note, by its own. They're worked out from what each earlier event moved
// (L22), as the engine's ledger last built them, so a founder picks a lot by its holder, class and shares, never types
// an id from memory. A lot the form doesn't list, refused or from an earlier file, still shows, so it can be changed.
//
// Every number is kept as typed (roundsDraft.ts's asTypedAll): a price's places are what a check reads (L14).

import type React from "react";
import { D } from "spillpoint";
import type { CapTable, LedgerTable } from "spillpoint";

import { dollars, halfUp, possessive } from "./format.ts";
import type { Fields } from "./RoundsEditor.tsx";
import { holderNamer } from "./roundsDraft.ts";
import type { RoundsDraft } from "./roundsDraft.ts";

type Json = Record<string, unknown>;

/** A lot open before an event: whose, of which class and kind, and how many shares it holds. */
export interface OpenLot {
  id: string;
  holder: string;
  security: string;
  /** The class's kind: options are "option", warrants "warrant", stock "common" or "preferred". */
  kind: string;
  shares: D;
}

/** What a ledger event can name, open just before it (L3, L22): lots, SAFEs and notes, and the classes. */
export interface OpenBefore {
  lots: OpenLot[];
  safes: { id: string; holder: string; amount: D }[];
  notes: { id: string; holder: string; principal: D }[];
  /** The classes as they stand, for a split and for each lot's name. */
  securities: CapTable["securities"];
}

/**
 * What's open just before the event at `index` in the record: every lot an earlier event opened, at what it holds
 * after the last event that moved it, kept while it holds something; the SAFEs and notes outstanding on the table
 * before it. Built from the ledger's tables, as last built: an event the engine hasn't built yet sees the last ones.
 */
export function openBefore(tables: LedgerTable[], eventIds: string[], index: number): OpenBefore {
  const earlier = new Set(eventIds.slice(0, index));
  const before = tables.filter((t) => earlier.has(t.event));
  const lots = new Map<string, OpenLot>();
  const securities = before.at(-1)?.capTable.securities ?? [];
  const kindOf = (id: string, ct: CapTable) => ct.securities.find((s) => s.id === id)?.kind ?? "common";
  for (const t of before) {
    for (const m of t.movements) {
      if (m.kind !== "lot") continue;
      lots.set(m.lot, { id: m.lot, holder: m.holder, security: m.security, kind: kindOf(m.security, t.capTable), shares: m.after });
    }
  }
  const last = before.at(-1)?.capTable;
  return {
    lots: [...lots.values()].filter((l) => l.shares.gt(0)),
    safes: (last?.unconvertedSafes ?? []).map((f) => ({ id: f.id, holder: f.holder, amount: f.purchaseAmount })),
    notes: (last?.unconvertedNotes ?? []).map((n) => ({ id: n.id, holder: n.holder, principal: n.principal })),
    securities,
  };
}

const count = (n: D) => halfUp(n, 0).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/**
 * The SAFEs and notes open before an event, for a conversion's or a transfer's list: "Angel S's SAFE, $250,000". Its
 * id, which the page made for one added there ("safes_1"), only where two would otherwise read the same (11k2 review,
 * item 7).
 */
export function convertibleChoices(open: OpenBefore, name: (id: string) => string, safesOnly: boolean): { value: string; label: string }[] {
  const all = [
    ...open.safes.map((s) => ({ value: `safe:${s.id}`, id: s.id, label: `${possessive(name(s.holder))} SAFE, ${dollars(s.amount)}` })),
    ...(safesOnly ? [] : open.notes.map((n) => ({ value: `note:${n.id}`, id: n.id, label: `${possessive(name(n.holder))} note, ${dollars(n.principal)}` }))),
  ];
  const alike = (label: string) => all.filter((c) => c.label === label).length > 1;
  return all.map((c) => ({ value: c.value, label: alike(c.label) ? `${c.label} (${c.id})` : c.label }));
}

/** The kinds of lot each event acts on (L5 to L9). */
const LOT_KINDS: Record<string, string[]> = {
  exercise: ["option", "warrant"],
  cancel: ["option", "warrant"],
  reprice: ["option"],
  repurchase: ["common", "preferred"],
  transfer: ["common", "preferred", "warrant"],
};

const CANCEL_REASONS = [
  { value: "cancelled", label: "Cancelled" },
  { value: "expired", label: "Expired" },
  { value: "forfeited", label: "Forfeited, as when someone leaves before vesting" },
];
const END_REASONS = [
  { value: "repaid", label: "Repaid" },
  { value: "cancelled", label: "Cancelled" },
];

/** One ledger event's own fields, under its date. */
export function LedgerFields({ f, type, draft, open }: { f: Fields; type: string; draft: RoundsDraft; open: OpenBefore }) {
  const json = f.json;
  // A holder by the record's id: the name the Holders card gives them.
  const name = holderNamer(draft);
  const className = (id: string) => open.securities.find((s) => s.id === id)?.name ?? id;
  /** The lots an event can name, by holder, class and shares, and the one it names if the list hasn't it. */
  const lot = (path: string, label: string, kinds: string[]) => {
    const listed = open.lots.filter((l) => kinds.includes(l.kind));
    const named = f.value(path);
    const options = [
      { value: "", label: "Choose one" },
      ...listed.map((l) => ({ value: l.id, label: `${l.id}: ${name(l.holder)}, ${count(l.shares)} ${className(l.security)}` })),
      ...(named && !listed.some((l) => l.id === named) ? [{ value: named, label: `${named} (not open before this event)` }] : []),
    ];
    return f.select(path, label, options, { hint: listed.length === 0 ? "Nothing of that kind is open before this event." : undefined });
  };
  /** A SAFE or note by its own id, as `{safe}` or `{note}`: whichever is chosen replaces the other. */
  const convertible = (label: string, safesOnly: boolean) => {
    // Nothing chosen yet, a new event's blank, is "Choose one", as a lot's is; the marked entry is for an id the list hasn't.
    const named = (id: unknown) => id != null && String(id) !== "";
    const value = named(json.safe) ? `safe:${String(json.safe)}` : named(json.note) ? `note:${String(json.note)}` : "";
    const options = [{ value: "", label: "Choose one" }, ...convertibleChoices(open, name, safesOnly)];
    if (value && !options.some((o) => o.value === value)) options.push({ value, label: `${value.slice(5)} (not outstanding before this event)` });
    const choose = (v: string) => {
      const { safe: _safe, note: _note, ...rest } = json;
      const [kind, id] = [v.slice(0, 4), v.slice(5)];
      f.update(v ? { ...rest, [kind]: id } : { ...rest, safe: "" });
    };
    return f.select(json.note != null ? "note" : "safe", label, options, { value, onChange: choose });
  };
  switch (type) {
    case "plan_increase":
      return f.text("shares_reserved", "Shares the plan reserves, in all", { numeric: true, hint: "The new total, as the board consent states it, not the increase." });
    case "exercise":
      return (
        <>
          {lot("lot", "Grant or warrant exercised", LOT_KINDS.exercise!)}
          {f.text("shares", "Shares exercised", { numeric: true })}
          {f.text("new_lot", "The stock's lot (certificate number)", { hint: "If the papers give none, leave it blank: spillpoint names it after this event and the holder." })}
          {f.text("price_paid", "Price paid ($ a share)", { numeric: true, hint: "For the record: it changes no payout." })}
        </>
      );
    case "cancel":
      return (
        <>
          {lot("lot", "Grant or warrant", LOT_KINDS.cancel!)}
          {f.text("shares", "Shares cancelled", { numeric: true })}
          {/* 11n2, item 8: information (L6), so blank is no error: "Not recorded" until the papers say. */}
          {f.select("reason", "Why", [{ value: "", label: "Not recorded" }, ...CANCEL_REASONS], {
            onChange: (v) => {
              const { reason: _was, ...rest } = f.json;
              f.update(v ? { ...rest, reason: v } : rest);
            },
            hint: "For the record: it changes no payout.",
          })}
        </>
      );
    case "reprice":
      return (
        <>
          {lot("lot", "Grant repriced", LOT_KINDS.reprice!)}
          {f.text("strike", "New strike ($ a share)", { numeric: true })}
        </>
      );
    case "repurchase":
      return (
        <>
          {lot("lot", "Stock repurchased", LOT_KINDS.repurchase!)}
          {f.text("shares", "Shares repurchased", { numeric: true })}
          {f.text("price_paid", "Price paid ($ a share)", { numeric: true, hint: "For the record: it changes no payout." })}
        </>
      );
    case "transfer":
      return <TransferFields f={f} json={json} lot={lot} convertible={convertible} />;
    case "split":
      return (
        <>
          {f.select(
            "security",
            "Class split",
            open.securities.filter((s) => s.kind === "common").map((s) => ({ value: s.id, label: s.name })),
          )}
          {f.text("ratio", "New shares for each share", { numeric: true, hint: "2 for a 2-for-1 split." })}
        </>
      );
    case "end_convertible":
      return (
        <>
          {convertible("SAFE or note", false)}
          {f.select("reason", "How it ended", END_REASONS, { fallback: "repaid" })}
        </>
      );
    case "amend_safe":
      return (
        <>
          {convertible("SAFE amended", true)}
          {f.text("post_money_cap", "New post-money cap ($)", { numeric: true, money: true, hint: "Only the terms that change: blank for one that doesn't." })}
          {f.text("pre_money_cap", "New pre-money cap ($)", { numeric: true, money: true })}
          {f.text("discount", "New discount (%)", { numeric: true })}
        </>
      );
    default:
      return null;
  }
}

/** L9: stock or warrants move in part or whole, to a new lot; a SAFE or note moves whole and keeps its id. */
function TransferFields(props: {
  f: Fields;
  json: Json;
  lot: (path: string, label: string, kinds: string[]) => React.ReactNode;
  convertible: (label: string, safesOnly: boolean) => React.ReactNode;
}) {
  const { f, json, lot, convertible } = props;
  const what = json.safe != null || json.note != null ? "convertible" : "lot";
  const choose = (v: string) => {
    const { lot: _lot, shares: _shares, new_lot: _new, safe: _safe, note: _note, ...rest } = json;
    f.update(v === "lot" ? { ...rest, lot: "", shares: "", new_lot: "" } : { ...rest, safe: "" });
  };
  return (
    <>
      {f.select(
        "what",
        "What moves",
        [
          { value: "lot", label: "Stock or warrants" },
          { value: "convertible", label: "A SAFE or a note" },
        ],
        { value: what, onChange: choose },
      )}
      {what === "lot" ? (
        <>
          {lot("lot", "From the lot", LOT_KINDS.transfer!)}
          {f.text("shares", "Shares moved", { numeric: true })}
        </>
      ) : (
        convertible("SAFE or note", false)
      )}
      {f.holder("to", "To")}
      {what === "lot" && f.text("new_lot", "Their new lot (certificate number)", { hint: "If the papers give none, leave it blank: spillpoint names it after this event and the new holder." })}
    </>
  );
}
