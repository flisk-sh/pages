import { describe, expect, it } from "bun:test";
// @ts-expect-error plain JavaScript
import { REASONS as WORKER_REASONS } from "../../publish/src/report.js";
import { createApp } from "../src/app";
import { privacyPage, REASONS, reportPage } from "../src/legal";
import {
	dueToErase,
	erased,
	issueBody,
	issueTitle,
	readEvent,
	sealedOf,
} from "../src/reports";
import { bar, links, type Space } from "../src/spaces";

const app = createApp({ publicUrl: "https://pages.test/", spaces: [] });
const sealed = "AAAAAAAAAAAAAAAAAAAA.BBBBBBBBBBBB.CCCCCCCCCCCCCCCC";
const event = {
	id: "abcd1234",
	handle: "sam",
	slug: "notes",
	reason: "copyright",
	sealed,
	at: "2026-12-22T10:00:00Z",
};

describe("/report and /privacy", () => {
	it("offer the reasons the worker accepts", () => {
		expect(REASONS).toEqual(WORKER_REASONS);
	});
	it("are served, and /report fills in the address from ?space=", async () => {
		const res = await app.request("/report?space=@sam/notes");
		expect(res.status).toBe(200);
		const html = await res.text();
		expect(html).toContain('value="https://pages.test/@sam/notes/"');
		expect(html).toContain('action="https://publish.flisk.si/v1/report"');
		expect((await app.request("/privacy")).status).toBe(200);
	});
	it("load no script, no tracker and no outside file but the typeface", () => {
		for (const html of [
			reportPage("https://pages.test"),
			privacyPage("https://pages.test"),
		]) {
			expect(html).not.toMatch(/<script|<img|<link rel="preload|<iframe|src=/i);
			const links = html.match(/<link rel="stylesheet"[^>]*>/g) ?? [];
			expect(links).toEqual([
				'<link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=1">',
			]);
			expect(html).toContain("default-src 'none'");
		}
	});
	it("the form needs a reason, asks for the copyright statements and hides nothing from the person", () => {
		const html = reportPage("https://pages.test");
		for (const r of ["copyright", "illegal", "personal-data", "other"])
			expect(html).toContain(`value="${r}"`);
		expect(html).toContain('name="good_faith"');
		expect(html).toContain('name="website"');
	});
	it("does not take a made-up ?space= into the form", () => {
		expect(
			reportPage("https://pages.test", '"><script>x</script>'),
		).not.toContain("<script>x");
	});
	it("says what is stored, links the shared terms, and gives an end date", () => {
		const html = privacyPage("https://pages.test");
		expect(html).toContain("https://flisk.si/terms/");
		expect(html).toContain("180 days after the report is closed");
		expect(html).toContain("pages-lang");
		expect(html).toContain("gh_state");
		expect(html).toContain("avatars.githubusercontent.com");
		expect(html).not.toMatch(/GDPR compliant|DMCA agent is/i);
	});
});

describe("the link from a published page", () => {
	const s = {
		handle: "sam",
		slug: "notes",
		versions: 1,
		locked: false,
	} as Space;
	it("points the corner bar at the report form with the page's address, without touching the page", () => {
		expect(links(s, "https://pages.test").report).toBe(
			"https://pages.test/report?space=%40sam%2Fnotes",
		);
		expect(bar("https://pages.test", s)).toContain(
			'href="https://pages.test/report?space=%40sam%2Fnotes"',
		);
	});
	it("is in the footer of the listing", async () => {
		expect(await (await app.request("/")).text()).toContain('href="/report"');
	});
});

describe("the report issue", () => {
	it("is built from a checked event and holds no text of the reporter", () => {
		const e = readEvent(event);
		expect(e).toBeTruthy();
		const body = issueBody(e as never);
		expect(issueTitle(e as never)).toBe(
			"Report abcd1234: @sam/notes (copyright)",
		);
		expect(body).toContain("https://pages.flisk.si/@sam/notes/");
		expect(sealedOf(body)).toBe(sealed);
	});
	it("refuses a payload that is not what the worker sends", () => {
		for (const bad of [
			{ ...event, handle: "Sam/../x" },
			{ ...event, reason: "x" },
			{ ...event, id: "zz" },
			{ ...event, sealed: "<script>" },
			{ ...event, at: "never" },
			undefined,
		])
			expect(readEvent(bad as never)).toBeNull();
	});
	it("erases the locked text 180 days after it is closed, or a year after it opened", () => {
		const body = issueBody(readEvent(event) as never);
		const day = (d: string) => new Date(d);
		const closed = {
			created_at: "2026-01-01T00:00:00Z",
			closed_at: "2026-02-01T00:00:00Z",
			body,
		};
		expect(dueToErase(closed, day("2026-07-29T00:00:00Z"))).toBe(false);
		expect(dueToErase(closed, day("2026-08-01T00:00:00Z"))).toBe(true);
		const open = { created_at: "2026-01-01T00:00:00Z", closed_at: null, body };
		expect(dueToErase(open, day("2026-12-30T00:00:00Z"))).toBe(false);
		expect(dueToErase(open, day("2027-01-02T00:00:00Z"))).toBe(true);
		const after = erased(body, "2027-01-02");
		expect(sealedOf(after)).toBeNull();
		expect(
			dueToErase({ ...open, body: after }, day("2030-01-01T00:00:00Z")),
		).toBe(false);
		expect(after).toContain("Reference: abcd1234");
	});
});
