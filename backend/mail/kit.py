"""Building blocks for stocksbrew email.

Every template builds a `Doc`, which keeps an HTML body and a plain-text
body in step, then wraps it with `render()`. Layout is table-based with
inline styles so Gmail, Apple Mail and Outlook all agree; a small <style>
block only tightens phones and swaps colours in dark mode, so an email
still reads right where it is stripped. The font rule has a block to itself:
some clients drop the whole block one sits in.

One thing leads (owner rule 6b, Dec 17). An email has one lead stock, drawn large with the stretch of its price
chart that its figure describes (`Doc.cards(..., lead=True)`), and the rest are flat rows on hairlines. Inside a
card or row one figure or word has the size (`Card.lead`) and the rest is small. Every move and call is green or red
wherever it stands (`tone_color`, `_call_tone`, `said_moves`); a price, a date and the S&P 500's figure are not.

Rules the kit enforces so templates do not have to remember them:
- nothing under 13px
- one filled ink button per email (a second `button()` call raises)
- stock rows carry no per-row link text or icons: the ticker itself links
- calls are only ever Buy more, Keep or Sell some (`call_label()`)
- a row says at most one line, of 15 words or fewer (`fits()`); a longer one is left out, never cut
- a day every row shares is said once, beside the section's heading
- recent days are words ("yesterday", "Tuesday"), a date only beyond a week (`day_word()`)
"""
from __future__ import annotations

import html
import os
import re
from dataclasses import dataclass, field
from datetime import date
from typing import Sequence
from urllib.parse import quote, urlencode

from backend.mail import theme as t

PROD_URL = "https://www.stocksbrew.online"


# Where readers can reach us; every email footer shows it.
CONTACT_EMAIL = os.environ.get("STOCKSBREW_CONTACT_EMAIL", "tomartarun2001@gmail.com")
# CAN-SPAM wants a postal address in commercial email. Set it once the owner has one (a PO box works).
POSTAL_ADDRESS = os.environ.get("STOCKSBREW_POSTAL_ADDRESS", "").strip()


def _app_base() -> str:
    """Links and images in a sent email must be public: never a localhost or http base."""
    explicit = os.environ.get("MAIL_APP_URL", "").strip()
    if explicit:
        return explicit.rstrip("/")
    public = os.environ.get("NEXT_PUBLIC_APP_URL", "").strip()
    return public.rstrip("/") if public.startswith("https://") else PROD_URL


APP_URL = _app_base()


def esc(value: object) -> str:
    return html.escape(str(value if value is not None else ""), quote=True)


def app_url(path: str = "/", **params: str) -> str:
    base = f"{APP_URL}{path if path.startswith('/') else '/' + path}"
    clean = {k: v for k, v in params.items() if v}
    return f"{base}?{urlencode(clean)}" if clean else base


def stock_url(ticker: str) -> str:
    return app_url(f"/stock/{quote(str(ticker).upper(), safe='')}")


def logo_src(ticker: str) -> str:
    return f"{APP_URL}/api/logo-proxy?ticker={quote(str(ticker).upper(), safe='')}&fallback=1"


# ----------------------------------------------------------------- formatting

def money(value: float | None, *, digits: int | None = None) -> str:
    if value is None:
        return "n/a"
    v = float(value)
    if digits is None:
        digits = 2 if abs(v) < 1000 else 0
    return f"${v:,.{digits}f}"


def money_pair(a: float, b: float) -> tuple[str, str]:
    """Two prices that must read as different: $1,410.60 vs $1,411.20, not $1,411 vs $1,411."""
    x, y = money(a), money(b)
    return (money(a, digits=2), money(b, digits=2)) if x == y and a != b else (x, y)


def verb(value: float | None) -> str:
    """"rose" or "fell", so a headline never reads "moved -36.2%"."""
    return "fell" if (value or 0) < 0 else "rose"


def pct(value: float | None, *, digits: int = 1, signed: bool = True) -> str:
    if value is None:
        return "n/a"
    # round first so a tiny move never prints as "−0.0%"
    v = round(float(value), digits) + 0.0
    if signed:
        return f"{'+' if v > 0 else '−' if v < 0 else ''}{abs(v):.{digits}f}%"
    return f"{abs(v):.{digits}f}%"


def tone_color(value: float | None) -> str:
    if value is None or round(value, 1) == 0:
        return t.MUTED
    return t.UP if value > 0 else t.DOWN


def _tone_class(value: float | None) -> str:
    if value is None or round(value, 1) == 0:
        return "sbm"
    return "sbu" if value > 0 else "sbd"


_SAID_MOVE = re.compile(r"\b(up|rose|gained|climbed|jumped|down|fell|lost|dropped|slid)((?: by)? )(\d[\d,]*(?:\.\d+)?%)", re.I)
_SAID_UP = {"up", "rose", "gained", "climbed", "jumped"}


def said_moves(text: str) -> str:
    """Escaped text with each move it says in words in green or red: the figure in "fell 1.6%", "Up 22.5% over the last
    20 sessions". A distance ("3.1% over our buy-more price") or a share has no good side and stays in ink."""
    def paint(m: re.Match) -> str:
        if not re.search(r"[1-9]", m.group(3)):
            return m.group(0)
        tone = 1.0 if m.group(1).lower() in _SAID_UP else -1.0
        return f"{m.group(1)}{m.group(2)}<span class='{_tone_class(tone)}' style='color:{tone_color(tone)}'>{m.group(3)}</span>"
    return _SAID_MOVE.sub(paint, esc(text))


def figure(value: str, tone: float | None, *, size: int, cls: str = "") -> str:
    """A move in its colour, tabular: the figure a row or a chart column is about."""
    return (
        f"<span class='{_tone_class(tone)}{' ' + cls if cls else ''}' style='color:{tone_color(tone)};font-weight:600;font-size:{size}px;"
        f"letter-spacing:-0.01em;font-variant-numeric:tabular-nums;white-space:nowrap'>{esc(value)}</span>"
    )


# ----------------------------------------------------------------- days

_WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def _as_date(day: object) -> date | None:
    if isinstance(day, date):
        return day
    try:
        return date.fromisoformat(str(day or "")[:10])
    except ValueError:
        return None


def day_word(day: object, today: date) -> str:
    """A day the way a person says it: "today", "yesterday", "tomorrow", the weekday within a week either side,
    and "Nov 3" only further out (owner: "these dates like nov 11 is so weird ... say yesterday")."""
    d = _as_date(day)
    if d is None:
        return str(day or "")
    gap = (d - today).days
    if gap == 0:
        return "today"
    if gap == -1:
        return "yesterday"
    if gap == 1:
        return "tomorrow"
    if -7 < gap < 7:
        return _WEEKDAYS[d.weekday()]
    return d.strftime("%b %-d")


def close_word(day: object, today: date) -> str:
    """"Yesterday's close", "Monday's close", "Oct 30 close"."""
    word = day_word(day, today)
    if word in ("today", "yesterday", "tomorrow") or word in _WEEKDAYS:
        return f"{cap(word)}'s close"
    return f"{word} close"


def word_count(text: str) -> int:
    return len(re.findall(r"\S+", text or ""))


def fits(text: str, words: int = 15) -> bool:
    """A card line is one line of 15 words or fewer (owner rule 8); a longer sentence is dropped, never cut."""
    return bool(text) and word_count(text) <= words


# ------------------------------------------------------------ no number twice

