import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cepBuild } from "./scripts/cep-build.js";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  root: "client",
  base: "./",
  plugins: [react(), cepBuild()],
  build: {
    outDir: "../dist/MotionFlow/client",
    emptyOutDir: true,
    target: "chrome88", // CEP 11
    cssTarget: "chrome88",
    modulePreload: false,
    rolldownOptions: { output: { format: "iife" } },
  },
  test: { root: ".", include: ["tests/unit/**/*.test.js"] },
});
