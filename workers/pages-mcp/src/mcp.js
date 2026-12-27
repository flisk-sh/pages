// The Pages MCP: an MCP server for the Claude directory: paste a page, get the same check the publish runs, and put a
// Markdown page online at a public link without leaving the chat (no account: the page goes to /@anon/<id>/ and the
// answer carries the key that updates or removes it). An HTML page needs the user's own GitHub login, so for that
// the answer is still the command they run (npx -y @flisk-sh/pages publish). Nothing is stored here.
import { checkText, formatReport, LIMITS } from "../../../services/app/web/src/check.mjs";
import { clientIp, overWriteLimit } from "./limits.js";

// What we speak: 2026-07-28 has no handshake, the older ones open with `initialize`, the newest first (flisk-sh/gel ADR 0085).
const MODERN = "2026-07-28";
const OLDER = ["2025-06-18", "2025-03-26", "2024-11-05"];
const SITE = "https://pages.flisk.si/";
const PUBLISH = "npx -y @flisk-sh/pages publish page.html --wait";
const SHARE = "npx -y @flisk-sh/pages share page.html --send --to alice --to bob";
const PUBLISH_ORIGIN = "https://publish.flisk.si";
// The publish service's own cap, so a page that is too long is refused here with a plain answer.
const MAX_MARKDOWN_BYTES = 40_000;

export const TOOLS = [
  {
    name: "check_page",
    description:
      "Check a web page before it goes online on pages.flisk.si. Give the page's HTML (or a script or SVG file) and its file name. Returns what to fix, in plain words, using the same rules the publish applies. Nothing is published or stored.",
    inputSchema: {
      type: "object",
      properties: {
        content: { type: "string", minLength: 1, maxLength: 200000, description: "The text of the file: the HTML of the page, for example" },
        name: { type: "string", maxLength: 80, description: "The file name, which says what kind of file it is. Default index.html" },
      },
      required: ["content"],
    },
    annotations: { title: "Check my page", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "how_to_put_page_online",
    description: "How to put a page online for free as a public link on pages.flisk.si: the steps, the one command and what the link looks like. Nothing is published by this tool.",
    inputSchema: { type: "object", properties: {} },
    annotations: { title: "How to put my page online", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];

const WRITE_NOTE = { readOnlyHint: false, idempotentHint: false, openWorldHint: true };
TOOLS.push(
  {
    name: "publish_page",
    description:
      "Publish a Markdown page as a free public link, without an account: https://pages.flisk.si/@anon/<id>/, live in about two minutes. Anyone with the link can read it, and its source is public on GitHub, though none of our lists shows it, so publish only what the user wants public and confirm with them first unless they asked you to publish. Markdown only (an HTML page needs a GitHub sign-in: see how_to_put_page_online). Up to 40 KB. The answer holds the link and a key: give the user both and tell them to keep the key, which is the only way to update or remove the page.",
    inputSchema: {
      type: "object",
      properties: { markdown: { type: "string", minLength: 1, maxLength: MAX_MARKDOWN_BYTES, description: "The page, as Markdown. The first heading becomes its title." } },
      required: ["markdown"],
    },
    annotations: { title: "Publish my page", destructiveHint: false, ...WRITE_NOTE },
  },
  {
    name: "update_page",
    description:
      "Publish a new version of a page made with publish_page, at the same link. Needs the page's address (or its id) and the key that publish_page returned. The earlier version stays in the page's history on GitHub.",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "string", description: "The page's address, https://pages.flisk.si/@anon/<id>/, or just its ten-character id" },
        key: { type: "string", description: "The key from publish_page, or the manage link that holds it" },
        markdown: { type: "string", minLength: 1, maxLength: MAX_MARKDOWN_BYTES, description: "The whole new page, as Markdown" },
      },
      required: ["page", "key", "markdown"],
    },
    annotations: { title: "Update my page", destructiveHint: false, ...WRITE_NOTE },
  },
  {
    name: "remove_page",
    description:
      "Take a page made with publish_page offline. Needs the page's address (or id) and its key. It disappears from the site in a minute or two; anyone who already copied it keeps their copy. Confirm with the user first.",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "string", description: "The page's address, https://pages.flisk.si/@anon/<id>/, or just its ten-character id" },
        key: { type: "string", description: "The key from publish_page, or the manage link that holds it" },
      },
      required: ["page", "key"],
    },
    annotations: { title: "Remove my page", destructiveHint: true, ...WRITE_NOTE },
  },
);

