// scripts/endowment-count.mjs against a repository built here: visitor pages count, ours do not, and a page with a second
// version is a kept one.
import { afterAll, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "count-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };
const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

test("counts visitors' pages and the ones changed again", () => {
	const origin = join(root, "origin.git"), seed = join(root, "seed"), clone = join(root, "clone");
	git(root, "init", "-q", "--bare", origin);
	git(origin, "config", "uploadpack.allowFilter", "true");
	git(root, "init", "-q", "-b", "main", seed);
	const page = (branch: string, versions: number) => {
		git(seed, "checkout", "-q", "--orphan", branch);
		for (let v = 1; v <= versions; v++) {
			writeFileSync(join(seed, "index.md"), `# ${branch} ${v}\n`);
			git(seed, "add", "index.md");
			git(seed, "commit", "-qm", `v${v}`);
		}
		git(seed, "push", "-q", origin, branch);
	};
	page("main", 1);
	page("space/anon/a1", 1);
	page("space/someone/plan", 3);
	page("space/odykyi/demo", 2);
	git(root, "clone", "-q", "--depth", "1", "--branch", "main", `file://${origin}`, clone);
	const out = execFileSync(process.execPath, [join(import.meta.dir, "..", "scripts", "endowment-count.mjs")], { cwd: clone, env, encoding: "utf8" });
	expect(JSON.parse(out.trim().split("\n").pop()!)).toEqual({ made: 2, kept: 1 });
});
