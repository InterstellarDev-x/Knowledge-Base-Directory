# Networking — Part 2: HTTP/2, HTTP/3, TLS & WebSockets
### How the Modern Web Actually Communicates

> **Level:** Intermediate. Assumes you've read Part 1 (TCP, DNS, HTTP/1.x).
> **Goal:** Understand why HTTP/2 and HTTP/3 exist (what problems they fix), how TLS secures every HTTPS connection, and how WebSockets enable real-time communication.

> **Series:**
> - Part 1: OSI model, IP, TCP, UDP, DNS, HTTP/1.x
> - Part 2 (this file): HTTP/2, HTTP/3/QUIC, TLS/HTTPS, WebSockets
> - Part 3: TCP congestion control, BGP, Anycast, container networking

---

## Table of Contents

- [The Problem with HTTP/1.1](#the-problem-with-http11)
- [HTTP/2 — Multiplexing Over One Connection](#http2--multiplexing-over-one-connection)
- [TLS — How HTTPS Works](#tls--how-https-works)
- [HTTP/3 and QUIC — Rethinking the Foundation](#http3-and-quic--rethinking-the-foundation)
- [WebSockets — Full-Duplex Communication](#websockets--full-duplex-communication)
- [Server-Sent Events (SSE)](#server-sent-events-sse)
- [Long Polling — The Old Way](#long-polling--the-old-way)
- [Choosing the Right Protocol](#choosing-the-right-protocol)

---

## The Problem with HTTP/1.1

HTTP/1.1 was designed in 1997 for a web of simple pages — mostly text with a few images. The average web page in 1997 made about 10 HTTP requests and weighed about 50 KB. Today, the average web page makes **70–100 HTTP requests** and weighs **2–3 MB**.

HTTP/1.1 has a fundamental performance limitation called **Head-of-Line (HOL) blocking**.

### Head-of-Line Blocking

Browsers typically send one request at a time per HTTP/1.1 connection. Pipelining permits multiple outstanding requests, but responses must arrive in request order. A slow response can hold up everything behind it.

```
Connection 1: ──[req A (slow)]────────────────────────── [req D]──
Connection 2: ──[req B]──[req E]──────────────────────────────────
Connection 3: ──[req C]──[req F]──────────────────────────────────

Time ─────────────────────────────────────────────────────────────►
```

The browser's workaround: **open 6 parallel TCP connections per domain**. This partly solves HOL blocking (6 requests can proceed simultaneously) but creates new problems:
- Each new connection needs its own handshake. Parallel handshakes can overlap, so six connections do not imply six times the elapsed delay.
- Each connection consumes server memory and CPU
- Competing connections fight over bandwidth, causing congestion

HTTP/2 fixes HOL blocking at the protocol level, eliminating the need for multiple connections.

---

## HTTP/2 — Multiplexing Over One Connection

HTTP/2 (2015) is a binary reimagining of HTTP. The **request/response semantics are identical** — same methods (GET, POST), same status codes (200, 404), same headers. But the underlying wire format is completely different.

### The Key Innovation: Streams and Frames

HTTP/2 introduces the concept of **streams** and **frames**.

A **stream** is a logical, bidirectional sequence of messages within a single TCP connection. Each stream has a numeric ID. A single TCP connection can carry many streams simultaneously.

A **frame** is the smallest unit of HTTP/2 communication. Every request and response is broken into frames. Frames from different streams are **interleaved** on the same connection.

```
One TCP connection carrying 3 streams simultaneously:

TCP stream: [Stream1:HEADERS][Stream2:HEADERS][Stream3:HEADERS][Stream1:DATA chunk1]
            [Stream2:DATA chunk1][Stream1:DATA chunk2][Stream3:DATA chunk1][Stream2:DATA chunk2]...

Stream 1 (GET /slow-api)  ─────────────────────────────────────────► response
Stream 2 (GET /fast-api)  ─────────────────► response
Stream 3 (GET /image.png) ──────────────────────────────────────────► response
```

Stream 2 (a fast request) gets its response before stream 1 (a slow request) — even though they share the same connection. **HOL blocking eliminated** at the HTTP layer.

### Multiplexing

**Multiplexing** means sending multiple independent streams of data over one connection, interleaved. HTTP/2's multiplexing means:
- **One TCP connection per origin** (instead of 6)
- All requests and responses flow concurrently over that single connection
- A slow response doesn't block a fast one

### Header Compression (HPACK)

In HTTP/1.1, headers are sent as plaintext on every request — and headers are large. A typical HTTP request has 500–800 bytes of headers (User-Agent, Accept, Cookie, Authorization). For a page with 100 requests, that's 50–80 KB of repeated header data.

HTTP/2 introduces **HPACK** compression. Both the client and server maintain a shared lookup table of headers they've seen. Instead of sending the full header string again, subsequent requests send a reference number. "Header #5" (meaning `Accept: application/json`, which was fully sent in the first request) is just 1 byte instead of 28 bytes.

In practice, HPACK reduces header overhead by **85–90%** on typical traffic.

### Server Push

HTTP/2 allows the server to **push** resources to the client before they're requested. When the server sends back `/index.html`, it can predict that the browser will next need `/style.css` and `/script.js`, so it proactively sends those too, without waiting for the browser to ask.

```
Browser:  GET /index.html
Server:   200 /index.html (here's the HTML)
Server:   PUSH /style.css (you'll need this — pushing proactively)
Server:   PUSH /script.js (and this)
Browser:  (receives pushed assets, doesn't need to request them)
```

In theory this eliminates the need to wait for the browser to parse HTML and discover what else to fetch. In practice, server push was often misused (pushing resources already in the browser cache), and browsers started ignoring or limiting it. Chrome removed support for HTTP/2 server push in 2022.

### HTTP/2 Limitations

HTTP/2 solves HOL blocking at the **HTTP layer**, but not at the **TCP layer**. Remember that HTTP/2 multiplexes over a single TCP connection. TCP sees the connection as one stream of bytes.

If a single TCP packet is lost, **all streams on that connection stall** while TCP retransmits the missing packet and re-orders everything after it. HTTP/1.1 with 6 connections only has 1 out of 6 connections stall. HTTP/2 with 1 connection has everything stall.

On high-loss networks (mobile, congested Wi-Fi), HTTP/2 can actually perform **worse** than HTTP/1.1. This is the TCP-level HOL blocking problem, and it motivated HTTP/3.

---

## TLS — How HTTPS Works

Before diving into HTTP/3, we need to understand TLS — because HTTP/3 is built on top of QUIC, and QUIC bakes TLS in at the protocol level.

### What TLS Provides

**TLS (Transport Layer Security)** is the protocol that makes HTTPS secure. It sits between TCP (Layer 4) and HTTP (Layer 7). TLS provides three things:

1. **Confidentiality:** Data is encrypted. Even if someone intercepts the packets, they see ciphertext, not your password or credit card number.
2. **Integrity:** TLS 1.3 uses authenticated encryption. If a protected record is altered, verification fails.
3. **Authentication:** The server proves it is who it claims to be, using a certificate signed by a trusted Certificate Authority (CA). This prevents impersonation attacks.

### Certificates and Certificate Authorities

When you connect to `bank.com`, how do you know it's really Bank of America and not an attacker's server? **TLS certificates** solve this.

A certificate contains:
- The domain name(s) it's valid for (`bank.com`, `www.bank.com`)
- The server's public key
- The expiry date
- A **digital signature** from a Certificate Authority (CA)

A **Certificate Authority (CA)** is a trusted third party (DigiCert, Let's Encrypt, Comodo, Google Trust Services) that verifies domain ownership and signs certificates. Your browser and OS come pre-installed with a list of trusted CA root certificates.

When you connect to `bank.com`:
1. The server presents its certificate
2. Your browser checks the certificate is signed by a trusted CA
3. Your browser checks the certificate is valid (not expired, domain matches)
4. If all checks pass: you're talking to the real `bank.com`
5. If any check fails: browser shows a scary "your connection is not private" warning

**Let's Encrypt** (2016) made TLS free and automated (previously, certificates cost $50–$300/year and required manual renewal). Today, any domain can have HTTPS for free. There's no reason for HTTP-only sites to exist.

### The TLS 1.2 Handshake (2-RTT)

Count from the first TCP SYN until the client can **send the HTTP request**. With a new TCP connection and a typical full TLS 1.2 handshake, that takes 1 RTT for TCP plus 2 RTT for TLS. Assume DNS is complete and ignore processing time, loss and connection reuse.

```
Client                              Server
  │                                   │
  │──── TCP SYN ──────────────────────►│
  │◄─── TCP SYN-ACK ──────────────────│
  │──── TCP ACK ──────────────────────►│   (TCP handshake: 1 RTT)
  │                                   │
  │──── ClientHello ──────────────────►│   (TLS starts here)
  │     (supported ciphers, random)   │
  │◄─── ServerHello ──────────────────│
  │◄─── Certificate ──────────────────│
  │◄─── ServerHelloDone ──────────────│   (1 RTT for TLS setup)
  │──── ClientKeyExchange ────────────►│
  │──── ChangeCipherSpec ─────────────►│
  │──── Finished (encrypted) ─────────►│
  │◄─── ChangeCipherSpec ─────────────│
  │◄─── Finished (encrypted) ─────────│   (1 more RTT for key confirmation)
  │                                   │
  │──── GET / HTTP/1.1 ───────────────►│   (first actual HTTP request: 3 RTT total)
```

At 150 ms RTT, the client sends its request after **450 ms**. Allow another 150 ms for the request and first response byte, plus server processing time.

### TLS 1.3 — The Modern Version (1-RTT, 0-RTT)

TLS 1.3 (2018) reduces the handshake to **1 RTT** (from 2) by combining several steps:

Assume an 80 ms RTT with equal one-way delays. Each timestamp marks when the sender starts a flight of messages. Assume a fresh connection, negligible processing time and no retries.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    C->>S: 0 ms · SYN
    S-->>C: 40 ms · SYN + ACK
    C->>S: 80 ms · ACK and TLS ClientHello with key share
    Note over S: 120 ms · Final TCP ACK arrives
    S-->>C: 120 ms · ServerHello and encrypted handshake messages
    C->>S: 160 ms · Finished followed by HTTP request
    S-->>C: 200 ms · HTTP response begins
    Note over C: 240 ms · First response byte arrives
```

**Interview question** · What does connection reuse save?

With a ready connection the request can leave immediately. The first response byte takes about 80 ms instead of 240 ms under these assumptions.

**0-RTT early data:** On resumption, a client with an eligible pre-shared key can send encrypted application data alongside ClientHello. The TLS handshake continues. On a fresh ordinary TCP connection, TCP setup still costs one RTT.

```text
Client → Server    ClientHello + early request (after TCP setup)
Server → Client    ServerHello + handshake messages accepting or rejecting early data
Client → Server    Finished
```

**Interview question · Would you send a payment as early data?** No. Early data can be replayed, and the server can decline it. Restrict it to requests the application can safely repeat. See [TLS 1.3 early data](https://www.rfc-editor.org/rfc/rfc8446.html#section-2.3).

### How the Key Exchange Works (simplified)

TLS uses **asymmetric cryptography** for the handshake and **symmetric cryptography** for the actual data. Why both?

- **Asymmetric cryptography:** In a typical TLS 1.3 handshake, the certificate key signs the handshake transcript. Ephemeral Diffie–Hellman (ECDHE) lets the peers independently compute a shared secret.
- **Symmetric (AES):** Same key encrypts and decrypts. Very fast, but how do you securely share the key when the channel isn't yet secure? That's the bootstrapping problem.

**How TLS combines them:** Both sides derive symmetric traffic keys from the shared secret and handshake transcript. They use those keys to protect application data.

Modern TLS uses **ECDHE (Elliptic Curve Diffie-Hellman Ephemeral)** for key exchange — more secure than RSA because even if the server's private key is later compromised, past sessions can't be decrypted (this property is called **Perfect Forward Secrecy**).

---

## HTTP/3 and QUIC — Rethinking the Foundation

HTTP/3 is the answer to HTTP/2's TCP-level HOL blocking problem. The radical solution: **stop using TCP**.

### QUIC — The New Transport Protocol

**QUIC** (Quick UDP Internet Connections) was developed by Google (2012), standardized by IETF (2021). HTTP/3 runs on top of QUIC instead of TCP.

QUIC uses UDP and integrates TLS 1.3. Each reliable stream has its own byte sequence. Streams on the same path share congestion control.

```
HTTP/1.1:  HTTP → TCP → IP
HTTP/2:    HTTP → TCP → IP
HTTP/3:    HTTP → QUIC (reliability + TLS + streams) → UDP → IP
```

**Why build on UDP?**
- UDP allows QUIC to run in user space. Some networks block UDP, so [HTTP/3 clients can fall back to TCP-based HTTP](https://www.rfc-editor.org/rfc/rfc9114.html#section-3.1).
- UDP has no built-in connection state — QUIC implements its own, with better properties than TCP.

### What QUIC improves

**Eliminating TCP-level HOL blocking:**

Suppose the missing packet contains only data for response B. Later data for C arrives intact. Assume C has no dependency on B.

```mermaid
flowchart TD
    L["Loss of B · C arrives next"] --> H["HTTP/2 over TCP"]
    L --> Q["HTTP/3 over QUIC"]
    H --> T["Gap in the shared byte stream"]
    T --> W["C waits for missing bytes"]
    W --> D["Deliver B and C after recovery"]
    Q --> S["Gap in stream B"]
    S --> C["Deliver C immediately"]
    S --> B["Resume B after recovery"]
```

A [QUIC packet](https://www.rfc-editor.org/rfc/rfc9000.html#section-2) can carry data from multiple streams. Loss can delay each affected stream, and reduced congestion limits can slow the whole connection.

**Faster connection establishment:**

With DNS complete, full handshakes and negligible processing time, these are the idealized timings. Assume the client already knows HTTP/3 is available.

| Connection | Client sends request | Client receives first response byte |
|---|---:|---:|
| New TCP + TLS 1.2 | 3 RTT | 4 RTT |
| New TCP + TLS 1.3 | 2 RTT | 3 RTT |
| New QUIC + TLS 1.3 | 1 RTT | 2 RTT |
| Reused ready connection | Immediately | 1 RTT |

**Connection migration:**

TCP connections are identified by (source IP, source port, destination IP, destination port). If you switch from Wi-Fi to 4G, your IP changes → the TCP connection is broken. You have to start over.

QUIC endpoints issue connection IDs that let peers recognize a connection when the network address changes. A client switching from Wi-Fi to cellular can migrate if the new path works and migration is permitted. Path validation can delay the transition.

**Always encrypted:**

QUIC has TLS 1.3 baked in at the protocol level. There is no "plain QUIC" without encryption. Even the connection handshake metadata is encrypted (in TCP + TLS, the server's certificate is sent in the clear before encryption is established in TLS 1.2).

### HTTP/3 in practice

HTTP/3 was standardized in 2022. As of 2025:
- ~30% of web traffic uses HTTP/3 (Cloudflare, Google, Meta all support it)
- All major browsers support HTTP/3
- The performance benefits are most visible on **mobile networks and high-loss connections**

On a fiber connection with <0.01% packet loss, HTTP/2 and HTTP/3 perform nearly identically. On a congested mobile network with 2% loss, HTTP/3 can be 2–4× faster.

---

## WebSockets — Full-Duplex Communication

HTTP is inherently request-response: the client sends a request, the server sends a response. The server cannot send data unless the client asked for it first. This model doesn't work for real-time applications:

- Chat: the server needs to push a new message to Alice without Alice's browser constantly asking "any new messages?"
- Live scores: server needs to push score updates instantly
- Collaborative editing: server needs to push changes from one user to all others

**WebSockets** solve this with a persistent, bidirectional channel.

### The WebSocket Upgrade Handshake

WebSockets start as an HTTP request and upgrade to a different protocol:

```
Client → Server:
GET /chat HTTP/1.1
Host: example.com
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==
Sec-WebSocket-Version: 13

Server → Client:
HTTP/1.1 101 Switching Protocols
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=
```

After this `101 Switching Protocols` response, the HTTP protocol is replaced by the WebSocket protocol over the same TCP connection. Both sides can now send messages at any time.

```
After upgrade:
Client →→→→ "Hello server" → Server    (client sends anytime)
Server →→→→ "Hello client" → Client    (server sends anytime, no request needed)
Server →→→→ "New message!" → Client    (server pushes unprompted)
Client →→→→ "Typing..."   → Server
```

### WebSocket Frame Format

WebSocket messages are broken into **frames**. A frame header is small (2–10 bytes):
```
FIN bit      → last frame in this message?
Opcode       → text frame, binary frame, ping, pong, close
Mask bit     → client→server frames must be masked (XOR with a random key)
Payload len  → length of the data
```

The masking requirement for client→server frames exists to prevent a cache poisoning attack where a malicious web page tricks a transparent proxy into caching a WebSocket frame as if it were an HTTP response.

### Heartbeats — keeping the connection alive

TCP connections through NAT gateways and load balancers get silently dropped if idle for too long (typically 30–60 seconds). WebSocket applications send periodic **ping** frames to keep the connection alive:

```
Client → Server:  PING (every 30 seconds)
Server → Client:  PONG (immediate response)
```

If the server doesn't receive a PONG, it knows the client has disconnected and can clean up.

### WebSocket at scale

A persistent WebSocket connection holds a **file descriptor** open on the server. A server with 100,000 concurrent WebSocket connections needs to hold 100,000 file descriptors open simultaneously. This is the "C10K problem" (and its modern cousin the "C10M problem").

Solutions:
- **Async/event-driven servers:** Node.js, Go, Elixir (Erlang BEAM) handle hundreds of thousands of concurrent connections efficiently because they don't dedicate a thread per connection — they use an event loop.
- **Dedicated WebSocket servers:** Separate the WebSocket connection management layer from the application logic. The WebSocket server (possibly Nginx, Socket.io, or a custom server) handles connection state; application logic is invoked when messages arrive.
- **Horizontal scaling challenge:** When you have 10 WebSocket servers, a message from user A (connected to server 1) must reach user B (connected to server 7). You need a pub/sub backend (Redis Pub/Sub, Kafka) to route messages between WebSocket servers.

```
User A (server 1) sends message
  → Server 1 publishes to Redis channel "room:chat123"
  → All servers subscribed to "room:chat123" receive it
  → Server 7 pushes message to User B's WebSocket connection
```

---

## Server-Sent Events (SSE)

SSE is a simpler alternative to WebSockets for one-direction server-to-client push. The client makes a normal HTTP request, and the server keeps the connection open and streams events:

```
Client → GET /events HTTP/1.1
         Accept: text/event-stream

Server → HTTP/1.1 200 OK
         Content-Type: text/event-stream
         Cache-Control: no-cache

         data: {"type": "price_update", "value": 189.50}\n\n
         (server sends more events as they occur, connection stays open)
         data: {"type": "price_update", "value": 189.75}\n\n
```

**SSE vs. WebSockets:**

```
                     SSE                    WebSockets
─────────────────    ──────────────────     ────────────────────
Direction            Server → Client only   Bidirectional
Protocol             HTTP (simple!)         WebSocket (upgrade)
Reconnection         Built in (browser      Manual
                     auto-reconnects)
Browser support      All modern browsers    All modern browsers
Proxy/CDN friendly   Yes (it's HTTP)        Sometimes problematic
Use case             Live feeds, dashboards Real-time chat, games
```

SSE is underused. For any use case where only the server needs to push (stock ticker, live sports scores, notification feed, progress updates), SSE is simpler and more reliable than WebSockets — you get the same result with less complexity.

---

## Long Polling — The Old Way

Before WebSockets and SSE, developers used **long polling** to simulate server push:

```
Client: GET /messages (HTTP request)
Server: (holds the connection open, doesn't respond yet)
Server: (waits until a new message arrives, then responds)
Server: 200 OK + new message
Client: (immediately makes another GET /messages request)
Server: (holds again, waiting for next message)
```

This works, but:
- Each "push" requires a full HTTP request-response cycle (headers, new connection if not keep-alive)
- The server holds many open connections waiting to respond
- Higher latency than WebSockets (client must receive response and make a new request)
- More complex server-side management

Long polling is now a legacy pattern. Use WebSockets or SSE instead.

---

## Choosing the Right Protocol

```
Use case                                    Best protocol
──────────────────────────────────────────  ─────────────────────────────
Web API (request-response)                  HTTP/2 or HTTP/3 (REST/gRPC)
File downloads, static assets               HTTP/2 or HTTP/3 + CDN
Real-time bidirectional (chat, games)       WebSockets
Server → client push (feeds, notifications) SSE (simpler) or WebSockets
Video/audio calls                           WebRTC (UDP-based, not covered here)
Internal microservice communication         gRPC (HTTP/2-based, binary, efficient)
Legacy browser support required             HTTP/1.1 (fallback)
```

**gRPC** (Google Remote Procedure Call) deserves a brief mention here: it runs on HTTP/2, uses Protocol Buffers (binary encoding, more efficient than JSON), and generates typed client code in multiple languages. It's the standard for internal service-to-service communication at companies like Google, Netflix, and Lyft. The binary encoding + multiplexing makes it roughly 5–10× more efficient than REST+JSON for high-throughput internal calls.

---

## Summary — What to Know Cold

```
Concept                  Key fact
─────────────────────    ────────────────────────────────────────────────────
HTTP/1.1 HOL blocking    One request at a time per connection; browser workaround: 6 connections
HTTP/2 multiplexing      Multiple streams over one TCP connection; no HTTP-level HOL blocking
HTTP/2 HPACK             Header compression, ~85% reduction
HTTP/2 weakness          TCP-level HOL blocking remains; bad on lossy networks
QUIC                     Runs on UDP; reliability/TLS/streams per-stream not per-connection
HTTP/3                   HTTP over QUIC; 1-RTT handshake; connection migration; always TLS
TLS 1.2                  2-RTT handshake; 3 RTT total with TCP
TLS 1.3                  1-RTT handshake; 2 RTT total; optional early data
TLS purpose              Confidentiality + integrity + authentication (certificates + CA)
Perfect Forward Secrecy  ECDHE; past sessions safe even if private key later compromised
WebSockets               Bidirectional, persistent; HTTP upgrade; needs heartbeats at scale
SSE                      Server→client only; simpler than WebSockets; HTTP-native
Long polling             Legacy; replaced by WebSockets and SSE
gRPC                     HTTP/2 + Protobuf; typed; efficient; standard for internal services
```

---

*Continue to Part 3: TCP Congestion Control, BGP, Anycast, NAT, Container Networking*

*Last updated: June 2026*
