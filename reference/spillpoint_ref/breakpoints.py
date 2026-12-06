"""Breakpoint finder for the reference calculator.

A breakpoint is an exit value where any holder's payoff slope changes, or
where a payoff jumps. Between breakpoints every payout is affine in the exit
value, because the slope is fixed by three things: the stable decisions, which
preference tiers are fully paid, and which caps bind. Call that the signature.

Method:
1. Evaluate the signature on a grid.
2. Bisect every grid interval whose ends differ, down to a tiny interval.
3. Fit the affine payout on each side and intersect, which gives the exact
   breakpoint as a fraction. If the two sides don't meet there, the payouts
   jump: the exact point is then where the decision-maker whose choice changed
   (for a conversion group, the pivotal voting holder) is indifferent.
4. Check that every payout really is affine between consecutive breakpoints,
   so nothing was missed between grid points.
"""

from fractions import Fraction

from .model import carve_out_pool
from .waterfall import _flip
from .num import usd, usd_price, exact, decimal, count
from .words import possessive

BISECT_WIDTH = Fraction(1, 1000)  # dollars
FIT_STEP = Fraction(1, 100)  # dollars


class MissedBreakpoint(Exception):
    pass


def _affine_fit(wf, x0, x1):
    f0 = wf.payout_vector(x0)
    f1 = wf.payout_vector(x1)
    if f0 is None or f1 is None:
        raise ValueError(f"multiple equilibria near {decimal(x0, 2)}; the finder needs a unique outcome here")
    slopes = [(b - a) / (x1 - x0) for a, b in zip(f0, f1)]
    intercepts = [a - m * x0 for a, m in zip(f0, slopes)]
    return slopes, intercepts


def _side(wf, x, direction):
    """Two points just to one side of x with the same, single-outcome signature."""
    step = FIT_STEP
    for _ in range(12):
        p1, p2 = x + direction * step, x + direction * 2 * step
        s1 = wf.signature(p1)
        if s1 == wf.signature(p2) and len(s1) == 1:
            return s1, (min(p1, p2), max(p1, p2))
        step /= 10
    raise ValueError(f"no clean region next to {decimal(x, 2)}")


def _line(f0, f1, x0, x1):
    m = (f1 - f0) / (x1 - x0)
    return m, f0 - m * x0


def _indifference(wf, sides, pts_left, pts_right, bracket):
    """Where the choice that changes flips (used for jumps).

    For a single decision-maker, that is where its two choices pay the same.
    For a conversion group, it is where the pivotal voting holder stops being
    indifferent (E13): either where its two outcomes cross, or where they
    separate after being equal over a range. Both are where the difference
    between its two outcomes reaches zero, measured on the side where the
    difference isn't zero; so each side's line is tried, and the point inside
    the bracket is the answer. A SAFE or note with no cap jumps instead where
    converting first becomes possible (X9, X12): where its room to convert,
    measured on the side where it converts, reaches zero.

    Where only SAFEs change, several unequal ones can convert together (E20,
    rule 2: the most conversions). The jump is where the last of them becomes
    indifferent with the others already converting, so each changed SAFE is
    flipped from the outcome above the jump as well as from the one below.

    Where no voter is indifferent in the bracket, the group's vote changes
    because one of the outcomes it votes on jumps there by itself (10k).
    """
    (bits_l, _), = sides[0]
    (bits_r, _), = sides[1]
    lo, hi = bracket
    xs = _switch_points(wf, bits_l, bits_r, pts_left, pts_right, bracket)
    if not xs:
        xs = _inside_group_choice(wf, bits_l, bits_r, pts_left, pts_right, bracket)
    if len(xs) != 1:
        raise ValueError(f"cannot place the jump near {decimal(lo, 2)}: {sorted(xs)}")
    return xs.pop()


def _switch_points(wf, bits_l, bits_r, pts_left, pts_right, bracket):
    """The points in the bracket where the decision-maker whose choice changes from bits_l to bits_r is indifferent."""
    lo, hi = bracket
    xs = set()
    changed = [i for i, (u, v) in enumerate(zip(bits_l, bits_r)) if u != v]
    # E16: an option class doesn't decide; it settles on the common price under each choice of the others. Where a
    # SAFE's conversion moves the price across a strike, the class changes with the SAFE but the jump is the SAFE's
    # (10k): the class is re-settled under each of the SAFE's choices, below.
    deciding = [i for i in changed if wf.players[i] not in wf.options]
    # E20: the SAFEs' greater-of comes last, so where a series, warrant or note switches, the SAFEs that switch with it
    # follow it, and the jump is where that decision-maker is indifferent, with the SAFEs re-settled under each choice.
    leading = [i for i in deciding if wf.players[i] not in wf.safe_ids]
    for i in leading or deciding or changed:
        v = bits_r[i]
        player = wf.players[i]
        instrument = next((y for y in wf.safes + wf.notes if y["id"] == player), None)
        if instrument is not None and wf.priced(instrument):
            conv_bits, (x0, x1) = (bits_r, pts_right) if v else (bits_l, pts_left)
            room = [wf.run(e, wf.settled(e, conv_bits), room_of=player) for e in (x0, x1)]
            m, c = _line(room[0], room[1], x0, x1)
            if m != 0 and lo - 1 <= -c / m <= hi + 1:
                xs.add(-c / m)
            continue
        if player in wf.vote:
            # E17: each voter compares the two settled outcomes of the group's choice.
            values = [
                (lambda bits, e, h=h, i=i: wf.holder_group_payout(wf.group_choice_totals(e)[bits[i]], player, h))
                for h in wf.voters[player]
            ]
        elif player in wf.safe_ids:
            # E16: options re-settle under each choice.
            values = [lambda bits, e: wf.player_value(wf.run(e, wf.settled(e, bits))[0], player)]
        else:
            # E20, E16: the SAFEs' greater-of and the options re-settle under each choice.
            values = [lambda bits, e: wf.player_value(wf.run(e, wf.followed(e, bits))[0], player)]
        # E20, rule 2: SAFEs converting together are each flipped from the outcome above too.
        for kept in (bits_l,) if leading else (bits_l, bits_r):
            flipped = kept[:i] + (not kept[i],) + kept[i + 1 :]
            for value in values:
                for x0, x1 in (pts_left, pts_right):
                    m_keep, c_keep = _line(value(kept, x0), value(kept, x1), x0, x1)
                    m_flip, c_flip = _line(value(flipped, x0), value(flipped, x1), x0, x1)
                    if m_keep != m_flip:
                        x = (c_flip - c_keep) / (m_keep - m_flip)
                        if lo - 1 <= x <= hi + 1:
                            xs.add(x)
    return xs


