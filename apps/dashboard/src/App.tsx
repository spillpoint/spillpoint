// The dashboard: the founder view, the exit value, the payoff curves, who
// gets what, what each payment pays when the price is paid over time (M5l),
// and the breakpoints, on one tab; the cap table editor on the
// second; and the rounds that built the cap table, if it was built from them,
// on the third (M4i), where a round modeled on a cap table entered directly or
// imported says what its SAFEs and notes convert into (11c2). It starts from
// an example, a blank table or a saved
// file (M3 plan, answers 2 and 4), or from a cap table export (M6, 06g), its
// own way in at the top since 10l; it saves to a file, and nothing is kept
// anywhere else.
//
// The record and Modeling are held apart (11j1a; notes/plan-2.0.md, "Changed
// before 11j"). The record is what happened: the company's events, or a cap
// table entered directly or imported. Modeling's trial rounds are a company of
// their own on the record's cap table where Modeling starts, and nothing done
// to them changes the record. Since 11j1b they're the page's two parts
// (notes/plan-2.0.md, section 3): "Cap table", whose Ledger holds the record,
// and "Modeling", whose Rounds tab holds the trial rounds and whose Payouts tab
// holds the payouts and the sale's terms. A file opens where it was saved, an
// earlier one on Modeling, Payouts, as it always has.

import { useEffect, useMemo, useRef, useState } from "react";
import type React from "react";
import { D, InputError, LedgerRefusal, buildCapTables, buildLedger, parseExact, solve, workOutRecordedRound } from "spillpoint";
import type { CapTable, LedgerTable as LedgerTableT, WorkedOutRound } from "spillpoint";
import build from "virtual:build";
import examples from "virtual:examples";

import { FORM_URL, HEADER, REPO_URL, SIGN_UP } from "../../site/links.ts";

import { BreakpointList } from "./BreakpointList.tsx";
import { CapTableEditor, SaleTerms } from "./CapTableEditor.tsx";
import type { DraftError } from "./CapTableEditor.tsx";
import { ExitSlider } from "./ExitSlider.tsx";
import { FounderView } from "./FounderView.tsx";
import { PayoffChart } from "./PayoffChart.tsx";
import { PaymentsView } from "./PaymentsView.tsx";
import { PayoutTable } from "./PayoutTable.tsx";
import { RoundsView, classesOf } from "./RoundsView.tsx";
import { outstandingWords } from "./conversions.ts";
import { useAnalysis } from "./analysis.ts";
import { defaultHolder } from "./capTable.ts";
import { changeAt, nodeAt, seriesNodes } from "./curves.ts";
import { NotShownYet, buildExit, carryExitTerms, checkBuilt, fieldId, scratchDraft, withoutStock } from "./draft.ts";
import type { Built, Checked, Draft } from "./draft.ts";
import { PAYOUTS, fileName, fileText, readFile, tableOf } from "./file.ts";
import type { PartId, TabId, Where } from "./file.ts";
import { EXPORT_LINE, EXPORT_LINE_SHORT, PAPERS_LINE, PAPERS_LINE_SHORT } from "./firstVisit.ts";
import { ImportReview } from "./ImportReview.tsx";
import { LeftFields } from "./fields.tsx";
import { LedgerTable } from "./LedgerTable.tsx";
import { WorthChecking, refusedEvent } from "./WorthChecking.tsx";
import { SETUP_START, Setup } from "./Setup.tsx";
import type { SetupState } from "./Setup.tsx";
import { paperFieldId } from "./RecordCards.tsx";
import { companyPapersFor, firstPlanAt, missingPapers, papersFor } from "./papers.ts";
import { ModelingStart } from "./ModelingStart.tsx";
import { recordBase, startsAfter, tableRecord, trialsDraft } from "./modeling.ts";
import { CapTableAsOf, isDate, today } from "./CapTableAsOf.tsx";
import { OcfExportPanel } from "./OcfExport.tsx";
import { answersToKeep, packageOf, zipName, zipOf } from "./ocfExport.ts";
import type { OcfAnswer } from "./ocfExport.ts";
import type { AsOfProblem } from "./CapTableAsOf.tsx";
import { asOfCsv, asOfView, csvName, slugOf } from "./asOfTable.ts";
import { Holders } from "./Holders.tsx";
import { historyCsv, holderHistories, possessive } from "./holders.ts";
import type { HolderHistory } from "./holders.ts";
import type { ImportUse } from "./ImportReview.tsx";
import { ocfSource, ocxSource } from "./importSources.ts";
import type { ImportSource } from "./importSources.ts";
import { importOcf } from "./ocfImport.ts";
import { summaryLines } from "./ocfSummary.ts";
import { importOcx, isWorkbook } from "./ocxImport.ts";
import { ocxShareLines } from "./ocxSummary.ts";
import { paid } from "./paid.ts";
import { ShareSummary } from "./ShareSummary.tsx";
import { dollarsAndCents, parseDollars, shortDollars, withoutCodes } from "./format.ts";
import { saleLimitText } from "./saleLimits.ts";
import { dateText, eventViews, exampleContents, fromRecord, fromRounds, hasStock, lastOnOrBefore, ledgerInput, recordAsOf, recordTables, refusalKey, stockIssuedIn } from "./rounds.ts";
import type { FromRecord, FromRounds, RecordTables, Rounds, TableAfter } from "./rounds.ts";
import { addEvent, blankRounds, blanksText, buildRounds, draftFromRounds, draftTitle, eventFieldId, eventTitle, locate, namingEvents, onlyBlanks, otherBlanks, removeEvent, startingRounds, titlesOf, warningFieldId, withStart } from "./roundsDraft.ts";
import { finishList } from "./blankNames.ts";
import { recordFromTrial } from "./recordTrial.ts";
import type { EventType, Origin, RoundsDraft, RoundsProblem } from "./roundsDraft.ts";

const SCRATCH = "scratch";
const SCRATCH_ROUNDS = "scratch-rounds";
const FILE = "file";
/** A cap table imported from an Open Cap Format export (M6). */
const IMPORTED = "imported";
/** "Start from your company's papers" (11k1): a record with nothing in it yet, and the guided setup open on the Ledger. */
const PAPERS = "papers";

/** Where a cap table starts: an example from cases/, a blank table, or a file. */
interface Start {
  id: string;
  label: string;
  fictional: boolean;
  draft: Draft;
  /** What it's called, and so what its file is called when saved. */
  name: string;
  defaultExitValue: string;
  /** The holder it opens on, by id; otherwise the largest common holder. */
  you?: string;
  /** The record, when it's the company's events (M4i; 11j1a): its `after` is the event Modeling starts after. */
  rounds: Rounds | null;
  /** Modeling's trial rounds on the record, as a file saved them (11j1a). */
  trials?: Rounds | null;
  /** An import's date and issue order, kept for "Add a round". */
  origin?: Origin;
  /** Where it opens: a file where it was saved; otherwise Modeling, Payouts (11j1b). */
  where?: Where;
  /** 11k1: opens with the guided setup, "Start from your company's papers". */
  setup?: boolean;
  /** 11n: the answers an export to OCF asked for, kept in the file. */
  ocfAnswers?: OcfAnswer[];
}

function startFrom(id: string): Start {
  const example = examples.find((e) => e.id === id);
  if (id === PAPERS) {
    // 11k1: an empty record, no company, holders or events yet, filled in from the papers. Nothing to pay out until stock is.
    const draft = withoutStock(scratchDraft());
    const rounds: Rounds = { holders: [], events: [], after: "" };
    return { id, label: "Your company, from its papers", fictional: false, draft, name: "My company", defaultExitValue: "50000000", rounds, where: LEDGER, setup: true };
  }
  if (id === SCRATCH_ROUNDS) {
    // One founder with all the common stock, as one event to build on (M4k).
    const rounds = blankRounds();
    const built = fromRecord(rounds, ["0", "100000000"]);
    if (!built.ok) throw built.error;
    // 11l3, item 16: a blank start opens where it's entered, the Ledger, not on a placeholder's payouts.
    return { id, label: "Your own company", fictional: false, draft: built.draft, name: "My company", defaultExitValue: "50000000", rounds, where: LEDGER };
  }
  if (!example) {
    return { id: SCRATCH, label: "Your own cap table, started blank", fictional: false, draft: scratchDraft(), name: "My cap table", defaultExitValue: "50000000", rounds: null, where: LEDGER };
  }
  return {
    id,
    label: example.label,
    fictional: example.fictional,
    ...exampleContents(example),
    name: `${example.label}${example.fictional ? " (fictional)" : ""}`,
    defaultExitValue: example.defaultExitValue,
  };
}

/** A file without a saved view starts halfway up its range. */
function middleOf(range: [string, string]): string {
  // The range as the page shows it, "$300,000,000" (11l3, item 5), or as a file gives it.
  const [lo, hi] = range.map((v, i) => parseDollars(v) ?? parseExact(v, `range[${i}]`));
  return lo!.plus(hi!).div(2).toSignificantDigits(3, D.ROUND_HALF_UP).toFixed();
}

/**
 * The cap table being worked on, from where it started, and where you're
 * looking at it: the holder you are and the exit value, which a save keeps.
 * A new one remounts the workspace. The record and Modeling's trial rounds
 * are held apart (11j1a).
 */
interface Session {
  start: Start;
  n: number;
  /**
   * The cap table the payouts use, with the sale's terms: after the last trial round, or else the record's where
   * Modeling starts, or the cap table entered directly.
   */
  draft: Draft;
  name: string;
  /** The holder you are, by editor key; null for the largest common holder. */
  youKey: string | null;
  /** The exit value as chosen; it's kept inside the range when shown. */
  exitValue: D;
  /**
   * The record as typed (M4j), when it's the company's events, until someone edits the table directly. Its `after` is
   * the event Modeling starts after. Null when the record is a cap table entered directly or imported: `draft`'s, or
   * the trial rounds' starting table.
   */
  record: RoundsDraft | null;
  /** The last record the engine built: what the Rounds tab shows and a save keeps. */
  recordGood: Rounds | null;
  /** The engine's objection to the record as typed, if it has one. */
  recordProblem: RoundsProblem | null;
  /**
   * Modeling's trial rounds as typed (11j1a), a company of their own: the record's cap table where Modeling starts,
   * then the trial rounds. Null when there are none. Nothing in them is ever written into the record.
   */
  trials: RoundsDraft | null;
  /** The last trial rounds the engine built. */
  trialsGood: Rounds | null;
  /** The engine's objection to the trial rounds as typed, if it has one. */
  trialsProblem: RoundsProblem | null;
  /** The import's date and issue order, while the record is still the cap table it gave. */
  origin: Origin | null;
  /** An event to open on the Rounds tab as the workspace starts, by key: the round an import was used to add. */
  opening: string | null;
  /** The part and tab you're on (11j1b), which a save keeps. */
  where: Where;
  /**
   * 11l3, item 6: the ledger's refusal the record opened with, an earlier file's rounds dated out of order say (11j2a),
   * by `refusalKey`. Only it pays out on the rounds as before; a refusal an edit causes is that edit's problem.
   */
  fileRefusal: string | null;
  /** 11n: the answers to what an export to OCF asks that have no home in the record, which a save keeps (C13). */
  ocfAnswers: OcfAnswer[];
}

