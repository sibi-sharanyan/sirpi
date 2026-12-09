# Notes

## Judgement calls

- **`user` and `hash` go in the query string on every user-scoped route.** Script tags (`/u.js`, `/preview/:id.js`) can't send headers, and one way everywhere keeps `authed()` to six lines. The hash only proves "this user id came from the host backend", like Intercom's `user_hash`. It is already in the page, but it can end up in access logs.
- **Previews live in memory** with a 1-hour TTL. They're short-lived, and losing them on restart is harmless.
- **A preview's id becomes the mod's id on Keep.** The preview's JS is already running under that id, so Keep needs no reload and later error reports land on the saved mod. Keeping a Fix deletes the broken mod and inserts the fixed one.
- **Added an `error` column** to `mods`, so the Fix action can tell the model what went wrong after a reload.
- **A JS mod is a function body** (`function (sirpi) { … }`) that may `return` a cleanup. It's easier for a model than an arrow-function expression, and the server wraps it.
- **`sirpi.on` runs the per-element cleanup when the element leaves the DOM.** Without that, a host that re-renders by replacing one node would collect duplicate buttons. It deliberately doesn't clean up when an element merely stops matching: a mod like `on("tr:not(.done)", el => { el.classList.add("done"); return undo })` would loop forever. The observer watches attributes, so elements that start matching through a class change are picked up.
- **`SIRPI_JS=off` is also a kill switch.** `/u.js` and previews serve nothing, so stored JS mods stop running on the next page load.
- **Users get a friendly line when a change is refused, never the rule.** "Sorry, I can't make that change. Changes here have a few limits that keep your data safe. Try asking for something a little different." Only two cases say more: an app with JS off ("only lets you change how things look"), and a change the model couldn't get working. The exact rule goes to the model, so it can fix the mod on its retry, and to the server log. Model API errors are logged too; the user sees "sirpi couldn't reach its model".
- **The guardrails are part of validation.** If a mod fails the CSS/JS checks, the model gets the reason and one retry, the same as a schema failure. The user only sees the error if the retry also fails.
- **A few rejects beyond the spec:** any backslash in CSS (closes `u\72l(`-style escape bypasses); `\x`, `\u` and `\/` escapes in JS (they can hide a URL from the origin check); `document?.cookie` and `{ cookie } = document`; `XMLHttpRequest`/`WebSocket`/`EventSource`/`sendBeacon`; protocol-relative URLs; and `Function(` without `new`. CSS is checked both with and without comments, since `/*` inside a string isn't a comment. `sirpi.fetch` also refuses other origins at runtime.
- **An independent review pass** found three check bypasses and five logic issues, including the kill switch and the cleanup loop above. All eight are fixed and covered by tests.
- **If the model answers in plain text** instead of a tool call, the text is shown as a reply rather than treated as an error.
- **The panel mounts on `<html>`, outside `<body>`,** so a host that replaces `body.innerHTML` can't remove it.
- **Picker keyboard:** hovering usually lands on the deepest node, so ↑ selects the parent and Enter picks. Esc cancels.
- **The client bundle is a text import** of `dist/sirpi.js`, so `bun build --compile` embeds it. The cost is that `bun run build:client` must run first. Every script does that.
- **The demo accepts any `?as=` slug**, not just alice and bob, so each e2e test gets its own user and tests can run in parallel. The UI still offers Alice and Bob.
- **The app's API comes from its OpenAPI spec,** not a sirpi format. Most frameworks generate one, and Bun parses YAML itself (`Bun.YAML`), so it costs no dependency. Only OpenAPI 3: Swagger 2 is rejected with a pointer to a converter.
- **Writes are listed in `SIRPI_WRITES`, not marked in the spec** (no `x-sirpi` extension). Generated specs then work without code changes, and config stays in env vars. Each entry is an operationId or `METHOD /path`; unknown entries stop startup, so a typo can't silently disable a write.
- **Endpoints are named `METHOD /path`, as written in the spec (plus the `servers` base path),** rather than by operationId. operationIds are optional in specs, and the full key reads the same to the model, the static check, the confirmation and the user.
- **`sirpi.call` needs the endpoint as a string literal.** The server then knows, before a mod runs, which endpoints it can call: that drives "Can change data" on the preview and in My customizations. The runtime checks the key against `/endpoints` again.
- **Write rules:** only a real (`isTrusted`) click on one of the mod's own `sirpi.ui.button`s arms writes, for 10 s and 50 calls. That blocks writes on load, in `sirpi.on` callbacks, on timers and riding on clicks elsewhere in the app. A preview asks before its first write after each click; DELETE asks every time. The Allow button ignores synthetic clicks, because the panel's shadow root is open and a mod could reach it.
- **A refused write isn't a broken mod.** If the app answers 4xx/5xx, the user sees the app's reason in a notice and the mod stays OK. A write outside a click is a bug in the mod, so that marks it broken and offers Fix.
- **The spec goes in the system prompt; recorded traffic stays in the user message as untrusted.** Recorded calls the spec already covers are dropped. The prompt holds every allowed write and then as many reads as fit in 16 KB, plus up to 8 KB of shared types.
- **`sirpi.fetch` became GET-only,** and mods can no longer call the page's own `fetch`, build or submit forms, or `location.reload()` (it ended previews: Haiku did it after a bulk update). Before this, any mod could write to the app.
- **Auth headers come from `window.sirpiHeaders()`,** called per request. It covers CSRF tokens (meta tag or cookie) and bearer tokens, and works under strict CSP because the host defines it in its own script. Mods can't reference it.
- **The demo checks a CSRF token on writes** and polls the current page's data every 3 s, re-rendering only when it changed, so changes made by a customization show up.
- **What a customization can't do is spelled out in the system prompt, per site.** JS on or off and the OpenAPI spec change the list (with no spec, every write is out of reach). A `request_feature` tool sits beside `save_mod` and `ask_user`: the model says why in plain words, writes the request for the developers, and can offer something it can build instead. When a mod fails the checks, the retry message also offers `request_feature`, so a request that only breaks the rules ends as a feature request rather than an error.
- **The user sends the feature request, not sirpi.** The card shows exactly what the team will get, and one click sends it. "No thanks" sends nothing. Owners only get requests users meant to send, and nothing typed in passing leaves the panel. "Try instead" fills the input rather than sending, so the user can adjust it.
- **Offered requests live in memory like previews; sent ones go to SQLite and the optional webhook.** There's no owner UI: the table and the webhook are the interface.
- **`data-app` on the script tag names the team** in the card ("Sent to the Halden team"). Without it, sirpi says "the app's team".
- **The prompt says `sirpi.fetch` returns a Response.** Haiku once treated it as JSON, like `sirpi.call`, and a "Mark shipped" mod never showed its buttons.
- **No extra runtime dependencies** beyond `zod` and `@medv/finder`.
- **Playwright runs under `bunx --bun playwright test` without problems,** so no fallback was needed. `@playwright/test` 1.65 needed Chromium build 1255 (`bunx playwright install chromium`).

