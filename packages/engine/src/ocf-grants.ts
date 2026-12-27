// OCF stock plans, options, RSUs and the unissued pool (O6). Each grant joins
// an option class by its exercise price, as a company built from its rounds
// names one; RSUs are options at a $0 strike. Vesting is ignored: every
// outstanding grant counts. The pool is worked out plan by plan from what was
// reserved, granted, delivered and cancelled.

import type { Decimal } from "decimal.js";

import { D, ZERO, strikeInName } from "./decimal.ts";
import { Book, madeBy, reconciles } from "./ocf-book.ts";
import type { OcfClass } from "./ocf-classes.ts";
import type { PlanPools } from "./ocf-ledger.ts";
import type { Notes } from "./ocf-notes.ts";
import { type Json, approvalOf, date, idWords, malformed, money, numeric, shares, shown, text, unsupported } from "./ocf-read.ts";
import { possessive } from "./words.ts";

interface GrantTerms {
  plan: string | null;
  /** The exercise price; $0 for an RSU. */
  strike: Decimal;
  rsu: boolean;
  expires: string | null;
}

interface Plan {
  id: string;
  reserved: Decimal;
  /** OCF's default_cancellation_behavior; null when the plan doesn't give one. */
  behavior: string | null;
  /** The common classes it's over; the package's first common where it names none. */
  classes: string[];
  /** The date its adoption was approved; null where the plan doesn't say. */
  approved: string | null;
  /** The dates its pool adjustments give its total on. */
  totals: string[];
  /** Whether a transaction has named it yet, so it was there by then. */
  named: boolean;
  /** What has left it, by the class of stock: a split multiplies one class's shares. */
  left: Map<string, Left>;
  /** The last split its total may not follow: no pool adjustment is dated on or after it. */
  totalMayPredate: string | null;
}

/** Shares that have left a plan's pool, in one class of stock. */
interface Left {
  /** Exercised, released, or issued by the plan directly. */
  delivered: Decimal;
  cancelled: Decimal;
  /** What return-to-pool transactions name, under a plan that decides grant by grant. */
  returned: Decimal;
}

const BEHAVIORS = ["RETURN_TO_POOL", "RETIRE", "HOLD_AS_CAPITAL_STOCK", "DEFINED_PER_PLAN_SECURITY"];
const OPTION_TYPES = ["OPTION", "OPTION_ISO", "OPTION_NSO"];
/** What delivers a plan's shares as stock: an option's exercise and an RSU's release. */
const DELIVERS = /^TX_(EQUITY_COMPENSATION|PLAN_SECURITY)_(EXERCISE|RELEASE)$/;

/** A grant's options class, named as the engine names one built from rounds (04b). */
export interface OptionClass {
  id: string;
  name: string;
  strike: Decimal;
  rsu: boolean;
}

export class Grants implements PlanPools {
  readonly book: Book<GrantTerms>;
  private readonly plans = new Map<string, Plan>();
  /**
   * What made each certificate of shares already counted: stock's own transactions, from stock already issued, and an
   * exercise or a release, which draws on the pool itself. None is a new issue of a plan's (O6). It's one transaction, but
   * where several exercises or conversions deliver onto one certificate (O5).
   */
  private readonly makersOf = new Map<string, Json[]>();
  private readonly certificates = new Map<string, Json>();
  private readonly grants = new Map<string, Json>();
  /** Certificates retracted at any time: as if never issued (O5). */
  private readonly retracted = new Set<string>();

  private readonly classes: Map<string, OcfClass>;
  private readonly stakeholders: ReadonlySet<string>;
  private readonly notes: Notes;

