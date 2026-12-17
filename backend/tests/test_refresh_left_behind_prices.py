from __future__ import annotations

from unittest.mock import patch

from backend.scripts import refresh_left_behind_prices as job


def test_left_behind_is_everything_older_than_the_newest_price_oldest_first() -> None:
    captured = {
        "US_NVDA": "2026-12-16T20:59:00+00:00",
        "US_THIN": "2026-12-16T15:02:00+00:00",
        "US_TEAM": "2026-11-13T20:59:00+00:00",
        "US_BK": "2026-07-23T19:01:15+00:00",
        "US_NEVER": "",
    }
    assert job.left_behind(captured) == ["US_NEVER", "US_BK", "US_TEAM"]
    assert job.left_behind({}) == []
    assert job.left_behind({"US_NVDA": "2026-12-16T20:59:00+00:00"}) == []


def test_a_us_holiday_does_not_leave_the_whole_market_behind() -> None:
    captured = {f"US_S{i}": "2026-12-24T18:00:00+00:00" for i in range(98)}
    captured |= {"US_MAC_OIL": "2026-12-25T12:30:00+00:00", "US_TEAM": "2026-11-13T20:59:00+00:00"}
    assert job.left_behind(captured) == ["US_TEAM"]


class _Store:
    def get_active_price_universe(self, _market: str) -> str:
        return ""


def _run(captured: dict[str, str], argv: list[str], saved: list[str]):
    with (
        patch.dict("os.environ", {"LOCALDB_PATH": "/tmp/unused.sqlite3"}),
        patch("sys.argv", ["refresh_left_behind_prices", *argv]),
        patch.object(job, "TraceMoneyStore", return_value=_Store()),
        patch.object(job, "stored_price_times", return_value=captured),
        patch.object(job, "sync_price_snapshots", return_value={"instrument_ids": saved}) as sync,
    ):
        return job.main(), sync


def test_prices_only_the_left_behind_and_never_replaces_the_market_snapshot() -> None:
    captured = {"US_NVDA": "2026-12-16T20:59:00+00:00", "US_TEAM": "2026-11-13T20:59:00+00:00"}
    code, sync = _run(captured, [], ["US_TEAM"])
    assert code == 0
    kwargs = sync.call_args.kwargs
    assert kwargs["instrument_ids"] == ["US_TEAM"]
    assert kwargs["merge_market_snapshot"] is True
    assert kwargs["session_phase"] == "manual"
    assert kwargs["not_before"] == captured
    assert kwargs["universe_id"] == job.DEFAULT_UNIVERSE


def test_a_night_with_only_dead_listings_is_not_a_failure_and_a_dry_run_fetches_nothing() -> None:
    captured = {"US_NVDA": "2026-12-16T20:59:00+00:00", "US_BK": "2026-07-23T19:01:15+00:00"}
    assert _run(captured, [], [])[0] == 0
    code, sync = _run(captured, ["--dry-run"], [])
    assert code == 0
    sync.assert_not_called()


def test_stops_without_the_vps_store() -> None:
    with (
        patch.dict("os.environ", {"LOCALDB_PATH": ""}),
        patch("sys.argv", ["refresh_left_behind_prices"]),
        patch.object(job, "TraceMoneyStore") as store,
    ):
        assert job.main() == 2
    store.assert_not_called()


def test_reads_the_stored_times_of_one_market(tmp_path) -> None:
    from backend.localdb.firestore import LocalFirestoreClient

    store = _Store()
    store.db = LocalFirestoreClient(str(tmp_path / "docs.sqlite3"))
    prices = store.db.collection("tm_latest_prices")
    prices.document("US_TEAM").set({"market": "US", "captured_at": "2026-11-13T20:59:00+00:00"})
    prices.document("IN_TCS").set({"market": "IN", "captured_at": "2026-04-29T10:00:00+00:00"})
    assert job.stored_price_times(store, "US") == {"US_TEAM": "2026-11-13T20:59:00+00:00"}