def _inside_group_choice(wf, bits_l, bits_r, pts_left, pts_right, bracket):
    """Where the group's vote changes because one of the outcomes it votes on jumps by itself (E17, E20; 10k).

    The group votes on its two settled outcomes, converting and staying. Usually its vote changes where the pivotal
    voter's two outcomes cross. But one of them can jump across the other: under the group's conversion, SAFEs can
    start converting there (E20), and take enough of the company that converting no longer pays the voter. The two
    outcomes then never cross, and the vote changes where that outcome jumps. That is where the SAFEs, warrants or
    notes that change inside it are indifferent, with the group's choice held, placed as any of their jumps is. It is
    tried only where no voter is indifferent in the bracket.
    """
    xs = set()
    group = [i for i, p in enumerate(wf.players) if p in wf.vote]
    if not group or bits_l[group[0]] == bits_r[group[0]]:
        return xs
    for converts in (False, True):
        inside = [{wf.group_choice(e, converts) for e in pts} for pts in (pts_left, pts_right)]
        if any(len(side) != 1 for side in inside):
            continue
        (left,), (right,) = inside
        if left != right:
            xs |= _switch_points(wf, left, right, pts_left, pts_right, bracket)
    return xs


def curved(wf, sig):
    """Whether payouts curve on the side with this signature (X7)."""
    return any(wf.curved(flags) for _, flags in sig)


def _kink(wf, bracket, sides, pts_left, pts_right):
    """Where the payout formula changes when a side curves (X7).

    A curve can't be fitted with a line, but what changes there still moves in
    straight lines: the carve-out's tier edges are fixed exit values, and what
    is left for a tier less its claims is a straight line within one of the
    carve-out's tiers. So the exact point comes from those.
    """
    (bits_l, flags_l), = sides[0]
    (bits_r, flags_r), = sides[1]
    lo, hi = bracket
    if bits_l != bits_r:
        return _decision_on_curve(wf, bracket, bits_l, bits_r, pts_left + pts_right)
    xs = set()
    if flags_l[2] != flags_r[2]:
        xs.update(t["to"] for t in wf.ct.carve_out["tiers"] if t["to"] is not None and lo - 1 <= t["to"] <= hi + 1)
    for i, (u, v) in enumerate(zip(flags_l[0], flags_r[0])):
        if u != v:
            bits, (x0, x1) = (bits_l, pts_left) if u is False else (bits_r, pts_right)
            m, c = _line(wf.run(x0, bits, tier_margin=i), wf.run(x1, bits, tier_margin=i), x0, x1)
            xs.add(-c / m)
    if len(xs) != 1:
        raise ValueError(f"cannot place the change on a curve near {decimal(lo, 2)}: {sorted(xs)}")
    return xs.pop()


def _guard(lo):
    return ValueError(f"a decision changes on a curved stretch near {decimal(lo, 2)}, which the reference doesn't handle yet")


