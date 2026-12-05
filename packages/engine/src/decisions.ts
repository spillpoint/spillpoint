// Who converts and who exercises at an exit value (SPEC, Conversion decisions;
// Options and warrants). The engine solves for the stable decisions directly
// (E15), not by trying every combination as the reference does:
//
// - Options follow the common price (E16). For any set of conversions and
//   warrant exercises, the option classes are exercised lowest strike first,
//   for as long as the next class strictly gains by exercising (E5: a tie
//   means no).
// - Each warrant decides for itself (E4), alongside the series: it is one of
//   the free decision-makers below, and "switching" means exercising or not.
//   So does each note that can convert: converting or being repaid.
// - The SAFEs' greater-of comes last (E20). Under each set of the series',
//   warrants' and notes' decisions, each SAFE still outstanding takes the
//   greater of its Cash-Out and Conversion Amounts, as its text pays it given
//   those decisions, with the options settled under each choice. So a series
//   or note weighing a switch weighs it with the SAFEs re-settled after it.
//   Where several SAFEs could settle more than one way, each converting only
//   because the others do, they take the most conversions (Jordan, after
//   #71). The SAFEs' answer is found from "every SAFE converts", dropping
//   those that would rather take cash, not by weighing every combination.
// - A SAFE, a note or a series converts, and a warrant is exercised, only
//   when that strictly pays more (X16, E20), so where it is indifferent but
//   its choice changes what others get, the outcome from below holds (E13).
// - A conversion group decides first (E17). For each of its two choices the
//   other series settle; the group then votes (E11) on the two outcomes.
// - The series outside a group, the warrants and the notes are solved by
//   checking every combination when there are 12 or fewer of them (05c5).
//   Where more than one is stable and they pay holders differently, the
//   engine stops with a plain message, naming what could go either way, and
//   doesn't pick one (E8; Jordan, after #73). Above 12 they're solved from
//   both ends: from "nobody converts" and from "everyone converts", one at a
//   time makes the switch that gains it the most, until no one wants to
//   switch. If the two ends agree, that is the answer; if not, both are
//   stable and pay holders differently, so the engine stops as above (E8).
//   Going round in a circle is an error.
// - Where several decision sets pay everyone the same, the reported one has
//   the fewest conversions and exercises (E5).
// - Work is reused from one exit value to the next (05c4). With the decisions
//   fixed, every amount paid is a straight line until the waterfall's formula
//   changes (lines.ts). Option exercise and the SAFEs' answer for each set of
//   decisions are kept with the comparisons they turned on, each with the
//   interval where it comes out the same way. Elsewhere only the comparisons
//   whose interval has run out are made again, and if each comes out as
//   before, so does the result. The answers reported are run exactly. Since
//   10j each set of decisions keeps its last few results and lines, so a set
//   read ahead and then behind, as the breakpoint finder reads them, needn't
//   be worked out again; and lets them go once the finder has passed them,
//   two stretches on, or solve two exit values on (moveOn). The answer at
//   each breakpoint is kept, worked out as the finder passes it, for solve
//   there after.

import type { Decimal } from "decimal.js";

import { D, TIE, ZERO, moreThan, sameAmount, toCents } from "./decimal.ts";
import { NoAnswerError } from "./errors.ts";
import { money } from "./reasons.ts";
import { EVERYWHERE, inside, meet, nextStep, passed, pastZero, payoutWithLines, signHolds, stepOf } from "./lines.ts";
import type { Interval, Line, PayoutLines } from "./lines.ts";
import type { ConversionGroup, OptionClass } from "./model.ts";
import { publicPayout, settle, working } from "./waterfall.ts";
import type { Decisions, Payout, Prepared, PreparedCapTable, Settlement } from "./waterfall.ts";
import { possessive } from "./words.ts";

/** One stable answer: the decisions and what they pay. */
export interface Answer {
  decisions: Decisions;
  payout: Payout;
}

/** An answer as the solver works with it, its payout with the finder's workings (Settlement). Internal. */
export interface Worked {
  decisions: Decisions;
  payout: Settlement;
}

export interface Solution {
  exitValue: Decimal;
  /**
   * Exactly one stable answer. Where a second is stable and pays holders differently, solve stops with a
   * NoAnswerError naming them (E8); answers that pay every holder the same are one (E5). A list, so that reporting
   * both, on the later list, can come without a break.
   */
  answers: Answer[];
}

/** How the solver searches. Internal: since 05c5 every combination is checked with 12 or fewer decision-makers anyway (the naming review, item 8). */
interface SolveOptions {
  /** Check every combination even when the two ends agree. Tests use it to confirm both routes give the same answers. */
  checkEveryCombination?: boolean;
}

/** E15: the most series whose every combination the engine will check. */
export const MAX_CHECKED = 12;

/** Group vote shares that differ by less than this are equal; 40-digit division can leave a trace. */
const SHARE_TIE = new D("1e-30");

/** Who converts, who exercises, and what each holder gets at one exit value. */
export function solve(pc: PreparedCapTable, exitValue: Decimal): Solution {
  const w = working(pc);
  // Each exit value asked for is a step of reading the table: what neither it nor the one before reads is let go (10j).
  moveOn(w);
  return solveWorking(w, exitValue);
}

/** solve on a table's working quantities: for a caller in the engine that works them out once for many exit values. Internal. */
export function solveWorking(pc: Prepared, exitValue: Decimal): Solution {
  const known = ANSWERS_AT.get(pc)?.get(exitValue.toString());
  if (known) return { exitValue, answers: known.map((d) => exactAnswer(pc, exitValue, d)) };
  return new AtExit(pc, exitValue, {}).solve();
}

/**
 * The decisions of each answer at every breakpoint, worked out as the breakpoint finder passes it (10j). The page asks
 * for the answer at each breakpoint once the search is done, and by then the finder has let go the lines the solver
 * would weigh it on (moveOn): weighing it again would run the waterfall for every set of decisions it compares. Worked
 * out while they're kept, the answer there costs one run of the waterfall, for its payout. The same decisions either
 * way: lines only spare runs of the waterfall.
 */
const ANSWERS_AT = new WeakMap<Prepared, Map<string, Decisions[]>>();

/** Work out and keep the answer's decisions at a breakpoint, for solve there later. Internal. */
export function keepAnswerAt(pc: Prepared, exitValue: Decimal): void {
  let decisions: Decisions[];
  try {
    decisions = new AtExit(pc, exitValue, {}).decide().map((a) => a.decisions);
  } catch {
    // Where it can't be worked out, nothing is kept: solve there works it out, and says why, as before.
    return;
  }
  let byValue = ANSWERS_AT.get(pc);
  if (!byValue) ANSWERS_AT.set(pc, (byValue = new Map()));
  byValue.set(exitValue.toString(), decisions.map((d) => ({ converted: new Set(d.converted), exercised: new Set(d.exercised) })));
}

