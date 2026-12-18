import { useRef, useState, type RefObject } from "react";
import { Copy, Download, FileCode2, FileText, X } from "lucide-react";
import { title } from "./library";
import { chapterHTML } from "./chapterHTML";
import "./export.css";

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: type + ";charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export default function ChapterExport({
  file,
  markdown,
  article,
}: {
  file: string;
  markdown: string;
  article: RefObject<HTMLElement | null>;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [status, notice] = useState("");
  const [manual, showManual] = useState(false);
  const [busy, setBusy] = useState(false);
  const filename = file.split("/").pop()!;
  async function copy() {
    showManual(false);
    try {
      await navigator.clipboard.writeText(markdown);
      notice("Chapter copied. Paste it into your AI chat.");
    } catch {
      notice(
        "Clipboard access is unavailable. Copy the selected Markdown below.",
      );
      showManual(true);
    }
  }
  async function save(html: boolean) {
    if (!article.current) return;
    setBusy(true);
    showManual(false);
    try {
      if (html) {
        notice("Preparing offline HTML…");
        const text = await chapterHTML(article.current, file);
        if (!modal.current?.open) return;
        download(filename.replace(/\.md$/i, ".html"), text, "text/html");
      } else download(filename, markdown, "text/markdown");
      notice((html ? "HTML" : "Markdown") + " download started.");
    } catch {
      notice("Export failed. Try copying the Markdown instead.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className="exportTrigger"
        onClick={() => {
          notice("");
          showManual(false);
          modal.current?.showModal();
        }}
        aria-haspopup="dialog"
      >
        <Download /> Export
      </button>
      <dialog
        ref={modal}
        className="exportBox"
        aria-labelledby="exportTitle"
        onClick={(e) => {
          if (e.target === e.currentTarget) modal.current?.close();
        }}
      >
        <div>
          <div className="flex">
            <h2 id="exportTitle">Export chapter</h2>
            <button
              aria-label="Close export"
              onClick={() => modal.current?.close()}
            >
              <X />
            </button>
          </div>
          <p>{title(file)}</p>
          <button
            aria-label="Copy Markdown"
            className="exportOption"
            onClick={copy}
            disabled={busy}
          >
            <Copy />
            <span>
              <strong>Copy Markdown</strong>Paste the full chapter into an AI
              chat.
            </span>
          </button>
          <button
            className="exportOption"
            aria-label="Download Markdown"
            onClick={() => save(false)}
            disabled={busy}
          >
            <FileText />
            <span>
              <strong>Download Markdown</strong>Original .md file with code and
              diagram source.
            </span>
          </button>
          <button
            className="exportOption"
            aria-label="Download HTML"
            onClick={() => save(true)}
            disabled={busy}
          >
            <FileCode2 />
            <span>
              <strong>Download HTML</strong>Read offline with diagrams and
              highlighted code.
            </span>
          </button>
          <div role="status">{status}</div>
          {manual && (
            <textarea
              readOnly
              aria-label="Chapter Markdown"
              ref={(el) => {
                if (el) {
                  el.focus();
                  el.select();
                }
              }}
              value={markdown}
            />
          )}
        </div>
      </dialog>
    </>
  );
}
