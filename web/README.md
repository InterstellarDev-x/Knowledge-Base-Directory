# Stackwise

A React and TypeScript reader for this repository. Start with a learning path or choose an interactive playground. The browser keeps bookmarks and completion history in local storage for the current origin. Completing a lesson earns 10 XP and solving a challenge earns 50 XP. Replaying a solved challenge does not earn extra points.

## Run locally

From the repository root, use Node.js 22.12+ and npm.

```sh
cd web
npm ci
npm run dev
```

Open the local URL printed by Vite. The original Markdown files must be present alongside the web directory.

## Production preview

```sh
npm run build
npm run preview -- --port 4184 --strictPort
```

In another terminal, run `npm run test:browser` from this folder with Google Chrome installed. Set `SITE_URL` to test another local server. The smoke test uses a fresh browser context and checks the catalog, bookmarks, progress, the fourteen playgrounds and the networking diagrams.

To host the site, serve the contents of `web/dist/` on a static host. Assets use relative paths and navigation uses URL hashes, so a repository subdirectory works without server rewrites. Rebuild after editing the lessons.

## Authoring

- Edit the original Markdown. Vite reads headings for the catalog and loads the full text when a lesson opens. The reader supports GFM, sanitized HTML, expandable answers, highlighted code with copy and wrap controls, and Mermaid.
- The paths and ordering live in `src/library.ts`. Folder-based paths pick up new Markdown files in their existing folders. Add new source directories to both glob patterns. The curated algorithm path uses an explicit list.
- Add playground metadata in `src/library.ts` and the corresponding model and checks in `src/Lab.tsx`. Append entries to preserve existing numeric identifiers in saved links.
- The load-balancing model uses one-second time steps, equal routing, a fixed service rate and an unbounded queue. The animated dots illustrate traffic. The TCP, HTTP and pool models also simplify real protocols and scheduling for practice.
- The original offline HTML lab stays available in the networking directory. The website has its own React versions of those experiments.

## Static lesson diagrams

The reader uses StudyFigure for untagged and text fences. It recognizes aligned reference tables, pairs, arrow sequences and client/server exchanges. The learning paths and more complex architecture diagrams have hand-authored layouts in src/figures.ts. The key is the signature of the normalized Markdown block. After changing a source diagram, review its layout and update its key to match. Unrecognized blocks retain their original text. Mermaid and language-tagged source code use separate renderers.

## Chapter exports

In any open lesson, select the round download icon at the bottom right to copy the original Markdown or download a Markdown or standalone HTML file. The HTML version includes styled code, static figures and expanded answers. If Mermaid is still unavailable after five seconds, its diagram source is preserved. Links to other lessons return to the site. Export happens in the browser and sends nothing to an AI provider.

With the production preview running, use node tests/export.mjs to check the clipboard fallback, Markdown fidelity and offline HTML.
