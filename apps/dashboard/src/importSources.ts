// What the import review shows, whichever format was opened (O13, 06g): an OCF export's or an OCX workbook's report,
// its questions, how its answers fill the cap table in, and the summary to share. Since 12d1 an OCF export's history
// too (P20): the same for opening it with its history, or why it can only be opened as a cap table.

import type { CapTableImport } from "spillpoint";

import { dateText, pageDates, withoutCodes } from "./format.ts";
import type { OcfAnswer } from "./ocfExport.ts";
import { cannotHold, historyLine, historyLines, historyQuestions, historyRecord } from "./ocfHistory.ts";
import type { ReviewLine } from "./ocfHistory.ts";
import { Package, filled, questions, reportLines, typeName } from "./ocfImport.ts";
import type { History, Imported, Question } from "./ocfImport.ts";
import { summaryLines } from "./ocfSummary.ts";
import { ocxCountName, ocxFilled, ocxQuestions, ocxReportLines, workbookName } from "./ocxImport.ts";
import type { OcxImported } from "./ocxImport.ts";
import { atUseLines, ocxShareLines } from "./ocxSummary.ts";
import type { AtUse } from "./ocxSummary.ts";
import type { Rounds } from "./rounds.ts";

type Json = Record<string, unknown>;

/** An OCF export opened with its history (P20): what the review says of it, asks, and opens. */
export interface HistorySource {
  /** "This export has its history: 22 events, from Jan 15, 2021 to Mar 1, 2025." */
  line: string;
  lines: ReviewLine[];
  report: Pick<CapTableImport["report"], "read" | "not_needed">;
  questions: Question[];
  /** Why a round on the Ledger can't hold what was answered, in words; null when it can (12g). */
  cannotHold: (answers: Record<string, string>) => string | null;
  /** The record it opens as, once each question is answered. */
  record: (answers: Record<string, string>) => Rounds;
  /** What the package says that an export to OCF asks and the record has no field for, kept in the file (12d2; C13). */
  ocfAnswers: OcfAnswer[];
}

export interface ImportSource {
  /** "OCF" or "OCX": what the review calls the format, where it says what the format leaves open. */
  format: "OCF" | "OCX";
  /** What the import is called: the company OCF names, or the workbook's file name. */
  name: string;
  /** What was opened: a file's name, or how many files. */
  from: string;
  result: CapTableImport;
  /** OCF's files that weren't JSON, so weren't read. */
  skipped: string[];
  lines: string[];
  countName: (key: string) => string;
  questions: Question[];
  filled: (answers: Record<string, string>) => Json;
  /** The export's history, when it can be opened with it: an OCF export's (12d1). */
  history?: HistorySource;
  /** Why the export opens only as a cap table, when its history can't be read: the review's first line. */
  historyRefused?: string;
  /** The summary to share (O15), with how Use stopped, when it did. */
  share: (atUse?: AtUse) => string[];
}

export function ocfSource(imported: Extract<Imported, { ok: true }>, engineVersion: string): ImportSource {
  const pkg = new Package(imported.files);
  return {
    format: "OCF",
    name: pkg.issuer,
    from: imported.source,
    result: imported.result,
    skipped: imported.skipped,
    lines: reportLines(imported.result, pkg),
    countName: typeName,
    questions: questions(imported.result, pkg),
    filled: (answers) => filled(imported.result, answers),
    ...historyOf(imported.history, imported.result, pkg),
    share: (atUse) => [...summaryLines(imported, engineVersion), ...atUseLines(atUse)],
  };
}

/** P20: opened with its history, or as a cap table with why. One with no events has no history, and nothing to say about it. */
function historyOf(history: History, table: CapTableImport, pkg: Package): Pick<ImportSource, "history" | "historyRefused"> {
  if (!history.ok) {
    const opened = `Opened as a cap table as of ${dateText(table.as_of)}.`;
    if ("refusal" in history) {
      const why = pageDates(withoutCodes(history.refusal.message));
      return { historyRefused: `${opened} Its history can't be read as events: ${why}${why.endsWith(".") ? "" : "."}` };
    }
    return { historyRefused: `${opened} Its history couldn't be read: something went wrong in spillpoint, not in the export. The summary to share, below, says what, for a bug report.` };
  }
  const { result } = history;
  const line = historyLine(result);
  if (!line) return {};
  return {
    history: {
      line,
      lines: historyLines(result, table, pkg),
      report: result.report,
      questions: historyQuestions(result, pkg),
      cannotHold: (answers) => cannotHold(result, answers, pkg),
      record: (answers) => historyRecord(result, answers, pkg),
      ocfAnswers: result.export_answers.map(({ file, id, field, value }) => ({ file, id, field, value })),
    },
  };
}

export function ocxSource(imported: Extract<OcxImported, { ok: true }>, engineVersion: string): ImportSource {
  const asked = ocxQuestions(imported.result, imported.workbook);
  return {
    format: "OCX",
    name: workbookName(imported.source),
    from: imported.source,
    result: imported.result,
    skipped: [],
    lines: ocxReportLines(imported.result, imported.workbook),
    countName: ocxCountName,
    questions: asked,
    filled: (answers) => ocxFilled(imported.result, asked, answers),
    share: (atUse) => ocxShareLines(imported, engineVersion, atUse),
  };
}
