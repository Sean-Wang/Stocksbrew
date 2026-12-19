"""One plain line per stock saying what happened in its news today.

The News page used to show one raw headline per stock, picked by rule and cut to fit. That often missed the point: the
reason sat in the half that was cut ("Intel stocks fall 4.31%" without "as GF Securities cuts its target"), the
picked story was an opinion piece while the real news was elsewhere, or the headline was bait. This job reads each
stock's stored headlines from the last day, with its latest move, and asks a model for one short sentence a person
would say: what happened and, when the headlines say so, why. It writes ``tm_agent_news_story/{TICKER}``:

- ``line``: the sentence (at most ~18 words), or no doc at all when the model could not say one from the headlines.
- ``cites``: the headlines it was written from (id, title, url, source, time), newest first. The page shows the line
  only while at least one of them is still in its own window, so a line never outlives its stories.
- ``pct`` / ``quote_day``: the move the model was given, so a reader can see what it knew.

Guard rails, in code rather than trust: every figure in the line must appear in a cited headline or excerpt (the move
is printed beside the line, so it is not repeated); a word for the move must point the same way as the move; the line
must name its company, cite at least one headline and keep to 15 words; banned phrases and lines about the coverage
("Commentary pits…") are dropped. Then a second, strict model read checks every claim and every cause in the line
against its cited sources. A line that still fails after one retry is cleared (``line: null``), so the page falls
back to a headline rather than keep an old line beside a new move.

A stock is written when it has at least two distinct stories in the window, or one and is followed by someone, or
one and moved 4% or more. Each stock is rewritten only when its set of headlines changes, or its move changes
direction or crosses 3%, and at most once every ``REFRESH_MINUTES``.

Spend is capped: every call's token usage is costed and added to the day's total (US Eastern day) in the meta doc,
and once it reaches ``DAILY_BUDGET_USD`` (``NEWS_STORY_DAILY_USD`` overrides) no more batches run until the next day.
Followed stocks come first, so they keep fresh lines when the cap bites. The owner's target is under $5 a month.

Run: ``python3 -m backend.agentdata.news_story`` (needs ``ANTHROPIC_API_KEY`` and ``anthropic``; without either it
reports "skipped"). ``NEWS_STORY_MODEL`` overrides the model (default Claude Haiku 5.5, as the tone labeller).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Iterable
from zoneinfo import ZoneInfo

from .feeds_common import iso_now, query, utc_now
from .store import DocStore

SOURCE = "tm_agent_news"
TONES = "tm_agent_news_tone"
COLLECTION = "tm_agent_news_story"
META_PATH = "tm_agent_news_story_meta/US"
METHOD = "news_story_v2"
DEFAULT_MODEL = "claude-haiku-5-5"
WINDOW_HOURS = 24
REFRESH_MINUTES = 120
DAILY_BUDGET_USD = 0.15
# $ per million tokens in and out (prompts under 100K, which every batch is). An unknown model is costed as the
# priciest one we would plausibly run, so the daily cap still holds if NEWS_STORY_MODEL points elsewhere.
PRICES = {"claude-haiku-5-5": (0.10, 0.50)}  # same rates as lib/research/write.ts
UNKNOWN_PRICE = (4.00, 20.00)
BATCH = 10
MAX_HEADLINES = 14
MAX_STOCKS = 260
MAX_WORDS = 15
ET = ZoneInfo("America/New_York")

SYSTEM = """You write one line per stock for a stock news app, saying what happened to the company today.

For each stock you get its name, its latest daily move with the day it is for, and today's headlines about it
(newest first, numbered, with an excerpt and a tone label). Write ONE sentence a person would say to a friend:

- Lead with the biggest real event: earnings, guidance, a deal, an upgrade or downgrade, a target cut, a lawsuit, a
  product, a delay. Opinion pieces, predictions, listicles ("3 stocks to buy"), "should you buy" and "is it a buy"
  articles are not events: use them only when nothing else happened, and then say what people are arguing about.
- Say the news, not the price: the app prints the move right beside your line. Mention the move only when a
  headline says why the stock moved, and then say it with the cause ("fell after earnings as NAND prices slid").
  Never repeat the percentage. Never write "rose while" or "fell while".
- The given move is the truth: never say the stock rose when the move is down, or fell when it is up, even if a
  headline describes an earlier slide.
