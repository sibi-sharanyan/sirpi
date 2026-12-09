// Mock data for the demo. Deterministic, with dates relative to today so it always looks current.
// Phone numbers are from Ofcom's ranges reserved for drama, so none belong to anyone.

const DAY = 86_400_000;
// Local calendar dates (not UTC), so "today" matches the clock of whoever is running the demo.
const localIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const isoDaysAgo = (n: number) => localIso(new Date(Date.now() - n * DAY));

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const COFFEES = [
  { sku: "ETH-GUJ", name: "Ethiopia Guji", origin: "Guji, Ethiopia", process: "Natural", roast: "Light", roastedKg: 46, greenKg: 180, pricePerKg: 40.5 },
  { sku: "COL-HUI", name: "Colombia Huila", origin: "Huila, Colombia", process: "Washed", roast: "Medium", roastedKg: 72, greenKg: 420, pricePerKg: 34.5 },
  { sku: "HSE-ESP", name: "House Espresso", origin: "Brazil and Colombia", process: "Blend", roast: "Medium-dark", roastedKg: 118, greenKg: 640, pricePerKg: 31.5 },
  { sku: "KEN-NYE", name: "Kenya Nyeri", origin: "Nyeri, Kenya", process: "Washed", roast: "Light", roastedKg: 14, greenKg: 60, pricePerKg: 48.5 },
  { sku: "DEC-SUG", name: "Decaf Sugarcane", origin: "Caldas, Colombia", process: "Sugarcane EA", roast: "Medium", roastedKg: 8, greenKg: 120, pricePerKg: 39 },
  { sku: "BRA-CER", name: "Brazil Cerrado", origin: "Cerrado Mineiro, Brazil", process: "Natural", roast: "Medium-dark", roastedKg: 64, greenKg: 510, pricePerKg: 27.5 },
  { sku: "GUA-HUE", name: "Guatemala Huehuetenango", origin: "Huehuetenango, Guatemala", process: "Washed", roast: "Medium", roastedKg: 31, greenKg: 240, pricePerKg: 36 },
  { sku: "RWA-NYA", name: "Rwanda Nyamasheke", origin: "Nyamasheke, Rwanda", process: "Washed", roast: "Light", roastedKg: 18, greenKg: 90, pricePerKg: 42 },
  { sku: "SUM-MAN", name: "Sumatra Mandheling", origin: "North Sumatra, Indonesia", process: "Wet-hulled", roast: "Dark", roastedKg: 27, greenKg: 150, pricePerKg: 33 },
  { sku: "CRI-TAR", name: "Costa Rica Tarrazú", origin: "Tarrazú, Costa Rica", process: "Honey", roast: "Light-medium", roastedKg: 22, greenKg: 130, pricePerKg: 38 },
];

const CAFES = [
  { name: "Little Owl Café", contact: "Priya Shah", email: "priya@littleowlcafe.co.uk", phone: "0113 496 0182", city: "Leeds", since: 2023 },
  { name: "Fern & Field", contact: "Tom Hargreaves", email: "tom@fernandfield.co.uk", phone: "01632 960 214", city: "York", since: 2024 },
  { name: "Tram Stop Coffee", contact: "Aisha Bello", email: "aisha@tramstopcoffee.co.uk", phone: "0114 496 0930", city: "Sheffield", since: 2022 },
  { name: "The Reading Room", contact: "Gareth Lewis", email: "orders@thereadingroom.co.uk", phone: "01632 960 045", city: "Harrogate", since: 2025 },
  { name: "Harbour Bakehouse", contact: "Megan Clarke", email: "megan@harbourbakehouse.co.uk", phone: "01632 960 377", city: "Whitby", since: 2024 },
  { name: "Seven Hills Deli", contact: "Marco Ricci", email: "marco@sevenhillsdeli.co.uk", phone: "0114 496 0120", city: "Sheffield", since: 2023 },
  { name: "Kiln Street Kitchen", contact: "Sofia Nowak", email: "sofia@kilnstreetkitchen.co.uk", phone: "0113 496 0851", city: "Leeds", since: 2025 },
  { name: "Moorside Books", contact: "Helen Ashworth", email: "helen@moorsidebooks.co.uk", phone: "01632 960 912", city: "Haworth", since: 2023 },
  { name: "North Bar Canteen", contact: "Danny O'Neill", email: "danny@northbarcanteen.co.uk", phone: "0113 496 0099", city: "Leeds", since: 2022 },
  { name: "Saltaire Social", contact: "Imran Hussain", email: "imran@saltairesocial.co.uk", phone: "01632 960 336", city: "Saltaire", since: 2024 },
  { name: "Pennine Cycle Café", contact: "Rachel Moss", email: "rachel@penninecyclecafe.co.uk", phone: "01632 960 210", city: "Hebden Bridge", since: 2023 },
  { name: "Quayside Kiosk", contact: "Lewis Grant", email: "lewis@quaysidekiosk.co.uk", phone: "0191 498 0417", city: "Newcastle", since: 2025 },
];

