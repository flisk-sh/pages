// Written by GEL (flisk-sh/gel ADR 0130). A visitor can type as soon as the page opens.

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// pages that are there for one box: paste a link, search, ask
const PAGES: string[] = ["../static/seal.js"];
const read = (file: string) =>
	readFileSync(join(import.meta.dirname, file), "utf8");

test("the main box has the cursor when the page opens", () => {
	expect(PAGES.filter((file) => !/\sautofocus[\s>]/.test(read(file)))).toEqual(
		[],
	);
});