# A figure as a reader sees it: a price ($50.77, $1,431), a move (−1.8%, 1.8%: the sign is the colour, so both are
# the same figure) or a multiple (3.1x). lib/no-repeat.ts reads figures the same way for the app.
_FIGURE = re.compile(r"\$\s?(?P<money>\d[\d,]*(?:\.\d+)?)|(?P<sign>[+−-])?(?P<pct>\d+(?:\.\d+)?)\s?%|\b(?P<times>\d+(?:\.\d+)?)x\b")
_FIG = r"(?:\$\s?\d[\d,]*(?:\.\d+)?|\d+(?:\.\d+)?\s?%|\b\d+(?:\.\d+)?x\b)"
# A figure is only cut where the move or the close itself states it: right after a move word ("fell 1.8%", "surges
# 12%", "up about 3%") or as the price it went to or closed at ("to $50.77", "at $50.77").
_MOVE_FIGURE = re.compile(
    r"(\b(?:rose|rises|rising|fell|falls|falling|up|down|gained|gains|lost|loses|dropped|drops|jumped|jumps|slid|slides|"
    r"climbed|climbs|sank|sinks|surged|surges|soared|soars|tumbled|tumbles|plunged|plunges|rallied|rallies|spiked|"
    r"spikes|popped|pops|slipped|slips|moved|moves)\b)(\s+(?:about|nearly|almost|over|more than)?\s*[+−-]?" + _FIG + ")",
    re.I,
)
_PRICE_FIGURE = re.compile(r"\s+\b(?:to|at)\s+\$\s?\d[\d,]*(?:\.\d+)?")
# A clause about another measure keeps its figures even when one matches the card's: a stretch ("over the last 20
# sessions"), a usual or normal day, the market or an index, our levels, analysts, the morning's move.
_OTHER_MEASURE = re.compile(
    r"over the last|this week|since|before the open|this morning|so far|a year|normal day|usual|typical|s&p|index|"
    r"market|analyst|target|upside|our |points?\b|pts\b",
    re.I,
)
# what is left of a clause once its repeated figures are gone, when it says nothing: "Fell", "Rose to", "Up yesterday"
_EMPTY_WORDS = set("""
rose fell up down closed closes close moved moves move gained lost dropped jumped slid climbed sank is was are now
it its the a an and to at of by from on in this that yesterday today morning week session sessions last day
before after open so far stock shares price
""".split())
# a sentence ends at . ! or ? after a small letter, a digit, % or a bracket: "U.S. stocks" is not two sentences
_SENTENCE_END = re.compile(r"(?<=[a-z0-9%)][.!?])\s+")
_CLAUSE_SEP = re.compile(r"(,\s+|;\s+|:\s+|\s+—\s+)")


def _figure_keys(m: re.Match) -> tuple[tuple[str, float], tuple[str, float] | None]:
    """A figure's key ("%", 1.8) and, for a move written with its sign, its signed key ("%-", 1.8)."""
    kind = "$" if m.group("money") else "%" if m.group("pct") else "x"
    raw = m.group("money") or m.group("pct") or m.group("times")
    value = round(float(raw.replace(",", "")), 2)
    sign = m.group("sign")
    return (kind, value), (("%-" if sign in "−-" else "%+"), value) if sign else None


def figures(text: str) -> set[tuple[str, float]]:
    """Every figure in a piece of text, as (kind, value): ("$", 50.77), ("%", 1.8), ("x", 3.1). A move written with
    its sign also gives its signed key, ("%-", 1.8) for "−1.8%"."""
    out: set[tuple[str, float]] = set()
    for m in _FIGURE.finditer(text or ""):
        try:
            key, signed = _figure_keys(m)
        except ValueError:
            continue
        out.add(key)
        if signed:
            out.add(signed)
    return out


def repeats(text: str, shown: set[tuple[str, float]]) -> bool:
    """True when `text` says a figure in `shown`. "fell 1.8%" repeats a card's −1.8% (the sign is its colour), but a
    move written with its own sign only repeats the same signed move: "+0.5%" for Thursday is not "−0.5%" yesterday."""
    for m in _FIGURE.finditer(text or ""):
        try:
            key, signed = _figure_keys(m)
        except ValueError:
            continue
        if (signed in shown) if signed and any(k[0] in ("%-", "%+") and k[1] == key[1] for k in shown) else (key in shown):
            return True
    return False


def _says_something(clause: str) -> bool:
    words = [w.lower() for w in re.findall(r"[A-Za-z][A-Za-z'’-]*", clause)]
    return any(w not in _EMPTY_WORDS for w in words)


def _tidy(clause: str) -> str:
    return re.sub(r"\s{2,}", " ", clause).strip(" ,;:")


def _clause_without(clause: str, shown: set[tuple[str, float]]) -> str | None:
    """The clause without the shown figures its move or close states, the clause unchanged when they measure
    something else, or None when nothing but shown figures is left of it."""
    if not repeats(clause, shown):
        return clause
    if _OTHER_MEASURE.search(clause):
        return clause
    cut = _MOVE_FIGURE.sub(lambda m: m.group(1) if repeats(m.group(2), shown) else m.group(0), clause)
    cut = _tidy(_PRICE_FIGURE.sub(lambda m: "" if repeats(m.group(0), shown) else m.group(0), cut))
    if not _says_something(cut):
        return None
    if repeats(cut, shown):
        # a shown figure in another role ("below its $50.79 level"): the clause goes when it is only that figure,
        # and otherwise stays as it was rather than read broken
        rest = _tidy(_FIGURE_ANY.sub(lambda m: "" if repeats(m.group(0), shown) else m.group(0), cut))
        return clause if _says_something(rest) else None
    return cut


_FIGURE_ANY = re.compile(r"[+−-]?" + _FIG)


def new_facts(text: str, shown: set[tuple[str, float]]) -> str:
    """The part of a sentence the figures beside it don't already say (owner rule 1, Nov 13: no number twice in one
    card, row or email block). A clause that is only the shown move or close goes ("Fell 1.8% to $50.77"); a clause
    with more keeps that, without the figure ("Sandisk surges 12% as AI trade revives" -> "Sandisk surges as AI trade
    revives"); a sentence with nothing left goes. A figure that measures something else stays ("Up 1.8% over the last
    20 sessions", "A normal day moves it 4.2%"). Text with no shown figure comes back unchanged. lib/no-repeat.ts
    does the same for the app."""
    if not text or not shown or not repeats(text, shown):
        return text
    out = []
    for sentence in _SENTENCE_END.split(text.strip()):
        body = sentence.rstrip(".!?")
        end = sentence[len(body):] or "."
        parts = _CLAUSE_SEP.split(body)
        kept = ""
        for i in range(0, len(parts), 2):
            clause = _clause_without(parts[i], shown)
            if not clause:
                continue
            sep = parts[i - 1] if i and kept else ""
            kept += sep + clause
        if kept:
            out.append(sentence if kept == body else cap(kept) + end)
    return " ".join(out)


def card_figures(c: "Card") -> set[tuple[str, float]]:
    """The figures a card already shows above its line: price, labelled move, the call's level, the tag."""
    shown = figures(" ".join(x for x in (c.call, c.tag) if x))
    if c.price is not None:
        shown |= figures(money(c.price)) | figures(money(c.price, digits=2))
    if c.move is not None:
        shown |= figures(pct(c.move))
    return shown


def verdict(word: str, tone: str) -> str:
    """A short good-or-bad word on a soft tint, with an arrow so the colour is never the only signal
    (the app's <Verdict>). tone is "up", "down" or "flat"."""
    bg, fg, cls = {"up": (t.UP_WASH, t.UP, "sbpu"), "down": (t.DOWN_WASH, t.DOWN, "sbpd")}.get(tone, (t.WELL, t.BODY, "sbpk"))
    mark = {"up": "&#9650;", "down": "&#9660;"}.get(tone, "&#9675;")
    return (
        f"<span class='{cls}' style='display:inline-block;padding:4px 10px;border-radius:7px;background:{bg};color:{fg};"
        f"font-size:{t.TEXT_SM}px;font-weight:600;line-height:1.35'>"
        f"{mark}&nbsp;{esc(word)}</span>"
    )


def plural(n: int, one: str, many: str | None = None) -> str:
    return f"{n} {one if n == 1 else (many or one + 's')}"


def join_words(items: list[str]) -> str:
    items = [i for i in items if i]
    if len(items) <= 1:
        return "".join(items)
    if len(items) == 2:
        return f"{items[0]} and {items[1]}"
    return f"{', '.join(items[:-1])} and {items[-1]}"


def cap(value: str) -> str:
    return value[:1].upper() + value[1:] if value else value


# ----------------------------------------------------------------- calls

