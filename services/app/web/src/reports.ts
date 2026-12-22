// The report issue: what goes in the public body, how it is read back, and when its locked text is erased.

import { validId } from "./check.mjs";
import { REPORT_DAYS_AFTER_CLOSE, REPORT_DAYS_OPEN_MAX } from "./legal";

export interface ReportEvent {
	id: string;
	handle: string;
	slug: string;
	reason: string;
	sealed: string;
	at: string;
}
const REASONS = ["copyright", "illegal", "personal-data", "other"];
const SEALED = /<!-- sealed: ([A-Za-z0-9+/=.]{20,8000}) -->/;
const DAY = 86_400_000;

/** Checks an event from the dispatch before anything is written. The payload is data from the internet. */
export function readEvent(
	p: Partial<ReportEvent> | undefined,
): ReportEvent | null {
	if (!p || typeof p !== "object") return null;
	const { id, handle, slug, reason, sealed, at } = p as Record<string, unknown>;
	if (typeof id !== "string" || !/^[0-9a-f]{8}$/.test(id)) return null;
	if (
		typeof handle !== "string" ||
		typeof slug !== "string" ||
		!validId(handle, slug)
	)
		return null;
	if (typeof reason !== "string" || !REASONS.includes(reason)) return null;
	if (typeof sealed !== "string" || !/^[A-Za-z0-9+/=.]{20,8000}$/.test(sealed))
		return null;
	if (typeof at !== "string" || Number.isNaN(Date.parse(at))) return null;
	return { id, handle, slug, reason, sealed, at };
}

export const issueTitle = (e: ReportEvent) =>
	`Report ${e.id}: @${e.handle}/${e.slug} (${e.reason})`;

export function issueBody(
	e: ReportEvent,
	base = "https://pages.flisk.si",
): string {
	return `Page: ${base}/@${e.handle}/${e.slug}/
Reason: ${e.reason}
Reference: ${e.id}
Received: ${e.at}

What the reporter wrote, and their name and email if they gave them, is locked below. Only the operator can read it (\`bun scripts/reports.ts show <issue>\`). It is erased ${REPORT_DAYS_AFTER_CLOSE} days after this issue is closed.

A report removes nothing. A person decides; to block, see docs/adr/0001-report-and-block-published-pages.md.

<!-- sealed: ${e.sealed} -->`;
}

export const sealedOf = (body: string) => body.match(SEALED)?.[1] ?? null;

/** Whether the locked text of an issue is due to be erased on `now`. */
export function dueToErase(
	issue: { created_at: string; closed_at: string | null; body: string | null },
	now = new Date(),
): boolean {
	if (!issue.body || !SEALED.test(issue.body)) return false;
	const end = issue.closed_at
		? Date.parse(issue.closed_at) + REPORT_DAYS_AFTER_CLOSE * DAY
		: Date.parse(issue.created_at) + REPORT_DAYS_OPEN_MAX * DAY;
	return now.getTime() >= end;
}

export const erased = (body: string, day: string) =>
	body.replace(SEALED, `<!-- sealed: erased ${day} -->`);