def _decision_on_curve(wf, bracket, bits_l, bits_r, pts):
    """Where one decision changes on a curved stretch (X17, case 8b).

    On a curve the decision-maker's gain from switching isn't a straight line,
    but here it is one straight line over another: a warrant's share of a tier
    that isn't paid in full is (x + strike cash) times its claim over the
    tier's claims, which grow with x. So the gain is (a·x + b) ÷ (c·x + 1):
    fitted exactly from three readings, checked against a fourth, and solved
    where it is zero. Payouts must meet there, a kink on the curve. Anything
    else, a group's vote, two decisions at once, a gain of another shape or a
    jump, stops with the guard error rather than be guessed at.
    """
    lo, hi = bracket
    changed = [i for i, (u, v) in enumerate(zip(bits_l, bits_r)) if u != v]
    if len(changed) != 1 or wf.players[changed[0]] in wf.vote:
        raise _guard(lo)
    player = wf.players[changed[0]]

    def gain(x):
        right = wf.player_value(wf.run(x, wf.settled(x, bits_r))[0], player)
        left = wf.player_value(wf.run(x, wf.settled(x, bits_l))[0], player)
        return right - left

    readings = [(x, gain(x)) for x in pts]
    # g = (a·x + b) ÷ (c·x + 1), so a·x + b − c·x·g = g: three equations in a, b and c.
    rows = [[x, Fraction(1), -x * g, g] for x, g in readings[:3]]
    for col in range(3):
        pivot = next((r for r in range(col, 3) if rows[r][col] != 0), None)
        if pivot is None:
            raise _guard(lo)
        rows[col], rows[pivot] = rows[pivot], rows[col]
        for r in range(3):
            if r != col and rows[r][col] != 0:
                k = rows[r][col] / rows[col][col]
                rows[r] = [u - k * v for u, v in zip(rows[r], rows[col])]
    a, b, c = (rows[i][3] / rows[i][i] for i in range(3))
    x3, g3 = readings[3]
    if c * x3 + 1 == 0 or (a * x3 + b) / (c * x3 + 1) != g3 or a == 0:
        raise _guard(lo)
    x = -b / a
    if not (lo - 1 <= x <= hi + 1):
        raise _guard(lo)
    below = wf.payout_vector_with(x, wf.settled(x, bits_l))
    above = wf.payout_vector_with(x, wf.settled(x, bits_r))
    if below != above:
        raise _guard(lo)
    return x


def _locate(wf, a, b):
    """Exact breakpoint between a and b, b − a tiny. Returns (x, left signature, right signature, jumps)."""
    sl, (l0, l1) = _side(wf, a, -1)
    sr, (r0, r1) = _side(wf, b, +1)
    if sl == sr:
        return None
    if curved(wf, sl) or curved(wf, sr):
        return _kink(wf, (a, b), (sl, sr), (l0, l1), (r0, r1)), sl, sr, False
    ml, cl = _affine_fit(wf, l0, l1)
    mr, cr = _affine_fit(wf, r0, r1)
    if ml == mr and cl == cr:
        return None  # the signature changed but no payout did
    xs = {(cr_k - cl_k) / (ml_k - mr_k) for ml_k, cl_k, mr_k, cr_k in zip(ml, cl, mr, cr) if ml_k != mr_k}
    x = next(iter(xs)) if len(xs) == 1 else None
    bends = (
        x is not None
        and a - 1 <= x <= b + 1
        and [m * x + c for m, c in zip(ml, cl)] == [m * x + c for m, c in zip(mr, cr)]
    )
    if bends:
        return x, sl, sr, False
    return _indifference(wf, (sl, sr), (l0, l1), (r0, r1), (a, b)), sl, sr, True


def find(wf, lo, hi, step, extra=()):
    """All breakpoints in (lo, hi): a list of (x, left signature, right signature, jumps)."""
    lo, hi, step = Fraction(lo), Fraction(hi), Fraction(step)
    grid = set()
    k = 0
    while lo + k * step < hi:
        grid.add(lo + k * step)
        k += 1
    grid.add(hi)
    grid.update(Fraction(e) for e in extra if lo <= Fraction(e) <= hi)
    grid = sorted(grid)
    sig = {x: wf.signature(x) for x in grid}
    brackets = []

    def refine(a, sa, b, sb):
        if sa == sb:
            return
        if b - a <= BISECT_WIDTH:
            brackets.append((a, b))
            return
        m = (a + b) / 2
        sm = wf.signature(m)
        refine(a, sa, m, sm)
        refine(m, sm, b, sb)

    for a, b in zip(grid, grid[1:]):
        refine(a, sig[a], b, sig[b])

    found = {}
    for a, b in brackets:
        hit = _locate(wf, a, b)
        if hit is not None and hit[0] not in found:
            found[hit[0]] = hit
    # SPEC: breakpoints are reported strictly inside the range. A change at the
    # range's own ends (a group deciding just above $0, say) isn't one.
    out = sorted((t for t in found.values() if lo < t[0] < hi), key=lambda t: t[0])
    _check_affine(wf, lo, hi, [t[0] for t in out])
    return out


def _check_affine(wf, lo, hi, xs):
    """Between consecutive breakpoints, interior points must lie on one line.

    On a curved stretch (X7) they can't, so there the check is that nothing
    which sets the formula changes: the signature is the same throughout.
    """
    pts = [lo] + [x for x in xs if lo < x < hi] + [hi]
    for p, q in zip(pts, pts[1:]):
        ts = (Fraction(1, 7), Fraction(1, 3), Fraction(1, 2), Fraction(2, 3), Fraction(5, 6))
        mid = wf.signature(p + (q - p) / 2)
        if curved(wf, mid):
            if any(wf.signature(p + (q - p) * t) != mid for t in ts + tuple(Fraction(k, 50) for k in range(1, 50))):
                raise MissedBreakpoint(f"the formula changes on the curve between {decimal(p, 2)} and {decimal(q, 2)}")
            continue
        vals = [(p + (q - p) * t, wf.payout_vector(p + (q - p) * t)) for t in ts]
        (x0, f0), (x1, f1) = vals[0], vals[1]
        for x, fx in vals[2:]:
            expect = [a + (b - a) * (x - x0) / (x1 - x0) for a, b in zip(f0, f1)]
            if fx != expect:
                raise MissedBreakpoint(f"payouts are not affine between {decimal(p, 2)} and {decimal(q, 2)}")


