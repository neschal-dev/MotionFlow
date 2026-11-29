import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cepBuild } from "./scripts/cep-build.js";

export default defineConfig({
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
