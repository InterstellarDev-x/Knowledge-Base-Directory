import StudyFigure from "./StudyFigure";
import CodeBlock from "./CodeBlock";
import { use, useEffect, useState, useRef, type ReactNode } from "react";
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
export default function Reader({
  file,
  path,
  section,
  done,
  finish,
  bookmark,
}: {
  file: string;
  path?: Path;
  section: string | null;
  done: boolean;
  finish: () => void;
  bookmark: ReactNode;
}) {
  const markdown = use(loadLesson(file));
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
