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
must cite at least one headline; long or empty answers are dropped. A dropped line leaves the
page on its old headline pick.

A stock is written when it has at least two distinct stories in the window, or one and is followed by someone, or
one and moved 4% or more. Each stock is rewritten only when its set of headlines or its move changed, and at most once
every ``REFRESH_MINUTES``, so a run every 30 minutes costs a handful of small calls.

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
METHOD = "news_story_v1"
DEFAULT_MODEL = "claude-haiku-5-5"
WINDOW_HOURS = 24
REFRESH_MINUTES = 55
BATCH = 10
MAX_HEADLINES = 14
MAX_STOCKS = 260
MAX_WORDS = 18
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
- Banned: "investors weighed", "shrugged off", "amid", "concerns mount", "in focus".
- Facts only from the headlines and excerpts. No number that is not in them.
- Plain words, past tense for what happened, at most 18 words. No ticker symbols, no "investors are", no hype, no
  em dashes, no quote marks, no trailing full stop. Start with the company's short name (Micron, not Micron
  Technology Inc).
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


def input_hash(items: list[dict[str, Any]], pct: float | None) -> str:
    ids = sorted(str(item.get("id")) for item in items)
    blob = json.dumps({"ids": ids, "pct": None if pct is None else round(pct, 1)})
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


NUMBER = re.compile(r"\d+(?:[.,]\d+)*")


def figures(text: str) -> set[str]:
    """The figures in a text, normalised ("1,200" and "1200" match; "4.31" stays as is)."""
    return {match.replace(",", "") for match in NUMBER.findall(text or "")}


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
    if len(words) > MAX_WORDS + 4 or len(words) < 4:
        return None
    return text[0].upper() + text[1:]


def check_line(line: str, cited: list[dict[str, Any]], pct: float | None) -> bool:
    """Every figure in the line comes from a cited headline or excerpt. The move itself is not allowed: the card prints
    it beside the line, so a line repeating it says it twice (a headline that names it still lets it through)."""
    allowed: set[str] = set()
    for item in cited:
        allowed |= figures(f"{item.get('title') or ''} {item.get('summary') or ''}")
    for figure in figures(line):
        if figure in allowed:
            continue
        # "6%" from a move of -6.2, or "40%" from "nearly 40%": a whole-number rounding of an allowed figure.
        try:
            value = float(figure)
        except ValueError:
            return False
        if not any(_close(value, other) for other in allowed):
            return False
    return True


def _close(value: float, other: str) -> bool:
    try:
        return abs(float(other) - value) < 0.51 and float(other) != 0 and value == round(value)
    except ValueError:
        return False


UP = r"rose|rises|gained|gains|jumped|jumps|soared|soars|climbed|climbs|rallied|rallies|surged|surges|rebounded|popped|spiked|hit a record|edged up|ticked up|advanced"
DOWN = r"fell|falls|slipped|slips|dropped|drops|sank|sinks|slid|slides|tumbled|tumbles|plunged|plunges|declined|declines|sagged|edged down|ticked down|retreated|slumped"
MOVE_WORD = re.compile(rf"\b(?:(?P<up>{UP})|(?P<down>{DOWN}))\b", re.I)


def agrees_with_move(line: str, pct: float | None) -> bool:
    """The line's first word for the stock's move points the same way as the move (a 0.3% wobble either way is free)."""
    if pct is None or abs(pct) < 0.3:
        return True
    # Only a word for the move right after the company's name ("Intel slipped after…"): further in, "lost a case" or
    # "dropped a plan" is the news, not the price.
    head = " ".join(line.split()[:4])
    match = MOVE_WORD.search(head)
    if not match:
        return True
    return bool(match.group("up")) == (pct > 0)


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
        if not check_line(line, cited, stock.get("pct")) or not agrees_with_move(line, stock.get("pct")):
            print(f"[news_story] {stock['ticker']}: dropped {line!r}", flush=True)
            continue
        out[stock["ticker"]] = {"line": line, "cited": cited}
    return out


def write_batch(client: Any, model: str, batch: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    response = client.messages.create(
        model=model,
        max_tokens=8000,
        system=SYSTEM,
        messages=[{"role": "user", "content": build_prompt(batch)}],
        output_config={"effort": "low", "format": {"type": "json_schema", "schema": SCHEMA}},
    )
    if response.stop_reason == "refusal":
        return {}
    text = next((block.text for block in response.content if block.type == "text"), "")
    try:
        payload = json.loads(text)
    except json.JSONDecodeError:
        return {}
    return parse_answer(payload, batch)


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

    tracked = {str(data.get("ticker") or "").upper() for _, data in store.list("tm_tracked_instruments", limit=10000) if (data.get("tracked_count") or 0) > 0}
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

    client = anthropic.Anthropic()
    written = dropped = failed = 0
    samples: list[str] = []
    for start in range(0, len(todo), BATCH):
        batch = todo[start : start + BATCH]
        try:
            answers = write_batch(client, model, batch)
            # A line that failed a check gets one more try on its own: the checks are strict and a second answer
            # usually passes. Still failing, the stock keeps its last line or the page's headline pick.
            retry = [stock for stock in batch if stock["ticker"] not in answers]
            if retry:
                answers.update(write_batch(client, model, retry))
        except (anthropic.APIConnectionError, anthropic.RateLimitError, anthropic.APIStatusError) as error:
            print(f"[news_story] batch {start // BATCH + 1} failed: {type(error).__name__}", flush=True)
            failed += len(batch)
            continue
        now_iso = iso_now()
        writes = []
        for stock in batch:
            answer = answers.get(stock["ticker"])
            if not answer:
                dropped += 1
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
        written += len(writes)
        print(f"[news_story] batch {start // BATCH + 1}: {len(writes)}/{len(batch)} written", flush=True)

    for sample in samples:
        print(f"[news_story]   {sample}", flush=True)
    if not dry_run:
        if written == 0 and failed > 0:
            store.set(META_PATH, {"skipped": f"every batch failed ({failed} stocks)", "skipped_at": iso_now()}, merge=True)
        else:
            store.set(
                META_PATH,
                {"market": "US", "updated_at": iso_now(), "model": model, "method": METHOD, "written": written, "dropped": dropped, "failed": failed, "candidates": len(chosen), "skipped": None},
                merge=True,
            )
    return {"stocks": len(stories), "candidates": len(chosen), "todo": len(todo), "written": written, "dropped": dropped, "failed": failed}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--model", default=None)
    parser.add_argument("--tickers", default="", help="comma-separated: only these stocks (implies nothing about --force)")
    parser.add_argument("--force", action="store_true", help="rewrite even when the headlines did not change")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    tickers = [t.strip() for t in args.tickers.split(",") if t.strip()] or None
    print(f"[news_story] {run(limit=args.limit, dry_run=args.dry_run, model=args.model, force=args.force, tickers=tickers)}", flush=True)


if __name__ == "__main__":
    main()
