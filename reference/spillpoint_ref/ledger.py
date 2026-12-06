"""A company's ledger (ASSUMPTIONS L1-L22): its papers as dated events, and the cap table after each one.

The reference for the ledger, from 11f. It reads the events a company records issuing, granting and pricing from:
`issue`, `plan_increase`, `grant_options`, `safes`, `notes`, `recorded_round` and, from 11g, `later_closing`. The events
between rounds that move lots (exercises, cancellations, repricings, repurchases, transfers, splits) aren't read yet.
The ledger cases that use them are worked by hand (C21).

After each event it gives the cap table, what the event moved, lot by lot (L22), and what's worth checking (L15).
A recorded round's table is built from what's entered (L13), and the round is then worked out at its stated price by
the round rules (R32) and compared with it (L14): `check_recorded_round`, a function of the table before the round and
the recorded round alone, and its later closings. A later closing's purchases are checked the same way, at the round's price,
and the round is worked out on its whole size, every closing in it (L12, 11g).

A fixture case (C21) is a base ledger and a change, steps made in turn to it (`apply_change`); `run_fixture_case`
works out each base and each fixture (11g).
"""

import datetime
import json
import math
from fractions import Fraction
from pathlib import Path

from .model import CapTable, note_from_json, safe_from_json, security_from_json
from .num import decimal, exact, parse
from .rounds import ev_priced_round, option_security_id
from .num import strike_name
from .words import possessive

READ = ("issue", "plan_increase", "grant_options", "safes", "notes", "recorded_round", "later_closing")
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
RULES = {"broad_based": "broad-based weighted average", "narrow_based": "narrow-based weighted average", "full_ratchet": "full ratchet"}


# ---------- words ----------

def count(n):
    n = Fraction(n)
    return f"{n.numerator:,}" if n.denominator == 1 else f"{float(n):,.2f}"


def dollars(x):
    """An amount: to the dollar when it's whole, else to the cent."""
    x = Fraction(x)
    if x.denominator == 1:
        return f"${x.numerator:,}"
    # Half up, as toCents is (E10): Python's round would take an exact half cent to the even cent.
    cents = math.floor(x * 100 + Fraction(1, 2))
    return f"${cents // 100:,}.{cents % 100:02d}"


def per_share(x):
    """A price as a founder reads it: to the cent when that's exact, else to six places (the page's sharePrice)."""
    x = Fraction(x)
    return f"${decimal(x, 2)}" if (x * 100).denominator == 1 else f"${decimal(x, 6)}"


def precise(x):
    """A worked-out price where its rounding is the point: as written when it ends within ten places, else to ten."""
    x = Fraction(x)
    s = exact(x)
    return f"${s}" if "/" not in s and len(s.partition(".")[2]) <= 10 else f"${decimal(x, 10)}"


def as_written(text):
    """A price as the papers write it, to the cent at least: "1.2" is $1.20, "1.082112" is $1.082112. One written "a/b"
    is exact, so it's written as an exact price is (L14, 11i)."""
    if "/" in str(text):
        return per_share(parse(text))
    whole, _, places = str(text).partition(".")
    return f"${whole}.{places.ljust(2, '0')}"


def date_text(d):
    y, m, day = d.split("-")
    return f"{MONTHS[int(m) - 1]} {int(day)}, {y}"


def pct(fraction):
    x = Fraction(fraction) * 100
    return (str(x.numerator) if x.denominator == 1 else decimal(x, 4).rstrip("0").rstrip(".")) + "%"


# ---------- the band a stated price's rounding allows (L14) ----------

def band(text):
    """The prices a stated price can stand for: half a unit either way in its last written place, or half a cent when
    it's written to fewer than two places ("1.2" for $1.20), both ends included (L14). The papers' own rounding rule
    isn't known, half up or half even, so a price exactly half a unit away may be the one that was rounded."""
    text = str(text)
    p = parse(text)
    if "/" in text:
        # An exact price, "a/b": no written place, so no rounding of its own (L14; Jordan, 11i review).
        return p, p, Fraction(0)
    places = len(text.partition(".")[2]) if "." in text else 0
    half = Fraction(1, 2 * 10 ** max(places, 2))
    return p - half, p + half, half


def half_unit_text(text):
    """The band's half width in words: "half a cent", or "$0.0000005" for a price written to six places."""
    _, _, half = band(text)
    if half == Fraction(1, 200):
        return "half a cent"
    places = len(str(text).partition(".")[2]) + 1
    return f"${decimal(half, places)}"


def such_as(amount, shares, lo, hi):
    """A price in the band that gives these shares for this amount, written with the fewest places: the prices that do are
    above amount ÷ (shares + 1) and up to amount ÷ shares, and the band's are lo to hi, both ends included. It's the
    highest price with that many places in both, so at "2.500000" 1,999,999 shares for $5,000,000 give $2.5000005, the
    band's high end, where amount ÷ shares, $2.50000125, is outside the band (11g)."""
    top, bottom = min(amount / shares, hi), max(amount / (shares + 1), lo)
    for places in range(2, 13):
        q = Fraction(math.floor(top * 10**places), 10**places)
        if q > amount / (shares + 1) and q >= bottom:
            return q
    return None


# ---------- a round worked out at a stated price, on the table before it ----------

def _worked_event(ev, price, target):
    """A recorded round as a priced round at a price (R32): its series, its purchases as investments, its pool target,
    its toggles. It converts what the record converts; the caller leaves the others off the table it's given."""
    series = {k: v for k, v in ev["series"].items() if k != "authorized_shares"}
    out = {
        "id": ev["id"],
        "date": ev.get("date"),
        "type": "priced_round",
        "series": series,
        "price_per_share": exact(price),
        "investments": [{"holder": b["holder"], "amount": b["amount"]} for b in ev["purchases"]],
        "convert_safes": True,
        "convert_notes": any("note" in c for c in ev.get("conversions", [])),
        "seniority": [[series["id"]]] + [list(t) for t in ev.get("_earlier", [])],
    }
    if target is not None:
        out["pool_target_unissued_percent_post"] = exact(target * 100)
    for toggle in ("anti_dilution_shares_in_post", "anti_dilution_include_unissued_pool_in_a", "anti_dilution_exempts_conversions",
                   "anti_dilution_cp2_rounding", "pro_rata_base_includes_unissued_pool"):
        if toggle in ev:
            out[toggle] = ev[toggle]
    return out


def work_out(before, ev, price=None, pre_money=None):
    """The recorded round worked out on the table before it, at a stated price or from a pre-money: (details, table after).
    Only the SAFEs and notes the record converts are on the table it's worked out on; the others stay outstanding."""
    converting = {c.get("safe") or c.get("note") for c in ev.get("conversions", [])}
    ct = before.copy()
    ct.safes = [f for f in ct.safes if f["id"] in converting]
    ct.notes = [n for n in ct.notes if n["id"] in converting]
    target = parse(ev["pool_target_unissued_percent_post"]) / 100 if ev.get("pool_target_unissued_percent_post") is not None else None
    worked = _worked_event({**ev, "_earlier": before.seniority}, price if price is not None else Fraction(1), target)
    if pre_money is not None:
        worked = {k: v for k, v in worked.items() if k != "price_per_share"}
        worked["pre_money"] = exact(pre_money)
    details = ev_priced_round(ct, worked)
    return details, ct


