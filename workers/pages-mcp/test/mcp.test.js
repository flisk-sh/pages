import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { TOOLS } from "../src/mcp.js";

globalThis.caches ??= { default: { async match() {}, async put() {}, async delete() {} } };

const env = {};
const rpcReq = (body, ip = "9.9.9.9") => new Request("https://pages.flisk.si/mcp", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": ip }, body: typeof body === "string" ? body : JSON.stringify(body) });
const post = (body, e = env) => worker.fetch(rpcReq(body), e, { waitUntil() {} });
const call = async (name, args, id = 1) => (await post({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } })).json();
const text = (r) => JSON.parse(r.result.content[0].text);
const page = (body, head = "") => `<!doctype html><html><head><title>Demo</title><meta name="description" content="A demo">${head}</head><body>${body}</body></html>`;

test("initialize names the server and offers tools only", async () => {
  const body = await (await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } } })).json();
  assert.equal(body.result.serverInfo.name, "flisk-pages");
  assert.equal(body.result.serverInfo.icons[0].src, "https://pages.flisk.si/icon-512.png");
  assert.deepEqual(body.result.capabilities, { tools: {}, prompts: {} });
});

test("initialize answers every older version that server/discover offers, and the newest for one we do not know", async () => {
  const ask = async (method, params) => (await (await post({ jsonrpc: "2.0", id: 1, method, params })).json()).result;
  const { supportedVersions } = await ask("server/discover");
  const [modern, ...older] = supportedVersions;
  assert.equal(modern, "2026-07-28");
  assert.deepEqual(older, ["2025-06-18", "2025-03-26", "2024-11-05"]);
  for (const v of older) assert.equal((await ask("initialize", { protocolVersion: v })).protocolVersion, v);
  for (const params of [{ protocolVersion: "1900-01-01" }, {}, undefined]) assert.equal((await ask("initialize", params)).protocolVersion, older[0]);
});

test("the two checking tools are read-only and publish nothing; the three writing tools say so", async () => {
  const body = await (await post({ jsonrpc: "2.0", id: 2, method: "tools/list" })).json();
  assert.deepEqual(body.result.tools.map((t) => t.name), ["check_page", "how_to_put_page_online", "publish_page", "update_page", "remove_page"]);
  for (const t of TOOLS) {
    assert.ok(t.annotations.title, t.name);
    const writes = ["publish_page", "update_page", "remove_page"].includes(t.name);
    assert.equal(t.annotations.readOnlyHint ?? false, !writes, t.name);
    assert.equal(t.annotations.openWorldHint, writes, t.name);
  }
  assert.equal(TOOLS.find((t) => t.name === "remove_page").annotations.destructiveHint, true);
  assert.equal(TOOLS.find((t) => t.name === "publish_page").annotations.destructiveHint, false);
  assert.equal(text(await call("how_to_put_page_online", {})).published_by_this_tool, false);
  assert.match(text(await call("how_to_put_page_online", {})).only_certain_people.command, /pages share page\.html/);
});

test("a clean page is ready and the next step is the publish command", async () => {
  const out = text(await call("check_page", { content: page("<p>hi</p>") }));
  assert.equal(out.ready, true);
  assert.deepEqual(out.problems, []);
  assert.match(out.next, /npx -y @flisk-sh\/pages publish page\.html --wait/);
});

test("a page that loads code from an unknown host is not ready, with a fix in plain words", async () => {
  const out = text(await call("check_page", { content: page("", '<script src="https://evil.example/x.js"></script>') }));
  assert.equal(out.ready, false);
  assert.equal(out.problems[0].rule, "script-src");
  assert.match(out.problems[0].what, /evil\.example/);
});

test("the file name decides the kind: a script with a wallet prompt and an SVG with a script", async () => {
  assert.equal(text(await call("check_page", { name: "app.js", content: "ethereum.request({method:'eth_requestAccounts'})" })).problems[0].rule, "wallet");
  assert.equal(text(await call("check_page", { name: "logo.svg", content: "<svg><script>1</script></svg>" })).problems[0].rule, "svg-script");
  assert.equal(text(await call("check_page", { name: "../../run.exe", content: "MZ" })).problems[0].rule, "extension", "a path is cut to the file name");
});

test("a missing title only warns", async () => {
  const out = text(await call("check_page", { content: "<!doctype html><p>hi</p>" }));
  assert.equal(out.ready, true);
  assert.deepEqual(out.worth_fixing.map((w) => w.rule).sort(), ["description", "title"]);
});

test("bad input is a tool error, not a crash", async () => {
  for (const content of [undefined, "", "x".repeat(200001)]) {
    const r = await call("check_page", { content });
    assert.equal(r.result.isError, true);
    assert.equal(text(r).error, "bad_input");
  }
});

