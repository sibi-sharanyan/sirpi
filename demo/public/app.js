// Demo SPA: client-side routing, data from the same-origin JSON API, and a re-render every 3s on the overview.
const app = document.getElementById("app");
const { user, name } = document.body.dataset;
const other = user === "bob" ? "alice" : "bob";
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const money = (n) => n.toLocaleString("en-GB", { style: "currency", currency: "GBP" });
const initials = (n) => n.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const STATUS = { Roasting: "roasting", Packed: "packed", Shipped: "shipped", "Awaiting payment": "waiting" };

let data = { orders: [], events: [], customers: [] };

const NAV = [
  ["/", "Overview"],
  ["/orders", "Orders"],
  ["/customers", "Customers"],
];

function shell() {
  app.innerHTML = `
  <aside class="sidebar">
    <a class="brand" href="/" data-link><span class="bean" aria-hidden="true"></span>Halden</a>
    <nav>${NAV.map(([href, label]) => `<a href="${href}" data-link>${label}</a>`).join("")}</nav>
    <div class="account">
      <span class="avatar">${esc(initials(name))}</span>
      <span class="who"><strong>${esc(name)}</strong><a href="/?as=${other}">Switch to ${other === "bob" ? "Bob" : "Alice"}</a></span>
    </div>
  </aside>
  <div class="main">
    <header class="topbar">
      <h1 id="title"></h1>
      <label class="search"><span class="visually-hidden">Search</span><input type="search" placeholder="Search orders and cafés"></label>
      <time>${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</time>
    </header>
    <main id="view"></main>
  </div>`;
}

const ordersTable = (orders) => `
  <table class="orders">
    <thead><tr><th>Order</th><th>Café</th><th>Coffee</th><th class="num">Kg</th><th class="num">Total</th><th>Status</th></tr></thead>
    <tbody>${orders
      .map(
        (o) => `<tr><td class="id">#${o.id}</td><td>${esc(o.cafe)}</td><td>${esc(o.coffee)}</td><td class="num">${o.kg}</td>
        <td class="num">${money(o.total)}</td><td><span class="pill ${STATUS[o.status]}">${esc(o.status)}</span></td></tr>`,
      )
      .join("")}</tbody>
  </table>`;

const VIEWS = {
  "/": {
    title: "Overview",
    render: () => {
      const open = data.orders.filter((o) => o.status !== "Shipped");
      const kg = data.orders.reduce((s, o) => s + o.kg, 0);
      const revenue = data.orders.reduce((s, o) => s + o.total, 0);
      return `
      <section class="ledger" aria-label="This week">
        <div><span>Open orders</span><strong>${open.length}</strong></div>
        <div><span>Roasted this week</span><strong>${kg} kg</strong></div>
        <div><span>Invoiced this week</span><strong>${money(revenue)}</strong></div>
      </section>
      <div class="grid">
        <section class="card orders-card">
          <div class="card-head"><h2>Recent orders</h2><a href="/orders" data-link>All orders</a></div>
          ${ordersTable(data.orders.slice(0, 5))}
        </section>
        <section class="card activity">
          <div class="card-head"><h2>Activity</h2><span class="live">Live</span></div>
          <ul class="feed">${data.events
            .map((e) => `<li><p>${esc(e.text)}</p><time>${e.minutesAgo ? `${e.minutesAgo} min ago` : "Just now"}</time></li>`)
            .join("")}</ul>
        </section>
      </div>`;
    },
  },
  "/orders": {
    title: "Orders",
    render: () => `<section class="card"><div class="card-head"><h2>All orders</h2></div>${ordersTable(data.orders)}</section>`,
  },
  "/customers": {
    title: "Customers",
    render: () => `
      <section class="card">
        <div class="card-head"><h2>Cafés</h2></div>
        <table class="customers">
          <thead><tr><th>Café</th><th>City</th><th class="num">Orders</th><th>Customer since</th></tr></thead>
          <tbody>${data.customers
            .map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.city)}</td><td class="num">${c.orders}</td><td>${c.since}</td></tr>`)
            .join("")}</tbody>
        </table>
      </section>`,
  },
};

const view = () => VIEWS[location.pathname] ?? VIEWS["/"];

function render() {
  document.getElementById("title").textContent = view().title;
  document.getElementById("view").innerHTML = view().render();
  for (const a of app.querySelectorAll("nav a")) a.toggleAttribute("aria-current", a.getAttribute("href") === location.pathname);
}

async function load() {
  const get = (path) => fetch(path).then((r) => r.json());
  if (location.pathname === "/customers") data.customers = (await get("/api/customers")).customers;
  else [data.orders, data.events] = await Promise.all([get("/api/orders").then((d) => d.orders), get("/api/activity").then((d) => d.events)]);
  render();
}

app.addEventListener("click", (e) => {
  const a = e.target.closest("a[data-link]");
  if (!a || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  history.pushState(null, "", a.getAttribute("href"));
  render();
  load();
});
addEventListener("popstate", () => (render(), load()));

shell();
render(); // Synchronous first paint so the layout exists at DOMContentLoaded.
load();
setInterval(() => location.pathname === "/" && load(), 3000);
