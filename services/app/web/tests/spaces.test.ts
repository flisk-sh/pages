import { describe, expect, it } from "bun:test";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app";
import { SHOWCASE_MAX, showcase } from "../src/pages";
import {
	bar,
	isSharedShell,
	originOf,
	pagePolicy,
	preparePage,
	readSpaces,
	type Space,
} from "../src/spaces";

const skipped: string[] = [];
const spaces = readSpaces(
	join(import.meta.dir, "fixtures", "spaces"),
	{
		"sam/gpu-explainer": {
			sha: "a1",
			updated: "2026-10-27T10:00:00Z",
			versions: 3,
		},
	},
	(line) => skipped.push(line),
);
const app = createApp({ publicUrl: "https://pages.test/", spaces });
const get = (path: string) => app.request(path);

describe("readSpaces", () => {
	it("reads title and description from the page or the Markdown, newest first", () => {
		expect(spaces.map((s) => `${s.handle}/${s.slug}`)).toEqual([
			"sam/gpu-explainer",
			"sam/for-bob",
			"sam/notes",
		]);
		expect(spaces[0]).toMatchObject({
			kind: "html",
			title: "How GPUs work",
			versions: 3,
		});
		expect(spaces[0].description).toStartWith("Thousands of small cores");
		const notes = spaces.find((s) => s.slug === "notes");
		expect(notes).toMatchObject({ kind: "md", title: "Launch notes" });
		expect(notes?.description).toBe(
			"What we learned shipping Pages in a week.",
		);
	});

	it.each([
		[
			'<!-- <meta name="description" content="Old description"> -->',
			"Current description",
			"Current description",
		],
		[
			`<script>const example = '<meta name="description" content="Example">';</script>`,
			"Actual description",
			"Actual description",
		],
		["", "A literal &amp;lt; marker", "A literal &lt; marker"],
	])(
		"reads only the real description and decodes it once (%#)",
		(prefix, content, expected) => {
			const root = mkdtempSync(join(tmpdir(), "pages-description-"));
			try {
				const dir = join(root, "sam", "notes");
				mkdirSync(dir, { recursive: true });
				writeFileSync(
					join(dir, "index.html"),
					`<!doctype html><html><head><title>Notes</title>${prefix}<meta name="description" content="${content}"></head><body>Notes</body></html>`,
				);
				expect(readSpaces(root)[0]?.description).toBe(expected);
			} finally {
				rmSync(root, { recursive: true, force: true });
			}
		},
	);

	it("leaves out a space that fails the check, and says why", () => {
		expect(spaces.some((s) => s.handle === "eve")).toBe(false);
		expect(skipped.join("\n")).toMatch(
			/skip @eve\/phish: .*form-action.*password/,
		);
	});

	it("keeps a failing space a maintainer approved", () => {
		const approved = readSpaces(join(import.meta.dir, "fixtures", "spaces"), {
			"eve/phish": {
				sha: "c3",
				updated: "2026-10-01T00:00:00Z",
				versions: 1,
				approved: true,
			},
		});
		expect(approved.some((s) => s.handle === "eve")).toBe(true);
	});
});

describe("a Markdown page's title", () => {
	const read = (md: string) => {
		const root = mkdtempSync(join(tmpdir(), "title-"));
		mkdirSync(join(root, "anon", "abcdefghjk"), { recursive: true });
		writeFileSync(join(root, "anon", "abcdefghjk", "index.md"), md);
		const [space] = readSpaces(root);
		rmSync(root, { recursive: true, force: true });
		return space?.title;
	};

	it.each([
		[
			"shows the heading's words, not its Markdown",
			"# **Release** [notes](https://x.com) #\n\nText.",
			"Release notes",
		],
		[
			"keeps a number that starts it",
			"# 1. Getting started",
			"1. Getting started",
		],
		[
			"skips a # comment in a code block",
			"```sh\n# install\n```\n\n# Real title",
			"Real title",
		],
		[
			"falls back to the name when only code has a #",
			"## Setup\n\n```sh\n# install\n```",
			"abcdefghjk",
		],
	])("%s", (_, md, title) => {
		expect(read(md)).toBe(title);
	});
});

