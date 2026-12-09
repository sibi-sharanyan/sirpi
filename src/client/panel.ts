import { className as wordLikeClass, finder } from "@medv/finder";
import { api, APP_NAME, loadScript, onConfirmWrite, onModError, onNotice, recentApis, setKeptCss, setPreviewCss, setPreviewMod, unload, type Mod } from "./sirpi";
import { STYLES } from "./styles";

type Preview = { id: string; summary: string; css: string; js: string; replaces?: string; writes?: string[] };
type Offer = { id: string; why: string; title: string; details: string; instead?: string };
type Target = { el: Element; selector: string };

/** Tiny DOM builder. Strings become text nodes, so page text and model output can never inject markup. */
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...children: (Node | string | null | false | undefined)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v as EventListener);
    else if (k === "class") el.className = v as string;
    else if (v !== undefined && v !== false) el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of children) if (c) el.append(c);
  return el;
}

function icon(path: string, size = 18) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("width", String(size));
  s.setAttribute("height", String(size));
  s.setAttribute("aria-hidden", "true");
  s.innerHTML = path; // Static, trusted markup only.
  return s;
}
const ICONS = {
  // The sirpi mark: a stone split along a line of drill holes, the way Tamil stoneworkers split granite.
  mark: `<path fill="currentColor" d="M7.5 3.5H13.6L12.846 7.427A1.6 1.6 0 0 0 12.254 10.573L11.746 13.427A1.6 1.6 0 0 0 11.154 16.573L10.4 20.5H7.5A4 4 0 0 1 3.5 16.5V7.5A4 4 0 0 1 7.5 3.5Z"/><path class="acc" transform="translate(2 -1.3)" d="M13.6 3.5H16.5A4 4 0 0 1 20.5 7.5V16.5A4 4 0 0 1 16.5 20.5H10.4L11.154 16.573A1.6 1.6 0 0 0 11.746 13.427L12.254 10.573A1.6 1.6 0 0 0 12.846 7.427Z"/>`,
  markSmall: `<path fill="currentColor" d="M7.5 3.5H13.6L10.4 20.5H7.5A4 4 0 0 1 3.5 16.5V7.5A4 4 0 0 1 7.5 3.5Z"/><path class="acc" transform="translate(2 -1.3)" d="M13.6 3.5H16.5A4 4 0 0 1 20.5 7.5V16.5A4 4 0 0 1 16.5 20.5H10.4Z"/>`,
  target: `<circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
  send: `<path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  close: `<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
};

// ---------- Page snapshot for the agent: compact, indexed, values never included ----------

const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "LINK", "META", "SVG", "PATH"]);

function describe(el: Element) {
  let s = el.tagName.toLowerCase();
  if (el.id && /^[a-z][\w-]*$/i.test(el.id)) s += `#${el.id}`;
  const cls = [...el.classList].filter(wordLikeClass).slice(0, 3);
  if (cls.length) s += `.${cls.join(".")}`;
  for (const a of ["role", "aria-label", "name", "type", "href", "data-testid", "title", "placeholder"]) {
    const v = el.getAttribute(a);
    if (v) s += ` ${a}="${v.slice(0, 40)}"`;
  }
  const text = [...el.childNodes]
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (text && !(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) s += ` "${text.slice(0, 50)}"`;
  return s;
}

function snapshot(picked: Element | null) {
  const lines: string[] = [];
  const add = (el: Element, depth: number, mark = "") => lines.push(`[${lines.length + 1}]${mark} ${"  ".repeat(depth)}${describe(el)}`);
  const walk = (el: Element, depth: number, maxDepth: number) => {
    let sameTag = 0;
    let prevTag = "";
    for (const child of el.children) {
      if (lines.length >= 60 || SKIP.has(child.tagName.toUpperCase()) || child.id === "sirpi-root") continue;
      sameTag = child.tagName === prevTag ? sameTag + 1 : 0;
      prevTag = child.tagName;
      if (sameTag === 3) lines.push(`     ${"  ".repeat(depth)}… more ${child.tagName.toLowerCase()} siblings`);
      if (sameTag >= 3) continue;
      add(child, depth);
      if (depth < maxDepth) walk(child, depth + 1, maxDepth);
    }
  };
  if (!picked) {
    walk(document.body, 0, 5);
    return lines.join("\n");
  }
  const ancestors: Element[] = [];
  for (let a = picked.parentElement; a && a !== document.documentElement; a = a.parentElement) ancestors.unshift(a);
  ancestors.slice(-4).forEach((a, i) => add(a, i));
  const depth = Math.min(ancestors.length, 4);
  add(picked, depth, " (picked)");
  walk(picked, depth + 1, depth + 3);
  return lines.join("\n");
}

const selectorFor = (el: Element) =>
  finder(el, { root: document.body, className: (n) => wordLikeClass(n) && !n.startsWith("sirpi"), timeoutMs: 500 });

// ---------- Panel ----------

export function mountPanel(modsLoaded: Promise<Mod[]>) {
  const root = h("div", { id: "sirpi-root" });
  const shadow = root.attachShadow({ mode: "open" });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLES);
  shadow.adoptedStyleSheets = [sheet];
  // Outside <body> so a host that re-renders body.innerHTML can't remove it.
  document.documentElement.append(root);

  let mods: Mod[] = [];
  let target: Target | null = null;
  let pending: (Preview & { card: HTMLElement; error?: string }) | null = null;
  let busy = false;
  const history: { role: "user" | "assistant"; text: string }[] = [];

  // --- Structure ---
  const bubble = h("button", { class: "bubble", "aria-label": "Customize this page", "aria-expanded": "false", title: "Customize this page" }, icon(ICONS.mark, 24));
  const log = h("div", { class: "log", "aria-live": "polite" });
  const input = h("textarea", { rows: 1, placeholder: "Describe a change, like “hide this”", "aria-label": "Describe a change" });
  const targetChip = h("div", { class: "chip", hidden: true });
  const pickBtn = h("button", { class: "ghost", type: "button" }, icon(ICONS.target, 16), "Point at it");
  const sendBtn = h("button", { class: "send", type: "button", "aria-label": "Send" }, icon(ICONS.send, 18));
  const chatTab = h("button", { role: "tab", "aria-selected": "true", class: "tab" }, "Chat");
  const count = h("span", { class: "count" });
  const mineTab = h("button", { role: "tab", "aria-selected": "false", class: "tab" }, "My customizations", count);
  const chatView = h("section", { class: "view chat", role: "tabpanel", "aria-label": "Chat" },
    log,
    h("div", { class: "composer" }, targetChip, h("div", { class: "field" }, input, h("div", { class: "row" }, pickBtn, sendBtn))),
  );
  const mineList = h("ul", { class: "mods" });
  const mineView = h("section", { class: "view mine", role: "tabpanel", "aria-label": "My customizations", hidden: true }, mineList);
  const closeBtn = h("button", { class: "icon-btn", "aria-label": "Close", title: "Close (Esc)" }, icon(ICONS.close, 16));
  const panel = h("div", { class: "panel", role: "dialog", "aria-label": "sirpi", hidden: true },
    h("header", {},
      h("span", { class: "mark" }, icon(ICONS.markSmall, 16), h("span", { class: "word" }, "sirpi")),
      h("nav", { role: "tablist" }, chatTab, mineTab),
      closeBtn,
    ),
    chatView,
    mineView,
  );
  const highlight = h("div", { class: "hl", hidden: true });
  const hlLabel = h("div", { class: "hl-label", hidden: true });
  const pickHint = h("div", { class: "pick-hint", hidden: true }, "Click to choose. ", h("kbd", {}, "↑"), " picks the parent. ", h("kbd", {}, "Esc"), " cancels.");
  const confirmBox = h("div", { class: "confirm", role: "alertdialog", "aria-label": "Allow this change to your data?", hidden: true });
  const notice = h("div", { class: "notice", role: "status", hidden: true });
  shadow.append(highlight, hlLabel, pickHint, panel, bubble, notice, confirmBox);

  // --- Open / close / tabs ---
  const isOpen = () => !panel.hidden;
  function open(focus = true) {
    panel.hidden = false;
    bubble.setAttribute("aria-expanded", "true");
    if (focus) input.focus();
  }
  function close() {
    panel.hidden = true;
    bubble.setAttribute("aria-expanded", "false");
    bubble.focus();
  }
  function showTab(mine: boolean) {
    chatView.hidden = mine;
    mineView.hidden = !mine;
    chatTab.setAttribute("aria-selected", String(!mine));
    mineTab.setAttribute("aria-selected", String(mine));
    if (!mine) input.focus();
  }
  bubble.addEventListener("click", () => {
    if (picking) stopPicking();
    if (isOpen()) close();
    else open();
  });
  closeBtn.addEventListener("click", close);
  chatTab.addEventListener("click", () => showTab(false));
  mineTab.addEventListener("click", () => showTab(true));

  // --- Chat log ---
  function say(role: "user" | "assistant" | "error", ...content: (Node | string | null)[]) {
    log.querySelector(".empty")?.remove();
    const msg = h("div", { class: `msg ${role}` }, ...content);
    log.append(msg);
    log.scrollTop = log.scrollHeight;
    return msg;
  }
  function emptyChat() {
    const examples = ["Hide this", "Make this table denser", "Add a button that exports this table to CSV"];
    log.append(
      h("div", { class: "empty" },
        h("h2", {}, "What would you change here?"),
        h("p", {}, "Point at part of the page and describe the change. Only you will see it."),
        h("div", { class: "examples" }, ...examples.map((ex) =>
          h("button", { class: "example", type: "button", onclick: () => ((input.value = ex), autoGrow(), input.focus()) }, ex),
        )),
      ),
    );
  }
  emptyChat();

  function codeDetails(m: { css: string; js: string }) {
    const toggle = (e: Event) => {
      const d = e.currentTarget as HTMLDetailsElement;
      if (d.open) d.parentElement?.scrollIntoView({ block: "nearest" });
    };
    return h("details", { class: "code", ontoggle: toggle },
      h("summary", {}, "View code"),
      m.css ? h("pre", {}, h("code", {}, m.css)) : null,
      m.js ? h("pre", {}, h("code", {}, m.js)) : null,
    );
  }

  /** What a mod can change in the app, from the endpoints it calls. */
  const writesLine = (writes?: string[]) =>
    writes?.length ? h("p", { class: "writes" }, h("strong", {}, "Can change data: "), writes.map((w) => w.replace(/\.$/, "")).join("; ")) : null;

  // --- Target (picked element) ---
  function setTarget(t: Target | null) {
    target = t;
    targetChip.hidden = !t;
    targetChip.replaceChildren();
    if (t)
      targetChip.append(
        icon(ICONS.target, 13),
        h("code", { title: t.selector }, t.selector),
        h("button", { class: "chip-x", "aria-label": "Clear target", onclick: () => (setTarget(null), input.focus()) }, icon(ICONS.close, 11)),
      );
  }

  // --- Picker ---
  let picking = false;
  let hovered: Element | null = null;
  function drawHighlight(el: Element | null) {
    hovered = el;
    highlight.hidden = hlLabel.hidden = !el;
    if (!el) return;
    const r = el.getBoundingClientRect();
    Object.assign(highlight.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    hlLabel.textContent = describe(el).split(" ")[0]!;
    const top = r.top > 28 ? r.top - 26 : Math.min(r.bottom + 4, innerHeight - 26);
    Object.assign(hlLabel.style, { left: `${Math.max(4, r.left)}px`, top: `${top}px` });
  }
  const pageEl = (t: EventTarget | null) => (t instanceof Element && t !== root && !root.contains(t) ? t : null);
  function onMove(e: PointerEvent) {
    const el = pageEl(e.target);
    if (el && el !== hovered) drawHighlight(el);
  }
  function onPick(e: Event) {
    if (!pageEl(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    // The host may have re-rendered since the last pointermove; fall back to what was actually clicked.
    if (e.type === "click") choose(hovered?.isConnected ? hovered : pageEl(e.target)!);
  }
  function choose(el: Element) {
    stopPicking();
    setTarget({ el, selector: selectorFor(el) });
    open();
  }
  const swallow = ["pointerdown", "mousedown", "pointerup", "mouseup", "click"];
  function startPicking() {
    picking = true;
    panel.hidden = true;
    pickHint.hidden = false;
    addEventListener("pointermove", onMove, true);
    for (const t of swallow) addEventListener(t, onPick, true);
    addEventListener("scroll", redraw, true);
  }
  function stopPicking() {
    picking = false;
    pickHint.hidden = true;
    drawHighlight(null);
    removeEventListener("pointermove", onMove, true);
    for (const t of swallow) removeEventListener(t, onPick, true);
    removeEventListener("scroll", redraw, true);
  }
  const redraw = () => drawHighlight(hovered);
  pickBtn.addEventListener("click", startPicking);

  addEventListener("keydown", (e: KeyboardEvent) => {
    if (picking) {
      if (e.key === "Escape") stopPicking(), open();
      else if (e.key === "ArrowUp" && hovered?.parentElement && hovered.parentElement !== document.body) drawHighlight(hovered.parentElement);
      else if (e.key === "Enter" && hovered) choose(hovered);
      else return;
      e.preventDefault();
      e.stopPropagation();
    } else if (e.key === "Escape" && confirmBox.hidden && isOpen() && [root, document.body, null].includes(document.activeElement as HTMLElement)) {
      e.preventDefault();
      close();
    }
  }, true);

  // --- Previews ---
  function discardPending() {
    if (!pending) return;
    setPreviewMod(null);
    unload(pending.id);
    setPreviewCss("");
    if (pending.replaces) loadScript("/u.js"); // The mod being fixed was paused for the preview.
    pending.card.classList.add("done");
    pending.card.querySelector(".actions")?.replaceWith(h("p", { class: "status" }, "Undone."));
    pending = null;
  }

  function showPreview(p: Preview) {
    discardPending();
    const keepBtn = h("button", { class: "primary", type: "button" }, "Keep");
    const undoBtn = h("button", { class: "secondary", type: "button" }, "Undo");
    const actions = h("div", { class: "actions" }, keepBtn, undoBtn);
    const card = h("div", { class: "preview" },
      h("p", { class: "status live" }, h("span", { class: "dot" }), "Previewing"),
      h("p", { class: "summary" }, p.summary),
      writesLine(p.writes),
      codeDetails(p),
      actions,
    );
    say("assistant", card);
    pending = { ...p, card };
    setPreviewMod(p.id);
    setPreviewCss(p.css);
    if (p.replaces) unload(p.replaces);
    if (p.js) loadScript(`/preview/${p.id}.js`);
    undoBtn.addEventListener("click", () => (discardPending(), input.focus()));
    keepBtn.addEventListener("click", async () => {
      keepBtn.disabled = undoBtn.disabled = true;
      try {
        const saved = await api<Mod>("POST", "/mods", { id: p.id });
        const error = pending?.id === p.id ? pending.error : undefined;
        pending = null;
        setPreviewMod(null);
        setPreviewCss("");
        mods = mods.filter((m) => m.id !== p.replaces).concat(saved);
        setKeptCss(mods);
        if (error) markBroken(saved.id, error, true);
        renderMods();
        card.classList.add("done");
        actions.replaceWith(h("p", { class: "status kept" }, "Kept. It's in My customizations and will be here next time."));
        input.focus();
      } catch (e) {
        keepBtn.disabled = undoBtn.disabled = false;
        say("error", (e as Error).message);
      }
    });
    keepBtn.focus();
  }

  // --- Feature requests: what sirpi can't build, offered to the app's team ---
  const team = APP_NAME ? `the ${APP_NAME} team` : "the app's team";
  function showOffer(o: Offer) {
    const requestBtn = h("button", { class: "primary", type: "button" }, "Request this feature");
    const skipBtn = h("button", { class: "secondary", type: "button" }, "No thanks");
    const actions = h("div", { class: "actions" }, requestBtn, skipBtn);
    const tryInstead = (text: string) => () => ((input.value = text), autoGrow(), input.focus());
    say("assistant",
      h("div", { class: "offer" },
        h("p", { class: "eyebrow" }, "Can't build this here"),
        h("p", { class: "why" }, o.why),
        h("div", { class: "ticket" },
          h("p", { class: "label" }, `Feature request for ${team}`),
          h("p", { class: "summary" }, o.title),
          h("p", { class: "details" }, o.details),
        ),
        actions,
        o.instead ? h("button", { class: "example instead", type: "button", onclick: tryInstead(o.instead) }, `Try instead: ${o.instead}`) : null,
      ),
    );
    requestBtn.addEventListener("click", async () => {
      requestBtn.disabled = skipBtn.disabled = true;
      try {
        await api("POST", "/requests", { id: o.id });
        actions.replaceWith(h("p", { class: "status kept" }, `Sent to ${team}.`));
        input.focus();
      } catch (e) {
        requestBtn.disabled = skipBtn.disabled = false;
        say("error", (e as Error).message);
      }
    });
    skipBtn.addEventListener("click", () => (actions.replaceWith(h("p", { class: "status" }, "Not sent.")), input.focus()));
    requestBtn.focus();
  }

  // --- Send ---
  async function send(prompt: string, fix?: Mod) {
    if (busy || !prompt.trim()) return;
    busy = true;
    sendBtn.disabled = true;
    const t = target && (document.querySelector(target.selector) ?? (target.el.isConnected ? target.el : null));
    say("user", target && !fix ? h("code", { class: "on" }, target.selector) : null, prompt);
    const working = say("assistant", h("span", { class: "working" }, "Working", h("i", {}), h("i", {}), h("i", {})));
    try {
      const res = await api<{ reply?: string; preview?: Preview; request?: Offer }>("POST", "/chat", {
        prompt,
        selector: target && !fix ? target.selector : undefined,
        snapshot: snapshot(fix ? null : t).slice(0, 8000),
        apis: recentApis().slice(0, 6000) || undefined,
        url: location.pathname,
        history: history.slice(-6),
        fix: fix?.id,
      });
      working.remove();
      history.push({ role: "user", text: prompt });
      if (res.reply) {
        say("assistant", res.reply);
        history.push({ role: "assistant", text: res.reply });
      } else if (res.request) {
        showOffer(res.request);
        history.push({ role: "assistant", text: `I can't build that as a customization: ${res.request.why} I offered to send a feature request: ${res.request.title}` });
      } else if (res.preview) {
        showPreview(res.preview);
        const p = res.preview;
        history.push({ role: "assistant", text: `Previewing: ${p.summary}\n${p.css ? `CSS:\n${p.css}\n` : ""}${p.js ? `JS:\n${p.js}` : ""}`.slice(0, 3000) });
      }
    } catch (e) {
      working.remove();
      say("error", h("strong", {}, "Sorry, I can't make that change. "), (e as Error).message);
    } finally {
      busy = false;
      sendBtn.disabled = false;
    }
  }

  function submit() {
    const prompt = input.value.trim();
    if (!prompt || busy) return;
    input.value = "";
    autoGrow();
    send(prompt);
  }
  function autoGrow() {
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
  }
  input.addEventListener("input", autoGrow);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      submit();
    }
  });
  sendBtn.addEventListener("click", submit);

  // --- My customizations ---
  const errors = new Map<string, string>(); // Reports can arrive before /mods has loaded.
  function markBroken(id: string, message: string, resend = false) {
    errors.set(id, message);
    if (pending?.id === id) {
      pending.error = message;
      pending.card.querySelector(".warn")?.remove();
      pending.card.querySelector(".summary")!.after(h("p", { class: "warn" }, `Problem: ${message}`));
    }
    const m = mods.find((x) => x.id === id);
    if (m && (m.status !== "broken" || m.error !== message)) {
      Object.assign(m, { status: "broken", error: message });
      renderMods();
    }
    if (resend) api("POST", "/errors", { id, message }).catch(() => {});
  }
  onModError((id, message) => markBroken(id, message));

  function renderMods() {
    count.textContent = mods.length ? String(mods.length) : "";
    mineList.replaceChildren();
    if (!mods.length) {
      mineList.append(h("li", { class: "empty" }, h("p", {}, "No customizations yet. Anything you keep from the chat shows up here.")));
      return;
    }
    for (const m of [...mods].reverse()) {
      const broken = m.status === "broken";
      const kind = [m.css && "CSS", m.js && "JS"].filter(Boolean).join(" + ");
      const date = new Date(m.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" });
      mineList.append(
        h("li", { class: broken ? "mod broken" : "mod", "data-id": m.id },
          h("div", { class: "mod-head" },
            h("p", { class: "summary" }, m.summary),
            h("span", { class: "meta" }, h("span", { class: "kind" }, kind), date),
          ),
          writesLine(m.writes),
          broken ? h("p", { class: "warn" }, h("strong", {}, "Broken. "), m.error ?? "") : null,
          codeDetails(m),
          h("div", { class: "actions" },
            broken ? h("button", { class: "primary", type: "button", onclick: () => fixMod(m) }, "Fix") : null,
            h("button", { class: "secondary", type: "button", onclick: () => removeMod(m) }, "Remove"),
          ),
        ),
      );
    }
  }

  async function removeMod(m: Mod) {
    try {
      await api("DELETE", `/mods/${m.id}`);
      unload(m.id);
      mods = mods.filter((x) => x.id !== m.id);
      setKeptCss(mods);
      renderMods();
      mineTab.focus();
    } catch (e) {
      say("error", (e as Error).message);
    }
  }

  function fixMod(m: Mod) {
    showTab(false);
    setTarget(null);
    send(`Fix “${m.summary}”`, m);
  }

  // --- Changes to the app's data: the user's OK, and failures ---
  let asking = Promise.resolve();
  onConfirmWrite((req) => {
    const answer = asking.then(
      () =>
        new Promise<boolean>((resolve) => {
          const from = (pending?.id === req.mod ? pending.summary : mods.find((m) => m.id === req.mod)?.summary) ?? "a customization";
          const done = (ok: boolean) => {
            confirmBox.hidden = true;
            confirmBox.replaceChildren();
            resolve(ok);
          };
          // isTrusted: a mod can reach this shadow root and call .click(), but can't fake a real click.
          const allow = h("button", { class: "primary", type: "button", onclick: (e: Event) => e.isTrusted && done(true) }, "Allow");
          const block = h("button", { class: "secondary", type: "button", onclick: () => done(false) }, "Block");
          confirmBox.replaceChildren(
            h("p", { class: "eyebrow" }, req.preview ? "Preview wants to change data" : "Change data?"),
            h("p", { class: "summary" }, req.does),
            h("pre", {}, h("code", {}, `${req.method} ${req.url}${req.body ? `\n${req.body.slice(0, 400)}` : ""}`)),
            h("p", { class: "from" }, `From “${from}”`),
            h("div", { class: "actions" }, allow, block),
          );
          confirmBox.onkeydown = (e) => e.key === "Escape" && (e.preventDefault(), done(false));
          confirmBox.hidden = false;
          allow.focus();
        }),
    );
    asking = answer.then(() => {});
    return answer;
  });

  let noticeTimer = 0;
  onNotice((message) => {
    notice.textContent = message;
    notice.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => (notice.hidden = true), 6000);
  });

  modsLoaded.then((loaded) => {
    mods = loaded.map((m) => (errors.has(m.id) ? { ...m, status: "broken", error: errors.get(m.id)! } : m));
    renderMods();
  });
}
