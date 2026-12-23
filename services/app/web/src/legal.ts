// gel:no-site-chrome no script and no tracker, on purpose
// /report and /privacy. Plain pages with no script and no tracker: the report form has to work for anyone, and the
// privacy page must not be the one place that tracks. The one outside request is the typeface (Flisk Sans: the
// stylesheet from flisk.si, the font files from GitHub). Each page carries its own Content-Security-Policy.
const CSP_STYLE =
	"style-src 'unsafe-inline' https://flisk.si; font-src https://raw.githubusercontent.com";

import { FONT_LINK, SITE } from "./site";

/** How long a report's private part is kept after the report is closed, and an open one at most. Also in privacy. */
/** The same list as REASONS in services/app/publish/src/report.js; tests/report-pages.test.ts checks they match. */
export const REASONS = ["copyright", "illegal", "personal-data", "other"];
export const REPORT_DAYS_AFTER_CLOSE = 180;
export const REPORT_DAYS_OPEN_MAX = 365;
const SHARED_TERMS = "https://flisk.si/terms/";
const FORM_ACTION = "https://publish.flisk.si/v1/report";

const esc = (s: string) =>
	s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const STYLE = `body{font:400 16px/1.6 "Flisk Sans",system-ui,sans-serif;max-width:40rem;margin:40px auto;padding:0 16px;color:#1b1b1f;background:#fbfaf7}h1,h2{font-weight:450;letter-spacing:-.016em}h1{font-size:1.6rem}h2{font-size:1.15rem;margin-top:2rem}label{display:block;margin:14px 0 4px;font-weight:600}input,select,textarea,button{font:inherit;padding:8px 10px;border:1px solid #c9c9d1;border-radius:6px;width:100%;box-sizing:border-box;background:#fff;color:inherit}input[type=checkbox]{width:auto;margin-right:8px}.check{font-weight:400;display:flex;align-items:flex-start}button{background:#1b1b1f;color:#fff;cursor:pointer;margin-top:18px}small,.note{color:#4a4a55}.hp{position:absolute;left:-9999px}table{border-collapse:collapse;width:100%}td,th{border-top:1px solid #e4e4ea;padding:6px 8px;text-align:left;vertical-align:top;font-size:.95rem}code{background:#0001;padding:1px 5px;border-radius:4px}@media(prefers-color-scheme:dark){body{background:#141413;color:#ececf1}input,select,textarea{background:#1c1c24;border-color:#2c2c36}button{background:#ececf1;color:#14141a}small,.note{color:#b4b4c0}a{color:#9ab}td,th{border-color:#2c2c36}}`;

function shell(title: string, csp: string, base: string, body: string): string {
	return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer"><title>${esc(title)} · Pages</title><link rel="canonical" href="${base}/${title === "Privacy" ? "privacy" : "report"}">${FONT_LINK}<style>${STYLE}</style></head><body><main>${body}<p class="note"><a href="${base}/">pages.flisk.si</a> · <a href="${base}/report">Report a page</a> · <a href="${base}/privacy">Privacy</a> · <a href="${SHARED_TERMS}">Terms</a></p></main></body></html>`;
}

const LABEL: Record<string, string> = {
	copyright:
		"Copyright: it uses my work, or work I act for, without permission",
	illegal: "Illegal content",
	"personal-data":
		"Personal data: it shows information about a person that should not be public",
	other: "Something else: phishing, malware, abuse, spam",
};

/** The report form. `space` pre-fills the address, as the link in a page's corner bar does. */
export function reportPage(base: string, space = ""): string {
	const prefill = /^@?[a-z0-9-]{1,39}\/[a-z0-9-]{1,64}$/i.test(space)
		? `${base}/${space.startsWith("@") ? "" : "@"}${space}/`
		: "";
	const options = REASONS.map(
		(r: string) => `<option value="${r}">${esc(LABEL[r] ?? r)}</option>`,
	).join("");
	return shell(
		"Report a page",
		`default-src 'none'; ${CSP_STYLE}; form-action ${FORM_ACTION}; base-uri 'none'`,
		base,
		`<h1>Report a page</h1>
<p>Every page on pages.flisk.si is published by someone else. If one breaks the law, shows your personal data or uses your work without permission, tell us here. No account is needed. A person reads every report and decides; a report on its own removes nothing.</p>
<form method="post" action="${FORM_ACTION}">
<label for="space">Address of the page</label><input id="space" name="space" type="url" required maxlength="300" placeholder="${base}/@someone/page/" value="${esc(prefill)}">
<label for="reason">Why</label><select id="reason" name="reason" required>${options}</select>
<label for="text">What is wrong</label><textarea id="text" name="text" rows="6" required minlength="10" maxlength="2000"></textarea>
<small>For copyright: say which work is yours and where it is. Up to 2,000 characters.</small>
<label for="name">Your name <small>(needed for copyright)</small></label><input id="name" name="name" maxlength="100" autocomplete="name">
<label for="email">Your email <small>(needed for copyright; otherwise only if you want an answer)</small></label><input id="email" name="email" type="email" maxlength="200" autocomplete="email">
<label class="check"><input type="checkbox" name="good_faith"> <span>Copyright only: I believe in good faith that this use is not allowed by the owner, its agent or the law.</span></label>
<label class="check"><input type="checkbox" name="accurate"> <span>Copyright only: what I wrote is accurate, and I am the owner or may act for the owner. I know that a false notice can have legal consequences.</span></label>
<div class="hp" aria-hidden="true"><label for="website">Leave this empty</label><input id="website" name="website" tabindex="-1" autocomplete="off"></div>
<button type="submit">Send the report</button>
</form>
<h2>What happens next</h2>
<p>The page address, the reason and a reference go on a public list at <a href="${SITE.repo}/issues?q=label%3Areport">github.com/${SITE.repoSlug}</a> so that a person can work through them. What you wrote, your name and your email are locked on our server, before they go anywhere, with a key that only the operator holds; they are not on the public list. If a person blocks the page, the publisher is told why and can appeal. We keep the locked text for ${REPORT_DAYS_AFTER_CLOSE} days after the report is closed. <a href="${base}/privacy">More in the privacy page</a>.</p>
<p>If you cannot use this form, open an issue at <a href="${SITE.repo}/issues/new?template=report.yml">${SITE.repoSlug}</a>. It is public: leave out your email and anything private.</p>
<p class="note">This is how we handle notices; it is not legal advice, and Pages has no registered DMCA agent. Terms: <a href="${SHARED_TERMS}">${SHARED_TERMS}</a>.</p>`,
	);
}

/** One privacy notice for every Flisk site (flisk-sh/gel ADR 0023). GitHub Pages has no redirects, so the address forwards. */
export const SHARED_PRIVACY = "https://flisk.si/privacy/";

export function privacyPage(): string {
	return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=${SHARED_PRIVACY}"><link rel="canonical" href="${SHARED_PRIVACY}"><title>Privacy · Pages</title></head><body><p><a href="${SHARED_PRIVACY}">Privacy notice</a></p></body></html>`;
}
