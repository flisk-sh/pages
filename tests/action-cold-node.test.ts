import { expect, it } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

// A fresh runner reads node from disk the first time, which can take longer than a test may run. This stands in a node
// that is slow until it has started once, and runs the action tests against it.
it(
	"the action tests pass where the first start of node is slow",
	() => {
		const dir = mkdtempSync(join(tmpdir(), "cold-node-"));
		const shim = join(dir, "node");
		writeFileSync(
			shim,
			`#!/bin/sh\n[ -e "${dir}/warm" ] || { sleep 6; : > "${dir}/warm"; }\nexec "${Bun.which("node")}" "$@"\n`,
		);
		chmodSync(shim, 0o755);
		const run = Bun.spawnSync([process.execPath, "test", "./tests/action.test.ts"], {
			cwd: join(import.meta.dir, ".."),
			env: { ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}` },
		});
		rmSync(dir, { recursive: true, force: true });
		expect(run.exitCode, run.stderr.toString()).toBe(0);
	},
	60_000,
);
