// Halden demo SPA: client-side routing, data from the same-origin mock JSON API, a re-render every 3s on the
// overview (to prove sirpi mods survive re-renders), and polling elsewhere so changes from customizations show up.
const app = document.getElementById("app");
const { user, name: userName } = document.body.dataset;
const other = user === "bob" ? "alice" : "bob";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const money = (n) => n.toLocaleString("en-GB", { style: "currency", currency: "GBP" });
const kg = (n) => `${n.toLocaleString("en-GB")} kg`;
const date = (iso) => new Date(`${iso}T00:00`); // Local midnight, not UTC.
const day = (iso) => date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const initials = (n) => n.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const pill = (status) => `<span class="pill ${status.toLowerCase().replace(/\s+/g, "-")}">${esc(status)}</span>`;

// How this app authenticates writes. sirpi calls it for each request a customization makes.
window.sirpiHeaders = () => ({ "x-csrf-token": document.querySelector('meta[name="csrf-token"]').content });

const API = { orders: "/api/orders", invoices: "/api/invoices", coffees: "/api/inventory", customers: "/api/customers", events: "/api/activity", roasts: "/api/roasts" };
const data = { orders: [], invoices: [], coffees: [], customers: [], events: [], roasts: [] };
let query = "";
let orderFilter = "All";

const ICONS = {
  "/": '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  "/orders": '<path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/>',
  "/invoices": '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  "/inventory": '<path d="M7 4h10l2 4v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V8z"/><path d="M5 8h14M10 12h4"/>',
  "/customers": '<path d="M4 10h16l-1.5-5h-13z"/><path d="M5 10v10h14V10M10 20v-5h4v5"/>',
};
const NAV = [
  ["/", "Overview"],
  ["/orders", "Orders", () => data.orders.filter((o) => o.status !== "Shipped").length],
  ["/invoices", "Invoices", () => data.invoices.filter((i) => i.status === "Overdue").length, "alert"],
  ["/inventory", "Inventory"],
  ["/customers", "Customers"],
];
const icon = (path) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[path]}</svg>`;

function shell() {
  app.innerHTML = `
  <aside class="sidebar">
    <a class="brand" href="/" data-link><span class="bean" aria-hidden="true"></span>Halden</a>
    <nav>${NAV.map(([href, label]) => `<a href="${href}" data-link>${icon(href)}<span>${label}</span><b class="badge"></b></a>`).join("")}</nav>
    <div class="account">
      <span class="avatar">${esc(initials(userName))}</span>
      <span class="who"><strong>${esc(userName)}</strong><a href="/?as=${other}">Switch to ${other === "bob" ? "Bob" : "Alice"}</a></span>
    </div>
  </aside>
  <div class="main">
    <header class="topbar">
      <h1 id="title"></h1>
      <label class="search"><span class="visually-hidden">Search</span><input type="search" placeholder="Search this page"></label>
      <time>${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</time>
    </header>
    <main id="view"></main>
  </div>`;
  app.querySelector(".search input").addEventListener("input", (e) => {
    query = e.target.value.trim().toLowerCase();
    render();
  });
}

const matches = (row) => !query || Object.values(row).join(" ").toLowerCase().includes(query);
const noRows = (cols, what) => `<tr><td colspan="${cols}" class="none">No ${what} match “${esc(query)}”.</td></tr>`;
const ledger = (label, cells) =>
  `<section class="ledger" aria-label="${label}">${cells.map(([k, v, note]) => `<div><span>${k}</span><strong>${v}</strong>${note ? `<em>${note}</em>` : ""}</div>`).join("")}</section>`;

function ordersTable(orders, { placed = false } = {}) {
  const rows = orders.filter(matches);
  return `
  <table class="orders">
    <thead><tr><th>Order</th><th>Café</th><th>Coffee</th><th class="num">Kg</th><th class="num">Total</th><th>Status</th>${placed ? "<th>Placed</th>" : ""}</tr></thead>
    <tbody>${
      rows
        .map(
          (o) => `<tr><td class="id">#${o.id}</td><td>${esc(o.cafe)}</td><td>${esc(o.coffee)}</td><td class="num">${o.kg}</td>
          <td class="num">${money(o.total)}</td><td>${pill(o.status)}</td>${placed ? `<td class="muted">${day(o.placed)}</td>` : ""}</tr>`,
        )
        .join("") || noRows(placed ? 7 : 6, "orders")
    }</tbody>
  </table>`;
}

// Kg roasted per day: one series, so no legend. Columns grow from one baseline, labels only on the peak and today.
function roastChart(days) {
  if (!days.length) return "";
  const W = 640, H = 190, base = 158, top = 22, left = 34, slot = (W - left) / days.length, bar = 22;
  const max = Math.max(...days.map((d) => d.kg), 1);
  const scale = Math.ceil(max / 20) * 20;
  const y = (v) => base - (v / scale) * (base - top);
  const peak = days.findIndex((d) => d.kg === max);
  const grid = [scale / 2, scale]
    .map((v) => `<line class="grid" x1="${left}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${left - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`)
    .join("");
  const cols = days
    .map((d, i) => {
      const x = left + i * slot + (slot - bar) / 2;
      const when = date(d.date);
      const label = when.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
      const h = base - y(d.kg);
      const r = Math.min(4, h);
      const shape = d.kg
        ? `<path class="bar" d="M${x},${base}V${base - h + r}A${r},${r} 0 0 1 ${x + r},${base - h}H${x + bar - r}A${r},${r} 0 0 1 ${x + bar},${base - h + r}V${base}Z"/>`
        : "";
      const value = d.kg && (i === peak || i === days.length - 1) ? `<text class="value" x="${x + bar / 2}" y="${base - h - 6}" text-anchor="middle">${d.kg}</text>` : "";
      return `<g class="col" tabindex="0" role="img" aria-label="${label}: ${d.kg ? kg(d.kg) : "closed"}" data-label="${label}" data-value="${d.kg ? kg(d.kg) : "Closed"}">
        <rect class="hit" x="${left + i * slot}" y="${top - 10}" width="${slot}" height="${base - top + 10}"/>${shape}${value}
        <text class="axis" x="${x + bar / 2}" y="${base + 18}" text-anchor="middle">${when.getDate()}</text></g>`;
    })
    .join("");
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Kilograms roasted per day">${grid}<line class="baseline" x1="${left}" x2="${W}" y1="${base}" y2="${base}"/>${cols}</svg><div class="tip" hidden><strong></strong><span></span></div></div>`;
}

