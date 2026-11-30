import { describe, expect, it } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const rootDir = join(import.meta.dir, "..");

describe("Repository configuration and package integrity", () => {
	const rootPkgPath = join(rootDir, "package.json");
	const rootPkg = JSON.parse(readFileSync(rootPkgPath, "utf8"));

	it("defines valid root package.json configuration", () => {
		expect(rootPkg.name).toBe("pages");
		expect(rootPkg.private).toBe(true);
		expect(rootPkg.type).toBe("module");
		expect(rootPkg.workspaces).toContain("services/*/*");
	});

	it("defines test and test:watch scripts", () => {
		expect(rootPkg.scripts.test).toContain("bun test");
		expect(rootPkg.scripts["test:watch"]).toBe("bun test --watch");
	});

	it("verifies required workspace packages exist with correct manifests", () => {
		const packages = [
			["services/app/web/package.json", "@pages/web"],
			["services/app/publish/package.json", "@pages/publish"],
			["workers/pages-mcp/package.json", "flisk-pages-mcp"],
			["bin/package.json", "@flisk-sh/pages"],
		];

		for (const [relPath, expectedName] of packages) {
			const parsed = JSON.parse(readFileSync(join(rootDir, relPath), "utf8"));
			expect(parsed.name).toBe(expectedName);
		}
	});

	it("verifies published CLI package files list matches actual files", () => {
		const binPkg = JSON.parse(
			readFileSync(join(rootDir, "bin/package.json"), "utf8"),
		);
		expect(binPkg.bin?.pages).toBe("pages.mjs");
		for (const file of binPkg.files) {
			const target = file === "check.mjs"
				? join(rootDir, "services/app/web/src/check.mjs")
				: join(rootDir, "bin", file);
			expect(existsSync(target)).toBe(true);
		}
	});
});

describe("Skills and Claude plugin definitions", () => {
	it("verifies skill files contain expected frontmatter headers", () => {
		for (const name of ["pages-check", "pages-publish"]) {
			const text = readFileSync(
				join(rootDir, `skills/${name}/SKILL.md`),
				"utf8",
			);
			expect(text).toContain(`name: ${name}`);
			expect(text).toContain("description:");
		}
	});

	it("verifies .claude-plugin directory configuration", () => {
		const pluginDir = join(rootDir, ".claude-plugin");
		expect(existsSync(pluginDir)).toBe(true);
		expect(readdirSync(pluginDir).length).toBeGreaterThan(0);
	});
});

describe("GitHub Actions workflows validation", () => {
	const workflowsDir = join(rootDir, ".github/workflows");
	const workflowFiles = readdirSync(workflowsDir).filter((f) =>
		f.endsWith(".yml"),
	);

	it("contains required CI and operational workflows", () => {
		const requiredWorkflows = [
			"ci.yml",
			"action.yml",
			"publish.yml",
			"publish-anon.yml",
			"deploy.yml",
			"remove.yml",
		];
		for (const req of requiredWorkflows) {
			expect(workflowFiles).toContain(req);
		}
	});

	it("all workflows define an explicit permissions block", () => {
		for (const file of workflowFiles) {
			const content = readFileSync(join(workflowsDir, file), "utf8");
			expect(content).toMatch(/permissions:/);
		}
	});

	it("ci.yml runs tests on push and pull requests", () => {
		const ciYaml = readFileSync(join(workflowsDir, "ci.yml"), "utf8");
		expect(ciYaml).toMatch(/on:\s*\n\s+push:/);
		expect(ciYaml).toMatch(/pull_request:/);
		expect(ciYaml).toMatch(/bun run test/);
	});

	it("publish.yml uses pull_request_target trigger", () => {
		const publishYaml = readFileSync(
			join(workflowsDir, "publish.yml"),
			"utf8",
		);
		expect(publishYaml).toMatch(/pull_request_target:/);
	});
});
