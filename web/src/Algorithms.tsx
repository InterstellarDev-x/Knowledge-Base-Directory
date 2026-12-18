import { useState } from "react";
import { ArrowLeft, ArrowRight, Shuffle, Undo2 } from "lucide-react";

export const algorithms = [
  {
    title: "Sliding Window",
    desc: "Slide a fixed-width window to find the largest sum.",
    path: 4,
    file: 0,
    art: "array",
    question: "Select the three adjacent values with the greatest sum.",
  },
  {
    title: "Two Pointers",
    desc: "Move inward from both ends to find a pair with the target sum.",
    path: 4,
    file: 1,
    art: "array",
    question:
      "Move the correct pointer until the two selected numbers add up to the target.",
  },
  {
    title: "Bubble Sort",
    desc: "Compare neighbors and push the largest values to the right.",
    path: 2,
    file: 8,
    art: "array",
    question:
      "Sort the bars from smallest to largest. Swap inverted neighbors and keep ordered pairs.",
  },
  {
    title: "Bracket Stack",
    desc: "Push and pop opening brackets as you validate an expression.",
    path: 2,
    file: 3,
    art: "blocks",
    question:
      "Process the highlighted symbol. Reject the expression at the first mismatch.",
  },
  {
    title: "Breadth-First Search",
    desc: "Visit a graph level by level with a first-in, first-out queue.",
    path: 5,
    file: 0,
    art: "graph",
    question:
      "Select nodes in BFS order. Enqueue unseen neighbors alphabetically.",
  },
  {
    title: "Binary Search Tree",
    desc: "Compare keys and follow branches to a target node.",
    path: 6,
    file: 5,
    art: "tree",
    question:
      "Start at the root. Select each node on the search path, including the target.",
  },
];
type Props = { sample: number; check: (ok: boolean, hint: string) => void };
function ArrayGame({ kind, sample, check }: Props & { kind: number }) {
  const numbers =
    kind === 0
      ? [
          [4, 1, 7, 2, 6, 8, 3, 5],
          [2, 8, 6, 7, 1, 3, 9, 4],
          [9, 3, 2, 5, 8, 7, 1, 6],
        ][sample]
      : kind === 1
        ? [
            [1, 3, 4, 7, 9, 12, 15],
            [2, 4, 5, 9, 11, 13, 18],
            [1, 5, 6, 9, 10, 13, 19],
          ][sample]
        : [
            [4, 2, 5, 1, 3],
            [3, 5, 1, 4, 2],
            [5, 2, 4, 3, 1],
          ][sample];
  const [left, L] = useState(0),
    [right, R] = useState(kind === 0 ? 2 : numbers.length - 1);
  const [items, update] = useState(numbers),
    [won, win] = useState(false);
  const sum =
    kind === 0
      ? items.slice(left, right + 1).reduce((x, y) => x + y, 0)
      : items[left] + items[right];
  const target = [13, 16, 15][sample];
  const max = Math.max(
    ...numbers.slice(2).map((n, i) => n + numbers[i] + numbers[i + 1]),
  );
  function complete() {
    win(true);
    check(true, "");
  }
  function move(d: number) {
    if (kind === 0) {
      L(left + d);
      R(right + d);
      check(false, "");
      return;
    }
    if (sum === target) {
      check(false, "The current pair already matches. Confirm it.");
      return;
    }
    if (sum < target && d !== 1) {
      check(
        false,
        "The sum is too small. Move the left pointer to a larger value.",
      );
      return;
    }
    if (sum > target && d !== -1) {
      check(
        false,
        "The sum is too large. Move the right pointer to a smaller value.",
      );
      return;
    }
    if (d === 1) L(left + 1);
    else R(right - 1);
    check(false, "");
  }
  function compare(swap: boolean) {
    const next = [...items];
    if (next[left] > next[left + 1] !== swap) {
      check(
        false,
        "Compare the two mint bars. The smaller number belongs on the left.",
      );
      return;
    }
    if (swap) [next[left], next[left + 1]] = [next[left + 1], next[left]];
    update(next);
    check(false, "");
    if (left + 1 === right) {
      if (right === 1) {
        complete();
        return;
      }
      R(right - 1);
      L(0);
    } else L(left + 1);
  }
  return (
    <>
      <h3>
        {kind === 0
          ? "Window size 3"
          : kind === 1
            ? "Target " + target
            : won
              ? "Sorted"
              : "Pass " + (items.length - right) + " of " + (items.length - 1)}
      </h3>
      <div className="bars">
        {items.map((x, i) => {
          const active =
            kind === 0
              ? i >= left && i <= right
              : kind === 1
                ? i === left || i === right
                : i === left || i === left + 1;
          return (
            <div
              key={i}
              className={
                won || (kind === 2 && i > right)
                  ? "locked"
                  : active
                    ? "focusBar"
                    : ""
              }
            >
              <strong>{x}</strong>
              <div style={{ height: (110 * x) / Math.max(...items) }} />
              <span>{kind === 1 && active ? (i === left ? "L" : "R") : i}</span>
            </div>
          );
        })}
      </div>
      <p>
        {kind === 2
          ? won
            ? "Every value is in order."
            : items[left] +
              " vs " +
              items[left + 1] +
              " · Purple bars are in their final positions."
          : (kind === 0
              ? items.slice(left, right + 1)
              : [items[left], items[right]]
            ).join(" + ") +
            " = " +
            sum}
      </p>
      <div className="moves">
        {kind === 2 ? (
          <>
            <button disabled={won} onClick={() => compare(true)}>
              Swap
            </button>
            <button disabled={won} onClick={() => compare(false)}>
              Keep
            </button>
          </>
        ) : (
          <>
            <button
              disabled={won || (kind === 0 && left === 0)}
              onClick={() => move(-1)}
            >
              <ArrowLeft />
              {kind === 0 ? "Slide left" : "Move R"}
            </button>
            <button
              disabled={won || (kind === 0 && right === items.length - 1)}
              onClick={() => move(1)}
            >
              {kind === 0 ? "Slide right" : "Move L"}
              <ArrowRight />
            </button>
            <button
              className="primary"
              disabled={won}
              onClick={() =>
                sum === (kind === 0 ? max : target)
                  ? complete()
                  : check(
                      false,
                      kind === 0
                        ? "A larger window sum exists. Compare the value leaving with the one entering."
                        : "The pair must equal " + target + ".",
                    )
              }
            >
              {kind === 0 ? "Check window" : "Confirm pair"}
            </button>
          </>
        )}
      </div>
    </>
  );
}
function Brackets({ sample, check }: Props) {
  const input = ["{[()]}", "([)]", "[{}()]"][sample];
  const [stack, set] = useState<string[]>([]),
    [i, next] = useState(0),
    [result, end] = useState("");
  const c = input[i];
  const opening = "([{".includes(c);
  const matches =
    stack.length > 0 && "([{".indexOf(stack.at(-1)!) === ")]}".indexOf(c);
  function action(a: string) {
    const expected = opening ? "Push" : matches ? "Pop" : "Reject";
    if (a !== expected) {
      check(
        false,
        opening
          ? "An opening bracket goes onto the stack."
          : matches
            ? "The stack top matches. Remove it."
            : "A closing bracket must match the most recent opening bracket.",
      );
      return;
    }
    const updated = opening
      ? [...stack, c]
      : matches
        ? stack.slice(0, -1)
        : stack;
    set(updated);
    if (a === "Reject" || i === input.length - 1) {
      end(
        matches && updated.length === 0
          ? "Balanced"
          : "Mismatch at position " + (i + 1),
      );
      check(true, "");
    } else check(false, "");
    if (a !== "Reject") next(i + 1);
  }
  return (
    <>
      <h3>{result || "Read from left to right"}</h3>
      <div className="symbols">
        {input.split("").map((v, j) => (
          <span key={j} className={j === i ? "now" : j < i ? "past" : ""}>
            {v}
          </span>
        ))}
      </div>
      <small>Stack · top first</small>
      <div className="brackets">
        {stack.length
          ? [...stack].reverse().map((v, j) => <span key={j}>{v}</span>)
          : "Empty"}
      </div>
      <div className="moves">
        {["Push", "Pop", "Reject"].map((a) => (
          <button key={a} disabled={!!result} onClick={() => action(a)}>
            {a}
          </button>
        ))}
      </div>
    </>
  );
}
const positions = [
  [160, 24],
  [84, 98],
  [236, 98],
  [44, 174],
  [122, 174],
  [198, 174],
  [276, 174],
];
const treeEdges = [
  [0, 1],
  [0, 2],
  [1, 3],
  [1, 4],
  [2, 5],
  [2, 6],
];
function Nodes({ tree, sample, check }: Props & { tree: boolean }) {
  const labels = tree
    ? ["8", "4", "12", "2", "6", "10", "14"]
    : ["A", "B", "C", "D", "E", "F", "G"];
  const edges = tree ? treeEdges : [...treeEdges, [4, 5], [1, 2]];
  const target = [10, 2, 6][sample];
  const [order, record] = useState<number[]>([]);
  const queue = [tree ? 0 : [0, 4, 2][sample]];
  const seen = new Set(queue);
  for (const node of order) {
    queue.shift();
    if (tree) {
      const n = Number(labels[node]);
      if (n !== target) queue.push(2 * node + (target < n ? 1 : 2));
    } else {
      const near = edges
        .filter((e) => e.includes(node))
        .map(([x, y]) => (node === x ? y : x))
        .sort((a, b) => a - b);
      for (const v of near)
        if (!seen.has(v)) {
          seen.add(v);
          queue.push(v);
        }
    }
  }
  const won = !queue.length;
  function choose(i: number) {
    if (i !== queue[0]) {
      check(
        false,
        tree
          ? order.length
            ? "Choose the left child for smaller keys and the right child for larger keys."
            : "Start at the top of the tree."
          : "Take the oldest queued node first.",
      );
      return;
    }
    record([...order, i]);
    check(
      tree ? +labels[i] === target : order.length === labels.length - 1,
      "",
    );
  }
  return (
    <>
      <h3>
        {tree
          ? "Find key " + target
          : "Queue · " + (queue.map((i) => labels[i]).join(" → ") || "empty")}
      </h3>
      <div className="nodeMap">
        <svg viewBox="0 0 320 200" aria-hidden="true">
          {edges.map(([x, y]) => (
            <line
              key={x + "-" + y}
              x1={positions[x][0]}
              y1={positions[x][1]}
              x2={positions[y][0]}
              y2={positions[y][1]}
              stroke={
                order.includes(x) && order.includes(y) ? "#73f1bd" : "#525964"
              }
              strokeWidth="2"
            />
          ))}
        </svg>
        {positions.map(([x, y], i) => (
          <button
            key={i}
            style={{ left: x / 3.2 + "%", top: y / 2 + "%" }}
            className={
              order.includes(i)
                ? "visited"
                : !tree && queue.includes(i)
                  ? "pending"
                  : ""
            }
            disabled={won || order.includes(i)}
            onClick={() => choose(i)}
          >
            {labels[i]}
          </button>
        ))}
      </div>
      <p>
        {tree ? "Search path" : "Visit order"} ·{" "}
        {order.map((i) => labels[i]).join(" → ") || "—"}
      </p>
      <div className="moves">
        <button
          disabled={!order.length || won}
          onClick={() => {
            record(order.slice(0, -1));
            check(false, "");
          }}
        >
          <Undo2 />
          Undo step
        </button>
      </div>
    </>
  );
}
export function Algorithm({
  kind,
  check,
}: {
  kind: number;
  check: Props["check"];
}) {
  const [sample, change] = useState(0);
  const props = { sample, check };
  return (
    <div className="algorithm">
      <div key={sample}>
        {kind < 3 ? (
          <ArrayGame {...props} kind={kind} />
        ) : kind === 3 ? (
          <Brackets {...props} />
        ) : (
          <Nodes {...props} tree={kind === 5} />
        )}
      </div>
      <button
        className="shuffle"
        onClick={() => {
          change((sample + 1) % 3);
          check(false, "");
        }}
      >
        <Shuffle />
        Change input · {sample + 1}/3
      </button>
    </div>
  );
}
