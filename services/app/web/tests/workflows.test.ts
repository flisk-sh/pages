// publish.yml runs on pull_request_target, which has write tokens. It is safe only because it checks out main and
// reads the pull request's files as data. These tests fail if that rule is broken in any workflow.
import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const dir = join(import.meta.dir, "../../../../.github/workflows");
const files = readdirSync(dir).filter((f) => f.endsWith(".yml"));
const text = (f: string) => readFileSync(join(dir, f), "utf8");
// A pull request's head, however a workflow spells it.
const HEAD =
	/github\.event\.pull_request\.head|github\.head_ref|refs\/pull\/|github\.event\.pull_request\.merge_commit_sha/;

/** The `with:` block lines of every `actions/checkout` step (up to the next step). */
function checkouts(src: string): string[] {
	const steps = src.split(/\n\s+- /).slice(1);
	return steps.filter((s) => /uses:\s*actions\/checkout@/.test(s));
}

describe("every Pages deploy", () => {
	test("is tried again when the first try fails", () => {
		const deploying = files.filter((f) =>
			text(f).includes("actions/deploy-pages@"),
		);
		expect(deploying.length).toBeGreaterThan(0);
		for (const f of deploying) {
			expect(text(f), f).toMatch(
				/- id: deployment\n\s+continue-on-error: true/,
			);
			expect(text(f), f).toMatch(
				/- id: retry\n\s+if: steps\.deployment\.outcome == 'failure'\n\s+uses: actions\/deploy-pages@/,
			);
		}
	});
});

// The branch ruleset on main requires "CI passed". It must report on every pull request and fail with any CI job.
describe("the required CI check", () => {
	type Step = { id?: string; run?: string };
	type Job = { name: string; needs?: string[]; if?: string; steps: Step[] };
	const ci = Bun.YAML.parse(text("ci.yml")) as {
		on: { pull_request: object | null };
		jobs: Record<string, Job> & { passed: Job };
	};
	const gate = ci.jobs.passed;
	const bash = (script: string, env: Record<string, string>, cwd?: string) =>
		Bun.spawnSync(["bash", "-eo", "pipefail", "-c", script], {
			cwd,
			env: { ...process.env, ...env },
		}).exitCode;

	test("reports on every pull request", () => {
		expect(ci.on.pull_request).toBeNull();
		expect(gate.name).toBe("CI passed");
		expect(gate.if).toBe("always()");
	});

	test("waits for every other job", () => {
		const others = Object.keys(ci.jobs).filter((j) => j !== "passed");
		expect([...(gate.needs ?? [])].sort()).toEqual(others.sort());
	});

	test("passes only when the jobs passed, or a publish needed none", () => {
		const script = gate.steps[0]?.run ?? "";
		const run = (NEEDED: string, RESULTS: string) =>
			bash(script, { NEEDED, RESULTS });
		expect(run("true", "success success success")).toBe(0);
		expect(run("false", "success skipped skipped")).toBe(0);
		for (const [needed, results] of [
			["true", "success failure success"],
			["true", "success success failure"],
			["true", "success cancelled success"],
			["true", "success skipped skipped"],
			["false", "failure skipped skipped"],
			["", "failure skipped skipped"],
			["", "cancelled skipped skipped"],
		] as const)
			expect(run(needed, results), `${needed} ${results}`).toBe(1);
	});

	test("only a pull request that stays inside spaces/ skips the jobs", () => {
		const script =
			ci.jobs.changes?.steps.find((s) => s.id === "diff")?.run ?? "";
		const repo = mkdtempSync(join(tmpdir(), "ci-diff-"));
		const git = (...args: string[]) =>
			execFileSync(
				"git",
				[
					"-c",
					"user.name=t",
					"-c",
					"user.email=t@t",
					"-c",
					"commit.gpgsign=false",
					...args,
				],
				{ cwd: repo },
			);
		const commit = (file: string) => {
			mkdirSync(dirname(join(repo, file)), { recursive: true });
			writeFileSync(join(repo, file), file);
			git("add", "-A");
			git("commit", "-qm", file);
		};
		const needed = (EVENT: string) => {
			const out = join(repo, ".git", "output");
			writeFileSync(out, "");
			expect(bash(script, { EVENT, GITHUB_OUTPUT: out }, repo)).toBe(0);
			return readFileSync(out, "utf8").trim();
		};
		try {
			git("init", "-q");
			commit("README.md");
			// No parent to compare with: run the jobs.
			expect(needed("pull_request")).toBe("needed=true");
			commit("spaces/a/b/index.html");
			expect(needed("pull_request")).toBe("needed=false");
			expect(needed("push")).toBe("needed=true");
			commit("services/x.ts");
			expect(needed("pull_request")).toBe("needed=true");
			// Moving code into spaces/ still takes code away.
			git("mv", "services/x.ts", "spaces/a/b/x.ts");
			git("commit", "-qm", "move");
			expect(needed("pull_request")).toBe("needed=true");
		} finally {
			rmSync(repo, { recursive: true, force: true });
		}
	});
});

