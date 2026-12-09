import { describe, expect, test } from "bun:test";
import { buildUrl } from "../src/client/call";
import { buildApi, callKeys, loadApi, modWrites, parseSpec } from "../src/openapi";

const HOST = "https://app.example.com";

const SPEC = `
openapi: 3.0.3
info: { title: Shop, version: "1", description: Prices are in cents. }
servers: [{ url: "https://app.example.com/{v}", variables: { v: { default: v2 } } }]
paths:
  /items:
    get:
      summary: Lists items.
      parameters: [{ name: q, in: query, schema: { type: string } }, { name: X-Trace, in: header, schema: { type: string } }]
      responses: { "200": { description: ok, content: { application/json: { schema: { type: array, items: { $ref: "#/components/schemas/Item" } } } } } }
    post:
      operationId: createItem
      description: Creates an item. It shows up in the shop at once.
      requestBody: { $ref: "#/components/requestBodies/NewItem" }
      responses: { "201": { description: made, content: { application/json: { schema: { $ref: "#/components/schemas/Item" } } } } }
  /items/{id}:
    parameters: [{ $ref: "#/components/parameters/Id" }]
    delete:
      operationId: deleteItem
      summary: Deletes an item.
      responses: { "204": { description: gone } }
    patch:
      operationId: renameItem
      summary: Renames an item.
      requestBody: { content: { application/x-www-form-urlencoded: { schema: { type: object } } } }
      responses: { "200": { description: ok } }
  /old:
    get: { deprecated: true, summary: Old., responses: { "200": { description: ok } } }
components:
  parameters:
    Id: { name: id, in: path, required: true, schema: { type: integer } }
  requestBodies:
    NewItem: { content: { application/json: { schema: { type: object, required: [name], properties: { name: { type: string }, tags: { type: array, items: { type: string } } } } } } }
  schemas:
    Item:
      type: object
      required: [id]
      properties:
        id: { type: integer }
        price: { type: integer, description: In cents }
        owner: { $ref: "#/components/schemas/User" }
        note: { type: string, nullable: true }
    User: { type: object, properties: { name: { type: string } } }
`;

const api = (writes: string[] = []) => buildApi(parseSpec(SPEC), writes, HOST);

describe("OpenAPI spec", () => {
  test("reads are always callable; writes only when listed (by operationId or METHOD /path)", () => {
    expect(api().endpoints.map((e) => e.key)).toEqual(["GET /v2/items"]);
    const keys = api(["createItem", "DELETE /items/{id}"]).endpoints.map((e) => [e.key, e.write, e.confirm]);
    expect(keys).toEqual([
      ["GET /v2/items", false, false],
      ["POST /v2/items", true, false],
      ["DELETE /v2/items/{id}", true, true],
    ]);
  });

  test("the base path comes from the first server, with variables filled in", () => {
    expect(api().endpoints[0]!.path).toBe("/v2/items");
  });

  test("describes endpoints compactly, with shared types once", () => {
    const { prompt } = api(["createItem", "deleteItem"]);
    expect(prompt).toContain("Prices are in cents.");
    expect(prompt).toContain("GET /v2/items: Lists items.\n  params: q?: string\n  returns: Item[]");
    expect(prompt).not.toContain("X-Trace"); // Header params aren't sirpi.call's business.
    expect(prompt).toContain("POST /v2/items (changes data): Creates an item.\n  Creates an item. It shows up in the shop at once.");
    expect(prompt).toContain("body: { name: string, tags?: string[] }");
    expect(prompt).toContain("DELETE /v2/items/{id} (changes data; asks the user every time): Deletes an item.\n  params: id: integer\n  returns: nothing");
    expect(prompt).toContain("Item = { id: integer, price?: integer /* In cents */, owner?: User, note?: string | null }");
    expect(prompt).toContain("User = { name?: string }");
    expect(prompt).not.toContain("/old");
  });

  test("unknown or non-JSON writes fail loudly at startup", () => {
    expect(() => api(["createItme"])).toThrow('SIRPI_WRITES lists createItme, which isn\'t an operation in the spec. Use an operationId or "METHOD /path".');
    expect(() => api(["renameItem"])).toThrow("doesn't take JSON");
  });

  test("rejects Swagger 2 and non-specs", () => {
    expect(() => buildApi({ swagger: "2.0", paths: {} }, [], HOST)).toThrow("Swagger 2");
    expect(() => buildApi({ hello: 1 }, [], HOST)).toThrow("isn't a valid OpenAPI 3 spec");
  });

  test("reads JSON specs and files", async () => {
    const json = JSON.stringify(parseSpec(SPEC));
    expect(buildApi(parseSpec(json), [], HOST).endpoints).toHaveLength(1);
    const demo = await loadApi("demo/openapi.yaml", ["setOrderStatus"], "http://localhost:4000");
    expect(demo.endpoints.find((e) => e.write)?.key).toBe("POST /api/orders/{id}/status");
  });

  test("keeps the prompt within budget: every write, then reads in order", () => {
    const paths: Record<string, unknown> = {};
    for (let i = 0; i < 400; i++) paths[`/r${i}`] = { get: { summary: `Reads thing number ${i} with a fairly long summary.`, responses: {} } };
    paths["/w"] = { post: { operationId: "w", summary: "Writes.", responses: {} } };
    const big = buildApi({ openapi: "3.1.0", paths }, ["w"], HOST);
    expect(big.endpoints).toHaveLength(401);
    expect(big.prompt.length).toBeLessThan(17_000);
    expect(big.prompt).toContain("POST /w (changes data): Writes.");
    expect(big.prompt).toMatch(/\(\d+ more read-only endpoints aren't shown\.\)/);
  });

  test("finds the endpoints a mod calls, and what it can change", () => {
    const a = api(["createItem", "deleteItem"]);
    const js = `sirpi.call("GET /v2/items"); sirpi.call('POST /v2/items', {}, { name: "x" }); sirpi.call(\`DELETE /v2/items/{id}\`, { id })`;
    expect(callKeys(js)).toEqual(["GET /v2/items", "POST /v2/items", "DELETE /v2/items/{id}"]);
    expect(modWrites(js, a)).toEqual(["Creates an item.", "Deletes an item."]); // The first sentence when there is no summary.
    expect(modWrites(js, null)).toEqual([]);
  });
});

describe("sirpi.call URLs", () => {
  test("fills placeholders and sends the rest as the query string", () => {
    expect(buildUrl("/api/orders/{id}/status", { id: 1048 })).toBe("/api/orders/1048/status");
    expect(buildUrl("/api/orders", { status: "Packed", tag: ["a", "b"], skip: undefined })).toBe("/api/orders?status=Packed&tag=a&tag=b");
  });
  test("encodes values so they stay inside their segment", () => {
    expect(buildUrl("/api/invoices/{id}/remind", { id: "a/b?c" })).toBe("/api/invoices/a%2Fb%3Fc/remind");
  });
  test("refuses dot segments and missing values", () => {
    expect(() => buildUrl("/api/orders/{id}", { id: ".." })).toThrow("can't be");
    expect(() => buildUrl("/api/orders/{id}", { id: "." })).toThrow("can't be");
    expect(() => buildUrl("/api/orders/{id}", {})).toThrow('needs a value for "id"');
  });
});
