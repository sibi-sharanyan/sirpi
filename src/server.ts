import { Database } from "bun:sqlite";
import { z } from "zod";
import { runAgent, type AgentInput } from "./agent";
import { checkMod, compileMods, refusal, verifyUser, type Problem } from "./checks";
import { loadApi, modWrites } from "./openapi";
// Built by `bun run build:client`; embedded into the binary by `bun build --compile`.
import runtimeJs from "../dist/sirpi.js" with { type: "text" };

const env = process.env;
for (const key of ["SIRPI_SECRET", "HOST_ORIGIN", "LLM_BASE_URL", "LLM_MODEL"])
  if (!env[key]) throw new Error(`Missing env var ${key}. See README.md.`);

const SECRET = env.SIRPI_SECRET!;
const HOST_ORIGIN = env.HOST_ORIGIN!.replace(/\/$/, "");
const JS_ON = env.SIRPI_JS === "on";
const LLM = { baseUrl: env.LLM_BASE_URL!, apiKey: env.LLM_API_KEY, model: env.LLM_MODEL! };
const WRITES = (env.SIRPI_WRITES ?? "").split(",").map((w) => w.trim()).filter(Boolean);
if (WRITES.length && !env.SIRPI_OPENAPI) throw new Error("SIRPI_WRITES needs SIRPI_OPENAPI. See README.md.");
const API = env.SIRPI_OPENAPI ? await loadApi(env.SIRPI_OPENAPI, WRITES, HOST_ORIGIN) : null;
const opts = { jsOn: JS_ON, hostOrigin: HOST_ORIGIN, api: API };
const WEBHOOK = env.SIRPI_REQUESTS_WEBHOOK;
if (WEBHOOK && !URL.canParse(WEBHOOK)) throw new Error("SIRPI_REQUESTS_WEBHOOK must be a URL. See README.md.");
// Recorded calls the spec already describes aren't worth sending again.
const specified = new Set(API?.endpoints.map((e) => e.key.replace(/\{[^}]+\}/g, ":id")));

const db = new Database(env.SIRPI_DB ?? "sirpi.db", { create: true, strict: true });
db.run("PRAGMA busy_timeout = 5000");
db.run("PRAGMA journal_mode = WAL");
db.run(`CREATE TABLE IF NOT EXISTS mods (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, css TEXT NOT NULL, js TEXT NOT NULL, summary TEXT NOT NULL,
  prompt TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ok', error TEXT, created_at INTEGER NOT NULL)`);
db.run("CREATE INDEX IF NOT EXISTS mods_user ON mods (user_id, created_at)");
db.run(`CREATE TABLE IF NOT EXISTS feature_requests (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, details TEXT NOT NULL, why TEXT NOT NULL,
  prompt TEXT NOT NULL, url TEXT, created_at INTEGER NOT NULL)`);

type Mod = { id: string; css: string; js: string; summary: string; prompt: string; status: string; error: string | null; created_at: number };
const withWrites = <T extends { js: string }>(m: T) => ({ ...m, writes: modWrites(m.js, API) });
const listMods = db.query<Mod, [string]>(
  "SELECT id, css, js, summary, prompt, status, error, created_at FROM mods WHERE user_id = ? ORDER BY created_at",
);
const getMod = db.query<Mod, [string, string]>("SELECT * FROM mods WHERE id = ? AND user_id = ?");
const insertMod = db.query(
  "INSERT INTO mods (id, user_id, css, js, summary, prompt, created_at) VALUES ($id, $user, $css, $js, $summary, $prompt, $now)",
);
const deleteMod = db.query("DELETE FROM mods WHERE id = ? AND user_id = ?");
const markBroken = db.query("UPDATE mods SET status = 'broken', error = ? WHERE id = ? AND user_id = ?");

type Preview = { user: string; css: string; js: string; summary: string; prompt: string; replaces?: string; at: number };
const previews = new Map<string, Preview>(); // In memory: previews are short-lived and fine to lose on restart.
const PREVIEW_TTL = 60 * 60_000;