BUY, KEEP, SELL = "Buy more", "Keep", "Sell some"
_BULL = {"accumulate", "buy", "add"}
_BEAR = {"trim", "avoid", "sell", "reduce"}


def call_label(stance: str = "", text: str = "") -> str:
    """Our call in the only three words a reader sees: Buy more, Keep or Sell some."""
    s = (stance or "").strip().lower()
    if s in _BULL:
        return BUY
    if s in _BEAR:
        return SELL
    if s:
        return KEEP
    words = set(re.findall(r"[a-z]+", (text or "").lower()))
    if words & _BULL:
        return BUY
    if words & _BEAR:
        return SELL
    return KEEP if text else ""


def call_level(label: str, add: float | None, trim: float | None) -> float | None:
    """A call shows only its own price level: Buy more its buy-more price, Sell some its sell-some price."""
    if not levels_valid(add, trim):
        return None
    return add if label == BUY else trim if label == SELL else None


# A level this far from the price (25%) is not something to act on today, so an email says only the call.
FAR_LEVEL = 0.25


def call_pill_text(label: str, level: float | None, price: float | None = None) -> str:
    """"Buy more under $142.07". With a price, a level more than 25% away from it is left out."""
    if not label:
        return ""
    if level and price and abs(price - level) / level > FAR_LEVEL:
        return label
    if level and label == BUY:
        return f"{label} under {money(level)}"
    if level and label == SELL:
        return f"{label} over {money(level)}"
    return label


def levels_valid(add: float | None, trim: float | None) -> bool:
    """An add level at or above the trim level is bad data; don't use it."""
    return not (add and trim and add >= trim)


def level_phrase(price: float, level: float, side: str) -> str:
    """Where a close sits against one of our levels, in words.

    side is "add" or "trim". A new call often sets its level at the close, so within
    0.2% reads as "at" the level, never "under" or "over" it.
    """
    word = "buy-more" if side == "add" else "sell-some"
    a, b = money_pair(price, level)
    gap = (price - level) / level * 100 if level else 0.0
    if abs(gap) <= 0.2:
        return f"Closed at {a}, right at our {word} price"
    where = "under" if gap < 0 else "over"
    return f"Closed at {a}, {pct(abs(gap), signed=False)} {where} our {word} price of {b}"


# ------------------------------------------------------------ headline text

# Words that are only capitalised because a headline is in Title Case. Anything not
# here (company names, people, places, acronyms) keeps its capital.
_COMMON = set("""
a an the and or but nor for so yet of in on at to by from with without into onto over under up down off out as
after before since until while despite amid against about above below between through during per via than
is are was were be been being has have had do does did will would can could may might must should shall
its it this that these those their his her our your new more most less least all any some each every other
rises rise rose falls fall fell gains gain gained jumps jump jumped surges surge surged soars soar soared slides slide
slid drops drop dropped climbs climb climbed sinks sink sank tumbles tumble tumbled rallies rally rallied slips slip
slipped plunges plunge plunged extends extend extended edges edge edged hits hit hits reaches reach reached
stock stocks shares share price prices targets rating ratings upgrade upgrades upgraded downgrade
downgrades downgraded raises raise raised cuts cut lowers lower lowered boosts boost boosted beats beat misses miss
earnings revenue revenues sales profit profits loss losses quarter quarterly results guidance outlook forecast
deal deals agreement agreements contract contracts order orders partnership partners partner launches launch launched
announces announce announced reports report reported says say said sees see expects expect plans plan files filing
buys buy bought sells sell sold acquires acquire acquisition acquisitions merger stake investors investor analyst
analysts market markets record high low highs lows week weeks day days month months year years today record-high
billion million trillion percent amid strong weak higher lower big bigger first second third fourth top
growth demand supply data center centers chip chips maker makers deal approval approves approved wins win won
overshadows overshadow overshadowed hot cool cools cooled collaborate collaborates collaborated
reignite reignites reignited futures upcoming fold rival rivals compete competes competition push pushes warns warn faces face nears near tops top signs sign hires
names picks sets set adds add eyes eye bets bet backs back seeks seek gets get takes take makes make keeps keep
looks look why how what here there now just still again could amid fears fear concerns concern hopes hope
talks talk probe lawsuit fine fined news update updates move moves moved move higher lower shares
eases ease eased advances advance advanced spikes spike spiked revive revives revived trade trades trading
uncertainty financing beat-and-raise surprise surprises slump slumps slumped rebound rebounds rebounded
recovers recover recovered retreats retreat retreated stalls stall stalled tanks tank tanked pops pop popped
leaps leap leapt dips dip dipped skids skid skidded sheds shed rockets rocket rocketed sours sour soured
expands expand expanded slashes slash slashed hikes hike hiked trims trim trimmed boosts reiterates reiterated
initiates initiated coverage overweight underweight neutral outperform underperform bullish bearish buyback
dividend dividends offering stock-split split splits debt bond bonds notes loan loans layoffs jobs job cost costs
margin margins profit-taking selloff sell-off rout pressure pressured weighs weigh weighed lifts lift lifted
drives drive drove fuels fuel fueled sparks spark sparked hits signals signal warning warnings risk risks
strong stronger weaker soft softer upbeat downbeat solid mixed record-breaking surging sliding falling rising
climbing jumping soaring plunging tumbling sinking gaining losing allegedly fail fails failed provide
provides provided during amid ahead behind toward towards against within unveils unveil
unveiled opens open opened closes close closed rolls roll rolled delays delay delayed
premarket pre-market outpaces outpace outpaced investment investments board
""".split())


def recent_move(closes: Sequence[float], sessions: int = 20) -> str:
    """"Up 8.2% over the last 20 sessions": plain context for a card that has nothing more specific."""
    vals = [c for c in closes if c]
    if len(vals) <= sessions or not vals[-1 - sessions]:
        return ""
    chg = (vals[-1] - vals[-1 - sessions]) / vals[-1 - sessions] * 100
    if round(chg, 1) == 0:
        return f"Flat over the last {sessions} sessions."
    return f"{'Up' if chg > 0 else 'Down'} {pct(chg, signed=False)} over the last {sessions} sessions."


def is_title_case(title: str) -> bool:
    words = [w for w in re.findall(r"[A-Za-z][A-Za-z'’-]*", title) if len(w) >= 4]
    if len(words) < 3:
        return False
    capped = sum(1 for w in words if w[0].isupper())
    return capped / len(words) >= 0.7


def sentence_case(title: str, hint: str = "") -> str:
    """'Microsoft Stock Falls After Anthropic Launches Claude Sheets' -> 'Microsoft stock falls after Anthropic launches Claude Sheets'.

    A word is lowered when it is an everyday headline word or when ``hint`` (the
    article summary, written in sentence case) uses it in lower case. A word the
    summary capitalises mid-sentence, or one we don't know, keeps its capital,
    so names stay right.
    """
    if not is_title_case(title):
        return title
    lower_in_hint = set(re.findall(r"\b[a-z][a-z'’-]*\b", hint))
    capital_in_hint = {w for w in re.findall(r"(?<=[a-z,;] )[A-Z][A-Za-z'’-]*", hint)}

    def fix(core: str) -> str:
        if "-" in core:
            return "-".join(fix(part) for part in core.split("-"))
        if not core or not core[0].isupper() or core.isupper() or any(ch.isupper() for ch in core[1:]):
            return core
        if core in capital_in_hint:
            return core
        low = core.lower()
        return low if low in _COMMON or low in lower_in_hint else core

    out: list[str] = []
    for word in title.split(" "):
        core = re.sub(r"^[^A-Za-z]+|[^A-Za-z]+$", "", word)
        # the first word of a second sentence keeps its capital ("...has fallen. The bigger story"), not one after "Inc."
        opens = not out or (re.search(r"[a-z]{4,}[.!?]$", out[-1]) is not None and out[-1] != "Corp.")
        if core and not opens:
            word = word.replace(core, fix(core), 1)
        out.append(word)
    return " ".join(out)


# ----------------------------------------------------------------------- doc

