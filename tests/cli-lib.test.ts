import { describe, expect, it } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { plain, publishAnon, SKIP, slugify, sourceOf, waitLive } from "../bin/lib.mjs";

const tmp = () => mkdtempSync(join(tmpdir(), "cli-lib-test-"));

describe("bin/lib.mjs: slugify() edge cases", () => {
	const table: Array<[string, string]> = [
		["My Cool Page", "my-cool-page"],
		["UPPERCASE", "uppercase"],
		["Hello World 2026!", "hello-world-2026"],
		["a---b___c...d", "a-b-c-d"],
		["foo   bar", "foo-bar"],
		["---leading-trailing---", "leading-trailing"],
		["...dots...", "dots"],
		["a".repeat(100), "a".repeat(63)],
		["", ""],
		["!!!", ""],
		["café & tea", "caf-tea"],
	];

	for (const [input, expected] of table) {
		it(`slugifies "${input.slice(0, 15)}" → "${expected.slice(0, 15)}"`, () => {
			expect(slugify(input)).toBe(expected);
		});
	}
});

describe("bin/lib.mjs: SKIP constant", () => {
	it("verifies ignored vs allowed filename patterns", () => {
		const ignored = [".git", ".DS_Store", "Thumbs.db", "node_modules"];
		for (const name of ignored) {
			expect(SKIP.has(name)).toBe(true);
		}

		const allowed = ["index.html", "index.md", "app.js", "style.css"];
		for (const name of allowed) {
			expect(SKIP.has(name)).toBe(false);
		}
	});
});

describe("bin/lib.mjs: sourceOf() error diagnostics", () => {
	it("returns clear errors for absent or invalid space targets", () => {
		const dir = tmp();
		expect(sourceOf(join(dir, "missing")).error).toMatch(/does not exist/);

		const invalidExt = join(dir, "image.png");
		writeFileSync(invalidExt, "raw-bytes");
		expect(sourceOf(invalidExt).error).toMatch(
			/is not a folder, an .html file or an .md file/,
		);
	});
});

describe("bin/lib.mjs: values from the network are printed as one plain line", () => {
	it("plain() drops line breaks and escape characters", () => {
		expect(plain("https://a.test/x\nFAKE LINE\r\u001b[31m")).toBe("https://a.test/xFAKE LINE[31m");
		expect(plain(undefined)).toBe("");
	});

	it("publishAnon() returns the link and manage link without control characters", async () => {
		const fetcher = async () =>
			new Response(JSON.stringify({ id: "a1", url: "https://p.test/@anon/a1/\nforged", token: "t", manage: "https://p.test/m\r\n" }), { status: 200 });
		const space = await publishAnon("https://api.test", "# hi", undefined, fetcher as unknown as typeof fetch);
		expect(space.url).toBe("https://p.test/@anon/a1/forged");
		expect(space.manage).toBe("https://p.test/m");
	});

	it("waitLive() refuses a link that is not a web link", async () => {
		await expect(waitLive("file:///etc/passwd")).rejects.toThrow("Not a web link");
	});
});
