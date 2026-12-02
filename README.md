# BidFlow - RFQ British Auction

BidFlow is a full-stack RFQ (Request for Quote) platform for freight shipments. A buyer publishes a shipment and a bidding window; suppliers submit quotes and undercut each other in a reverse auction. Any qualifying bid placed in the final **X minutes** of an auction extends the close by **Y minutes**, never beyond a hard **forced close**.

Built for the GoComet Full Stack Intern assignment with FastAPI, React and Postgres.

> Demo scope: there is no authentication or user management. All auctions are visible to every visitor.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Key Features](#2-key-features)
3. [Tech Stack](#3-tech-stack)
4. [Architecture](#4-architecture)
5. [Auction Extension Logic](#5-auction-extension-logic)
6. [Database Design](#6-database-design)
7. [Project Structure](#7-project-structure)
8. [Getting Started](#8-getting-started)
9. [Environment Variables](#9-environment-variables)
10. [API Documentation](#10-api-documentation)
11. [Demo Instructions](#11-demo-instructions)
12. [Deployment](#12-deployment)
13. [Design Decisions and Trade-offs](#13-design-decisions-and-trade-offs)
14. [Future Improvements](#14-future-improvements)

---

## 1. Project Overview

BidFlow models the procurement flow of a freight RFQ:

1. A buyer creates an RFQ with an origin port, a destination port, cargo type, a bid start time, a bid close time and a forced close time.
2. Suppliers place quotes. Each quote has freight, origin and destination charges, transit days and validity days.
3. The backend totals the quote and ranks all bids by total value, lowest first (`L1`, `L2`, `L3`, ...).
4. Suppliers compete by lowering their totals. This is the **reverse auction** part: the price is pushed down by competition.
5. The auction behaves like a **British auction**: late bids can move the deadline. If a bid arrives inside the last `X` minutes and matches the configured trigger, the close time moves forward by `Y` minutes.
6. Extensions repeat as long as qualifying bids keep arriving, but the close time can never pass the forced close.

The extension rule exists to prevent last-second sniping: a supplier cannot win purely by bidding in the final seconds, because that bid gives everyone else more time to respond.

---

## 2. Key Features

| Area | What is implemented |
|---|---|
| RFQ creation | Title, origin/destination ports, container type, bid start, bid close, forced close, optional pickup date, `X`, `Y` and trigger type. |
| Validation | `forced_close > bid_close > bid_start`; pickup date not before bid start; input ranges enforced by Pydantic. |
| Supplier bidding | Carrier name, freight/origin/destination charges, transit days, validity days, optional remarks. Total is computed on the server. |
| Ranking | Sorted by `total_amount` ascending; the earliest bid wins ties. `L1`/`L2`/`L3` badges, with `L1` highlighted. |
| Extension triggers | Three modes: any bid received, any rank change, or L1 change only. |
| Forced close | Extensions are capped at the forced close and never move it. Bids after the forced close are rejected. |
| Activity history | Append-only events for RFQ creation, bids and extensions, including the reason and the old/new close time. |
| Live updates | A 1-second countdown in the UI; the auction list polls every 15 seconds; auction details poll every 5 seconds while the auction is scheduled, active or extended. No WebSockets. |
| Buyer views | Dashboard with counters and recent auctions, filterable/sortable auction list, auction detail with ranking and timeline, and a global activity log. |
| Derived views | Suppliers and Analytics pages aggregate the existing RFQ and bid data in the browser. |

---

## 3. Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, Tailwind CSS 3, React Router 6, lucide-react, native `fetch` |
| Backend | Python 3.11, FastAPI 0.115, Uvicorn, SQLAlchemy 2.0 ORM, Pydantic 2 |
| Database | SQLite by default for local development; PostgreSQL in deployment through `DATABASE_URL` (psycopg2 driver) |
| Containerization | Docker images for the API (`python:3.11-slim`) and the web app (`node:20` build, `nginx:alpine` runtime), plus `docker-compose.yml` |
| Hosting | Frontend on Vercel, API as a Docker web service on Render |
| API docs | Auto-generated OpenAPI via FastAPI at `/docs` and `/redoc` |

No background worker, message broker, or cache is used.

---

## 4. Architecture

The frontend is a static single-page app. It talks to the FastAPI backend over JSON. All auction rules run synchronously in the backend request path, and SQLAlchemy persists the state.

![BidFlow high-level architecture](docs/architecture.png)

*High-level architecture diagram in `docs/architecture.png`. A longer written version is in [`docs/HLD.md`](docs/HLD.md).*

```mermaid
flowchart LR
    U["Buyer / supplier"] --> FE

    subgraph FRONTEND["Frontend - React 18 + Vite + Tailwind"]
        FE["Pages: Dashboard, Auctions, Auction detail, Create RFQ"]
    end

    FE -->|"REST / JSON"| API

    subgraph BACKEND["Backend - FastAPI"]
        API["API routes in routers/rfqs.py"]
        ENGINE["Auction engine in auction.py"]
        API --> ENGINE
    end

    ENGINE -->|"SQLAlchemy ORM"| DB[("Postgres in deployment / SQLite locally")]

    DB --- RFQS["rfqs"]
    DB --- BIDS["bids"]
    DB --- EVENTS["auction_events"]
```

**Request flow for a bid**

1. The React page posts the quote to `POST /api/rfqs/{rfq_id}/bids`.
2. The FastAPI route checks the auction status and computes the quote total.
3. The engine snapshots the ranking before the bid, saves the bid, then ranks again.
4. `evaluate_trigger()` decides whether the bid qualifies for an extension.
5. On a qualifying bid, the route updates `bid_close` with `min(close + Y, forced_close)` and writes an `EXTENDED` event.
6. The response returns the bid, whether the auction was extended, the new close time, the status and a human-readable message.

**Live update mechanism**

- Auction list: refetches every 15 seconds.
- Auction detail: refetches every 5 seconds while the auction is scheduled, active or extended.
- Countdowns: recalculated every second in the browser.
- Dashboard, Suppliers, Analytics and Activity Log: fetch once on page load.

---

## 5. Auction Extension Logic

The engine lives in [`backend/app/auction.py`](backend/app/auction.py).

| Term | Field | Meaning |
|---|---|---|
| Trigger window | `trigger_window_mins` (X) | How many minutes before the current close a bid counts as late. |
| Extension duration | `extension_mins` (Y) | How many minutes are added when a late bid triggers an extension. |
| Current close | `bid_close` | The live deadline. It moves when an extension happens. |
| Original close | `bid_close_original` | The close time set at creation. Never changes. |
| Forced close | `forced_close` | Hard stop. The close can never go beyond this time. |

**Window rule**

A bid is "in the window" when:

```text
close - X  <=  now  <  close
```

The lower bound is inclusive and the upper bound is exclusive. A bid placed at or after the current close is rejected because the auction is already closed.

**The three trigger modes**

| Trigger type | UI label | Extends when |
|---|---|---|
| `BID_RECEIVED` | Any bid in window | Any bid arrives inside the window. |
| `ANY_RANK_CHANGE` | Any rank change | The supplier ordering changes because of the bid. |
| `L1_CHANGE` | L1 change only | The lowest bidder changes because of the bid. |

**Forced-close enforcement**

```text
proposed_close = current_close + Y
new_close      = min(proposed_close, forced_close)
```

If `new_close` is greater than the current close, the auction is extended and an `EXTENDED` event is written with the reason. If the auction is already at the forced close, the extension is recorded as blocked and the close time stays the same. A bid never moves the forced close.

**Example**

Suppose the current close is 12:00, the forced close is 12:20, `X = 10` minutes and `Y = 5` minutes, with the `L1_CHANGE` trigger:

| Time | Event | Result |
|---|---|---|
| 11:49 | New L1 bid | Outside the window (before 11:50). No extension. |
| 11:52 | New L1 bid | Inside the window. Close moves to 12:05. |
| 12:02 | Bid that does not take L1 | Inside the new window, but L1 is unchanged. No extension. |
| 12:04 | New L1 bid | Close moves to 12:10. |
| 12:09 | New L1 bid | Close moves to 12:15. |
| 12:14 | New L1 bid | Close moves to 12:20 (the forced close). |
| 12:17 | New L1 bid | Proposed 12:25 is capped at 12:20, so nothing moves. The blocked attempt is logged. |
| 12:20 | Any bid | Rejected: the auction is force closed. |

**Implementation note on `ANY_RANK_CHANGE`**

The code compares the full ordered sequence of bid IDs before and after the new bid. Because the new bid is part of that sequence, an in-window bid always changes it, so in practice this mode behaves like `BID_RECEIVED`. Only `L1_CHANGE` compares supplier positions directly. This is listed under future improvements.

---

## 6. Database Design

Three tables are defined in [`backend/app/models.py`](backend/app/models.py). The same models run on SQLite and PostgreSQL.

**Relationships**

- One `rfqs` row has many `bids` rows.
- One `rfqs` row has many `auction_events` rows.
- Both child tables use `rfq_id` as a foreign key with `ON DELETE CASCADE`, and the ORM relationships also cascade deletes.

### `rfqs`

| Column | Type | Notes |
|---|---|---|
| `id` | String (UUID) | Primary key, generated in Python. |
| `reference_id` | String | Unique, indexed. Human-readable ID such as `RFQ-8F3K2A`. |
| `title` | String | RFQ name. |
| `bid_start` | DateTime (UTC) | Bidding opens. |
| `bid_close` | DateTime (UTC) | Current close. Mutable; moves on extension. |
| `bid_close_original` | DateTime (UTC) | Snapshot of the original close. |
| `forced_close` | DateTime (UTC) | Hard stop for extensions. |
| `pickup_date` | DateTime (UTC), nullable | Optional service date. |
| `trigger_window_mins` | Integer | `X`, constrained to 1-120 by the API. |
| `extension_mins` | Integer | `Y`, constrained to 1-60 by the API. |
| `trigger_type` | String | `BID_RECEIVED`, `ANY_RANK_CHANGE` or `L1_CHANGE`. |
| `origin_port`, `destination_port`, `container_type` | String | Shipment context. |
| `created_at` | DateTime (UTC) | Creation timestamp. |

### `bids`

| Column | Type | Notes |
|---|---|---|
| `id` | String (UUID) | Primary key. |
| `rfq_id` | String | Foreign key to `rfqs.id`, indexed. |
| `carrier_name` | String | Supplier name. |
| `freight_charges`, `origin_charges`, `destination_charges` | Float | Quote breakdown. |
| `total_amount` | Float | Stored total: freight + origin + destination, rounded to 2 decimals. |
| `transit_days` | Integer | 1-120. |
| `validity_days` | Integer | 1-180. |
| `remarks` | String | Optional note. |
| `created_at` | DateTime (UTC) | Also used as the tie-breaker when totals are equal. |

Ranking is computed at read time in Python: `ORDER BY total_amount ASC, created_at ASC`. No rank value is stored, so it cannot go stale.

### `auction_events`

Append-only activity log used by the auction timeline and the global activity page.

| Column | Type | Notes |
|---|---|---|
| `id` | String (UUID) | Primary key. |
| `rfq_id` | String | Foreign key to `rfqs.id`, indexed. |
| `event_type` | String | `RFQ_CREATED`, `BID_PLACED` or `EXTENDED`. |
| `message` | Text | Human-readable description, for example the bid amount and resulting rank. |
| `reason` | Text | Why an extension happened or was skipped. |
| `old_close`, `new_close` | DateTime (UTC), nullable | Set for extension events. |
| `created_at` | DateTime (UTC) | Ordering. |

**Notes**

- Auction status is not stored. It is derived from the current time on every read: `Upcoming`, `Active`, `Closed` or `Force Closed`.
- Timestamps are written in UTC. SQLite drops timezone info on read, so the API re-attaches UTC before serializing.
- Validation such as `forced_close > bid_close` is enforced in the API and Pydantic schemas, not with database `CHECK` constraints. Amounts use `Float`, not `NUMERIC`.
- Tables are created automatically on startup with `Base.metadata.create_all()`. There is no migration tool.
- `docs/SCHEMA_DESIGN.md` is an earlier design sketch. Where it differs from `models.py`, the code is authoritative.

---

## 7. Project Structure

```text
BidFlow/
|-- backend/
|   |-- Dockerfile
|   |-- requirements.txt
|   |-- bidflow.db                 # Local SQLite database, created on first run (gitignored)
|   `-- app/
|       |-- main.py                # FastAPI app, CORS, startup table creation, demo seed
|       |-- database.py            # Engine/session setup, SQLite and Postgres handling
|       |-- models.py              # RFQ, Bid, AuctionEvent
|       |-- schemas.py             # Pydantic request/response models and validation
|       |-- auction.py             # Status, ranking and extension engine
|       `-- routers/
|           `-- rfqs.py            # HTTP routes under /api
|-- frontend/
|   |-- Dockerfile
|   |-- index.html
|   |-- package.json
|   |-- vite.config.js             # Dev server on 5173, /api proxy to localhost:8000
|   |-- tailwind.config.js
|   `-- src/
|       |-- main.jsx, App.jsx      # Entry point and routes
|       |-- api/client.js          # API base URL and fetch wrapper
|       |-- components/ui.jsx      # Layout, badges, modals, toasts, skeletons, countdown
|       |-- utils/format.js        # Formatting and status helpers
|       `-- pages/
|           |-- Dashboard.jsx
|           |-- Auctions.jsx
|           |-- AuctionDetail.jsx
|           |-- CreateRFQ.jsx
|           |-- Suppliers.jsx
|           |-- ActivityLog.jsx
|           |-- Analytics.jsx
|           `-- Settings.jsx
|-- docs/
|   |-- HLD.md                     # High-level design
|   |-- SCHEMA_DESIGN.md           # Design notes (see the note in section 6)
|   `-- architecture.png           # Architecture diagram
|-- docker-compose.yml
|-- render.yaml                    # Render blueprint for the API
|-- .gitignore
`-- README.md
```

---

## 8. Getting Started

### Prerequisites

- Python 3.10 or newer (the Docker image uses 3.11).
- Node.js 18 or newer (the Docker image uses Node 20).
- Optional: Docker and Docker Compose.
- Optional: a PostgreSQL instance if you do not want to use SQLite.

### Clone the repository

```bash
git clone https://github.com/Kaushalendra-Marcus/BidFlow.git
cd BidFlow
```

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

- API: `http://localhost:8000`
- Swagger UI: `http://localhost:8000/docs`
- Health check: `http://localhost:8000/api/health`

**Database initialization**

On startup the app runs `Base.metadata.create_all()`. If the `rfqs` table is empty, it seeds three demo auctions, two of them with bids, timed relative to the server start.

**Reset local demo data (SQLite only)**

```bash
# From the repository root, with the API stopped:
rm backend/bidflow.db
# Restart uvicorn; tables and demo data are recreated.
```

If `DATABASE_URL` points to PostgreSQL, deleting the SQLite file has no effect. Reset the data with SQL instead.

**Optional: use PostgreSQL locally**

```bash
export DATABASE_URL=postgresql://bidflow:bidflow@localhost:5432/bidflow
uvicorn app.main:app --reload --port 8000
```

The app normalizes `postgres://` and `postgresql://` URLs to the bundled psycopg2 driver and enables connection pre-ping and recycling for serverless Postgres.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` to `http://localhost:8000`, so no API URL is needed in development.

### Docker Compose (optional)

```bash
docker compose up --build
```

- Web app: `http://localhost:5173`
- API: `http://localhost:8000`
- PostgreSQL 16 container with a `pgdata` volume, used by the API through `DATABASE_URL`

Note: the frontend image is a production Vite build, so at runtime it calls `VITE_API_URL` if it was set at build time, otherwise the deployed Render API. The included `frontend/Dockerfile` does not pass a build-time URL.

---

## 9. Environment Variables

The backend reads variables directly from the process environment with `os.getenv` (no `.env` loader). Set them in your shell or in the hosting dashboard. The frontend uses Vite's environment handling, so `VITE_` variables are read at build time.

| Variable | Service | Required | Default in code | Purpose |
|---|---|---|---|---|
| `DATABASE_URL` | Backend | No | `sqlite:///./bidflow.db` | SQLAlchemy connection string. Use a Postgres URL in deployment. |
| `ALLOWED_ORIGINS` | Backend | No | `https://bid-flow-eta.vercel.app,http://localhost:5173,http://127.0.0.1:5173` | Comma-separated CORS allow list. Vercel preview domains are also allowed by a regex. |
| `VITE_API_URL` | Frontend (build/dev) | No | Production: `https://bidflow-api.onrender.com`; dev: empty, uses the Vite proxy | API base URL. |
| `PORT` | Backend (runtime) | Set by Render | `8000` fallback in the Dockerfile | Port Uvicorn binds to inside the container. |

Safe local examples:

```bash
# SQLite (default, no configuration needed)
# Leave DATABASE_URL unset.

# Local PostgreSQL
export DATABASE_URL=postgresql://bidflow:bidflow@localhost:5432/bidflow

# CORS for a custom frontend origin
export ALLOWED_ORIGINS=http://localhost:5173,https://bid-flow-eta.vercel.app
```

For Neon or another hosted Postgres, use the pooled connection string and keep it in the platform's secret store. Never commit real credentials; `render.yaml` intentionally leaves `DATABASE_URL` commented out.

---

## 10. API Documentation

All application routes are prefixed with `/api`. FastAPI serves interactive documentation:

- Swagger UI: `http://localhost:8000/docs` (deployed: `https://bidflow-api.onrender.com/docs`)
- ReDoc: `http://localhost:8000/redoc`
- OpenAPI schema: `http://localhost:8000/openapi.json`

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/` | Service banner with links to docs and health. |
| `GET` | `/api/health` | Health probe, also used by Render. |
| `GET` | `/api/stats` | Total RFQs, active, closed, force closed, total bids, average bids per RFQ. Upcoming auctions are not counted as active. |
| `GET` | `/api/rfqs` | List RFQs with computed status, lowest bid, bid count and extension count. |
| `POST` | `/api/rfqs` | Create an RFQ. Returns `201` with the full detail payload. |
| `GET` | `/api/rfqs/{rfq_id}` | RFQ detail with ranked bids and the chronological event log. |
| `POST` | `/api/rfqs/{rfq_id}/bids` | Place a bid. Returns `201` with the bid, extension result, new close and status. |

**Create an RFQ**

```bash
curl -X POST http://localhost:8000/api/rfqs \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Nhava Sheva to Rotterdam - 40ft x 6",
    "bid_start": "2026-12-02T10:00:00Z",
    "bid_close": "2026-12-02T12:00:00Z",
    "forced_close": "2026-12-02T12:30:00Z",
    "pickup_date": "2026-12-09T09:00:00Z",
    "trigger_window_mins": 10,
    "extension_mins": 5,
    "trigger_type": "L1_CHANGE",
    "origin_port": "Nhava Sheva",
    "destination_port": "Rotterdam",
    "container_type": "40ft Standard"
  }'
```

**Place a bid**

```bash
curl -X POST http://localhost:8000/api/rfqs/<rfq_id>/bids \
  -H "Content-Type: application/json" \
  -d '{
    "carrier_name": "MSC",
    "freight_charges": 2380,
    "origin_charges": 300,
    "destination_charges": 390,
    "transit_days": 24,
    "validity_days": 14,
    "remarks": "Subject to space"
  }'
```

Response shape:

```json
{
  "bid": { "id": "...", "total_amount": 3070, "rank": 1, "is_l1": true },
  "extended": true,
  "new_close": "2026-12-02T12:05:00Z",
  "status": "Active",
  "message": "Bid placed - auction extended to 02 Dec 12:05"
}
```

**Validation and errors**

| Case | Response |
|---|---|
| `bid_close <= bid_start` | `400` "Bid Close must be after Bid Start." |
| `forced_close <= bid_close` | `400` "Forced Bid Close must be greater than Bid Close." |
| Pickup date before bid start | `400` "Pickup / Service date should not be before Bid Start." |
| Bid on upcoming, closed or force-closed auction | `400` with the matching reason. |
| Unknown RFQ ID | `404` "RFQ not found". |
| Schema violations (ranges, missing fields, trigger type) | `422` from FastAPI/Pydantic. |

Request limits: `title` at least 3 characters, `X` 1-120, `Y` 1-60, `trigger_type` one of the three modes, `carrier_name` at least 2 characters, charges `>= 0`, `transit_days` 1-120, `validity_days` 1-180.

---

## 11. Demo Instructions

### Seeded data

The demo seeds only when the `rfqs` table is empty. Timings are relative to the moment the API starts.

| RFQ | Trigger | X / Y | Timing at startup | Bids |
|---|---|---|---|---|
| Nhava Sheva to Rotterdam (40ft x 6) | `L1_CHANGE` | 10 / 5 | Closes in 42 minutes, forced close in 4 hours | 3 seeded bids |
| Mundra to Jebel Ali (20ft x 12) | `BID_RECEIVED` | 15 / 5 | Closed 20 minutes ago, forced close in 2 hours | No bids |
| Chennai to Singapore (LCL 18 CBM) | `ANY_RANK_CHANGE` | 10 / 5 | Closes in 3 hours, forced close in 8 hours | 3 seeded bids |

Current ranking on the Rotterdam auction: MSC at `$3,040.00` (L1), Hapag-Lloyd at `$3,170.00` (L2), Maersk at `$3,180.00` (L3).

### Create an RFQ and place bids

1. Start the backend and frontend, then open `http://localhost:5173`.
2. Go to **Auctions**, then **Create RFQ**.
3. Set bid start to now, bid close to 3 minutes from now, and forced close to 30 minutes from now. Use `X = 10`, `Y = 5`, trigger `L1 change only`.
4. On the auction page, click **Place bid** and submit a carrier name with freight charges. The first bid becomes L1 and, because the close is inside the 10-minute window, the auction extends by 5 minutes.
5. Place a second bid with a higher total. L1 does not change, so no extension is applied and the toast explains why.
6. Place a third bid below the current L1. L1 changes, the close moves forward again, and the extension history and timeline show the reason.

### Observe ranking and extensions on seeded data

- Open the Rotterdam auction. Its close is 42 minutes after startup and `X = 10`, so bids only extend it during the final 10 minutes. To see an immediate extension, use the RFQ you created in the steps above.
- Bid above `$3,040.00` during the final window: L1 does not change, so no extension is applied. Bid below it: the close moves by 5 minutes.
- Open the Chennai auction and place any in-window bid to see the `ANY_RANK_CHANGE` trigger in action.
- The Mundra auction is already closed. Bid attempts return `Auction is closed. Bidding stopped at Bid Close time.`

### Observe forced-close enforcement

Use an RFQ with a forced close close to the bid close. Keep placing lower bids to extend the auction until the close reaches the forced close. Further qualifying bids log "Extension triggered but already at Forced Close - no further extension." and the close does not move. After the forced close time, bids are rejected.

### Verify the activity history

The auction detail page shows the full timeline for one auction. The **Activity Log** page merges events across all auctions and can be filtered by event type or searched by RFQ ID.

---

## 12. Deployment

| Service | Platform | URL |
|---|---|---|
| Web app | Vercel | https://bid-flow-eta.vercel.app |
| API | Render (Docker, Singapore, free plan) | https://bidflow-api.onrender.com |

Both URLs responded successfully when this README was written. Render's free plan can idle the API, so the first request after a period of inactivity may be slow.

**Frontend**

- Root directory: `frontend/`
- Build command: `npm run build`
- Output directory: `dist`
- Production API base: `VITE_API_URL` if set, otherwise `https://bidflow-api.onrender.com`

**Backend**

- Deployed from [`render.yaml`](render.yaml) as a Docker web service.
- Root directory: `backend/`, Dockerfile: `backend/Dockerfile`.
- Health check: `/api/health`.
- Auto-deploy on `main`.

**Database**

- `DATABASE_URL` is configured in the Render dashboard and is not committed.
- With a Postgres URL, data persists across deploys. Without it, the service falls back to SQLite on Render's ephemeral filesystem, so data is lost on redeploy or restart.
- A pooled Neon connection string is recommended for serverless Postgres. The app already enables connection pre-ping and recycling.

**CORS**

`ALLOWED_ORIGINS` lists allowed origins, and any `https://*.vercel.app` origin is allowed through the regex in `main.py`. Credentials are enabled, which is why the origin list cannot be a wildcard.

---

## 13. Design Decisions and Trade-offs

| Decision | Reason | Trade-off |
|---|---|---|
| PostgreSQL in deployment, SQLite locally | Persistent data in production; zero setup for reviewers | SQLite returns naive datetimes, so the API re-attaches UTC on read |
| Synchronous extension inside the bid request | Simple, easy to reason about, no extra infrastructure | No row-level lock, so concurrent bids on the same RFQ could race. `SELECT ... FOR UPDATE` or a lock would be needed at scale |
| No Redis or Celery | The engine needs no cache, queue or scheduled job; status is derived from the clock | No background notifications or auto-close jobs |
| Polling instead of WebSockets | Works after refresh, simple to deploy, no connection state | Updates can lag by up to 15 seconds on the list and 5 seconds on the detail page |
| Status derived on read | No scheduler is needed to flip `Active` to `Closed` | Every request computes status; cheap here, but not free at large scale |
| Rank computed on read | Rank can never become stale after a new bid | Sorting runs in Python for each response |
| Amounts stored as `Float` | Fast to implement and fine for the demo | Floating-point money should be `NUMERIC`/`Decimal` in a real procurement system |
| `create_all` instead of migrations | Reviewers can run the app with one command | Schema changes need manual handling or a future Alembic setup |
| Open access, no auth | Out of scope for the assignment | Anyone with the link can create RFQs and bid |
| `ANY_RANK_CHANGE` compares full bid order | Straightforward snapshot comparison | Adds the new bid to the sequence, so it behaves like `BID_RECEIVED` in practice |
| CORS allow-list with Vercel regex | Supports preview deploys with credentials enabled | Origins must be maintained when domains change |

---

## 14. Future Improvements

- Add authentication and roles for buyers and suppliers, so suppliers only see their own quotes.
- Make `ANY_RANK_CHANGE` compare supplier positions instead of the full bid sequence.
- Use `SELECT ... FOR UPDATE` on the RFQ row, or a distributed lock, to make concurrent bids safe.
- Replace `Float` with `Numeric` and add database-level `CHECK` constraints.
- Introduce Alembic migrations instead of `create_all`.
- Push updates over SSE or WebSockets instead of polling.
- Add automated tests for the extension engine and API routes, plus a CI pipeline.
- Add pagination, server-side filtering and an index on `total_amount` for larger datasets.
- Notify suppliers when an auction is extended or about to close.
- Persist the Settings page (currently local component state only).
- Support quote attachments and richer shipment metadata.
- Parameterize `VITE_API_URL` as a Docker build argument so the compose frontend can target the local API.

---

Built for the GoComet Full Stack Intern assignment.
