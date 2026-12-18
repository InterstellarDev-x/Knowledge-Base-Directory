# Networking for interviews

Start with a packet, follow a request through a distributed system, then practice explaining failures.

- [1. Fundamentals](networking-1-fundamentals.md) — Trace a packet through Ethernet, IP, TCP and DNS.
- [2. HTTP and TLS](networking-2-http-tls.md) — Compare handshakes, multiplexing and transport choices.
- [3. Advanced networking](networking-3-advanced.md) — Explain congestion, routing, NAT and Kubernetes Services.
- [4. Web security and performance](networking-4-web-security.md) — Reason about CORS, caching, WebRTC and pooling.
- [5. System design](networking-5-system-design.md) — Design a store that handles slow dependencies.
- [6. TCP and IP deep dive](networking-6-deep-dive.md) — Diagnose MTU, socket state and throughput problems.
- [7. Interview scenarios](networking-7-interview-scenarios.md) — Practice seven questions with expandable answers.

## Five interactive experiments

[Download the offline lab](https://raw.githubusercontent.com/InterstellarDev-x/Knowledge-Base-Directory/main/networking/networking-lab.html) and open the saved HTML file in a browser. If you see source text, save the page as `networking-lab.html` first. The [source](networking-lab.html) runs without a server or external libraries.

| Experiment | Prediction to make before moving the control |
|---|---|
| Handshake timing | How much time does reuse save at 80 ms RTT? |
| IPv4 subnets | Which /26 contains 192.168.1.130? |
| Packet loss | If B is lost, which protocol can deliver C immediately? |
| Congestion control | How does the loss round affect the next window? |
| Pool saturation | With 5 connections, when does request 20 start? |

For quick revision, try [Part 7](networking-7-interview-scenarios.md) first. Revisit the earlier lesson for each question you find difficult.
