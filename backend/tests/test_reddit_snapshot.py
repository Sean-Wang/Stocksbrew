import unittest
from datetime import datetime, timedelta, timezone

from backend.reddit_snapshot import is_reddit_fresh, load_reddit_snapshot
from backend.scripts.build_earnings_intel import _reddit_context
from backend.stock_intelligence import _load_reddit_by_ticker
from backend.watchlist_view import _load_ticker_read_models

NOW = datetime(2026, 12, 15, 7, 0, tzinfo=timezone.utc)


class _Doc:
    def __init__(self, data):
        self._data = data
        self.exists = data is not None

    def to_dict(self):
        return self._data


class _Store:
    """store.db.collection(...).document(...).get() over a dict of paths."""

    def __init__(self, docs):
        self.docs = docs
        self.db = self

    def collection(self, name):
        return _Collection(self.docs, name)

    def get_all(self, refs):
        return [ref.get() for ref in refs]


class _Collection:
    def __init__(self, docs, name):
        self.docs, self.name = docs, name

    def document(self, doc_id):
        return _Ref(self.docs.get(f"{self.name}/{doc_id}"))


class _Ref:
    def __init__(self, data):
        self.data = data

    def get(self):
        return _Doc(self.data)


def _scan(age_hours: float) -> dict:
    at = (datetime.now(timezone.utc) - timedelta(hours=age_hours)).isoformat()
    return {"generated_at": at, "window_end": at, "tickers": [{"ticker": "NVDA", "sentiment": "bearish", "summary": "CEO worry", "mention_count": 5}]}


class RedditSnapshotTest(unittest.TestCase):
    def test_the_scan_left_by_the_feed_shutdown_is_not_fresh(self) -> None:
        self.assertFalse(is_reddit_fresh({"generated_at": "2026-11-20T22:20:24.774687+00:00", "window_end": "2026-11-17T16:13:02+00:00"}, NOW))

    def test_old_posts_counted_again_are_not_fresh(self) -> None:
        self.assertFalse(is_reddit_fresh({"generated_at": "2026-12-15T06:00:00+00:00", "window_end": "2026-11-17T16:13:02+00:00"}, NOW))

    def test_generated_at_alone_and_unreadable_times(self) -> None:
        self.assertTrue(is_reddit_fresh({"generated_at": "2026-12-14T22:20:00Z"}, NOW))
        self.assertFalse(is_reddit_fresh({"generated_at": None, "window_end": "soon"}, NOW))
        self.assertFalse(is_reddit_fresh(None, NOW))

    def test_readers_use_a_recent_scan_and_ignore_an_old_one(self) -> None:
        fresh = _Store({"reddit_snapshots/US__latest": _scan(5)})
        old = _Store({"reddit_snapshots/US__latest": _scan(24 * 25)})
        self.assertIsNotNone(load_reddit_snapshot(fresh, "us"))
        self.assertIsNone(load_reddit_snapshot(old, "US"))
        self.assertIsNone(load_reddit_snapshot(_Store({}), "US"))
        self.assertEqual(_load_reddit_by_ticker(fresh, "US")["NVDA"]["mentions"], 5)
        self.assertEqual(_load_reddit_by_ticker(old, "US"), {})
        self.assertEqual(_reddit_context(fresh, "US", "NVDA")["mentions"], 5)
        self.assertEqual(_reddit_context(old, "US", "NVDA"), {})

    def test_watchlist_ticker_contexts_follow_the_newest_post(self) -> None:
        row = {"instrument_id": "US_NVDA", "ticker": "NVDA", "market": "US"}
        for context, kept in ((_scan(5), True), ({**_scan(5), "window_end": _scan(24 * 25)["window_end"]}, False)):
            store = _Store({"reddit_ticker_contexts/US__NVDA": context})
            _, reddit, _ = _load_ticker_read_models(store, [row])
            self.assertEqual("US_NVDA" in reddit, kept)


if __name__ == "__main__":
    unittest.main()