/**
 * An answer with its payout run exactly: what the solver reports, whatever lines it weighed it on. Its decisions are
 * its own copies: the solver keeps the sets it settled on across exit values, and a caller changing an answer must
 * not change the next one (10c).
 */
function exactAnswer(pc: Prepared, x: Decimal, d: Decisions): Answer {
  const decisions = { converted: new Set(d.converted), exercised: new Set(d.exercised) };
  return { decisions, payout: publicPayout(settle(pc, x, decisions)) };
}

/** solve, checking every combination even where the two ends agree: the tests' check that both routes agree. Internal. */
export function solveCheckingEveryCombination(pc: PreparedCapTable, exitValue: Decimal): Solution {
  return new AtExit(working(pc), exitValue, { checkEveryCombination: true }).solve();
}

// ---------- the choice among series that decide for themselves (E15) ----------

/**
 * Series that each decide for themselves whether to convert, and what each
 * set of conversions pays them. The engine builds this from the waterfall;
 * tests build artificial ones to reach E15's rarer paths. Internal: not part
 * of the package's public API.
 */
export interface Choice {
  players: readonly string[];
  /** What a player gets when exactly this set of players converts. */
  value(converted: ReadonlySet<string>, player: string): Decimal;
  /** Whether two sets pay every holder the same. */
  samePayouts(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean;
  /** Conversions plus exercises, for the tie-break (E5). */
  size(converted: ReadonlySet<string>): number;
  /** Players that switch on only when that strictly pays more, even when switching would change what others get (X16). */
  strict?(player: string): boolean;
  /** Where the choice is made, for messages: "At $1,000,000.00". */
  where: string;
}

export interface Settled {
  /** One set of conversions per distinct stable answer, simplest first (E5). */
  sets: Set<string>[];
  /** False when there were more than MAX_CHECKED players and the two ends disagreed (E15). */
  complete: boolean;
}

function key(ids: ReadonlySet<string>): string {
  return [...ids].sort().join("\u0000");
}

function toggled(ids: ReadonlySet<string>, id: string): Set<string> {
  const out = new Set(ids);
  if (out.has(id)) out.delete(id);
  else out.add(id);
  return out;
}

/** E15: solve from both ends; check every combination if they disagree and there are few enough players. Internal. */
export function settleChoice(choice: Choice, checkEveryCombination = false): Settled {
  // X16: a strict player that is switched on must do strictly better than switching off.
  const wantsOff = (set: ReadonlySet<string>, p: string) =>
    choice.strict?.(p) === true && set.has(p) && !moreThan(choice.value(set, p), choice.value(toggled(set, p), p));
  const isStable = (set: ReadonlySet<string>) =>
    choice.players.every((p) => !moreThan(choice.value(toggled(set, p), p), choice.value(set, p)) && !wantsOff(set, p));
  const simpler = (a: ReadonlySet<string>, b: ReadonlySet<string>) =>
    choice.size(a) - choice.size(b) || key(a).localeCompare(key(b));

  const fromEnd = (everyoneConverts: boolean): Set<string> => {
    let set = new Set(everyoneConverts ? choice.players : []);
    const seen = new Set<string>();
    for (;;) {
      if (seen.has(key(set))) {
        throw new NoAnswerError(`${choice.where} solving from "${everyoneConverts ? "everyone" : "nobody"} converts" went round in a circle (E15).`);
      }
      seen.add(key(set));
      let best: string | null = null;
      let bestGain = ZERO;
      for (const p of choice.players) {
        const now = choice.value(set, p);
        const after = choice.value(toggled(set, p), p);
        // A strict player switches off on a tie too (X16); a real gain still goes first.
        if ((moreThan(after, now) || wantsOff(set, p)) && (best === null || after.minus(now).gt(bestGain))) {
          best = p;
          bestGain = after.minus(now);
        }
      }
      if (best === null) return set;
      set = toggled(set, best);
    }
  };

  // E5: drop any conversion that changes no payout and keeps the answer stable.
  const simplest = (set: Set<string>): Set<string> => {
    let current = set;
    for (let changed = true; changed; ) {
      changed = false;
      for (const p of choice.players) {
        if (!current.has(p)) continue;
        const candidate = toggled(current, p);
        if (choice.samePayouts(candidate, current) && isStable(candidate)) {
          current = candidate;
          changed = true;
        }
      }
    }
    return current;
  };

  const everyCombination = (): Set<string>[] => {
    const found: Set<string>[] = [];
    for (let mask = 0; mask < 2 ** choice.players.length; mask++) {
      const set = new Set(choice.players.filter((_, i) => mask & (1 << i)));
      if (!isStable(set)) continue;
      const same = found.findIndex((f) => choice.samePayouts(f, set));
      if (same < 0) found.push(set);
      else if (simpler(set, found[same]!) < 0) found[same] = set;
    }
    if (found.length === 0) throw new NoAnswerError(`${choice.where} no set of decisions is stable.`);
    return found.sort(simpler);
  };

  if (checkEveryCombination) return { sets: everyCombination(), complete: true };
  const low = fromEnd(false);
  const high = fromEnd(true);
  if (choice.samePayouts(low, high)) return { sets: [simplest(low)], complete: true };
  if (choice.players.length <= MAX_CHECKED) return { sets: everyCombination(), complete: true };
  return { sets: [simplest(low), simplest(high)].sort(simpler), complete: false };
}

// ---------- one exit value ----------

/** Whether two payouts pay every security the same, and so every holder (E9). */
function samePayouts(a: Settlement, b: Settlement): boolean {
  return [...a.bySecurity].every(([id, v]) => sameAmount(v, b.bySecurity.get(id)!));
}

// ---------- results that hold over an interval of exit values (05c4) ----------

/**
 * Where a result worked out at one exit value still holds: an open interval,
 * or null for that exit value alone. Every comparison it made comes out the
 * same way there, at least a billionth of a dollar from turning, and every
 * payout it read stays on its lines (lines.ts).
 */
type Holds = Interval | null;

function narrow(h: Holds, i: Holds): Holds {
  return h === null || i === null ? null : meet(h, i);
}

/** An answer as the solver weighs it: with its payout's lines, if known, and where it holds. */
interface Weighed extends Worked {
  lines: PayoutLines | null;
  holds: Holds;
}

/** One amount a comparison reads, with its line, if known, and where that line holds. */
interface Side {
  value: Decimal;
  line: Line | null;
  holds: Holds;
}

/** What an option class not exercised gets: nothing, at every exit value. */
const NOTHING: Side = { value: ZERO, line: { a: ZERO, b: ZERO }, holds: EVERYWHERE };

function side(w: Weighed, id: string): Side {
  return { value: w.payout.bySecurity.get(id)!, line: w.lines?.security(id) ?? null, holds: w.holds };
}

/** Whether a is more than b by at least the tie threshold (E14), and where that answer holds. */
function exceeds(x: Decimal, a: Side, b: Side): { yes: boolean; holds: Holds } {
  const yes = moreThan(a.value, b.value);
  if (!a.line || !b.line) return { yes, holds: null };
  const sign = signHolds({ a: a.line.a.minus(b.line.a).minus(TIE), b: a.line.b.minus(b.line.b) }, x);
  return { yes, holds: narrow(narrow(sign, a.holds), b.holds) };
}

/** A comparison a kept result turned on: what it compared, how it came out, and where that holds. */
interface Check<T> {
  what: T;
  yes: boolean;
  holds: Holds;
}

/** A kept result's comparisons, with where they all hold as last worked out. */
interface Kept<T> {
  checks: Check<T>[];
  holds: Holds;
}

/**
 * Whether every comparison a kept result turned on comes out the same way at
 * x, comparing again only those whose interval has run out; if so, where they
 * all hold. A result whose comparisons all come out the same is the same
 * result: the steps that reached it are taken the same way. Inside where they
 * all held last time, none has run out, so that is the answer (10j).
 */
function recheck<T>(x: Decimal, known: Kept<T>, compare: (what: T) => { yes: boolean; holds: Holds }): Holds | false {
  if (known.holds && inside(known.holds, x)) return known.holds;
  let holds: Holds = EVERYWHERE;
  for (const c of known.checks) {
    if (!c.holds || !inside(c.holds, x)) {
      const now = compare(c.what);
      if (now.yes !== c.yes) return false;
      c.holds = now.holds;
    }
    holds = narrow(holds, c.holds);
  }
  known.holds = holds;
  return holds;
}

/** The option exercise a set of decisions settles to (E16): each comparison of one class's payout in two exercise sets, or against nothing. */
interface OptionCompare {
  a: Set<string> | null;
  b: Set<string> | null;
  id: string;
}

/** The SAFEs' answer under a set of decisions (E20): each comparison of one SAFE's payout converting and taking cash. */
interface SafeCompare {
  on: Set<string>;
  off: Set<string>;
  fid: string;
}

/** One set of decisions' kept results, and the step they were last read on (moveOn). */
interface KeptResults<T> {
  list: T[];
  read: number;
}

/**
 * One prepared cap table's kept results of one kind: each set of decisions with results kept, the least recently read
 * first. A result is a few comparisons, a small part of what a set's lines take, so they're let go as lines are, by
 * the step (moveOn), but not counted against main's (keepLines).
 */
interface ResultsKept<T> {
  byKey: Map<string, KeptResults<T>>;
}

/** What each set of decisions settled to, kept across exit values for each prepared cap table, with the comparisons it turned on. */
const OPTIONS_SETTLED = new WeakMap<Prepared, ResultsKept<Kept<OptionCompare> & { exercised: Set<string> }>>();
const SAFES_SETTLED = new WeakMap<Prepared, ResultsKept<Kept<SafeCompare> & { path: Set<string>[] }>>();

/**
 * The next step of reading a prepared cap table (10j): the breakpoint finder begins its next stretch up, or a caller
 * asks solve for another exit value. What a set of decisions settled to, and its lines, are let go once neither of the
 * last two steps has read them (nextStep): the finder has passed them. Internal.
 */
export function moveOn(pc: Prepared, from: Decimal | null = null): void {
  const step = nextStep(pc, from);
  for (const store of [OPTIONS_SETTLED, SAFES_SETTLED] as WeakMap<Prepared, ResultsKept<unknown>>[]) {
    const results = store.get(pc);
    if (!results) continue;
    // The least recently read come first: past the first that isn't passed, none is.
    for (const [k, e] of results.byKey) {
      if (!passed(e.read, step)) break;
      results.byKey.delete(k);
    }
  }
}

/**
 * How many results each set of decisions keeps, the last one used first. The breakpoint finder reads a set of
 * choices ahead as it follows a gain, then behind as it checks a stretch (10j), so each set keeps more than one.
 */
const KEPT_RESULTS = 4;

/** One set of decisions' kept results, and the store they count in. */
interface KeptHere<T> {
  results: ResultsKept<T>;
  key: string;
  entry: KeptResults<T>;
}

/** The results kept for one set of decisions, for each prepared cap table, read on this step. */
function kept<T>(store: WeakMap<Prepared, ResultsKept<T>>, pc: Prepared, k: string): KeptHere<T> {
  let results = store.get(pc);
  if (!results) store.set(pc, (results = { byKey: new Map() }));
  let entry = results.byKey.get(k);
  if (entry) {
    // Read now: the last in the order the least recently read are let go in.
    results.byKey.delete(k);
    results.byKey.set(k, entry);
    entry.read = stepOf(pc);
  } else entry = { list: [], read: stepOf(pc) };
  return { results, key: k, entry };
}

/**
 * A kept result that holds at x: one where every comparison it turned on held when last made, or else the last one
 * used, its comparisons made again where they've run out (recheck). Null if neither comes out the same.
 */
function reuse<T, R extends Kept<T>>(x: Decimal, list: R[], compare: (what: T) => { yes: boolean; holds: Holds }): { result: R; holds: Holds } | null {
  const i = list.findIndex((r) => r.holds !== null && inside(r.holds, x));
  if (i >= 0) {
    const result = list[i]!;
    if (i > 0) list.unshift(...list.splice(i, 1));
    return { result, holds: result.holds };
  }
  const last = list[0];
  const holds = last ? recheck(x, last, compare) : false;
  return holds === false ? null : { result: last!, holds };
}

/** Keep a set of decisions' new result, the last used first. */
function keep<R>({ results, key, entry }: KeptHere<R>, result: R): void {
  if (!results.byKey.has(key)) results.byKey.set(key, entry);
  entry.list.unshift(result);
  if (entry.list.length > KEPT_RESULTS) entry.list.pop();
}

/** What decides the answer at one exit value: the answer, and how far each deciding quantity is from changing it. */
export interface Snapshot {
  answer: Worked;
  /**
   * Each quantity whose sign decides something: a tier not yet paid in full,
   * a cap not yet reached, the next option class's net if exercised, a
   * series' gain from switching, a group voter's preference. The key names
   * the quantity and the decisions it belongs to, so a change of decisions
   * changes the keys. Between changes, every one moves in a straight line.
   */
  margins: Map<string, Decimal>;
  /** The same margins, by the set of choices each belongs to: one tree for each answer weighed (10j). */
  units: Unit[];
}

/**
 * One set of choices among those an answer's margins come from, as the breakpoint finder follows it (10j). The answer
 * itself is a "top" unit: a change in its own margins, or in a gain that decides it, changes what it pays. The rest
 * are what its gains compare it with, and only bend those gains:
 * - "alternative": a free series, warrant or note switched, with the SAFEs re-settled after it (E20);
 * - "step": a set of SAFEs converting on the SAFEs' way down from "every SAFE converts" (E20);
 * - "switch": one SAFE switched at the SAFEs' last set, or at a step.
 * A unit's children are what its own gains compare it with. A child's gain is its amount less its parent's. A switch
 * under a step decides the step's parent, and every other child decides its parent: where that gain reaches zero, the
 * parent's own decisions change. Internal.
 */
export interface Unit {
  spec: UnitSpec;
  /** Its own margins: its tiers not yet paid in full, its caps, its next option class's net, and the like. */
  own: Map<string, Decimal>;
  /** The amounts its gains, and its parent's gains, read from it. */
  value: Map<string, Decimal>;
  /** For an alternative or a switch: the key of its gain from switching, and the security it's the gain of. */
  gain: { key: string; id: string } | null;
  /** A payout it reads curves (X17): its margins aren't straight lines. */
  curved: boolean;
  children: Unit[];
}

/** How to read one unit again at another exit value, by itself (unitAt). Internal. */
export type UnitSpec =
  | { kind: "top"; label: string }
  | { kind: "alternative"; label: string; top: string; base: ReadonlySet<string>; sid: string }
  | { kind: "step"; label: string; prefix: string; leaders: ReadonlySet<string>; visited: ReadonlySet<string> }
  | { kind: "switch"; label: string; at: string; choices: ReadonlySet<string>; fid: string };

/**
 * The flat margins of a tree of units, in the order the finder has always read them: each unit's own, then its
 * children's, then its gain.
 */
function flatten(units: Unit[], into = new Map<string, Decimal>()): Map<string, Decimal> {
  const walk = (u: Unit, parent: Unit | null) => {
    for (const [k, v] of u.own) into.set(k, v);
    for (const c of u.children) walk(c, u);
    if (u.gain && parent) into.set(u.gain.key, u.value.get(u.gain.id)!.minus(parent.value.get(u.gain.id)!));
  };
  for (const u of units) walk(u, null);
  return into;
}

/** One comparison a stability watch keeps: player p at a set of choices, and how it came out until when. */
interface Watched {
  set: Set<string>;
  p: string;
  gains: boolean;
  keeps: boolean;
  until: Decimal | null;
}

/**
 * Which sets of the series', warrants' and notes' choices are stable, followed
 * along a stretch of exit values (05c5; Jordan, after #73). Each set's
 * stability turns on comparisons of what a player gets switching and staying,
 * with the SAFEs re-settled. Each is kept with how it came out and the exit
 * value until which that holds, and only those that have run out are compared
 * again. Where more than one set is stable, every combination is checked, and
 * the plain message stops the finder. Internal: the breakpoint finder's.
 */
export class StabilityWatch {
  private readonly pc: Prepared;
  private watched: Watched[] | null = null;
  /** False where it can't follow: past 12 decision-makers (E15), fewer than two, or payouts that curve (X17). */
  following = true;

