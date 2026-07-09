# System Design: Classic Problems — Volume 3
### Google Maps · Airbnb / Hotel Booking · Pastebin

> **How to use this guide:** These three problems each represent a unique design class not covered in the previous volumes. Google Maps introduces routing algorithms. Airbnb introduces the double-booking prevention problem. Pastebin is a warm-up problem asked at almost every company.

> This file is a companion to:
> - `system-design-concepts.md` — core building blocks + 11 classic problems
> - `system-design-classic-problems-2.md` — key-value store, Netflix, proximity, stock exchange, ad clicks, monitoring

---

## Table of Contents

- [1. Design Google Maps](#1-design-google-maps)
- [2. Design Airbnb / Hotel Booking](#2-design-airbnb--hotel-booking)
- [3. Design a Pastebin](#3-design-a-pastebin)

---

## 1. Design Google Maps

### Why this problem is unique

Google Maps is not primarily a storage or throughput problem — it's a **graph algorithm problem** with a geospatial data challenge layered on top. The three core sub-problems are:
1. **Routing:** Given a start and end location, find the fastest (or shortest) path
2. **Map tile serving:** Displaying the visual map at any zoom level, anywhere in the world, fast
3. **Real-time traffic:** Updating travel time estimates with live traffic conditions

---

### The Road Network as a Graph

The entire road network of the world is represented as a **directed weighted graph**:
- **Nodes:** Road intersections (and some intermediate points on long roads)
- **Edges:** Road segments between intersections
- **Edge weight:** Travel time (not distance — faster roads have lower weights even if longer)

```
Node A (intersection at 5th Ave & 42nd St)
Node B (intersection at 5th Ave & 43rd St)
Edge A→B: weight = 45 seconds (typical travel time)
Edge B→A: weight = 45 seconds (same road, both directions)

One-way street:
Node C → Node D: edge exists, weight = 30 seconds
Node D → Node C: no edge (can't go back)
```

Google's road graph has approximately **500 million nodes and 1 billion edges** globally. This doesn't fit in memory on a single machine. It's partitioned geographically across many servers.

---

### Routing algorithms

**Dijkstra's algorithm** is the classic shortest-path algorithm. Given a source node, it finds the shortest path to all other nodes.

How it works:
1. Start with the source node at distance 0, all others at infinity
2. Repeatedly pick the unvisited node with the smallest known distance
3. Update the distances of its neighbors
4. Repeat until the destination is reached

```
Priority queue: [(cost=0, node=A)]
Visit A: neighbors B(cost=45), C(cost=90)
Queue: [(cost=45, node=B), (cost=90, node=C)]
Visit B: neighbors D(cost=45+60=105), E(cost=45+30=75)
Queue: [(cost=75, node=E), (cost=90, node=C), (cost=105, node=D)]
...
```

Time complexity: O((V + E) log V) with a priority queue. For a graph with 500M nodes and 1B edges, this is too slow for a single query. A naïve Dijkstra from New York to Los Angeles would explore millions of nodes before finding the answer.

**Optimizations for large graphs:**

**A* (A-Star):** Dijkstra with a heuristic. Instead of exploring in pure cost order, A* uses `f(n) = g(n) + h(n)` where `g(n)` is the known cost to reach node n, and `h(n)` is an estimated cost from n to the destination (typically straight-line distance). A* explores nodes that are both cheap to reach AND close to the destination — much more directed than Dijkstra.

```
A* explores ~10x fewer nodes than Dijkstra for typical routing queries
For NYC to LA: Dijkstra might explore 10M nodes; A* explores ~500K
```

**Bidirectional search:** Run Dijkstra simultaneously from the source and the destination. When the two frontiers meet, you've found the shortest path. Reduces explored nodes from O(V) to O(√V) for uniformly weighted graphs.

**Contraction Hierarchies (CH):** The technique Google Maps actually uses for highway-scale routing. Pre-process the graph by adding "shortcut" edges that represent the fastest path between two nodes through contracted intermediate nodes. At query time, the search only explores high-importance nodes (highways first, local roads last). Queries complete in milliseconds even for cross-country routes.

**Multi-level routing:**
Google Maps uses a hierarchical approach:
1. Local level: actual street graph
2. Regional level: pre-computed fastest routes between major junctions
3. Highway level: interstate and motorway graph

A route from Chicago to Boston: go from origin to nearest highway on-ramp (local graph), traverse the highway graph, descend to local roads near the destination.

---

### Real-time traffic

Static edge weights (45 seconds from A to B) become inaccurate during rush hour or accidents. Google Maps incorporates real-time data to update weights dynamically.

**Data sources for traffic:**
- **Anonymous GPS traces from Android/iPhone:** Millions of users' phones report their speed and location. If many users on I-95 are moving at 10 mph instead of 65 mph, the road is congested.
- **Historical patterns:** "Tuesday 5 PM on this road is always slow." Predicted based on years of historical data.
- **Incident reports:** User-reported accidents, road closures, police stops (Waze integration).

**Map Reduce over GPS data:**
```
Input: billions of (lat, lng, timestamp, speed) records per day
Map: for each record, snap to nearest road segment → (segment_id, speed)
Reduce: group by segment_id → compute average speed per segment per time window
Output: edge weight updates for the routing graph
```

This runs continuously (streaming, not batch). Routing queries use the latest edge weights.

**ETAs and arrival time predictions:** The routing algorithm computes a path with weighted edges. The ETA is the sum of edge weights on the path. Google's ETA predictions also factor in:
- Time to reach the on-ramp (different from current traffic)
- Traffic patterns that are likely as time passes during the journey (you leave now, but will reach the merge in 20 minutes — what will traffic be like there then?)

---

### Map tile serving

The visual map is not a single image — it's a pyramid of tiles at different zoom levels.

**The tile pyramid:**
- Zoom 0: 1 tile for the entire world (256×256 pixels)
- Zoom 1: 4 tiles (2×2 grid)
- Zoom 2: 16 tiles (4×4 grid)
- ...
- Zoom 18: 68 billion tiles (city-block level detail)

At zoom level z, the world is divided into `4^z` tiles, each 256×256 pixels. Each tile is a PNG or WebP image pre-rendered from the vector map data.

**Total storage for all zoom levels:**
```
Zoom 0–14 (overview to neighborhood level): ~40 GB
Zoom 15–18 (street level): ~300 GB per zoom level
Total: ~1.5 TB for a full world map
```

These tiles are static (they don't change unless a road is built or a building is demolished). They're ideal CDN content — heavily cached at edge nodes globally. A user in Tokyo loading a map of Tokyo gets tiles from a CDN PoP in Tokyo with ~2ms latency.

**Vector tiles (modern approach):** Rather than rasterizing images server-side, newer map systems (Mapbox, Google Maps now partially) send vector data (geometric shapes, road coordinates, labels) to the client. The client renders the map using the device's GPU. Advantages:
- Smooth zooming (no pixelation between zoom levels)
- Customizable appearance (change road colors, hide certain layers)
- Smaller data transfer (geometry is more compact than images)
- Works offline (download vector data once, render locally)

---

### System architecture

```
Routing Service:
  Client sends (origin, destination)
  → GeoEncoding: convert addresses to (lat, lng)
  → Snap to road graph nodes
  → Contraction Hierarchy query (in-memory graph, partitioned by region)
  → Return path + ETA

Traffic Ingestion Pipeline:
  GPS data stream (Kafka) → Flink stream processor
  → Compute real-time speed per road segment
  → Update edge weights in routing graph (background, not blocking queries)

Map Tiles:
  Vector map data (PostGIS DB + OSM data) → pre-rendered tile images
  → Stored in distributed object store (GCS/S3)
  → Served via CDN globally
  → Client requests tiles for current viewport as user pans/zooms
```

---

### Key design decisions to call out

1. **Contraction Hierarchies** for routing — millisecond queries on a planet-scale graph
2. **CDN-based tile serving** — tiles are perfect CDN content (static, frequently re-requested)
3. **Crowd-sourced traffic data** — millions of users' GPS traces update edge weights continuously
4. **Bidirectional search** reduces computation significantly for long routes
5. **Geo-partitioning** of the road graph — each partition server handles a geographic region

---

## 2. Design Airbnb / Hotel Booking

### Why this problem is unique

At its core, hotel booking is a **concurrent reservation problem**: how do you prevent two users from booking the last available room simultaneously? This is a specific distributed systems challenge that doesn't arise in most other design problems.

The naive solution (check availability → if available → book) has a **race condition**: between the check and the booking, another user can book the same room.

---

### The data model

```sql
listings (
  id          UUID PRIMARY KEY,
  host_id     UUID,
  name        TEXT,
  price       DECIMAL,
  max_guests  INT,
  location    GEOGRAPHY
)

reservations (
  id               UUID PRIMARY KEY,
  listing_id       UUID REFERENCES listings(id),
  user_id          UUID,
  check_in         DATE,
  check_out        DATE,
  status           ENUM('pending', 'confirmed', 'cancelled'),
  created_at       TIMESTAMP
)
```

**Availability:** A listing is available for dates [check_in, check_out) if there is no confirmed reservation with overlapping dates.

---

### The double-booking problem

Two users, Alice and Bob, simultaneously try to book the same listing for July 4–7.

**Race condition (without protection):**
```
Thread A (Alice):                    Thread B (Bob):
  SELECT count(*) FROM reservations   SELECT count(*) FROM reservations
  WHERE listing_id = X               WHERE listing_id = X
  AND dates overlap July 4-7         AND dates overlap July 4-7
  → count = 0 (available!)           → count = 0 (available!)

  INSERT INTO reservations ...        INSERT INTO reservations ...
  (Alice's reservation created)       (Bob's reservation created — DOUBLE BOOKING)
```

Both threads check availability before either has committed. Both see "available." Both proceed to book. The listing is now double-booked.

---

### Solution 1: Database-level constraint (best approach)

Add a **partial unique index** or use a **serializable isolation level** to prevent overlapping reservations at the database level.

**Approach: Serializable isolation + SELECT FOR UPDATE**

```sql
BEGIN TRANSACTION ISOLATION LEVEL SERIALIZABLE;

-- Lock the rows we're about to read
SELECT id FROM reservations
WHERE listing_id = 'X'
  AND status = 'confirmed'
  AND check_in < '2025-07-07'
  AND check_out > '2025-07-04'
FOR UPDATE;

-- If no rows returned (no overlap), proceed with insert
INSERT INTO reservations (listing_id, user_id, check_in, check_out, status)
VALUES ('X', 'alice', '2025-07-04', '2025-07-07', 'confirmed');

COMMIT;
```

`FOR UPDATE` acquires an exclusive lock on the rows returned. If Bob runs the same query simultaneously:
- Alice's transaction runs first and acquires the lock
- Bob's transaction **waits** at `FOR UPDATE` until Alice commits
- After Alice commits, Bob's query finds Alice's new reservation (overlap!) → Bob gets an error → "Sorry, just got booked"

This is **pessimistic locking**: assume conflicts will happen and lock proactively.

**Approach: Optimistic locking (version number)**

```sql
-- Read current state + version
SELECT id, version FROM reservations WHERE listing_id = X;

-- Insert with version check
INSERT INTO reservations (..., version) VALUES (..., 1)
  ON CONFLICT DO NOTHING;

-- Or update: only succeed if version matches
UPDATE reservations SET ... WHERE id = Y AND version = 1;
-- If 0 rows affected: someone else updated first → retry
```

Optimistic locking doesn't hold database locks — it's faster under low contention but requires retry logic when conflicts occur.

---

### Solution 2: Reservation status + expiry (two-phase booking)

Instead of booking immediately, introduce a **hold** state:

```
Step 1: Create a "pending" reservation (hold for 10 minutes)
Step 2: User completes payment
Step 3: Reservation becomes "confirmed"

If no payment in 10 minutes: reservation expires, listing becomes available again
```

```sql
-- The constraint: no two confirmed/pending reservations can overlap
CREATE UNIQUE INDEX no_overlap_reservations ON reservations (
  listing_id, daterange(check_in, check_out)
)
WHERE status IN ('confirmed', 'pending');
-- (PostgreSQL supports exclusion constraints for range overlap)
```

**PostgreSQL EXCLUDE constraint** (the cleanest solution for range overlap):

```sql
CREATE TABLE reservations (
  ...
  listing_id  UUID,
  check_in    DATE,
  check_out   DATE,
  status      TEXT,

  EXCLUDE USING GIST (
    listing_id WITH =,
    daterange(check_in, check_out) WITH &&
  ) WHERE (status != 'cancelled')
);
```

This tells PostgreSQL: "No two non-cancelled reservations for the same listing may have overlapping date ranges." The database enforces this as a hard constraint — any INSERT that would create an overlap fails with a constraint violation. **Double booking is impossible at the database level.**

---

### Search: finding available listings

The core search query: "Find listings in Paris with capacity ≥ 2, available July 4–7, priced under $150/night."

**Availability check at search time:**

```sql
SELECT l.*
FROM listings l
WHERE l.location && ST_MakeEnvelope(...)  -- in Paris bounding box
  AND l.max_guests >= 2
  AND l.price <= 150
  AND NOT EXISTS (
    SELECT 1 FROM reservations r
    WHERE r.listing_id = l.id
      AND r.status != 'cancelled'
      AND r.check_in < '2025-07-07'
      AND r.check_out > '2025-07-04'
  );
```

This is expensive at scale: the `NOT EXISTS` subquery checks every non-cancelled reservation for every matching listing. With millions of listings and reservations, this query is too slow for real-time search.

**Precomputed availability calendar:**

```sql
listing_availability (
  listing_id  UUID,
  date        DATE,
  available   BOOLEAN,
  PRIMARY KEY (listing_id, date)
)
```

For each listing, maintain one row per date. When a reservation is created, mark those dates as unavailable. When a reservation is cancelled, mark them available again.

Search query becomes:
```sql
SELECT listing_id
FROM listing_availability
WHERE date >= '2025-07-04' AND date < '2025-07-07'
GROUP BY listing_id
HAVING BOOL_AND(available) = true;  -- all dates in range must be available
```

With an index on `(listing_id, date, available)`, this is fast. Update the calendar asynchronously when reservations are created or cancelled.

---

### Pricing

Airbnb pricing is not static. Hosts set base prices, and the platform applies dynamic pricing based on:
- **Seasonal demand:** Hotels near a beach cost more in summer
- **Events:** Prices spike during conferences, concerts, holidays
- **Supply/demand:** If listings in Paris are filling up for a weekend, prices increase
- **Day of week:** Friday/Saturday nights cost more than Tuesday nights

These factors are computed offline (ML models, rules engines) and stored as price adjustments per listing per date, then applied at search and booking time.

---

### System architecture

```
Search:
  Client → Search Service
    → Availability Service (reads listing_availability table, Redis cache)
    → Geospatial Service (PostGIS / Elasticsearch geo queries)
    → Ranking Service (ML-based scoring)
    → Return ranked results

Booking:
  Client → Booking Service
    → Check availability (FOR UPDATE / EXCLUDE constraint)
    → Create pending reservation
    → Payment Service (charge card)
    → Confirm reservation
    → Update listing_availability calendar
    → Notify host (via Notification Service)

Infrastructure:
  PostgreSQL (with EXCLUDE constraint for bookings, PostGIS for geospatial search)
  Redis (cache for search results, availability calendar)
  Elasticsearch (full-text search on listing descriptions, faceted search)
  Kafka (async events: booking created → update calendar, send notifications)
```

---

### Key design decisions to call out

1. **PostgreSQL EXCLUDE constraint** — double-booking prevention at the DB level, not application level. The most robust solution.
2. **Two-phase booking (pending → confirmed)** — holds listings during payment processing
3. **Precomputed availability calendar** — makes availability search fast without expensive subqueries
4. **Optimistic vs. pessimistic locking** — pessimistic (FOR UPDATE) is simpler; optimistic is faster under low contention
5. **Async calendar updates** — booking creates reservation (synchronous, ACID), then updates availability calendar via event (async). Calendar is eventually consistent, but bookings are always correct.

---

## 3. Design a Pastebin

### Why this problem is asked

Pastebin is the "hello world" of system design. It's simple enough to design completely in 20 minutes but rich enough to demonstrate all the core concepts: read-heavy systems, storage estimation, URL generation, caching, and CDN. It's asked as a warm-up at many companies (including Google and Dropbox) before the main system design problem.

Knowing this problem cold means you spend zero mental energy on it and free up your entire focus for more interesting discussions.

---

### Requirements

**Functional:**
- User can paste text and get a short URL (e.g., `pb.io/aX3f9`)
- Anyone with the URL can read the paste
- Optional: paste expires after a set time (1 hour, 1 day, 1 week, never)
- Optional: paste can be private (only visible with the link, not indexed)
- No editing after creation

**Non-functional:**
- Reads >> Writes (10:1 ratio minimum; most pastes are rarely accessed after creation)
- Paste content can be large (up to 10 MB)
- Reads must be fast (<100ms)

---

### Envelope estimation

- **DAU:** 1 million
- **Writes:** 1 million users × 0.5 pastes/day = 500,000 pastes/day = 5 writes/second
- **Reads:** 10:1 ratio → 50 reads/second (average), 150 QPS peak
- **Average paste size:** 10 KB
- **Daily storage:** 500,000 × 10 KB = 5 GB/day
- **5-year storage:** 5 GB × 365 × 5 = ~9 TB

9 TB over 5 years — this is small. A handful of commodity servers or a cheap S3 bucket. Pastebin is not a scale problem.

---

### Short URL generation

Each paste needs a short, unique identifier. Requirements:
- Short (6–8 characters)
- Non-guessable (sequential IDs let attackers enumerate all pastes)
- URL-safe characters

**Base62 random ID:**
```
Characters: [a-z A-Z 0-9] = 62 characters
6 characters: 62^6 = 56 billion possible IDs
8 characters: 62^8 = 218 trillion possible IDs
```

Generate a random 6-character base62 string. Check if it's already used in the database. If collision, retry. With 5 writes/second and 56 billion possible IDs, collisions are extremely rare (birthday problem: expect first collision after ~100,000 IDs with 6 chars — still fine, just retry).

Alternative: hash the content with SHA-256, take the first 6 base62 characters of the hash. Deterministic: the same content always gets the same URL. Useful for deduplication (don't store the same paste twice).

---

### Data model

```sql
pastes (
  id          CHAR(8) PRIMARY KEY,     -- the short URL key
  user_id     UUID,                    -- nullable (anonymous pastes)
  content_key TEXT,                    -- S3 object key (or blob storage path)
  title       TEXT,
  syntax      TEXT,                    -- language for syntax highlighting
  expires_at  TIMESTAMP,               -- nullable (no expiry)
  is_private  BOOLEAN DEFAULT FALSE,
  created_at  TIMESTAMP,
  view_count  INT DEFAULT 0
)
```

**Why store content in S3 (blob storage) instead of the database?**

- Paste content can be up to 10 MB. Storing large text in a relational DB column is technically possible but bad practice:
  - Large blobs in DB rows increase table size → slower index scans
  - DB backups become huge
  - S3 is cheaper for storage (cents per GB) and purpose-built for large objects
- Metadata (title, expiry, user) goes in PostgreSQL for queryability
- Content goes in S3 for efficient storage and direct serving

```
GET /aX3f9:
  1. DB lookup: SELECT content_key, expires_at FROM pastes WHERE id = 'aX3f9'
  2. Check expires_at — if expired, return 404
  3. Fetch content from S3 (or serve from CDN if cached)
  4. Return content
```

---

### Caching

Pastes are immutable after creation. This makes caching trivial — cached content never goes stale (no invalidation needed).

**CDN:** Serve paste content directly from Cloudflare/CloudFront. The first read fetches from S3 and caches at the edge. Every subsequent read is served from the CDN edge node near the user with ~5ms latency.

**Cache-Control header for pastes without expiry:**
```
Cache-Control: public, max-age=31536000, immutable
```
Cache for 1 year (content never changes).

**Cache-Control for expiring pastes:**
```
Cache-Control: public, max-age=<seconds_until_expiry>
```

**Application-level cache (Redis):** Cache the paste metadata (DB row) in Redis. The DB query for metadata is fast anyway, but for very high read QPS you can skip the DB entirely after the first read.

---

### Paste expiry

Expired pastes should return 404. Two approaches:

**Lazy expiry:** Don't delete expired pastes from S3/DB. On read, check `expires_at`. If expired, return 404. The expired paste still consumes storage but storage is cheap. A background cleanup job runs nightly to delete very old expired pastes.

**Active expiry:** Use Redis TTL or a scheduled job to delete pastes as they expire. More complex, but storage-efficient for systems with many short-lived pastes.

For Pastebin's scale (small storage), lazy expiry is simpler and fine.

---

### Full system design

```
Write path:
  Client → POST /paste {content, title, expiry}
  → API Server
  → Generate random 8-char ID
  → Upload content to S3 (key: /pastes/{id})
  → INSERT into PostgreSQL (metadata)
  → Return short URL: pb.io/{id}

Read path (fast path, CDN hit):
  Client → GET pb.io/aX3f9
  → CDN edge (cache hit) → return content directly

Read path (CDN miss):
  Client → GET pb.io/aX3f9
  → CDN miss → API Server
  → SELECT from PostgreSQL (or Redis cache): check expiry
  → Fetch from S3
  → Return + CDN caches the response

Cleanup:
  Nightly cron job:
    DELETE FROM pastes WHERE expires_at < NOW()
    (optionally also delete from S3)
```

---

### Extensions (discuss if the interviewer asks for more)

**Analytics (view count):**
Don't increment a counter in PostgreSQL on every read — at any decent scale, this creates write contention on a hot row. Instead:
- Increment a counter in Redis (atomic INCR is O(1) and handles high concurrency)
- Periodically flush Redis counts to PostgreSQL (every minute or on a schedule)
- Or: log view events to Kafka → batch-aggregate with Spark → write final counts to DB

**Syntax highlighting:**
Detect language from content (or user-specified) and apply syntax highlighting. This is CPU-intensive. Options:
- Client-side: send raw content, use a JS library (Prism, highlight.js) in the browser → no server load
- Server-side: pre-process and store highlighted HTML at write time → faster reads

**Search:**
Allow searching paste contents. Requires full-text indexing (Elasticsearch). Not a common requirement for Pastebin itself.

**Abuse prevention:**
- Rate limit write endpoints (10 pastes/hour per IP for anonymous users)
- Content scanning (hash-based CSAM detection, spam patterns)
- Require CAPTCHA for anonymous pastes above a size threshold

---

### Key design decisions to call out

1. **S3 for content, PostgreSQL for metadata** — right tool for each data type
2. **CDN for reads** — immutable content + CDN = reads are nearly free
3. **Base62 random ID** — short, non-enumerable, collision probability negligible at this scale
4. **Lazy expiry** — simpler than active deletion; storage is cheap
5. **Redis view counter** — avoids write contention on a hot PostgreSQL row

---

*This completes Classic Problems Volume 3 (Google Maps, Airbnb, Pastebin).*

*Full system design series:*
- `envelope-estimation.md` — scale estimation fundamentals
- `system-design-concepts.md` — core building blocks + 11 classic problems
- `system-design-advanced-patterns.md` — CDN, API Gateway, Event Sourcing, MVCC, Microservices
- `system-design-classic-problems-2.md` — key-value store, Netflix, proximity, stock exchange, ad clicks, monitoring
- `system-design-auth.md` — authentication, authorization, back-pressure
- `system-design-classic-problems-3.md` — Google Maps, Airbnb, Pastebin (this file)
- `networking-1-fundamentals.md` — IP, TCP, UDP, DNS, HTTP/1.x
- `networking-2-http-tls.md` — HTTP/2, HTTP/3, TLS, WebSockets
- `networking-3-advanced.md` — TCP congestion control, BGP, Anycast, NAT, Kubernetes networking

*Last updated: June 2026*