type Order = { id: number; cafe: string; coffee: string; kg: number; total: number; status: string; placed: string };

// The newest orders are written out so the demo (and the e2e tests) have known rows at the top.
const RECENT: [number, string, string, number, string, number][] = [
  [1048, "Little Owl Café", "Ethiopia Guji", 12, "Roasting", 0],
  [1047, "Fern & Field", "Colombia Huila", 20, "Packed", 1],
  [1046, "Tram Stop Coffee", "House Espresso", 30, "Shipped", 1],
  [1045, "The Reading Room", "Kenya Nyeri", 6, "Awaiting payment", 2],
  [1044, "Harbour Bakehouse", "Decaf Sugarcane", 8, "Shipped", 3],
  [1043, "Little Owl Café", "House Espresso", 24, "Shipped", 4],
  [1042, "Seven Hills Deli", "Brazil Cerrado", 15, "Shipped", 5],
];

const price = (coffee: string) => COFFEES.find((c) => c.name === coffee)!.pricePerKg;

function orderRows(): (Omit<Order, "placed"> & { ago: number })[] {
  const rand = rng(7);
  const rows = RECENT.map(([id, cafe, coffee, kg, status, ago]) => ({ id, cafe, coffee, kg, total: kg * price(coffee), status, ago }));
  let ago = 5;
  for (let id = 1041; id >= 1009; id--) {
    ago += 0.6 + rand() * 1.2;
    const coffee = COFFEES[Math.floor(rand() * COFFEES.length)]!.name;
    const kg = [6, 8, 10, 12, 15, 20, 24, 30][Math.floor(rand() * 8)]!;
    const status = ago < 9 && rand() < 0.25 ? "Awaiting payment" : "Shipped";
    rows.push({ id, cafe: CAFES[Math.floor(rand() * CAFES.length)]!.name, coffee, kg, total: kg * price(coffee), status, ago: Math.floor(ago) });
  }
  return rows;
}

// Changes made through the API (by sirpi mods, in the demo). In memory, so restarting resets the demo.
const statusOf = new Map<number, string>();
const cancelled = new Set<number>();
const paidInvoices = new Set<string>();
const changes: { text: string; at: number }[] = [];
const logChange = (text: string) => changes.push({ text, at: Date.now() });

export function orders(): Order[] {
  return orderRows()
    .filter((o) => !cancelled.has(o.id))
    .map(({ ago, ...o }) => ({ ...o, status: statusOf.get(o.id) ?? o.status, placed: isoDaysAgo(ago) }));
}

export const ORDER_STATUSES = ["Roasting", "Packed", "Shipped"];

export function setOrderStatus(id: number, status: string, who: string) {
  const order = orders().find((o) => o.id === id);
  if (!order) return null;
  statusOf.set(id, status);
  logChange(`${who} marked order #${id} ${status.toLowerCase()}`);
  return { ...order, status };
}

