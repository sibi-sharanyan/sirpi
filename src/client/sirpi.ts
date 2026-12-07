// sirpi client runtime (MIT). Loaded synchronously in <head> by the host page.
import { describeApis, recordApis } from "./apis";
import { mountPanel } from "./panel";

type Cleanup = (() => void) | void;
export type Mod = { id: string; css: string; js: string; summary: string; prompt: string; status: string; error: string | null; created_at: number };

const tag = document.currentScript as HTMLScriptElement;
const ORIGIN = new URL(tag.src).origin;
const user = tag.dataset.user ?? "";
const auth = `user=${encodeURIComponent(user)}&hash=${encodeURIComponent(tag.dataset.hash ?? "")}`;
const cacheKey = `sirpi:css:${user}`;

// 1. Apply cached CSS before first paint so hidden things never flash.
const keptSheet = new CSSStyleSheet();
const previewSheet = new CSSStyleSheet();
const uiSheet = new CSSStyleSheet();
keptSheet.replaceSync(localStorage.getItem(cacheKey) ?? "");
uiSheet.replaceSync(`.sirpi-btn{font:inherit;font-size:.875em;line-height:1.2;color:inherit;background:transparent;
border:1px solid color-mix(in srgb,currentColor 30%,transparent);border-radius:6px;padding:.45em .85em;cursor:pointer}
.sirpi-btn:hover{background:color-mix(in srgb,currentColor 8%,transparent)}
.sirpi-btn:focus-visible{outline:2px solid color-mix(in srgb,currentColor 60%,transparent);outline-offset:2px}`);
document.adoptedStyleSheets = [...document.adoptedStyleSheets, uiSheet, keptSheet, previewSheet];

// 2. Record the host's own API calls (shapes only).
const apiStore = recordApis(window);

