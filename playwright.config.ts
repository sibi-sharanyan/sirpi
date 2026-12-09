import { defineConfig } from "@playwright/test";

// demo + sirpi + mock LLM on their own ports so a running `bun run demo` doesn't clash.
const env = {
  PORT: "3100",
  SIRPI_URL: "http://localhost:3100",
  DEMO_PORT: "4100",
  MOCK_PORT: "3199",
  HOST_ORIGIN: "http://localhost:4100",
  SIRPI_SECRET: "e2e-secret",
  SIRPI_JS: "on",
  SIRPI_DB: ":memory:",
  LLM_BASE_URL: "http://localhost:3199/v1",
  LLM_MODEL: "mock",
  SIRPI_OPENAPI: "demo/openapi.yaml",
  SIRPI_WRITES: "setOrderStatus,sendInvoiceReminder,cancelOrder",
};

export default defineConfig({
  testDir: "e2e",
  testMatch: /.*\.e2e\.ts/,
  fullyParallel: true,
  timeout: 40_000,
  reporter: [["list"]],
  use: { baseURL: env.HOST_ORIGIN, trace: "retain-on-failure" },
  webServer: [
    { command: "bun test/mock-llm.ts", port: 3199, env },
    // SIRPI_BIN runs the compiled binary instead (see `bun run smoke`).
    { command: process.env.SIRPI_BIN ?? "bun run build:client && bun src/server.ts", url: `${env.SIRPI_URL}/sirpi.js`, env },
    { command: "bun demo/server.ts", url: `${env.HOST_ORIGIN}/api/orders`, env },
  ],
});
