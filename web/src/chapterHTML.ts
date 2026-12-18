import figures from "./figures.css?inline";
import theme from "highlight.js/styles/github-dark.css?inline";
import offline from "./offline.css?inline";
import { reading, title } from "./library";

// Allow an immediate export while the optional Mermaid bundle is loading.
function settleDiagrams(article: HTMLElement) {
  const incomplete = () => article.querySelector(".diagramBox > code");
  if (!incomplete()) return;
  return new Promise<void>((resolve) => {
    function finish() {
      clearTimeout(timer);
      observer.disconnect();
      resolve();
    }
    const timer = setTimeout(finish, 5000);
    const observer = new MutationObserver(() => {
      if (!incomplete()) finish();
    });
    observer.observe(article, { childList: true, subtree: true });
  });
}

export async function chapterHTML(article: HTMLElement, file: string) {
  await settleDiagrams(article);
  const copy = article.cloneNode(true) as HTMLElement;
  copy
    .querySelectorAll("button,.back,.tools,script,iframe,object,embed")
    .forEach((el) => el.remove());
  copy.querySelectorAll("details").forEach((el) => (el.open = true));
  copy
    .querySelectorAll("pre.wrapped")
    .forEach((el) => el.classList.remove("wrapped"));
  const route = reading(file);
  for (const a of copy.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    const href = a.getAttribute("href")!;
    if (href.startsWith(route + "?section=")) {
      const target = new URLSearchParams(href.slice(route.length + 1)).get(
        "section",
      );
      if (target) a.setAttribute("href", "#" + target);
    } else if (href === route) a.setAttribute("href", "#");
    else if (href.startsWith("#/")) a.href = new URL(href, location.href).href;
  }
  const doc = document.implementation.createHTMLDocument(title(file));
  doc.documentElement.lang = "en";
  const meta = doc.createElement("meta");
  meta.setAttribute("charset", "utf-8");
  doc.head.prepend(meta);
  const policy = doc.createElement("meta");
  policy.httpEquiv = "Content-Security-Policy";
  policy.content =
    "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";
  const viewport = doc.createElement("meta");
  viewport.name = "viewport";
  viewport.content = "width=device-width, initial-scale=1";
  const style = doc.createElement("style");
  style.textContent = [theme, figures, offline].join("\n");
  doc.head.append(policy, viewport, style);
  doc.body.append(copy);
  return "<!doctype html>\n" + doc.documentElement.outerHTML;
}
