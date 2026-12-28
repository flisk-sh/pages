// The deploy checks the live front page (flisk-sh/.github deploy-worker.yml). It must expect what the Worker answers,
// or every deploy is red.
import { expect, it } from "bun:test";
import { handle } from "../src/worker.js";

it("the deploy expects the status the front page answers", async () => {
	const workflow = await Bun.file(new URL("../../../../.github/workflows/deploy-workers.yml", import.meta.url)).text();
	const expected = Number(/url: https:\/\/publish\.flisk\.si\s[\s\S]*?checks: '\/ (\d{3})'/.exec(workflow)?.[1]);
	const res = await handle(new Request("https://publish.test/"), { PAGES_ORIGIN: "https://pages.test" });
	expect(res.status).toBe(expected);
});