@dataclass
class Email:
    kind: str
    category: str  # daily | weekly | alerts | product
    subject: str
    preheader: str
    html: str
    text: str
    meta: dict = field(default_factory=dict)


@dataclass
class Trend:
    """The closes behind the lead stock's figure: about six weeks, or longer when the figure covers more, with the last
    `mark` sessions (the stretch the figure covers: one for a day's move, five for a week's) in the move's colour."""
    closes: list[float]
    start: str  # the first close's day, under the chart's left end
    end: str  # the last close's day, under its right end
    mark: int = 0


TREND_SESSIONS = 30  # about six weeks: long enough for a shape, short enough that one day's jump shows
TREND_MIN = 20


def trend_of(dates: Sequence[str], closes: Sequence[float], today: date, *, mark: int = 0, period: str = "",
             price: float | None = None, price_day: date | str | None = None) -> Trend | None:
    """The recent closes as a Trend, or None when there are too few, or when one close is a jump no
    real session makes (a split the history has not been adjusted for). `period` is the figure's own label: a day's
    move ("yesterday") is marked only when the last close is that day's. A `price` from a later day than the last close
    (a quote from today's session) is drawn as the last point, so the chart ends where the figure beside it does."""
    at = _as_date(price_day) if price_day else None
    newest = _as_date(dates[-1]) if dates else None
    if price and at and newest and at > newest and len(dates) == len(closes):
        dates, closes = [*dates, at.isoformat()], [*closes, price]
    if len(dates) != len(closes) or len(closes) < TREND_MIN:
        return None
    span = max(TREND_SESSIONS, mark + 10)  # some of what came before, so the stretch has something to stand against
    days, vals = list(dates[-span:]), [float(c) for c in closes[-span:]]
    if any(v <= 0 for v in vals) or any(not 0.55 < b / a < 1.8 for a, b in zip(vals, vals[1:])) or max(vals) == min(vals):
        return None
    first = _as_date(days[0])
    if first is None:
        return None
    last = day_word(days[-1], today)
    if period:
        mark = 1 if period == last else 0
    return Trend(closes=vals, start=first.strftime("%b %-d"), end=cap(last), mark=min(mark, len(vals) - 1))


@dataclass
class Card:
    """One stock: logo, ticker and company name, its price, its move with the period it covers, our call, one line.

    It says ONE line (owner rule 8): the first of `line`, `why`, `fallback` and `meta` that is set, not shared with
    another card in the list, and 15 words or fewer. `lead` is the one thing the card is about (owner rule 6b), which
    gets its size; everything else is small.
    """
    ticker: str
    name: str = ""  # the company, said once under the ticker
    price: float | None = None
    move: float | None = None  # percent
    period: str = ""  # what the move covers: "today", "yesterday", "Tuesday", "this week", "since your last visit"
    call: str = ""  # Buy more / Keep / Sell some with its own level, or "Buy more → Keep" for a change
    when: tuple[str, str] | None = None  # a report: ("Tomorrow", "after the close")
    tag: str = ""  # how unusual the move was, e.g. "3.4x a normal day"
    line: str = ""  # what happened, or why
    why: str = ""  # the next choice for the one line
    meta: str = ""  # the last choice for the one line
    fallback: str = ""  # used when the lines above are shared with another card or too long
    own: bool = False  # the line is this stock's own fact (a report date) and stays even when another card says the same
    link: bool = True
    digits: int | None = None  # the price's decimals: 2 when a level beside it would otherwise read as the same price
    lead: str = ""  # "move", "call", "when", "price", "line" or "quote" (nothing leads); see `role()`
    trend: Trend | None = None  # drawn only on the email's lead stock

    def role(self) -> str:
        """What leads when the template does not say: a report date, then a changed call, then the move."""
        if self.lead:
            return self.lead
        if self.when:
            return "when"
        if "→" in self.call:
            return "call"
        return "move" if self.move is not None else "call" if self.call else "quote"


