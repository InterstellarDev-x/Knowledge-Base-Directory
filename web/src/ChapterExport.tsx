import { useRef, useState, type RefObject } from "react";
import { Copy, Download, FileCode2, FileText, X } from "lucide-react";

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
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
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
        if (!panel.current?.matches(":popover-open")) return;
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
    <div className="chapterExport">
      <button
        className="exportTrigger"
        popoverTarget="chapter-actions"
        aria-label={open ? "Close export" : "Export"}
        title={open ? "Close export" : "Export chapter"}
        aria-expanded={open}
        aria-controls="chapter-actions"
      >
        <Download aria-hidden />
        <X aria-hidden />
      </button>
      <div
        id="chapter-actions"
        className="exportBox"
        ref={panel}
        popover="auto"
        role="group"
        aria-label="Export chapter"
        onToggle={(e) => {
          const visible = e.currentTarget.matches(":popover-open");
          setOpen(visible);
          if (!visible) {
            notice("");
            showManual(false);
          }
        }}
      >
        <div className="exportFeedback">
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
        <button
          className="exportOption"
          onClick={() => save(true)}
          disabled={busy}
        >
          <span>Download HTML</span>
          <i>
            <FileCode2 aria-hidden />
          </i>
        </button>
        <button
          className="exportOption"
          onClick={() => save(false)}
          disabled={busy}
        >
          <span>Download Markdown</span>
          <i>
            <FileText aria-hidden />
          </i>
        </button>
        <button className="exportOption" onClick={copy} disabled={busy}>
          <span>Copy Markdown</span>
          <i>
            <Copy aria-hidden />
          </i>
        </button>
      </div>
    </div>
  );
}
