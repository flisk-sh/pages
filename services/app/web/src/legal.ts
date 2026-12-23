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

/** What Pages stores, read from the code (see docs/adr/0001-report-and-block-published-pages.md for the rest). */
export function privacyPage(base: string): string {
	const row = (a: string, b: string, c: string) =>
		`<tr><td>${a}</td><td>${b}</td><td>${c}</td></tr>`;
	return shell(
		"Privacy",
		`default-src 'none'; ${CSP_STYLE}; base-uri 'none'; form-action 'none'`,
		base,
		`<h1>Privacy</h1>
<p>Pages is run by Flisk. Who we are, your rights and the services we use are in the shared notice at <a href="${SHARED_TERMS}">${SHARED_TERMS}</a>. This page lists what Pages itself keeps, taken from its code. It does not use cookies for reading, and it sells nothing.</p>
<h2>If you read pages</h2>
<table><tr><th>What</th><th>Where, and why</th><th>How long</th></tr>
${row("Your address and browser details in server logs", "GitHub Pages serves the files, and GitHub keeps its own logs under its terms. Flisk has no access to them.", "GitHub's rules")}
${row("A language choice, <code>pages-lang</code>", "Your browser's localStorage, only if you pick a language on the home page. It is never sent anywhere.", "Until you clear it")}
${row("Your address, sent to GitHub, for the typeface", "Every page here, and the bar on a published page, loads the typeface Flisk Sans: the stylesheet from flisk.si and the font files from raw.githubusercontent.com. GitHub receives your IP address when it serves them.", "GitHub's rules")}
${row("A visit count", "The home, about and publisher pages load Flisk's own scripts: cookie-free analytics (flisk.sh, analytics.flisk.si) and the shared bar and footer (flisk.si). A published page, this page and the report form do not. What the analytics keep is in the shared notice.", "Set by the analytics service")}
${row("Your address, sent to GitHub", "The publisher lists load each publisher's picture from avatars.githubusercontent.com and the home page a badge image from devhunt.org. This tells them your address. We plan to serve both ourselves (ADR 0020 rule 4).", "Their rules")}
${row("What a published page does", "A published page is its publisher's work, under our rules for scripts and hosts. It may use your browser's storage within them. We add only a small bar with links; it loads the typeface too (see the row on GitHub above).", "Up to the page")}
</table>
<h2>If you publish</h2>
<table><tr><th>What</th><th>Where, and why</th><th>How long</th></tr>
${row("Your page and your GitHub login", "A branch <code>space/&lt;login&gt;/&lt;name&gt;</code> in github.com/flisk-sh/pages. Public, with every version and the commit's author line.", "Until you remove it; git history can be kept")}
${row("A key, for a one-click page without an account", "Only a SHA-256 hash of the key is kept, in the commit. The key is shown to you once.", "As long as the page")}
${row("A sign-in for your own CV", "A cookie <code>gh_state</code> for 10 minutes while GitHub sends you back, then a signed token with your login, kept by the page that asked, not by us.", "10 minutes; the token's own end date")}
${row("Your address, for limits", "Counters keyed to your address in Cloudflare's cache on publish.flisk.si, so that one address cannot flood it. Nothing else is kept with them.", "At most 24 hours")}
</table>
<h2>If you report a page</h2>
<table><tr><th>What</th><th>Where, and why</th><th>How long</th></tr>
${row("Address of the page, reason, a reference and the date", `A public issue labelled <code>report</code> in github.com/${SITE.repoSlug}, so that a person can handle it.`, "Kept as the record of what was decided")}
${row("What you wrote, your name and email", "Locked before it leaves our server with a key only the operator holds, and stored as text inside that issue. Read by the operator to decide, and to write back.", `${REPORT_DAYS_AFTER_CLOSE} days after the report is closed, an open one at most ${REPORT_DAYS_OPEN_MAX} days; then the text is erased`)}
${row("Your address, for limits", "As above: a counter in Cloudflare's cache, 3 reports an hour.", "At most 24 hours")}
</table>
<p>When a page is blocked, the block is recorded in <a href="${SITE.repo}/blob/main/services/app/web/src/blocked.json">blocked.json</a> with the reason and the date, and stays there: it is the publisher's statement of reasons. It does not name the reporter.</p>
<h2>Asking us</h2>
<p>To see, correct or erase what we hold about you, or to remove your own page, open an issue at <a href="${SITE.repo}/issues/new/choose">${SITE.repoSlug}</a> (public, so leave out private details) or use the contact in the shared notice. Pages is an engineering reading of the law, not legal advice, and we do not claim certification.</p>`,
	);
}
