// Starts the real server as a subprocess against the mock LLM and exercises the HTTP API.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { signUser } from "../src/checks";
import { startMockLLM } from "./mock-llm";

const HOST = "http://localhost:4999";
const mock = startMockLLM(0);
const procs: Bun.Subprocess[] = [];

async function startSirpi(port: number, js: "on" | "off") {
  const proc = Bun.spawn(["bun", "src/server.ts"], {
    env: { ...process.env, PORT: String(port), SIRPI_SECRET: "test", HOST_ORIGIN: HOST, SIRPI_JS: js, SIRPI_DB: ":memory:", LLM_BASE_URL: `${mock.url}v1`, LLM_MODEL: "mock" },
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
  [on, off] = await Promise.all([startSirpi(4801, "on"), startSirpi(4802, "off")]);
});
afterAll(() => {
  procs.forEach((p) => p.kill());
  mock.stop();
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

  test("rejected mods come back as a clear 422", async () => {
    const res = await post(on, "/chat", "alice", { prompt: "add a background image", selector: ".x" });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toContain("url(");
  });

  test("with SIRPI_JS off, JS mods are refused but CSS works", async () => {
    const js = await post(off, "/chat", "alice", { prompt: "export this to csv" });
    expect(js.status).toBe(422);
    expect((await js.json()).error).toContain("only allows style");
    const css = await (await post(off, "/chat", "alice", { prompt: "hide this", selector: ".a" })).json();
    expect(css.preview.css).toContain("display: none");
  });

  test("invalid bodies get a 400", async () => {
    expect((await post(on, "/chat", "alice", { prompt: "" })).status).toBe(400);
    const bad = await fetch(`${on}/chat?${q("alice")}`, { method: "POST", body: "{nope" });
    expect(bad.status).toBe(400);
  });
});
