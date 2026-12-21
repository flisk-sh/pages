#!/usr/bin/env node
// Writes docs/brief.json: the six numbers behind the product brief in docs/gel.json ("brief"). Every number is read now,
// from the source named next to it, with no login. Run it after `gel north-star --measure`: the what and how numbers come
// from docs/bench/north-star.json, so they carry its measurement date.
//   node docs/bench/brief.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const REPO = "flisk-sh/pages";
const day = (d = new Date()) => d.toISOString().slice(0, 10);
const getJson = async (url) => {
  const res = await fetch(url, { headers: { accept: "application/json", "user-agent": "flisk-pages-brief" }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
};

const ns = JSON.parse(readFileSync(join(root, "docs/bench/north-star.json"), "utf8"));
const refsUrl = `https://api.github.com/repos/${REPO}/git/matching-refs/heads/space/`;
const refs = await getJson(refsUrl);
const handles = new Set(refs.map((r) => r.ref.split("/")[3]));
const npmUrl = "https://api.npmjs.org/downloads/point/last-month/@flisk-sh/pages";
const spacesUrl = "https://pages.flisk.si/spaces.json";
const spaces = await getJson(spacesUrl);
const week = spaces.filter((s) => Date.now() - Date.parse(s.updated) < 7 * 86400000).length;

const brief = {
  what: { value: ns.value, unit: "seconds to live", measuredAt: day(new Date(ns.measuredAt)), source: "docs/bench/north-star.json" },
  who: { value: handles.size, unit: "publishers (the anonymous one counts once)", measuredAt: day(), source: refsUrl },
  why: { value: refs.length, unit: "spaces published", measuredAt: day(), source: refsUrl },
  how: { value: ns.successRateLast30Days, unit: "share of publish runs that succeed, last 30 days", measuredAt: day(new Date(ns.measuredAt)), source: "docs/bench/north-star.json" },
  where: { value: (await getJson(npmUrl)).downloads, unit: "npm downloads, last 30 days", measuredAt: day(), source: npmUrl },
  when: { value: week, unit: "spaces published or updated in the last 7 days", measuredAt: day(), source: spacesUrl },
};
writeFileSync(join(root, "docs/brief.json"), JSON.stringify(brief, null, 2) + "\n");
console.log(JSON.stringify(brief));
