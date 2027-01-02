import { describe, expect, it } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const rootDir = join(import.meta.dir, "..");
const actionFile = join(rootDir, "action.yml");
const actionYaml = readFileSync(actionFile, "utf8");

describe("GitHub Action metadata and schema (action.yml)", () => {
	it("defines valid top-level action metadata", () => {
		expect(actionYaml).toMatch(/^name:\s*"Flisk Pages: check and publish"/m);
		expect(actionYaml).toMatch(/^author:\s*"flisk-sh"/m);
		expect(actionYaml).toMatch(/icon:\s*"upload-cloud"/m);
		expect(actionYaml).toMatch(/color:\s*"purple"/m);
	});

	it("declares expected inputs with valid defaults and constraints", () => {
		expect(actionYaml).toMatch(/path:\s*\n\s+description:[\s\S]+?required:\s*true/);
		expect(actionYaml).toMatch(/command:\s*\n\s+description:[\s\S]+?required:\s*false\s*\n\s+default:\s*"check"/);
		expect(actionYaml).toMatch(/slug:\s*\n\s+description:[\s\S]+?default:\s*""/);
		expect(actionYaml).toMatch(/wait:\s*\n\s+description:[\s\S]+?default:\s*"true"/);
		expect(actionYaml).toMatch(/token:\s*\n\s+description:[\s\S]+?default:\s*""/);
		expect(actionYaml).toMatch(/node-version:\s*\n\s+description:[\s\S]+?default:\s*"22"/);
	});

	it("declares step outputs mapped to runner outputs", () => {
		expect(actionYaml).toMatch(/ok:\s*\n\s+description:[\s\S]+?value:\s*\${{\s*steps\.run\.outputs\.ok\s*}}/);
		expect(actionYaml).toMatch(/url:\s*\n\s+description:[\s\S]+?value:\s*\${{\s*steps\.run\.outputs\.url\s*}}/);
	});

	it("runs as a composite action using setup-node and bash", () => {
		expect(actionYaml).toMatch(/using:\s*"composite"/);
		expect(actionYaml).toMatch(/uses:\s*actions\/setup-node@/);
		expect(actionYaml).toMatch(/shell:\s*bash/);
	});
});

describe("GitHub Action bash execution script", () => {
	const runMatch = actionYaml.match(/run:\s*\|\n([\s\S]+)$/);
	const bashScript = runMatch ? runMatch[1].replace(/^[ ]{8}/gm, "") : "";

	// The first start of node on a fresh runner has taken more than five seconds (the deploy of main failed on it twice),
	// and the next one 36 ms. Start it once here, outside any test, so that no test pays for that against its time limit.
	Bun.spawnSync(["node", join(rootDir, "bin", "pages.mjs"), "check", join(rootDir, "evals", "fixtures", "gpu-demo")]);

	const runActionScript = (
		overrides: Partial<
			Record<"PG_PATH" | "PG_COMMAND" | "PG_SLUG" | "PG_WAIT" | "GH_TOKEN", string>
		> = {},
	) => {
		const tempDir = mkdtempSync(join(tmpdir(), "action-test-"));
		const outputFile = join(tempDir, "github_output");
		const summaryFile = join(tempDir, "github_summary");
		writeFileSync(outputFile, "");
		writeFileSync(summaryFile, "");

		const env = {
			PG_PATH: "README.md",
			PG_COMMAND: "check",
			PG_SLUG: "",
			PG_WAIT: "true",
			GH_TOKEN: "",
			...overrides,
		};

		const result = Bun.spawnSync(["bash", "-c", bashScript], {
			env: {
				...process.env,
				GITHUB_OUTPUT: outputFile,
				GITHUB_STEP_SUMMARY: summaryFile,
				GITHUB_ACTION_PATH: rootDir,
				GITHUB_WORKSPACE: rootDir,
				RUNNER_TEMP: tempDir,
				...env,
			},
		});

		return {
			code: result.exitCode,
			output: readFileSync(outputFile, "utf8"),
			summary: readFileSync(summaryFile, "utf8"),
			logs: result.stdout.toString() + result.stderr.toString(),
		};
	};

	it("fails with exit code 2 when command is unrecognized", () => {
		const res = runActionScript({ PG_COMMAND: "invalid-command" });
		expect(res.code).toBe(2);
		expect(res.logs).toContain("command is check, publish or remove.");
	});

	it("fails with exit code 2 when remove is called without slug", () => {
		const res = runActionScript({ PG_COMMAND: "remove" });
		expect(res.code).toBe(2);
		expect(res.logs).toContain("remove needs the slug of the page to take down.");
	});

	it("extracts published URL regex and writes step summary and output on check", () => {
		const res = runActionScript({ PG_PATH: "evals/fixtures/gpu-demo" });
		expect(res.code).toBe(0);
		expect(res.output).toContain("ok=true");
		expect(res.summary).toContain("### Pages check: passed");
	});

	it("records ok=false in output and error in summary when check fails", () => {
		const res = runActionScript({ PG_PATH: "evals/fixtures/login-page" });
		expect(res.code).toBe(1);
		expect(res.output).toContain("ok=false");
		expect(res.summary).toContain("### Pages check: problems to fix");
	});
});
