// Demo host app: Halden, a coffee roaster's wholesale dashboard that embeds sirpi. The API is mock data.
import { signUser } from "../src/checks";
import { activity, cancelOrder, COFFEES, customers, invoices, markInvoicePaid, ORDER_STATUSES, orders, remindInvoice, roasts, setOrderStatus } from "./data";

const SIRPI_URL = process.env.SIRPI_URL ?? "http://localhost:3000";
const SECRET = process.env.SIRPI_SECRET ?? "dev-secret";
const NAMES: Record<string, string> = { alice: "Alice Moreau", bob: "Bob Okafor", sam: "Sam Patel", jo: "Jo Lindqvist", ravi: "Ravi Menon" };

const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#251d19"/><g transform="rotate(28 16 16)"><ellipse cx="16" cy="16" rx="7" ry="10" fill="#b5322a"/><path d="M15 7c3 4-1 14 1 18" stroke="#251d19" stroke-width="2" fill="none" stroke-linecap="round"/></g></svg>`;

const userFrom = (req: Request) => {
  const asParam = new URL(req.url).searchParams.get("as");
  const cookie = req.headers.get("cookie")?.match(/(?:^|;\s*)as=([\w-]+)/)?.[1];
  const user = asParam ?? cookie ?? "alice";
  return /^[\w-]{1,40}$/.test(user) ? user : "alice";
};

// Writes need the page's CSRF token, like most real apps. sirpi gets it from window.sirpiHeaders (see app.js).
const csrfFor = (user: string) => signUser(SECRET, `csrf:${user}`).slice(0, 32);
const fail = (status: number, error: string) => Response.json({ error }, { status });

/** A write route: checks the CSRF token and passes the acting user's name. */
const write =
  (handler: (req: Bun.BunRequest, who: string) => Response | Promise<Response>) => (req: Bun.BunRequest) => {
    const user = userFrom(req);
    if (req.headers.get("x-csrf-token") !== csrfFor(user)) return fail(403, "Missing or wrong CSRF token.");
    return handler(req, NAMES[user] ?? user);
  };

function page(req: Request) {
  const user = userFrom(req);
  const strict = new URL(req.url).searchParams.get("csp") === "strict";
  const name = NAMES[user] ?? user;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Halden</title>
<meta name="csrf-token" content="${csrfFor(user)}">
<script src="${SIRPI_URL}/sirpi.js" data-user="${user}" data-hash="${signUser(SECRET, user)}" data-app="Halden"></script>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/app.css">
<script type="module" src="/app.js"></script>
</head>
<body data-user="${user}" data-name="${name}"><div id="app"></div></body>
</html>`;
  const headers: Record<string, string> = {
    "content-type": "text/html; charset=utf-8",
    "set-cookie": `as=${user}; Path=/; SameSite=Lax`,
  };
  if (strict)
    headers["content-security-policy"] =
      `default-src 'self'; script-src 'self' ${SIRPI_URL}; style-src 'self'; connect-src 'self' ${SIRPI_URL}; img-src 'self' data: blob:`;
  return new Response(html, { headers });
}

export function startDemo(port: number) {
  return Bun.serve({
    port,
    routes: {
      "/api/orders": () => Response.json({ orders: orders() }),
      "/api/invoices": () => Response.json({ invoices: invoices() }),
      "/api/inventory": () => Response.json({ coffees: COFFEES }),
      "/api/customers": () => Response.json({ customers: customers() }),
      "/api/roasts": () => Response.json({ roasts: roasts() }),
      "/api/activity": () => Response.json({ events: activity() }),
      "/api/orders/:id/status": {
        POST: write(async (req, who) => {
          const { status } = (await req.json().catch(() => ({}))) as { status?: string };
          if (!status || !ORDER_STATUSES.includes(status)) return fail(400, `Unknown status "${status}". Use ${ORDER_STATUSES.join(", ")}.`);
          const order = setOrderStatus(Number(req.params.id), status, who);
          return order ? Response.json({ order }) : fail(404, "No such order.");
        }),
      },
      "/api/orders/:id": {
        DELETE: write((req, who) => (cancelOrder(Number(req.params.id), who) ? Response.json({ ok: true }) : fail(404, "No such order."))),
      },
      "/api/invoices/:id/remind": {
        POST: write((req, who) => {
          const sent = remindInvoice(req.params.id ?? "", who);
          if (sent === "paid") return fail(409, `${req.params.id} is already paid.`);
          return sent ? Response.json(sent) : fail(404, "No such invoice.");
        }),
      },
      "/api/invoices/:id/paid": {
        POST: write((req, who) => {
          const invoice = markInvoicePaid(req.params.id ?? "", who);
          return invoice ? Response.json({ invoice }) : fail(404, "No such invoice.");
        }),
      },
      "/openapi.yaml": () => new Response(Bun.file(`${import.meta.dir}/openapi.yaml`), { headers: { "content-type": "application/yaml" } }),
      "/app.js": () => new Response(Bun.file(`${import.meta.dir}/public/app.js`)),
      "/app.css": () => new Response(Bun.file(`${import.meta.dir}/public/app.css`)),
      "/favicon.svg": () => new Response(FAVICON, { headers: { "content-type": "image/svg+xml" } }),
    },
    fetch: page,
  });
}

if (import.meta.main) {
  const server = startDemo(Number(process.env.DEMO_PORT ?? 4000));
  console.log(`demo on ${server.url}`);
}