# ---------- the check (L14) ----------

def _whole(ev, later):
    """A recorded round on its whole size (L12, 11g): its own purchases and every later closing's, as a term sheet prices
    a round. Its post-money and its pool's percentage count every closing, and the model charter's multiple-closings
    clause readjusts an earlier series' conversion price at the last closing as if every closing came on the first."""
    if not later:
        return ev
    return {**ev, "purchases": list(ev["purchases"]) + [b for lc in later for b in lc["purchases"]]}


def check_recorded_round(before, ev, holders, recorded_pool_after, later_closings=()):
    """A recorded round against its terms at its stated price (L14). `before` is the table before the round, as the
    ledger has it; `ev` the recorded round; `recorded_pool_after` the unissued pool the record leaves; `later_closings`
    its later closings in the ledger (L12), in order. Returns warnings.

    The round is worked out on its whole size, its later closings' purchases in (11g). Each comparison sits where the
    ledger records what it compares: each purchase on the round's event (a later closing's on its own, `check_purchases`);
    each conversion on the round's, where its lot is; and the round's own comparisons, the pool against its target,
    each earlier series' conversion price and the pre-money, on its last closing, the round itself when it has none. With
    a later closing in them, their words say so, and when the round on its first closing alone gives what's recorded,
    they say the later closing is why.

    Each comparison works the round out at the stated price, and, where the two differ, at both ends of the band the
    price's rounding allows (`band`). Every count is monotone in the price, so the counts the band allows are those
    between the counts at its ends, and every one between is reached:
    - a purchase: its amount ÷ the price, rounded down, falls as the price rises;
    - a conversion at its discount: what converts ÷ (the price × (1 − discount)), likewise;
    - a conversion at its cap: with only post-money SAFEs converting, its Company Capitalization doesn't depend on the
      price, so neither do its shares; beside notes, pre-money SAFEs or SAFEs at a discount, their shares fall as the
      price rises, and so the Company Capitalization, and its cap price rises; a pre-money SAFE's counts the pool's
      increase, which falls too (below); a note's base doesn't move. It converts at the lower of its cap price and its
      discount price, each one rising or still, so its price rises or stays and its shares fall or stay;
    - the pool top-up: the target × the post-money fully diluted shares, every part of which falls or stays as the
      price rises, the adjustment shares too, since CP2 = CP1 × (A + B) ÷ (A + C), with B the same at every price and C
      falling;
    - an adjusted conversion price, CP2, rises with the price, by the same formula.
    Each count is the floor of a quantity continuous in the price (a lower of two continuous prices is continuous), so
    the floor takes every whole value between its ends. A count that rests on another whole count steps with it, as the
    pool's top-up does with the new shares, by at most a share at a time while the target is under half, so it does too.
    A price written to some places is compared with the price worked out, at its own rounding as well: within half a
    unit in its own last place of a price the band allows. CP2 isn't continuous: it steps wherever C, the whole new
    shares, does, each share fewer raising it by about A × (CP1 − the price) ÷ (A + C)². It still rises with the price,
    and its steps, about 9 × 10⁻⁸ in edge case 16a's Series B and 2 × 10⁻⁸ in Millrace's, are far inside half a unit in
    the sixth place, $0.0000005. The gaps they leave are narrower than a whole unit, so a price within half a unit of the
    range between the ends' prices is within half a unit of some price the band gives, and checking the ends is enough
    (11g).
    The pre-money the price implies is compared through the price the term sheet's pre-money solves to: within
    rounding when that price is in the band.
    """
    name = lambda h: holders[h]
    p_text = str(ev["price_per_share"])
    price = parse(p_text)
    lo, hi, _ = band(p_text)
    half_text = half_unit_text(p_text)
    later = list(later_closings)
    whole = _whole(ev, later)
    series_id = ev["series"]["id"]
    last = later[-1]["id"] if later else ev["id"]
    warnings = []

    # Each purchase's shares: its amount ÷ the price, rounded down (R3). They need no round worked out.
    warnings += check_purchases(ev, p_text, holders)
    # L14: an earlier series with no anti-dilution whose recorded conversion price changed is its own warning, on the
    # round (L15). It needs no round worked out either. A price recorded within the rounding of the one before, as it's
    # written (the band), is no change (11n2, item 9).
    given = ev.get("conversion_prices", {})
    for sid in before.preferred_ids():
        sec = before.securities[sid]
        if sec["anti_dilution"] != "none" or sid not in given:
            continue
        cp_lo, cp_hi, _ = band(given[sid])
        if cp_lo <= sec["conversion_price"] <= cp_hi:
            continue
        rec = parse(given[sid])
        # L15: what was entered, so the recorded price as its papers write it, as recorded_differs words a recorded
        # price (12b1: a price written to ten places, as an OCF package's is, was rounded to six here, not in the engine).
        warnings.append({"code": "conversion_price_without_anti_dilution", "event": ev["id"], "subject": sid,
                         "text": f"{possessive(sec['name'])} conversion price is recorded as {'falling' if rec < sec['conversion_price'] else 'rising'} from {per_share(sec['conversion_price'])} "
                                 f"to {as_written(given[sid])} in this round, but {sec['name']} has no anti-dilution recorded. A conversion price usually changes in a round only "
                                 "under the series' anti-dilution. If its charter gives it some, record it."})
    # L14 (11i): the round is worked out only when there's something to compare with it.
    protected = [sid for sid in before.preferred_ids() if before.securities[sid]["anti_dilution"] != "none"]
    if not ev.get("conversions") and ev.get("pool_target_unissued_percent_post") is None and ev.get("pre_money") is None and not protected:
        return warnings
    # L15 (11i): an undated round can't work out a note's interest, which runs to the round's date (R23).
    if ev.get("date") is None and any("note" in c for c in ev.get("conversions", [])):
        warnings.append(_not_worked_out(ev, "it converts a note, whose interest runs to the round's date, and the round has no date", None))
        return warnings
    try:
        at_p, t_p = work_out(before, whole, price)
    except ValueError as e:
        warnings.append(_not_worked_out(ev, _why_not(e), p_text))
        return warnings
    # A band end that doesn't work out stands at the stated price (L14, 11i).
    at_lo, t_lo = _or(lambda: work_out(before, whole, lo), (at_p, t_p))
    at_hi, t_hi = _or(lambda: work_out(before, whole, hi), (at_p, t_p))

    def warn(code, subject, text, within=False, on=None):
        w = {"code": code, "event": on or ev["id"], "subject": subject, "text": text}
        if within:
            w["within_rounding"] = True
        warnings.append(w)

    # The words of the round's own comparisons, with later closings in them (11g).
    def later_text_of(lcs):
        raised = sum((parse(b["amount"]) for lc in lcs for b in lc["purchases"]), Fraction(0))
        return f"its later closing's {dollars(raised)}" if len(lcs) == 1 else f"its {len(lcs)} later closings' {dollars(raised)}"

    later_text = later_text_of(later)
    why = "the later closing is why" if len(later) == 1 else "the later closings are why"
    this_round = f"the {ev['series']['name']} round" if later else "this round"
    counting = f"counting {later_text}, " if later else ""
    first = {}

    # An earlier series' conversion price counts only the closings within 90 days of the first as one issuance, as the
    # model charter's multiple-closings clause has it; the pool and the pre-money count every closing (Jordan, 11g
    # review). An undated later closing counts as within them.
    def within_90(lc):
        if not lc.get("date") or not ev.get("date"):
            return True
        return (datetime.date.fromisoformat(lc["date"]) - datetime.date.fromisoformat(ev["date"])).days <= 90

    later_ad = [lc for lc in later if within_90(lc)]
    past_90 = [lc for lc in later if not within_90(lc)]
    if past_90:
        ad_whole = _whole(ev, later_ad)
        ad_p = _or(lambda: work_out(before, ad_whole, price), (at_p, t_p))[0]
        ad_lo = _or(lambda: work_out(before, ad_whole, lo), (ad_p, None))[0]
        ad_hi = _or(lambda: work_out(before, ad_whole, hi), (ad_p, None))[0]
    else:
        ad_p, ad_lo, ad_hi = at_p, at_lo, at_hi
    if not past_90:
        counting_ad = counting
    elif later_ad:
        counting_ad = f"counting {later_text_of(later_ad)} within 90 days of its first, "
    else:
        counting_ad = "on its first closing, the only one within 90 days, "
    why_ad = "the later closing is why" if len(later_ad) == 1 else "the later closings are why"

    def on_first_closing():
        """The round on its first closing alone, for saying a later closing is why (11g)."""
        if not first:
            first["p"] = _or(lambda: work_out(before, ev, price), (at_p, t_p))
            first["lo"] = _or(lambda: work_out(before, ev, lo), first["p"])
            first["hi"] = _or(lambda: work_out(before, ev, hi), first["p"])
        return first

    # Each conversion's price and shares (R4, R23, R24), and the series it goes into.
    worked_conv = {c["safe"]: c for c in at_p.get("safe_conversions", [])} | {c["note"]: c for c in at_p.get("note_conversions", [])}
    lo_conv = {c["safe"]: c for c in at_lo.get("safe_conversions", [])} | {c["note"]: c for c in at_lo.get("note_conversions", [])}
    hi_conv = {c["safe"]: c for c in at_hi.get("safe_conversions", [])} | {c["note"]: c for c in at_hi.get("note_conversions", [])}
    instruments = {f["id"]: ("safe", f) for f in before.safes} | {n["id"]: ("note", n) for n in before.notes}
    # The series of their own the round's conversions define, by id: a later conversion may name one by its id (R5).
    own_defs = {c["series"]["id"]: c["series"] for c in ev.get("conversions", []) if isinstance(c["series"], dict)}
    for c in ev.get("conversions", []):
        iid = c.get("safe") or c.get("note")
        kind, f = instruments[iid]
        w, wlo, whi = worked_conv[iid], lo_conv[iid], hi_conv[iid]
        cp, cp_lo, cp_hi = parse(w["conversion_price"]), parse(wlo["conversion_price"]), parse(whi["conversion_price"])
        what = "SAFE" if kind == "safe" else "note"
        named = "SAFE" if kind == "safe" else f"note {iid}"
        converting = f["purchase_amount"] if kind == "safe" else parse(w["amount_converting"])
        amount_words = dollars(converting) if kind == "safe" else f"{dollars(converting)} of principal and interest"
        has_cap = (f.get("post_money_cap") or f.get("pre_money_cap")) is not None if kind == "safe" else f["valuation_cap"] is not None
        how = (f"its {w['method']} price, {per_share(cp)}, the lower of its cap price and its discount price" if has_cap
               else f"its discount price, {per_share(cp)}, with no cap")
        rec = int(c["shares"])
        if rec != w["shares"]:
            head = (f"{possessive(name(f['holder']))} {named} is recorded as converting into {count(rec)} {_series_name(before, ev, c)}. "
                    f"At {as_written(p_text)} it converts at {how}, and its {amount_words} usually gives {count(w['shares'])}, rounded down")
            if whi["shares"] <= rec <= wlo["shares"]:
                warn("recorded_differs", c["lot"], head + f"; at some price within {half_text} of {as_written(p_text)} it gives {count(rec)}. "
                     "If the purchase agreement states its price more exactly, record that.", within=True)
            else:
                warn("recorded_differs", c["lot"], head + ". If the papers give a different price or amount, record those.")
        # The series it goes into: the round's own, at the round's price, or one of its own at the price given (R5).
        definition = c["series"] if isinstance(c["series"], dict) else own_defs.get(c["series"])
        own = definition is not None
        issue_text = definition["original_issue_price"] if own else p_text
        issue = parse(issue_text)
        multiple = parse(ev["series"]["preference_multiple"])
        _, _, own_half = band(issue_text)
        if issue == cp:
            continue
        if "/" not in str(issue_text) and cp_lo - own_half <= issue <= cp_hi + own_half:
            if own:
                warn("recorded_differs", c["lot"],
                     f"{possessive(name(f['holder']))} {named} converts into {definition['name']}, recorded at {as_written(issue_text)} a share. "
                     f"At {as_written(p_text)} it converts at {how.replace(per_share(cp), precise(cp))}, within the rounding of {as_written(issue_text)}. "
                     "If the papers state that price more exactly, record it.", within=True)
        elif issue > cp:
            # L14 (11f): its shares carry a preference based on a price above the one they converted at.
            nm = _series_name(before, ev, c)
            if rec == w["shares"]:
                lead = f"{possessive(name(f['holder']))} {count(rec)} {nm}, from its {what}, were issued at {per_share(cp)} a share but carry {possessive(nm)} {per_share(issue * multiple)} preference."
            else:
                lead = (f"{possessive(name(f['holder']))} {count(rec)} {nm}, from its {what}, carry {possessive(nm)} {per_share(issue * multiple)} preference, "
                        f"but by its terms the {what} converts at {per_share(cp)} a share.")
            warn("conversion_preference_above_price", c["lot"],
                 f"{lead} A {possessive(what)} shares often go into a series of their own, with a preference at the price they converted at. If these did, record that series in the round.")
        else:
            warn("recorded_differs", c["lot"],
                 f"{possessive(name(f['holder']))} {named} converts into {definition['name']}, recorded at {as_written(issue_text)} a share. "
                 f"At {as_written(p_text)} it usually converts at {how}. If the papers give a different price, record it.")

    # The pool against its target, when one is given (R16).
    if ev.get("pool_target_unissued_percent_post") is not None:
        target = parse(ev["pool_target_unissued_percent_post"]) / 100

        def on_whole_shares(t):
            """The pool the target gives counted on the whole shares issued, as a closing cap table often counts it: the
            target ÷ (1 − the target) × every other post-money fully diluted share, rounded down, and never below the pool
            before the round (R16). R3 counts the new shares in fractions in the solve (Jordan, 11g review)."""
            return max(before.unissued_pool, math.floor(target * (t.fully_diluted() - t.unissued_pool) / (1 - target)))

        def explained(t_hi_, t_lo_, rec):
            """Some price in the band gives the recorded pool, counted either way. Each count falls or stays as the price
            rises, by at most a share at a time, so those it reaches are the whole numbers between its ends."""
            return t_hi_.unissued_pool <= rec <= t_lo_.unissued_pool or on_whole_shares(t_hi_) <= rec <= on_whole_shares(t_lo_)

        worked, w_lo, w_hi = t_p.unissued_pool, t_lo.unissued_pool, t_hi.unissued_pool
        rec = recorded_pool_after
        if rec != worked:
            target_text = pct(target)
            head = (f"The unissued pool after {this_round} is recorded as {count(rec)} shares. At {as_written(p_text)}, its {target_text} target"
                    f"{', ' + counting if later else ' '}usually makes it {count(worked)}, rounded down")
            whole_note = "The round is worked out with its new shares in fractions of a share, so either count is rounding."
            if w_hi <= rec <= w_lo:
                warn("recorded_differs", "pool", head + f"; at some price within {half_text} of {as_written(p_text)} it's {count(rec)}. "
                     "If the purchase agreement states its price more exactly, record that.", within=True, on=last)
            elif on_whole_shares(t_hi) <= rec <= on_whole_shares(t_lo):
                if on_whole_shares(t_p) == rec:
                    warn("recorded_differs", "pool", head + f"; counted on the whole shares issued, {count(t_p.fully_diluted() - t_p.unissued_pool)} besides the pool, "
                         f"as a closing cap table often counts it, it makes it {count(rec)}. {whole_note} If the papers count it another way, record what they give.",
                         within=True, on=last)
                else:
                    warn("recorded_differs", "pool", head + f"; counted on the whole shares issued, as a closing cap table often counts it, at some price within "
                         f"{half_text} of {as_written(p_text)} it's {count(rec)}. {whole_note} If the purchase agreement states its price more exactly, record that.",
                         within=True, on=last)
            else:
                because = ""
                if later:
                    f1 = on_first_closing()
                    alone = f1["p"][1].unissued_pool
                    if explained(f1["hi"][1], f1["lo"][1], rec):
                        because = f". On its first closing alone, the target makes it {count(alone)}: {why}. A round's pool target usually counts every closing"
                warn("recorded_differs", "pool", head + because + ". If the papers give a different target or total, record those.", on=last)

    # Each earlier series' conversion price, under its own anti-dilution (R7 to R10, R25).
    adjusted = {a["series"]: a for a in ad_p.get("anti_dilution", [])}
    adj_lo = {a["series"]: a for a in ad_lo.get("anti_dilution", [])}
    adj_hi = {a["series"]: a for a in ad_hi.get("anti_dilution", [])}
    given = ev.get("conversion_prices", {})
    for sid in before.preferred_ids():
        sec = before.securities[sid]
        cp1 = sec["conversion_price"]
        rec_text = given.get(sid)
        rec = parse(rec_text) if rec_text is not None else cp1
        worked = parse(adjusted[sid]["cp2"]) if sid in adjusted else cp1
        if rec == worked:
            continue
        if sec["anti_dilution"] == "none":
            continue
        rule = RULES[sec["anti_dilution"]]
        moves = (lambda to: f"lowers it from {per_share(cp1)} to {to}") if worked < cp1 else (lambda to: f"leaves it at {per_share(cp1)}")
        if rec_text is None:
            warn("recorded_differs", sid,
                 f"{possessive(sec['name'])} conversion price isn't recorded as changing in {this_round}. At {as_written(p_text)}, {counting_ad}its {rule} anti-dilution usually "
                 f"{moves(per_share(worked))}. If it changed, record the new price.", on=last)
            continue
        _, _, own_half = band(rec_text)
        low = parse(adj_lo[sid]["cp2"]) if sid in adj_lo else cp1
        high = parse(adj_hi[sid]["cp2"]) if sid in adj_hi else cp1
        if "/" not in str(rec_text) and low - own_half <= rec <= high + own_half:
            warn("recorded_differs", sid,
                 f"{possessive(sec['name'])} conversion price is recorded as {as_written(rec_text)} after {this_round}. At {as_written(p_text)}, {counting_ad}its {rule} anti-dilution "
                 f"{moves(precise(worked))}, within the rounding of {as_written(rec_text)}. If the papers state it more exactly, record that.",
                 within=True, on=last)
        else:
            because = ""
            if later_ad:
                f1 = on_first_closing()
                cp_at = lambda d: next((parse(a["cp2"]) for a in d.get("anti_dilution", []) if a["series"] == sid), cp1)
                alone, a_lo, a_hi = cp_at(f1["p"][0]), cp_at(f1["lo"][0]), cp_at(f1["hi"][0])
                if "/" not in str(rec_text) and a_lo - own_half <= rec <= a_hi + own_half:
                    because = f" On its first closing alone, it lowers it to {per_share(alone)}: {why_ad}. An adjustment usually counts every closing of the round."
            warn("recorded_differs", sid,
                 f"{possessive(sec['name'])} conversion price is recorded as {as_written(rec_text)} after {this_round}. At {as_written(p_text)}, {counting_ad}its {rule} anti-dilution usually "
                 f"{moves(per_share(worked))}.{because} If the papers give a different price, record it.", on=last)

    # A later closing more than 90 days after the first is its own issuance for an earlier series' anti-dilution, which
    # the ledger doesn't work out yet: its effect on the conversion price isn't checked (L12; Jordan, 11g review).
    for lc in past_90:
        for sid in before.preferred_ids():
            sec = before.securities[sid]
            if sec["anti_dilution"] == "none" or sid not in adjusted or parse(adjusted[sid]["cp2"]) >= sec["conversion_price"]:
                continue
            warn("later_closing_past_90_days", sid,
                 f"This closing, on {date_text(lc['date'])}, is more than 90 days after the {ev['series']['name']} round's first, on {date_text(ev['date'])}. "
                 "A multiple-closings clause usually counts only the closings within 90 days of the first as one issuance, so this one can lower "
                 f"{possessive(sec['name'])} conversion price again, on its own, under its {RULES[sec['anti_dilution']]} anti-dilution. That isn't worked out here, so its "
                 f"effect on {possessive(sec['name'])} conversion price isn't checked: the price shown after it is the one recorded on the round.", on=lc["id"])

    # The pre-money the price implies, against the term sheet's, when given (R32).
    if ev.get("pre_money") is not None:
        term = parse(ev["pre_money"])
        implied = parse(at_p["pre_money"])
        if implied != term:
            solved = _or(lambda: work_out(before, whole, pre_money=term), (None, None))[0]
            p_star = parse(solved["price_per_share"]) if solved is not None else None
            whose = f"The {ev['series']['name']} round's" if later else "This round's"
            head = f"{whose} price, {as_written(p_text)}, implies a {dollars(implied)} pre-money valuation, {counting}against the term sheet's {dollars(term)}."
            if p_star is not None and lo <= p_star <= hi:
                warn("recorded_differs", series_id, head + f" The term sheet's pre-money works out to {precise(p_star)} a share, within the rounding of "
                     f"{as_written(p_text)}. If the purchase agreement states its price more exactly, record that.", within=True, on=last)
            else:
                because = ""
                if later:
                    alone = parse(on_first_closing()["p"][0]["pre_money"])
                    solved_alone = _or(lambda: work_out(before, ev, pre_money=term), (None, None))[0]
                    if alone == term or (solved_alone is not None and lo <= parse(solved_alone["price_per_share"]) <= hi):
                        because = f" On its first closing alone, the price implies {dollars(alone)}: {why}. A term sheet's pre-money usually prices every closing."
                works = f" The term sheet's pre-money works out to {per_share(p_star)} a share." if p_star is not None else ""
                warn("recorded_differs", series_id, head + f"{works}{because} If the papers give a different price or pre-money, record those.", on=last)
    return warnings


