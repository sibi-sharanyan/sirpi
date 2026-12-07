import { describe, expect, test } from "bun:test";
import { describeApis, recordApis, shapeOf } from "../src/client/apis";

describe("shapeOf", () => {
  test("keeps keys and types, never values", () => {
    const shape = shapeOf({ orders: [{ id: 1048, cafe: "Little Owl", paid: true, note: null }], total: 2 });
    expect(shape).toBe("{orders: {id: number, cafe: string, paid: boolean, note: null}[], total: number}");
    expect(shape).not.toContain("Little Owl");
    expect(shape).not.toContain("1048");
  });
  test("handles empty arrays, primitives and deep nesting", () => {
    expect(shapeOf([])).toBe("unknown[]");
    expect(shapeOf("x")).toBe("string");
    expect(shapeOf({ a: { b: { c: { d: { e: 1 } } } } })).toBe("{a: {b: {c: {d: object}}}}");
  });
});

function fakeWindow(routes: Record<string, () => Response>) {
  const win = {
    location: { href: "https://app.test/orders", origin: "https://app.test" },
    fetch: (async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "https://app.test");
      return (routes[url.origin + url.pathname] ?? (() => new Response("nope", { status: 404 })))();
    }) as typeof fetch,
  };
  return win;
}
const tick = () => new Promise((r) => setTimeout(r, 5));

describe("recordApis", () => {
  test("records same-origin JSON calls with method, normalized path and shapes", async () => {
    const win = fakeWindow({
      "https://app.test/api/orders/1048": () => Response.json({ id: 1048, status: "Shipped" }),
      "https://app.test/api/orders": () => Response.json({ ok: true }),
    });
    const store = recordApis(win);
    const res = await win.fetch("/api/orders/1048");
    expect(await res.json()).toEqual({ id: 1048, status: "Shipped" }); // The host still gets its body.
    await win.fetch("/api/orders", { method: "post", body: JSON.stringify({ cafe: "x", kg: 3 }) });
    await tick();
    expect(describeApis(store)).toBe(
      "GET /api/orders/:id → {id: number, status: string}\nPOST /api/orders body {cafe: string, kg: number} → {ok: boolean}",
    );
  });

  test("ignores other origins and non-JSON responses", async () => {
    const win = fakeWindow({
      "https://cdn.other/data.json": () => Response.json({ a: 1 }),
      "https://app.test/page": () => new Response("<html>", { headers: { "content-type": "text/html" } }),
      "https://app.test/feed": () => new Response('{"a":1}\n', { headers: { "content-type": "application/x-ndjson" } }),
      "https://app.test/big": () => new Response("{}", { headers: { "content-type": "application/json", "content-length": "5000000" } }),
    });
    const store = recordApis(win);
    await win.fetch("https://cdn.other/data.json");
    await win.fetch("/page");
    await win.fetch("/feed");
    await win.fetch("/big");
    await tick();
    expect(store.size).toBe(0);
  });

  test("keeps only the 12 most recent endpoints", async () => {
    const routes: Record<string, () => Response> = {};
    for (let i = 0; i < 15; i++) routes[`https://app.test/api/r${i}`] = () => Response.json({ i });
    const win = fakeWindow(routes);
    const store = recordApis(win);
    for (let i = 0; i < 15; i++) await win.fetch(`/api/r${i}`);
    await tick();
    expect(store.size).toBe(12);
    expect([...store.keys()][0]).toBe("GET /api/r3");
  });
});