  constructor(pc: Prepared) {
    this.pc = pc;
  }

  /**
   * Compares again what has run out by y, checks that one set is stable for
   * each group decision, and returns the next exit value to look again; null
   * if nothing changes before the end of the range, or if it isn't following.
   */
  at(y: Decimal): Decimal | null {
    if (!this.following) return null;
    const ex = new AtExit(this.pc, y, {});
    const { free, fixed, strict } = ex.watchedPlayers();
    if (free.length < 2 || free.length > MAX_CHECKED) {
      this.following = false;
      return null;
    }
    if (this.watched === null) {
      this.watched = [];
      for (const f of fixed) {
        for (let mask = 0; mask < 2 ** free.length; mask++) {
          const set = new Set([...f, ...free.filter((_, i) => mask & (1 << i))]);
          for (const p of free) this.watched.push({ set, p, gains: false, keeps: false, until: y });
        }
      }
    }
    let next: Decimal | null = null;
    for (const w of this.watched) {
      if (w.until !== null && !w.until.gt(y)) {
        const c = ex.watchOne(w.set, w.p);
        if (c === null) {
          this.following = false;
          return null;
        }
        Object.assign(w, c);
      }
      if (w.until !== null && (next === null || w.until.lt(next))) next = w.until;
    }
    // A set is stable when no one gains by switching, and a strict player that's on does strictly better on (X16).
    const unstable = new Set<string>();
    for (const w of this.watched) if (w.gains || (strict(w.p) && w.set.has(w.p) && !w.keeps)) unstable.add(key(w.set));
    const sets = new Set(this.watched.map((w) => key(w.set)));
    if (sets.size - unstable.size !== fixed.length) ex.answerHere();
    return next;
  }
}

/** How far beside a reading whose lines aren't known yet the next one is taken, in dollars. */
const UNCERTAIN_STEP = new D("1e-6");

/** The answer at one exit value with its margins, for the breakpoint finder. Internal. */
export function snapshotAt(pc: Prepared, exitValue: Decimal): Snapshot {
  return new AtExit(pc, exitValue, {}).snapshot();
}

/** One unit of a snapshot read again at another exit value, by itself (10j): a step without its switches when `withChildren` is false. Internal. */
export function unitAt(pc: Prepared, exitValue: Decimal, spec: UnitSpec, withChildren = true): Unit {
  return new AtExit(pc, exitValue, {}).readUnit(spec, withChildren);
}

class AtExit {
  private readonly pc: Prepared;
  private readonly x: Decimal;
  private readonly options: SolveOptions;
  private readonly settled = new Map<string, Weighed>();
  /** Option classes in the order they come into the money: lowest strike first. */
  private readonly optionClasses: OptionClass[];
  private readonly group: ConversionGroup | null;
  /** Convertible series outside a group, warrants and notes that can convert: each decides for itself (E4, E15). */
  private readonly free: string[];
  private readonly warrants: Set<string>;
  /** SAFEs still outstanding: they follow everyone else's decisions (E20). */
  private readonly safes: string[];
  private readonly followedCache = new Map<string, Weighed>();
  /** How many option classes the last settling exercised: where the next one starts looking (E16). */
  private lastExercised: number | null = null;
  /** For each set of the others' choices, the sets of SAFEs converting that settling them went through, the answer's last (E20). */
  private readonly followedPaths = new Map<string, Set<string>[]>();

