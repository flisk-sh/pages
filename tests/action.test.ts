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
		// path is required
		expect(actionYaml).toMatch(/path:\s*\n\s+description:[\s\S]+?required:\s*true/);

		// command defaults to check and is not required
		expect(actionYaml).toMatch(/command:\s*\n\s+description:[\s\S]+?required:\s*false\s*\n\s+default:\s*"check"/);

		// slug defaults to empty string
		expect(actionYaml).toMatch(/slug:\s*\n\s+description:[\s\S]+?default:\s*""/);

		// wait defaults to "true"
		expect(actionYaml).toMatch(/wait:\s*\n\s+description:[\s\S]+?default:\s*"true"/);

		// token defaults to ""
		expect(actionYaml).toMatch(/token:\s*\n\s+description:[\s\S]+?default:\s*""/);

		// node-version defaults to "22"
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
	// Extract the bash run script from action.yml
	const runMatch = actionYaml.match(/run:\s*\|\n([\s\S]+)$/);
	const bashScript = runMatch ? runMatch[1].replace(/^[ ]{8}/gm, "") : "";

	const runBash = (env: Record<string, string>) => {
		const tempDir = mkdtempSync(join(tmpdir(), "action-test-"));
		const outputFile = join(tempDir, "github_output");
		const summaryFile = join(tempDir, "github_summary");
		writeFileSync(outputFile, "");
		writeFileSync(summaryFile, "");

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

		const stdout = result.stdout.toString();
		const stderr = result.stderr.toString();
		const output = readFileSync(outputFile, "utf8");
		const summary = readFileSync(summaryFile, "utf8");

		return {
			code: result.exitCode,
			stdout,
			stderr,
			output,
			summary,
		};
	};

	it("fails with exit code 2 when command is unrecognized", () => {
		const res = runBash({
			PG_PATH: "README.md",
			PG_COMMAND: "invalid-command",
			PG_SLUG: "",
			PG_WAIT: "true",
			GH_TOKEN: "",
		});

		expect(res.code).toBe(2);
		expect(res.stdout + res.stderr).toContain("command is check, publish or remove.");
	});

	it("fails with exit code 2 when remove is called without slug", () => {
		const res = runBash({
			PG_PATH: "README.md",
			PG_COMMAND: "remove",
			PG_SLUG: "",
			PG_WAIT: "true",
			GH_TOKEN: "",
		});

		expect(res.code).toBe(2);
		expect(res.stdout + res.stderr).toContain("remove needs the slug of the page to take down.");
	});

	it("extracts published URL regex and writes step summary and output on check", () => {
		// Running check on a valid page (evals/fixtures/gpu-demo)
		const res = runBash({
			PG_PATH: "evals/fixtures/gpu-demo",
			PG_COMMAND: "check",
			PG_SLUG: "",
			PG_WAIT: "true",
			GH_TOKEN: "",
		});

		expect(res.code).toBe(0);
		expect(res.output).toContain("ok=true");
		expect(res.summary).toContain("### Pages check: passed");
	});

	it("records ok=false in output and error in summary when check fails", () => {
		// evals/fixtures/login-page contains a password field and should fail check
		const res = runBash({
			PG_PATH: "evals/fixtures/login-page",
			PG_COMMAND: "check",
			PG_SLUG: "",
			PG_WAIT: "true",
			GH_TOKEN: "",
		});

		expect(res.code).toBe(1);
		expect(res.output).toContain("ok=false");
		expect(res.summary).toContain("### Pages check: problems to fix");
	});
});