def _or(work, fallback):
    """A worked round, or the fallback where it doesn't work out (a band end stands at the stated price; L14, 11i)."""
    try:
        return work()
    except ValueError:
        return fallback


def _why_not(e):
    """L15, `check_not_worked_out` (11i): why the round doesn't work out at its stated price, in the engine's words."""
    m = str(e)
    if "converting at its discount and counted in a series' A" in m:
        return ("a SAFE or note in it counts in a series' anti-dilution A at a price that moves with the round's, in a round that adjusts that series, "
                "which spillpoint doesn't work out at a stated price (R25)")
    if "expected one consistent solution" in m:
        return "its terms don't settle on one consistent answer at that price"
    if "in a round that converts SAFEs or notes" in m:
        return "it converts SAFEs or notes beside full-ratchet or narrow-based anti-dilution, which spillpoint doesn't work out (R25)"
    return f"its terms don't work out at that price: {m.partition(': ')[2] or m}"


def _not_worked_out(ev, why, p_text):
    """L15, `check_not_worked_out` (11i): on the round, about its series. Its table is what's recorded, as ever."""
    if p_text is None:
        text = (f"This round isn't checked against its terms: {why}. Its cap table is built from what's recorded. "
                "The closing papers usually give the round's date; if they do, record it.")
    else:
        text = (f"This round isn't checked against its terms at its stated price, {as_written(p_text)}: {why}. Its cap table is built from what's recorded. "
                "A round's closing papers usually give every count; if any differs from them, record what they give.")
    return {"code": "check_not_worked_out", "event": ev["id"], "subject": ev["series"]["id"], "text": text}