  constructor(pc: Prepared, x: Decimal, options: SolveOptions) {
    this.pc = pc;
    this.x = x;
    this.options = options;
    this.optionClasses = [...pc.options.values()]
      .filter((o) => pc.shares.get(o.id)!.gt(0))
      .sort((a, b) => a.strike.cmp(b.strike) || a.id.localeCompare(b.id));
    this.group = pc.capTable.conversionGroups[0] ?? null;
    const grouped = new Set(this.group?.series ?? []);
    this.warrants = new Set([...pc.warrants.keys()].filter((id) => pc.shares.get(id)!.gt(0)));
    this.free = [...pc.preferred.values()]
      .filter((s) => s.participation !== "participating" && !grouped.has(s.id) && pc.shares.get(s.id)!.gt(0))
      .map((s) => s.id)
      .concat([...this.warrants], [...pc.notes.values()].filter((t) => t.canConvert).map((t) => t.note.id));
    this.safes = [...pc.safes.keys()];
  }

  private get where(): string {
    return `At $${toCents(this.x)}`;
  }

  solve(): Solution {
    return { exitValue: this.x, answers: this.decide().map((a) => exactAnswer(this.pc, this.x, a.decisions)) };
  }

  /** The stable answers, as weighed: on lines where they hold, so their payouts are run exactly to report (solve). */
  decide(): Weighed[] {
    if (!this.group) return this.settleFree(new Set()).answers;
    const { converting, staying } = this.groupChoices();
    return [this.groupVotes(converting, staying) ? converting : staying];
  }

