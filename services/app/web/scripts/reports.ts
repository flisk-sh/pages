// For the operator. Reads a report's locked text with the private key.
//   bun scripts/reports.ts show <issue number>      the explanation, name and email
// The key is the JWK in $PAGES_REPORT_KEY, or ~/.config/flisk-pages/report-private.jwk. Never commit it.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
// @ts-expect-error the worker is plain JavaScript
import { unlock } from "../../publish/src/report.js";
import { sealedOf } from "../src/reports";
import { tool } from "./tools";

if (import.meta.main) {
	const [cmd, issue] = process.argv.slice(2);
	if (cmd !== "show" || !/^\d+$/.test(issue ?? "")) {
		console.error("usage: bun scripts/reports.ts show <issue number>");
		process.exit(1);
	}
	const body = execFileSync(
		tool("gh"),
		["api", `repos/flisk-sh/pages/issues/${issue}`, "--jq", ".body"],
		{ encoding: "utf8" },
	);
	const sealed = sealedOf(body);
	if (!sealed) {
		console.error(
			"nothing locked in that issue: it is not a report, or its text was erased",
		);
		process.exit(1);
	}
	const key = JSON.parse(
		readFileSync(
			process.env.PAGES_REPORT_KEY ??
				join(homedir(), ".config", "flisk-pages", "report-private.jwk"),
			"utf8",
		),
	);
	console.log(await unlock(key, sealed));
}