def _mfn_later_terms(m, later, holders):
    """L15: an MFN SAFE outstanding when a later SAFE comes with a higher discount, a lower post-money cap, or a cap where
    it has none (11e), one warning for each later SAFE, its words listing each better term (L23)."""
    better = []
    if m.get("post_money_cap") is not None and later.get("post_money_cap") is not None and later["post_money_cap"] < m["post_money_cap"]:
        better.append(f"a lower post-money cap, {dollars(later['post_money_cap'])} against its {dollars(m['post_money_cap'])}")
    later_cap = later.get("post_money_cap") if later.get("post_money_cap") is not None else later.get("pre_money_cap")
    if m.get("post_money_cap") is None and m.get("pre_money_cap") is None and later_cap is not None:
        better.append(f"a {'post' if later.get('post_money_cap') is not None else 'pre'}-money cap, {dollars(later_cap)}, where it has none")
    if later["discount"] > m["discount"]:
        better.append(f"a higher discount, {pct(later['discount'])} against its {pct(m['discount'])}")
    if not better:
        return None
    listed = better[0] if len(better) == 1 else ", ".join(better[:-1]) + " and " + better[-1]
    who = holders[m["holder"]]
    return (f"{possessive(who)} SAFE is marked MFN, and {possessive(holders[later['holder']])} later SAFE has {listed}. Under an MFN clause, the holder usually may take "
            f"a later SAFE's better terms. If {who} did, record the amendment.")


