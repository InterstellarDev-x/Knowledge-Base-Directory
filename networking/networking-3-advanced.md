# Networking — Part 3: Advanced Concepts

[Networking](README.md) · Part 3 of 7 · [Interactive lab](README.md#five-interactive-experiments)

### TCP Internals · BGP · Anycast · NAT · Container Networking

> **Level:** Advanced. Assumes Parts 1 and 2.
> **Goal:** Understand how TCP avoids congesting the internet, how global routing works (BGP), how CDNs and DNS use Anycast, how NAT works (and why it breaks things), and how containers and Kubernetes handle networking.

---

## Table of Contents

- [TCP Congestion Control — How TCP Doesn't Break the Internet](#tcp-congestion-control--how-tcp-doesnt-break-the-internet)
- [BGP — How the Internet Routes Between Networks](#bgp--how-the-internet-routes-between-networks)
- [Anycast — One IP, Many Locations](#anycast--one-ip-many-locations)
- [NAT — Network Address Translation](#nat--network-address-translation)
- [Container Networking](#container-networking)
- [Service Mesh](#service-mesh)
- [Interview Cheat Sheet](#interview-cheat-sheet)

---

## TCP Congestion Control — How TCP Doesn't Break the Internet

### The problem: tragedy of the commons

Imagine a highway shared by thousands of cars. Every driver wants to go as fast as possible. If everyone drives at maximum speed simultaneously, traffic jams occur — throughput actually drops because of accidents and gridlock. The highway collapses under load.

The internet is similar. A network link has a fixed capacity (say, 1 Gbps). If all senders simultaneously try to send as fast as their link allows, routers get overwhelmed, their queues fill up, and packets start being dropped. This was a real crisis in 1986 — the internet experienced its first **congestion collapse**, where throughput dropped to 0.1% of normal because of uncontrolled TCP traffic.

**TCP congestion control** is the set of algorithms that prevent this. Each TCP connection probes the available bandwidth, backs off when congestion is detected, and tries to find the optimal sending rate — the maximum rate that doesn't cause packet loss.

### How TCP detects congestion

TCP can detect congestion two ways:
1. **Packet loss:** A sent packet isn't acknowledged within the timeout window → the network dropped it → congestion
2. **Increased RTT:** Round-trip time increases → network queues are filling up → congestion is developing (used by newer algorithms like BBR)

### The congestion window (cwnd)

TCP limits how much unacknowledged data can be "in flight" at any moment. This limit is the **congestion window (cwnd)**. The amount in flight is:

```
in_flight = min(cwnd, receiver_window)
```

`receiver_window` is set by the receiver to tell the sender how much buffer space it has (flow control). `cwnd` is set by the sender's congestion control algorithm. The sender can only send as fast as the more restrictive of the two.

### Slow Start — probing for available bandwidth

When a new TCP connection is established, the sender doesn't know the network's capacity. Starting too fast risks immediately dropping packets. Starting too slow wastes bandwidth. The **slow start** algorithm probes:

1. Start with `cwnd = 1 MSS` (Maximum Segment Size, typically 1,460 bytes)
2. For every acknowledged packet, increase `cwnd` by 1 MSS
3. This doubles `cwnd` every RTT (exponential growth)
4. Continue until either: packet loss occurs, or `cwnd` reaches a threshold (ssthresh)

```
RTT 1: cwnd = 1  → send 1 packet, get 1 ACK → cwnd = 2
RTT 2: cwnd = 2  → send 2 packets, get 2 ACKs → cwnd = 4
RTT 3: cwnd = 4  → send 4 packets, get 4 ACKs → cwnd = 8
RTT 4: cwnd = 8  → ...
```

Despite the name "slow start," this is actually exponential growth. After just 10 RTTs, `cwnd = 1024 MSS` ≈ 1.4 MB in flight.

### Congestion Avoidance — steady state

Once `cwnd` reaches the slow start threshold (ssthresh), TCP switches to **congestion avoidance**: linear growth instead of exponential.

- For every RTT (roughly), increase `cwnd` by 1 MSS
- This probes gently rather than aggressively

```
RTT n:   cwnd = 1000 → send 1000 packets → receive 1000 ACKs → cwnd = 1001
RTT n+1: cwnd = 1001 → ...
```

### Reaction to packet loss

When a packet is lost (timeout or 3 duplicate ACKs), TCP interprets it as a congestion signal and reacts:

**Timeout (severe):** `cwnd = 1 MSS`, `ssthresh = cwnd/2`. Start over from slow start. This is aggressive because a timeout implies the packet was completely lost and not just delayed.

**3 Duplicate ACKs (mild — fast retransmit/fast recovery):** When the receiver gets an out-of-order packet, it sends duplicate ACKs for the last in-order packet. 3 duplicates suggest the next packet was lost but later packets got through. The sender retransmits immediately (fast retransmit) and sets `ssthresh = cwnd/2`, `cwnd = ssthresh`. No slow start restart — stay in congestion avoidance.

```
Before loss: cwnd = 100
After timeout: cwnd = 1, ssthresh = 50 (slow start back to 50, then linear)
After 3 dup ACKs: cwnd = 50, ssthresh = 50 (stay in congestion avoidance, just halved)
```

### TCP CUBIC — the modern default

The classic algorithm (Reno, described above) was designed for low-bandwidth, high-latency links. On modern high-bandwidth links (100 Gbps datacenter networks), Reno recovers too slowly from packet loss — the linear growth phase takes too long to fill the pipe again.

**TCP CUBIC** (Linux default since 2006) uses a cubic function to grow `cwnd` after a loss event, rather than linear growth. It recovers quickly after loss and is more aggressive in high-bandwidth environments. CUBIC is the default congestion control algorithm on Linux and macOS.

### BBR — Bottleneck Bandwidth and Round-trip propagation time

**BBR** (Google, 2016) takes a fundamentally different approach. Instead of reacting to packet loss, BBR tries to model the network's actual bottleneck bandwidth and minimum RTT, then keeps the sending rate just below the point where queues start building.

BBR uses measurements of:
- **BtlBw** (Bottleneck Bandwidth): the maximum rate the network can sustain (estimated from ACK rates)
- **RTprop** (Round-trip propagation time): the minimum RTT (the RTT when queues are empty)

BBR is especially effective for:
- Long-distance, high-bandwidth connections (Google uses it for YouTube traffic)
- Lossy networks where packet loss occurs even without congestion (BBR doesn't misinterpret random loss as congestion, unlike Reno/CUBIC)

**Why congestion control matters for system design:**
- File transfer performance (S3 uploads, DB backups) is heavily influenced by TCP congestion control. A 10 Gbps link doesn't mean you'll get 10 Gbps throughput if RTT is high — the TCP window size limits you.
- **Bandwidth-delay product (BDP):** Estimate the data needed in flight to keep a path busy. At 1 Gbps and 100 ms RTT, `1,000,000,000 bits/s × 0.1 s ÷ 8 = 12.5 MB`. Both the congestion window and receiver window need to allow roughly that much data. Extra queued data can increase RTT.
- In practice, this means long-distance TCP connections (US to Asia, ~200ms RTT) on high-bandwidth links are limited by the speed at which the congestion window can grow — not by the raw link capacity.

---

## BGP — How the Internet Routes Between Networks

### Autonomous Systems

The internet is not one network — it's thousands of independent networks that agree to talk to each other. Each network is called an **Autonomous System (AS)**. Examples:

- Comcast (AS7922) — a large US ISP
- Google (AS15169) — Google's network
- Cloudflare (AS13335) — Cloudflare's network
- AWS (AS16509) — Amazon Web Services
- Your university (AS...)

Each AS is assigned a unique number (ASN — Autonomous System Number) by IANA. There are ~100,000 ASNs globally.

Within its own network, an AS uses internal routing protocols (OSPF, IS-IS) to route packets. Between ASes, they use **BGP**.

### BGP — Border Gateway Protocol

**BGP (Border Gateway Protocol)** is the protocol that ASes use to tell each other what IP address ranges they own and how to reach them.

Think of it as a postal coordination system between countries. Each country (AS) knows all the street addresses (IP ranges) within its own borders. BGP is the system by which countries tell each other: "To reach addresses 8.8.8.0/24 (Google DNS), route through my network." Each country shares this information with its neighbors, who share it further.

**How BGP works:**

BGP routers (one per AS, at the border) establish **BGP sessions** with neighboring AS routers and exchange **BGP route announcements**:

```
Cloudflare AS13335 announces:
"I own 1.1.1.0/24 (the 1.1.1.1 DNS range).
 If you want to reach 1.1.1.0/24, send packets to me."

Comcast AS7922 receives this, adds it to its routing table:
"To reach 1.1.1.0/24, forward to AS13335."

Comcast re-announces to its neighbors:
"To reach 1.1.1.0/24, go through AS13335 via AS7922."
```

BGP routes propagate through the internet's AS graph. Within minutes (sometimes seconds), all ~100,000 ASes know how to reach 1.1.1.0/24.

### BGP path selection

Multiple routes to the same destination often exist. BGP selects the "best" path using a set of attributes (in priority order):

1. **Local preference** (highest wins) — within an AS, prefer certain routes over others (e.g., prefer cheaper providers)
2. **AS path length** (shortest wins) — prefer fewer hops through other ASes
3. **Origin** (IGP > EGP > incomplete)
4. **MED** (Multi-Exit Discriminator) — hint from other AS about preferred entry point
5. **eBGP over iBGP** — prefer external BGP routes
6. **IGP cost** — prefer routes with lower internal cost to the BGP next-hop

In practice, BGP routing is heavily influenced by **business relationships** between ASes (peering agreements, transit agreements) not just technical metrics.

### BGP security — why it's a fragile system

BGP was designed in 1989 for a much smaller, more trusted internet. It has serious security weaknesses:

**BGP hijacking:** Any AS can announce any IP prefix. In 2010, China Telecom (AS23724) accidentally announced routes for thousands of IP prefixes owned by other ASes — traffic meant for US government sites, Dell, IBM, and many others was routed through China for 18 minutes. This was likely accidental (a configuration error), but the same mechanism could be used maliciously.

**BGP leaks:** A misconfigured router passes routes it shouldn't. In 2019, a small Pennsylvania ISP accidentally leaked millions of routes learned from Verizon to Cloudflare and others, causing widespread internet disruption.

**Mitigations:**
- **RPKI (Resource Public Key Infrastructure):** Cryptographically sign route announcements. A router can verify that an AS is authorized to announce a particular prefix. Adoption is growing (~50% of announced routes are RPKI-signed as of 2025) but not universal.
- **Route filtering:** Large ASes manually filter incoming BGP announcements to reject obviously wrong routes.

**Why this matters for system design:** BGP hijacking is a real operational risk for internet-facing systems. It can redirect your traffic to an attacker or cause complete connectivity loss. Using services with BGP monitoring (Cloudflare, Akamai) provides some protection.

---

## Anycast — One IP, Many Locations

### The concept

Normally, an IP address uniquely identifies one machine. **Anycast** breaks this rule: the same IP address is announced from multiple locations simultaneously, and each client is routed to the nearest one by BGP.

```
Cloudflare announces 1.1.1.1 from:
  - Data center in New York
  - Data center in London
  - Data center in Tokyo
  - Data center in Sydney
  - ... (200+ locations)

A user in Paris queries 1.1.1.1
  → BGP routing picks the "nearest" announcement
  → Query goes to London, not New York
  → 5ms latency, not 100ms
```

### How Anycast routing works

Multiple servers/locations advertise the same IP prefix via BGP. Each router in the internet's routing table sees multiple paths to that prefix (one from each Anycast location) and routes new packets to the "closest" one according to BGP path selection.

Because BGP's shortest path is not geographic (it's based on AS hop count and business agreements), "closest" in Anycast means "fewest BGP hops" or "best BGP path" — which usually correlates with geographic proximity but not always.

Two sites announce the same prefix. This ISP prefers its peering route. If that route disappears, traffic may shift after BGP converges.

```mermaid
flowchart LR
    U[Client] --> I[ISP router]
    I -->|Preferred peer| A["Site A · 192.0.2.0/24"]
    I -. Alternative via transit .-> B["Site B · 192.0.2.0/24"]
```

**What happens to a live TCP session?** If the next packet reaches a site without the connection state, the session can break. A fresh request can establish a new connection to that site.

### Where Anycast is used

**DNS root servers:** The 13 named root server identities are served by many instances using Anycast. A recursive resolver can skip the root if it has a usable cached delegation or answer.

**Cloudflare 1.1.1.1 and 8.8.8.8 (Google DNS):** Anycast across hundreds of locations. Your DNS queries go to a server close to you without any client-side configuration.

**CDN edge networks:** Cloudflare's entire network runs on Anycast. When your browser connects to any Cloudflare-served site, BGP routes your connection to the nearest Cloudflare PoP. No GeoDNS needed — the IP routing itself does the geographic selection.

**DDoS mitigation:** Anycast distributes attack traffic across all PoPs. A 1 Tbps DDoS attack against a single-location server would overwhelm it. Against Cloudflare's Anycast network with 100+ Tbps of capacity spread across 200+ PoPs, the same attack is absorbed.

### Anycast limitations

**TCP state:** Anycast works well for UDP (DNS queries) because each query is stateless. For TCP connections, there's a risk: if BGP re-routes mid-connection (because a PoP goes down or a link changes), the TCP connection goes to a different server that has no state for it, and the connection breaks. Cloudflare mitigates this with sophisticated state synchronization across PoPs and by engineering their Anycast deployment to minimize mid-connection route changes.

**Not suitable for stateful services:** You can't use Anycast for your stateful database. It's the right choice for stateless, read-heavy services (DNS, CDN, DDoS mitigation).

---

## NAT — Network Address Translation

### Why NAT exists

IPv4 has ~4.3 billion addresses. There are ~8 billion internet-connected devices. The math doesn't work. **NAT (Network Address Translation)** is the hack that makes it work.

NAT allows multiple devices on a private network to share a single public IP address.

```
Your home network:
  Laptop:  192.168.1.10  (private, not routable on internet)
  Phone:   192.168.1.11  (private)
  TV:      192.168.1.12  (private)

  Router:  192.168.1.1   (internal) / 203.0.113.42 (public IP from ISP)
```

When your laptop connects to `google.com`, the router:
1. Replaces the source IP (`192.168.1.10`) with the router's public IP (`203.0.113.42`)
2. Replaces the source port (say `54321`) with a new unique port (say `40001`)
3. Stores this mapping in a NAT table: `192.168.1.10:54321 ↔ 203.0.113.42:40001`
4. When Google responds to `203.0.113.42:40001`, the router looks up the NAT table and forwards the packet to `192.168.1.10:54321`

The server sees the same public IPv4 address for both clients. Here is how the gateway routes the replies.

### Two clients, one public address

```mermaid
sequenceDiagram
    participant A as Laptop
    participant B as Phone
    participant N as NAT gateway
    participant S as Server on port 443
    A->>N: From 192.168.1.10:54321
    N->>S: From 203.0.113.42:40001
    B->>N: From 192.168.1.11:54321
    N->>S: From 203.0.113.42:40002
    S-->>N: To 203.0.113.42:40002
    N-->>B: To 192.168.1.11:54321
    S-->>N: To 203.0.113.42:40001
    N-->>A: To 192.168.1.10:54321
```

**Interview question** · Why can both devices use source port 54321?

Their private IP addresses distinguish them internally. The gateway assigns different external ports for these simultaneous TCP connections to the same destination and uses its mapping table to route replies.

### Types of NAT

**Source NAT (SNAT) / "IP Masquerade":** The most common type, described above. Internal private IPs share one public IP. Used by home routers and cloud VPCs for outbound traffic.

**Destination NAT (DNAT) / Port Forwarding:** Translate the destination IP/port. Inbound traffic to `203.0.113.42:80` is forwarded to internal server `192.168.1.5:8080`. Used for hosting services behind a NAT.

**Kubernetes kube-proxy** uses DNAT extensively — a Service IP (`10.96.0.1:80`) is DNAT-translated to a Pod IP (`10.244.1.5:8080`) using iptables rules.

### Why NAT breaks things

NAT is a compromise. It violates the internet's original design principle that every device has a globally unique IP address. This creates several problems:

**No inbound connections by default:** Servers behind NAT can't receive incoming connections unless explicitly configured with port forwarding. P2P applications (BitTorrent, video calls) that need peer-to-peer connectivity between two NATted devices are complicated.

**NAT traversal:** WebRTC (used for video calls) uses **ICE/STUN/TURN** protocols to establish direct P2P connections between two NATted clients. STUN lets each client discover its public IP and port. If direct connection fails (symmetric NAT), TURN relays traffic through a server.

**Connection tracking overhead:** Every NAT device must maintain a state table of all active connections. A high-throughput NAT gateway needs significant memory and CPU for this table.

**TCP timeouts:** NAT state tables expire idle entries after a timeout (60 seconds for many home routers, 350 seconds for some cloud NAT gateways). If a TCP connection is idle for longer, the NAT entry is deleted. When the connection becomes active again, packets are dropped (the NAT doesn't know where to send them). This is why long-idle connections (WebSockets, database connection pools) need periodic keepalives to prevent NAT timeout.

---

## Container Networking

### Why containers need special networking

When you run Docker containers on a host, each container is isolated — it has its own process namespace, filesystem, and network namespace. A container's network interface is separate from the host's. Two containers on the same host can't communicate via `localhost`; they need an explicit network.

When you have thousands of containers spread across hundreds of hosts (Kubernetes), the networking challenge is significant: any container must be able to reach any other container by its IP address, regardless of which host it's on.

### Docker networking basics

**Bridge network (default):** Docker creates a virtual bridge (`docker0`) on the host. Each container gets a virtual Ethernet pair (`veth`): one end in the container (as `eth0`), one end connected to the bridge on the host.

```
Host:
  docker0 bridge: 172.17.0.1
    ├── veth0 ← container1 eth0 (172.17.0.2)
    ├── veth1 ← container2 eth0 (172.17.0.3)
    └── veth2 ← container3 eth0 (172.17.0.4)
```

Containers on the same bridge can communicate directly. Communication to the outside world goes through the host's NAT (SNAT for outbound, DNAT/port-publish for inbound).

**Host network:** Container shares the host's network namespace. No isolation. Container's port 8080 is the host's port 8080. Used for maximum performance (no bridge overhead) or when the app needs to bind to all host interfaces.

**None:** Container has no network access.

### Kubernetes networking — the flat network model

Kubernetes imposes a requirement: **every Pod must be able to communicate with every other Pod by IP, without NAT**.

```
Pod A on Node 1 (Pod IP: 10.244.1.5) can directly reach
Pod B on Node 2 (Pod IP: 10.244.2.8)
without any NAT translation.
```

This is called the **flat networking model**. It simplifies application code (no NAT traversal, no port mapping) but requires infrastructure support.

**How this is implemented — CNI plugins:**

Kubernetes delegates networking to **CNI (Container Network Interface)** plugins. Different plugins use different approaches:

**Flannel (simplest):** Uses a VXLAN overlay network. Each node gets a subnet of the Pod CIDR. Cross-node traffic is encapsulated in UDP packets (VXLAN) and sent over the host network.

```
Pod A (10.244.1.5) on Node 1 sends to Pod B (10.244.2.8) on Node 2:
→ Flannel encapsulates packet in VXLAN UDP
→ Sends to Node 2's real IP (192.168.0.2) on UDP port 8472
→ Node 2's Flannel decapsulates and delivers to Pod B
```

**Calico (performance + security):** Uses BGP to advertise Pod CIDRs between nodes. No overlay encapsulation — routes are programmed into the Linux kernel routing table. Much faster than overlay networks. Also provides NetworkPolicy enforcement.

```
Node 1 announces via BGP: "10.244.1.0/24 is reachable via 192.168.0.1"
Node 2 announces via BGP: "10.244.2.0/24 is reachable via 192.168.0.2"

Pod A → 10.244.2.8: kernel routing table says "via 192.168.0.2 (Node 2)"
→ packet goes directly to Node 2 with no encapsulation
```

**Cilium (eBPF-based):** Uses **eBPF** (Extended Berkeley Packet Filter) — a Linux kernel technology that allows running custom code in the kernel without modifying kernel source. Cilium programs eBPF hooks that handle routing, load balancing, and network policy in the kernel data path, bypassing iptables entirely. Significantly faster than iptables-based solutions at large scale.

### Kubernetes Services — stable IPs for dynamic Pods

Pods are ephemeral — they're created and destroyed constantly. A Pod's IP changes every time it's recreated. Applications can't hardcode Pod IPs.

**Kubernetes Services** solve this: a Service has a stable virtual IP (ClusterIP) that doesn't change. Traffic to the Service IP is load-balanced to the current healthy Pods.

```
Service "user-service" ClusterIP: 10.96.0.1:80
  → Pod 1: 10.244.1.5:8080
  → Pod 2: 10.244.2.8:8080
  → Pod 3: 10.244.3.2:8080
```

**How kube-proxy implements this:**

In a typical Linux cluster, kube-proxy watches Services and EndpointSlices and programs forwarding rules on each node. Here is an example using iptables with three ready endpoints:

```
iptables rule (simplified):
"If destination is 10.96.0.1:80, DNAT to one of:
  10.244.1.5:8080 (33.3%)
  10.244.2.8:8080 (33.3%)
  10.244.3.2:8080 (33.3%)"
```

For a new connection, the kernel selects an endpoint and translates the destination. Connection tracking keeps the mapping consistent for subsequent packets and reverses the translation for replies. Source IP preservation depends on the traffic path and masquerading settings.

**What changes at scale?** An iptables lookup for a new connection may walk a long list of Service rules. The nftables backend uses maps for more efficient lookups. Kubernetes deprecated IPVS mode in v1.35. Some clusters use an eBPF implementation such as Cilium in place of kube-proxy. See [Kubernetes Service proxy modes](https://kubernetes.io/docs/reference/networking/virtual-ips/).

### DNS in Kubernetes

For a regular ClusterIP Service in a cluster using the default DNS domain, the fully qualified name follows this pattern:

```
service-name.namespace.svc.cluster.local
```

CoreDNS (the Kubernetes DNS server) resolves this to the Service's ClusterIP.

### How does a request reach a Pod on another node?

Solid arrows trace DNS and application traffic. Dotted arrows show how the node learns the forwarding rules.

```mermaid
flowchart TD
    subgraph A["Node A"]
        P["Client Pod"]
        K["kube-proxy"]
        R["Kernel rules · ClusterIP 10.96.0.1:80"]
        K -. Programs .-> R
        P -->|3 · Connect to Service| R
    end
    P -->|1 · Resolve user-service| D["CoreDNS"]
    D -->|2 · Return ClusterIP| P
    API["API server · Services and EndpointSlices"] -. Updates .-> K
    subgraph B["Node B"]
        E["Ready Pod · 10.244.2.8:8080"]
    end
    R -->|4 · DNAT and route to endpoint| E
```

**Interview question · Does kube-proxy handle each HTTP request?** In iptables mode, kube-proxy installs the rules. The kernel forwards packets. Many requests on one persistent connection can therefore reach the same Pod.

---

## Service Mesh

A **service mesh** (Istio, Linkerd) addresses the operational complexity of Kubernetes networking at scale. The core idea: inject a **sidecar proxy** (typically Envoy) into every Pod. All inbound and outbound traffic for the Pod is intercepted by the sidecar.

```
Pod:
  ┌──────────────────────────────────┐
  │  App container (your code)       │
  │        ↕ (via loopback)          │
  │  Envoy sidecar                   │
  │  (mTLS, observability, retries)  │
  └──────────────────────────────────┘
         ↕ (all traffic through Envoy)
  Other Pods' sidecars
```

The sidecar handles:
- **mTLS:** Every connection between services is mutually authenticated and encrypted. No code changes needed.
- **Distributed tracing:** Every request gets a trace ID; the sidecar reports timing data to Jaeger/Zipkin.
- **Retries and circuit breaking:** Configurable via the mesh control plane, not in application code.
- **Traffic shaping:** Canary deployments (route 5% of traffic to the new version), A/B testing, traffic mirroring.

**The cost:** Every network call now goes through two additional userspace processes (source sidecar + destination sidecar). This adds ~1–5ms latency per call and significant CPU overhead. A service mesh makes sense when you have dozens of services and a dedicated platform team. For most companies at <50 services, it's operational overhead that isn't justified.

---

## Interview Cheat Sheet

```
Concept                   Key fact for interviews
──────────────────────    ───────────────────────────────────────────────────────
TCP congestion control    Slow start (exponential) → congestion avoidance (linear)
                          Packet loss triggers cwnd reduction
TCP CUBIC                 Default on Linux; cubic recovery function; better on high-BW links
BBR                       Model-based (measures BtlBw + RTprop); better on lossy links
Bandwidth-delay product   Max throughput = bandwidth × RTT; limits long-distance TCP
BGP                       Protocol between Autonomous Systems; announces IP prefix ownership
BGP hijacking             Any AS can announce any prefix; RPKI adds cryptographic validation
Anycast                   Same IP advertised from many locations; BGP routes to "nearest"
Anycast use cases         DNS root servers, Cloudflare 1.1.1.1, CDN, DDoS mitigation
NAT                       Multiple private IPs share one public IP; SNAT (outbound) and DNAT (inbound)
NAT breaks                Inbound connections; P2P; idle TCP connections time out
Kubernetes flat network   Every Pod can reach every Pod by IP, no NAT; implemented by CNI
CNI options               Flannel (VXLAN overlay), Calico (BGP, no overlay), Cilium (eBPF)
Kubernetes Service        Regular ClusterIP → selected ready endpoint
Linux Service forwarding  iptables or nftables via kube-proxy, or an eBPF replacement
Service mesh              Sidecar proxy (Envoy) in every Pod; mTLS, tracing, retries; costly
```

---

[2. HTTP and TLS](networking-2-http-tls.md) · [All lessons](README.md) · [4. Web security and performance](networking-4-web-security.md)