  /** The same, as the breakpoint finder works with it: the settlement, with its workings. */
  private exactWorked(a: Worked): Worked {
    return { decisions: a.decisions, payout: settle(this.pc, this.x, a.decisions) };
  }

  /** E17: for each of the group's two choices, everyone else settles. Each must settle one way. */
  private groupChoices(): { converting: Weighed; staying: Weighed } {
    const choice = (converts: boolean): Weighed => {
      const { answers, complete } = this.settleFree(converts ? new Set(this.group!.series) : new Set());
      if (answers.length !== 1 || !complete) {
        // More than one stable answer is stopped in settleFree; this is the list that may be incomplete, past 12.
        throw new NoAnswerError(
          `${this.where} the other series settle ${answers.length} ways when the group ` +
            `(${this.group!.series.join(", ")}) ${converts ? "converts" : "stays"}, so its vote has no single comparison (E17).`,
        );
      }
      return answers[0]!;
    };
    return { converting: choice(true), staying: choice(false) };
  }

  /** Each voter's preference for converting: its group payout converting minus staying (E11). */
  private voterMargins(converting: Worked, staying: Worked): Map<string, Decimal> {
    const members = new Set(this.group!.series);
    const onGroup = (a: Worked, holder: string) =>
      a.payout.lines.filter((l) => l.holder === holder && members.has(l.security)).reduce((sum, l) => sum.plus(l.amount), ZERO);
    const out = new Map<string, Decimal>();
    for (const p of this.pc.capTable.positions) {
      if (members.has(p.security) && !p.shares.isZero() && !out.has(p.holder)) {
        out.set(p.holder, onGroup(converting, p.holder).minus(onGroup(staying, p.holder)));
      }
    }
    return out;
  }

  /**
   * E11: each holder votes for conversion only if it does strictly better on
   * its group shares converting than staying; an indifferent holder votes to
   * stay. Votes are weighted by as-converted shares of the group's series.
   */
  private groupVotes(converting: Worked, staying: Worked): boolean {
    const group = this.group!;
    const members = new Set(group.series);
    const weight = new Map<string, Decimal>();
    for (const p of this.pc.capTable.positions) {
      if (!members.has(p.security) || p.shares.isZero()) continue;
      const asConverted = p.shares.times(this.pc.preferred.get(p.security)!.conversionRatio);
      weight.set(p.holder, (weight.get(p.holder) ?? ZERO).plus(asConverted));
    }
    const prefers = this.voterMargins(converting, staying);
    let yes = ZERO;
    let all = ZERO;
    for (const [holder, w] of weight) {
      all = all.plus(w);
      if (moreThan(prefers.get(holder)!, ZERO)) yes = yes.plus(w);
    }
    const share = yes.div(all);
    const atThreshold = share.minus(group.voteThreshold).abs().lt(SHARE_TIE);
    return group.voteRule === "at_least" ? atThreshold || share.gt(group.voteThreshold) : !atThreshold && share.gt(group.voteThreshold);
  }

  /** The choices in an answer that lead (E20): the series and notes converted and the warrants exercised. */
  private chosen(a: Worked): Set<string> {
    return new Set([...[...a.decisions.converted].filter((id) => !this.pc.safes.has(id)), ...[...a.decisions.exercised].filter((id) => this.warrants.has(id))]);
  }

  /**
   * The series outside the group, the warrants and the notes, settling around
   * fixed group conversions (E15), each weighing its choices with the SAFEs
   * following (E20). A series or note converts, and a warrant is exercised,
   * only when that strictly pays more: where it is indifferent but its choice
   * moves the SAFEs, as when its conversion joins their Liquidity
   * Capitalization (X1, X18), it keeps its preference, is repaid or isn't
   * exercised, so the outcome from below holds, as for X16 and E13. A warrant
   * at its series' preference per share is indifferent, but exercised into a
   * series keeping its preference it leaves the SAFEs' count (X1; 05c4, New,
   * Jordan to confirm).
   */
  private settleFree(fixed: ReadonlySet<string>): { answers: Weighed[]; complete: boolean } {
    const all = (set: ReadonlySet<string>) => this.followed(new Set([...fixed, ...set]));
    const { sets, complete } = settleChoice(
      {
        players: this.free,
        value: (set, p) => all(set).payout.bySecurity.get(p)!,
        samePayouts: (a, b) => samePayouts(all(a).payout, all(b).payout),
        size: (set) => all(set).decisions.converted.size + all(set).decisions.exercised.size,
        strict: (p) => this.pc.notes.has(p) || this.pc.preferred.has(p) || this.warrants.has(p),
        where: this.where,
      },
      // Every combination, so a second stable answer is never missed where the two ends agree (05c5).
      this.options.checkEveryCombination || this.free.length <= MAX_CHECKED,
    );
    const answers = sets.map(all);
    if (answers.length > 1) throw this.severalAnswers(answers);
    return { answers, complete };
  }

  /**
   * More than one stable answer that pays holders differently (E8; Jordan,
   * after #73): stop with a plain message, naming the series, warrants and
   * notes whose choices differ, rather than pick one. Two non-participating
   * series at the same price beside post-money SAFEs are the usual cause: each
   * one's conversion joins the SAFEs' count, so the SAFEs convert and dilute
   * it, and the other then keeps its preference.
   */
  private severalAnswers(answers: Worked[]): NoAnswerError {
    const choices = answers.map((a) => this.chosen(a));
    const ids = this.free.filter((id) => choices.some((c) => c.has(id) !== choices[0]!.has(id)));
    const holderName = (h: string) => this.pc.capTable.holders.find((x) => x.id === h)?.name ?? h;
    const name = (id: string) =>
      this.pc.preferred.get(id)?.name ?? this.pc.warrants.get(id)?.name ?? `${possessive(holderName(this.pc.notes.get(id)!.note.holder))} convertible note`;
    const names = ids.map(name);
    const named = names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
    const safes = this.safes.length > 0;
    const series = ids.map((id) => this.pc.preferred.get(id));
    const either = ids.length === 2 ? "either" : "any of them";
    let body: string;
    if (ids.length > 1 && series.every((s) => s !== undefined)) {
      const samePrice = series.every((s) => s!.originalIssuePrice.eq(series[0]!.originalIssuePrice));
      body = samePrice
        ? `${named} are at the same price, so${safes ? " with the SAFEs outstanding" : ""} ${either} could convert here`
        : `${named} could each be the one that converts here${safes ? ", with the SAFEs outstanding" : ""}`;
    } else {
      body = `${named || "The series, warrants and notes"} could settle more than one way here${safes ? ", with the SAFEs outstanding" : ""}`;
    }
    return new NoAnswerError(
      `At ${money(this.x)}: ${body}, and the documents don't say which. spillpoint doesn't pick one.${safes ? " Adding a round that converts the SAFEs avoids this." : ""}`,
    );
  }