def check_purchases(ev, p_text, holders):
    """Each purchase in a round or a later closing against its amount at the round's stated price (R3, L12, L14): the
    amount ÷ the price, rounded down. A recorded count is within rounding when some price in the band gives it: it falls
    as the price rises, so the counts the band allows are those from the amount ÷ its high end to the amount ÷ its low
    end, each rounded down. Returns warnings."""
    p_text = str(p_text)
    price = parse(p_text)
    lo, hi, _ = band(p_text)
    half_text = half_unit_text(p_text)
    out = []
    for b in ev["purchases"]:
        amount, rec = parse(b["amount"]), int(b["shares"])
        worked = math.floor(amount / price)
        if rec == worked:
            continue
        head = f"{possessive(holders[b['holder']])} purchase is recorded as {count(rec)} shares. At {as_written(p_text)}, its {dollars(amount)} usually buys {count(worked)}, rounded down"
        within = math.floor(amount / hi) <= rec <= math.floor(amount / lo)
        if within:
            q = such_as(amount, rec, lo, hi)
            text = (head + f"; at a price within {half_text} of {as_written(p_text)}, such as ${exact(q)}, it buys {count(rec)}. "
                    "If the purchase agreement states its price more exactly, record that.")
        else:
            text = head + ". If the papers give a different price or amount, record those."
        out.append({"code": "recorded_differs", "event": ev["id"], "subject": b["lot"], "text": text} | ({"within_rounding": True} if within else {}))
    return out


def _series_name(before, ev, c):
    s = c["series"]
    if isinstance(s, dict):
        return s["name"]
    if s == ev["series"]["id"]:
        return ev["series"]["name"]
    own = {x["series"]["id"]: x["series"] for x in ev.get("conversions", []) if isinstance(x["series"], dict)}
    return own[s]["name"] if s in own else before.securities[s]["name"]


# ---------- the ledger ----------

