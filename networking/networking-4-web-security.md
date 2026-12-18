# Networking — Part 4: Web Security, Caching & Real-Time Protocols

[Networking](README.md) · Part 4 of 7 · [Interactive lab](README.md#five-interactive-experiments)

### CORS · HTTP Caching · HSTS · SNI · mTLS · WebRTC · TCP Nagle · Connection Pooling

> **Level:** Intermediate to Advanced. Assumes Parts 1–3.
> **Goal:** Cover the networking topics that appear in FAANG interviews but weren't in Parts 1–3 — browser security models, HTTP caching semantics, TLS extensions, real-time protocols, and the subtle TCP behaviors that trip up real-time system design.

---

## Table of Contents

- [CORS — Cross-Origin Resource Sharing](#cors--cross-origin-resource-sharing)
- [HTTP Caching — The Complete Picture](#http-caching--the-complete-picture)
- [HSTS — HTTP Strict Transport Security](#hsts--http-strict-transport-security)
- [SNI — Server Name Indication](#sni--server-name-indication)
- [mTLS — Mutual TLS](#mtls--mutual-tls)
- [WebRTC — Peer-to-Peer Real-Time Communication](#webrtc--peer-to-peer-real-time-communication)
- [TCP Nagle's Algorithm and TCP_NODELAY](#tcp-nagles-algorithm-and-tcp_nodelay)
- [Connection Pooling](#connection-pooling)
- [Interview Cheat Sheet](#interview-cheat-sheet)

---

## CORS — Cross-Origin Resource Sharing

### The problem: why browsers restrict cross-origin requests

Imagine you are signed in to a bank. Another site submits a form to the bank. If the browser includes your session cookie and the bank accepts the request without checking its origin or a CSRF token, the action could succeed. This is **Cross-Site Request Forgery (CSRF)**.

The **Same-Origin Policy** limits what scripts can read across origins. A script can trigger some requests without permission to read the response. A bank must protect the action itself.

**What is an "origin"?**

An origin is the combination of **protocol + domain + port**. Two URLs are the same origin only if all three match:

```
https://api.example.com:443    (origin A)
https://api.example.com:443    same origin as A ✓
https://api.example.com:8080   different port  ✗
http://api.example.com:443     different protocol ✗
https://www.example.com:443    different subdomain ✗
https://example.com:443        different subdomain ✗
```

A script on `https://app.example.com` needs CORS permission to read an API response from `https://api.example.com` because the hosts differ.

**CORS is the mechanism that lets servers selectively relax this restriction.**

### How CORS works

CORS is not a security feature servers implement to protect themselves — it's a mechanism by which a server **grants permission to browsers** to let cross-origin scripts read its responses.

Critically: **CORS is enforced by the browser, not the server**. A curl command or a server-to-server request is not subject to CORS — only browser JavaScript. If you bypass the browser (e.g., using a server-side proxy), CORS is irrelevant.

### Simple requests vs. Preflight requests

CORS distinguishes between two categories of requests:

**Simple requests** (no preflight needed):
- Method is GET, POST, or HEAD
- If set by the script, Content-Type uses `application/x-www-form-urlencoded`, `multipart/form-data`, or `text/plain`
- Script-set headers and their values meet the [CORS safelist requirements](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS#simple_requests)

For simple requests, the browser sends the request with an `Origin` header and checks the response for CORS headers:

```
Browser → Server:
GET /api/data HTTP/1.1
Host: api.example.com
Origin: https://app.example.com   ← browser adds this automatically

Server → Browser:
HTTP/1.1 200 OK
Access-Control-Allow-Origin: https://app.example.com  ← server permits this origin

Body: {"data": "..."}
```

If `Access-Control-Allow-Origin` matches the request's `Origin` (or is `*`), the browser allows the JavaScript to read the response. Otherwise the browser receives the response but **suppresses it** from the JavaScript — the request succeeded at the network level, but the JS gets an error.

**Preflight requests** (for non-simple requests):

Methods such as PUT, DELETE and PATCH, a JSON content type, or a header such as `Authorization` normally trigger an **OPTIONS preflight** when no matching permission is cached. A simple form POST can also change state without a preflight.

```
Browser → Server (preflight):
OPTIONS /api/resource HTTP/1.1
Host: api.example.com
Origin: https://app.example.com
Access-Control-Request-Method: DELETE
Access-Control-Request-Headers: Authorization, Content-Type

Server → Browser (preflight response):
HTTP/1.1 204 No Content
Access-Control-Allow-Origin: https://app.example.com
Access-Control-Allow-Methods: GET, POST, PUT, DELETE
Access-Control-Allow-Headers: Authorization, Content-Type
Access-Control-Max-Age: 86400    ← cache this preflight for 1 day

(Now the browser sends the actual DELETE request)
Browser → Server (actual request):
DELETE /api/resource HTTP/1.1
...
```

The [default preflight cache lifetime](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Access-Control-Max-Age) is **5 seconds**. A longer `Access-Control-Max-Age` can reduce repeated OPTIONS requests for matching permissions. Browsers cap the lifetime.

### Did the actual request reach the server?

Assume a browser fetch in CORS mode, no cached preflight permission and no other browser policy blocking the request.

```mermaid
flowchart TD
    A{Preflight required?} -->|No| B[Send actual request]
    A -->|Yes| C[Send OPTIONS]
    C --> D{Preflight succeeds?}
    D -->|No| E[Stop before actual request]
    D -->|Yes| B
    B --> F{Response passes CORS checks?}
    F -->|Yes| G[Script can read response]
    F -->|No| H[Script sees error. Server may have acted.]
```

**Interview question** · Can a CORS error appear after the server has changed data?

Yes. A failed response check cannot undo a server-side change. For cookie-authenticated operations, use appropriate CSRF protection and enforce authorization on the server.

### Credentialed requests (cookies + CORS)

Cross-origin fetches omit cookies by default. Use `credentials: "include"` to request eligible cookies. SameSite rules and browser privacy settings still apply. An explicitly supplied bearer token is a separate header.

```javascript
// Frontend must opt in:
fetch("https://api.example.com/data", {
  credentials: "include"   // send cookies cross-origin
})
```

```
// Server must explicitly allow it:
Access-Control-Allow-Origin: https://app.example.com   // CANNOT be *
Access-Control-Allow-Credentials: true
```

When credentials are involved, `Access-Control-Allow-Origin: *` is forbidden — the server must specify the exact origin. This prevents wildcard permission for authenticated requests.

### CORS in practice: common mistakes

**Mistake 1:** Returning `Access-Control-Allow-Origin: *` for authenticated endpoints. This allows any website to make credentialed requests. Should be `Access-Control-Allow-Origin: https://your-app.com`.

**Mistake 2:** Forgetting `Access-Control-Allow-Headers: Authorization` when your API uses JWT bearer tokens. The preflight will fail and all API calls will be blocked.

**Mistake 3:** Assuming every preflight permission lasts a full day. Browser limits and changes to the requested method or headers can cause another preflight.

**Mistake 4:** Confusing "CORS error" with a server error. When the browser logs a CORS error, it often means the server didn't respond with CORS headers — usually because the server returned a 500 error before reaching the CORS middleware.

### CORS is not a substitute for authentication

A `Access-Control-Allow-Origin: *` header does not make an endpoint public — it tells browsers they can read the response. The endpoint still needs authentication and authorization. Conversely, not setting CORS headers does not protect an endpoint — a non-browser client (curl, server) ignores CORS entirely.

---

## HTTP Caching — The Complete Picture

HTTP caching is one of the most impactful performance optimizations available — a correctly cached response costs zero server compute and zero bandwidth. Yet HTTP's caching model is notoriously confusing because there are multiple overlapping mechanisms.

### The two caching questions

HTTP caching answers two questions:
1. **Should this response be stored?** (Storability)
2. **Can I use the stored version, or must I re-validate?** (Freshness)

### Cache-Control: the definitive header

`Cache-Control` is a response header (and request header) that controls caching behavior. Every production API should set it explicitly — if you don't, caches make their own heuristic decisions (often bad ones).

**Storability directives:**

```
Cache-Control: public
```
This response may be stored by any cache — browser cache, CDN, proxy. Use for static assets and public API responses that are the same for all users.

```
Cache-Control: private
```
This response may only be stored by the browser's private cache, not by CDNs or shared proxies. Use for responses that contain user-specific data (profile page, account settings).

```
Cache-Control: no-store
```
Do not store this response anywhere, ever. Use for sensitive data (banking transactions, health records). Not even the browser should cache it.

```
Cache-Control: no-cache
```
Confusingly named — this does NOT mean "don't cache." It means "you may store this response, but you must re-validate it with the server before using it." The cached copy is used only if the server confirms it's still fresh (via 304 Not Modified). Use when data changes frequently but you want to avoid stale responses while still benefiting from conditional requests.

**Freshness directives:**

```
Cache-Control: max-age=3600
```
This cached response is fresh for 3600 seconds (1 hour) from the time it was received. During this period, the cache serves it without contacting the server.

```
Cache-Control: s-maxage=3600
```
Same as `max-age`, but applies only to shared caches (CDNs, proxies). The browser cache ignores `s-maxage` and uses `max-age`. This lets you set different TTLs: `Cache-Control: max-age=60, s-maxage=3600` means browsers cache for 1 minute but CDNs cache for 1 hour.

```
Cache-Control: stale-while-revalidate=60
```
Serve the stale cached response immediately while revalidating in the background. If the cache is expired by up to 60 seconds, still serve it (for zero latency) while fetching a fresh version asynchronously. Excellent for non-critical data where slightly stale is fine.

```
Cache-Control: immutable
```
`immutable` tells caches the response will stay unchanged **while fresh**. A normal reload can skip validation during that time. A forced reload can override it, and expiration still matters. Use content-hashed URLs such as `app.a7f3b2.js`. See [RFC 8246](https://www.rfc-editor.org/rfc/rfc8246.html#section-2).

**Combining directives:**

```
# Static asset with content hash in filename:
Cache-Control: public, max-age=31536000, immutable

# Public API data, CDN can cache aggressively, browsers revalidate:
Cache-Control: public, max-age=60, s-maxage=86400, stale-while-revalidate=300

# Authenticated API response:
Cache-Control: private, max-age=60

# Sensitive data, no caching:
Cache-Control: no-store
```

### ETag: cache validation tokens

`ETag` (Entity Tag) is a version identifier for a resource — typically a hash of the content or a version number:

```
HTTP/1.1 200 OK
ETag: "a7f3b2c9"
Content-Type: application/json
Cache-Control: no-cache

{"user": "Alice", "plan": "premium"}
```

On subsequent requests, the browser sends the ETag back in an `If-None-Match` header:

```
GET /api/user HTTP/1.1
If-None-Match: "a7f3b2c9"
```

If the resource hasn't changed, the server responds with **304 Not Modified** — no body, no bandwidth consumed:
```
HTTP/1.1 304 Not Modified
ETag: "a7f3b2c9"
```

If it has changed, the server returns the full new response with a new ETag.

This conditional request pattern is useful when the cost of validation (one small round trip) is worth avoiding the cost of re-downloading unchanged data. For a 1MB response, a 304 saves ~1MB of bandwidth.

### When does the browser download the body again?

Assume a normal GET, a cacheable resource with an ETag, and no permission to serve stale data.

```mermaid
flowchart TD
    A{"Matching cached response?"} -->|No| B["GET → 200 with body"]
    A -->|Yes| C{"Fresh and reusable without validation?"}
    C -->|Yes| D["Use cached body locally"]
    C -->|No| E["GET with If-None-Match"]
    E --> F{"ETag still matches?"}
    F -->|Yes| G["304 · Update metadata and reuse body"]
    F -->|No| H["200 · Download new body and ETag"]
```

**Interview question · Why can a 304 still feel slow?** It saves the response body, but validation still requires a round trip. A fresh local hit can avoid that trip.

### Last-Modified: time-based validation

An older alternative to ETag — the server sends `Last-Modified: Wed, 21 Oct 2024 07:28:00 GMT`. The client sends `If-Modified-Since: Wed, 21 Oct 2024 07:28:00 GMT` on subsequent requests.

ETag is preferred over Last-Modified because:
- Times have 1-second resolution (can miss rapid updates)
- Some servers update modification time even when content is unchanged (like touching a file)
- ETags are content-based, not time-based

### The Vary header

`Vary` tells caches that the response differs based on certain request headers. A cache should store separate copies for each unique value of those headers.

```
Vary: Accept-Encoding
```
The response is different when compressed (gzip) vs uncompressed. CDNs store separate copies. A request with `Accept-Encoding: gzip` gets the compressed copy; without it, the uncompressed copy.

```
Vary: Accept-Language
```
The response differs by language. `en` and `fr` get different cached responses.

**The Vary pitfall:** `Vary: Cookie` (sometimes set by lazy frameworks) creates a different cache entry for every unique cookie value. Since users typically have unique session cookies, this makes CDN caching **completely ineffective** — every user's request is a cache miss. For user-specific content, use `Cache-Control: private` instead of `Vary: Cookie`.

### Cache hierarchy in practice

```
Browser cache → CDN edge cache → CDN origin shield → Origin server
```

When a user requests `https://example.com/logo.png`:

1. **Browser cache** — check local cache. If fresh, serve immediately (0ms, 0 bytes transferred).
2. **CDN edge** — if browser cache misses, CDN edge in the user's region is checked. ~5–20ms.
3. **CDN origin shield** — a mid-tier CDN cache closer to the origin. Protects origin from traffic spikes. ~20–50ms.
4. **Origin server** — the actual web server. 50–500ms.

The headers you set determine which layers cache, for how long, and whether validation is required.

---

## HSTS — HTTP Strict Transport Security

### The problem: SSLstrip attacks

Even if your site supports HTTPS, a user might initially access it via HTTP (`http://example.com`). The server redirects them to HTTPS, but during that HTTP redirect, an attacker on the network can intercept the connection, serve a fake HTTP version of the site, and downgrade the connection — the user never gets to HTTPS. This is the **SSLstrip attack**.

### How HSTS works

When a user connects via HTTPS, the server sends the `Strict-Transport-Security` header:

```
Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
```

This tells the browser: **"For the next 31,536,000 seconds (1 year), never connect to this domain over HTTP. If you're about to make an HTTP request, upgrade it to HTTPS before even sending it."**

After the first HTTPS visit, the browser maintains an HSTS entry. For one year, every subsequent request to `example.com` is automatically upgraded to HTTPS — the HTTP request never leaves the browser. There's no redirect to intercept.

**`includeSubDomains`:** Apply this policy to all subdomains (`api.example.com`, `mail.example.com`). All subdomains must also support HTTPS — if any subdomain is HTTP-only, HSTS will break it.

**`preload`:** opt into the HSTS preload list — a hardcoded list of domains shipped with Chrome, Firefox, Safari, and Edge. Your domain is HTTPS-only before the very first visit. This solves the "trust on first use" problem. Submit at [hstspreload.org](https://hstspreload.org). Warning: once on the preload list, removal takes months. All subdomains must support HTTPS before submitting.

### HSTS vs. HTTPS redirect

```
Without HSTS:
  User → http://example.com → server → 301 → https://example.com → server
                             ↑ This connection is vulnerable

With HSTS (after first visit):
  User → browser converts http://example.com → https://example.com → server
  ↑ HTTP request never leaves the browser
```

HSTS is a defense-in-depth layer on top of HTTPS. It doesn't replace certificate validation — it ensures the browser never attempts a plaintext connection in the first place.

---

## SNI — Server Name Indication

### The problem: multiple HTTPS sites on one IP

Before SNI, hosting multiple HTTPS sites on one IP address was difficult. TLS encrypts everything including the HTTP `Host` header — so when a TLS connection arrives, the server sees only the IP address, not which domain the client wants. But without knowing the domain, the server can't select the right TLS certificate to present.

The old workaround: one IP address per HTTPS domain. With hundreds of virtual hosts, that wastes IP addresses.

### How SNI works

SNI (Server Name Indication) adds the hostname to the TLS `ClientHello` message — the very first message sent, before encryption is established. The server reads the hostname, selects the matching certificate, and proceeds with the TLS handshake.

```
Client → Server: TLS ClientHello
  SNI extension: "hostname = api.example.com"   ← plaintext, before encryption

Server: selects certificate for "api.example.com"
Server → Client: Certificate (for api.example.com)
... TLS handshake completes
```

SNI is what allows a single server (or CDN PoP) to serve HTTPS for thousands of different domains on one IP. Every modern TLS client supports SNI. Without it, shared hosting platforms and CDNs would be impossible to operate at scale.

### SNI and privacy

Because SNI is sent in plaintext before encryption, it reveals which domain you're connecting to — even over HTTPS. An observer (your ISP, a government firewall) can see that you connected to `sensitive-news-site.com` even though the content is encrypted.

**ECH (Encrypted Client Hello)** is the solution: the outer ClientHello uses a generic public key (published in DNS) to encrypt the inner ClientHello including the SNI. The network sees only the CDN's public ECH key, not the actual hostname. ECH is being deployed by Cloudflare and others as of 2024–2025.

---

## mTLS — Mutual TLS

### Standard TLS vs. mTLS

In standard TLS (what every browser uses), only the server presents a certificate. The client verifies the server's identity, but the server has no cryptographic proof of who the client is.

**Mutual TLS (mTLS)** is bidirectional: both sides present certificates and verify each other.

```
Standard TLS:
  Client → Server:  "I want to connect"
  Server → Client:  "Here's my certificate, signed by a CA you trust"
  Client:           "Certificate valid — I trust this server"
  [Encrypted session established]

Mutual TLS:
  Client → Server:  "I want to connect. Here's MY certificate."
  Server → Client:  "Here's MY certificate"
  Server:           "Client's certificate valid — I know exactly who this client is"
  Client:           "Server's certificate valid — I trust this server"
  [Encrypted, mutually authenticated session established]
```

### Where mTLS is used

**Service-to-service authentication (zero trust networking):** In a microservices architecture, you want to ensure that when Service A calls Service B, it's really Service A and not an attacker who got into the network. With mTLS, each service has a certificate. Service B refuses connections from anything without a valid cert. This replaces network-perimeter security ("if you're inside the VPC, you're trusted") with cryptographic identity verification.

**Kubernetes service mesh (Istio/Linkerd):** The sidecar proxies handle mTLS transparently. Application code doesn't know about certificates — Envoy negotiates mTLS for every inter-service call. This is why service meshes have a cost: certificate issuance, rotation, and mTLS handshake overhead on every call.

**API clients:** Payment processors (Stripe, Adyen), banking APIs, and high-security B2B APIs often require client certificates in addition to API keys. You can't call the API without a certificate signed by their CA.

**How certificate issuance works at scale:**

Manually managing thousands of certificates is impossible. Tools:
- **Cert-manager** (Kubernetes): automatically issues and rotates certificates from Let's Encrypt or an internal CA
- **SPIFFE/SPIRE:** A standard for workload identity. Each service gets a SPIFFE ID (`spiffe://cluster.example.com/ns/default/sa/payment-service`) and an X.509 certificate bound to it. Rotated automatically every hour.
- **Vault (HashiCorp):** Issues short-lived certificates (TTL of minutes to hours). Short TTL means no revocation lists needed — expired certificates become invalid automatically.

### mTLS vs. API keys

```
API Key:        A shared secret. Anyone with the key can call the API.
                If the key leaks (e.g., committed to GitHub), attacker can call it forever.
                
mTLS:           A cryptographic certificate. Private key never leaves the client.
                Even if an attacker reads network traffic, they can't forge a certificate.
                Certificate rotation is automatic and doesn't break existing clients.
```

mTLS is significantly stronger than API keys for service-to-service communication because the private key never traverses the network.

---

## WebRTC — Peer-to-Peer Real-Time Communication

### What WebRTC solves

WebSockets solve server-push and bidirectional communication — but all traffic goes through your servers. For video calling with 1 million concurrent calls, relaying every video frame through your servers would require enormous bandwidth and compute. If each video call is 2 Mbps, 1 million calls = 2 Tbps of server bandwidth. Impossible.

**WebRTC** (Web Real-Time Communication) enables browsers to communicate **directly with each other** — peer-to-peer — without routing media through servers. Your server helps establish the connection, but the actual audio/video flows directly between browsers.

### The three problems WebRTC solves

**1. Finding each other (Signaling)**

WebRTC doesn't define signaling — that's up to you. Both peers need to exchange:
- Each peer's IP addresses and port candidates
- Media capabilities (supported codecs, resolution)
- Session description (SDP — Session Description Protocol)

This signaling typically uses WebSockets to your server as a relay:

```
Alice's browser → WebSocket → Your signaling server → WebSocket → Bob's browser
"Hey Bob, here's my SDP and ICE candidates"
"Hey Alice, here's mine"
```

Once they've exchanged this information, they can connect directly — the server is no longer in the media path.

**2. Punching through NAT (ICE / STUN / TURN)**

Both Alice and Bob are likely behind NATs (home routers, corporate firewalls). They have private IPs that aren't reachable from the internet. ICE (Interactive Connectivity Establishment) handles NAT traversal through a hierarchy of approaches:

**STUN (Session Traversal Utilities for NAT):** A STUN server tells you your public IP and port as seen from the internet:

```
Alice's browser → STUN server: "What's my public IP:port?"
STUN server → Alice: "Your public IP is 203.0.113.5, port 34567"

Bob's browser → STUN server: "What's my public IP:port?"
STUN server → Bob: "Your public IP is 198.51.100.8, port 45678"

Alice and Bob exchange these public addresses via signaling.
Alice → 198.51.100.8:45678 (Bob's public address) — connection succeeds!
```

This works when both parties are behind "full cone" or "port-restricted cone" NATs — they can receive inbound connections on the public port the STUN server observed.

**TURN (Traversal Using Relays around NAT):** Some NATs (symmetric NAT) don't allow inbound connections even on observed ports. In this case, a TURN server relays media:

```
Alice → TURN server → Bob    (TURN server in the middle)
```

TURN is the fallback. It means your server IS in the media path for those users. TURN servers are expensive — they carry full video bandwidth. Most calls succeed with STUN (direct P2P); TURN is needed for ~10–15% of calls (enterprise users behind strict firewalls).

**ICE candidate gathering:**

```
ICE collects multiple "candidates" for connectivity:
1. Host candidate: your local IP (192.168.1.5:50000)
2. STUN candidate: public IP seen by STUN server (203.0.113.5:34567)
3. TURN candidate: relay address on TURN server

ICE tries all candidates in parallel, uses the best one that works.
Priority: direct > STUN > TURN
```

**3. Encoding and transmitting media**

WebRTC uses UDP (via SRTP — Secure Real-time Transport Protocol):
- **VP8/VP9/AV1** for video encoding
- **Opus** for audio encoding
- **SRTP** encrypts media (always — WebRTC mandates encryption)
- **RTCP** provides feedback: receiver reports how many packets were lost, allowing the sender to adapt quality

WebRTC is adaptive: if packet loss increases, it drops resolution or frame rate. This is why video calls don't freeze on a spotty connection — they degrade gracefully.

### Which server carries the media?

```mermaid
flowchart TD
    A[Peer A] <-->|Exchange offers and candidates| S[Signaling service]
    B[Peer B] <-->|Exchange offers and candidates| S
    A -. Discover mapped address .-> T[STUN]
    B -. Discover mapped address .-> T
    A <-->|Direct media if selected| B
    A <-->|Relayed media| R[TURN relay]
    R <-->|Relayed media| B
```

The solid media paths are alternatives. ICE selects a working candidate pair. A direct path leaves media off the signaling server, while a TURN path consumes relay bandwidth.

### WebRTC in system design interviews

When designing a video calling system, the answer structure is:

```
1. Signaling server (WebSockets) — coordinate SDP/ICE exchange between peers
2. STUN servers — help users discover their public IP/port for NAT traversal
3. TURN servers (fallback) — relay for users who can't connect P2P
4. Optional: SFU (Selective Forwarding Unit) for group calls
```

**SFU for group calls:** True P2P doesn't scale to group video. If 10 people are in a call, each would need to send 9 separate video streams (to each other participant) — 9× the upload bandwidth. An **SFU (Selective Forwarding Unit)** is a server that receives one stream per participant and forwards the right streams to each participant. Each participant uploads once and downloads N-1 streams. Companies like Zoom, Google Meet, and Discord use SFUs.

---

## TCP Nagle's Algorithm and TCP_NODELAY

### The problem Nagle solves

In 1984, John Nagle noticed that interactive applications (like remote terminal sessions via telnet) were generating tiny packets — 1 byte of keystroke wrapped in a 40-byte TCP+IP header. Each keypress was a packet that was 97.5% overhead. At scale, these "tinygrams" congested the network.

**Nagle's algorithm:** Don't send a small packet if there's already unacknowledged data in flight. Buffer small writes and send them together once either:
- The buffer reaches the MSS (Maximum Segment Size, ~1460 bytes), OR
- All previously sent data has been acknowledged

```
Without Nagle: each small write can be sent without waiting for an ACK.
With Nagle: the first byte can leave immediately, then later bytes may be grouped.
```

### The problem Nagle creates

Nagle's algorithm is enabled by default on almost every TCP socket. For bulk data transfer (file uploads, database queries returning large results), this is fine. But for **real-time, latency-sensitive applications** — it's a disaster.

Consider a chat application that sends a JSON message and then immediately sends a "message delivered" update. With Nagle enabled:

```
Application writes:
  1. {"text": "Hello!"} → 18 bytes, sent immediately (no unacked data in flight)
  2. {"status": "delivered"} → 22 bytes, buffered! Waiting for ACK of packet 1.
  
  If the ACK takes 50ms (cross-country RTT), the second message is delayed 50ms.
```

For a database protocol (PostgreSQL, MySQL), this creates a serious performance problem. The client sends a query (≤1460 bytes), then immediately sends a `FLUSH` command or reads the response. With Nagle, the flush might be buffered waiting for an ACK. The server waits for the flush. The client waits for the server. **Deadlock via buffering.**

### TCP_NODELAY: disabling Nagle

`TCP_NODELAY` disables the wait imposed by Nagle’s algorithm. TCP still carries a byte stream. The stack can combine writes or split a large write into several segments.

```python
import socket
s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
s.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)  # disable Nagle
```

**When to set TCP_NODELAY:**
- All real-time communication: chat, multiplayer games, collaborative editing
- Database clients: PostgreSQL libpq, MySQL connector, Redis clients — all set TCP_NODELAY by default
- Any request-response protocol where you send small requests and wait for responses
- gRPC: sets TCP_NODELAY by default

**When NOT to set TCP_NODELAY:**
- Bulk data transfer: file uploads, log shipping, backup transfers. Nagle reduces packet count with no latency cost.

### TCP_CORK: the opposite of TCP_NODELAY

`TCP_CORK` (Linux only) is the opposite: hold all data until the buffer is full (1460 bytes) or until you explicitly uncork. Used for maximizing throughput in a write-then-cork pattern:

```
# Build a complete response in multiple writes, then send it all at once:
TCP_CORK = on
write(headers)
write(body)
TCP_CORK = off  ← data is sent as one packet
```

HTTP servers use TCP_CORK to avoid sending HTTP headers and body in separate packets.

---

## Connection Pooling

### Why connection pooling exists

Establishing a database connection is expensive. For PostgreSQL, the connection setup involves:
1. TCP 3-way handshake
2. SSL/TLS handshake (for encrypted connections)
3. PostgreSQL authentication (username/password or certificate)
4. Allocating server-side memory for the connection (session state, prepared statement cache)

This takes 20–100ms and consumes ~5–10 MB of server memory per connection. If your web server creates a new database connection for every HTTP request and closes it when done, a server handling 1,000 RPS would attempt 1,000 new database connections per second. PostgreSQL can handle at most ~100–300 connections total on a typical instance. This math doesn't work.

**Connection pooling:** Maintain a pool of open, reusable connections. When a request needs the database, it borrows a connection from the pool, uses it, and returns it. Connections are never closed between requests.

```
Web Server (100 threads)  →  Connection Pool (20 DB connections)  →  PostgreSQL
  
Thread 1 needs DB: borrows connection #5, runs query, returns connection #5
Thread 2 needs DB: borrows connection #3, runs query, returns connection #3
Thread 3 needs DB: borrows connection #5 (reused!), runs query, returns it
```

20 pooled connections can serve 100 concurrent threads because database I/O is fast and connections are held only for the duration of a query (milliseconds).

### Pool sizing

**Too small:** Requests queue waiting for a connection. Latency spikes under load.
**Too large:** Too many database connections consume memory and cause context switching overhead in PostgreSQL.

A rule of thumb: pool size = `(number of CPU cores on DB server) × 2 + number of effective disk spindles`. For a 4-core DB server with SSDs: ~10 connections is often optimal. PostgreSQL's connection overhead dominates beyond ~100–200 connections.

**PgBouncer** is a dedicated connection pooler for PostgreSQL. It sits between your application and PostgreSQL, maintaining a small pool of real database connections and multiplexing thousands of application connections onto them:

```
1000 application threads → PgBouncer → 20 PostgreSQL connections
```

PgBouncer has three modes:
- **Session mode:** One real connection per application session (no multiplexing benefit for idle sessions)
- **Transaction mode:** A real connection is held only during a transaction. One real connection can serve many application connections sequentially. Most common mode.
- **Statement mode:** One statement per real connection. Extremely efficient but prevents multi-statement transactions.

### HTTP connection pooling

HTTP clients pool TCP connections too. When using `requests` in Python or `http.Client` in Go, an internal pool reuses TCP connections for subsequent requests to the same host:

```
HTTP client pool:
  Keep 10 idle connections open to api.example.com
  When a request arrives → use an idle connection immediately
  No TCP handshake, no TLS handshake — just send the HTTP request
```

Without connection pooling, every HTTP call does a TCP + TLS handshake (50–300ms). With pooling, subsequent calls use existing connections (<1ms of setup).

**Important settings:**
- `MaxIdleConns`: How many idle connections to keep open. Set too low → connections close → next request pays handshake cost. Set too high → file descriptors wasted.
- `IdleConnTimeout`: Close connections idle longer than this. Set too low → connections rotate frequently. Too high → you hold connections that the server has already closed (you'll get connection reset errors on the first use after a long idle).
- `MaxConnsPerHost`: Total connection limit per destination host.

### Connection pool leak pattern

A connection leak is when borrowed connections are never returned — typically from code paths that don't properly call `connection.close()` or `connection.release()`:

```python
# Leaking connection: exception skips the close()
def get_user(user_id):
    conn = pool.acquire()
    result = conn.execute("SELECT * FROM users WHERE id = %s", user_id)
    # ← if this throws, conn is never released
    pool.release(conn)
    return result

# Fixed: always release in finally block
def get_user(user_id):
    conn = pool.acquire()
    try:
        return conn.execute("SELECT * FROM users WHERE id = %s", user_id)
    finally:
        pool.release(conn)  # always runs, even on exception
```

Connection leaks are insidious: the app works fine under low load but degrades under heavy traffic as the pool fills with leaked connections and new requests queue indefinitely. Monitoring: track `pool.size - pool.available` over time. If it monotonically increases without load increase, you have a leak.

---

## Interview Cheat Sheet

```
Concept                  Key fact
──────────────────────   ──────────────────────────────────────────────────────────────
Same-origin policy       Browser blocks JS on evil.com from reading responses from bank.com
CORS                     Controls cross-origin script access to responses
CORS preflight           OPTIONS request for non-simple requests (DELETE, custom headers)
Access-Control-Max-Age   Preflight cache lifetime, default 5 seconds, subject to browser caps
Credentialed CORS        Must use exact origin (not *) + Access-Control-Allow-Credentials: true
Cache-Control: public    CDN may cache
Cache-Control: private   Only browser may cache
Cache-Control: no-store  Do not cache anywhere (sensitive data)
Cache-Control: no-cache  Store but revalidate before use (conditional request)
Cache-Control: immutable Skip routine revalidation while fresh
s-maxage                 CDN TTL override (separate from browser max-age)
ETag + 304               Conditional request; saves bandwidth when content unchanged
Vary: Accept-Encoding    Separate cache entries per encoding; Vary: Cookie kills CDN caching
HSTS                     Browser upgrades HTTP→HTTPS without hitting server; prevents SSLstrip
HSTS preload             Hardcoded in browser; HTTPS before first visit; hard to undo
SNI                      Hostname in TLS ClientHello; enables multi-domain HTTPS on one IP
ECH                      Encrypts SNI to hide hostname from network observers
mTLS                     Both client and server present certificates; zero-trust networking
SPIFFE/SPIRE             Workload identity standard; short-lived certs for service-to-service
WebRTC signaling         SDP/ICE exchange via WebSockets (your server); then P2P for media
STUN                     Discovers public IP/port for NAT traversal
TURN                     Media relay fallback when P2P fails (symmetric NAT)
SFU                      Selective Forwarding Unit for group video; receive once, forward N-1
TCP Nagle                Buffer small writes until ACK received; reduces packet count
TCP_NODELAY              Disable Nagle for latency-sensitive small writes
Connection pool          Reuse TCP/DB connections; avoid handshake cost per request
Pool sizing              ~(CPU cores × 2) for PostgreSQL; PgBouncer for large connection counts
Connection leak          Borrowed connection never returned; pool exhausts under load
```

---

[3. Advanced networking](networking-3-advanced.md) · [All lessons](README.md) · [5. System design](networking-5-system-design.md)
