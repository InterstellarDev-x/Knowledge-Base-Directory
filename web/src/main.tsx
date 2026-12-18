import { useEffect, useState, useRef, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  LayoutGrid,
  Bookmark,
  FlaskConical,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  ChevronLeft,
  Search,
  CheckCircle2,
  BookOpen,
  Zap,
  Play,
  List,
  ChartNoAxesColumn,
  X,
} from "lucide-react";
import { docs, labs, paths, reading, title } from "./library";
import { Art, Scene } from "./Art";
import Lab from "./Lab";
import "@fontsource-variable/manrope";
import "@fontsource-variable/jetbrains-mono";
import "./style.css";
const Reader = lazy(() => import("./Reader"));
function useList(key: string) {
  const [values, set] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || "[]");
    } catch {
      return [];
    }
  });
  function toggle(k: string, onlyAdd = false) {
    const v = values.includes(k)
      ? onlyAdd
        ? values
        : values.filter((x) => x !== k)
      : [...values, k];
    set(v);
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch {}
  }
  return [values, toggle] as const;
}
const nav = [
  ["", "Catalog", LayoutGrid],
  ["labs", "Playgrounds", FlaskConical],
  ["saved", "Saved", Bookmark],
] as const;
function Hero() {
  const [idx, set] = useState(0);
  return (
    <section className="hero">
      {idx === 2 ? (
        <div className="bigArt">
          <Art type="array" />
        </div>
      ) : (
        <Scene index={idx} />
      )}
      <div className="intro">
        <small>
          <span className="light" />
          Featured playground
        </small>
        <h1>{labs[idx].title}</h1>
        <p>{labs[idx].desc}</p>
        <a href={"#/lab/" + idx} className="primary">
          <Play size={15} fill="currentColor" />
          Launch playground
        </a>
      </div>
      <div className="paging">
        {[0, 1, 2].map((i) => (
          <button
            aria-label={labs[i].title}
            className={i === idx ? "selected" : ""}
            key={i}
            onClick={() => set(i)}
          />
        ))}
      </div>
      <div className="arrows">
        <button
          aria-label="Previous feature"
          onClick={() => set((idx + 2) % 3)}
        >
          <ChevronLeft />
        </button>
        <button aria-label="Next feature" onClick={() => set((idx + 1) % 3)}>
          <ChevronRight />
        </button>
      </div>
    </section>
  );
}
function App() {
  const [url, setUrl] = useState(location.hash);
  const [topic, setTopic] = useState("All");
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("All"),
    [list, setList] = useState(false);
  const [saved, save] = useList("sw:saved"),
    [done, finish] = useList("sw:done");
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function update() {
      setUrl(location.hash);
      window.scrollTo(0, 0);
    }
    function focus(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        if (!search.current) location.hash = "#/";
        setTimeout(() => search.current?.focus(), 50);
      }
    }
    window.addEventListener("hashchange", update);
    window.addEventListener("keydown", focus);
    return () => {
      window.removeEventListener("hashchange", update);
      window.removeEventListener("keydown", focus);
    };
  }, []);
  const [route, params] = url.slice(2).split("?"),
    [page, slug = ""] = route.split("/"),
    id = decodeURIComponent(slug);
  const xp = done.reduce((n, s) => n + (s.startsWith("lab:") ? 50 : 10), 0);
  const p =
    paths.find((t) => t.files.includes(id)) || paths.find((t) => t.id === id);
  const lab = page === "lab" ? labs[+id] : null;
  const active =
    page === "lab" ? "labs" : page === "path" || page === "read" ? "" : page;
  const q = query.trim().toLowerCase();
  const matching = (s: string) => s.toLowerCase().includes(q);
  const files = Object.keys(docs).filter(
    (f) => !docs["reading-lists/" + f] && (matching(title(f)) || matching(f)),
  );
  const cards = [
    ...paths.map((t) => ({
      ...t,
      key: "path:" + t.id,
      info: t.files.length + " lessons",
      complete: t.files.filter((x) => done.includes(x)).length,
    })),
    ...labs.map((l, i) => ({
      name: l.title,
      category: "Playgrounds",
      desc: l.desc,
      color: paths[l.path].color,
      art: l.art,
      files: [] as string[],
      id: String(i),
      key: "lab:" + i,
      info: "50 XP",
      complete: +done.includes("lab:" + i),
    })),
  ];
  const results = cards.filter((t) =>
    page === "saved"
      ? saved.includes(t.key)
      : page === "labs"
        ? t.category === "Playgrounds" &&
          (topic === "All" || paths[labs[+t.id].path].category === topic)
        : (filter === "All"
            ? t.category !== "Playgrounds"
            : filter === t.category) && matching(t.name + " " + t.desc),
  );
  function mark(key: string) {
    return (
      <button
        className={"save " + (saved.includes(key) ? "on" : "")}
        aria-label={saved.includes(key) ? "Remove bookmark" : "Bookmark"}
        aria-pressed={saved.includes(key)}
        onClick={() => save(key)}
      >
        <Bookmark fill={saved.includes(key) ? "currentColor" : "none"} />
      </button>
    );
  }
  function row(file: string, i: number) {
    return (
      <div className="lesson" key={file}>
        <a href={reading(file)}>
          {done.includes(file) ? (
            <CheckCircle2 className="mint" />
          ) : (
            <span>{String(i + 1).padStart(2, "0")}</span>
          )}
          {title(file)}
          <ChevronRight />
        </a>
        {mark(file)}
      </div>
    );
  }
  const savedDocs = saved.filter((x) => x in docs);
  return (
    <>
      <header>
        <div className="wrap bar">
          <a
            className="brand"
            href="#/"
            onClick={() => {
              setQuery("");
              setFilter("All");
            }}
          >
            <Layers strokeWidth={2.5} />
            Stackwise
          </a>
          <nav>
            {nav.map(([href, label, Icon]) => (
              <a
                key={href}
                href={"#/" + href}
                className={active === href ? "active" : ""}
                onClick={() => {
                  setQuery("");
                  setFilter("All");
                }}
              >
                <Icon />
                {label}
              </a>
            ))}
          </nav>
          <a className="score" href="#/progress">
            <Zap fill="currentColor" />
            {xp} XP
          </a>
          <a href="#/progress" className="profile" aria-label="My progress">
            <ChartNoAxesColumn />
          </a>
        </div>
      </header>
      <main className="wrap">
        {page === "read" && docs[id] ? (
          <Suspense fallback="Loading lesson…">
            <Reader
              key={id}
              file={id}
              section={new URLSearchParams(params).get("section")}
              path={p}
              bookmark={mark(id)}
              done={done.includes(id)}
              finish={() => finish(id)}
            />
          </Suspense>
        ) : page === "path" && p ? (
          <>
            <a className="back" href="#/">
              <ArrowLeft />
              Catalog
            </a>
            <div className="flex">
              <h1>{p.name}</h1>
              {mark("path:" + p.id)}
            </div>
            <p>{p.desc}</p>
            <div className="related">
              {labs.map(
                (l, i) =>
                  String(l.path) === id && (
                    <a key={i} href={"#/lab/" + i}>
                      <FlaskConical />
                      {l.title}
                    </a>
                  ),
              )}
            </div>
            {p.files.map(row)}
          </>
        ) : lab ? (
          <Lab
            key={id}
            index={+id}
            done={done.includes("lab:" + id)}
            finish={() => finish("lab:" + id, true)}
            bookmark={mark("lab:" + id)}
          />
        ) : page === "progress" ? (
          <>
            <h1>Your progress</h1>
            <p>
              {xp} XP · {done.filter((k) => k in docs).length} lessons ·{" "}
              {done.filter((k) => k.startsWith("lab:")).length} challenges
            </p>
            <p>
              Complete a lesson for 10 XP or solve a playground challenge for 50
              XP. Progress is stored in this browser.
            </p>
            {paths.map((t) => (
              <a className="lesson progress" href={"#/path/" + t.id} key={t.id}>
                {t.name}
                <progress
                  value={t.files.filter((k) => done.includes(k)).length}
                  max={t.files.length}
                />
                {t.files.filter((k) => done.includes(k)).length}/
                {t.files.length}
              </a>
            ))}
          </>
        ) : (
          <>
            {!page && !q && <Hero />}
            <div className="heading">
              <h2>
                {page === "saved"
                  ? "Saved"
                  : page === "labs"
                    ? "Playgrounds"
                    : q
                      ? "Search results"
                      : "Learning paths"}
              </h2>
              {!page && (
                <div className="search">
                  <Search />
                  <input
                    aria-label="Search catalog"
                    ref={search}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search catalog..."
                  />
                  {query ? (
                    <button aria-label="Clear" onClick={() => setQuery("")}>
                      <X />
                    </button>
                  ) : (
                    <kbd>⌘ K</kbd>
                  )}
                </div>
              )}
            </div>
            <div className="filters">
              {page === "labs" &&
                ["All", "Algorithms", "Systems"].map((c) => (
                  <button
                    key={c}
                    className={topic === c ? "chosen" : ""}
                    onClick={() => setTopic(c)}
                  >
                    {c}
                  </button>
                ))}
              {!page &&
                ["All", "Systems", "Algorithms", "AI", "Playgrounds"].map(
                  (c) => (
                    <button
                      key={c}
                      className={filter === c ? "chosen" : ""}
                      onClick={() => setFilter(c)}
                    >
                      {c}
                    </button>
                  ),
                )}
              <div className="view">
                <button
                  aria-label="Grid view"
                  className={!list ? "chosen" : ""}
                  onClick={() => setList(false)}
                >
                  <LayoutGrid />
                </button>
                <button
                  aria-label="List view"
                  className={list ? "chosen" : ""}
                  onClick={() => setList(true)}
                >
                  <List />
                </button>
              </div>
            </div>
            <div className={list ? "grid asList" : "grid"}>
              {results.map((t) => {
                const isLab = t.category === "Playgrounds";
                return (
                  <div
                    className="card"
                    key={t.key}
                    style={{ "--tone": t.color } as React.CSSProperties}
                  >
                    <a href={"#/" + t.key.replace(":", "/")}>
                      <div className="picture">
                        <Art type={t.art} />
                      </div>
                      <div className="copy">
                        <h3>{t.name}</h3>
                        <p>{t.desc}</p>
                        <footer>
                          {isLab ? <Zap /> : <BookOpen />}
                          {t.info}
                          {!!t.complete && (
                            <span className="mint">
                              {isLab ? "Solved" : t.complete + " complete"}
                            </span>
                          )}
                          <ArrowRight />
                        </footer>
                      </div>
                    </a>
                    {mark(t.key)}
                  </div>
                );
              })}
            </div>
            {page === "saved"
              ? savedDocs.map(row)
              : !page &&
                q &&
                files.length > 0 && (
                  <>
                    <h3>Lessons & references</h3>
                    {files.map(row)}
                  </>
                )}
            {!results.length &&
              !(page === "saved"
                ? savedDocs.length
                : !page && q && files.length) && (
                <p>
                  {page === "saved"
                    ? "Bookmark a path, lesson or playground to find it here."
                    : "No matches. Try another topic or category."}
                </p>
              )}
          </>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
