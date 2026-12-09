<img src="docs/logo.svg" width="72" alt="sirpi logo: a stone split along a line of drill holes">

# sirpi

> [!IMPORTANT]
> Proof of concept. Use it to explore the idea, not in production.

Let each user of your web app change it for themselves. They point at part of the page, say what they want, and keep the result. Nobody else sees it.

Website: [sirpi.sibibuilds.com](https://sirpi.sibibuilds.com)

https://github.com/user-attachments/assets/86ae1d3a-3fe0-43b9-823e-884ea8533ec9

You add one script tag. An LLM turns each request into a small CSS or JS change, and the user previews it before keeping it. It runs on your own server as one binary with SQLite and any OpenAI-compatible model.

## Try it

Needs [Bun](https://bun.sh) 1.4+.

```sh
bun install
bun run demo
```

Open http://localhost:4000, a mock wholesale app. Without `LLM_BASE_URL` it uses a mock model that knows "hide this", "make this table denser" and "add a button that exports this table to CSV". Switch user with `?as=bob`.

## Set up

1. Run the server:

```sh
export SIRPI_SECRET=$(openssl rand -hex 32)       # shared with your backend
export HOST_ORIGIN=https://app.example.com        # your app's origin
export LLM_BASE_URL=https://api.openai.com/v1     # any OpenAI-compatible endpoint
export LLM_API_KEY=sk-...
export LLM_MODEL=gpt-4.1-mini                     # must support tool calls
export SIRPI_JS=on                                # optional: allow JS mods

bun run start        # or: bun run compile && ./dist/sirpi, or the Dockerfile
```

2. Put the script in `<head>`, before your own scripts, without `async` or `defer`:

```html
<script src="https://sirpi.example.com/sirpi.js" data-user="u_123" data-hash="HMAC_OF_u_123"></script>
```

3. Sign the user id on your backend:

```js
import { createHmac } from "node:crypto";
const hash = createHmac("sha256", process.env.SIRPI_SECRET).update(user.id).digest("hex");
```

Strict CSP works if you add the sirpi origin to `script-src` and `connect-src`.

### Optional

- `SIRPI_OPENAPI=./openapi.yaml` lets changes call your API. Reads are always allowed. Writes need to be listed in `SIRPI_WRITES` (operationIds) and only run when the user clicks. If your API needs a token, define `window.sirpiHeaders = () => ({ ... })`.
- When someone asks for something sirpi can't build, it offers to send it to you as a feature request. They land in the `feature_requests` table, and at `SIRPI_REQUESTS_WEBHOOK` if you set it.
- `PORT` (default `3000`), `SIRPI_DB` (default `sirpi.db`), and `data-app="Acme"` on the script tag to name your team in those requests.

## Security

The HMAC ties every request to one user, so people only see their own changes. Changes pass a reject list (no outside URLs, `eval`, cookies or storage), and JS stays off until you turn it on. The list catches mistakes but isn't a sandbox: JS changes run with the user's session, so your server's permissions are the real limit. Set a CSP `connect-src` with only your origin and sirpi's to keep data in the page. `/chat` has no rate limit and every call costs tokens. Design notes and known limits are in [NOTES.md](NOTES.md).

## Development

```sh
bun run test         # unit tests
bun run e2e          # Playwright (first run: bunx playwright install chromium)
bun run typecheck
```

## License

`src/client/` is MIT and the rest is AGPL-3.0. See [LICENSE](LICENSE).
