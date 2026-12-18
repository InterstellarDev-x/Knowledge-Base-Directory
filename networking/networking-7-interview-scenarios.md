# Networking — Part 7: Interview Scenarios

[Networking](README.md) · Part 7 of 7 · [Interactive lab](README.md#five-interactive-experiments)

Try answering each prompt aloud in 30 seconds. State your assumptions, trace the mechanism and name one observation that would change your answer. Expand the notes to compare.

## 1. What happens when you type google.com into a browser?

<details>
<summary>Reveal the request path</summary>

Assume an HTTPS navigation with no cached response or reusable connection. The browser resolves the hostname, selects an address and establishes a secure connection. A common path is TCP followed by TLS and HTTP/2. If the browser knows HTTP/3 is available, it can use QUIC with TLS instead. The browser verifies the site's identity, sends the HTTP request, processes redirects if any and starts parsing HTML as it arrives. Scripts, fonts and images may trigger more requests.

**Follow-up · What can disappear on a second visit?** A fresh cached response can avoid the network. A reused connection can skip connection setup even when the browser needs new data. Check the browser's transfer size and timing breakdown.

</details>

## 2. Why does the first request take 300 ms and the next one 90 ms?

<details>
<summary>Reveal a timing budget</summary>

Suppose DNS takes 50 ms, RTT is 80 ms and processing takes 10 ms. A new TCP and TLS 1.3 connection takes 160 ms to set up. The request and first response byte take another 90 ms. That totals 300 ms. Reusing the connection leaves 90 ms.

**Follow-up · How would you prove it?** Compare DNS, connection, TLS and waiting times for both requests. Some tools include TLS inside connection time, so avoid double counting. If setup is unchanged, compare server traces for cold starts, cache misses or database pool waits.

</details>

## 3. How can a server accept a million TCP connections on port 443?

<details>
<summary>Reveal what makes each connection unique</summary>

A listening socket can accept many connected sockets. TCP distinguishes them by source IP, source port, destination IP and destination port. Clients with different IPs can reuse the same source port. At a million connections, memory per socket, file descriptors, CPU and the event loop become capacity questions.

**Follow-up · Could a single client IP open all million to one server IP on 443?** No. That fixes three tuple fields, leaving only the 16-bit source port. A shared NAT gateway can face a similar limit.

</details>

## 4. Why does an API work in Postman but fail in the browser?

<details>
<summary>Reveal how to separate a preflight failure from a response failure</summary>

First compare URL, method, credentials and headers. Postman does not enforce browser CORS rules. In the browser network panel, check whether OPTIONS was sent and whether the actual request followed. A rejected preflight can prevent the actual request. A missing CORS header on the actual response can hide a successful result from JavaScript.

**Follow-up · Should the UI automatically retry a failed purchase?** The operation may already have succeeded. Check its status using a stable operation ID, or retry with the same idempotency key if the API supports it.

</details>

## 5. What happens when a WebSocket server dies?

<details>
<summary>Reveal a reconnect and replay design</summary>

The connection may close immediately or go silent until a heartbeat times out. A load balancer can route a new connection to another server. The client reconnects with randomized backoff, authenticates again and restores subscriptions.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Server A
    participant B as Server B
    participant L as Shared event log
    A-->>C: Event 41
    Note over C,A: Connection lost
    C->>B: Reconnect and resume after 41
    B->>L: Read retained events after 41
    L-->>B: Events 42 and 43
    B-->>C: Replay 42 and 43, then continue live
```

**Follow-up · What if event 41 was delivered twice?** Deduplicate by stable event ID. Coordinate replay and the live subscription with a cursor to avoid gaps. If the cursor is older than retention, fetch a snapshot and resume from its version. Replay is an application feature layered on [WebSocket](https://www.rfc-editor.org/rfc/rfc6455.html).

</details>

## 6. Why did a larger connection pool make the database slower?

<details>
<summary>Reveal the capacity calculation</summary>

Ten app replicas with 20 connections each can open 200 sessions. Raising the pool to 50 permits 500. If the database is CPU-bound or queries contend for locks, additional concurrency can lengthen queries. Waiting moves from the application queue to the database.

**Follow-up · Which metric decides?** Compare pool wait, query duration, lock waits, CPU and completed transactions per second at the same offered load. If query time climbs while throughput stays flat, reduce concurrency and investigate the slow operations. Budget across all replicas, including rollout overlap.

</details>

## 7. How would you investigate high latency between two microservices?

<details>
<summary>Reveal a diagnostic decision tree</summary>

Start with the affected route, time range and percentile. Compare one slow trace with a healthy trace for the same operation and payload. Inspect each attempt separately.

```mermaid
flowchart TD
    A["Slow client span"] --> B{"Multiple attempts?"}
    B -->|Yes| C["Inspect first failure and backoff"]
    B -->|No| D{"Slow before dispatch?"}
    D -->|Yes| E["Pool wait, DNS, connect, TLS"]
    D -->|No| F{"Server span also slow?"}
    F -->|Yes| G["Queue, handler, database, downstream calls"]
    F -->|No| H["Proxy queues, transfer size, loss, client scheduling"]
```

**Follow-up · The client sees 800 ms and the server sees 50 ms. Is the network responsible for 750 ms?** The difference includes everything outside the server span. Verify trace boundaries, retries and pool waits. Compare same-zone and cross-zone requests while holding payload and load steady. Avoid subtracting percentiles from different populations.

</details>

## Quick revision

| If you hear… | Ask first… |
|---|---|
| Slow first request | Which setup steps disappear on reuse? |
| Connection exhaustion | Which endpoint or NAT owns the limited resource? |
| Browser error | Did the server receive the actual request? |
| Missing messages | Where is the last confirmed event stored? |
| Higher p99 | Which phase grew in the same slow trace? |

---

[6. TCP and IP deep dive](networking-6-deep-dive.md) · [All lessons](README.md)