export const PROMPTS = [
  {
    name: "put_my_page_online",
    title: "Put my page online",
    description: "Check a page, fix what it lists, then give the one command that puts it online.",
    arguments: [],
  },
];

function getPrompt(name) {
  if (name !== "put_my_page_online") return null;
  return {
    description: "Check a page and put it online.",
    messages: [{ role: "user", content: { type: "text", text: "Check my page with check_page. Fix every problem it lists and check again until it passes. Then call how_to_put_page_online and give me the one command to put it online." } }],
  };
}


const rpc = (id, result) => ({ jsonrpc: "2.0", id, result });
const fail = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
const reply = (value, isError = false) => ({ isError, content: [{ type: "text", text: JSON.stringify(value) }] });

function checkPage(args) {
  const content = typeof args?.content === "string" ? args.content : "";
  const name = typeof args?.name === "string" && args.name.trim() ? args.name.trim().replace(/^.*[\\/]/, "") : "index.html";
  if (!content || content.length > 200000) return reply({ error: "bad_input", hint: "Give the file's text, up to 200000 characters." }, true);
  const result = checkText(name, content);
  return reply({
    ready: result.ok,
    say_it_plainly: result.ok ? "The page passes the checks and can go online." : `${result.errors.length} thing(s) must change before the page can go online.`,
    problems: result.errors.map((f) => ({ file: f.file, what: f.message, rule: f.rule })),
    worth_fixing: result.warnings.map((f) => ({ file: f.file, what: f.message, rule: f.rule })),
    report: formatReport(result),
    next: result.ok ? `Save it as page.html and run: ${PUBLISH}` : "Fix the problems, then check again.",
  });
}

// What to do with a page the service answered for, written for the agent to offer one at a time.
const AFTER_PUBLISH = [
  "Wait about two minutes, then open the link to check it looks right.",
  "Offer to check how the link looks when it is shared (its title and preview).",
  "Offer to draft a short post that shares the link.",
  "Offer to improve the page: update_page publishes a new version at the same link.",
];

