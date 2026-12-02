# BidFlow - RFQ British Auction

BidFlow is an RFQ (Request for Quote) platform for freight. A buyer publishes a shipment and a bidding window, suppliers submit quotes, and the lowest total leads the ranking (L1, L2, L3). Suppliers undercut each other in a reverse auction.

The auction behaves like a British auction: a bid in the last X minutes that matches the trigger moves the close by Y minutes. Extensions repeat but never pass the forced close, which prevents last-second sniping.

Built for the GoComet Full Stack Intern assignment with FastAPI, React and Postgres.

> Demo scope: there is no authentication. All auctions are visible to every visitor.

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

---

## 1. Project Overview

A buyer creates an RFQ with ports, cargo type, bid start, bid close and forced close. Suppliers submit quotes with freight, origin and destination charges, transit and validity. The backend totals each quote and ranks bids lowest first. Suppliers lower their totals to win: this is the reverse auction. A qualifying late bid extends the close, and the forced close is the hard stop.

## 2. Key Features

| Area | Implemented |
|---|---|
| RFQ management | Title, ports, container type, start/close/forced close, pickup date, X, Y, trigger; `forced_close > bid_close > bid_start`. |
| Bidding | Carrier, charge breakdown, transit, validity, remarks; total computed on the server. |
| Ranking | Total ascending, earliest bid breaks ties; L1/L2/L3 badges. |
| Triggers | Any bid, any rank change, or L1 change only. |
| Forced close | Extensions capped at the forced close; later bids rejected. |
| Activity | Append-only events for creation, bids and extensions, with reason and old/new close. |
| Live updates | 1-second countdown; list polls every 15 s; detail polls every 5 s while scheduled, active or extended. |

## 3. Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, Tailwind CSS 3, React Router 6, lucide-react, `fetch` |
| Backend | Python 3.11, FastAPI, Uvicorn, SQLAlchemy 2.0, Pydantic 2 |
| Database | SQLite locally; PostgreSQL in deployment via `DATABASE_URL` (psycopg2) |
| Containers | Docker images for API and web app, plus `docker-compose.yml` |
| Hosting | Vercel (frontend), Render (API) |
| API docs | OpenAPI at `/docs`, `/redoc` and `/openapi.json` |

No message broker, cache or background worker is used.

## 4. Architecture

The frontend is a static SPA that calls the FastAPI backend over JSON. Auction rules run synchronously in the request path, and SQLAlchemy persists state. More detail: [`docs/HLD.md`](docs/HLD.md).

![BidFlow high-level architecture](docs/architecture.png)

```mermaid
flowchart LR
    U["Buyer / supplier"] --> FE
    subgraph FRONTEND["Frontend - React + Vite"]
        FE["Dashboard, Auctions, Detail, Create RFQ"]
    end
    FE -->|"REST / JSON"| API
    subgraph BACKEND["Backend - FastAPI"]
        API["/api routes in routers/rfqs.py"]
        ENGINE["auction.py engine"]
        API --> ENGINE
    end
    ENGINE -->|"SQLAlchemy"| DB[("Postgres / SQLite")]
    DB --- RFQS["rfqs"]
    DB --- BIDS["bids"]
    DB --- EVENTS["auction_events"]
```

Bid request flow:

1. `POST /api/rfqs/{id}/bids` checks the auction status and computes the total.
2. The engine snapshots the ranking, saves the bid, ranks again and calls `evaluate_trigger()`.
3. A qualifying bid sets `bid_close = min(close + Y, forced_close)`, writes an `EXTENDED` event and returns the bid, extension result, new close and status.

## 5. Auction Extension Logic

Engine: [`backend/app/auction.py`](backend/app/auction.py).

| Term | Field | Meaning |
|---|---|---|
| Window X | `trigger_window_mins` | Minutes before close in which a bid counts as late. |
| Extension Y | `extension_mins` | Minutes added when a late bid triggers. |
| Current close | `bid_close` | Live deadline; moves on extension. |
| Original close | `bid_close_original` | Set at creation; never changes. |
| Forced close | `forced_close` | Hard stop. |

A bid is in the window when `close - X <= now < close`. The upper bound is exclusive, so a bid at or after the close is rejected.

| Trigger | Extends when |
|---|---|
| `BID_RECEIVED` | Any bid arrives in the window. |
| `ANY_RANK_CHANGE` | The supplier ordering changes (see the note below). |
| `L1_CHANGE` | The lowest bidder changes. |

Extension is capped:

```text
new_close = min(current_close + Y, forced_close)
```

If the auction is already at the forced close, the attempt is logged as blocked and the close does not move.

