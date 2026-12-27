// Routes. The same app is the local preview (`flisk up`, `bun run dev`) and the static site: scripts/build.ts asks
// it for every page and writes the answers to files for GitHub Pages. Spaces are /@<handle>/<slug>/…, served from
// the folders the build gathered from their branches.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { Hono } from "hono";
import { ASSETS } from "./assets.generated";
import { LANGS, type Lang, langPath } from "./i18n";
import { privacyPage, reportPage } from "./legal";
import {
	aboutPage,
	DEMO,
	handlePage,
	homePage,
	notFoundPage,
	SHOT_FILES,
	sharePage,
	spacesJson,
} from "./pages";
import {
	ICONS,
	llmsTxt,
	robotsTxt,
	securityTxt,
	sitemapIndexXml,
	sitemapXml,
	webManifest,
} from "./seo";
import {
	markdownPage,
	preparePage,
	type Space,
	spacePath,
	subPages,
} from "./spaces";

export interface AppOptions {
	/** The address people use, ending in a slash. Without it, each request's own address. */
	publicUrl?: string;
	/** The spaces to serve, from readSpaces(). */
	spaces?: Space[];
	/** The date sitemap.xml gives as lastmod for the site's own pages: when this build started. */
	builtAt?: Date;
}

/** The demo video and its poster and captions (see DEMO in pages.ts). */
export const STATIC = join(import.meta.dir, "..", "static");

/** The Share page's script: the sealing code and the page code as one module, plus its SHA-384 for the page to pin. */
const shareBundle = (() => {
	const seal = readFileSync(join(STATIC, "seal.js"), "utf8");
	const page = readFileSync(join(STATIC, "share.js"), "utf8").replace(
		/^import .*\n/m,
		"",
	);
	const body = `${seal}\n${page}`;
	const digest = createHash("sha384").update(body).digest("base64");
	// The file name carries the hash, so a cached old copy can never be served for the new page.
	const path = `/share-${createHash("sha256").update(body).digest("hex").slice(0, 12)}.js`;
	return { body, path, integrity: `sha384-${digest}` };
})();
export const SHARE_JS_PATH = shareBundle.path;

export const TYPES: Record<string, string> = {
	".html": "text/html; charset=utf-8",
	".htm": "text/html; charset=utf-8",
	".md": "text/markdown; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".mjs": "text/javascript; charset=utf-8",
	".json": "application/json",
	".csv": "text/csv; charset=utf-8",
	".tsv": "text/tab-separated-values; charset=utf-8",
	".txt": "text/plain; charset=utf-8",
	".xml": "application/xml",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".gif": "image/gif",
	".webp": "image/webp",
	".avif": "image/avif",
	".ico": "image/x-icon",
	".woff": "font/woff",
	".woff2": "font/woff2",
	".mp3": "audio/mpeg",
	".mp4": "video/mp4",
	".webm": "video/webm",
	".pdf": "application/pdf",
};

/** The icons and the social card from assets.generated.ts, decoded once. tests/seo.test.ts fails on a missing one. */
function loadAssets(): Map<string, { body: Uint8Array; type: string }> {
	const files = new Map<string, { body: Uint8Array; type: string }>();
	for (const name of Object.values(ICONS)) {
		const asset = ASSETS[name];
		if (asset)
			files.set(name, {
				body: Buffer.from(asset.base64, "base64"),
				type: asset.type,
			});
	}
	return files;
}

/** Every handle with its spaces, in the order readSpaces() gave them (newest first). */
export function byHandle(spaces: Space[]): Map<string, Space[]> {
	const out = new Map<string, Space[]>();
	for (const s of spaces) out.set(s.handle, [...(out.get(s.handle) ?? []), s]);
	return out;
}

/** The same page in every language, for the sitemap's hreflang alternates. */
const alt = (rel: string) =>
	Object.fromEntries(LANGS.map((l) => [l, langPath(l, rel)]));

export const SECURITY_HEADERS: Record<string, string> = {
	"X-Content-Type-Options": "nosniff",
	"Referrer-Policy": "strict-origin-when-cross-origin",
	"Strict-Transport-Security": "max-age=31536000; includeSubDomains",
};

