from backend.fundamentals_scraper import parse_finviz_quote


def _table(*pairs):
    cells = "".join(
        f'<td class="snapshot-td2"><div class="snapshot-td-label">{label}</div></td>'
        f'<td class="snapshot-td2"><div class="snapshot-td-content"><b>{value}</b></div></td>'
        for label, value in pairs
    )
    return f'<table class="js-snapshot-table snapshot-table2"><tr>{cells}</tr></table>'


def test_every_stats_table_on_the_page_is_read():
    # Finviz split its one table into several in June 2026; only the first was read, so most numbers froze.
    html = _table(("Market Cap", "9.95B")) + _table(("P/S", "69.53")) + _table(("Target Price", '<span class="is-positive">60.64</span>'))
    assert parse_finviz_quote(html, "ASTS").metrics == {"market_cap": 9.95e9, "ps": 69.53, "target_price": 60.64}


def test_the_old_single_table_still_reads():
    html = _table(("Market Cap", "9.95B"), ("P/S", "69.53"), ("Target Price", "60.64"))
    assert parse_finviz_quote(html, "ASTS").metrics == {"market_cap": 9.95e9, "ps": 69.53, "target_price": 60.64}


def test_a_page_without_the_tables_gives_no_metrics():
    assert parse_finviz_quote("<html><body>busy</body></html>", "ASTS").metrics == {}
