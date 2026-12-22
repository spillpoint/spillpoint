// The purchase amounts an OCF export didn't give (12d1; P20, C13). OCF's amount paid is optional, and an export opened
// with its history without it has each purchase's amount worked out from its shares and price (O25): $8,999,998.24 where
// $9,000,000 was wired, say. The import says so before it's used, but that isn't saved, so the record keeps a mark by
// each such purchase, and its card and form say where the amount came from. The mark goes when the amount is retyped, when
// the founder says it's the amount in the papers (12d2), or when the purchase is removed: from then on it's the
// founder's, from the papers. While it stays, an export to OCF gives no amount paid for the purchase (O16).
//
// The file keeps it beside `documents`, `{"worked_out_amounts": {"<event id>": ["<lot>", ...]}}`, by the event and the
// purchase's lot as the ledger names it (L3), never in the events, which stay as the import gave them (P6). It's the
// page's alone: the engine takes it only to leave those amounts out of an export (12d2), and no payout or check changes.

type Json = Record<string, unknown>;

/** What a marked purchase says, on its round's card and in its form. */
export const WORKED_OUT_AMOUNT = "Worked out from its shares and price. The export gave no amount.";

/** The button beside a marked amount in its form, for one the papers give as it stands (12d2). */
export const IN_THE_PAPERS = "This is the amount in the papers";

const PURCHASES = new Set(["recorded_round", "later_closing"]);
const purchasesOf = (event: Json): Json[] => (PURCHASES.has(String(event.type)) && Array.isArray(event.purchases) ? (event.purchases as Json[]) : []);

/** Each purchase's lot, as the ledger names it (L3): the lot given, or `<event>:<holder>`, then `:2`, `:3` for more of the holder's with none. */
export function purchaseLots(event: Json): string[] {
  const lines = new Map<string, number>();
  return purchasesOf(event).map((p) => {
    if (typeof p.lot === "string" && p.lot.trim() !== "") return p.lot.trim();
    const n = (lines.get(String(p.holder)) ?? 0) + 1;
    lines.set(String(p.holder), n);
    return `${String(event.id)}:${String(p.holder)}${n === 1 ? "" : `:${n}`}`;
  });
}

/** The marked purchases' places in their event, from the lots a file or an import names. */
export function markedPlaces(event: Json, lots: readonly string[] | undefined): number[] {
  return purchaseLots(event).flatMap((lot, i) => (lots?.includes(lot) ? [i] : []));
}

/**
 * The marks after an edit to the event. A purchase keeps its mark while its amount is as it was, wherever a removal
 * before it leaves it; one whose amount is retyped, or that's removed, loses it. The page's forms leave every purchase
 * an edit doesn't touch as the same object, which is how a removal is told from a change.
 */
export function marksKept(marks: readonly number[], before: Json, after: Json): number[] {
  const was = purchasesOf(before);
  const now = purchasesOf(after);
  return marks.flatMap((i) => {
    const same = now.indexOf(was[i]!);
    if (same >= 0) return [same];
    return now.length === was.length && now[i]!.amount === was[i]!.amount ? [i] : [];
  });
}

/** A file's `worked_out_amounts`, checked (C13): lots of the record's rounds and later closings, by event; or why it can't be read. */
export function readWorkedOutAmounts(value: unknown, events: Json[]): Record<string, string[]> | string {
  const shape = "Its amounts worked out on import, worked_out_amounts, need to be a list of each round's purchases, by the event's id, each purchase named by its lot.";
  if (typeof value !== "object" || value === null || Array.isArray(value)) return shape;
  for (const [id, lots] of Object.entries(value as Json)) {
    const event = events.find((e) => String(e?.id) === id);
    if (!event) return `Its amounts worked out on import name event ${id}, which isn't one of the record's events.`;
    if (!PURCHASES.has(String(event.type))) return `Its amounts worked out on import name event ${id}, which isn't a round as recorded or a later closing.`;
    if (!Array.isArray(lots) || lots.length === 0 || !lots.every((l) => typeof l === "string")) return shape;
    const known = purchaseLots(event);
    const other = (lots as string[]).find((l) => !known.includes(l));
    if (other !== undefined) return `Its amounts worked out on import name ${other}, which isn't the lot of a purchase in event ${id}.`;
    const twice = (lots as string[]).find((l, i) => lots.indexOf(l) !== i);
    if (twice !== undefined) return `Its amounts worked out on import list ${twice} twice in event ${id}.`;
  }
  return value as Record<string, string[]>;
}