describe("the bar on a one-click space", () => {
	it("holds no script or handler its policy would block, and shows the address to copy", () => {
		const html = bar("https://pages.test", {
			...(spaces[0] as Space),
			handle: "anon",
		});
		expect(html).not.toContain("<script");
		expect(html).not.toContain("onclick");
		expect(html).toContain(">https://pages.test/@anon/gpu-explainer/</span>");
		// A link to the page you are on only reloads it.
		expect(html).not.toContain(
			'href="https://pages.test/@anon/gpu-explainer/"',
		);
	});
});

describe("a published HTML page", () => {
	it("carries the policy before its first script, a canonical link and the bar", async () => {
		const html = await (await get("/@sam/gpu-explainer/")).text();
		const policy = html.indexOf('http-equiv="Content-Security-Policy"');
		expect(policy).toBeGreaterThan(0);
		expect(policy).toBeLessThan(html.indexOf("<script"));
		expect(html).toContain(`content="${pagePolicy(true)}"`);
		expect(html).toContain(
			'<link rel="canonical" href="https://pages.test/@sam/gpu-explainer/">',
		);
		expect(html).toContain("data-pages-bar");
		expect(html.indexOf("data-pages-bar")).toBeLessThan(
			html.indexOf("</body>"),
		);
		expect(html).toContain("commits/space/sam/gpu-explainer");
		expect(html).toContain(">v3<");
	});

	it("counts visits to the page and its sub-pages, but not the previews or the one-click spaces", async () => {
		const html = await (await get("/@sam/gpu-explainer/")).text();
		expect(html).toContain('a.src="https://flisk.sh/a.js"');
		expect(html).toContain("if(self===top)");
		expect(html).toMatch(
			/script-src 'self' https:\/\/flisk\.sh 'unsafe-inline'/,
		);
		expect(html).toContain("connect-src 'self' https://analytics.flisk.si");
		const sub = preparePage(
			"<h1>sub</h1>",
			"https://pages.test",
			spaces[0] as Space,
			"report.html",
		);
		expect(sub).toContain("flisk.sh/a.js");
		const anon = preparePage("<h1>cv</h1>", "https://pages.test", {
			...(spaces[0] as Space),
			handle: "anon",
		});
		expect(anon).not.toContain("flisk.sh");
		expect(anon).toContain("script-src 'none'");
	});

	it("serves the space's other files with their types", async () => {
		const res = await get("/@sam/gpu-explainer/data.json");
		expect(res.headers.get("content-type")).toBe("application/json");
		expect(await res.json()).toEqual({ cores: 16384 });
		expect(
			(await get("/@sam/gpu-explainer/app.js")).headers.get("content-type"),
		).toContain("text/javascript");
	});

	it("answers 404 for a missing file, an unknown space and a path out of the folder", async () => {
		expect((await get("/@sam/gpu-explainer/nope.js")).status).toBe(404);
		expect((await get("/@sam/nothing/")).status).toBe(404);
		expect(
			(await get("/@sam/gpu-explainer/..%2f..%2fnotes/index.md")).status,
		).toBe(404);
	});

	it("puts a head on a page that has none", () => {
		const s = spaces[0] as Space;
		const out = preparePage("<h1>bare</h1>", "https://pages.test", s);
		expect(out).toStartWith(
			'<head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy"',
		);
		expect(out).toEndWith("</div>");
	});
});

