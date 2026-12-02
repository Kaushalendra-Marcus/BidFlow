# BidFlow - HLD (High-Level Design)

> Simplified RFQ system with **British Auction**-style bidding: open undercutting,
> auto-extension in the trigger window, and a hard forced close.

![Architecture](./architecture.png)

> Live Eraser diagram: [open in Eraser](https://app.eraser.io/workspace/04n4ePWHouhNccJOlCjF?diagram=pRXie3TP0OaT7jQjAWIO&layout=canvas)
> Full layered view: Frontend → API → Engine → Data, plus the 5-step bid flow. Rectangles only, no icons, no fill, no shadow.

## 1. Goals (from brief)

- Transparent, fair supplier competition
- No last-second sniping (auto-extend)
- More bids per RFQ → better final price for buyer

## 2. Architecture

```
              ┌─────────────────┐      REST/JSON       ┌──────────────────┐     SQLAlchemy      ┌──────────────┐
              │  React Frontend │ ───────────────────▶ │  FastAPI Backend │ ──────────────────▶ │   Postgres   │
              │ Vite + Tailwind │ ◀─────────────────── │   auction.py     │ ◀────────────────── │ (SQLite demo)│
              │ + lucide icons  │     polling 4–5s     │   engine         │                     └──────────────┘
              └─────────────────┘                      └──────────────────┘
```

| Layer | Choice | Why |
|---|---|---|
| Frontend | React 18, Vite, Tailwind, react-router, lucide-react | Fast to review, polished UX, live countdown + polling |
| Backend | FastAPI, SQLAlchemy 2.0, Pydantic v2 | Matches JD (FastAPI), clean validation, auto OpenAPI at `/docs` |
| DB | Postgres (prod) / SQLite file (demo) via `DATABASE_URL` | Zero-setup review, same schema works on Postgres |
| Time | All timestamps tz-aware UTC | Avoids window bugs around X/Y |

No auth / roles - out of scope for the assignment. Single reviewer flow: create RFQ → share link → suppliers bid.

## 3. Core flows

### 3.1 Create RFQ
1. Form validates: `bid_close > bid_start`, **`forced_close > bid_close`** (hard rule §7).
2. `POST /api/rfqs` stores `bid_close_original = bid_close`, `bid_close = bid_close` (mutable), plus X/Y/trigger.
3. Emits `RFQ_CREATED` event.

### 3.2 Place bid (+ possible extension) - the heart of the task
1. `POST /api/rfqs/{id}/bids` with carrier + freight/origin/destination + transit + validity.
2. Server computes `total = freight + origin + destination`.
3. Status check via `compute_status()`: reject if Upcoming/Closed/Force Closed.
4. Snapshot ranking **before** vs **after** (sorted by total asc, `created_at` breaks ties).
5. `evaluate_trigger()`:
   - in-window? `now ∈ [close − X, close)` - else no extension, bid still saved.
   - `(a) BID_RECEIVED` → extend on any in-window bid.
   - `(b) ANY_RANK_CHANGE` → extend only if ordering changed.
   - `(c) L1_CHANGE` → extend only if lowest bidder changed.
6. On trigger: `new_close = min(close + Y, forced_close)`. If `new_close > close`, persist + emit `EXTENDED` with reason. If already at forced close, log blocked extension.
7. Always emit `BID_PLACED` with rank (L1/L2/…).
8. Frontend shows toast: *extended* vs *placed without extension + reason*.

### 3.3 Read paths
- `GET /api/rfqs` → list with `lowest_bid`, `bid_count`, `extension_count`, computed `status`.
- `GET /api/rfqs/{id}` → same + `bids[]` ranked + `events[]` chronological activity log.
- `GET /api/stats` → success metrics: total RFQs, total bids, avg bids/RFQ, active count.

## 4. Non-functionals / trade-offs

- **Synchronous extension** (no Celery) - correct for assignment scale; race-safe enough with single DB write per bid. For scale: move to `SELECT … FOR UPDATE` on RFQ row + Redis lock, or Celery beat to flip Closed/Force Closed.
- **Polling over websockets** - simpler, survives refresh, good enough for 4s freshness. Upgrade path: SSE/WebSocket push on `EXTENDED`.
- **Cap, don't overshoot** - `min(proposed, forced)` guarantees §7 rule "never exceed forced close".

## 5. What I'd do with more time
Celery + Redis for close reminders, Postgres `FOR UPDATE` locking, supplier auth (JWT), file attachments for quotes, analytics chart (price vs time), Docker + CI deploy.