export function createApp(options: AppOptions = {}) {
	const served = options.spaces ?? [];
	// Shared and anonymous pages open by their link but are never listed: not on a home page, a handle, spaces.json,
	// llms.txt or the sitemaps.
	const spaces = served.filter((s) => !s.unlisted);
	const handles = byHandle(spaces);
	const servedBy = byHandle(served);
	const lastmod = (options.builtAt ?? new Date()).toISOString().slice(0, 10);
	const files = loadAssets();
	const app = new Hono();

	app.use("*", async (c, next) => {
		await next();
		for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
			if (!c.res.headers.has(key)) {
				c.res.headers.set(key, value);
			}
		}
	});

	const baseOf = (c: {
		req: { url: string; header: (name: string) => string | undefined };
	}) => {
		if (options.publicUrl) return options.publicUrl.replace(/\/$/, "");
		const prefix = c.req.header("x-forwarded-prefix") ?? "";
		const url = new URL(c.req.url);
		const proto =
			c.req.header("x-forwarded-proto") ?? url.protocol.replace(":", "");
		const host = c.req.header("x-forwarded-host") ?? url.host;
		return `${proto}://${host}${/^(\/[\w.-]+)+$/.test(prefix) ? prefix : ""}`;
	};

	app.get("/health", (c) =>
		c.json({ status: "ok", service: "pages", spaces: spaces.length }),
	);
	app.get("/ready", (c) => c.json({ ready: true }));

	// The site's own pages
	app.get("/", (c) => c.html(homePage(baseOf(c), spaces)));
	// Every other language is the same pages under its code: /hi/, /hi/about, /hi/share, /hi/@handle/.
	// English is the default and is not repeated under /en/.
	for (const lang of LANGS.filter((l) => l !== "en") as Lang[]) {
		app.get(`/${lang}`, (c) => c.redirect(`/${lang}/`, 301));
		app.get(`/${lang}/`, (c) =>
			c.html(homePage(baseOf(c), spaces, undefined, lang)),
		);
		app.get(`/${lang}/about`, (c) => c.html(aboutPage(baseOf(c), lang)));
		app.get(`/${lang}/share`, (c) =>
			c.html(
				sharePage(baseOf(c), shareBundle.integrity, shareBundle.path, lang),
			),
		);
		app.get(`/${lang}/:at{@[a-z0-9-]+}/`, (c) => {
			const list = handles.get(c.req.param("at").slice(1));
			return list
				? c.html(handlePage(baseOf(c), list[0].handle, list, undefined, lang))
				: c.html(notFoundPage(baseOf(c)), 404);
		});
	}
	app.get("/about", (c) => c.html(aboutPage(baseOf(c))));
	app.get("/report", (c) =>
		c.html(reportPage(baseOf(c), c.req.query("space") ?? "")),
	);
	app.get("/privacy", (c) => c.html(privacyPage()));
	app.get("/share", (c) =>
		c.html(sharePage(baseOf(c), shareBundle.integrity, shareBundle.path)),
	);
	// The share page's two scripts, from static/ (served with the same policy as the rest of the site)
	// One file for the page's script, with the sealing code inside, so one hash covers everything it runs.
	app.get(shareBundle.path, (c) =>
		c.body(shareBundle.body, 200, {
			"content-type": "text/javascript; charset=utf-8",
			"cache-control": "public, max-age=604800",
		}),
	);
	app.get("/seal.js", (c) =>
		c.body(readFileSync(join(STATIC, "seal.js")), 200, {
			"content-type": "text/javascript; charset=utf-8",
			"cache-control": "public, max-age=604800",
		}),
	);
	app.get("/404.html", (c) => c.html(notFoundPage(baseOf(c)), 404));
	app.get("/spaces.json", (c) =>
		c.body(spacesJson(baseOf(c), spaces), 200, {
			"content-type": "application/json",
		}),
	);

	const xml = (body: string) =>
		new Response(body, {
			headers: { "content-type": "application/xml; charset=utf-8" },
		});
	// /sitemap.xml is an index: the site's own pages, then one sitemap per publisher at /@handle/sitemap.xml.
	app.get("/sitemap.xml", (c) =>
		xml(
			sitemapIndexXml(
				baseOf(c),
				[
					"sitemap-site.xml",
					...[...handles.keys()]
						.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
						.map((h) => `@${h}/sitemap.xml`),
				],
				lastmod,
			),
		),
	);
	app.get("/sitemap-site.xml", (c) =>
		xml(
			sitemapXml(baseOf(c), [
				...LANGS.flatMap((l) => [
					{ path: langPath(l, ""), lastmod, alt: alt("") },
					{ path: langPath(l, "about"), lastmod, alt: alt("about") },
				]),
				...[...handles].flatMap(([h, list]) =>
					LANGS.map((l) => ({
						path: langPath(l, `@${h}/`),
						lastmod: list[0].updated.slice(0, 10),
						alt: alt(`@${h}/`),
					})),
				),
			]),
		),
	);
	app.get("/:at{@[a-z0-9-]+}/sitemap.xml", (c) => {
		const h = c.req.param("at").slice(1);
		const list = handles.get(h);
		if (!list) return c.html(notFoundPage(baseOf(c)), 404);
		return xml(
			sitemapXml(baseOf(c), [
				...LANGS.map((l) => ({
					path: langPath(l, `@${h}/`),
					lastmod: list[0].updated.slice(0, 10),
					alt: alt(`@${h}/`),
				})),
				...list.flatMap((s) => [
					{ path: spacePath(s), lastmod: s.updated.slice(0, 10) },
					...subPages(s).map((p) => ({
						path: spacePath(s) + p,
						lastmod: s.updated.slice(0, 10),
					})),
				]),
			]),
		);
	});
	// A publisher's spaces, and the spaces themselves
	app.get("/:at{@[a-z0-9-]+}", (c) => {
		const handle = c.req.param("at").slice(1);
		return /^[a-z0-9-]+$/.test(handle)
			? c.redirect(`/@${handle}/`, 301)
			: c.html(notFoundPage(baseOf(c)), 404);
	});
	app.get("/:at{@[a-z0-9-]+}/", (c) => {
		const list = handles.get(c.req.param("at").slice(1));
		return list
			? c.html(handlePage(baseOf(c), list[0].handle, list))
			: c.html(notFoundPage(baseOf(c)), 404);
	});
	app.get("/:at{@[a-z0-9-]+}/:slug/*", (c) => {
		const handle = c.req.param("at").slice(1);
		const s = servedBy.get(handle)?.find((x) => x.slug === c.req.param("slug"));
		if (!s) return c.html(notFoundPage(baseOf(c)), 404);
		const prefix = `/${spacePath(s)}`;
		if (!c.req.path.startsWith(prefix)) return c.redirect(prefix, 301);
		let rel: string;
		try {
			rel = decodeURIComponent(c.req.path.slice(prefix.length)) || "index.html";
		} catch {
			return c.html(notFoundPage(baseOf(c)), 404);
		}
		if (rel.endsWith("/")) rel += "index.html";
		if (rel.includes("\0")) return c.html(notFoundPage(baseOf(c)), 404);
		const root = resolve(s.dir);
		const file = resolve(root, rel);
		const inside = relative(root, file);
		if (!file.startsWith(root + sep))
			return c.html(notFoundPage(baseOf(c)), 404);
		const base = baseOf(c);
		if (rel === "index.html" && s.kind === "md")
			return c.html(
				markdownPage(readFileSync(join(s.dir, "index.md"), "utf8"), base, s),
			);
		if (
			inside === ".." ||
			inside.startsWith(`..${sep}`) ||
			isAbsolute(inside) ||
			!existsSync(file) ||
			!statSync(file).isFile()
		)
			return c.html(notFoundPage(base), 404);
		const ext = extname(file).toLowerCase();
		if (ext === ".html" || ext === ".htm")
			return c.html(preparePage(readFileSync(file, "utf8"), base, s, rel));
		return c.body(readFileSync(file), 200, {
			"content-type": TYPES[ext] ?? "application/octet-stream",
		});
	});

	// For search, link previews and AI answers
	app.get("/robots.txt", (c) => c.text(robotsTxt(baseOf(c))));
	app.get("/llms.txt", (c) =>
		c.text(
			llmsTxt(baseOf(c), [
				{
					name: "About and FAQ",
					path: "about",
					note: "how publishing works and what a space may contain",
				},
				{
					name: "All spaces as JSON",
					path: "spaces.json",
					note: "every space with its title, publisher and source",
				},
				...spaces.slice(0, 200).map((s) => ({
					name: s.title,
					path: spacePath(s),
					note: `by @${s.handle}${s.description ? `: ${s.description}` : ""}`,
				})),
			]),
		),
	);
	app.get("/site.webmanifest", (c) =>
		c.body(webManifest(baseOf(c)), 200, {
			"content-type": "application/manifest+json",
		}),
	);
	app.get("/.well-known/security.txt", (c) => c.text(securityTxt(baseOf(c))));
	for (const [name, file] of files)
		app.get(`/${name}`, (c) =>
			c.body(file.body as Uint8Array<ArrayBuffer>, 200, {
				"content-type": file.type,
				"cache-control": "public, max-age=604800",
			}),
		);

	// The demo video, its poster and captions, and the screenshots of real spaces on the home page, from static/
	for (const name of [...Object.values(DEMO), ...SHOT_FILES])
		app.get(`/${name}`, (c) => {
			const file = join(STATIC, name);
			if (!existsSync(file)) return c.html(notFoundPage(baseOf(c)), 404);
			return c.body(readFileSync(file), 200, {
				"content-type": name.endsWith(".vtt")
					? "text/vtt; charset=utf-8"
					: (TYPES[extname(name)] ?? "application/octet-stream"),
				"cache-control": "public, max-age=604800",
			});
		});

	// API callers get a short JSON error (as on the jobs board); browsers keep the HTML 404 page.
	app.notFound((c) => {
		if (c.req.path.startsWith("/api/"))
			return c.json({ error: "not found", hint: "No such API route." }, 404);
		return c.html(notFoundPage(baseOf(c)), 404);
	});
	return app;
}
