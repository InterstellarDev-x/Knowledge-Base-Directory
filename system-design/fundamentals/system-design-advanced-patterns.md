# System Design: Advanced Patterns
### CDN · API Gateway · Event Sourcing · MVCC · Microservices

> **How to use this guide:** This file covers concepts that appear as *sub-components* in almost every large-scale design. CDN and API Gateway appear in nearly every internet-facing system. Event Sourcing and CQRS appear whenever auditability or complex read models matter. MVCC is the reason your relational database doesn't grind to a halt. Microservices vs. Monolith is the architectural decision that shapes everything else.

> This file is a companion to `system-design-concepts.md` (core building blocks + classic problems) and `system-design-classic-problems.md` (6 advanced design problems).

---

## Table of Contents

- [1. CDN — Content Delivery Networks](#1-cdn--content-delivery-networks)
- [2. Proxies & API Gateway](#2-proxies--api-gateway)
- [3. Event Sourcing & CQRS](#3-event-sourcing--cqrs)
- [4. MVCC — Multi-Version Concurrency Control](#4-mvcc--multi-version-concurrency-control)
- [5. Microservices vs. Monolith](#5-microservices-vs-monolith)

---

## 1. CDN — Content Delivery Networks

### The story

In 1995, the early web was simple: a server in California served pages to users in California. Then users in Germany started showing up. A request from Munich to San Francisco takes roughly 150 ms just for the round-trip light travel time, before any processing. Serve a page that makes 20 resource requests (CSS, JS, images), and that's 3 seconds of pure network time — before your server even responds.

The solution, pioneered by Akamai in 1998, was to build a network of servers distributed across the globe — in data centers in every major city. Instead of serving everyone from California, you put copies of your content "at the edge," close to users. A user in Munich now gets content from a server in Frankfurt, 5 ms away instead of 150 ms.

This is a **Content Delivery Network (CDN)**: a geographically distributed network of edge servers that cache and serve content from locations close to users.

---

### How a CDN request works

Without a CDN:
```
User (Munich) ──────────────────────────────────► Origin Server (California)
              ◄────────────────────────────────── 300ms round-trip
```

With a CDN, first request (cache miss):
```
User (Munich) ──► CDN Edge (Frankfurt) ──► Origin Server (California)
              ◄── CDN Edge caches response ◄──
              ◄── served from Frankfurt ───── ~10ms for subsequent requests
```

With a CDN, subsequent requests (cache hit):
```
User (Munich) ──► CDN Edge (Frankfurt)
              ◄── served from cache ──── ~5ms
```

The CDN edge node acts as a **reverse proxy cache**. The origin server only sees the first request for each unique URL. Every other request is served directly from the edge cache.

---

### PoPs — Points of Presence

CDN infrastructure is organized into **PoPs (Points of Presence)** — data centers placed in major internet exchange points (IXPs) where ISP networks interconnect. Major CDNs (Cloudflare, Akamai, Fastly) have 200–300+ PoPs worldwide.

When a user makes a DNS request for `static.yourapp.com`, the CDN's DNS system returns the IP of the nearest PoP, using:
- **GeoDNS:** Return different IPs based on the user's geographic location
- **Anycast:** All PoPs share the same IP address; BGP routing automatically sends packets to the nearest one. Cloudflare uses Anycast — every Cloudflare PoP is `1.1.1.1`.

---

### What a CDN caches

**Static assets (always cache):**
- Images, videos, audio
- CSS, JavaScript bundles
- Fonts
- Static HTML pages

These change infrequently and are identical for all users. Cache them with long TTLs (days to months).

**Immutable assets (cache forever):** Modern build pipelines include a content hash in filenames (`app.3f2a9c.js`). If the file changes, the filename changes — the old URL is gone. These can be cached with `Cache-Control: max-age=31536000, immutable` (1 year). You never need to invalidate them because a new deployment creates new URLs.

**Dynamic content (depends on use case):**
- API responses that are the same for all users but change periodically (product catalog, public feed) — cache with a short TTL (30–60 seconds)
- Personalized API responses (`/api/user/123/feed`) — **do not cache** at the CDN level (or use a private cache directive). Every user sees different data; caching it at the CDN risks serving one user's data to another.

---

### Cache-Control headers — the contract between server and CDN

The origin server tells the CDN how to cache a response via HTTP headers.

```
Cache-Control: public, max-age=86400
```
- `public` → can be cached by CDN (and browser)
- `max-age=86400` → cache for 86,400 seconds (1 day)

```
Cache-Control: private, no-store
```
- `private` → only browser can cache, not CDN (user-specific data)
- `no-store` → don't cache anywhere

```
Cache-Control: public, max-age=0, s-maxage=3600
```
- `max-age=0` → browser doesn't cache
- `s-maxage=3600` → CDN (shared cache) caches for 1 hour
- Useful for content you want CDN to cache but always re-validate in the browser

**ETag / If-None-Match (conditional requests):**
```
Server sends: ETag: "abc123"
Client sends on next request: If-None-Match: "abc123"
Server responds: 304 Not Modified (if unchanged) — no body sent, saves bandwidth
```

---

### Origin pull vs. origin push

**Origin pull (most common):** The CDN fetches content from the origin server on the first request (cache miss). No pre-configuration needed. Content is cached lazily as users request it. The downside: the first user to request a newly deployed asset waits for the origin round-trip.

**Origin push:** You proactively push content to CDN edge nodes before users request it. Used for large media (a movie release where you know millions will request it at premiere time) or when you can't tolerate the first-request latency.

---

### CDN cache invalidation

Cache invalidation is hard even with a CDN. When you deploy new code and want the CDN to serve the updated CSS file, you have options:

**URL versioning (best):** Change the filename: `app.v1.css` → `app.v2.css`. Old requests serve from cache; new requests hit the origin. No invalidation needed. This is why modern build tools append content hashes.

**Cache purge API:** Every CDN exposes an API to explicitly purge specific URLs or path patterns. `POST /cache/purge {"url": "https://yourapp.com/api/products"}`. Instant but must be triggered on every deployment.

**Short TTL:** Set `max-age=60` for content that changes frequently. The CDN serves stale content for at most 60 seconds. Simple but increases origin load.

---

### CDN for video (a special case)

Video streaming over CDN uses a specialized pattern. The video is broken into small segments (HLS/DASH). Each segment is a separate cached object. The CDN caches popular segments at the edge.

For live streaming, the latest segments aren't yet cached anywhere — they must always be fetched from origin. CDNs handle this with **streaming-aware caching** that pre-warms edge caches for popular live streams.

**Edge computing (Cloudflare Workers, Lambda@Edge):** Modern CDNs can run code at the edge. Instead of routing a request back to the origin for personalization, a small function at the edge can modify the request/response on the fly (add auth, personalize content, A/B test). This blurs the line between "CDN" and "distributed compute."

---

### When to use a CDN

**Use for:**
- Any static assets (always)
- Video, large media (bandwidth cost savings alone justify it)
- Global user base (latency reduction is the primary value)
- DDoS protection (the CDN absorbs traffic before it reaches your origin)

**Don't use for:**
- Highly personalized responses (low cache hit rate, complexity not worth it)
- Internal services with no global users
- Extremely dynamic data with no reasonable TTL

---

## 2. Proxies & API Gateway

### The story

When you browse the web from a corporate office, your request might first go to a corporate proxy server before reaching the internet. The proxy checks if the destination is allowed, logs the request, and forwards it. The website sees the proxy's IP, not yours.

When a user's request reaches your datacenter, it first hits a reverse proxy (Nginx) before reaching your application servers. The reverse proxy handles SSL, forwards the request to the right backend, and caches common responses.

And when a mobile app calls your microservices, all requests first hit an API gateway that handles authentication, rate limiting, routing, and observability.

These are three related but distinct concepts: forward proxy, reverse proxy, and API gateway. Understanding each is important because they appear in almost every system design.

---

### Forward proxy

A forward proxy sits between the **client and the internet**, acting on behalf of the client.

```
Client ──► Forward Proxy ──► Internet (servers)
```

The server sees the proxy's IP, not the client's. The client explicitly configures the proxy (or the network routes through it).

**Use cases:**
- **Corporate firewalls:** Filter which websites employees can access. Log all web traffic for compliance.
- **Privacy / anonymization:** The destination server can't see the client's real IP (this is how VPNs work at the network level).
- **Caching:** A company's forward proxy caches commonly fetched content (OS updates, CDN assets) so they're not re-downloaded across the network for every employee.
- **Access control:** Allow employees to access internal services only through an authenticated proxy.

---

### Reverse proxy

A reverse proxy sits between the **internet and your backend servers**, acting on behalf of the server.

```
Internet (clients) ──► Reverse Proxy ──► Backend Servers
```

Clients see the reverse proxy's IP. Backend servers are hidden. The client doesn't know the proxy exists (or configure anything for it).

**Nginx** and **HAProxy** are the most common reverse proxies. **What a reverse proxy does:**

**SSL/TLS termination:** Clients connect to the proxy over HTTPS. The proxy decrypts the traffic and forwards plain HTTP to backend servers. This means:
- Backend servers don't need SSL certificates or the CPU overhead of encryption/decryption
- You manage certificates in one place (the proxy) instead of on every server

**Load balancing:** The reverse proxy distributes requests across backend servers. This is how Nginx acts as both a reverse proxy and a load balancer.

**Caching:** Cache responses for common requests. The same response doesn't hit the application server on every request.

**Compression:** Compress responses (gzip, Brotli) before sending to clients. One place to configure, rather than in every application server.

**Request rate limiting:** Block clients that exceed request limits.

**Security:** Hide backend server IPs. Block malicious requests (SQL injection patterns, malformed headers) before they reach application code. Serve as a single attack surface.

**A/B routing:** Route 10% of traffic to a new version of your service.

---

### API Gateway

An API gateway is a **reverse proxy with superpowers** — specifically designed for microservices architectures where many independent services must present a unified external interface.

```
Mobile App  ──┐
Web App     ──┤──► API Gateway ──► Service A (users)
Partner API ──┘              ──► Service B (orders)
                             ──► Service C (payments)
                             ──► Service D (notifications)
```

An API gateway does everything a reverse proxy does, plus:

**Authentication & Authorization:** Verify JWTs or API keys before forwarding requests. All services are protected without each needing to implement auth.

**Rate limiting:** Per-client, per-endpoint rate limiting. Free tier: 100 req/min. Paid tier: 10,000 req/min.

**Request/response transformation:** Transform request formats before forwarding (e.g., REST → gRPC). Add or remove headers. Translate between API versions.

**Observability:** Log all requests, collect metrics (latency, error rates), generate distributed traces. One central place to understand all inter-service traffic.

**Routing:** Route `/api/v1/users/*` to the user service, `/api/v1/orders/*` to the order service. Handle API versioning.

**Service composition:** A single client request can trigger calls to multiple services, with the gateway aggregating the responses before returning to the client (the **Backend for Frontend / BFF pattern**).

**Common API gateway products:** AWS API Gateway, Kong (open source), NGINX Plus, Apigee (Google), Traefik, Envoy.

---

### Service mesh — one step further

At large scale (100s of microservices), you want the benefits of an API gateway (observability, auth, retries, circuit breaking) not just at the edge, but **between every pair of services**. A **service mesh** (Istio, Linkerd, Consul Connect) injects a sidecar proxy (typically Envoy) into every service pod. All inter-service traffic routes through these sidecar proxies, which handle mTLS, observability, retries, and circuit breaking transparently, without the application code knowing.

The application just calls `http://order-service/orders`. The sidecar proxy handles everything else.

**When to add a service mesh:** Large organizations with many services, strong security requirements (mTLS between all services), and dedicated platform engineering teams. For most companies, it's overkill — an API gateway + library-level circuit breakers is sufficient.

---

## 3. Event Sourcing & CQRS

### The story — the accountant's ledger

An accountant doesn't track your bank balance by storing the current balance and updating it on every transaction. That would make auditing impossible — you'd have no record of why the balance is what it is. Instead, they record every transaction as an immutable event:

```
Jan 1:  Deposit $1,000
Jan 3:  Withdraw $200
Jan 7:  Deposit $500
Jan 10: Withdraw $150
```

Your current balance is not stored anywhere — it's *derived* by summing all the events. But crucially, the events themselves are the authoritative record. You can audit, replay, and derive any state from them. You can ask "what was my balance on Jan 5?" by replaying events up to that date.

This is **event sourcing**: store state as a log of events, not as the current value. The current state is always derived from the event log.

---

### Traditional CRUD vs. Event Sourcing

**Traditional CRUD (store current state):**
```
Table: accounts
Row: { id: 123, balance: 1150, updated_at: 2025-01-10 }

To update balance: UPDATE accounts SET balance = 950 WHERE id = 123
```
The old balance (1150) is gone. You know the current state but not the history.

**Event Sourcing (store events):**
```
Table: account_events (append-only)
Row: { account_id: 123, type: "Deposit",   amount: 1000, timestamp: Jan 1  }
Row: { account_id: 123, type: "Withdraw",  amount: 200,  timestamp: Jan 3  }
Row: { account_id: 123, type: "Deposit",   amount: 500,  timestamp: Jan 7  }
Row: { account_id: 123, type: "Withdraw",  amount: 150,  timestamp: Jan 10 }

Current balance = 1000 - 200 + 500 - 150 = 1150
Balance on Jan 5 = 1000 - 200 = 800
```
The history is complete and immutable.

---

### Why event sourcing is powerful

**Audit trail for free:** Every change is recorded. Compliance, debugging, and dispute resolution all become trivially easy — just look at the event log.

**Time travel:** Reconstruct the state of your system at any point in the past by replaying events up to that moment. What did the user's cart look like 3 hours ago? Replay cart events up to that timestamp.

**Event replay / reprocessing:** If you introduce a bug in your event processing logic, fix the bug, and replay all historical events through the new logic. Your state is automatically corrected.

**New read models from old events:** If you later need a new way to query your data (e.g., "find all accounts that had a balance over $10,000 at any point"), you can derive it from the event log without any retroactive schema migration.

**Decoupled consumers:** Multiple services can subscribe to the event log and maintain their own derived views. When an order is placed, the event is published; the inventory service, notification service, and analytics service all consume it independently.

---

### The trade-offs

**Eventual consistency in reads:** Current state is derived from events. If there are 10,000 events for an account, summing them on every balance query is slow. You need **projections** (derived read models) that are computed asynchronously. This means reads may be slightly stale.

**Complexity:** Event sourcing adds significant architectural complexity. You need an event store, projection builders, and consumers. For a simple CRUD app, this is over-engineering.

**Schema evolution is hard:** Events are immutable and permanent. If your event schema changes (you rename a field), old events still have the old schema. You need **upcasters** — functions that transform old event formats to new ones on the fly.

**Event ordering:** In distributed systems, ensuring events are processed in the correct order across multiple streams requires careful design.

---

### CQRS — Command Query Responsibility Segregation

CQRS is a pattern that naturally pairs with event sourcing, but can also be used independently.

The idea: **separate the model you use to write data (commands) from the model you use to read data (queries)**.

In a traditional system:
```
Single model used for both reads and writes
→ The model is optimized for neither
→ Complex read queries are awkward on a model designed for writes
→ Write-heavy tables have indexes that slow down writes
```

In CQRS:
```
Write side (Command model):
  - Accepts commands ("PlaceOrder", "CancelOrder", "UpdateProfile")
  - Validates business rules
  - Persists events (if event sourcing) or state
  - Optimized for consistency and correctness

Read side (Query model):
  - Separate data store (or separate schema) optimized purely for reads
  - Denormalized, pre-joined, pre-computed for fast reads
  - Updated asynchronously when the write side publishes events
  - Optimized for query performance
```

---

### Event Sourcing + CQRS together

This is the most common way they're used:

```
User action → Command → Command Handler
                             │ (validate, apply business rules)
                             │
                             ▼
                      Event Store (append-only log)
                             │
                    ┌────────┴──────────┐
                    ▼                   ▼
              Projection A         Projection B
           (read DB for UI)    (analytics view)
                    │
                    ▼
              Query Handler
                    │
                    ▼
                User reads
```

The **write side** accepts commands, emits events, and stores them. The **read side** subscribes to events and maintains denormalized projections (read models) optimized for specific query patterns. Reads are always fast — they just read a pre-computed projection. Writes are always correct — they're validated against business rules before being committed to the event log.

---

### When to use Event Sourcing & CQRS

**Use when:**
- Auditability is required by business or regulation (banking, healthcare, e-commerce order history)
- Temporal queries are important ("what was the state at time T?")
- Multiple read models with very different query patterns
- Event-driven microservices where downstream services need to react to state changes
- Complex domain logic where CQRS keeps the write side focused on correctness

**Do not use when:**
- Simple CRUD with no audit or history requirements
- Small teams or early-stage products (complexity overhead is very high)
- Simple read patterns where one data model suffices

**Famous users:** Axon Framework (Java), EventStore (purpose-built event store), Kafka as an event log (with downstream consumers maintaining projections), Stripe (payment events), and the entire banking sector.

---

## 4. MVCC — Multi-Version Concurrency Control

### The story

Imagine a library where every book exists as a single physical copy. Two people want to read the same book at the same time. One has to wait. Now imagine a library with a photocopier that instantly makes a copy for every reader — everyone reads their own copy, nobody waits.

Traditional database locking is like the single physical book: readers can block writers, and writers can block readers. You get consistency, but at the cost of concurrency.

**Multi-Version Concurrency Control (MVCC)** is the photocopier: instead of locking a row when it's being read, the database keeps multiple versions of each row and gives each transaction a *snapshot* of the data at the time the transaction started. Readers don't block writers. Writers don't block readers. Both operate on their own "version" of the data.

This is how PostgreSQL, MySQL (InnoDB), Oracle, and SQL Server handle concurrency under the hood.

---

### The problem MVCC solves

Without MVCC, a database using **two-phase locking (2PL)** to enforce isolation:
- When transaction A reads a row, it acquires a **shared (read) lock**
- When transaction B wants to write that row, it must acquire an **exclusive (write) lock** — but it can't, because A holds a shared lock
- B waits. A finishes and releases the lock. B can now write.

Under high concurrency, this creates a queue of waiting transactions. Read-heavy workloads — which are the majority of web applications — suffer because reads are blocking writes and vice versa.

MVCC eliminates this bottleneck for reads.

---

### How MVCC works in PostgreSQL

Every row in PostgreSQL has two hidden system columns:
- `xmin`: the transaction ID that created this row version
- `xmax`: the transaction ID that deleted or updated this row (0 if still current)

When you update a row:
1. PostgreSQL does NOT modify the existing row in place
2. It **marks the old row as deleted** (sets `xmax` to the current transaction ID)
3. It **inserts a new row version** with the updated data (sets `xmin` to the current transaction ID)

```
Before UPDATE:
Row: { id: 1, name: "Alice", salary: 50000, xmin: 10, xmax: 0 }

After UPDATE (transaction 42 changes salary to 55000):
Row old: { id: 1, name: "Alice", salary: 50000, xmin: 10, xmax: 42 }  ← "deleted"
Row new: { id: 1, name: "Alice", salary: 55000, xmin: 42, xmax: 0  }  ← current
```

**Reading with a snapshot:** When transaction 50 reads the row, PostgreSQL compares the row's `xmin` and `xmax` against transaction 50's snapshot:
- If `xmin <= 50` and (`xmax = 0` or `xmax > 50`): this version is visible
- The new row (xmin=42) is visible; the old row (xmax=42) is not — it was "deleted" before transaction 50 started

Transaction 40 (which started before the update) sees the old version (xmin=10, xmax=42). Since transaction 40 started at ID 40, and the deletion by transaction 42 hasn't "happened yet" from transaction 40's perspective, it sees the old salary of 50,000. This is snapshot isolation in action.

---

### The read-your-writes subtlety

With snapshots, if you:
1. Begin transaction 50
2. Insert a row (transaction 50 commits a row with xmin=50)
3. Try to read that row in a new transaction 51

Transaction 51 sees the row because `xmin=50 < 51`. But if transaction 50 is *still in progress* and you try to read from *another session*, you might not see it yet (depends on isolation level).

At `READ COMMITTED` isolation: each statement in a transaction gets a fresh snapshot. You always read the latest committed data.  
At `REPEATABLE READ` or `SERIALIZABLE`: the snapshot is taken at the start of the transaction and doesn't change. Queries within the same transaction see a consistent view.

---

### The vacuum problem — cleaning up dead rows

MVCC creates a problem: old row versions are never immediately deleted. They accumulate. If transaction 40 might still be running and looking at the old salary, PostgreSQL can't delete the old row yet.

PostgreSQL's **VACUUM** process runs periodically and removes row versions that are no longer needed by any active transaction (their `xmax` transaction ID is older than the oldest running transaction). This reclaims disk space and prevents table bloat.

**Autovacuum:** PostgreSQL runs this automatically. But on very high write-throughput tables, if autovacuum doesn't run frequently enough, tables can bloat dramatically. This is one of the most common PostgreSQL operational problems in production.

**Transaction ID wraparound:** PostgreSQL uses 32-bit transaction IDs (about 4 billion values). If IDs wrap around, old rows can appear "in the future." PostgreSQL prevents this with forced vacuums before wraparound, but monitoring `pg_stat_user_tables.n_dead_tup` is important in production.

---

### Why this matters in system design

When an interviewer asks about your database choice, understanding MVCC lets you speak intelligently about:

- **Why PostgreSQL handles read-heavy workloads well:** Reads never block writes; thousands of concurrent reads are handled via snapshots with no lock contention.
- **Why high write-throughput tables need careful monitoring:** Dead row accumulation and vacuum lag can cause surprising performance degradation.
- **Why SELECT queries can see "old" data:** If you're in a long-running transaction and the world has changed around you, you're reading a stale snapshot — by design.
- **Why SERIALIZABLE isolation is expensive:** It requires additional tracking to detect write-write conflicts and abort transactions that would violate serializability. Use it only when the business logic requires it (financial aggregations, inventory checks).

---

## 5. Microservices vs. Monolith

### The story

In 2009, Netflix was running a monolithic Java application. One Sunday, a database corruption bug in the DVD shipping module caused the entire site — streaming, recommendations, user accounts — to go down for several hours. A bug in one part of the code crashed everything.

By 2012, Netflix had migrated to microservices: hundreds of independent services, each with its own codebase, team, deployment pipeline, and database. A bug in the DVD shipping service no longer affected streaming. Each service could scale, deploy, and fail independently.

By 2016, microservices had become the dominant architecture pattern — every startup and enterprise was decomposing their monoliths. By 2020, some prominent engineers were writing "don't do microservices" articles, pointing out that most teams had made the migration too early and paid enormous complexity costs for problems they didn't have yet.

The truth is that neither architecture is universally superior. The right choice depends on team size, stage of the product, and the specific scaling requirements.

---

### The monolith

A monolith is a single deployable unit where all components (user management, payments, inventory, notifications, recommendations) run as one process and share one database.

```
┌───────────────────────────────────────────────────┐
│                  Monolith                          │
│                                                    │
│  User Module   Payment Module   Inventory Module   │
│       │               │                │           │
│       └───────────────┴────────────────┘           │
│                        │                           │
│              Shared PostgreSQL DB                  │
└───────────────────────────────────────────────────┘
```

**Advantages:**

**Simple development:** You make a change, run the tests, deploy one artifact. There's no question about which service owns which piece of logic, no API versioning headaches, no service discovery.

**Simple debugging:** All logs are in one place. A stack trace shows you exactly what happened. No tracing requests across 12 services.

**Easy transactions:** ACID transactions across all your data are free. Moving money from one account to another is one database transaction. In a microservices world, this requires Sagas and eventual consistency.

**No network overhead:** A function call within the monolith takes nanoseconds. A call to another service takes milliseconds (plus can fail, timeout, or be rate-limited).

**Cheap:** One server (or a small cluster) for one application.

---

### The microservices architecture

In a microservices architecture, the application is decomposed into small, independently deployable services. Each service:
- Owns a specific business capability (user management, payments, notifications)
- Has its own database (not shared with other services)
- Communicates with others via APIs (REST, gRPC) or messages (Kafka)
- Can be deployed, scaled, and developed independently

```
┌────────────┐   ┌──────────────┐   ┌─────────────────┐
│  User Svc  │   │ Payment Svc  │   │  Inventory Svc  │
│ (Node.js)  │   │  (Java)      │   │  (Go)           │
│ PostgreSQL │   │ PostgreSQL   │   │  MySQL          │
└────────────┘   └──────────────┘   └─────────────────┘
      │                 │                    │
      └─────────────────┴────────────────────┘
                        │
              Message Bus (Kafka)
```

**Advantages:**

**Independent scaling:** Your recommendation engine gets 10× the traffic during the holiday season. Scale just that service. Don't pay to scale the billing service at the same time.

**Independent deployment:** The payments team can deploy a fix without waiting for the catalog team's feature to be ready. Faster iteration, lower deployment risk.

**Technology flexibility:** Use Python for the ML service, Go for the high-throughput API gateway, Java for the rules engine. Each team picks the best tool for their problem.

**Fault isolation:** If the recommendation service crashes, users can still browse products and place orders. The outage is contained.

**Team autonomy:** Each team owns one or two services end-to-end (code, database, deployment). Conway's Law in action: small, autonomous teams build small, autonomous services.

---

### The distributed systems tax

Every advantage of microservices comes with a corresponding cost. This is the "distributed systems tax" — the complexity you pay for independence.

**Network calls instead of function calls:**
- Function calls are O(nanoseconds). Service calls are O(milliseconds).
- Service calls can fail, timeout, or return partial results. You need retries, timeouts, circuit breakers, fallbacks.
- A monolith with 5 modules might make 10 function calls to handle a request. A microservices system doing the same thing might make 5 network calls — each with its own failure mode.

**Data consistency across services:**
- No shared database means no transactions across services. Implementing "debit one account, credit another" across two services requires Sagas, eventual consistency, and compensating transactions.
- What in a monolith is one line of code (`BEGIN TRANSACTION`) becomes an architectural pattern with failure modes and manual recovery.

**Operational complexity:**
- 10 services × 3 environments × 3 replicas = 90 running processes to manage, monitor, and upgrade.
- You need container orchestration (Kubernetes), service discovery, distributed tracing, centralized logging, and dedicated platform engineering.
- A startup with 5 engineers cannot operate this effectively.

**Testing is harder:**
- Integration testing requires running all dependent services. Local development with 20 services is painful.
- Contract testing (Pact), consumer-driven contracts, and service virtualization help but add complexity.

**Distributed tracing:**
- In a monolith, a 500ms slow request is debugged with a profiler. In microservices, a slow request traverses 8 services. You need distributed tracing (Jaeger, Zipkin, OpenTelemetry) to follow a request through all of them.

---

### Conway's Law

Melvin Conway observed in 1967: *"Any organization that designs a system will produce a design whose structure is a copy of the organization's communication structure."*

A company with 3 engineering teams will naturally produce a 3-module system. A company with 50 small, autonomous teams will naturally produce a microservices architecture. This is not just a metaphor — it's a real phenomenon.

The implication: your architecture should match your organizational structure. If you have 4 engineers working on one product, microservices will feel unnatural and fight against how your team communicates. If you have 500 engineers in 40 teams, a shared monolith creates coordination nightmares — every team steps on each other.

**Before you design the architecture, understand the team structure.**

---

### The path of least regret

**Start with a modular monolith.** Well-structured code within one deployable unit. Clear module boundaries, no circular dependencies. This gives you the simplicity of a monolith with some of the organizational benefits of microservices.

**Extract services when you have a concrete reason:**
- A component needs to scale independently (your video processing pipeline is bottlenecked while your API is fine)
- A component has genuinely different reliability or consistency requirements
- A team boundary is causing deployment bottlenecks
- A component needs a different technology (a Python ML model served by a Go API)

**Not a concrete reason:**
- "Microservices are the industry best practice"
- "We might need to scale this later"
- "Other big companies do it"

Amazon, Netflix, Uber, and Airbnb all started as monoliths. They built microservices when they had specific, acute problems that microservices solved. They didn't start with microservices.

---

### The strangler fig pattern — migrating a monolith

If you have an existing monolith and need to extract a service, don't rewrite everything at once. Use the **Strangler Fig Pattern** (named after the fig tree that grows around a host tree and eventually replaces it):

1. Put a **facade** (reverse proxy / API gateway) in front of the monolith
2. Identify one capability to extract (e.g., authentication)
3. Build the new auth service
4. Route `/auth/*` requests through the facade to the new service instead of the monolith
5. The monolith's auth code still exists but no longer receives traffic
6. Over time, remove the dead code from the monolith
7. Repeat for the next capability

The monolith shrinks over time as services grow around it. No big-bang rewrite. No day where everything switches at once. Each extraction is a testable, reversible migration.

---

### Quick decision framework

| Signal | Monolith | Microservices |
|---|---|---|
| Team size | < 15 engineers | > 50 engineers |
| Product stage | Pre-product-market fit | Scaled, stable product |
| Deployment frequency | Low | High (multiple teams need to deploy independently) |
| Scaling needs | Uniform | Heterogeneous (different components need different scale) |
| Data consistency | Critical, ACID required | Can tolerate eventual consistency |
| Operational maturity | No dedicated platform team | Dedicated platform/infra team |

When in doubt: start with a monolith. You can always split later. You cannot easily merge microservices back into a monolith.

---

*Last updated: June 2026*
