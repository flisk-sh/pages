import { describe, expect, it } from "bun:test";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	SKIP,
	savedSpace,
	saveSpace,
	slugify,
	sourceOf,
	storePath,
} from "../bin/lib.mjs";

const tmp = () => mkdtempSync(join(tmpdir(), "cli-lib-test-"));

describe("bin/lib.mjs: slugify()", () => {
	it("converts spaces, capitals, and symbols to lower-kebab-case", () => {
		expect(slugify("My Cool Page")).toBe("my-cool-page");
		expect(slugify("UPPERCASE")).toBe("uppercase");
		expect(slugify("Hello World 2026!")).toBe("hello-world-2026");
	});

	it("collapses multiple consecutive non-alphanumeric characters", () => {
		expect(slugify("a---b___c...d")).toBe("a-b-c-d");
		expect(slugify("foo   bar")).toBe("foo-bar");
	});

	it("strips leading and trailing hyphens", () => {
		expect(slugify("---leading-trailing---")).toBe("leading-trailing");
		expect(slugify("...dots...")).toBe("dots");
	});

	it("truncates slug length to 63 characters", () => {
		const longName = "a".repeat(100);
		const slug = slugify(longName);
		expect(slug.length).toBe(63);
		expect(slug).toBe("a".repeat(63));
	});

	it("handles unicode and empty inputs gracefully", () => {
		expect(slugify("")).toBe("");
		expect(slugify("!!!")).toBe("");
		expect(slugify("café & tea")).toBe("caf-tea");
	});
});

describe("bin/lib.mjs: SKIP set", () => {
	it("contains standard ignored system and version control files", () => {
		expect(SKIP.has(".git")).toBe(true);
		expect(SKIP.has(".DS_Store")).toBe(true);
		expect(SKIP.has("Thumbs.db")).toBe(true);
		expect(SKIP.has("node_modules")).toBe(true);
	});

	it("does not ignore ordinary source files", () => {
		expect(SKIP.has("index.html")).toBe(false);
		expect(SKIP.has("index.md")).toBe(false);
		expect(SKIP.has("app.js")).toBe(false);
	});
});

describe("bin/lib.mjs: sourceOf()", () => {
	it("returns error for non-existent path", () => {
		const nonExistent = join(tmp(), "does-not-exist");
		const res = sourceOf(nonExistent);
		expect(res.error).toContain("does not exist.");
	});

	it("detects single .html file as space index", () => {
		const dir = tmp();
		const htmlPath = join(dir, "mypage.html");
		writeFileSync(htmlPath, "<!doctype html><title>Test</title>");

		const res = sourceOf(htmlPath);
		expect(res.error).toBeUndefined();
		expect(res.file).toBe(htmlPath);
		expect(res.index).toBe("index.html");
		expect(res.name).toBe("mypage");
		expect(res.markdown).toBeUndefined();
	});

	it("detects single .md file as space index and reads markdown", () => {
		const dir = tmp();
		const mdPath = join(dir, "notes.md");
		const content = "# Sample Notes\n\nAutomated tests.";
		writeFileSync(mdPath, content);

		const res = sourceOf(mdPath);
		expect(res.error).toBeUndefined();
		expect(res.file).toBe(mdPath);
		expect(res.index).toBe("index.md");
		expect(res.name).toBe("notes");
		expect(res.markdown).toBe(content);
	});

	it("returns error for unsupported file extensions", () => {
		const dir = tmp();
		const txtPath = join(dir, "document.txt");
		writeFileSync(txtPath, "Plain text");

		const res = sourceOf(txtPath);
		expect(res.error).toContain(
			"is not a folder, an .html file or an .md file.",
		);
	});

	it("detects folder with index.html", () => {
		const dir = tmp();
		writeFileSync(join(dir, "index.html"), "<!doctype html>");
		writeFileSync(join(dir, "style.css"), "body { margin: 0; }");

		const res = sourceOf(dir);
		expect(res.error).toBeUndefined();
		expect(res.dir).toBe(dir);
		expect(res.index).toBe("index.html");
		expect(res.markdown).toBeUndefined();
	});

	it("detects folder with lone index.md and extracts its markdown", () => {
		const dir = tmp();
		const content = "# Folder Index\n\nHello.";
		writeFileSync(join(dir, "index.md"), content);

		const res = sourceOf(dir);
		expect(res.error).toBeUndefined();
		expect(res.dir).toBe(dir);
		expect(res.index).toBe("index.md");
		expect(res.markdown).toBe(content);
	});

	it("detects folder without index as empty index string", () => {
		const dir = tmp();
		writeFileSync(join(dir, "script.js"), "console.log('test')");

		const res = sourceOf(dir);
		expect(res.error).toBeUndefined();
		expect(res.dir).toBe(dir);
		expect(res.index).toBe("");
	});
});

describe("bin/lib.mjs: storePath() and space token storage", () => {
	it("respects XDG_CONFIG_HOME for config directory", () => {
		const fakeConfigDir = tmp();
		const orig = process.env.XDG_CONFIG_HOME;
		try {
			process.env.XDG_CONFIG_HOME = fakeConfigDir;
			const p = storePath();
			expect(p).toBe(join(fakeConfigDir, "pages", "anon.json"));
		} finally {
			if (orig !== undefined) process.env.XDG_CONFIG_HOME = orig;
			else delete process.env.XDG_CONFIG_HOME;
		}
	});

	it("saves and retrieves space tokens correctly", () => {
		const fakeConfigDir = tmp();
		const orig = process.env.XDG_CONFIG_HOME;
		try {
			process.env.XDG_CONFIG_HOME = fakeConfigDir;
			const targetFile = "/path/to/my-page.md";

			expect(savedSpace(targetFile)).toBeUndefined();

			const spaceData = {
				id: "space12345",
				url: "https://pages.flisk.si/@anon/space12345/",
				token: "token-secret-abc",
				manage: "https://publish.flisk.si/manage/space12345#token-secret-abc",
			};

			saveSpace(targetFile, spaceData);

			const retrieved = savedSpace(targetFile);
			expect(retrieved).toEqual(spaceData);
		} finally {
			if (orig !== undefined) process.env.XDG_CONFIG_HOME = orig;
			else delete process.env.XDG_CONFIG_HOME;
		}
	});
});