  constructor(
    planObjects: readonly Json[],
    issuances: readonly Json[],
    transactions: readonly Json[],
    classes: Map<string, OcfClass>,
    stakeholders: ReadonlySet<string>,
    notes: Notes,
  ) {
    this.classes = classes;
    this.stakeholders = stakeholders;
    this.notes = notes;
    for (const p of planObjects) {
      const id = p.id as string;
      const behavior = p.default_cancellation_behavior == null ? null : text(p, "default_cancellation_behavior", id);
      if (behavior != null && !BEHAVIORS.includes(behavior)) throw malformed("bad_value", id, `${possessive(id)} cancellation behavior, ${behavior}, isn't one OCF has`);
      const classIds = [...(Array.isArray(p.stock_class_ids) ? p.stock_class_ids : []), ...(p.stock_class_id == null ? [] : [p.stock_class_id])];
      for (const c of classIds) this.commonOnly(p, c);
      const firstCommon = [...classes.values()].find((c) => c.common);
      const approved = p[approvalOf(p) ?? ""];
      this.plans.set(id, {
        id, reserved: whole(p, "initial_shares_reserved"), behavior,
        classes: classIds.length > 0 ? (classIds as string[]) : firstCommon ? [firstCommon.id] : [],
        approved: typeof approved === "string" && /^\d{4}-\d{2}-\d{2}$/.test(approved) ? approved : null,
        totals: transactions.filter((tx) => tx.object_type === "TX_STOCK_PLAN_POOL_ADJUSTMENT" && tx.stock_plan_id === id).map((tx) => tx.date as string),
        named: false, left: new Map(), totalMayPredate: null,
      });
    }
    // All of them first: on one date, a certificate can come before the transaction that makes it.
    for (const tx of transactions) {
      const type = tx.object_type as string;
      if (type === "TX_STOCK_ISSUANCE") this.certificates.set(tx.security_id as string, tx);
      if (type === "TX_STOCK_RETRACTION") this.retracted.add(tx.security_id as string);
      if (type.startsWith("TX_STOCK_") || DELIVERS.test(type)) for (const m of madeBy(tx)) if (m.kind === "STOCK") this.makersOf.set(m.sec, [...(this.makersOf.get(m.sec) ?? []), tx]);
    }
    for (const iss of issuances) this.grants.set(iss.security_id as string, iss);
    this.book = new Book<GrantTerms>("option", issuances, (iss) => shares(iss, "quantity", iss.id as string), (s, iss) => (iss.stock_plan_id ?? null) === s.terms.plan);
  }

  readonly steps: Record<string, (tx: Json) => void> = {
    ...both("ISSUANCE", (tx) => {
      const id = tx.id as string;
      const holder = text(tx, "stakeholder_id", id);
      if (!this.stakeholders.has(holder)) throw malformed("unknown_stakeholder", id, `${id} grants to ${holder}, who isn't a stakeholder in the package`);
      const plan = tx.stock_plan_id == null ? null : this.plan(tx, text(tx, "stock_plan_id", id)).id;
      if (tx.stock_class_id != null) this.commonOnly(tx, text(tx, "stock_class_id", id));
      // OCF 1.0's plan securities name their kind as plan_security_type.
      const kind = (tx.compensation_type ?? tx.plan_security_type) as unknown;
      if (kind === "CSAR" || kind === "SSAR") throw unsupported("stock_appreciation_right", id, `${id} is a stock appreciation right, which spillpoint doesn't model`);
      const rsu = kind === "RSU";
      if (!rsu && !OPTION_TYPES.includes(kind as string)) throw unsupported("compensation_type", id, `${id} ${kind == null || kind === "" ? "doesn't say what kind of grant it is" : `is a grant of kind ${idWords(kind, "a grant")}`}; spillpoint reads options and RSUs`);
      // An RSU is read as an option at a $0 strike: it delivers a share for nothing.
      if (rsu) this.notes.add("rsu_as_option", tx.security_id as string);
      const strike = rsu ? ZERO : money(tx, "exercise_price", id).amount;
      const expires = tx.expiration_date == null ? null : date(tx, "expiration_date", id);
      this.book.issue(tx, holder, { plan, strike, rsu, expires });
    }),
    // An exercise or a release delivers shares out of the plan.
    ...both("EXERCISE", (tx) => this.deliver(tx)),
    ...both("RELEASE", (tx) => this.deliver(tx)),
    ...both("CANCELLATION", (tx) => {
      const { s, q } = this.taken(tx);
      const left = this.leftFrom(s.issuance);
      if (left) left.cancelled = left.cancelled.plus(q);
    }),
    // O5 (12g): as stock's, a transfer's results add up to what it moves. Another exercise price is a price, not a count.
    // They stay in the plan, as a balance does: OCF allows options outside a plan, but nothing in a transfer takes them
    // out of one, and the plan's pool would grow by them. A plan the package doesn't have is refused where it's issued.
    ...both("TRANSFER", (tx) => {
      const { s, q } = this.taken(tx);
      const noun = s.terms.rsu ? "RSUs" : "options";
      const under = (plan: string | null) => (plan == null ? "under no plan" : `under ${plan}`);
      const results = this.book.transferred(tx, s, ` ${noun}`).map((r) => ({ id: r.security_id as string, plan: (r.stock_plan_id ?? null) as string | null }));
      const other = results.find((r) => r.plan !== s.terms.plan && (r.plan == null || this.plans.has(r.plan)));
      if (other) reconciles(tx, false, `it transfers ${shown(q)} ${noun} of ${s.id}, ${under(s.terms.plan)}, but its result, ${other.id}, is ${under(other.plan)}`);
    }),
    ...both("RETRACTION", (tx) => this.book.void(this.book.outstanding(tx, text(tx, "security_id", tx.id as string)))),
    // A repricing changes the exercise price from its date.
    TX_EQUITY_COMPENSATION_REPRICING: (tx) => {
      const id = tx.id as string;
      const s = this.book.outstanding(tx, text(tx, "security_id", id));
      s.terms = { ...s.terms, strike: money(tx, "new_exercise_price", id).amount };
    },
    // A pool adjustment gives the plan's new total reserved.
    TX_STOCK_PLAN_POOL_ADJUSTMENT: (tx) => {
      this.plan(tx, text(tx, "stock_plan_id", tx.id as string)).reserved = whole(tx, "shares_reserved");
    },
    // O6: only a plan that decides grant by grant returns what a return-to-pool names.
    TX_STOCK_PLAN_RETURN_TO_POOL: (tx) => {
      const id = tx.id as string;
      const plan = this.plan(tx, text(tx, "stock_plan_id", id));
      if (plan.behavior !== "DEFINED_PER_PLAN_SECURITY") {
        throw unsupported("return_to_pool_conflict", id, `${id} returns shares to ${plan.id}, whose own rule (${plan.behavior ?? "none given"}) already decides what returns; which governs would be a guess`);
      }
      const grant = this.book.issued(tx, text(tx, "security_id", id));
      const left = this.left(plan, grant.stock_class_id);
      left.returned = left.returned.plus(shares(tx, "quantity", id));
    },
  };

