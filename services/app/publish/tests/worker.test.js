import { beforeAll, describe, expect, it } from "bun:test";
import { ROBOTS, checkMarkdown, clientIp, handle, MAX_MARKDOWN_BYTES, newId, newToken, readSession, safeReturn, sha256, signSession } from "../src/worker.js";

const env = {
	PAGES_REPO: "flisk-sh/pages",
	PAGES_ORIGIN: "https://pages.test",
	PUBLISH_ORIGIN: "https://publish.test",
	ALLOWED_ORIGINS: "https://roadmap.test,https://pages.test",
	SIGN_IN_ORIGINS: "https://roadmap.test",
	GITHUB_TOKEN: "t",
};
/** A fetch that records the dispatches the worker sends and answers like GitHub. */
function github(status = 204) {
	const sent = [];
	const fetcher = async (url, init) => {
		sent.push({ url, body: JSON.parse(init.body), auth: init.headers.authorization });
		return new Response(null, { status });
	};
	return { sent, fetcher };
}
const req = (method, path, body, headers = {}) =>
	new Request(`https://publish.test${path}`, {
		method,
		headers: { "content-type": "application/json", origin: "https://roadmap.test", ...headers },
		body: body === undefined ? undefined : JSON.stringify(body),
	});

describe("publishing", () => {
	it("dispatches a new anonymous space and answers with its link, key and manage page", async () => {
		const gh = github();
		const res = await handle(req("POST", "/v1/spaces", { markdown: "# Hi\n\nA portfolio.", source: "roadmap.flisk.si/portfolio" }), env, gh.fetcher);
		expect(res.status).toBe(202);
		expect(res.headers.get("access-control-allow-origin")).toBe("https://roadmap.test");
		const out = await res.json();
		expect(out.id).toMatch(/^[a-z0-9]{10}$/);
		expect(out.url).toBe(`https://pages.test/@anon/${out.id}/`);
		expect(out.manage).toBe(`https://publish.test/manage/${out.id}#${out.token}`);
		expect(gh.sent).toHaveLength(1);
		expect(gh.sent[0].url).toBe("https://api.github.com/repos/flisk-sh/pages/dispatches");
		expect(gh.sent[0].body.event_type).toBe("pages-anon");
		const p = gh.sent[0].body.client_payload;
		expect(p).toMatchObject({ op: "publish", id: out.id, markdown: "# Hi\n\nA portfolio.", source: "roadmap.flisk.si/portfolio" });
		// only the hash of the key leaves the worker
		expect(p.hash).toBe(await sha256(out.token));
		expect(JSON.stringify(p)).not.toContain(out.token);
	});

	it.each([
		["no markdown", {}],
		["empty markdown", { markdown: "  " }],
		["a script", { markdown: "# x\n<script>alert(1)</script>" }],
		["an iframe", { markdown: "<iframe src=x>" }],
		["a password field", { markdown: '<input type="password">' }],
		["too big", { markdown: "x".repeat(MAX_MARKDOWN_BYTES + 1) }],
	])("refuses %s without calling GitHub", async (_, body) => {
		const gh = github();
		const res = await handle(req("POST", "/v1/spaces", body), env, gh.fetcher);
		expect(res.status).toBe(400);
		expect(gh.sent).toHaveLength(0);
	});

	it("says so when GitHub does not take the dispatch", async () => {
		expect((await handle(req("POST", "/v1/spaces", { markdown: "# x" }), env, github(401).fetcher)).status).toBe(502);
	});

	it("gives other sites no CORS headers", async () => {
		const res = await handle(req("POST", "/v1/spaces", { markdown: "# x" }, { origin: "https://evil.test" }), env, github().fetcher);
		expect(res.headers.get("access-control-allow-origin")).toBeNull();
	});

	it("answers the preflight from an allowed site", async () => {
		const res = await handle(req("OPTIONS", "/v1/spaces"), env);
		expect(res.status).toBe(204);
		expect(res.headers.get("access-control-allow-methods")).toContain("DELETE");
	});
});

describe("quoted code", () => {
	it.each([
		["a fenced block", "```html\n<script src=app.js></script>\n```"],
		["an unclosed fence", "~~~\n<iframe src=x>"],
		["inline code", "Put a `<form>` around it, then ``<input type=\"password\">``."],
	])("lets %s name a tag", (_, markdown) => {
		expect(checkMarkdown(markdown)).toBe("");
	});

	it.each([
		["after a fence has closed", "```\nx\n```\n<script>x</script>"],
		["between two stray backticks in other paragraphs", "a ` b\n\n<script>x</script>\n\nc ` d"],
	])("still refuses a tag %s", (_, markdown) => {
		expect(checkMarkdown(markdown)).not.toBe("");
	});
});

