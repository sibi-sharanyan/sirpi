// One command for the demo: sirpi + the demo host app, plus the mock LLM when no real one is configured.
// Run via `bun run demo` (which builds the client first).
import { startMockLLM } from "../test/mock-llm";

const env = process.env;
env.PORT ??= "3000";
env.SIRPI_SECRET ??= "dev-secret";
env.SIRPI_JS ??= "on";
env.SIRPI_URL ??= `http://localhost:${env.PORT}`;
env.HOST_ORIGIN ??= `http://localhost:${env.DEMO_PORT ?? 4000}`;
// The demo app's API spec, with three of its four writes allowed. Marking invoices paid stays off.
if (!env.SIRPI_OPENAPI) {
  env.SIRPI_OPENAPI = `${import.meta.dir}/openapi.yaml`;
  env.SIRPI_WRITES ??= "setOrderStatus,sendInvoiceReminder,cancelOrder";
}
if (!env.LLM_BASE_URL) {
  const mock = startMockLLM(Number(env.MOCK_PORT ?? 3999));
  env.LLM_BASE_URL = `${mock.url}v1`;
  env.LLM_MODEL = "mock";
  console.log(`No LLM_BASE_URL set: using the mock LLM at ${env.LLM_BASE_URL}`);
}
// Imported after the env is set: both modules read it at load time.
await import("../src/server");
const { startDemo } = await import("./server");
const demo = startDemo(Number(env.DEMO_PORT ?? 4000));
console.log(`\nDemo: ${demo.url}  (as Bob: ${demo.url}?as=bob, strict CSP: ${demo.url}?csp=strict)`);