  /**
   * O6: a plan's stock draws on its pool once, when the plan first issues it. A certificate another transaction makes from
   * stock already issued is the same shares on new paper, whatever plan it names; an exercise's or a release's shares are
   * counted by the exercise or the release.
   */
  stockIssued(tx: Json, planId: string): void {
    const plan = this.plan(tx, planId);
    if (this.makersOf.has(tx.security_id as string)) return;
    const left = this.left(plan, tx.stock_class_id);
    left.delivered = left.delivered.plus(shares(tx, "quantity", tx.id as string));
  }

  /**
   * O6: a retraction voids stock as if it was never issued (O5), so the plan it came from never delivered it: what it
   * voids comes back off what the plan delivered, whether the plan issued it, or an exercise or a release did. The same
   * shares on a later certificate, a transfer's result or a balance, are still that plan's.
   */
  stockRetracted(security: string, voided: Decimal): void {
    // Followed back through the certificates it was made from, to where each was first issued.
    const from = new Set([security]);
    const drew = new Set<Left | null>();
    for (const sec of from) {
      const makers = this.makersOf.get(sec);
      if (!makers) {
        const iss = this.certificates.get(sec);
        const plan = this.plans.get(iss?.stock_plan_id as string);
        drew.add(plan ? this.left(plan, iss!.stock_class_id) : null);
      }
      for (const tx of makers ?? []) {
        if (DELIVERS.test(tx.object_type as string)) drew.add(this.leftFrom(this.grants.get(tx.security_id as string), tx));
        else for (const s of tx.object_type === "TX_STOCK_CONSOLIDATION" ? (tx.security_ids as string[]) : [tx.security_id as string]) from.add(s);
      }
    }
    // Stock a plan issued joined with stock it didn't: which of the two it voids would be a guess, so nothing comes back.
    const [left] = drew;
    if (drew.size === 1 && left) left.delivered = left.delivered.minus(voided);
  }

