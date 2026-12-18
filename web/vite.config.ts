import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
export default defineConfig({
  base: "./",
  plugins: [
    react(),
    {
      name: "lesson-headings",
      async load(id) {
        if (!id.endsWith(".md?heading")) return;
        const text = await readFile(id.split("?")[0], "utf8");
        return (
          "export default " +
          JSON.stringify(
            text.split("\n").find((line) => line.startsWith("# ")) || " ",
          )
        );
      },
    },
  ],
  server: { fs: { allow: [resolve("..")] } },
});
