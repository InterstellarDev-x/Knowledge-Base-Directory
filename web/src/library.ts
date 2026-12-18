import { algorithms } from "./Algorithms";
const bodies = import.meta.glob(
  [
    "../../*.md",
    "../../{networking,reading-lists,system-design,array interviews,interview tree,intreview graph,string interview}/**/*.md",
  ],
  { query: "?url&no-inline", import: "default", eager: true },
) as Record<string, string>;

const cache = new Map<string, string>();
export async function loadLesson(
  file: string,
  signal: AbortSignal,
  retry: boolean,
) {
  const cached = cache.get(file);
  if (cached !== undefined) return cached;
  const url = bodies["../../" + file];
  if (!url) throw new Error("Lesson missing from build");
  const response = await fetch(url, {
    signal,
    cache: retry ? "reload" : "default",
  });
  // Static hosts may return the SPA shell with HTTP 200 for a missing asset.
  if (
    !response.ok ||
    response.headers.get("content-type")?.includes("text/html")
  )
    throw new Error("Lesson unavailable");
  const source = await response.text();
  if (!source.trim() || /^\s*(?:<!doctype html|<html)/i.test(source))
    throw new Error("Invalid lesson response");
  cache.set(file, source);
  return source;
}
const modules = import.meta.glob(
  [
    "../../*.md",
    "../../{networking,reading-lists,system-design,array interviews,interview tree,intreview graph,string interview}/**/*.md",
  ],
  { query: "?heading", import: "default", eager: true },
) as Record<string, string>;
export const docs = Object.fromEntries(
  Object.entries(modules).map(([k, v]) => [k.slice(6), v]),
);
export const clean = (s: string) =>
  s.replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27bf\ufe0f]/gu, "").trim();
export function title(p: string) {
  return clean(
    docs[p]?.match(/^# +(.+)$/m)?.[1] || p.split("/").pop()!.replace(".md", ""),
  )
    .replace(/^Networking — Part \d+: /, "")
    .replace(/\*\*/g, "");
}
const folder = (d: string) =>
  Object.keys(docs)
    .filter((k) => k.startsWith(d + "/") && !/(README|00-index).md/.test(k))
    .sort();
const systems = folder("system-design");
const list = (x: string) => x.split(" ").map((n) => n + ".md");
export const paths = [
  [
    "Networking",
    "Systems",
    "Trace packets, decode protocols and explore the web.",
    "#67e3bc",
    "globe",
    folder("networking"),
  ],
  [
    "System Design",
    "Systems",
    "Design scalable services, storage and distributed systems.",
    "#b197ff",
    "blocks",
    [
      ...systems.filter((p) => p.includes("fundamentals")).reverse(),
      ...systems.filter((p) => !p.includes("fundamentals")),
      "reading-lists/distributed-systems-reading-list.md",
      "reading-lists/lld-reading-list.md",
    ],
  ],
  [
    "Data Structures & Algorithms",
    "Algorithms",
    "Build intuition for core data structures and algorithms.",
    "#ffb55e",
    "tree",
    list(
      "arrays-strings hashmap linkedlist stack heap trees graphs recursion sorting backtracking dp segment-tree",
    ),
  ],
  [
    "AI Engineering",
    "AI",
    "Explore AI engineering and autonomous agents.",
    "#79bdff",
    "chip",
    folder("reading-lists").filter((k) => k.includes("/ai-")),
  ],
  [
    "Array Patterns",
    "Algorithms",
    "Practice sliding windows, two pointers and prefix sums.",
    "#fc91b7",
    "array",
    folder("array interviews"),
  ],
  [
    "Graph Algorithms",
    "Algorithms",
    "Follow paths, find components and traverse graphs.",
    "#d9df73",
    "graph",
    folder("intreview graph"),
  ],
  [
    "Tree Interviews",
    "Algorithms",
    "Work through traversals, tries and ancestor queries.",
    "#7de2ee",
    "tree",
    folder("interview tree"),
  ],
  [
    "String Patterns",
    "Algorithms",
    "Solve parsing, palindrome and substring problems.",
    "#f99876",
    "array",
    folder("string interview"),
  ],
].map(([name, category, desc, color, art, files], i) => ({
  name: String(name),
  category: String(category),
  desc: String(desc),
  color: String(color),
  art: String(art),
  files: files as string[],
  id: String(i),
}));
export type Path = (typeof paths)[number];
export const labs = [
  {
    title: "TCP Handshake",
    desc: "Step through the three packets that open a TCP connection.",
    path: 0,
    file: 0,
    art: "globe",
  },
  {
    title: "Load Balancing",
    desc: "Route live traffic and keep a cluster running under pressure.",
    path: 1,
    file: 0,
    art: "blocks",
  },
  {
    title: "Binary Search",
    desc: "Find the target by cutting a sorted array in half.",
    path: 2,
    file: 0,
    art: "array",
  },
  {
    title: "HTTP Latency",
    desc: "Compare the cost of new and reused connections.",
    path: 0,
    file: 1,
    art: "chip",
  },
  {
    title: "Subnet Explorer",
    desc: "Split an IPv4 network and size your address space.",
    path: 0,
    file: 0,
    art: "graph",
  },
  {
    title: "Packet Loss",
    desc: "Watch how a missing packet affects HTTP/2 and HTTP/3.",
    path: 0,
    file: 1,
    art: "array",
  },
  {
    title: "Congestion Control",
    desc: "Experiment with loss during TCP slow start.",
    path: 0,
    file: 2,
    art: "tree",
  },
  {
    title: "Connection Pools",
    desc: "Balance wait time against the cost of opening connections.",
    path: 0,
    file: 3,
    art: "blocks",
  },
  ...algorithms,
];
export const reading = (file: string) => "#/read/" + encodeURIComponent(file);
export function lookup(file: string, url: string) {
  const base = new URL(file, "https://docs.local/");
  const target = new URL(url, base);
  const name = decodeURIComponent(target.pathname.substring(1));
  if (
    name === "networking/README.md" &&
    target.hash === "#five-interactive-experiments"
  )
    return "#/labs";
  if (target.origin !== "https://docs.local") return target.href;
  if (name === "networking/networking-lab.html") return "#/labs";
  if (name in docs)
    return (
      reading(name) + (target.hash ? "?section=" + target.hash.slice(1) : "")
    );
  return (
    "https://github.com/InterstellarDev-x/Knowledge-Base-Directory/blob/main/" +
    name +
    target.hash
  );
}
