import { describe, expect, it } from "bun:test";
import { median, seconds, summarize } from "../bench/north-star.mjs";

describe("bench/north-star.mjs: median()", () => {
	it("calculates median for single-element array", () => {
		expect(median([42])).toBe(42);
	});

	it("calculates median for odd-length unsorted arrays", () => {
		expect(median([9, 1, 5])).toBe(5);
		expect(median([100, 20, 80, 40, 60])).toBe(60);
	});

	it("calculates median for even-length unsorted arrays as average of two middles", () => {
		expect(median([4, 1, 3, 2])).toBe(2.5);
		expect(median([10, 30, 20, 40])).toBe(25);
	});

	it("handles duplicate, negative and floating point values correctly", () => {
		expect(median([7, 7, 7, 7])).toBe(7);
		expect(median([-20, -10, 0, 10, 20])).toBe(0);
		expect(median([-15, -5])).toBe(-10);
		expect(median([1.2, 3.4, 2.2])).toBe(2.2);
	});
});

describe("bench/north-star.mjs: seconds()", () => {
	it("computes duration using run_started_at and updated_at", () => {
		const run = {
			created_at: "2026-11-01T10:00:00Z",
			run_started_at: "2026-11-01T10:00:05Z",
			updated_at: "2026-11-01T10:01:25Z",
		};
		expect(seconds(run)).toBe(80);
	});

	it("falls back to created_at when run_started_at is null or undefined", () => {
		const runNull = {
			created_at: "2026-11-01T10:00:00Z",
			run_started_at: null,
			updated_at: "2026-11-01T10:00:45Z",
		};
		expect(seconds(runNull)).toBe(45);

		const runUndefined = {
			created_at: "2026-11-01T10:00:00Z",
			updated_at: "2026-11-01T10:00:30Z",
		};
		expect(seconds(runUndefined)).toBe(30);
	});

	it("handles exact 0-second differences", () => {
		const run = {
			created_at: "2026-11-01T10:00:00Z",
			run_started_at: "2026-11-01T10:00:00Z",
			updated_at: "2026-11-01T10:00:00Z",
		};
		expect(seconds(run)).toBe(0);
	});
});

describe("bench/north-star.mjs: summarize()", () => {
	const makeRun = (
		index: number,
		conclusion: string,
		createdAt: string,
		durationSec = 60,
	) => {
		const startMs = Date.parse(createdAt);
		const endMs = startMs + durationSec * 1000;
		return {
			id: index,
			conclusion,
			created_at: createdAt,
			run_started_at: createdAt,
			updated_at: new Date(endMs).toISOString(),
		};
	};

	it("throws error when there are fewer than 60 successful runs", () => {
		const runs = Array.from({ length: 59 }, (_, i) =>
			makeRun(i, "success", "2026-10-01T10:00:00Z"),
		);
		expect(() => summarize(runs)).toThrow(
			"need 60 successful runs, found 59",
		);
	});

	it("filters non-success runs when counting required runs", () => {
		const runs = [
			...Array.from({ length: 50 }, (_, i) =>
				makeRun(i, "success", "2026-10-01T10:00:00Z"),
			),
			...Array.from({ length: 20 }, (_, i) =>
				makeRun(i + 50, "failure", "2026-10-01T10:00:00Z"),
			),
			...Array.from({ length: 10 }, (_, i) =>
				makeRun(i + 70, "cancelled", "2026-10-01T10:00:00Z"),
			),
		];
		expect(() => summarize(runs)).toThrow(
			"need 60 successful runs, found 50",
		);
	});

	it("computes baseline from oldest 30 runs and value from newest 30 runs", () => {
		const now = Date.parse("2026-11-30T12:00:00Z");
		// Oldest 30 runs take 100s
		const oldest = Array.from({ length: 30 }, (_, i) => {
			const day = String(i + 1).padStart(2, "0");
			return makeRun(i, "success", `2026-09-${day}T10:00:00Z`, 100);
		});
		// Middle 10 runs take 80s
		const middle = Array.from({ length: 10 }, (_, i) => {
			const day = String(i + 1).padStart(2, "0");
			return makeRun(i + 30, "success", `2026-10-${day}T10:00:00Z`, 80);
		});
		// Newest 30 runs take 50s
		const newest = Array.from({ length: 30 }, (_, i) => {
			const day = String(i + 1).padStart(2, "0");
			return makeRun(i + 40, "success", `2026-11-${day}T10:00:00Z`, 50);
		});

		// Pass them in scrambled order to verify chronological sorting
		const all = [...newest, ...oldest, ...middle];
		const summary = summarize(all, now);

		expect(summary.baseline).toBe(100);
		expect(summary.value).toBe(50);
		expect(summary.runs).toBe(30);
		expect(summary.baselineRuns).toBe(30);
		expect(summary.baselineFrom).toBe("2026-09-01");
		expect(summary.recentFrom).toBe("2026-11-01");
	});

	it("calculates 30-day window publishes and success rate", () => {
		const now = Date.parse("2026-11-30T12:00:00Z");
		// 60 baseline successful runs in September (older than 30 days)
		const baselineRuns = Array.from({ length: 60 }, (_, i) =>
			makeRun(i, "success", "2026-09-01T10:00:00Z", 60),
		);

		// Inside 30 days: 8 successes, 2 failures, 1 cancelled (cancelled shouldn't count towards month publishes)
		const recentSuccess = Array.from({ length: 8 }, (_, i) =>
			makeRun(100 + i, "success", "2026-11-20T10:00:00Z", 40),
		);
		const recentFailure = Array.from({ length: 2 }, (_, i) =>
			makeRun(200 + i, "failure", "2026-11-22T10:00:00Z", 40),
		);
		const recentCancelled = [
			makeRun(300, "cancelled", "2026-11-25T10:00:00Z", 10),
		];

		const summary = summarize(
			[...baselineRuns, ...recentSuccess, ...recentFailure, ...recentCancelled],
			now,
		);

		expect(summary.publishesLast30Days).toBe(10);
		// 8 / 10 = 0.8
		expect(summary.successRateLast30Days).toBe(0.8);
	});

	it("returns successRateLast30Days as null when no runs exist in last 30 days", () => {
		const now = Date.parse("2026-11-30T12:00:00Z");
		// All 60 runs are > 60 days old
		const oldRuns = Array.from({ length: 60 }, (_, i) =>
			makeRun(i, "success", "2026-08-01T10:00:00Z", 50),
		);

		const summary = summarize(oldRuns, now);
		expect(summary.publishesLast30Days).toBe(0);
		expect(summary.successRateLast30Days).toBeNull();
	});
});
