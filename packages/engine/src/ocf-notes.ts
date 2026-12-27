// The import report's notes (O10): one line for each choice an import makes,
// by code, about a subject (an object id or file name) and sometimes a field.

import type { ImportNote } from "./imports.ts";
import type { ImportNoteCode } from "./stable-names.ts";

export class Notes {
  private readonly lines: ImportNote[] = [];
  private readonly seen = new Set<string>();

  /** Adds a note once: a class whose conversion is adjusted still gets one rounding line. */
  add(code: ImportNoteCode, subject?: string, field?: string, transaction?: string): void {
    const key = `${code}\u0000${subject ?? ""}\u0000${field ?? ""}\u0000${transaction ?? ""}`;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.lines.push({ code, ...(subject === undefined ? {} : { subject }), ...(field === undefined ? {} : { field }), ...(transaction === undefined ? {} : { transaction }) });
  }

  list(): ImportNote[] {
    return [...this.lines];
  }
}
