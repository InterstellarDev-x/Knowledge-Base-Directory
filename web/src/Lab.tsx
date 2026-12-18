import { Algorithm, algorithms } from "./Algorithms";
import { Traffic } from "./Traffic";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Server,
  Monitor,
  RotateCcw,
  BookOpen,
  Trophy,
} from "lucide-react";
import { labs, paths, reading } from "./library";
function slider(
  label: string,
  value: number,
  set: (n: number) => void,
  min: number,
  max: number,
  step = 1,
  unit = "",
) {
  return (
    <label>
      {label}
      <b>
        {value}
        {unit}
      </b>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => set(+e.target.value)}
      />
    </label>
  );
}
const defaults = [0, 350, 0, 80, 24, 0, 3, 3];
const questions = [
  "Send the three messages in order. Start with the client.",
  "Handle at least 450 requests/s with no queue and at most 5 servers. Each serves 100 requests/s.",
  "Find 37 in at most four probes. Select the midpoint of the remaining range each time.",
  "Choose the highest RTT that keeps a fresh HTTP/2 response within 300 ms.",
  "Find the smallest subnet here with at least 50 usable host addresses.",
  "Drop B. Which protocol can still deliver C immediately?",
  "Choose the earliest loss round that leaves a window of 8 segments immediately after halving.",
  "Use the fewest connections that let all 20 requests finish within 200 ms at 50 ms per request.",
];
const values = [3, 6, 8, 12, 17, 19, 22, 25, 27, 31, 33, 35, 37, 41, 50];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
export default function Lab({
  index,
  done,
  finish,
  bookmark,
}: {
  index: number;
  done: boolean;
  finish: () => void;
  bookmark: ReactNode;
}) {
  const l = labs[index],
    [a, set] = useState(defaults[index]),
    [b, setB] = useState(2),
    [note, msg] = useState(""),
    [bounds, limit] = useState([0, 14]),
    [queue, Q] = useState(0);
  const [revision, refresh] = useState(0);
  const [lo, hi] = bounds;
  function reset() {
    set(defaults[index]);
    setB(2);
    msg("");
    limit([0, 14]);
    Q(0);
    refresh((n) => n + 1);
  }
  function check(ok: boolean, why: string) {
    msg(
      ok ? "Solved! " + (done ? "Challenge already credited." : "+50 XP") : why,
    );
    if (ok) finish();
  }
  useEffect(() => {
    if (index !== 1) return;
    const t = setInterval(() => Q((n) => Math.max(0, n + a - b * 100)), 1000);
    return () => clearInterval(t);
  }, [index, a, b]);
  const tcp = ["SYN", "SYN-ACK", "ACK"];
  const size = 2 ** (32 - a),
    start = Math.floor(130 / size) * size;
  const cw = range(11).map((i) => (i <= a ? 2 ** i : 2 ** (a - 1) + i - a - 1));
  const controls = (ok: boolean, why: string) => (
    <button className="primary" onClick={() => check(ok, why)}>
      Check answer
    </button>
  );
  const bar = (name: string, w: number) => (
    <div key={name}>
      {name}
      <div className="track">
        <div style={{ width: w + "%" }} />
      </div>
    </div>
  );
  let view;
  switch (index) {
    case 0:
      view = (
        <>
          <div className="ends">
            <span>
              <Monitor />
              Client
            </span>
            <span>
              <Server />
              Server
            </span>
          </div>
          <div className="wires">
            {tcp.map((s, i) => (
              <div key={i} className={i < a ? "sent" : ""}>
                {i < a ? (
                  <>
                    <span>
                      {s} · {["seq 10", "seq 50, ack 11", "ack 51"][i]}
                    </span>
                    <i />
                  </>
                ) : i === a ? (
                  "Choose a packet"
                ) : (
                  "—"
                )}
              </div>
            ))}
          </div>
          <p>
            {
              [
                "The client wants to open a connection.",
                "The server acknowledges the client and shares its own sequence number.",
                "The client must acknowledge the server’s sequence number.",
                "Connection established. The client could send data with the final ACK.",
              ][a]
            }
          </p>
          <div className="related">
            {[2, 0, 1].map((i) => (
              <button
                key={i}
                disabled={a === 3}
                onClick={() => {
                  if (i !== a) {
                    msg(
                      "Try again. " +
                        [
                          "Which flag synchronizes sequence numbers?",
                          "The server needs to acknowledge and synchronize.",
                          "Only an acknowledgment is left.",
                        ][a],
                    );
                    return;
                  }
                  msg("");
                  set(a + 1);
                  if (a === 2) check(true, "");
                }}
              >
                {tcp[i]}
              </button>
            ))}
          </div>
        </>
      );
      break;
    case 1:
      view = (
        <>
          {slider("Traffic", a, set, 50, 800, 50, " req/s")}
          {slider("Servers", b, setB, 1, 8)}
          <Traffic servers={b} rate={a} />
          <p>
            Equal routing · {b * 100} req/s capacity · {queue} requests waiting
          </p>
          <p>
            The unbounded queue updates every second. Spare capacity drains
            earlier work.
          </p>
          {controls(
            a >= 450 && b <= 5 && a <= 100 * b && !queue,
            "Check the traffic target, spare capacity and waiting count. Give the queue time to drain.",
          )}
        </>
      );
      break;
    case 2:
      view = (
        <>
          <div className="tiles">
            {values.map((x, i) => (
              <button
                key={x}
                disabled={i < lo || i > hi || a === 4}
                onClick={() => {
                  if (i !== Math.floor((lo + hi) / 2)) {
                    msg(
                      "Choose the middle of the highlighted range, rounding down.",
                    );
                    return;
                  }
                  set(a + 1);
                  if (x === 37) {
                    limit([i, i]);
                    set(4);
                    check(true, "");
                  } else {
                    msg(
                      x < 37
                        ? "Too low. Discard this half."
                        : "Too high. Keep the lower half.",
                    );
                    limit(x < 37 ? [i + 1, hi] : [lo, i - 1]);
                  }
                }}
              >
                {x}
              </button>
            ))}
          </div>
          <p>Target 37 · {a} / 4 probes</p>
        </>
      );
      break;
    case 3:
      view = (
        <>
          {slider("Round-trip time", a, set, 10, 200, 10, " ms")}
          {["New HTTP/2 + TLS 1.3", "New HTTP/3", "Reused connection"].map(
            (s, i) => bar(s + " · " + a * (3 - i) + " ms", (a * (3 - i)) / 6),
          )}
          <p>
            Time to first byte, with DNS complete and negligible processing
            time. Each exchange takes one RTT.
          </p>
          {controls(
            a === 100,
            "A new TCP connection, TLS handshake and HTTP exchange each use one RTT.",
          )}
        </>
      );
      break;
    case 4:
      view = (
        <>
          {slider("Prefix length", a, set, 24, 30)}
          <div className="track">
            <div
              style={{
                marginLeft: start / 2.56 + "%",
                width: size / 2.56 + "%",
              }}
            />
          </div>
          <p>
            192.168.1.130 belongs to 192.168.1.{start}/{a}. Broadcast .
            {start + size - 1} · {size - 2} usable addresses
          </p>
          {controls(
            a === 26,
            "Increase the prefix length until the next smaller subnet is too small.",
          )}
        </>
      );
      break;
    case 5:
      view = (
        <>
          <label>
            <input type="checkbox" checked={!!a} onChange={() => set(1 - a)} />{" "}
            Drop the packet carrying B
          </label>
          {["HTTP/2", "HTTP/3"].map((s, i) => (
            <div key={s}>
              <h3>{s}</h3>
              <div className="tiles">
                {["A", "B", "C"].map((v, j) => {
                  const wait = a && (j === 1 || (j === 2 && !i));
                  return (
                    <span key={j} className={wait ? "hot" : ""}>
                      {v} · {wait ? (j === 1 ? "lost" : "blocked") : "ready"}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
          <p>
            Each independent response fits one packet. Assume no dependencies
            between streams.
          </p>
          <div className="related">
            {["HTTP/2", "HTTP/3"].map((s, i) => (
              <button
                key={s}
                onClick={() =>
                  check(
                    !!a && i === 1,
                    a
                      ? "TCP must fill the gap before releasing later bytes."
                      : "First simulate loss.",
                  )
                }
              >
                {s}
              </button>
            ))}
          </div>
        </>
      );
      break;
    case 6:
      view = (
        <>
          {slider("Loss after round", a, set, 2, 6)}
          <div className="plot">
            {cw.map((x, i) => (
              <div key={i} style={{ height: 2.6 * x + 3 }}>
                {x}
              </div>
            ))}
          </div>
          <p>
            Rounds 0–10 · Simplified Reno congestion window in segments. Double
            each round until loss, halve after duplicate ACKs, then grow
            linearly.
          </p>
          {controls(a === 4, "Look for a peak of 16 just before the drop.")}
        </>
      );
      break;
    case 7:
      view = (
        <>
          {slider("Pool size", a, set, 1, 20)}
          <div className="tiles">
            {range(20).map((i) => (
              <span key={i} className={i >= a ? "hot" : ""}>
                {i + 1}
              </span>
            ))}
          </div>
          <p>
            {a} running · {20 - a} waiting · {Math.ceil(20 / a) * 50} ms total
            for equal-duration batches.
          </p>
          {controls(a === 5, "How many batches of 50 ms fit into 200 ms?")}
        </>
      );
      break;
    default:
      view = (
        <Algorithm
          key={revision}
          kind={index - defaults.length}
          check={check}
        />
      );
  }
  return (
    <>
      <a className="back" href="#/labs">
        <ArrowLeft />
        Playgrounds
      </a>
      <div className="flex">
        <h1>{l.title}</h1>
        {bookmark}
      </div>
      <div className="lab">
        <section className="board" onInput={() => msg("")}>
          <div className="flex">
            <small>Interactive model</small>
            <button aria-label="Reset model" onClick={reset}>
              <RotateCcw />
              Reset
            </button>
          </div>
          {view}
        </section>
        <section className="task">
          <small>
            <Trophy />
            {done ? "Completed" : "Challenge · 50 XP"}
          </small>
          <h3>
            {questions[index] ?? algorithms[index - defaults.length].question}
          </h3>
          <p className="mint" aria-live="polite">
            {note}
          </p>
          <a href={reading(paths[l.path].files[l.file])}>
            <BookOpen />
            Related lesson
          </a>
          <a href={"#/lab/" + ((index + 1) % labs.length)}>
            Next playground <ArrowRight />
          </a>
        </section>
      </div>
    </>
  );
}