/** The refusal a record opens with, if the ledger won't read it (11j2a), by `refusalKey`. */
function openedRefusal(rounds: Rounds | null): string | null {
  if (!rounds) return null;
  try {
    const refusal = recordTables(rounds).refusal;
    return refusal ? refusalKey(rounds, refusal) : null;
  } catch {
    return null;
  }
}

function newSession(start: Start, n: number): Session {
  // You start as the holder a saved view names, or else whoever holds the most common stock; edits don't move you.
  const built = buildExit(start.draft);
  const checked = checkBuilt(built);
  const you = start.you ?? (checked.ok ? defaultHolder(checked.exit.capTable) : undefined);
  const youKey = [...built.holderIds].find(([, id]) => id === you)?.[0] ?? null;
  return {
    start, n, draft: start.draft, name: start.name, youKey, exitValue: new D(start.defaultExitValue),
    record: start.rounds ? draftFromRounds(start.rounds) : null, recordGood: start.rounds, recordProblem: null,
    trials: start.trials ? draftFromRounds(start.trials) : null, trialsGood: start.trials ?? null, trialsProblem: null,
    origin: start.origin ?? null,
    opening: null,
    where: start.where ?? PAYOUTS,
    fileRefusal: openedRefusal(start.rounds),
    ocfAnswers: start.ocfAnswers ?? [],
  };
}

type Made = { ok: true; first: RoundsDraft; next: RoundsDraft; key: string } | { ok: false; message: string };

/**
 * "Add a round": trial rounds started on a cap table (R31), the table on its own and with a new priced round after it,
 * whose key is given. Or why the table can't start them yet.
 */
function roundOn(first: RoundsDraft, range: Draft["range"], type: EventType = "priced_round"): Made {
  const result = fromRounds(buildRounds(first), range);
  if (!result.ok) return { ok: false, message: result.message };
  const next = addEvent(first, type, result.tables.at(-1)!.capTable);
  return { ok: true, first, next, key: next.events.at(-1)!.key };
}

/**
 * Modeling's trial rounds on a record built from events, starting from its cap table after the event Modeling starts
 * after (11j1a): none yet, for "Add a round", or the ones there are, built again on a new table. Or why they can't be.
 */
function onRecord(record: Rounds, trials: RoundsDraft | null): { ok: true; trials: RoundsDraft } | { ok: false; message: string } {
  const base = recordBase(record);
  if ("problem" in base) return { ok: false, message: base.problem };
  try {
    return { ok: true, trials: trialsDraft(base, trials) };
  } catch (e) {
    if (e instanceof NotShownYet) return { ok: false, message: e.message };
    throw e;
  }
}

/**
 * The engine's objection to rounds as typed, where it belongs. A blank field: every other blank too, all at once, in any
 * event (11l3, item 2), and a refusal of their event as a whole behind them, said first (item 10). `build` is how
 * they're built: the record by the engine's ledger, trial rounds as rounds (11j2a).
 */
function problemIn(
  next: RoundsDraft, rounds: Rounds, range: Draft["range"], result: Extract<FromRounds, { ok: false }>, build: (r: Rounds, range: Draft["range"]) => FromRounds | FromRecord = fromRounds,
): RoundsProblem {
  const path = (result.error as { path?: string }).path ?? "";
  const problem = locate(next, path, result.message);
  if (!problem.blank) return problem;
  // 11n2, item 3: blanks the page lists itself, as a plan's reserve with no plan has them.
  if (problem.blanks) return problem;
  const ask = (r: Rounds) => {
    const again = build(r, range);
    return again.ok ? null : { path: (again.error as { path?: string }).path ?? "", message: again.message, refusal: again.error instanceof LedgerRefusal };
  };
  const first = { event: problem.event, fields: problem.fields, name: problem.name ?? null };
  const { blanks, then } = otherBlanks(next, rounds, problem, path, ask);
  return then ? { ...then, blanks: [first, ...blanks] } : { ...problem, blanks: [first, ...blanks] };
}

/** The payouts on a new cap table: the sale's terms and the range stay as typed (M5 plan, item 13), and you stay the same holder. */
function paidOn(s: Session, table: Draft): Pick<Session, "draft" | "youKey"> {
  const draft = { ...carryExitTerms(s.draft, table), range: s.draft.range };
  const id = s.youKey !== null ? buildExit(s.draft).holderIds.get(s.youKey) : undefined;
  const youKey = id ? ([...buildExit(draft).holderIds].find(([, v]) => v === id)?.[0] ?? null) : s.youKey;
  return { draft, youKey };
}

/**
 * An edit to the trial rounds: the engine builds them again. If it accepts them, the payouts use the cap table after
 * the one chosen, the last unless someone picks another; if not, its message is kept to show, and the payouts stay on
 * the last trial rounds it accepted.
 */
function withTrials(s: Session, next: RoundsDraft): Session {
  const rounds = buildRounds(next);
  const result = fromRounds(rounds, s.draft.range);
  if (!result.ok) return { ...s, trials: next, trialsProblem: problemIn(next, rounds, s.draft.range, result) };
  return { ...s, trials: next, trialsGood: rounds, trialsProblem: null, ...paidOn(s, result.draft) };
}

/**
 * An edit to the record: the engine builds it again. Without trial rounds, the payouts use its cap table after the
 * event Modeling starts after. With them, they start from that table, and are built again on it. The trial rounds
 * never change the record; the record changes what they start from.
 */
function withRecord(s: Session, next: RoundsDraft): Session {
  const rounds = buildRounds(next);
  // 11k1: a record with no stock issued yet, an empty one included, is kept as it is, with nothing to pay out until
  // stock is. One the engine refuses goes on, to be said where it's refused.
  let issued = true;
  try {
    issued = stockIssuedIn(rounds);
  } catch (e) {
    if (!(e instanceof InputError || e instanceof LedgerRefusal)) throw e;
  }
  if (!issued) return { ...s, record: next, recordGood: rounds, recordProblem: null, draft: withoutStock(s.draft) };
  // 11l3, item 6: only the refusal the record opened with pays out on the rounds as before; any other is this edit's.
  const fallback = (e: Error) => s.fileRefusal !== null && refusalKey(rounds, e) === s.fileRefusal;
  const build = (r: Rounds, range: Draft["range"]) => fromRecord(r, range, {}, fallback);
  const result = build(rounds, s.draft.range);
  if (!result.ok) return { ...s, record: next, recordProblem: problemIn(next, rounds, s.draft.range, result, build) };
  const kept = { ...s, record: next, recordGood: rounds, recordProblem: null };
  if (!s.trials) return { ...kept, ...paidOn(s, result.draft) };
  const on = onRecord(rounds, s.trials);
  if (!on.ok) return { ...kept, trialsProblem: { message: on.message, event: null, fields: [] } };
  return withTrials(kept, on.trials);
}

/**
 * Modeling without its trial events (11c2): the payouts on the record's own table, where Modeling starts, or the cap
 * table entered directly or imported that the trial events started from. Null when the record has no table built yet.
 */
function withoutTrials(s: Session): Session | null {
  if (!s.trials) return s;
  const table = s.record ? (s.recordGood ? fromRecord(s.recordGood, s.draft.range) : null) : null;
  const draft = s.record ? (table?.ok ? table.draft : null) : s.trials.start;
  if (!draft) return null;
  return { ...s, trials: null, trialsGood: null, trialsProblem: null, ...paidOn(s, draft) };
}

/** Where a record with nothing to pay out yet opens (11k1): Cap table, Ledger, where it's entered. */
const LEDGER: Where = { part: "cap_table", tab: "ledger" };

/** Whether a record issues stock (11k1), its engine refusal counted as stock, to be said where it's refused. */
function recordHasStock(record: Rounds): boolean {
  try {
    return stockIssuedIn(record);
  } catch (e) {
    if (e instanceof InputError || e instanceof LedgerRefusal) return true;
    throw e;
  }
}

/** The holder you are, by id in this cap table: the one chosen, or else whoever holds the most common stock. */
function youIn(built: Built, capTable: CapTable, youKey: string | null): string {
  return (youKey !== null ? built.holderIds.get(youKey) : undefined) ?? defaultHolder(capTable);
}

/** The exit value, kept inside the range even when an edit narrows it. */
const insideRange = (x: D, [lo, hi]: readonly [D, D]) => D.min(hi, D.max(lo, x));

/** What a file action said; a refused import also offers its summary to share (O15). */
type FileStatus = { kind: "done" | "problem"; text: string; share?: string[] } | null;

/** Saving means downloading the file; nothing leaves the computer, and the link is let go straight after. */
function download(name: string, content: string | Uint8Array<ArrayBuffer>, type = "application/json") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A phone's width, the stylesheet's own (under 640px): where the page lays out for one (11l3 review, item 2). */
const NARROW = "(max-width: 640px)";

/** Whether the window is a phone's width, kept as it changes. Without matchMedia, as in the tests' simulated browser, it isn't. */
function useNarrow(): boolean {
  const supported = typeof window !== "undefined" && typeof window.matchMedia === "function";
  const [narrow, setNarrow] = useState(() => supported && window.matchMedia(NARROW).matches);
  useEffect(() => {
    if (!supported) return;
    const query = window.matchMedia(NARROW);
    const changed = () => setNarrow(query.matches);
    query.addEventListener("change", changed);
    return () => query.removeEventListener("change", changed);
  }, [supported]);
  return narrow;
}

/** Leaving or reloading the page with unsaved changes asks first (M3 plan, answer 4). */
function useUnsavedWarning(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Older browsers ask only when this is set.
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);
}

