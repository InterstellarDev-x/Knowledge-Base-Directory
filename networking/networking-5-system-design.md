# Networking — Part 5: System Design

[Networking](README.md) · Part 5 of 7 · [Interactive lab](README.md#five-interactive-experiments)

> **Goal:** Design the request path for a store that serves product photos, accepts orders and stays usable when one dependency slows down.

## Follow one request

```mermaid
flowchart TD
    U[Browser] --> E[CDN edge]
    E -->|Fresh public photo| H[Return cached bytes]
    E -->|Photo miss| O[Object storage]
    E -->|Uncached API traffic| L[Layer 4 load balancer]
    L --> G[Layer 7 gateway terminates TLS]
    G -->|GET /products| C[Catalog replicas]
    G -->|POST /orders| A[Order service]
    A -->|Reserve stock via gRPC| I[Inventory]
    A --> DB[(Orders database)]
```

This is one possible layout. A managed edge can combine several of these roles. Draw the boxes separately in an interview when you need to explain which component owns a decision.

### Which way does a proxy face?

A **forward proxy** represents clients. An office browser might send outbound requests through a corporate proxy. A **reverse proxy** represents servers. The store advertises one hostname and sends incoming requests to private backends. In both cases, ask where TLS terminates. A proxy forwarding encrypted bytes cannot inspect the HTTP path without decrypting them.

### L4 or L7?

| Decision | Layer 4 | Layer 7 |
|---|---|---|
| What gets assigned? | A transport flow, often a TCP connection | An application request or stream |
| Typical inputs | Source and destination addresses, ports and protocol | Host, path, method and headers |
| Store example | Spread connections across gateways | Route `/orders` and `/products` to different services |
| Trade-off | Can pass TLS through, but a busy connection can overload one target | Can enforce HTTP policy, but needs protocol parsing and access to plaintext |

An **API gateway** is a reverse proxy with API-specific responsibilities. It can validate tokens, enforce rate limits and attach request IDs. The order service still checks whether the caller may access a particular order.

**Interview question · Why can requests be uneven with an equal connection count?** A single HTTP/2 connection can carry many streams. If one connection carries most of the traffic, an L4 balancer keeps that workload on one target. Measure active streams and request latency per backend.

## Keep hot data close

On a cache miss, the CDN retrieves the photo from the origin. On a fresh hit, the edge can serve it locally. The **cache key** decides which requests share a representation. Include relevant variants such as image size. Avoid storing personal order responses in shared caches.

When a merchant replaces a photo, choose an invalidation strategy.

- **Versioned URL.** Publish `shoe.a92c.webp` and update the product page. Old cached images remain valid for old URLs. Remember that the page linking to them can itself be stale.
- **Purge.** Invalidate the old URL at the CDN when the URL must stay stable. Purge propagation takes time and cannot clear every browser cache.
- **Short freshness lifetime.** Permit an agreed period of staleness and use an ETag to validate efficiently. A burst of simultaneous misses can overload the origin. Coalesce identical in-flight lookups where possible.

## What state belongs on a backend?

**Sticky sessions** use a cookie or another routing key to keep a client on one backend. This can preserve a local cart until that server fails. For a cart that must survive failure, store the cart in shared durable storage. Affinity can still help cache locality.

**Consistent hashing** assigns a key to a backend with limited remapping when membership changes. In a simple ring, move clockwise from the key to the first server token.

```text
Clockwise token order, wrapping after 99

Before     A(10) ── key(32) ─────────── B(60) ── C(90)
After      A(10) ── key(32) ── D(40) ── B(60) ── C(90)
```

Only keys in (10, 40] move from B to D in this example. Multiple virtual tokens per server improve balance. One very popular product can still overload its owner. Replicate hot reads or cache them at the edge.

## Service calls with gRPC

Use a contract to define what the order service sends to inventory.

```proto
syntax = "proto3";
service Inventory {
  rpc Reserve(ReserveRequest) returns (Reservation);
}
message ReserveRequest {
  string order_id = 1;
  string sku = 2;
  uint32 quantity = 3;
}
message Reservation {
  string reservation_id = 1;
}
```

Protocol Buffers encode structured messages using field numbers. Keep those numbers stable and reserve deleted numbers. gRPC generates client and server interfaces and commonly transports messages over HTTP/2. A reservation fits a unary RPC. A live stock feed might use server streaming. Client streaming and bidirectional streaming are also available.

The schema alone cannot prevent duplicate reservations. Store the outcome alongside a unique operation key, atomically with the reservation. Repeating the same operation returns the recorded outcome. Reject reuse of that key with a different payload.

## Stop a slow dependency from taking down the store

Imagine a 500 ms request deadline. The gateway and order service have already used 100 ms. Reserve 50 ms to finish the response. Inventory has **350 ms left**, including queues, attempts and backoff.

```mermaid
sequenceDiagram
    participant O as Orders
    participant I as Inventory
    O->>I: Reserve with operation key K
    Note over O: 150 ms timeout, outcome unknown
    Note over O: Wait 35 ms of randomized backoff
    O->>I: Retry with the same K, at most 165 ms left
    I-->>O: Existing reservation for K
```

1. **Propagate the deadline.** Subtract elapsed time at each hop. A timeout tells you the caller stopped waiting. The server might already have committed.
2. **Bound retries.** Retry transient failures only when repetition is safe. If three layers each make three attempts, a single request can produce 27 calls to the deepest service. Pick one retry owner.
3. **Add jitter.** For retry number `n` starting at zero, choose a random wait between zero and `min(cap, base × 2ⁿ)`. Skip the retry if it cannot fit the remaining budget.
4. **Limit concurrency.** Give inventory a bounded queue and a separate worker budget so a slowdown cannot consume every catalog worker.
5. **Use a circuit breaker.** In the closed state, calls pass through. When failures exceed a threshold over a meaningful sample, open the circuit and fail quickly. After a cooldown, allow a few half-open probes. Close on recovery or reopen on failure.

For a stock outage, browsing can continue with a delayed availability indicator. Checkout should report a pending or failed reservation until the outcome is known. Never claim success based on cached stock.

**Interview check:** Which graphs would expose a retry storm? Compare incoming order rate with inventory attempt rate, queue wait, deadline expirations and successful reservations. Rising attempts with flat order traffic are a clue.

Further reading includes [load balancing](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/what-is-load-balancing.html), [HTTP caching](https://www.rfc-editor.org/rfc/rfc9111.html), [gRPC concepts](https://grpc.io/docs/what-is-grpc/core-concepts/) and [timeouts, retries and jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/).

---

[4. Web security and performance](networking-4-web-security.md) · [All lessons](README.md) · [6. TCP and IP deep dive](networking-6-deep-dive.md)
