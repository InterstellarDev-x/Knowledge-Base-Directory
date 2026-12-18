// Key curated diagrams by the entire normalized fence. If its meaning changes,
// the reader displays the updated text until the layout is reviewed.
export function signature(source: string) {
  let hash = 0;
  for (const c of source.trim().replace(/\s+/g, " "))
    hash = (Math.imul(hash, 31) + c.codePointAt(0)!) >>> 0;
  return hash;
}

type Roadmap = { headers: string[]; rows: string[][]; across: number[] };
export const roadmaps: Record<number, Roadmap> = {
  0x5be91705: {
    headers: ["Classical theory", "LLM-era agents", "Production"],
    across: [2, 2],
    rows: [
      [
        "What is an agent?|BDI, STRIPS, POMDP, RL",
        "Reasoning & planning|CoT, ReAct, ToT, Reflexion, MCTS",
        "Multi-agent orchestration|AutoGen, LangGraph, CrewAI",
      ],
      [
        "LLM agent survey|Taxonomies, architectures, single-agent, multi-agent and human-agent systems",
        "Tool use & action|Toolformer, function calling, code interpreter, browser and computer use",
        "Evaluation|SWE-bench, WebArena, AgentBench, GAIA",
      ],
      [
        "",
        "Memory systems|In-context, episodic, semantic, procedural",
        "Safety & reliability|Hallucination, error propagation, human oversight, red teaming",
      ],
      [
        "",
        "",
        "Production engineering|LangChain, DSPy, tracing, cost management",
      ],
    ],
  },
  0xd6e0781f: {
    headers: ["Foundations", "Architecture", "Scale & production"],
    across: [2, 2, 2],
    rows: [
      [
        "Math & ML basics",
        "Transformer",
        "Training at scale|ZeRO, Megatron, FSDP, mixed precision",
      ],
      [
        "Deep learning|CNN, RNN, LSTM, ResNet, batch normalization, dropout",
        "Pre-training & scaling laws",
        "Inference & serving|KV cache, vLLM, speculative decoding, quantization",
      ],
      [
        "",
        "LLMs|GPT, BERT, LLaMA, Mistral, Gemini",
        "Production|RAG, evaluations, agents, LoRA, fine-tuning",
      ],
      ["", "Alignment|RLHF, DPO, CAI, PPO", ""],
    ],
  },
  0x80cc4813: {
    headers: ["Foundations", "Systems", "Operations"],
    across: [1, 1, 1],
    rows: [
      [
        "Time & ordering",
        "Storage|GFS, Dynamo, Bigtable, Spanner",
        "Observability|Dapper, OpenTelemetry",
      ],
      [
        "Impossibility|FLP",
        "Transactions|2PC, Spanner, Calvin, CRDT",
        "Reliability|SRE, chaos engineering",
      ],
      [
        "Consistency models|CAP, PACELC",
        "Stream processing|Kafka, Flink, Dataflow",
        "Real-world blogs|Google, Amazon, Meta, Discord",
      ],
      ["Consensus|Paxos → Raft", "", ""],
    ],
  },
};