// Feature requests the model offered, until the user sends one. Sent ones go to SQLite and the webhook.
type Offer = { user: string; title: string; details: string; why: string; prompt: string; url?: string; at: number };
const offers = new Map<string, Offer>();
const insertRequest = db.query(
  "INSERT INTO feature_requests (id, user_id, title, details, why, prompt, url, created_at) VALUES ($id, $user, $title, $details, $why, $prompt, $url, $now)",
);

function sendRequest(id: string, o: Offer) {
  insertRequest.run({ id, user: o.user, title: o.title, details: o.details, why: o.why, prompt: o.prompt, url: o.url ?? null, now: Date.now() });
  console.log(`Feature request from ${o.user}: ${o.title}`);
  if (!WEBHOOK) return;
  const text = `Feature request from ${o.user}: ${o.title}\n${o.details}\nThey asked: “${o.prompt}”${o.url ? ` on ${o.url}` : ""}`;
  const request = { id, user: o.user, title: o.title, details: o.details, why: o.why, prompt: o.prompt, url: o.url };
  fetch(WEBHOOK, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, request }), signal: AbortSignal.timeout(10_000) })
    .then((r) => r.ok || console.warn(`SIRPI_REQUESTS_WEBHOOK answered ${r.status}`))
    .catch((e) => console.warn(`SIRPI_REQUESTS_WEBHOOK failed: ${e.message}`));
}

const cors = {
  "access-control-allow-origin": HOST_ORIGIN,
  "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
  "access-control-allow-headers": "content-type",
  vary: "origin",
};
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: cors });
const script = (body: string, cache = "no-store") =>
  new Response(body, { headers: { ...cors, "content-type": "text/javascript; charset=utf-8", "cache-control": cache } });

/** Wraps a user-scoped handler: rejects requests whose ?user=&hash= don't match. */
const authed =
  (handler: (req: Bun.BunRequest, user: string) => Response | Promise<Response>) => async (req: Bun.BunRequest) => {
    const q = new URL(req.url).searchParams;
    const user = q.get("user");
    if (!verifyUser(SECRET, user, q.get("hash"))) return json({ error: "Invalid user or hash." }, 401);
    try {
      return await handler(req, user!);
    } catch (e) {
      if (e instanceof z.ZodError) return json({ error: z.prettifyError(e) }, 400);
      if (e instanceof SyntaxError) return json({ error: "Invalid JSON body." }, 400);
      throw e;
    }
  };

const ChatBody = z.object({
  prompt: z.string().min(1).max(2000),
  selector: z.string().max(500).optional(),
  snapshot: z.string().max(8000).optional(),
  apis: z.string().max(6000).optional(),
  url: z.string().max(2000).optional(),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(4000) })).max(10).optional(),
  fix: z.string().optional(),
});