def table_json(ct):
    """A ledger's table (L21, C21): the holders holding something, each class with its terms as an exit takes it, and the
    SAFEs and notes outstanding, only when there are some."""
    full = ct.to_json()
    holding = {h for (h, _), n in ct.positions.items() if n > 0} | {f["holder"] for f in ct.safes} | {n["holder"] for n in ct.notes}
    out = {
        "holders": [h for h in full["holders"] if h["id"] in holding],
        "securities": [{k: v for k, v in s.items() if k not in ("approx", "conversion_ratio")} for s in full["securities"]],
        "seniority": full["seniority"],
        "positions": full["positions"],
        "unissued_pool": full["unissued_pool"],
    }
    if ct.safes:
        out["unconverted_safes"] = full["unconverted_safes"]
    if ct.notes:
        out["unconverted_notes"] = full["unconverted_notes"]
    return out


def build_ledger(inputs):
    """Each event's cap table, movements, pool change and warnings (C21), for the events the reference reads."""
    holders = {h["id"]: h["name"] for h in inputs["holders"]}
    # L16 (Jordan, 11h review): no_authorized only when the ledger has a company record.
    has_company = inputs.get("company") is not None
    # L23: without a plan, over_pool's words say the pool.
    source = "plan" if inputs.get("plan") else "pool"
    increase = "A plan increase" if inputs.get("plan") else "An increase to the pool"
    company = inputs.get("company") or {}
    mfn = set()
    plan = inputs.get("plan")
    authorized = {a["class"]: parse(a["shares"]) for a in company.get("authorized", [])}
    ct = CapTable()
    for hid, nm in holders.items():
        ct.add_holder(hid, nm)
    lots = {}
    recorded = {}
    # L12 (11g): each recorded round's later closings, in order, so its check works it out on its whole size, and the
    # round's own comparisons wait for its last closing.
    later_of, seen = {}, set()
    for e in inputs["events"]:
        if e["type"] == "recorded_round":
            seen.add(e["id"])
            later_of[e["id"]] = []
        elif e["type"] == "later_closing" and e.get("round") in seen:
            later_of[e["round"]].append(e)
    waiting = {}
    reserved, used = Fraction(0), Fraction(0)
    over, named_no = {}, set()
    last_date = None
    out = []

    for i, ev in enumerate(inputs["events"]):
        t = ev["type"]
        if t not in READ:
            raise ValueError(f"event {ev['id']}: the reference doesn't read {t} events yet")
        ct.event_no = i
        warnings, movements = [], []
        defaults = {}

        def holder_of(h):
            """L1: a holder the ledger lists."""
            if h not in holders:
                raise ValueError(f"event {ev['id']}: {h} isn't one of the ledger's holders (L1)")
            return h

        def lot_of(given, holder):
            """L3: a lot's id as given, or the event's and the holder's, then :2, :3 for its more lines with none (L23)."""
            if given:
                return given
            return _default_lot(ev, holder, defaults)
        pool_before = ct.unissued_pool
        if ev.get("date") is None:
            warnings.append({"code": "undated_event", "event": ev["id"], "subject": ev["id"],
                             "text": "This event has no date, so the cap table as of a date can't place it. Its papers usually give one. If they do, record it."})
        else:
            if company.get("incorporated") and ev["date"] < company["incorporated"]:
                raise ValueError(f"event {ev['id']}: {ev['date']} is before the company's incorporation on {company['incorporated']} (L1)")
            if last_date and ev["date"] < last_date[1]:
                raise ValueError(f"event {ev['id']}: {ev['date']} is before {last_date[1]}, the date of {last_date[0]} above it: a ledger's events are in date order (L2)")
            last_date = (ev["id"], ev["date"])

        def new_lot(lot, holder, security, shares, from_plan=False):
            if lot in lots:
                raise ValueError(f"event {ev['id']}: {lot} is already a lot in this ledger, from {lots[lot]['event']}: lot ids are unique (L3)")
            lots[lot] = {"holder": holder, "security": security, "shares": shares, "plan": from_plan, "event": ev["id"]}
            ct.issue(holder, security, shares)
            movements.append({"lot": lot, "holder": holder, "security": security, "shares": shares, "after": shares})

        if t == "issue":
            sec = ev["security"]
            if sec["id"] not in ct.securities:
                ct.add_security(security_from_json(sec))
            for k, line in enumerate(ev["issues"]):
                holder_of(line["holder"])
                lot = lot_of(line.get("lot"), line["holder"])
                new_lot(lot, line["holder"], sec["id"], int(parse(line["shares"])), bool(line.get("under_plan")))
                if line.get("under_plan"):
                    n = int(parse(line["shares"]))
                    left = max(reserved - used, Fraction(0))
                    used += n
                    if n > left:
                        # L23: stock issued under the plan beyond what's left is over_pool too, in its own words.
                        warnings.append({"code": "over_pool", "event": ev["id"], "subject": lot,
                                         "text": f"{possessive(holders[line['holder']])} {count(n)} shares issued under the plan are {count(n - left)} more than the {source} had left, "
                                                 f"{count(left)}. {increase} approved before an issue usually covers it. If there was one, record it."})
        elif t == "plan_increase":
            if plan is None:
                raise ValueError(f"event {ev['id']}: plan_increase needs the ledger's plan, and none is given (L4)")
            total = parse(ev["shares_reserved"])
            if total < reserved:
                raise ValueError(f"event {ev['id']}: {count(total)} is below the plan's {count(reserved)} reserved: a plan's total going down isn't modeled (L4)")
            reserved = total
        elif t == "grant_options":
            for k, g in enumerate(ev["grants"]):
                strike = parse(g["strike"])
                sid = option_security_id(strike)
                if sid not in ct.securities:
                    ct.add_security({"id": sid, "name": f"Options (${strike_name(strike)} strike)", "kind": "option", "strike": strike})
                n = int(parse(g["shares"]))
                left = max(reserved - used, Fraction(0))
                used += n
                holder_of(g["holder"])
                lot = lot_of(g.get("lot"), g["holder"])
                new_lot(lot, g["holder"], sid, n, True)
                if n > left:
                    warnings.append({"code": "over_pool", "event": ev["id"], "subject": lot,
                                     "text": f"{possessive(holders[g['holder']])} grant of {count(n)} options is {count(n - left)} more than the {source} had left, {count(left)}. "
                                             f"{increase} approved before a grant usually covers it. If there was one, record it."})
        elif t == "safes":
            # L15: an MFN SAFE outstanding before this event, beside each later SAFE in it; one in the same event isn't later (L23).
            marked = [x for x in ct.safes if x["id"] in mfn]
            for f in ev["safes"]:
                holder_of(f["holder"])
                safe = safe_from_json({k: v for k, v in f.items() if k != "mfn"})
                for m in marked:
                    text = _mfn_later_terms(m, safe, holders)
                    if text:
                        warnings.append({"code": "mfn_later_terms", "event": ev["id"], "subject": m["id"], "text": text})
                if f.get("mfn"):
                    mfn.add(f["id"])
                ct.safes.append(safe)
                ct.order[f["id"]] = i
                movements.append({"safe": f["id"], "holder": f["holder"], "amount": exact(parse(f["purchase_amount"])), "after": exact(parse(f["purchase_amount"]))})
                if not f.get("mfn") and f.get("post_money_cap") is None and f.get("pre_money_cap") is None and parse(f.get("discount", "0")) == 0:
                    warnings.append({"code": "safe_without_cap_or_discount", "event": ev["id"], "subject": f["id"],
                                     "text": f"{possessive(holders[f['holder']])} SAFE has no cap and no discount, so it converts at a round's own price. A SAFE usually has one or both, "
                                             "or a most-favored-nation clause. If it's an MFN SAFE, mark it."})
        elif t == "notes":
            for n in ev["notes"]:
                holder_of(n["holder"])
                ct.notes.append(note_from_json({k: v for k, v in n.items() if k != "maturity"}))
                ct.order[n["id"]] = i
                movements.append({"note": n["id"], "holder": n["holder"], "principal": exact(parse(n["principal"])), "after": exact(parse(n["principal"]))})
        elif t == "recorded_round":
            before = ct.copy()
            if "pay_to_play" in ev:
                raise ValueError(f"event {ev['id']}: pay-to-play in a recorded round isn't modeled (L13)")
            s = ev["series"]
            price_text = ev["price_per_share"]
            if s.get("authorized_shares") is not None:
                authorized[s["id"]] = parse(s["authorized_shares"])
            ct.add_security(security_from_json({k: v for k, v in s.items() if k != "authorized_shares"} | {"original_issue_price": price_text, "conversion_price": price_text}))
            # L3: each purchase's and conversion's lot as given or by default, which the check names (L14).
            purchases = []
            for b in ev["purchases"]:
                holder_of(b["holder"])
                lot = lot_of(b.get("lot"), b["holder"])
                new_lot(lot, b["holder"], s["id"], int(parse(b["shares"])))
                purchases.append({**b, "lot": lot})
            conversions = []
            own_series = []
            for c in ev.get("conversions", []):
                iid = c.get("safe") or c.get("note")
                pool = ct.safes if "safe" in c else ct.notes
                inst = next((x for x in pool if x["id"] == iid), None)
                if inst is None:
                    raise ValueError(f"event {ev['id']}: {iid} isn't outstanding in this ledger (L1)")
                ser = c["series"]
                if isinstance(ser, dict):
                    if ser["id"] not in ct.securities:
                        terms = {k: v for k, v in s.items() if k != "authorized_shares"}
                        ct.add_security(security_from_json(terms | {"id": ser["id"], "name": ser["name"],
                                                                     "original_issue_price": ser["original_issue_price"], "conversion_price": ser["original_issue_price"]}))
                        own_series.append(ser["id"])
                        if ser.get("authorized_shares") is not None:
                            authorized[ser["id"]] = parse(ser["authorized_shares"])
                    ser = ser["id"]
                pool.remove(inst)
                amount = inst["purchase_amount"] if "safe" in c else inst["principal"]
                movements.append({("safe" if "safe" in c else "note"): iid, "holder": inst["holder"],
                                  ("amount" if "safe" in c else "principal"): exact(-amount), "after": "0"})
                lot = c.get("lot") or f"{ev['id']}:{iid}"
                new_lot(lot, inst["holder"], ser, int(parse(c["shares"])))
                conversions.append({**c, "lot": lot})
            for sid, cp in ev.get("conversion_prices", {}).items():
                ct.securities[sid]["conversion_price"] = parse(cp)
            if ev.get("plan_shares_reserved") is not None:
                if plan is None:
                    raise ValueError(f"event {ev['id']}: plan_shares_reserved needs the ledger's plan, and none is given (L4)")
                total = parse(ev["plan_shares_reserved"])
                if total < reserved:
                    raise ValueError(f"event {ev['id']}: {count(total)} is below the plan's {count(reserved)} reserved: a plan's total going down isn't modeled (L4)")
                reserved = total
            # R28: a series its SAFEs and notes convert into, left out of the seniority, ranks in the round's own tier.
            listed = {x for tier in ev["seniority"] for x in tier}
            ct.seniority = [list(tier) + ([x for x in own_series if x not in listed] if s["id"] in tier else []) for tier in ev["seniority"]]
            ct.unissued_pool = int(max(reserved - used, 0))
            for w in check_recorded_round(before, {**ev, "purchases": purchases, "conversions": conversions}, holders, ct.unissued_pool, later_of[ev["id"]]):
                if w["event"] == ev["id"]:
                    warnings.append(w)
                else:
                    waiting.setdefault(w["event"], []).append(w)
            recorded[ev["id"]] = ev
            for f in ct.safes:
                warnings.append({"code": "not_converted_in_round", "event": ev["id"], "subject": f["id"],
                                 "text": f"{possessive(holders[f['holder']])} SAFE is still outstanding after this round. A priced round usually converts SAFEs. If it converted here, record its shares."})
            # L13, L15: a note too.
            for n in ct.notes:
                warnings.append({"code": "not_converted_in_round", "event": ev["id"], "subject": n["id"],
                                 "text": f"{possessive(holders[n['holder']])} note {n['id']} is still outstanding after this round. A priced round usually converts convertible notes. "
                                         "If it converted here, record its shares."})
        elif t == "later_closing":
            # L12: more of a recorded round's series, at its price. Nothing else: no conversion, pool change or conversion
            # price change. Each purchase is checked as the round's are, at the round's stated price and its band (L14).
            rnd = recorded.get(ev["round"])
            if rnd is None:
                raise ValueError(f"event {ev['id']}: {ev['round']} isn't a recorded round (L12)")
            purchases = []
            for b in ev["purchases"]:
                holder_of(b["holder"])
                lot = lot_of(b.get("lot"), b["holder"])
                new_lot(lot, b["holder"], rnd["series"]["id"], int(parse(b["shares"])))
                purchases.append({**b, "lot": lot})
            warnings += check_purchases({**ev, "purchases": purchases}, rnd["price_per_share"], holders)
            # The round's own comparisons, when this is its last closing (L12, L14, 11g).
            warnings += waiting.pop(ev["id"], [])
        ct.unissued_pool = int(max(reserved - used, 0))
        ct.validate()

        # Authorized shares (L16): no_authorized on the first event to issue a class without them; over_authorized once,
        # on the event that first takes a class over, and again only after one that brings it back within.
        for sid, sec in ct.securities.items():
            if has_company and sec["kind"] in ("common", "preferred") and ct.shares_of(sid) > 0 and sid not in authorized and sid not in named_no:
                named_no.add(sid)
                warnings.append({"code": "no_authorized", "event": ev["id"], "subject": sid,
                                 "text": f"{sec['name']} has no authorized shares recorded. The certificate of incorporation usually gives them, and the export to OCF needs them. "
                                         "If it does, record the number."})
        commons = [sid for sid, sec in ct.securities.items() if sec["kind"] == "common"]
        if commons and commons[0] in authorized:
            total = ct.fully_diluted()
            is_over = total > authorized[commons[0]]
            if is_over and not over.get(commons[0]):
                # L23: the words name only what the count includes.
                counting = [w for w, there in [("options", any(ct.shares_of(x) > 0 for x in ct.option_ids())),
                                               ("warrants", any(ct.shares_of(x) > 0 for x in ct.warrant_ids())),
                                               ("the pool", ct.unissued_pool > 0),
                                               ("preferred as converted", any(ct.shares_of(x) > 0 for x in ct.preferred_ids()))] if there]
                listed = "" if not counting else ", counting " + (counting[0] if len(counting) == 1 else ", ".join(counting[:-1]) + " and " + counting[-1]) + ","
                warnings.append({"code": "over_authorized", "event": ev["id"], "subject": commons[0],
                                 "text": f"{possessive(ct.securities[commons[0]]['name'])} {count(total)} shares{listed} are more than its "
                                         f"{count(authorized[commons[0]])} authorized. A charter usually authorizes enough common for every share that could become common. "
                                         "If it authorizes more, record that number."})
            over[commons[0]] = is_over
        for sid in ct.preferred_ids():
            if sid in authorized:
                is_over = ct.shares_of(sid) > authorized[sid]
                if is_over and not over.get(sid):
                    warnings.append({"code": "over_authorized", "event": ev["id"], "subject": sid,
                                     "text": f"{possessive(ct.securities[sid]['name'])} {count(ct.shares_of(sid))} shares are more than its {count(authorized[sid])} authorized. "
                                             "A charter usually authorizes enough of each series for every share issued in it. If it authorizes more, record that number."})
                over[sid] = is_over

        out.append({"after_event": ev["id"], "date": ev.get("date"), "movements": movements, "pool_change": ct.unissued_pool - pool_before,
                    "warnings": warnings, "cap_table": table_json(ct)})
    return out


