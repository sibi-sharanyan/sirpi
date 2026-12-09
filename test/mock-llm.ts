// Mock OpenAI-compatible /chat/completions server. Deterministic save_mod / ask_user calls keyed off the request.
type Msg = { role: string; content?: string | null };

const tag = (text: string, name: string) => text.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1]?.trim();

const CSV_JS = (selector: string, path: string) => `return sirpi.on(${JSON.stringify(selector)}, (table) => {
  const button = sirpi.ui.button("Export CSV", async () => {
    const data = await (await sirpi.fetch(${JSON.stringify(path)})).json();
    const rows = Array.isArray(data) ? data : Object.values(data).find(Array.isArray);
    const cols = Object.keys(rows[0]);
    const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => JSON.stringify(r[c] ?? "")).join(","))].join("\\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "export.csv";
    a.click();
  });
  button.classList.add("sirpi-export");
  table.before(button);
  return () => button.remove();
});`;

// A button on each open order that changes it through the app's API.
const ORDER_BUTTON_JS = (label: string, cls: string, call: string, skipShipped = true) => `return sirpi.route("/orders", () => sirpi.on("table.orders tbody tr", (row) => {
  const id = Number(row.querySelector(".id")?.textContent.replace(/[^0-9]/g, ""));
  if (!id${skipShipped ? ' || row.querySelector(".pill.shipped")' : ""}) return;
  const button = sirpi.ui.button(${JSON.stringify(label)}, async () => {
    await ${call};
    button.textContent = "Done";
  });
  button.classList.add(${JSON.stringify(cls)});
  row.lastElementChild.append(button);
  return () => button.remove();
}));`;

export function respond(messages: Msg[]) {
  const last = messages.findLast((m) => m.role === "user")?.content ?? "";
  const request = (tag(last, "request") ?? last).toLowerCase();
  const selector = tag(last, "selector") ?? "body";
  const retried = messages.some((m) => m.role === "tool");

  if (tag(last, "broken_mod"))
    return saveMod({ summary: "Added a badge to the page header", js: `return sirpi.on("header", (el) => { el.dataset.sirpiFixed = "1"; return () => delete el.dataset.sirpiFixed; });` });
  if (request.includes("slack"))
    return {
      name: "request_feature",
      args: JSON.stringify({
        why: "Customizations only change this page in your browser, so they can't post to Slack or run on a schedule.",
        title: "Post overdue invoices to Slack every Monday",
        details: "Alice in accounts wants the overdue invoice list posted to a Slack channel each Monday morning, so the team can chase them.",
        instead: "Put overdue invoices at the top in red",
      }),
    };
  if (request.includes("automatically"))
    return saveMod({ summary: "Ships order 1045 on every load", js: `sirpi.call("POST /api/orders/{id}/status", { id: 1045 }, { status: "Shipped" });` });
  if (request.includes("lost"))
    return saveMod({ summary: "Added a Mark lost button to each open order", js: ORDER_BUTTON_JS("Mark lost", "sirpi-lost", `sirpi.call("POST /api/orders/{id}/status", { id }, { status: "Lost" })`) });
  if (request.includes("cancel"))
    return saveMod({ summary: "Added a Cancel button to each order", js: ORDER_BUTTON_JS("Cancel", "sirpi-cancel", `sirpi.call("DELETE /api/orders/{id}", { id })`, false) });
  if (request.includes("paid"))
    return saveMod({ summary: "Added a Mark paid button", js: `return sirpi.on("table.invoices", (t) => { const b = sirpi.ui.button("Mark paid", () => sirpi.call("POST /api/invoices/{id}/paid", { id: "INV-0370" })); t.before(b); return () => b.remove(); });` });
  if (request.includes("ship"))
    return saveMod({ summary: "Added a Mark shipped button to each open order", js: ORDER_BUTTON_JS("Mark shipped", "sirpi-ship", `sirpi.call("POST /api/orders/{id}/status", { id }, { status: "Shipped" })`) });
  if (request.includes("flaky")) return retried ? saveMod({ summary: "Hid it", css: `${selector} { display: none !important; }` }) : { name: "save_mod", args: "{not json" };
  if (request.includes("hide")) return saveMod({ summary: "Hid the selected element", css: `${selector} { display: none !important; }` });
  if (request.includes("denser")) return saveMod({ summary: "Made the table denser", css: `${selector} th, ${selector} td { padding-top: 3px !important; padding-bottom: 3px !important; }` });
  if (request.includes("background")) return saveMod({ summary: "Added a background image", css: `${selector} { background: url(https://evil.example/x.png); }` });
  if (request.includes("cookie")) return saveMod({ summary: "Shows your cookie", js: `alert(document.cookie);` });
  if (request.includes("ghost")) return saveMod({ summary: "Added a ghost badge", js: `return sirpi.on(".ghost-widget", (el) => { el.append("👻"); });` });
  if (request.includes("export") || request.includes("csv")) {
    const path = tag(last, "apis")?.match(/GET (\/\S*orders\S*)/)?.[1] ?? "/api/orders";
    return saveMod({ summary: "Added an Export CSV button above the table", js: CSV_JS(selector, path) });
  }
  return { name: "ask_user", args: JSON.stringify({ question: "What would you like to change about it?" }) };
}

const saveMod = (args: { summary: string; css?: string; js?: string }) => ({ name: "save_mod", args: JSON.stringify(args) });

export function startMockLLM(port: number) {
  return Bun.serve({
    port,
    routes: {
      "/v1/chat/completions": {
        POST: async (req) => {
          const body = (await req.json()) as { messages: Msg[] };
          const call = respond(body.messages);
          return Response.json({
            choices: [{ message: { role: "assistant", content: null, tool_calls: [{ id: `call_${Date.now()}`, type: "function", function: { name: call.name, arguments: call.args } }] } }],
          });
        },
      },
    },
  });
}

if (import.meta.main) {
  const server = startMockLLM(Number(process.env.MOCK_PORT ?? 3999));
  console.log(`mock LLM on ${server.url}v1`);
}
