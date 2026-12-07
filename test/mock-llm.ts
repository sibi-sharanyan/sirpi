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

export function respond(messages: Msg[]) {
  const last = messages.findLast((m) => m.role === "user")?.content ?? "";
  const request = (tag(last, "request") ?? last).toLowerCase();
  const selector = tag(last, "selector") ?? "body";
  const retried = messages.some((m) => m.role === "tool");

  if (tag(last, "broken_mod"))
    return saveMod({ summary: "Added a badge to the page header", js: `return sirpi.on("header", (el) => { el.dataset.sirpiFixed = "1"; return () => delete el.dataset.sirpiFixed; });` });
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
