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


def test_needs_write_only_on_change_and_at_most_every_refresh():
    digest = "x"
    assert ns.needs_write(None, digest, NOW)
    assert not ns.needs_write({"input_hash": "x", "written_at": (NOW - timedelta(hours=5)).isoformat()}, digest, NOW)
    assert not ns.needs_write({"input_hash": "y", "written_at": (NOW - timedelta(minutes=ns.REFRESH_MINUTES - 10)).isoformat()}, digest, NOW)
    assert ns.needs_write({"input_hash": "y", "written_at": (NOW - timedelta(minutes=ns.REFRESH_MINUTES + 10)).isoformat()}, digest, NOW)


def test_input_hash_ignores_order_and_moves_that_keep_direction_and_size():
    items = [{"id": "a"}, {"id": "b"}]
    assert ns.input_hash(items, 1.23) == ns.input_hash(list(reversed(items)), 1.21)
    assert ns.input_hash(items, 1.2) == ns.input_hash(items, 2.4)
    assert ns.input_hash(items, 1.2) != ns.input_hash(items, -1.2)
    assert ns.input_hash(items, 2.9) != ns.input_hash(items, 3.1)
    assert ns.input_hash(items, 0.1) == ns.input_hash(items, -0.2)


def test_clean_line():
    assert ns.clean_line("micron fell after earnings — NAND prices slid.") == "Micron fell after earnings, NAND prices slid"
    assert ns.clean_line('"Intel held up after a target cut"') == "Intel held up after a target cut"
    assert ns.clean_line("Too short") is None
    assert ns.clean_line(" ".join(["word"] * 30)) is None
    assert ns.clean_line(None) is None


def test_check_line_needs_every_figure_from_a_cited_headline():
    cited = [{"title": "Intel Stocks Fall 4.31% as GF Securities Cuts Target to $50", "summary": "Down from $80."}]
    assert ns.check_line("GF Securities cut Intel's target to $50 from $80", cited)
    assert not ns.check_line("GF Securities cut Intel's target to $45", cited)
    # The move is printed beside the line: repeating it fails unless a headline names it.
    assert not ns.check_line("Intel rose 0.5% after a target cut", cited)
    # Rounding a cited figure to a whole number is fine.
    assert ns.check_line("Intel fell about 4% after GF Securities cut its target", cited)
    # A decimal the source spaced out, and a trailing zero, are the same figure.
    assert ns.check_line("Micron posted $63.61 billion in quarterly revenue", [{"title": "Micron revenue hits $63. 61 billion"}])
    assert ns.check_line("Acme fell 4.30% after its forecast", [{"title": "Acme falls 4.3% on forecast"}])


def test_agrees_with_move():
    assert ns.agrees_with_move("Micron fell after earnings", -6.2)
    assert not ns.agrees_with_move("Intel slipped after a target cut", 0.48)
    assert not ns.agrees_with_move("Apple dropped on a weak forecast", 2.8)
    # A word deep in the line is the news, not the price.
    assert ns.agrees_with_move("Meta lost a UK legal challenge against Ofcom", 1.2)
    assert ns.agrees_with_move("Intel slipped a little", 0.1)
    assert ns.agrees_with_move("Intel slipped", None)
    # The company's name is not a word for the move: "Advanced" is read past.
    assert ns.agrees_with_move("Advanced Micro Devices fell after a downgrade", -2.0, "Advanced Micro Devices")
    assert not ns.agrees_with_move("Advanced Micro Devices' shares fell after a downgrade", 2.0, "Advanced Micro Devices")


def test_tracked_tickers_reads_instrument_ids():
    rows = [
        ("tm_tracked_instruments/US_A", {"instrument_id": "US_A", "tracked_count": 1}),
        ("tm_tracked_instruments/US_AAPL", {"instrument_id": "US_AAPL", "ticker": "AAPL", "tracked_count": 8}),
        ("tm_tracked_instruments/US_ZZ", {"instrument_id": "US_ZZ", "tracked_count": 0}),
    ]
    assert ns.tracked_tickers(rows) == {"A", "AAPL"}


