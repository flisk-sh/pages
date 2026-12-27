import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { createApp } from "../src/app";
import {
	COPY,
	DETECT,
	DETECT_HASH,
	LANG_NAME,
	LANGS,
	langPath,
} from "../src/i18n";
import { PICK_JS, SHORT } from "../src/pages";
import { readSpaces } from "../src/spaces";

const spaces = readSpaces(join(import.meta.dir, "fixtures", "spaces"), {
	"sam/gpu-explainer": {
		sha: "a1",
		updated: "2026-10-27T10:00:00Z",
		versions: 3,
	},
	"sam/notes": { sha: "b2", updated: "2026-10-26T10:00:00Z", versions: 1 },
});
const app = createApp({
	publicUrl: "https://tool.test/",
	builtAt: new Date("2026-10-28"),
	spaces,
});
const page = async (path: string) => (await app.request(path)).text();
const DEVANAGARI = /[ऀ-ॿ]/;

/** Every string in a value, with the path to it; functions are called with markers so their text counts too. */
function strings(value: unknown, at = ""): [string, string][] {
	if (typeof value === "string") return [[at, value]];
	if (typeof value === "function")
		return strings(
			(value as (...a: unknown[]) => unknown)("X", "X", "X", "X", "X"),
			at,
		);
	if (Array.isArray(value))
		return value.flatMap((v, i) => strings(v, `${at}[${i}]`));
	if (value && typeof value === "object")
		return Object.entries(value).flatMap(([k, v]) => strings(v, `${at}.${k}`));
	return [];
}
const shape = (value: unknown, at = ""): string[] => {
	if (typeof value === "function") return [`${at}()`];
	if (Array.isArray(value))
		return [
			`${at}[${value.length}]`,
			...value.flatMap((v, i) => shape(v, `${at}[${i}]`)),
		];
	if (value && typeof value === "object")
		return Object.entries(value).flatMap(([k, v]) => shape(v, `${at}.${k}`));
	return [at];
};

describe("the copy", () => {
	it("has every string in every language", () => {
		for (const lang of LANGS) expect(shape(COPY[lang])).toEqual(shape(COPY.en));
		for (const lang of LANGS)
			for (const [at, text] of strings(COPY[lang]))
				expect(text.trim(), `${lang}${at}`).not.toBe("");
	});

	it("has a real translation: the same keys, but not the English text", () => {
		// Names, commands and loanwords that stay as they are in every language.
		const same = new Set([".videoTrackLabel"]);
		const en = new Map(strings(COPY.en));
		for (const [at, text] of strings(COPY.hi)) {
			if (same.has(at)) continue;
			expect(text, `hi${at}`).not.toBe(en.get(at));
		}
	});

	it("writes Hindi in Devanagari, with its descriptions at a length search shows whole", () => {
		for (const [at, text] of strings(COPY.hi)) {
			if (/^\.(videoTrackLabel)$/.test(at)) continue;
			expect(DEVANAGARI.test(text), `hi${at}: ${text}`).toBe(true);
		}
		expect(COPY.hi.description.length).toBeLessThanOrEqual(200);
		expect(COPY.hi.faq).toHaveLength(COPY.en.faq.length);
	});

	it("keeps the brand and the commands in every language's FAQ", () => {
		for (const lang of LANGS) {
			const all = COPY[lang].faq.map((f) => f.a).join(" ");
			expect(all).toContain("claude plugin install pages@flisk-pages");
			expect(all).toContain("node bin/pages.mjs publish ./folder --slug name");
			expect(all).toContain("pages.flisk.si/@you/name");
		}
	});
});

/** Runs the inline script with a fake browser and says where it sent the reader, and what it wrote. */
function run(opts: {
	languages?: string[];
	search?: string;
	cookie?: string;
	hash?: string;
	to?: string;
}) {
	let moved: string | undefined;
	const written: string[] = [];
	const location = {
		search: opts.search ?? "",
		hash: opts.hash ?? "",
		replace: (u: string) => {
			moved = u;
		},
	};
	const document = {
		querySelector: () => ({ href: `https://tool.test${opts.to ?? "/hi/"}` }),
		get cookie() {
			return opts.cookie ?? "";
		},
		set cookie(v: string) {
			written.push(v);
		},
	};
	new Function("URL", "location", "navigator", "document", DETECT)(
		URL,
		location,
		{ languages: opts.languages ?? ["en"] },
		document,
	);
	expect(written).toEqual([]);
	return moved;
}

