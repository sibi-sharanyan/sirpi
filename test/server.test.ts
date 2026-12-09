// Starts the real server as a subprocess against the mock LLM and exercises the HTTP API.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { signUser } from "../src/checks";
import { startMockLLM } from "./mock-llm";

const HOST = "http://localhost:4999";
const mock = startMockLLM(0);
const hooks: { text: string; request: Record<string, string> }[] = [];
const webhook = Bun.serve({ port: 0, fetch: async (req) => (hooks.push(await req.json()), new Response("ok")) });
const procs: Bun.Subprocess[] = [];
const DB = `/tmp/sirpi-test-${process.pid}.db`; // Shared by the JS-on and JS-off servers.

const SPEC = { SIRPI_OPENAPI: "demo/openapi.yaml", SIRPI_WRITES: "setOrderStatus, cancelOrder", SIRPI_REQUESTS_WEBHOOK: webhook.url.href };
const sirpiEnv = (port: number, js: "on" | "off", extra: Record<string, string> = {}) => ({
  ...process.env, PORT: String(port), SIRPI_SECRET: "test", HOST_ORIGIN: HOST, SIRPI_JS: js, SIRPI_DB: DB, LLM_BASE_URL: `${mock.url}v1`, LLM_MODEL: "mock", ...extra,
});

async function startSirpi(port: number, js: "on" | "off", extra: Record<string, string> = {}) {
  const proc = Bun.spawn(["bun", "src/server.ts"], {
    env: sirpiEnv(port, js, extra),
    stdout: "pipe",
    stderr: "inherit",
  });
  procs.push(proc);
  for (let i = 0; i < 50; i++) {
    if (await fetch(`http://localhost:${port}/sirpi.js`).then((r) => r.ok, () => false)) return `http://localhost:${port}`;
    await Bun.sleep(100);
  }
  throw new Error("server did not start");
}