describe("hostile input", () => {
	// A backtracking pattern took a minute on the first of these.
	it.each([
		["a long unpaired run of backticks", `a${"`".repeat(20_000)}${"x".repeat(19_999)}`],
		["only backticks", `a${"`".repeat(39_999)}`],
		["many openers", "```a\n".repeat(8_000)],
	])("checks %s at once", (_, markdown) => {
		const start = performance.now();
		checkMarkdown(markdown);
		expect(performance.now() - start).toBeLessThan(200);
	});
});

describe("changing an anonymous space", () => {
	const id = "abcdefghjk";
	const token = "a".repeat(48);
	/** GitHub with the space's branch holding `held` as its key hash, or no branch. */
	const withBranch = (held) => {
		const gh = github();
		const fetcher = async (url, init) => {
			if (init.method === "POST") return gh.fetcher(url, init);
			if (!held) return new Response("{}", { status: 422 });
			return Response.json({ commit: { message: `Publish @anon/${id}\n\nPages-Edit-Hash: ${held}` } });
		};
		return { sent: gh.sent, fetcher };
	};
	const del = (gh) => handle(req("DELETE", `/v1/spaces/${id}`, undefined, { authorization: `Bearer ${token}` }), env, gh.fetcher);

	it("refuses a wrong key instead of answering that it is done", async () => {
		const gh = withBranch("0".repeat(64));
		expect((await del(gh)).status).toBe(404);
		expect(gh.sent).toHaveLength(0);
	});

	it.each([
		["the right key", async () => sha256(token)],
		["a space not committed yet", async () => ""],
	])("dispatches for %s", async (_, held) => {
		const gh = withBranch(await held());
		expect((await del(gh)).status).toBe(202);
		expect(gh.sent).toHaveLength(1);
	});
});

describe("a CV request", () => {
	it("is refused without a GitHub sign-in: one CV per GitHub account", async () => {
		const gh = github();
		const res = await handle(req("POST", "/v1/spaces", { cv: { me: "bun3,helm2", name: "Sam" } }), env, gh.fetcher);
		expect(res.status).toBe(403);
		expect((await res.json()).error).toContain("one CV per GitHub account");
		expect(gh.sent).toHaveLength(0);
	});

	it("still publishes Markdown anonymously", async () => {
		const gh = github();
		expect((await handle(req("POST", "/v1/spaces", { markdown: "# Hi\n\nA note." }), env, gh.fetcher)).status).toBe(202);
	});

	const signed = { ...env, GITHUB_CLIENT_ID: "cid", GITHUB_CLIENT_SECRET: "sec", SESSION_SECRET: "s3cret" };
	const asSam = async () => ({ authorization: `Bearer ${await signSession(signed, "sam")}` });

	it("sends only the ratings and a cleaned name to GitHub, for the signed-in login", async () => {
		const gh = github();
		const res = await handle(req("PUT", "/v1/me/space", { cv: { me: "bun3,helm2", name: " Sam  <b>Doe</b> " } }, await asSam()), signed, gh.fetcher);
		expect(res.status).toBe(202);
		const p = gh.sent[0].body.client_payload;
		expect(p.cv).toEqual({ me: "bun3,helm2", name: "Sam bDoe/b" });
		expect(p.owner).toBe("sam");
		expect(p.markdown).toBeUndefined();
	});

	it.each([
		["no ratings", { cv: {} }],
		["markup in the ratings", { cv: { me: "<script>" } }],
		["a level above 3", { cv: { me: "bun4" } }],
		["a name that is not text", { cv: { me: "bun3", name: 7 } }],
	])("refuses %s", async (_, body) => {
		expect((await handle(req("PUT", "/v1/me/space", body, await asSam()), signed, github().fetcher)).status).toBe(400);
	});
});

describe("updating and deleting", () => {
	const id = "abcdefghjk";
	const token = "a".repeat(48);

	it("sends the key's hash with the new version", async () => {
		const gh = github();
		const res = await handle(req("PUT", `/v1/spaces/${id}`, { markdown: "# v2" }, { authorization: `Bearer ${token}` }), env, gh.fetcher);
		expect(res.status).toBe(202);
		expect(gh.sent[0].body.client_payload).toEqual({ op: "update", id, hash: await sha256(token), markdown: "# v2" });
	});

	it("sends a delete with the key's hash", async () => {
		const gh = github();
		const res = await handle(req("DELETE", `/v1/spaces/${id}`, undefined, { authorization: `Bearer ${token}` }), env, gh.fetcher);
		expect(res.status).toBe(202);
		expect(gh.sent[0].body.client_payload).toEqual({ op: "delete", id, hash: await sha256(token) });
	});

	it("refuses a malformed id or key", async () => {
		const gh = github();
		expect((await handle(req("DELETE", "/v1/spaces/../x", undefined, { authorization: `Bearer ${token}` }), env, gh.fetcher)).status).toBe(404);
		expect((await handle(req("DELETE", `/v1/spaces/${id}`, undefined, { authorization: "Bearer nope" }), env, gh.fetcher)).status).toBe(404);
		expect(gh.sent).toHaveLength(0);
	});
});

describe("helpers", () => {
	it("ids are 10 unambiguous characters and keys 48 hex", () => {
		const ids = new Set(Array.from({ length: 500 }, newId));
		expect(ids.size).toBe(500);
		for (const i of ids) expect(i).toMatch(/^[a-km-np-z2-9]{10}$/);
		expect(newToken()).toMatch(/^[a-f0-9]{48}$/);
	});

	it("allows ordinary Markdown with tables, bars and links", () => {
		expect(checkMarkdown("# Me\n\n| a | b |\n| - | - |\n| `██░░` | 3 |\n\n[roadmap](https://roadmap.flisk.si)")).toBe("");
	});

	it("serves a manage page that keeps the key out of the request", async () => {
		const res = await handle(new Request("https://publish.test/manage/abcdefghjk"), env);
		expect(res.headers.get("content-type")).toContain("text/html");
		expect(res.headers.get("referrer-policy")).toBe("no-referrer");
		const html = await res.text();
		expect(html).toContain("https://pages.test/@anon/abcdefghjk/");
		expect(html).toContain("location.hash");
	});
});

describe("signing in through login.flisk.si", () => {
	const b64u = (b) => Buffer.from(b).toString("base64url");
	const keys = crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]);
	const auth = { ...env, LOGIN_ORIGIN: "https://login.test", LOGIN_PUBLIC_KEY: "", SESSION_SECRET: "s3cret" };
	beforeAll(async () => {
		auth.LOGIN_PUBLIC_KEY = b64u(await crypto.subtle.exportKey("raw", (await keys).publicKey));
	});
	const back = "https://roadmap.test/portfolio/?me=bun3";
	const start = (to = back) => handle(new Request(`https://publish.test/auth/github?return=${encodeURIComponent(to)}`), auth);
	async function token(claims = {}) {
		const now = Math.floor(Date.now() / 1000);
		const payload = b64u(JSON.stringify({ login: "Odykyi", id: 7, aud: "https://publish.test", iat: now, exp: now + 60, ...claims }));
		return `${payload}.${b64u(await crypto.subtle.sign("Ed25519", (await keys).privateKey, new TextEncoder().encode(payload)))}`;
	}
	/** Starts a sign-in and comes back from login, with a token that says `claims`. */
	async function callback({ claims, to, cookies = (c) => c } = {}) {
		const res = await start(to);
		const s = new URL(new URL(res.headers.get("location")).searchParams.get("return")).searchParams.get("s");
		const cookie = cookies(res.headers.getSetCookie().map((c) => c.split(";")[0])).join("; ");
		return handle(new Request(`https://publish.test/auth/callback?s=${s}&flisk_token=${await token(claims)}`, { headers: { cookie } }), auth, () => { throw new Error("nobody else is asked"); });
	}

	it("sends the visitor to login, which comes back here", async () => {
		const res = await start();
		expect(res.status).toBe(302);
		const to = new URL(res.headers.get("location"));
		expect(to.origin + to.pathname).toBe("https://login.test/start");
		expect(to.searchParams.get("return")).toStartWith("https://publish.test/auth/callback?s=");
		for (const line of res.headers.getSetCookie()) expect(line).toMatch(/^__Host-.*HttpOnly.*Secure/);
	});

	it("does not return to a page outside the allowed sites", async () => {
		expect((await start("https://evil.test/")).status).toBe(400);
		expect(safeReturn(auth, "javascript:alert(1)")).toBe("");
		expect(safeReturn(auth, "https://roadmap.test/a?b=1#x")).toBe("https://roadmap.test/a?b=1");
		const planted = await callback({ cookies: ([state]) => [state, `__Host-publish_back=${b64u("https://evil.test/")}`] });
		expect([planted.status, planted.headers.get("location")]).toEqual([400, null]);
	});

	it("never gives a session to a page that a visitor published", async () => {
		const page = "https://pages.test/@mallory/evil/";
		expect((await start(page)).status).toBe(400);
		expect(safeReturn({ ...auth, SIGN_IN_ORIGINS: "https://pages.test" }, page)).toBe("");
	});

	it("returns a signed session to the page that asked, also to a long address", async () => {
		for (const to of [back, `https://roadmap.test/portfolio/?me=${"helm2,".repeat(300)}`]) {
			const res = await callback({ to });
			expect(res.status).toBe(302);
			const [page, session] = res.headers.get("location").split("#gh=");
			expect(page).toBe(to);
			expect(session).toStartWith("gh1.");
			expect(await readSession(auth, session)).toBe("odykyi");
			expect(res.headers.getSetCookie().every((c) => /Max-Age=0/.test(c))).toBe(true);
		}
	});

	it("refuses a token for another site, an old one, and a sign-in that this browser did not start", async () => {
		for (const more of [{ claims: { aud: "https://chat.test" } }, { claims: { exp: 1 } }, { cookies: () => [] }, { cookies: ([, kept]) => [kept] }]) {
			const res = await callback(more);
			expect([res.status, res.headers.get("location")]).toEqual([400, null]);
		}
	});

	it("signs sessions that expire and cannot be forged", async () => {
		const t = await signSession(auth, "Sam", 0);
		expect(await readSession(auth, t, 1000)).toBe("sam");
		expect(await readSession(auth, t, 3_700_000)).toBe("");
		expect(await readSession({ ...auth, SESSION_SECRET: "other" }, t, 1000)).toBe("");
		const [a, , c] = t.split(".");
		const forged = `${a}.${btoa(JSON.stringify({ login: "root", exp: 9e9 })).replace(/=+$/, "")}.${c}`;
		expect(await readSession(auth, forged, 1000)).toBe("");
	});

	it("saves a signed-in CV for the session's login, whatever the body says", async () => {
		const gh = github();
		const session = await signSession(auth, "odykyi");
		const res = await handle(req("PUT", "/v1/me/space", { cv: { me: "bun3", name: "Sam" }, owner: "victim" }, { authorization: `Bearer ${session}` }), auth, gh.fetcher);
		expect(res.status).toBe(202);
		expect((await res.json()).url).toBe("https://pages.test/@odykyi/cv/");
		expect(gh.sent[0].body.client_payload).toEqual({ op: "save", owner: "odykyi", cv: { me: "bun3", name: "Sam" } });
	});

	it("takes it down, and refuses without a valid session", async () => {
		const gh = github();
		const session = await signSession(auth, "odykyi");
		expect((await handle(req("DELETE", "/v1/me/space", undefined, { authorization: `Bearer ${session}` }), auth, gh.fetcher)).status).toBe(202);
		expect(gh.sent[0].body.client_payload).toEqual({ op: "remove", owner: "odykyi" });
		expect((await handle(req("DELETE", "/v1/me/space", undefined, { authorization: "Bearer nope" }), auth, gh.fetcher)).status).toBe(401);
		expect(gh.sent).toHaveLength(1);
		const me = await handle(req("GET", "/v1/me", undefined, { authorization: `Bearer ${session}` }), auth);
		expect(await me.json()).toEqual({ login: "odykyi" });
	});
});