describe("which language a reader gets on an English page", () => {
	const about = "/hi/about";
	it("opens the home page in the first language of the browser that the site has", () => {
		expect(run({ languages: ["hi-IN", "en"] })).toBe("/hi/");
		expect(run({ languages: ["de", "hi"], hash: "#how" })).toBe("/hi/#how");
		expect(run({ languages: ["en-US", "hi"] })).toBeUndefined();
		expect(run({ languages: ["de"] })).toBeUndefined();
		expect(run({ languages: [] })).toBeUndefined();
	});

	it("leaves any other address alone when nothing was chosen", () => {
		expect(run({ languages: ["hi"], to: about })).toBeUndefined();
	});

	it("follows the language chosen on any flisk.si site, on every page", () => {
		expect(run({ cookie: "a=1; flisk_lang=hi; b=2", to: about })).toBe(about);
		expect(run({ languages: ["hi"], cookie: "flisk_lang=en" })).toBeUndefined();
		// Ukrainian was chosen elsewhere and Pages has none: the browser decides.
		expect(run({ languages: ["hi"], cookie: "flisk_lang=uk" })).toBe("/hi/");
		// An older cookie of one site comes before the shared one.
		expect(run({ cookie: "flisk_lang=en; flisk_lang=hi" })).toBe("/hi/");
		expect(run({ cookie: "my_flisk_lang=hi", to: about })).toBeUndefined();
	});

	it("?lang= in the address comes before both, and is not kept", () => {
		expect(
			run({ languages: ["hi"], cookie: "flisk_lang=hi", search: "?lang=en" }),
		).toBeUndefined();
		expect(run({ search: "?lang=hi", to: about })).toBe(`${about}?lang=hi`);
	});
});

describe("the Hindi pages", () => {
	it.each(["/hi/", "/hi/about", "/hi/share", "/hi/@sam/"])(
		"%s is Hindi, indexable and linked to English",
		async (path) => {
			const res = await app.request(path);
			expect(res.status).toBe(200);
			const html = await res.text();
			expect(html).toContain('<html lang="hi">');
			expect(html).toContain('<meta property="og:locale" content="hi_IN">');
			expect(html).toContain(
				`<link rel="canonical" href="https://tool.test${path}">`,
			);
			const en = path.replace(/^\/hi\/?/, "/");
			expect(html).toContain(
				`<link rel="alternate" hreflang="hi" href="https://tool.test${path}">`,
			);
			expect(html).toContain(
				`<link rel="alternate" hreflang="en" href="https://tool.test${en}">`,
			);
			expect(html).toContain(
				`<link rel="alternate" hreflang="x-default" href="https://tool.test${en}">`,
			);
			expect(html).toMatch(/<title>[^<]*[ऀ-ॿ]/);
			expect(html).toMatch(/<meta name="description" content="[^"]*[ऀ-ॿ]/);
			expect(html).toContain("Noto Sans Devanagari");
			expect(html.match(/<h1[ >]/g)).toHaveLength(1);
			// No script of its own and no language redirect: a Hindi page stays where it is.
			expect(html).not.toContain(DETECT);
			expect(html).not.toContain(DETECT_HASH);
			expect(html).toContain('hreflang="en" lang="en"><span>English</span>');
		},
	);

	it("the English row of the header picker names English in the address", async () => {
		const html = await page("/hi/about");
		expect(html).toContain(
			'<a href="/about?lang=en" hreflang="en" lang="en"><span>English</span>',
		);
		expect(html).toContain(
			'<a href="/hi/about" hreflang="hi" lang="hi" aria-current="true"><span>हिन्दी</span>',
		);
	});

	it("keeps every link inside Hindi, and the commands in English", async () => {
		const html = await page("/hi/");
		expect(html).toContain('href="/hi/about"');
		expect(html).toContain('href="#spaces"');
		expect(await page("/hi/about")).toContain('href="/hi/#spaces"');
		expect(html).toContain("claude plugin install pages@flisk-pages");
		expect(html).toContain("publish ./my-page to pages");
		expect(html).toContain("pages.flisk.si");
		expect(html).toContain("<span>एक कमांड उसे लिंक बना देती है।</span>");
	});

	it("shows a publisher's space exactly as written, never translated", async () => {
		const html = await page("/hi/");
		expect(html).toContain("How GPUs work");
		expect(await page("/hi/@sam/")).toContain("gpu-explainer");
		expect((await app.request("/hi")).status).toBe(301);
	});

	it("marks up the FAQ in Hindi for search", async () => {
		const html = await page("/hi/about");
		expect(html).toContain('"inLanguage":"hi"');
		expect(html).toContain("मैं पेज कैसे प्रकाशित करूँ?");
	});

	it("puts the words of the share script in the page, so the Hindi page is Hindi after the click", async () => {
		const html = await page("/hi/share");
		expect(html).toContain(`data-need="${COPY.hi.shareJs.need}"`);
		expect(html).toContain("script-src 'self' https://flisk.si");
		expect(await page("/share")).toContain(
			'data-need="Choose a .html file or paste its HTML first."',
		);
	});
});