def _default_lot(ev, holder, seen):
    """L3: a lot with no id given is the event's and the holder's, then :2, :3 for more of the holder's lines in the event
    with no id given (L23). `seen` counts them, one count per event."""
    seen[holder] = seen.get(holder, 0) + 1
    return f"{ev['id']}:{holder}" if seen[holder] == 1 else f"{ev['id']}:{holder}:{seen[holder]}"


# ---------- fixture cases (C21) ----------

def _steps(path):
    """A fixture's path, such as `events.seed.purchases[0].shares`, as keys and indexes: an event is named by its id."""
    out = []
    for part in path.split("."):
        name, _, rest = part.partition("[")
        out.append(name)
        while rest:
            idx, _, rest = rest.partition("]")
            out.append(int(idx))
            rest = rest.lstrip("[")
    return out


def _walk(ledger, keys):
    """The container a path's last key is in, and that key. `events.<id>` names the event with that id."""
    node = ledger
    keys = list(keys)
    if keys and keys[0] == "events" and len(keys) > 1 and isinstance(keys[1], str):
        found = [e for e in ledger["events"] if e["id"] == keys[1]]
        if not found:
            raise ValueError(f"fixture: no event {keys[1]} in the base")
        node, keys = found[0], keys[2:]
    for k in keys[:-1]:
        try:
            node = node[k]
        except (KeyError, IndexError, TypeError):
            raise ValueError(f"fixture: {k} isn't there")
    return node, keys[-1]