const server = Bun.serve({
  port: Number(env.PORT ?? 3000),
  idleTimeout: 120, // LLM calls can be slow.
  routes: {
    "/sirpi.js": () => script(runtimeJs, "public, max-age=300"),

    // With SIRPI_JS off, stored JS mods stop running too: it's the kill switch.
    "/u.js": { GET: authed((_, user) => script(JS_ON ? compileMods(listMods.all(user)) : "")) },

    "/preview/:file": {
      GET: authed((req, user) => {
        const id = (req.params.file ?? "").replace(/\.js$/, "");
        const p = previews.get(id);
        if (!p || p.user !== user || !JS_ON) return script("");
        return script(compileMods([{ id, js: p.js }]));
      }),
    },

    "/mods": {
      GET: authed((_, user) => json(listMods.all(user).map(withWrites))),
      // Keep a preview.
      POST: authed(async (req, user) => {
        const { id } = z.object({ id: z.string() }).parse(await req.json());
        const p = previews.get(id);
        if (!p || p.user !== user) return json({ error: "That preview expired. Ask again." }, 404);
        const problem = checkMod(p, opts); // Re-check: config may have changed since the preview.
        if (problem) {
          console.warn(`sirpi refused a change for ${user}: ${problem.detail}`);
          return json({ error: refusal(problem) }, 422);
        }
        const replaces = p.replaces;
        db.transaction(() => {
          if (replaces) deleteMod.run(replaces, user);
          insertMod.run({ id, user, css: p.css, js: p.js, summary: p.summary, prompt: p.prompt, now: Date.now() });
        })();
        previews.delete(id);
        return json(withWrites(getMod.get(id, user)!));
      }),
    },

    "/mods/:id": {
      DELETE: authed((req, user) => {
        deleteMod.run(req.params.id ?? "", user);
        return json({ ok: true });
      }),
    },

    // The endpoints mods may call with sirpi.call, so the runtime can check calls and word its confirmations.
    "/endpoints": { GET: authed(() => json({ endpoints: API?.endpoints ?? [] })) },

    // The user chose to send a feature request the model offered.
    "/requests": {
      POST: authed(async (req, user) => {
        const { id } = z.object({ id: z.string() }).parse(await req.json());
        const o = offers.get(id);
        if (!o || o.user !== user) return json({ error: "That request expired. Ask again." }, 404);
        offers.delete(id);
        sendRequest(id, o);
        return json({ ok: true });
      }),
    },

    "/errors": {
      POST: authed(async (req, user) => {
        const { id, message } = z.object({ id: z.string(), message: z.string() }).parse(await req.json());
        markBroken.run(message.slice(0, 500), id, user);
        return json({ ok: true });
      }),
    },

    "/chat": {
      POST: authed(async (req, user) => {
        const body = ChatBody.parse(await req.json());
        const mods = listMods.all(user);
        const apis = body.apis?.split("\n").filter((l) => !specified.has(l.split(" ").slice(0, 2).join(" "))).join("\n");
        const input: AgentInput = { ...body, apis: apis || undefined, fix: undefined, mods };
        if (body.fix) {
          const m = getMod.get(body.fix, user);
          if (!m) return json({ error: "That customization no longer exists." }, 404);
          input.fix = { ...m, error: m.error ?? "unknown error" };
          input.mods = mods.filter((x) => x.id !== m.id);
        }
        let result;
        let problem = null as Problem | null; // The last check failure, to word the refusal for the user.
        try {
          result = await runAgent(LLM, input, { jsOn: JS_ON, check: (m) => (problem = checkMod(m, opts))?.detail ?? null, endpoints: API?.prompt });
        } catch (e) {
          console.warn(`sirpi's model request failed: ${(e as Error).message}`);
          return json({ error: "sirpi couldn't reach its model. Try again in a moment." }, 502);
        }
        // The user gets a plain reason; the rule that fired only goes to the log.
        if (result.kind === "error") {
          console.warn(`sirpi refused a change for ${user}: ${result.message}`);
          return json({ error: refusal(problem?.detail === result.message ? problem : null) }, 422);
        }
        if (result.kind === "reply") return json({ reply: result.text });
        const now = Date.now();
        for (const map of [previews, offers]) for (const [k, p] of map) if (now - p.at > PREVIEW_TTL) map.delete(k);
        const id = crypto.randomUUID();
        if (result.kind === "request") {
          const { why, title, details, instead } = result;
          offers.set(id, { user, why, title, details, prompt: body.prompt, url: body.url, at: now });
          return json({ request: { id, why, title, details, instead } });
        }
        const { summary, css, js } = result;
        previews.set(id, { user, summary, css, js, prompt: body.prompt, replaces: body.fix, at: now });
        return json({ preview: withWrites({ id, summary, css, js, replaces: body.fix }) });
      }),
    },
  },
  fetch: (req) =>
    req.method === "OPTIONS" ? new Response(null, { status: 204, headers: cors }) : json({ error: "Not found" }, 404),
  error: (e) => {
    console.error(e);
    return json({ error: "Internal error" }, 500);
  },
});

const apiNote = API ? `, API: ${API.endpoints.length} endpoints, ${API.endpoints.filter((e) => e.write).length} that change data` : "";
console.log(`sirpi listening on ${server.url} for ${HOST_ORIGIN} (JS mods ${JS_ON ? "on" : "off"}${apiNote})`);