@dataclass
class Doc:
    parts: list[str] = field(default_factory=list)
    text: list[str] = field(default_factory=list)
    _buttons: int = 0
    _heading: tuple[int, str, str | None] | None = None  # the last h2: its part, its words, what sits beside it

    # -- type
    def h1(self, value: str) -> "Doc":
        self.parts.append(
            f"<h1 class='sbi sbh1' style='margin:0 0 14px;font-size:30px;line-height:1.14;font-weight:600;"
            f"letter-spacing:-0.035em;color:{t.INK}'>{said_moves(value)}</h1>"
        )
        self.text.append(value)
        self.text.append("=" * min(len(value), 60))
        return self

    def h2(self, value: str, *, aside: str | None = None) -> "Doc":
        self._heading = (len(self.parts), value, aside)
        self.parts.append(_heading_html(value, aside))
        self.text.append("")
        self.text.append(f"{value}{'  (' + aside + ')' if aside else ''}")
        self.text.append("-" * min(len(value), 60))
        return self

    def p(self, value: str, *, muted: bool = False, size: int = t.TEXT_MD, gap: int = 14) -> "Doc":
        color, cls = (t.MUTED, "sbm") if muted else (t.BODY, "sbt")
        self.parts.append(
            f"<p class='{cls}' style='margin:0 0 {gap}px;font-size:{size}px;line-height:1.55;color:{color}'>{esc(value)}</p>"
        )
        self.text.append(value)
        return self

    def rich(self, html_value: str, text_value: str, *, size: int = t.TEXT_MD, muted: bool = False) -> "Doc":
        """A paragraph with trusted inline markup (already escaped by the caller)."""
        color, cls = (t.MUTED, "sbm") if muted else (t.BODY, "sbt")
        self.parts.append(
            f"<p class='{cls}' style='margin:0 0 14px;font-size:{size}px;line-height:1.55;color:{color}'>{html_value}</p>"
        )
        self.text.append(text_value)
        return self

    def button(self, label: str, url: str) -> "Doc":
        self._buttons += 1
        if self._buttons > 1:
            raise ValueError("one filled button per email; use link() for the rest")
        self.parts.append(
            "<table role='presentation' class='sbbtn' cellpadding='0' cellspacing='0' style='margin:28px 0 14px'><tr>"
            f"<td class='sba' align='center' bgcolor='{t.ACTION}' style='border-radius:{t.RADIUS_SM}px;background:{t.ACTION}'>"
            f"<a class='sbaf' href='{esc(url)}' style='display:block;padding:14px 24px;font-size:{t.TEXT_MD}px;line-height:1.25;font-weight:600;"
            f"color:{t.ACTION_FG};text-decoration:none;border-radius:{t.RADIUS_SM}px'>{esc(label)}</a>"
            "</td></tr></table>"
        )
        self.text.append("")
        self.text.append(f"{label}: {url}")
        return self

    def link(self, label: str, url: str) -> "Doc":
        self.parts.append(
            f"<p style='margin:10px 0 0;font-size:{t.TEXT_SM}px'>"
            f"<a class='sbk' href='{esc(url)}' style='color:{t.COPPER};font-weight:600;text-decoration:underline'>{esc(label)}</a></p>"
        )
        self.text.append(f"{label}: {url}")
        return self

    # -- panels
    def note(self, value: str, *, tone: str = "well", title: str | None = None, link: tuple[str, str] | None = None) -> "Doc":
        """A quiet panel. ``link`` (label, url) sits inside it as a plain underlined link."""
        bg, cls = {"copper": (t.COPPER_WASH, "sbw"), "caution": (t.CAUTION_WASH, "sbw")}.get(tone, (t.WELL, "sbw"))
        head = (
            f"<div class='sbi' style='margin:0 0 4px;font-size:{t.TEXT_SM}px;font-weight:600;color:{t.INK}'>{esc(title)}</div>"
            if title
            else ""
        )
        link_html = (
            f" <a class='sbk' href='{esc(link[1])}' style='color:{t.COPPER};font-weight:600;text-decoration:underline'>{esc(link[0])}</a>"
            if link
            else ""
        )
        self.parts.append(
            "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='margin:20px 0'><tr>"
            f"<td class='{cls}' bgcolor='{bg}' style='padding:14px 16px;background:{bg};border-radius:{t.RADIUS_SM}px'>{head}"
            f"<div class='sbt' style='font-size:{t.TEXT_SM}px;line-height:1.55;color:{t.BODY}'>{esc(value)}{link_html}</div></td></tr></table>"
        )
        if title:
            self.text.append("")
            self.text.append(f"[{title}]")
        self.text.append(value)
        if link:
            self.text.append(f"{link[0]}: {link[1]}")
        return self

    def divider(self) -> "Doc":
        self.parts.append(f"<div class='sbl' style='height:1px;background:{t.DIVIDER};margin:20px 0;font-size:0'>&nbsp;</div>")
        self.text.append("")
        return self

    def raw(self, html_value: str, text_value: str = "") -> "Doc":
        self.parts.append(html_value)
        if text_value:
            self.text.append(text_value)
        return self

    # -- stocks
    def cards(self, cards: list[Card], *, lead: bool = False) -> "Doc":
        """Stocks as flat rows on hairlines. With ``lead`` the first one is the email's lead: an outlined card with its
        figure large and its chart, and the rest are rows under it."""
        # no number twice in one card (owner rule 1, Nov 13): a call level that is the price itself (a level set at
        # that close) leaves the bare call, and each line keeps only what the figures above it don't say
        cards = [_without_repeats(c) for c in cards]
        # a sentence shared by several cards says nothing about any one of them (owner rule 1): drop it from all,
        # whether it is the first choice or a fallback, and let the card's own next choice fill in
        said = [x for c in cards for x in dict.fromkeys((c.line, c.why, c.fallback, c.meta)) if x]
        shared = {x for x in said if said.count(x) > 1}
        # one line per card: the first choice that is its own and fits in 15 words
        cards = [Card(**{**c.__dict__, "why": "", "meta": "", "fallback": "",
                         "line": next((x for x in (c.line, c.why, c.fallback, c.meta)
                                       if x and (c.own and x == c.line or x not in shared) and fits(x)), "")})
                 for c in cards]
        for c in cards:
            self._card_text(c)
        if not cards:
            return self
        hero, rows = (cards[0], cards[1:]) if lead else (None, cards)
        # a day every row shares is said once, beside the heading (rule 6b), and not on each row
        periods = {c.period for c in cards if c.move is not None}
        day = ""
        if len(cards) > 1 and len(periods) == 1 and all(c.move is not None for c in cards):
            day = periods.pop()
        said_by_lead = hero is not None and hero.role() == "move"  # the lead says it under its own figure
        under_heading = self._heading is not None and self._heading[0] == len(self.parts) - 1
        if day and under_heading:
            at, title, aside = self._heading
            if day.lower() not in (aside or "").lower():
                self.parts[at] = _heading_html(title, f"{aside} · {day}" if aside else cap(day))
        elif not said_by_lead:
            day = ""
        # a lead whose move is only context does not date it again under a heading that has ("Yesterday's close")
        if hero is not None and not said_by_lead and under_heading and hero.period and hero.period.lower() in (self._heading[2] or "").lower():
            hero = Card(**{**hero.__dict__, "period": ""})
        if hero is not None:
            self.parts.append(_lead_html(hero))
        if rows:
            body = "".join(_row_html(c, first=i == 0, day=day) for i, c in enumerate(rows))
            self.parts.append(
                f"<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='margin:{'6px' if hero else '0'} 0 0'>{body}</table>"
            )
        return self

    def _card_text(self, c: Card) -> None:
        self.text.append("")
        move = f"{pct(c.move)} {c.period}".strip() if c.move is not None else ""
        head = " ".join(x for x in (c.ticker, short_name(c.name, c.ticker), money(c.price, digits=c.digits) if c.price is not None else "",
                                     move) if x)
        self.text.append(head + (f"  [{c.call}]" if c.call else "") + (f"  ({c.tag})" if c.tag else ""))
        report = f"Reports {' '.join(x for x in (c.when[0][:1].lower() + c.when[0][1:] if c.when[0] in _SOON else c.when[0], c.when[1]) if x)}." if c.when else ""
        if report or c.line:
            self.text.append(" ".join(x for x in (report, c.line) if x))
        if c.link:
            self.text.append(stock_url(c.ticker))

    def days(self, labels: list[str], yours: list[float], market: list[float] | None = None) -> "Doc":
        """Day-by-day columns either side of zero, with the numbers written under each."""
        if not labels or len(labels) != len(yours):
            return self
        vals = yours + [v for v in (market or []) if v is not None]
        top = max((abs(v) for v in vals), default=1.0) or 1.0
        h = 52
        cols = []
        for v in yours:
            px = max(2, round(abs(v) / top * h))
            color, cls = (t.LINE_UP, "sblu") if v > 0 else (t.LINE_DOWN, "sbld") if v < 0 else (t.BAR_FLAT, "sbln")
            bar = (f"<div class='{cls}' style='width:38px;height:{px}px;background:{color};border-radius:3px;margin:0 auto;font-size:0;"
                   f"line-height:{px}px;mso-line-height-rule:exactly'>&nbsp;</div>")
            cols.append(
                "<td align='center' valign='bottom'>"
                "<table role='presentation' width='100%' cellpadding='0' cellspacing='0'>"
                f"<tr><td height='{h}' valign='bottom' align='center' style='height:{h}px;font-size:0'>{bar if v > 0 else '&nbsp;'}</td></tr>"
                f"<tr><td class='sbl' height='1' bgcolor='{t.BORDER}' style='height:1px;background:{t.BORDER};font-size:0;line-height:0'>&nbsp;</td></tr>"
                f"<tr><td height='{h}' valign='top' align='center' style='height:{h}px;font-size:0'>{bar if v <= 0 else '&nbsp;'}</td></tr>"
                "</table></td>"
            )
        quiet = f"font-size:{t.TEXT_XS}px;color:{t.MUTED}"
        head = "".join(f"<td align='center' class='sbm' style='padding:0 0 4px;{quiet}'>{esc(l)}</td>" for l in labels)
        # your own days in green or red like their bars; the market's under those in grey, since it is only the yardstick
        you_row = "".join(f"<td align='center' class='{_tone_class(v)} sbday' style='padding:8px 0 0;font-size:15px;font-weight:600;color:{tone_color(v)};"
                          f"font-variant-numeric:tabular-nums;white-space:nowrap'>{esc(pct(v))}</td>" for v in yours)
        mkt_row = ""
        if market and len(market) == len(labels):
            mkt_row = (
                f"<tr><td class='sbm' style='padding:5px 0 0;{quiet};white-space:nowrap'>S&amp;P 500</td>"
                + "".join(
                    f"<td align='center' class='sbm' style='padding:5px 0 0;{quiet};font-variant-numeric:tabular-nums;white-space:nowrap'>{esc(pct(v))}</td>"
                    for v in market
                )
                + "</tr>"
            )
        self.parts.append(
            "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='margin:18px 0 0'>"
            f"<tr><td width='60' style='width:60px'>&nbsp;</td>{head}</tr>"
            f"<tr><td>&nbsp;</td>{''.join(cols)}</tr>"
            f"<tr><td class='sbi' style='padding:8px 0 0;font-size:{t.TEXT_SM}px;font-weight:600;color:{t.INK};white-space:nowrap'>Yours</td>{you_row}</tr>"
            f"{mkt_row}</table>"
        )
        self.text.append("  " + "  ".join(f"{l} {pct(v)}" for l, v in zip(labels, yours)))
        if market and len(market) == len(labels):
            self.text.append("  S&P 500: " + "  ".join(f"{l} {pct(v)}" for l, v in zip(labels, market)))
        return self

    def html_body(self) -> str:
        return "".join(self.parts)

    def text_body(self) -> str:
        return "\n".join(self.text).strip()


