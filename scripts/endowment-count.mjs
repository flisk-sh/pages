#!/usr/bin/env node
// What GEL's weekly endowment job counts for Pages: the pages visitors made and still have online, and how many of them
// they changed again. A page is a branch space/<handle>/<name> of this repository, and each version is a commit on it,
// so git already holds both numbers. Our own pages are left out. The last line printed is the result GEL reads.
import { execFileSync } from "node:child_process";

const OURS = ["odykyi", "flisk-sh"];
const PREFIX = "refs/remotes/origin/space/";
// by its full path, so nothing earlier in PATH can stand in for it (S4036)
const GIT = "/usr/bin/git";
const git = (...args) => execFileSync(GIT, args, { encoding: "utf8", maxBuffer: 1 << 24 }).trim();

git("fetch", "--quiet", "--prune", "--no-tags", "--filter=tree:0", "origin", `+refs/heads/space/*:${PREFIX}*`);
const pages = git("for-each-ref", "--format=%(refname)", PREFIX)
	.split("\n")
	.filter((ref) => ref && !OURS.includes(ref.slice(PREFIX.length).split("/")[0]));
const kept = pages.filter((ref) => Number(git("rev-list", "--count", ref)) > 1).length;
console.log(JSON.stringify({ made: pages.length, kept }));
