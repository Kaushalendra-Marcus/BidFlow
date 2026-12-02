from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from .. import models, schemas
from ..models import short_id
from ..auction import (
    ensure_aware, compute_status, ranked_bids,
    ranking_signature, l1_id, evaluate_trigger,
)

router = APIRouter(prefix="/api", tags=["rfqs"])


def _utc(dt):
    """SQLite drops tzinfo on read. Re-attach UTC so clients never guess."""
    return ensure_aware(dt) if dt is not None else None


def rfq_to_list_out(rfq: models.RFQ, now=None) -> dict:
    now = now or datetime.now(timezone.utc)
    ranked = ranked_bids(rfq.bids)
    ext_count = sum(1 for e in rfq.events if e.event_type == "EXTENDED")
    return {
        "id": rfq.id,
        "reference_id": rfq.reference_id,
        "title": rfq.title,
        "bid_start": _utc(rfq.bid_start),
        "bid_close": _utc(rfq.bid_close),
        "bid_close_original": _utc(rfq.bid_close_original),
        "forced_close": _utc(rfq.forced_close),
        "pickup_date": _utc(rfq.pickup_date),
        "trigger_window_mins": rfq.trigger_window_mins,
        "extension_mins": rfq.extension_mins,
        "trigger_type": rfq.trigger_type,
        "origin_port": rfq.origin_port,
        "destination_port": rfq.destination_port,
        "status": compute_status(rfq, now),
        "lowest_bid": ranked[0].total_amount if ranked else None,
        "bid_count": len(rfq.bids),
        "extension_count": ext_count,
    }


def rfq_to_detail_out(rfq: models.RFQ, now=None) -> dict:
    base = rfq_to_list_out(rfq, now)
    ranked = ranked_bids(rfq.bids)
    bids_out = []
    for i, b in enumerate(ranked, start=1):
        bids_out.append({
            "id": b.id,
            "carrier_name": b.carrier_name,
            "freight_charges": b.freight_charges,
            "origin_charges": b.origin_charges,
            "destination_charges": b.destination_charges,
            "total_amount": b.total_amount,
            "transit_days": b.transit_days,
            "validity_days": b.validity_days,
            "remarks": b.remarks or "",
            "rank": i,
            "is_l1": i == 1,
            "created_at": _utc(b.created_at),
        })
    events_out = [
        {
            "id": e.id,
            "event_type": e.event_type,
            "message": e.message,
            "reason": e.reason,
            "old_close": _utc(e.old_close),
            "new_close": _utc(e.new_close),
            "created_at": _utc(e.created_at),
        }
        for e in sorted(rfq.events, key=lambda x: x.created_at)
    ]
    base.update({"bids": bids_out, "events": events_out, "container_type": rfq.container_type})
    return base


@router.get("/health")
def health():
    return {"ok": True, "service": "bidflow"}


@router.get("/stats", response_model=schemas.StatsOut)
def stats(db: Session = Depends(get_db)):
    rfqs = db.query(models.RFQ).all()
    now = datetime.now(timezone.utc)
    counts = {"Active": 0, "Closed": 0, "Force Closed": 0}
    total_bids = 0
    for r in rfqs:
        s = compute_status(r, now)
        if s in counts:
            counts[s] += 1
        elif s == "Upcoming":
            counts["Active"] += 0  # upcoming counted separately on frontend
        total_bids += len(r.bids)
    total = len(rfqs)
    return {
        "total_rfqs": total,
        "active": counts["Active"],
        "closed": counts["Closed"],
        "force_closed": counts["Force Closed"],
        "total_bids": total_bids,
        "avg_bids_per_rfq": round(total_bids / total, 2) if total else 0,
    }


@router.get("/rfqs", response_model=list[schemas.RFQListOut])
def list_rfqs(db: Session = Depends(get_db)):
    rfqs = db.query(models.RFQ).order_by(models.RFQ.created_at.desc()).all()
    now = datetime.now(timezone.utc)
    return [rfq_to_list_out(r, now) for r in rfqs]


@router.post("/rfqs", response_model=schemas.RFQDetailOut, status_code=201)
def create_rfq(payload: schemas.RFQCreate, db: Session = Depends(get_db)):
    start = ensure_aware(payload.bid_start)
    close = ensure_aware(payload.bid_close)
    forced = ensure_aware(payload.forced_close)

    # ---- validation rules (section 7 of assignment) ----
    if not (close > start):
        raise HTTPException(400, "Bid Close must be after Bid Start.")
    if not (forced > close):
        raise HTTPException(400, "Forced Bid Close must be greater than Bid Close.")
    if payload.pickup_date and ensure_aware(payload.pickup_date) < start:
        raise HTTPException(400, "Pickup / Service date should not be before Bid Start.")

    rfq = models.RFQ(
        reference_id=short_id(),
        title=payload.title,
        bid_start=start,
        bid_close=close,
        bid_close_original=close,
        forced_close=forced,
        pickup_date=ensure_aware(payload.pickup_date) if payload.pickup_date else None,
        trigger_window_mins=payload.trigger_window_mins,
        extension_mins=payload.extension_mins,
        trigger_type=payload.trigger_type,
        origin_port=payload.origin_port,
        destination_port=payload.destination_port,
        container_type=payload.container_type,
    )
    db.add(rfq)
    db.flush()

    db.add(models.AuctionEvent(
        rfq_id=rfq.id,
        event_type="RFQ_CREATED",
        message=f"RFQ {rfq.reference_id} created - British Auction enabled (X={rfq.trigger_window_mins}m, Y={rfq.extension_mins}m, trigger={rfq.trigger_type}).",
        reason="",
        old_close=None,
        new_close=close,
    ))
    db.commit()
    db.refresh(rfq)
    return rfq_to_detail_out(rfq)


