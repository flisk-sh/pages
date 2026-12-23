// Flisk Sans is the typeface of every page this site writes: the stylesheet from flisk.si, the font files from GitHub
// (raw.githubusercontent.com). One test per kind of page, so a new kind of page cannot forget it. The pages of publishers
// (/@login/name/) are their own markup: only the bar and the Markdown layout, which Pages writes, carry the typeface.
import { describe, expect, it } from "bun:test";
import { createApp } from "../src/app";
import { blockedPage } from "../src/blocked";
import { csp } from "../src/check.mjs";
import { privacyPage, reportPage } from "../src/legal";
import { sharePage } from "../src/pages";
import { FONT_CSS } from "../src/site";
import {
	markdownPage,
	pagePolicy,
	preparePage,
	type Space,
} from "../src/spaces";

const LINK = `<link rel="stylesheet" href="${FONT_CSS}">`;
const OLD = /Mona Sans|Inter\b|googleapis|gstatic|fontshare|Geist/;

const space: Space = {
	handle: "sam",
	slug: "notes",
	dir: "/nowhere",
	kind: "md",
	title: "Notes",
	description: "Notes",
	unlisted: false,
	locked: false,
	sha: "abc",
	updated: "2026-12-01T00:00:00Z",
	versions: 1,
};

/** The Content-Security-Policy of a page, from its <meta> tag or its header. */
const policyOf = (html: string) =>
	html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] ??
	"";
const directive = (policy: string, name: string) =>
	policy
		.split(";")
		.map((d) => d.trim())
		.find((d) => d.startsWith(`${name} `)) ?? "";

/** Every `font:` shorthand that is not code: it has to start with Flisk Sans. */
function textFonts(html: string): string[] {
	return [...html.matchAll(/font:\s*([^;}]+)/g)]
		.map((m) => m[1])
		.filter((v) => !/mono|monospace|^inherit|^normal 9px/i.test(v))
		.filter((v) => /ui-sans-serif|system-ui|sans-serif/.test(v));
}

function expectFlisksans(html: string, own = true, csp = policyOf(html)) {
	expect(html).toContain(LINK);
	expect(html.indexOf(LINK)).toBeLessThan(html.indexOf("<style>"));
	expect(directive(csp, "style-src").split(" ")).toContain("https://flisk.si");
	expect(directive(csp, "font-src").split(" ")).toContain(
		"https://raw.githubusercontent.com",
	);
	// A publisher's page keeps the hosts it may use for its own fonts; the site's own pages keep none of them.
	if (own) expect(directive(csp, "font-src")).not.toMatch(/gstatic|googleapis/);
	// The policy of a publisher's page may name the hosts a publisher can use; only the page itself must be clean.
	expect(
		html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, ""),
	).not.toMatch(OLD);
	for (const v of textFonts(html)) expect(v).toContain('"Flisk Sans"');
}

describe("Flisk Sans", () => {
	const app = createApp({ publicUrl: "https://pages.test/" });

	it.each([
		"/",
		"/about",
		"/share",
		"/privacy",
		"/report",
		"/404.html",
		"/nope",
	])("is on %s, with a policy that allows it", async (path) => {
		const html = await (await app.request(path)).text();
		expectFlisksans(html);
	});

	it("is on the Hindi pages", async () => {
		expectFlisksans(await (await app.request("/hi/")).text());
	});

	it("is on the report, privacy and share pages as built", () => {
		expectFlisksans(reportPage("https://pages.test"));
		expectFlisksans(privacyPage("https://pages.test"));
		expect(sharePage("https://pages.test", "sha256-x", "/share.js")).toContain(
			LINK,
		);
	});

	it("tells readers that GitHub receives their address", () => {
		const html = privacyPage("https://pages.test");
		expect(html).toContain("Flisk Sans");
		expect(html).toContain("raw.githubusercontent.com");
		expect(html).toContain("IP address");
	});

	it("is on the 451 page", () => {
		const html = blockedPage(
			"https://pages.test",
			{ target: "eve/x", reason: "abuse", date: "2026-12-22", note: "n" },
			"eve",
			"x",
		);
		expectFlisksans(html);
	});

	it("is on the Markdown layout and on the bar of a published page", () => {
		const md = markdownPage("# Hi", "https://pages.test", space);
		expectFlisksans(md, false);
		const html = preparePage(
			"<!doctype html><html><head><title>t</title></head><body><h1>mine</h1></body></html>",
			"https://pages.test",
			{ ...space, kind: "html" },
		);
		const bar = html.slice(html.indexOf("<div data-pages-bar>"));
		expect(bar).toContain(LINK);
		expect(bar).toContain('font:400 12px/1 "Flisk Sans"');
		expect(bar).not.toMatch(/Mona Sans|Inter\b/);
		// The publisher's own markup is left as it was.
		expect(html).toContain("<h1>mine</h1>");
	});

	it("is allowed by the policy of every published page, scripts or not", () => {
		for (const policy of [csp(), csp({ scripts: false }), pagePolicy(true)]) {
			expect(directive(policy, "style-src").split(" ")).toContain(
				"https://flisk.si",
			);
			expect(directive(policy, "font-src").split(" ")).toContain(
				"https://raw.githubusercontent.com",
			);
		}
	});
});
