// The operator's decision, written down. A report never removes a page; this does, once a person has read it.
//   bun scripts/block.ts block <handle|handle/slug> --reason copyright|illegal|personal-data|abuse|other --note "..." [--report abcd1234]
//   bun scripts/block.ts unblock <handle|handle/slug>
//   bun scripts/block.ts list
// It edits src/blocked.json (reason and date go in with the entry). Open a pull request with the change; the deploy after
// the merge puts the neutral page at the address and drops the page from every list. unblock brings the page back.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import {
	addBlock,
	type Block,
	type BlockReason,
	loadBlocked,
	removeBlock,
} from "../src/blocked";

const FILE = join(import.meta.dir, "..", "src", "blocked.json");
const save = (file: string, blocks: Block[]) =>
	writeFileSync(file, `${JSON.stringify(blocks, null, "\t")}\n`);

export function run(
	argv: string[],
	today = new Date().toISOString().slice(0, 10),
	file = FILE,
): string {
	const [cmd, target] = argv;
	const blocks = loadBlocked(file);
	if (cmd === "list")
		return (
			blocks
				.map((b) => `${b.target}\t${b.date}\t${b.reason}\t${b.note}`)
				.join("\n") || "nothing is blocked"
		);
	if (!target) throw new Error("name a target: <handle> or <handle>/<slug>");
	if (cmd === "block") {
		const at = (n: string) => {
			const i = argv.indexOf(`--${n}`);
			return i > 0 ? argv[i + 1] : undefined;
		};
		save(
			file,
			addBlock(blocks, {
				target,
				reason: at("reason") as BlockReason,
				date: today,
				note: at("note") ?? "",
				report: at("report"),
			}),
		);
		return `blocked ${target}`;
	}
	if (cmd === "unblock") {
		save(file, removeBlock(blocks, target));
		return `unblocked ${target}`;
	}
	throw new Error("use block, unblock or list");
}

if (import.meta.main) {
	try {
		console.log(run(process.argv.slice(2)));
	} catch (e) {
		console.error((e as Error).message);
		process.exit(1);
	}
}