const VIEWS = {
  "/": {
    title: "Overview",
    needs: ["orders", "events", "roasts", "invoices"],
    render: () => {
      const open = data.orders.filter((o) => o.status !== "Shipped");
      const week = data.roasts.slice(-7).reduce((s, d) => s + d.kg, 0);
      const unpaid = data.invoices.filter((i) => i.status !== "Paid");
      const overdue = unpaid.filter((i) => i.status === "Overdue");
      return `
      ${ledger("This week", [
        ["Open orders", open.length, `${open.filter((o) => o.status === "Awaiting payment").length} awaiting payment`],
        ["Roasted, last 7 days", kg(week), `${data.roasts.slice(-7).filter((d) => d.kg).length} roast days`],
        ["Outstanding", money(unpaid.reduce((s, i) => s + i.amount, 0)), `${money(overdue.reduce((s, i) => s + i.amount, 0))} overdue`],
      ])}
      <div class="grid">
        <div class="stack">
          <section class="card roasts-card">
            <div class="card-head"><h2>Roasted per day</h2><span class="muted">Last 14 days, kg</span></div>
            ${roastChart(data.roasts)}
          </section>
          <section class="card orders-card">
            <div class="card-head"><h2>Recent orders</h2><a href="/orders" data-link>All orders</a></div>
            ${ordersTable(data.orders.slice(0, 5))}
          </section>
        </div>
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
    needs: ["orders"],
    render: () => {
      const FILTERS = { All: () => true, Open: (o) => o.status !== "Shipped", "Awaiting payment": (o) => o.status === "Awaiting payment", Shipped: (o) => o.status === "Shipped" };
      const rows = data.orders.filter(FILTERS[orderFilter]);
      return `
      <section class="card">
        <div class="card-head">
          <h2>${rows.length} orders</h2>
          <div class="segmented" role="group" aria-label="Filter orders">${Object.keys(FILTERS)
            .map((f) => `<button type="button" data-filter="${f}" aria-pressed="${f === orderFilter}">${f}</button>`)
            .join("")}</div>
        </div>
        ${ordersTable(rows, { placed: true })}
      </section>`;
    },
  },
  "/invoices": {
    title: "Invoices",
    needs: ["invoices"],
    render: () => {
      const sum = (rows) => money(rows.reduce((s, i) => s + i.amount, 0));
      const unpaid = data.invoices.filter((i) => i.status !== "Paid");
      const overdue = unpaid.filter((i) => i.status === "Overdue");
      const rows = data.invoices.filter(matches);
      return `
      ${ledger("Invoices", [
        ["Outstanding", sum(unpaid), `${unpaid.length} invoices`],
        ["Overdue", sum(overdue), `${overdue.length} invoices`],
        ["Paid", sum(data.invoices.filter((i) => i.status === "Paid")), "Last 6 weeks"],
      ])}
      <section class="card">
        <div class="card-head"><h2>All invoices</h2><span class="muted">Net 14 days</span></div>
        <table class="invoices">
          <thead><tr><th>Invoice</th><th>Café</th><th>Issued</th><th>Due</th><th class="num">Amount</th><th>Status</th></tr></thead>
          <tbody>${
            rows
              .map(
                (i) => `<tr><td class="id">${i.id}</td><td>${esc(i.cafe)}</td><td class="muted">${day(i.issued)}</td><td>${day(i.due)}</td>
                <td class="num">${money(i.amount)}</td><td>${pill(i.status)}</td></tr>`,
              )
              .join("") || noRows(6, "invoices")
          }</tbody>
        </table>
      </section>`;
    },
  },
  "/inventory": {
    title: "Inventory",
    needs: ["coffees"],
    render: () => {
      const rows = data.coffees.filter(matches);
      return `
      ${ledger("Stock", [
        ["Roasted coffee", kg(data.coffees.reduce((s, c) => s + c.roastedKg, 0)), "Ready to ship"],
        ["Green beans", kg(data.coffees.reduce((s, c) => s + c.greenKg, 0)), "In the warehouse"],
        ["Coffees", data.coffees.length, "On the wholesale list"],
      ])}
      <section class="card">
        <div class="card-head"><h2>Coffees</h2><span class="muted">Prices per kg, wholesale</span></div>
        <table class="inventory">
          <thead><tr><th>Coffee</th><th>Process</th><th>Roast</th><th class="num">Roasted</th><th class="num">Green</th><th class="num">Price</th></tr></thead>
          <tbody>${
            rows
              .map(
                (c) => `<tr><td><span class="two-line"><strong>${esc(c.name)}</strong><small>${esc(c.origin)}</small></span></td>
                <td>${esc(c.process)}</td><td>${esc(c.roast)}</td><td class="num">${kg(c.roastedKg)}</td>
                <td class="num">${kg(c.greenKg)}</td><td class="num">${money(c.pricePerKg)}</td></tr>`,
              )
              .join("") || noRows(6, "coffees")
          }</tbody>
        </table>
      </section>`;
    },
  },
  "/customers": {
    title: "Customers",
    needs: ["customers"],
    render: () => {
      const rows = data.customers.filter(matches);
      return `
      <section class="card">
        <div class="card-head"><h2>${data.customers.length} cafés</h2><span class="muted">Wholesale accounts</span></div>
        <table class="customers">
          <thead><tr><th>Café</th><th>Contact</th><th>Phone</th><th>City</th><th class="num">Orders</th><th>Last order</th><th class="num">Lifetime value</th></tr></thead>
          <tbody>${
            rows
              .map(
                (c) => `<tr><td><strong>${esc(c.name)}</strong></td>
                <td><span class="two-line"><span class="contact">${esc(c.contact)}</span><small class="email">${esc(c.email)}</small></span></td>
                <td class="phone">${esc(c.phone)}</td><td>${esc(c.city)}</td><td class="num">${c.orders}</td>
                <td class="muted">${day(c.lastOrder)}</td><td class="num">${money(c.lifetimeValue)}</td></tr>`,
              )
              .join("") || noRows(7, "cafés")
          }</tbody>
        </table>
      </section>`;
    },
  },
};

const view = () => VIEWS[location.pathname] ?? VIEWS["/"];

function render() {
  document.title = `${view().title} | Halden`;
  document.getElementById("title").textContent = view().title;
  document.getElementById("view").innerHTML = view().render();
  for (const a of app.querySelectorAll("nav a")) {
    const [href, , count, tone] = NAV.find(([h]) => h === a.getAttribute("href"));
    a.toggleAttribute("aria-current", href === location.pathname);
    const n = count?.() ?? 0;
    const badge = a.querySelector(".badge");
    badge.textContent = n || "";
    badge.classList.toggle("alert", tone === "alert");
  }
}

async function load(keys) {
  const results = await Promise.all(keys.map((k) => fetch(API[k]).then((r) => r.json())));
  let changed = false;
  keys.forEach((k, i) => {
    if (JSON.stringify(results[i][k]) !== JSON.stringify(data[k])) (data[k] = results[i][k]), (changed = true);
  });
  if (changed) render();
}

function navigate(href) {
  history.pushState(null, "", href);
  render();
  load(view().needs);
}

app.addEventListener("click", (e) => {
  const link = e.target.closest("a[data-link]");
  if (link && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    navigate(link.getAttribute("href"));
  }
  const filter = e.target.closest("[data-filter]");
  if (filter) {
    orderFilter = filter.dataset.filter;
    render();
  }
});

// Chart tooltip: one per chart, shown on hover and keyboard focus.
function showTip(e) {
  const col = e.target.closest?.(".col");
  const chart = col?.closest(".chart");
  if (!col || !chart) return;
  const tip = chart.querySelector(".tip");
  tip.querySelector("strong").textContent = col.dataset.value;
  tip.querySelector("span").textContent = col.dataset.label;
  tip.hidden = false;
  const c = chart.getBoundingClientRect();
  const r = (col.querySelector(".bar") ?? col.querySelector(".hit")).getBoundingClientRect();
  tip.style.left = `${Math.min(r.left - c.left + r.width / 2, c.width - 70)}px`;
  tip.style.top = `${Math.max(r.top - c.top, 40)}px`;
}
const hideTip = (e) => e.target.closest?.(".col")?.closest(".chart")?.querySelector(".tip")?.setAttribute("hidden", "");
app.addEventListener("pointerover", showTip);
app.addEventListener("focusin", showTip);
app.addEventListener("pointerout", hideTip);
app.addEventListener("focusout", hideTip);

addEventListener("popstate", () => (render(), load(view().needs)));

shell();
render(); // Synchronous first paint so the layout exists at DOMContentLoaded.
load(Object.keys(API));
// Poll the current page's data, so changes made elsewhere (or by a customization) show up.
setInterval(() => load(location.pathname === "/" ? ["orders", "events"] : view().needs), 3000);
