import { describe, expect, it } from "bun:test";
import { median, seconds, summarize } from "../docs/bench/north-star.mjs";

describe("docs/bench/north-star.mjs: median()", () => {
	it("calculates median for single, odd, even and special number arrays", () => {
		expect(median([42])).toBe(42);
		expect(median([9, 1, 5])).toBe(5);
		expect(median([4, 1, 3, 2])).toBe(2.5);
		expect(median([7, 7, 7, 7])).toBe(7);
		expect(median([-20, -10, 0, 10, 20])).toBe(0);
		expect(median([1.2, 3.4, 2.2])).toBe(2.2);
	});
});

describe("docs/bench/north-star.mjs: seconds()", () => {
	it("computes duration with start timestamp or fallback", () => {
		const withStarted = {
			created_at: "2026-11-01T10:00:00Z",
			run_started_at: "2026-11-01T10:00:05Z",
			updated_at: "2026-11-01T10:01:25Z",
		};
		expect(seconds(withStarted)).toBe(80);

		const fallback = {
			created_at: "2026-11-01T10:00:00Z",
			updated_at: "2026-11-01T10:00:45Z",
		};
		expect(seconds(fallback)).toBe(45);
	});
});

describe("docs/bench/north-star.mjs: summarize()", () => {
	const makeRun = (
		id: number,
		conclusion: string,
		createdAt: string,
		durationSec = 60,
	) => ({
		id,
		conclusion,
		created_at: createdAt,
		run_started_at: createdAt,
		updated_at: new Date(Date.parse(createdAt) + durationSec * 1000).toISOString(),
	});

	const generateRuns = (
		specs: Array<{
			count: number;
			conclusion: string;
			date: string;
			duration?: number;
			offset?: number;
		}>,
	) =>
		specs.flatMap(({ count, conclusion, date, duration, offset = 0 }) =>
			Array.from({ length: count }, (_, i) =>
				makeRun(
					offset + i,
					conclusion,
					date.replace("{}", String(i + 1).padStart(2, "0")),
					duration,
				),
			),
		);

	it("validates required minimum 60 successful runs", () => {
		const under60 = generateRuns([
			{ count: 59, conclusion: "success", date: "2026-10-01T10:00:00Z" },
		]);
		expect(() => summarize(under60)).toThrow("need 60 successful runs, found 59");

		const mixed = generateRuns([
			{ count: 50, conclusion: "success", date: "2026-10-01T10:00:00Z" },
			{ count: 20, conclusion: "failure", date: "2026-10-01T10:00:00Z", offset: 50 },
			{ count: 10, conclusion: "cancelled", date: "2026-10-01T10:00:00Z", offset: 70 },
		]);
		expect(() => summarize(mixed)).toThrow("need 60 successful runs, found 50");
	});

	it("computes baseline from oldest 30 runs and value from newest 30 runs", () => {
		const now = Date.parse("2026-11-30T12:00:00Z");
		const all = generateRuns([
			{ count: 30, conclusion: "success", date: "2026-11-{}T10:00:00Z", duration: 50, offset: 100 },
			{ count: 30, conclusion: "success", date: "2026-09-{}T10:00:00Z", duration: 100, offset: 0 },
			{ count: 10, conclusion: "success", date: "2026-10-{}T10:00:00Z", duration: 80, offset: 50 },
		]);
		const summary = summarize(all, now);

		expect(summary.baseline).toBe(100);
		expect(summary.value).toBe(50);
		expect(summary.runs).toBe(30);
		expect(summary.baselineRuns).toBe(30);
		expect(summary.baselineFrom).toBe("2026-09-01");
		expect(summary.recentFrom).toBe("2026-11-01");
	});

	it("calculates 30-day window metrics and handles empty window", () => {
		const now = Date.parse("2026-11-30T12:00:00Z");
		const runs = generateRuns([
			{ count: 60, conclusion: "success", date: "2026-09-01T10:00:00Z" },
			{ count: 8, conclusion: "success", date: "2026-11-20T10:00:00Z", offset: 100 },
			{ count: 2, conclusion: "failure", date: "2026-11-22T10:00:00Z", offset: 200 },
			{ count: 1, conclusion: "cancelled", date: "2026-11-25T10:00:00Z", offset: 300 },
		]);
		const summary = summarize(runs, now);
		expect(summary.publishesLast30Days).toBe(10);
		expect(summary.successRateLast30Days).toBe(0.8);

		const oldOnly = generateRuns([
			{ count: 60, conclusion: "success", date: "2026-08-01T10:00:00Z" },
		]);
		const emptySummary = summarize(oldOnly, now);
		expect(emptySummary.publishesLast30Days).toBe(0);
		expect(emptySummary.successRateLast30Days).toBeNull();
	});
});
