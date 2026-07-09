# Designing a URL Shortener (TinyURL / bit.ly)

## Why This Problem Exists in Every Interview Loop

The URL shortener is the "hello world" of system design interviews. Interviewers use it as a warm-up precisely because it looks deceptively simple — surely it's just a lookup table? — but hides a series of genuinely interesting decisions: how do you generate IDs without collisions at scale, how do you handle a 100:1 read-to-write ratio, what does 301 vs 302 mean for your business model, and how do you build analytics without slowing down redirects?

A candidate who rattles off "hash the URL, store in a database, done" is missing the entire point. The interesting part is the details. This chapter walks through all of them.

---

## Requirements Clarification

Before designing anything, establish scope. The questions to ask in an interview:

**Functional requirements:**
- Create a short URL from a long URL
- Redirect short URL to the original long URL
- Support custom aliases (user chooses their slug: `bit.ly/my-campaign`)
- URL expiry (optional: links expire after N days)
- Analytics: how many clicks, from where, on what device?

**Non-functional requirements:**
- High availability: if the redirect service is down, links are broken — this is business-critical
- Low latency: redirects should be fast (<10ms feels instant, >200ms feels slow)
- Durability: once a short URL is created, it should work for years
- Read-heavy: the read:write ratio is roughly 100:1 (people click links far more than they create them)

**Scale estimation:**
```
Write: 100M new URLs created per day
  = 100,000,000 / 86,400 ≈ 1,160 writes/sec

Read: 10B redirect requests per day (100:1 ratio)
  = 10,000,000,000 / 86,400 ≈ 115,740 reads/sec ≈ 116K RPS

Storage (10 years):
  100M URLs/day × 365 × 10 = 365 billion URLs
  Each record: ~500 bytes (URL avg 200 chars + metadata)
  365B × 500 bytes ≈ 182 TB over 10 years
```

This scale tells you two things immediately: (1) you need a cache for reads, and (2) you need a distributed ID generation strategy that won't create hot spots.

---

## The Core Data Model

The fundamental lookup is dead simple:

```sql
CREATE TABLE urls (
  short_code   VARCHAR(8)    PRIMARY KEY,   -- e.g., "aB3xY7q"
  original_url TEXT          NOT NULL,
  created_at   TIMESTAMP     NOT NULL DEFAULT now(),
  expires_at   TIMESTAMP,                   -- NULL means never
  user_id      BIGINT,                      -- NULL for anonymous
  custom_alias BOOLEAN       NOT NULL DEFAULT false
);

CREATE INDEX idx_urls_user_id ON urls(user_id);
CREATE INDEX idx_urls_expires_at ON urls(expires_at) WHERE expires_at IS NOT NULL;
```

That's the whole schema. The complexity is in how you generate `short_code`.

---

## The Central Design Decision: How to Generate Short Codes

This is where the interesting engineering lives. You have several options, each with meaningful trade-offs.

### Option 1: Hash the long URL

Take MD5 or SHA-256 of the original URL, take the first 7 characters of the base62 encoding.

```python
import hashlib
import base62

def shorten(long_url: str) -> str:
    hash_bytes = hashlib.md5(long_url.encode()).digest()
    hash_int = int.from_bytes(hash_bytes, 'big')
    return base62.encode(hash_int)[:7]  # e.g., "aB3xY7q"
```

**Problems with hashing:**
1. **Collision** — different URLs can produce the same 7-character prefix. You must check if the code already exists and points to a *different* URL. If it does, append a suffix and retry. This is a correctness bug that's easy to forget.
2. **Same URL, same code** — if two users shorten the same URL, they get the same code. This might be desirable (deduplication) or undesirable (user A's analytics get mixed with user B's). Decide based on requirements.
3. **No sequential IDs** — you can't say "we've created N total URLs" from the codes alone.

### Option 2: Auto-increment ID → base62 encode

Generate a globally unique integer ID (auto-increment in MySQL, a sequence in Postgres, or a distributed counter). Encode that integer in base62 to get a short string.

```
base62 alphabet: 0-9, a-z, A-Z  (62 characters)

ID = 1         → "1"      (1 char)
ID = 62        → "10"     (2 chars)
ID = 3,521,614,606,208 → "aBcDeFg"  (7 chars)
```