describe("a published Markdown page", () => {
	it("is rendered without its scripts, inside the policy", async () => {
		const html = await (await get("/@sam/notes/")).text();
		expect(html).toContain("<title>Launch notes</title>");
		expect(html).toContain("markdown-alert");
		expect(html).not.toContain("<script>alert(1)</script>");
		expect(html).toContain('src="https://pages.test/@sam/notes/chart.svg"');
		expect(html).toContain('http-equiv="Content-Security-Policy"');
	});

	it("links its relative pages on this site, not to GitHub", async () => {
		const html = await (await get("/@sam/notes/")).text();
		expect(html).toContain('href="https://pages.test/@sam/notes/report.html"');
		expect(html).toContain('href="https://pages.test/@sam/gpu-explainer/"');
		expect(html).not.toMatch(/href="https:\/\/github\.com\/[^"]*\/blob\//);
		const linked = await get("/@sam/notes/report.html");
		expect(linked.status).toBe(200);
		expect(await linked.text()).toContain("data-pages-bar");
	});
});

describe("a space's files", () => {
	it("never serve a path outside the space", async () => {
		for (const path of [
			"/@sam/notes/%2e%2e/%2e%2e/package.json",
			"/@sam/notes/..%2fgpu-explainer/index.html",
			"/@sam/notes/%00",
		])
			expect((await get(path)).status).toBe(404);
	});
});

describe("the site around the spaces", () => {
	it("a publisher's page lists their spaces", async () => {
		const html = await (await get("/@sam/")).text();
		expect(html).toContain('href="/@sam/gpu-explainer/"');
		expect(html).toContain('href="/@sam/notes/"');
		const bare = await get("/@sam");
		expect(bare.status).toBe(301);
		expect(bare.headers.get("location")).toBe("/@sam/");
		expect((await get("/@nobody/")).status).toBe(404);
	});

	it("the home page lists the newest spaces and allows only the Flisk bar script", async () => {
		const html = await (await get("/")).text();
		expect(html).toContain("How GPUs work");
		expect(html).toContain("default-src 'none'");
		// The inline scripts are the language detection and the picker's Escape handler, each allowed by its hash.
		expect(html).toMatch(
			/script-src 'sha256-[^']+' https:\/\/flisk\.si https:\/\/flisk\.sh 'sha256-[^']+';/,
		);
		expect(html).toContain(
			"connect-src https://analytics.flisk.si https://flisk.si;",
		);
		expect(html.match(/<script src/g)).toHaveLength(2);
		expect(html).toContain(
			'<script defer data-domain="pages.flisk.si" src="https://flisk.sh/a.js"></script><script src="https://flisk.si/assets/bar.js" data-product="Pages" data-icon="put-my-page-online" data-accent="#2d4cc8" data-text="Put a page online with a public link in one step." defer></script><script src="https://flisk.si/assets/footer.js" defer></script>',
		);
	});

	it("spaces.json and llms.txt list every space with its source", async () => {
		const list = (await (await get("/spaces.json")).json()) as {
			url: string;
			source: string;
		}[];
		expect(list.map((s) => s.url)).toEqual([
			"https://pages.test/@sam/gpu-explainer/",
			"https://pages.test/@sam/notes/",
		]);
		expect(list[0].source).toBe(
			"https://github.com/flisk-sh/pages/tree/space/sam/gpu-explainer",
		);
		expect(await (await get("/llms.txt")).text()).toContain(
			"[How GPUs work](https://pages.test/@sam/gpu-explainer/)",
		);
	});
});

describe("the demo video", () => {
	it("is on the home page with its poster and captions, and the policy allows it", async () => {
		const html = await (await get("/")).text();
		expect(html).toContain(
			'<source src="https://github.com/flisk-sh/pages/releases/download/v1.2.4/demo.mp4" type="video/mp4">',
		);
		expect(html).toContain('poster="/demo.jpg"');
		expect(html).toContain('src="/demo.vtt"');
		expect(html).toContain(
			"media-src 'self' https://github.com https://objects.githubusercontent.com https://release-assets.githubusercontent.com",
		);
	});

	it("serves the poster and captions with their types", async () => {
		expect((await get("/demo.jpg")).headers.get("content-type")).toBe(
			"image/jpeg",
		);
		expect((await get("/demo.vtt")).headers.get("content-type")).toContain(
			"text/vtt",
		);
	});
});