def _event_index(ledger, eid):
    for i, e in enumerate(ledger["events"]):
        if e["id"] == eid:
            return i
    raise ValueError(f"fixture: no event {eid} in the base")


def apply_change(ledger, change):
    """A fixture's change, each step made in turn to a copy of its base's ledger (C21). A step that changes nothing, or
    names what isn't there, is an error, so a fixture can't drift from its base."""
    out = json.loads(json.dumps(ledger))
    for step in change:
        op = step["op"]
        if op == "set":
            node, k = _walk(out, _steps(step["path"]))
            there = k < len(node) if isinstance(node, list) else k in node
            if isinstance(node, list) and k > len(node):
                raise ValueError(f"fixture: {step['path']} is neither there nor the array's next item")
            if there and node[k] == step["value"]:
                raise ValueError(f"fixture: setting {step['path']} changes nothing")
            if isinstance(node, list) and not there:
                node.append(step["value"])
            else:
                node[k] = step["value"]
        elif op == "remove":
            node, k = _walk(out, _steps(step["path"]))
            if (isinstance(node, list) and k >= len(node)) or (isinstance(node, dict) and k not in node):
                raise ValueError(f"fixture: {step['path']} isn't there")
            del node[k]
        elif op == "insert_after":
            out["events"].insert(_event_index(out, step["event"]) + 1, step["new"])
        elif op == "replace_event":
            i = _event_index(out, step["event"])
            if out["events"][i] == step["new"]:
                raise ValueError(f"fixture: replacing {step['event']} changes nothing")
            out["events"][i] = step["new"]
        elif op == "move_after":
            ev = out["events"].pop(_event_index(out, step["event"]))
            out["events"].insert(_event_index(out, step["after"]) + 1, ev)
        else:
            raise ValueError(f"fixture: no step {op}")
    return out


def run_fixture_case(folder):
    """A fixture case worked out by the reference (C21, 11g): each base ledger in `bases/`, every event's table, movements
    and warnings, as a generated ledger case gives them; and for each fixture in `fixtures/`, every warning its changed
    ledger gives, the base's that still apply included, and the table after each event a warning is on."""
    folder = Path(folder)
    bases = {}
    for f in sorted((folder / "bases").glob("*.json")):
        inputs = json.loads(f.read_text())
        entry = {k: inputs[k] for k in ("locked_case", "locked_after_event", "price_places") if k in inputs}
        entry["cap_tables"] = build_ledger(inputs)
        bases[f"bases/{f.name}"] = (inputs, entry)
    fixtures = {}
    for f in sorted((folder / "fixtures").glob("*.json")):
        fx = json.loads(f.read_text())
        base_inputs = bases[fx["base"]][0]
        changed = apply_change(base_inputs, fx["change"])
        tables = build_ledger(changed)
        warnings = [w for t in tables for w in t["warnings"]]
        on = {w["event"] for w in warnings}
        fixtures[f.name] = {
            "warnings": warnings,
            "cap_tables": [{"after_event": t["after_event"], "cap_table": t["cap_table"]} for t in tables if t["after_event"] in on],
        }
    return {"case": folder.name, "generated_by": "reference/generate.py", "bases": {k: v[1] for k, v in bases.items()}, "fixtures": fixtures}


def run_ledger_case(inputs):
    out = {"case": inputs["case"], "generated_by": "reference/generate.py"}
    for key in ("locked_case", "locked_after_event", "price_places"):
        if key in inputs:
            out[key] = inputs[key]
    out["cap_tables"] = build_ledger(inputs)
    return out