Why 7 characters? `62^7 = 3,521,614,606,208` ≈ 3.5 trillion unique codes. At 100M URLs/day, that's nearly 100 years before you run out.

**Why this is better than hashing:**
- Zero collisions by construction (each ID is unique)
- Predictable code length growth (starts short, grows as IDs grow)
- Deduplication is explicit: you query for existing URLs and reuse their ID if desired

**The problem:** a single auto-increment counter is a single point of failure and a write bottleneck. At 1,160 writes/sec, a single MySQL sequence might be fine, but it's fragile. Solutions:

**Solution A: Range-based counter service.** A dedicated counter service hands out ranges of IDs in bulk: "take IDs 10,000,001 through 10,001,000, come back when you've used them all." Each application server burns through its local range and requests a new one. Very fast, no per-request coordination.

**Solution B: Multiple counters with server offsets.** Run two counter databases. Server A generates 1, 3, 5, 7... (odd IDs). Server B generates 2, 4, 6, 8... (even IDs). This doubles your write capacity with no coordination. For more servers, use modular offsets: 3 servers generate IDs modulo 3 at offsets 0, 1, 2.

**Solution C: Snowflake-style distributed IDs.** Use a Snowflake ID (timestamp + machine ID + sequence). Guaranteed unique without coordination. The IDs are larger (64-bit) but base62-encode to ~10 characters — a bit long for a "short" URL. Trade-off: longer codes but fully decentralized.

### Option 3: Random string

Generate a random 7-character base62 string. Check if it already exists in the database. If it does, regenerate.

```python
import secrets, string

ALPHABET = string.ascii_letters + string.digits  # base62

def generate_code() -> str:
    return ''.join(secrets.choice(ALPHABET) for _ in range(7))
```

**Problems:**
- Collision probability isn't zero. With 3.5 trillion possibilities and 365 billion existing URLs (after 10 years), the probability of a collision on any given generation is 365B / 3.5T ≈ 10%. That means 1 in 10 URL creations needs a retry. Use 8 characters instead: `62^8 = 218 trillion`, collision rate drops to ~0.2%.
- No inherent ordering. Can't easily paginate "your recent URLs."

**The interview answer:** Option 2 (auto-increment → base62) is usually the best answer for a new system. It's simple, collision-free, and scales with a range-based counter service. Mention Option 1 as the "no-coordination" fallback and Option 3 as simple-but-imprecise.

---

## 301 vs 302: The Redirect Decision That Affects Analytics

When someone visits `bit.ly/aB3xY7q`, your server responds with a redirect. There are two options:

```
HTTP/1.1 301 Moved Permanently
Location: https://www.example.com/very/long/url?query=params

HTTP/1.1 302 Found
Location: https://www.example.com/very/long/url?query=params
```

**301 Permanent Redirect:**
- The browser caches this redirect forever (or until the cache-control TTL)
- Subsequent clicks on the same link **never hit your servers** — the browser follows the redirect locally
- **Pro:** massively reduces server load; the first click costs you a request, but all subsequent clicks are free
- **Con:** you lose all analytics data after the first visit. You can't count clicks, measure traffic sources, or track geography.

**302 Temporary Redirect:**
- The browser does **not** cache this redirect
- Every click hits your servers
- **Pro:** full analytics — you see every click, can track source, user agent, geography
- **Con:** higher server load; every click is a real request

**What real services use:**

bit.ly uses 302 — because their entire business model is analytics. Brands pay to see how many people clicked their campaign links and from where. Without click data, the product has no value.

A URL shortener where you just want to save characters in a tweet would use 301 to offload server traffic.

**In an interview:** "The choice depends on whether analytics matter. If this is a link management product like bit.ly, use 302 and record every click. If this is purely URL compression, use 301 and exploit browser caching."

---

## The Read Path: Making Redirects Fast

At 116K redirects per second, every millisecond matters. The redirect path must be optimized heavily.

### Cache-first lookup

```
Client → Load Balancer → Redirect Service

Redirect Service:
  1. Extract short_code from path
  2. Check Redis cache: GET url:{short_code}
     → Cache hit: return 302 to cached URL (< 1ms)
     → Cache miss: query database, cache the result, return 302
```

What should the cache TTL be? Most short URLs are created and then accessed heavily for a few days, then forgotten. A TTL of 24–48 hours captures the hot traffic. For viral links, the first cache miss populates the cache; all subsequent traffic hits cache.

