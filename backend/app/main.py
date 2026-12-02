import os
from datetime import datetime, timezone, timedelta
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .database import engine, Base, SessionLocal
from . import models  # noqa: F401 - register tables
from .routers import rfqs
from .models import short_id

app = FastAPI(title="BidFlow - RFQ British Auction API", version="1.0.0")

# Explicit allow-list is required because credentials are enabled (wildcard "*"
# is rejected by browsers when allow_credentials=True).
_default_origins = (
    "https://bid-flow-eta.vercel.app,"
    "http://localhost:5173,"
    "http://127.0.0.1:5173"
)
allowed_origins = [
    o.strip()
    for o in os.getenv("ALLOWED_ORIGINS", _default_origins).split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    # Vercel previews + any localhost dev/preview port.
    allow_origin_regex=r"https://.*\.vercel\.app|http://localhost:\d+|http://127\.0\.0\.1:\d+",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(rfqs.router)


@app.on_event("startup")
def startup():
    Base.metadata.create_all(bind=engine)
    # seed demo data once
    db = SessionLocal()
    try:
        if db.query(models.RFQ).count() == 0:
            seed_demo(db)
    finally:
        db.close()


def seed_demo(db):
    """A couple of realistic auctions so the reviewer sees something immediately."""
    now = datetime.now(timezone.utc)
    demos = [
        {
            "reference_id": short_id(),
            "title": "Nhava Sheva → Rotterdam - 40ft × 6",
            "bid_start": now - timedelta(hours=2),
            "bid_close": now + timedelta(minutes=42),
            "forced_close": now + timedelta(hours=4),
            "pickup_date": now + timedelta(days=7),
            "trigger_window_mins": 10,
            "extension_mins": 5,
            "trigger_type": "L1_CHANGE",
            "origin_port": "Nhava Sheva",
            "destination_port": "Rotterdam",
            "container_type": "40ft Standard",
        },
        {
            "reference_id": short_id(),
            "title": "Mundra → Jebel Ali - 20ft × 12",
            "bid_start": now - timedelta(hours=5),
            "bid_close": now - timedelta(minutes=20),
            "forced_close": now + timedelta(hours=2),
            "pickup_date": now + timedelta(days=4),
            "trigger_window_mins": 15,
            "extension_mins": 5,
            "trigger_type": "BID_RECEIVED",
            "origin_port": "Mundra",
            "destination_port": "Jebel Ali",
            "container_type": "20ft Standard",
        },
        {
            "reference_id": short_id(),
            "title": "Chennai → Singapore - LCL 18 CBM",
            "bid_start": now - timedelta(minutes=30),
            "bid_close": now + timedelta(hours=3),
            "forced_close": now + timedelta(hours=8),
            "pickup_date": now + timedelta(days=10),
            "trigger_window_mins": 10,
            "extension_mins": 5,
            "trigger_type": "ANY_RANK_CHANGE",
            "origin_port": "Chennai",
            "destination_port": "Singapore",
            "container_type": "LCL",
        },
    ]
    carriers = [
        ("Maersk", 2450, 320, 410, 21),
        ("MSC", 2380, 300, 390, 24),
        ("Hapag-Lloyd", 2520, 310, 400, 19),
        ("CMA CGM", 2395, 295, 385, 22),
    ]
    for d in demos:
        r = models.RFQ(
            **d,
            bid_close_original=d["bid_close"],
        )
        db.add(r)
        db.flush()
        db.add(models.AuctionEvent(
            rfq_id=r.id,
            event_type="RFQ_CREATED",
            message=f"RFQ {r.reference_id} created - British Auction enabled (X={r.trigger_window_mins}m, Y={r.extension_mins}m, trigger={r.trigger_type}).",
            new_close=r.bid_close,
        ))
        # sprinkle a few bids on first + third rfq
        if "Rotterdam" in d["title"] or "Singapore" in d["title"]:
            for i, (c, f, o, dest, t) in enumerate(carriers[:3]):
                total = f + o + dest
                bt = now - timedelta(minutes=50 - i * 9)
                db.add(models.Bid(
                    rfq_id=r.id, carrier_name=c,
                    freight_charges=f - i * 30, origin_charges=o,
                    destination_charges=dest, total_amount=total - i * 30,
                    transit_days=t, validity_days=14, created_at=bt,
                ))
    db.commit()


@app.get("/")
def root():
    return {"service": "BidFlow API", "docs": "/docs", "health": "/api/health"}
