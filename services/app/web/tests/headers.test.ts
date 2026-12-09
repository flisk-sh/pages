import { expect, it } from "bun:test";
import { createApp, SECURITY_HEADERS, SHARE_JS_PATH } from "../src/app";

const app = createApp({ publicUrl: "https://pages.test/" });

function expectSecurityHeaders(res: Response) {
	for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
		expect(res.headers.get(key)).toBe(value);
	}
}

it("sets baseline security headers on the home page", async () => {
	const res = await app.request("/");
	expect(res.status).toBe(200);
	expectSecurityHeaders(res);
});

it("sets baseline security headers on static assets", async () => {
	const res = await app.request(SHARE_JS_PATH);
	expect(res.status).toBe(200);
	expectSecurityHeaders(res);
});

it("sets baseline security headers on HTML and JSON 404 responses", async () => {
	const htmlRes = await app.request("/no-such-page");
	expect(htmlRes.status).toBe(404);
	expectSecurityHeaders(htmlRes);

	const jsonRes = await app.request("/api/does-not-exist");
	expect(jsonRes.status).toBe(404);
	expectSecurityHeaders(jsonRes);
});
