# Observability & SRE: Knowing Your System Is Healthy

## The Question Every Interviewer Eventually Asks

You've just finished designing a system. The interviewer nods and says: *"Great. Now how do you know it's working?"*

This is the observability question, and it trips up a surprising number of candidates. They've spent 45 minutes carefully designing a distributed system — sharding, replication, caching, queues — and then completely stall when asked how they'd detect a problem.

Observability is the ability to understand what's happening inside your system by examining its outputs. A system is observable if you can answer "what's broken and why" without writing new code or deploying new probes. This chapter covers everything you need to answer that question confidently.

---

## SLI, SLO, SLA: The Language of Reliability

These three terms form the foundation of modern reliability engineering. Every serious system design conversation eventually involves them, and conflating them is a quick way to signal inexperience.

### SLI — Service Level Indicator

An SLI is a **measurement**. It's a specific metric that captures some aspect of service quality from the user's perspective. The key word is *from the user's perspective* — not from your server's perspective.

Good SLIs measure things users actually care about:
- **Availability**: what fraction of requests succeeded?
- **Latency**: what fraction of requests completed in under 200ms?
- **Throughput**: how many requests per second can we handle?
- **Error rate**: what fraction of requests returned an error?
- **Freshness**: how old is the newest data a user can read? (relevant for caches and pipelines)
- **Correctness**: what fraction of responses contained the right answer? (hard to measure, but real)

