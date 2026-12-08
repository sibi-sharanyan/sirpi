<img src="docs/logo.svg" width="72" alt="sirpi logo: a stone split along a line of drill holes">

# sirpi

Let each user of your web app reshape it for themselves. They point at part of the page, say what they want, and keep the change.

[![Watch the 52-second demo](docs/sirpi-demo-poster.jpg)](docs/sirpi-demo.mp4)

You add one `<script>` tag. Each user gets a small chat panel. They say "hide this", "make this table denser" or "add a button that exports this table to CSV". An LLM turns that into a **mod** (CSS, and JS if you allow it). The user previews it, then keeps or undoes it. Kept mods apply only to that user, on every page load.

Self-hosted, one binary, SQLite, any OpenAI-compatible model.

## Try the demo

Needs [Bun](https://bun.sh) 1.4+.

```sh
bun install
bun run demo
```

Open http://localhost:4000. It's a mock wholesale app with sirpi embedded. Without `LLM_BASE_URL` it uses a built-in mock model that understands "hide this", "make this table denser" and "add a button that exports this table to CSV". Switch user with `?as=bob`.

## Use it in your app

**1. Run the server**

```sh
export SIRPI_SECRET=$(openssl rand -hex 32)       # shared with your backend
export HOST_ORIGIN=https://app.example.com        # your app's origin
export LLM_BASE_URL=https://api.openai.com/v1     # any OpenAI-compatible endpoint
export LLM_API_KEY=sk-...
export LLM_MODEL=gpt-4.1-mini                     # must support tool calls
export SIRPI_JS=on                                # optional: allow JS mods

bun run start        # or: bun run compile && ./dist/sirpi, or the Dockerfile
```

Optional: `PORT` (default `3000`), `SIRPI_DB` (default `sirpi.db`).

**2. Embed the script** in `<head>`, before your own scripts, without `async`/`defer`:

```html
<script src="https://sirpi.example.com/sirpi.js" data-user="u_123" data-hash="HMAC_OF_u_123"></script>
```

**3. Compute the hash on your backend** (same scheme as Intercom's user hash):

```js
import { createHmac } from "node:crypto";
const hash = createHmac("sha256", process.env.SIRPI_SECRET).update(user.id).digest("hex");
```

Strict CSP works: add the sirpi origin to `script-src` and `connect-src`. No `unsafe-eval` or `unsafe-inline` needed.

## Security

- Every request is tied to a user by the HMAC. Users only see and change their own mods.
- CSS and JS mods pass a reject list (no outside URLs, `eval`, cookies, storage, raw network APIs). JS is **off** by default; `SIRPI_JS=off` also stops stored JS mods from loading.
- **JS mods run in your page with the user's session.** The reject list is not a sandbox, and prompt injection from page text is a real risk. Set a CSP `connect-src` limited to your origin and sirpi's; that is what keeps data in the page.
- `/chat` has no rate limit and each call costs tokens. Put it behind your own.

Design decisions and known limits are in [NOTES.md](NOTES.md).

## Development

```sh
bun run test         # unit tests
bun run e2e          # Playwright (first run: bunx playwright install chromium)
bun run typecheck
```

`src/` has the server, agent and checks; `src/client/` the browser runtime and panel; `demo/` the demo app; `video/` the demo film ([HyperFrames](https://hyperframes.heygen.com)).

## License

`src/client/` is MIT. Everything else is AGPL-3.0. See [LICENSE](LICENSE).