@router.get("/rfqs/{rfq_id}", response_model=schemas.RFQDetailOut)
def get_rfq(rfq_id: str, db: Session = Depends(get_db)):
    rfq = db.query(models.RFQ).filter(models.RFQ.id == rfq_id).first()
    if not rfq:
        raise HTTPException(404, "RFQ not found")
    return rfq_to_detail_out(rfq)


@router.post("/rfqs/{rfq_id}/bids", response_model=schemas.BidPlaceResult, status_code=201)
def place_bid(rfq_id: str, payload: schemas.BidCreate, db: Session = Depends(get_db)):
    rfq = db.query(models.RFQ).filter(models.RFQ.id == rfq_id).first()
    if not rfq:
        raise HTTPException(404, "RFQ not found")

    now = datetime.now(timezone.utc)
    status = compute_status(rfq, now)

    if status == "Upcoming":
        raise HTTPException(400, "Auction hasn't started yet.")
    if status == "Closed":
        raise HTTPException(400, "Auction is closed. Bidding stopped at Bid Close time.")
    if status == "Force Closed":
        raise HTTPException(400, "Auction is force-closed. No more bids allowed.")

    total = round((payload.freight_charges or 0) + (payload.origin_charges or 0) + (payload.destination_charges or 0), 2)

    # snapshot ranking BEFORE this bid (for ANY_RANK_CHANGE / L1_CHANGE detection)
    before_ranked = ranked_bids(list(rfq.bids))

    bid = models.Bid(
        rfq_id=rfq.id,
        carrier_name=payload.carrier_name.strip(),
        freight_charges=payload.freight_charges,
        origin_charges=payload.origin_charges,
        destination_charges=payload.destination_charges,
        total_amount=total,
        transit_days=payload.transit_days,
        validity_days=payload.validity_days,
        remarks=payload.remarks or "",
        created_at=now,
    )
    db.add(bid)
    db.flush()
    # collection was already loaded above - refresh so the new bid is visible
    db.refresh(rfq, attribute_names=["bids"])

    after_ranked = ranked_bids(list(rfq.bids))

    # log the bid first
    rank_of_new = next((i for i, b in enumerate(after_ranked, 1) if b.id == bid.id), len(after_ranked))
    db.add(models.AuctionEvent(
        rfq_id=rfq.id,
        event_type="BID_PLACED",
        message=f"{bid.carrier_name} bid ${total:,.2f} (Freight ${bid.freight_charges:,.0f} + Origin ${bid.origin_charges:,.0f} + Dest ${bid.destination_charges:,.0f}) - ranked L{rank_of_new}.",
        reason="",
    ))

    # ---- British auction extension check ----
    should_extend, reason = evaluate_trigger(
        trigger_type=rfq.trigger_type,
        before_ranked=before_ranked,
        after_ranked=after_ranked,
        now=now,
        current_close=rfq.bid_close,
        window_mins=rfq.trigger_window_mins,
    )

    extended = False
    old_close = ensure_aware(rfq.bid_close)

    if should_extend:
        proposed = old_close + timedelta(minutes=rfq.extension_mins)
        forced = ensure_aware(rfq.forced_close)
        capped = min(proposed, forced)
        if capped > old_close:
            rfq.bid_close = capped
            extended = True
            note = "" if proposed <= forced else f" Capped at Forced Close ({forced.strftime('%d %b %H:%M')}) - never exceeds forced close."
            db.add(models.AuctionEvent(
                rfq_id=rfq.id,
                event_type="EXTENDED",
                message=f"Auction extended {old_close.strftime('%H:%M')} → {capped.strftime('%H:%M')} (+{rfq.extension_mins}m).{note}",
                reason=reason,
                old_close=old_close,
                new_close=capped,
            ))
        else:
            # already at forced close - record that extension was blocked
            db.add(models.AuctionEvent(
                rfq_id=rfq.id,
                event_type="EXTENDED",
                message="Extension triggered but already at Forced Close - no further extension.",
                reason=reason,
                old_close=old_close,
                new_close=old_close,
            ))

    db.commit()
    db.refresh(bid)
    db.refresh(rfq)

    new_status = compute_status(rfq, datetime.now(timezone.utc))
    msg = "Bid placed"
    if extended:
        msg += f" - auction extended to {ensure_aware(rfq.bid_close).strftime('%d %b %H:%M')}"
    else:
        msg += f" - {reason}"

    new_rank = next((i for i, b in enumerate(ranked_bids(list(rfq.bids)), 1) if b.id == bid.id), 1)
    return {
        "bid": {
            "id": bid.id,
            "carrier_name": bid.carrier_name,
            "freight_charges": bid.freight_charges,
            "origin_charges": bid.origin_charges,
            "destination_charges": bid.destination_charges,
            "total_amount": bid.total_amount,
            "transit_days": bid.transit_days,
            "validity_days": bid.validity_days,
            "remarks": bid.remarks or "",
            "rank": new_rank,
            "is_l1": new_rank == 1,
            "created_at": bid.created_at,
        },
        "extended": extended,
        "new_close": rfq.bid_close,
        "status": new_status,
        "message": msg,
    }
