# Networking — Part 6: A Deeper Look at TCP and IP

[Networking](README.md) · Part 6 of 7 · [Interactive lab](README.md#five-interactive-experiments)

> **Goal:** Explain how a laptop joins a network, why a large transfer can stall and what TCP socket states reveal.

## Joining a network

On a typical IPv4 home network, a new client uses DHCP to obtain a lease. The DHCP server can supply a subnet mask, default gateway and DNS resolver along with the address.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as DHCP server
    C->>S: Discover · broadcast
    S-->>C: Offer · 192.168.1.20
    C->>S: Request · select offer
    S-->>C: ACK · lease and configuration
    Note over C: Renew before lease expiry
```

**How does the laptop find its gateway?** For IPv4, it uses ARP to resolve the next hop's link address. For IPv6, Neighbor Discovery uses ICMPv6 messages. A Router Solicitation can prompt a Router Advertisement announcing a default router and prefixes. Neighbor Solicitation and Advertisement resolve a neighbor's link address and help check reachability. A host may form its own address using SLAAC when the advertised prefix permits it.

**Why keep ICMP working?** Echo messages support diagnostics, Time Exceeded helps explain hop limits, and Packet Too Big helps IPv6 senders adapt to a smaller path MTU. A missing echo reply alone cannot tell you whether an HTTPS service is down.

## Where does DNS privacy end?

| Resolver transport | Typical port | What changes? |
|---|---|---|
| Traditional DNS | UDP or TCP 53 | Queries are normally visible on the local path |
| DNS over TLS (DoT) | TCP 853 | A dedicated TLS connection protects queries to the resolver |
| DNS over HTTPS (DoH) | HTTPS 443 | DNS messages travel in HTTPS requests and responses |

Both encrypted options protect the client-to-resolver hop. The chosen resolver still handles the query. Destination IP addresses can remain visible. DNSSEC addresses a separate question about the authenticity of signed DNS data.

## Why small requests work while large responses stall

**MTU** is the largest IP packet a link can carry without fragmentation. The smallest link MTU along the path constrains what fits end to end. **MSS** is a TCP payload limit advertised by a receiver. The sender also accounts for the path MTU and the headers it actually uses.

```text
1500-byte IP packet, minimum headers
IPv4   [20 IP][20 TCP][              1460 data              ]
IPv6   [   40 IP    ][20 TCP][           1440 data          ]
```

Suppose a tunnel reduces the inner path MTU to 1400 bytes. The IPv4 payload budget with those same TCP headers becomes 1360 bytes. TCP options can reduce the actual payload further.

```mermaid
flowchart TD
    P["Packet larger than outgoing MTU"] --> V{"IP version?"}
    V -->|IPv4| D{"Do not fragment set?"}
    D -->|No| F["Router may fragment"]
    D -->|Yes| A["Drop and send ICMP fragmentation needed"]
    V -->|IPv6| B["Drop and send ICMPv6 Packet Too Big"]
    A --> S["Sender can reduce packet size"]
    B --> S
```

IPv6 routers never fragment packets. The source can fragment if necessary. In classic Path MTU Discovery, lost ICMP feedback can leave a sender repeatedly transmitting oversized packets. This can look like a successful handshake followed by a stalled transfer. Packetization-layer probing can help when feedback is missing.

## How fast can one TCP flow go?

- **Bandwidth** describes capacity. A 1 Gbps path can carry at most 1 billion bits per second at that layer.
- **Throughput** is the observed rate at a stated layer, including whatever overhead that measurement counts.
- **Goodput** counts useful application data delivered per second. Sending 100 MB of useful data in 2 seconds gives 50 MB/s or 400 Mbps in decimal units.

TCP has two independent limits on outstanding data. The receiver advertises **rwnd** to protect its buffer. The sender adapts **cwnd** to protect the network. The smaller window bounds the amount in flight.

For an 80 ms RTT and a 1 MB receive window, the ideal window-limited ceiling is `1 MB × 8 ÷ 0.08 s = 100 Mbps`. Even a 1 Gbps link cannot make that single flow fill the path. At 80 ms, filling 1 Gbps takes about 10 MB in flight. Loss, application delays and overhead lower the useful rate.

**Interview check · Would enlarging the receive buffer help?** Only if the receive window is limiting delivery. If congestion has reduced cwnd to 250 KB, the same calculation gives 25 Mbps regardless of a larger rwnd.

## Read a TCP teardown

```mermaid
sequenceDiagram
    participant A as Active closer
    participant B as Peer
    A->>B: FIN
    Note over A: FIN_WAIT_1
    B-->>A: ACK
    Note over B: CLOSE_WAIT
    Note over A: FIN_WAIT_2
    B-->>A: FIN when application closes
    Note over B: LAST_ACK
    A->>B: Final ACK
    Note over A: TIME_WAIT
    Note over B: CLOSED
```

Here the active closer stays in **TIME_WAIT** so it can acknowledge a repeated FIN and allow old segments to expire. A large count can reflect normal churn. **CLOSE_WAIT** means the peer has finished sending while the local application still has its end open. Persistent growth suggests checking cleanup paths and stuck handlers. Either a client or a server can initiate close.

### Why outbound connections can run out

For a fixed source IP connecting to the same destination IP and port over TCP, each simultaneous connection needs a distinct local port. The ephemeral range is finite. A NAT gateway can impose a second limit on translated mappings.

Suppose 20,000 usable ports serve a single destination and each tuple stays unavailable for an average of 50 seconds. Under those assumptions, `20,000 ÷ 50 ≈ 400` new connections per second is the steady-state ceiling. The 50 seconds is an example, not an OS default. Other destinations can reuse the same source port in distinct tuples.

**What would you measure first?** Compare new connections per second with request rate, inspect socket states by destination and check NAT allocation metrics. Reuse healthy connections and bound pool sizes before changing system settings.

Further reading includes [DHCP](https://www.rfc-editor.org/rfc/rfc2131.html), [IPv6 Neighbor Discovery](https://www.rfc-editor.org/rfc/rfc4861.html), [IPv6 packet size](https://www.rfc-editor.org/rfc/rfc8200.html#section-5), [TCP](https://www.rfc-editor.org/rfc/rfc9293.html), [congestion control](https://www.rfc-editor.org/rfc/rfc5681.html), [DoT](https://www.rfc-editor.org/rfc/rfc7858.html) and [DoH](https://www.rfc-editor.org/rfc/rfc8484.html).

---

[5. System design](networking-5-system-design.md) · [All lessons](README.md) · [7. Interview scenarios](networking-7-interview-scenarios.md)
