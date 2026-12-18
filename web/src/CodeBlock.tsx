import { useMemo, useState } from "react";
import { Check, Copy, WrapText } from "lucide-react";
import hljs from "highlight.js/lib/core";
import cpp from "highlight.js/lib/languages/cpp";
import javascript from "highlight.js/lib/languages/javascript";
import typescript from "highlight.js/lib/languages/typescript";
import python from "highlight.js/lib/languages/python";
import sql from "highlight.js/lib/languages/sql";
import bash from "highlight.js/lib/languages/bash";
import json from "highlight.js/lib/languages/json";
import java from "highlight.js/lib/languages/java";
import "highlight.js/styles/github-dark.css";

for (const [name, grammar] of Object.entries({
  cpp,
  javascript,
  typescript,
  python,
  sql,
  bash,
  json,
  java,
}))
  hljs.registerLanguage(name, grammar);

export default function CodeBlock({
  language,
  source,
}: {
  language: string;
  source: string;
}) {
  const [wrapped, wrap] = useState(false);
  const [status, set] = useState("Copy");
  const html = useMemo(
    () =>
      hljs.getLanguage(language)
        ? hljs.highlight(source, { language, ignoreIllegals: true }).value
        : null,
    [source, language],
  );
  async function copy() {
    try {
      await navigator.clipboard.writeText(source);
      set("Copied");
    } catch {
      set("Select manually");
    }
    setTimeout(() => set("Copy"), 2000);
  }
  return (
    <div className="snippet">
      <div className="tools">
        <span>{hljs.getLanguage(language)?.name || language}</span>
        <button
          aria-label="Wrap lines"
          aria-pressed={wrapped}
          onClick={() => wrap(!wrapped)}
          title="Wrap lines"
        >
          <WrapText />
        </button>
        <button onClick={copy}>
          {status === "Copied" ? <Check /> : <Copy />}
          {status}
        </button>
      </div>
      <pre className={wrapped ? "wrapped" : ""}>
        {html === null ? (
          <code>{source}</code>
        ) : (
          <code className="hljs" dangerouslySetInnerHTML={{ __html: html }} />
        )}
      </pre>
    </div>
  );
}
