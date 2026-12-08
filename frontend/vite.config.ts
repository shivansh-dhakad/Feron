/// <reference types="vitest" />
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, path.resolve(__dirname, ".."), "");
  return {
    plugins: [react()],
    envDir: path.resolve(__dirname, ".."),
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            react: ["react", "react-dom", "react-router-dom"],
            data: ["@tanstack/react-query", "zod", "@maintiq/contracts"],
          },
        },
      },
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: { "/api": { target: env.VITE_DEV_API_PROXY ?? "http://localhost:4000", changeOrigin: true } },
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/test-setup.ts"],
      css: false,
    },
  };
});
