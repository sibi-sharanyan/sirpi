# Notes

## Judgement calls

- **`user` and `hash` go in the query string on every user-scoped route.** Script tags (`/u.js`, `/preview/:id.js`) can't send headers, and one way everywhere keeps `authed()` to six lines. The hash only proves "this user id came from the host backend", like Intercom's `user_hash`. It is already in the page, but it can end up in access logs.
- **Previews live in memory** with a 1-hour TTL. They're short-lived, and losing them on restart is harmless.
- **A preview's id becomes the mod's id on Keep.** The preview's JS is already running under that id, so Keep needs no reload and later error reports land on the saved mod. Keeping a Fix deletes the broken mod and inserts the fixed one.
- **Added an `error` column** to `mods`, so the Fix action can tell the model what went wrong after a reload.
- **A JS mod is a function body** (`function (sirpi) { … }`) that may `return` a cleanup. It's easier for a model than an arrow-function expression, and the server wraps it.
- **`sirpi.on` runs the per-element cleanup when the element leaves the DOM.** Without that, a host that re-renders by replacing one node would collect duplicate buttons. It deliberately doesn't clean up when an element merely stops matching: a mod like `on("tr:not(.done)", el => { el.classList.add("done"); return undo })` would loop forever. The observer watches attributes, so elements that start matching through a class change are picked up.
- **`SIRPI_JS=off` is also a kill switch.** `/u.js` and previews serve nothing, so stored JS mods stop running on the next page load.
- **The guardrails are part of validation.** If a mod fails the CSS/JS checks, the model gets the reason and one retry, the same as a schema failure. The user only sees the error if the retry also fails.
- **A few rejects beyond the spec:** any backslash in CSS (closes `u\72l(`-style escape bypasses); `\x`, `\u` and `\/` escapes in JS (they can hide a URL from the origin check); `document?.cookie` and `{ cookie } = document`; `XMLHttpRequest`/`WebSocket`/`EventSource`/`sendBeacon`; protocol-relative URLs; and `Function(` without `new`. CSS is checked both with and without comments, since `/*` inside a string isn't a comment. `sirpi.fetch` also refuses other origins at runtime.
- **An independent review pass** found three check bypasses and five logic issues, including the kill switch and the cleanup loop above. All eight are fixed and covered by tests.
- **If the model answers in plain text** instead of a tool call, the text is shown as a reply rather than treated as an error.
- **The panel mounts on `<html>`, outside `<body>`,** so a host that replaces `body.innerHTML` can't remove it.
- **Picker keyboard:** hovering usually lands on the deepest node, so ↑ selects the parent and Enter picks. Esc cancels.
- **The client bundle is a text import** of `dist/sirpi.js`, so `bun build --compile` embeds it. The cost is that `bun run build:client` must run first. Every script does that.
- **The demo accepts any `?as=` slug**, not just alice and bob, so each e2e test gets its own user and tests can run in parallel. The UI still offers Alice and Bob.
- **No extra runtime dependencies** beyond `zod` and `@medv/finder`.
- **Playwright runs under `bunx --bun playwright test` without problems,** so no fallback was needed. `@playwright/test` 1.65 needed Chromium build 1255 (`bunx playwright install chromium`).

## Cut

- Streaming, multiple models, multi-tenancy, an admin UI, rate limiting.
- Recording `XMLHttpRequest` calls. Only `fetch` is recorded, and only `application/json` (or `+json`) responses under 1 MB.
- Saving chat history. It lives in the panel and resets on reload.
- Broken detection for CSS mods. Only JS mods (thrown errors, or `sirpi.on` selectors that never match) are marked broken.

## Known limitations

- **First visit on a new browser:** there's no cached CSS yet, so hidden elements can flash until `/mods` returns. Every later load is flash-free.
- **"Never matched" can be a false alarm** if a top-level `sirpi.on` targets something that only exists on another route. The system prompt tells the model to wrap page-specific work in `sirpi.route`, which avoids it.
- **Errors thrown inside a mod's own `addEventListener` handlers aren't attributed.** Errors in `sirpi.on`/`sirpi.route` callbacks, `sirpi.ui.button` handlers and mod setup are.
- **The JS syntax check wraps the body in a function.** A body built to close that wrapper early would break the user's `/u.js`. It only affects that user, and the reject list still applies to the whole text.
- **One preview at a time.** A new request replaces a pending preview.
- **If a host assigns `document.adoptedStyleSheets` wholesale,** sirpi's sheets are dropped until the next load.
- **The JS guardrails are a reject list, not a sandbox.** See the security section of the README.
- **The Docker image was built and checked locally only:** the "hide this" and "bad hash" e2e tests pass against the container. There's no CI.

## Logo

The mark is a stone split along a line of drill holes. *Sirpi* (சிற்பி) is Tamil for sculptor, and Tamil stoneworkers split granite by drilling a row of small holes and driving wedges in, so the stone breaks exactly along that line. That is what sirpi does to an app: you point at a spot and it changes exactly there. The full mark (2 holes) is used at 24 px and up; at 16 px the holes are dropped. Rejected concepts: a chipped block (read as a file icon), corner brackets around a gem (read as a QR scanner), and a chisel (read as a person or a pen).
