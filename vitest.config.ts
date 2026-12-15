import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    // Let jsdom own localStorage instead of the Node Web Storage global.
    execArgv: process.allowedNodeEnvironmentFlags.has("--no-experimental-webstorage")
      ? ["--no-experimental-webstorage"]
      : [],
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    exclude:
      process.env["TEST_INTEGRATION_LOCAL"] === "1" && !process.env["CI"]
        ? ["**/node_modules/**"]
        : ["**/node_modules/**", "src/**/*.integration.{test,spec}.{ts,tsx}"],
    env: {
      VITE_SUPABASE_URL: "https://offline.invalid",
      VITE_SUPABASE_PUBLISHABLE_KEY: "offline-test-key",
      SUPABASE_URL: "https://offline.invalid",
      SUPABASE_PUBLISHABLE_KEY: "offline-test-key",
    },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