Example with close 12:00, forced 12:20, X = 10, Y = 5 and trigger `L1_CHANGE`:

| Time | Result |
|---|---|
| 11:49 | New L1, outside the window. No extension. |
| 11:52 | New L1. Close moves to 12:05. |
| 12:04 | New L1. Close moves to 12:10. |
| 12:09 | New L1. Close moves to 12:15. |
| 12:14 | New L1. Close moves to 12:20 (forced). |
| 12:17 | New L1. Capped at 12:20, so nothing moves; blocked attempt logged. |
| 12:20 | Any bid rejected: force closed. |

Note: `ANY_RANK_CHANGE` compares the full ordered bid sequence, and the new bid is part of it, so in practice an in-window bid always changes it. `L1_CHANGE` compares supplier positions directly.

## 6. Database Design

Three tables in [`backend/app/models.py`](backend/app/models.py), shared by SQLite and PostgreSQL. `rfqs` has many `bids` and many `auction_events`; both children use `rfq_id` with `ON DELETE CASCADE`.

| Table | Important columns | Notes |
|---|---|---|
| `rfqs` | `id`, `reference_id`, `title`, ports, `container_type`, `bid_start`, `bid_close`, `bid_close_original`, `forced_close`, `pickup_date`, `trigger_window_mins`, `extension_mins`, `trigger_type`, `created_at` | UUID string PK; `reference_id` unique and indexed; only `bid_close` moves. |
| `bids` | `id`, `rfq_id`, `carrier_name`, charges, `total_amount`, `transit_days`, `validity_days`, `remarks`, `created_at` | Indexed `rfq_id` FK; totals stored as floats; `created_at` breaks ties. |
| `auction_events` | `id`, `rfq_id`, `event_type`, `message`, `reason`, `old_close`, `new_close`, `created_at` | Append-only log; event types are `RFQ_CREATED`, `BID_PLACED`, `EXTENDED`. |

Status is derived on read (`Upcoming`, `Active`, `Closed`, `Force Closed`) and rank is computed in Python, so both stay current. Timestamps are UTC; SQLite drops tzinfo, so the API re-attaches it. Validation lives in Pydantic and the API, not in database `CHECK` constraints; amounts use `Float`, not `NUMERIC`. Tables are created with `create_all()`, so there are no migrations.

## 7. Project Structure

```text
BidFlow/
|-- backend/                  # FastAPI app
|   |-- Dockerfile, requirements.txt
|   `-- app/                  # main.py, database.py, models.py, schemas.py,
|                             # auction.py, routers/rfqs.py
|-- frontend/                 # React + Vite
|   |-- Dockerfile, package.json, vite.config.js
|   `-- src/                  # App.jsx, main.jsx, api/, components/, utils/,
|                             # pages/ (Dashboard, Auctions, AuctionDetail,
|                             # CreateRFQ, Suppliers, ActivityLog, Analytics,
|                             # Settings)
|-- docs/                     # HLD.md, SCHEMA_DESIGN.md, architecture.png
|-- docker-compose.yml
|-- render.yaml
`-- README.md
```

## 8. Getting Started

Prerequisites: Python 3.10+ (Docker: 3.11), Node.js 18+ (Docker: 20), optional Docker and PostgreSQL.

```bash
git clone https://github.com/Kaushalendra-Marcus/BidFlow.git && cd BidFlow
```

Backend:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate    # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

API at `http://localhost:8000`, Swagger at `/docs`. Startup runs `create_all()` and seeds three demo auctions (two with bids) when `rfqs` is empty. To reset SQLite data, stop the API, delete `backend/bidflow.db` from the repo root and restart.

Frontend:

```bash
cd frontend && npm install && npm run dev
```

Open `http://localhost:5173`; Vite proxies `/api` to port 8000.

Docker Compose (optional): `docker compose up --build` starts the web app on `:5173`, the API on `:8000` and PostgreSQL 16. The frontend image is a production build, so it uses `VITE_API_URL` if provided at build time, otherwise the deployed Render API.

## 9. Environment Variables

The backend reads the process environment with `os.getenv` (no `.env` loader); Vite reads `VITE_` variables at build time.

| Variable | Service | Default | Purpose |
|---|---|---|---|
| `DATABASE_URL` | Backend | `sqlite:///./bidflow.db` | SQLAlchemy URL; Postgres in deployment. |
| `ALLOWED_ORIGINS` | Backend | Vercel app and local ports | CORS allow list. |
| `VITE_API_URL` | Frontend | Render URL in production, proxy in dev | API base URL. |
| `PORT` | Backend runtime | `8000` fallback | Uvicorn port. |

