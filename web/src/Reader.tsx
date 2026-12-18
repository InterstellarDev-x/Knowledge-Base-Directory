import ChapterExport from "./ChapterExport";
import StudyFigure from "./StudyFigure";
import CodeBlock from "./CodeBlock";
import { useEffect, useState, useRef, type ReactNode } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import rehypeSlug from "rehype-slug";
import rehypeSanitize from "rehype-sanitize";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
} from "lucide-react";
import { loadLesson, type Path, reading, lookup, labs, title } from "./library";
let count = 0;
function Diagram({ code }: { code: string }) {
  const [svg, set] = useState("");
  useEffect(() => {
    let live = true;
    import("mermaid")
      .then(async ({ default: m }) => {
        m.initialize({
          startOnLoad: false,
          theme: "dark",
          securityLevel: "strict",
          fontFamily: "Manrope Variable",
        });
        const result = await m.render("graph" + ++count, code);
        if (live) set(result.svg);
      })
      .catch(() => set(""));
    return () => {
      live = false;
    };
  }, [code]);
  return svg ? (
    <div className="diagram" dangerouslySetInnerHTML={{ __html: svg }} />
  ) : (
    <code>{code}</code>
  );
}
type ReaderProps = {
  file: string;
  path?: Path;
  section: string | null;
  done: boolean;
  finish: () => void;
  bookmark: ReactNode;
};

export default function Reader(props: ReaderProps) {
  const { file } = props;
  const [attempt, retry] = useState(0);
  const [markdown, setMarkdown] = useState<string>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    let current = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    loadLesson(file, controller.signal, attempt > 0)
      .then((source) => {
        if (current) setMarkdown(source);
      })
      .catch(() => {
        if (current) fail(true);
      })
      .finally(() => clearTimeout(timer));
    return () => {
      current = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [file, attempt]);
  if (markdown !== undefined) return <Lesson {...props} markdown={markdown} />;
  const github =
    "https://github.com/InterstellarDev-x/Knowledge-Base-Directory/blob/main/" +
    file.split("/").map(encodeURIComponent).join("/");
  return (
    <section>
      <h1>{title(file)}</h1>
      {failed ? (
        <>
          <p role="alert">
            The lesson didn’t load. Retry the request or refresh to get the
            latest site version.
          </p>
          <div className="related">
            <button
              onClick={() => {
                fail(false);
                retry((n) => n + 1);
              }}
            >
              Retry lesson
            </button>
            <button onClick={() => location.reload()}>Refresh site</button>
            <a href={github}>Read on GitHub</a>
          </div>
        </>
      ) : (
        <p role="status">Loading lesson…</p>
      )}
    </section>
  );
}

function Lesson({
  markdown,
  file,
  path,
  section,
  done,
  finish,
  bookmark,
}: ReaderProps & { markdown: string }) {
  const container = useRef<HTMLElement>(null);
  const next = path?.files[path.files.indexOf(file) + 1];
  useEffect(() => {
    if (!section) return;
    const el = document.getElementById(section);
    el?.scrollIntoView();
    if (el) {
      const observer = new ResizeObserver(() => el.scrollIntoView());
      observer.observe(container.current!);
      const t = setTimeout(() => observer.disconnect(), 1500);
      return () => {
        clearTimeout(t);
        observer.disconnect();
      };
    }
  }, [section]);
  return (
    <>
      <div className="readingBar">
        <a href={path ? "#/path/" + path.id : "#/"}>
          <ArrowLeft />
          {path?.name || "Catalog"}
        </a>
        {bookmark}
        <ChapterExport file={file} markdown={markdown} article={container} />
        <button className="primary" onClick={finish}>
          <CheckCircle2 />
          {done ? "Completed" : "Mark complete"}
        </button>
      </div>
      <div className="reader">
        <aside>
          {labs.map(
            (l, i) =>
              pathsFile(l.path, l.file) && (
                <a className="mint" key={i} href={"#/lab/" + i}>
                  <FlaskConical />
                  {l.title}
                </a>
              ),
          )}
          {path?.files.map((f) => (
            <a key={f} className={f === file ? "mint" : ""} href={reading(f)}>
              {title(f)}
            </a>
          ))}
        </aside>
        <article ref={container}>
          <Markdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeRaw, rehypeSanitize, rehypeSlug]}
            components={{
              a: ({ href, children }) => (
                <a href={href ? lookup(file, href) : undefined}>{children}</a>
              ),
              pre: ({ node, children }) => {
                const code = node?.children[0];
                if (code?.type !== "element" || code.tagName !== "code")
                  return <pre>{children}</pre>;
                const lang = String(code.properties.className || "").replace(
                  /^language-/,
                  "",
                );
                const source = code.children
                  .map((c) => (c.type === "text" ? c.value : ""))
                  .join("")
                  .replace(/\n$/, "");
                if (lang === "mermaid")
                  return (
                    <div className="diagramBox">
                      <Diagram code={source} />
                    </div>
                  );
                if (!lang || lang === "text")
                  return <StudyFigure source={source} />;
                return <CodeBlock language={lang} source={source} />;
              },
              table: ({ children }) => (
                <div className="table">
                  <table>{children}</table>
                </div>
              ),
            }}
          >
            {markdown}
          </Markdown>
          <button className="primary" onClick={finish}>
            {done ? "Completed" : "Mark complete"}
          </button>
          {next && (
            <a className="back" href={reading(next)}>
              Next lesson <ArrowRight />
            </a>
          )}
        </article>
      </div>
    </>
  );
  function pathsFile(i: number, j: number) {
    return path?.id === String(i) && path.files[j] === file;
  }
}
