#!/usr/bin/env node
// North star: seconds from a one-click publish to the page being live on pages.flisk.si.
//   node docs/bench/north-star.mjs      the last line printed is the JSON `gel north-star --measure` stores
// A one-click publish (publish.flisk.si, or an agent calling it) starts the "Publish (anonymous)" workflow
// (.github/workflows/publish-anon.yml) in this repository. That one run checks the page, commits the space and
// deploys the site, so its wall-clock time (run_started_at to updated_at of a successful run) is the time from the
// request to a live link. The GitHub Actions API of a public repository needs no login (set GITHUB_TOKEN to lift the
// 60 calls per hour limit).
//   value    median seconds of the newest 30 successful runs
//   baseline median seconds of the oldest 30 successful runs of the same workflow (the first publishes, 2026-10-28
//            onwards), measured the same way: the prior run to beat
// Lower is better. Failed runs are counted apart (successRate) because a publish the checks refuse also ends red.
const REPO = process.env.GITHUB_REPOSITORY || "flisk-sh/pages";
const FLOW = "publish-anon.yml";
const N = 30;

export const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r1 = (x) => Math.round(x * 10) / 10;
export const seconds = (run) => (Date.parse(run.updated_at) - Date.parse(run.run_started_at ?? run.created_at)) / 1000;

async function runs() {
  const headers = { accept: "application/vnd.github+json", "user-agent": "flisk-pages-north-star" };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const all = [];
  for (let page = 1; page <= 20; page++) {
    const res = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${FLOW}/runs?per_page=100&page=${page}&status=completed`, { headers });
    if (!res.ok) throw new Error(`GitHub API ${res.status} for ${FLOW}`);
    const body = await res.json();
    all.push(...body.workflow_runs);
    if (body.workflow_runs.length < 100) break;
  }
  return all;
}

export function summarize(all, now = Date.now()) {
  const ok = all.filter((r) => r.conclusion === "success").sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  if (ok.length < 2 * N) throw new Error(`need ${2 * N} successful runs, found ${ok.length}`);
  const recent = ok.slice(-N), first = ok.slice(0, N);
  const month = all.filter((r) => now - Date.parse(r.created_at) < 30 * 86400000 && (r.conclusion === "success" || r.conclusion === "failure"));
  return {
    value: r1(median(recent.map(seconds))), baseline: r1(median(first.map(seconds))), unit: "seconds, publish request to live page (median)",
    runs: recent.length, baselineRuns: first.length, baselineFrom: first[0].created_at.slice(0, 10), recentFrom: recent[0].created_at.slice(0, 10),
    publishesLast30Days: month.length, successRateLast30Days: month.length ? Math.round((month.filter((r) => r.conclusion === "success").length / month.length) * 1000) / 1000 : null,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) console.log(JSON.stringify(summarize(await runs())));