def test_parse_answer_maps_cites_and_drops_bad_lines():
    batch = [
        {"ticker": "INTC", "name": "Intel", "pct": 0.48, "items": [{"id": "a", "title": "GF Securities cuts Intel target on PC weakness", "summary": ""}]},
        {"ticker": "MU", "name": "Micron", "pct": -6.2, "items": [{"id": "b", "title": "Micron sinks as Q1 earnings meet peak fears", "summary": ""}]},
        {"ticker": "AAPL", "name": "Apple", "pct": 2.8, "items": [{"id": "c", "title": "Apple signs Micron supply deal", "summary": ""}]},
    ]
    payload = {
        "items": [
            {"ticker": "INTC", "line": "GF Securities cut its Intel target on PC weakness", "cites": [1, 1, 9]},
            {"ticker": "MU", "line": "Micron rose after Q1 earnings", "cites": [1]},
            {"ticker": "AAPL", "line": "Apple signed a memory supply deal with Micron", "cites": []},
            {"ticker": "INTC", "line": "Intel held up amid a target cut on PC weakness", "cites": [1]},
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


def test_figures_ignore_labels_stuck_to_letters():
    cited = [{"title": "Acme Q3 results beat", "summary": "Sales were $4.3 million."}]
    assert not ns.check_line("Acme rose 3% after its results beat", cited)
    assert ns.check_line("Acme posted Q3 results that beat forecasts", cited)


def test_names_company_and_openers():
    assert ns.names_company("Novo fell despite an FDA approval", "Novo Nordisk A/S", "NVO")
    assert ns.names_company("The FDA cleared a drug from MRNA", "Moderna", "MRNA")
    assert not ns.names_company("The FDA rejected relutrigine", "Praxis Precision Medicines", "PRAX")
    assert ns.OPENER.search("Commentary pits Vanguard's funds against each other")
    assert not ns.OPENER.search("Carnival posted a record annual profit")


def test_parse_answer_drops_lines_that_skip_the_company_or_open_on_coverage():
    batch = [
        {"ticker": "PRAX", "name": "Praxis Precision Medicines", "pct": -5.0, "items": [{"id": "a", "title": "FDA rejects Praxis drug relutrigine", "summary": ""}]},
        {"ticker": "VOO", "name": "Vanguard S&P 500 ETF", "pct": 0.4, "items": [{"id": "b", "title": "VOO vs VTI: which fund wins", "summary": ""}]},
    ]
    payload = {"items": [
        {"ticker": "PRAX", "line": "The FDA rejected relutrigine this week", "cites": [1]},
        {"ticker": "VOO", "line": "Commentary pits Vanguard funds against each other", "cites": [1]},
    ]}
    assert ns.parse_answer(payload, batch) == {}


def test_verify_prompt_and_verdicts():
    stock = {"ticker": "MU", "name": "Micron"}
    answer = {"line": "Micron fell after earnings", "cited": [{"title": "Micron sinks after earnings", "summary": "Shares fell 6%."}]}
    prompt = ns.build_verify_prompt([(stock, answer)])
    assert "## 1. MU (Micron)" in prompt and "Line: Micron fell after earnings" in prompt and "- Micron sinks after earnings | Shares fell 6%." in prompt
    verdicts = ns.parse_verdicts({"items": [{"n": 1, "supported": True, "problem": ""}, {"n": 5, "supported": True, "problem": ""}, {"n": 2, "supported": "yes"}]}, 2)
    assert verdicts == {1: (True, "")}


class _Resp:
    def __init__(self, text):
        self.stop_reason = "end_turn"
        self.content = [type("B", (), {"type": "text", "text": text})()]


class _Client:
    def __init__(self, text):
        self.messages = self
        self._text = text

    def create(self, **_):
        return _Resp(self._text)


def test_verify_answers_keeps_only_supported_lines():
    batch = [{"ticker": "MU", "name": "Micron"}, {"ticker": "AAPL", "name": "Apple"}]
    answers = {
        "MU": {"line": "Micron fell after earnings", "cited": [{"title": "Micron sinks after earnings"}]},
        "AAPL": {"line": "Apple rose after a deal", "cited": [{"title": "Apple signs deal"}]},
    }
    client = _Client('{"items": [{"n": 1, "supported": true, "problem": ""}, {"n": 2, "supported": false, "problem": "cause not stated"}]}')
    assert list(ns.verify_answers(client, "m", batch, answers)) == ["MU"]
    assert ns.verify_answers(_Client("not json"), "m", batch, answers) == {}
    assert ns.verify_answers(client, "m", batch, {}) == {}


def test_repeats_move_drops_the_days_move_only():
    assert ns.repeats_move("Darden is up 6% after raising guidance", 6.01)
    assert ns.repeats_move("Darden jumped 5.8 % on the Uber Eats deal", 6.01)
    assert not ns.repeats_move("Carnival raised its dividend 33%", 6.49)
    assert not ns.repeats_move("Edison lifted its dividend 6%", 0.6)
    assert not ns.repeats_move("Darden is up 6%", None)
    assert not ns.repeats_move("Darden lifted its dividend 6%", 6.2)
    assert ns.repeats_move("Darden shares rose 6 percent on the deal", 6.2)


class _Usage:
    def __init__(self, tokens_in, tokens_out, cache_read=0):
        self.input_tokens = tokens_in
        self.output_tokens = tokens_out
        self.cache_read_input_tokens = cache_read
        self.cache_creation_input_tokens = 0


def test_call_cost_prices_haiku_and_costs_unknown_models_high():
    usd, tokens_in, tokens_out = ns.call_cost("claude-haiku-5-5", _Usage(10_000, 2_000))
    assert (tokens_in, tokens_out) == (10_000, 2_000)
    assert abs(usd - (10_000 * 0.10 + 2_000 * 0.50) / 1e6) < 1e-12
    assert ns.call_cost("some-new-model", _Usage(10_000, 2_000))[0] > usd * 30
    assert ns.call_cost("claude-haiku-5-5", None) == (0.0, 0, 0)


def test_ledger_carries_the_day_and_resets_on_a_new_one():
    saved = {"day": "2026-12-19", "usd": 0.149, "input_tokens": 5, "output_tokens": 1, "calls": 3}
    ledger = ns.Ledger(saved, "2026-12-19", 0.15)
    assert not ledger.spent
    ledger.add("claude-haiku-5-5", type("R", (), {"usage": _Usage(10_000, 2_000)})())
    assert ledger.spent and ledger.calls == 4 and ledger.doc()["input_tokens"] == 10_005
    fresh = ns.Ledger(saved, "2026-12-20", 0.15)
    assert fresh.usd == 0 and fresh.calls == 0 and not fresh.spent
    assert ns.Ledger(None, "2026-12-20", 0.15).usd == 0


def test_daily_budget_reads_the_override(monkeypatch):
    monkeypatch.delenv("NEWS_STORY_DAILY_USD", raising=False)
    assert ns.daily_budget() == ns.DAILY_BUDGET_USD
    monkeypatch.setenv("NEWS_STORY_DAILY_USD", "0.05")
    assert ns.daily_budget() == 0.05
    monkeypatch.setenv("NEWS_STORY_DAILY_USD", "lots")
    assert ns.daily_budget() == ns.DAILY_BUDGET_USD
