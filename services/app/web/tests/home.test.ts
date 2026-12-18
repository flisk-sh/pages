import { describe, expect, it } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createApp, STATIC } from "../src/app";
import { homePage, SHOT_FILES, SHOTS } from "../src/pages";
import type { Space } from "../src/spaces";

const space = (handle: string, slug: string, title: string): Space => ({
	handle,
	slug,
	title,
	description: `About ${title}`,
	dir: "/nowhere",
	kind: "html",
	unlisted: false,
	locked: false,
	sha: "a1",
	updated: "2026-12-01T10:00:00Z",
	versions: 2,
});
const now = new Date("2026-12-02T10:00:00Z");
const listed = [
	...SHOTS.map((x) => space(x.handle, x.slug, `Title of ${x.slug}`)),
	space("sam", "notes", "Notes"),
];
const home = (spaces = listed, lang?: "en" | "hi") =>
	homePage("https://tool.test", spaces, now, lang);

describe("the home page", () => {
	it("has one bar above the content: the shared Flisk bar, not a second header", () => {
		const html = home();
		expect(html).not.toContain("<header");
		expect(html).toContain("https://flisk.si/assets/bar.js");
		expect(html).toContain("https://flisk.si/assets/footer.js");
	});

	it("keeps the promise as the one headline, in two lines, without a chip or ticks", () => {
		const html = home();
		const h1 = html.match(/<h1>([\s\S]*?)<\/h1>/)?.[1] ?? "";
		expect(h1.match(/<span>/g)).toHaveLength(2);
		expect(h1).toContain("Your agent builds a page.");
		expect(h1).toContain("One command makes it a link.");
		expect(html).not.toContain('class="pill"');
		expect(html).not.toContain('class="facts"');
		expect(html).not.toContain("<em>");
	});

	it("shows real spaces as pictures, with no live frame, and links each one", () => {
		const html = home();
		expect(html).not.toContain("<iframe");
		for (const x of SHOTS) {
			expect(html).toContain(`href="/@${x.handle}/${x.slug}/"`);
			expect(html).toContain(`/${x.file}`);
		}
		expect(html).toContain('class="win mac"');
		expect(html).toContain("publish ./devex-radar to pages");
		expect(html.match(/class="tile"/g)).toHaveLength(SHOTS.length - 1);
	});

	it("ships every screenshot it points at, small enough to load fast", () => {
		for (const name of SHOT_FILES) {
			const file = join(STATIC, name);
			expect(existsSync(file), name).toBe(true);
			expect(Bun.file(file).size, name).toBeLessThan(300_000);
		}
	});

	it("serves the screenshots as images", async () => {
		const app = createApp({ publicUrl: "https://tool.test/", spaces: listed });
		for (const name of SHOT_FILES) {
			const res = await app.request(`/${name}`);
			expect(res.status, name).toBe(200);
			expect(res.headers.get("content-type")).toBe("image/jpeg");
		}
	});

	it("still works when the pictured spaces are not in the build", () => {
		const html = home([space("sam", "notes", "Notes")]);
		expect(html).toContain('class="win mac"');
		expect(html).toContain("publish ./my-page to pages");
		expect(html).toContain("@you/name");
		expect(html).toContain('href="/@sam/notes/"');
		expect(home([])).toContain("No spaces yet");
	});

	it("counts the pages that are listed, says nothing it cannot back, and keeps the anchors", () => {
		const html = home();
		expect(html).toContain(`${listed.length} pages published`);
		for (const id of ["spaces", "how", "install"])
			expect(html).toContain(`id="${id}"`);
		expect(html).not.toContain("—");
	});

	it("moves nothing when Reduce motion is on: the start states live inside the motion query", () => {
		const css = home().match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? "";
		const motion = css.match(
			/@media \(prefers-reduced-motion:no-preference\)\{([\s\S]*?)\n\}/,
		)?.[1];
		expect(motion).toContain("animation:type");
		expect(motion).toContain("animation:develop");
		expect(css.replace(motion ?? "", "")).not.toMatch(/\{[^}]*animation:type/);
	});

	it("is the same page in Hindi", () => {
		const html = home(listed, "hi");
		expect(html).toContain('<html lang="hi">');
		expect(html).toContain("एक कमांड उसे लिंक बना देती है।");
		expect(html).toContain(`${listed.length} पेज प्रकाशित`);
	});
});