- Never claim a cause the headlines do not state. When a headline does not say what a figure measures ("Micron's
  $63.6 billion parade"), leave the figure out.
- Only this company's own news counts. A story about another company that merely names this one (its alumni, a peer,
  a supplier's results) is not news about this company.
- Two strong points that pull different ways may share the line, joined with "but".
- An analyst firm's call on another company (Morgan Stanley's target on Rocket Lab) is news about that other
  company: under the firm's own ticker, return line null unless there is news about the firm itself.
- Only what these headlines report as new. An old quarter or event a headline looks back on is not today's news.
- Banned: "investors weighed", "shrugged off", "amid", "concerns mount", "in focus". Never open with "Commentary",
  "Articles", "Comparisons", "Coverage" or "Critics": say what happened, or what the company did.
- Facts only from the headlines and excerpts. No number that is not in them.
- Plain words, past tense for what happened, at most 15 words. No ticker symbols, no "investors are", no hype, no
  em dashes, no quote marks, no trailing full stop. Name the company, by its short name (Micron, not Micron
  Technology Inc), ideally first.
- cites: the numbers of the headlines your line rests on, most important first.
- If the headlines say nothing about this company (it is only named in passing) or are all ads and notices, return
  line null.

Write nothing except the JSON."""

SCHEMA = {
    "type": "object",
    "properties": {
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "ticker": {"type": "string"},
                    "line": {"anyOf": [{"type": "string"}, {"type": "null"}]},
                    "cites": {"type": "array", "items": {"type": "integer"}},
                },
                "required": ["ticker", "line", "cites"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["items"],
    "additionalProperties": False,
}


def title_key(title: str) -> str:
    """The same headline from two feeds, whatever its casing and punctuation."""
    return re.sub(r"[^a-z0-9]+", " ", (title or "").lower()).strip()


def parse_time(value: Any) -> datetime | None:
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        at = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError:
        return None
    return at if at.tzinfo else at.replace(tzinfo=timezone.utc)


def et_stamp(at: datetime) -> str:
    local = at.astimezone(ET)
    return local.strftime("%a %b %-d %-I:%M %p")


def group_stories(headlines: Iterable[dict[str, Any]], since: datetime) -> dict[str, list[dict[str, Any]]]:
    """Distinct stories per ticker published since ``since``, newest first (one copy of each headline)."""
    rows = []
    for row in headlines:
        at = parse_time(row.get("published_at"))
        if at is None or at < since or not row.get("title") or not row.get("stock_tickers"):
            continue
        rows.append((at, row))
    rows.sort(key=lambda pair: pair[0], reverse=True)
    out: dict[str, list[dict[str, Any]]] = {}
    seen: dict[str, set[str]] = {}
    for at, row in rows:
        key = title_key(row["title"])
        if not key:
            continue
        for ticker in row.get("stock_tickers") or []:
            ticker = str(ticker).upper()
            if key in seen.setdefault(ticker, set()):
                continue
            seen[ticker].add(key)
            out.setdefault(ticker, []).append({**row, "_at": at})
    return out


def pick_tickers(stories: dict[str, list[dict[str, Any]]], tracked: set[str], moves: dict[str, float | None]) -> list[str]:
    """The stocks worth a line, most covered first, capped at ``MAX_STOCKS``."""
    chosen = []
    for ticker, items in stories.items():
        pct = moves.get(ticker)
        big = pct is not None and abs(pct) >= 4
        if len(items) >= 2 or ticker in tracked or big:
            chosen.append(ticker)
    chosen.sort(key=lambda t: (t not in tracked, -len(stories[t]), t))
    return chosen[:MAX_STOCKS]


def tracked_tickers(rows: Iterable[tuple[str, dict[str, Any]]]) -> set[str]:
    """US tickers someone follows. Most ``tm_tracked_instruments`` docs carry only ``instrument_id`` ("US_AAPL"), not
    ``ticker``, so the ticker is read from that (as backend/agentdata/extended_hours.py does)."""
    out: set[str] = set()
    for _path, data in rows:
        if not isinstance(data.get("tracked_count"), (int, float)) or data["tracked_count"] <= 0:
            continue
        iid = str(data.get("instrument_id") or "").upper()
        ticker = str(data.get("ticker") or (iid[3:] if iid.startswith("US_") else "")).strip().upper()
        if ticker:
            out.add(ticker)
    return out


def move_bucket(pct: float | None) -> list[int] | None:
    """What a line can say about the move: its direction, and whether it is big. The line never prints the figure, so
    a move drifting from +1.2% to +1.4% is no reason to write it again (and reword it on the page every hour)."""
    if pct is None:
        return None
    direction = 1 if pct > 0.3 else -1 if pct < -0.3 else 0
    return [direction, int(abs(pct) >= 3)]


def input_hash(items: list[dict[str, Any]], pct: float | None) -> str:
    ids = sorted(str(item.get("id")) for item in items)
    blob = json.dumps({"ids": ids, "move": move_bucket(pct)})
    return hashlib.sha1(blob.encode()).hexdigest()[:16]


def build_prompt(batch: list[dict[str, Any]]) -> str:
    lines: list[str] = []
    for stock in batch:
        move = stock.get("pct")
        move_text = (
            f"{move:+.1f}% on {stock['quote_day']}" + (f", last price ${stock['price']:.2f}" if stock.get("price") else "")
            if move is not None and stock.get("quote_day")
            else "unknown"
        )
        lines.append(f"## {stock['ticker']} ({stock['name']})")
        lines.append(f"Move: {move_text}")
        for n, item in enumerate(stock["items"], start=1):
            excerpt = " ".join(str(item.get("summary") or "").split())[:200]
            tone = stock["tones"].get(str(item.get("id"))) or "unread"
            text = f"{n}. [{et_stamp(item['_at'])} ET, {item.get('source_name') or 'unknown'}, {tone}] {item['title'].strip()}"
            if excerpt:
                text += f" | {excerpt}"
            lines.append(text)
        lines.append("")
    return "\n".join(lines).strip()


# A figure, not a label: digits stuck to letters ("Q3", "FY2027", "R2") name something, they don't measure it, so they
# neither allow nor need a figure ("rose 3%" is not backed by "Q3").
NUMBER = re.compile(r"(?<![A-Za-z\d.])\d+(?:[.,]\d+)*(?![A-Za-z])")


def figures(text: str) -> set[str]:
    """The figures in a text, normalised ("1,200" and "1200" match; "4.31" stays as is; a decimal the source spaced
    out, "$63. 61 billion", is read as 63.61)."""
    joined = re.sub(r"(\d)\. (\d)", r"\1.\2", text or "")
    return {match.replace(",", "") for match in NUMBER.findall(joined)}


def clean_line(raw: Any) -> str | None:
    if not isinstance(raw, str):
        return None
    text = " ".join(raw.split()).strip()
    text = text.replace("—", ", ").replace("–", "-").replace(" ,", ",")
    text = " ".join(re.sub(r"\s+,", ",", text).split()).strip(" \"'“”")
    text = re.sub(r"[.]+$", "", text).strip()
    if not text:
        return None
    words = text.split()
    if len(words) > MAX_WORDS + 1 or len(words) < 4:
        return None
    return text[0].upper() + text[1:]


def check_line(line: str, cited: list[dict[str, Any]]) -> bool:
    """Every figure in the line comes from a cited headline or excerpt. The move itself is not allowed: the card prints
    it beside the line, so a line repeating it says it twice (a headline that names it still lets it through)."""
    allowed: set[str] = set()
    for item in cited:
        allowed |= figures(f"{item.get('title') or ''} {item.get('summary') or ''}")
    for figure in figures(line):
        if figure in allowed:
            continue
        # "6%" from "6.2%", or "40%" from "nearly 40%": a whole-number rounding of an allowed figure ("4.30" and
        # "4.3" are the same figure).
        try:
            value = float(figure)
        except ValueError:
            return False
        if not any(_close(value, other) for other in allowed):
            return False
    return True


def _close(value: float, other: str) -> bool:
    try:
        return float(other) == value or (abs(float(other) - value) < 0.51 and float(other) != 0 and value == round(value))
    except ValueError:
        return False


UP = r"rose|rises|gained|gains|jumped|jumps|soared|soars|climbed|climbs|rallied|rallies|surged|surges|rebounded|popped|spiked|hit a record|edged up|ticked up|advanced"
DOWN = r"fell|falls|slipped|slips|dropped|drops|sank|sinks|slid|slides|tumbled|tumbles|plunged|plunges|declined|declines|sagged|edged down|ticked down|retreated|slumped"
MOVE_WORD = re.compile(rf"\b(?:(?P<up>{UP})|(?P<down>{DOWN}))\b", re.I)


BANNED = re.compile(r"\b(?:amid|investors weighed|shrugged off|concerns mount|in focus|rose while|fell while|gained while)\b", re.I)
# Lines about the coverage instead of the company ("Commentary pits Vanguard's funds…", "Articles question…").
OPENER = re.compile(r"^(?:commentary|articles?|comparisons?|coverage|commentators?|critics|pundits|writers|opinion|analysis)\b", re.I)


def names_company(line: str, name: str, ticker: str) -> bool:
    """The line names its company: the first word of its short name ("Novo" for Novo Nordisk A/S), or the ticker."""
    words = [w for w in re.split(r"[^\w&.'-]+", name or "") if w and w.lower() != "the"]
    lowered = line.lower()
    if words and re.search(rf"(?<!\w){re.escape(words[0].lower())}(?!\w)", lowered):
        return True
    return bool(ticker) and re.search(rf"(?<![\w]){re.escape(ticker)}(?![\w])", line) is not None


def agrees_with_move(line: str, pct: float | None, name: str = "") -> bool:
    """The line's first word for the stock's move points the same way as the move (a 0.3% wobble either way is free)."""
    if pct is None or abs(pct) < 0.3:
        return True
    # Only a word for the move right after the company's name ("Intel slipped after…"): further in, "lost a case" or
    # "dropped a plan" is the news, not the price. The name itself is skipped, so "Advanced Micro Devices fell" is
    # read by "fell", not by "Advanced".
    words = line.split()
    name_words = name.split()
    bare = lambda word: re.sub(r"(?:['’]s?|,)$", "", word.lower())  # noqa: E731 - "Devices'" and "Micron's" match the name
    if name_words and [bare(w) for w in words[: len(name_words)]] == [bare(w) for w in name_words]:
        words = words[len(name_words) :]
        head = " ".join(words[:3])
    else:
        head = " ".join(words[:4])
    match = MOVE_WORD.search(head)
    if not match:
        return True
    return bool(match.group("up")) == (pct > 0)


PERCENT = re.compile(r"(?<![\d.])(\d+(?:\.\d+)?)\s?(?:%|percent\b)", re.I)
MOVED = re.compile(rf"\b(?:{UP}|{DOWN}|up|down|higher|lower)\b(?:\s+(?:by|about|nearly|almost|over|more than))?\s*$", re.I)


def repeats_move(line: str, pct: float | None) -> bool:
    """The line restates the day's move ("Darden is up 6%" beside +6.0%): the row already shows it (council, Dec 19).
    Only a figure told as the move counts, so "lifted its dividend 6%" on a +6.2% day stays."""
    if pct is None or abs(pct) < 1:
        return False
    return any(abs(float(m.group(1)) - abs(pct)) <= 0.5 and MOVED.search(line[: m.start()]) for m in PERCENT.finditer(line))


def parse_answer(payload: Any, batch: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Ticker -> {line, cites} for the answers that pass every check."""
    by_ticker = {stock["ticker"]: stock for stock in batch}
    out: dict[str, dict[str, Any]] = {}
    items = payload.get("items") if isinstance(payload, dict) else None
    for item in items if isinstance(items, list) else []:
        if not isinstance(item, dict):
            continue
        stock = by_ticker.get(str(item.get("ticker") or "").upper())
        if not stock:
            continue
        line = clean_line(item.get("line"))
        numbers = [n for n in item.get("cites") or [] if isinstance(n, int) and 1 <= n <= len(stock["items"])]
        cited = [stock["items"][n - 1] for n in dict.fromkeys(numbers)]
        if not line or not cited:
            continue
        if (
            not check_line(line, cited)
            or not agrees_with_move(line, stock.get("pct"), stock.get("name") or "")
            or repeats_move(line, stock.get("pct"))
            or BANNED.search(line)
            or OPENER.search(line)
            or not names_company(line, stock.get("name") or "", stock["ticker"])
        ):
            print(f"[news_story] {stock['ticker']}: dropped {line!r}", flush=True)
            continue
        out[stock["ticker"]] = {"line": line, "cited": cited}
    return out