export function App() {
  const [session, setSession] = useState(() => newSession(startFrom(examples[0]!.id), 0));
  // Edited: changed since it started. Unsaved: changed since it started or was last saved.
  const [edited, setEdited] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [fileStatus, setFileStatus] = useState<FileStatus>(null);
  // An import being reviewed, OCF or OCX: its report and questions come before its cap table is used (M6 plan, answer 9).
  const [importing, setImporting] = useState<{ source: ImportSource; n: number } | null>(null);
  /** Each export opened has a review of its own: one opened over another's starts afresh, with none of its choices or answers (12d1). */
  const reviewImport = (source: ImportSource) => setImporting((was) => ({ source, n: (was?.n ?? 0) + 1 }));
  useUnsavedWarning(unsaved);
  // 11l3 review, item 2: on a phone, the start buttons' lines are shorter and, on Payouts, the notice follows the payouts card.
  const narrow = useNarrow();
  const noticeBelow = narrow && !importing && session.where.tab === "payouts";

  const built = useMemo(() => buildExit(session.draft), [session.draft]);
  const checked = useMemo(() => checkBuilt(built), [built]);

  const edit = () => {
    setEdited(true);
    setUnsaved(true);
    setFileStatus(null);
  };
  const change = (patch: Partial<Pick<Session, "draft" | "name">>) => {
    setSession((s) => ({ ...s, ...patch }));
    edit();
  };
  const changeRecord = (next: RoundsDraft) => {
    setSession((s) => withRecord(s, next));
    edit();
  };
  const changeTrials = (next: RoundsDraft) => {
    setSession((s) => withTrials(s, next));
    edit();
  };
  const begin = (start: Start, status: FileStatus) => {
    setImporting(null);
    setSession((s) => newSession(start, s.n + 1));
    setEdited(false);
    setUnsaved(false);
    setFileStatus(status);
  };
  const okToLose = (what: string) => !unsaved || window.confirm(`${what}? Your unsaved changes to this cap table will be lost.`);

  // The cap table after each event, for the Rounds tab, from the last record and trial rounds the engine built.
  const record = session.record;
  const recordGood = session.recordGood;
  // The record's tables are the engine's ledger's (11j2a), with what's worth checking; an earlier file's rounds it won't
  // read are buildCapTables', with the ledger's refusal kept to show.
  const recordBuilt = useMemo(() => (recordGood ? recordTables(recordGood) : null), [recordGood]);
  const recordEvents = useMemo(() => (recordGood && recordBuilt ? eventViews(recordGood, recordBuilt.tables) : null), [recordGood, recordBuilt]);
  const trials = session.trials;
  const trialsGood = session.trialsGood;
  const trialsTables = useMemo(() => (trialsGood ? buildCapTables({ holders: trialsGood.holders, events: trialsGood.events }) : null), [trialsGood]);
  const trialsEvents = useMemo(() => (trialsGood && trialsTables ? eventViews(trialsGood, trialsTables) : null), [trialsGood, trialsTables]);
  /**
   * The record for the Table (11l1): a company's events as last built; or a cap table entered directly or imported,
   * its one event the table itself, with trial rounds on it their starting table (R31), as a save keeps it (C17).
   */
  const asOfRecord = useMemo((): AsOfRecord | null => {
    if (recordGood) return { rounds: recordGood, direct: null };
    const imported = session.origin !== null;
    if (trialsGood) return { rounds: tableOf(trialsGood), direct: { imported } };
    return checked.ok ? { rounds: tableRecord(built.json.cap_table as Record<string, unknown>, session.origin), direct: { imported } } : null;
  }, [recordGood, trialsGood, checked, built, session.origin]);
  /** "Model from this date" on the Table (11l1; answer 2 to 11j0): Modeling starts from the record as of it. */
  const modelFrom = (date: string) => {
    if (record) changeRecord({ ...record, asOf: date });
  };
  /**
   * Asks first, and says what goes (M4 plan, answer 9): the record's events go, and the trial rounds on them, and the
   * record's cap table where Modeling starts stays, never a trial round's (11j1a).
   */
  const editDirectly = () => {
    if (!record) return;
    const back = session.start.id === FILE ? "open the file again" : `start again from ${session.start.label}`;
    const used = record.events.find((e) => String(e.json.id) === (recordGood?.after ?? record.after));
    const title = used ? draftTitle(used.json) : "the last event";
    const tried = trials ? trials.events.length - 1 : 0;
    // R31: with a starting table on this tab, the table that stays is another one, where Modeling starts.
    const instead = record.start ? "you edit it here in place of the one the company starts from" : "you can edit it";
    const stays = tried
      ? `The record's cap table after ${title} stays exactly as it is, without the trial rounds, and ${instead}. `
      : record.start
        ? `The cap table the payouts use, after ${title}, stays exactly as it is now, and ${instead}. `
        : `The cap table itself stays exactly as it is now, and ${instead}. `;
    const dropped = tried ? `, and the ${tried === 1 ? "trial round" : `${tried} trial rounds`} on them` : "";
    const yes = window.confirm(
      `Edit the cap table directly? This drops the ${record.events.length} events that build it, and what each one worked out on the Ledger${dropped}. ` +
        `${stays}A save will keep the cap table, not the rounds. ` +
        `To get the rounds back, ${back}.`,
    );
    if (!yes) return;
    // The table left is no longer the import's, so its date and issue order go with the rounds.
    setSession((s) => {
      const table = s.trials && s.recordGood ? fromRecord(s.recordGood, s.draft.range) : null;
      const cleared = { ...s, origin: null, record: null, recordGood: null, recordProblem: null, trials: null, trialsGood: null, trialsProblem: null };
      return table?.ok ? { ...cleared, ...paidOn(s, table.draft) } : cleared;
    });
    edit();
  };
  /**
   * "Add a round" (R31; 0.5.0 plan, answer 8): Modeling's first trial round, opened on the Rounds tab. It starts from
   * the record's cap table: the record's events up to where Modeling starts, or the cap table entered directly or
   * imported (11j1a). Its key, or null, with the reason, if it can't start there yet.
   */
  const addRound = (type: EventType = "priced_round"): string | null => {
    if (session.trials) return null;
    let made: Made;
    if (session.record) {
      const on = session.recordGood ? onRecord(session.recordGood, null) : { ok: false as const, message: session.recordProblem?.message ?? "" };
      made = on.ok ? roundOn(on.trials, session.draft.range, type) : on;
    } else {
      made = roundOn(startingRounds(session.draft, session.origin), session.draft.range, type);
    }
    if (!made.ok) {
      setFileStatus({ kind: "problem", text: `${type === "priced_round" ? "A round" : "A trial event"} can't be added yet. ${made.message}` });
      return null;
    }
    // Built once on its own, so the payouts have the starting table while the new round's fields are blank.
    changeTrials(made.first);
    changeTrials(made.next);
    return made.key;
  };
  /**
   * Removing the last trial round (11c2): the payouts go back to the record's own, as they were before "Add a round".
   * A cap table entered directly or imported is the one the round started from, edits to it on the Ledger kept
   * (R31); a company's events pay out on their cap table where Modeling starts. The sale's terms and the range stay as
   * typed, an import's date and issue order with them, and you stay the same holder. The holders added for the trial
   * rounds go with them.
   */
  const backToTable = () => {
    setSession((s) => withoutTrials(s) ?? s);
    edit();
  };
  /**
   * "Record it from its papers" (11j2c2, P10): a trial event put on the record as its last event, every number blank
   * with the trial's beside it, and taken out of Modeling, which starts from the record, so it's never counted twice.
   * A cap table entered directly or imported becomes the record's starting table, the event after it (R31), its date
   * and issue order in the start. Its key on the Ledger and its title, or null if there's nothing to record.
   */
  const recordTrial = (key: string): { key: string; title: string } | null => {
    const s = session;
    if (!s.trials || !s.trials.events.some((e) => e.key === key && e.json.type !== "start")) return null;
    const record = s.record ?? startingRounds(s.trials.start ?? s.draft, s.origin);
    const made = recordFromTrial(record, s.trials, key, trialsTables);
    const rest = removeEvent(s.trials, key);
    let next = rest.events.length > 1 ? withTrials(s, rest) : (withoutTrials(s) ?? { ...s, trials: null, trialsGood: null, trialsProblem: null });
    // The table on its own first, as "Add a round" builds it, so the payouts have it while the event's numbers are blank.
    if (!s.record) next = withRecord({ ...next, origin: null }, record);
    next = withRecord(next, made.record);
    setSession(next);
    edit();
    return { key: made.key, title: made.title };
  };

  const choose = (id: string) => {
    if (okToLose("Start over")) begin(startFrom(id), null);
  };
  const startFromPapers = () => {
    if (okToLose("Start from your company's papers")) begin(startFrom(PAPERS), null);
  };
  const save = () => {
    // Only a table the engine accepts is saved, so a saved file always opens.
    // 11l3, items 2 and 4: where the problem is, and blanks as what's left to finish.
    if (!checked.ok) {
      const what = checked.where === "sale" ? "the exit terms" : "the cap table";
      const text = checked.blank
        ? `Not saved: ${what} ${checked.where === "sale" ? "aren't" : "isn't"} finished. Left to fill in: ${finishList((checked.blanks ?? []).map((b) => b.name))}.`
        : `Not saved: ${what} ${checked.where === "sale" ? "have" : "has"} a problem to fix first. ${checked.message}`;
      setFileStatus({ kind: "problem", text });
      return;
    }
    if (session.recordProblem) {
      const p = session.recordProblem;
      setFileStatus({ kind: "problem", text: onlyBlanks(p) ? `Not saved: the record isn't finished. Left to fill in: ${blanksText(p)}.` : `Not saved: the record has a problem to fix first. ${p.message}` });
      return;
    }
    if (session.trialsProblem) {
      const p = session.trialsProblem;
      setFileStatus({
        kind: "problem",
        text: onlyBlanks(p) ? `Not saved: Modeling's trial events aren't finished. Left to fill in: ${blanksText(p)}.` : `Not saved: Modeling's trial events have a problem to fix first. ${p.message}`,
      });
      return;
    }
    const name = fileName(session.name);
    // The view goes in too, so the file reopens where you were. A record with no stock yet has nothing to pay out, and
    // keeps no view: it opens on the Ledger (11k1).
    const noStock = session.recordGood != null && !recordHasStock(session.recordGood);
    const view = noStock ? undefined : { exitValue: insideRange(session.exitValue, checked.exit.range).toString(), you: youIn(built, checked.exit.capTable, session.youKey), where: session.where };
    // 11n: an export's answers, but for any whose blank an export no longer lists.
    const answers = answersToKeep(asOfRecord ? ledgerInput(asOfRecord.rounds) : null, session.ocfAnswers);
    download(name, fileText(session.name, session.draft, view, session.recordGood, session.origin, session.trialsGood, answers));
    setSession((s) => ({ ...s, ocfAnswers: answers }));
    setUnsaved(false);
    setFileStatus({ kind: "done", text: `Saved as ${name}, in your downloads.` });
  };
  const picker = useRef<HTMLInputElement>(null);
  const open = () => {
    if (okToLose("Open a saved file")) picker.current?.click();
  };
  const opened = async (file: File) => {
    const result = readFile(await file.text());
    if (!result.ok) {
      setFileStatus({ kind: "problem", text: `Couldn't open ${file.name}. ${result.message}` });
      return;
    }
    const start = {
      id: FILE,
      label: `${result.name}, opened from ${file.name}`,
      fictional: false,
      draft: result.draft,
      name: result.name,
      defaultExitValue: result.view?.exitValue ?? middleOf(result.draft.range),
      ...(result.view ? { you: result.view.you } : {}),
      rounds: result.rounds,
      trials: result.trials,
      ...(result.origin ? { origin: result.origin } : {}),
      ...(result.view?.where ? { where: result.view.where } : {}),
      ...(result.ocfAnswers.length > 0 ? { ocfAnswers: result.ocfAnswers } : {}),
      // 11k1: a record with no stock yet opens on the Ledger, where it's entered.
      ...(result.rounds && !recordHasStock(result.rounds) ? { where: LEDGER } : {}),
    };
    begin(start, { kind: "done", text: `Opened ${file.name}.` });
  };

  const importPicker = useRef<HTMLInputElement>(null);
  const openImport = () => {
    if (okToLose("Open a cap table export")) importPicker.current?.click();
  };
  /** An OCX workbook (.xlsx) on its own, or an OCF export: a .zip, or the package's .ocf.json files (06g). */
  const imported = async (chosen: File[]) => {
    const picked = await Promise.all(chosen.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
    if (picked.some(isWorkbook)) {
      if (picked.length > 1) {
        setFileStatus({ kind: "problem", text: "Open an OCX workbook on its own: one .xlsx, with no other files." });
        return;
      }
      const result = await importOcx(picked[0]!);
      if (!result.ok) {
        setFileStatus({ kind: "problem", text: result.message, share: ocxShareLines(result, build.engineVersion) });
        return;
      }
      setFileStatus(null);
      reviewImport(ocxSource(result, build.engineVersion));
      return;
    }
    const result = await importOcf(picked);
    if (!result.ok) {
      setFileStatus({ kind: "problem", text: result.message, share: summaryLines(result, build.engineVersion) });
      return;
    }
    setFileStatus(null);
    reviewImport(ocfSource(result, build.engineVersion));
  };
  /**
   * An import's cap table, once its questions are answered, opens as a saved file would; it isn't saved until you save it.
   * With its history (12d1, P20), it opens as the company's events on the Ledger, Modeling starting as of its date.
   */
  const applyImport = (use: ImportUse) => {
    const start: Start = {
      id: IMPORTED,
      label: `${use.name}, imported from ${use.source}`,
      fictional: false,
      draft: use.draft,
      name: use.name,
      defaultExitValue: middleOf(use.draft.range),
      ...(use.record ? { rounds: use.record, where: LEDGER } : { rounds: null, origin: { date: use.asOf, issueOrder: use.issueOrder } }),
    };
    const withHistory = use.record ? " with its history" : "";
    if (!use.addRound) {
      begin(start, { kind: "done", text: `Imported ${use.name} from ${use.source}${withHistory}. It isn't saved yet: Save keeps it as a spillpoint file.` });
      setUnsaved(true);
      return;
    }
    // "Use it to add a round" (05b3b): the table starts the company's rounds, and the Rounds tab opens at a round that
    // converts its SAFEs and notes. Until one does, the Payouts tab says why it can't pay out.
    const on = use.record ? onRecord(use.record, null) : { ok: true as const, trials: startingRounds(use.draft, start.origin ?? null) };
    const made = on.ok ? roundOn(on.trials, use.draft.range) : on;
    if (!made.ok) {
      setFileStatus({ kind: "problem", text: `A round can't be added to it yet. ${made.message}` });
      return;
    }
    begin(start, null);
    changeTrials(made.first);
    changeTrials(made.next);
    setSession((s) => ({ ...s, opening: made.key, where: { part: "modeling", tab: "rounds" } }));
    setFileStatus({
      kind: "done",
      text: `Imported ${use.name} from ${use.source}${withHistory}, with a round to convert its SAFEs and notes. It isn't saved yet: Save keeps it as a spillpoint file.`,
    });
  };

  return (
    <div className="page">
      <header className="masthead">
        <div className="masthead__title">
          <span className="wordmark">spillpoint</span>
          <span className="masthead__tagline">Your cap table, kept from your papers, and who gets what when the company is sold</span>
          {/* Two links out beside the title (10h), each in its own tab. Plain links: no GitHub button script, badge or
              star count, so the page still requests nothing. */}
          <nav className="masthead__links" aria-label="Updates and code">
            <a href={FORM_URL} target="_blank" rel="noopener noreferrer">
              {HEADER.updates}
            </a>
            <a href={REPO_URL} target="_blank" rel="noopener">
              <span aria-hidden="true">★</span> {HEADER.star}
            </a>
          </nav>
        </div>
        <div className="masthead__controls">
          {/* Two ways to start, side by side as equals (10l): your own cap table, from an export, or one of the page's own,
              an example or a blank one. "or" stands between them, so neither reads as a step before the other. */}
          <div className="start" role="group" aria-label="Start">
            <div className="start__export">
              <button type="button" className="file-button file-button--primary" onClick={openImport} aria-describedby="start-export-line">
                Open a cap table export
              </button>
              <input
                ref={importPicker}
                type="file"
                multiple
                accept=".xlsx,.zip,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/zip,application/json"
                className="visually-hidden"
                tabIndex={-1}
                aria-label="Open a cap table export: an OCX workbook (.xlsx), or an OCF export (a .zip, or the package's .ocf.json files)"
                onChange={(e) => {
                  const chosen = [...(e.target.files ?? [])];
                  e.target.value = "";
                  if (chosen.length > 0) void imported(chosen);
                }}
              />
              <p id="start-export-line" className="start__line">
                {narrow ? EXPORT_LINE_SHORT : EXPORT_LINE}
              </p>
            </div>
            {/* 11k1: the other way to start your own, as prominent: from the company's papers, a step at a time. */}
            <div className="start__papers">
              <button type="button" className="file-button file-button--primary" onClick={startFromPapers} aria-describedby="start-papers-line">
                Start from your company's papers
              </button>
              <p id="start-papers-line" className="start__line">
                {narrow ? PAPERS_LINE_SHORT : PAPERS_LINE}
              </p>
            </div>
            <span className="start__or">or</span>
            <label className="masthead__example">
              Start from{" "}
              <select value={session.start.id} onChange={(e) => choose(e.target.value)}>
                {examples.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.label}
                    {e.fictional ? " (fictional)" : ""}
                  </option>
                ))}
                <option value={SCRATCH}>A blank cap table</option>
                <option value={SCRATCH_ROUNDS}>A blank company, built from its rounds</option>
                {session.start.id === PAPERS && <option value={PAPERS}>Your company, from its papers</option>}
                {session.start.id === FILE && <option value={FILE}>{session.start.name} (from a file)</option>}
                {session.start.id === IMPORTED && <option value={IMPORTED}>{session.start.name} (imported)</option>}
              </select>
            </label>
          </div>
          {/* The page's own file: Save keeps the cap table as a spillpoint file, and "Open a saved file" opens one saved here,
              named so it isn't taken for the way to open an export (10l, Jordan's answer 2). */}
          <div className="masthead__files">
            <button type="button" className="file-button" onClick={save}>
              Save
            </button>
            <button type="button" className="file-button" onClick={open}>
              Open a saved file
            </button>
            <input
              ref={picker}
              type="file"
              accept=".json,application/json"
              className="visually-hidden"
              tabIndex={-1}
              aria-label="Open a saved cap table"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void opened(file);
              }}
            />
          </div>
        </div>
      </header>
      {fileStatus && (
        <p className={`file-status file-status--${fileStatus.kind}`} role={fileStatus.kind === "problem" ? "alert" : "status"}>
          {fileStatus.text}
        </p>
      )}
      {fileStatus?.share && (
        <div className="import__share">
          <ShareSummary lines={fileStatus.share} refused />
        </div>
      )}
      {/* 11l3 review, item 2: on a phone's Payouts, it comes after the payouts card, in full, so the headline is on the first screen. */}
      {!noticeBelow && <GovernanceNote />}
      {importing && (
        <ImportReview
          key={importing.n}
          source={importing.source}
          onUse={applyImport}
          onCancel={() => setImporting(null)}
        />
      )}
      {/* A new start begins fresh: its own holder, exit value and breakpoints. */}
      {!importing && <Workspace
        key={session.n}
        start={session.start}
        draft={session.draft}
        name={session.name}
        built={built}
        checked={checked}
        edited={edited}
        unsaved={unsaved}
        onDraft={(draft) => change({ draft })}
        onName={(name) => change({ name })}
        youKey={session.youKey}
        onYouKey={(youKey) => setSession((s) => ({ ...s, youKey }))}
        chosenExitValue={session.exitValue}
        onExitValue={(exitValue) => setSession((s) => ({ ...s, exitValue }))}
        record={record ? { rounds: record, onRounds: changeRecord, problem: session.recordProblem, tables: recordBuilt?.tables ?? null, events: recordEvents, built: recordBuilt, good: recordGood } : null}
        asOfRecord={asOfRecord}
        onModelFrom={record && recordBuilt?.ledger ? modelFrom : null}
        trials={{ rounds: trials, onRounds: changeTrials, problem: session.trialsProblem, tables: trialsTables, events: trialsEvents }}
        onEditDirectly={editDirectly}
        onAddRound={addRound}
        onRecordTrial={recordTrial}
        onBackToTable={backToTable}
        imported={session.origin !== null}
        tableDate={trials ? String(trials.events[0]?.json.date ?? "") : (session.origin?.date ?? "")}
        opening={session.opening}
        where={session.where}
        onWhere={(where) => setSession((s) => ({ ...s, where }))}
        notice={noticeBelow ? <GovernanceNote /> : null}
        ocfAnswers={session.ocfAnswers}
        onOcfAnswers={(ocfAnswers) => {
          setSession((s) => ({ ...s, ocfAnswers }));
          edit();
        }}
      />}
      {/* Which engine made these numbers: the page runs the engine as of this commit, which can be ahead of the published version. */}
      <footer className="page-footer">
        <p>
          spillpoint {build.engineVersion} ({build.commit})
          {/* The fund page, on the same site (spillpoint-fund 0.1.0): the one thing the fund work adds here. */} ·{" "}
          <a href="./fund/">Fund waterfall</a>
        </p>
        {/* Release emails (10h): a link out, in its own tab. The page sends nothing for it. */}
        <p>
          {SIGN_UP.before}{" "}
          <a href={FORM_URL} target="_blank" rel="noopener noreferrer">
            {SIGN_UP.link}
          </a>{" "}
          {SIGN_UP.after}
        </p>
      </footer>
    </div>
  );
}

