# System Design: From First Principles
### A Comprehensive Guide to Concepts, Trade-offs & Classic Problems

> **How to use this guide:** The concepts in Part 1 and Part 2 are load-bearing — every classic design problem in Part 3 uses them. Read those sections before jumping to the problems. For each concept, understand the *why* before the *how*. A good interviewer isn't testing whether you memorized "use Redis for caching" — they're testing whether you understand *why* a cache helps and *when* it creates new problems.

---

## Table of Contents

### Part 1 — Core Building Blocks
- [1. Scaling: Vertical vs. Horizontal](#1-scaling-vertical-vs-horizontal)
- [2. Caching](#2-caching)
- [3. Load Balancing](#3-load-balancing)
- [4. Database Fundamentals — SQL vs. NoSQL](#4-database-fundamentals--sql-vs-nosql)
- [5. Indexing](#5-indexing)
- [6. Database Replication](#6-database-replication)
- [7. Database Sharding](#7-database-sharding)
- [8. Message Queues & Pub/Sub](#8-message-queues--pubsub)
- [9. Rate Limiting](#9-rate-limiting)
- [10. API Design](#10-api-design)

### Part 2 — Distributed Systems Concepts
- [11. CAP Theorem](#11-cap-theorem)
- [12. Consistent Hashing](#12-consistent-hashing)
- [13. Distributed ID Generation](#13-distributed-id-generation)
- [14. Distributed Transactions & the Saga Pattern](#14-distributed-transactions--the-saga-pattern)
- [15. Bloom Filters](#15-bloom-filters)
- [16. Circuit Breaker Pattern](#16-circuit-breaker-pattern)
- [17. Service Discovery](#17-service-discovery)

### Part 3 — Classic Design Problems
- [18. Design a News Feed (Facebook / Instagram)](#18-design-a-news-feed-facebook--instagram)
- [19. Design a Chat System (WhatsApp / Slack)](#19-design-a-chat-system-whatsapp--slack)
- [20. Design a Ride-Sharing System (Uber)](#20-design-a-ride-sharing-system-uber)
- [21. Design a Web Crawler](#21-design-a-web-crawler)
- [22. Design Search Autocomplete / Typeahead](#22-design-search-autocomplete--typeahead)
- [23. Design a Notification System](#23-design-a-notification-system)
- [24. Design Google Drive / Dropbox](#24-design-google-drive--dropbox)
- [25. Design a Distributed Job Scheduler](#25-design-a-distributed-job-scheduler)
- [26. Design a Payment System](#26-design-a-payment-system)
- [27. Design a Live Streaming Platform (Twitch)](#27-design-a-live-streaming-platform-twitch)
- [28. Design a Leaderboard / Top-K System](#28-design-a-leaderboard--top-k-system)

---

## Part 1 — Core Building Blocks

---

## 1. Scaling: Vertical vs. Horizontal

### The story

Imagine you run a small restaurant. Business is booming. The kitchen can't keep up. What do you do? Option one: hire a better, faster chef — someone who can work twice as fast, with better tools and a bigger stove. Option two: hire a second chef and set up a second kitchen in parallel.

Option one is **vertical scaling** (scale up): make your single machine more powerful. Buy a bigger server with more CPU cores, more RAM, faster SSDs.

Option two is **horizontal scaling** (scale out): add more machines and split the work across them.

Both approaches are legitimate. Both have places where they shine and places where they fail. Almost every system design question ultimately comes down to choosing the right mix of the two.

---

### Vertical scaling

**What it means:** Replace your single server with a larger one. More CPU cores (e.g., 8 → 64 cores), more RAM (32 GB → 1 TB), faster storage (spinning HDD → NVMe SSD).

**Why it works well:**
- No code changes required. Your single-threaded app becomes faster automatically if you give it a faster CPU.
- No distributed systems complexity. There's no question about which machine holds which data, no network calls between servers, no partitioning headaches.
- Databases often benefit enormously from more RAM — if your entire working set fits in memory, disk I/O disappears.

**Why it fails:**
- **Hard ceiling.** There is a largest server money can buy. In 2025, the largest cloud VM (AWS u-24tb1.metal) has 448 vCPUs and 24 TB of RAM. That sounds enormous — until you're Twitter or Google, at which point even that won't be enough.
- **Single point of failure.** If your one giant server dies, the entire system is down.
- **Diminishing returns and cost.** Doubling CPU from 64 to 128 cores doesn't double throughput for most workloads. But doubling the machine often costs more than double the price due to premium pricing for high-end hardware.

**When to prefer vertical scaling:** Early-stage systems, databases (which are hard to distribute), workloads that are genuinely serial (can't be parallelized), and when the operational complexity of distributed systems outweighs the scaling benefit.

---

### Horizontal scaling

**What it means:** Add more machines. Run your service on 10 servers, 100 servers, or 10,000 servers, and distribute the load across them.

**Why it works well:**
- **No hard ceiling.** You can always add another machine. Google runs millions of servers.
- **Fault tolerance.** If one machine dies, the others continue. Your system degrades gracefully instead of going completely dark.
- **Cost-effective at scale.** Commodity machines (the kind you can buy from any hardware vendor) are cheaper per unit of compute than specialized high-end servers.

**Why it's hard:**
- **State is the enemy of horizontal scaling.** Stateless services (web servers, API servers) scale horizontally almost trivially — just add more and put them behind a load balancer. Stateful services (databases) are much harder, because each machine needs to know which data it owns and stay in sync with other machines.
- **Network cost.** Distributed machines communicate over a network. That network is slower than in-process memory access by 1,000–10,000×. Every call that used to be an in-process function call now has latency and can fail.
- **Consistency is hard.** When data lives on multiple machines, what happens when two machines see conflicting updates? This is the whole field of distributed systems.

**The general rule:** Start vertical, transition to horizontal when you hit the ceiling of a single machine or when you need fault tolerance. Stateless compute is always horizontally scaled. Stateful data (databases) should stay vertical as long as possible, then move to carefully designed horizontal architectures (sharding, replication).

---

### Stateless vs. stateful services

This distinction is crucial enough to call out explicitly:

- **Stateless service:** Each request contains all the information needed to handle it. Any server can handle any request. You can add or remove servers at any time. Horizontal scaling is trivial. **Examples:** API servers, web servers, microservices that talk to a database.
- **Stateful service:** The server stores some long-lived state that future requests depend on. Requests must go to the right server. Horizontal scaling requires coordination. **Examples:** Databases, cache nodes (in some configurations), WebSocket connections.

The single most impactful architectural decision for scalability is: **push state down to a stateful data layer and keep your compute stateless.** This lets you scale compute trivially and focus your engineering effort on scaling the data layer, where the real hard problems live.

---

## 2. Caching

### The story

In the 1970s, CPU speed improved faster than memory speed. Engineers faced a problem: the CPU could execute instructions in nanoseconds, but fetching data from main memory took hundreds of nanoseconds — the CPU sat idle, waiting. Their solution was to add a small, extremely fast memory closer to the CPU: the **cache**.

The insight was probabilistic: programs don't access memory randomly. They tend to access the same memory locations repeatedly (**temporal locality**) and they tend to access memory near what they just accessed (**spatial locality**). A small cache that holds recently-used or nearby data can serve the vast majority of requests without touching slow main memory.

This insight — that access patterns are skewed, not uniform, and that a small fast store can absorb most requests — scales from CPU caches to distributed web systems. The same principle that makes an L1 cache work for a CPU makes Redis work for a web server.

---

### Why caching exists

A database on spinning disk (HDD) serves maybe a few hundred reads per second for complex queries. The same database with an in-memory cache in front of it can appear to serve hundreds of thousands of reads per second, because most reads never reach the database at all.

The math: if 95% of reads hit the cache (a 95% cache hit rate), and the cache serves at 1 ms while the database serves at 50 ms, your effective read latency is:
```
0.95 × 1ms + 0.05 × 50ms = 0.95ms + 2.5ms = 3.45ms
```
vs. 50 ms without cache. A **14× improvement** with a 95% hit rate. And cache hit rates in real systems are often 99%+, making the improvement even more dramatic.

---

### Cache hit rate and the Zipf distribution

Cache effectiveness depends entirely on hit rate, which depends on whether access patterns are skewed. Fortunately, nearly every real-world content system follows a **power law** (Zipf distribution): a small fraction of content gets a disproportionate fraction of the traffic. On Twitter, the top 0.1% of accounts have millions of followers; on YouTube, the top 1% of videos get most of the views.

This means: even a small cache (1% of total dataset) can have a 50–90% hit rate if you're caching the popular items. The entire key question in cache design is: **what should go in the cache, and what gets evicted when it's full?**

---

### Cache eviction policies

When a cache fills up, something must be removed to make room for new data. The eviction policy determines what gets removed.

**LRU (Least Recently Used):** Remove the item that hasn't been accessed for the longest time. Intuition: if you haven't used it recently, you probably won't need it soon. LRU is the most common policy and works well for most workloads.

**LFU (Least Frequently Used):** Remove the item that has been accessed the fewest times total. Better than LRU for workloads where some items are always popular (LRU might evict a frequently-used item that just happened not to be accessed in the last minute). Harder to implement efficiently.

**FIFO (First In, First Out):** Remove the oldest item, regardless of how often it's been used. Simple but often suboptimal — it ignores access frequency entirely.

**Random:** Remove a random item. Surprisingly competitive with LRU in practice for some workloads (it's cheap to implement), but you lose the benefit of keeping hot items.

**When to use LRU:** Default choice. Works well when popularity is driven by recency (news articles, social media posts).  
**When to use LFU:** Works well when some items are perennially popular (classic YouTube videos, evergreen Wikipedia articles).

---

### Cache write policies

When you write data to a cache, you have to decide what happens to the underlying database.

**Write-through:** Write to both the cache and the database simultaneously on every write. The write is only acknowledged when both succeed.

```
Pros:
  - Cache and DB are always consistent
  - No data loss if cache crashes
Cons:
  - Write latency is high (must wait for DB)
  - Cache may be populated with data that's never read again (write amplification)
```

**Write-back (write-behind):** Write to the cache only. The cache asynchronously flushes to the database later.

```
Pros:
  - Very fast writes (only hits cache)
  - Can batch multiple writes to DB (efficient)
Cons:
  - Risk of data loss if cache crashes before flush
  - Complex recovery logic
```

**Write-around:** Write directly to the database, bypassing the cache. The cache is populated only on reads.

```
Pros:
  - Cache is only populated with data that's actually read
  - Good for write-heavy data that's rarely re-read
Cons:
  - First read after a write always misses cache (cache miss)
```

The most common pattern in production: **write-around** for new data (cache on first read), with **TTL-based expiration** to keep the cache fresh.

---

### Cache invalidation — the hard problem

Phil Karlton famously said: *"There are only two hard things in Computer Science: cache invalidation and naming things."*

Cache invalidation is hard because there are two sources of truth (cache + database) and they can diverge. The question is: when the database changes, how do you update the cache?

**TTL (Time to Live):** Every cache entry has an expiration time. After the TTL expires, the entry is removed and the next read fetches fresh data from the database.

```
Pros: Simple. Works for data that can tolerate slight staleness (e.g., user profile, product catalog).
Cons: Stale data window = TTL. A 60-second TTL means data can be 60 seconds stale.
```

**Event-driven invalidation:** When the database is updated, an event is fired that explicitly removes or updates the corresponding cache entry.

```
Pros: Near-real-time consistency.
Cons: Complex. What if the invalidation event fails? What if the cache is updated before the DB?
      This introduces a race condition.
```

**Read-through / Lazy loading:** Cache is only populated on a cache miss. On miss: fetch from DB, put in cache, return. On hit: return from cache.

```
Pros: Simple. Cache only contains data that's actually been requested.
Cons: First request for any item always misses. Under high load, a thundering herd
      can occur — many requests miss simultaneously and all hit the DB at once.
```

**The thundering herd problem:** Imagine a cache entry expires at midnight. At 12:00:00.000 AM, 10,000 requests arrive for that item. They all get a cache miss simultaneously. They all go to the database. The database gets 10,000 concurrent queries for the same item and is overwhelmed. Solutions: **mutex/lock** (one request populates the cache; others wait), **probabilistic early expiration** (randomly refresh items before TTL expires to avoid cliff-edge misses), or **stale-while-revalidate** (serve the stale cached value while refreshing asynchronously).

---

### Where to cache

**Client-side cache:** The browser caches static assets (JS, CSS, images) using HTTP headers (`Cache-Control`, `ETag`). Zero server load for cache hits. Works perfectly for static, public content.

**CDN (Content Delivery Network):** A geographically distributed network of edge servers (Cloudflare, Akamai, Fastly) that cache content close to users. A user in Tokyo gets data from a CDN node in Tokyo instead of a datacenter in Virginia. Reduces latency from 200 ms (cross-Pacific) to 5 ms (local edge).

**Application-level cache (Redis, Memcached):** An in-memory key-value store that your application server checks before hitting the database. This is what most engineers mean when they say "add a cache." Redis is the default choice (supports data structures, persistence, cluster mode). Memcached is simpler and slightly faster for pure key-value lookups.

**Database query cache:** Some databases (MySQL had this, though it's been removed) cache the results of recent queries. Generally less useful than application-level caching because it's opaque and hard to control.

---

### When NOT to cache

- **Highly personalized data:** If every user sees a different version of the data (e.g., a personalized recommendation feed), cache hit rates are very low. Caching each user's feed wastes memory.
- **Write-heavy data:** If data is updated more often than it's read, the cache is constantly being invalidated and provides little benefit.
- **Strong consistency requirements:** Financial systems where seeing stale data (even for 1 second) is unacceptable. Don't cache your bank balance.
- **Small datasets that fit in DB memory:** If your database is already serving data from its own buffer pool (in-memory cache), adding another cache in front of it just adds complexity without benefit.

---

## 3. Load Balancing

### The story

A restaurant with one cashier and 100 customers waiting in line has a problem. The solution isn't to make the cashier faster — it's to open more checkout lanes. But now you need someone at the entrance to direct customers: "Lane 1, lane 2, lane 1, lane 3..." That person is the load balancer.

A load balancer sits in front of a fleet of servers and distributes incoming requests across them. Its job is to ensure no single server is overwhelmed while others sit idle.

---

### Why load balancing matters

Without a load balancer, you could have 10 servers but all traffic goes to one. With a load balancer, traffic spreads evenly, so you're effectively using all 10 servers' capacity. More importantly, a load balancer enables **horizontal scaling** — you can add or remove servers from the fleet, and the load balancer automatically starts or stops sending them traffic. It also provides **fault tolerance**: if one server dies, the load balancer stops routing to it and the others absorb its traffic.

---

### Load balancing algorithms

**Round Robin:** Send the first request to server 1, second to server 2, ..., Nth to server N, then back to server 1. Simple and works well when all requests are roughly equal in cost and all servers are identical.

*Failure mode:* If some requests are expensive (long-running database queries) and others are cheap, round robin can overload some servers while others are idle.

**Weighted Round Robin:** Like round robin, but some servers receive more traffic based on their capacity. A server with 32 CPU cores gets 2× the traffic of a server with 16 cores.

**Least Connections:** Route the next request to the server with the fewest active connections. Better than round robin for variable-length requests — it naturally routes new requests to less-busy servers.

**IP Hash (Sticky Sessions):** Hash the client's IP address to always route them to the same server. Required when the server maintains per-user session state (shopping cart, auth session) that isn't shared between servers.

*Why this is a red flag architecturally:* If you need sticky sessions, your servers are stateful, which makes horizontal scaling harder. The better fix is to move session state out of the server (into Redis, a database, or a signed cookie) so that any server can handle any request.

**Random:** Route to a random server. Simple and surprisingly effective — avoids the correlated spikes that round robin can cause.

**Least Response Time:** Route to the server with the lowest latency. Requires active health checks. Optimal for heterogeneous fleets.

---

### L4 vs. L7 load balancing

**Layer 4 (Transport Layer):** The load balancer routes based on IP address and TCP port. It doesn't look inside the request. Fast and simple. Works for any TCP or UDP protocol. AWS NLB (Network Load Balancer) is an example.

**Layer 7 (Application Layer):** The load balancer reads the HTTP request. It can route based on URL path (`/api/*` to API servers, `/static/*` to CDN), HTTP headers, cookies, or request body content. More powerful but slower (must parse HTTP). AWS ALB (Application Load Balancer) and Nginx are examples.

**When to use which:**
- L4: extremely high throughput (millions of connections/second), non-HTTP protocols (TCP, UDP), or when you need the lowest possible latency
- L7: HTTP services where you want URL-based routing, SSL termination, or deep request inspection

---

### Health checks

A load balancer that sends traffic to dead servers makes things worse, not better. Health checks are periodic pings the load balancer sends to each server. If a server stops responding, the load balancer marks it unhealthy and stops sending it traffic.

**Active health checks:** The load balancer periodically makes a request to a health endpoint (e.g., `/health`) and checks the response. Fast detection, but adds overhead.

**Passive health checks:** The load balancer monitors actual user traffic. If a server starts returning errors or timing out, it's marked unhealthy. No extra requests, but slower to detect failure.

**The health endpoint should be meaningful.** A `/health` endpoint that returns `200 OK` but can't actually connect to the database is lying. A good health check verifies the critical dependencies (DB connection, cache connectivity) and returns a failure if any of them are broken.

---

### The load balancer as a single point of failure

An irony: the load balancer that provides fault tolerance for your servers is itself a single point of failure. If the load balancer dies, all traffic stops.

Solutions:
- **Primary/secondary LB pair:** Two load balancers, one active and one standby. If the primary dies, DNS or a virtual IP switches to the secondary.
- **Anycast DNS:** Multiple load balancers share the same IP address via BGP Anycast. Traffic is routed to the nearest one, and if one fails, traffic naturally reroutes.
- **Managed LB services:** AWS ELB, Google Cloud Load Balancing, and Azure Load Balancer are distributed systems themselves — they handle their own redundancy.

---

## 4. Database Fundamentals — SQL vs. NoSQL

### The story

In 1970, Edgar Codd, a mathematician at IBM, published "A Relational Model of Data for Large Shared Data Banks." His insight was elegant: represent all data as tables (relations), with rows and columns, and use a declarative query language to ask for the data you want without specifying *how* to find it. This became SQL (Structured Query Language), and it dominated the database world for 40 years.

In the late 2000s, as companies like Google, Amazon, and Facebook scaled to billions of users, cracks appeared in the relational model. The relational model was designed for a single machine (or a small cluster). The rigid schema made it hard to evolve data models quickly. The ACID guarantees that made SQL reliable also made it hard to scale horizontally.

"NoSQL" (Not Only SQL) is not a technology — it's a family of databases that trade some of SQL's guarantees for scalability, flexibility, or specialized performance. Every NoSQL database makes a different trade-off. Understanding *what* trade-off each one makes is what makes you a good system designer.

---

### SQL (Relational databases)

**How they work:** Data is stored in tables. Each table has a fixed schema (columns with types). Rows are related to rows in other tables via foreign keys. Queries use SQL, which is declarative: you say *what* you want, and the query planner figures out *how* to retrieve it.

**The superpower — ACID transactions:**
- **Atomicity:** A transaction either fully completes or fully rolls back. No partial writes.
- **Consistency:** The database moves from one valid state to another. Constraints (foreign keys, unique indexes) are enforced.
- **Isolation:** Concurrent transactions don't see each other's intermediate state.
- **Durability:** Once a transaction commits, it survives crashes (it's written to disk, not just memory).

ACID is what makes your bank account work correctly. When you transfer $100 from checking to savings, the debit and credit happen atomically — you can't be caught in a state where $100 has left checking but not arrived in savings.

**The weakness:** ACID is expensive, especially at scale. Enforcing isolation requires locking. Schema changes require migrations that touch every row. Joining data across multiple tables is powerful but slow at very high scale. SQL databases were designed for a single machine; distributed SQL (Spanner, CockroachDB, Vitess) exists but is complex.

**Examples:** PostgreSQL, MySQL, Oracle, SQL Server, SQLite, Amazon RDS, Google Spanner, CockroachDB.

**Use when:**
- Your data has clear relationships (orders → line items → products)
- You need ACID transactions (payments, inventory, bookkeeping)
- Your query patterns are complex and varied (you don't know exactly how you'll query the data)
- Schema is well-defined and changes infrequently
- Scale is moderate (sub-100,000 QPS on a single machine with read replicas)

---

### NoSQL — Key-Value Stores

**How they work:** A giant dictionary. Give a key, get a value. The value can be anything (JSON, binary blob, string). There's no schema, no joins, no complex queries — just `GET key` and `SET key value`.

**The superpower:** Extremely fast (in-memory implementations hit millions of ops/second), horizontally scalable (easy to shard by key), and flexible (any value can be stored).

**The weakness:** No query language. If you want to find all users whose email contains "@gmail.com", you'd have to scan every record — you're not meant to do that. Key-value stores are designed for *exact key lookups*, not arbitrary queries.

**Examples:** Redis, DynamoDB (also supports complex patterns), Memcached, etcd.

**Use when:**
- Access patterns are always key-based (get user profile by user ID)
- You need extremely high throughput (caching, session storage, leaderboards)
- Data has no complex relationships
- You want ultra-low latency (Redis in-memory is sub-millisecond)

---

### NoSQL — Document Stores

**How they work:** Like key-value stores, but the value is a semi-structured document (usually JSON or BSON). Documents can be queried by their contents, not just their key. There's no fixed schema — each document in a collection can have different fields.

**The superpower:** Schema flexibility (add a new field to some documents without migrating others), rich document-level queries (find all users where `age > 25 AND city = "NYC"`), and good horizontal scalability.

**The weakness:** No joins. If your data model involves many-to-many relationships (orders → products → suppliers), document stores make this awkward — you either denormalize (duplicate data) or do application-level joins (expensive). No ACID transactions across multiple documents (though modern MongoDB does support multi-document transactions now).

**Examples:** MongoDB, Firestore, CouchDB, DynamoDB (with document-like patterns).

**Use when:**
- Data is hierarchical or nested (a blog post with embedded comments)
- Schema evolves rapidly (early-stage products)
- Access patterns are document-centric (retrieve a full user profile by ID)
- You need flexible querying but not complex relational joins

---

### NoSQL — Wide-Column Stores

**How they work:** Data is organized in tables, rows, and columns like SQL — but columns are not fixed. Each row can have a different set of columns. Columns are grouped into **column families**. Designed from the ground up for massive scale and high write throughput across many machines.

**The superpower:** Built for massive scale (petabytes, millions of writes/second). Excellent for time-series data, event logs, and analytics workloads. Bigtable, HBase, and Cassandra all use this model.

**The weakness:** No joins, limited query patterns (queries must be by row key, or within a partition), no ACID transactions across partitions, eventual consistency.

**Examples:** Apache Cassandra, HBase, Google Bigtable, ScyllaDB.

**Use when:**
- Write throughput is enormous (event logging, IoT sensor data, activity feeds)
- Data naturally has a partition key (time-series by sensor ID, messages by conversation ID)
- Scale is very high (100s of TB to PB)
- You can design your query patterns in advance (no ad-hoc queries)

---

### NoSQL — Graph Databases

**How they work:** Data is represented as nodes (entities) and edges (relationships). Queries traverse the graph, following edges from node to node.

**The superpower:** Relationship traversal queries that would require many expensive SQL JOINs are native operations. "Find all friends of friends of Alice who live in NYC" is trivial in a graph database and painful in SQL.

**The weakness:** Don't scale as well as other NoSQL databases. Complex to operate. Niche use cases.

**Examples:** Neo4j, Amazon Neptune, JanusGraph.

**Use when:**
- Relationships *are* the data (social networks, recommendation engines, fraud detection via connection patterns)
- You need multi-hop traversals ("friends of friends of friends")

---

### The rule of thumb

SQL first. Add NoSQL when you have a concrete reason:
- Need caching? → Key-value (Redis)
- Need write throughput at petabyte scale? → Wide-column (Cassandra)
- Need flexible schema for nested data? → Document (MongoDB)
- Need relationship traversal? → Graph (Neo4j)

Using NoSQL "because it's modern" without understanding the trade-off is a common mistake that creates problems later. The loss of ACID transactions, joins, and complex queries is a real cost — make sure you're paying that cost for a real benefit.

---

## 5. Indexing

### The story

Imagine a library with a million books but no catalog, no organization — every book just on a random shelf. To find a specific book, you'd have to walk down every aisle and read every spine. This is a **full table scan** in database terms, and it's exactly as slow as it sounds.

A library catalog is an index: an auxiliary data structure that maps a search term (title, author) to the physical location of the book. You look up the term in the sorted catalog (fast — it's sorted, so you can binary search), find the shelf location, and go directly to it. This is database indexing.

---

### How indexes work

A database index is a separate data structure (usually a B-tree) that stores the values of one or more columns in sorted order, along with a pointer to the corresponding row in the main table. The database maintains this structure automatically when rows are inserted, updated, or deleted.

**B-tree index:** The default index type in most relational databases (PostgreSQL, MySQL). A balanced tree that supports:
- Exact match: `WHERE email = 'alice@example.com'`
- Range queries: `WHERE created_at BETWEEN '2024-01-01' AND '2024-12-31'`
- Prefix match: `WHERE name LIKE 'Ali%'`
- Sort operations: `ORDER BY last_name` (the index is already sorted)

**Hash index:** Maps a hash of the column value to a row pointer. Faster than B-tree for exact lookups, but can't do range queries at all. Used internally by some databases (PostgreSQL hash indexes, Memcached).

**Composite (multi-column) index:** An index on two or more columns together. `(last_name, first_name)` index supports queries like "find everyone named 'Smith, John'" or "find all Smiths" — but it doesn't help if you only query by `first_name` alone, because the index is sorted by `last_name` first.

**Full-text index:** Special indexes for searching text content. Supports "find all posts containing the word 'database'" using tokenization and inverted indexes. PostgreSQL has built-in full-text search; Elasticsearch and OpenSearch specialize in this.

**The index trade-off:** Every index you add makes reads faster but writes slower and storage larger. On a write, the database must update both the table and every index. A table with 10 indexes incurs 11 writes for every row insert. Design indexes for your actual query patterns, not speculatively.

---

### The critical concept: cardinality

**Cardinality** is the number of unique values in a column. High cardinality (user ID, email, UUID) — indexes work great because the index can quickly narrow to a small number of rows. Low cardinality (boolean, enum with 5 values) — indexes are often useless or counterproductive because "WHERE status = 'active'" might match 80% of all rows; a full scan is faster.

Rule of thumb: index columns that are **frequently queried**, have **high cardinality**, and appear in **WHERE, JOIN, or ORDER BY** clauses.

---

### What makes a query slow

Even with indexes, queries can be slow:

**Index not used (full table scan):** This happens when:
- The column isn't indexed
- The query has `WHERE LOWER(email) = '...'` — the function call defeats the index (the index is on `email`, not on `LOWER(email)`)
- The optimizer estimates a full scan is cheaper (very low-cardinality column)

**N+1 query problem:** You fetch 100 posts, then for each post, make a separate query to fetch the author. 1 query → 100 queries for authors → 101 total. Solution: `JOIN` posts and authors in one query, or use batch loading.

**Missing index on foreign key:** If you join `orders.user_id` to `users.id` and `orders.user_id` isn't indexed, every join requires a full scan of `orders`.

**Index used but still slow:** If your result set is enormous (index points to 10 million rows), retrieving all those rows from the main table is expensive even with an index. Pagination (`LIMIT/OFFSET`) or cursor-based pagination helps.

---

## 6. Database Replication

### The story

You have a single database. It's the source of truth for everything. It gets overwhelmed with reads. You consider caching, but some data changes too frequently for caching to be effective. What else can you do?

The answer is replication: run copies of the database on multiple machines, synchronized with each other. Reads can be distributed across all copies; writes go to one authoritative source and are replicated to the rest.

---

### Leader-follower replication (primary-replica)

The most common model. One database node is the **leader** (primary); it accepts all writes. Multiple **follower** (replica) nodes copy the leader's data and serve reads.

```
                 ┌───────────────────────────┐
 Writes ─────►  │       Leader (Primary)     │
                 └─────────┬─────────────────┘
                           │ Replication log
                  ┌────────┼────────┐
                  ▼        ▼        ▼
              Replica   Replica   Replica
                 ◄          ◄         ◄
              Reads      Reads     Reads
```

**Advantages:**
- Scales reads linearly: add more replicas to handle more read traffic
- Replicas provide redundancy: if the leader dies, a replica can be promoted to leader (failover)
- Replicas can be used for backups, analytics, or batch jobs without impacting the leader

**The consistency trade-off — replication lag:** Replication is asynchronous in most systems. When you write to the leader, the change isn't immediately visible in replicas. The time between the write and the replica catching up is **replication lag** — typically milliseconds to seconds, but can be higher under load.

This creates **read-your-writes** problems: you post a comment (write goes to leader), immediately refresh the page (read goes to replica), and your comment is missing because the replica hasn't caught up yet. Solutions:
- After a write, read from the leader for a short period (1 second)
- Use a sticky session so the same user reads from the same replica
- Track the replication position in the client and wait for a replica to be caught up before reading

---

### Multi-leader replication

Multiple nodes can accept writes. Each leader replicates to the others. Useful when you have datacenters in different regions and users in each region should be able to write to their local datacenter.

**The hard problem: conflict resolution.** If two users simultaneously update the same record on two different leaders, you have a **write conflict**. Both writes are "valid" from each leader's perspective. When the leaders try to sync, they see conflicting versions.

Resolution strategies:
- **Last write wins (LWW):** Use a timestamp; the write with the larger timestamp wins. Simple, but clocks aren't perfectly synchronized across machines, so this can silently discard valid writes.
- **Application-level merge:** Expose the conflict to the application, which implements domain-specific merging logic (Google Docs' CRDT-based approach).
- **Avoid conflicts:** Route all writes for a particular record to the same leader (conflict avoidance by design).

Multi-leader replication adds significant complexity. Use it only when you truly need multi-region write performance.

---

### Leaderless replication (Dynamo-style)

No single leader. Any node can accept reads and writes. When you write, you send the write to multiple nodes simultaneously and consider it successful when a quorum of nodes respond.

**Quorum reads and writes:** In a cluster of N nodes, a write is successful if W nodes acknowledge it, and a read is consistent if R nodes are consulted. As long as W + R > N, at least one node in every read will have the latest write.

Example (N=3, W=2, R=2):
- Write goes to 3 nodes; 2 acknowledge → write succeeds
- Read goes to 3 nodes; 2 respond → at least 1 has the latest write

**Advantages:** No single point of failure. Any node dying doesn't stop writes. Multiple region writes are easier.
**Disadvantages:** Eventual consistency by default. More complex reads (must reconcile multiple versions). Amazon DynamoDB (original) and Apache Cassandra use this model.

---

## 7. Database Sharding

### The story

Your user table has grown to 1 billion rows. Even with indexing and read replicas, write throughput is bottlenecked on a single leader node. The dataset is too large to fit in memory, so cache hit rates have dropped. You've scaled vertically as far as you can go. What now?

**Sharding** (also called horizontal partitioning) is the solution: split the data across multiple database nodes, each responsible for a subset of the data. Instead of one database with 1 billion rows, you have 10 databases with 100 million rows each.

---

### How sharding works

You choose a **shard key** — a column or set of columns that determines which shard a row lives on. When you write or read, you first compute the shard (using the shard key), connect to that specific shard, and run the operation there.

**Range-based sharding:** Assign ranges of the shard key to each shard.
```
Shard 1: user_id 1 – 10,000,000
Shard 2: user_id 10,000,001 – 20,000,000
Shard 3: user_id 20,000,001 – 30,000,000
```
Easy to understand. Range queries that span a shard boundary are still possible (query shard 1, then shard 2). The problem: **hot spots**. New users all have high IDs, so they all go to the last shard, creating an uneven load.

**Hash-based sharding:** Hash the shard key and mod by the number of shards.
```
shard_number = hash(user_id) % num_shards
```
Distributes load evenly. No hot spots (assuming the hash function distributes well). The problem: **resharding** is expensive. If you grow from 10 shards to 11 shards, you have to redistribute nearly all data (because `user_id % 11` gives different results than `user_id % 10`).

**Directory-based sharding:** A separate lookup service (a "shard map") maps each key to a specific shard. Flexible — you can rebalance shards without changing the hash function, just update the directory.
```
Pros: Maximum flexibility, easy to rebalance.
Cons: The directory itself becomes a single point of failure and a performance bottleneck.
```

---

### The pains of sharding

Sharding works well for write throughput and large datasets, but it makes many previously easy operations hard:

**Cross-shard queries:** "Find all users who signed up in the last 24 hours" — this spans all shards. You must fan out the query to every shard and merge results. Expensive and complex.

**Cross-shard transactions:** ACID transactions that touch two different shards require distributed transactions (2-phase commit), which are slow and complex.

**Joins:** You can no longer JOIN two tables if their rows might be on different shards. You have to denormalize your data model or do application-level joins.

**Hotspots:** A popular user (a celebrity with millions of followers) might generate far more traffic than a normal user. If you shard by user_id, this user's shard becomes a hot spot. Solutions: further shard that user's data, or add application-level caching for hot entities.

**The rule:** Delay sharding as long as possible. Sharding adds significant operational complexity. Exhaust vertical scaling, read replicas, caching, and query optimization before sharding. When you do shard, choose your shard key carefully — it's very hard to change later.

---

## 8. Message Queues & Pub/Sub

### The story

Imagine an e-commerce site. A user clicks "Place Order." Behind that click, many things need to happen:
1. Deduct inventory
2. Charge the credit card
3. Send a confirmation email
4. Notify the warehouse to ship
5. Update the user's order history
6. Trigger a recommendation update

If your API server tries to do all of this synchronously — doing each step in series before responding to the user — the user waits for all six steps to complete. That might take 3 seconds. Users abandon orders if checkout takes more than 1 second.

More importantly: what if step 5 (recommendation update) is temporarily down? Does the entire order fail? The user's payment was already charged — now they see an error. That's a terrible experience.

A **message queue** decouples producers from consumers. The API server completes step 1 (deduct inventory) and step 2 (charge card) synchronously — the user-visible, money-critical steps. Then it puts a message on a queue: "Order #12345 was placed." That message is delivered to:
- The email service (sends confirmation)
- The warehouse system (queues for shipment)
- The recommendation engine (updates suggestions)

Each of these systems processes the message independently, in their own time. If the recommendation engine is down, the message waits in the queue and is processed later. The order still goes through.

---

### Queue vs. Pub/Sub

**Queue (point-to-point):** A message is produced to a queue and consumed by exactly one consumer. Once consumed, it's gone. Think of a task queue — a job is claimed by one worker, processed, and done. RabbitMQ, Amazon SQS.

**Pub/Sub (publish-subscribe):** A message is published to a **topic**, and all subscribers to that topic receive a copy. Think of a notification broadcast — when order #12345 is placed, the email service AND the warehouse AND the recommendation engine all get a copy. Apache Kafka, Google Pub/Sub, Amazon SNS.

---

### Apache Kafka — the dominant choice

Kafka is the de facto standard for high-throughput pub/sub messaging at scale. It's worth understanding in detail.

**Kafka's model:**
- **Topic:** A logical category of messages (e.g., "orders", "user-events", "payments")
- **Partition:** Each topic is divided into N partitions. Each partition is an ordered, immutable log — messages are appended, never updated.
- **Offset:** Every message in a partition has a sequential number (offset). Consumers track which offset they've read up to.
- **Consumer group:** A group of consumers that together consume a topic. Each partition is consumed by exactly one consumer in the group (so you can scale consumers horizontally by adding consumers up to the number of partitions).

**Why Kafka is fast:** Kafka writes messages to disk using sequential I/O — it just appends to the end of a log file. Sequential disk writes are fast (similar to RAM for sequential access). Consumers read from a specific offset — again, sequential. Kafka also uses the kernel's page cache heavily and `sendfile()` for zero-copy transfer to consumers.

**Retention:** Unlike traditional queues, Kafka retains messages for a configurable period (days, weeks) even after they've been consumed. This enables replaying historical data, adding new consumers to an existing topic that can catch up from the beginning, and auditing.

---

### Delivery guarantees

A critically important concept in messaging: what happens when a consumer processes a message and then crashes before acknowledging it?

**At-most-once:** The message is delivered at most once. If the consumer crashes, the message is lost. Fast and simple, but data loss. Acceptable for metrics, analytics where occasional loss is okay.

**At-least-once:** The message is delivered at least once. If the consumer crashes, it will be re-delivered when it comes back. No data loss, but the consumer might process the same message twice. The consumer must be **idempotent** (processing the same message multiple times has the same effect as once). Most production systems use this.

**Exactly-once:** The message is delivered and processed exactly once. The hardest to implement — requires coordination between the broker and the consumer's state store. Kafka supports exactly-once semantics (EOS) with transactions. Very useful for financial systems.

---

### When to use a message queue

- **Async processing:** Anything that doesn't need to happen synchronously before responding to the user (emails, notifications, analytics events)
- **Decoupling services:** Let services evolve independently without tight coupling on request timing
- **Load smoothing:** A burst of 100,000 orders doesn't overwhelm the downstream payment processor — messages queue up and are processed at a steady rate
- **Fan-out:** One event triggers multiple independent downstream actions
- **Durability:** If a downstream service is down, messages queue up instead of being lost

**When NOT to use a message queue:**
- When the caller needs an immediate response (synchronous request-response patterns)
- When the overhead of a queue is larger than the problem it solves (don't queue a 10 QPS workload)
- When exactly-once becomes a hard requirement and you can't make consumers idempotent — it gets complex fast

---

## 9. Rate Limiting

### The story

In 2009, Twitter released an API. Developers quickly discovered they could make thousands of requests per second. Some built overly aggressive scrapers. Others had bugs that sent runaway loops of API calls. The result: Twitter's servers buckled under API load that the app itself never generated.

Rate limiting is the practice of restricting how many requests a client can make in a given time window. It protects your system from abuse (intentional or accidental), ensures fair resource allocation across many clients, and prevents a single misbehaving client from degrading service for everyone else.

---

### Where to enforce rate limiting

**At the API gateway / load balancer:** Before requests even reach your application servers. This is the most efficient place — reject requests early, before they consume application resources. Rate limiting at the edge also protects against DDoS-scale attacks.

**In the application service:** After the gateway. Useful for business-level rate limits (a user's free tier allows 100 API calls/day) rather than infrastructure protection.

**At the database level:** Rarely the right place. By the time a request reaches the DB, resources have already been consumed.

---

### Rate limiting algorithms

**Token Bucket:** The most widely used algorithm.

Imagine a bucket with a maximum capacity of N tokens. Tokens are added to the bucket at a fixed rate (R tokens per second). Each request consumes one token. If the bucket is empty, the request is rejected (or queued).

```
Bucket capacity: 100 tokens
Refill rate: 10 tokens/second
If no requests for 5 seconds: 50 tokens accumulate

Behavior:
- Allows bursting up to the bucket capacity (100 requests at once)
- Sustains a steady-state rate of 10 requests/second
```

**The key insight:** Token bucket allows short bursts above the steady-state rate. This is usually desirable — a user doing a batch operation should be able to make 100 requests quickly, not be restricted to exactly 10/second.

**Leaky Bucket:** Opposite of token bucket. Requests are added to a queue (the "bucket") and processed at a fixed output rate. If the queue is full, new requests are rejected.

```
Queue size: 100
Output rate: 10 requests/second

Behavior:
- Output rate is completely smooth (always exactly 10/second)
- Burst is absorbed into the queue
- Queue overflow = rejection
```

Leaky bucket enforces a **constant output rate**, making it useful for smoothing traffic before it hits a backend that can't handle bursts. Network traffic shaping uses this principle.

**Fixed Window Counter:** Count requests in a fixed time window (e.g., "how many requests in the current minute?"). If the count exceeds the limit, reject.

```
Limit: 100 requests/minute
Window: 00:00 to 00:59, 01:00 to 01:59, ...
```

**The edge problem:** A user makes 100 requests from 00:55 to 00:59 (the last 5 seconds of window 1) and 100 requests from 01:00 to 01:04 (the first 5 seconds of window 2). In 10 seconds they've made 200 requests, but both windows show exactly 100 — both within limit. The "200 in 10 seconds" burst is invisible to the fixed window algorithm.

**Sliding Window Log:** Keep a log of every request timestamp. To check the limit, count how many requests are in the log within the last 60 seconds. Accurate, but memory-intensive (storing every timestamp).

**Sliding Window Counter:** A hybrid. Track counts in two adjacent fixed windows, weighted by the overlap with the current sliding window. Approximate but accurate enough for most uses and memory-efficient. This is what Cloudflare and most large systems use.

---

### Distributed rate limiting

Rate limiting is trivial on a single server. It's hard when your API is served by 100 servers.

**Problem:** If each server has its own local counter, a user can make 100 requests to server 1 (hits limit) then 100 requests to server 2 (fresh counter) — they've made 200 requests while appearing to be within limit on each server.

**Solution: Central rate limit state in Redis.** All servers increment a shared counter in Redis for each request. Redis is fast enough (100,000+ ops/second) that this works at large scale. Use Redis's atomic `INCR` command to avoid race conditions.

**The trade-off:** Adding Redis to the critical path of every request adds ~1 ms latency. For most API rate limiting, this is acceptable. For extremely latency-sensitive systems, you can do approximate rate limiting locally (each server tracks a fraction of the limit) and accept slight over-counting.

---

## 10. API Design

### The story

An API (Application Programming Interface) is a contract between a server and its clients. It defines what requests are valid, what responses look like, and what errors mean. A well-designed API feels obvious in retrospect — you can guess how to do something you've never done before. A poorly designed API is a source of endless bugs, confusion, and backward-compatibility headaches.

---

### REST

**Representational State Transfer (REST)** is an architectural style (not a protocol) for building APIs over HTTP. Its key principles:

- **Resources, not actions:** URLs represent nouns (resources), not verbs (actions). `/users/123` is good. `/getUserById?id=123` is not REST.
- **HTTP methods as verbs:** Use `GET` (read), `POST` (create), `PUT`/`PATCH` (update), `DELETE` (delete).
- **Stateless:** Each request contains all information needed to process it. No server-side session state.
- **Uniform interface:** Standard conventions so clients don't need custom logic per endpoint.

```
GET    /users           → list all users
POST   /users           → create a new user
GET    /users/123       → get user 123
PUT    /users/123       → replace user 123
PATCH  /users/123       → partial update of user 123
DELETE /users/123       → delete user 123
```

**HTTP status codes matter:**
```
200 OK          → success
201 Created     → resource created (after POST)
204 No Content  → success, nothing to return (after DELETE)
400 Bad Request → client sent invalid data
401 Unauthorized → not authenticated
403 Forbidden   → authenticated but not authorized
404 Not Found   → resource doesn't exist
409 Conflict    → state conflict (duplicate resource)
429 Too Many Requests → rate limited
500 Internal Server Error → server bug
503 Service Unavailable → server overloaded or down
```

Using the wrong status code (returning 200 with an error body) breaks every client that tries to handle errors correctly.

---

### Idempotency

An operation is **idempotent** if doing it multiple times has the same effect as doing it once. This is crucial for retries.

- `GET` is always idempotent (reading doesn't change state)
- `DELETE` is idempotent (`DELETE /users/123` twice: first call deletes, second call returns 404 but the end state is the same — the user is gone)
- `PUT` is idempotent (replacing a resource with the same value twice results in the same state)
- `POST` is **not** idempotent by default — if the request is retried, you get a duplicate resource

**Idempotency keys:** For `POST` requests that must not be duplicated (especially payments), clients include a unique idempotency key in the request header. The server stores the result of the first request keyed by this ID. If the same key is seen again (a retry), the server returns the stored result instead of processing again. Stripe's API uses this.

---

### Pagination

Returning 10 million rows in one API response is not an option. APIs must paginate large result sets.

**Offset-based pagination:** `GET /posts?page=2&limit=20` — skip the first 20, return the next 20. Simple to understand. Problem: if a new post is inserted between requests, pages shift — you might see a post twice or miss one. Also slow for deep pages: `page=1000` requires the database to skip 20,000 rows.

**Cursor-based pagination:** Instead of a page number, use an opaque cursor (typically the ID or timestamp of the last item seen). `GET /posts?after=post_id_12345&limit=20`. Stable under inserts/deletes. Efficient (uses an index). No concept of "jump to page 50." This is what Twitter, Facebook, and Instagram use.

---

### REST vs. gRPC vs. GraphQL

**gRPC:** A Remote Procedure Call framework by Google. Uses Protocol Buffers (binary serialization) over HTTP/2. Faster than REST (binary encoding, multiplexed connections), strongly typed (schema in .proto files), and generates client code in multiple languages. Downside: not human-readable, browser support requires a proxy, learning curve.

*Use when:* Internal microservice-to-microservice communication where performance matters and both sides you control.

**GraphQL:** A query language for APIs where the client specifies exactly which fields it needs. Instead of multiple REST endpoints, there's one endpoint where clients can request exactly the data they need.

```graphql
query {
  user(id: "123") {
    name
    email
    posts(last: 5) {
      title
      createdAt
    }
  }
}
```

*Use when:* Public APIs with diverse clients (mobile app needs less data than web app), complex data graphs where over-fetching and under-fetching are real problems.
*Avoid when:* Simple CRUD APIs (REST is simpler), high-performance internal services (gRPC is faster).

---

## Part 2 — Distributed Systems Concepts

---

## 11. CAP Theorem

### The story

In 2000, Eric Brewer proposed the CAP conjecture, later formally proved by Gilbert and Lynch (2002): a distributed data store can provide at most two of the following three guarantees simultaneously:

- **Consistency (C):** Every read receives the most recent write or an error. All nodes see the same data at the same time.
- **Availability (A):** Every request receives a response (not an error) — though the response might not contain the most recent write.
- **Partition Tolerance (P):** The system continues to operate even when network messages are dropped or delayed between nodes (a network partition).

---

### The catch: partition tolerance is not optional

In a distributed system, you *must* tolerate partitions. Networks are unreliable — they drop packets, introduce delays, and occasionally split a datacenter in two. If you don't tolerate partitions, you're not building a distributed system.

This means the real CAP trade-off is: **when a partition occurs, do you sacrifice Consistency or Availability?**

- **CP (Consistency + Partition Tolerance):** When a partition occurs, the system refuses to answer (returns an error) until consistency is restored. You never get stale data, but the system can be temporarily unavailable. *Examples:* ZooKeeper, HBase, etcd. Used for coordination services where returning stale data would be dangerous.

- **AP (Availability + Partition Tolerance):** When a partition occurs, the system continues to respond but might return stale data. Always available, but not always consistent. *Examples:* Cassandra, DynamoDB (with eventual consistency), CouchDB.

---

### CAP is often misunderstood

Real systems aren't simply "CA", "CP", or "AP" — it's more nuanced:

1. **CAP only applies during a partition.** Under normal conditions (no partition), a system can be both consistent and available. CAP describes the forced trade-off when things go wrong.

2. **"Consistency" in CAP = Linearizability.** This is a very strong consistency guarantee (reads see the most recent write). Weaker consistency models (eventual consistency, monotonic reads) are possible and useful, but they're not what "C" in CAP refers to.

3. **PACELC is a better model.** Daniel Abadi proposed PACELC: during a Partition (P), choose between Availability (A) and Consistency (C); Else (E), without a partition, choose between Latency (L) and Consistency (C). This captures the fact that even without partitions, there's a latency-consistency trade-off in distributed systems.

---

### Practical guidance

In practice, the trade-off is almost always: **how stale can the data be?**

- Financial transactions, distributed locks, leader election: **never stale** → CP
- User profile, product catalog, social feeds: **slightly stale is fine** → AP
- Shopping cart, comments, likes: **eventually consistent is acceptable** → AP

---

## 12. Consistent Hashing

### The story

You have a caching layer with 4 Redis servers. You distribute cache keys across servers using a simple formula: `server = hash(key) % 4`. Works great.

Now you add a 5th server. Suddenly: `hash(key) % 5` gives completely different results than `hash(key) % 4` for almost every key. Virtually every key is now mapped to a different server. Your cache hit rate drops to nearly zero — every request misses the cache and hits the database. This **cache stampede** can bring down your backend.

**Consistent hashing** solves this. It's a technique that minimizes the number of keys that need to be remapped when the number of nodes changes.

---

### How consistent hashing works

Imagine a circle (the "hash ring") from 0 to 360 degrees. Each server is assigned a position on the ring by hashing its name or IP: `server_position = hash(server_name) % 360`.

To find which server stores a given key: hash the key to a position on the ring, then find the nearest server in the clockwise direction.

```
                    0
              ____/____
           /     S4    \
          |      ↑      |
      S3 →|             |← (empty)
          |             |
           \     S1   /
              ────────
                180
           (S2 is somewhere here)
```

When you add a new server (S5), you place it on the ring. Only the keys that fall between S5 and its counterclockwise neighbor need to move. All other keys are unaffected. On average, adding one server to an N-server cluster moves only `1/N` of all keys.

---

### Virtual nodes — solving uneven distribution

With a small number of physical servers, the positions on the ring might be clustered unevenly — one server might be responsible for 40% of the key space and another for 10%. This creates hotspots.

**Virtual nodes:** Instead of each physical server having one position on the ring, each server is assigned many positions (virtual nodes). A server with 3 virtual nodes is assigned positions at `hash(server1_1)`, `hash(server1_2)`, `hash(server1_3)`. The more virtual nodes, the more even the distribution.

In practice (Cassandra, Amazon's Dynamo): each physical server has 100–200 virtual nodes. This distributes load almost perfectly evenly and also makes rebalancing smoother when adding/removing nodes.

---

### Where consistent hashing is used

- **Distributed caches:** Memcached clusters, Redis Cluster — determining which cache node holds a given key
- **Distributed databases:** Cassandra, Dynamo — partitioning data across nodes
- **CDN routing:** Determining which edge server should cache a given URL
- **Load balancing with session affinity:** Routing requests for the same user to the same server

---

## 13. Distributed ID Generation

### The story

You're building a social network. Every post, comment, and like needs a unique ID. On a single server, this is trivial: use an auto-incrementing integer (`1, 2, 3, ...`). The database handles it.

But now you have 10 database shards. If each shard auto-increments independently, you'll have 10 different rows all with ID 1. IDs are no longer globally unique — and you can't safely reference them across tables or services.

You also have a performance concern: if ID generation goes through a single centralized service, that service becomes a bottleneck.

---

### Option 1: UUID (Universally Unique Identifier)

A UUID is a 128-bit number, typically represented as `550e8400-e29b-41d4-a716-446655440000`. Versions 4 (random) generates them from a random number generator.

```
Pros:
  - No coordination needed — any server can generate one independently
  - Collision probability is astronomically low (2^122 possible values)
Cons:
  - 128 bits (16 bytes) vs. 8 bytes for a 64-bit int — 2× storage
  - Random UUIDs are terrible for database indexes because they're random:
    a B-tree index gets fragmented as random IDs are inserted, causing
    poor write performance and cache inefficiency
  - Not sortable by creation time (UUID v4)
  - Not human-readable
```

UUID v7 (2023) addresses many of these issues: it's time-ordered (first bits are a timestamp), making it B-tree friendly and sortable, while remaining globally unique without coordination.

---

### Option 2: Twitter Snowflake IDs

Twitter's Snowflake is the most widely adopted approach for large-scale systems. A Snowflake ID is a 64-bit integer composed of:

```
┌──────────────────────────┬───────────────┬─────────────────┐
│    Timestamp (41 bits)   │ Machine (10b) │ Sequence (12b)  │
│  milliseconds since epoch│  node ID      │  per-ms counter │
└──────────────────────────┴───────────────┴─────────────────┘
```

- **41 bits of timestamp:** milliseconds since a custom epoch. Supports ~69 years before overflow.
- **10 bits of machine ID:** identifies which server generated the ID. Supports up to 1,024 unique ID generator nodes.
- **12 bits of sequence number:** counter within each millisecond on each machine. Supports 4,096 unique IDs per millisecond per machine.

**Total throughput:** 1,024 machines × 4,096 IDs/ms = ~4 million IDs/ms = 4 billion IDs/second. Far more than any practical system needs.

**Why this is clever:**
- IDs are **monotonically increasing** (the timestamp component is always growing), so B-tree indexes stay sorted and efficient
- IDs encode their creation time, so you can extract a timestamp from an ID without a database lookup
- No coordination between generator nodes (each machine just uses its own machine ID)
- 64-bit integer fits efficiently in databases and is humanly readable (though long)

**The clock skew problem:** If a machine's clock jumps backward (NTP sync), you might generate duplicate IDs. Snowflake handles this by refusing to generate IDs until the clock catches up, or by incrementing the sequence number past the conflict.

---

### Option 3: Database auto-increment with sequence tables

Use a database table as a ticket server. Each call to the ticket server returns the next sequential integer. Simple, exactly sequential, but the ticket server becomes a single point of failure and a write bottleneck. Flickr used this approach.

---

## 14. Distributed Transactions & the Saga Pattern

### The story

In a monolithic application with a single database, transactions are easy: `BEGIN; UPDATE accounts SET balance = balance - 100 WHERE id = 1; UPDATE accounts SET balance = balance + 100 WHERE id = 2; COMMIT;` — the database guarantees both updates happen or neither does.

In a microservices architecture, the "transfer $100" operation might span the Account Service (talking to its own database) and the Ledger Service (talking to a different database). There's no single database transaction that spans both. If the Account Service succeeds but the Ledger Service fails, your data is inconsistent.

---

### 2-Phase Commit (2PC)

The classical solution to distributed transactions. A **coordinator** orchestrates two phases:

**Phase 1 — Prepare:** The coordinator asks every participant ("can you commit?"). Each participant locks its resources and replies "yes" or "no."

**Phase 2 — Commit/Rollback:** If all said "yes," the coordinator sends "commit" to all. If any said "no," the coordinator sends "rollback" to all.

```
Pros:
  - Provides atomicity across multiple systems
  - Well-understood, implemented in many databases (PostgreSQL, MySQL)
Cons:
  - Blocking: if the coordinator crashes between Phase 1 and Phase 2,
    all participants are stuck with locked resources indefinitely
  - Slow: two round-trips before the transaction completes
  - Not available in most NoSQL databases
  - Tight coupling: all participants must speak the same protocol
```

2PC works well for a small number of tightly-coupled systems. It doesn't scale to microservices architectures with many independent services.

---

### The Saga Pattern

A Saga is a sequence of local transactions, each of which updates a single service's database. If one step fails, **compensating transactions** are executed to undo the previous steps.

```
Order Saga:
Step 1: Reserve inventory (inventory service) → success
Step 2: Charge credit card (payment service) → success
Step 3: Create shipment (shipping service) → FAILURE

Compensating transactions (run in reverse):
Step 3C: (no action needed — shipment was never created)
Step 2C: Refund credit card (payment service)
Step 1C: Release inventory reservation (inventory service)
```

**The key trade-off:** Sagas provide **eventual consistency**, not strict ACID consistency. Between steps, the system is in an intermediate state. Another transaction running concurrently might see "inventory reserved but no payment yet" — a state that shouldn't persist but does momentarily.

To handle this, Sagas often use **semantic locking**: mark resources as "in progress" so other transactions know to wait or reject.

**Choreography vs. Orchestration:**
- **Choreography:** Each service publishes events and reacts to events from other services. Decoupled, but hard to visualize the overall flow. Works well for simple, linear Sagas.
- **Orchestration:** A central Saga orchestrator tells each service what to do and tracks progress. Easier to reason about and monitor. Slight centralization, but much easier to debug complex multi-step Sagas.

---

## 15. Bloom Filters

### The story

Google was building BigTable, a distributed key-value store. To find a value, you might need to check many disk files. Most disk reads would return "not found" — a waste. The engineering question: is there a way to know, without doing a disk read, that a key *definitely doesn't exist* in a file?

A **Bloom filter** is a probabilistic data structure that answers this question. It can tell you with certainty "this key is NOT in the set" and with high probability "this key IS in the set." It's a space-efficient way to avoid expensive lookups when the answer is almost certainly "no."

---

### How Bloom filters work

A Bloom filter is a bit array of M bits, all initialized to 0. To **add** an element, hash it with K different hash functions and set those K bit positions to 1. To **check** if an element is in the set, hash it with the same K functions and check all K bit positions — if any is 0, the element is definitely not in the set.

```
Add "alice":
  hash1("alice") % M = 3 → set bit 3 to 1
  hash2("alice") % M = 7 → set bit 7 to 1
  hash3("alice") % M = 15 → set bit 15 to 1

Check "bob":
  hash1("bob") % M = 2 → bit 2 is 0 → "bob" is DEFINITELY NOT in the set
  (can stop checking)

Check "charlie":
  hash1("charlie") % M = 3 → bit 3 is 1
  hash2("charlie") % M = 7 → bit 7 is 1
  hash3("charlie") % M = 15 → bit 15 is 1
  → "charlie" is PROBABLY in the set (false positive possible)
```

**False positives:** A Bloom filter can say "probably yes" when the element isn't actually in the set (if its hash positions all happen to be set by other elements). **False negatives are impossible** — if the filter says "definitely no," you can trust it.

The false positive rate is controlled by M (bit array size) and K (number of hash functions). Larger M = lower false positive rate. Optimal K = `(M/n) × ln(2)` where n is the number of elements.

---

### Where Bloom filters are used

- **Database disk reads:** Before reading a disk block to look up a key, check the Bloom filter. If it says "definitely not present," skip the disk read entirely. (HBase, Cassandra, LevelDB, RocksDB all use this.)
- **Duplicate detection:** "Has this URL been crawled before?" A Bloom filter of crawled URLs avoids storing the full URL list in memory.
- **Weak password detection:** "Is this password in the list of common passwords?" Store billions of banned passwords in a Bloom filter.
- **Network routing:** Quickly check if an IP address is in a blocklist.
- **CDN cache:** "Is this URL cached at this edge node?" Before checking the cache store.

---

## 16. Circuit Breaker Pattern

### The story

Imagine your application makes calls to a payment service. The payment service starts responding slowly — every call takes 30 seconds to time out. Your application has a thread pool of 50 threads. All 50 threads are now waiting on payment service calls. New requests can't be handled — your application is hung, even for users who aren't using the payment feature at all. This is called a **cascading failure**, and it happens constantly in distributed systems.

The **circuit breaker** pattern, borrowed from electrical engineering, prevents this. Just as an electrical circuit breaker trips open to prevent a fault from spreading, a software circuit breaker stops calling a failing service before the failure can cascade.

---

### How it works

A circuit breaker wraps every call to an external service and tracks the call history. It has three states:

**Closed (normal):** Calls go through normally. Failures are counted.

**Open (service failing):** If failures exceed a threshold (e.g., 50% failure rate in the last 60 seconds), the circuit breaker "trips open." Future calls immediately return an error without attempting to call the service. This lets threads free up instead of blocking.

**Half-Open (probe state):** After a timeout (e.g., 30 seconds), the circuit breaker allows a single probe request through. If it succeeds, the circuit resets to Closed. If it fails, it stays Open.

```
Closed → (too many failures) → Open → (timeout) → Half-Open
Half-Open → (probe succeeds) → Closed
Half-Open → (probe fails) → Open
```

**Why this helps:**
- Fails fast: callers get an error immediately instead of waiting 30 seconds for a timeout
- Gives the failing service breathing room to recover (no load from the caller)
- Prevents thread pool exhaustion from spreading failure
- Provides a place to define fallback behavior (serve cached data, return a default, degrade gracefully)

Libraries: Netflix Hystrix (legacy), Resilience4j (Java), Polly (.NET), `opossum` (Node.js).

---

## 17. Service Discovery

### The story

In a microservices architecture, your Order Service needs to call the Inventory Service. What IP address and port does it call? In the old world, you'd hardcode `inventory.internal:8080`. But in a cloud-native world, services run on containers that are constantly being created and destroyed, with dynamic IP addresses that change. The Inventory Service might have 10 instances today and 20 tomorrow. Hardcoded addresses break constantly.

**Service discovery** is the mechanism by which services find each other dynamically.

---

### Client-side vs. server-side discovery

**Client-side discovery:** The client queries a service registry (Consul, etcd, Eureka) to get the list of available instances, then picks one using a load balancing algorithm, then calls it directly.

```
Order Service → Query Consul → ["10.0.1.5:8080", "10.0.1.6:8080", "10.0.1.7:8080"]
             → Pick "10.0.1.6:8080" (least connections)
             → Call 10.0.1.6:8080 directly
```

**Server-side discovery:** The client calls a load balancer or API gateway with a service name (`inventory-service`). The load balancer queries the registry and forwards the request.

```
Order Service → Call "inventory-service" at Load Balancer
Load Balancer → Query Consul → Pick instance → Forward
```

**DNS-based discovery:** Use DNS with short TTLs. The service name (`inventory-service.internal`) resolves to the IPs of healthy instances. Simple, works with any client. Downside: DNS caching can cause stale IPs; DNS doesn't understand health checks deeply.

Modern Kubernetes uses a hybrid: CoreDNS for service discovery, combined with kube-proxy for routing to healthy pods.

---

## Part 3 — Classic Design Problems

---

## 18. Design a News Feed (Facebook / Instagram)

### The core question

When you open Facebook, you see posts from 200+ friends, ordered by relevance. How does the system know what to show you? How does it update in near-real-time when a friend posts? At Facebook scale (3 billion users), how does this work efficiently?

The central trade-off in feed systems is **fan-out on write** vs. **fan-out on read**.

---

### Fan-out on write (push model)

When Alice posts a photo, the system immediately pushes that post into the news feed cache of *every one of Alice's followers* — at write time.

```
Alice posts → Background job → For each of Alice's N followers:
                                 write post_id into follower's feed cache
```

**Reading the feed becomes trivial:** User's feed = just read their pre-computed feed cache.

**The problem: celebrity problem.** If Alice has 10 million followers, posting one photo triggers 10 million cache writes. That's a write amplification problem — one user action fans out to millions of operations. At Twitter scale, a single Beyoncé tweet could require 10 million writes in a few seconds.

**When it works:** For users with a moderate number of followers (say, < 10,000), fan-out on write is efficient and gives sub-millisecond feed reads.

---

### Fan-out on read (pull model)

When a user opens the app, the system fetches recent posts from all the accounts they follow — at read time.

```
User opens feed → Fetch list of N accounts they follow
               → For each account, fetch their recent posts
               → Merge and rank the results
               → Return the final feed
```

**The problem: reading the feed is expensive.** If a user follows 500 accounts, reading the feed requires 500 database queries (or one very large query), which must be merged and ranked. At 1 billion daily opens of the feed, this is a massive read amplification.

**When it works:** For celebrities with millions of followers, fan-out on read is preferred because the write cost is prohibitive.

---

### The hybrid approach (what Instagram/Twitter actually use)

Real systems use a hybrid:

1. **Regular users (followers < threshold):** Fan-out on write. Their posts are pushed into followers' feed caches immediately.

2. **Celebrities (followers > threshold):** No pre-computation. Their posts are fetched at read time (fan-out on read).

3. **At read time:** Merge the pre-computed feed (from regular users you follow) with live-fetched posts from celebrities you follow. Rank, deduplicate, and return.

This hybrid makes writes efficient (no 10-million write explosions) while keeping reads efficient (the live-fetch portion is small — you probably follow only a few celebrities).

---

### Feed ranking

Showing posts in strict reverse-chronological order is simple but suboptimal — you might show a post you'd find boring before a post you'd love. **Feed ranking** uses machine learning to score each post by predicted engagement.

Signals used in ranking:
- Recency (newer = higher baseline score)
- Relationship strength (posts from your frequent contacts score higher)
- Post engagement (posts with many likes/comments score higher)
- Content type preference (you engage more with videos than text)
- User session context (morning scroll vs. evening scroll behavior differs)

---

### Storage

- **Post data:** Store in a database sharded by user_id. Posts are immutable after creation (can only be deleted, not edited in most systems).
- **Social graph (who follows whom):** Can be very large. Often stored in a graph database or a purpose-built system (Facebook TAO). Key operations: "get all followers of user X" and "get all accounts user X follows."
- **Feed cache:** Redis sorted sets, keyed by user_id. Sorted by timestamp or ranking score. Pre-computed for regular users. TTL-based expiration (feeds older than N days are dropped from cache).

---

## 19. Design a Chat System (WhatsApp / Slack)

### The core question

Chat systems have requirements that are different from most other systems: messages must be delivered in order, delivery must be reliable (no dropped messages), and the system must handle billions of persistent connections.

---

### Protocol choice: WebSockets vs. polling

**Short polling:** Client asks the server every N seconds "do I have new messages?" Wastes bandwidth and server resources. Noticeable latency (up to N seconds).

**Long polling:** Client asks the server "do I have messages?" The server holds the connection open until a message arrives (or a timeout), then responds. Better latency. But each connection holds a server thread, limiting scalability.

**WebSockets:** A persistent, bidirectional connection. After an HTTP upgrade handshake, both client and server can send messages at any time. Low latency (server pushes to client immediately), low overhead (no HTTP headers on every message). The standard choice for real-time chat.

**SSE (Server-Sent Events):** One-way (server → client only). Doesn't work for chat because the client needs to send messages.

---

### The connection management problem

For WhatsApp with 500 million DAU and average session of a few hours, there are potentially **hundreds of millions of concurrent WebSocket connections** at any moment. A single server can handle ~100,000 concurrent WebSocket connections. So you need thousands of servers just to maintain connections.

**The architecture:**
- **Chat servers:** Maintain WebSocket connections. When server A receives a message from Alice, it needs to deliver it to Bob, who is connected to server B. How does server A find server B?
- **Presence service:** Tracks which chat server each user is connected to (stored in Redis or ZooKeeper).
- **Message routing:** Server A looks up Bob's chat server in the presence service, then forwards the message to server B, which pushes it to Bob's WebSocket.

---

### Message ordering and delivery guarantees

In a distributed chat system, messages can arrive at the server out of order (network jitter). Clients must display messages in the correct order.

**Sequence numbers:** Each conversation has a monotonically increasing sequence number. Messages are assigned sequence numbers at the server. Clients display messages sorted by sequence number, requesting any gaps they detect.

**Delivery receipts:**
- **Sent:** Message received by the server
- **Delivered:** Message delivered to recipient's device (device ACKed reception)
- **Read:** Recipient opened and read the message (read receipt event sent back)

**Offline delivery:** If Bob is offline when Alice sends a message, the message is stored on the server. When Bob reconnects, the server sends all undelivered messages (identified by the last sequence number Bob acknowledged).

---

### Group messages

A group with 500 members. When Alice sends a message, it must be delivered to 499 other members. Fan-out options:

- **Fan-out at write time:** Create 499 delivery records when the message is sent. Works for small groups.
- **Fan-out at read time:** Store the message once; when Bob opens the group, fetch unread messages from the message log. Efficient for large groups, but reading is more complex.
- **Hybrid:** Fan-out to a queue per member, consumed by their chat server at delivery time.

---

### Storage

- **Messages:** Immutable once sent (no editing in traditional chat, though newer systems allow it). Append-only log per conversation. Cassandra is well-suited (write-heavy, high volume, key-value access by conversation_id + timestamp).
- **User metadata (contacts, group membership):** Relational or key-value.
- **Media (photos, videos):** Blob storage (S3-like). Message contains a reference to the blob, not the blob itself.
- **Message search (Slack):** Elasticsearch or similar inverted index for searching message history.

---

## 20. Design a Ride-Sharing System (Uber)

### The core question

Millions of riders request rides. Millions of drivers are moving around cities. The system must match nearby drivers to riders in seconds. It must track all driver locations in real-time and calculate ETAs accurately.

---

### Location tracking

Every active driver reports their GPS location every **4 seconds**. With 1 million active drivers:
```
1,000,000 drivers × 1 update/4 seconds = 250,000 location writes/second
```

Each update: driver_id, lat, lng, timestamp, heading, speed. About 50 bytes. That's 12.5 MB/second of location data continuously flowing in. This is a write-heavy workload.

**Storage for current location:** Geospatial index in Redis (using Redis GEO commands, which use a geohash under the hood). Redis GEO lets you query "all drivers within 5 km of [lat, lng]" efficiently.

**Historical location storage:** For auditing, trip replay, and ML training. Write to a time-series database (InfluxDB, TimescaleDB) or a data warehouse (BigQuery). Much higher volume, lower read frequency.

---

### Geospatial search — Geohashing

When a rider requests a ride at (lat, lng), the system needs all drivers within 5 km. Running a distance calculation against every driver in the world is O(N) — too slow.

**Geohash** is a technique that encodes a latitude/longitude into a short string, such that nearby locations share a common prefix.

```
New York City: 40.7128° N, 74.0060° W
Geohash: dr5r7p (6-character geohash covers ~1.2 km × 0.6 km)
```

To find drivers near a rider: compute the rider's geohash, then look up all drivers in the same geohash cell and the 8 neighboring cells. This converts a geospatial proximity search into a key prefix lookup — fast and scalable.

**Redis GEO** does this automatically — `GEOSEARCH` returns all elements within a given radius.

---

### Driver-rider matching

The matching algorithm must find the optimal driver for a rider, considering:
- Distance (closest available driver)
- ETA (accounting for traffic, not just straight-line distance)
- Driver type (UberX, Uber Black, etc.)
- Driver rating / acceptance rate

Naive approach: find all drivers within N km, compute ETAs for each, rank, and offer to the best match. If the driver declines, try the next one.

**Surge pricing:** When demand exceeds supply in a geographic area, prices increase. This is both an incentive for more drivers to move to the area and a demand reduction mechanism for price-sensitive riders. Calculated by comparing supply (available drivers in a geohash cell) vs. demand (ride requests in that cell) in rolling time windows.

---

### System components

```
┌──────────┐          ┌───────────────┐          ┌────────────────┐
│  Driver  │ ──GPS──► │ Location Svc  │──Redis──► │  Matching Svc  │
│   App    │          │ (write heavy) │          │ (geosearch)    │
└──────────┘          └───────────────┘          └───────┬────────┘
                                                          │ match
┌──────────┐          ┌───────────────┐                  │
│  Rider   │──request─►  Ride Svc     │◄─────────────────┘
│   App    │          │ (PostgreSQL)  │
└──────────┘          └───────────────┘
```

**ETA calculation:** Uber uses a custom mapping and routing engine (not just Google Maps). Traffic data is collected from driver GPS traces and fused with map data.

---

## 21. Design a Web Crawler

### The core question

A web crawler systematically downloads and indexes web pages, starting from a set of seed URLs, following links to discover new pages. Google's crawler (Googlebot) discovers billions of pages.

---

### The core loop

```
URL Frontier (queue of URLs to crawl)
      │
      ▼
  Fetcher (download the page)
      │
      ▼
  Parser (extract links, text content)
      │
   ┌──┴──────────────────────┐
   │                          │
   ▼                          ▼
New URLs (add to frontier)  Indexer (store for search)
```

---

### Key challenges

**Deduplication:** The web has enormous amounts of duplicate content (mirrors, reprints, syndicated articles). Crawling the same page twice wastes resources.
- URL-level dedup: use a Bloom filter or distributed set (Redis SET) to track seen URLs
- Content-level dedup: hash the page content (MD5, SimHash); skip pages whose hash matches a known page. SimHash is better for near-duplicate detection.

**Politeness:** You can't crawl the same server at maximum speed — you'd overwhelm it. Respect `robots.txt` (a file web servers publish to specify crawling rules) and impose per-domain rate limits (e.g., max 1 request/second to a given domain).

**The URL Frontier at scale:** A naive queue of URLs quickly hits memory limits when you have billions of URLs. Prioritize URLs: news sites and highly-linked pages should be re-crawled frequently; obscure pages rarely. Use a priority queue where priority is based on PageRank, freshness signals, and domain authority.

**Trap avoidance:**
- **Infinite loops:** Dynamic pages that generate infinite URLs (`/calendar?date=2025-01-01`, `/calendar?date=2025-01-02`, ...). Canonicalize URLs and limit URL length.
- **Spider traps:** Pages that link back to themselves or generate unique URLs to trap crawlers.
- **Max depth:** Limit how deep a crawler follows links from the seed.

**Distributed crawl coordination:** Multiple crawler nodes must coordinate which URLs are being fetched to avoid redundant work. Consistent hashing can assign URL domains to specific crawler nodes.

---

## 22. Design Search Autocomplete / Typeahead

### The core question

As you type "how to" in Google Search, suggestions appear before you finish typing. Each keystroke triggers a query. Latency must be under 100 ms or the suggestions appear to lag. With billions of searches per day, the query volume is enormous.

---

### Data model — the Trie

The natural data structure for prefix-based search is the **Trie** (prefix tree).

```
Each node represents a character. The path from root to a node
spells a prefix. Leaf nodes (or nodes with a count) represent
complete search terms.

         root
        /    \
       h      w
      /         \
     o            h
    / \             \
   w   t             a
   |   |             |
   '   o             t
       |
       '
```

`hot`, `how`, `what` stored in this trie. To find all completions for "ho": traverse to node `o` under `h`, then enumerate all descendants.

**Augmented Trie:** Store the top-K most popular completions at each node. When you reach the "ho" node, it immediately returns ["how", "hotel", "home", "holiday", ...] without traversing the entire subtree. This makes read queries O(prefix_length) instead of O(tree_size).

**Scale problem:** A trie for all of Google's query history doesn't fit on one machine. Distributed trie: shard by prefix (all queries starting with 'a'-'m' on shard 1, 'n'-'z' on shard 2). Or store the trie in Redis with structured keys.

---

### Real-time updates vs. batch computation

Search trends change constantly ("taylor swift eras tour" spikes when she announces tour dates). The trie must be updated.

**Batch updates:** Recompute the trie from the last N days of query logs every hour. Simple and robust. Suggestions are slightly stale but this is acceptable for most terms.

**Real-time updates:** Stream query events to a processing pipeline (Kafka → Spark Streaming / Flink). Update trie nodes in near real-time. Complex but provides fresh suggestions for breaking trends.

Hybrid: Use batch computation as the foundation, with a small real-time layer that overrides suggestions for trending topics.

---

### Personalization

Google's autocomplete includes personalization: "how to" might suggest "how to cook pasta" for a home chef and "how to write a unit test" for a developer. This requires maintaining per-user query history and blending personal suggestions with global ones — a significant additional engineering challenge.

---

## 23. Design a Notification System

### The core question

When Alice comments on Bob's photo, Bob gets a push notification on his phone, a badge on the web app, and an email summary. The notification system must deliver alerts across multiple channels, at scale, reliably, without duplicates.

---

### Channels and their trade-offs

**Push notifications (mobile):** Delivered via platform-specific services (APNs for iOS, FCM for Android). Fast, works when the app is closed. Delivery is not guaranteed — if the device is offline, APNs/FCM attempts delivery for up to a few days, then drops it.

**SMS:** High delivery reliability. Works on any phone, even without internet. Expensive per message. Reserved for critical alerts (OTP codes, security alerts).

**Email:** High deliverability, no real-time requirement. Suitable for summaries and non-urgent notifications. Email infrastructure (SMTP, spam filtering, open tracking) is complex — use a managed service (SendGrid, Mailgun, SES).

**In-app notification (inbox):** A notification stored in a database, shown when the user opens the app. Always delivered (eventually). No dependency on external services.

---

### Architecture

```
Event source (comment, like, follow)
       │
       ▼
Notification Service
  - Fetch user's notification preferences
  - Determine which channels to use
  - Render notification templates
       │
  ┌────┴────┬────────┬─────────┐
  ▼         ▼        ▼         ▼
Push      Email     SMS      In-app
Queue     Queue     Queue     DB
  │         │        │
  ▼         ▼        ▼
APNs/FCM  SendGrid  Twilio
```

**Use queues for each channel:** Different channels have very different throughput, latency, and reliability characteristics. A queue between the notification service and each channel provider:
- Decouples the notification service from the channel provider's availability
- Allows per-channel rate limiting (you don't want to flood the email provider)
- Enables retry on delivery failure

---

### Deduplication

Under failure and retry scenarios, the same notification might be generated twice. Notifications must be idempotent. Each notification gets a unique ID; the delivery system checks if a notification with that ID has already been delivered before sending.

**Notification fatigue:** Sending too many notifications causes users to disable them entirely. Implement **notification throttling**: coalesce multiple notifications of the same type within a time window ("Alice, Bob, and 12 others liked your photo" instead of 14 separate notifications).

---

## 24. Design Google Drive / Dropbox

### The core question

Users store files in the cloud and sync them across devices. Any edit on one device should appear on all others in near real-time. Files range from 1 KB text files to 100 GB videos.

---

### Chunking — the key insight

Instead of uploading an entire file as one blob, split it into **fixed-size chunks** (typically 4 MB).

**Why chunking is essential:**
- **Resume interrupted uploads:** If a 10 GB video upload is interrupted at 9 GB, only the last chunk needs to be re-uploaded, not the entire file.
- **Efficient sync:** If you edit a 100 MB Photoshop file, only the changed chunks need to be re-uploaded (maybe 2–3 chunks instead of the whole file).
- **Deduplication:** If two users upload the same file (or even two files that share a section), identical chunks are stored once. The deduplication rate at Dropbox scale is significant — they estimated massive storage savings from this.

```
File: large_video.mp4 (400 MB)
Chunks: [chunk_1, chunk_2, ..., chunk_100] each 4 MB
Each chunk is hashed (SHA-256); hash is the chunk's identity

Upload:
  - For each chunk, check if server already has hash
  - Upload only chunks the server doesn't have
  - Store metadata: filename → [chunk_hash_1, chunk_hash_2, ..., chunk_hash_100]
```

---

### Sync protocol

When a file is modified:
1. **Detect change:** File system watcher (inotify on Linux, FSEvents on Mac, ReadDirectoryChangesW on Windows) detects which files changed.
2. **Chunk and hash:** Re-chunk the modified file; compute hashes for each chunk.
3. **Delta detection:** Compare chunk hashes with the last-synced state. Only changed chunks need to be uploaded.
4. **Upload:** Upload only the changed chunks.
5. **Metadata update:** Update the server-side file tree with new chunk hashes.
6. **Notify other devices:** Server pushes a notification to other clients (WebSocket or long poll). Clients download the changed chunks.

**Conflict resolution:** If Alice and Bob both edit the same file offline and sync simultaneously, you have a conflict. Dropbox creates a "conflicted copy" for one of the changes. More sophisticated systems (Google Docs) use CRDTs (Conflict-free Replicated Data Types) for real-time collaborative editing.

---

### Storage tiers

- **Hot storage (S3 Standard):** Recently accessed files. Fast access, higher cost.
- **Warm storage (S3 Infrequent Access):** Files not accessed in 30 days. Lower cost, slightly higher retrieval latency.
- **Cold storage (S3 Glacier):** Files not accessed in 90+ days. Minimal cost, retrieval takes minutes.

Automatically tier files based on access patterns. This dramatically reduces storage costs for the long tail of files that users never access again.

---

## 25. Design a Distributed Job Scheduler

### The core question

Your system needs to run millions of recurring jobs: send billing emails at the 1st of each month, expire cached values every 5 minutes, generate nightly reports at 2 AM. Jobs must run exactly once (no duplicates), at approximately the right time, with retry on failure. The scheduler itself must be fault-tolerant.

---

### The fundamental challenge: exactly-once execution

It's easy to build a scheduler that runs jobs at-least-once or at-most-once. Exactly-once is hard because:
- If the scheduler crashes after dispatching a job but before marking it done, the job will be re-dispatched on recovery → duplicate execution
- If the scheduler dispatches a job but never gets a confirmation, it doesn't know whether to retry → might miss execution

The practical solution: **design jobs to be idempotent**. If a job runs twice, the second execution has no additional effect. This converts "at-least-once delivery" (which is easy to build) into effective "exactly-once semantics" at the application level.

---

### Architecture

**Job metadata store (PostgreSQL):** Stores job definitions:
```sql
jobs (
  id           UUID PRIMARY KEY,
  name         TEXT,
  cron_expr    TEXT,          -- "0 2 * * *" (2 AM daily)
  next_run_at  TIMESTAMP,
  status       ENUM('pending', 'running', 'success', 'failed'),
  last_run_at  TIMESTAMP,
  retry_count  INT
)
```

**Scheduler (leader election):** Multiple scheduler nodes run, but only one is the active leader (elected via ZooKeeper, etcd, or a DB lock). The leader polls the database for jobs due to run, marks them as "running" (with a distributed lock), and dispatches them to a work queue.

**Work queue (Kafka or SQS):** Dispatched jobs are placed on a queue. Worker nodes pick them up and execute them.

**Workers:** Stateless nodes that pull jobs from the queue, execute them, and report success/failure back to the job store.

**Heartbeating:** While executing, a worker sends periodic heartbeats to the scheduler. If a heartbeat is missed for > timeout period, the scheduler assumes the worker died and re-dispatches the job.

---

### Delay queues

For jobs scheduled far in the future (send an email 7 days after signup), storing them in a Kafka topic and scanning the entire topic is inefficient. Use a **delay queue**:
- Jobs are stored in a sorted set (Redis ZADD, sorted by execution timestamp)
- A periodic process scans for jobs due in the next N seconds and moves them to the execution queue

---

## 26. Design a Payment System

### The story

A payment is the most trust-sensitive operation in any commercial system. When a user clicks "Pay," several things must happen atomically:
- Debit the buyer's account
- Credit the merchant's account
- Charge the payment card through the card network
- Record the transaction in a ledger

Any failure in the middle — buyer debited but merchant not credited, or card charged but order not confirmed — is catastrophic. The core requirements are: **reliability, exactly-once processing, durability, and auditability**.

---

### Idempotency keys — the most important concept

Every write operation in a payment system must be idempotent. The caller generates a unique **idempotency key** and includes it in the request. The server stores the response associated with that key. On retry, the server returns the stored response instead of processing again.

```
POST /payments
X-Idempotency-Key: 7f8d9e2a-1234-...

{
  "amount": 9999,
  "currency": "USD",
  "card_token": "tok_abc123",
  "order_id": "ord_xyz456"
}
```

If the network times out and the client retries, the server sees the same idempotency key and returns the original response — whether the payment succeeded or failed the first time. The card is never charged twice.

---

### The ledger

A financial ledger is a **double-entry bookkeeping system**: every transaction has at least two entries (debit one account, credit another) and the sum of all entries must always equal zero. The ledger is **append-only** — entries are never deleted or updated, only new entries are added (corrections are made with offsetting entries).

```
Entry: Transfer $100 from Alice to Bob

Debit:  Alice's account   -$100  (transaction_id: T1, created_at: ...)
Credit: Bob's account     +$100  (transaction_id: T1, created_at: ...)

Sum of T1 entries = $0 ✓
```

Immutability of the ledger is enforced at the database level: use `INSERT`-only tables with no `UPDATE` or `DELETE`. Audit trails are derived by reading the ledger history.

---

### Handling third-party card networks

When charging a credit card, you call an external card network (Visa, Mastercard via your payment processor like Stripe or Braintree). This external call can fail in many ways: timeout (did the charge go through? unknown), network error, or explicit decline.

**The reconciliation process:** Regardless of what your records say, the payment processor has the ground truth. Run a **reconciliation job** daily (or more frequently) that compares your transaction records to the processor's statement. Any discrepancy (a charge in your records but not in the processor's, or vice versa) is flagged for manual review.

---

### Idempotency in payment systems: why it's hard

The tricky case: your payment service calls the card processor, the charge goes through, but the network drops the response before you receive it. You don't know if the charge succeeded. You must not retry (it would double-charge), but you must not give up (the merchant would not be paid).

Solution: **asynchronous confirmation**. Mark the payment as "pending." Query the processor's API or wait for a webhook confirmation. Only mark the payment "complete" when you have a confirmed success from the processor. If no confirmation arrives within N minutes, reconcile against the processor's records.

---

## 27. Design a Live Streaming Platform (Twitch)

### The core question

A streamer broadcasts video live. Millions of viewers watch, all starting at different times and on different network conditions. Viewers should see the stream with minimal delay and be able to chat in real time.

---

### The streaming pipeline

```
Streamer's OBS/Encoder
    │  RTMP (push)
    ▼
Ingest Server (closest to streamer)
    │  Transcode & package
    ▼
Media Server (repackage into HLS/DASH segments)
    │  Push segments to CDN
    ▼
CDN Edge Nodes (globally distributed)
    │  HLS pull
    ▼
Viewer's Player
```

**Protocols:**
- **RTMP (Real-Time Messaging Protocol):** The streamer's encoder (OBS, Streamlabs) pushes a video stream to the ingest server via RTMP. TCP-based, so reliable but has higher latency. Industry standard for contribution (streamer → platform).
- **HLS (HTTP Live Streaming):** The platform chops the live video into small segments (2–6 seconds each) and serves them over standard HTTP. Viewers' players request the next segment as they finish the current one. Works with standard CDNs. Has inherent latency (the player buffers a few segments for playback smoothness) of 15–30 seconds by default. **Low Latency HLS** (LLHLS, 2019) reduces this to 2–5 seconds.
- **DASH (Dynamic Adaptive Streaming over HTTP):** Similar to HLS, developed by MPEG. Not as widely supported for live as HLS.

---

### Adaptive bitrate streaming (ABR)

Viewers have different network speeds. Rather than one video quality, the platform encodes the stream at multiple bitrates (360p, 720p, 1080p, 1080p60). The player monitors download speed and automatically switches to a higher or lower bitrate to avoid buffering.

```
Transcode server receives 1080p60 RTMP stream
Produces:
  - 1080p60 at 6 Mbps
  - 1080p at 4 Mbps
  - 720p60 at 3 Mbps
  - 720p at 2 Mbps
  - 480p at 1 Mbps
  - 360p at 500 Kbps
```

Each segment at each bitrate is pushed to the CDN. The player chooses the highest quality that its connection can sustain.

---

### Chat at scale

A popular Twitch streamer might have 100,000 concurrent viewers all sending chat messages. The chat system is:
- Websocket connections from viewers to chat servers
- Chat servers publish messages to a pub/sub system (Kafka, or Twitch's internal system)
- Chat servers subscribe to channels and push messages to connected viewers
- Rate limiting on chat messages (viewer must wait N seconds between messages)
- Moderator tools (bots, keyword filters, subscriber-only mode)

The chat is more like a broadcast room (one producer, many consumers) than traditional 1:1 chat.

---

## 28. Design a Leaderboard / Top-K System

### The core question

Design a leaderboard that shows the top 100 players by score in a game, updated in near real-time, for millions of players.

---

### The trivial solution and why it fails

```sql
SELECT user_id, score FROM scores ORDER BY score DESC LIMIT 100;
```

This full table scan is O(N) where N is the total number of players. With 100 million players, this query takes seconds and maxes out the database. Running it on every page load is not feasible.

---

### Redis Sorted Sets — the elegant solution

Redis has a native **Sorted Set** data type (ZSET) that stores members with associated scores, kept sorted by score. Operations:
- `ZADD leaderboard 9500 user_123` → add/update a user's score
- `ZREVRANK leaderboard user_123` → user's rank (0-indexed, best score = rank 0)
- `ZREVRANGE leaderboard 0 99 WITHSCORES` → top 100 with scores

**Time complexity:**
- ZADD: O(log N)
- ZREVRANK: O(log N)
- ZREVRANGE: O(log N + K) where K = returned elements

With 100 million players, `log(100,000,000) ≈ 27` operations — effectively constant time. Getting the top 100 is nearly instant.

**Memory:** Each entry in a sorted set is ~60–80 bytes. 100 million entries × 80 bytes = **8 GB**. Fits comfortably in a single Redis node; can be sharded if needed.

---

### Approximate top-K for very high scale

For systems like "top trending songs globally right now" where the full dataset is too large for Redis and exact counts aren't required, use **Count-Min Sketch** combined with a heap.

**Count-Min Sketch:** A probabilistic data structure (similar in spirit to Bloom filters) that counts item frequencies approximately, using a 2D array of counters and multiple hash functions. Space-efficient — stores approximate counts for billions of items in megabytes of memory.

**Heavy Hitters algorithm:** Use a Count-Min Sketch to maintain approximate counts. Keep a min-heap of the current top-K items. On each event:
1. Increment the sketch counter for the item
2. If the item's approximate count exceeds the minimum in the heap, add it to (or update) the heap

This gives you an approximate top-K with bounded memory and O(1) amortized updates.

---

### Time-windowed leaderboards

"Top players of this week" requires not just the current score but the score within a time window. Approaches:

**Separate leaderboard per window:** Maintain a daily score and a weekly score. On the first request of a new day/week, create a fresh leaderboard. Simple but requires periodic snapshot and reset.

**Event-sourced leaderboard:** Store all score events with timestamps. A leaderboard for any time window is a query over events in that window. Accurate but requires efficient aggregation (Flink, Spark Streaming, or a time-series DB).

**Decaying scores:** Score = sum of events where recent events count more. Use exponential decay. Naturally produces "trending" leaderboards without explicit windows.

---

## Putting It All Together

The concepts in this guide don't exist in isolation — they compose. A typical large-scale system uses:
- **Horizontal scaling** for stateless API servers
- **Consistent hashing** to distribute across a cache or database cluster
- **Read replicas** to scale database reads
- **Redis** for caching, rate limiting, leaderboards, and presence tracking
- **Kafka** for async processing and event streaming
- **Bloom filters** inside databases to skip unnecessary disk reads
- **Circuit breakers** to prevent cascading failures between services
- **Snowflake IDs** for globally unique, time-sortable identifiers
- **CDN** for static assets and media

The skill is not knowing each one in isolation — it's knowing when each one is the right tool for the specific bottleneck in front of you. The mental model: start from the requirements (read-heavy? write-heavy? latency-critical? consistency-critical?), estimate the scale (envelope estimation), identify the bottleneck, and reach for the appropriate building block.

A senior engineer's value in system design is not memorizing architectures — it's **reasoning from first principles** about which constraints matter and which trade-offs are acceptable for the specific problem at hand.

---

*Last updated: June 2026*
