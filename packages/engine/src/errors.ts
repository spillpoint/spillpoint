// The ways the engine says no to an input.

import type { UnsupportedTerm } from "./stable-names.ts";

/** The input is malformed: a missing field, an unknown holder, a bad number. */
export class InputError extends Error {
  override name = "InputError";
  readonly path: string;

  constructor(path: string, detail: string) {
    super(`${path}: ${detail}`);
    this.path = path;
  }
}

/**
 * The engine couldn't settle on an answer at an exit value: option exercise
 * didn't settle, solving from one end went round in a circle (E15), or a
 * conversion group's vote had no single comparison (E17). The engine stops
 * rather than guessing.
 */
export class NoAnswerError extends Error {
  override name = "NoAnswerError";
}

/**
 * A cap table export an importer won't read: an Open Cap Format package
 * (O1–O12) or an OCX workbook (0.6.0). "unsupported": valid in its format, but
 * spillpoint doesn't model it, so reading it would change payouts without
 * saying so. "malformed": the files disagree with each other or with their
 * format, so there's no single cap table to build. The term names the problem;
 * the subject is what it's about (for OCF, the object id, file name or
 * version), and `format` says which importer refused. One class for both
 * imports, so a page catches one (the naming review's item 7): readOcf and
 * readOcx both throw it, since 0.7.0 under no other name.
 */
export class ImportRefusal extends Error {
  override name = "ImportRefusal";
  readonly format: "ocf" | "ocx";
  readonly kind: "unsupported" | "malformed";
  readonly term: string;
  readonly subject: string;

  constructor(format: "ocf" | "ocx", kind: "unsupported" | "malformed", term: string, subject: string, message: string) {
    super(message);
    this.format = format;
    this.kind = kind;
    this.term = term;
    this.subject = subject;
  }
}

/**
 * A ledger the engine won't build (L1, 2.0): one event leaves no cap table, as dates out of order, more exercised,
 * cancelled, transferred or repurchased than there is, or a lot, SAFE, note or holder that doesn't exist. It names the
 * event, by its id, and the field there (null when the refusal is about the event as a whole), and its message is the
 * engine's words for it, ending with the rule (`ledger-02-refused`). What still leaves a cap table is never refused:
 * it's a warning on the event instead (L15).
 */
export class LedgerRefusal extends Error {
  override name = "LedgerRefusal";
  readonly event: string;
  readonly field: string | null;
  readonly path: string;

  constructor(event: string, field: string | null, path: string, message: string) {
    super(message);
    this.event = event;
    this.field = field;
    this.path = path;
  }
}

/**
 * An OCF package whose history spillpoint's ledger can't hold (O27, 12c1): `readOcfLedger` reads a package `readOcf`
 * reads, but this transaction is something the ledger has no event for, or reading it would be a guess. It names the
 * first such thing by date, in the history's order (O26): its `term`, the OCF `transaction` by its id (a plan's id for
 * a second plan, a Financing's for a round it can't place), and its `date`. Its message names the transaction and the
 * rule. The package still reads as a starting table, with `readOcf`. Where the package itself leaves out or gets wrong
 * something the ledger needs, and `readOcf` doesn't, it's an `ImportRefusal` instead (12g).
 */
export class HistoryRefusal extends Error {
  override name = "HistoryRefusal";
  readonly term: string;
  readonly transaction: string;
  readonly date: string;

  constructor(term: string, transaction: string, date: string, message: string) {
    super(message);
    this.term = term;
    this.transaction = transaction;
    this.date = date;
  }
}

/**
 * The input uses a term the engine doesn't model. It is refused, never
 * skipped: ignoring a warrant or a dividend would give a wrong answer that
 * looks right. The message says what isn't modeled, not when it might be:
 * since 0.6.0 a refusal carries no milestone (the 0.2.0 deprecation).
 */
export class UnsupportedTermError extends Error {
  override name = "UnsupportedTermError";
  readonly term: string;
  readonly path: string;

  constructor(term: string, path: string, what: string) {
    super(`${path}: ${what}. The engine doesn't model this, so it refuses the input rather than ignoring the term.`);
    this.term = term;
    this.path = path;
  }
}

/** The engine's own way to raise one: only with a term the stable list has (item 17). Internal. */
export function unsupportedTerm(term: UnsupportedTerm, path: string, what: string): UnsupportedTermError {
  return new UnsupportedTermError(term, path, what);
}
