<img src="docs/logo.svg" width="72" alt="sirpi logo: a stone split along a line of drill holes">

# sirpi

Let each user of your web app reshape it for themselves. They point at part of the page, say what they want, and keep the change.

https://github.com/user-attachments/assets/86ae1d3a-3fe0-43b9-823e-884ea8533ec9

<sub>The demo film (52 s). Also in [docs/sirpi-demo.mp4](docs/sirpi-demo.mp4).</sub>

You add one `<script>` tag. Each user gets a small chat panel. They say "hide this", "make this table denser" or "add a button that exports this table to CSV". An LLM turns that into a **mod** (CSS, and JS if you allow it). The user previews it, then keeps or undoes it. Kept mods apply only to that user, on every page load.

Self-hosted, one binary, SQLite, any OpenAI-compatible model.

## Try the demo

Needs [Bun](https://bun.sh) 1.4+.

```sh
bun install
bun run demo
```

Open http://localhost:4000. It's a mock wholesale app with sirpi embedded. Without `LLM_BASE_URL` it uses a built-in mock model that understands "hide this", "make this table denser", "add a button that exports this table to CSV", "add a mark shipped button to each open order" and, as something it can't build, "post overdue invoices to slack every monday". Switch user with `?as=bob`. The demo shares its OpenAPI spec ([demo/openapi.yaml](demo/openapi.yaml)) with three of its four writes allowed, so customizations can ship orders, send invoice reminders and cancel orders, but not mark invoices paid.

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

Optional: `PORT` (default `3000`), `SIRPI_DB` (default `sirpi.db`), `SIRPI_OPENAPI` and `SIRPI_WRITES` (step 4), `SIRPI_REQUESTS_WEBHOOK` (step 5).

**2. Embed the script** in `<head>`, before your own scripts, without `async`/`defer`:

```html
<script src="https://sirpi.example.com/sirpi.js" data-user="u_123" data-hash="HMAC_OF_u_123" data-app="Acme"></script>
```

`data-app` is optional: it names your team in feature requests ("Sent to the Acme team").

**3. Compute the hash on your backend** (same scheme as Intercom's user hash):

```js
import { createHmac } from "node:crypto";
const hash = createHmac("sha256", process.env.SIRPI_SECRET).update(user.id).digest("hex");
```

Strict CSP works: add the sirpi origin to `script-src` and `connect-src`. No `unsafe-eval` or `unsafe-inline` needed.

**4. Optional: let customizations use your API**

Point sirpi at your OpenAPI 3 spec, and list the operations that change data which customizations may call:

```sh
export SIRPI_OPENAPI=./openapi.yaml              # or a URL like https://app.example.com/openapi.json; JSON or YAML
export SIRPI_WRITES=updateOrderStatus,sendReminder   # operationIds, or "POST /orders/{id}/status"
```

The model sees your endpoints and calls them with `sirpi.call("POST /api/orders/{id}/status", { id }, { status: "Shipped" })`. Calls go to your app's origin (plus the spec's `servers` path), with the user's session.

- **Reads are always allowed. Writes are off unless listed** in `SIRPI_WRITES`. A name that isn't in the spec stops the server at startup.
- **A customization only changes data when the user clicks one of its buttons:** at most 50 calls in the 10 seconds after a click. Writes on page load or on a timer are blocked, and the customization is marked broken.
- **The user is asked first** before a preview changes data, and before every DELETE. The preview and My customizations say what each customization can change ("Can change data: Moves an order to a new status").
- **Requests carry `X-Sirpi-Mod: <id>`,** so your logs can tell them apart.

If your API needs a CSRF or bearer token, define a function sirpi calls for each request (in your own script; load order doesn't matter):

```js
window.sirpiHeaders = () => ({ "X-CSRF-Token": document.querySelector('meta[name="csrf-token"]').content });
```

**5. Optional: get feature requests**

Some requests can't be built as a customization: changing what other users see or anything on your server, saving new information, schedules and emails, other services like Slack, data your API doesn't expose, or a write you haven't allowed. sirpi tells the user why in plain words and offers to send the request to you, written for your developers, with something it can build instead when that helps. Nothing is sent unless the user clicks **Request this feature**.

Sent requests are stored in the `feature_requests` table, and posted to a webhook if you set one. The webhook gets JSON with a one-line `text` summary and the full `request` (id, user, title, details, the user's own words and the page):

```sh
export SIRPI_REQUESTS_WEBHOOK=https://hooks.example.com/sirpi
sqlite3 sirpi.db "SELECT datetime(created_at / 1000, 'unixepoch'), user_id, title, details FROM feature_requests ORDER BY created_at DESC"
```

## Security

- Every request is tied to a user by the HMAC. Users only see and change their own mods.
- CSS and JS mods pass a reject list (no outside URLs, `eval`, cookies, storage, raw network APIs, forms). JS is **off** by default; `SIRPI_JS=off` also stops stored JS mods from loading.
- A refused change gets a friendly line ("Changes here have a few limits that keep your data safe. Try asking for something a little different."), never the rule that fired, so refusals don't teach anyone how to get around them. The rule goes to the server log.
- Without `SIRPI_OPENAPI`, JS mods can only read from your app (`sirpi.fetch` is GET-only). With it, they can call only the writes you list, and only on a click.
- **JS mods run in your page with the user's session.** The reject list and write rules are guardrails, not a sandbox, and prompt injection from page text is a real risk. Your server's own permissions are the boundary: a mod can't do anything the user couldn't. Only list writes a user may make themselves. Set a CSP `connect-src` limited to your origin and sirpi's; that is what keeps data in the page.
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
