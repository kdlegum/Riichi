import { defineConfig } from "vite";

export default defineConfig({
  // Vite only serves files inside this folder by default. ".." lets us import
  // the rules engine from the main src/ folder.
  server: { fs: { allow: [".."] } },
});
