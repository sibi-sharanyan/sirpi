import { createHmac, timingSafeEqual } from "node:crypto";
import type { AppApi } from "./openapi";

export const signUser = (secret: string, user: string) =>
  createHmac("sha256", secret).update(user).digest("hex");

export function verifyUser(secret: string, user: string | null, hash: string | null) {
  if (!user || !hash) return false;
  const a = Buffer.from(signUser(secret, user));
  const b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Each rule: [pattern, message shown to the end user].
const CSS_RULES: [RegExp, string][] = [
  [/\\/, "CSS escapes (\\) aren't allowed."],
  [/url\(/, "CSS can't use url( because it can load outside resources and leak page data."],
  [/image-set\(/, "CSS can't use image-set( because it can load outside resources."],
  [/@import/, "CSS can't use @import."],
  [/@font-face/, "CSS can't use @font-face."],
  [/\[\s*([\w*-]*\|)?\s*value\b/, "CSS can't select on [value] attributes (that can leak what you type)."],
];

export function checkCss(css: string): string | null {
  const raw = css.toLowerCase();
  // Check with and without comments: "/*" inside a string isn't a comment, and a comment can split a token.
  const stripped = raw.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const [re, msg] of CSS_RULES) if (re.test(raw) || re.test(stripped)) return msg;
  return null;
}

const NETWORK = "JS must use sirpi.fetch (to read) or sirpi.call (for the app's API) for network requests.";

const JS_RULES: [RegExp, string][] = [
  [/\beval\b/, "JS can't use eval."],
  [/\bFunction\s*\(/, "JS can't use new Function."],
  [/\bimport\s*\(/, "JS can't use import()."],
  [/\\(x|u|\/)/, "JS can't use \\x, \\u or \\/ escapes."],
  [/document[^;]{0,40}(?<![\w-])cookie(?![\w-])|(?<![\w-])cookie(?![\w-])[^;]{0,40}document/, "JS can't read or write document.cookie."],
  [/\b(localStorage|sessionStorage)\b/, "JS can't use localStorage or sessionStorage."],
  [/\b(XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/, NETWORK],
  [/(?<!sirpi\s*\.\s*)\bfetch\b/, NETWORK],
  [/\bsirpi\s*\.\s*fetch\s*\([^)]*\bmethod\s*:\s*["'`](?!(GET|HEAD)["'`])/i, "sirpi.fetch only reads. To change data, use sirpi.call with one of the app's endpoints."],
  [/\.\s*(submit|requestSubmit)\s*\(|<form\b|createElement\s*\(\s*["'`]form\b/i, "JS can't create or submit forms. Use sirpi.call to change data."],
  [/sirpiHeaders|__sirpi/, "JS can't use sirpi's internals."],
  [/\blocation\s*\.\s*reload\b/, "JS can't reload the page (that would end the preview). Update the elements that changed instead."],
  [/['"`]\/\/[\w-]/, "JS can't use protocol-relative URLs."],
];

const transpiler = new Bun.Transpiler({ loader: "js" });

export function checkJs(js: string, hostOrigin: string, api: AppApi | null = null): string | null {
  try {
    transpiler.transformSync(`function __mod(sirpi) {\n${js}\n}`);
  } catch (e) {
    return `JS has a syntax error: ${(e as Error).message}`;
  }
  for (const [re, msg] of JS_RULES) if (re.test(js)) return msg;
  for (const [url] of js.matchAll(/\b(?:https?|wss?):\/\/[^\s'"`<>)\\]+/gi)) {
    let origin = "";
    try {
      origin = new URL(url).origin;
    } catch {}
    if (origin !== hostOrigin) return `JS can't talk to ${url}; only ${hostOrigin} is allowed.`;
  }
  // Every sirpi.call names its endpoint as a plain string, so what a mod can change is known before it runs.
  for (const m of js.matchAll(/\bsirpi\s*\.\s*call\b(\s*\(\s*(?:(["'`])([^"'`$\\]*)\2)?)?/g)) {
    if (!api) return "This app hasn't shared its API with sirpi, so sirpi.call isn't available. Use sirpi.fetch to read.";
    if (!m[1]) return 'Call sirpi.call directly, like sirpi.call("GET /api/orders").';
    const key = m[3];
    if (key === undefined) return 'Write sirpi.call\'s endpoint as a plain string, like sirpi.call("GET /api/orders").';
    if (!api.endpoints.some((e) => e.key === key)) return `"${key}" isn't one of the app's endpoints that customizations may call.`;
  }
  return null;
}

export function checkMod(mod: { css?: string; js?: string }, opts: { jsOn: boolean; hostOrigin: string; api?: AppApi | null }) {
  if (mod.js && !opts.jsOn) return "This site only allows style (CSS) changes, not scripts.";
  return (mod.css && checkCss(mod.css)) || (mod.js && checkJs(mod.js, opts.hostOrigin, opts.api)) || null;
}

/** All of a user's JS mods as one script. Each runs in its own try/catch so one broken mod can't stop the rest. */
export const compileMods = (mods: { id: string; js: string }[]) =>
  mods
    .filter((m) => m.js)
    .map((m) => {
      const id = JSON.stringify(m.id);
      return `try { __sirpi.mod(${id}, function (sirpi) {\n${m.js}\n}); } catch (e) { __sirpi.report(${id}, e); }`;
    })
    .join("\n");
