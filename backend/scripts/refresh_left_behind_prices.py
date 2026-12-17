"""Price every US stock and fund whose stored price is older than the newest one we have.

The price lanes cover the core list plus what someone tracks or opened in the last 21 days
(prune_price_core_overrides). A stock that drops off that list keeps its page, and until Dec 17 2026 its last price
with it: TEAM showed $149.86 from Nov 13 while it traded at $122. Mutual funds never priced again after the day they
were added: every lane wants today's price, and theirs comes out hours after the close.

Runs in the ``after_close`` group, after the post-close lane. One batched Yahoo request set; a dead listing (EA, BK)
is asked for again and changes nothing. A mutual fund gets the newest price Yahoo has by then, usually the day before's.
"""
from __future__ import annotations

import argparse
import os
from collections import Counter

from backend.scripts.sync_price_snapshots import sync_price_snapshots
from backend.storage import TraceMoneyStore

DEFAULT_UNIVERSE = "us_core_155"
# The newest day has to be a day the market priced: on a US holiday the futures and foreign indexes (a dozen of ~1,170)
# carry the holiday's date, and everything else would look left behind (Nov 26: 1,146 of 1,158).
MARKET_DAY_SHARE = 0.25


def left_behind(captured: dict[str, str]) -> list[str]:
    """Instrument ids priced before the newest day that at least MARKET_DAY_SHARE of them carry, oldest first."""
    days = {instrument_id: str(stamp or "")[:10] for instrument_id, stamp in captured.items()}
    shared = [day for day, count in Counter(days.values()).items() if day and count >= MARKET_DAY_SHARE * len(days)]
    newest = max(shared, default="")
    return sorted((item for item in days if days[item] < newest), key=lambda item: (days[item], item))


def stored_price_times(store: TraceMoneyStore, market: str) -> dict[str, str]:
    rows = store.db.collection("tm_latest_prices").where("market", "==", market).select(["captured_at"]).stream()
    return {str(row.id).upper(): str((row.to_dict() or {}).get("captured_at") or "") for row in rows}


def main() -> int:
    parser = argparse.ArgumentParser(description="Price the stocks and funds the daily lanes left out")
    parser.add_argument("--dry-run", action="store_true", help="List them, fetch and write nothing")
    args = parser.parse_args()

    if not os.getenv("LOCALDB_PATH"):
        print("[left-behind prices] LOCALDB_PATH is not set: this step writes to the VPS store only")
        return 2
    store = TraceMoneyStore()
    captured = stored_price_times(store, "US")
    ids = left_behind(captured)
    print(f"[left-behind prices] {len(ids)} of {len(captured)} are older than the newest price: {', '.join(ids[:40])}")
    if args.dry_run or not ids:
        return 0
    result = sync_price_snapshots(
        market="US",
        universe_id=store.get_active_price_universe("US") or DEFAULT_UNIVERSE,
        session_phase="manual",  # takes the last session's price; the live phases refuse anything but today's
        instrument_ids=ids,
        merge_market_snapshot=True,
        not_before=captured,
        store=store,
    )
    saved = set(result["instrument_ids"])
    missed = [item for item in ids if item not in saved]
    print(f"[left-behind prices] priced {len(saved)} of {len(ids)}; nothing newer for {', '.join(missed[:40]) or 'none'}")
    # Not a failed step: on a holiday only dead listings may be left, and a feed outage already fails the price lanes.
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