With a 116K RPS read load and >95% cache hit rate, your database only sees ~5,800 reads/sec — manageable by a single well-sized PostgreSQL instance with read replicas.

### CDN as the first layer

For pure redirects (no analytics), you can put a CDN in front of the redirect service. The CDN caches the redirect response:

```
Client → CDN (edge node) → Redirect Service → Database
         ↑
         Caches: "aB3xY7q → 302 → example.com"
         with Cache-Control: max-age=3600
```

The CDN serves redirects from the nearest edge node, with latency under 5ms. The origin service only handles cache misses. This is how bit.ly serves billions of redirects globally without proportionally large origin infrastructure.

**Trade-off:** CDN caching requires 302 responses with `Cache-Control` headers (CDNs don't cache 301s by default, and you wouldn't want them to at the CDN layer for the same reason as browsers — you lose analytics control).

---

## The Write Path: Creating a Short URL

```
Client → POST /api/shorten
         Body: { "long_url": "https://...", "custom_alias": "my-link", "expires_in": 7 }

Application Server:
  1. Validate the long URL (is it a valid URL? does it resolve?)
  2. Check for existing short code (deduplication — same URL?)
  3. If custom alias: check if requested alias is available
  4. Generate short_code (via counter service or hash)
  5. INSERT into database
  6. Return short URL

Response: { "short_url": "https://bit.ly/aB3xY7q", "expires_at": "2024-01-22" }
```

### Handling custom aliases

Custom aliases are straightforward — just use the requested string as `short_code`. But you need to check availability first. To prevent abuse (someone squat on every 3-letter code), require authentication and rate-limit custom alias creation.

Custom aliases are a significant source of collisions with randomly generated codes. Solution: reserve a namespace. All auto-generated codes start with a non-lowercase character (e.g., all-caps or digits), and custom aliases must be lowercase-only. This way there's zero overlap.

### Collision handling for hash-based codes

```python
def create_short_url(long_url: str) -> str:
    code = hash_to_code(long_url)
    for attempt in range(10):
        existing = db.get(code)
        if existing is None:
            db.set(code, long_url)
            return code
        if existing.original_url == long_url:
            return code  # Dedup: same URL already shortened
        # Collision: different URL has this code — modify and retry
        code = hash_to_code(long_url + str(attempt))
    raise Exception("Failed to generate unique code after 10 attempts")
```

In practice, with a 7-character code and a reasonably populated database, collisions are rare enough that this loop almost never runs more than once.

---

## Analytics: Tracking Clicks Without Slowing Redirects

The redirect path must be fast. Analytics processing must not block it. The architecture: write click events asynchronously to a message queue, process them in the background.

```
Redirect Service:
  1. Look up URL in cache/DB
  2. Publish click event to Kafka (non-blocking, fire-and-forget):
     { short_code, timestamp, ip, user_agent, referer }
  3. Return 302 immediately (don't wait for Kafka ack)

Analytics Consumer (separate service):
  Reads from Kafka topic "clicks"
  Parses user_agent → device/browser/OS
  Geo-lookup IP → country/city (using MaxMind GeoIP database)
  Aggregates: clicks per hour per code, clicks per country, etc.
  Writes to analytics store (ClickHouse or DynamoDB)
```

