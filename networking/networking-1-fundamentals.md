# Networking — Part 1: Fundamentals
### How Data Moves Across the Internet

> **Level:** Beginner. No prior networking knowledge assumed.
> **Goal:** By the end of this file you will understand how a packet travels from your laptop to a server in another country and back — every layer of that journey.

> **Series:** This is Part 1 of 3.
> - Part 1 (this file): OSI model, IP, TCP, UDP, DNS, HTTP/1.x
> - Part 2: HTTP/2, HTTP/3/QUIC, TLS/HTTPS, WebSockets
> - Part 3: TCP congestion control, BGP, Anycast, container networking

---

## Table of Contents

- [The Core Idea — Packets](#the-core-idea--packets)
- [The OSI Model — A Map of the Problem](#the-osi-model--a-map-of-the-problem)
- [Layer 3 — IP Addresses](#layer-3--ip-addresses)
- [ARP — Resolving IP Addresses to MAC Addresses](#arp--resolving-ip-addresses-to-mac-addresses)
- [Layer 4 — TCP vs. UDP](#layer-4--tcp-vs-udp)
- [DNS — The Internet's Phone Book](#dns--the-internets-phone-book)
- [HTTP/1.x — How the Web Talks](#http1x--how-the-web-talks)
- [Ports and Sockets](#ports-and-sockets)
- [The Four Types of Network Delay](#the-four-types-of-network-delay)
- [Putting It All Together — A Full Request Journey](#putting-it-all-together--a-full-request-journey)

---

## The Core Idea — Packets

Imagine you want to send a 10-page letter to a friend. You could fold all 10 pages into one enormous envelope and mail it. But what if the postal service only accepts envelopes with one page inside? You'd break the letter into 10 smaller envelopes, number them, and mail them separately. Your friend reassembles them in order when they arrive.

This is exactly how the internet works — except instead of paper, the "pages" are chunks of digital data called **packets**, and instead of one postal route, each packet can take a different path through thousands of routers to reach its destination.

Every piece of data you send — a web request, a video stream, a chat message — is broken into packets. Each packet is small (typically 1,500 bytes or less on Ethernet). Packets travel independently, potentially by different routes, and are reassembled at the destination.

**Why packets?**
- Efficient use of shared links: if your 10 MB file were sent as one giant stream, it would monopolize a link for seconds, blocking everyone else. With packets, many users' data is interleaved on the same wire.
- Resilience: if one path through the network is congested or broken, individual packets can be rerouted. A stream would break entirely.
- Fair sharing: routers can interleave packets from thousands of simultaneous users.

---

## The OSI Model — A Map of the Problem

Networking is complex. To manage that complexity, engineers organized it into **layers** — each layer handles one specific concern and talks only to the layers directly above and below it. This is the **OSI model** (Open Systems Interconnection).

Think of it like mailing a physical letter through a corporation:
- **You** write the letter (Application layer)
- The **secretary** puts it in an envelope and addresses it (Presentation/Session)
- The **mailroom** wraps it in a shipping box and adds a shipping label (Transport)
- The **shipping company** decides which truck to put it on (Network)
- The **truck driver** physically drives it to the next depot (Data Link / Physical)

Each layer adds its own wrapping (header) to the data. At the destination, layers are peeled off in reverse. This process is called **encapsulation** (wrapping) and **decapsulation** (unwrapping).

```
OSI Layer    Name              What it does                     Protocol examples
─────────    ────              ────────────                     ─────────────────
Layer 7      Application       What the data means to the app   HTTP, DNS, SMTP, FTP
Layer 6      Presentation      Encoding, compression, encryption TLS/SSL, JSON, gzip
Layer 5      Session           Managing connections/sessions     (often merged with L4/L7)
Layer 4      Transport         End-to-end delivery, port nums    TCP, UDP
Layer 3      Network           Routing packets across networks   IP (IPv4, IPv6)
Layer 2      Data Link         Node-to-node delivery on one link Ethernet, Wi-Fi (MAC addr)
Layer 1      Physical          Raw bits over a wire/radio        Ethernet cable, fiber, radio
```

In practice, engineers mostly talk about **L3 (IP), L4 (TCP/UDP), and L7 (HTTP)**. The other layers matter for deep networking work but less for system design interviews.

**The Internet model (TCP/IP model)** collapses the OSI layers into 4:
- Application (OSI 5–7)
- Transport (OSI 4)
- Internet (OSI 3)
- Link (OSI 1–2)

When engineers say "L4 load balancer" or "L7 routing," they are using OSI layer numbers to describe what level the decision is made at — what information the system can see and act on.

### What gets wrapped inside a frame?

Follow a small HTTP/1.1 request over plain TCP on an Ethernet LAN. Each layer adds information for a different decision.

```mermaid
flowchart TD
    H["HTTP request · GET /users"] -->|Add ports and sequence number| T["TCP segment · 54321 → 80"]
    T -->|Add source and destination IPs| I["IP packet · laptop → server"]
    I -->|Add link header and trailer| F["Ethernet frame · laptop → gateway"]
    F -->|Router removes the link header and trailer| R["Forward the IP packet in a new frame"]
```

**Why is the gateway the frame destination?** The server is off the LAN. The laptop addresses the first frame to its next hop. The IP destination still identifies the server.

---

## Layer 3 — IP Addresses

Every device on the internet has an **IP address** — a numerical label that identifies it, similar to a postal address.

### IPv4

IPv4 addresses are 32-bit numbers, written as four groups of 0–255 separated by dots:

```
192.168.1.100
```

32 bits → 2^32 = about **4.3 billion** unique addresses. This sounds like a lot. But in 1980 when the protocol was designed, nobody imagined billions of smartphones, IoT devices, cloud servers, and home routers. IPv4 addresses ran out around 2011 (IANA exhaustion), which is why IPv6 and NAT exist.

**Special addresses:**
```
127.0.0.1          → Loopback (yourself, "localhost")
192.168.x.x        → Private network (your home router's internal range)
10.x.x.x           → Private network (corporate networks, cloud VPCs)
172.16.x.x–172.31.x.x → Private network
0.0.0.0            → "Any address" / unspecified
255.255.255.255    → Broadcast (send to all devices on the local network)
```

Private addresses are **not routable** on the public internet. Your home computer's IP is `192.168.1.5` — that address means nothing outside your home network. Your router has a public IP (assigned by your ISP) and translates between the two using NAT (covered in Part 3).

### CIDR — Subnets

CIDR (Classless Inter-Domain Routing) notation describes a **range** of IP addresses using a prefix and a mask:

```
192.168.1.0/24
```

The `/24` means "the first 24 bits are the network prefix; the remaining 8 bits are host addresses." A /24 subnet contains 2^8 = 256 addresses (192.168.1.0 through 192.168.1.255).

```
/32 → 1 address   (a single host)
/31 → 2 addresses (point-to-point link)
/24 → 256 addresses
/16 → 65,536 addresses
/8  → 16,777,216 addresses
/0  → all addresses (the entire internet)
```

CIDR matters for system design when configuring cloud VPCs (Virtual Private Clouds), security group rules ("allow traffic from this IP range"), and understanding what "this IP is in my network" means.

### IPv6

IPv6 addresses are 128-bit numbers, written as eight groups of four hexadecimal digits:

```
2001:0db8:85a3:0000:0000:8a2e:0370:7334
```

128 bits → 2^128 ≈ 340 undecillion addresses. Enough for every atom on Earth to have an address. IPv6 adoption has been slow (decades of infrastructure built for IPv4) but is now over 40% of internet traffic. Most modern systems run **dual-stack** (both IPv4 and IPv6).

---

## ARP — Resolving IP Addresses to MAC Addresses

IP addresses get a packet to the right machine on the internet. But on a local network (your home Wi-Fi, a datacenter rack), the actual transmission uses **MAC addresses** (Media Access Control) — 48-bit hardware identifiers burned into every network interface card at manufacture.

The question: you know a device's IP address (`192.168.1.5`). How do you find its MAC address to actually send it a frame on the local network? That's **ARP (Address Resolution Protocol)**.

### How ARP works

ARP uses a broadcast: "Who has IP `192.168.1.5`? Tell me your MAC address."

```
Machine A (192.168.1.10) wants to talk to Machine B (192.168.1.5):

1. Machine A broadcasts ARP request to FF:FF:FF:FF:FF:FF (everyone on the LAN):
   "Who has 192.168.1.5? Tell 192.168.1.10 (MAC: AA:BB:CC:DD:EE:01)"

2. Every machine on the LAN receives this broadcast.
   Only Machine B (192.168.1.5) replies:
   ARP reply (unicast) to Machine A: "192.168.1.5 is at AA:BB:CC:DD:EE:02"

3. Machine A caches this mapping:
   ARP cache: 192.168.1.5 → AA:BB:CC:DD:EE:02

4. Machine A can now send Ethernet frames directly to Machine B using its MAC address.
```

**ARP cache** stores recently resolved mappings. Entries expire after a few minutes (typically 2–20 minutes depending on OS). You can view it with `arp -a` on any OS.

### What happens when the destination is on a different network?

If the destination IP is outside the local subnet (e.g., `142.250.80.46` for Google), Machine A doesn't ARP for Google directly — it ARPs for the **default gateway** (the router). The router has a MAC address on the local network; Machine A sends the frame to the router's MAC, and the router forwards it toward Google.

This is the boundary between Layer 2 (MAC addresses, local delivery) and Layer 3 (IP addresses, global routing): Layer 3 decides *where* the packet is going globally; Layer 2 handles *how* to deliver the next hop locally.

### ARP in interviews

ARP comes up in the classic "what happens when you type google.com" question. The full sequence is:
1. DNS lookup → get IP address
2. Is the IP on my local subnet? No → send to default gateway
3. ARP for the gateway's MAC address (if not cached)
4. Send the TCP SYN inside an Ethernet frame to the gateway's MAC

**ARP spoofing** is a local network attack: a malicious machine sends fake ARP replies claiming "I am the gateway" so all traffic flows through the attacker. Mitigated by Dynamic ARP Inspection on managed switches.

---

## Layer 4 — TCP vs. UDP

IP (Layer 3) gets a packet from one machine to another. But IP is a **best-effort** protocol: it makes no guarantees. A packet might be lost, duplicated, or arrive out of order. IP doesn't care — it just forwards.

Layer 4 adds the missing guarantees — but in two very different ways depending on what you need.

### TCP — Transmission Control Protocol

TCP is the **reliable, ordered, connection-oriented** transport protocol. It is what HTTP, databases, SSH, email, and most internet protocols use.

**What TCP provides:**
- **Reliability:** TCP acknowledges bytes cumulatively. ACK 3001 means the receiver has all bytes through 3000 and expects 3001 next. One ACK can cover multiple segments. TCP retransmits missing data when it detects loss.
- **Ordering:** Packets are numbered (sequence numbers). The receiver reassembles them in order, even if they arrive out of order.
- **Flow control:** The receiver advertises how much buffer space it has (the window size). The sender doesn't send faster than the receiver can consume.
- **Congestion control:** TCP monitors the network and backs off when it detects congestion (more on this in Part 3).
- **Connection-oriented:** A connection must be established before data flows, and torn down afterward.

**The TCP 3-way handshake — establishing a connection:**

Before any data is sent, TCP performs a handshake:

```
Client                    Server
  │                          │
  │──── SYN (seq=x) ────────►│  "I want to connect. My starting sequence number is x."
  │                          │
  │◄─── SYN-ACK (seq=y, ack=x+1) ─│  "OK. My seq number is y. I acknowledge your x."
  │                          │
  │──── ACK (ack=y+1) ──────►│  "I acknowledge your y. Connection established."
  │                          │
  │          DATA            │
  │◄──────────────────────── │
```

The client can send data with its final ACK after **1 round trip (RTT)**. With symmetric delays, the server receives that ACK at 1.5 RTT. The distinction matters when estimating request latency. See [RFC 9293](https://www.rfc-editor.org/rfc/rfc9293.html#section-3.5).

**TCP 4-way termination — closing a connection:**

```
Client                    Server
  │──── FIN ───────────────►│  "I'm done sending."
  │◄─── ACK ────────────────│  "Acknowledged."
  │◄─── FIN ────────────────│  "I'm also done sending."
  │──── ACK ───────────────►│  "Acknowledged. Connection closed."
```

Both sides must independently close their half of the connection. The two-step close (FIN + ACK for each direction) allows one side to finish sending while the other side closes first.

**TIME_WAIT state:** After closing, the client waits in TIME_WAIT for 2 × MSL (Maximum Segment Lifetime, typically 60 seconds) before the port can be reused. This ensures delayed packets from the old connection don't contaminate a new one using the same port. On high-throughput servers that close many connections quickly, TIME_WAIT can exhaust available ports — a real production issue.

**TCP headers (what matters for interviews):**
```
Source port     (16 bits) — which port on the sender
Destination port (16 bits) — which port on the receiver
Sequence number  (32 bits) — ordering
Ack number       (32 bits) — what has been received
Window size      (16 bits) — flow control
Flags            — SYN, ACK, FIN, RST, PSH, URG
```

---

### UDP — User Datagram Protocol

UDP is the **unreliable, connectionless** transport protocol. It's just: "send this packet; I don't care if it arrives."

```
UDP offers:
  ✓ Low overhead (8-byte header vs. TCP's 20-byte minimum)
  ✓ Low latency (no handshake, no waiting for acknowledgments)
  ✓ Broadcast and multicast support
  ✗ No reliability (packets can be lost)
  ✗ No ordering guarantee
  ✗ No congestion control (UDP will happily flood the network)
```

**When is UDP the right choice?**

**Real-time audio/video:** A video call with Zoom. If a video frame arrives late, you don't want TCP to pause everything waiting for a retransmit — you'd rather drop the frame and continue with the current one. A 200ms-old audio packet is useless; better to skip it. UDP lets the application implement its own "good enough" delivery.

**DNS:** A small UDP query and reply take **1 RTT** between the client and resolver, plus any time the resolver spends finding the answer. A truncated UDP response can trigger a retry over TCP. [DNS also supports TCP directly](https://www.rfc-editor.org/rfc/rfc7766.html).

**Online games:** Games send position updates many times per second. If the update for frame 45 is lost, frame 46 will be along shortly. Waiting for a retransmit of frame 45 would cause worse problems than just skipping it. Games use UDP with their own application-level logic for reliability where needed (player damage, pickups) and skip reliability for positions.

**QUIC (HTTP/3):** Uses UDP as its base but reimplements reliability, ordering, and congestion control on top — but per-stream, avoiding TCP's single-stream limitation. (Covered in depth in Part 2.)

---

### TCP vs. UDP — decision guide

```
Use TCP when:                              Use UDP when:
────────────────────────────────────────   ──────────────────────────────────────────
Every byte must arrive (file transfer)     Real-time, latency > reliability (video)
Order matters (database protocol)         Tiny request-response (DNS)
You need connection state (HTTP)          Application implements own reliability
You don't control the receiver's code     Multicast or broadcast
```

---

## DNS — The Internet's Phone Book

You type `google.com` in your browser. The browser needs an IP address to connect to. **DNS (Domain Name System)** is the service that translates human-readable hostnames into IP addresses.

Without DNS you'd have to memorize `142.250.80.46` instead of `google.com`. DNS lets humans use names while computers route by numbers.

### DNS record types

```
Record  Purpose                           Example
──────  ───────                           ───────
A       IPv4 address for a hostname       google.com → 142.250.80.46
AAAA    IPv6 address for a hostname       google.com → 2607:f8b0:4004:c07::64
CNAME   Alias (one name → another name)  www.example.com → example.com
MX      Mail server for a domain         example.com → mail.example.com
TXT     Arbitrary text (used for SPF,     "v=spf1 include:..."
        DKIM, domain verification)
NS      Name servers for a domain        example.com → ns1.example.com
SOA     Start of Authority (metadata     (serial number, refresh, TTL)
        about a DNS zone)
```

**TTL (Time To Live):** Every DNS record has a TTL in seconds. Caches hold the record for this duration, then re-query. Short TTL (60 seconds) → changes propagate quickly but more queries. Long TTL (86400 seconds = 1 day) → fewer queries, but changes take a day to propagate. Most production DNS records use TTL of 60–300 seconds.

### How a DNS query is resolved

When you type `google.com`, here's the chain of events:

**Step 1 — Local cache:** Your OS checks its DNS cache. Have you looked up `google.com` recently and is the TTL still valid? If yes, done immediately.

**Step 2 — Recursive resolver:** Your OS sends the query to a **recursive resolver** — typically provided by your ISP (e.g., Comcast's DNS) or a public resolver (Google's `8.8.8.8`, Cloudflare's `1.1.1.1`). The resolver does the heavy lifting on your behalf.

**Step 3 — Root nameservers:** On a cold cache, the resolver asks a root server for a referral to the `.com` nameservers.
```
Resolver: "Who handles .com?"
Root:     "Here are the nameservers for .com and their addresses."
```

**Step 4 — TLD nameserver:** The resolver asks the `.com` TLD nameserver.
```
Resolver: "Who handles google.com?"
.com TLD: "Ask 216.239.32.10 (Google's authoritative nameserver)"
```

**Step 5 — Authoritative nameserver:** Google's own DNS server knows the answer.
```
Resolver: "What's the A record for google.com?"
Google NS: "142.250.80.46, TTL 300"
```

**Step 6 — Returned to you:** The resolver caches the result (for 300 seconds in this example) and returns it to your OS, which caches it, and passes it to the browser.

### Which DNS lookups can we skip?

Assume the browser and OS both missed their caches. Here are two possible paths for a single A record.

```mermaid
sequenceDiagram
    participant C as OS resolver
    participant R as Recursive resolver
    participant Root as Root
    participant T as .com
    participant A as Authoritative
    C->>R: A for api.example.com?
    alt Fresh answer in cache
        R-->>C: Address and remaining TTL
    else No answer or delegation cached
        R->>Root: Find .com
        Root-->>R: .com nameservers
        R->>T: Find example.com
        T-->>R: example.com nameservers
        R->>A: A for api.example.com?
        A-->>R: Address and TTL
        R-->>C: Address and TTL
    end
```

**Interview question** · What if only the delegation is cached?

The resolver can ask the authoritative server directly if it has a usable address for that server.

A local cache hit avoids the network. A hit at a remote resolver still costs a round trip.

### GeoDNS

DNS can return different results to different clients based on geography. When a CDN like Cloudflare resolves `static.yourapp.com`, users in Europe get a European edge server IP; users in Asia get an Asian edge server IP. This is **GeoDNS** — routing users to the nearest infrastructure by returning different DNS records based on the client's IP location.

---

## HTTP/1.x — How the Web Talks

HTTP (HyperText Transfer Protocol) is the application-layer protocol used by web browsers and servers. It runs over TCP.

### HTTP/1.0 — one request per connection

In HTTP/1.0 (1996), every request required a brand new TCP connection:

```
Client → TCP handshake → Server    (1 RTT overhead)
Client → GET /index.html → Server
Client ← 200 OK + HTML ← Server
Client → TCP close

Client → TCP handshake → Server    (1 RTT overhead again!)
Client → GET /style.css → Server
Client ← 200 OK + CSS ← Server
Client → TCP close
...
```

For a page with 30 resources (HTML + CSS + JS + images), this means 30 TCP handshakes. Brutal.

### HTTP/1.1 — keep-alive and persistent connections

HTTP/1.1 (1997, still widely used today) introduced **persistent connections** (keep-alive):

```
Client → TCP handshake → Server    (1 RTT — only once)
Client → GET /index.html → Server
Client ← 200 OK + HTML ← Server
Client → GET /style.css → Server   (no new handshake!)
Client ← 200 OK + CSS ← Server
Client → GET /script.js → Server
Client ← 200 OK + JS ← Server
...
Client → TCP close
```

The same TCP connection is reused for multiple requests. The handshake overhead is paid once.

**HTTP/1.1 headers you see in every request:**
```
GET /api/users HTTP/1.1
Host: api.example.com
Accept: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiJ9...
Connection: keep-alive
User-Agent: Mozilla/5.0 ...
```

```
HTTP/1.1 200 OK
Content-Type: application/json
Content-Length: 342
Cache-Control: public, max-age=3600
Connection: keep-alive

{"users": [...]}
```

**HTTP methods** define the intent of the request:
```
GET     → retrieve a resource (no body, should be safe and idempotent)
POST    → create a resource or submit data (has body)
PUT     → replace a resource entirely (idempotent)
PATCH   → partially update a resource
DELETE  → delete a resource (idempotent)
HEAD    → like GET but returns headers only (no body) — used to check existence
OPTIONS → ask server what methods are allowed for a resource (CORS preflight)
```

### HTTP/1.1 pipelining — the failed optimization

HTTP/1.1 technically supports **pipelining**: send multiple requests without waiting for each response.

```
Client → GET /a
Client → GET /b     (don't wait for /a's response)
Client → GET /c
Server ← 200 /a
Server ← 200 /b
Server ← 200 /c
```

Sounds great. In practice it was **almost never used** because of **Head-of-Line (HOL) blocking**: the server must respond to requests in order. If `/a` takes 500ms to generate, the fast responses for `/b` and `/c` sit waiting behind it. The connection is effectively blocked on the slow request.

The real solution to HOL blocking in HTTP came with HTTP/2 (Part 2 of this series).

### HTTP status codes — the essential ones

```
1xx — Informational
  100 Continue            → Server received request headers, client can send body

2xx — Success
  200 OK                  → Standard success
  201 Created             → Resource was created (POST)
  204 No Content          → Success, nothing to return (DELETE)
  206 Partial Content     → Range request fulfilled (video seeking)

3xx — Redirection
  301 Moved Permanently   → URL changed forever; update bookmarks
  302 Found               → Temporary redirect
  304 Not Modified        → Cached version is still valid (ETag match)
  307 Temporary Redirect  → Like 302 but method must not change
  308 Permanent Redirect  → Like 301 but method must not change

4xx — Client Error
  400 Bad Request         → Malformed request syntax
  401 Unauthorized        → Not authenticated (confusingly named)
  403 Forbidden           → Authenticated but not authorized
  404 Not Found           → Resource doesn't exist
  405 Method Not Allowed  → Wrong HTTP method for this endpoint
  409 Conflict            → Resource state conflict (duplicate, version mismatch)
  410 Gone                → Resource existed but was deleted permanently
  422 Unprocessable Entity → Valid syntax but semantic error (validation failure)
  429 Too Many Requests   → Rate limited

5xx — Server Error
  500 Internal Server Error → Generic server bug
  502 Bad Gateway           → Upstream service returned bad response
  503 Service Unavailable   → Server overloaded or down for maintenance
  504 Gateway Timeout       → Upstream service didn't respond in time
```

**Interview note:** Using the wrong status code is a subtle but real API design mistake. Returning `200 OK` with `{"error": "not found"}` in the body is wrong — it breaks every client that reads the status code (monitoring systems, API clients, load balancers that do health checks). Use `404`. Similarly, returning `200 OK` when authentication fails breaks HTTP clients that parse status codes for auth flows. Use `401`.

---

## Ports and Sockets

### Ports

An IP address identifies a machine. A **port** identifies a specific process on that machine. Think of an IP address as a building address and a port as the apartment number.

Ports are 16-bit numbers (0–65535). Well-known port assignments:

```
Port    Protocol     Notes
──────  ──────────   ─────────────────────────────────────
20, 21  FTP          File Transfer Protocol (rarely used now)
22      SSH          Secure Shell (remote server access)
25      SMTP         Email sending
53      DNS          DNS queries (UDP usually, TCP for large responses)
80      HTTP         Unencrypted web traffic
110     POP3         Email retrieval
143     IMAP         Email retrieval
443     HTTPS        Encrypted web traffic (HTTP over TLS)
3306    MySQL        MySQL database
5432    PostgreSQL   PostgreSQL database
6379    Redis        Redis key-value store
8080    HTTP alt     Development server, proxy, Kubernetes services
9200    Elasticsearch HTTP API
27017   MongoDB      MongoDB database
```

Ports 0–1023 are **well-known ports** and require root/admin privileges to bind on Unix systems. Ports 1024–49151 are **registered ports**. Ports 49152–65535 are **ephemeral ports** — used as the source port for outgoing connections (your browser picks a random ephemeral port as the "return address" for each connection it makes).

### Sockets

A **socket** is the combination of IP address + port that uniquely identifies a network endpoint. A TCP **connection** is identified by 4 values:
```
(source_IP, source_port, destination_IP, destination_port)
```

This 4-tuple is called the **socket pair**. Even though a server has one IP and one port (e.g., `192.168.1.1:80`), it can maintain millions of simultaneous connections because each connection's source (client IP + client port) is unique.

A single listening port can serve many clients. The available address and port combinations, file descriptors, memory and other system limits bound the connection count.

---

## Putting It All Together — A Full Request Journey

You type `https://api.example.com/users` in your browser. Let's trace every step:

**Step 1 — DNS resolution:**
```
Browser checks DNS cache → not found
OS checks DNS cache → not found
OS asks recursive resolver (8.8.8.8): "What's the IP for api.example.com?"
Resolver: root NS → .com TLD NS → example.com authoritative NS
Answer: 93.184.216.34, TTL 300
```

**Step 2 — TCP connection (to port 443 for HTTPS):**
```
Client (local IP: 10.0.1.5, random ephemeral port: 54321) connects to 93.184.216.34:443
→ SYN
← SYN-ACK
→ ACK
Connection established
```

**Step 3 — TLS handshake (for HTTPS):**
```
→ ClientHello with key share
← ServerHello with key share
← EncryptedExtensions, Certificate, CertificateVerify, Finished
→ Finished
The client can now send its HTTP request over TLS 1.3.
```
(TLS is covered in depth in Part 2)

**Step 4 — HTTP request:**
```
→ GET /users HTTP/1.1
  Host: api.example.com
  Accept: application/json
  Authorization: Bearer eyJ...
```

**Step 5 — Server processes request:**
```
Load balancer receives the request → routes to an application server
Application server queries the database
Builds JSON response
```

**Step 6 — HTTP response:**
```
← HTTP/1.1 200 OK
  Content-Type: application/json
  Content-Length: 1024
  Cache-Control: private, max-age=60

  {"users": [...]}
```

**Step 7 — Browser renders:**
```
Browser receives response, parses JSON, renders page
```

The total time for this journey on a typical broadband connection:
```
DNS lookup: 20–50ms (first time) / <1ms (cached)
TCP handshake: 1 RTT ≈ 20–100ms (depends on distance)
TLS handshake: 1–2 RTT ≈ 20–200ms (TLS 1.3 = 1 RTT; TLS 1.2 = 2 RTT)
Server processing: 10–200ms
HTTP request and first response byte: 1 RTT ≈ 20–100ms, excluding processing
Total to first byte: ~90–650ms with these ranges and uncached DNS
```

This breakdown explains why latency matters so much in distributed systems. The network itself — before your server even processes anything — can account for 100–300ms for users far from your servers. CDNs, edge computing, and keeping TCP connections alive all attack this overhead.

---

## The Four Types of Network Delay

When a packet is sent from A to B, there are four distinct sources of delay. Understanding them is essential for reasoning about latency in system design.

```
Packet journey: A → [router queue] → [transmission onto wire] → [wire] → B
```

### 1. Propagation delay

The time for a signal to physically travel from sender to receiver, limited by the speed of light.

```
Propagation delay = distance / propagation speed
Speed of light in fiber ≈ 200,000 km/s (2/3 of speed in vacuum)

New York → London ≈ 5,500 km
Propagation delay ≈ 5,500 / 200,000 = 27.5ms one-way
```

**This is the irreducible floor.** No matter how fast your hardware is, physics limits you. A US-to-Australia connection has ~80ms one-way propagation delay. You cannot make this faster — you can only move servers closer to users (CDN, edge computing).

### 2. Transmission delay

The time to push all bits of the packet onto the wire.

```
Transmission delay = packet size / link bandwidth

A 1,500-byte packet on a 1 Gbps link:
= 12,000 bits / 1,000,000,000 bps = 0.000012 seconds = 12 microseconds
```

For typical packet sizes on modern links, transmission delay is negligible (microseconds). It matters when sending large packets over slow links (e.g., a 1MB file over a 1 Mbps connection = 8 seconds of transmission time).

### 3. Processing delay

The time a router/switch takes to examine a packet's headers and decide where to forward it. On modern hardware: microseconds to low milliseconds. Negligible for most system design calculations, but can accumulate across many hops or under heavy CPU load.

### 4. Queuing delay

The time a packet waits in a router's queue before being transmitted. This is the **most variable** delay — it can be zero (empty queue) or hundreds of milliseconds (congested router with a full buffer).

Queuing delay is the reason network latency fluctuates. Propagation delay is fixed; queuing delay is not. A route with 40ms propagation delay might show P99 latency of 200ms because packets are occasionally queued behind a burst of other traffic.

```
Total latency = propagation + transmission + processing + queuing

For a typical internet request:
  Propagation: 10–150ms (dominant factor, determined by distance)
  Transmission: <1ms (negligible on modern links)
  Processing: <1ms per hop
  Queuing: 0–100ms (highly variable, the source of jitter)
```

### Why this matters in system design

**P99 vs P50 latency gap:** P50 latency ≈ propagation + processing. P99 latency includes queuing spikes. A wide P50→P99 gap means you have a queuing/congestion problem, not a distance problem.

**Bufferbloat:** When routers have large buffers, queuing delay can reach hundreds of milliseconds even on lightly congested links. The packets don't get dropped (buffer is large), but they wait a long time. This is why latency and packet loss are imperfect congestion signals — large buffers hide congestion from TCP until it's severe.

**RTT components:** When you measure ping (round-trip time), you're measuring 2 × (propagation + transmission + processing + queuing). Propagation is stable; queuing varies. High variance in ping = congestion.

---

## Summary — What to Know Cold

```
Concept                Key fact
──────────────────     ───────────────────────────────────────────────────
Packets                Data is broken into ~1500-byte chunks; each routes independently
OSI Layers             L3=IP (routing), L4=TCP/UDP (transport), L7=HTTP (application)
IPv4                   32-bit, 4.3B addresses, mostly exhausted
IPv6                   128-bit, practically unlimited
CIDR /24               256 addresses; /16 = 65K; /8 = 16M
ARP                    Resolves IP → MAC address via broadcast on local network
ARP spoofing           Attacker claims to be the gateway; mitigated by Dynamic ARP Inspection
TCP handshake          SYN → SYN-ACK → ACK (1 RTT before data)
TCP guarantees         Reliability, ordering, flow control, congestion control
UDP                    Fire-and-forget; used for DNS, video/audio, games
DNS resolution         Client → recursive resolver → root → TLD → authoritative
DNS record types       A (IPv4), AAAA (IPv6), CNAME (alias), MX (mail), TXT (misc)
HTTP/1.0               New TCP connection per request
HTTP/1.1               Persistent connections (keep-alive), HOL blocking on pipelining
HTTP status codes      200 OK, 201 Created, 400 Bad Request, 401 Unauth, 404 Not Found
Port 80/443            HTTP / HTTPS
Socket pair            (src_IP, src_port, dst_IP, dst_port) identifies a connection
Propagation delay      distance / speed-of-light; irreducible; fix by moving servers closer
Transmission delay     packet size / bandwidth; negligible on modern links
Queuing delay          wait in router buffer; most variable; source of P99 latency spikes
Bufferbloat            large router buffers hide congestion, cause high but stable latency
```

---

*Continue to Part 2: HTTP/2, HTTP/3/QUIC, TLS, WebSockets*

*Last updated: June 2026*
