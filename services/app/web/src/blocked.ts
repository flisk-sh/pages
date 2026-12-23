// gel:no-site-chrome a blocked page runs no scripts
// Pages and publishers an operator has blocked (src/blocked.json). A report alone never puts anything here: a person
// reads it, decides, and runs `bun scripts/block.ts` with the reason. The file is public, so each entry is the statement
// of reasons the publisher is owed (DSA Article 17) and the record of what was done and when. git history keeps the
// entries that were later removed.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FONT_CSS } from "./site";

export const BLOCK_REASONS = [
	"copyright",
	"illegal",
	"personal-data",
	"abuse",
	"other",
] as const;
export type BlockReason = (typeof BLOCK_REASONS)[number];

export interface Block {
	/** "<handle>" for a publisher and all their pages, or "<handle>/<slug>" for one page. */
	target: string;
	reason: BlockReason;
	/** YYYY-MM-DD, UTC, the day the operator decided. */
	date: string;
	/** What was wrong, in words the publisher can act on. No name or email of the reporter. */
	note: string;
	/** The report's reference (8 hex characters), when there was one. */
	report?: string;
}

const TARGET = /^[a-z0-9](?:[a-z0-9-]{0,38})(?:\/[a-z0-9][a-z0-9-]{0,63})?$/;

export const loadBlocked = (
	file = join(import.meta.dir, "blocked.json"),
): Block[] => JSON.parse(readFileSync(file, "utf8"));

/** The block that covers a page: its own entry first, then its publisher's. */
export function blockOf(
	blocks: Block[],
	handle: string,
	slug?: string,
): Block | undefined {
	return (
		(slug ? blocks.find((b) => b.target === `${handle}/${slug}`) : undefined) ??
		blocks.find((b) => b.target === handle)
	);
}

/** Adds an entry. Throws on a bad target, reason or empty note, and when the target is already blocked. */
export function addBlock(blocks: Block[], entry: Block): Block[] {
	if (!TARGET.test(entry.target))
		throw new Error(`"${entry.target}" is not <handle> or <handle>/<slug>`);
	if (!BLOCK_REASONS.includes(entry.reason))
		throw new Error(`reason must be one of ${BLOCK_REASONS.join(", ")}`);
	if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date))
		throw new Error("date must be YYYY-MM-DD");
	if (entry.note.trim().length < 10)
		throw new Error("write the reason in a sentence: the publisher reads it");
	if (/@[^\s@]+\.[^\s@]+/.test(entry.note))
		throw new Error("the note is public: leave out any email address");
	if (entry.report && !/^[0-9a-f]{8}$/.test(entry.report))
		throw new Error("a report reference is 8 hex characters");
	if (blocks.some((b) => b.target === entry.target))
		throw new Error(`${entry.target} is already blocked`);
	return [...blocks, { ...entry, note: entry.note.trim() }];
}

export function removeBlock(blocks: Block[], target: string): Block[] {
	if (!blocks.some((b) => b.target === target))
		throw new Error(`${target} is not blocked`);
	return blocks.filter((b) => b.target !== target);
}

const esc = (s: string) =>
	s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const WHY: Record<BlockReason, string> = {
	copyright: "a copyright notice",
	illegal: "content that is illegal",
	"personal-data": "personal data that should not be public",
	abuse: "abuse such as phishing, malware or spam",
	other: "a breach of the rules for published pages",
};

/**
 * The neutral page at a blocked address. GitHub Pages cannot answer 451, so the file is served with 200; it says 451,
 * is marked noindex, and holds nothing of the page.
 */
export function blockedPage(
	base: string,
	b: Block,
	handle: string,
	slug?: string,
): string {
	const at = slug ? `@${handle}/${slug}` : `@${handle}`;
	const repo = "https://github.com/flisk-sh/pages";
	return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline' https://flisk.si; font-src https://raw.githubusercontent.com; base-uri 'none'; form-action 'none'"><title>Unavailable for legal or policy reasons</title><link rel="stylesheet" href="${FONT_CSS}"><style>body{font:400 16px/1.6 "Flisk Sans",system-ui,sans-serif;max-width:36rem;margin:56px auto;padding:0 16px;color:#1b1b1f;background:#fbfaf7}h1{font-size:1.4rem;font-weight:450;letter-spacing:-.016em}code{background:#0001;padding:1px 5px;border-radius:4px}@media(prefers-color-scheme:dark){body{background:#141413;color:#ececf1}a{color:#9ab}}</style></head><body><main><h1>451: unavailable for legal or policy reasons</h1><p><code>${esc(at)}</code> was blocked on ${esc(b.date)} after a person looked into ${esc(WHY[b.reason])}.</p><p>Reason given to the publisher: ${esc(b.note)}</p><p>If you published it and think this is wrong, <a href="${repo}/issues/new?template=appeal.yml&amp;title=${encodeURIComponent(`Appeal: ${at}`)}">tell us</a> and say why. A person answers. The decision is recorded in <a href="${repo}/blob/main/services/app/web/src/blocked.json">blocked.json</a>${b.report ? ` (report ${esc(b.report)})` : ""}.</p><p><a href="${base}/">pages.flisk.si</a> · <a href="${base}/privacy">Privacy</a></p></main></body></html>`;
}