test("unknown tools, methods and notifications; only POST; preflight; icons", async () => {
  assert.equal((await call("nope", {})).error.code, -32602);
  assert.equal((await (await post({ jsonrpc: "2.0", id: 3, method: "resources/list" })).json()).error.code, -32601);
  assert.equal((await post({ jsonrpc: "2.0", method: "notifications/initialized" })).status, 202);
  assert.equal((await post("not json")).status, 400);
  assert.equal((await worker.fetch(new Request("https://pages.flisk.si/mcp"), env, { waitUntil() {} })).status, 405);
  const opt = await worker.fetch(new Request("https://pages.flisk.si/mcp", { method: "OPTIONS" }), env, { waitUntil() {} });
  assert.equal(opt.status, 204);
  for (const [path, type] of [["/favicon.ico", "image/x-icon"], ["/icon-512.png", "image/png"], ["/apple-touch-icon.png", "image/png"], ["/icon.svg", "image/svg+xml"]]) {
    const res = await worker.fetch(new Request(`https://pages.flisk.si${path}`), env, { waitUntil() {} });
    assert.equal(res.headers.get("content-type"), type, path);
    assert.ok((await res.arrayBuffer()).byteLength > 100, path);
  }
});

function withCache(fn) {
  return async () => {
    const store = new Map();
    const saved = globalThis.caches;
    globalThis.caches = { default: { async match(r) { const v = store.get(r.url); return v === undefined ? undefined : new Response(v); }, async put(r, res) { store.set(r.url, await res.text()); } } };
    try {
      await fn();
    } finally {
      globalThis.caches = saved;
    }
  };
}

test("a caller over the per-minute cap gets 429 with retry-after; another address is fine", withCache(async () => {
  const e = { MAX_CALLS_PER_IP_MINUTE: "2", MAX_CALLS_PER_IP_HOUR: "300" };
  const ping = (ip) => worker.fetch(rpcReq({ jsonrpc: "2.0", id: 1, method: "ping" }, ip), e, { waitUntil() {} });
  assert.equal((await ping("1.1.1.1")).status, 200);
  assert.equal((await ping("1.1.1.1")).status, 200);
  const over = await ping("1.1.1.1");
  assert.equal(over.status, 429);
  assert.equal(over.headers.get("retry-after"), "60");
  assert.equal((await ping("2.2.2.2")).status, 200);
}));

test("a body larger than a page can be is refused", async () => {
  const res = await worker.fetch(new Request("https://pages.flisk.si/mcp", { method: "POST", headers: { "content-type": "application/json", "content-length": "999999" }, body: "{}" }), env, { waitUntil() {} });
  assert.equal(res.status, 413);
});

test("prompts/list offers put_my_page_online and prompts/get fills it", async () => {
  const list = await (await post({ jsonrpc: "2.0", id: 9, method: "prompts/list" })).json();
  assert.deepEqual(list.result.prompts.map((p) => p.name), ["put_my_page_online"]);
  const got = await (await post({ jsonrpc: "2.0", id: 10, method: "prompts/get", params: { name: "put_my_page_online" } })).json();
  assert.match(got.result.messages[0].content.text, /check_page/);
  assert.match(got.result.messages[0].content.text, /how_to_put_page_online/);
});