**Why Kafka, not direct DB writes?**
At 116K redirects/sec, direct writes to an analytics database would require that database to handle 116K writes/sec — expensive. Kafka absorbs the burst (it's a durable log), and the consumer processes at a sustainable rate. If the analytics service goes down, Kafka retains the events until it recovers — no data loss.

**Analytics storage:** ClickHouse is purpose-built for this — columnar storage optimized for aggregation queries like "clicks per day per country for this link." A PostgreSQL table would struggle with billions of rows and aggregation queries.

---

## URL Expiry: Lazy vs Eager Deletion

Two approaches for cleaning up expired URLs:

**Lazy expiry:** Don't delete on schedule. When a redirect request comes in, check if `expires_at < NOW()`. If expired, return 410 Gone. Delete on read.

- Pro: simple, no background job needed
- Con: expired URLs sit in the database and cache forever, wasting storage. At scale, billions of expired rows accumulate.

**Eager expiry (scheduled cleanup):** A background job runs hourly/daily, deletes all rows where `expires_at < NOW()`.

```sql
DELETE FROM urls 
WHERE expires_at IS NOT NULL AND expires_at < NOW()
LIMIT 1000;  -- batch delete to avoid lock contention
```

The `LIMIT` matters — a single DELETE of millions of rows locks the table. Delete in batches of 1,000 rows, sleep briefly between batches.

**Best practice:** do both. Return 410 Gone immediately on read (lazy). Run a daily cleanup job to keep the database lean (eager). The lazy check is the source of truth for correctness; the cleanup job is housekeeping for storage efficiency.

---

## High Availability

The redirect service is business-critical — if it's down, every link on the internet that uses your service is broken. This demands the highest availability tier.

```
DNS (GeoDNS) → load balancers in multiple regions
                      ↓
               Redirect Service (stateless, horizontally scaled)
                      ↓
               Redis cluster (read cache)  +  PostgreSQL (primary + read replicas)
                      ↓
               Multi-AZ deployment (data replicated across AZs)
```

**Stateless redirect servers:** redirect servers hold no local state. They read from Redis (cache) and PostgreSQL (source of truth). This means you can add or remove servers instantly without coordination. During a traffic spike, autoscaling adds servers in minutes.

**Database failure mode:** if PostgreSQL primary fails, promote a replica. During failover (~30 seconds), use the Redis cache to serve traffic. Only requests for URLs not in the cache will fail. Set Redis TTL high enough (24h) so the cache is warm.

**Cache-aside with database fallback:** always try cache first. On cache miss, hit the database. If the database is also unreachable, return a 503 with a Retry-After header (don't just hang). This degrades gracefully.

---

## Complete System Architecture

```
                          ┌─────────────────────────────┐
Write path:               │       URL Creation API       │
                          │  (validates, deduplicates,   │
User → POST /shorten  →   │   generates code, stores)    │
                          └──────────┬──────────────────┘
                                     │ INSERT
                                     ↓
                              ┌──────────────┐
                              │  PostgreSQL   │
                              │  (primary +   │
                              │  2 replicas) │
                              └──────┬───────┘
                                     │ replicate
Read path:                           ↓
                              ┌──────────────┐
User → bit.ly/aB3xY7q  →     │  Redis Cache  │
       CDN edge               │  (cluster,    │
       (cache miss)           │  TTL=24h)    │
           ↓                  └──────────────┘
  Redirect Service (×N)
  1. Redis lookup (hit → 302 + publish to Kafka)
  2. DB lookup (miss → cache + 302 + publish to Kafka)
           │
           ↓
    Kafka topic: "clicks"
           │
           ↓
  Analytics Consumer
  (geo-lookup, aggregation)
           │
           ↓
    ClickHouse (analytics store)
```

---

## Interview Cheat Sheet

| Question | Answer |
|----------|--------|
| How do you generate short codes? | Auto-increment ID → base62 encode (collision-free). For distributed scale, use a range-based counter service. |
| 301 or 302? | 302 if analytics matter (every click hits your servers). 301 if load reduction is the goal (browser caches the redirect). |
| How do you handle high read traffic? | Redis cache in front of DB. CDN in front of redirect service. 116K RPS → >95% served from cache. |
| How do you handle collisions? | With auto-increment IDs, there are none. With hash-based codes, check and retry with a modified input. |
| How do you track analytics without slowing redirects? | Fire-and-forget publish to Kafka on each redirect. Async consumer processes clicks, geo-lookups, aggregation. |
| How do you handle URL expiry? | Lazy check on read (return 410 Gone) + daily batch cleanup job for storage efficiency. |
| How do you prevent abuse (spam links)? | Rate limit by IP and user account for URL creation. Scan destination URLs against a blocklist (Google Safe Browsing API). Require login for custom aliases. |
| How long should short codes be? | 7 chars of base62 = 3.5 trillion unique codes. At 100M URLs/day, 96 years before exhaustion. |
| How would you scale writes? | PostgreSQL handles 1,160 writes/sec easily. Bottleneck is ID generation — solve with range-based counters distributed across app servers. |
| What's your SLO? | Redirect latency P99 < 50ms. Availability 99.99% (≤52 minutes downtime/year). URL creation P99 < 200ms. |

---

*This file is part of the system design series. See the complete index in [classic-problems/system-design-classic-problems-3.md](classic-problems/system-design-classic-problems-3.md)*