  /**
   * E20: the SAFEs' greater-of, last. Given every other decision, each SAFE
   * takes the greater of its Cash-Out and Conversion Amounts as its text pays
   * it, with the options settled under each choice (E16); with several, none
   * gains by switching (X13). One that is indifferent takes its Cash-Out Amount
   * (X16). Several that could settle more than one way, each converting only
   * because the others do, take the most conversions (Jordan, after #71): a
   * post-money SAFE promises its holder a fixed share once all the SAFEs
   * convert, and each SAFE's greater-of points to the outcome where it gets
   * more.
   *
   * Found from "every SAFE converts": every SAFE for which converting doesn't
   * strictly pay more switches to cash, all at once, until none does. Where
   * one SAFE converting makes the others' conversion worth more, as one more
   * converting enlarges the count each converting SAFE holds a fixed share of
   * and frees its cash for the rest, a SAFE that wants cash would want it with
   * fewer converting too, so the first set where none wants cash has the most
   * conversions. That isn't certain beside a series at its cap or options not
   * exercised, which the count includes but which don't share what's left, so
   * the result is checked: if a SAFE taking cash would gain by converting,
   * every combination is weighed instead.
   */
  private followed(choices: ReadonlySet<string>): Weighed {
    if (this.safes.length === 0) return this.withOptions(choices);
    const k = key(choices);
    const cached = this.followedCache.get(k);
    if (cached) return cached;
    const all = (set: ReadonlySet<string>) => this.withOptions(new Set([...choices, ...set]));
    const compare = (c: SafeCompare) => exceeds(this.x, side(all(c.on), c.fid), side(all(c.off), c.fid));
    const finish = (path: Set<string>[], holds: Holds) => {
      const answer = all(path[path.length - 1]!);
      const weighed = { ...answer, holds: narrow(holds, answer.holds) };
      this.followedCache.set(k, weighed);
      this.followedPaths.set(k, path);
      return weighed;
    };
    const known = kept(SAFES_SETTLED, this.pc, k);
    const reused = reuse(this.x, known.entry.list, compare);
    if (reused) return finish(reused.result.path, reused.holds);
    const checks: Check<SafeCompare>[] = [];
    // Whether a SAFE does strictly better converting than taking cash, the others as in `set` (X16).
    const converts = (set: ReadonlySet<string>, fid: string) => {
      const what = { on: set.has(fid) ? new Set(set) : toggled(set, fid), off: set.has(fid) ? toggled(set, fid) : new Set(set), fid };
      const c = compare(what);
      checks.push({ what, ...c });
      return c.yes;
    };
    const path: Set<string>[] = [];
    let set = new Set(this.safes);
    for (;;) {
      path.push(set);
      const leaving = new Set([...set].filter((fid) => !converts(set, fid)));
      if (leaving.size === 0) break;
      set = new Set([...set].filter((fid) => !leaving.has(fid)));
    }
    if (this.safes.some((fid) => !set.has(fid) && converts(set, fid))) {
      set = this.mostConversions(all, converts);
      path.push(set);
    }
    const holds = checks.reduce<Holds>((h, c) => narrow(h, c.holds), EVERYWHERE);
    keep(known, { path, checks, holds });
    return finish(path, holds);
  }

  /** The SAFEs' answer by weighing every combination, where dropping from "every SAFE converts" didn't settle (E20, E15). */
  private mostConversions(all: (set: ReadonlySet<string>) => Weighed, converts: (set: ReadonlySet<string>, fid: string) => boolean): Set<string> {
    if (this.safes.length > MAX_CHECKED) {
      throw new NoAnswerError(`${this.where} the ${this.safes.length} SAFEs don't settle from all converting, and there are too many to weigh every combination (E20, E15).`);
    }
    let best: Set<string> | null = null;
    const size = (set: ReadonlySet<string>) => all(set).decisions.converted.size + all(set).decisions.exercised.size;
    for (let mask = 0; mask < 2 ** this.safes.length; mask++) {
      const set = new Set(this.safes.filter((_, i) => mask & (1 << i)));
      if (!this.safes.every((fid) => converts(set, fid) === set.has(fid))) continue;
      if (best === null || set.size > best.size || (set.size === best.size && (size(set) - size(best) || key(set).localeCompare(key(best))) < 0)) best = set;
    }
    if (best === null) throw new NoAnswerError(`${this.where} the SAFEs' greater-of doesn't settle (E20).`);
    return best;
  }

