import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "../scripts/block";
import { createApp } from "../src/app";
import {
	addBlock,
	type Block,
	blockedPage,
	blockOf,
	removeBlock,
} from "../src/blocked";
import { readSpaces } from "../src/spaces";

const entry: Block = {
	target: "eve/phish",
	reason: "abuse",
	date: "2026-12-22",
	note: "It asks visitors for their password.",
	report: "abcd1234",
};

describe("blocking", () => {
	it("records the reason and the date, and covers a page or a whole publisher", () => {
		const one = addBlock([], entry);
		expect(one[0]).toMatchObject({
			target: "eve/phish",
			reason: "abuse",
			date: "2026-12-22",
		});
		expect(blockOf(one, "eve", "phish")).toBeTruthy();
		expect(blockOf(one, "eve", "other")).toBeUndefined();
		const all = addBlock([], { ...entry, target: "eve" });
		expect(blockOf(all, "eve", "anything")).toBeTruthy();
		expect(blockOf(all, "eve")).toBeTruthy();
	});
	it("refuses a bad target, a missing reason, a thin note, an email in the note and a repeat", () => {
		expect(() => addBlock([], { ...entry, target: "Eve/../x" })).toThrow();
		expect(() =>
			addBlock([], { ...entry, reason: "because" as never }),
		).toThrow();
		expect(() => addBlock([], { ...entry, note: "bad" })).toThrow(/sentence/);
		expect(() =>
			addBlock([], {
				...entry,
				note: "Reported by someone@example.com as theft",
			}),
		).toThrow(/email/);
		expect(() => addBlock(addBlock([], entry), entry)).toThrow(/already/);
	});
	it("unblocks, and refuses to unblock what is not blocked", () => {
		expect(removeBlock(addBlock([], entry), "eve/phish")).toEqual([]);
		expect(() => removeBlock([], "eve/phish")).toThrow(/not blocked/);
	});
	it("is done from the command line, with the date of the day", () => {
		const file = join(mkdtempSync(join(tmpdir(), "blk-")), "blocked.json");
		writeFileSync(file, "[]");
		run(
			[
				"block",
				"eve/phish",
				"--reason",
				"abuse",
				"--note",
				"It asks visitors for their password.",
			],
			"2026-12-22",
			file,
		);
		expect(JSON.parse(readFileSync(file, "utf8"))).toMatchObject([
			{ target: "eve/phish", date: "2026-12-22", reason: "abuse" },
		]);
		expect(run(["list"], "2026-12-22", file)).toContain("eve/phish");
		run(["unblock", "eve/phish"], "2026-12-23", file);
		expect(JSON.parse(readFileSync(file, "utf8"))).toEqual([]);
	});
});

describe("a blocked page", () => {
	const root = mkdtempSync(join(tmpdir(), "spaces-"));
	for (const [h, s] of [
		["eve", "phish"],
		["eve", "second"],
		["sam", "notes"],
	]) {
		mkdirSync(join(root, h as string, s as string), { recursive: true });
		writeFileSync(
			join(root, h as string, s as string, "index.html"),
			`<!doctype html><title>${s}</title><p>hello ${s}</p>`,
		);
	}
	it("is left out of every list, for the page and for the publisher", () => {
		expect(
			readSpaces(root, {}, () => {}, []).map((s) => `${s.handle}/${s.slug}`),
		).toEqual(["eve/phish", "eve/second", "sam/notes"]);
		expect(
			readSpaces(root, {}, () => {}, [entry]).map(
				(s) => `${s.handle}/${s.slug}`,
			),
		).toEqual(["eve/second", "sam/notes"]);
		expect(
			readSpaces(root, {}, () => {}, [{ ...entry, target: "eve" }]).map(
				(s) => s.handle,
			),
		).toEqual(["sam"]);
	});
	it("is not served by the app", async () => {
		const app = createApp({
			publicUrl: "https://pages.test/",
			spaces: readSpaces(root, {}, () => {}, [entry]),
		});
		expect((await app.request("/@eve/phish/")).status).toBe(404);
		expect((await app.request("/@eve/second/")).status).toBe(200);
	});
	it("shows a neutral page with the reason and the date, a way to appeal, noindex, and none of the page", () => {
		const html = blockedPage("https://pages.test", entry, "eve", "phish");
		expect(html).toContain("451");
		expect(html).toContain("2026-12-22");
		expect(html).toContain("asks visitors for their password");
		expect(html).toContain("appeal.yml");
		expect(html).toContain('content="noindex,nofollow"');
		expect(html).not.toContain("hello");
		expect(html).not.toMatch(
			/<script|<img|https?:\/\/(?!pages\.test|github\.com|flisk\.si|raw\.githubusercontent\.com)/,
		);
	});
	it("escapes the note", () => {
		expect(
			blockedPage(
				"https://x",
				{ ...entry, note: "<script>alert(1)</script>" },
				"eve",
				"phish",
			),
		).not.toContain("<script>");
	});
});