// 3. Server API.
export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${ORIGIN}${path}${path.includes("?") ? "&" : "?"}${auth}`, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({ error: `Request failed (${res.status})` }));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}

// 4. The mod runtime: sirpi.on / sirpi.route / sirpi.fetch / sirpi.ui.
type Watch = { selector: string; fn: (el: Element) => unknown; live: Map<Element, Cleanup>; matched: boolean; id: string };
const watches = new Set<Watch>();
const routes = new Set<() => void>();
const running = new Map<string, Cleanup[]>();
const errorListeners = new Set<(id: string, message: string) => void>();
const reported = new Set<string>();

export function report(id: string, err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  console.warn(`[sirpi] mod ${id}:`, err);
  if (reported.has(id + message)) return;
  reported.add(id + message);
  errorListeners.forEach((l) => l(id, message));
  api("POST", "/errors", { id, message }).catch(() => {});
}

/** Calls fn, routing sync throws and async rejections to report(). Returns fn's result if it's a cleanup. */
function safe(id: string, fn: () => unknown): Cleanup {
  try {
    const r = fn();
    if (r instanceof Promise) r.catch((e) => report(id, e));
    return typeof r === "function" ? (r as () => void) : undefined;
  } catch (e) {
    report(id, e);
  }
}

function scan() {
  for (const w of watches) {
    for (const [el, cleanup] of w.live)
      // Only on disconnect: cleaning up when an element stops matching can loop forever with
      // mods like on("tr:not(.done)", el => { el.classList.add("done"); return () => ... }).
      if (!el.isConnected) {
        w.live.delete(el);
        if (cleanup) safe(w.id, cleanup);
      }
    for (const el of document.querySelectorAll(w.selector))
      if (!w.live.has(el)) {
        w.matched = true;
        w.live.set(el, undefined); // Mark first so a re-entrant scan from fn's own DOM changes skips it.
        w.live.set(el, safe(w.id, () => w.fn(el)));
      }
  }
}
new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true, attributes: true });

function decode(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function matchRoute(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.replace(/\/$/, "").split("/");
  const s = path.replace(/\/$/, "").split("/");
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i] === "*") return params;
    if (p[i]!.startsWith(":") && s[i]) params[p[i]!.slice(1)] = decode(s[i]!);
    else if (p[i] !== s[i]) return null;
  }
  return p.length === s.length ? params : null;
}

const routeChanged = () => routes.forEach((check) => check());
for (const m of ["pushState", "replaceState"] as const) {
  const original = history[m];
  history[m] = function (...args: Parameters<History["pushState"]>) {
    original.apply(this, args);
    routeChanged();
  };
}
addEventListener("popstate", routeChanged);

function once(fn: () => void) {
  let done = false;
  return () => {
    if (!done) (done = true), fn();
  };
}

function makeApi(id: string, disposers: Cleanup[]) {
  return {
    on(selector: string, fn: (el: Element) => unknown) {
      document.querySelector(selector); // Throws on an invalid selector, which reports the mod as broken.
      const w: Watch = { selector, fn, live: new Map(), matched: false, id };
      watches.add(w);
      const timer = setTimeout(() => {
        if (!w.matched && watches.has(w)) report(id, new Error(`Nothing on the page matches "${selector}".`));
      }, 4000);
      const off = once(() => {
        clearTimeout(timer);
        watches.delete(w);
        for (const cleanup of w.live.values()) if (cleanup) safe(id, cleanup);
      });
      disposers.push(off);
      scan();
      return off;
    },
    route(pattern: string, fn: (params: Record<string, string>) => unknown) {
      let active: { key: string; cleanup: Cleanup } | null = null;
      const check = () => {
        const params = matchRoute(pattern, location.pathname);
        const key = params && JSON.stringify(params);
        if (active && active.key !== key) {
          if (active.cleanup) safe(id, active.cleanup);
          active = null;
        }
        if (params && !active) {
          active = { key: key!, cleanup: undefined }; // Set first so a re-entrant check sees it as active.
          active.cleanup = safe(id, () => fn(params));
        }
      };
      routes.add(check);
      const off = once(() => {
        routes.delete(check);
        if (active?.cleanup) safe(id, active.cleanup);
      });
      disposers.push(off);
      check();
      return off;
    },
    fetch(input: string, init?: RequestInit) {
      if (new URL(input, location.href).origin !== location.origin) throw new Error("sirpi.fetch only reaches this site.");
      return fetch(input, { credentials: "same-origin", ...init });
    },
    ui: {
      button(label: string, onClick: (e: MouseEvent) => unknown) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "sirpi-btn";
        b.textContent = label;
        b.addEventListener("click", (e) => safe(id, () => onClick(e)));
        return b;
      },
    },
  };
}

export function unload(id: string) {
  const disposers = running.get(id);
  running.delete(id);
  disposers?.reverse().forEach((d) => d && safe(id, d));
}

const runtime = {
  mod(id: string, fn: (sirpi: ReturnType<typeof makeApi>) => Cleanup) {
    unload(id);
    const disposers: Cleanup[] = [];
    running.set(id, disposers);
    const cleanup = fn(makeApi(id, disposers));
    if (typeof cleanup === "function") disposers.push(cleanup);
  },
  report,
};
(window as unknown as { __sirpi: typeof runtime }).__sirpi = runtime;

export function loadScript(path: string) {
  const s = document.createElement("script");
  s.src = `${ORIGIN}${path}?${auth}`;
  s.onload = s.onerror = () => s.remove();
  document.head.append(s);
}

export function setKeptCss(mods: Mod[]) {
  const css = mods.map((m) => m.css).filter(Boolean).join("\n");
  keptSheet.replaceSync(css);
  localStorage.setItem(cacheKey, css);
}
export const setPreviewCss = (css: string) => previewSheet.replaceSync(css);
export const onModError = (fn: (id: string, message: string) => void) => errorListeners.add(fn);
export const recentApis = () => describeApis(apiStore);

// 5. Refresh from the server, run JS mods, and mount the panel.
const modsLoaded = api<Mod[]>("GET", "/mods").then(
  (mods) => (setKeptCss(mods), mods),
  (e) => {
    if (/hash/i.test(e.message)) localStorage.removeItem(cacheKey), keptSheet.replaceSync("");
    console.warn("[sirpi]", e.message);
    return [] as Mod[];
  },
);
loadScript("/u.js");
const mount = () => mountPanel(modsLoaded);
if (document.body) mount();
else addEventListener("DOMContentLoaded", mount);