  /**
   * E16: the options follow the common price. Lowest strike first, a class
   * is exercised while doing so strictly pays it. Exercising adds the strike
   * to the proceeds and the shares to the residual, so the common price falls
   * toward that strike but stays above it; the check at the end confirms no
   * class would gain by switching. `choices` holds the series converted and
   * the warrants exercised.
   *
   * Since the price only falls as classes are exercised, the first k classes
   * are where that sequence stops when, with all k exercised, each of them
   * nets more than nothing and the next class wouldn't: each was paid at least
   * as much when it was added. So that's what is kept and checked again at
   * other exit values, and a new set of decisions tries the k the last one
   * settled on first, running the sequence only if that fails (05c4). Where
   * the sequence settles but that doesn't hold, as in a near tie, the
   * sequence's own comparisons are kept. Checking every combination runs the
   * sequence every time.
   */
  private withOptions(choices: ReadonlySet<string>): Weighed {
    const k = key(choices);
    const cached = this.settled.get(k);
    if (cached) return cached;
    const converted = new Set([...choices].filter((id) => !this.warrants.has(id)));
    // Each exercise set is paid out once: the check below reuses the trials made on the way up.
    const runs = new Map<string, Weighed>();
    const run = (exercised: ReadonlySet<string>): Weighed => {
      const k2 = key(exercised);
      let r = runs.get(k2);
      if (!r) {
        const { payout: p, lines } = payoutWithLines(this.pc, this.x, { converted, exercised });
        runs.set(k2, (r = { decisions: { converted, exercised }, payout: p, lines, holds: lines ? lines.interval : null }));
      }
      return r;
    };
    const sideOf = (exercised: Set<string> | null, id: string) => (exercised ? side(run(exercised), id) : NOTHING);
    const compare = (c: OptionCompare) => exceeds(this.x, sideOf(c.a, c.id), sideOf(c.b, c.id));
    const finish = (exercised: Set<string>, holds: Holds) => {
      const result = run(exercised);
      const weighed = { ...result, holds: narrow(holds, result.holds) };
      this.settled.set(k, weighed);
      return weighed;
    };
    const known = kept(OPTIONS_SETTLED, this.pc, k);
    const reused = reuse(this.x, known.entry.list, compare);
    if (reused) return finish(reused.result.exercised, reused.holds);
    const checks: Check<OptionCompare>[] = [];
    const more = (what: OptionCompare) => {
      const c = compare(what);
      checks.push({ what, ...c });
      return c.yes;
    };
    const warrants = [...choices].filter((id) => this.warrants.has(id));
    const firstK = (n: number) => new Set([...warrants, ...this.optionClasses.slice(0, n).map((o) => o.id)]);
    // The first n classes, all exercised, each netting more than nothing, and the next one not.
    const settlesAt = (n: number) => {
      const all = firstK(n);
      const next = this.optionClasses[n];
      return this.optionClasses.slice(0, n).every((o) => more({ a: all, b: null, id: o.id })) && !(next && more({ a: new Set([...all, next.id]), b: null, id: next.id }));
    };
    const guess = this.options.checkEveryCombination ? null : this.lastExercised;
    let n = -1;
    if (guess !== null && settlesAt(guess)) n = guess;
    if (n < 0) {
      // The sequence: lowest strike first, while exercising strictly pays (E16).
      checks.length = 0;
      n = 0;
      for (const o of this.optionClasses) {
        if (!more({ a: new Set([...firstK(n), o.id]), b: null, id: o.id })) break;
        n++;
      }
      // Its exercised classes mustn't gain by not exercising, which would pay them nothing.
      for (const o of this.optionClasses.slice(0, n)) {
        if (more({ a: null, b: firstK(n), id: o.id })) throw new NoAnswerError(`${this.where} option exercise doesn't settle: ${o.id} would gain by switching.`);
      }
      const sequence = checks.splice(0);
      if (this.options.checkEveryCombination || !settlesAt(n)) {
        checks.length = 0;
        checks.push(...sequence);
      }
    }
    this.lastExercised = n;
    const exercised = firstK(n);
    // A class beyond the next isn't exercised, so it mustn't gain by exercising.
    for (const o of this.optionClasses.slice(n + 1)) {
      if (more({ a: toggled(exercised, o.id), b: exercised, id: o.id })) throw new NoAnswerError(`${this.where} option exercise doesn't settle: ${o.id} would gain by switching.`);
    }
    const holds = checks.reduce<Holds>((h, c) => narrow(h, c.holds), EVERYWHERE);
    keep(known, { exercised, checks, holds });
    return finish(exercised, holds);
  }

  // ---------- margins, for the breakpoint finder ----------

  snapshot(): Snapshot {
    if (!this.group) {
      const { answers, complete } = this.settleFree(new Set());
      const answer = this.single(answers, complete);
      const units = [this.topUnit("answer", answer, new Set())];
      return { answer: this.exactWorked(answer), margins: flatten(units), units };
    }
    const { converting, staying } = this.groupChoices();
    const units = [this.topUnit("converts", converting, new Set(this.group.series)), this.topUnit("stays", staying, new Set())];
    const margins = flatten(units);
    for (const [holder, m] of this.voterMargins(converting, staying)) margins.set(`vote:${holder}`, m);
    return { answer: this.exactWorked(this.groupVotes(converting, staying) ? converting : staying), margins, units };
  }

  /** One unit read again here, by itself (10j): a step without its switches when `withChildren` is false. */
  readUnit(spec: UnitSpec, withChildren: boolean): Unit {
    switch (spec.kind) {
      case "alternative":
        return this.alternativeUnit(spec.label, spec.top, spec.base, spec.sid);
      case "step":
        return this.stepUnit(spec.label, spec.prefix, spec.leaders, spec.visited, withChildren);
      case "switch":
        return this.switchUnit(spec.label, spec.at, spec.choices, spec.fid);
      case "top":
        throw new Error("an answer is read whole, in a snapshot");
    }
  }

  /**
   * One comparison that decides whether a set of choices is stable (05c5):
   * whether p does strictly better switching, and strictly better staying,
   * with the SAFEs re-settled (E20, X16). It comes out the same way until a
   * tie threshold is crossed, or either side's lines or results stop holding:
   * `until`, the next exit value to compare again. Null where nothing can be
   * certified, where payouts curve (X17).
   */
  watchOne(set: ReadonlySet<string>, p: string): { gains: boolean; keeps: boolean; until: Decimal | null } | null {
    const hereW = this.followed(set);
    const thereW = this.followed(toggled(set, p));
    if (hereW.payout.curved || thereW.payout.curved) return null;
    const here = side(hereW, p);
    const there = side(thereW, p);
    const gains = moreThan(there.value, here.value);
    const keeps = moreThan(here.value, there.value);
    // Without lines yet, or results that hold here alone: compare again just beside.
    if (!here.line || !there.line || !here.holds || !there.holds) return { gains, keeps, until: this.x.plus(UNCERTAIN_STEP) };
    let until: Decimal | null = null;
    const soonest = (y: Decimal | null | undefined) => {
      if (y && y.gt(this.x) && (until === null || y.lt(until))) until = y;
    };
    // Just past where either side stops holding: at its very end it's too close to the change to be certain.
    soonest(here.holds.hi?.plus(UNCERTAIN_STEP));
    soonest(there.holds.hi?.plus(UNCERTAIN_STEP));
    const diff = { a: there.line.a.minus(here.line.a), b: there.line.b.minus(here.line.b) };
    soonest(pastZero({ a: diff.a.minus(TIE), b: diff.b }, this.x));
    soonest(pastZero({ a: diff.a.plus(TIE), b: diff.b }, this.x));
    return { gains, keeps, until };
  }

  /** The free decision-makers, the fixed choices each group decision leaves them, and who is strict (X16, E20). */
  watchedPlayers(): { free: string[]; fixed: Set<string>[]; strict: (p: string) => boolean } {
    return {
      free: this.free,
      fixed: this.group ? [new Set(this.group.series), new Set<string>()] : [new Set<string>()],
      strict: (p) => this.pc.notes.has(p) || this.pc.preferred.has(p) || this.warrants.has(p),
    };
  }

  /** Every stable answer here, by checking every combination: stops with the plain message where there's more than one. */
  answerHere(): Worked {
    if (this.group) return this.solveGroup();
    const { answers, complete } = this.settleFree(new Set());
    return this.single(answers, complete);
  }

  /** The group's answer (E17), as solve gives it. */
  private solveGroup(): Weighed {
    const { converting, staying } = this.groupChoices();
    return this.groupVotes(converting, staying) ? converting : staying;
  }

