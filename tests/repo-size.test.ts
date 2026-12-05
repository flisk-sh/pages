import { describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const MAX_TRACKED_BYTES = 1024 * 1024; // 1 MB

interface TrackedFile {
	path: string;
	size: number;
}

function parseLsTree(output: string): TrackedFile[] {
	return output
		.trim()
		.split(/\r?\n/)
		.filter(Boolean)
		.map((line) => {
			const match = line.match(/^\d+\s+\w+\s+[0-9a-f]+\s+(\d+)\t(.+)$/);
			if (!match) {
				throw new Error(`Unexpected git ls-tree line: ${line}`);
			}
			return {
				size: Number(match[1]),
				path: match[2],
			};
		});
}

function findOversizedFiles(
	files: TrackedFile[],
	limit = MAX_TRACKED_BYTES,
): TrackedFile[] {
	return files.filter((file) => file.size > limit);
}

describe("repository tracked file sizes", () => {
	it("contains no tracked file larger than 1 MB in the index", () => {
		// Check staged/indexed files via `git ls-files --stage` + `git cat-file` or `git ls-tree` on HEAD;
		// using `git ls-files -z` with `fs.statSync` checks the current working tree state of tracked files.
		const tracked = execFileSync("git", ["ls-files"], {
			cwd: ROOT,
			encoding: "utf8",
		})
			.trim()
			.split(/\r?\n/)
			.filter(Boolean);

		const { statSync } = require("node:fs");
		const files: TrackedFile[] = tracked.map((path) => ({
			path,
			size: statSync(resolve(ROOT, path)).size,
		}));

		const oversized = findOversizedFiles(files);
		expect(oversized).toEqual([]);
	});

	it("fails when an oversized file is present", () => {
		const sample = parseLsTree(
			"100644 blob abc123 3231379\tservices/app/web/static/demo.mp4\n100644 blob def456 24596\tservices/app/web/static/demo.jpg\n",
		);
		const oversized = findOversizedFiles(sample);
		expect(oversized).toEqual([
			{ path: "services/app/web/static/demo.mp4", size: 3231379 },
		]);
	});
});