function GovernanceNote() {
  return (
    <aside className="notice" aria-label="Before you rely on this">
      <strong>The charter and the signed documents govern, not this tool.</strong> spillpoint models common terms with
      documented defaults; where your documents differ, they win. Everything runs on this computer: nothing you enter is sent
      anywhere.
    </aside>
  );
}

/**
 * 11k1: a record with no stock issued yet, a company started from its papers say, has nothing to pay out, and nothing
 * for Modeling to start from, until stock is. Said on Payouts and Rounds, with the way to the Ledger, where it's entered.
 */
function NothingYet({ what, onLedger }: { what: "pay out" | "model"; onLedger: () => void }) {
  return (
    <div className="card nothing-yet" role="status">
      <h2>Nothing to {what} yet</h2>
      <p>
        There's nothing to {what} until stock is issued: the record has none yet. Enter the founders' stock on the{" "}
        <button type="button" className="link-button" onClick={onLedger}>
          Ledger
        </button>
        , from their stock purchase agreements.
      </p>
    </div>
  );
}

/**
 * The Payouts tab before the engine has accepted any cap table to pay out: an import used to add a round, whose SAFEs
 * and notes no round converts yet (05b3b; Jordan's answer 2). It says why, in plain words for the limits a sale puts on
 * SAFEs and notes, or else in the engine's, and what the round still needs.
 */
function NoPayoutsYet({ problem, rounds, onFixRounds }: { problem: string; rounds: RoundsProblem | null; onFixRounds: () => void }) {
  return (
    <>
      <div className="notice notice--problem" role="status">
        <strong>The payouts can't be worked out yet.</strong> {problem} Once a round on the Rounds tab converts the SAFEs and notes, the payouts use the
        cap table after it.
      </div>
      {rounds && (
        <div className={`notice notice--problem${onlyBlanks(rounds) ? " notice--finish" : ""}`} role="status">
          {/* 11l3, item 2: blanks are what's left to finish. */}
          {onlyBlanks(rounds) ? (
            <>
              <strong>The rounds aren't finished.</strong> Left to fill in: {blanksText(rounds)}.{" "}
            </>
          ) : (
            <>
              <strong>The rounds have a problem to fix first.</strong> {rounds.message}{" "}
            </>
          )}
          <button type="button" className="link-button" onClick={onFixRounds}>
            {onlyBlanks(rounds) ? "Finish it" : "Fix it"}
          </button>
        </div>
      )}
    </>
  );
}