def _without_repeats(c: Card) -> Card:
    call, digits = c.call, c.digits
    if c.price is not None and (m := re.search(r" (?:under|over) (\$[\d,]+(?:\.\d+)?)$", call)) and m.group(1) == money(c.price):
        call = call[: m.start()]
    lines = {k: getattr(c, k) for k in ("line", "why", "meta", "fallback")}
    shown = card_figures(Card(**{**c.__dict__, "call": call}))
    lines = {k: new_facts(v, shown) for k, v in lines.items()}
    if c.price is not None and digits is None:
        # $1,410.60 beside a $1,411.20 level, never $1,411 beside it (money_pair, for a card)
        near = {v for kind, v in figures(" ".join([call, *lines.values()])) if kind == "$"}
        if any(money(v) == money(c.price) and v != round(c.price, 2) for v in near):
            digits = 2
    return Card(**{**c.__dict__, "call": call, "digits": digits, **lines})


# "Reports today after the close", but "Reports Monday, Jan 4 before the open"
_SOON = {"Today", "Tomorrow"}


def _heading_html(value: str, aside: str | None) -> str:
    aside_html = (
        f"<td class='sbm' align='right' valign='bottom' style='padding-left:12px;font-size:{t.TEXT_XS}px;line-height:1.5;"
        f"color:{t.MUTED};white-space:nowrap'>{esc(aside)}</td>"
        if aside
        else ""
    )
    return (
        "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='margin:34px 0 8px'><tr>"
        f"<td class='sbi sbh2' valign='bottom' style='font-size:18px;line-height:1.3;font-weight:600;letter-spacing:-0.02em;color:{t.INK}'>{esc(value)}</td>"
        f"{aside_html}</tr></table>"
    )


def _split_call(call: str) -> tuple[str, str]:
    """A call as its word and what qualifies it: "Keep → Sell some" is ("Sell some", "was Keep"), and
    "Buy more under $142.07" is ("Buy more", "under $142.07")."""
    if "→" in call:
        before, after = (x.strip() for x in call.split("→", 1))
        return after, f"was {before}"
    m = re.match(r"(.+?) ((?:under|over) \$.+)$", call)
    return (m.group(1), m.group(2)) if m else (call, "")


def _call_tone(word: str) -> tuple[str, str]:
    """(colour, class) of a call word: green to buy more, red to sell some, ink for anything else. A strategy's Bought
    and Sold read the same way."""
    return {BUY: (t.UP, "sbu"), "Bought": (t.UP, "sbu"), SELL: (t.DOWN, "sbd"), "Sold": (t.DOWN, "sbd")}.get(word, (t.INK, "sbi"))


def _chip(call: str) -> str:
    """Our call as the app's chip (callFill in components/oa/kit/cells.tsx): green to buy more, red to sell some, a plain
    hairline box for Keep. The border is always there, so the three are one height."""
    word = _split_call(call)[0]
    fill, edge, color, cls = {
        BUY: (t.UP_WASH, t.UP_WASH, t.UP, "sbpu sbou"),
        SELL: (t.DOWN_WASH, t.DOWN_WASH, t.DOWN, "sbpd sbod"),
    }.get(word, ("transparent", t.BORDER, t.BODY, "sbt sbo"))
    return (
        f"<span class='{cls}' style='display:inline-block;padding:1px 7px;border:1px solid {edge};border-radius:6px;background:{fill};color:{color};"
        f"font-size:{t.TEXT_XS}px;font-weight:500;line-height:1.4;white-space:nowrap'>{esc(call)}</span>"
    )


def _move(c: Card, day: str = "") -> str:
    """The move where it is context: small, in green or red, with its period unless the heading already said it."""
    if c.move is None:
        return ""
    period = "" if c.period == day else c.period
    return (f"<span class='{_tone_class(c.move)}' style='color:{tone_color(c.move)};white-space:nowrap'>{esc(pct(c.move))}</span>"
            + (f" {esc(period)}" if period else ""))


def _logo(ticker: str, size: int) -> str:
    return (
        f"<img src='{esc(logo_src(ticker))}' width='{size}' height='{size}' alt='{esc(ticker)}' style='display:block;width:{size}px;"
        f"height:{size}px;border-radius:{size // 2}px;background:#ffffff;box-shadow:0 0 0 1px {t.DIVIDER};font-size:{t.TEXT_XS}px' />"
    )


def _ticker(c: Card, size: int) -> str:
    style = f"font-size:{size}px;line-height:1.3;font-weight:600;letter-spacing:-0.01em;color:{t.INK}"
    if not c.link:
        return f"<span class='sbi' style='{style}'>{esc(c.ticker)}</span>"
    return f"<a href='{esc(stock_url(c.ticker))}' class='sbi' style='{style};text-decoration:none'>{esc(c.ticker)}</a>"


def _quiet(text: str) -> str:
    return _quiet_html(esc(text))


def _quiet_html(inner: str) -> str:
    return (f"<div class='sbm' style='font-size:{t.TEXT_XS}px;line-height:1.45;font-weight:400;color:{t.MUTED};"
            f"font-variant-numeric:tabular-nums;white-space:nowrap'>{inner}</div>") if inner else ""


def _lead_words(c: Card) -> tuple[str, str, str, str]:
    """The one thing the card is about: (words, colour, class, what qualifies it)."""
    role = c.role()
    if role == "when" and c.when:
        return c.when[0], t.INK, "sbi", c.when[1]
    if role == "call" and c.call:
        word, rest = _split_call(c.call)
        color, cls = _call_tone(word)
        return word, color, cls, rest
    if role == "price" and c.price is not None:
        return money(c.price, digits=c.digits), t.INK, "sbi", ""
    if role == "move" and c.move is not None:
        return pct(c.move), tone_color(c.move), _tone_class(c.move), c.period
    return "", t.INK, "sbi", ""


def _quote(c: Card, day: str = "") -> str:
    """The price with its smaller move under it, for a card whose point is something else."""
    price = (f"<div class='sbi' style='font-size:15px;line-height:1.4;font-weight:500;color:{t.INK};font-variant-numeric:tabular-nums;"
             f"white-space:nowrap'>{esc(money(c.price, digits=c.digits))}</div>") if c.price is not None else ""
    return price + _quiet_html(_move(c, day))


def _row_html(c: Card, *, first: bool, day: str = "") -> str:
    """A flat row: logo, then the ticker with the company and the one line under it, then the figure or word the row is
    about on the right with the price quiet under it."""
    role = c.role()
    words, color, cls, rest = _lead_words(c)
    edge = "" if first else f"border-top:1px solid {t.DIVIDER};"
    pad = "14px"
    if words:
        size = 18 if role in ("move", "price") else 16
        right = (f"<div class='{cls}' style='font-size:{size}px;line-height:1.35;font-weight:600;letter-spacing:-0.01em;color:{color};"
                 f"font-variant-numeric:tabular-nums;white-space:nowrap'>{esc(words)}</div>")
        if role == "move":
            right += _quiet(money(c.price, digits=c.digits) if c.price is not None else "") + _quiet("" if rest == day else rest)
        else:
            right += _quiet(rest)
    else:
        right = _quote(c, day)
    # the call sits beside the ticker as a chip unless it is what the row is about
    chip = f"&nbsp; {_chip(c.call)}" if c.call and role != "call" else ""
    under = [esc(short_name(c.name, c.ticker))]
    if role in ("call", "when", "price"):
        # the price and its move are context here: one quiet line with the company
        under += [esc(money(c.price, digits=c.digits)) if c.price is not None and role != "price" else "", _move(c, day)]
    under.append(esc(c.tag))
    company, facts = under[0], [x for x in under[1:] if x]
    under_html = " &middot; ".join(f"<span style='white-space:nowrap'>{x}</span>" for x in facts)
    if company:
        # on a phone the company takes its own line, so a wrapped line never ends on a dot
        dot = "<span class='sbdot'> &middot; </span>" if facts else ""
        under_html = f"<span class='sbco' style='white-space:nowrap'>{company}</span>{dot}{under_html}"
    under_html = (f"<div class='sbm' style='font-size:{t.TEXT_XS}px;line-height:1.5;color:{t.MUTED};font-variant-numeric:tabular-nums'>{under_html}</div>"
                  if under_html else "")
    strong = role == "line"
    line = (f"<div class='{'sbi' if strong else 'sbt'}' style='margin-top:3px;font-size:{15 if strong else t.TEXT_SM}px;line-height:1.45;"
            f"font-weight:{500 if strong else 400};color:{t.INK if strong else t.BODY}'>{said_moves(c.line)}</div>") if c.line else ""
    return (
        f"<tr class='sbrow'><td class='sbe' width='50' valign='top' style='{edge}width:50px;padding:{pad} 0'>{_logo(c.ticker, 36)}</td>"
        f"<td class='sbe' valign='top' style='{edge}padding:{pad} 0'>{_ticker(c, t.TEXT_MD)}{chip}{under_html}{line}</td>"
        f"<td class='sbe' align='right' valign='top' style='{edge}padding:{pad} 0 {pad} 14px'>{right}</td></tr>"
    )