def call_cost(model: str, usage: Any) -> tuple[float, int, int]:
    """(dollars, tokens in, tokens out) for one call's ``usage``; cache writes and reads at their usual multiples."""
    if usage is None:
        return 0.0, 0, 0
    count = lambda field: int(getattr(usage, field, 0) or 0)  # noqa: E731
    tokens_in = count("input_tokens") + count("cache_creation_input_tokens") + count("cache_read_input_tokens")
    tokens_out = count("output_tokens")
    billed_in = count("input_tokens") + 1.25 * count("cache_creation_input_tokens") + 0.1 * count("cache_read_input_tokens")
    price_in, price_out = PRICES.get(model, UNKNOWN_PRICE)
    return (billed_in * price_in + tokens_out * price_out) / 1_000_000, tokens_in, tokens_out


class Ledger:
    """The day's spend (US Eastern day), carried across runs in the meta doc's ``spend`` map."""

    def __init__(self, saved: Any, day: str, budget: float) -> None:
        same_day = isinstance(saved, dict) and saved.get("day") == day
        prior = saved if same_day else {}
        self.day = day
        self.budget = budget
        self.usd = float(prior.get("usd") or 0)
        self.tokens_in = int(prior.get("input_tokens") or 0)
        self.tokens_out = int(prior.get("output_tokens") or 0)
        self.calls = int(prior.get("calls") or 0)

    def add(self, model: str, response: Any) -> None:
        usd, tokens_in, tokens_out = call_cost(model, getattr(response, "usage", None))
        self.usd += usd
        self.tokens_in += tokens_in
        self.tokens_out += tokens_out
        self.calls += 1

    @property
    def spent(self) -> bool:
        return self.usd >= self.budget

    def doc(self) -> dict[str, Any]:
        return {"day": self.day, "usd": round(self.usd, 5), "budget_usd": self.budget, "input_tokens": self.tokens_in, "output_tokens": self.tokens_out, "calls": self.calls}


