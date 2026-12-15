"""The latest Reddit scan, only while it is recent enough to use.

Reddit closed its public feeds on Nov 17, 2026. build_reddit_buzz keeps its last good scan when a fetch fails, so
without an age limit every reader (stock briefs, the pre-market score, earnings intel...) went on using the same posts
as today's chatter. Kept in step with lib/reddit-cues-shared.ts (isRedditFresh).
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

# A Friday-evening scan still has to cover a long weekend.
REDDIT_MAX_AGE_HOURS = 96


def _parse(value: Any) -> datetime | None:
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def is_reddit_fresh(scan: dict[str, Any] | None, now: datetime | None = None) -> bool:
    """By the newest post behind the scan when it says, else by when it was made; no readable time is not fresh."""
    times = [at for at in (_parse((scan or {}).get(key)) for key in ("window_end", "generated_at")) if at]
    if not times:
        return False
    return (now or datetime.now(timezone.utc)) - min(times) <= timedelta(hours=REDDIT_MAX_AGE_HOURS)


def load_reddit_snapshot(store: Any, market: str) -> dict[str, Any] | None:
    """``reddit_snapshots/{MARKET}__latest``, or None when it is missing or too old to use."""
    doc = store.db.collection("reddit_snapshots").document(f"{market.upper()}__latest").get()
    if not doc.exists:
        return None
    data = doc.to_dict() or {}
    return data if is_reddit_fresh(data) else None