  private single<T extends Worked>(answers: T[], complete: boolean): T {
    if (answers.length !== 1 || !complete) {
      throw new NoAnswerError(
        `${this.where} there ${answers.length === 1 ? "may be more than one stable answer" : `are ${answers.length} stable answers`}; ` +
          "the breakpoint finder needs exactly one (E8).",
      );
    }
    return answers[0]!;
  }

  /** A unit's name for a set of decisions: its label, then who converts and who exercises. */
  private tagOf(label: string, a: Worked): string {
    return `${label}{${key(a.decisions.converted)}/${key(a.decisions.exercised)}}`;
  }

  /**
   * A settled answer's own margins, and those of each single switch a free
   * series, warrant or note weighs against it, with the SAFEs re-settled after
   * it (E20). Each SAFE's gain from switching is a margin in both, since where
   * it reaches zero the SAFEs settle differently.
   */
  private topUnit(label: string, answer: Worked, fixed: ReadonlySet<string>): Unit {
    const top = this.tagOf(label, answer);
    const unit = this.nodeUnit({ kind: "top", label }, label, top, answer);
    const base = new Set([...fixed, ...this.chosen(answer)]);
    for (const sid of this.free) {
      unit.children.push(this.alternativeUnit(label, top, base, sid));
      unit.value.set(sid, answer.payout.bySecurity.get(sid)!);
    }
    return unit;
  }

  /** One free series, warrant or note switched from `base`, with the SAFEs re-settled after it (E20), and its gain from switching. */
  private alternativeUnit(label: string, top: string, base: ReadonlySet<string>, sid: string): Unit {
    const alternative = this.followed(toggled(base, sid));
    const unit = this.nodeUnit({ kind: "alternative", label, top, base, sid }, label, `${top}>${this.tagOf(label, alternative)}`, alternative);
    unit.value.set(sid, alternative.payout.bySecurity.get(sid)!);
    unit.gain = { key: `${top}|gain:${sid}`, id: sid };
    return unit;
  }

  /**
   * An answer's structure, and each SAFE's gain from switching there, with the
   * structure of that switch (X13, E20). Settling the SAFEs went from "every
   * SAFE converts" through fewer: at each set on the way, each converting
   * SAFE's gain from staying decides whether it drops, so those are margins too.
   */
  private nodeUnit(spec: UnitSpec, label: string, prefix: string, a: Worked): Unit {
    const unit: Unit = { spec, own: new Map(), value: new Map(), gain: null, curved: false, children: [] };
    this.addStructure(unit, prefix, a);
    if (this.safes.length === 0) return unit;
    const leaders = this.chosen(a);
    const path = this.followedPaths.get(key(leaders)) ?? [new Set([...a.decisions.converted].filter((id) => this.pc.safes.has(id)))];
    path.forEach((visited, i) => {
      if (i < path.length - 1) {
        unit.children.push(this.stepUnit(label, prefix, leaders, visited, true));
        return;
      }
      const choices = new Set([...leaders, ...visited]);
      const here = this.withOptions(choices);
      for (const fid of this.safes) {
        unit.children.push(this.switchUnit(label, prefix, choices, fid));
        unit.value.set(fid, here.payout.bySecurity.get(fid)!);
      }
    });
    return unit;
  }

  /** One set of SAFEs converting on the way down from "every SAFE converts" (E20), and each converting SAFE's switch from it. */
  private stepUnit(label: string, prefix: string, leaders: ReadonlySet<string>, visited: ReadonlySet<string>, withChildren: boolean): Unit {
    const choices = new Set([...leaders, ...visited]);
    const here = this.withOptions(choices);
    const at = `${prefix}>from{${key(visited)}}`;
    const unit: Unit = { spec: { kind: "step", label, prefix, leaders, visited }, own: new Map(), value: new Map(), gain: null, curved: false, children: [] };
    this.addStructure(unit, at, here);
    for (const fid of this.safes) {
      if (!visited.has(fid)) continue;
      if (withChildren) unit.children.push(this.switchUnit(label, at, choices, fid));
      unit.value.set(fid, here.payout.bySecurity.get(fid)!);
    }
    return unit;
  }

  /** One SAFE switched from a set of choices, with the options settled after it (E16), and its gain from switching. */
  private switchUnit(label: string, at: string, choices: ReadonlySet<string>, fid: string): Unit {
    const switched = this.withOptions(toggled(choices, fid));
    const unit: Unit = { spec: { kind: "switch", label, at, choices, fid }, own: new Map(), value: new Map(), gain: { key: `${at}|gain:${fid}`, id: fid }, curved: false, children: [] };
    this.addStructure(unit, `${at}>${this.tagOf(label, switched)}`, switched);
    unit.value.set(fid, switched.payout.bySecurity.get(fid)!);
    return unit;
  }

  /**
   * Tiers not yet paid in full, caps not yet reached, the carve-out's next tier
   * edge, and the next option class's net if it were exercised. A tier's margin
   * and the carve-out's edge are straight lines even where payouts curve (X17).
   */
  private addStructure(unit: Unit, tag: string, a: Worked): void {
    const margins = unit.own;
    const edges = this.pc.capTable.carveOut?.tiers;
    const structural = (prefix: string, p: Settlement) => {
      if (p.curved) unit.curved = true;
      for (const t of p.tiers) if (!t.full) margins.set(`${prefix}|tier:${t.index}`, t.paid.minus(t.claim));
      for (const [sid, room] of p.capRoom) margins.set(`${prefix}|cap:${sid}`, room);
      const edge = p.carveOut && edges ? edges[p.carveOut.band]?.to : null;
      if (edge) margins.set(`${prefix}|carve:${p.carveOut!.band}`, p.exitValue.minus(edge));
      // SAFEs: the shared Cash-Out claim not yet paid in full (X13), and a SAFE with no cap's room to convert (X9).
      if (p.safeCash && !p.safeCash.full) margins.set(`${prefix}|safecash`, p.safeCash.paid.minus(p.safeCash.claim));
      for (const [id, f] of p.safes) if (f.room) margins.set(`${prefix}|room:${id}`, f.room);
      // Notes: the debt not yet repaid in full (X15), and a note with no cap's room to convert (X12).
      if (p.noteDebt && !p.noteDebt.full) margins.set(`${prefix}|notedebt`, p.noteDebt.paid.minus(p.noteDebt.claim));
      for (const [id, n] of p.notes) if (n.room) margins.set(`${prefix}|room:${id}`, n.room);
    };
    structural(tag, a.payout);
    const next = this.optionClasses.find((o) => !a.decisions.exercised.has(o.id));
    if (next) {
      const trial = payoutWithLines(this.pc, this.x, { converted: a.decisions.converted, exercised: new Set([...a.decisions.exercised, next.id]) }).payout;
      margins.set(`${tag}|option:${next.id}`, trial.bySecurity.get(next.id)!);
      structural(`${tag}|with:${next.id}`, trial);
    }
  }
}