/** The last cap table the engine accepted: the payouts show it while an edit has a problem. */
interface Good {
  built: Built;
  checked: Extract<Checked, { ok: true }>;
}

/** One part's rounds, as typed and as last built: the record's events, or Modeling's trial rounds (11j1a). */
interface PartRounds<R extends RoundsDraft | null = RoundsDraft | null> {
  rounds: R;
  onRounds: (next: RoundsDraft) => void;
  problem: RoundsProblem | null;
  tables: TableAfter[] | null;
  events: ReturnType<typeof eventViews> | null;
  /** The record's: whether the engine's ledger built it, and what it refused of an earlier file's rounds (11j2a). */
  built?: RecordTables | null;
  /** The record's, as last built: what its notes are from while a change is held (11l3 review, item 1). */
  good?: Rounds | null;
}

/** The record the Table reads (11l1), and whether it's a cap table entered directly or imported. */
interface AsOfRecord {
  rounds: Rounds;
  direct: { imported: boolean } | null;
}

interface WorkspaceProps {
  start: Start;
  draft: Draft;
  name: string;
  built: Built;
  checked: Checked;
  edited: boolean;
  unsaved: boolean;
  onDraft: (draft: Draft) => void;
  onName: (name: string) => void;
  /** Where you're looking. Changing it isn't an unsaved change to the cap table, though a save keeps it. */
  youKey: string | null;
  onYouKey: (key: string) => void;
  chosenExitValue: D;
  onExitValue: (x: D) => void;
  /** The record, when it's the company's events: as typed, and what each event did as last built. Null when it's a cap table entered directly or imported. */
  record: PartRounds<RoundsDraft> | null;
  /** Modeling's trial rounds on the record (11j1a): `rounds` is null when there are none. */
  trials: PartRounds;
  onEditDirectly: () => void;
  /** Starts Modeling's trial rounds on the record, with a new round; its key, or null if it can't. */
  onAddRound: (type?: EventType) => string | null;
  /** Takes the payouts back to the record's own: the last trial round removed. */
  onBackToTable: () => void;
  /** "Record it from its papers" (11j2c2): a trial event put on the record; its key there and title, or null. */
  onRecordTrial: (key: string) => { key: string; title: string } | null;
  /** Whether a cap table with no rounds came from an import (it has an import's date and issue order). */
  imported: boolean;
  /** The date a cap table entered directly or imported stands at, or "": where Modeling starts on it. */
  tableDate: string;
  /** An event to open on the Rounds tab as the workspace starts, by key. */
  opening: string | null;
  /** The part and tab you're on (11j1b). Moving isn't an unsaved change, though a save keeps it. */
  where: Where;
  onWhere: (where: Where) => void;
  /** The record the Table reads, as last built (11l1). */
  asOfRecord: AsOfRecord | null;
  /** "Model from this date": Modeling's date set to it; null where Modeling starts from a cap table whatever the date. */
  onModelFrom: ((date: string) => void) | null;
  /** 11l3 review, item 2: the governance notice, on a phone's Payouts, after the payouts card; null where it's at the top. */
  notice: React.ReactNode;
  /** 11n: an export to OCF's answers kept in the file, and the way to change them. */
  ocfAnswers: OcfAnswer[];
  onOcfAnswers: (next: OcfAnswer[]) => void;
}