# ---------- reasons ----------


def _name(ct, sid):
    return ct.securities[sid]["name"]


def _join(names):
    names = list(names)
    if len(names) <= 1:
        return "".join(names)
    return ", ".join(names[:-1]) + " and " + names[-1]


def _followed_names(wf, leaders):
    """What SAFEs that switch with a series or a note follow (E20), by name.

    A series is named by its own name, and a note by its holder's. A conversion group that must convert together (E11,
    E17) is named by its series, each by its own name (SPEC, Breakpoints; 10k): it is one decision-maker, but its
    player here is its series joined with "+", which is neither a security nor a note.
    """
    ct = wf.ct
    names = []
    for p in leaders:
        if p in wf.members:
            names += [_name(ct, s) for s in wf.members[p]]
        else:
            names.append(f"{possessive(ct.holders[next(n['holder'] for n in wf.notes if n['id'] == p)])} note")
    return names


def reasons(wf, x, sa, sb, jumps=False):
    """Plain-English reasons for one breakpoint, from the signature change."""
    ct = wf.ct
    if len(sa) != 1 or len(sb) != 1:
        return [{"code": "equilibrium_set_changes", "text": "The set of stable conversion and exercise decisions changes here."}]
    (bits_a, (tiers_a, capped_a, band_a, safe_paid_a, note_paid_a)), = sa
    (bits_b, (tiers_b, capped_b, band_b, safe_paid_b, note_paid_b)), = sb
    out = []
    outcome = wf.evaluate(x)[0]
    price = outcome["common_price"]

    def carve_out_claim(e):
        return carve_out_pool(ct.carve_out, e)[0]
    da = dict(zip(wf.players, bits_a))
    db = dict(zip(wf.players, bits_b))
    converted_b = {s: db[p] for p in wf.converters for s in wf.members[p]}
    # Series sizes and claims after the change, counting exercised warrants.
    units_b = wf.unit_shares(bits_b)

    def pref_b(sid):
        return wf.pref_amount(sid, units_b)

    def cap_b(sid):
        sec = ct.securities[sid]
        return units_b[sid] * sec["original_issue_price"] * sec["cap_multiple"]

    for sid in wf.options:
        if da[sid] != db[sid]:
            strike = ct.securities[sid]["strike"]
            n = wf.shares[sid]
            if db[sid] and strike == 0:
                # RSUs and other awards with no strike are worth a common share from common's first dollar (Jordan,
                # 05b1 review): there is no strike to reach, so the reason says so.
                text = (
                    f"Common starts to be paid here, so the {n:,} options with no strike, such as RSUs, start paying: "
                    f"above this exit value each gets what a common share does."
                )
            elif db[sid]:
                text = (
                    f"Common reaches {usd_price(strike, 2)} per share, the strike on the {n:,} options at that price. "
                    f"Above this exit value they are in the money and exercised: their holders pay the strike, "
                    f"which is added to the proceeds, and share in the residual as common."
                )
            else:
                text = f"Common falls to the {usd_price(strike, 2)} strike; the {n:,} options at that price stop being exercised."
            out.append({"code": "option_in_the_money", "security": sid, "strike": exact(strike), "text": text})

    for wid in wf.warrants:
        if da[wid] != db[wid]:
            sec = ct.securities[wid]
            strike, n, u = sec["strike"], wf.shares[wid], sec["underlying"]
            if u == "common":
                what, joins = "common", "share in the residual as common"
            else:
                what = _name(ct, u)
                joins = f"the new shares join {what}, with its preference and conversion rights"
            if db[wid]:
                text = (
                    f"Each {what} share is now worth {usd_price(strike, 2)}, the strike on the warrant for {n:,} {what} shares. "
                    f"Above this exit value the warrant is in the money and exercised: its holder pays the strike, "
                    f"which is added to the proceeds, and {joins}."
                )
            else:
                text = f"{what} falls to the {usd_price(strike, 2)} strike; the warrant for {n:,} {what} shares stops being exercised."
            out.append({"code": "warrant_in_the_money", "security": wid, "strike": exact(strike), "text": text})

    # E20: the SAFEs' greater-of comes last. Where a series or note switches and SAFEs switch with it, the SAFEs follow
    # it: a series converting, or a note converting, joins their Liquidity Capitalization (X1, X18), so they're paid as
    # their terms then pay them. Warrants are counted whether or not they're exercised (R29), so they change nothing there.
    leaders_changed = [p for p in wf.converters + wf.note_ids if da[p] != db[p]]
    safes_following = [f for f in wf.safes if da[f["id"]] != db[f["id"]]] if leaders_changed else []
    price_after = wf.run(x, wf.settled(x, bits_b))[1]

    for pid in wf.converters:
        if da[pid] != db[pid]:
            members = wf.members[pid]
            n_conv = sum(units_b[s] * wf.ratio[s] for s in members)
            as_conv = n_conv * price
            if len(members) == 1 and db[pid] and safes_following and jumps:
                sec = ct.securities[pid]
                keep = (
                    f"its {exact(sec['preference_multiple'])}x preference of {usd(pref_b(pid))}"
                    if sec["participation"] == "non_participating"
                    else f"its capped payout of {usd(cap_b(pid))} ({exact(sec['cap_multiple'])}x its original issue price)"
                )
                names = _join(f"{possessive(ct.holders[f['holder']])} SAFE" for f in safes_following)
                one = len(safes_following) == 1
                text = (
                    f"{sec['name']} converts to common: with the SAFEs paid as their terms then pay them, converting pays it more "
                    f"above this exit value. Converting puts it in the SAFEs' Liquidity Capitalization, so {names} then "
                    f"{'takes its' if one else 'take their'} Conversion Amount{'' if one else 's'}. At this exit value its as-converted share that way "
                    f"({count(n_conv)} common shares at {usd_price(price_after)} each = {usd(n_conv * price_after)}) equals {keep}; "
                    f"below it, staying preferred pays more."
                )
                out.append({"code": "series_converts", "security": pid, "converts": True, "text": text})
                continue
            if len(members) == 1:
                sec = ct.securities[pid]
                if db[pid]:
                    if sec["participation"] == "non_participating":
                        keep = f"its {exact(sec['preference_multiple'])}x preference of {usd(pref_b(pid))}"
                        if wf.dividend[pid] and wf.dividends_paid_on_conversion(pid):
                            keep = (
                                f"its {exact(sec['preference_multiple'])}x preference of {usd(pref_b(pid) - wf.dividend[pid])}; "
                                f"its accrued dividends, {usd(wf.dividend[pid])}, are paid in its tier either way, "
                                f"since they are paid on conversion"
                            )
                        elif wf.dividend[pid]:
                            keep = (
                                f"its {exact(sec['preference_multiple'])}x preference plus accrued dividends, "
                                f"{usd(pref_b(pid))} (dividends are forfeited on conversion)"
                            )
                    else:
                        keep = f"its capped payout of {usd(cap_b(pid))} ({exact(sec['cap_multiple'])}x its original issue price)"
                    # At a jump its shares are valued at the price just above, where it converts (12l).
                    p_conv = price_after if jumps else price
                    text = (
                        f"{sec['name']} converts to common. At this exit value its as-converted share "
                        f"({count(n_conv)} common shares at {usd_price(p_conv)} each = {usd(n_conv * p_conv)}) equals {keep}. "
                        f"Below it, staying preferred pays more; above it, converting pays more."
                    )
                    # X1: a non-participating series keeping its preference is left out of a post-money SAFE's count;
                    # converting, it's counted, so a SAFE already converting gets more shares.
                    counting = [f for f in wf.safes if da[f["id"]] and db[f["id"]] and f.get("post_money_cap") is not None]
                    if counting and jumps and sec["participation"] == "non_participating":
                        names = _join(f"{possessive(ct.holders[f['holder']])} SAFE" for f in counting)
                        one = len(counting) == 1
                        text += (
                            f" Converting puts its shares in the Liquidity Capitalization {names} "
                            f"{'converts' if one else 'convert'} on, so {'its' if one else 'their'} conversion shares grow with it: "
                            f"just above this exit value {'its payout jumps' if one else 'their payouts jump'} up and common's jumps down."
                        )
                else:
                    text = f"{sec['name']} stops converting: staying preferred pays more above this exit value."
            else:
                names = _join(_name(ct, s) for s in members)
                g = wf.vote[pid]
                rule = "more than" if g["rule"] == "more_than" else "at least"
                weights = wf.voters[pid]
                total_w = sum(weights.values(), Fraction(0))
                stay_bits = bits_a if db[pid] else bits_b
                conv_bits = bits_b if db[pid] else bits_a
                e = x + FIT_STEP if db[pid] else x - FIT_STEP
                t_conv, t_stay = wf.run(e, conv_bits)[0], wf.run(e, stay_bits)[0]
                yes = [
                    h for h in weights
                    if wf.holder_group_payout(t_conv, pid, h) > wf.holder_group_payout(t_stay, pid, h)
                ]
                yes_share = sum((weights[h] for h in yes), Fraction(0)) / total_w
                voters = _join(ct.holders[h] for h in yes) if yes else "no holder"
                vote = (
                    f"{names} must convert together, by a vote of {rule} {decimal(g['threshold'] * 100, 0)}% "
                    f"of their as-converted shares; each holder votes for conversion only if it does strictly better converting."
                )
                if db[pid]:
                    text = (
                        f"{vote} Above this exit value, {voters} (holding {decimal(yes_share * 100, 2)}% of the group's shares) "
                        f"{'does' if len(yes) == 1 else 'do'} better converting, which carries the vote, so the group converts."
                    )
                else:
                    text = f"{vote} Above this exit value the vote no longer carries, so the group stops converting."
            out.append({"code": "series_converts", "security": pid, "converts": db[pid], "text": text})

    # A SAFE taking its Cash-Out Amount ranks in the most junior tier, or the one it names (X9).
    safes_in_tier = [f for f in wf.safes if not db[f["id"]]] if ct.seniority else []

    def tier_safes(i):
        return [f for f in safes_in_tier if wf.safe_tier(f) == i]

    def tier_names(i, tier):
        names = [_name(ct, s) for s in tier if not converted_b.get(s, False)]
        names += [f"{_name(ct, s)} (its accrued dividends, paid on conversion)" for s in tier
                  if converted_b.get(s, False) and wf.dividends_paid_on_conversion(s) and wf.dividend[s]]
        if i == 0 and wf.carve_out_alongside():
            names.append("the management carve-out")
        names += [f"{possessive(ct.holders[f['holder']])} SAFE (its Cash-Out Amount)" for f in tier_safes(i)]
        return names

    # SAFEs taking cash out with no preferred share a shortfall pro rata (X13).
    cash_b = [f for f in wf.safes if not db[f["id"]]]
    if safe_paid_a is False and safe_paid_b is True and len(cash_b) > 1:
        each = _join(f"{possessive(ct.holders[f['holder']])} SAFE ({usd(f['purchase_amount'])})" for f in cash_b)
        need = sum((f["purchase_amount"] for f in cash_b), Fraction(0))
        text = (
            f"The Cash-Out Amounts of {each} are paid in full, {usd(need)} in all, ahead of common. Until here they "
            f"shared every dollar pro rata by purchase amount. Above this exit value, the next dollar goes to common."
        )
        out.append({"code": "safe_cash_out_paid", "securities": [f["id"] for f in cash_b], "text": text})

    for f in wf.safes:
        fid = f["id"]
        holder = ct.holders[f["holder"]]
        if da[fid] != db[fid] and wf.priced(f):
            worth = wf.priced_conversion_worth(f)
            if db[fid]:
                text = (
                    f"{possessive(holder)} SAFE has no valuation cap, so it converts at the common price per share less its "
                    f"{decimal(f['discount'] * 100, 0)}% discount. That is worth exactly {usd(worth)} "
                    f"({usd(f['purchase_amount'])} ÷ {decimal(1 - f['discount'], 2)}) wherever there is room for it, and this is the "
                    f"first exit value where there is: {left_for(wf, 'the SAFE')} reaches {usd(worth)}. Below it no such "
                    f"price exists, so the SAFE takes its Cash-Out Amount, {usd(f['purchase_amount'])}; above it the SAFE converts, "
                    f"and its payout jumps to {usd(worth)}."
                )
            else:
                text = f"{possessive(holder)} SAFE can no longer convert above this exit value, so it takes its Cash-Out Amount."
            out.append({"code": "safe_switches", "security": fid, "conversion_amount": db[fid], "text": text})
            continue
        if safe_paid_a is False and safe_paid_b is True and len(cash_b) == 1:
            text = (
                f"{possessive(holder)} SAFE has received its full Cash-Out Amount, its {usd(f['purchase_amount'])} purchase amount, "
                f"which is paid ahead of common. Above this exit value, the next dollar goes to common."
            )
            out.append({"code": "safe_cash_out_paid", "security": fid, "text": text})
        if da[fid] != db[fid]:
            together = wf.safes_converting(f, db)
            lp = wf.liquidity_price(f, converted_b, together, wf.notes_converting(db), wf.warrants_exercised(db))
            n = wf.safe_conversion_shares(f, converted_b, together, wf.notes_converting(db), wf.warrants_exercised(db))
            # Its shares are valued at the common price once it converts, which differs from below at a jump.
            price_b = wf.run(x, wf.settled(x, bits_b))[1]
            if db[fid] and f in safes_following:
                # E20: it follows the series, warrant or note that switched here, which changed its count.
                followed = _followed_names(wf, leaders_changed)
                text = (
                    f"{possessive(holder)} SAFE switches from its Cash-Out Amount to its Conversion Amount, following {_join(followed)}: its "
                    f"Liquidity Capitalization now counts {'it' if len(followed) == 1 else 'them'}, so its {count(n)} conversion shares "
                    f"({usd(f['purchase_amount'])} ÷ the Liquidity Price of {usd_price(lp, 6)}) are worth {usd_price(price_b, 6)} each just "
                    f"above this exit value, {usd(n * price_b)} in all, more than its {usd(f['purchase_amount'])} purchase amount."
                )
                out.append({"code": "safe_switches", "security": fid, "conversion_amount": db[fid], "text": text})
                continue
            if db[fid]:
                text = (
                    f"{possessive(holder)} SAFE switches from its Cash-Out Amount to its Conversion Amount. Its "
                    f"{count(n)} conversion shares ({usd(f['purchase_amount'])} ÷ the Liquidity Price of "
                    f"{usd_price(lp, 6)}) are worth {usd_price(price_b, 6)} each here, {usd(n * price_b)} in all, "
                    f"which equals its purchase amount. Below this exit value the Cash-Out Amount pays more; "
                    f"above it, the Conversion Amount does."
                )
                others = [g for g in together if g is not f and f.get("pre_money_cap") is None]
                if others and jumps:
                    # X13: one Liquidity Capitalization for every converting SAFE.
                    names = _join(f"{possessive(ct.holders[g['holder']])} SAFE" for g in others)
                    text += (
                        f" Converting adds its shares to the Liquidity Capitalization, which {names} also "
                        f"{'converts' if len(others) == 1 else 'convert'} on, so {'its' if len(others) == 1 else 'their'} conversion shares grow with it: "
                        f"just above this exit value {'its payout jumps' if len(others) == 1 else 'their payouts jump'} up "
                        f"and common's jumps down."
                    )
                # E20's tie (Jordan, after #71): SAFEs that each convert only because the others do take the most
                # conversions, so they switch together where converting with the others first pays (12k).
                along = [g for g in wf.safes if g is not f and not da[g["id"]] and db[g["id"]]]
                if along and not leaders_changed:
                    alone = wf.run(x, wf.settled(x, _flip(bits_a, wf.players.index(fid))))[0][fid]
                    if alone < f["purchase_amount"]:
                        names = _join(f"{possessive(ct.holders[g['holder']])} SAFE" for g in along)
                        one = len(along) == 1
                        text += (
                            f" It converts together with {names}. On its own, converting would pay it only {usd(alone)} here, "
                            f"less than its cash; with {'both' if one else 'all of them'} converting, each gets its fixed share "
                            f"of the Liquidity Capitalization, which pays more above this exit value, so they convert."
                        )
            else:
                text = f"{possessive(holder)} SAFE switches back to its Cash-Out Amount: above this exit value it pays more."
            out.append({"code": "safe_switches", "security": fid, "conversion_amount": db[fid], "text": text})

    # Debt comes first (X12): once repaid, the next dollar goes to the most senior preference tier still owed, or else to common.
    owed = [j for j in range(len(ct.seniority)) if tiers_b[j] is not None]
    after_debt = f"the preference tier {_join(tier_names(owed[0], ct.seniority[owed[0]]))}" if owed else "common"
    repaid_b = [n for n in wf.notes if not db.get(n["id"], False)]
    if note_paid_a is False and note_paid_b is True and len(repaid_b) > 1:
        # Notes rank equally with each other (X15).
        each = _join(
            f"{possessive(ct.holders[n['holder']])} note ({usd(wf.note_repayment(n))}, {exact(n['repayment_multiple'])}x its principal plus accrued interest)"
            for n in repaid_b
        )
        need = sum((wf.note_repayment(n) for n in repaid_b), Fraction(0))
        text = (
            f"The convertible notes are fully repaid: {each}, {usd(need)} in all, paid ahead of all equity as debt. "
            f"Until here they shared every dollar pro rata by repayment. Above this exit value, the next dollar goes to {after_debt}."
        )
        out.append({"code": "note_repayment_paid", "securities": [n["id"] for n in repaid_b], "text": text})

    for n in wf.notes:
        nid = n["id"]
        holder = ct.holders[n["holder"]]
        repay = wf.note_repayment(n)
        if note_paid_a is False and note_paid_b is True and len(repaid_b) == 1:
            nxt = after_debt
            text = (
                f"{possessive(holder)} convertible note is fully repaid: {exact(n['repayment_multiple'])}x its principal plus accrued interest, "
                f"{usd(repay)}, paid ahead of all equity as debt. Above this exit value, the next dollar goes to {nxt}."
            )
            out.append({"code": "note_repayment_paid", "security": nid, "text": text})
        if da[nid] != db[nid] and wf.priced(n):
            worth = wf.priced_conversion_worth(n)
            amount = n["principal"] + wf.note_interest[nid]
            if db[nid]:
                text = (
                    f"{possessive(holder)} convertible note has no valuation cap, so it converts at the common price per share less its "
                    f"{decimal(n['discount'] * 100, 0)}% discount. Its principal plus interest, {usd(amount)}, is then worth exactly "
                    f"{usd(worth)} ({usd(amount)} ÷ {decimal(1 - n['discount'], 2)}) wherever there is room for it, and this is the "
                    f"first exit value where there is: {left_for(wf, 'the note')} reaches {usd(worth)}. Below it no such "
                    f"price exists, so the note is repaid, {usd(repay)}; above it the note converts, and its payout jumps to {usd(worth)}."
                )
            else:
                text = f"{possessive(holder)} convertible note can no longer convert above this exit value, so it is repaid."
            out.append({"code": "note_switches", "security": nid, "converts": db[nid], "text": text})
        elif da[nid] != db[nid]:
            cp = wf.note_conversion_price(n)
            shares = wf.note_conversion_shares(n)
            # Its shares are valued at the common price once it converts, which differs from below at a jump (X18).
            price_b = wf.run(x, wf.settled(x, bits_b))[1]
            if db[nid]:
                text = (
                    f"{possessive(holder)} convertible note switches from repayment to conversion. Its principal plus interest, "
                    f"{usd(n['principal'] + wf.note_interest[nid])}, converts at {usd_price(cp, 6)} a share (the "
                    f"{usd(n['valuation_cap'])} cap ÷ {count(wf.note_conversion_base(n))} shares) into {count(shares)} shares. "
                    f"Here each is worth {usd_price(price_b, 6)}, {usd(shares * price_b)} in all, which equals its {usd(repay)} repayment. "
                    f"Below this exit value repayment pays more; above it, converting does."
                )
                converting = [f for f in wf.safes if db.get(f["id"], False)]
                if converting and jumps:
                    # X18: a converting note is one of a post-money SAFE's Converting Securities.
                    names = _join(f"{possessive(ct.holders[f['holder']])} SAFE" for f in converting)
                    one = len(converting) == 1
                    text += (
                        f" Converting adds its shares to the Liquidity Capitalization {names} "
                        f"{'converts' if one else 'convert'} on, so {'its' if one else 'their'} conversion shares grow with it: "
                        f"just above this exit value {'its payout jumps' if one else 'their payouts jump'} up and common's jumps down."
                    )
            else:
                text = f"{possessive(holder)} convertible note switches back to repayment: above this exit value it pays more."
            out.append({"code": "note_switches", "security": nid, "converts": db[nid], "text": text})

    for i, tier in enumerate(ct.seniority):
        if tiers_a[i] is False and tiers_b[i] is True:
            claim = sum(wf.tier_claim(s, {s: pref_b(s)}, converted_b) for s in tier)
            if i == 0 and wf.carve_out_alongside():
                claim += carve_out_claim(x)
            claim += sum((f["purchase_amount"] for f in tier_safes(i)), Fraction(0))
            unpaid_after = [j for j in range(i + 1, len(ct.seniority)) if tiers_b[j] is not None]
            nxt = (
                f"the next tier's preference ({_join(tier_names(unpaid_after[0], ct.seniority[unpaid_after[0]]))})"
                if unpaid_after
                else "the residual, shared as common"
            )
            names = _join(tier_names(i, tier))
            text = (
                f"The preference tier {names} is fully paid ({usd(claim)}). "
                f"Above this exit value, the next dollar goes to {nxt}."
            )
            ids = list(tier) + (["carve_out"] if i == 0 and wf.carve_out_alongside() else []) + [f["id"] for f in tier_safes(i)]
            out.append({"code": "tier_fully_paid", "tier": i + 1, "securities": ids, "text": text})

    if band_a != band_b and ct.carve_out:
        tiers = ct.carve_out["tiers"]
        pool = carve_out_claim(x)
        paid = wf.run(x, bits_b)[0]["carve_out"]
        ended = tiers[band_a]
        span = f"{usd(ended['from'])} to {usd(ended['to'])}" if ended["to"] is not None else f"above {usd(ended['from'])}"
        # Alongside preferences (X7), the carve-out is a claim sharing the senior tier, which may not be paid in full.
        short = wf.carve_out_alongside() and paid != pool
        if band_b < len(tiers):
            nxt = tiers[band_b]
            grows = "its claim grows by" if short else "it takes"
            more = (
                f"From here {grows} {decimal(nxt['rate'] * 100, 0)}% of each further dollar"
                + (f", up to {usd(nxt['to'])}." if nxt["to"] is not None else ".")
            )
        else:
            more = f"That was its last tier: the carve-out stays at {usd(pool)} and takes nothing from further dollars."
        if short:
            text = (
                f"The management carve-out's {decimal(ended['rate'] * 100, 0)}% tier (on exit value from {span}) ends here, "
                f"with its claim at {usd(pool)}. Paid alongside the preferences, it shares the senior tier pro rata by claim, "
                f"and that tier isn't paid in full here, so it receives {usd(paid)}. {more}"
            )
        else:
            text = (
                f"The management carve-out's {decimal(ended['rate'] * 100, 0)}% tier (on exit value from {span}) ends here, "
                f"with the carve-out at {usd(pool)}. {more}"
            )
        out.append({"code": "carve_out_tier", "text": text})

    for sid in sorted(set(capped_b) - set(capped_a)):
        sec = ct.securities[sid]
        text = (
            f"{sec['name']} reaches its cap: preference plus participation totals "
            f"{exact(sec['cap_multiple'])}x its original issue price ({usd(cap_b(sid))}). "
            f"Above this exit value its payout stays flat until converting to common pays more."
        )
        out.append({"code": "cap_reached", "security": sid, "text": text})

    below, above = curved(wf, sa), curved(wf, sb)
    if below or above:
        side = "on both sides of" if below and above else ("just below" if below else "just above")
        out.append(
            {
                "code": "payouts_curve",
                "text": (
                    f"Payouts curve {side} this exit value instead of following straight lines. The management carve-out "
                    f"shares the senior preference tier pro rata by claim while that tier isn't paid in full, and its claim "
                    f"grows with the exit value. On a curve, a breakpoint is where the formula changes."
                ),
            }
        )

    if jumps:
        outs = wf.evaluate(x)
        if len(outs) > 1:
            where = "Exactly here both the old and the new outcome are stable, so both are reported."
        elif outs[0]["decisions"] == bits_a:
            where = "At exactly this exit value the outcome from below still applies; the jump happens just above it."
        else:
            where = "At exactly this exit value the new outcome already applies."
        out.append(
            {
                "code": "payouts_jump",
                "text": (
                    "Some payouts jump at this exit value instead of bending, because the decision changes all at once. "
                    + where
                ),
            }
        )
    if not out:
        out.append({"code": "other", "text": "Payoff slopes change here."})
    return out


def left_for(wf, what):
    """What a SAFE or note with no cap needs room in (X9, X12): with no preferred, what is left for common and it; with
    preferred, what is left after the preferences, since participating or converted preferred shares it too (12i, 13h)."""
    return "what is left after the preferences" if wf.ct.preferred_ids() else f"what is left for common and {what}"
