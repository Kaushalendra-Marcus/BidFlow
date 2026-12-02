"""SQLAlchemy models for BidFlow RFQ British Auction."""

import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Float, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship

from .database import Base


def utcnow():
    return datetime.now(timezone.utc)


def short_id(prefix: str = "RFQ"):
    # human readable reference like RFQ-8F3K2A
    return f"{prefix}-{uuid.uuid4().hex[:6].upper()}"


class RFQ(Base):
    __tablename__ = "rfqs"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    reference_id = Column(String, unique=True, index=True, nullable=False)
    title = Column(String, nullable=False)

    bid_start = Column(DateTime(timezone=True), nullable=False)
    # this is the *current* close - it moves when auction extends
    bid_close = Column(DateTime(timezone=True), nullable=False)
    # snapshot of the original close at creation (for UI / metrics)
    bid_close_original = Column(DateTime(timezone=True), nullable=False)
    forced_close = Column(DateTime(timezone=True), nullable=False)
    pickup_date = Column(DateTime(timezone=True), nullable=True)

    # British auction config
    trigger_window_mins = Column(Integer, nullable=False, default=10)  # X
    extension_mins = Column(Integer, nullable=False, default=5)  # Y
    # BID_RECEIVED | ANY_RANK_CHANGE | L1_CHANGE
    trigger_type = Column(String, nullable=False, default="BID_RECEIVED")

    origin_port = Column(String, default="")
    destination_port = Column(String, default="")
    container_type = Column(String, default="40ft Standard")

    created_at = Column(DateTime(timezone=True), default=utcnow)

    bids = relationship("Bid", back_populates="rfq", cascade="all, delete-orphan", order_by="Bid.created_at")
    events = relationship("AuctionEvent", back_populates="rfq", cascade="all, delete-orphan", order_by="AuctionEvent.created_at")


class Bid(Base):
    __tablename__ = "bids"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    rfq_id = Column(String, ForeignKey("rfqs.id", ondelete="CASCADE"), nullable=False, index=True)

    carrier_name = Column(String, nullable=False)
    freight_charges = Column(Float, nullable=False, default=0)
    origin_charges = Column(Float, nullable=False, default=0)
    destination_charges = Column(Float, nullable=False, default=0)
    total_amount = Column(Float, nullable=False, default=0)

    transit_days = Column(Integer, nullable=False, default=7)
    validity_days = Column(Integer, nullable=False, default=14)
    remarks = Column(String, default="")

    created_at = Column(DateTime(timezone=True), default=utcnow)

    rfq = relationship("RFQ", back_populates="bids")


class AuctionEvent(Base):
    """Append-only activity log - bids, extensions, closes."""

    __tablename__ = "auction_events"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    rfq_id = Column(String, ForeignKey("rfqs.id", ondelete="CASCADE"), nullable=False, index=True)

    # RFQ_CREATED | BID_PLACED | EXTENDED | CLOSED | FORCE_CLOSED
    event_type = Column(String, nullable=False)
    message = Column(Text, nullable=False, default="")
    reason = Column(Text, nullable=False, default="")
    old_close = Column(DateTime(timezone=True), nullable=True)
    new_close = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(DateTime(timezone=True), default=utcnow)

    rfq = relationship("RFQ", back_populates="events")