function Workspace(props: WorkspaceProps) {
  const { start, draft, name, built, checked, edited, unsaved, onDraft, onName, youKey, onYouKey, chosenExitValue, onExitValue: setExitValue } = props;
  const { record, trials, onEditDirectly, onAddRound, onBackToTable, onRecordTrial, imported, tableDate, opening, where, onWhere, asOfRecord, onModelFrom, notice, ocfAnswers, onOcfAnswers } = props;
  // The rounds' problem the payouts mention: the record's first, as the trial rounds start from it.
  const roundsProblem = record?.problem ?? trials.problem;
  const lastGood = useRef<Good | null>(null);
  if (checked.ok && lastGood.current?.built !== built) lastGood.current = { built, checked };
  // Null until the engine first accepts a cap table to pay out: an import used to add a round whose SAFEs and notes no
  // round converts yet (05b3b). The Payouts tab then says why.
  const good = lastGood.current;
  const draftError: DraftError | null = checked.ok ? null : { field: checked.field, message: checked.message, blank: checked.blank, blanks: checked.blanks, where: checked.where };

  const exit = good?.checked.exit ?? null;
  const pc = good?.checked.pc ?? null;
  const keyOf = (id: string) => [...(good?.built.holderIds ?? [])].find(([, v]) => v === id)?.[0] ?? "";
  const you = good && exit ? youIn(good.built, exit.capTable, youKey) : "";
  const yourName = exit?.capTable.holders.find((h) => h.id === you)?.name ?? "";

  const [lo, hi] = exit?.range ?? [null, null];
  const exitValue = useMemo(() => (lo && hi ? insideRange(chosenExitValue, [lo, hi]) : chosenExitValue), [lo, hi, chosenExitValue]);
  const solved = useMemo(() => {
    if (!pc) return { ok: false as const, message: "" };
    try {
      return { ok: true as const, answer: solve(pc, exitValue).answers[0]! };
    } catch (e) {
      return { ok: false as const, message: withoutCodes((e as Error).message) };
    }
  }, [pc, exitValue]);

  const analysis = useAnalysis(good?.built.json ?? null);
  const ready = analysis.status === "ready" ? analysis : null;
  // How your payout bends or jumps at each breakpoint, if it does: the curves mark those breakpoints,
  // and the list says how. On a curved side the rate is the one right at the breakpoint (X17).
  const changes = useMemo(() => {
    if (!ready) return [];
    const nodes = seriesNodes(ready.curve, "holder", you);
    // A jump is a change in what you're paid, so it's given in payments as they'd be paid (P1); the rates stay exact.
    const paidNodes = seriesNodes(ready.curve.map((p) => ({ ...p, holders: p.paidHolders })), "holder", you);
    const rate = (r: { holders: Record<string, string> } | undefined) => (r ? new D(r.holders[you] ?? "0") : undefined);
    return ready.breakpoints.map((b) => {
      const i = nodeAt(nodes, new D(b.exitValue));
      const change = changeAt(nodes, i, { below: rate(b.rates.below), above: rate(b.rates.above) });
      return change?.kind === "jump" ? { ...change, from: paidNodes[i]!.left, to: paidNodes[i]!.right } : change;
    });
  }, [ready, you]);
  const yours = useMemo(() => changes.map((c) => c !== null), [changes]);

  // Where you are: a part and one of its tabs (11j1b), kept in the session so a save keeps it.
  const tab = where.tab;
  const go = (next: TabId) => onWhere({ part: partOf(next), tab: next });
  // Each part goes back to the tab it was last on.
  const lastTab = useRef<Record<PartId, TabId>>({ cap_table: "ledger", modeling: "payouts" });
  lastTab.current[where.part] = where.tab;
  const toPart = (part: PartId) => go(lastTab.current[part]);
  // "Fix it" and the links between tabs open the tab a field is on, then the field.
  const focusAfterSwitch = useRef<string | null>(null);
  useEffect(() => {
    if (focusAfterSwitch.current) {
      document.getElementById(focusAfterSwitch.current)?.focus();
      focusAfterSwitch.current = null;
    }
  }, [tab]);
  /**
   * Opens a field where it is: the record's cap table on the Ledger, or the sale's terms on Payouts (11j1b). Both are
   * always on the page, hidden or not, so the field says which tab it's on. With no field, the record's table, if the
   * Ledger has one.
   */
  const toField = (field: string | null) => {
    const on = field ? document.getElementById(field)?.closest<HTMLElement>("[data-tab]")?.dataset.tab : undefined;
    const target = (on as TabId | undefined) ?? (record ? "payouts" : "ledger");
    if (target === tab) {
      if (field) document.getElementById(field)?.focus();
      return;
    }
    focusAfterSwitch.current = field;
    go(target);
  };
  const fixIt = () => toField(draftError?.field ?? null);
  // The link to the sale's terms: Payouts, at its Exit terms card.
  const toExitTerms = () => toField(fieldId.exitTerms);
  // Which events are open for editing, by key: the record's on the Ledger, the trial rounds' on Rounds.
  const [editingRecord, setEditingRecord] = useState<ReadonlySet<string>>(() => new Set());
  const [editingTrials, setEditingTrials] = useState<ReadonlySet<string>>(() => new Set(opening ? [opening] : []));
  // An event opened as the workspace starts gets the keyboard at its first field.
  useEffect(() => {
    if (opening) setTimeout(() => document.getElementById(eventFieldId(opening, "date"))?.focus(), 0);
    // Only as it starts: a new start remounts the workspace.
  }, []);
  const fixRounds = () => {
    if (!roundsProblem) return;
    // R31: a problem in the starting table is fixed where it's edited, on the Ledger.
    if (roundsProblem.onTable) {
      toField(roundsProblem.fields[0] ?? null);
      return;
    }
    const which = record?.problem ? "record" : "trials";
    if (roundsProblem.event) (which === "record" ? setEditingRecord : setEditingTrials)((open) => new Set([...open, roundsProblem.event!]));
    go(which === "record" ? "ledger" : "rounds");
    // The field once the event's form has rendered: the one the engine named, or the nearest one above it.
    setTimeout(() => {
      const field = roundsProblem.fields.map((f) => document.getElementById(f)).find((el) => el);
      (field ?? document.getElementById(`round-problem-${roundsProblem.event ?? "rounds"}`))?.focus();
    }, 0);
  };

  // 11j2c2: a trial event recorded from its papers, said on Rounds while it's on the Ledger, with the way to it there.
  const [recorded, setRecorded] = useState<{ key: string; title: string } | null>(null);
  // 11k1: the guided setup, open on the Ledger from "Start from your company's papers", or opened there.
  const [setup, setSetup] = useState<SetupState | null>(start.setup ? SETUP_START : null);
  // 11k1: a record with no stock issued yet, an empty one included, has nothing to pay out or model yet.
  const nothingToPay = record != null && record.built != null && !hasStock(record.built.tables);
  const recordTrial = (key: string) => {
    const made = onRecordTrial(key);
    if (!made) return;
    setRecorded(made);
    setTimeout(() => document.getElementById("recorded-from-trial")?.focus(), 0);
  };
  const toRecorded = () => {
    if (!recorded) return;
    setEditingRecord((open) => new Set([...open, recorded.key]));
    go("ledger");
    setTimeout(() => {
      const el = document.getElementById(eventFieldId(recorded.key, "date"));
      el?.scrollIntoView?.({ block: "center" });
      el?.focus();
    }, 0);
  };

  // "Add a round": straight to the new trial round, open for editing at its first field.
  const addRound = (type?: EventType) => {
    const key = onAddRound(type);
    if (!key) return;
    setEditingTrials((open) => new Set([...open, key]));
    go("rounds");
    setTimeout(() => document.getElementById(eventFieldId(key, "date"))?.focus(), 0);
  };
  const toCapTable = (field?: string) => (field ? toField(field) : go("ledger"));
  // A cap table entered directly or imported, with SAFEs or notes outstanding (11c2): what they are, for the Payouts
  // tab's line and the Rounds tab's, which say a round added there shows what they convert into.
  const convertibles = !record && !trials.rounds && good ? outstandingWords(good.checked.exit.capTable) : null;
  // The Payouts tab's line goes to the Rounds tab, at its "Add a round".
  const toAddRound = () => {
    go("rounds");
    setTimeout(() => document.getElementById("rounds-add-round")?.focus(), 0);
  };
  // The record's cap table, edited on the Ledger (11j1b): a cap table entered directly or imported, the table its trial
  // rounds start from once there are some (R31), or the cap table a company's events start from. A company's events
  // from founding have none: they're listed below it. Whatever's built on it is built again on each change.
  const tried = trials.rounds ? trials.rounds.events.length - 1 : 0;
  const owner = record ?? (trials.rounds ? (trials as PartRounds<RoundsDraft>) : null);
  const rounds = owner?.rounds ?? null;
  const startEvent = rounds?.events[0]?.json.type === "start" ? rounds.events[0] : undefined;
  const later = record ? record.rounds.events.length - 1 : tried;
  const builtOn =
    later === 0
      ? null
      : record
        ? `${later === 1 ? "The event after it, below, is" : `The ${later} events after it, below, are`} built on it. Change it here and ${later === 1 ? "it's" : "they're"} built again.`
        : `${later === 1 ? "The trial round" : `The ${later} trial rounds`} in Modeling ${later === 1 ? "is" : "are"} built on it. Change it here and ${later === 1 ? "it's" : "they're"} built again.`;
  const table =
    owner && rounds?.start && startEvent
      ? {
          draft: rounds.start,
          onDraft: (next: Draft) => owner.onRounds(withStart(rounds, next)),
          // 11l3, item 2: the starting table's blanks too, each by its field once left, and listed as what's left to finish.
          error: owner.problem?.onTable
            ? {
                field: owner.problem.fields[0] ?? null,
                message: owner.problem.message,
                blank: onlyBlanks(owner.problem),
                blanks: (owner.problem.blanks ?? []).map((b) => ({ field: b.fields[0] ?? null, name: b.name })),
              }
            : null,
          start: { date: typeof startEvent.json.date === "string" && startEvent.json.date ? dateText(startEvent.json.date) : null, built: builtOn },
        }
      : record
        ? null
        : { draft, onDraft, error: draftError, start: null };

  // The Ledger's top line is Modeling's payout (11j2a; from the 11j1b review): with trial events, it says so and names
  // them, as a holder's payout on Holders will (answer 7 to 11j0), so a trial's numbers never read as the record's.
  const trialNames = (trials.rounds?.events.slice(1) ?? []).map((e) => (e.json.type === "priced_round" ? String((e.json.series as { name?: string } | undefined)?.name ?? draftTitle(e.json)) : draftTitle(e.json).replace(/^A /, "a ")));
  const pays = solved.ok ? `${shortDollars(exitValue)}, ${yourName} gets ${shortDollars(paid(solved.answer.payout.lines).holderTotals.get(you) ?? new D(0))}.` : "";
  const summary = !solved.ok
    ? ""
    : trialNames.length === 0
      ? `At ${pays}`
      : `In Modeling, with ${trialNames.length === 1 ? "its trial event" : `its ${trialNames.length} trial events`}, ${listOf(trialNames)}: at ${pays}`;
  // The record's warnings by event, and an earlier file's event the ledger won't read (11j2a).
  const recordBuilt = record?.built ?? null;
  // 11l3 review, item 1: while the record's last change is held, its notes are the last build's, from before it. The
  // events it changed, by id, keep theirs off their cards: a note about a date the event no longer has would read as
  // about the change. Once it builds, every note is the new build's.
  const heldEvents = useMemo((): ReadonlySet<string> => {
    if (!record?.problem || !record.good) return new Set();
    const before = new Map(record.good.events.map((e) => [String(e.id), JSON.stringify(e)]));
    return new Set(buildRounds(record.rounds).events.filter((e) => before.get(String(e.id)) !== JSON.stringify(e)).map((e) => String(e.id)));
  }, [record?.problem, record?.rounds, record?.good]);
  const warnings = useMemo(
    () => new Map((recordBuilt?.ledger ? (recordBuilt.tables as LedgerTableT[]) : []).filter((t) => !heldEvents.has(t.event)).map((t) => [t.event, t.warnings])),
    [recordBuilt, heldEvents],
  );
  /** Whether "Worth checking" is from before a held change: one with a problem, or one not finished. */
  const held = record?.problem ? (onlyBlanks(record.problem) ? ("finish" as const) : ("problem" as const)) : null;
  const refused = recordBuilt?.refusal && record?.events ? refusedEvent(recordBuilt.refusal, record.events) : null;
  /**
   * An event on the Ledger, by id, from the "Worth checking" list: its form opened, as "Fix it" opens one, focused on the
   * field the first of its notes that names one is about (11n2, item 6), or else on its card. A starting table's is the
   * Cap table tab's, so its card is shown.
   */
  const toEvent = (id: string, warnings: { code: string; subject: string | null }[] = []) => {
    const event = record?.rounds.events.find((e) => String(e.json.id) === id);
    if (!event || !record) return;
    if (event.json.type !== "start") setEditingRecord((open) => new Set([...open, event.key]));
    const field = warnings.map((w) => warningFieldId(record.rounds, event.key, w)).find((f) => f != null) ?? null;
    setTimeout(() => {
      const el = (field ? document.getElementById(field) : null) ?? document.getElementById(`round-${event.key}`);
      el?.scrollIntoView?.({ block: "center" });
      el?.focus();
    }, 0);
  };
  /** 11l3, item 6: an event as its card names it, from the record as typed: "event 11, Stock split", built or not. */
  const eventName = (id: string): string | null => {
    const at = record ? record.rounds.events.findIndex((e) => String(e.json.id) === id) : -1;
    return record && at >= 0 ? `event ${at + 1}, ${eventTitle(record.rounds, record.rounds.events[at]!.json)}` : null;
  };
  // 11j2b2: the papers not marked as had, and an event's form opened at the first of them.
  const missing = useMemo(() => (record ? missingPapers(record.rounds) : []), [record?.rounds]);
  const toPapers = (id: string) => {
    if (!record) return;
    const at = record.rounds.events.findIndex((e) => String(e.json.id) === id);
    const event = record.rounds.events[at];
    if (!event) return;
    const first = Math.max(0, papersFor(event, firstPlanAt(record.rounds, at)).findIndex((p) => !p.marked?.have));
    setEditingRecord((open) => new Set([...open, event.key]));
    setTimeout(() => {
      const el = document.getElementById(paperFieldId(event.key, first));
      el?.scrollIntoView?.({ block: "center" });
      el?.focus();
    }, 0);
  };
  /** 11k2: from step 8's "Worth checking", closes the setup, and then goes to what's linked on the Ledger. */
  const leaveSetup = (then: () => void) => {
    setSetup(null);
    setTimeout(then, 0);
  };
  const toCompany = () => {
    const el = document.getElementById("company-heading")?.closest("section")?.querySelector<HTMLButtonElement>("button");
    el?.scrollIntoView?.({ block: "center" });
    el?.focus();
  };

  // 11l3, item 2: the fields left so far, for the whole workspace: a blank shows by its field once it's been left, and
  // still does after its form closes and opens again or its tab is switched away from and back.
  const [left, setLeft] = useState<ReadonlySet<string>>(() => new Set());
  const leftFields = useMemo(() => ({ has: (id: string) => left.has(id), leave: (id: string) => setLeft((was) => (was.has(id) ? was : new Set([...was, id]))) }), [left]);

  // 11l1: the Table, the record as of a date, today's until another is chosen (notes/plan-2.0.md, section 3). Moving it
  // doesn't move Modeling's date: "Model from this date" does (answer 2 to 11j0).
  const [tableAsOf, setTableAsOf] = useState(today);
  const asOfRounds = asOfRecord?.rounds ?? null;
  const dated = useMemo(() => {
    if (!asOfRounds || !isDate(tableAsOf)) return null;
    try {
      return recordAsOf(asOfRounds, tableAsOf);
    } catch (e) {
      if (!(e instanceof InputError || e instanceof LedgerRefusal)) throw e;
      // An earlier file's rounds the ledger won't read pay as before, but have no table as of a date (11j2a).
      return { message: `The ledger can't read the record yet, so it has no table as of a date: ${withoutCodes(e.message.replace(/^[^:]*: /, ""))}. The Ledger says where.` };
    }
  }, [asOfRounds, tableAsOf]);
  const asOfTable = dated && !("message" in dated) ? dated : null;
  const tableView = useMemo(() => (asOfTable ? asOfView(asOfTable) : null), [asOfTable]);
  // The event it runs to, as the Ledger numbers and names it; the Ledger greys every event after it.
  const asOfAt = asOfTable && record ? (asOfTable.event ? record.rounds.events.findIndex((e) => String(e.json.id) === asOfTable.event) : -1) : null;
  const runsTo = asOfAt !== null && asOfAt >= 0 && record ? `after event ${asOfAt + 1}, ${eventTitle(record.rounds, record.rounds.events[asOfAt]!.json)}` : null;
  const tableLine = (() => {
    if (!asOfTable) return "";
    const on = dateText(tableAsOf);
    if (record) {
      const later = record.rounds.events.length - (asOfAt ?? -1) - 1;
      if (runsTo) return `As of ${on}, ${runsTo}.${later > 0 ? ` The ${later === 1 ? "event" : `${later} events`} after it ${later === 1 ? "is" : "are"} greyed on the Ledger.` : ""}`;
      return record.rounds.events.length === 0 ? "The record has no events yet." : `No event is dated on or before ${on}, so every event on the Ledger is greyed.`;
    }
    // A cap table entered directly or imported: the record's one event, dated as its import gave it, or undated (L2).
    const date = String(asOfRounds?.events[0]?.date ?? "");
    const what = asOfRecord?.direct?.imported ? "imported cap table" : "cap table entered directly";
    if (asOfTable.event) return `As of ${on}, the ${what}${date ? `, dated ${dateText(date)}` : ""}.`;
    return date
      ? `The ${what} is dated ${dateText(date)}, after ${on}, so there's nothing in it as of then.`
      : `The ${what} has no date, so it isn't in the table as of any date: it's on the Ledger as entered.`;
  })();
  // 11k2 review, item 5: the record's problem in its event card's words, with a link to the event, as "Fix it" is.
  const problemFirst = (onFix: () => void): AsOfProblem | null => {
    if (record?.problem) {
      const p = record.problem;
      const at = p.event ? record.rounds.events.findIndex((e) => e.key === p.event) : -1;
      return {
        message: p.message,
        finish: onlyBlanks(p) ? blanksText(p) : null,
        event: at >= 0 ? { number: at + 1, title: eventTitle(record.rounds, record.rounds.events[at]!.json) } : null,
        onFix,
      };
    }
    return !record && draftError
      ? { message: draftError.message, finish: draftError.blank ? finishList((draftError.blanks ?? []).map((b) => b.name)) : null, event: null, onFix: fixIt }
      : null;
  };
  /** "Model from this date": Modeling's date set to the Table's, and Modeling's Rounds tab, where it says where it starts. */
  const modelFromTable = () => {
    if (!onModelFrom) return;
    onModelFrom(tableAsOf);
    go("rounds");
    setTimeout(() => document.getElementById("modeling-start-heading")?.focus(), 0);
  };
  /** The Table as a CSV, a local file made here (11l1). */
  const tableCsv = () => {
    if (!tableView) return;
    const heading = `${name.trim() || "Untitled cap table"}: the cap table as of ${dateText(tableAsOf)}${runsTo ? `, ${runsTo}` : ""}`;
    download(csvName(name, "cap-table", tableAsOf), asOfCsv(tableView, heading), "text/csv");
  };

  // 11n: "Export to OCF", the record as of the Table's date as an OCF package, a .zip made here (notes/plan-2.0.md,
  // section 4). With a problem in the record or a change held, it says why and waits, as Save does.
  const [exporting, setExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState<string | null>(null);
  const exportLedger = useMemo(() => (asOfRounds ? ledgerInput(asOfRounds) : null), [asOfRounds]);
  const waitsFor = (lead: string): string | null => {
    const p = problemFirst(fixRounds);
    if (!p) return null;
    if (p.finish) return `${lead}: the record isn't finished. Left to fill in: ${p.finish}.`;
    return `${lead}: the record has a problem to fix first. ${/[.!?]$/.test(p.message) ? p.message : `${p.message}.`}`;
  };
  const exportWaits = waitsFor("The download waits");
  const toggleExport = () => {
    const waits = waitsFor("Not exported");
    setDownloaded(null);
    if (waits && !exporting) {
      setExportStatus(waits);
      return;
    }
    setExportStatus(null);
    setExporting(!exporting);
    if (!exporting) setTimeout(() => document.getElementById("ocf-export-heading")?.focus(), 0);
  };
  const exportOcf = () => {
    if (!exportLedger || exportWaits) return;
    const now = new Date();
    const out = packageOf(exportLedger, tableAsOf, ocfAnswers, now);
    if (!out) return;
    const file = zipName(name, tableAsOf);
    download(file, zipOf(out, now), "application/zip");
    setDownloaded(`Exported as ${file}, in your downloads.`);
  };

  // 11l2: Holders, each holder's history, the record's alone, from the engine's ledger: the record the Table reads.
  const [holderShown, setHolderShown] = useState("");
  const histories = useMemo((): HolderHistory[] | { message: string } | null => {
    if (!asOfRounds) return null;
    const input = ledgerInput(asOfRounds);
    try {
      const tables = buildLedger(input, "inputs");
      const titles = titlesOf(asOfRounds.events);
      // L25: a round recorded from its papers, worked out once however many conversions in it are shown.
      const worked = new Map<string, WorkedOutRound>();
      const workedOut = (round: string) => worked.get(round) ?? worked.set(round, workOutRecordedRound(input, round, "inputs")).get(round)!;
      // L18: a grant past its expiry by today, where the founder is, has expired.
      return holderHistories({ record: asOfRounds, tables, title: (i) => titles[i]!, workedOut, today: today() });
    } catch (e) {
      if (!(e instanceof InputError || e instanceof LedgerRefusal)) throw e;
      return { message: `The ledger can't read the record yet, so there's no history to show: ${withoutCodes(e.message.replace(/^[^:]*: /, ""))}. The Ledger says where.` };
    }
  }, [asOfRounds]);
  /** Where Modeling starts, in the words "Where Modeling starts" uses: "after event 18, Transferred", "as of Mar 1, 2024, after …". */
  const modelingWhere = (): string => {
    if (!record) return asOfRecord?.direct?.imported ? "on the imported cap table" : "on the cap table entered directly";
    const r = record.rounds;
    const events = r.events.map((e) => e.json);
    const at = r.asOf ? lastOnOrBefore(events, r.asOf) : events.findIndex((e) => String(e.id) === r.after);
    if (at < 0) return r.asOf ? `on the record as of ${dateText(r.asOf)}` : "on the record";
    return `on the record ${startsAfter({ number: at + 1, title: eventTitle(r, events[at]!), ...(r.asOf ? { asOf: r.asOf } : {}) })}`;
  };
  /**
   * A holder's payout on Holders: Modeling's, at its sale, on the record where Modeling starts, counting any trial rounds,
   * and saying so (Jordan's answer 7 to 11j0), so a trial's numbers never read as the record's.
   */
  const holderPayout = (holder: string): React.ReactNode => {
    const who = asOfRounds?.holders.find((h) => String(h.id) === holder);
    const whoName = String(who?.name ?? holder);
    if (!solved.ok) return <p>Modeling has no payout to show yet{roundsProblem ? ": the record or a trial round has a problem to fix first" : ""}.</p>;
    const amount = paid(solved.answer.payout.lines).holderTotals.get(holder) ?? new D(0);
    const counting = trialNames.length === 0 ? "" : ` and counting ${trialNames.length === 1 ? "its trial event" : `its ${trialNames.length} trial events`}, ${listOf(trialNames)},`;
    return (
      <p>
        <strong>Modeling's payout:</strong> at a {shortDollars(exitValue)} sale, {modelingWhere()},{counting} {whoName} gets {dollarsAndCents(amount)}. That's Modeling's, with
        the sale's terms on{" "}
        <button type="button" className="link-button" onClick={() => go("payouts")}>
          Payouts
        </button>
        {trialNames.length > 0 ? " and its trial rounds on Rounds" : ""}. The history below is the record's alone.
      </p>
    );
  };
  /** A holder's history as a CSV, a local file made here (11l2). */
  const historyFile = (h: HolderHistory) => {
    const events = asOfRounds?.events ?? [];
    const last = events.length > 0 ? `, through event ${events.length}, ${titlesOf(events).at(-1)}` : "";
    const heading = `${name.trim() || "Untitled cap table"}: ${possessive(h.name)} history, from the record${last}`;
    download(csvName(name, `${slugOf(h.name)}-history`, ""), historyCsv(h, heading), "text/csv");
  };

  return (
    <LeftFields.Provider value={leftFields}>
    <main>
      <p className="example-label">
        {start.fictional && <span className="badge">Fictional example</span>} {start.label}
        {record
          ? record.rounds.events.length === 0
            ? ", with no events yet"
            : `, built from its ${record.rounds.events.length === 1 ? "1 event" : `${record.rounds.events.length} events`}`
          : ""}
        {tried > 0 ? `, with ${tried === 1 ? "1 trial round" : `${tried} trial rounds`}` : ""}
        {edited && start.id !== SCRATCH && start.id !== SCRATCH_ROUNDS ? ", with your changes" : ""}
        {/* 11l3, item 22: a space before the tag, so the line reads "with your changes Not saved", never run together. */}
        {unsaved && (
          <>
            {" "}
            <span className="tag tag--quiet example-label__unsaved">Not saved</span>
          </>
        )}
      </p>
      {/* 11l3, item 15: a made-up company's record has notes and unmarked papers on purpose, to show what the checks look for. */}
      {start.fictional && record && record.rounds.events.length > 0 && (
        <p className="example-label__note">
          A made-up company: its "Worth checking" notes and unmarked papers are there to show what the checks look for.
        </p>
      )}
      {/* The page's two parts (11j1b; notes/plan-2.0.md, section 3): the record, and Modeling on it, never in it. */}
      <TabList className="parts" label="Part" items={PARTS} current={where.part} onPick={toPart} tabId={(p) => `part-${p}`} panelId={(p) => `part-panel-${p}`} />

      <div role="tabpanel" id="part-panel-cap_table" aria-labelledby="part-cap_table" hidden={where.part !== "cap_table"}>
        <TabList className="tabs" label="Cap table" items={CAP_TABLE_TABS} current={tab} onPick={go} tabId={(t) => `tab-${t}`} panelId={(t) => `panel-${t}`} />
        <div role="tabpanel" id="panel-ledger" data-tab="ledger" aria-labelledby="tab-ledger" hidden={tab !== "ledger"}>
          <CapTableEditor
            name={name}
            onName={onName}
            table={table}
            status={table ? { error: table.error, summary } : null}
            onField={toField}
            record={record ? { events: record.rounds.events.length, onEditDirectly } : null}
          >
            {record && !setup && (
              <p className="ledger__setup">
                Entering the company's papers?{" "}
                <button type="button" className="link-button" onClick={() => setSetup(SETUP_START)}>
                  Go through them with the guided setup
                </button>
              </p>
            )}
            {record && setup && (
              <div className="ledger">
                <div className="ledger__events">
                  {tab === "ledger" && (
                    <Setup
                      draft={record.rounds}
                      onDraft={record.onRounds}
                      problem={record.problem}
                      tables={record.tables}
                      classes={classesOf(record.tables)}
                      state={setup}
                      onState={setSetup}
                      onClose={() => setSetup(null)}
                      problemFirst={problemFirst(() => leaveSetup(fixRounds))}
                      review={
                        recordBuilt &&
                        record.events && (
                          <WorthChecking
                            built={recordBuilt}
                            events={record.events}
                            onEvent={(id, w) => leaveSetup(() => toEvent(id, w))}
                            papers={missing}
                            onPapers={(id) => leaveSetup(() => toPapers(id))}
                            onCompany={record.rounds.company ? null : () => leaveSetup(toCompany)}
                            companyPapers={record.rounds.company ? companyPapersFor(record.rounds.companyPapers).filter((p) => !p.marked?.have).map((p) => p.paper) : []}
                            onCompanyPapers={() => leaveSetup(toCompany)}
                            nameOf={eventName}
                            naming={(t) => namingEvents(record.rounds, t)}
                            held={held}
                          />
                        )
                      }
                    />
                  )}
                </div>
                <LedgerTable events={record.events} />
              </div>
            )}
            {record && !setup && recordBuilt && record.events && (
              <WorthChecking
                built={recordBuilt}
                events={record.events}
                onEvent={toEvent}
                papers={missing}
                onPapers={toPapers}
                onCompany={record.rounds.company ? null : toCompany}
                companyPapers={record.rounds.company ? companyPapersFor(record.rounds.companyPapers).filter((p) => !p.marked?.have).map((p) => p.paper) : []}
                onCompanyPapers={toCompany}
                nameOf={eventName}
                naming={(t) => namingEvents(record.rounds, t)}
                held={held}
              />
            )}
            {record && !setup && (
              <div className="ledger">
                {/* One list of events at a time, so their fields' ids are the page's own (11j1a). */}
                <div className="ledger__events">
                  {tab === "ledger" && (
                    <RoundsView
                      part="record"
                      events={record.events}
                      you={you}
                      rounds={record.rounds}
                      onRounds={record.onRounds}
                      problem={record.problem}
                      tables={record.tables}
                      editing={editingRecord}
                      onEditing={setEditingRecord}
                      onCapTable={toCapTable}
                      onAddRound={null}
                      onBackToTable={onBackToTable}
                      direct={null}
                      warnings={warnings}
                      refusal={
                        refused && recordBuilt?.refusal
                          ? { event: refused, message: namingEvents(record.rounds, withoutCodes(recordBuilt.refusal.message.replace(/^inputs\.[^:]*: /, ""))) }
                          : null
                      }
                      trialNote={trialNames.length > 0 ? { names: trialNames, onGo: () => go("rounds") } : null}
                      later={asOfAt !== null && asOfAt + 1 < record.rounds.events.length ? { from: asOfAt + 1, date: tableAsOf } : null}
                    />
                  )}
                </div>
                <LedgerTable events={record.events} />
              </div>
            )}
          </CapTableEditor>
        </div>
        {/* 11l1: the record as of a date. */}
        <div role="tabpanel" id="panel-table" data-tab="table" aria-labelledby="tab-table" hidden={tab !== "table"}>
          {tab === "table" && (
            <CapTableAsOf
              table={dated && "message" in dated ? dated : tableView ? { view: tableView, line: tableLine, canModel: asOfAt !== null && asOfAt >= 0 } : null}
              asOf={tableAsOf}
              onAsOf={setTableAsOf}
              problem={problemFirst(fixRounds)}
              onModelFrom={onModelFrom ? modelFromTable : null}
              modelingAsOf={record?.rounds.asOf ?? null}
              onCsv={tableCsv}
              onExport={toggleExport}
              exporting={exporting}
              exportStatus={exportStatus}
            >
              {exportLedger && (
                <OcfExportPanel
                  // Its questions are the date's: a new date asks afresh.
                  key={tableAsOf}
                  ledger={exportLedger}
                  asOf={tableAsOf}
                  answers={ocfAnswers}
                  onAnswers={onOcfAnswers}
                  record={record ? { draft: record.rounds, onDraft: record.onRounds } : null}
                  waits={exportWaits}
                  onDownload={exportOcf}
                  status={downloaded}
                  onClose={() => {
                    setExporting(false);
                    setDownloaded(null);
                    setTimeout(() => document.getElementById("as-of-export")?.focus(), 0);
                  }}
                />
              )}
            </CapTableAsOf>
          )}
        </div>
        {/* 11l2: each holder's history. */}
        <div role="tabpanel" id="panel-holders" data-tab="holders" aria-labelledby="tab-holders" hidden={tab !== "holders"}>
          {tab === "holders" &&
            (histories ? (
              <Holders histories={histories} chosen={holderShown} onChoose={setHolderShown} problem={problemFirst(fixRounds)} payout={holderPayout} onCsv={historyFile} />
            ) : (
              <section className="card holders">
                <h2>Each holder's history</h2>
                <p>There's no record to read yet{draftError ? ": the cap table has a problem to fix first." : "."}</p>
              </section>
            ))}
        </div>
      </div>

      <div role="tabpanel" id="part-panel-modeling" aria-labelledby="part-modeling" hidden={where.part !== "modeling"}>
        <TabList className="tabs" label="Modeling" items={MODELING_TABS} current={tab} onPick={go} tabId={(t) => `tab-${t}`} panelId={(t) => `panel-${t}`} />
        <div role="tabpanel" id="panel-rounds" data-tab="rounds" aria-labelledby="tab-rounds" hidden={tab !== "rounds"}>
          {tab === "rounds" && nothingToPay && <NothingYet what="model" onLedger={() => go("ledger")} />}
          {tab === "rounds" && !nothingToPay && (
            <>
              <ModelingStart record={record ? { rounds: record.rounds, onRounds: record.onRounds } : null} table={record ? null : { date: tableDate, imported }} onExitTerms={toExitTerms} />
              {/* 11j2c2: a trial event recorded from its papers is the record's now, on the Ledger, and no longer Modeling's. */}
              {recorded && record?.rounds.events.some((e) => e.key === recorded.key) && (
                <p className="notice notice--pointer" role="status" id="recorded-from-trial" tabIndex={-1}>
                  <strong>Now on the Ledger: {recorded.title.replace(/^A /, "a ")},</strong> to record from the papers. Its numbers are blank there, with the trial's beside each.
                  It's no longer one of Modeling's trial events, so it isn't counted twice.{" "}
                  <button type="button" className="link-button" onClick={toRecorded}>
                    Go to it on the Ledger
                  </button>
                </p>
              )}
              <RoundsView
                part="trials"
                onRecordTrial={recordTrial}
                events={trials.events}
                you={you}
                rounds={trials.rounds}
                onRounds={trials.onRounds}
                problem={trials.problem}
                tables={trials.tables}
                editing={editingTrials}
                onEditing={setEditingTrials}
                onCapTable={toCapTable}
                onAddRound={trials.rounds ? null : addRound}
                onBackToTable={onBackToTable}
                direct={record || trials.rounds ? null : { imported, outstanding: convertibles?.its ?? null, many: convertibles?.many ?? false }}
                {...(record ? { onRecord: () => go("ledger") } : {})}
              />
            </>
          )}
        </div>

        <div role="tabpanel" id="panel-payouts" data-tab="payouts" aria-labelledby="tab-payouts" hidden={tab !== "payouts"}>
          {nothingToPay ? (
            <>
              <NothingYet what="pay out" onLedger={() => go("ledger")} />
              {notice}
            </>
          ) : good && exit && pc ? (
            <>
            {roundsProblem && (
              <div className={`notice notice--problem${onlyBlanks(roundsProblem) ? " notice--finish" : ""}`} role="status">
                {/* From the 11j2b2 review: the part the change was in, the record on the Ledger or Modeling's trial events. */}
                <strong>
                  {onlyBlanks(roundsProblem)
                    ? `${record?.problem ? "The record, on the Ledger, isn't" : "Modeling's trial events aren't"} finished, so these payouts are from before your last change.`
                    : `Your last change to ${record?.problem ? "the record, on the Ledger," : "Modeling's trial events"} has a problem, so these payouts are from before it.`}
                </strong>{" "}
                {onlyBlanks(roundsProblem) ? `Left to fill in: ${blanksText(roundsProblem)}.` : roundsProblem.message}{" "}
                <button type="button" className="link-button" onClick={fixRounds}>
                  {onlyBlanks(roundsProblem) ? "Finish it" : "Fix it"}
                </button>
              </div>
            )}
            {draftError && (
              <div className={`notice notice--problem${draftError.blank ? " notice--finish" : ""}`} role="status">
                {/* 11l3, item 4: where the change was, the cap table or the sale's terms below; and blanks are what's left to finish. */}
                {/* A blank in the exit terms can come of a change elsewhere, a note added say, so it says what isn't finished. */}
                <strong>
                  {draftError.blank
                    ? `${draftError.where === "sale" ? "The exit terms, below, aren't" : "The cap table isn't"} finished, so these payouts are from before your last change.`
                    : `Your last change to ${draftError.where === "sale" ? "the exit terms, below," : "the cap table"} has a problem, so these payouts are from before it.`}
                </strong>{" "}
                {draftError.blank ? `Left to fill in: ${finishList((draftError.blanks ?? []).map((b) => b.name))}.` : draftError.message}{" "}
                <button type="button" className="link-button" onClick={fixIt}>
                  {draftError.blank ? "Finish it" : "Fix it"}
                </button>
              </div>
            )}
            {/* 11c2: on a cap table entered directly or imported, the SAFEs and notes outstanding, and where to see what they convert into. */}
            {convertibles && (
              <p className="notice notice--pointer">
                {convertibles.what} {convertibles.many ? "are" : "is"} outstanding on this cap table. To see what {convertibles.many ? "they" : "it"} would
                convert into at the next round, add one on the{" "}
                <button type="button" className="link-button" onClick={toAddRound}>
                  Rounds tab
                </button>
                .
              </p>
            )}
            {solved.ok ? (
              <FounderView pc={pc} range={exit.range} answer={solved.answer} exitValue={exitValue} you={you} onChooseYou={(id) => onYouKey(keyOf(id))} breakpoints={analysis} />
            ) : (
              <p className="card card--quiet">
                The engine couldn't settle on an answer at {shortDollars(exitValue)}: {solved.message}
              </p>
            )}
            {notice}
            <ExitSlider range={exit.range} value={exitValue} onChange={setExitValue} breakpoints={ready ? ready.breakpoints : []} onRange={(high) => toField(high ? fieldId.rangeHigh : fieldId.rangeLow)} />
            {analysis.status === "computing" && <p className="card card--quiet">Working out the curves and breakpoints…</p>}
            {analysis.status === "error" && <p className="card card--quiet">Couldn't work out the curves and breakpoints: {withoutCodes(analysis.message)}</p>}
            {ready && (
              <PayoffChart
                // A new range starts the chart over at the whole range.
                key={`${exit.range[0].toString()}-${exit.range[1].toString()}`}
                pc={pc}
                curve={ready.curve}
                breakpoints={ready.breakpoints.map((b) => new D(b.exitValue))}
                yours={yours}
                range={exit.range}
                exitValue={exitValue}
                onExitValue={setExitValue}
                you={you}
              />
            )}
            {solved.ok && <PayoutTable pc={pc} answer={solved.answer} exitValue={exitValue} you={you} />}
            {exit.paymentSchedules && <PaymentsView pc={pc} schedules={exit.paymentSchedules} you={you} exitValue={exitValue} />}
            {ready && <BreakpointList breakpoints={ready.breakpoints} changes={changes} yourName={yourName} exitValue={exitValue} onExitValue={setExitValue} />}
            </>
          ) : (
            <>
              <NoPayoutsYet problem={(!checked.ok && saleLimitText(checked.error, built.json.cap_table)) || (draftError?.message ?? "")} rounds={roundsProblem} onFixRounds={fixRounds} />
              {notice}
            </>
          )}
          {/* The sale's terms are Modeling's (11j1b): its date, carve-out and payment schedules, and the range, beside the payouts. */}
          <SaleTerms draft={draft} onDraft={onDraft} error={draftError} />
        </div>
      </div>
    </main>
    </LeftFields.Provider>
  );
}

const PARTS: { id: PartId; label: string }[] = [
  { id: "cap_table", label: "Cap table" },
  { id: "modeling", label: "Modeling" },
];
/** The Cap table part's tabs: the Ledger, the Table (11l1) and Holders (11l2). */
const CAP_TABLE_TABS: { id: TabId; label: string }[] = [
  { id: "ledger", label: "Ledger" },
  { id: "table", label: "Table" },
  { id: "holders", label: "Holders" },
];
const MODELING_TABS: { id: TabId; label: string }[] = [
  { id: "rounds", label: "Rounds" },
  { id: "payouts", label: "Payouts" },
];
/** The part a tab is in. */
const partOf = (tab: TabId): PartId => (tab === "ledger" || tab === "table" || tab === "holders" ? "cap_table" : "modeling");

/** "a SAFE and Series B Preferred", "a SAFE, Options granted and Series B Preferred". */
function listOf(items: string[]): string {
  return items.length <= 2 ? items.join(" and ") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** A row of tabs, with the keys screen-reader users expect: arrows to move between them, Home and End for the first and last. */
function TabList<T extends string>(props: {
  className: string;
  label: string;
  items: { id: T; label: string }[];
  current: T;
  onPick: (id: T) => void;
  tabId: (id: T) => string;
  panelId: (id: T) => string;
}) {
  const { className, label, items, current, onPick, tabId, panelId } = props;
  const onKeyDown = (e: React.KeyboardEvent) => {
    const at = items.findIndex((t) => t.id === current);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = items[(to + items.length) % items.length]!.id;
    onPick(next);
    // Once the tab it opens is shown.
    setTimeout(() => document.getElementById(tabId(next))?.focus(), 0);
  };
  return (
    <div className={className} role="tablist" aria-label={label}>
      {items.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          id={tabId(t.id)}
          aria-selected={current === t.id}
          aria-controls={panelId(t.id)}
          tabIndex={current === t.id ? 0 : -1}
          onClick={() => onPick(t.id)}
          onKeyDown={onKeyDown}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
