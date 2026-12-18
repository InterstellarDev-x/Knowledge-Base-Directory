import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Boxes,
  BrainCircuit,
  ChartNoAxesColumn,
  CircuitBoard,
  Cpu,
  Database,
  Layers,
  Network,
  Server,
  ShieldCheck,
  Workflow,
  Wrench,
  Monitor,
  GitBranch,
} from "lucide-react";
import type { ReactNode } from "react";
import { signature, roadmaps, layouts } from "./figures";
import "./figures.css";

function glyph(label: string) {
  if (/memory|storage|database|cache/i.test(label)) return Database;
  if (/orchestrat|distributed|consensus|graph/i.test(label)) return Network;
  if (/safety|reliab|alignment/i.test(label)) return ShieldCheck;
  if (/evaluation|metric|observability/i.test(label)) return ChartNoAxesColumn;
  if (/survey|blog|theory/i.test(label)) return BookOpen;
  if (/tools?|handler/i.test(label)) return Wrench;
  if (/production|service|replica|serving/i.test(label)) return Server;
  if (/agent|reasoning|learning|LLM/i.test(label)) return BrainCircuit;
  if (/training|transformer/i.test(label)) return Cpu;
  return Layers;
}
function Card({ text, tone = 0 }: { text: string; tone?: number }) {
  const [title, detail] = text.split("|");
  const Icon = glyph(title);
  return (
    <div className={"topicBox hue" + (tone % 3)}>
      <div>
        <Icon aria-hidden />
        {title}
      </div>
      {detail && <p>{detail}</p>}
    </div>
  );
}
function Board({
  children,
  label,
  mode,
}: {
  children: ReactNode;
  label: string;
  mode: string;
}) {
  return (
    <figure className={"studyFigure " + mode} aria-label={label}>
      {children}
    </figure>
  );
}
function Roadmap({ map }: { map: (typeof roadmaps)[number] }) {
  return (
    <Board label="Learning path" mode="roadmap">
      <div className="lanes">
        {map.headers.map((name, c) => {
          const Icon = [CircuitBoard, Workflow, Boxes][c];
          return (
            <section key={name} className={"lane hue" + c}>
              <div className="laneTitle">
                <Icon aria-hidden />
                {name}
              </div>
              {map.rows.map(
                (row, r) =>
                  row[c] && (
                    <div key={r} className="laneItem">
                      {r > 0 && <ArrowDown aria-hidden className="toNext" />}
                      <Card tone={c} text={row[c]} />
                      {map.across[r] > c && (
                        <ArrowRight aria-hidden className="toRight" />
                      )}
                    </div>
                  ),
              )}
            </section>
          );
        })}
      </div>
    </Board>
  );
}
function Layout({ map }: { map: (typeof layouts)[number] }) {
  return (
    <Board label={map.title} mode="layout">
      <figcaption>
        <GitBranch />
        {map.title}
      </figcaption>
      {map.rows.map((row, r) => (
        <div key={r}>
          {r > 0 && !map.parallel && <ArrowDown className="drop" aria-hidden />}
          <div className={"tier " + (row.length === 4 ? "four" : "")}>
            {row.map((text, c) => (
              <Card key={c} text={text} tone={row.length === 1 ? r : c} />
            ))}
          </div>
        </div>
      ))}
    </Board>
  );
}

