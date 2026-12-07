// Records the host app's recent same-origin JSON calls as shapes (keys and types, never values),
// so the agent can reuse existing endpoints.

export function shapeOf(v: unknown, depth = 0): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return v.length ? `${shapeOf(v[0], depth + 1)}[]` : "unknown[]";
  if (typeof v !== "object") return typeof v;
  if (depth > 3) return "object";
  const keys = Object.keys(v);
  const fields = keys.slice(0, 15).map((k) => `${k}: ${shapeOf((v as Record<string, unknown>)[k], depth + 1)}`);
  return `{${fields.join(", ")}${keys.length > 15 ? ", …" : ""}}`;
}

export type ApiCall = { method: string; path: string; request?: string; response: string };

const normalizePath = (p: string) => p.replace(/\/(\d+|[0-9a-f-]{16,})(?=\/|$)/gi, "/:id");

export function recordApis(win: { fetch: typeof fetch; location: { href: string; origin: string } }, store = new Map<string, ApiCall>()) {
  const original = win.fetch;
  win.fetch = async function (input: RequestInfo | URL, init?: RequestInit) {
    const res = await original.call(win, input, init);
    try {
      const url = new URL(input instanceof Request ? input.url : String(input), win.location.href);
      const type = res.headers.get("content-type") ?? "";
      const size = Number(res.headers.get("content-length") ?? 0);
      if (url.origin === win.location.origin && /^application\/([\w.-]+\+)?json\b/.test(type) && size < 1_000_000) {
        const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
        let request: string | undefined;
        if (typeof init?.body === "string") request = shapeOf(JSON.parse(init.body));
        res
          .clone()
          .json()
          .then((body) => {
            const path = normalizePath(url.pathname);
            const key = `${method} ${path}`;
            store.delete(key); // Re-insert so the map stays ordered by recency.
            store.set(key, { method, path, request, response: shapeOf(body) });
            if (store.size > 12) store.delete(store.keys().next().value!);
          })
          .catch(() => {});
      }
    } catch {}
    return res;
  } as typeof fetch;
  return store;
}

export const describeApis = (store: Map<string, ApiCall>) =>
  [...store.values()]
    .map((c) => `${c.method} ${c.path}${c.request ? ` body ${c.request}` : ""} → ${c.response}`)
    .join("\n");
