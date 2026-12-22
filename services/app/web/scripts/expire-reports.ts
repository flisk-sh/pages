// Erases the locked text of old reports (the end date in /privacy). Run weekly by .github/workflows/report-expire.yml.
// Needs GH_TOKEN and REPO. The issue stays, as the record of the address, the reason and the date.
import { execFileSync } from "node:child_process";
import { dueToErase, erased } from "../src/reports";
import { tool } from "./tools";

if (import.meta.main) {
	const repo = process.env.REPO ?? "";
	const day = new Date().toISOString().slice(0, 10);
	const issues = JSON.parse(
		execFileSync(
			tool("gh"),
			[
				"api",
				"--paginate",
				"--slurp",
				`repos/${repo}/issues?labels=report&state=all&per_page=100`,
			],
			{ encoding: "utf8", maxBuffer: 1 << 26 },
		),
	) as {
		number: number;
		created_at: string;
		closed_at: string | null;
		body: string | null;
		pull_request?: unknown;
	}[][];
	let n = 0;
	for (const issue of issues.flat()) {
		if (issue.pull_request || !dueToErase(issue)) continue;
		execFileSync(
			tool("gh"),
			[
				"api",
				"-X",
				"PATCH",
				`repos/${repo}/issues/${issue.number}`,
				"-f",
				`body=${erased(issue.body ?? "", day)}`,
			],
			{ stdio: "ignore" },
		);
		n++;
	}
	console.log(`erased the locked text of ${n} reports`);
}