describe("workflows never run pull request code", () => {
	test("the workflows are found", () => {
		for (const f of ["publish.yml", "publish-anon.yml", "remove.yml"])
			expect(files).toContain(f);
	});

	test("publish.yml is the pull_request_target workflow and every checkout in it is ref: main", () => {
		const src = text("publish.yml");
		expect(src).toMatch(/^\s+pull_request_target:/m);
		const found = checkouts(src);
		expect(found.length).toBeGreaterThan(0);
		for (const step of found) expect(step).toMatch(/^\s+ref:\s*main\s*$/m);
	});

	test("every pull_request_target workflow checks out main only", () => {
		for (const f of files) {
			const src = text(f);
			if (!/^\s+pull_request_target:/m.test(src)) continue;
			for (const step of checkouts(src))
				expect(step, f).toMatch(/^\s+ref:\s*main\s*$/m);
		}
	});

	test("no workflow checks out a pull request head, by ref, repository or a git/gh command", () => {
		for (const f of files) {
			const src = text(f);
			for (const step of checkouts(src))
				expect(step, `${f} checkout`).not.toMatch(HEAD);
			expect(src, `${f} gh pr checkout`).not.toMatch(/gh pr checkout/);
			// git checkout / fetch / switch of anything that names a pull request
			for (const line of src
				.split("\n")
				.filter((l) =>
					/git\s+(checkout|switch|fetch|merge|cherry-pick)\b/.test(l),
				)) {
				expect(line, `${f}: ${line.trim()}`).not.toMatch(
					/pull|\bpr\b|head_ref|refs\/pull/i,
				);
			}
		}
	});

	test("pull_request_target workflows run no script from the pull request's files", () => {
		for (const f of files) {
			const src = text(f);
			if (!/^\s+pull_request_target:/m.test(src)) continue;
			// A step that runs a file out of a PR path (spaces/**), or the PR head, or an extracted pull request archive
			for (const line of src
				.split("\n")
				.filter((l) => /^\s+(- )?run:/.test(l))) {
				expect(line, `${f}: ${line.trim()}`).not.toMatch(
					/spaces\/|\.\/spaces|\bsh\s+-c|\beval\b|bash\s+<\(/,
				);
				expect(line, `${f}: ${line.trim()}`).not.toMatch(HEAD);
			}
			// The only script it runs is scripts/publish-pr.ts, from the main checkout
			expect(src).toMatch(/bun scripts\/publish-pr\.ts/);
		}
	});

	test("the checker catches the unsafe change", () => {
		const bad = text("publish.yml").replace(
			/ref: main/,
			"ref: github.event.pull_request.head.sha",
		);
		const [step] = checkouts(bad);
		expect(step).toMatch(HEAD);
		expect(step).not.toMatch(/^\s+ref:\s*main\s*$/m);
	});
});