let on = "";
let off = "";
const q = (user: string) => `user=${user}&hash=${signUser("test", user)}`;
const post = (base: string, path: string, user: string, body: unknown) =>
  fetch(`${base}${path}?${q(user)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

beforeAll(async () => {
  on = await startSirpi(4801, "on", SPEC);
  off = await startSirpi(4802, "off");
}, 15_000);
afterAll(async () => {
  procs.forEach((p) => p.kill());
  mock.stop();
  webhook.stop();
  for (const suffix of ["", "-wal", "-shm"]) await Bun.file(DB + suffix).delete().catch(() => {});
});

describe("server", () => {
  test("serves the runtime", async () => {
    const res = await fetch(`${on}/sirpi.js`);
    expect(res.headers.get("content-type")).toContain("javascript");
    expect(await res.text()).toContain("__sirpi");
  });

  test("rejects a bad hash with 401 on every user route", async () => {
    for (const [method, path] of [["GET", "/mods"], ["GET", "/u.js"], ["POST", "/chat"], ["POST", "/mods"], ["DELETE", "/mods/x"], ["POST", "/errors"]] as const) {
      const res = await fetch(`${on}${path}?user=alice&hash=${signUser("wrong", "alice")}`, { method });
      expect(res.status).toBe(401);
    }
  });

  test("CORS is limited to HOST_ORIGIN", async () => {
    const res = await fetch(`${on}/chat`, { method: "OPTIONS" });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(HOST);
  });

  test("chat → preview → keep → listed, compiled into /u.js, removable", async () => {
    const chat = await (await post(on, "/chat", "alice", { prompt: "export this to csv", selector: "table.orders" })).json();
    expect(chat.preview.js).toContain("sirpi.on");
    const preview = await (await fetch(`${on}/preview/${chat.preview.id}.js?${q("alice")}`)).text();
    expect(preview).toContain(`__sirpi.mod("${chat.preview.id}"`);
    expect(await (await fetch(`${on}/preview/${chat.preview.id}.js?${q("bob")}`)).text()).toBe(""); // Not bob's.

    const kept = await (await post(on, "/mods", "alice", { id: chat.preview.id })).json();
    expect(kept).toMatchObject({ id: chat.preview.id, status: "ok", prompt: "export this to csv" });
    expect((await (await fetch(`${on}/mods?${q("alice")}`)).json()).map((m: { id: string }) => m.id)).toEqual([kept.id]);
    expect(await (await fetch(`${on}/mods?${q("bob")}`)).json()).toEqual([]);

    const uJs = await (await fetch(`${on}/u.js?${q("alice")}`)).text();
    expect(uJs).toContain(`try { __sirpi.mod("${kept.id}"`);
    expect(await (await fetch(`${on}/u.js?${q("bob")}`)).text()).toBe("");

    await fetch(`${on}/mods/${kept.id}?${q("alice")}`, { method: "DELETE" });
    expect(await (await fetch(`${on}/mods?${q("alice")}`)).json()).toEqual([]);
  });

  test("errors mark a mod broken, and a fix replaces it", async () => {
    const chat = await (await post(on, "/chat", "carol", { prompt: "add a ghost badge" })).json();
    await post(on, "/mods", "carol", { id: chat.preview.id });
    await post(on, "/errors", "carol", { id: chat.preview.id, message: "Nothing matches" });
    const [broken] = await (await fetch(`${on}/mods?${q("carol")}`)).json();
    expect(broken).toMatchObject({ status: "broken", error: "Nothing matches" });

    const fix = await (await post(on, "/chat", "carol", { prompt: "Fix it", fix: broken.id })).json();
    expect(fix.preview.replaces).toBe(broken.id);
    await post(on, "/mods", "carol", { id: fix.preview.id });
    const mods = await (await fetch(`${on}/mods?${q("carol")}`)).json();
    expect(mods).toHaveLength(1);
    expect(mods[0]).toMatchObject({ id: fix.preview.id, status: "ok" });
  });

  test("rejected mods come back as a 422 with a friendly line, not the rule", async () => {
    const res = await post(on, "/chat", "alice", { prompt: "add a background image", selector: ".x" });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe("Changes here have a few limits that keep your data safe. Try asking for something a little different.");
  });

  test("with SIRPI_JS off, JS mods are refused but CSS works", async () => {
    const js = await post(off, "/chat", "alice", { prompt: "export this to csv" });
    expect(js.status).toBe(422);
    expect((await js.json()).error).toContain("only lets you change how things look");
    const css = await (await post(off, "/chat", "alice", { prompt: "hide this", selector: ".a" })).json();
    expect(css.preview.css).toContain("display: none");
  });

  test("turning SIRPI_JS off stops stored JS mods from being served", async () => {
    const chat = await (await post(on, "/chat", "dave", { prompt: "export this to csv", selector: "table" })).json();
    await post(on, "/mods", "dave", { id: chat.preview.id });
    expect(await (await fetch(`${on}/u.js?${q("dave")}`)).text()).toContain("__sirpi.mod");
    expect(await (await fetch(`${off}/u.js?${q("dave")}`)).text()).toBe("");
  });

  test("lists the endpoints mods may call: reads, plus only the writes SIRPI_WRITES allows", async () => {
    const { endpoints } = await (await fetch(`${on}/endpoints?${q("alice")}`)).json();
    const writes = endpoints.filter((e: { write: boolean }) => e.write).map((e: { key: string; confirm: boolean }) => [e.key, e.confirm]);
    expect(writes).toEqual([["DELETE /api/orders/{id}", true], ["POST /api/orders/{id}/status", false]]);
    expect(endpoints.map((e: { key: string }) => e.key)).toContain("GET /api/invoices");
    expect(endpoints.map((e: { key: string }) => e.key)).not.toContain("POST /api/invoices/{id}/paid");
    expect(await (await fetch(`${off}/endpoints?${q("alice")}`)).json()).toEqual({ endpoints: [] });
  });

  test("previews and kept mods say what they can change", async () => {
    const chat = await (await post(on, "/chat", "erin", { prompt: "add a mark shipped button to each order" })).json();
    expect(chat.preview.writes).toEqual(["Moves an order to a new status."]);
    const kept = await (await post(on, "/mods", "erin", { id: chat.preview.id })).json();
    expect(kept.writes).toEqual(["Moves an order to a new status."]);
    const [listed] = await (await fetch(`${on}/mods?${q("erin")}`)).json();
    expect(listed.writes).toEqual(["Moves an order to a new status."]);
  });

  test("a mod calling an endpoint that isn't allowed is refused", async () => {
    const res = await post(on, "/chat", "erin", { prompt: "add a button that marks invoices paid" });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe("Changes here have a few limits that keep your data safe. Try asking for something a little different.");
  });

  test("a typo in SIRPI_WRITES stops the server at startup", async () => {
    const proc = Bun.spawn(["bun", "src/server.ts"], { env: sirpiEnv(4803, "on", { ...SPEC, SIRPI_WRITES: "setOrderStatsu" }), stdout: "pipe", stderr: "pipe" });
    expect(await proc.exited).not.toBe(0);
    expect(await new Response(proc.stderr).text()).toContain("SIRPI_WRITES lists setOrderStatsu, which isn't an operation in the spec.");
  });

  test("a request sirpi can't build is offered as a feature request; sending it stores it and calls the webhook", async () => {
    const chat = await (await post(on, "/chat", "frank", { prompt: "post overdue invoices to slack every monday", url: "/invoices" })).json();
    expect(chat.request).toMatchObject({ title: "Post overdue invoices to Slack every Monday", instead: "Put overdue invoices at the top in red" });
    expect(chat.preview).toBeUndefined();

    expect((await post(on, "/requests", "mallory", { id: chat.request.id })).status).toBe(404); // Not theirs.
    expect((await post(on, "/requests", "frank", { id: chat.request.id })).status).toBe(200);
    expect((await post(on, "/requests", "frank", { id: chat.request.id })).status).toBe(404); // Sent once.

    const { Database } = await import("bun:sqlite");
    const rows = new Database(DB, { readonly: true }).query("SELECT user_id, title, prompt, url FROM feature_requests").all();
    expect(rows).toEqual([{ user_id: "frank", title: "Post overdue invoices to Slack every Monday", prompt: "post overdue invoices to slack every monday", url: "/invoices" }]);
    for (let i = 0; i < 20 && !hooks.length; i++) await Bun.sleep(50);
    expect(hooks[0]!.text).toStartWith("Feature request from frank: Post overdue invoices to Slack every Monday\n");
    expect(hooks[0]!.request).toMatchObject({ user: "frank", url: "/invoices" });
  });

  test("invalid bodies get a 400", async () => {
    expect((await post(on, "/chat", "alice", { prompt: "" })).status).toBe(400);
    const bad = await fetch(`${on}/chat?${q("alice")}`, { method: "POST", body: "{nope" });
    expect(bad.status).toBe(400);
  });
});
