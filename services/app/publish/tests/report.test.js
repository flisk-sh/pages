import { afterEach, beforeAll, describe, expect, it } from "bun:test";
import { handle } from "../src/worker.js";
import { lock, readReport, spaceOf, unlock } from "../src/report.js";

let pub;
let priv;
let env;
beforeAll(async () => {
	const k = await crypto.subtle.generateKey({ name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["encrypt", "decrypt"]);
	pub = await crypto.subtle.exportKey("jwk", k.publicKey);
	priv = await crypto.subtle.exportKey("jwk", k.privateKey);
	env = { PAGES_REPO: "flisk-sh/pages", PAGES_ORIGIN: "https://pages.test", PUBLISH_ORIGIN: "https://publish.test", GITHUB_TOKEN: "t", REPORT_PUBKEY: JSON.stringify(pub) };
});
const saved = globalThis.caches;
afterEach(() => {
	globalThis.caches = saved;
});
/** A Cache API that remembers, so the counters work. */
function memoryCache() {
	const m = new Map();
	globalThis.caches = { default: { match: async (r) => (m.has(r.url) ? new Response(m.get(r.url)) : undefined), put: async (r, res) => void m.set(r.url, await res.text()) } };
}
const github = (status = 204) => {
	const sent = [];
	return { sent, fetcher: async (url, init) => (sent.push({ url, body: JSON.parse(init.body) }), new Response(null, { status })) };
};
const form = (fields, headers = {}) => {
	const body = new URLSearchParams(fields);
	return new Request("https://publish.test/v1/report", { method: "POST", body, headers: { "cf-connecting-ip": "1.2.3.4", ...headers } });
};
const ok = { space: "https://pages.flisk.si/@sam/notes/", reason: "personal-data", text: "It shows my home address and phone number." };

describe("the address", () => {
	it("is read from a link, a path or a file of the page, and nothing else", () => {
		expect(spaceOf("https://pages.flisk.si/@Sam/notes/chart.svg")).toEqual({ handle: "sam", slug: "notes" });
		expect(spaceOf("@sam/notes")).toEqual({ handle: "sam", slug: "notes" });
		expect(spaceOf("https://evil.example/@sam/notes/")).toBeNull();
		expect(spaceOf("https://pages.flisk.si/about")).toBeNull();
	});
});

describe("reading a report", () => {
	it("needs a reason and an explanation", () => {
		expect(readReport({ ...ok, reason: "nope" }).error).toBeTruthy();
		expect(readReport({ ...ok, text: "bad" }).error).toBeTruthy();
		expect(readReport(ok).report.space).toEqual({ handle: "sam", slug: "notes" });
	});
	it("needs a name, an email and both statements for a copyright notice, and no email for the rest", () => {
		expect(readReport({ ...ok, reason: "copyright" }).error).toMatch(/name and an email/);
		expect(readReport({ ...ok, reason: "copyright", name: "A", email: "a@b.co" }).error).toMatch(/statements/);
		expect(readReport({ ...ok, reason: "copyright", name: "A", email: "a@b.co", good_faith: "on", accurate: "on" }).report).toBeTruthy();
	});
	it("ignores a form whose hidden field is filled", () => {
		expect(readReport({ ...ok, website: "http://spam" }).spam).toBe(true);
	});
});

describe("locking", () => {
	it("opens only with the private key", async () => {
		const sealed = await lock(pub, "secret text, a@b.co");
		expect(sealed).not.toContain("secret");
		expect(await unlock(priv, sealed)).toBe("secret text, a@b.co");
	});
});

describe("POST /v1/report", () => {
	it("dispatches the address and reason in the clear and the text and email locked, and removes nothing", async () => {
		memoryCache();
		const gh = github();
		const res = await handle(form({ ...ok, email: "reporter@example.com" }), env, gh.fetcher);
		expect(res.status).toBe(202);
		expect(gh.sent).toHaveLength(1);
		const { event_type, client_payload: p } = gh.sent[0].body;
		expect(event_type).toBe("report");
		expect([p.handle, p.slug, p.reason]).toEqual(["sam", "notes", "personal-data"]);
		expect(JSON.stringify(p)).not.toContain("reporter@example.com");
		expect(JSON.stringify(p)).not.toContain("home address");
		expect(JSON.parse(await unlock(priv, p.sealed)).email).toBe("reporter@example.com");
		expect(await res.text()).toContain(p.id);
	});
	it("answers 400 for a bad report and sends nothing", async () => {
		memoryCache();
		const gh = github();
		const res = await handle(form({ ...ok, reason: "x" }), env, gh.fetcher);
		expect(res.status).toBe(400);
		expect(gh.sent).toHaveLength(0);
	});
	it("says 'received' to a bot and sends nothing", async () => {
		memoryCache();
		const gh = github();
		const res = await handle(form({ ...ok, website: "x" }), env, gh.fetcher);
		expect(res.status).toBe(200);
		expect(gh.sent).toHaveLength(0);
	});
	it("stops the fourth report from one address in an hour", async () => {
		memoryCache();
		const gh = github();
		const codes = [];
		for (let i = 0; i < 4; i++) codes.push((await handle(form(ok), env, gh.fetcher)).status);
		expect(codes).toEqual([202, 202, 202, 429]);
		expect(gh.sent).toHaveLength(3);
		const other = await handle(form(ok, { "cf-connecting-ip": "9.9.9.9" }), env, gh.fetcher);
		expect(other.status).toBe(202);
	});
	it("answers 502 when GitHub refuses and 503 without a key", async () => {
		memoryCache();
		expect((await handle(form(ok), env, github(500).fetcher)).status).toBe(502);
		expect((await handle(form(ok, { "cf-connecting-ip": "5.5.5.5" }), { ...env, REPORT_PUBKEY: "" }, github().fetcher)).status).toBe(503);
	});
	it("loads nothing from outside but the typeface", async () => {
		memoryCache();
		const res = await handle(form(ok), env, github().fetcher);
		expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
		expect(await res.text()).not.toMatch(/<script|https?:\/\/(?!pages\.flisk\.si|flisk\.si\/assets\/fonts\/flisk-sans\.css)/);
	});
});
