// 用 Vite 的 SSR build 把 JSX 冒烟入口打包为可执行 ESM，再 import 运行
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { pathToFileURL } from "node:url";
import path from "node:path";

await build({
  plugins: [react()],
  logLevel: "error",
  build: {
    ssr: "scripts/smoke-entry.jsx",
    outDir: "scripts/.smoke",
    emptyOutDir: true,
    rollupOptions: { output: { entryFileNames: "smoke.mjs", format: "es" } },
  },
});

await import(pathToFileURL(path.resolve("scripts/.smoke/smoke.mjs")).href);
