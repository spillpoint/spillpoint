// spillpoint: who gets what at every exit value, with every breakpoint
// explained in plain English.
//
//   const exit = readExit(json);                         // check the input
//   // or readInputs({ holders, events, exit }) to build the cap table from rounds
//   const table = prepare(exit.capTable);
//   const { answers } = solve(table, new D("20000000"));  // who converts, who gets what
//   const breakpoints = findBreakpoints(table, exit.range);
//
// Everything runs locally: no I/O, no network. Modeling choices are listed in
// docs/ASSUMPTIONS.md; the charter and the signed documents govern, not this.

// Numbers: 40-digit decimals (ASSUMPTIONS E14).
export { D, parseExact, toCents } from "./decimal.ts";

// What the engine refuses, and why.
export { HistoryRefusal, ImportRefusal, InputError, LedgerRefusal, NoAnswerError, UnsupportedTermError } from "./errors.ts";

// Reading an exit input in the case-file format (ASSUMPTIONS C1–C4, C12).
export { readCapTable, readExit } from "./input.ts";
// Reading a whole input: holders, events and an exit on the cap table after one of them (C2).
export { readInputs } from "./case.ts";
export type { CapTableResolver } from "./input.ts";
export type * from "./model.ts";

// The waterfall for given decisions, the decisions themselves, and the breakpoints.
export { payout, prepare } from "./waterfall.ts";
export type { CarveOutHere, Decisions, NoteHere, Payout, PayoutLine, PreparedCapTable, SafeHere, SeriesHere, TierPayment } from "./waterfall.ts";
export { solve } from "./decisions.ts";
export type { Answer, Solution } from "./decisions.ts";
export { findBreakpoints } from "./breakpoints.ts";
export { paySchedule } from "./payments.ts";
export type { PaymentTake } from "./payments.ts";

// Reading an Open Cap Format package into a cap table (M6, ASSUMPTIONS O1–O12), with its issue order (O14).
export { readOcf } from "./ocf.ts";
export type { OcfFile } from "./ocf.ts";
// Reading an Open Cap Format package with its history, as a ledger (12c1, O22–O28): each transaction a dated event.
export { readOcfLedger } from "./ocf-history-import.ts";
export type { OcfLedgerImport } from "./ocf-history-import.ts";
export type { OcfLedgerSource } from "./ocf-history.ts";
export type { HistoryTerm } from "./stable-names.ts";
// What an import gives, whichever format it read (0.6.0; the naming review's item 7).
export type { CapTableImport, ImportBlank, ImportNote, ImportReport } from "./imports.ts";
// Reading an OCX workbook, the Open Cap Table Coalition's Excel layout, into a cap table (0.6.0, OX1–OX14), as the
// page reads it from an .xlsx.
export { readOcx } from "./ocx-reader.ts";
export type { OcxCell, OcxSheet, OcxWorkbook } from "./ocx.ts";

// Building cap tables from a company's rounds (M4).
export { buildCapTables } from "./rounds.ts";
export type {
  AntiDilutionAdjustment, AntiDilutionPiece, CapTableAfterEvent, EventDetails, NoteConversion, PayToPlay, PayToPlayHolder, PayToPlaySeries, ProRata, RoundDetails,
  SafeConversion,
} from "./rounds.ts";
// A company's ledger (2.0, L1–L22): its papers as dated events, the cap table after each, what each moved, and
// what's worth checking; and the cap table as of a date.
export { buildLedger, ledgerAsOf, workOutRecordedRound } from "./ledger.ts";
export type { WorkedOutRound } from "./ledger-check.ts";
export type { LedgerAsOf, LedgerDetails, LedgerMovement, LedgerTable, LedgerWarning, LotMovement, NoteMovement, SafeMovement } from "./ledger.ts";
export type { LedgerWarningCode } from "./stable-names.ts";
// The ledger as of a date, written as an Open Cap Format package (11m, O16–O21).
export { writeOcf } from "./ocf-write.ts";
export type { OcfBlank, OcfExport, OcfExportNote, OcfFill, OcfWrittenFile, WriteOcfOptions } from "./ocf-write.ts";
export type { OcfExportNoteCode } from "./stable-names.ts";
export type { Breakpoint } from "./breakpoints.ts";
export type { Reason, ReasonCode } from "./reasons.ts";