def daily_budget() -> float:
    raw = os.getenv("NEWS_STORY_DAILY_USD", "").strip()
    try:
        value = float(raw) if raw else DAILY_BUDGET_USD
    except ValueError:
        value = DAILY_BUDGET_USD
    return max(0.0, value)


def write_batch(client: Any, model: str, batch: list[dict[str, Any]], ledger: Ledger | None = None) -> dict[str, dict[str, Any]]:
    response = client.messages.create(
        model=model,
        max_tokens=8000,
        system=SYSTEM,
        messages=[{"role": "user", "content": build_prompt(batch)}],
        output_config={"effort": "low", "format": {"type": "json_schema", "schema": SCHEMA}},
    )
    if ledger is not None:
        ledger.add(model, response)
    if response.stop_reason == "refusal":
        return {}
    text = next((block.text for block in response.content if block.type == "text"), "")
    try:
        payload = json.loads(text)
    except json.JSONDecodeError:
        return {}
    return parse_answer(payload, batch)


VERIFY_SYSTEM = """You check one-line news summaries against their sources before a stock app shows them.

For each numbered line you get the stock it is about and the headlines and excerpts it cites. Mark supported false
only for a real error:
- a fact in the line (who, what, figure, role, relationship) is not in the sources;
- the line gives a cause ("after", "on", "as", "because", "despite", "thanks to", "following") that no source gives
  for that move or event. A headline like "Sandisk slides as Micron flags NAND weakness" does give one. Two facts
  joined by "and" or "but" claim no cause;
- a hedge or an attribution is dropped so a guess or a report reads as fact (an analyst's "very likely OpenAI" told
  as "with OpenAI"; "set to build" told as "signed");
- the line is mainly about another company.
Paraphrase, simplification and leaving details out are fine. Do not judge whether the news is new or important.
Otherwise supported true. Give the problem in a few words when false, else an empty string.

Write nothing except the JSON."""