def _lead_html(c: Card) -> str:
    """The email's lead stock: who it is and its quiet price, its figure at full size, the chart of the stretch the
    figure describes, the one line, and our call."""
    role = c.role()
    words, color, cls, rest = _lead_words(c)
    name = short_name(c.name, c.ticker, limit=30)
    title = (
        f"<div>{_ticker(c, 17)}</div>"
        + (f"<div class='sbm' style='font-size:{t.TEXT_SM}px;line-height:1.4;color:{t.MUTED}'>{esc(name)}</div>" if name else "")
    )
    if role == "move":
        quote = (f"<div class='sbi' style='font-size:17px;line-height:1.3;font-weight:500;color:{t.INK};font-variant-numeric:tabular-nums;"
                 f"white-space:nowrap'>{esc(money(c.price, digits=c.digits))}</div>") if c.price is not None else ""
    elif role == "price":
        quote = ""
    else:
        quote = _quote(c)
    parts = [
        "<table role='presentation' width='100%' cellpadding='0' cellspacing='0'><tr>"
        f"<td width='54' valign='middle' style='width:54px'>{_logo(c.ticker, 42)}</td><td valign='middle'>{title}</td>"
        f"<td align='right' valign='middle' style='padding-left:12px'>{quote}</td></tr></table>"
    ]
    if words:
        size = 46 if role in ("move", "price") else 34
        # under the figure: what it covers and how unusual it is, or the move beside a price
        if role == "price" and c.move is not None:
            sub = f"{figure(pct(c.move), c.move, size=15)} {esc(c.period)}"
        else:
            sub = esc(", ".join(x for x in (rest, c.tag) if x))
        parts.append(
            f"<div class='{cls} sbfig' style='margin:18px 0 0;font-size:{size}px;line-height:1.05;font-weight:600;letter-spacing:-0.045em;"
            f"color:{color};font-variant-numeric:tabular-nums'>{esc(words)}</div>"
            + (f"<div class='sbm' style='margin:6px 0 0;font-size:15px;line-height:1.4;color:{t.MUTED}'>{sub}</div>" if sub else "")
        )
    if c.trend is not None:
        parts.append(_trend_html(c.trend, c.move))
    if c.line:
        size = 20 if role == "line" else 17
        parts.append(f"<div class='sbi' style='margin:16px 0 0;font-size:{size}px;line-height:1.4;font-weight:500;letter-spacing:-0.01em;color:{t.INK}'>{said_moves(c.line)}</div>")
    if c.call and role != "call":
        word, level = _split_call(c.call)
        call_color, call_cls = _call_tone(word)
        parts.append(
            "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='margin:18px 0 0'><tr>"
            f"<td class='sbm sbe' style='border-top:1px solid {t.DIVIDER};padding:14px 0 0;font-size:15px;line-height:1.4;color:{t.MUTED}'>Our call</td>"
            f"<td class='{call_cls} sbe' align='right' style='border-top:1px solid {t.DIVIDER};padding:14px 0 0;font-size:15px;line-height:1.4;font-weight:600;color:{call_color}'>"
            f"{esc(word)}" + (f"<span class='sbm' style='font-weight:400;color:{t.MUTED}'> {esc(level)}</span>" if level else "") + "</td></tr></table>"
        )
    return (
        "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' class='sbc' "
        f"style='margin:6px 0 0;border:1px solid {t.BORDER};border-radius:{t.RADIUS}px;border-collapse:separate;background:{t.CARD}'>"
        f"<tr><td class='sblead' style='padding:20px 22px 20px'>{''.join(parts)}</td></tr></table>"
    )


TREND_HEIGHT = 72


def _trend_html(tr: Trend, move: float | None) -> str:
    """The closes as a stepped line over a soft fill, one table cell per session, so it draws in every client with no
    image to load. Each step's riser joins it to the close before. The stretch the figure covers is in its colour."""
    low, high = min(tr.closes), max(tr.closes)
    heights = [6 + round((c - low) / (high - low) * (TREND_HEIGHT - 8)) for c in tr.closes]
    marked = len(heights) - tr.mark
    shown = round(move or 0, 1)  # a move that prints as 0.0% is neither
    cells = []
    for i in range(1, len(heights)):
        a, b = heights[i - 1], heights[i]
        top = max(a, b, min(a, b) + 2)
        stroke = max(2, abs(a - b))
        fill = top - stroke
        if i >= marked and shown:
            line, wash, lc, wc = (t.LINE_UP, t.UP_WASH, "sblu", "sbpu") if shown > 0 else (t.LINE_DOWN, t.DOWN_WASH, "sbld", "sbpd")
        else:
            line, wash, lc, wc = t.LINE, t.WELL, "sbln", "sbw"
        cells.append(
            f"<td valign='bottom'><div class='{lc}' style='height:{stroke}px;line-height:{stroke}px;background:{line};font-size:0;mso-line-height-rule:exactly'>&nbsp;</div>"
            f"<div class='{wc}' style='height:{fill}px;line-height:{fill}px;background:{wash};font-size:0;mso-line-height-rule:exactly'>&nbsp;</div></td>"
        )
    label = f"font-size:{t.TEXT_XS}px;line-height:1.4;color:{t.MUTED}"
    return (
        f"<table role='img' aria-label='Price from {esc(tr.start)} to {esc(tr.end.lower() if tr.end in ('Today', 'Yesterday') else tr.end)}' width='100%' cellpadding='0' cellspacing='0' "
        f"style='margin:16px 0 0;table-layout:fixed;font-size:0;line-height:0;mso-line-height-rule:exactly'><tr>{''.join(cells)}</tr></table>"
        "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='margin:6px 0 0'><tr>"
        f"<td class='sbm' style='{label}'>{esc(tr.start)}</td><td class='sbm' align='right' style='{label}'>{esc(tr.end)}</td></tr></table>"
    )


def short_name(name: str, ticker: str = "", limit: int = 24) -> str:
    """"Space Exploration Technologies Corp." -> "Space Exploration": whole words that fit beside a price on a
    phone, never cut mid-word, and nothing when it only repeats the ticker."""
    n = _short_name(name)
    if not n or n.upper() == ticker.upper():
        return ""
    if len(n) > limit:
        cut = n[:limit].rsplit(" ", 1)[0].rstrip(",&-")
        n = cut if len(cut) >= 4 else n[:limit]
    return n


def _short_name(name: str) -> str:
    n = html.unescape(str(name or "")).strip()
    for suffix in (", Inc.", " Inc.", " Inc", " Corporation", " Corp.", " Corp", " Holdings", " Ltd.", " plc", " N.V."):
        if n.endswith(suffix):
            n = n[: -len(suffix)]
    return n[:40]


# --------------------------------------------------------------------- shell

# zero-width filler after the preheader, so clients don't pull body text into the inbox preview
PREHEADER_PAD = "&#8199;&#65279;&#847;" * 60

CATEGORY_REASON = {
    "daily": "You get this on trading days when something happens in the stocks you track.",
    "weekly": "You get this memo every Saturday.",
    "alerts": "You get this because you set up alerts on stocksbrew.",
    "product": "You get this because you have a stocksbrew account.",
}


def settings_url() -> str:
    # the account page has no tabs; #notifications is the Emails section
    return app_url("/profile") + "#notifications"