describe("the home page showcase", () => {
	const mk = (handle: string, slug: string) =>
		({
			handle,
			slug,
			kind: "html",
			title: slug,
			description: "",
			dir: "",
		}) as unknown as Space;

	it("leaves out one-click anonymous spaces", () => {
		const out = showcase([
			mk("anon", "rvhja8ayuk"),
			mk("odykyi", "flisk-up"),
			mk("anon", "n8vtrqpn68"),
		]);
		expect(out.map((s) => s.slug)).toEqual(["flisk-up"]);
	});

	it("shows at most nine, newest first as given", () => {
		const many = Array.from({ length: 20 }, (_, i) => mk("odykyi", `p${i}`));
		const out = showcase(many);
		expect(out).toHaveLength(SHOWCASE_MAX);
		expect(SHOWCASE_MAX).toBe(9);
		expect(out[0].slug).toBe("p0");
	});
});

describe("the bar's source link", () => {
	const run =
		"https://github.com/jawah/charset_normalizer/actions/runs/41311328873";
	it("reads only a GitHub Actions run from the Source: trailer", () => {
		expect(originOf(`Update @a/b\n\nSource: ${run}\n`)).toBe(run);
		expect(
			originOf("Update @a/b\n\nSource: https://evil.example/actions/runs/1"),
		).toBeUndefined();
		expect(originOf(`Source: ${run}/../../x`)).toBeUndefined();
		expect(originOf("Update @a/b")).toBeUndefined();
	});
	it("has a share by email link and a private sharing link", () => {
		const html = bar("https://pages.test", spaces[0] as Space);
		expect(html).toContain('href="https://pages.test/share"');
		expect(html).not.toContain("mailto:");
		expect(html).not.toContain("mail.google.com");
		expect(html).toContain(
			"navigator.clipboard.writeText(location.href.split('#')[0])",
		);
		expect(html).toContain("share-only-the-people-you-name");
		expect(html).toContain("data-tip=");
		expect(html).toContain("[data-tip]:hover::after");
	});
	it("opens the publishing run, or the files when there is none", () => {
		const s = { ...(spaces[0] as Space), origin: run };
		expect(bar("https://pages.test", s)).toContain(
			`href="${run}" data-tip="The CI run that published this page">source`,
		);
		expect(bar("https://pages.test", spaces[0] as Space)).toContain(
			"tree/space/sam/gpu-explainer",
		);
	});
});

describe("the way to a person's other pages (docs/adr/0004)", () => {
	const text = (s: Space) =>
		/has published">([^<]*)<\/a>/.exec(bar("https://pages.test", s))?.[1];
	it("counts the other listed pages, and never one that is private", () => {
		const listed = spaces.filter((s) => s.handle === "sam" && !s.unlisted);
		expect(listed.length).toBe(2);
		for (const s of listed) expect(text(s)).toBe("1 more by @sam");
	});
	it("says only the name on a private page, and when there is nothing more", () => {
		const locked = spaces.find((s) => s.locked) as Space;
		expect(locked.more).toBe(2);
		expect(text(locked)).toBe("@sam");
		expect(text({ ...(spaces[0] as Space), more: 0 })).toBe("@sam");
	});
});

describe("bar visibility badge", () => {
	it("says public for a normal page and private for a locked one", () => {
		const pub = bar("https://pages.test", spaces[0] as Space);
		expect(pub).toContain("Public: anyone with the link");
		const locked = spaces.find((s) => s.slug === "for-bob") as Space;
		expect(locked.locked).toBe(true);
		expect(bar("https://pages.test", locked)).toContain(
			"Private: only people with their own link",
		);
	});
});

