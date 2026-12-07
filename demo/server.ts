// Demo host app: a coffee roaster's wholesale dashboard that embeds sirpi.
import { signUser } from "../src/checks";

const SIRPI_URL = process.env.SIRPI_URL ?? "http://localhost:3000";
const SECRET = process.env.SIRPI_SECRET ?? "dev-secret";
const NAMES: Record<string, string> = { alice: "Alice Moreau", bob: "Bob Okafor" };

const ORDERS = [
  { id: 1048, cafe: "Little Owl Café", coffee: "Ethiopia Guji", kg: 12, total: 486.0, status: "Roasting", placed: "2026-12-07" },
  { id: 1047, cafe: "Fern & Field", coffee: "Colombia Huila", kg: 20, total: 690.0, status: "Packed", placed: "2026-12-06" },
  { id: 1046, cafe: "Tram Stop Coffee", coffee: "House Espresso", kg: 30, total: 945.0, status: "Shipped", placed: "2026-12-06" },
  { id: 1045, cafe: "The Reading Room", coffee: "Kenya Nyeri", kg: 6, total: 291.0, status: "Awaiting payment", placed: "2026-12-05" },
  { id: 1044, cafe: "Harbour Bakehouse", coffee: "Decaf Sugarcane", kg: 8, total: 312.0, status: "Shipped", placed: "2026-12-04" },
  { id: 1043, cafe: "Little Owl Café", coffee: "House Espresso", kg: 24, total: 756.0, status: "Shipped", placed: "2026-12-03" },
  { id: 1042, cafe: "Seven Hills Deli", coffee: "Brazil Cerrado", kg: 15, total: 412.5, status: "Shipped", placed: "2026-12-02" },
];

const CUSTOMERS = [
  { name: "Little Owl Café", city: "Leeds", orders: 31, since: "2023" },
  { name: "Fern & Field", city: "York", orders: 18, since: "2024" },
  { name: "Tram Stop Coffee", city: "Sheffield", orders: 44, since: "2022" },
  { name: "The Reading Room", city: "Harrogate", orders: 9, since: "2025" },
  { name: "Harbour Bakehouse", city: "Whitby", orders: 12, since: "2024" },
  { name: "Seven Hills Deli", city: "Sheffield", orders: 22, since: "2023" },
];

const EVENTS = [
  "Little Owl Café placed order #1048",
  "Batch R-221 finished roasting (Colombia Huila, 60 kg)",
  "Fern & Field paid invoice INV-0392",
  "Order #1046 left the roastery with DPD",
  "Tram Stop Coffee asked about a decaf sample",
  "Green beans delivered: 6 sacks of Kenya Nyeri",
  "The Reading Room opened invoice INV-0395",
];

// The feed shifts every few seconds so the page visibly re-renders.
function activity() {
  const tick = Math.floor(Date.now() / 3000);
  return Array.from({ length: 6 }, (_, i) => ({
    id: tick - i,
    text: EVENTS[(tick - i) % EVENTS.length],
    minutesAgo: i === 0 ? 0 : i * 7 + (tick % 5),
  }));
}

const userFrom = (req: Request) => {
  const asParam = new URL(req.url).searchParams.get("as");
  const cookie = req.headers.get("cookie")?.match(/(?:^|;\s*)as=([\w-]+)/)?.[1];
  const user = asParam ?? cookie ?? "alice";
  return /^[\w-]{1,40}$/.test(user) ? user : "alice";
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
<title>Halden Roasters · Wholesale</title>
<script src="${SIRPI_URL}/sirpi.js" data-user="${user}" data-hash="${signUser(SECRET, user)}"></script>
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
      "/api/orders": () => Response.json({ orders: ORDERS }),
      "/api/customers": () => Response.json({ customers: CUSTOMERS }),
      "/api/activity": () => Response.json({ events: activity() }),
      "/app.js": () => new Response(Bun.file(`${import.meta.dir}/public/app.js`)),
      "/app.css": () => new Response(Bun.file(`${import.meta.dir}/public/app.css`)),
      "/favicon.ico": () => new Response(null, { status: 204 }),
    },
    fetch: page,
  });
}

if (import.meta.main) {
  const server = startDemo(Number(process.env.DEMO_PORT ?? 4000));
  console.log(`demo on ${server.url}`);
}