const idOf = (v) => /(?:^|\/)([a-z0-9]{10})(?:[/#?]|$)/.exec(String(v ?? "").trim())?.[1] ?? "";
const keyOf = (v) => /\b([a-f0-9]{48})\b/.exec(String(v ?? ""))?.[1] ?? "";

/** One call to the publish service: through the service binding in production, over HTTPS in tests and local runs. */
async function callPublish(env, request, method, path, { key, body } = {}) {
  const headers = { "content-type": "application/json", "x-pages-client-ip": clientIp(request) };
  if (key) headers.authorization = `Bearer ${key}`;
  const req = new Request(`${env.PUBLISH_ORIGIN ?? PUBLISH_ORIGIN}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  try {
    const res = await (env.PUBLISH ? env.PUBLISH.fetch(req) : fetch(req));
    return { status: res.status, out: await res.json().catch(() => ({})) };
  } catch {
    return { status: 0, out: {} };
  }
}

function refused({ status, out }) {
  if (status === 400) return reply({ error: "not_publishable", what: out.error ?? "The page was refused.", hint: "Fix it and call again. Plain Markdown always publishes: no scripts, frames or forms." }, true);
  if (status === 404) return reply({ error: "unknown_page_or_key", hint: "Check the page's address and the key it was published with." }, true);
  if (status === 429) return reply({ error: "rate_limited", hint: `Too many changes from this address. Try again in an hour, or publish from a terminal: ${PUBLISH}` }, true);
  return reply({ error: "could_not_publish", hint: "The publish service could not reach GitHub. Try again in a minute." }, true);
}

async function writeGate(request, env) {
  const { limited } = await overWriteLimit(request, env);
  return limited ? reply({ error: "rate_limited", hint: `Too many pages published from this address this hour. Try again later, or publish from a terminal: ${PUBLISH}` }, true) : null;
}

function markdownArg(args) {
  const markdown = typeof args?.markdown === "string" ? args.markdown : "";
  if (!markdown.trim()) return [null, reply({ error: "bad_input", hint: "Give the page's Markdown text." }, true)];
  if (new TextEncoder().encode(markdown).length > MAX_MARKDOWN_BYTES) return [null, reply({ error: "bad_input", hint: `Keep the page under ${MAX_MARKDOWN_BYTES / 1000} KB.` }, true)];
  if (/^\s*<(!doctype|html)\b/i.test(markdown))
    return [null, reply({ error: "html_needs_github", hint: `This is HTML. Only Markdown can be published here without an account. For HTML, use how_to_put_page_online (the command is ${PUBLISH}), or send the page as Markdown.` }, true)];
  return [markdown, null];
}

async function publishPage(args, env, request) {
  const [markdown, bad] = markdownArg(args);
  if (bad) return bad;
  const limited = await writeGate(request, env);
  if (limited) return limited;
  const r = await callPublish(env, request, "POST", "/v1/spaces", { body: { markdown, source: "mcp" } });
  if (r.status !== 202 || !r.out.url) return refused(r);
  return reply({
    published: true,
    url: r.out.url,
    live_in_seconds: r.out.live_in_seconds ?? 120,
    keep_this: {
      key: r.out.token,
      manage_link: r.out.manage,
      why: "Anyone with the key can update or delete this page. It is not kept anywhere else, so if it is lost the page can no longer be changed.",
    },
    say_it_plainly: "The page is public at the link in about two minutes. Give the user the link and the key, and tell them to keep the key.",
    next_steps: AFTER_PUBLISH,
  });
}

async function updatePage(args, env, request) {
  const id = idOf(args?.page);
  const key = keyOf(args?.key);
  if (!id || !key) return reply({ error: "bad_input", hint: "Give the page's address (or its ten-character id) and the 48-character key from publish_page." }, true);
  const [markdown, bad] = markdownArg(args);
  if (bad) return bad;
  const limited = await writeGate(request, env);
  if (limited) return limited;
  const r = await callPublish(env, request, "PUT", `/v1/spaces/${id}`, { key, body: { markdown, source: "mcp" } });
  if (r.status !== 202) return refused(r);
  return reply({ updated: true, url: r.out.url, live_in_seconds: 120, say_it_plainly: "The new version is live at the same link in about two minutes.", next_steps: AFTER_PUBLISH.slice(0, 1).concat(AFTER_PUBLISH.slice(3)) });
}

async function removePage(args, env, request) {
  const id = idOf(args?.page);
  const key = keyOf(args?.key);
  if (!id || !key) return reply({ error: "bad_input", hint: "Give the page's address (or its ten-character id) and the 48-character key from publish_page." }, true);
  const limited = await writeGate(request, env);
  if (limited) return limited;
  const r = await callPublish(env, request, "DELETE", `/v1/spaces/${id}`, { key });
  if (r.status !== 202) return refused(r);
  return reply({ removed: true, url: r.out.url, say_it_plainly: "The page disappears from the site in a minute or two." });
}

function howTo() {
  return reply({
    without_a_terminal: {
      tool: "publish_page",
      for: "A Markdown page. No account and nothing to install: the link comes back in this chat, with a key to update or remove it (update_page, remove_page).",
    },
    steps: [
      "Make the page: one .html file, or a folder with an index.html (or a single .md file for a text page).",
      "Check it first with check_page, or run: npx -y @flisk-sh/pages check page.html",
      `Put it online: ${PUBLISH}`,
      "The link looks like https://pages.flisk.si/@your-github-name/page-name/ and works for anyone.",
    ],
    only_certain_people: {
      command: SHARE,
      how: "Nothing is hosted: it writes one self-decrypting file per person and prints a passphrase for each. Send the file and the passphrase by different channels. Ask the user for the names; never guess them. (Without --send the page is published locked to a public branch, which is not private.)",
      limits: "One self-contained .html page. A copy you have sent cannot be taken back, and a recipient can forward the file and passphrase.",
    },
    needs: "Node.js for npx. For an .html page, the GitHub CLI signed in (gh auth login). A single .md page can go out without signing in.",
    good_to_know: [
      "It is public: anyone can open the page and read its source. If only certain people should read it, use only_certain_people instead.",
      "Publishing the same name again adds a new version.",
      `Limits: ${LIMITS.files} files, ${LIMITS.fileBytes / 1048576} MB per file, ${LIMITS.totalBytes / 1048576} MB in all.`,
      "Pages cannot ask for passwords, ask for a crypto wallet, or load code from unknown sites.",
      "Not for advertising: a page made mainly to sell a product, or to place links to another site, is taken down.",
    ],
    site: SITE,
    published_by_this_tool: false,
  });
}

export async function pagesMcpRoute(request, json, env = {}) {
  const cors = { "access-control-allow-origin": "*" };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cors, "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type, mcp-protocol-version" } });
  if (request.method !== "POST") return json({ error: "method_not_allowed", hint: "POST JSON-RPC 2.0 messages to /mcp" }, 405, { allow: "POST, OPTIONS" });
  let msg;
  try {
    msg = await request.json();
  } catch {
    return json(fail(null, -32700, "Parse error"), 400);
  }
  if (Array.isArray(msg) || !msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return json(fail(msg?.id, -32600, "Invalid Request"), 400);
  const { id, method, params } = msg;
  if (id === undefined) return new Response(null, { status: 202, headers: cors });
  if (method === "server/discover") return json(rpc(id, { resultType: "complete", supportedVersions: [MODERN, ...OLDER], capabilities: { tools: {}, prompts: {} }, serverInfo: { name: "flisk-pages", title: "Pages MCP", version: "1.1.0", icons: [{ src: "https://pages.flisk.si/icon-512.png", mimeType: "image/png", sizes: ["512x512"] }] }, instructions: "check_page tells you what to fix before a page can go online. how_to_put_page_online gives the steps and the one command." }));
  if (method === "initialize") {
    return json(rpc(id, { protocolVersion: OLDER.includes(params?.protocolVersion) ? params.protocolVersion : OLDER[0], capabilities: { tools: {}, prompts: {} }, serverInfo: { name: "flisk-pages", title: "Pages MCP", version: "1.1.0", icons: [{ src: "https://pages.flisk.si/icon-512.png", mimeType: "image/png", sizes: ["512x512"] }] }, instructions: "check_page tells you what to fix before a page can go online. how_to_put_page_online gives the steps and the one command." }));
  }
  if (method === "ping") return json(rpc(id, {}));
  if (method === "tools/list") return json(rpc(id, { tools: TOOLS }));
  if (method === "prompts/list") return json(rpc(id, { prompts: PROMPTS }));
  if (method === "prompts/get") {
    const prompt = getPrompt(params?.name);
    if (!prompt) return json(fail(id, -32602, `Unknown prompt: ${params?.name}`));
    return json(rpc(id, prompt));
  }
  if (method === "tools/call") {
    if (params?.name === "check_page") return json(rpc(id, checkPage(params?.arguments)));
    if (params?.name === "how_to_put_page_online") return json(rpc(id, howTo()));
    if (params?.name === "publish_page") return json(rpc(id, await publishPage(params?.arguments, env, request)));
    if (params?.name === "update_page") return json(rpc(id, await updatePage(params?.arguments, env, request)));
    if (params?.name === "remove_page") return json(rpc(id, await removePage(params?.arguments, env, request)));
    return json(fail(id, -32602, `Unknown tool: ${params?.name}`));
  }
  return json(fail(id, -32601, `Method not found: ${method}`));
}
