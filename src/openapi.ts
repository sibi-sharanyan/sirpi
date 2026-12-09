// Reads the host app's OpenAPI 3 spec (JSON or YAML, a file or a URL). Produces the endpoints mods may call with
// sirpi.call, and a compact description of them for the model. Reads (GET) are always callable; writes only when
// SIRPI_WRITES lists them.
import { z } from "zod";

export type Endpoint = { key: string; method: string; path: string; write: boolean; confirm: boolean; does: string };
export type AppApi = { endpoints: Endpoint[]; prompt: string };

const METHODS = ["get", "post", "put", "patch", "delete"] as const;
const ENDPOINT_BUDGET = 16_000; // Characters of endpoint descriptions sent with every chat message.
const TYPES_BUDGET = 8_000;

type Node = Record<string, any>;

const Spec = z.object({
  openapi: z.string().regex(/^3\./, "sirpi reads OpenAPI 3.x specs."),
  servers: z.array(z.object({ url: z.string(), variables: z.record(z.string(), z.object({ default: z.string() })).optional() })).optional(),
  paths: z.record(z.string(), z.record(z.string(), z.unknown())),
});

export async function loadSpecText(source: string): Promise<string> {
  if (!/^https?:\/\//i.test(source)) return Bun.file(source).text();
  let last = "";
  for (let attempt = 0; attempt < 15; attempt++) {
    // The app may still be starting.
    try {
      const res = await fetch(source);
      if (res.ok) return await res.text();
      last = `HTTP ${res.status}`;
    } catch (e) {
      last = (e as Error).message;
    }
    await Bun.sleep(2000);
  }
  throw new Error(`Couldn't fetch SIRPI_OPENAPI from ${source}: ${last}`);
}

export function parseSpec(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return Bun.YAML.parse(text);
  }
}