describe("sitemap sub-pages", () => {
	it("lists a space's <folder>/index.html pages, and never a shared page's", async () => {
		const xml = await (await get("/@sam/sitemap.xml")).text();
		expect(xml).toContain("https://pages.test/@sam/gpu-explainer/part-two/");
		expect(xml).not.toContain("for-bob");
	});
});

describe("shared pages", () => {
	it("open by their link but are in no list, spaces.json or sitemap", async () => {
		const shared = spaces.find((s) => s.slug === "for-bob");
		expect(shared?.unlisted).toBe(true);
		expect((await get("/@sam/for-bob/")).status).toBe(200);
		expect(await (await get("/")).text()).not.toContain("for-bob");
		expect(await (await get("/@sam/")).text()).not.toContain("for-bob");
		expect(await (await get("/spaces.json")).text()).not.toContain("for-bob");
		expect(await (await get("/@sam/sitemap.xml")).text()).not.toContain(
			"for-bob",
		);
	});
});

describe("isSharedShell", () => {
	it("is true for the locked shell and false for a public page that only carries the marker", () => {
		const fixtures = join(import.meta.dir, "fixtures", "spaces", "sam");
		expect(isSharedShell(join(fixtures, "for-bob"), "html")).toBe(true);
		expect(isSharedShell(join(fixtures, "gpu-explainer"), "html")).toBe(false);
	});
});

describe("hidden spaces", () => {
	it("lists the spaces a maintainer hid in src/hidden.json", () => {
		const hidden = JSON.parse(
			readFileSync(join(import.meta.dir, "..", "src", "hidden.json"), "utf8"),
		);
		expect(hidden).toContain("kburym/flisk-candidate-test");
	});
});

describe("home page previews", () => {
	it("renders no live space iframes on a list page", async () => {
		const html = await (await get("/")).text();
		expect(html).not.toContain("<iframe");
	});

	it("gives every card a cover with its own title and colour, not one shared picture", async () => {
		const html = await (await get("/@sam/")).text();
		const covers = [
			...html.matchAll(
				/<div class="view cover" style="--h:(\d+)" aria-hidden="true"><i dir="auto">([^<]*)<\/i>/g,
			),
		];
		expect(covers.map((m) => m[2])).toContain("Launch notes");
		expect(covers).toHaveLength(html.split('<a class="card"').length - 1);
		expect(new Set(covers.map((m) => m[1])).size).toBeGreaterThan(1);
		expect(html).not.toContain('<img src="/demo.jpg"');
	});
});

describe("anonymous pages", () => {
	const root = mkdtempSync(join(tmpdir(), "anon-"));
	for (const [handle, slug] of [
		["anon", "abcdefghjk"],
		["sam", "notes"],
	]) {
		mkdirSync(join(root, handle, slug), { recursive: true });
		writeFileSync(
			join(root, handle, slug, "index.md"),
			`# Page ${slug}\n\nHello.`,
		);
	}
	const site = createApp({
		spaces: readSpaces(root),
		publicUrl: "https://pages.test",
	});

	it("open by their link, with a bar that links to no list", async () => {
		const res = await site.request("/@anon/abcdefghjk/");
		expect(res.status).toBe(200);
		const html = await res.text();
		expect(html).toContain("report</a>");
		expect(html).not.toContain('href="https://pages.test/@anon/"');
	});

	for (const list of [
		"/",
		"/spaces.json",
		"/llms.txt",
		"/sitemap.xml",
		"/sitemap-site.xml",
	])
		it(`are not in ${list}`, async () => {
			const text = await (await site.request(list)).text();
			expect(text).not.toContain("abcdefghjk");
			expect(text).not.toContain("/@anon/");
			if (list !== "/") expect(text).toContain("@sam/");
		});

	it("have no page or sitemap that lists them all", async () => {
		for (const path of ["/@anon/", "/hi/@anon/", "/@anon/sitemap.xml"])
			expect((await site.request(path)).status).toBe(404);
	});
});
