from datetime import datetime, timezone

from backend.scripts.audit_data_health import _fundamentals_item, _open_session_item


def test_open_session_health_fails_closed_when_publish_stages_are_missing() -> None:
    item = _open_session_item(
        market="US",
        data={
            "stages": {
                "price": {"status": "success"},
            }
        },
        now=datetime(2026, 7, 31, 14, 45, tzinfo=timezone.utc),
    )

    assert item["due"] is True
    assert item["status"] == "stale"
    assert item["missing_stages"] == ["briefs", "anomalies"]


def test_open_session_health_is_fresh_only_after_all_publish_stages_complete() -> None:
    item = _open_session_item(
        market="US",
        data={
            "stages": {
                "price": {"status": "success"},
                "briefs": {"status": "success"},
                "anomalies": {"status": "success"},
            }
        },
        now=datetime(2026, 7, 31, 14, 45, tzinfo=timezone.utc),
    )

    assert item["due"] is True
    assert item["status"] == "fresh"
    assert item["missing_stages"] == []


def test_open_session_is_not_due_on_a_market_holiday() -> None:
    # Thanksgiving 2026, 10:45 ET: the exchange is closed, so no opening chain runs and nothing is stale.
    item = _open_session_item(
        market="US",
        data=None,
        now=datetime(2026, 11, 26, 15, 45, tzinfo=timezone.utc),
    )

    assert item["due"] is False
    assert item["status"] == "fresh"
    assert item["missing_stages"] == []


def test_fundamentals_are_stale_when_most_stocks_kept_old_numbers() -> None:
    today = datetime.now(timezone.utc).date().isoformat()
    old = {"captured_at": today, "metrics_as_of": "2026-06-26"}
    assert _fundamentals_item([{"metrics_as_of": today}] + [old] * 9)["status"] == "stale"
    assert _fundamentals_item([{"captured_at": today}] * 10)["status"] == "stale"  # a copy that does not say its age
    assert _fundamentals_item([{"metrics_as_of": today}] * 9 + [old])["status"] == "fresh"
    assert _fundamentals_item([])["status"] == "stale"

