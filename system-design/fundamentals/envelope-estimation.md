# Back-of-the-Envelope Estimation
### A System Design Skill — How Engineers Think at Scale

> **How to use this guide:** Read the sections in order. Every section builds on the previous. Don't skip the "numbers you must know" section — it is the vocabulary every worked example uses. Work through each estimation yourself before reading the solution, then compare your reasoning, not just your answer.

---

## Table of Contents

- [What Is Envelope Estimation?](#what-is-envelope-estimation)
- [Why This Skill Matters](#why-this-skill-matters)
- [The Mental Toolkit — Numbers You Must Know](#the-mental-toolkit--numbers-you-must-know)
  - [Latency Numbers](#latency-numbers)
  - [Storage Units](#storage-units)
  - [Bandwidth & Throughput](#bandwidth--throughput)
  - [Time Conversions](#time-conversions)
  - [Human-Scale Numbers](#human-scale-numbers)
- [The Estimation Framework — Five Steps](#the-estimation-framework--five-steps)
- [Worked Example 0 — The Fermi Classic](#worked-example-0--the-fermi-classic-piano-tuners-in-chicago)
- [Worked Example 1 — Twitter / X](#worked-example-1--twitter--x)
- [Worked Example 2 — YouTube](#worked-example-2--youtube)
- [Worked Example 3 — URL Shortener](#worked-example-3--url-shortener)
- [Worked Example 4 — WhatsApp](#worked-example-4--whatsapp)
- [Worked Example 5 — Instagram Photo Storage](#worked-example-5--instagram-photo-storage)
- [Worked Example 6 — Google Search Index](#worked-example-6--google-search-index)
- [Common Patterns and Shortcuts](#common-patterns-and-shortcuts)
- [How to Communicate During an Interview](#how-to-communicate-during-an-interview)
- [Common Mistakes](#common-mistakes)
- [Questions to Sit With](#questions-to-sit-with)

---

## What Is Envelope Estimation?

In the early 1940s, the physicist Enrico Fermi was famous for a parlor trick. He could estimate the answer to an apparently impossible question — "How many piano tuners are in Chicago?" or "How many golf balls fit in this room?" — by chaining together reasonable assumptions. He didn't know the answer. He couldn't look it up. But he knew how to reason from what he *did* know to an answer that was right within an order of magnitude, which is often good enough to make a decision.

This technique is called **Fermi estimation**, and when applied to computer systems, it becomes **back-of-the-envelope estimation** (BOTE, or just "envelope estimation").

The idea is simple: before you design a system, you should have a rough but credible model of its scale. How many requests per second will it handle? How much storage will it need in year one? Year five? What bandwidth leaves the datacenter each day? If you get these numbers wrong by 10×, you might design a system that immediately collapses under load, or one that's over-engineered by a factor of ten. Neither is good.

The "envelope" metaphor comes from doing these calculations on the back of an envelope — a scrap of paper, literally. It is not a precise calculation. It is a sanity check. The goal is not accuracy to two decimal places; it is the right *order of magnitude* and the identification of which resources are the bottleneck.

---

## Why This Skill Matters

### In system design interviews

Every senior engineering interview at companies like Google, Meta, Amazon, and Stripe includes a system design component. Before you draw a single box or name a single database, the interviewer expects you to estimate the scale of the system. Why? Because the answers change everything:

- **100 QPS** → a single machine with a simple relational database is probably fine
- **100,000 QPS** → you need a CDN, horizontal scaling, caching layers, and careful read/write separation
- **1,000,000 QPS** → you need custom infrastructure, multi-region deployment, and probably a few PhD dissertations worth of distributed systems knowledge

If you skip estimation and jump straight to architecture, you might design a system built for 1 million QPS when the problem only needs 1,000. That's not impressive — it's over-engineering. Or you might design a system that collapses immediately because you never considered the storage growth rate. The interviewer is checking whether you *think at scale*, which means: do you know what questions to ask, and can you answer them quickly with a defensible number?

### In real engineering

Estimation matters just as much in day-to-day engineering as in interviews. Before your team decides to move from a relational database to a distributed key-value store, the right question is: "What are the actual numbers that make the relational DB a bottleneck?" Before your company debates whether to use blob storage or a CDN, the question is: "What's the egress cost at our actual traffic levels?" These are envelope estimations.

Senior engineers do this so automatically that it looks like intuition. It is not intuition — it is a practiced skill built on a foundation of known constants and a practiced reasoning process. This guide gives you both.

---

## The Mental Toolkit — Numbers You Must Know

There is no shortcut here. You must memorize these numbers. They are the vocabulary of estimation. A doctor memorizes drug dosages; a pilot memorizes V-speeds; a systems engineer memorizes these numbers.

The good news: there aren't many of them, they're round numbers, and once you use them in a few estimations they stick.

---

### Latency Numbers

Jeff Dean's famous "latency numbers every programmer should know" table has been updated many times over the years. The exact nanosecond counts shift as hardware improves, but the *ratios* are what matter and they're remarkably stable.

```
Operation                          Latency        Human Analogy
─────────────────────────────────  ─────────────  ──────────────────────────────────────────
L1 cache reference                 0.5 ns         1 second
Branch misprediction               5 ns           10 seconds
L2 cache reference                 7 ns           14 seconds
Mutex lock/unlock                  25 ns          50 seconds
Main memory (RAM) reference        100 ns         3.3 minutes
Compress 1KB with Snappy           3,000 ns       1.5 hours
Send 2KB over 1 Gbps network       20,000 ns      11 hours
Read 1 MB sequentially from RAM    250,000 ns     5.5 days
Round trip within datacenter       500,000 ns     11 days
Read 1 MB from SSD                 1,000,000 ns   3.5 weeks
HDD seek                           10,000,000 ns  8 months
Read 1 MB sequentially from HDD    20,000,000 ns  1.4 years
Send packet CA → Netherlands → CA  150,000,000 ns 20 years
```

The human analogy column (scaled from 0.5 ns = 1 second) is a teaching tool from Peter Norvig and others. It forces you to feel the gaps. If an L1 cache reference is 1 second, a transatlantic round-trip is *twenty years*. That visceral ratio is the point: network latency is not slightly worse than memory access — it is categorically different.

**What to internalize:**
- L1/L2 cache: sub-nanosecond/low nanosecond → the CPU's own memory
- RAM: ~100 ns → still fast, but 100× slower than cache
- SSD: ~100 µs (for random reads) → 1000× slower than RAM
- HDD (random): ~10 ms → 100× slower than SSD
- Same-datacenter network round trip: ~500 µs
- Cross-continent round trip: ~100–200 ms

The headline lesson: **avoid disk seeks; avoid cross-region calls on the critical path; RAM is your friend; cache is your best friend.**

---

### Storage Units

```
1 bit      = 0 or 1
1 byte     = 8 bits
1 KB       = 10^3 bytes   ≈ 1,000 bytes    (a short text message)
1 MB       = 10^6 bytes   ≈ 1,000 KB       (a compressed photo)
1 GB       = 10^9 bytes   ≈ 1,000 MB       (a movie)
1 TB       = 10^12 bytes  ≈ 1,000 GB       (a laptop drive)
1 PB       = 10^15 bytes  ≈ 1,000 TB       (large data warehouse)
1 EB       = 10^18 bytes  ≈ 1,000 PB       (what Google stores)
```

Note: computer science often uses 1 KB = 1,024 bytes (powers of 2), but for estimation purposes, use powers of 10. The error is less than 3% and the math is vastly simpler. Never get bogged down in kibibytes vs. kilobytes during an estimation.

**Concrete reference points:**
- A plain-text tweet: ~300 bytes
- A user profile row (name, email, bio, timestamp): ~1 KB
- A compressed photo (typical phone photo after upload compression): ~200 KB – 1 MB
- A 1080p video minute: ~50–150 MB
- A 4K video minute: ~400–600 MB
- A song (MP3): ~5 MB
- An e-book: ~1 MB

---

### Bandwidth & Throughput

```
Resource                        Approximate Bandwidth
──────────────────────────────  ─────────────────────
A single CPU core throughput    ~1 GB/s (L3 cache reads)
RAM bandwidth                   ~50 GB/s
SSD sequential read             ~500 MB/s – 7 GB/s (NVMe)
HDD sequential read             ~150 MB/s
1 Gbps NIC (1 server)           ~125 MB/s
10 Gbps NIC                     ~1.25 GB/s
Home broadband (typical)        ~50–200 Mbps
Mobile data (4G)                ~10–50 Mbps
CDN edge bandwidth              virtually unlimited (it's designed for this)
```

**The headline lesson:** In-datacenter networks (10 Gbps+ NICs) are fast. User-facing internet (especially mobile) is slow. A system that feels fast for a datacenter engineer can feel sluggish for a user on 4G.

---

### Time Conversions

These are not optional memorization — you will use them in every estimation.

```
1 minute  = 60 seconds
1 hour    = 3,600 seconds     ≈ 3.6 × 10^3
1 day     = 86,400 seconds    ≈ 8.64 × 10^4  → round to 10^5
1 month   = ~2.6 × 10^6 seconds (30 days × 86,400)
1 year    = ~3.15 × 10^7 seconds  → round to 3 × 10^7

The "round to 10^5" trick:
  1 day ≈ 100,000 seconds
  This is one of the most useful approximations in system design.
  It's off by ~16%, which is fine for estimation.
```

Example of the "100k seconds per day" trick in action:
- **"We expect 10 million requests per day, what's the average QPS?"**
- 10,000,000 / 100,000 = 100 QPS. Done. You don't need a calculator.

---

### Human-Scale Numbers

These are population/usage figures that appear in almost every system design problem.

```
Metric                                Approximate Value
────────────────────────────────────  ─────────────────
World population                      8 billion
Internet users (global)               ~5 billion
Smartphone users (global)             ~4.5 billion
US population                         ~330 million
Twitter/X MAU (Monthly Active Users)  ~350–400 million
Instagram MAU                         ~2 billion
WhatsApp DAU (Daily Active Users)     ~500 million
YouTube MAU                           ~2.5 billion
Google searches per day               ~8.5 billion

Common DAU/MAU ratio assumption:      50% (DAU ≈ 0.5 × MAU)
Read/write ratio (typical app):       10:1 to 100:1
Peak traffic multiplier:              2x–3x average
```

When a problem says "design Twitter" without giving you numbers, you use the public numbers above (or a reasonable approximation) as your starting point.

---

## The Estimation Framework — Five Steps

Every estimation follows the same five-step structure. Internalize this framework so you can apply it consistently whether the question is about QPS, storage, or bandwidth.

---

### Step 1 — State Your Assumptions Explicitly

This is the most important step and the one most people skip. Estimation is a chain of multiplications. One wrong assumption doesn't just add error — it *multiplies* error. If your DAU is off by 10× and your average request size is off by 5×, your storage estimate is off by 50×. That's the difference between 1 TB and 50 TB.

Before calculating anything, write down (or say out loud, in an interview): "I'm going to assume 50 million DAU, an average of 5 tweets read per session, and each tweet at roughly 1 KB. Let me know if any of these assumptions seem wrong."

This does two things: it forces you to think about what the key variables are, and it gives the interviewer a chance to correct you before you spend five minutes going down the wrong path.

### Step 2 — Compute QPS (Queries Per Second)

QPS (or RPS — requests per second) is the fundamental throughput metric. Start with daily active users, multiply by how many actions they take per day, then divide by seconds in a day.

```
QPS = (DAU × average_requests_per_user_per_day) / seconds_in_a_day
```

Always compute both **average QPS** and **peak QPS**. Peak traffic is typically 2×–3× average. Your system must handle peak, not average.

### Step 3 — Compute Storage Requirements

Storage has two dimensions: **daily ingestion** (how much new data you write each day) and **total storage** (how much you need to store over the system's lifetime or retention window).

```
Daily ingestion = QPS_write × average_object_size × seconds_in_a_day
Total storage   = Daily ingestion × retention_period_in_days
```

Also consider **replication factor**. A system that stores each object 3 times for redundancy needs 3× the raw storage.

### Step 4 — Compute Bandwidth

Bandwidth is usually a concern for read-heavy systems (video streaming, image serving) or systems with large payloads.

```
Ingress bandwidth  = QPS_write × average_request_size
Egress bandwidth   = QPS_read  × average_response_size
```

If your egress bandwidth is high, you likely need a CDN. If your ingress is high, you likely need distributed ingestion (Kafka, Kinesis, etc.).

### Step 5 — Identify the Bottleneck

After computing QPS, storage, and bandwidth, step back and ask: *What is the hardest constraint to satisfy?*

- **Compute-bound**: QPS is very high, data is small, and raw throughput is the challenge
- **Storage-bound**: write volume is high and retention is long; managing petabytes is the challenge
- **Bandwidth-bound**: large objects (video) mean egress cost and CDN are the challenge
- **Latency-bound**: the system needs to respond in <10ms, which constrains where data can live

The bottleneck tells you what kind of system you're designing and which components will dominate the architecture.

---

## Worked Example 0 — The Fermi Classic: Piano Tuners in Chicago

Before we tackle technology systems, let's do the original Fermi estimation to build the muscle memory. The reasoning structure is identical.

**Question:** How many piano tuners are there in Chicago?

**State assumptions:**
- Chicago population: ~3 million people
- Average household size: ~3 people → ~1 million households
- Fraction of households with a piano: ~1 in 20 → 50,000 pianos
- Pianos tuned per year: ~1 tuning/piano/year → 50,000 tunings per year
- A tuner can service ~4 pianos per day (including travel time)
- A tuner works ~250 days per year → 4 × 250 = 1,000 tunings per tuner per year

**Calculate:**
```
Tuners needed = Total tunings per year / Tunings per tuner per year
              = 50,000 / 1,000
              = 50 piano tuners
```

The actual answer (circa 2022 Yellow Pages data): approximately 80–100. Our estimate was off by about 2×. For a Fermi estimation, that is a *great* result.

**The lesson:** Each individual assumption might be wrong by 30–50%. But because errors go both ways (some assumptions overestimate, some underestimate), they partially cancel. The product of many approximate values tends to converge on a reasonable answer — much better than guessing.

This is why chained reasoning beats gut intuition: when you write down your assumptions, each one has a chance to be corrected, and the final answer is much more defensible.

---

## Worked Example 1 — Twitter / X

**Question:** Design the Twitter feed system. Estimate its scale.

### Step 1 — Assumptions

- **MAU:** 400 million (public figure, ~2024)
- **DAU/MAU ratio:** 50% → **DAU: 200 million**
- **Reads per user per day:** A user opens the app and refreshes ~5 times → 5 feed loads → ~50 tweets per feed → ~250 tweet-reads per day
- **Writes per user per day:** ~0.05 tweets/user/day (most users only read; 5% of DAU post once) → 10 million tweets/day
- **Average tweet size:** 300 bytes (text) + metadata → ~500 bytes raw; store as ~1 KB
- **Media tweets:** ~20% of tweets have a photo (~200 KB avg) or video

---

### Step 2 — QPS

**Write QPS:**
```
10,000,000 tweets/day ÷ 100,000 sec/day = 100 write QPS (average)
Peak write QPS = 100 × 3 = ~300 QPS
```

**Read QPS:**
```
200,000,000 DAU × 250 reads/day = 50,000,000,000 tweet-reads/day
= 50 billion reads/day ÷ 100,000 sec/day
= 500,000 read QPS (average)
Peak read QPS = 500,000 × 3 = ~1.5 million QPS
```

**Insight:** Twitter is an *extremely* read-heavy system. The read-to-write ratio is 500,000 : 100 = 5,000:1. This means the entire architecture must be optimized for reads. Caching is not optional — it is existential.

---

### Step 3 — Storage

**Text-only tweets:**
```
10,000,000 tweets/day × 1 KB = 10 GB/day
Per year: 10 GB × 365 = ~3.6 TB/year
```

**Media (photos):**
```
10,000,000 × 20% = 2,000,000 tweets with photos
2,000,000 × 200 KB = 400 GB/day in photo data
Per year: 400 GB × 365 = ~146 TB/year
```

**Total with 3× replication:**
```
(3.6 + 146) TB/year × 3 = ~450 TB/year
```

Over 5 years: ~2.25 PB. This is consistent with what Twitter (pre-Musk acquisition) publicly said about their storage scale.

---

### Step 4 — Bandwidth

**Egress for tweet text:**
```
500,000 read QPS × 1 KB per tweet (avg) = 500 MB/s egress
```

**Egress for media** (assume 30% of reads include a photo):
```
500,000 × 30% = 150,000 photo-reads/s
150,000 × 200 KB = 30 GB/s
```

**Total egress: ~30 GB/s** — this is why Twitter uses a CDN (and eventually built their own CDN-like infrastructure) for media. You cannot serve 30 GB/s of photos from datacenter servers directly. A CDN caches popular images at edge nodes close to users.

---

### Step 5 — Bottleneck

The bottleneck is **read throughput** and **media egress**. 1.5 million read QPS cannot be served by a single database — it requires heavy caching (Redis, Memcached), pre-computed timelines, and CDN for media. This is why Twitter famously uses a "fan-out on write" vs. "fan-out on read" trade-off for its timeline generation.

---

## Worked Example 2 — YouTube

**Question:** Estimate YouTube's storage and bandwidth requirements.

### Step 1 — Assumptions

- **MAU:** 2.5 billion
- **DAU:** 50 million (YouTube's own stated figures hover around here for "logged-in users who watch per day"; total watchers including logged-out is higher)
- **Average watch time per user per day:** ~30 minutes
- **Average video bitrate:** 1 Mbps (a reasonable mix of 360p, 480p, 720p, 1080p)
- **Upload ratio:** YouTube claims ~500 hours of video uploaded per minute

---

### Step 2 — QPS

**View QPS:**
```
50,000,000 DAU × 30 min / day × 60 sec/min = 90,000,000,000 sec of video/day
= 90 billion video-seconds/day ÷ 100,000 sec/day
= 900,000 concurrent video-seconds streaming per second
≈ 1 million concurrent streams
```

At 1 Mbps per stream: **1 Tbps of egress bandwidth** for video. This is why YouTube runs hundreds of edge PoPs (Points of Presence) globally and peers directly with ISPs. No central datacenter could sustain 1 Tbps of outbound video.

---

### Step 3 — Storage

**Daily upload:**
```
500 hours/minute × 60 minutes/hour = 30,000 hours/hour
= 720,000 hours of video/day
= 720,000 × 3,600 seconds = ~2.6 billion seconds of video/day
```

At 1 Mbps upload bitrate (raw, before encoding):
```
2,600,000,000 seconds × 1 Mbps / 8 = ~325 TB/day raw
```

But YouTube transcodes each video into multiple resolutions (360p, 480p, 720p, 1080p, 4K) and formats (H.264, VP9, AV1). A rough encoding multiplier is **~3×** (multiple formats) × **2×** (overhead, thumbnails, metadata) ≈ **6× raw size**.

```
Stored per day: 325 TB × 6 = ~2 PB/day
With 3× replication: 6 PB/day
Per year: 6 × 365 = ~2.2 EB/year
```

Over 5 years (cumulative): YouTube stores on the order of **exabytes**. This is consistent with Google's public statements about YouTube scale.

---

### Step 4 — Bottleneck

**Storage and egress are the bottlenecks.** Storing and serving exabytes of video requires:
- Custom distributed file storage (GFS/Colossus)
- Aggressive CDN caching (popular videos cached at edge, long-tail served from origin)
- Adaptive bitrate streaming (reduce bits sent by serving lower resolution on slow connections)
- Efficient codecs (AV1 is ~50% more efficient than H.264 at same quality; huge savings at YouTube's scale)

---

## Worked Example 3 — URL Shortener

**Question:** Design a URL shortener like bit.ly. Estimate the scale.

This is a classic starter problem because it's simpler than Twitter or YouTube — a good place to practice the framework cleanly.

### Step 1 — Assumptions

- **Daily new URLs created:** 100 million (write)
- **Read-to-write ratio:** 10:1 → **1 billion redirects/day** (read)
- **URL record size:** original URL (~200 bytes) + short code (~7 bytes) + metadata (~100 bytes) ≈ **300 bytes per record**
- **Retention:** 5 years

---

### Step 2 — QPS

**Write QPS:**
```
100,000,000 / 100,000 = 1,000 write QPS
Peak write QPS = 3,000 QPS
```

**Read QPS:**
```
1,000,000,000 / 100,000 = 10,000 read QPS
Peak read QPS = 30,000 QPS
```

Still very read-heavy (10:1), but nowhere near Twitter's 5,000:1. A URL shortener is relatively simple from a QPS perspective.

---

### Step 3 — Storage

**Daily new records:**
```
100,000,000 × 300 bytes = 30 GB/day
```

**5-year total:**
```
30 GB × 365 × 5 = ~54.75 TB ≈ 55 TB
With 3× replication: ~165 TB
```

165 TB is entirely manageable — a single MySQL instance can hold this (a modern SSD server holds 20–100 TB), though you'd probably shard for read performance.

---

### Step 4 — Bottleneck

**Read QPS is the bottleneck.** 30,000 QPS at peak is fine for a relational DB with read replicas, but the *latency* requirement is tighter: a redirect should feel instantaneous (< 10 ms). This means the lookup must come from a **cache**, not from disk every time. A Redis cluster with the hot URLs (which are very Zipfian — 20% of URLs get 80% of traffic) in memory solves this completely. Cache hit rate will be extremely high.

---

### Bonus: Short Code Generation

A short code needs to be:
- Unique for each URL
- Short (7 characters is the target)
- Non-guessable (so people can't enumerate all URLs)

**7-character base-62 code** (a–z, A–Z, 0–9):
```
62^7 = 3.52 trillion possible codes
```

With 100 million new URLs/day × 365 × 5 = ~183 billion URLs over 5 years, we only consume 5% of the 3.5 trillion namespace. No shortage of codes.

---

## Worked Example 4 — WhatsApp

**Question:** Estimate WhatsApp's messaging scale.

WhatsApp is a good case study because it has *extremely* high message volume but relatively small payload sizes.

### Step 1 — Assumptions

- **DAU:** 500 million (stated publicly, circa 2023)
- **Messages sent per user per day:** ~40 (a mix of texts, occasional media)
  - ~30 are plain-text messages: ~100 bytes each
  - ~10 involve media (photos, voice notes, videos): avg ~300 KB each
- **Messages are end-to-end encrypted** (no reading on server; stored ephemerally)

---

### Step 2 — QPS

**Message QPS:**
```
500,000,000 DAU × 40 messages/day = 20,000,000,000 messages/day
= 20 billion / 100,000 = 200,000 message QPS (average)
Peak = 600,000 QPS
```

WhatsApp famously served 1 million concurrent users per server at peak, using Erlang (BEAM VM). A key reason: most "messages" are tiny, and Erlang handles millions of lightweight processes concurrently. If you're designing this from scratch, the choice of language/runtime matters.

---

### Step 3 — Storage

WhatsApp does **not** store messages permanently — they're stored only until the recipient receives them (offline delivery), then deleted. This dramatically reduces storage requirements compared to Twitter.

**Temporary storage in transit:**
- Assume at any moment, ~5% of messages are queued (recipient offline)
- 200,000 QPS × 5% × 100 bytes average = ~1 MB/s of queued message data
- Queued messages held for max 30 days → 1 MB/s × 30 days ≈ 2.6 TB total

**Media storage** is shared: WhatsApp uploads media once and delivers a reference. If you send the same viral video to 100 people, it's stored once. Approximate deduplicated media storage: a few hundred TB.

---

### Step 4 — Bottleneck

The bottleneck is **connection management**, not storage. 500 million DAU means potentially **hundreds of millions of concurrent WebSocket/XMPP connections** open at once. The engineering challenge is maintaining persistent connections at this scale with low latency — a classic "C10M problem" (10 million concurrent connections per machine). This is solved with:
- Erlang/Elixir or Go (designed for massive concurrency)
- Horizontal sharding by user ID
- Connection routing through stateless load balancers

---

## Worked Example 5 — Instagram Photo Storage

**Question:** Estimate Instagram's photo storage requirements.

### Step 1 — Assumptions

- **MAU:** 2 billion
- **DAU:** 1 billion (50% DAU/MAU ratio)
- **Posts per DAU per day:** ~0.05 (5% of daily users post; most only consume) → 50 million posts/day
- **Post breakdown:**
  - 60% photos: 50M × 60% = 30 million photos/day
  - 20% Reels (short video): 50M × 20% = 10 million videos/day
  - 20% Stories: 50M × 20% = 10 million stories/day (24-hour TTL)
- **Photo size (after upload compression):** 300 KB average
- **Video (Reel, avg 30 seconds at 2 Mbps compressed):** ~7.5 MB
- **Story:** ~500 KB (photo-like, lower quality, expires in 24h)

---

### Step 3 — Storage

**Photos (permanent):**
```
30,000,000/day × 300 KB = 9 TB/day
```

But Instagram stores **multiple resolutions** per photo (thumbnail, low-res, high-res, original) — roughly 4 versions at ~2× total size = 2× multiplier:
```
9 TB × 2 = 18 TB/day
With 3× replication: 54 TB/day
Per year: 54 × 365 = ~19.7 PB/year ≈ 20 PB/year
```

**Videos (permanent):**
```
10,000,000/day × 7.5 MB = 75 TB/day
With multiple encodings (3 quality levels × 2 overhead) = ~4× → 300 TB/day
With 3× replication: 900 TB/day ≈ 1 PB/day for Reels
Per year: ~365 PB/year ≈ 0.4 EB/year
```

**Stories (ephemeral, 24h TTL):**
```
10,000,000/day × 500 KB = 5 TB/day active storage
This is a rolling window; total is roughly 5 TB at any moment
```

**Summary:**
```
Photos:   ~20 PB/year
Videos:   ~365 PB/year = ~0.4 EB/year
Stories:  ~5 TB (rolling)
─────────────────────────────
Total new storage needed per year: ~0.4 EB
Cumulative (5 years): ~2 EB
```

This is why Instagram runs on top of Cassandra (for metadata), and custom blob storage (Haystack, then F4) for photos, and separate video infrastructure.

---

### Step 5 — Bottleneck

**Video (Reels) is the dominant storage and bandwidth bottleneck** — it dwarfs photos. At 0.4 EB/year, this is existential infrastructure. Efficient video codecs (Instagram adopted AV1 aggressively) and aggressive CDN caching (popular Reels are watched millions of times and cached at edge) are the key levers.

---

## Worked Example 6 — Google Search Index

**Question:** How big is Google's search index?

This is an estimation where we can't rely on DAU/MAU formulas — we need to reason about the web itself.

### Step 1 — Assumptions

- **Number of indexed web pages:** Google has publicly said it indexes "hundreds of billions" of pages. A common estimate is **50–200 billion pages**. Let's use **100 billion** (10^11).
- **Average indexed page size (compressed, index entry):** The raw HTML of a page might be 100 KB, but Google stores the tokenized index (word → [page, position, score] entries), not the raw HTML. An index entry per page is roughly **10 KB** (compressed inverted index data + metadata + PageRank scores + freshness signals).

### Step 2 — Raw Index Size

```
100 billion pages × 10 KB per page = 10^11 × 10^4 bytes = 10^15 bytes = 1 PB
```

But Google also stores:
- Multiple snapshots (to detect changes and refresh scores)
- Multiple index shards at different freshness levels (real-time news index vs. general web)
- Redundancy (typically 3× replication)

```
1 PB × 3 (snapshots) × 3 (replication) = 9 PB ≈ ~10 PB for the core index
```

Add the raw crawled pages (for reprocessing, link graph extraction, ML training): another **10–50 PB**.

**Total Google web data: likely on the order of 10s to 100s of PBs** — consistent with estimates that Google operates multiple exabytes of total storage across all products (Search, Gmail, Drive, YouTube, Photos, etc.).

---

## Common Patterns and Shortcuts

After doing dozens of estimations, certain patterns emerge. Keep these in your toolkit:

### The QPS → Servers formula

A typical commodity web server handles:
- **~10,000 simple QPS** (e.g., a Redis cache GET)
- **~1,000 moderate QPS** (e.g., API server with some business logic)
- **~100 heavy QPS** (e.g., database write with transactions)

If you have 100,000 QPS and each server handles 1,000 QPS: you need **100 servers**. This gives you a rough sense of fleet size, which informs cost and operational complexity.

### The "1% active" rule

For large consumer platforms, at any given second, roughly 1% of DAU is actively making a request. If you have 100 million DAU, roughly 1 million users are active at any second. This translates to ~1 million QPS (if each active user makes 1 request/second), which can be used as a cross-check on your bottom-up calculation.

### The Zipf distribution and caching

In most content systems, item popularity follows a power law: ~80% of traffic hits ~20% of content (Pareto principle), often even more extreme (1% of content gets 50% of traffic). This means caching is extremely effective:

```
If cache size = 1% of dataset, hit rate ≈ 50–80%
If cache size = 10% of dataset, hit rate ≈ 90–95%
```

Whenever you compute storage needs, ask: "What fraction needs to be in cache for the system to be fast?" This bounds your RAM requirements.

### Storage growth rate vs. total storage

Don't just compute total storage at year 5. Compute the **daily growth rate** and the **year-over-year trajectory**. If you're growing at 1 PB/year, adding a new datacenter is not a one-time event — it's a recurring operational need.

### Read replicas and the write/read split

Almost every high-traffic data system uses **read replicas**: one primary node accepts writes and propagates changes to N replica nodes that serve reads. The number of replicas needed is:

```
Replica count = Read QPS / Read QPS per single replica
```

If each replica handles 10,000 QPS and you need 100,000 read QPS: **10 replicas**. This is why many production systems have 10–20 read replicas behind a single primary.

---

## How to Communicate During an Interview

Estimation is partly a math exercise and partly a communication exercise. Interviewers are watching how you *think*, not just whether you get the right number.

### Talk through your reasoning

Don't just write numbers on the whiteboard. Say what you're assuming and why. "I'll assume 50% of MAU are daily active — that's a standard assumption for social apps, though it could be lower for something like LinkedIn." This shows calibration: you know the assumption is debatable.

### Round aggressively

`86,400 seconds` is `100,000 seconds` for estimation purposes. `12,800` is `10,000`. `7.3 million` is `10 million`. Rounding keeps the math in your head and the reasoning transparent. The goal is an order of magnitude, not two significant figures.

If precision matters, you can always compute the exact version afterward. But in an interview, someone who computes `86,400 × 200,000,000 = 17,280,000,000,000` with a pencil is less impressive than someone who says "roughly 10 billion, call it 10^10."

### Flag your bottleneck

After computing the numbers, don't just report them. Say: "The read QPS is 500,000 — that's the constraint that drives everything. We'll need aggressive caching to avoid that hitting the database." This shows architectural thinking, not just arithmetic.

### Know when to stop

Some interviewers want a deep dive on every number. Others want you to spend 5 minutes on estimation and move on to design. Read the room. If the interviewer is nodding and moving forward, don't over-explain. If they look skeptical about a number, defend your assumption or adjust it.

### Use powers of 10

Express final answers in powers of 10 when possible. "About 10^6 QPS" is clearer than "a million." It makes the magnitude unambiguous and makes cross-comparison easy (is 10^6 bigger or smaller than 10^5? Immediately obvious).

---

## Common Mistakes

### Mistake 1: Confusing MB and Mbps

Storage is in bytes. Bandwidth is in bits per second. 1 Mbps = 125 KB/s. Confusing these will give you bandwidth estimates that are off by 8×. Always be explicit: "200 KB per request × 10,000 QPS = 2,000,000 KB/s = 2 GB/s egress."

### Mistake 2: Forgetting replication

Raw storage capacity and actual storage used are different. If you say "we need 10 TB of storage," but your system uses 3× replication, you actually need 30 TB of disk. Don't forget the multiplier.

### Mistake 3: Confusing average and peak

Your system must be designed for **peak load**, not average. Peak is typically 2–3× average for most consumer apps, and can be much higher for event-driven systems (New Year's Eve for messaging apps, Black Friday for e-commerce). Always state both and size for peak.

### Mistake 4: Ignoring metadata

When estimating storage, beginners estimate only the payload. But every object also has metadata: a tweet has text (300 bytes) but also user ID, timestamp, reply_to ID, like count, retweet count, location, language, etc. — easily another 200 bytes. For small objects, metadata can double the storage.

### Mistake 5: Not cross-checking

If your estimate says "1 billion servers," something is wrong. If it says "1 byte of storage," something is also wrong. After computing, do a sanity check: does this feel plausible given what you know about real systems? Twitter is known to have ~1,000–5,000 servers in their main datacenter cluster. If your estimate produces 10 million servers for a similar scale, re-examine your assumptions.

### Mistake 6: Starting with the formula before understanding the question

Before touching any numbers, make sure you understand *what* you're estimating and *why*. Is the question about the write path or the read path? About a new feature or the whole system? About peak load or steady state? Taking 30 seconds to clarify saves 5 minutes of re-doing calculations.

---

## Questions to Sit With

These questions don't have clean textbook answers. They require you to reason from first principles — which is the point.

1. **Twitter builds a trending topics feature.** Every tweet must be analyzed in real-time to detect trending hashtags. How does the write QPS constraint change when you add this requirement? What new bottleneck appears?

2. **A video platform wants to cut storage costs by 30%.** Without reducing quality or deleting content, what are the levers? (Think: codec efficiency, tiered storage, deduplication, resolution downsampling for old content.)

3. **WhatsApp wants to add read receipts globally** (showing when every message was read). What new storage and write-path requirements does this introduce? Is it feasible at 200,000 message QPS?

4. **You're designing a ride-hailing app's location tracking system.** Every driver reports GPS location every 5 seconds. With 1 million active drivers, what's the write QPS? What storage does this produce if you keep 24 hours of location history?

5. **Your company's API serves 50,000 QPS today.** The business expects 10× growth in 2 years. Your current architecture has a single primary database. At what QPS does the primary become the bottleneck, and what's your migration path?

6. **You're estimating the cost of a new service** before it launches. You know: ~1 million requests/day, 100 KB response size, $0.09/GB egress from AWS. What is the monthly egress cost? Is this worth optimizing?

7. **Estimate how many engineers work at Google.** What assumptions do you need? What signals can you reason from (engineering headcount at FAANG is ~20–30% of total headcount; Google's total headcount is ~180,000)?

8. **Netflix serves 200 million subscribers.** If 30% watch simultaneously at 8 pm ET on a Friday, what is the concurrent stream count? At 5 Mbps per stream (1080p), what is total egress bandwidth at peak?

---

## A Final Note on Precision vs. Accuracy

There is a classic distinction in measurement: **precision** (how specific your answer is) and **accuracy** (how close to the truth it is). A highly precise answer (`3,141,592 QPS`) that is wrong is worse than an approximate answer (`~3 million QPS`) that is right.

Envelope estimation is a tool for accuracy, not precision. You are building a map. A map doesn't have to show every blade of grass — it has to show the mountains and the rivers, at the right scale. When you can correctly identify that a system is compute-bound vs. storage-bound, that it needs a CDN vs. doesn't, that it can fit on three servers vs. requires a fleet of thousands — you have the information you need to design well.

Do not let the absence of exact data stop you from estimating. The right response to "I don't know how many users this system will have" is not paralysis — it is: "Let me state a reasonable assumption, flag that it's an assumption, and show you what the system looks like at that scale. We can always revise."

That combination — confident reasoning from explicit assumptions — is what distinguishes a senior engineer's estimation from a junior engineer's guess. Practice it until it is reflex.

---

*Last updated: June 2026*
