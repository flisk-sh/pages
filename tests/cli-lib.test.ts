import { describe, expect, it } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SKIP, slugify, sourceOf } from "../bin/lib.mjs";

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
