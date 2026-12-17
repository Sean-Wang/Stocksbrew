from unittest import TestCase

from types import SimpleNamespace

from backend.scripts.sync_stock_metrics import _check_finviz_read, _merge_sparse_us_snapshot, _metrics_as_of


class SyncStockMetricsTests(TestCase):
    def test_sparse_us_snapshot_keeps_previous_rich_metrics(self) -> None:
        previous = {
            "instrument_id": "US_NVDA",
            "snapshot_date": "2026-06-24",
            "metrics": {f"metric_{i}": float(i) for i in range(20)},
            "zacks_meta": {"style_growth": "A"},
        }
        payload = {
            "instrument_id": "US_NVDA",
            "snapshot_date": "2026-07-01",
            "metrics": {"market_cap": 1_000.0},
            "zacks_meta": {"zacks_rank_label": "Strong Buy"},
            "source": "finviz+zacks",
        }

        merged = _merge_sparse_us_snapshot(payload, previous)

        self.assertEqual(merged["metrics"]["metric_19"], 19.0)
        self.assertEqual(merged["metrics"]["market_cap"], 1_000.0)
        self.assertEqual(merged["sparse_source_metric_count"], 1)
        self.assertEqual(merged["metrics_as_of"], "2026-06-24")  # the copy says how old its numbers are

    def test_old_numbers_are_never_carried_forward(self) -> None:
        payload = {"snapshot_date": "2026-12-13", "metrics": {"market_cap": 1.0}}
        rich = {f"metric_{i}": float(i) for i in range(20)}
        for previous in (
            {"snapshot_date": "2026-06-26", "metrics": rich},
            # last week's copy of June: fresh date, old numbers
            {"snapshot_date": "2026-12-06", "restored_from_snapshot_date": "2026-06-26", "metrics": rich},
            {"snapshot_date": "2026-12-06", "sparse_source_metric_count": 1, "metrics": rich},
            {"snapshot_date": "2026-12-06", "sparse_source_metric_count": 1, "metrics_as_of": "2026-11-15", "metrics": rich},
        ):
            self.assertEqual(_merge_sparse_us_snapshot(payload, previous), payload)

    def test_a_full_read_is_stamped_with_its_own_day(self) -> None:
        payload = {"snapshot_date": "2026-12-20", "metrics": {f"metric_{i}": 1.0 for i in range(20)}}
        merged = _merge_sparse_us_snapshot(payload, None)
        self.assertEqual(_metrics_as_of(merged), "2026-12-20")
        self.assertNotIn("sparse_source_metric_count", merged)

    def test_a_broken_page_reader_stops_the_run(self) -> None:
        thin = {str(i): SimpleNamespace(metrics={"market_cap": 1.0}) for i in range(40)}
        with self.assertRaises(RuntimeError):
            _check_finviz_read(thin, 40)
        full = {str(i): SimpleNamespace(metrics=dict.fromkeys(map(str, range(40)), 1.0)) for i in range(40)}
        _check_finviz_read(full, 40)
        _check_finviz_read(dict(list(thin.items())[:3]), 3)  # a handful of small names proves nothing