// ---- publish_page, update_page, remove_page: the publish service is a fake that records what it is sent.
const KEY = "a".repeat(48);
const ID = "abcde12345";
function publishService(status = 202, answer) {
  const sent = [];
  const PUBLISH = {
    async fetch(req) {
      sent.push({ method: req.method, path: new URL(req.url).pathname, auth: req.headers.get("authorization"), ip: req.headers.get("x-pages-client-ip"), body: req.method === "DELETE" ? null : await req.json() });
      return new Response(JSON.stringify(answer ?? { id: ID, url: `https://pages.flisk.si/@anon/${ID}/`, token: KEY, manage: `https://publish.flisk.si/manage/${ID}#${KEY}`, live_in_seconds: 120 }), { status });
    },
  };
  return { sent, e: { PUBLISH } };
}
const callWith = async (e, name, args, ip) => (await (await worker.fetch(rpcReq({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, ip), e, { waitUntil() {} })).json());

test("publish_page sends the Markdown to the publish service as source mcp and hands back the link and the key", async () => {
  const { sent, e } = publishService();
  const r = await callWith(e, "publish_page", { markdown: "# Hello\n\nA page." }, "7.7.7.7");
  const out = text(r);
  assert.equal(out.published, true);
  assert.equal(out.url, `https://pages.flisk.si/@anon/${ID}/`);
  assert.equal(out.keep_this.key, KEY);
  assert.match(out.keep_this.manage_link, /\/manage\//);
  assert.ok(out.next_steps.length >= 3);
  assert.equal(sent.length, 1);
  assert.deepEqual([sent[0].method, sent[0].path], ["POST", "/v1/spaces"]);
  assert.deepEqual(sent[0].body, { markdown: "# Hello\n\nA page.", source: "mcp" });
  assert.equal(sent[0].ip, "7.7.7.7", "the publish service counts the person, not this Worker");
});

test("publish_page refuses HTML, an empty page and a page over 40 KB before calling anything", async () => {
  const { sent, e } = publishService();
  for (const markdown of ["", "   ", "<!doctype html><p>x</p>", "  <html><body>x</body></html>", "x".repeat(40_001)]) {
    const r = await callWith(e, "publish_page", { markdown });
    assert.equal(r.result.isError, true);
  }
  assert.equal((await callWith(e, "publish_page", { markdown: "<!doctype html>" })).result.content[0].text.includes("html_needs_github"), true);
  assert.equal(sent.length, 0);
});

test("a refusal from the publish service becomes a plain tool error with the reason", async () => {
  const bad = await callWith(publishService(400, { error: "Markdown with a <script> is not published." }).e, "publish_page", { markdown: "# x" });
  assert.equal(bad.result.isError, true);
  assert.equal(text(bad).error, "not_publishable");
  assert.match(text(bad).what, /script/);
  const slow = await callWith(publishService(429, { error: "Too many" }).e, "publish_page", { markdown: "# x" });
  assert.equal(text(slow).error, "rate_limited");
  const down = await callWith(publishService(502, { error: "Could not reach GitHub" }).e, "publish_page", { markdown: "# x" });
  assert.equal(text(down).error, "could_not_publish");
  const none = await callWith({ PUBLISH: { async fetch() { throw new Error("boom"); } } }, "publish_page", { markdown: "# x" });
  assert.equal(none.result.isError, true);
});

test("update_page takes the address or the id, and the key bare or inside the manage link", async () => {
  const { sent, e } = publishService(202, { id: ID, url: `https://pages.flisk.si/@anon/${ID}/` });
  for (const [page, key] of [[`https://pages.flisk.si/@anon/${ID}/`, KEY], [ID, `https://publish.flisk.si/manage/${ID}#${KEY}`]]) {
    const out = text(await callWith(e, "update_page", { page, key, markdown: "# v2" }));
    assert.equal(out.updated, true);
    assert.equal(out.url, `https://pages.flisk.si/@anon/${ID}/`);
  }
  assert.equal(sent.length, 2);
  for (const s of sent) assert.deepEqual([s.method, s.path, s.auth, s.body.source], ["PUT", `/v1/spaces/${ID}`, `Bearer ${KEY}`, "mcp"]);
});

test("update_page and remove_page with a wrong key hear that the page or key is unknown, and a bad address or key never reaches the service", async () => {
  const { sent, e } = publishService(404, { error: "unknown space or key" });
  assert.equal(text(await callWith(e, "update_page", { page: ID, key: KEY, markdown: "# x" })).error, "unknown_page_or_key");
  assert.equal(text(await callWith(e, "remove_page", { page: ID, key: KEY })).error, "unknown_page_or_key");
  assert.equal(sent.length, 2);
  const before = sent.length;
  for (const args of [{ page: "nope", key: KEY }, { page: ID, key: "short" }, { page: "https://pages.flisk.si/@odykyi/cv/", key: KEY }, {}]) {
    assert.equal((await callWith(e, "remove_page", args)).result.isError, true);
  }
  assert.equal((await callWith(e, "update_page", { page: ID, key: "x", markdown: "# x" })).result.isError, true);
  assert.equal(sent.length, before);
});

test("remove_page sends DELETE with the key", async () => {
  const { sent, e } = publishService(202, { id: ID, url: `https://pages.flisk.si/@anon/${ID}/` });
  const out = text(await callWith(e, "remove_page", { page: `https://pages.flisk.si/@anon/${ID}/`, key: KEY }));
  assert.equal(out.removed, true);
  assert.deepEqual([sent[0].method, sent[0].path, sent[0].auth], ["DELETE", `/v1/spaces/${ID}`, `Bearer ${KEY}`]);
});

test("a caller over the hourly write cap is refused before the publish service, another address is fine", withCache(async () => {
  const { sent, e } = publishService();
  e.MAX_WRITES_PER_IP_HOUR = "2";
  assert.equal(text(await callWith(e, "publish_page", { markdown: "# 1" }, "3.3.3.3")).published, true);
  assert.equal(text(await callWith(e, "publish_page", { markdown: "# 2" }, "3.3.3.3")).published, true);
  const over = await callWith(e, "publish_page", { markdown: "# 3" }, "3.3.3.3");
  assert.equal(over.result.isError, true);
  assert.equal(text(over).error, "rate_limited");
  assert.equal(sent.length, 2);
  assert.equal(text(await callWith(e, "publish_page", { markdown: "# 4" }, "4.4.4.4")).published, true);
  // Checking a page is not counted as a write.
  assert.equal(text(await callWith(e, "check_page", { content: page("<p>x</p>") }, "3.3.3.3")).ready, true);
}));

test("how_to_put_page_online points to publish_page for a Markdown page", async () => {
  assert.match(text(await call("how_to_put_page_online", {})).without_a_terminal.tool, /publish_page/);
});

test("the server card and the home text say that the server publishes", async () => {
  const card = await (await worker.fetch(new Request("https://pages.flisk.si/.well-known/mcp-server-card.json"), {}, { waitUntil() {} })).json();
  assert.equal(card.version, "1.1.0");
  const home = await (await worker.fetch(new Request("https://pages.flisk.si/"), {}, { waitUntil() {} })).text();
  assert.doesNotMatch(home, /read-only/i);
  assert.doesNotMatch(home, /nothing is stored or published by this server/i);
  assert.match(home, /publish_page/);
});