  /**
   * O6: a split multiplies what has already left each plan, as it does the stock outstanding: the shares delivered, and
   * those cancelled that the plan doesn't return. A part of a share counts as a whole one, so the pool is never too big.
   * The plan's total stays as the package gives it, since a pool adjustment states the total on its own date.
   */
  split(tx: Json, cls: OcfClass, n: Decimal, d: Decimal): void {
    const after = (q: Decimal) => q.times(n).div(d).toDecimalPlaces(0, D.ROUND_CEIL);
    for (const plan of this.plans.values()) {
      const left = plan.left.get(cls.id);
      if (left) {
        const kept = after(left.cancelled.minus(left.returned));
        left.delivered = after(left.delivered);
        left.cancelled = after(left.cancelled);
        left.returned = left.cancelled.minus(kept);
      }
      // With no total given on or after the split, the last one may be in the shares before it, and nothing says. A plan
      // approved on or after the split's date, that nothing had named, was adopted in the shares after it (O23, O26).
      const on = tx.date as string;
      const there = plan.named || plan.approved == null || plan.approved < on;
      if (plan.classes.includes(cls.id) && there && !n.eq(d) && !plan.reserved.isZero() && !plan.totals.some((t) => t >= on)) {
        this.notes.add("plan_total_at_split", plan.id, undefined, tx.id as string);
        plan.totalMayPredate = tx.id as string;
      }
    }
  }

  /** Whether any grant is outstanding: options and RSUs are over common, so a split of common would adjust them. */
  anyOutstanding(): boolean {
    return this.book.open().length > 0;
  }

  /**
   * On the package's date: the outstanding grants by holder and option class, and the unissued pool. A grant past its
   * expiration date is left out and listed, and counts as cancelled for its plan's pool.
   */
  finish(asOf: string): { classes: OptionClass[]; positions: Map<string, Map<string, Decimal>>; pool: Decimal } {
    const expired = new Map<string, Decimal>();
    const outstanding = this.book.open().filter((s) => {
      if (s.terms.expires == null || s.terms.expires >= asOf) return true;
      this.notes.add("expired_option_left_out", s.id);
      if (s.terms.plan) expired.set(s.terms.plan, (expired.get(s.terms.plan) ?? ZERO).plus(s.quantity));
      return false;
    });

    let pool = ZERO;
    for (const plan of this.plans.values()) {
      const granted = outstanding.filter((s) => s.terms.plan === plan.id).reduce((t, s) => t.plus(s.quantity), ZERO);
      const sum = (of: keyof Left) => [...plan.left.values()].reduce((t, l) => t.plus(l[of]), ZERO);
      const delivered = sum("delivered");
      const gone = sum("cancelled").plus(expired.get(plan.id) ?? ZERO);
      // O6: RETURN_TO_POOL returns cancelled grants; RETIRE and HOLD_AS_CAPITAL_STOCK don't; DEFINED_PER_PLAN_SECURITY returns what's named.
      let kept: Decimal;
      if (plan.behavior === "RETURN_TO_POOL") kept = ZERO;
      else if (plan.behavior === "DEFINED_PER_PLAN_SECURITY") kept = gone.minus(sum("returned"));
      else if (plan.behavior != null || gone.isZero()) kept = gone;
      else throw unsupported("cancellation_behavior_missing", plan.id, `${plan.id} gives no cancellation behavior, so whether its ${shown(gone)} cancelled or expired shares return to the pool would be a guess`);
      const left = plan.reserved.minus(granted).minus(delivered).minus(kept);
      if (left.isNegative()) {
        throw malformed(
          "pool_overdrawn", plan.id,
          `${possessive(plan.id)} pool is overdrawn: ${shown(plan.reserved)} reserved − ${shown(granted)} outstanding − ${shown(delivered)} delivered` +
            (kept.isZero() ? "" : ` − ${shown(kept)} cancelled and not returned`) + ` is ${shown(left)}` +
            // Its total read as given, the shares that left it already split: say why the two may not match.
            (plan.totalMayPredate == null ? "" : `. OCF doesn't record how a split changes a plan's total, and no pool adjustment follows ${plan.totalMayPredate}, so ${possessive(plan.id)} total may be in the shares before it`),
        );
      }
      pool = pool.plus(left);
    }

    const classes = new Map<string, OptionClass>();
    const positions = new Map<string, Map<string, Decimal>>();
    for (const s of outstanding) {
      const c = optionClass(s.terms);
      classes.set(c.id, c);
      const byClass = positions.get(s.holder) ?? new Map<string, Decimal>();
      byClass.set(c.id, (byClass.get(c.id) ?? ZERO).plus(s.quantity));
      positions.set(s.holder, byClass);
    }
    // Option classes by strike, then RSUs.
    const ordered = [...classes.values()].sort((a, b) => Number(a.rsu) - Number(b.rsu) || a.strike.cmp(b.strike));
    return { classes: ordered, positions, pool };
  }