VERIFY_SCHEMA = {
    "type": "object",
    "properties": {
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"n": {"type": "integer"}, "supported": {"type": "boolean"}, "problem": {"type": "string"}},
                "required": ["n", "supported", "problem"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["items"],
    "additionalProperties": False,
}


def build_verify_prompt(rows: list[tuple[dict[str, Any], dict[str, Any]]]) -> str:
    """``rows``: (stock, answer) pairs, numbered from 1."""
    lines: list[str] = []
    for n, (stock, answer) in enumerate(rows, start=1):
        lines.append(f"## {n}. {stock['ticker']} ({stock['name']})")
        lines.append(f"Line: {answer['line']}")
        for item in answer["cited"]:
            excerpt = " ".join(str(item.get("summary") or "").split())[:300]
            lines.append(f"- {item['title'].strip()}" + (f" | {excerpt}" if excerpt else ""))
        lines.append("")
    return "\n".join(lines).strip()


def parse_verdicts(payload: Any, count: int) -> dict[int, tuple[bool, str]]:
    """Line number -> (supported, problem). A line with no verdict counts as unsupported."""
    out: dict[int, tuple[bool, str]] = {}
    items = payload.get("items") if isinstance(payload, dict) else None
    for item in items if isinstance(items, list) else []:
        if isinstance(item, dict) and isinstance(item.get("n"), int) and 1 <= item["n"] <= count and isinstance(item.get("supported"), bool):
            out[item["n"]] = (item["supported"], str(item.get("problem") or ""))
    return out


def verify_answers(client: Any, model: str, batch: list[dict[str, Any]], answers: dict[str, dict[str, Any]], ledger: Ledger | None = None) -> dict[str, dict[str, Any]]:
    """The answers a second, strict read finds fully supported by their cited sources; the rest are dropped."""
    rows = [(stock, answers[stock["ticker"]]) for stock in batch if stock["ticker"] in answers]
    if not rows:
        return {}
    response = client.messages.create(
        model=model,
        max_tokens=4000,
        system=VERIFY_SYSTEM,
        messages=[{"role": "user", "content": build_verify_prompt(rows)}],
        output_config={"effort": "low", "format": {"type": "json_schema", "schema": VERIFY_SCHEMA}},
    )
    if ledger is not None:
        ledger.add(model, response)
    if response.stop_reason == "refusal":
        return {}
    text = next((block.text for block in response.content if block.type == "text"), "")
    try:
        verdicts = parse_verdicts(json.loads(text), len(rows))
    except json.JSONDecodeError:
        return {}
    kept: dict[str, dict[str, Any]] = {}
    for n, (stock, answer) in enumerate(rows, start=1):
        supported, problem = verdicts.get(n, (False, "no verdict"))
        if supported:
            kept[stock["ticker"]] = answer
        else:
            print(f"[news_story] {stock['ticker']}: unsupported ({problem}) {answer['line']!r}", flush=True)
    return kept


def needs_write(existing: dict[str, Any] | None, digest: str, now: datetime) -> bool:
    """A stock is rewritten when its headlines or move changed, at most once every ``REFRESH_MINUTES``."""
    if not existing:
        return True
    if existing.get("input_hash") == digest:
        return False
    written = parse_time(existing.get("written_at"))
    return written is None or now - written >= timedelta(minutes=REFRESH_MINUTES)


def short_name(name: str, ticker: str) -> str:
    text = re.sub(r",?\s+(?:inc|corp|corporation|co|ltd|plc|holdings|group|company|n\.?v|s\.?a)\.?$", "", (name or "").strip(), flags=re.I)
    return text or ticker


def note_skip(reason: str, *, dry_run: bool = False) -> dict[str, Any]:
    if not dry_run:
        try:
            DocStore.from_env().set(META_PATH, {"skipped": reason, "skipped_at": iso_now()}, merge=True)
        except Exception as error:  # noqa: BLE001 - best effort
            print(f"[news_story] could not note the skip: {type(error).__name__}", flush=True)
    return {"skipped": reason}


def run(*, limit: int | None = None, dry_run: bool = False, model: str | None = None, force: bool = False, tickers: list[str] | None = None) -> dict[str, Any]:
    try:
        import anthropic
    except ImportError:
        return note_skip("the anthropic package is not installed", dry_run=dry_run)
    if not os.getenv("ANTHROPIC_API_KEY", "").strip():
        return note_skip("ANTHROPIC_API_KEY is not set", dry_run=dry_run)

    model = model or os.getenv("NEWS_STORY_MODEL", "").strip() or DEFAULT_MODEL
    store = DocStore.from_env()
    now = utc_now()
    # The window ends at the newest headline, as the News page's does, so a quiet night keeps the day's stories.
    recent = [data for _, data in query(store, SOURCE, filters=[("published_at", ">=", (now - timedelta(hours=WINDOW_HOURS + 12)).isoformat())], limit=10000)]
    newest = max((parse_time(row.get("published_at")) for row in recent), default=None, key=lambda at: at or datetime.min.replace(tzinfo=timezone.utc))
    anchor = min(now, newest) if newest else now
    stories = group_stories(recent, anchor - timedelta(hours=WINDOW_HOURS))

    tracked = tracked_tickers(store.list("tm_tracked_instruments", limit=10000))
    quote_paths = [f"tm_latest_prices/US_{ticker}" for ticker in stories]
    quotes = store.get_many(quote_paths) if quote_paths else {}
    moves: dict[str, float | None] = {}
    prices: dict[str, dict[str, Any]] = {}
    for ticker in stories:
        doc = quotes.get(f"tm_latest_prices/US_{ticker}") or {}
        quote = doc.get("quote") or {}
        pct = quote.get("day_change_pct")
        price = quote.get("current")
        at = parse_time(doc.get("captured_at") or doc.get("updated_at"))
        moves[ticker] = float(pct) if isinstance(pct, (int, float)) else None
        prices[ticker] = {
            "price": float(price) if isinstance(price, (int, float)) and price > 0 else None,
            "quote_day": at.astimezone(ET).strftime("%a %b %-d") if at else None,
        }

    chosen = [t.upper() for t in tickers] if tickers else pick_tickers(stories, tracked, moves)
    chosen = [t for t in chosen if t in stories]
    if limit:
        chosen = chosen[:limit]

    names_docs = store.get_many([f"tm_instruments/US_{t}" for t in chosen]) if chosen else {}
    existing = store.get_many([f"{COLLECTION}/{t}" for t in chosen]) if chosen else {}
    label_ids = {str(item.get("id")) for t in chosen for item in stories[t][:MAX_HEADLINES]}
    tone_rows = [data for _, data in query(store, TONES, filters=[("published_at", ">=", (anchor - timedelta(hours=WINDOW_HOURS + 1)).isoformat())], limit=10000)]
    tones = {str(row.get("id")): row.get("tone") for row in tone_rows if str(row.get("id")) in label_ids}

    todo: list[dict[str, Any]] = []
    for ticker in chosen:
        items = stories[ticker][:MAX_HEADLINES]
        digest = input_hash(items, moves.get(ticker))
        if not force and not needs_write(existing.get(f"{COLLECTION}/{ticker}"), digest, now):
            continue
        name_doc = names_docs.get(f"tm_instruments/US_{ticker}") or {}
        todo.append(
            {
                "ticker": ticker,
                "name": short_name(str(name_doc.get("name") or ticker), ticker),
                "items": items,
                "tones": {str(item.get("id")): tones.get(str(item.get("id"))) for item in items},
                "pct": moves.get(ticker),
                "digest": digest,
                **prices[ticker],
            }
        )

    meta = store.get(META_PATH) or {}
    ledger = Ledger(meta.get("spend"), now.astimezone(ET).strftime("%Y-%m-%d"), daily_budget())
    client = anthropic.Anthropic()
    written = dropped = failed = capped = 0
    samples: list[str] = []
    for start in range(0, len(todo), BATCH):
        batch = todo[start : start + BATCH]
        if ledger.spent:
            # The day's budget is used up: the rest wait for tomorrow (or keep their current line, which the page
            # still drops once its stories age out or the move turns).
            capped += len(todo) - start
            print(f"[news_story] daily budget ${ledger.budget:.2f} reached (${ledger.usd:.4f}): {capped} stocks wait", flush=True)
            break
        errors = (anthropic.APIConnectionError, anthropic.RateLimitError, anthropic.APIStatusError)
        try:
            answers = verify_answers(client, model, batch, write_batch(client, model, batch, ledger), ledger)
        except errors as error:
            print(f"[news_story] batch {start // BATCH + 1} failed: {type(error).__name__}", flush=True)
            failed += len(batch)
            # The write call may have been paid for before the check call failed: counted all the same.
            store.set(META_PATH, {"spend": ledger.doc()}, merge=True)
            continue
        # A line that failed a check or the second read gets one more try: the checks are strict and a second answer
        # usually passes. A failed retry call keeps the lines the first call already got.
        retry = [stock for stock in batch if stock["ticker"] not in answers]
        # With the day's budget gone, a stock that missed its first try is left as it was (not cleared with its hash
        # kept), so it is asked again tomorrow even if its headlines stay the same.
        waiting = {stock["ticker"] for stock in retry} if ledger.spent else set()
        capped += len(waiting)
        if retry and not ledger.spent:
            try:
                answers.update(verify_answers(client, model, retry, write_batch(client, model, retry, ledger), ledger))
            except errors as error:
                print(f"[news_story] batch {start // BATCH + 1} retry failed: {type(error).__name__}", flush=True)
        now_iso = iso_now()
        writes = []
        for stock in batch:
            answer = answers.get(stock["ticker"])
            if stock["ticker"] in waiting:
                continue
            if not answer:
                dropped += 1
                # Still nothing that passes: the stock's line is cleared (the page falls back to a headline), and the
                # hash is kept so the same headlines are not asked about again every run.
                writes.append(
                    (
                        f"{COLLECTION}/{stock['ticker']}",
                        {"ticker": stock["ticker"], "line": None, "cites": [], "pct": stock.get("pct"), "input_hash": stock["digest"], "method": METHOD, "model": model, "written_at": now_iso},
                    )
                )
                continue
            cites = [
                {
                    "id": item.get("id"),
                    "title": item.get("title"),
                    "url": item.get("url"),
                    "source": item.get("source_name"),
                    "published_at": item.get("published_at"),
                }
                for item in answer["cited"]
            ]
            writes.append(
                (
                    f"{COLLECTION}/{stock['ticker']}",
                    {
                        "ticker": stock["ticker"],
                        "line": answer["line"],
                        "cites": cites,
                        "cite_ids": [cite["id"] for cite in cites],
                        "pct": stock.get("pct"),
                        "quote_day": stock.get("quote_day"),
                        "stories": len(stock["items"]),
                        "window_to": anchor.isoformat(),
                        "input_hash": stock["digest"],
                        "method": METHOD,
                        "model": model,
                        "written_at": now_iso,
                    },
                )
            )
            if len(samples) < 12:
                samples.append(f"{stock['ticker']} {stock.get('pct')}: {answer['line']}")
        if writes and not dry_run:
            # Not merged: a rewrite replaces the whole doc, so no cite from an older line is left behind.
            store.set_many(writes, merge=False)
        # Saved after every batch, so a run that dies halfway still counts what it spent; a dry run's calls cost the
        # same, so they count too.
        store.set(META_PATH, {"spend": ledger.doc()}, merge=True)
        lines = sum(1 for _, doc in writes if doc.get("line"))
        written += lines
        print(f"[news_story] batch {start // BATCH + 1}: {lines}/{len(batch)} written", flush=True)

    for sample in samples:
        print(f"[news_story]   {sample}", flush=True)
    if not dry_run:
        if written == 0 and failed > 0:
            store.set(META_PATH, {"skipped": f"every batch failed ({failed} stocks)", "skipped_at": iso_now(), "spend": ledger.doc()}, merge=True)
        else:
            store.set(
                META_PATH,
                {"market": "US", "updated_at": iso_now(), "model": model, "method": METHOD, "written": written, "dropped": dropped, "failed": failed, "capped": capped, "candidates": len(chosen), "skipped": None, "spend": ledger.doc()},
                merge=True,
            )
    return {"stocks": len(stories), "candidates": len(chosen), "todo": len(todo), "written": written, "dropped": dropped, "failed": failed, "capped": capped, "spent_today_usd": round(ledger.usd, 4)}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--model", default=None)
    parser.add_argument("--tickers", default="", help="comma-separated: only these stocks (implies nothing about --force)")
    parser.add_argument("--force", action="store_true", help="rewrite even when the headlines did not change")
    parser.add_argument("--dry-run", action="store_true", help="write no lines (the calls are paid for, so their spend still counts)")
    args = parser.parse_args()
    tickers = [t.strip() for t in args.tickers.split(",") if t.strip()] or None
    print(f"[news_story] {run(limit=args.limit, dry_run=args.dry_run, model=args.model, force=args.force, tickers=tickers)}", flush=True)


if __name__ == "__main__":
    main()