export function cancelOrder(id: number, who: string) {
  if (!orders().some((o) => o.id === id)) return false;
  cancelled.add(id);
  logChange(`${who} cancelled order #${id}`);
  return true;
}

export function remindInvoice(id: string, who: string) {
  const invoice = invoices().find((i) => i.id === id);
  if (!invoice || invoice.status === "Paid") return invoice ? "paid" : null;
  const cafe = CAFES.find((c) => c.name === invoice.cafe)!;
  logChange(`${who} sent ${cafe.contact} a reminder for ${id}`);
  return { invoice, sentTo: cafe.email };
}

export function markInvoicePaid(id: string, who: string) {
  const invoice = invoices().find((i) => i.id === id);
  if (!invoice) return null;
  paidInvoices.add(id);
  logChange(`${who} marked ${id} paid`);
  return { ...invoice, status: "Paid" };
}

export function invoices() {
  const rand = rng(17);
  return orderRows()
    .filter((o) => o.status === "Shipped" || o.status === "Awaiting payment")
    .map((o, i) => {
      const issuedAgo = o.ago - 1;
      const dueAgo = issuedAgo - 14; // Net 14. Negative means due in the future.
      const paid = o.status !== "Awaiting payment" && (dueAgo >= 0 ? rand() >= 0.2 : rand() < 0.3);
      return {
        id: `INV-${String(395 - i).padStart(4, "0")}`,
        cafe: o.cafe,
        order: o.id,
        issued: isoDaysAgo(Math.max(issuedAgo, 0)),
        due: isoDaysAgo(dueAgo),
        amount: o.total,
        status: paid ? "Paid" : dueAgo > 0 ? "Overdue" : "Due",
      };
    })
    .map((inv) => (paidInvoices.has(inv.id) ? { ...inv, status: "Paid" } : inv));
}

export function customers() {
  const all = orders();
  return CAFES.map((c, i) => {
    const mine = all.filter((o) => o.cafe === c.name);
    return {
      ...c,
      orders: mine.length + 6 + ((i * 7) % 23), // Plus history from before this dataset starts.
      lastOrder: mine[0]?.placed ?? isoDaysAgo(40 + i),
      lifetimeValue: Math.round(mine.reduce((s, o) => s + o.total, 0) + 2400 + ((i * 1733) % 9000)),
    };
  });
}

// Kilograms roasted per day for the last 14 days. The roastery is closed on Sundays.
export function roasts() {
  const rand = rng(3);
  return Array.from({ length: 14 }, (_, i) => {
    const date = new Date(Date.now() - (13 - i) * DAY);
    const dow = date.getDay();
    const kg = dow === 0 ? 0 : dow === 6 ? Math.round(18 + rand() * 16) : Math.round(42 + rand() * 44);
    return { date: localIso(date), kg };
  });
}

const EVENTS = [
  "Little Owl Café placed order #1048",
  "Batch R-221 finished roasting (Colombia Huila, 60 kg)",
  "Fern & Field paid invoice INV-0392",
  "Order #1046 left the roastery with DPD",
  "Tram Stop Coffee asked about a decaf sample",
  "Green beans delivered: 6 sacks of Kenya Nyeri",
  "The Reading Room opened invoice INV-0395",
];

// The feed shifts every few seconds so the page visibly re-renders. Real changes come first.
export function activity() {
  const tick = Math.floor(Date.now() / 3000);
  const real = changes
    .slice(-6)
    .reverse()
    .map((c) => ({ id: `c${c.at}`, text: c.text, minutesAgo: Math.floor((Date.now() - c.at) / 60_000) }));
  const made = Array.from({ length: 6 }, (_, i) => ({
    id: tick - i,
    text: EVENTS[(tick - i) % EVENTS.length],
    minutesAgo: i === 0 ? 0 : i * 7 + (tick % 5),
  }));
  return [...real, ...made].slice(0, 6);
}