  private deliver(tx: Json): void {
    const { s, q } = this.taken(tx);
    const left = this.leftFrom(s.issuance, tx);
    if (left) left.delivered = left.delivered.plus(q).plus(this.issuedAgain(tx, q));
  }

  /**
   * O6: the shares an exercise's certificates hold beyond what it exercised, where one was retracted and the one that
   * replaced it is named too. The retraction gives back what it voids, so they're counted here, and the exercise's own
   * shares stay delivered.
   */
  private issuedAgain(tx: Json, exercised: Decimal): Decimal {
    let voided = ZERO, standing = ZERO;
    for (const { sec, kind } of madeBy(tx)) {
      // One several exercises share holds all of theirs, so none of them alone can say it's too many.
      const iss = kind === "STOCK" && this.makersOf.get(sec)?.length === 1 ? this.certificates.get(sec) : undefined;
      if (!iss) continue;
      const q = shares(iss, "quantity", iss.id as string);
      if (this.retracted.has(sec)) voided = voided.plus(q);
      else standing = standing.plus(q);
    }
    return D.max(ZERO, D.min(voided, voided.plus(standing).minus(exercised)));
  }

  /** What has left a plan in one class of stock: by its first class where nothing says which. */
  private left(plan: Plan, cls: unknown): Left {
    const id = typeof cls === "string" ? cls : (plan.classes[0] ?? "");
    const left = plan.left.get(id) ?? { delivered: ZERO, cancelled: ZERO, returned: ZERO };
    plan.left.set(id, left);
    return left;
  }

  /** What has left a grant's plan, or null for a grant outside any: in the class an exercise's stock is, or the grant's. */
  private leftFrom(grant: Json | undefined, exercise?: Json): Left | null {
    const plan = this.plans.get(grant?.stock_plan_id as string);
    if (!plan) return null;
    const stock = exercise && madeBy(exercise).find((m) => m.role === "result" && this.certificates.has(m.sec));
    return this.left(plan, stock ? this.certificates.get(stock.sec)!.stock_class_id : grant!.stock_class_id);
  }

  private taken(tx: Json) {
    const id = tx.id as string;
    const s = this.book.outstanding(tx, text(tx, "security_id", id));
    const q = shares(tx, "quantity", id);
    this.book.take(tx, s, q);
    return { s, q };
  }

  private plan(tx: Json, planId: string): Plan {
    const plan = this.plans.get(planId);
    if (!plan) throw malformed("unknown_stock_plan", tx.id as string, `${tx.id} names ${planId}, which isn't a stock plan in the package`);
    plan.named = true;
    return plan;
  }

  /** Grants are options over common; one over a preferred class would need terms spillpoint doesn't model. */
  private commonOnly(o: Json, classId: unknown): void {
    const cls = this.classes.get(classId as string);
    if (!cls) throw malformed("unknown_stock_class", o.id as string, `${o.id} names ${idWords(classId, "a stock class")}, which isn't a stock class in the package`);
    if (!cls.common) throw unsupported("grant_of_preferred", o.id as string, `${o.id} grants options over ${cls.name}, a preferred class; spillpoint's options are over common`);
  }
}

/** OCF 1.2's equity compensation transactions, and OCF 1.0's older names for them. */
function both(suffix: string, step: (tx: Json) => void): Record<string, (tx: Json) => void> {
  return { [`TX_EQUITY_COMPENSATION_${suffix}`]: step, [`TX_PLAN_SECURITY_${suffix}`]: step };
}

/** A plan's shares reserved: whole, and possibly none. */
function whole(o: Json, field: string): Decimal {
  const id = o.id as string;
  const n = numeric(o, field, id);
  if (n.isNegative() || !n.isInteger()) throw malformed("bad_value", id, `${possessive(id)} ${field} should be a whole number of shares`);
  return n;
}

function optionClass(t: GrantTerms): OptionClass {
  if (t.rsu) return { id: "rsus", name: "RSUs (no strike)", strike: ZERO, rsu: true };
  const strike = t.strike.toString();
  return { id: `options_${strike}`, name: `Options ($${strikeInName(t.strike)} strike)`, strike: t.strike, rsu: false };
}
