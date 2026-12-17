from types import SimpleNamespace
from unittest.mock import patch

import pytest

from backend.cloudrun.jobs import stock_facts_job as job


def test_a_failed_fundamentals_step_lets_the_rest_run_then_fails_the_job():
    ran = []

    def run(command, check):
        ran.append(command[2])
        return SimpleNamespace(returncode=1 if command[2].endswith("sync_stock_metrics") else 0)

    with (
        patch.object(job, "TraceMoneyStore"),
        patch.object(job, "_price_cohort_ids", return_value=["US_AAPL"]),
        patch.object(job.subprocess, "run", side_effect=run),
        patch("sys.argv", ["job", "--run-id", "t", "--market", "US"]),
        pytest.raises(RuntimeError, match="not refreshed"),
    ):
        job.main()
    assert ran[-1].endswith("materialize_views")