def plan_url() -> str:
    return app_url("/profile") + "#plan"


def unsubscribe_url(category: str, token: str | None = None) -> str:
    return app_url("/email/unsubscribe", c=category, t=token or "")


_DARK_CSS = f"""
  @media (prefers-color-scheme: dark) {{
    .sbp, .sbp-bg {{ background:{t.D_PAGE} !important; }}
    .sbc {{ background:{t.D_CARD} !important; border-color:{t.D_BORDER} !important; }}
    .sbe, .sbo {{ border-color:{t.D_BORDER} !important; }}
    .sbmark {{ background:{t.D_INK} !important; }}
    .sbw {{ background:{t.D_WELL} !important; }}
    .sbi {{ color:{t.D_INK} !important; }}
    .sbt {{ color:{t.D_BODY} !important; }}
    .sbm {{ color:{t.D_MUTED} !important; }}
    .sbk {{ color:{t.D_COPPER} !important; }}
    .sbu {{ color:{t.D_UP} !important; }}
    .sbd {{ color:{t.D_DOWN} !important; }}
    .sbl {{ background:{t.D_BORDER} !important; }}
    .sba {{ background:{t.D_ACTION} !important; }}
    .sbaf {{ color:{t.D_ACTION_FG} !important; }}
    .sbln {{ background:{t.D_LINE} !important; }}
    .sblu {{ background:{t.D_LINE_UP} !important; }}
    .sbld {{ background:{t.D_LINE_DOWN} !important; }}
    .sbpu {{ background:{t.D_UP_WASH} !important; color:{t.D_UP} !important; }}
    .sbpd {{ background:{t.D_DOWN_WASH} !important; color:{t.D_DOWN} !important; }}
    .sbou {{ border-color:{t.D_UP_WASH} !important; }}
    .sbod {{ border-color:{t.D_DOWN_WASH} !important; }}
    .sbpk {{ background:{t.D_WELL} !important; color:{t.D_BODY} !important; }}
  }}"""


def render(
    doc: Doc,
    *,
    kind: str,
    category: str,
    subject: str,
    preheader: str,
    unsubscribe_token: str | None = None,
    meta: dict | None = None,
    reason: str | None = None,
    dateline: str = "",
    stop_url: str | None = None,
    footer_link: tuple[str, str] | None = None,
) -> Email:
    """Wrap a doc in the shell. ``reason`` replaces the category's "why you get this" line.

    ``dateline`` sits beside the logo (the date the email is about), so no small label
    has to sit above the headline.

    ``stop_url``: for an address with no account (backend/mail/subscribers.py), whose footer has no "Email settings"
    (there is no account to open), only its own signed stop link.

    ``footer_link`` (label, url): one quiet text link in the footer, before the stop link, for a second thing the
    email offers without a second button.
    """
    reason = reason or CATEGORY_REASON.get(category, CATEGORY_REASON["product"])
    unsub = stop_url or unsubscribe_url(category, unsubscribe_token)
    label = "this email" if stop_url else {"daily": "the daily brief", "weekly": "the weekly memo", "alerts": "alert emails"}.get(category, "these emails")
    small = f"margin:0 0 6px;font-size:{t.TEXT_XS}px;line-height:1.6;color:{t.MUTED}"
    settings_html = "" if stop_url else (
        f"<a class='sbm' href='{esc(settings_url())}' style='color:{t.MUTED};text-decoration:underline'>Email settings</a> &middot; ")
    if footer_link:
        settings_html = (f"<a class='sbm' href='{esc(footer_link[1])}' style='color:{t.MUTED};text-decoration:underline'>"
                         f"{esc(footer_link[0])}</a> &middot; ") + settings_html
    footer_html = (
        f"<p class='sbm' style='{small}'>{esc(reason)} "
        f"{settings_html}<a class='sbm' href='{esc(unsub)}' style='color:{t.MUTED};text-decoration:underline'>Stop {esc(label)}</a></p>"
        f"<p class='sbm' style='{small}'>Research to help you decide, not investment advice.<br />stocksbrew &middot; "
        f"<a class='sbm' href='mailto:{esc(CONTACT_EMAIL)}' style='color:{t.MUTED};text-decoration:underline'>{esc(CONTACT_EMAIL)}</a>"
        + (f" &middot; {esc(POSTAL_ADDRESS)}" if POSTAL_ADDRESS else "")
        + "</p>"
    )
    mark = f"{APP_URL}/email/mark.png"
    date_html = (
        f"<td align='right' valign='middle' class='sbm sbe' style='padding:0 0 18px;border-bottom:1px solid {t.DIVIDER};font-family:{t.FONT};font-size:{t.TEXT_XS}px;color:{t.MUTED};white-space:nowrap'>{esc(dateline)}</td>"
        if dateline else ""
    )
    page = f"""<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta name="color-scheme" content="light dark" />
<meta name="supported-color-schemes" content="light dark" />
<title>{esc(subject)}</title>
<!--[if mso]><style>* {{ font-family:Arial,sans-serif !important; }}</style><![endif]-->
<style>
  @font-face {{ font-family:Geist; src:url({APP_URL}{t.FONT_FILE}) format('woff2'); font-weight:100 900; font-style:normal; }}
</style>
<style>
  body {{ margin:0; padding:0; -webkit-text-size-adjust:100%; }}
  a {{ color:{t.COPPER}; }}
  @media only screen and (max-width:620px) {{
    .sb-pad {{ padding-left:20px !important; padding-right:20px !important; }}
    .sbh1 {{ font-size:27px !important; }}
    .sblead {{ padding:18px 18px !important; }}
    .sbbtn {{ width:100% !important; }}
    .sbh2 {{ font-size:17px !important; }}
    .sbco {{ display:block !important; }}
    .sbdot {{ display:none !important; }}
    .sbday {{ font-size:14px !important; }}
  }}{_DARK_CSS}
</style>
</head>
<body class="sbp" style="margin:0;padding:0;background:{t.PAGE};font-family:{t.FONT};color:{t.BODY}">
<div style="display:none;font-size:0;line-height:0;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;color:{t.PAGE}">{esc(preheader)}{PREHEADER_PAD}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="sbp-bg" bgcolor="{t.PAGE}" style="background:{t.PAGE}">
<tr><td align="center" style="padding:0">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:{t.WIDTH}px">
    <tr><td class="sb-pad" style="padding:22px 24px 0">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td class="sbe" valign="middle" style="padding:0 0 18px;border-bottom:1px solid {t.DIVIDER}"><a href="{esc(app_url('/'))}" style="text-decoration:none">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td width="32" valign="middle"><img class="sbmark" src="{esc(mark)}" width="22" height="22" alt="" style="display:block;width:22px;height:22px;padding:2px;border-radius:7px" /></td>
          <td valign="middle" class="sbi" style="font-family:{t.FONT};font-size:18px;font-weight:600;letter-spacing:-0.03em;color:{t.INK}">stocksbrew</td>
        </tr></table></a></td>
        {date_html}
      </tr></table>
    </td></tr>
    <tr><td class="sb-pad" style="padding:28px 24px 34px;font-family:{t.FONT}">{doc.html_body()}</td></tr>
    <tr><td class="sb-pad" style="padding:0 24px 28px;font-family:{t.FONT}">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="sbe" style="border-top:1px solid {t.DIVIDER};padding:18px 0 0">{footer_html}</td></tr></table>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>"""
    text = (
        (f"{dateline}\n\n" if dateline else "")
        + f"{doc.text_body()}\n\n--\n{reason}\n" + (f"{footer_link[0]}: {footer_link[1]}\n" if footer_link else "")
        + ("" if stop_url else f"Email settings: {settings_url()}\n")
        + f"Stop {label}: {unsub}\nResearch to help you decide, not investment advice. stocksbrew · {CONTACT_EMAIL}"
        + (f"\n{POSTAL_ADDRESS}" if POSTAL_ADDRESS else "")
    )
    return Email(kind=kind, category=category, subject=subject, preheader=preheader, html=page, text=text, meta=meta or {})
