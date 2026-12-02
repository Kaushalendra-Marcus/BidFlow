"""Pydantic schemas - request / response shapes."""

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field, field_validator


# ---------- RFQ ----------

class RFQCreate(BaseModel):
    title: str = Field(..., min_length=3, examples=["Mumbai -> Rotterdam - 40ft x 4"])
    bid_start: datetime
    bid_close: datetime
    forced_close: datetime
    pickup_date: Optional[datetime] = None

    trigger_window_mins: int = Field(10, ge=1, le=120, description="X - trigger window in minutes")
    extension_mins: int = Field(5, ge=1, le=60, description="Y - extension duration in minutes")
    trigger_type: str = Field("BID_RECEIVED", description="BID_RECEIVED | ANY_RANK_CHANGE | L1_CHANGE")

    origin_port: str = "Nhava Sheva"
    destination_port: str = "Rotterdam"
    container_type: str = "40ft Standard"

    @field_validator("trigger_type")
    @classmethod
    def validate_trigger(cls, v: str):
        allowed = {"BID_RECEIVED", "ANY_RANK_CHANGE", "L1_CHANGE"}
        if v not in allowed:
            raise ValueError(f"trigger_type must be one of {allowed}")
        return v


class BidCreate(BaseModel):
    carrier_name: str = Field(..., min_length=2, examples=["Maersk"])
    freight_charges: float = Field(..., ge=0)
    origin_charges: float = Field(0, ge=0)
    destination_charges: float = Field(0, ge=0)
    transit_days: int = Field(14, ge=1, le=120)
    validity_days: int = Field(14, ge=1, le=180)
    remarks: str = ""


class BidOut(BaseModel):
    id: str
    carrier_name: str
    freight_charges: float
    origin_charges: float
    destination_charges: float
    total_amount: float
    transit_days: int
    validity_days: int
    remarks: str
    rank: int
    is_l1: bool
    created_at: datetime

    class Config:
        from_attributes = True


class EventOut(BaseModel):
    id: str
    event_type: str
    message: str
    reason: str
    old_close: Optional[datetime] = None
    new_close: Optional[datetime] = None
    created_at: datetime

    class Config:
        from_attributes = True


class RFQListOut(BaseModel):
    id: str
    reference_id: str
    title: str
    bid_start: datetime
    bid_close: datetime
    bid_close_original: datetime
    forced_close: datetime
    pickup_date: Optional[datetime] = None
    trigger_window_mins: int
    extension_mins: int
    trigger_type: str
    origin_port: str
    destination_port: str
    status: str
    lowest_bid: Optional[float] = None
    bid_count: int = 0
    extension_count: int = 0

    class Config:
        from_attributes = True


class RFQDetailOut(RFQListOut):
    bids: List[BidOut] = []
    events: List[EventOut] = []
    container_type: str = ""


class BidPlaceResult(BaseModel):
    bid: BidOut
    extended: bool
    new_close: datetime
    status: str
    message: str


class StatsOut(BaseModel):
    total_rfqs: int
    active: int
    closed: int
    force_closed: int
    total_bids: int
    avg_bids_per_rfq: float
