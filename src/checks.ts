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

// A refused mod has two messages. The detail goes to the model (so it can retry) and to the server log. The user only
// sees the plain reason for its kind: the exact rules stay private, so a refusal doesn't teach anyone how to get around them.
export type Kind = "outside" | "private" | "code" | "data" | "styleOnly" | "broken";
export type Problem = { kind: Kind; detail: string };

const REASONS: Record<Kind, string> = {
  outside: "It would load or send something outside this app.",
  private: "It would read private information, like cookies or what you type.",
  code: "It would run code in a way this app doesn't allow.",
  data: "It would change the app's data in a way the app doesn't allow.",
  styleOnly: "This app only allows style changes, like hiding, moving or restyling things.",
  broken: "Try describing it another way.",
};
/** What the user is told when a mod is refused. Never the rule itself. */
export const refusal = (p: Problem | null) => REASONS[p?.kind ?? "broken"];

type Rule = [RegExp, Kind, string];

const CSS_RULES: Rule[] = [
  [/\\/, "outside", "CSS escapes (\\) aren't allowed: they can hide url( and other loads."],
  [/url\(/, "outside", "CSS can't use url( because it can load outside resources and leak page data."],
  [/image-set\(/, "outside", "CSS can't use image-set( because it can load outside resources."],
  [/@import/, "outside", "CSS can't use @import."],
  [/@font-face/, "outside", "CSS can't use @font-face."],
  [/\[\s*([\w*-]*\|)?\s*value\b/, "private", "CSS can't select on [value] attributes (that can leak what the user types)."],
];

export function checkCss(css: string): Problem | null {
  const raw = css.toLowerCase();
  // Check with and without comments: "/*" inside a string isn't a comment, and a comment can split a token.
  const stripped = raw.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const [re, kind, detail] of CSS_RULES) if (re.test(raw) || re.test(stripped)) return { kind, detail };
  return null;
}

const NETWORK = "JS must use sirpi.fetch (to read) or sirpi.call (for the app's API) for network requests.";

const JS_RULES: Rule[] = [
  [/\beval\b/, "code", "JS can't use eval."],
  [/\bFunction\s*\(/, "code", "JS can't use new Function."],
  [/\bimport\s*\(/, "code", "JS can't use import()."],
  [/\\(x|u|\/)/, "code", "JS can't use \\x, \\u or \\/ escapes."],
  [/document[^;]{0,40}(?<![\w-])cookie(?![\w-])|(?<![\w-])cookie(?![\w-])[^;]{0,40}document/, "private", "JS can't read or write document.cookie."],
  [/\b(localStorage|sessionStorage)\b/, "private", "JS can't use localStorage or sessionStorage."],
  [/\b(XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/, "outside", NETWORK],
  [/(?<!sirpi\s*\.\s*)\bfetch\b/, "code", NETWORK],
  [/\bsirpi\s*\.\s*fetch\s*\([^)]*\bmethod\s*:\s*["'`](?!(GET|HEAD)["'`])/i, "data", "sirpi.fetch only reads. To change data, use sirpi.call with one of the app's endpoints."],
  [/\.\s*(submit|requestSubmit)\s*\(|<form\b|createElement\s*\(\s*["'`]form\b/i, "data", "JS can't create or submit forms. Use sirpi.call to change data."],
  [/sirpiHeaders|__sirpi/, "code", "JS can't use sirpi's internals."],
  [/\blocation\s*\.\s*reload\b/, "code", "JS can't reload the page (that would end the preview). Update the elements that changed instead."],
  [/['"`]\/\/[\w-]/, "outside", "JS can't use protocol-relative URLs."],
];

const transpiler = new Bun.Transpiler({ loader: "js" });

export function checkJs(js: string, hostOrigin: string, api: AppApi | null = null): Problem | null {
  try {
    transpiler.transformSync(`function __mod(sirpi) {\n${js}\n}`);
  } catch (e) {
    return { kind: "broken", detail: `JS has a syntax error: ${(e as Error).message}` };
  }
  for (const [re, kind, detail] of JS_RULES) if (re.test(js)) return { kind, detail };
  for (const [url] of js.matchAll(/\b(?:https?|wss?):\/\/[^\s'"`<>)\\]+/gi)) {
    let origin = "";
    try {
      origin = new URL(url).origin;
    } catch {}
    if (origin !== hostOrigin) return { kind: "outside", detail: `JS can't talk to ${url}; only ${hostOrigin} is allowed.` };
  }
  // Every sirpi.call names its endpoint as a plain string, so what a mod can change is known before it runs.
  const data = (detail: string): Problem => ({ kind: "data", detail });
  for (const m of js.matchAll(/\bsirpi\s*\.\s*call\b(\s*\(\s*(?:(["'`])([^"'`$\\]*)\2)?)?/g)) {
    if (!api) return data("This app hasn't shared its API with sirpi, so sirpi.call isn't available. Use sirpi.fetch to read.");
    if (!m[1]) return data('Call sirpi.call directly, like sirpi.call("GET /api/orders").');
    const key = m[3];
    if (key === undefined) return data('Write sirpi.call\'s endpoint as a plain string, like sirpi.call("GET /api/orders").');
    if (!api.endpoints.some((e) => e.key === key)) return data(`"${key}" isn't one of the app's endpoints that customizations may call.`);
  }
  return null;
}

export function checkMod(mod: { css?: string; js?: string }, opts: { jsOn: boolean; hostOrigin: string; api?: AppApi | null }): Problem | null {
  if (mod.js && !opts.jsOn) return { kind: "styleOnly", detail: "This site only allows style (CSS) changes, not scripts." };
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
