// Turns a `report` repository_dispatch into a public issue that holds no personal data: the address, the reason and a
// reference. The text and email are already locked by the worker. Run by .github/workflows/report.yml; the event is read
// from the file GitHub names, and nothing from it is put into a shell command.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { issueBody, issueTitle, readEvent } from "../src/reports";
import { tool } from "./tools";

if (import.meta.main) {
	const event = JSON.parse(
		readFileSync(process.env.GITHUB_EVENT_PATH ?? "", "utf8"),
	) as { client_payload?: unknown };
	const e = readEvent(event.client_payload as never);
	if (!e) {
		console.log("not a valid report: ignored");
		process.exit(0);
	}
	const file = join(mkdtempSync(join(tmpdir(), "report-")), "body.md");
	writeFileSync(file, issueBody(e));
	const url = execFileSync(
		tool("gh"),
		[
			"issue",
			"create",
			"-R",
			process.env.REPO ?? "",
			"--label",
			"report",
			"--title",
			issueTitle(e),
			"--body-file",
			file,
		],
		{ encoding: "utf8" },
	).trim();
	console.log(`opened ${url}`);
}
