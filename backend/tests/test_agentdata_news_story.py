"""Pure-function tests for the per-stock story line job (no network, no store, no model)."""

from datetime import datetime, timedelta, timezone

from backend.agentdata import news_story as ns

NOW = datetime(2026, 12, 18, 21, 0, tzinfo=timezone.utc)


def row(id_, title, tickers, hours_ago=1.0, summary=""):
    return {"id": id_, "title": title, "summary": summary, "stock_tickers": tickers, "published_at": (NOW - timedelta(hours=hours_ago)).isoformat(), "source_name": "Yahoo Finance"}


def test_group_stories_dedupes_per_ticker_and_drops_old():
    rows = [
        row("a", "Intel Stocks Fall 4.31% as GF Securities Cuts Target", ["INTC"], 2),
        row("b", "intel stocks fall 4.31% as GF securities cuts target!", ["INTC"], 1),
        row("c", "Micron and Intel rally", ["MU", "INTC"], 3),
        row("d", "Old Intel story", ["INTC"], 30),
        row("e", "No tickers", [], 1),
    ]
    out = ns.group_stories(rows, NOW - timedelta(hours=24))
    assert [item["id"] for item in out["INTC"]] == ["b", "c"]
    assert [item["id"] for item in out["MU"]] == ["c"]


def test_pick_tickers_keeps_covered_followed_and_big_movers():
    stories = {"A": [{}] * 3, "B": [{}], "C": [{}], "D": [{}], "E": [{}] * 2}
    picked = ns.pick_tickers(stories, tracked={"C"}, moves={"D": -5.2, "B": 1.0})
    assert picked == ["C", "A", "E", "D"]


def test_needs_write_only_on_change_and_at_most_hourly():
    digest = "x"
    assert ns.needs_write(None, digest, NOW)
    assert not ns.needs_write({"input_hash": "x", "written_at": (NOW - timedelta(hours=5)).isoformat()}, digest, NOW)
    assert not ns.needs_write({"input_hash": "y", "written_at": (NOW - timedelta(minutes=20)).isoformat()}, digest, NOW)
    assert ns.needs_write({"input_hash": "y", "written_at": (NOW - timedelta(minutes=70)).isoformat()}, digest, NOW)


def test_input_hash_ignores_order_and_tiny_move_changes():
    items = [{"id": "a"}, {"id": "b"}]
    assert ns.input_hash(items, 1.23) == ns.input_hash(list(reversed(items)), 1.21)
    assert ns.input_hash(items, 1.2) != ns.input_hash(items, -1.2)


def test_clean_line():
    assert ns.clean_line("micron fell after earnings — NAND prices slid.") == "Micron fell after earnings, NAND prices slid"
    assert ns.clean_line('"Intel held up after a target cut"') == "Intel held up after a target cut"
    assert ns.clean_line("Too short") is None
    assert ns.clean_line(" ".join(["word"] * 30)) is None
    assert ns.clean_line(None) is None


def test_check_line_needs_every_figure_from_a_cited_headline():
    cited = [{"title": "Intel Stocks Fall 4.31% as GF Securities Cuts Target to $50", "summary": "Down from $80."}]
    assert ns.check_line("GF Securities cut Intel's target to $50 from $80", cited, 0.5)
    assert not ns.check_line("GF Securities cut Intel's target to $45", cited, 0.5)
    # The move is printed beside the line: repeating it fails unless a headline names it.
    assert not ns.check_line("Intel rose 0.5% after a target cut", cited, 0.5)
    # Rounding a cited figure to a whole number is fine.
    assert ns.check_line("Intel fell about 4% after GF Securities cut its target", cited, -4.3)


def test_agrees_with_move():
    assert ns.agrees_with_move("Micron fell after earnings", -6.2)
    assert not ns.agrees_with_move("Intel slipped after a target cut", 0.48)
    assert not ns.agrees_with_move("Apple dropped on a weak forecast", 2.8)
    # A word deep in the line is the news, not the price.
    assert ns.agrees_with_move("Meta lost a UK legal challenge against Ofcom", 1.2)
    assert ns.agrees_with_move("Intel slipped a little", 0.1)
    assert ns.agrees_with_move("Intel slipped", None)


def test_parse_answer_maps_cites_and_drops_bad_lines():
    batch = [
        {"ticker": "INTC", "pct": 0.48, "items": [{"id": "a", "title": "GF Securities cuts Intel target on PC weakness", "summary": ""}]},
        {"ticker": "MU", "pct": -6.2, "items": [{"id": "b", "title": "Micron sinks as Q1 earnings meet peak fears", "summary": ""}]},
        {"ticker": "AAPL", "pct": 2.8, "items": [{"id": "c", "title": "Apple signs Micron supply deal", "summary": ""}]},
    ]
    payload = {
        "items": [
            {"ticker": "INTC", "line": "GF Securities cut its Intel target on PC weakness", "cites": [1, 1, 9]},
            {"ticker": "MU", "line": "Micron rose after Q1 earnings", "cites": [1]},
            {"ticker": "AAPL", "line": "Apple signed a memory supply deal with Micron", "cites": []},
            {"ticker": "ZZZ", "line": "Not asked for at all here", "cites": [1]},
        ]
    }
    out = ns.parse_answer(payload, batch)
    assert list(out) == ["INTC"]
    assert out["INTC"]["line"] == "GF Securities cut its Intel target on PC weakness"
    assert [item["id"] for item in out["INTC"]["cited"]] == ["a"]
    assert ns.parse_answer({"nope": 1}, batch) == {}


def test_build_prompt_lists_move_and_numbered_headlines():
    at = NOW - timedelta(hours=1)
    batch = [{"ticker": "MU", "name": "Micron", "pct": -6.2, "quote_day": "Fri Dec 18", "price": 806.48, "tones": {"a": "negative"}, "items": [{"id": "a", "title": "Micron sinks", "summary": "Shares fell.", "_at": at, "source_name": "Yahoo"}]}]
    prompt = ns.build_prompt(batch)
    assert "## MU (Micron)" in prompt
    assert "Move: -6.2% on Fri Dec 18, last price $806.48" in prompt
    assert "1. [Fri Dec 18 3:00 PM ET, Yahoo, negative] Micron sinks | Shares fell." in prompt


def test_short_name():
    assert ns.short_name("Micron Technology, Inc.", "MU") == "Micron Technology"
    assert ns.short_name("", "MU") == "MU"
