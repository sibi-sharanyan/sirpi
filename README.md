<img src="docs/logo.svg" width="72" alt="sirpi logo: a stone split along a line of drill holes">

# sirpi

Let each user of your web app reshape it for themselves: they point at part of the page, say what they want, and keep the change.

[![Watch the 52-second demo: a user moves overdue invoices to the top of an app, just for herself](docs/sirpi-demo-poster.jpg)](docs/sirpi-demo.mp4)

▶ [Watch the 52-second demo](docs/sirpi-demo.mp4)

![sirpi previewing an "Export CSV" button on the demo dashboard](docs/panel-light.png)

| Dark mode | Picking an element | My customizations |
| --- | --- | --- |
| ![](docs/panel-dark.png) | ![](docs/picker-light.png) | ![](docs/mine-light.png) |

You add one `<script>` tag. Each end user gets a small chat bubble. They say "hide this", "make this table denser" or "add a button that exports this table to CSV". An LLM turns that into a **mod** (CSS and, if you allow it, JS). The user previews it, then keeps or undoes it. Kept mods are saved for that user only and applied on every page load.

Self-hosted, one binary, SQLite, any OpenAI-compatible model.

## Quickstart (2 minutes)

You need [Bun](https://bun.sh) 1.4+.

### 1. Try the demo

```sh
bun install
bun run demo
```

Open http://localhost:4000. That's Halden, a made-up coffee roaster's wholesale app (overview, orders, invoices, inventory, customers, all on mock JSON APIs) with sirpi embedded. Without `LLM_BASE_URL` the demo uses a built-in mock model that understands "hide this", "make this table denser" and "add a button that exports this table to CSV". Switch user with `?as=bob`, and try a strict CSP with `?csp=strict`. To use a real model, set the `LLM_*` variables below before `bun run demo`.

### 2. Run it for your app

```sh
export SIRPI_SECRET=$(openssl rand -hex 32)       # shared with your backend
export HOST_ORIGIN=https://app.example.com        # your app's origin
export LLM_BASE_URL=https://api.openai.com/v1     # any OpenAI-compatible endpoint
export LLM_API_KEY=sk-...
export LLM_MODEL=gpt-4.1-mini
export SIRPI_JS=on                                # optional: allow JS mods

bun run start                                     # or: bun run compile && ./dist/sirpi
```

Or with Docker:

```sh
docker build -t sirpi .
docker run -p 3000:3000 -v sirpi-data:/data -e SIRPI_SECRET -e HOST_ORIGIN -e LLM_BASE_URL -e LLM_API_KEY -e LLM_MODEL sirpi
```

| Variable | Required | Default | What it does |
| --- | --- | --- | --- |
| `SIRPI_SECRET` | yes | | Secret for the per-user HMAC. Your backend uses the same one. |
| `HOST_ORIGIN` | yes | | Your app's origin. CORS is limited to it, and it's the only absolute URL JS mods may use. |
| `LLM_BASE_URL` | yes | | OpenAI-compatible base URL (`.../v1`). |
| `LLM_MODEL` | yes | | Model name. It must support tool calls. |
| `LLM_API_KEY` | no | | Sent as a Bearer token. |
| `SIRPI_JS` | no | off | `on` allows JS mods. Off means CSS-only, and stored JS mods stop being served. |
| `PORT` | no | `3000` | |
| `SIRPI_DB` | no | `sirpi.db` | SQLite file path. |

### 3. Embed it

Put this in `<head>`, before your own scripts, as a normal (not `async`/`defer`/module) script:

```html
<script src="https://sirpi.example.com/sirpi.js" data-user="u_123" data-hash="HMAC_OF_u_123"></script>
```

### 4. Compute the hash on your backend

`hash = hex(HMAC-SHA256(SIRPI_SECRET, userId))`. This is the same scheme Intercom uses: it proves the user id came from your server without sirpi needing your auth.

```js
// Node / Bun
import { createHmac } from "node:crypto";
const hash = createHmac("sha256", process.env.SIRPI_SECRET).update(user.id).digest("hex");
```

```python
# Python
import hmac, hashlib, os
hash = hmac.new(os.environ["SIRPI_SECRET"].encode(), user_id.encode(), hashlib.sha256).hexdigest()
```

If your CSP is strict, add the sirpi origin to `script-src` and `connect-src`. No `unsafe-eval` or `unsafe-inline` is needed.

## How it works

- **Instant CSS.** The script applies the user's cached CSS from `localStorage` synchronously in `<head>`, so hidden things never flash. Then it refreshes from the server. Styles go in a constructable stylesheet (`adoptedStyleSheets`), which works under strict CSP and doesn't fight framework re-renders.
- **JS without eval.** Kept JS mods are compiled server-side into one script, `GET /u.js`, with each mod in its own `try/catch`, and loaded with a normal `<script src>`. Previews load the same way from `/preview/:id.js`. Undo runs each mod's cleanup, so no reload is needed.
- **Context for the model.** The user's request, a small indexed snapshot of the picked element and its surroundings, a stable selector for it (via `@medv/finder`), the shapes of the app's recent same-origin JSON calls (keys and types, never values), the user's existing mods, and a few lines of chat history. The model answers with a `save_mod` tool call, validated with zod and retried once on failure.
- **Broken mods.** A runtime error, or a `sirpi.on` selector that matches nothing for 4 seconds, marks the mod as broken. The panel shows it with a **Fix** button that re-runs the model with the error.

## Mod JS API

A JS mod is the body of `function (sirpi) { ... }`. It may `return` a cleanup function.

```js
// Runs for every current and future match, so it survives re-renders and SPA navigation.
// Return a cleanup; it runs when the element leaves the page or the mod is undone.
sirpi.on(selector, (el) => cleanup?)            // returns off()

// Runs while location.pathname matches: "/orders", "/orders/:id", "/admin/*".
sirpi.route(pattern, (params) => cleanup?)      // returns off()

// fetch() limited to the app's own origin, with the user's session cookies.
sirpi.fetch(path, init?)

// A small button that inherits the host's font and colour.
sirpi.ui.button(label, onClick)
```

Example, the kind of mod the "export to CSV" request produces:

```js
return sirpi.on("table.orders", (table) => {
  const button = sirpi.ui.button("Export CSV", async () => {
    const { orders } = await (await sirpi.fetch("/api/orders")).json();
    const cols = Object.keys(orders[0]);
    const csv = [cols.join(","), ...orders.map((o) => cols.map((c) => JSON.stringify(o[c])).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "orders.csv";
    a.click();
  });
  table.before(button);
  return () => button.remove();
});
```

## Security model, and its honest limits

What sirpi does:

- **Identity.** Every user-scoped request carries `user` and `hash`. The server checks the HMAC with a timing-safe compare and rejects mismatches with 401. A user can only read and change their own mods.
- **CSS checks.** Rejects `url(`, `image-set(`, `@import`, `@font-face`, backslash escapes, and `[value…]` attribute selectors. The rules run on the CSS both with and without comments. Together they block the known CSS ways to load outside resources or leak what's typed into inputs.
- **JS checks.** Syntax-checked with `Bun.Transpiler`. Rejects `eval`, `new Function`/`Function(`, `import(`, `document.cookie`, `localStorage`/`sessionStorage`, `XMLHttpRequest`/`WebSocket`/`EventSource`/`sendBeacon`, `\x`/`\u`/`\/` escapes, protocol-relative URLs, and absolute URLs whose origin isn't `HOST_ORIGIN`. `sirpi.fetch` also refuses other origins at runtime.
- **JS is off by default.** With `SIRPI_JS` unset, only CSS mods are possible, and turning it off later stops stored JS mods from loading.
- **No eval anywhere.** Mods load as script files from the sirpi origin, so a CSP without `unsafe-eval` keeps working.
- **Page text is untrusted.** The prompt marks it as data, and `<`/`>` in it are neutralized so it can't close its own tag.

What it doesn't do:

- **JS mods run in your page, with the user's session.** They can do anything your own JS can. The checks above are a reject list, not a sandbox. A determined prompt can find a way around a reject list (for example by building strings at runtime).
- The main risk is prompt injection: text on the page that the model reads steers it into writing a harmful mod. The user still has to click Keep, and only their own account is affected, but treat JS mods as code you are letting users write.
- **Set a CSP `connect-src`** (and `img-src`) that only allows your own origin and the sirpi origin. That is what stops data from leaving the page, whatever a mod does. Leave `SIRPI_JS` off unless you want that trade-off.
- `/chat` has no rate limit, and each call costs model tokens. Put sirpi behind your usual rate limiting.

## Tests

```sh
bun run test       # unit tests: HMAC, CSS/JS checks, /u.js compilation, agent + retry against the mock LLM, API recorder, HTTP API
bun run e2e        # Playwright: demo + sirpi + mock LLM, started automatically
bun run smoke      # builds the --compile binary and runs the "hide this" e2e test against it
bun run typecheck
```

The first e2e run may need `bunx playwright install chromium`. The mock model lives in `test/mock-llm.ts`. It returns deterministic tool calls based on keywords in the request (hide, denser, export, background, cookie, ghost, flaky).

`bun scripts/screenshots.ts` regenerates the images in `docs/` against a fresh `bun run demo`.

The demo film is a [HyperFrames](https://hyperframes.heygen.com) project in `video/`, cut from real captures of sirpi running on the demo with a real model: `bun video/capture.ts` captures, `python3 video/build-scenes.py` builds the scenes, `npx hyperframes render` renders. See `video/SPEC.md` and `video/REVIEW.md`.

## Layout

```
src/server.ts        routes, SQLite, previews
src/agent.ts         system prompt, tool calls, zod validation, one retry
src/checks.ts        HMAC, CSS/JS checks, /u.js compilation
src/client/          the runtime and panel (MIT): sirpi.ts, panel.ts, styles.ts, apis.ts
demo/                the demo host app (Halden) and its mock data
test/, e2e/          unit and Playwright tests, mock LLM
```

## License

The client runtime (`src/client/`) is MIT. Everything else is AGPL-3.0. See [LICENSE](LICENSE).