function exchange(lines: string[]) {
  if (!/^Client\s+Server$/.test(lines[0])) return null;
  const messages: { back: boolean; name: string; detail: string }[] = [];
  let pending = "";
  for (const line of lines.slice(1)) {
    const parsed = line.match(/^\s*│([^│]*)│(.*)$/);
    if (!parsed) return null;
    const [, track, detail] = parsed;
    const name = track.replace(/[─►◄]/g, "").trim();
    if (!/[►◄]/.test(track)) {
      if (detail.trim()) return null;
      if (name.startsWith("(") && messages.length)
        messages[messages.length - 1].detail += " " + name;
      else if (name) pending = name;
      continue;
    }
    messages.push({
      name: name || pending,
      back: track.includes("◄"),
      detail: detail.trim(),
    });
    pending = "";
  }
  if (pending || !messages.length || messages.some((m) => !m.name)) return null;
  return (
    <Board label="Client and server messages" mode="exchange">
      <figcaption>
        <span>
          <Monitor />
          Client
        </span>
        <span>
          <Server />
          Server
        </span>
      </figcaption>
      {messages.map(({ back, name, detail }, i) => (
        <div key={i} className={back ? "reverse" : ""}>
          <strong>{name}</strong>
          <div className="wire">{back ? <ArrowLeft /> : <ArrowRight />}</div>
          {detail && <p>{detail}</p>}
        </div>
      ))}
    </Board>
  );
}
function keyValues(lines: string[]) {
  if (lines.length < 2 || lines.length > 30) return null;
  const pairs = lines.map((s) => s.split(/\s+(?:→|─+►)\s+/));
  if (
    !pairs.every(
      (parts) =>
        parts.length === 2 && parts.every((x) => x.trim() && x.length < 150),
    )
  )
    return null;
  if (lines.some((s) => /[│┌└{}]/.test(s))) return null;
  return (
    <Board label="Reference" mode="pairList">
      {pairs.map(([key, value], i) => (
        <div key={i}>
          <span>{key}</span>
          <ArrowRight aria-label="maps to" />
          <strong>{value}</strong>
        </div>
      ))}
    </Board>
  );
}
function flow(lines: string[]) {
  if (lines.length > 5 || lines.some((s) => /[│┌└{}]/.test(s))) return null;
  const rows = lines.map((s) => s.split(/\s+(?:→|─+►)\s+/));
  if (
    !rows.every(
      (parts) =>
        parts.length >= 2 &&
        parts.length <= 6 &&
        parts.every((p) => p.trim() && p.length < 80),
    )
  )
    return null;
  return (
    <Board label="Process flow" mode="flowList">
      {rows.map((row, i) => (
        <div
          className={"flowRow " + (row.length > 3 ? "longFlow" : "")}
          key={i}
        >
          {row.map((text, j) => (
            <div key={j} className={"flowCell hue" + (j % 3)}>
              {j > 0 && <ArrowRight aria-hidden />}
              <strong>{text}</strong>
            </div>
          ))}
        </div>
      ))}
    </Board>
  );
}
function steps(lines: string[]) {
  if (
    lines.length < 3 ||
    !lines.every((s) =>
      /^(Thought|Action|Observation|Attempt \d+|Reflection|Feedback|Result): .+/.test(
        s,
      ),
    )
  )
    return null;
  return (
    <Board label="Steps" mode="steps">
      {lines.map((s, i) => (
        <div key={i}>
          <span>{String(i + 1).padStart(2, "0")}</span>
          <strong>{s.slice(0, s.indexOf(":"))}</strong>
          <span>{s.slice(s.indexOf(":") + 1)}</span>
        </div>
      ))}
    </Board>
  );
}
function columns(lines: string[]) {
  if (!/^─+(?: +─+){1,3}$/.test(lines[1] || "")) return null;
  const headers = lines[0].split(/ {2,}/);
  if (headers.length < 2 || headers.length > 4) return null;
  const rows: string[][] = [];
  for (const line of lines.slice(2)) {
    if (!line.trim()) continue;
    const cells = line.trim().split(/ {2,}/);
    if (
      /^ +/.test(line) &&
      cells.length === 1 &&
      headers.length === 3 &&
      rows.length
    ) {
      rows[rows.length - 1][1] += " " + cells[0];
    } else if (cells.length === headers.length) rows.push(cells);
    else return null;
  }
  if (!rows.length) return null;
  return (
    <Board mode="studyTable" label={headers.join(", ")}>
      <table>
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((value, j) => (
                <td data-label={headers[j]} key={j}>
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Board>
  );
}
function reference(lines: string[]) {
  if (lines.length < 3 || !/^Concept\s+Key fact/.test(lines[0])) return null;
  const rows = lines
    .slice(1)
    .filter((s) => !/^[─\s]+$/.test(s))
    .map((s) => s.trim().match(/^(.+?)\s{2,}(.+)$/));
  if (!rows.length || rows.some((r) => !r)) return null;
  return (
    <Board label="Key facts" mode="pairList">
      {rows.map((r, i) => (
        <div key={i}>
          <strong>{r![1]}</strong>
          <ArrowRight />
          <span>{r![2]}</span>
        </div>
      ))}
    </Board>
  );
}

export default function StudyFigure({ source }: { source: string }) {
  const id = signature(source);
  if (roadmaps[id]) return <Roadmap map={roadmaps[id]} />;
  if (layouts[id]) return <Layout map={layouts[id]} />;
  const lines = source.trim().split("\n");
  return (
    exchange(lines) ??
    columns(lines) ??
    keyValues(lines) ??
    flow(lines) ??
    steps(lines) ??
    reference(lines) ??
    (/[┌└►▼│─→]/.test(source) ? (
      <Board label="Text diagram" mode="textDiagram">
        <pre>
          <code>{source}</code>
        </pre>
      </Board>
    ) : (
      <pre>
        <code>{source}</code>
      </pre>
    ))
  );
}
