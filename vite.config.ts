import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/* Sirna v2 — React 19 + TypeScript Strict + Vite 8 + Tailwind v4.
   Output: 100% static assets in ./dist for Cloudflare Workers Static Assets. */
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
  },
  publicDir: "public",
});
