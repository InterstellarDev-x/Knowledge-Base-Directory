# System Design: Classic Problems — Volume 2
### Key-Value Store · Netflix · Proximity Search · Stock Exchange · Ad Click Aggregation · Metrics & Monitoring

> **How to use this guide:** Each problem follows the same structure: what makes it hard, the key insight that unlocks the design, a worked architecture, and the trade-offs. Read the problem statement before jumping to the solution and try to identify the bottleneck yourself — that's the skill interviews test.

> This file is a companion to `system-design-concepts.md` (core building blocks) and `system-design-advanced-patterns.md` (CDN, API Gateway, Event Sourcing, MVCC, Microservices).

---

## Table of Contents

- [1. Design a Key-Value Store (like Redis / DynamoDB)](#1-design-a-key-value-store-like-redis--dynamodb)
- [2. Design Netflix (On-Demand Video Streaming)](#2-design-netflix-on-demand-video-streaming)
- [3. Design a Proximity Service / Yelp](#3-design-a-proximity-service--yelp)
- [4. Design a Stock Exchange / Trading System](#4-design-a-stock-exchange--trading-system)
- [5. Design an Ad Click Aggregation System](#5-design-an-ad-click-aggregation-system)
- [6. Design a Metrics & Monitoring System (like Datadog / Prometheus)](#6-design-a-metrics--monitoring-system-like-datadog--prometheus)

---

## 1. Design a Key-Value Store (like Redis / DynamoDB)

### Why this problem is asked

Amazon invented DynamoDB. Google invented Bigtable. Redis is used in almost every large web system. This problem tests whether you understand the internals of the storage systems you use every day — not just *that* they work, but *how*.

---

### Requirements clarification

Before designing, nail down the requirements. A key-value store can mean very different things:

- **Scale:** 1 node (in-memory, like Redis)? Multi-node cluster? Globally distributed?
- **Operations:** `GET(key)`, `PUT(key, value)`, `DELETE(key)`. Do we need range queries? TTL support?
- **Value size:** Small (< 10 KB)? Large blobs (files, images)?
- **Consistency:** Strong consistency (every read sees the latest write)? Eventual consistency (higher availability, can read stale data)?
- **Durability:** Data survives server restarts? Or in-memory only?

For this design, let's target: **distributed, persistent key-value store with eventual consistency, get/put/delete, and small values (< 10 KB)**. Think DynamoDB or Cassandra.

---

### The single-node design first

Always start simple, then scale. On a single node:

**Data structure:** Store data in a **hash table** in memory for O(1) lookups. For durability, also write to disk.

**Write path:**
1. Write the key-value pair to an in-memory hash table
2. Append the write to a **WAL (Write-Ahead Log)** on disk — a sequential log file of all operations

The WAL is critical. If the server crashes, you can replay the WAL on startup to reconstruct the in-memory state. Sequential writes to disk are fast (150+ MB/s), so WAL writes don't add significant latency.

**Read path:**
1. Look up key in hash table → O(1)
2. Return value

**The problem:** The hash table grows unboundedly. For large datasets, it won't fit in RAM.

---

### SSTable + LSM-Tree — the storage engine behind LevelDB, RocksDB, Cassandra

This is the key insight that makes modern write-heavy key-value stores work. It's worth understanding deeply.

**The problem with B-trees for writes:** B-trees (the data structure behind most SQL databases) are great for reads (O(log N)) but have random write patterns — updating a B-tree node requires seeking to a specific disk location. Random writes to disk are slow (HDD: ~150 random writes/s; SSD: much better but still costly).

**The LSM-Tree (Log-Structured Merge-Tree) insight:** What if you made all writes sequential?

**Step 1 — Write to memory (MemTable):**
All writes go into an in-memory sorted data structure (usually a Red-Black tree or skip list) called a **MemTable**. Writes are also appended to the WAL for durability.

```
Write("apple", "red")   → MemTable: {apple: red}
Write("banana", "yellow") → MemTable: {apple: red, banana: yellow}
Write("cherry", "red")  → MemTable: {apple: red, banana: yellow, cherry: red}
```

**Step 2 — Flush to disk (SSTable):**
When the MemTable reaches a size threshold (~64 MB), it's sorted (already sorted, since it's a sorted data structure) and flushed to disk as an **SSTable (Sorted String Table)** file. This is a sequential write — extremely fast.

```
SSTable file (sorted):
  apple   → red
  banana  → yellow
  cherry  → red
```

**Step 3 — Read (check MemTable, then SSTables):**
For a read, check the MemTable first. If not found, check the most recent SSTable, then older SSTables. Since SSTables are sorted, binary search within each file is efficient. But checking many SSTable files is slow. This is where Bloom filters help (see `system-design-concepts.md` §15): each SSTable has a Bloom filter; you check the filter first to know if the key *might* be in that file before doing a binary search.

**Step 4 — Compaction (background merge):**
Over time, many SSTable files accumulate. Multiple files may contain versions of the same key (the latest write wins). A background **compaction** process merges SSTable files together, keeping only the most recent version of each key and removing deleted keys.

```
SSTable 1: apple→red,   cherry→red
SSTable 2: apple→green, date→orange    (apple was updated)

After compaction:
SSTable merged: apple→green, cherry→red, date→orange
```

---

### Write path summary (LSM-Tree)

```
Client write
    │
    ▼
WAL (append to disk) ─── durability
    │
    ▼
MemTable (in-memory sorted structure)
    │ (when MemTable is full)
    ▼
SSTable file (flush sorted to disk)
    │
Background compaction (merge SSTables periodically)
```

All disk writes are sequential → extremely fast. Writes never block on random disk seeks.

**Read path:**
```
Client read
    │
    ▼
MemTable lookup (O(1) in hash table or O(log N) in sorted structure)
    │ (not found)
    ▼
Check Bloom filter for each SSTable (is key probably here?)
    │ (possible match)
    ▼
Binary search within SSTable file
    │
    ▼
Return value (or "not found" if exhausted all files)
```

Reads are slower than in a pure B-tree because you might check multiple files. This is the fundamental LSM trade-off: **optimized for writes at some cost to reads**.

---

### Distributing across nodes — Consistent Hashing

To scale beyond one node, shard the key space using consistent hashing (see `system-design-concepts.md` §12). Each key is assigned to a node based on `hash(key)` on the ring.

**Replication:** For fault tolerance, each key is replicated to N nodes (typically 3). When you write a key, you write it to the primary node and its N-1 successors on the hash ring.

**Quorum reads/writes:**
- Write quorum W: write must be acknowledged by W nodes to succeed
- Read quorum R: read from R nodes, return the latest version
- If W + R > N: at least one node in every read will have the latest write

**DynamoDB defaults:** N=3, W=2, R=2. Strong enough for most use cases while allowing one node failure without stopping reads or writes.

---

### Conflict resolution — vector clocks and last-write-wins

With multiple nodes accepting writes, conflicts can occur. Two clients simultaneously write the same key to two different nodes. When the nodes sync, both versions exist. How do you resolve?

**Last-write-wins (LWW):** Each write gets a timestamp. The write with the larger timestamp wins. Simple. Problem: clocks on distributed machines are not perfectly synchronized (clock skew). A write from a client with a fast clock might always "win" unfairly.

**Vector clocks:** Track causality between writes (see `system-design-concepts.md` envelope). If write A happened before write B (causally), B wins. If writes are concurrent (neither caused the other), it's a genuine conflict that must be resolved by the application.

**DynamoDB's approach:** Expose conflicts to the application ("last writer wins" by default, but you can enable "conditional writes" and implement application-level conflict handling).

---

### Handling deleted keys — tombstones

You can't just remove a key from an SSTable — the deleted entry might reappear on compaction if the delete record is in a newer file that gets merged with an older file containing the original value. Instead, deletes are recorded as **tombstones**: a special marker that says "this key has been deleted."

Tombstones persist through compactions until the original value is gone from all SSTables, at which point both can be removed.

---

## 2. Design Netflix (On-Demand Video Streaming)

### Why this is different from live streaming

Live streaming (Twitch, covered in Volume 1) must deliver video with minimal delay. The challenge is real-time distribution of a continuously produced stream.

On-demand streaming (Netflix) is fundamentally different. The video file already exists. The challenge is: how do you store hundreds of millions of video files and deliver them to 200 million subscribers — at high quality, regardless of their device, location, or network speed — as efficiently as possible?

---

### The scale of the problem

Netflix by the numbers (approximate, ~2025):
- 280 million subscribers globally
- 15,000+ titles in the catalog
- Each title encoded at multiple resolutions and qualities: ~1,200 files per title
- Peak traffic: ~37% of North American internet traffic in the evening
- ~15 million streaming hours per day

The dominant engineering challenge is not the UI or the recommendation system (though those are interesting). It is: **how do you serve petabytes of video per day without spending a fortune on egress bandwidth?**

---

### The CDN strategy — Open Connect

Netflix's answer to the bandwidth problem is **Open Connect** — their own custom CDN. Instead of relying on AWS CloudFront or Akamai, Netflix built its own network of purpose-built video caching appliances (OCAs — Open Connect Appliances) and placed them *inside ISPs*.

When Comcast, AT&T, or Verizon installs a Netflix OCA in their network, Netflix content is served to Comcast customers from *inside the Comcast network* — zero internet egress. Netflix pays for hardware and power; Comcast avoids carrying massive Netflix traffic across expensive peering connections. Both sides win.

```
Netflix User (Comcast customer, NYC)
    │
    ▼
Comcast Network
    │
    ▼
Netflix OCA inside Comcast NYC datacenter
    │ (cache hit: served from OCA directly)
    ▼
User receives video with ~1-2ms local latency
```

vs. without Open Connect:
```
Netflix User ──► Comcast ──► Internet ──► AWS CDN ──► Netflix Origin
                           [expensive internet transit]
```

Open Connect stores the most popular content (roughly 95% of Netflix traffic is a small fraction of the catalog). The long tail of obscure titles is served from AWS S3.

---

### The encoding pipeline

Before any video can be served, it must be encoded. This is expensive compute work done at ingest time (when content is added).

A single 2-hour movie needs to be encoded into approximately:
- 4–6 different resolutions (240p, 360p, 480p, 720p, 1080p, 4K)
- 3–5 different bitrates per resolution (optimized for different network conditions)
- 2–3 different codecs (H.264 for compatibility, HEVC/H.265 for efficiency, AV1 for even better compression)
- Different audio tracks (languages, formats: Stereo, 5.1, Dolby Atmos)

That's ~200+ encodes per title. Netflix encodes each scene at an appropriate quality level — fast-moving action scenes get more bits; static scenes get fewer. This **per-title encoding optimization** (Netflix calls it "Dynamic Optimizer") reduces file sizes by 20–30% without perceptible quality loss.

**Encoding infrastructure:** Netflix runs this on AWS EC2 (thousands of machines), parallelized using their custom media pipeline. A 2-hour film might take hours of distributed compute to fully encode.

---

### Adaptive Bitrate Streaming (ABR) — client-side intelligence

The video player on your device (TV, phone, browser) is doing continuous work:

1. Request the video manifest: a text file listing all available quality levels and their segment URLs
2. Measure current download throughput
3. Download the next 5-second video segment at the highest quality level that fits within the current throughput
4. If throughput drops, switch to a lower quality on the next segment
5. If throughput improves, switch to higher quality

The goal: maximize quality without buffer stalls. Netflix's ABR algorithm is called **BOLA** (Buffer Occupancy based Lyapunov Algorithm) and has been tuned over years. The heuristics consider:
- Current buffer level (how many seconds of video are already buffered)
- Historical throughput measurements
- Quality oscillation (don't flip-flop between qualities every segment)

The user never clicks "switch quality" — the player does it silently, automatically.

---

### The recommendation system

When you open Netflix, the "top picks for you" isn't static — it's computed for every user individually. This is Netflix's most famous engineering problem.

**Collaborative filtering:** Users who watched and liked the same movies as you will probably like similar movies. Find your N nearest neighbors in the "taste space" and recommend what they liked.

**Matrix factorization:** Represent each user and each title as a vector of latent features (genre preferences, tone, pacing, etc.). Titles you'd like are ones whose feature vectors are close to your feature vector. Netflix's open-source library **Vowpal Wabbit** and internal tools power this.

**The cold start problem:** A new user has no viewing history. Recommendations can't be personalized. Solutions:
- Ask users to rate a few titles at signup to establish initial preferences
- Use demographic signals and device type as proxies
- Start with globally popular titles

**A/B testing at massive scale:** Netflix runs 1,000+ simultaneous experiments. Different recommendation algorithms, thumbnail styles, row orders, and UI layouts are tested on randomized user cohorts. Everything is measured against watch rate, completion rate, and cancel rate.

---

### The thumbnail problem

One of Netflix's most impactful engineering insights: **the thumbnail drives clicks more than almost anything else**. A/B testing revealed that choosing the best thumbnail for a title can increase click-through rate by 25–30%.

They now use ML to select thumbnails per user — the same movie might show a thumbnail with a romantic scene to users who like romances, and an action scene to users who like action. The thumbnail selection system processes hundreds of frame candidates per title and scores them against user segment models.

---

### System Architecture Summary

```
Content Ingest Pipeline:
Studio upload → Encoding farm (AWS EC2) → Multiple formats/bitrates
→ Quality validation → Upload to S3 (origin) → Prefetch to Open Connect OCAs

Playback Request:
User opens app → Load balancer → API Gateway → 
  ├── Recommendation Service (personalized content rows)
  ├── Playback Manifest Service (returns OCA URL for video)
  └── License Service (DRM token for decryption)

Video delivery:
User player → Nearest OCA (90%+ of traffic) or S3 (long tail)
           → ABR segment fetching
```

---

## 3. Design a Proximity Service / Yelp

### Why this problem is interesting

"Find nearby restaurants" sounds simple. The engineering challenge is: **how do you efficiently search for all businesses within X km of a given coordinate, for millions of queries per second?** A naive SQL query (`WHERE sqrt((lat-user_lat)^2 + (lng-user_lng)^2) < radius`) requires a full table scan — useless at scale.

---

### The core challenge: geospatial indexing

You need a way to store 200 million business locations such that the query "all businesses within 5 km of [37.77, -122.41]" is fast.

Standard database indexes are one-dimensional — they sort and index one value at a time. Latitude and longitude are two-dimensional. The question is: how do you map a 2D space to a 1D index that preserves spatial proximity?

Three main approaches:

---

### Approach 1: Geohash

Geohash divides the world into a grid of cells. A cell is encoded as a short string such that nearby locations share a longer common prefix.

```
San Francisco City Hall: 9q8yy
1 block east:            9q8yy (same 5-char geohash)
1 mile north:            9q8yz (differs at last char)
20 miles away:           9q8zh (differs earlier)
```

The length of the geohash controls precision:
```
4 chars → ~40 km × 20 km cell
5 chars → ~5 km × 5 km cell
6 chars → ~1.2 km × 0.6 km cell
7 chars → ~150 m × 150 m cell
```

**Search algorithm:**
1. Compute the user's geohash to the appropriate precision (depends on search radius)
2. Find the 8 neighboring cells (a 3×3 grid centered on the user)
3. Query the database for all businesses whose geohash starts with any of the 9 cell prefixes
4. Post-filter to remove businesses outside the exact search radius (the cells are squares; the radius is a circle)

**Database query:**
```sql
SELECT * FROM businesses
WHERE geohash LIKE '9q8yy%'
   OR geohash LIKE '9q8yx%'
   OR geohash LIKE '9q8yz%'
   ... (9 cells total)
```

With a B-tree index on the geohash column, each prefix query is fast. The overall query is manageable.

**The edge problem:** A geohash cell boundary can split two nearby points into cells with very different prefixes (think of the border between two grid squares). The 8-neighbor approach handles this, but it's a known limitation.

---

### Approach 2: Quadtree

A quadtree recursively divides a 2D space into four quadrants. Each node represents a geographic area; leaf nodes contain actual businesses.

```
World
├── NW quadrant
│   ├── NW-NW
│   ├── NW-NE
│   ├── NW-SW
│   └── NW-SE
├── NE quadrant
│   ├── ...
...
```

Divide until each leaf node contains at most N businesses (e.g., N=100). Dense areas (Manhattan) get subdivided deeply; sparse areas (Siberia) have large leaf nodes.

**Search:** Start at root, descend to the nodes that overlap with the search circle, collect all businesses in those nodes.

**Advantage over geohash:** Adapts to density. A geohash grid is uniform — the same cell size everywhere. A quadtree cell in Manhattan (high density) might cover 200 meters; a quadtree cell in Montana might cover 50 km. More efficient for highly uneven geographic distributions.

**Disadvantage:** More complex to implement and update. Adding or removing a business may require rebalancing the tree.

---

### Approach 3: PostGIS (built-in database extension)

If you're using PostgreSQL, the **PostGIS** extension adds native geospatial types and indexes (R-tree based spatial indexes). Query:
```sql
SELECT name FROM businesses
WHERE ST_DWithin(
  location::geography,
  ST_GeogFromText('POINT(-122.41 37.77)'),
  5000  -- 5000 meters
);
```

PostGIS handles all the geospatial math internally and uses a spatial index for efficient querying. For most products, this is the right starting point — you don't need a custom geohash implementation when PostGIS exists.

**Scale limitation:** A single PostgreSQL node can handle millions of businesses. Beyond that, you'd need to shard, at which point a custom solution (geohash + sharding) makes sense.

---

### System Architecture

```
Client (location: lat/lng, radius: 5km, category: "restaurants")
    │
    ▼
API Gateway / Load Balancer
    │
    ▼
Proximity Service
    │
    ├── Geospatial Query:
    │   compute user's geohash
    │   find 9 neighboring cells
    │   query Business DB (PostGIS or geohash index)
    │   → returns [business_id, name, lat, lng, distance]
    │
    ├── Enrich with business details:
    │   fetch from Business Info Cache (Redis)
    │   or Business DB (on cache miss)
    │
    └── Return ranked results (by distance, rating, relevance)

Business DB (PostgreSQL + PostGIS or geohash column + B-tree index)
Business Info Cache (Redis — caches business details, rated highly stable)
```

**Read-heavy characteristics:** Users search for businesses far more often than businesses update their information. Cache business details aggressively (hours or days TTL). The geospatial index is read-mostly (new businesses are added infrequently).

---

### Additional considerations

**Search radius edge cases:**
- If a small search radius (1 km) returns too few results, automatically expand to 2 km, 5 km.
- Cap at a maximum radius to prevent full table scans.

**Business ranking:** Return results sorted by a combination of distance, user rating, and relevance to search terms. A restaurant 2 km away with 4.8 stars should rank above one 500 m away with 2.1 stars.

**Ranking at scale:** For very popular searches ("coffee near Union Square, NYC"), pre-compute and cache the top results. Re-compute every 5–15 minutes. Users in dense urban areas often search the same popular locations repeatedly.

---

## 4. Design a Stock Exchange / Trading System

### Why this problem is the hardest design problem

A stock exchange has the strictest requirements of any system you'll design:
- **Exactly-once execution:** An order must execute exactly once. Double-execution is not a bug — it's a financial crime.
- **Strict ordering:** Orders must be processed in exactly the order they arrive. Two orders for the same stock at the same price: the one that arrived first must execute first. Fairness is a regulatory requirement.
- **Deterministic matching:** Given the same sequence of orders, the matching engine must always produce the same output. No randomness, no ambiguity.
- **Ultra-low latency:** The gap between order arrival and execution is measured in **microseconds**. Modern exchanges (NYSE, NASDAQ) measure latency in nanoseconds.
- **High availability:** A stock exchange cannot go down during trading hours. Planned maintenance must happen in the seconds between market close (4:00 PM) and any pre-market trading.

These requirements conflict with everything you know about distributed systems. Distributed systems are built on the assumption that availability is more important than strict consistency. A stock exchange requires strict consistency above all else.

---

### The matching engine — the heart of the exchange

The matching engine is the core component. It maintains an **order book** for each stock — a sorted list of outstanding buy and sell orders — and matches them when prices overlap.

**Order book structure:**
```
AAPL Order Book:

BID (buy orders, sorted by price descending):
Price $189.50  | Quantity 100  | Order: B001 | Timestamp: 10:00:00.001
Price $189.49  | Quantity 500  | Order: B002 | Timestamp: 10:00:00.002
Price $189.48  | Quantity 200  | Order: B003 | Timestamp: 10:00:00.003

ASK (sell orders, sorted by price ascending):
Price $189.51  | Quantity 150  | Order: S001 | Timestamp: 10:00:00.001
Price $189.52  | Quantity 300  | Order: S002 | Timestamp: 10:00:00.002
Price $189.55  | Quantity 100  | Order: S003 | Timestamp: 10:00:00.003
```

**Matching rule (Price-Time Priority):**
- Match the highest bid with the lowest ask
- If bid price >= ask price, execute the trade
- If multiple orders at the same price, the earlier order executes first (time priority)

When a new buy order arrives at $189.51:
- The lowest ask is $189.51 (S001)
- $189.51 >= $189.51 → match! Execute 150 shares (S001's full quantity) at $189.51
- The remaining 0 shares of S001 are removed from the book

---

### The sequencer — strict ordering at all costs

In a distributed system, two orders arriving at nearly the same time might be processed in different orders on different nodes. This is unacceptable.

The exchange uses a **sequencer** (also called a matching engine) that is deliberately **single-threaded**. All orders are received, assigned a strict global sequence number, and fed to the matching engine in sequence order. There is no parallelism in the critical path.

```
Order A arrives at 10:00:00.001 (microseconds)
Order B arrives at 10:00:00.002

Sequencer: assign A → sequence #1001
            assign B → sequence #1002

Matching engine processes: #1001 (A), then #1002 (B)
```

The sequencer is the single most performance-critical component. NYSE's matching engine processes ~1 million orders per second. This requires:
- In-memory data structures (no disk I/O on the critical path)
- The matching engine must fit entirely in L3 cache (cache-efficient data structures)
- FPGA or kernel-bypass networking (user-space networking via DPDK, bypassing OS network stack to reduce latency from ~1ms to ~1µs)
- CPU core pinning (dedicated CPU cores, no OS context switching)

---

### Durability without slowing down

The matching engine is in-memory and single-threaded. But trades are financial records — they cannot be lost. How do you persist without adding disk latency to the critical path?

**The WAL approach:**
1. Sequencer assigns sequence numbers and appends each order to a WAL on an NVMe SSD in the background
2. The matching engine reads from the sequencer's in-memory queue and processes orders immediately
3. Execution results are also appended to the WAL

The WAL is on fast storage and written asynchronously (the matching engine doesn't wait for it). If the matching engine crashes, replay the WAL on restart to reconstruct state. The matching engine's state is always derivable from the WAL (event sourcing pattern).

**Hot standby:** A secondary matching engine instance replays the WAL in real-time, always less than a few milliseconds behind. On primary failure, the secondary takes over without replaying from the beginning — it's already almost caught up.

---

### The overall system

```
                                      ┌──────────────────────────┐
Broker systems  ──► Order Gateway ──► │    Sequencer (receives,   │
(FIX protocol)     (validates,        │    timestamps, dedupes,   │
                    dedupes,          │    assigns seq #)         │
                    risk checks)      └──────────┬───────────────┘
                                                 │ ordered queue
                                                 ▼
                                      ┌──────────────────────────┐
                                      │   Matching Engine        │
                                      │   (single-threaded,      │
                                      │    in-memory order book) │
                                      └──────────┬───────────────┘
                                                 │ executions
                               ┌─────────────────┼──────────────────┐
                               ▼                 ▼                  ▼
                         Market Data         Trade DB           Risk Engine
                         (publish prices   (PostgreSQL,        (monitor for
                          to all clients)  append-only)         violations)
```

**FIX Protocol:** The financial industry uses a standard messaging format (FIX — Financial Information eXchange) for communicating orders between brokers and exchanges. Understanding that this is a domain-specific wire protocol (not REST or gRPC) is relevant to mention in an interview.

---

### Key design decisions to call out in an interview

1. **Single-threaded matching engine** — the only way to guarantee strict ordering without distributed coordination
2. **In-memory order book** — disk I/O is incompatible with microsecond latency requirements
3. **WAL for durability** — decouples persistence from the critical path
4. **Hot standby** — required for availability without replay delay on failover
5. **Idempotent order submission** — client generates an order ID; if the connection drops and the order is re-submitted, the exchange deduplicates by order ID
6. **Risk checks before the matching engine** — validate that the trader has sufficient funds/shares before the order reaches the matching engine; prevents invalid orders from ever entering the book

---

## 5. Design an Ad Click Aggregation System

### Why this problem is asked

Advertising is a multi-hundred-billion-dollar industry. The data pipeline that counts ad clicks accurately is mission-critical. This problem tests:
- **Stream processing at scale** (billions of click events per day)
- **Approximate counting** when exact counts are impractical
- **Exactly-once semantics** — double-counting an ad click means over-billing advertisers
- **Real-time vs. batch trade-offs** — advertisers want to see click counts now, not tomorrow

---

### The scale

Google serves ~1 trillion ad impressions per year → ~30,000 impressions/second. Click-through rates are ~1–3%, so clicks are ~300–900 clicks/second. But with Google's full network, total ad events (impressions + clicks + conversions) reach hundreds of thousands per second.

For a system design interview, assume:
- **100,000 click events per second** (average)
- **Peak: 300,000 events/second** (during peak hours, major events)
- Must support **real-time aggregation** (per minute, per hour, per day) by `(ad_id, country, device_type)`
- Must support **historical queries** (what was ad 12345's click count between 2PM and 3PM on Monday?)

---

### Why this is hard

**Write-heavy at extreme scale:** 100,000 writes/second. A traditional database can handle 10,000–50,000 writes/second with good configuration. At 100,000+, you need a distributed write path.

**Aggregation is expensive:** Counting clicks for ad ID 12345 across the last hour requires scanning and summing potentially millions of rows. You don't want to do this query at read time on raw event data.

**Exactly-once counting:** If a click event is processed twice (due to retries), the advertiser is billed twice. This is a financial accuracy requirement.

**Late-arriving data:** A mobile user clicks an ad while offline. The click event reaches your servers 5 minutes after the click happened. Your "count for the past 5 minutes" window has already been closed. How do you handle late data?

---

### The architecture: Lambda Architecture

The classic pattern for systems that need both real-time and historically accurate data is the **Lambda Architecture** (Nathan Marz, 2012):

```
Click events
    │
    ▼
Message Queue (Kafka)
    │
    ├── Speed Layer (stream processing):
    │   Real-time aggregation, approximate, low latency
    │   Process events as they arrive
    │   Results available in seconds
    │
    └── Batch Layer (batch processing):
        Exact aggregation over historical data
        Runs every 1-6 hours
        Results are authoritative, eventually replace speed layer
```

**Why two layers?**
- The speed layer provides low-latency results (see click counts in near real-time) but may be slightly inaccurate (handles late data poorly, might double-count on recovery).
- The batch layer provides exact results (processes all data including late arrivals, handles deduplication perfectly) but is slow (results available hours later).
- The serving layer merges both: for recent data, serve from the speed layer; for older data, serve from the batch layer (which is now complete and accurate).

---

### The speed layer — Flink or Spark Streaming

Apache Flink (or Spark Structured Streaming) consumes click events from Kafka and maintains aggregated counts in time windows.

**Tumbling windows:** Fixed, non-overlapping windows.
```
Window 1: 2PM:00 – 2PM:01 (all clicks in this minute)
Window 2: 2PM:01 – 2PM:02
...
```

**Sliding windows:** Overlapping windows.
```
Window: last 60 minutes, updated every 1 minute
```

**Session windows:** Windows based on user activity (group events by user until there's a gap of N minutes of inactivity).

Flink guarantees exactly-once processing via **checkpointing**: periodically save the processing state to stable storage (S3, HDFS). On failure, restore from the last checkpoint and replay events from Kafka (Kafka retains events for days, so replay is possible).

**State store:** Flink uses RocksDB (our key-value store from problem 1!) as its internal state backend. Aggregation counts per `(ad_id, window)` are stored in RocksDB.

```java
// Flink pseudocode
stream
  .keyBy(event -> event.adId)
  .window(TumblingEventTimeWindows.of(Time.minutes(1)))
  .aggregate(new ClickCounter())
  .addSink(new RedisSink()); // publish to real-time serving store
```

---

### Handling late-arriving data

A click event arrives 3 minutes late. Its timestamp is `2PM:02` but the 2PM:02 window was already "closed" (emitted its result).

**Watermarks:** Flink uses watermarks to handle this. A watermark says: "I believe all events with timestamp < T have now arrived. I can safely close the window for T." The watermark advances as new events arrive.

**Allowed lateness:** Configure a tolerance: "close the window when watermark passes the window end, but accept events up to 5 minutes late and update the result." Late events that arrive within the allowed lateness period cause the window to emit an updated result. Events arriving after the allowed lateness are discarded.

---

### The batch layer — exact counts with Spark

Every 1–6 hours, a Spark job reads all click events from HDFS/S3 (stored by Kafka) and recomputes aggregations from scratch. This handles:
- Late-arriving data (even days late)
- Deduplication (the same event stored multiple times in Kafka due to retries is deduplicated by event ID)
- Schema fixes (if the speed layer had a bug, the batch layer corrects it)

The batch results overwrite the speed layer results in the serving store for completed time windows.

---

### The serving layer

**Redis** for real-time counts (updated every minute by Flink).
**OLAP database (Apache Druid, ClickHouse, or BigQuery)** for historical queries. Druid is purpose-built for real-time OLAP — it ingests events, pre-aggregates them into time-based segments, and supports sub-second queries like "clicks for ad 12345 by country for the last 7 days."

---

### Exactly-once semantics end-to-end

The journey from click to counted:
1. User's browser sends a click event (with a unique `click_id` generated client-side)
2. Click tracking server receives the event and writes to Kafka (idempotent: deduplicate by `click_id`)
3. Flink consumes from Kafka with exactly-once processing (checkpointing + Kafka transactions)
4. Results written to Redis and Druid with idempotent upserts (not increments, which would double-count on retry)

---

## 6. Design a Metrics & Monitoring System (like Datadog / Prometheus)

### Why this problem is asked

Every company with more than a handful of servers needs monitoring. The question tests:
- **Time-series data** — a data model that doesn't fit standard relational databases well
- **High write throughput** — millions of metrics per second from thousands of servers
- **Aggregation at query time** — computing average CPU over the last hour means aggregating millions of data points
- **Alerting** — detecting anomalies in near real-time
- **Data retention and compression** — storing years of metrics efficiently

---

### What is a metric?

A metric is a time-series: a sequence of (timestamp, value) pairs associated with a name and a set of labels (key-value tags that describe the source).

```
Metric: cpu_usage_percent
Labels: {host: "web-01", region: "us-east", env: "prod"}

Time series:
2025-01-15T14:00:00Z  → 23.5%
2025-01-15T14:00:15Z  → 24.1%
2025-01-15T14:00:30Z  → 22.8%
```

The combination of metric name + labels uniquely identifies a time series. A system with 10,000 servers, each emitting 100 metrics, with 5 label dimensions → potentially millions of unique time series.

---

### The cardinality problem

Labels are the source of the most common performance problem in metrics systems: **high cardinality**.

Acceptable label: `{region: "us-east"}` — a few possible values.  
Dangerous label: `{user_id: "12345678"}` — potentially billions of unique values.

Every unique combination of label values creates a new time series. A metric like `http_requests_total{user_id=..., url=..., method=...}` with high-cardinality dimensions can explode to billions of unique time series, consuming memory and making queries impossibly slow.

**Rule:** Never use high-cardinality values (user IDs, IP addresses, request IDs) as metric labels. Aggregate before storing.

---

### The data model — a time series database

Standard relational databases are poorly suited for time series data:
- Write throughput is too high (millions of inserts/second)
- Most queries are aggregations over time ranges, not individual row lookups
- Data is mostly immutable after being written (no updates)
- Old data can be compressed or downsampled aggressively

**Purpose-built time series databases:**
- **Prometheus:** Pull-based, open source, stores data locally, excellent query language (PromQL). Industry standard for infrastructure monitoring.
- **InfluxDB:** Push-based, supports higher cardinality than Prometheus, built-in downsampling.
- **TimescaleDB:** PostgreSQL extension for time series. Familiar SQL interface + time series optimizations.
- **Datadog's custom TSDB:** Handles trillions of data points per day; proprietary but described in their engineering blog.

---

### Storage — chunking and compression

The key optimization in time series databases: **timestamps are sequential and values are often slowly changing**.

For a metric measured every 15 seconds, consecutive timestamps differ by exactly 15. And CPU usage doesn't jump from 20% to 80% every second. This predictability enables aggressive compression.

**Delta encoding (timestamps):** Instead of storing absolute timestamps, store the difference:
```
Raw:    [1673000000, 1673000015, 1673000030, 1673000045]
Delta:  [1673000000, +15, +15, +15]  → much smaller
```

**XOR compression (values):** Prometheus uses the Gorilla paper's XOR-based compression for float values. If values are similar across consecutive data points, their XOR has many leading zeros → can be represented in fewer bits.

Prometheus achieves **~1.3 bytes per data point** with this compression — vs. ~16 bytes for an uncompressed (int64 timestamp, float64 value) pair. Over a year of data at 15-second intervals, this is a 12× storage reduction.

**Downsampling / rollups:** Raw data (15-second resolution) is expensive to store forever. After 30 days, downsample to 1-minute resolution. After 1 year, downsample to 1-hour resolution. This is lossy — you lose fine-grained data — but you keep the trends. Most alert queries only need the last few hours at high resolution; dashboards showing a year of history don't need per-second data.

---

### The collection architecture

**Push vs. Pull:**

**Pull model (Prometheus):** The Prometheus server polls each monitored service's `/metrics` endpoint every 15 seconds. Services expose their metrics and Prometheus scrapes them.

*Advantages:* Simple; Prometheus knows immediately if a service is down (scrape fails). Easy to introspect — you can always see what's being scraped.  
*Disadvantages:* Doesn't scale well to millions of short-lived services (containers that live for seconds). Requires the Prometheus server to reach every endpoint (network topology issues).

**Push model (Datadog, InfluxDB):** Each monitored service actively pushes metrics to a collection agent (Datadog Agent runs as a sidecar). The agent buffers, compresses, and forwards batches to the central metrics store.

*Advantages:* Works well for ephemeral containers and serverless functions (they push their metrics before dying). The agent can handle backpressure and retry.  
*Disadvantages:* If a service silently stops pushing, you don't know it's down — you just see no metrics. Need separate health checks.

**The collection pipeline at scale:**

```
1,000 servers × 100 metrics × 1 per 15 seconds = ~6,700 writes/second (manageable)

10,000 servers × 1,000 metrics (containers + apps) × 1 per 15 seconds = 667,000 writes/second (needs distributed ingestion)
```

At high scale, a Kafka-based ingestion pipeline absorbs write bursts. Consumers write to the TSDB in batches.

---

### Alerting

An alert fires when a metric crosses a threshold. The naive implementation: query the database every minute for every alert rule. At thousands of alert rules, this becomes expensive.

**Prometheus's approach:** Pre-compute alert rule evaluation in the Prometheus server itself (it already has all the data in memory from recent scrapes). PromQL expressions are evaluated locally, not as database queries.

**Anomaly detection:** Simple threshold alerts (`cpu > 90%`) miss subtle degradations. More sophisticated alerting uses:
- **Baseline comparison:** Alert if the current value is significantly different from the same time last week
- **Rate of change:** Alert if a metric is changing faster than normal
- **ML-based anomaly detection:** Learn the normal pattern and alert on statistical deviations (Datadog's Watchdog feature)

---

### Querying — PromQL

Prometheus's query language is worth knowing:

```promql
# Current CPU usage for all hosts
cpu_usage_percent{env="prod"}

# Average CPU over the last 5 minutes per host
avg_over_time(cpu_usage_percent{env="prod"}[5m])

# Rate of HTTP requests per second over the last 1 minute
rate(http_requests_total{status="200"}[1m])

# 95th percentile latency
histogram_quantile(0.95, rate(http_request_duration_bucket[5m]))
```

PromQL is a **functional query language** — all operations return vectors (sets of time series with values). No GROUP BY syntax; dimensional aggregation uses vector labels.

---

### System Architecture Summary

```
Services / servers / containers
    │  (push metrics to local agent, or expose /metrics endpoint)
    ▼
Collection Layer:
  ├── Prometheus (pull scraper) → local TSDB
  └── Datadog Agent (push) → Kafka → TSDB cluster

Storage Layer:
  ├── High-resolution TSDB (30 days, raw resolution)
  └── Downsampled store (years, hourly resolution)

Query Layer:
  ├── PromQL / Grafana (dashboards)
  └── Alert manager (evaluate rules, send to PagerDuty / Slack / email)
```

---

### What makes a good monitoring system

The goal is not just to store metrics — it's to make it easy to answer "what is wrong and why?" during an incident. The three pillars of observability:

**Metrics:** Aggregate measurements over time (CPU, latency, error rate, queue depth). Good for dashboards and alerts — answering "is something wrong?"

**Logs:** Immutable, timestamped records of individual events. Good for debugging — answering "what exactly happened at 14:03:22?"

**Traces:** The path a single request took through multiple services, with timing at each step. Good for diagnosing slow requests — answering "which service call was slow?"

A complete monitoring system uses all three. Metrics detect; logs explain; traces locate.

---

*Last updated: June 2026*