describe("the English pages", () => {
	it("are unchanged in language and carry the picker, allowed by its hash", async () => {
		const html = await page("/");
		expect(html).toContain('<html lang="en">');
		expect(html).toContain(`<script>${DETECT}</script>`);
		const hash = createHash("sha256").update(DETECT).digest("base64");
		expect(html).toContain(`script-src 'sha256-${hash}' https://flisk.si`);
		expect(html).toContain(
			'<link rel="alternate" hreflang="hi" href="https://tool.test/hi/">',
		);
		expect(html).toContain(
			'<link rel="alternate" hreflang="x-default" href="https://tool.test/">',
		);
		expect(html).toContain(
			'<a href="/hi/" hreflang="hi" lang="hi"><span>हिन्दी</span>',
		);
	});

	it("the only inline scripts are DETECT and the picker's Escape script, both allowed by hash", async () => {
		const pickHash = `'sha256-${createHash("sha256").update(PICK_JS).digest("base64")}'`;
		for (const path of ["/", "/about", "/share", "/@sam/"]) {
			const html = await page(path);
			const inline = [
				...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*ld\+json)[^>]*>/g),
			].map((m) => m[0]);
			expect(inline, path).toEqual(["<script>", "<script>"]);
			expect(html, path).toContain(pickHash);
		}
		expect(await page("/hi/about")).toContain(pickHash);
	});
});