Bad SLIs measure things that don't directly affect users:
- CPU utilization (a server at 90% CPU might be perfectly healthy)
- Memory usage (not inherently bad)
- Disk space (not useful until it's actually full)
- Network bandwidth (doesn't tell you if users are getting good service)

**SLIs are ratios**, not raw counts. "99.5% of requests returned HTTP 2xx" is an SLI. "100 errors in the last hour" is not — it lacks context (100 errors out of 100 requests is catastrophic; 100 errors out of 10 million is trivial).

### SLO — Service Level Objective

An SLO is a **target** for an SLI. It's the threshold you commit to internally:

```
SLI: fraction of homepage requests completing in under 300ms
SLO: 99.9% of homepage requests complete in under 300ms, measured over a 30-day rolling window
```

The SLO is the number your team owns and is responsible for hitting. It drives engineering priorities — if you're at 99.7% and your SLO is 99.9%, that gap is a queue of work to do.

**SLOs have a time window.** "99.9% availability" means nothing without specifying *over what period*. Common windows are 30-day rolling (good for operational response) and calendar quarter (good for capacity planning).

**SLOs are set below theoretical maximum.** If your system is capable of 99.99%, you might set an SLO of 99.9%. The gap is your **error budget** — the room to fail safely.

### SLA — Service Level Agreement

An SLA is a **contract**. It's a formal promise to customers with legal and financial consequences for violation:

```
SLA: we guarantee 99.9% monthly uptime. If we fall below this, we credit 
     10% of your monthly bill for each 0.1% below the threshold.
```

SLAs are always weaker than SLOs. If your SLO is 99.9%, your SLA should be 99.5% — because you need headroom to catch SLO breaches before they become SLA violations and trigger refunds.

**The hierarchy:**
```
Theoretical maximum: 99.99%
        ↓
Internal SLO: 99.9%   ← what your team targets
        ↓
External SLA: 99.5%   ← what you promise customers
        ↓
Reality: 99.95%       ← what you're actually achieving
```

---

## Error Budgets: Making Reliability a Resource

The error budget is one of the most important ideas in SRE (Site Reliability Engineering), introduced by Google's SRE team. It reframes reliability from "reliability is good, maximize it" to "reliability has a cost, manage it deliberately."

### The calculation

If your SLO is 99.9% availability over a 30-day window:

```
Total time in 30 days: 30 × 24 × 60 = 43,200 minutes
Allowed downtime (0.1%): 43,200 × 0.001 = 43.2 minutes
```

Your error budget is **43.2 minutes per month** of downtime. That's the resource you have to spend.

### How teams use error budgets

**When budget is healthy (you have >50% remaining):**
- Ship features faster, with less testing
- Deploy more frequently
- Try riskier experiments
- You have room to absorb failures

**When budget is nearly exhausted (you have <10% remaining):**
- Freeze feature deployments
- Focus all engineering on reliability improvements
- Postmortems for every incident
- No risky changes until budget recovers next month

The error budget creates a shared incentive between product teams (who want to ship fast) and reliability teams (who want stability). Both teams own the budget jointly. If product ships a buggy feature that burns the budget, they lose the ability to ship the next feature. The budget is a forcing function for quality.

### Error budget policies

Smart organizations write explicit policies:

```
Error Budget Policy for Payments Service:
- If budget remaining > 50%: normal deployment cadence (2/day)
- If budget remaining 20–50%: reduced cadence (2/week), postmortem required for all P1 incidents
- If budget remaining < 20%: deployment freeze, emergency reliability sprint
- If budget exhausted: all feature work stops, reliability review before any deploy
```

---

## The Three Pillars of Observability

Modern observability is structured around three types of telemetry data. Every monitoring tool you use generates one of these types.

```
                    Observability
                   /      |       \
               Metrics   Logs   Traces
```

### Pillar 1: Metrics

Metrics are **numeric measurements over time**. They're aggregated — instead of recording every individual request, you record statistics: counts, rates, percentiles, gauges.

**Characteristics:**
- Cheap to store (just numbers, not full context)
- Easy to alert on (threshold comparisons)
- Good for spotting trends and anomalies
- Bad for root-cause analysis (you know *that* it's broken, not *why*)

**Types of metrics:**

*Counter* — a value that only goes up. Request count, error count, bytes written.
```
http_requests_total{method="GET", path="/api/users", status="200"} 1,452,391
```

*Gauge* — a value that goes up and down. Current active connections, memory usage, queue depth.
```
active_connections 1,847
memory_usage_bytes 3,221,225,472
```

*Histogram* — distribution of values in configurable buckets. Used for latency.
```
http_request_duration_seconds_bucket{le="0.1"} 89,000
http_request_duration_seconds_bucket{le="0.25"} 94,200
http_request_duration_seconds_bucket{le="0.5"} 98,500
http_request_duration_seconds_bucket{le="1.0"} 99,800
http_request_duration_seconds_count 100,000
```
From this histogram, you can calculate P50, P95, P99 latency without storing every individual request duration.

**Key metrics to track for any service:**

The **RED method** (for request-driven services):
- **R**ate — requests per second
- **E**rrors — error rate (fraction or count)
- **D**uration — latency distribution (P50, P95, P99)

The **USE method** (for resources/infrastructure):
- **U**tilization — how busy is the resource? (CPU%, disk I/O %)
- **S**aturation — how much work is queued? (run queue length, network buffer)
- **E**rrors — hardware errors, packet drops

**Prometheus** is the de facto standard for metrics collection. It scrapes metrics from HTTP `/metrics` endpoints and stores them in a time-series database. **PromQL** is its query language:

```promql
# Request rate over last 5 minutes
rate(http_requests_total[5m])

# Error rate as percentage
100 * sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))

# 95th percentile latency
histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m]))
```

**Grafana** visualizes Prometheus data. You build dashboards with graphs, tables, and alert rules.

### Pillar 2: Logs

Logs are **discrete records of events**. Every time something notable happens in your application, it emits a log line. Unlike metrics (which aggregate), logs preserve individual events with full context.

```
{"timestamp":"2024-01-15T10:23:41.542Z","level":"ERROR","service":"payments",
 "trace_id":"a3f2b1c4d5e6","user_id":"usr_789","amount":5000,"currency":"USD",
 "error":"insufficient_funds","message":"Payment declined"}
```

**Characteristics:**
- Expensive to store (full text, potentially millions per second)
- Rich context for debugging (you can see exactly what happened)
- Bad for alerting (too noisy, hard to threshold)
- The answer to "why did this specific request fail?"

**Structured vs. unstructured logs:**

*Unstructured* (bad):
```
2024-01-15 10:23:41 ERROR Payment declined for user 789 amount $50.00 error: insufficient funds
```

*Structured JSON* (good):
```json
{"timestamp": "2024-01-15T10:23:41Z", "level": "ERROR", "user_id": "789", 
 "amount": 5000, "error": "insufficient_funds"}
```

Structured logs can be queried programmatically. You can filter: `user_id = "789" AND level = "ERROR" AND timestamp > "2024-01-15"`. Unstructured logs require regex parsing, which is fragile and slow.

**Log levels:**
- `DEBUG` — verbose, disabled in production
- `INFO` — normal operations ("user logged in", "payment processed")
- `WARN` — something unexpected but not breaking ("cache miss rate elevated", "retry attempt 2/3")
- `ERROR` — something failed but the service is still running ("payment failed", "database query timeout")
- `FATAL` / `CRITICAL` — the process is about to crash

**Log aggregation stack:**

In production, logs from hundreds of pods go through an aggregation pipeline:

```
Application → Fluentd/Fluent Bit (log shipper) → Elasticsearch or Loki
                                                       ↓
                                               Kibana / Grafana (query UI)
```

**Elasticsearch + Kibana** (ELK stack) is the traditional choice. Powerful but expensive (indices are large).

**Loki + Grafana** is the modern alternative. Loki indexes only metadata (labels like `service`, `env`, `pod`), not the full log content. Much cheaper to store. You query by label first, then grep the log content. Trade-off: slower for arbitrary full-text search.

### Pillar 3: Distributed Traces

Traces are **records of a request's journey through multiple services**. In a microservices architecture, a single user request might touch 10 different services. Traces show the entire causal chain with timing.

```
User Request (total: 342ms)
  └── API Gateway (5ms)
       └── Auth Service (12ms)  ✓
       └── Product Service (280ms)  ← SLOW
            └── Database Query (270ms)  ← ROOT CAUSE: missing index
       └── Inventory Service (8ms)  ✓
```

Without tracing, you'd know the API is slow but have no idea which service or query is responsible. With tracing, you immediately see that the DB query in Product Service takes 270ms.

**How tracing works:**

Every service in the request path propagates a **trace ID** (a UUID generated at the entry point) via HTTP headers:

```
Client → API Gateway
  Sets header: X-Trace-Id: a3f2b1c4-d5e6-7890-abcd-ef1234567890
               X-Span-Id: 1111111111111111  ← this service's span

API Gateway → Product Service
  Passes header: X-Trace-Id: a3f2b1c4-d5e6-7890-abcd-ef1234567890
                 X-Parent-Span-Id: 1111111111111111
                 X-Span-Id: 2222222222222222  ← new span for this service
```

Each service records its span (start time, end time, metadata) and sends it asynchronously to a trace collector. The collector assembles spans with the same trace ID into a complete trace tree.

**Standards and tools:**

**OpenTelemetry** (OTel) is now the industry standard for generating traces (and metrics and logs). It's a vendor-neutral instrumentation framework — you instrument your code once, and the data can be sent to any backend.

**Jaeger** and **Zipkin** are open-source trace storage and query UIs.

**AWS X-Ray**, **Google Cloud Trace**, **Datadog APM**, and **Honeycomb** are commercial options.

**Sampling:**

You can't store every trace — a service at 10,000 RPS generates 10,000 traces per second, which is too expensive. **Sampling** records only a fraction:

- **Head sampling** — decide at the start of a request whether to record it (simple, but you might miss rare errors)
- **Tail sampling** — record all spans, but only persist the trace if it was "interesting" (slow, errored). More accurate, harder to implement. Requires keeping all spans in a buffer until the request completes.

A typical production configuration: record 1% of successful requests, 100% of errored/slow requests.

---

## Alerting Philosophy

Having metrics is useless if you're not alerted when they go bad. But bad alerting is almost as harmful as no alerting — alert fatigue causes oncall engineers to ignore pages, which means the real emergencies get missed.

### Alert on symptoms, not causes

**Bad alert:** "CPU utilization > 80%"
**Good alert:** "Error rate > 0.1%"

CPU at 80% might be fine — maybe you're just doing heavy computation. Error rate at 0.1% means users are failing. Alert on what users experience, not on infrastructure metrics.

**Bad alert:** "Disk usage > 90%"
**Good alert:** "Disk will be full in less than 4 hours at current fill rate"

The first triggers a flood of alerts as you hover around 90%. The second gives you time to react to an *actual* imminent problem with a prediction model.

### The on-call cost

Every alert that wakes someone up at 3am costs time, attention, and emotional energy. A good alerting philosophy treats this as a cost to minimize:

- **Actionable**: every alert should have a defined response. If the response is "wait and see," it shouldn't be an alert.
- **Urgent**: if it can wait until business hours, it probably should.
- **Novel**: if you've paged the same alert 10 times this week without fixing the root cause, you have a toil problem.

### Alert severity tiers

```
P1 (Page immediately):
  - Service completely down
  - Error rate > 5% for > 5 minutes
  - Data loss or corruption detected
  
P2 (Page during business hours):
  - Error rate 1–5% for > 15 minutes
  - Latency P99 > 2x normal for > 10 minutes
  - SLO burn rate high (on track to exhaust budget in < 24 hours)

P3 (Create ticket, no page):
  - Elevated error rates but well within SLO
  - Approaching capacity thresholds
  - Degraded but functional
```

### Burn rate alerting

**Burn rate** is how fast you're consuming your error budget relative to the rate that would exhaust it exactly by end of the window. A burn rate of 1.0 means you'll exactly exhaust the budget. A burn rate of 2.0 means you'll exhaust it in half the time.

```
If SLO = 99.9% over 30 days (43.2 minutes error budget):

Burn rate 1.0 = consuming 1/30 of budget per day (fine)
Burn rate 14.4 = consuming the entire 30-day budget in 2 days → PAGE IMMEDIATELY
Burn rate 6.0 = consuming the entire budget in 5 days → page within 1 hour
```

Google's SRE workbook recommends a multi-window, multi-burn-rate alerting strategy:

```
Alert if: burn rate > 14.4 AND window = 5 minutes (catastrophic, act now)
Alert if: burn rate > 6.0 AND window = 1 hour (severe, act within hours)
Alert if: burn rate > 3.0 AND window = 6 hours (significant, act today)
Alert if: burn rate > 1.0 AND window = 3 days (slow burn, schedule work)
```

This catches both sudden catastrophic failures (first rule) and slow persistent degradation (last rule) while minimizing false positives.

---

## Dashboards: The Single Pane of Glass

A good dashboard tells you the system's health at a glance. The classic structure:

### Service dashboard layout

```
Row 1 — Health Summary (traffic lights: RED/YELLOW/GREEN)
  [Availability SLO: 99.97% ✓]  [P99 Latency: 187ms ✓]  [Error Rate: 0.03% ✓]

Row 2 — Request Flow
  [Requests/sec (rate)]  [Error rate (%)]  [P50/P95/P99 latency]

Row 3 — Upstream Dependencies
  [Database latency]  [Cache hit rate]  [Queue depth]

Row 4 — Infrastructure
  [CPU %]  [Memory %]  [Active connections]
```

**The golden rule of dashboards:** show only what you'll actually look at. A dashboard with 100 graphs means no one reads any of them. 8–12 graphs, organized in a logical reading order (top = user-facing, bottom = infrastructure), is the target.

---

## The Incident Lifecycle

Observability tools only help if you have a process for responding to what they surface.

### Detection → Response → Resolution → Postmortem

**Detection:** alert fires (or a user reports an issue, which is a signal your alerting failed)

**Response:**
1. Acknowledge the alert (stops escalation)
2. Assess severity: is this a complete outage or degradation?
3. Communicate: notify stakeholders via status page / Slack channel
4. Triage: use metrics to identify which service is affected, traces to find the slow/failing component, logs to understand the root cause

**Mitigation (not necessarily resolution):** restore service first, fix root cause second
- Rollback the last deployment (if deploy-correlated)
- Redirect traffic away from failing instance
- Increase timeouts/retries
- Enable feature flag to disable the broken feature
- Scale up resources if capacity-related

**Resolution:** the system is healthy again

**Postmortem:** a blameless written analysis:
```
Incident Report: 2024-01-15 Payment Slowness (2 hours, P1)

Timeline:
  10:23 UTC — P99 latency exceeded SLO threshold, alert fired
  10:27 UTC — Oncall acknowledged
  10:35 UTC — Identified slow DB query via traces
  11:18 UTC — Index added, query plan improved, latency normalized
  12:24 UTC — SLO recovered (error budget burn rate below 1.0)

Root cause: new feature deployed at 10:00 UTC added an unindexed join 
  on the payments table (200M rows), causing full table scan on every checkout.

Action items:
  [P1] Add DB slow query alerting (catches this earlier)
  [P2] Add EXPLAIN ANALYZE to deployment checklist for DB-touching PRs
  [P3] Proactively add index to 3 other similar queries identified in audit
```

The postmortem is blameless: the goal is systemic fixes, not assigning fault to individuals.

---

## Observability in System Design Interviews

When an interviewer asks "how do you know your system is healthy?", here's the structure of a complete answer:

### The answer template

**"I'd set up observability across three dimensions:"**

1. **Metrics (the what):** I'd instrument the service with RED metrics — requests/sec, error rate, P50/P95/P99 latency — and expose a `/metrics` endpoint for Prometheus to scrape. I'd set SLOs: 99.9% availability, P99 < 200ms. Error budget alerting would page me if burn rate exceeds 6x for more than an hour.

2. **Logs (the why):** All services emit structured JSON logs with trace IDs, user IDs, and relevant context. Errors include the full exception. Logs ship to Elasticsearch (or Loki for cost efficiency). When an alert fires, I use logs to understand the specific requests that failed.

3. **Traces (the where):** OpenTelemetry instrumentation propagates trace IDs through all service calls. I'd sample 1% of healthy requests and 100% of errors and slow requests. When latency spikes, traces show me exactly which service and which query is responsible.

**"For the specific design:"** (tailor this to the problem)

In a payment system: I'd also track business metrics — conversion rate, payment success rate by payment processor, average checkout time. If the technical metrics look fine but conversion drops, something subtle is wrong that purely technical metrics would miss.

In a news feed system: I'd track freshness (how old is the newest item users see?), fan-out queue depth (are we keeping up with writes?), and cache hit rate (is the cache effective?).

---

## Infrastructure as Code and Change Management

One often-overlooked aspect of observability: you can't easily debug incidents if you don't know what changed. The complementary practice to observability is **making all changes visible**.

**Deployment markers on dashboards:** When a deploy happens, mark it on your latency/error-rate graphs as a vertical line. The moment you see latency spike at the exact same time as a deploy line, you know to rollback.

**Configuration management:** Infrastructure defined in code (Terraform, CloudFormation) means changes are reviewed in PRs and logged in git history. "What changed in the last 4 hours?" has a definitive answer.

**Feature flags:** Separate deployment from release. Deploy code that's dark (flag off). Turn it on gradually (1% → 10% → 100%). If the 1% rollout shows elevated errors, turn it off immediately — no rollback deploy needed.

---

## Key Metrics for Specific System Types

### Web API
- Request rate, error rate, latency (RED)
- Cache hit rate
- Active database connections
- Queue depth (if using job queues)

### Database
- Query latency (P50, P95, P99)
- Queries per second
- Active connections vs connection pool size
- Replication lag (for replicas)
- Lock wait time
- Slow query count

### Message queue (Kafka/SQS)
- Consumer lag (most important — how far behind are consumers?)
- Messages per second (produce and consume)
- Error rate
- Partition skew

### Cache (Redis)
- Hit rate (misses means more load on the database)
- Eviction rate (high means cache is undersized)
- Memory usage vs maxmemory
- Command latency
- Connected clients

### Storage service
- Upload/download success rate
- TTFB (time to first byte)
- Throughput (bytes/sec)
- Error rate by operation type

---

## Summary

| Concept | One-liner |
|---------|-----------|
| **SLI** | A measurement of service quality (e.g., 99.7% success rate) |
| **SLO** | Your internal target for that SLI (e.g., must be ≥ 99.9%) |
| **SLA** | A contract promising customers a weaker version of your SLO |
| **Error budget** | The amount of unreliability your SLO permits; a resource to spend |
| **Metrics** | Numeric time-series; cheap; good for alerting |
| **Logs** | Event records; expensive; good for debugging |
| **Traces** | Request journeys across services; good for latency attribution |
| **RED** | Rate / Errors / Duration — the right metrics for request-driven services |
| **USE** | Utilization / Saturation / Errors — the right metrics for resources |
| **Burn rate** | How fast you're consuming error budget; key alerting signal |
| **Postmortem** | Blameless retrospective after an incident; produces systemic fixes |

---

*Previous: [system-design-storage.md](system-design-storage.md) — Block, file, and object storage*
*Series index: see [system-design-classic-problems-3.md](system-design-classic-problems-3.md)*
