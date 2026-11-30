import { describe, expect, it } from "bun:test";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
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
		expect(rootPkg.scripts).toBeDefined();
		expect(rootPkg.scripts.test).toBeDefined();
		expect(rootPkg.scripts.test).toContain("bun test");
		expect(rootPkg.scripts["test:watch"]).toBeDefined();
	});

	it("verifies required workspace packages exist with correct manifests", () => {
		const webPkg = JSON.parse(
			readFileSync(join(rootDir, "services/app/web/package.json"), "utf8"),
		);
		expect(webPkg.name).toBe("@pages/web");
		expect(webPkg.scripts.test).toBe("bun test");
		expect(webPkg.scripts.build).toBeDefined();

		const publishPkg = JSON.parse(
			readFileSync(join(rootDir, "services/app/publish/package.json"), "utf8"),
		);
		expect(publishPkg.name).toBe("@pages/publish");
		expect(publishPkg.scripts.test).toBe("bun test");

		const mcpPkg = JSON.parse(
			readFileSync(join(rootDir, "workers/pages-mcp/package.json"), "utf8"),
		);
		expect(mcpPkg.name).toBe("flisk-pages-mcp");
		expect(mcpPkg.scripts.test).toBe("bun test");

		const binPkg = JSON.parse(
			readFileSync(join(rootDir, "bin/package.json"), "utf8"),
		);
		expect(binPkg.name).toBe("@flisk-sh/pages");
		expect(binPkg.bin.pages).toBe("pages.mjs");
	});

	it("verifies published CLI package files list matches actual files", () => {
		const binPkg = JSON.parse(
			readFileSync(join(rootDir, "bin/package.json"), "utf8"),
		);
		expect(Array.isArray(binPkg.files)).toBe(true);
		for (const file of binPkg.files) {
			if (file === "check.mjs") {
				// check.mjs is copied during build/ci from services/app/web/src/check.mjs
				const srcCheck = join(rootDir, "services/app/web/src/check.mjs");
				expect(existsSync(srcCheck)).toBe(true);
			} else {
				const binFile = join(rootDir, "bin", file);
				expect(existsSync(binFile)).toBe(true);
			}
		}
	});
});

describe("Skills and Claude plugin definitions", () => {
	it("verifies skills have valid frontmatter and descriptions", () => {
		const checkSkill = readFileSync(
			join(rootDir, "skills/pages-check/SKILL.md"),
			"utf8",
		);
		expect(checkSkill).toMatch(/^---\nname:\s*pages-check\n/);
		expect(checkSkill).toMatch(/description:/);

		const publishSkill = readFileSync(
			join(rootDir, "skills/pages-publish/SKILL.md"),
			"utf8",
		);
		expect(publishSkill).toMatch(/^---\nname:\s*pages-publish\n/);
		expect(publishSkill).toMatch(/description:/);
	});

	it("verifies .claude-plugin directory configuration", () => {
		const pluginDir = join(rootDir, ".claude-plugin");
		expect(existsSync(pluginDir)).toBe(true);
		const files = readdirSync(pluginDir);
		expect(files.length).toBeGreaterThan(0);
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

	it("publish.yml preserves pull_request_target checkout security invariant", () => {
		const publishYaml = readFileSync(
			join(workflowsDir, "publish.yml"),
			"utf8",
		);
		expect(publishYaml).toMatch(/pull_request_target:/);
		// Check that any checkout in publish.yml uses ref: main
		const checkouts = publishYaml
			.split(/\n\s+- /)
			.filter((s) => /uses:\s*actions\/checkout@/.test(s));
		for (const step of checkouts) {
			expect(step).toMatch(/^\s+ref:\s*main\s*$/m);
		}
	});
});