/** The endpoint keys a mod's JS calls, e.g. "POST /api/orders/{id}/status". Only plain string literals count. */
export const callKeys = (js: string) => [...js.matchAll(/\bsirpi\s*\.\s*call\s*\(\s*(["'`])([^"'`$\\]*)\1/g)].map((m) => m[2]!);

/** What a mod can change, in plain words, for the preview card and My customizations. */
export function modWrites(js: string, api: AppApi | null) {
  if (!api || !js) return [];
  const keys = new Set(callKeys(js));
  return [...new Set(api.endpoints.filter((e) => e.write && keys.has(e.key)).map((e) => e.does))];
}

export function buildApi(raw: unknown, writes: string[], hostOrigin: string): AppApi {
  if ((raw as Node)?.swagger) throw new Error("SIRPI_OPENAPI is a Swagger 2 spec. sirpi reads OpenAPI 3; convert it first (for example with swagger2openapi).");
  const parsed = Spec.safeParse(raw);
  if (!parsed.success) throw new Error(`SIRPI_OPENAPI isn't a valid OpenAPI 3 spec: ${z.prettifyError(parsed.error)}`);
  const doc = raw as Node;
  const spec = parsed.data;

  const lookup = (ref: string): Node => {
    if (!ref.startsWith("#/")) return {};
    let node: unknown = doc;
    for (const part of ref.slice(2).split("/")) node = (node as Node)?.[part.replace(/~1/g, "/").replace(/~0/g, "~")];
    return (node as Node) ?? {};
  };
  const resolve = (node: unknown): Node => {
    let n = node as Node;
    for (let i = 0; n?.$ref && i < 10; i++) n = lookup(n.$ref);
    return n ?? {};
  };

  // Paths in the spec are relative to the first server's URL. Calls always go to the app's own origin.
  let base = "";
  const server = spec.servers?.[0];
  if (server) {
    const url = new URL(server.url.replace(/\{(\w+)\}/g, (_, v) => server.variables?.[v]?.default ?? ""), hostOrigin);
    if (url.origin !== hostOrigin)
      console.warn(`sirpi: the spec's server is ${url.origin}, not HOST_ORIGIN. Calls go to ${hostOrigin}${url.pathname.replace(/\/$/, "")}.`);
    base = url.pathname.replace(/\/$/, "");
  }

  const types = new Set<string>();
  const shape = (schema: unknown, depth = 0): string => {
    const s = schema as Node;
    if (!s || typeof s !== "object" || depth > 6) return "unknown";
    if (s.$ref) {
      const name = String(s.$ref).match(/^#\/components\/schemas\/([^/]+)$/)?.[1];
      if (name) return types.add(name), name;
      return shape(lookup(s.$ref), depth + 1);
    }
    const nullable = s.nullable === true || (Array.isArray(s.type) && s.type.includes("null"));
    const t = render(s, depth);
    return nullable && t !== "null" ? `${t} | null` : t;
  };
  const wrap = (t: string) => (/[|&]/.test(t) && !/^\{.*\}$/.test(t) ? `(${t})` : t);
  const render = (s: Node, depth: number): string => {
    if (Array.isArray(s.enum)) return s.enum.slice(0, 12).map((v: unknown) => JSON.stringify(v)).join(" | ") + (s.enum.length > 12 ? " | …" : "");
    if (s.const !== undefined) return JSON.stringify(s.const);
    for (const [k, sep] of [["oneOf", " | "], ["anyOf", " | "], ["allOf", " & "]] as const)
      if (Array.isArray(s[k])) return s[k].map((x: unknown) => wrap(shape(x, depth + 1))).join(sep);
    const many = Array.isArray(s.type) ? s.type.filter((t: string) => t !== "null") : [];
    if (many.length > 1) return many.map((t: string) => render({ ...s, type: t }, depth)).join(" | ");
    const type = Array.isArray(s.type) ? many[0] : s.type;
    if (type === "array" || s.items) return `${wrap(shape(s.items, depth + 1))}[]`;
    if (type === "object" || s.properties || s.additionalProperties) {
      const props = Object.entries((s.properties ?? {}) as Node);
      if (!props.length && s.additionalProperties && typeof s.additionalProperties === "object")
        return `Record<string, ${shape(s.additionalProperties, depth + 1)}>`;
      if (!props.length || depth > 4) return "object";
      const required = new Set<string>(s.required ?? []);
      const fields = props.slice(0, 30).map(([k, v]) => `${k}${required.has(k) ? "" : "?"}: ${shape(v, depth + 1)}${note(v)}`);
      return `{ ${fields.join(", ")}${props.length > 30 ? ", …" : ""} }`;
    }
    return type ? (s.format ? `${type} (${s.format})` : String(type)) : "unknown";
  };
  const note = (v: unknown) => {
    const d = (v as Node)?.description;
    return typeof d === "string" && d.trim() ? ` /* ${d.trim().replace(/\s+/g, " ").replace(/\*\//g, "").slice(0, 80)} */` : "";
  };
  const jsonOf = (content: unknown) => {
    const c = (content ?? {}) as Node;
    const type = Object.keys(c).find((t) => /^application\/([\w.-]+\+)?json\b/i.test(t));
    return type ? { schema: c[type]?.schema } : null;
  };

  const wanted = new Map(writes.map((w) => [w.trim(), false]));
  const allowed = (...names: (string | undefined)[]) => {
    let hit = false;
    for (const n of names) if (n && wanted.has(n)) wanted.set(n, true), (hit = true);
    return hit;
  };

  const endpoints: Endpoint[] = [];
  const blocks: { write: boolean; text: string; types: string[] }[] = [];
  for (const [p, rawItem] of Object.entries(spec.paths)) {
    const item = resolve(rawItem);
    for (const m of METHODS) {
      const op = resolve(item[m]);
      if (!item[m] || op.deprecated) continue;
      const method = m.toUpperCase();
      const path = base + p;
      const key = `${method} ${path}`;
      const write = method !== "GET";
      if (write && !allowed(op.operationId, key, `${method} ${p}`)) continue;

      const requestBody = op.requestBody ? resolve(op.requestBody) : null;
      const body = requestBody && jsonOf(requestBody.content);
      if (requestBody && !body) {
        if (write) throw new Error(`SIRPI_WRITES lists ${key}, but it doesn't take JSON. sirpi.call only sends JSON.`);
        continue;
      }
      const does = String(op.summary || String(op.description ?? "").split(/(?<=\.)\s/)[0] || key).trim().slice(0, 200);
      endpoints.push({ key, method, path, write, confirm: method === "DELETE", does });

      types.clear();
      const params = new Map<string, Node>();
      for (const prm of [...(item.parameters ?? []), ...(op.parameters ?? [])].map(resolve))
        if (prm.in === "path" || prm.in === "query") params.set(`${prm.in}:${prm.name}`, prm);
      const lines = [`${key}${write ? (method === "DELETE" ? " (changes data; asks the user every time)" : " (changes data)") : ""}: ${does}`];
      const detail = String(op.description ?? "").trim().replace(/\s+/g, " ");
      if (detail && detail !== does) lines.push(`  ${detail.slice(0, 240)}`);
      if (params.size)
        lines.push(`  params: ${[...params.values()].map((x) => `${x.name}${x.in === "path" || x.required ? "" : "?"}: ${shape(x.schema)}${note(x)}`).join(", ")}`);
      if (body) lines.push(`  body: ${shape(body.schema)}`);
      const responses = (op.responses ?? {}) as Node;
      const code = Object.keys(responses).sort().find((c) => c.startsWith("2")) ?? (responses.default ? "default" : undefined);
      const ok = code ? jsonOf(resolve(responses[code]).content) : null;
      lines.push(`  returns: ${ok ? shape(ok.schema) : "nothing"}`);
      blocks.push({ write, text: lines.join("\n"), types: [...types] });
    }
  }
  const missing = [...wanted].filter(([, hit]) => !hit).map(([w]) => w);
  if (missing.length) throw new Error(`SIRPI_WRITES lists ${missing.join(", ")}, which ${missing.length > 1 ? "aren't operations" : "isn't an operation"} in the spec. Use an operationId or "METHOD /path".`);

  // Writes always fit; reads fill the rest of the budget in spec order.
  let used = blocks.filter((b) => b.write).reduce((n, b) => n + b.text.length, 0);
  const shown = blocks.filter((b) => b.write || ((used += b.text.length) <= ENDPOINT_BUDGET));
  const hidden = blocks.length - shown.length;

  // Shared schemas, once each, including the ones they refer to.
  const named = new Set(shown.flatMap((b) => b.types));
  const defs: string[] = [];
  let typesLength = 0;
  for (const name of named) {
    types.clear();
    const def = `${name} = ${shape(lookup(`#/components/schemas/${name}`), 1)}`;
    if ((typesLength += def.length) > TYPES_BUDGET) break;
    defs.push(def);
    for (const t of types) named.add(t);
  }

  const about = String(doc.info?.description ?? "").trim().replace(/\s+/g, " ").slice(0, 300);
  const prompt = [
    about,
    ...shown.map((b) => b.text),
    hidden ? `(${hidden} more read-only endpoints aren't shown.)` : "",
    defs.length ? `\nTypes:\n${defs.join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  return { endpoints, prompt };
}

export async function loadApi(source: string, writes: string[], hostOrigin: string) {
  return buildApi(parseSpec(await loadSpecText(source)), writes, hostOrigin);
}
