# BidFlow - RFQ British Auction

Transparent supplier bidding with **auto-extending British Auctions**: bids in the last **X minutes** extend the close by **Y minutes**, never past the **forced close**.

Built for the GoComet Full-Stack Intern assignment (FastAPI + React + Postgres).

![Stack](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-61DAFB?logo=react&logoColor=black)
![Postgres](https://img.shields.io/badge/Postgres-4169E1?logo=postgresql&logoColor=white)
![License](https://img.shields.io/badge/demo-MIT-green)

## What reviewers should try (2-min path)

1. Open `/` → 3 seeded auctions already live.
2. Click the **Rotterdam** RFQ (trigger = *L1 change only*, X=10, Y=5).
3. Place a bid **higher** than L1 → toast says *“L1 unchanged, no extension”*, close doesn’t move.
4. Now undercut L1 → toast *“EXTENDED to …”*, activity log shows reason, countdown jumps.
5. Create a new RFQ with *Forced Close ≤ Bid Close* → clean validation error (rule §7).
6. Check `docs/HLD.md` + `docs/SCHEMA_DESIGN.md` + OpenAPI at `http://localhost:8000/docs`.

## Features

- **RFQ create** - name/ref, start/close/forced-close, pickup date, X/Y/trigger (a/b/c), ports
- **Quote submit** - carrier, freight/origin/destination, transit, validity → total + rank
- **Engine** - `backend/app/auction.py`: window check, rank-diff, L1-diff, `min(close+Y, forced)`
- **Listing** - ref, lowest bid, current close, forced close, status (Active/Closed/Force Closed + Upcoming), X/Y chips
- **Details** - bids sorted with L1/L2/L3, charge breakdown, config card, full activity log with reasons
- **Metrics** - total bids, avg bids/RFQ, active count (brief §4)

## Live deployment

| Service | URL |
|---|---|
| Web app | https://bid-flow-eta.vercel.app |
| API | https://bidflow-api.onrender.com (`/docs`, `/api/health`) |

- **Frontend** - Vercel, project root `frontend/`, auto-deploys `main`.
- **Backend** - Render Docker web service from `render.yaml` (rootDir `backend/`), auto-deploys `main`.
- Production builds call the Render API (`VITE_API_URL` overrides); CORS is restricted via `ALLOWED_ORIGINS`.

### Database (Neon Postgres)

The Render service is connected to **Neon Postgres** through the `DATABASE_URL` env var, so RFQs,
bids and the activity log persist across deploys and restarts. `backend/app/database.py` switches
to Postgres automatically; SQLite remains the zero-config local fallback.

To use another database, update `DATABASE_URL` on the Render service and redeploy. For Neon, use
the **pooled** connection string (the `-pooler` host) — the app already sets `pool_pre_ping`
and connection recycling for serverless Postgres.

## Run locally

```bash
# backend (needs Python 3.10+)
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
# → http://localhost:8000/docs

# frontend (needs Node 18+)
cd ../frontend
npm install
npm run dev
# → http://localhost:5173
```

Prod DB: `DATABASE_URL=postgresql://user:pass@localhost:5432/bidflow uvicorn app.main:app`
Demo default is SQLite `./bidflow.db` so it runs with zero setup.

## API

| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | uptime |
| GET | `/api/stats` | success metrics |
| GET/POST | `/api/rfqs` | list / create (validates forced > close) |
| GET | `/api/rfqs/{id}` | bids ranked + events |
| POST | `/api/rfqs/{id}/bids` | bid + extension result `{bid, extended, new_close}` |

## Structure

```text
BidFlow/
  backend/app/
    main.py          # FastAPI + CORS + seed demo
    models.py        # RFQ / Bid / AuctionEvent
    schemas.py       # Pydantic validation
    auction.py       # British-auction engine (pure, tested)
    routers/rfqs.py  # endpoints
  frontend/src/
    pages/Dashboard.jsx      # stats, active auctions, ending soon, activity
    pages/Auctions.jsx       # search, status/date filters, sort, countdowns
    pages/AuctionDetail.jsx  # L1 card, countdown, ranking, extensions, timeline
    pages/CreateRFQ.jsx      # sections + inline validation (X/Y/trigger)
    components/ui.jsx        # shell, badges, dialogs, toasts, skeletons
    api/client.js            # API base (Render in prod, Vite proxy in dev)
  docs/
    HLD.md + architecture.svg
    SCHEMA_DESIGN.md
```

## Rules recap

- `forced_close > bid_close > bid_start` enforced on create.
- Extension only if `now ∈ [close−X, close)` **and** trigger matches.
- `new_close = min(close+Y, forced_close)` - never exceeds forced.
- Rank = `ORDER BY total ASC, created_at ASC`.

---

Made for the GoComet review. Open an issue if the demo data needs a reset (`rm backend/bidflow.db` + restart).