## Cut

- Streaming, multiple models, multi-tenancy, an admin UI, rate limiting.
- Recording `XMLHttpRequest` calls. Only `fetch` is recorded, and only `application/json` (or `+json`) responses under 1 MB.
- Saving chat history. It lives in the panel and resets on reload.
- Broken detection for CSS mods. Only JS mods (thrown errors, or `sirpi.on` selectors that never match) are marked broken.
- An owner UI for feature requests: browsing, merging duplicates, replying to the user. Each send is its own row.
- Per-user or per-role write permissions. Every user gets the same `SIRPI_WRITES`; the app's own authorization still applies to each call.
- Re-reading a spec URL while running. It's fetched at startup (retrying for 30 s while the app starts); restart sirpi to pick up changes.
- Non-JSON request bodies, header and cookie parameters, and choosing which reads to show when a spec is too big for the prompt (it shows them in spec order).

## Known limitations

- **First visit on a new browser:** there's no cached CSS yet, so hidden elements can flash until `/mods` returns. Every later load is flash-free.
- **"Never matched" can be a false alarm** if a top-level `sirpi.on` targets something that only exists on another route. The system prompt tells the model to wrap page-specific work in `sirpi.route`, which avoids it.
- **Errors thrown inside a mod's own `addEventListener` handlers aren't attributed.** Errors in `sirpi.on`/`sirpi.route` callbacks, `sirpi.ui.button` handlers and mod setup are.
- **The JS syntax check wraps the body in a function.** A body built to close that wrapper early would break the user's `/u.js`. It only affects that user, and the reject list still applies to the whole text.
- **One preview at a time.** A new request replaces a pending preview.
- **If a host assigns `document.adoptedStyleSheets` wholesale,** sirpi's sheets are dropped until the next load.
- **The JS guardrails are a reject list, not a sandbox.** See the security section of the README. The write rules live in the browser too: a mod built to hide a raw request (say `window["fe" + "tch"]`) gets past them. They stop honest mistakes and naive prompt injection; the app's server decides what the user may do.
- **The model's own code can still be brittle.** In a real-Haiku run, a "Mark shipped" button checked `/\bShipped\b/` against a row's `textContent`, which reads `Shipped9 Dec` in the demo, so shipped rows kept the button.
- **The Docker image was built and checked locally only:** the "hide this" and "bad hash" e2e tests pass against the container. There's no CI.

## Logo

The mark is a stone split along a line of drill holes. *Sirpi* (சிற்பி) is Tamil for sculptor, and Tamil stoneworkers split granite by drilling a row of small holes and driving wedges in, so the stone breaks exactly along that line. That is what sirpi does to an app: you point at a spot and it changes exactly there. The full mark (2 holes) is used at 24 px and up; at 16 px the holes are dropped. Rejected concepts: a chipped block (read as a file icon), corner brackets around a gem (read as a QR scanner), and a chisel (read as a person or a pen).