type Layout = { title: string; rows: string[][]; parallel?: boolean };
export const layouts: Record<number, Layout> = {
  0x694cb900: {
    title: "Agent dependencies",
    rows: [
      [
        "Classical foundations|PEAS framework → STRIPS planning → MDP / POMDP → RL. STRIPS introduces the frame problem. Decision processes introduce the exploration–exploitation tradeoff.",
      ],
      [
        "LLM agent fundamentals|Single LLM call → augmented LLM with tools and RAG → agent. Surveys by Wang et al. and Xi et al. cover single-agent, multi-agent and human-agent scenarios.",
      ],
      [
        "Reasoning|CoT → self-consistency → ReAct → Reflexion → ToT / GoT",
        "Tool use|Toolformer, function calling, code execution, browsers, computer use",
        "Memory|In-context → episodic (Generative Agents) → MemGPT (OS-like)",
      ],
      [
        "Multi-agent systems|AutoGen (conversations) → LangGraph (graphs) → CrewAI (roles) → custom protocols. Patterns include orchestration, critic–proposer, debate and parallel workers.",
      ],
      [
        "Evaluation|SWE-bench, WebArena, GAIA, AgentBench, OSWorld",
        "Safety|Prompt injection, error propagation, human oversight, sandboxing",
        "Production|LangChain, LangGraph, DSPy, AutoGen, tracing, cost management",
      ],
    ],
  },
  0x31272cbd: {
    title: "AI engineering dependencies",
    rows: [
      [
        "Foundations|Backpropagation → SGD / Adam → regularization → representation learning",
      ],
      [
        "CNNs|LeNet, AlexNet, VGG, ResNet",
        "Sequence models|RNNs, LSTMs, Seq2Seq and attention",
        "Normalization|BatchNorm, LayerNorm, RMSNorm",
      ],
      [
        "Transformer|Self-attention, feed-forward network, residual connections, LayerNorm and positional encoding",
      ],
      [
        "BERT|Encoder, masked language modeling",
        "GPT|Decoder, causal language modeling",
        "Scaling laws|Kaplan → Chinchilla",
      ],
      [
        "LLMs|GPT-3/4, LLaMA, Mistral, Gemini",
        "Training at scale|ZeRO, Megatron, FSDP, mixed precision",
        "Alignment|RLHF, DPO, CAI, PPO",
      ],
      [
        "Inference|KV cache, vLLM, speculative decoding, quantization",
        "Fine-tuning|LoRA, QLoRA, SFT",
        "Production|RAG, evaluations, agents, CoT, vector databases",
      ],
    ],
  },
  0x1b43c39b: {
    title: "Distributed systems dependencies",
    rows: [
      [
        "Foundations|Lamport clocks → vector clocks → CRDTs → distributed snapshots (Flink). Lamport clocks → FLP impossibility → partial synchrony → failure detectors.",
      ],
      [
        "Consensus|Paxos, Multi-Paxos, Raft, PBFT, Chubby, ZooKeeper",
        "Consistency|Linearizability, CAP theorem, PACELC, eventual consistency",
        "Storage|GFS, Bigtable, Dynamo, Spanner, LSM-tree, Cassandra, CockroachDB",
      ],
      [
        "Transactions|2PC, ARIES, Paxos Commit, Calvin, Percolator",
        "Streaming|The Log, Kafka, Dataflow model, Flink, Spark Streaming",
        "Reliability & observability|The Tail at Scale, Dapper, SRE Book, chaos engineering, OpenTelemetry",
      ],
    ],
  },
  0x487c0777: {
    title: "Coordination patterns",
    parallel: true,
    rows: [
      [
        "Orchestrator & subagents|The orchestrator delegates search, coding and writing to separate agents.",
        "Critic & proposer|A critic reviews proposals and can escalate decisions to a human.",
      ],
      [
        "Parallel workers|Manager → three workers → aggregator",
        "Debate & verification|Agent A makes a claim, B refutes it and C gives a verdict.",
      ],
    ],
  },
  0xa2395579: {
    title: "Degrees of autonomy",
    parallel: true,
    rows: [
      [
        "Fully autonomous|Agent acts without asking.",
        "Fully manual|A human approves every step.",
      ],
      [
        "Interrupt on uncertainty|Ask before an uncertain action such as deleting a file.",
        "Checkpoint approvals|Confirm high-impact steps such as deploying to production.",
      ],
      [
        "Reversibility gates|Only allow autonomous actions that can be undone.",
        "Scope constraints|Limit authority, for example to read-only access until confirmed.",
      ],
    ],
  },
  0x8bec0170: {
    title: "Sidecar traffic",
    rows: [
      ["App container|Your code talks to the sidecar over loopback."],
      [
        "Envoy sidecar|In the same pod. Handles mTLS, observability and retries.",
      ],
      ["Other pods’ sidecars|Traffic in both directions passes through Envoy."],
    ],
  },
  0x8f3124df: {
    title: "Leader and replicas",
    rows: [
      [
        "Writes → primary leader|The leader sends its replication log to the replicas.",
      ],
      [
        "Replica 1|Serves reads",
        "Replica 2|Serves reads",
        "Replica 3|Serves reads",
      ],
    ],
  },
  0xc6d1100: {
    title: "ID fields",
    rows: [
      [
        "Timestamp · 41 bits|Milliseconds since epoch",
        "Machine · 10 bits|Node ID",
        "Sequence · 12 bits|Counter per millisecond",
      ],
    ],
  },
  0xb33dae67: {
    title: "Ride matching",
    rows: [
      [
        "Driver app|GPS → write-heavy location service → Redis → matching service (geosearch)",
        "Rider app|Sends a ride request",
      ],
      [
        "Ride service|Combines the request with the match and stores the ride in PostgreSQL.",
      ],
    ],
  },
  0x8224d467: {
    title: "Crawl pipeline",
    rows: [
      ["URL frontier|Queue of URLs to crawl"],
      ["Fetcher|Downloads each page"],
      ["Parser|Extracts links and text content"],
      ["New URLs|Return to the frontier", "Indexer|Store content for search"],
    ],
  },
  0x46c3ed02: {
    title: "Notification delivery",
    rows: [
      ["Event source|Comment, like or follow"],
      [
        "Notification service|Read preferences, select channels and render templates.",
      ],
      [
        "Push queue|APNs / FCM",
        "Email queue|SendGrid",
        "SMS queue|Twilio",
        "In-app|Database",
      ],
    ],
  },
  0xdbf56cf: {
    title: "Command and query paths",
    rows: [
      [
        "User action → command → command handler|Validate and apply business rules.",
      ],
      ["Event store|Append-only log"],
      [
        "Projection A|UI read database → query handler → user reads",
        "Projection B|Analytics view",
      ],
    ],
  },
  0x9e0ce69a: {
    title: "Monolith",
    rows: [
      ["User module", "Payment module", "Inventory module"],
      ["Shared PostgreSQL database"],
    ],
  },
  0x48f68dd9: {
    title: "Independent services",
    rows: [
      [
        "User service|Node.js and PostgreSQL",
        "Payment service|Java and PostgreSQL",
        "Inventory service|Go and MySQL",
      ],
      ["Kafka message bus"],
    ],
  },
  0xe84b58f6: {
    title: "Order execution",
    rows: [
      [
        "Broker systems|FIX protocol → order gateway for validation, deduplication and risk checks",
      ],
      [
        "Sequencer|Timestamps orders, removes duplicates and assigns sequence numbers.",
      ],
      ["Ordered queue → matching engine|Single-threaded, in-memory order book"],
      [
        "Market data|Publish prices to clients",
        "Trade database|Append-only PostgreSQL",
        "Risk engine|Monitor violations",
      ],
    ],
  },
  0x28ccf59c: {
    title: "Short links",
    parallel: true,
    rows: [
      [
        "Write path|POST /shorten → creation API. Validate, deduplicate, generate a code and store it in PostgreSQL (primary and two replicas). Replicate to a Redis cluster with a 24-hour TTL.",
        "Read path|bit.ly/aB3xY7q → CDN. On a miss, a redirect service checks Redis, then the database. Cache the result on a Redis miss. Return 302 and publish the click.",
      ],
      [
        "Click analytics|Redirect service → Kafka clicks topic → analytics consumer (geo-lookup and aggregation) → ClickHouse",
      ],
    ],
  },

  0xfa9655cf: {
    title: "Reasoning patterns",
    parallel: true,
    rows: [
      [
        "Chain of thought|T1 → T2 → T3 → answer",
        "Self-consistency|Run the sequence N times, then take a majority vote.",
        "Tree of thoughts|Explore T1a and prune T1b. Keep T1a1 and discard T1a2.",
      ],
    ],
  },
  0xf5a955a3: {
    title: "Direct request",
    rows: [
      [
        "Munich → California|The user contacts the origin server directly. Round trip of 300 ms.",
      ],
    ],
  },
  0xe055b55b: {
    title: "CDN cache miss",
    rows: [
      [
        "Munich → Frankfurt → California|The edge requests the resource from the origin.",
      ],
      [
        "Frankfurt → Munich|The edge caches the response and serves later requests in about 10 ms.",
      ],
    ],
  },
  0x91f37a6e: {
    title: "CDN cache hit",
    rows: [
      [
        "Munich → Frankfurt → Munich|The edge serves the cached resource in about 5 ms.",
      ],
    ],
  },
  0x12187cf2: {
    title: "Gateway routing",
    rows: [
      ["Mobile app", "Web app", "Partner API"],
      ["API gateway"],
      ["A · Users", "B · Orders", "C · Payments", "D · Notifications"],
    ],
  },
  0x3a32f56b: {
    title: "OSI layers",
    parallel: true,
    rows: [
      [
        "7 · Application|Application data and semantics. HTTP, DNS, SMTP and FTP.",
      ],
      [
        "6 · Presentation|Encoding, compression and encryption. TLS, JSON and gzip.",
      ],
      [
        "5 · Session|Manage sessions and connections. Often handled at layers 4 and 7.",
      ],
      ["4 · Transport|End-to-end delivery and port numbers. TCP and UDP."],
      ["3 · Network|Route packets across networks. IPv4 and IPv6."],
      [
        "2 · Data link|Deliver frames across one link. Ethernet, Wi-Fi and MAC addresses.",
      ],
      ["1 · Physical|Transmit bits over copper, fiber or radio."],
    ],
  },
};
