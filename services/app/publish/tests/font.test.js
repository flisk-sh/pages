// Flisk Sans, the typeface of every Flisk page, on the two pages this service writes: the answer to the report form and
// the page that manages a one-click space. The stylesheet is flisk.si's, the font files are GitHub's.
import { describe, expect, it } from "bun:test";
import { answerPage } from "../src/report.js";
import { handle, managePage } from "../src/worker.js";

const LINK = '<link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=1">';
const OLD = /Mona Sans|Inter\b|googleapis|gstatic|fontshare|Geist/;
const directive = (policy, name) =>
	policy.split(";").map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? "";

describe("Flisk Sans", () => {
	it("is on the answer page of the report form, and its policy allows it", async () => {
		const res = answerPage("Thanks", "<p>ok</p>", 200);
		const html = await res.text();
		expect(html).toContain(LINK);
		expect(html.indexOf(LINK)).toBeLessThan(html.indexOf("<style>"));
		expect(html).toContain('font:400 16px/1.6 "Flisk Sans"');
		expect(html).not.toMatch(OLD);
		const policy = res.headers.get("content-security-policy") ?? "";
		expect(directive(policy, "style-src").split(" ")).toContain("https://flisk.si");
		expect(directive(policy, "font-src")).toBe("font-src https://raw.githubusercontent.com");
	});

	it("is on the manage page, and its policy allows it", () => {
		const html = managePage({ PAGES_ORIGIN: "https://pages.test" }, "abcdefghij");
		expect(html).toContain(LINK);
		expect(html.indexOf(LINK)).toBeLessThan(html.indexOf("<style>"));
		expect(html).toContain('"Flisk Sans"');
		expect(html).not.toMatch(OLD);
	});

	it("serves the manage page with a policy that allows it", async () => {
		const res = await handle(
			new Request("https://publish.test/manage/abcdefghij"),
			{ PAGES_REPO: "flisk-sh/pages", PAGES_ORIGIN: "https://pages.test", PUBLISH_ORIGIN: "https://publish.test", GITHUB_TOKEN: "t" },
		);
		expect(res.status).toBe(200);
		const policy = res.headers.get("content-security-policy") ?? "";
		expect(directive(policy, "style-src").split(" ")).toContain("https://flisk.si");
		expect(directive(policy, "font-src")).toBe("font-src https://raw.githubusercontent.com");
	});
});
