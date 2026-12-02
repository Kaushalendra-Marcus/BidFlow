# BidFlow - Schema Design

Works on **PostgreSQL** (prod) and **SQLite** (demo). All datetimes `timestamptz`.
Totals are stored (not just computed) so ranking queries stay cheap.

## ER diagram

![Database schema](./schema.png)

```
 ┌──────────────────────┐        ┌──────────────────────┐
 │        rfqs          │        │         bids         │
 ├──────────────────────┤        ├──────────────────────┤
 │ id PK (uuid)         │──┐     │ id PK (uuid)         │
 │ reference_id UNIQUE  │  │  ┌──│ rfq_id FK → rfqs.id  │
 │ title                │  │  │  │ carrier_name         │
 │ bid_start timestamptz│  │  │  │ freight_charges NUM  │
 │ bid_close (mutable)  │  │  │  │ origin_charges NUM   │
 │ bid_close_original   │  │  │  │ destination_charges  │
 │ forced_close         │  │  │  │ total_amount NUM	idx │
 │ pickup_date          │  │  │  │ transit_days INT     │
 │ trigger_window_mins X│  │  │  │ validity_days INT    │
 │ extension_mins Y     │  │  │  │ remarks TEXT         │
 │ trigger_type ENUM*   │  │  │  │ created_at timestamptz
 │ origin_port          │  │  │  └──────────────────────┘
 │ destination_port     │  │  │
 │ container_type       │  │  │  ┌──────────────────────┐
 │ created_at           │  │  └──│    auction_events    │
 └──────────────────────┘     └──├──────────────────────┤
                                │ id PK (uuid)         │
                                │ rfq_id FK → rfqs.id  │
                                │ event_type ENUM**    │
                                │ message TEXT         │
                                │ reason TEXT          │
                                │ old_close timestamptz│
                                │ new_close timestamptz│
                                │ created_at timestamptz
                                └──────────────────────┘

 * trigger_type: BID_RECEIVED | ANY_RANK_CHANGE | L1_CHANGE
 ** event_type: RFQ_CREATED | BID_PLACED | EXTENDED | CLOSED | FORCE_CLOSED
```

## Tables

### rfqs
| col | type | notes |
|---|---|---|
| id | uuid PK | server-generated |
| reference_id | varchar UNIQUE | human ID e.g. `RFQ-8F3K2A` |
| title | varchar | RFQ name |
| bid_start / bid_close / forced_close | timestamptz | `bid_close` is **mutable** (moves on extension) |
| bid_close_original | timestamptz | snapshot for UI + “how much extended” |
| pickup_date | timestamptz nullable | service date |
| trigger_window_mins (X) | int 1–120 | default 10 |
| extension_mins (Y) | int 1–60 | default 5 |
| trigger_type | varchar | enum above |
| origin/destination/container | varchar | freight context |
| created_at | timestamptz | |

Constraints: `CHECK (bid_close > bid_start)`, `CHECK (forced_close > bid_close)` (also enforced in Pydantic + API for friendly errors).

### bids
| col | type | notes |
|---|---|---|
| id | uuid PK | |
| rfq_id | uuid FK CASCADE | indexed |
| carrier_name | varchar | supplier |
| freight/origin/destination | numeric | quote breakdown (assignment §5) |
| total_amount | numeric | **stored** = sum of three, rounded 2dp |
| transit_days / validity_days | int | from quote form |
| remarks | varchar | optional |
| created_at | timestamptz | tie-breaker for equal totals |

Ranking query: `ORDER BY total_amount ASC, created_at ASC` → L1, L2, … (computed in Python `ranked_bids()`, no stored rank to avoid staleness).

Indexes: `(rfq_id, total_amount)`, `(rfq_id, created_at)`.

### auction_events (activity log)
Append-only. Powers the Details → Activity timeline and §8 “reason for each extension”.
| col | notes |
|---|---|
| event_type | RFQ_CREATED / BID_PLACED / EXTENDED |
| message | human line, e.g. “MSC bid $3,070.00 - ranked L1.” |
| reason | extension rationale (trigger window + rule a/b/c) |
| old_close / new_close | null for bids, set for extensions |
| created_at | ordering |

## Status derivation (not stored)

```python
if now < bid_start:              → Upcoming
elif now >= forced_close:        → Force Closed
elif bid_close >= forced_close:
    → Active if now < bid_close else Force Closed
elif now >= bid_close:           → Closed
else:                            → Active
```

Why derived? A background tick isn't needed for correctness - reads always reflect wall-clock.

## Sample Postgres DDL (trimmed)

```sql
CREATE TABLE rfqs (
  id UUID PRIMARY KEY,
  reference_id VARCHAR UNIQUE NOT NULL,
  title VARCHAR NOT NULL,
  bid_start TIMESTAMPTZ NOT NULL,
  bid_close TIMESTAMPTZ NOT NULL,
  bid_close_original TIMESTAMPTZ NOT NULL,
  forced_close TIMESTAMPTZ NOT NULL,
  pickup_date TIMESTAMPTZ,
  trigger_window_mins INT NOT NULL DEFAULT 10,
  extension_mins INT NOT NULL DEFAULT 5,
  trigger_type VARCHAR NOT NULL DEFAULT 'BID_RECEIVED',
  CHECK (bid_close > bid_start),
  CHECK (forced_close > bid_close)
);
CREATE TABLE bids (
  id UUID PRIMARY KEY,
  rfq_id UUID REFERENCES rfqs(id) ON DELETE CASCADE,
  carrier_name VARCHAR NOT NULL,
  freight_charges NUMERIC NOT NULL DEFAULT 0,
  origin_charges NUMERIC NOT NULL DEFAULT 0,
  destination_charges NUMERIC NOT NULL DEFAULT 0,
  total_amount NUMERIC NOT NULL,
  transit_days INT NOT NULL DEFAULT 7,
  validity_days INT NOT NULL DEFAULT 14,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX ON bids (rfq_id, total_amount);
```
