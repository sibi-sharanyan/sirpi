// URL building for sirpi.call. Kept apart from the runtime so it can be unit tested without a DOM.

/** Fills {name} placeholders from params (URL-encoded); the remaining params become the query string. */
export function buildUrl(path: string, params: Record<string, unknown> = {}) {
  const rest = { ...params };
  const filled = path.replace(/\{([^}]+)\}/g, (_, name: string) => {
    const v = rest[name];
    delete rest[name];
    if (v === undefined || v === null || v === "") throw new Error(`sirpi.call needs a value for "${name}".`);
    const s = String(v);
    // The browser would resolve these as path segments and send the request somewhere else.
    if (s === "." || s === "..") throw new Error(`sirpi.call: "${name}" can't be "${s}".`);
    return encodeURIComponent(s);
  });
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(rest))
    if (v !== undefined && v !== null) for (const x of Array.isArray(v) ? v : [v]) query.append(k, String(x));
  const qs = query.toString();
  return qs ? `${filled}?${qs}` : filled;
}