describe("the header language picker", () => {
	const picker = async (path: string) =>
		(await page(path)).match(
			/<details class="lang">[\s\S]*?<\/details>/,
		)?.[0] ?? "";

	it("sits in the page footer next to the links, and there is no second bar above the content", async () => {
		const html = await page("/");
		expect(html).not.toContain('<header class="top">');
		const footer = html.match(/<footer>[\s\S]*?<\/footer>/)?.[0] ?? "";
		expect(footer).toContain('<details class="lang">');
		expect(
			footer.indexOf('<a href="https://github.com/flisk-sh/pages">GitHub</a>'),
		).toBeLessThan(footer.indexOf('<details class="lang">'));
		expect(html).not.toContain('class="langs"');
		expect(html.match(/<details class="lang">/g)).toHaveLength(1);
	});

	it("lists exactly the languages the site serves, English first, in their own names", async () => {
		const rows = [
			...(await picker("/")).matchAll(
				/<a href="([^"]*)" hreflang="([^"]+)" lang="([^"]+)"[^>]*><span>([^<]+)<\/span>/g,
			),
		].map((m) => [m[2], m[3], m[4]]);
		expect(rows).toEqual(LANGS.map((l) => [l, l, LANG_NAME[l]]));
		expect(LANGS[0]).toBe("en");
	});

	it("marks the current language with a check and aria-current, on Hindi pages too", async () => {
		const en = await picker("/about");
		expect(en).toContain(
			'<a href="/about" hreflang="en" lang="en" aria-current="true">',
		);
		expect(en).toContain('<a href="/hi/about" hreflang="hi" lang="hi">');
		expect(en).toContain(`<span lang="en">${SHORT.en}</span>`);
		expect(en).toContain('aria-label="Language"');
		const hi = await picker("/hi/about");
		expect(hi).toContain(
			'<a href="/hi/about" hreflang="hi" lang="hi" aria-current="true">',
		);
		expect(hi).toContain(`<span lang="hi">${SHORT.hi}</span>`);
		// The summary's name is the literal "Language" on every page, never translated.
		expect(hi).toContain('aria-label="Language"');
		expect(hi).not.toContain("भाषा");
		expect(hi).toContain(
			'<a href="/about?lang=en" hreflang="en" lang="en"><span>',
		);
		expect(hi).not.toContain('hreflang="en" lang="en" aria-current');
	});

	it("keeps a clicked language for every flisk.si site, and no other click", () => {
		const clicks: Array<(e: unknown) => void> = [];
		const written: string[] = [];
		const document = {
			querySelector: () => ({ open: false, addEventListener: () => {} }),
			addEventListener: (_: string, f: (e: unknown) => void) => {
				clicks.push(f);
			},
			set cookie(v: string) {
				written.push(v);
			},
		};
		new Function("document", "location", PICK_JS)(document, {
			hostname: "pages.flisk.si",
			protocol: "https:",
		});
		const click = (row: unknown) => {
			for (const f of clicks) f({ target: { closest: () => row } });
		};
		click(null);
		expect(written).toEqual([]);
		click({ getAttribute: () => "hi" });
		expect(written).toEqual([
			"flisk_lang=; Path=/; Max-Age=0",
			"flisk_lang=hi; Path=/; Max-Age=31536000; SameSite=Lax; Domain=.flisk.si; Secure",
		]);
	});

	it("a Hindi page never moves the reader or reads the browser's language", async () => {
		const html = await page("/hi/about");
		expect(html).not.toContain("navigator");
		expect(PICK_JS).not.toContain("navigator");
		expect(PICK_JS).not.toContain("location.replace");
		expect(await picker("/")).not.toContain("navigator");
	});

	it("shows no chevron: the summary is the globe and the label only", async () => {
		for (const path of ["/", "/about", "/hi/about"]) {
			const summary =
				(await picker(path)).match(/<summary[\s\S]*?<\/summary>/)?.[0] ?? "";
			expect(summary, path).not.toBe("");
			expect(summary.match(/<svg[\s\S]*?<\/svg>/g), path).toHaveLength(1);
			expect(summary, path).not.toMatch(/chevron|caret|[▾▼⌄˅]/i);
			const inner = summary
				.replace(/^<summary[^>]*>/, "")
				.replace(/<\/summary>$/, "")
				.replace(/<svg[\s\S]*?<\/svg>/, "");
			expect(inner, path).toMatch(/^<span lang="[a-z]+">[A-Z]{2}<\/span>$/);
		}
		const html = await page("/");
		expect(html).not.toMatch(/\.lang summary::(after|before)/);
		expect(html).not.toMatch(/lang-menu-(chevron|caret)|\.ck-chevron/);
	});

	it("has the Escape and outside-click handling", () => {
		expect(PICK_JS).toContain('e.key==="Escape"');
		expect(PICK_JS).toContain("d.contains(e.target)");
	});

	it("keeps the pill whole at every width and opens its menu upwards from the footer", async () => {
		const html = await page("/");
		const css = html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? "";
		expect(css).toMatch(
			/\.lang summary\{[^}]*white-space:nowrap;flex-shrink:0\}/,
		);
		expect(css).toMatch(/\.lang-menu\{[^}]*bottom:calc\(100% \+ 8px\)/);
		expect(css).not.toContain(".brand span{display:none}");
	});
});

describe("the sitemap and the files for crawlers", () => {
	it("lists every language with its alternates", async () => {
		const xml = await page("/sitemap-site.xml");
		for (const loc of ["/hi/", "/hi/about", "/hi/@sam/"])
			expect(xml).toContain(`<loc>https://tool.test${loc}</loc>`);
		expect(xml).toContain(
			'<xhtml:link rel="alternate" hreflang="hi" href="https://tool.test/hi/about"/>',
		);
		expect(xml).toContain(
			'<xhtml:link rel="alternate" hreflang="en" href="https://tool.test/about"/>',
		);
		expect(xml).toContain(
			'<xhtml:link rel="alternate" hreflang="x-default" href="https://tool.test/about"/>',
		);
		expect(await page("/@sam/sitemap.xml")).toContain(
			"<loc>https://tool.test/hi/@sam/</loc>",
		);
	});

	it("leaves what is for machines and for publishers in English", async () => {
		expect(DEVANAGARI.test(await page("/llms.txt"))).toBe(false);
		expect(DEVANAGARI.test(await page("/spaces.json"))).toBe(false);
		// One 404.html serves every address, so it is English (only the language links are in Hindi).
		expect(await page("/404.html")).toContain("Page not found");
		expect(langPath("hi", "about")).toBe("hi/about");
		expect(langPath("en", "about")).toBe("about");
	});
});

describe("the rule about advertising", () => {
	it.each([...LANGS])("is on the about page in %s", async (lang) => {
		expect(await page(langPath(lang, "about"))).toContain(
			COPY[lang].rulesContent,
		);
	});
});
