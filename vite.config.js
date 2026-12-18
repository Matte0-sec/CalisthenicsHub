import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

const protectReplacementPath = (path) => path.split("$").join("$$");

export default defineConfig({
  resolve: {
    alias: [
      { find: /^\/@vite\/client$/, replacement: protectReplacementPath(resolve(process.cwd(), "node_modules/vite/dist/client/client.mjs")) },
      { find: /^\/@vite\/env$/, replacement: protectReplacementPath(resolve(process.cwd(), "node_modules/vite/dist/client/env.mjs")) },
      { find: /^@vite\/env$/, replacement: protectReplacementPath(resolve(process.cwd(), "node_modules/vite/dist/client/env.mjs")) }
    ]
  },
  server: {
    host: "127.0.0.1"
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/@firebase/auth/")) return "firebase-auth";
          if (id.includes("/node_modules/@firebase/firestore/")) return "firebase-firestore";
          if (id.includes("/node_modules/@firebase/storage/")) return "firebase-storage";
          if (id.includes("/node_modules/@firebase/app/")) return "firebase-app";
          if (id.includes("/node_modules/@firebase/")) return "firebase-shared";
        }
      }
    }
  },
  test: {
    environment: "node"
  }
});
