// gel:no-site-chrome the report form works with no script and no tracker
// Reports about a published page (POST /v1/report). A form on pages.flisk.si/report posts here without JavaScript.
// The report goes to GitHub as a repository_dispatch, which .github/workflows/report.yml turns into an issue. The
// issue is public, so it carries only the address, the reason and a reference. What the reporter wrote and their
// name and email are locked here with the operator's public key (REPORT_PUBKEY), so they are never in the event, the
// workflow log or the issue in the clear. Only the holder of the private key (scripts/reports.ts) can read them.
// A report never removes anything: a person reads it and decides (docs/adr/0001).
export const REASONS = ["copyright", "illegal", "personal-data", "other"];
export const MAX_TEXT = 2000;
const ADDRESS = /^\/?@([a-z0-9-]{1,39})\/([a-z0-9-]{1,64})\/?$/;
const b64 = (bytes) => {
	let s = "";
	for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
	return btoa(s);
};
const unb64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** "@sam/notes" out of a pasted address such as https://pages.flisk.si/@sam/notes/, or null. */
export function spaceOf(text) {
	const raw = String(text ?? "").trim().slice(0, 300);
	let path = raw;
	try {
		const u = new URL(raw);
		if (u.hostname !== "pages.flisk.si" && !u.hostname.endsWith(".test")) return null;
		path = u.pathname;
	} catch {}
	// A page's own files (/@sam/notes/chart.svg) count as the page.
	const m = path.match(/^\/?@([a-z0-9-]{1,39})\/([a-z0-9-]{1,64})(?:\/.*)?$/i);
	if (!m) return null;
	const handle = m[1].toLowerCase();
	const slug = m[2].toLowerCase();
	return ADDRESS.test(`/@${handle}/${slug}`) ? { handle, slug } : null;
}

/** Checks what the form sent. Returns { report } or { error }. Nothing here reaches GitHub. */
export function readReport(fields) {
	if (fields.website) return { spam: true }; // the hidden field a person never fills
	const space = spaceOf(fields.space);
	if (!space) return { error: "Give the address of the page, such as https://pages.flisk.si/@someone/page/." };
	const reason = String(fields.reason ?? "");
	if (!REASONS.includes(reason)) return { error: "Choose a reason." };
	const text = String(fields.text ?? "").trim();
	if (text.length < 10) return { error: "Say what is wrong, in a sentence or more." };
	if (text.length > MAX_TEXT) return { error: `Keep the explanation under ${MAX_TEXT} characters.` };
	const email = String(fields.email ?? "").trim().slice(0, 200);
	const name = String(fields.name ?? "").trim().slice(0, 100);
	if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "That email address does not look right." };
	if (reason === "copyright") {
		if (!email || !name) return { error: "A copyright notice needs your name and an email address, so that we can write back." };
		if (fields.good_faith !== "on" || fields.accurate !== "on")
			return { error: "A copyright notice needs both statements ticked." };
	}
	return { report: { space, reason, text, email, name, good_faith: fields.good_faith === "on", accurate: fields.accurate === "on" } };
}

/** Locks text for the holder of the private key: a fresh AES-GCM key, itself locked with RSA-OAEP. */
export async function lock(publicJwk, text) {
	const rsa = await crypto.subtle.importKey("jwk", publicJwk, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"]);
	const aes = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]);
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aes, new TextEncoder().encode(text));
	const key = await crypto.subtle.encrypt({ name: "RSA-OAEP" }, rsa, await crypto.subtle.exportKey("raw", aes));
	return `${b64(key)}.${b64(iv)}.${b64(data)}`;
}

/** The other half, for the operator's script. */
export async function unlock(privateJwk, locked) {
	const [k, i, d] = locked.split(".");
	const rsa = await crypto.subtle.importKey("jwk", privateJwk, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["decrypt"]);
	const raw = await crypto.subtle.decrypt({ name: "RSA-OAEP" }, rsa, unb64(k));
	const aes = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
	return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(i) }, aes, unb64(d)));
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** A small page for people who posted the form. No script; the one outside request is the typeface (Flisk Sans). */
export function answerPage(title, body, status) {
	return new Response(
		`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=1"><style>body{font:400 16px/1.6 "Flisk Sans",system-ui,sans-serif;max-width:34rem;margin:48px auto;padding:0 16px;color:#1b1b1f}h1{font-weight:450;letter-spacing:-.016em}@media(prefers-color-scheme:dark){body{background:#141413;color:#ececf1}a{color:#9ab}}</style></head><body><h1>${esc(title)}</h1>${body}<p><a href="https://pages.flisk.si/">pages.flisk.si</a></p></body></html>`,
		{
			status,
			headers: {
				"content-type": "text/html; charset=utf-8",
				"content-security-policy": "default-src 'none'; style-src 'unsafe-inline' https://flisk.si; font-src https://raw.githubusercontent.com; base-uri 'none'; form-action 'none'",
				"referrer-policy": "no-referrer",
				"cache-control": "no-store",
			},
		},
	);
}

/** Reads the form (or JSON), applies the limit, locks the private part and dispatches. */
export async function handleReport(request, env, fetcher, limited) {
	const wantsJson = (request.headers.get("accept") ?? "").includes("application/json");
	const reply = (status, title, message, extra = {}) =>
		wantsJson
			? new Response(JSON.stringify({ ok: status < 300, message, ...extra }), { status, headers: { "content-type": "application/json" } })
			: answerPage(title, `<p>${esc(message)}</p>`, status);
	if (limited) return reply(429, "Too many reports", "Too many reports from this address for now. Try again in an hour, or write to the contact on pages.flisk.si/report.");
	let fields = {};
	try {
		const type = request.headers.get("content-type") ?? "";
		if (Number(request.headers.get("content-length") ?? 0) > 20_000) return reply(413, "Too long", "That is too long.");
		fields = type.includes("application/json") ? await request.json() : Object.fromEntries(await request.formData());
	} catch {
		return reply(400, "Not understood", "The report could not be read.");
	}
	const read = readReport(fields);
	if (read.spam) return reply(200, "Report received", "Thank you. A person will read it.");
	if (read.error) return reply(400, "Check the report", read.error);
	const { report } = read;
	let pub;
	try {
		pub = JSON.parse(env.REPORT_PUBKEY);
	} catch {
		return reply(503, "Not available", "Reports are not set up on this server yet.");
	}
	const id = [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, "0")).join("");
	const sealed = await lock(
		pub,
		JSON.stringify({ text: report.text, name: report.name, email: report.email, good_faith: report.good_faith, accurate: report.accurate }),
	);
	const res = await fetcher(`https://api.github.com/repos/${env.PAGES_REPO}/dispatches`, {
		method: "POST",
		headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: "application/vnd.github+json", "user-agent": "pages-publish-worker", "content-type": "application/json" },
		body: JSON.stringify({
			event_type: "report",
			client_payload: { id, handle: report.space.handle, slug: report.space.slug, reason: report.reason, sealed, at: new Date().toISOString() },
		}),
	});
	if (res.status !== 204) return reply(502, "Not sent", "The report could not be passed on. Try again in a few minutes.");
	return reply(202, "Report received", `Thank you. Your reference is ${id}. A person reads every report; nothing is removed until they have.`, { id });
}