describe("crawlers", () => {
	it("keeps every crawler off this host, sign-in links included", async () => {
		const res = await handle(new Request("https://publish.test/robots.txt"), env);
		expect(res.status).toBe(200);
		expect(await res.text()).toBe(ROBOTS);
		expect(ROBOTS).toContain("Disallow: /\n");
	});
});

describe("who is asking", () => {
	const asked = (headers) => clientIp(new Request("https://publish.test/v1/spaces", { headers }));
	it("takes the address Cloudflare saw, whatever else the caller sends", () => {
		expect(asked({ "cf-connecting-ip": "1.2.3.4" })).toBe("1.2.3.4");
		expect(asked({ "cf-connecting-ip": "1.2.3.4", "x-pages-client-ip": "9.9.9.9" })).toBe("1.2.3.4");
	});
	it("takes the address a Worker names when the call is internal and has none", () => {
		expect(asked({ "x-pages-client-ip": "9.9.9.9" })).toBe("9.9.9.9");
		expect(asked({ "x-pages-client-ip": "x".repeat(200) })).toHaveLength(64);
	});
	it("is unknown with neither", () => expect(asked({})).toBe("unknown"));

	it("counts each person behind the MCP on their own, not all of them as one caller", async () => {
		const store = new Map();
		const saved = globalThis.caches;
		globalThis.caches = {
			default: { async match(r) { const v = store.get(r.url); return v === undefined ? undefined : new Response(v); }, async put(r, res) { store.set(r.url, await res.text()); } },
		};
		try {
			const e = { ...env, MAX_PER_IP_HOUR: "1" };
			const publish = (who) => handle(req("POST", "/v1/spaces", { markdown: "# Hi", source: "mcp" }, { "x-pages-client-ip": who }), e, github().fetcher);
			expect((await publish("5.5.5.5")).status).toBe(202);
			expect((await publish("5.5.5.5")).status).toBe(429);
			expect((await publish("6.6.6.6")).status).toBe(202);
		} finally {
			globalThis.caches = saved;
		}
	});
});
