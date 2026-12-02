"""Core British Auction engine.

Rules implemented exactly per assignment PDF:
  - Trigger Window (X mins): monitor activity in [close - X, close)
  - Extension Duration (Y mins): close += Y on trigger
  - Triggers:
      a) BID_RECEIVED        -> any bid in window extends
      b) ANY_RANK_CHANGE     -> ranking order changed
      c) L1_CHANGE           -> lowest bidder changed
  - Never extend beyond forced_close (cap it).
  - Statuses: Upcoming / Active / Closed / Force Closed
"""

from datetime import datetime, timezone, timedelta
from typing import List, Tuple


def ensure_aware(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def compute_status(rfq, now: datetime | None = None) -> str:
    now = ensure_aware(now or datetime.now(timezone.utc))
    start = ensure_aware(rfq.bid_start)
    close = ensure_aware(rfq.bid_close)
    forced = ensure_aware(rfq.forced_close)

    if now < start:
        return "Upcoming"
    if now >= forced:
        return "Force Closed"
    # if current close has already reached forced time, closing == force closing
    if close >= forced:
        return "Force Closed" if now >= close else "Active"
    if now >= close:
        return "Closed"
    return "Active"


def ranked_bids(bids) -> List:
    """Sort by total asc, earliest first breaks ties."""
    return sorted(bids, key=lambda b: (b.total_amount, b.created_at))


def ranking_signature(ranked) -> Tuple:
    return tuple(b.id for b in ranked)


def l1_id(ranked) -> str | None:
    return ranked[0].id if ranked else None


def evaluate_trigger(
    *,
    trigger_type: str,
    before_ranked: List,
    after_ranked: List,
    now: datetime,
    current_close: datetime,
    window_mins: int,
) -> Tuple[bool, str]:
    """Returns (should_extend, reason)."""
    current_close = ensure_aware(current_close)
    now = ensure_aware(now)
    window_start = current_close - timedelta(minutes=window_mins)

    in_window = window_start <= now < current_close
    if not in_window:
        return False, f"Bid at {now.strftime('%H:%M:%S')} is outside trigger window (last {window_mins} mins). No extension."

    if trigger_type == "BID_RECEIVED":
        return True, (
            f"Bid received in last {window_mins} mins "
            f"(window {window_start.strftime('%H:%M')}–{current_close.strftime('%H:%M')}). "
            f"Extended by rule (a) Bid Received."
        )

    if trigger_type == "ANY_RANK_CHANGE":
        if ranking_signature(before_ranked) != ranking_signature(after_ranked):
            return True, (
                f"Supplier ranking changed in last {window_mins} mins "
                f"(rule b - Any Rank Change). Order went from "
                f"{len(before_ranked)} bids to {len(after_ranked)} with new ordering."
            )
        return False, f"Bid in window but ranking order unchanged. No extension (rule b)."

    if trigger_type == "L1_CHANGE":
        if l1_id(before_ranked) != l1_id(after_ranked):
            before_l1 = before_ranked[0].carrier_name if before_ranked else "-"
            after_l1 = after_ranked[0].carrier_name if after_ranked else "-"
            return True, (
                f"L1 changed from '{before_l1}' to '{after_l1}' in last {window_mins} mins. "
                f"Extended by rule (c) Lowest Bidder Change."
            )
        return False, "Bid in window but L1 unchanged. No extension (rule c)."

    return False, "Unknown trigger type."