```bash
export DATABASE_URL=postgresql://bidflow:bidflow@localhost:5432/bidflow
```

Use pooled URLs for hosted Postgres and keep secrets in the platform store; `render.yaml` leaves `DATABASE_URL` commented out.

## 10. API Documentation

Swagger: `http://localhost:8000/docs` (deployed: `https://bidflow-api.onrender.com/docs`). ReDoc: `/redoc`, schema: `/openapi.json`.

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/` | Service banner. |
| `GET` | `/api/health` | Health probe used by Render. |
| `GET` | `/api/stats` | Totals and averages; upcoming is excluded from active. |
| `GET` | `/api/rfqs` | List with status, lowest bid and counts. |
| `POST` | `/api/rfqs` | Create an RFQ (201). |
| `GET` | `/api/rfqs/{id}` | Detail with ranked bids and events. |
| `POST` | `/api/rfqs/{id}/bids` | Place a bid and return the extension result (201). |

```bash
curl -X POST http://localhost:8000/api/rfqs/<id>/bids \
  -H "Content-Type: application/json" \
  -d '{"carrier_name":"MSC","freight_charges":2380,"origin_charges":300,
       "destination_charges":390,"transit_days":24,"validity_days":14}'
```

The response contains `bid`, `extended`, `new_close`, `status` and `message`. `400` covers rule violations and closed auctions, `404` an unknown RFQ, `422` schema errors. Limits: title 3+ characters, X 1-120, Y 1-60, carrier 2+ characters, charges >= 0, transit 1-120, validity 1-180.

## 11. Demo Instructions

Seed data is created only when `rfqs` is empty, with timings relative to API start:

| RFQ | Trigger | X / Y | Timing | Bids |
|---|---|---|---|---|
| Nhava Sheva to Rotterdam | `L1_CHANGE` | 10 / 5 | closes in 42 min, forced in 4 h | 3, MSC L1 at $3,040 |
| Mundra to Jebel Ali | `BID_RECEIVED` | 15 / 5 | closed 20 min ago, forced in 2 h | none |
| Chennai to Singapore | `ANY_RANK_CHANGE` | 10 / 5 | closes in 3 h, forced in 8 h | 3 |

1. Start both servers and open `http://localhost:5173`.
2. Create an RFQ with bid start now, bid close in 3 minutes, forced close in 30 minutes, X = 10, Y = 5 and trigger "L1 change only".
3. The first bid becomes L1 and extends the close by 5 minutes.
4. A higher bid keeps L1, so no extension is applied and the toast explains why.
5. A lower bid takes L1 and extends again; check the extension history and timeline.
6. The seeded Rotterdam auction only extends in its final 10 minutes; Mundra already rejects bids as closed.

Forced close: keep undercutting until the close reaches the forced close. Further qualifying bids log "Extension triggered but already at Forced Close - no further extension.", and bids after the forced close are rejected.

## 12. Deployment

| Service | Platform | URL |
|---|---|---|
| Web app | Vercel | https://bid-flow-eta.vercel.app |
| API | Render (Docker, Singapore, free) | https://bidflow-api.onrender.com |

Both URLs were reachable when this README was updated; Render's free plan can idle the API, so the first request may be slow.

- Frontend: root `frontend/`, build `npm run build`, output `dist`. Production API base is `VITE_API_URL` or the Render URL.
- Backend: [`render.yaml`](render.yaml), root `backend/`, health check `/api/health`, auto-deploy on `main`.
- `DATABASE_URL` is set in the Render dashboard and not committed; without it SQLite is used and data is lost on redeploy.
- CORS allows `ALLOWED_ORIGINS` plus any `https://*.vercel.app` preview origin.

## 13. Design Decisions and Trade-offs

| Decision | Reason | Trade-off |
|---|---|---|
| Postgres in deployment, SQLite locally | Persistence with zero setup | SQLite returns naive datetimes, so UTC is re-attached |
| Synchronous extension in the request | No extra infrastructure | No row lock; concurrent bids could race |
| No Redis or Celery | Status is derived from the clock | No background notifications or auto-close jobs |
| Polling instead of WebSockets | Refresh-safe and simple to deploy | Up to 15 s list lag and 5 s detail lag |
| Status and rank computed on read | Always current | Recomputed on every request |
| `create_all` instead of migrations | One-command setup | Schema changes need manual handling |
| `ANY_RANK_CHANGE` compares full bid order | Simple snapshot diff | Behaves like `BID_RECEIVED` because the new bid changes the sequence |

---

Built for the GoComet Full Stack Intern assignment.
