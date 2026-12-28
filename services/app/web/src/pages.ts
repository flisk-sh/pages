// The site's own pages, written once at build time with no JavaScript: home with the newest spaces, a publisher's
// spaces, about with the FAQ, and not found. Each one passes its own PageMeta to head(), which writes every SEO tag.
// GitHub Pages sends no headers, so the policy that allows no scripts is a <meta> at the top of the head.
import { createHash } from "node:crypto";
import { FRAME_HOSTS, LIMITS, SCRIPT_HOSTS } from "./check.mjs";
import {
	COPY,
	DEFAULT_LANG,
	DETECT,
	DETECT_HASH,
	LANG_NAME,
	LANGS,
	type Lang,
	langPath,
} from "./i18n";
import { esc, faqJsonLd, head, type PageMeta } from "./seo";
import { FONT_LINK, SITE } from "./site";
import { links, type Space, spacePath } from "./spaces";

// The language picker closes on Escape and on a click outside it, and keeps the clicked language for every flisk.si site
// (flisk-sh/.github ADR 0017; the older cookie of this host goes first). That needs a little script on every page, so it is
// allowed by its hash in each page's policy (English pages also keep DETECT's hash).
export const PICK_JS = `(function(){var d=document.querySelector("details.lang");if(!d)return;d.addEventListener("keydown",function(e){if(e.key==="Escape"&&d.open){d.open=false;d.querySelector("summary").focus()}});document.addEventListener("click",function(e){if(d.open&&!d.contains(e.target))d.open=false;var a=e.target.closest&&e.target.closest("details.lang a[hreflang]");if(!a)return;var s=/(^|\\.)flisk\\.si$/.test(location.hostname);if(s)document.cookie="flisk_lang=; Path=/; Max-Age=0";document.cookie="flisk_lang="+a.getAttribute("hreflang")+"; Path=/; Max-Age=31536000; SameSite=Lax"+(s?"; Domain=.flisk.si":"")+(location.protocol==="https:"?"; Secure":"")})})()`;
const PICK_HASH = `'sha256-${createHash("sha256").update(PICK_JS).digest("base64")}'`;

/** The short label on the header pill: the language's code, in capitals. */
export const SHORT: Record<Lang, string> = { en: "EN", hi: "HI" };

// Spaces are previewed live in sandboxed frames (no allow-same-origin, so a space cannot reach this page), and
// publishers' GitHub avatars, the DevHunt footer badge and Flisk org-bar icons are the images from elsewhere.
const policyFor = (lang: Lang) =>
	`default-src 'none'; script-src ${lang === DEFAULT_LANG ? `${DETECT_HASH} ` : ""}https://flisk.si https://flisk.sh ${PICK_HASH}; connect-src https://analytics.flisk.si https://flisk.si; style-src 'unsafe-inline' https://flisk.si; font-src https://raw.githubusercontent.com; img-src 'self' https://avatars.githubusercontent.com https://devhunt.org https://flisk.si; media-src 'self' https://github.com https://objects.githubusercontent.com https://release-assets.githubusercontent.com; frame-src 'self'; base-uri 'none'; form-action 'none'`;

const STYLE = `
:root{--bg:${SITE.themeColor.light};--fg:#141413;--muted:#55514a;--faint:#645f57;--line:#e7e2d8;--line2:#d6d0c3;--card:#fff;--soft:#f3f0e9;--accent:#2d4cc8;--ink:#141413;--onink:#f4f2ec;--shadow:0 1px 2px rgba(20,20,19,.06),0 12px 40px -12px rgba(20,20,19,.18);--lift:0 2px 4px rgba(20,20,19,.05),0 30px 90px -24px rgba(20,20,19,.38);--wall:linear-gradient(150deg,color-mix(in srgb,var(--accent) 22%,#fff) 0%,color-mix(in srgb,var(--accent) 8%,#f6f4ee) 58%,#eeebe3 100%);--glass:rgba(255,255,255,.55)}
@media (prefers-color-scheme:dark){:root{--bg:${SITE.themeColor.dark};--fg:#f1efe9;--muted:#b4afa5;--faint:#9a968c;--line:#2a2926;--line2:#3a3834;--card:#1c1b19;--soft:#201f1c;--accent:#8ea2ff;--ink:#0b0b0a;--onink:#f1efe9;--shadow:0 1px 2px rgba(0,0,0,.4),0 16px 48px -16px rgba(0,0,0,.7);--lift:0 2px 4px rgba(0,0,0,.4),0 30px 90px -24px rgba(0,0,0,.85);--wall:linear-gradient(150deg,color-mix(in srgb,var(--accent) 30%,#141413) 0%,#1d1c2a 60%,#1a1917 100%);--glass:rgba(255,255,255,.1)}}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--bg);color:var(--fg);font:400 16px/1.6 "Flisk Sans",ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Devanagari","Kohinoor Devanagari","Nirmala UI",Mangal,sans-serif;-webkit-font-smoothing:antialiased}
a{color:var(--accent)}code,pre,.mono{font-family:ui-monospace,SFMono-Regular,"JetBrains Mono",Menlo,monospace}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:6px}
@media (max-width:700px){flisk-bar{display:block;overflow-x:clip}}
.wrap{max-width:1160px;margin:0 auto;padding:0 24px}
.brand{color:var(--fg);text-decoration:none;font-weight:650;font-size:16px;letter-spacing:-.02em;display:inline-flex;gap:9px;align-items:center;white-space:nowrap}.brand span{color:var(--faint);font-weight:500}
.lang{position:relative}
.lang summary{list-style:none;display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 11px;border:1px solid var(--line2);border-radius:999px;background:transparent;color:var(--muted);font-size:13px;font-weight:600;letter-spacing:.02em;cursor:pointer;user-select:none;white-space:nowrap;flex-shrink:0}
.lang summary::-webkit-details-marker{display:none}
.lang summary:hover,.lang[open] summary{color:var(--fg)}
.lang-menu{position:absolute;right:0;bottom:calc(100% + 8px);z-index:6;min-width:176px;margin:0;padding:6px;list-style:none;background:var(--card);border:1px solid var(--line2);border-radius:12px;box-shadow:var(--shadow)}
.lang-menu a{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:8px 10px;border-radius:8px;color:var(--fg);font-size:14px;font-weight:500;text-decoration:none}
.lang-menu a:hover{background:var(--soft)}
.lang-menu a[aria-current]{font-weight:700}
.lang-menu .ck::before{content:"✓";color:var(--accent);font-weight:800}
.lang-menu a:not([aria-current]) .ck::before{content:none}
.btn{display:inline-flex;align-items:center;gap:8px;font-weight:600;font-size:15px;text-decoration:none;padding:12px 20px;border-radius:999px;border:1px solid var(--line2);color:var(--fg);background:transparent;transition:background .15s,transform .15s}
.btn:hover{background:var(--soft)}.btn.primary{background:var(--ink);color:var(--onink);border-color:var(--ink)}.btn.primary:hover{background:var(--ink);transform:translateY(-1px)}
@media (prefers-color-scheme:dark){.btn.primary{background:var(--onink);color:var(--ink);border-color:var(--onink)}.btn.primary:hover{background:var(--onink)}}
.hero{position:relative;padding:92px 0 0;text-align:center}
.hero .wrap{position:relative}
h1{font-size:clamp(34px,6vw,80px);line-height:1.04;letter-spacing:-.016em;font-weight:450;margin:0 auto 24px;text-wrap:balance}
h1 span{display:block}
.lede{color:var(--muted);font-size:clamp(18px,1.7vw,22px);margin:0 auto 36px;max-width:30em;text-wrap:pretty}
.ctas{display:flex;flex-wrap:wrap;gap:12px;justify-content:center}.ctas .btn{padding:14px 26px;font-size:16.5px}
.stage{position:relative;margin-top:80px;padding:64px 72px 0;border-radius:36px 36px 0 0;background:var(--wall);overflow:hidden;isolation:isolate}
.stage::before,.tile::before,.install::before{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(70% 60% at 18% 0,var(--glass),transparent);pointer-events:none}
.mac{border-radius:12px;background:var(--card);box-shadow:0 0 0 .5px rgba(0,0,0,.3),0 2px 6px rgba(0,0,0,.12),0 36px 90px -10px rgba(0,0,0,.45);overflow:hidden;text-align:left}
.tb{display:flex;align-items:center;gap:12px;height:40px;padding:0 14px;background:color-mix(in srgb,var(--card) 86%,var(--soft));border-bottom:1px solid var(--line);font-size:12.5px;color:var(--muted)}
.dots{display:flex;gap:8px;flex-shrink:0}.dots i{width:12px;height:12px;border-radius:50%;background:#ff5f57;box-shadow:inset 0 0 0 .5px rgba(0,0,0,.18)}.dots i:nth-child(2){background:#febc2e}.dots i:nth-child(3){background:#28c840}
.ttl{flex:1;text-align:center;margin-right:52px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.url{flex:1;min-width:0;max-width:520px;margin:0 auto;background:var(--card);border:1px solid var(--line);border-radius:8px;padding:3px 12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left}.url b{color:var(--fg);font-weight:600}
.win{display:block;position:relative;max-width:968px;margin:0 auto;border-radius:12px 12px 0 0;color:var(--fg);text-decoration:none}
.shotimg{position:relative;aspect-ratio:16/10;overflow:hidden;background:#0b0b0a}
.shotimg img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:top left;display:block}
.mac.dark{background:rgba(28,28,30,.8);-webkit-backdrop-filter:blur(26px) saturate(1.7);backdrop-filter:blur(26px) saturate(1.7);color:#e9e6de;box-shadow:0 0 0 .5px rgba(255,255,255,.18),0 2px 6px rgba(0,0,0,.25),0 36px 90px -10px rgba(0,0,0,.55)}
.mac.dark .tb{background:rgba(70,70,74,.45);border-bottom-color:rgba(255,255,255,.08);color:#a9a59b}
.cmd{position:absolute;right:36px;top:150px;z-index:2;width:min(470px,48%);font-size:13.5px;line-height:1.8}
.cmd .body{padding:14px 18px 16px}
.cmd p{margin:0;overflow-wrap:anywhere}
.cmd .p{color:#8ea2ff}.cmd .ok{color:#7ee2a8}.cmd .dim{color:#8c887f}.cmd u{text-decoration:none;color:#fff;border-bottom:1px dashed #7ee2a8}
.cmd .type{display:inline-block;overflow:hidden;white-space:nowrap;vertical-align:bottom;width:calc(var(--n)*1ch)}
@media (max-width:900px){.stage{padding:40px 28px 0}.cmd{width:min(430px,70%);right:12px;top:100px}}
@media (max-width:640px){h1{font-size:31px}.lede{font-size:16.5px;margin-bottom:26px}.ctas .btn{padding:11px 20px;font-size:15px}.hero{padding-top:44px}.stage{margin-top:44px;padding:16px 14px 0;border-radius:24px 24px 0 0}.cmd{position:relative;right:auto;top:auto;width:auto;margin-bottom:12px;font-size:12.5px}.win .shotimg{aspect-ratio:4/3}}
@media (prefers-reduced-motion:no-preference){
.cmd .type{animation:type 1.1s steps(var(--n)) .5s both}
.cmd .l2{animation:in .4s ease 1.9s both}.cmd .l3{animation:in .4s ease 2.5s both}
.win .shotimg img{animation:develop 1s ease 2.7s both}
.win .url{animation:reveal .9s steps(26) 2.7s both}
}
@keyframes type{from{width:0}}
@keyframes in{from{opacity:0;transform:translateY(4px)}}
@keyframes develop{from{filter:blur(10px) grayscale(1);opacity:.45}}
@keyframes reveal{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}.btn,.tile .mac{transition:none}}
.proof{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 32px;list-style:none;margin:44px 0 0;padding:0;color:var(--muted);font-size:15px;text-align:center}.proof li:first-child{color:var(--fg);font-weight:600}
section{padding:168px 0 0}
h2{font-size:clamp(32px,4.4vw,58px);line-height:1.05;letter-spacing:-.016em;font-weight:450;margin:0 0 16px;text-wrap:balance}
.sub{color:var(--muted);font-size:19px;margin:0;max-width:34em;text-wrap:pretty}
.head{display:flex;justify-content:space-between;align-items:end;gap:20px;flex-wrap:wrap;margin-bottom:56px}.head .btn{flex-shrink:0}@media (max-width:640px){.head .btn{display:none}}
.tiles{display:grid;grid-template-columns:7fr 5fr;gap:24px;margin-bottom:96px}
.tile{position:relative;display:flex;flex-direction:column;min-height:600px;padding:40px 40px 0;border-radius:32px;background:var(--wall);overflow:hidden;isolation:isolate;color:var(--fg);text-decoration:none}
.tile b{display:block;font-size:clamp(22px,2.3vw,31px);font-weight:600;letter-spacing:-.03em;line-height:1.15;max-width:15em;overflow-wrap:anywhere}
.tile small{display:block;margin-top:8px;color:var(--muted);font-size:15px}
.tile .mac{display:flex;flex-direction:column;flex:1;min-height:280px;margin:40px -90px 0 0;border-radius:12px 12px 0 0;transition:transform .35s}
.tile .shotimg{flex:1;aspect-ratio:auto}
.tile:hover .mac{transform:translateY(-8px)}
.rows small{color:var(--faint);font-size:13.5px}
@media (max-width:820px){.tiles{grid-template-columns:1fr}.tile{min-height:460px;padding:28px 24px 0;border-radius:26px}.tile .mac{margin-right:-50px}}
h3{font-size:15px;font-weight:600;letter-spacing:-.005em;margin:0 0 14px;color:var(--muted)}
.rows{columns:2;column-gap:56px;list-style:none;margin:0;padding:0}
.rows li{break-inside:avoid;border-top:1px solid var(--line)}
.rows a{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 16px;padding:14px 0;color:var(--fg);text-decoration:none}
.rows b{font-weight:600;font-size:15.5px;line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rows a:hover b{color:var(--accent)}
.rows span{grid-column:1;color:var(--muted);font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rows small{grid-column:2;grid-row:1;white-space:nowrap}
@media (max-width:820px){.rows{columns:1}.rows a{grid-template-columns:minmax(0,1fr)}.rows small{grid-column:1;grid-row:auto}.rows span{order:3}}
.how{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:72px;align-items:start}
@media (max-width:900px){.how{grid-template-columns:1fr;gap:48px}}
.steps{margin:40px 0 0;padding:0;list-style:none;counter-reset:s}
.steps li{position:relative;padding:22px 0 22px 44px;border-top:1px solid var(--line);color:var(--muted);counter-increment:s}
.steps li::before{content:counter(s);position:absolute;left:0;top:24px;font:600 13px/1.6 ui-monospace,Menlo,monospace;color:var(--accent)}
.steps b{display:block;color:var(--fg);font-size:19px;font-weight:600;letter-spacing:-.01em;margin-bottom:4px}
.steps code,.page code{font-size:.88em;background:var(--soft);border:1px solid var(--line);border-radius:6px;padding:1px 6px;color:var(--fg)}
.demo{margin:0}.demo .v{border-radius:16px;overflow:hidden;border:1px solid var(--line2);background:#000;aspect-ratio:16/9;box-shadow:var(--shadow)}.demo video{display:block;width:100%;height:100%}
.demo figcaption{margin-top:12px;color:var(--faint);font-size:14px}
.why{margin-top:44px}
.why div{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:8px 72px;padding:30px 0;border-top:1px solid var(--line);color:var(--muted);font-size:17px}
.why div:last-child{border-bottom:1px solid var(--line)}
.why b{color:var(--fg);font-size:21px;font-weight:600;letter-spacing:-.015em}
@media (max-width:760px){.why div{grid-template-columns:1fr}}
.install{position:relative;display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:56px;align-items:center;margin-top:168px;padding:80px 64px;border-radius:36px;background:var(--wall);overflow:hidden;isolation:isolate}
@media (max-width:900px){.install{grid-template-columns:1fr;gap:32px;padding:40px 20px;margin-top:120px;border-radius:26px}}
.install p{color:var(--muted);margin:0;max-width:30em;font-size:18px}
.install pre{margin:0;padding:18px 22px 22px;overflow-x:auto;font-size:13.5px;line-height:1.9;color:#e9e6de}
.install pre .c{color:#8c887f}.install pre .p{color:#8ea2ff;user-select:none}
.empty{color:var(--muted)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:20px;padding:0;margin:0;list-style:none}
.card{display:flex;flex-direction:column;height:100%;background:var(--card);border:1px solid var(--line);border-radius:16px;overflow:hidden;text-decoration:none;color:var(--fg);transition:transform .18s,box-shadow .18s,border-color .18s}
.card:hover{transform:translateY(-3px);box-shadow:var(--shadow);border-color:var(--line2)}
.card .view{position:relative;aspect-ratio:16/10;border-bottom:1px solid var(--line);overflow:hidden;background:var(--soft)}
.card .cover{display:flex;align-items:flex-end;padding:18px;background:linear-gradient(135deg,hsl(var(--h) 52% 32%),hsl(calc(var(--h) + 45) 60% 17%));color:#fff}
.cover i{font-style:normal;font-weight:800;font-size:22px;line-height:1.25;letter-spacing:-.02em;overflow:hidden;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3}
.meta{display:flex;flex-direction:column;gap:6px;padding:16px 18px 18px;flex:1}
.meta b{font-size:16.5px;line-height:1.3;letter-spacing:-.01em}
.meta span{color:var(--muted);font-size:14px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.who{display:flex;align-items:center;gap:8px;margin-top:auto;padding-top:8px;font-size:13px;color:var(--faint)}
.who img,.who .av{width:22px;height:22px;border-radius:50%;background:var(--soft);border:1px solid var(--line)}
.who strong{color:var(--muted);font-weight:600}
.page{max-width:780px;padding:72px 24px 0}.page h1{font-size:clamp(34px,5vw,54px);text-align:left;margin-bottom:18px}
.page .lede{margin-left:0;margin-right:0}
.eyebrow{font-size:12.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--accent);margin:0 0 10px}
dl{margin:0}dt{font-weight:600;font-size:17px;margin-top:26px;letter-spacing:-.01em}dd{margin:6px 0 0;color:var(--muted)}
.page h2{margin-top:56px}.page p{color:var(--muted)}
footer{margin-top:176px;border-top:1px solid var(--line);padding:32px 0 96px;color:var(--faint);font-size:14px}
footer .wrap{display:flex;flex-direction:column;gap:20px}
footer .row{display:flex;justify-content:space-between;align-items:center;gap:16px 28px;flex-wrap:wrap}
footer nav{display:flex;gap:6px 22px;flex-wrap:wrap;align-items:center;font-size:14.5px}footer nav a{color:var(--muted);text-decoration:none}footer nav a:hover{color:var(--fg)}
footer .row+p{margin:0}footer p{margin:0}footer a{color:var(--muted)}footer .badge img{display:block}
html[lang=hi] body{line-height:1.75}html[lang=hi] :is(h1,h2,h3,.brand,.steps b,.why b,.meta b,.shot b,dt,.eyebrow){letter-spacing:0;text-transform:none}
html[lang=hi] h1{line-height:1.3;font-weight:600}html[lang=hi] h2{line-height:1.35}html[lang=hi] .lede,html[lang=hi] .sub{max-width:none}
`;

const rootOf = (base: string) =>
	new URL(`${base}/`).pathname.replace(/\/$/, "");

/** The same page in every language: "about" → { en: "about", hi: "hi/about" }. */
const altOf = (rel: string): Partial<Record<Lang, string>> =>
	Object.fromEntries(LANGS.map((l) => [l, langPath(l, rel)]));

function layout(
	base: string,
	meta: PageMeta,
	body: string,
	policy = policyFor(meta.lang ?? DEFAULT_LANG),
): string {
	const root = rootOf(base);
	const lang = meta.lang ?? DEFAULT_LANG;
	const t = COPY[lang];
	// The header picker: one row per language the site serves. Going back to English names it (?lang=en), so the
	// English page stays even where cookies are off. The picker is a details element, so it works without script; PICK_JS adds Escape and outside clicks.
	const rows = LANGS.map((l) => {
		const target = meta.alt?.[l] ?? langPath(l, "");
		const href = `${root}/${target}${l === DEFAULT_LANG && lang !== DEFAULT_LANG ? "?lang=en" : ""}`;
		return `<li><a href="${href}" hreflang="${l}" lang="${l}"${l === lang ? ' aria-current="true"' : ""}><span>${esc(LANG_NAME[l])}</span><span class="ck" aria-hidden="true"></span></a></li>`;
	}).join("");
	const picker = `<details class="lang"><summary aria-label="Language"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M2 8h12M8 2c2 2 2 10 0 12M8 2c-2 2-2 10 0 12"/></svg><span lang="${lang}">${SHORT[lang]}</span></summary><ul class="lang-menu">${rows}</ul></details>`;
	const home = `${root}/${langPath(lang, "")}`;
	const about = `${root}/${langPath(lang, "about")}`;
	// On the home page itself a section link only scrolls, whatever else is in the address.
	const here = meta.path === langPath(lang, "") ? "" : home;
	return `<!doctype html><html lang="${lang}"><head>
<meta http-equiv="Content-Security-Policy" content="${policy}">
${head(base, meta)}
${lang === DEFAULT_LANG ? `<script>${DETECT}</script>\n` : ""}${FONT_LINK}<style>${STYLE}</style><script defer data-domain="pages.flisk.si" src="https://flisk.sh/a.js"></script><script src="https://flisk.si/assets/bar.js" data-product="Pages" data-icon="put-my-page-online" data-accent="#2d4cc8" data-text="Put a page online with a public link in one step." defer></script><script src="https://flisk.si/assets/footer.js" defer></script></head><body>
<main>
${body}
</main>
<footer><div class="wrap">
<div class="row"><a class="brand" href="${home}"><img src="${root}/icon.svg" alt="" width="24" height="24">${esc(SITE.name)}<span>.flisk.si</span></a><nav aria-label="${esc(t.navLabel)}"><a href="${here}#spaces">${esc(t.navSpaces)}</a><a href="${here}#how">${esc(t.navHow)}</a><a href="${about}">${esc(t.navFaq)}</a><a href="${SITE.repo}">GitHub</a><a href="${root}/report">Report a page</a><a href="${root}/privacy">Privacy</a>${picker}</nav></div>
<p>${t.footerHtml(`<a href="${SITE.repo}">${SITE.repoSlug}</a>`)}</p>
<p>${t.madeByHtml(`<a href="${SITE.author.url}">${esc(SITE.author.name)}</a>`, `<a href="${about}">${esc(t.navFaq)}</a>`, `<a href="${root}/spaces.json">spaces.json</a>`)}</p>
<div class="badge"><a href="https://devhunt.org/tool/pages" target="_blank" rel="noopener" title="Pages on DevHunt"><img src="https://devhunt.org/badge/pages.svg" alt="Pages - Featured on DevHunt" width="220" height="54" loading="lazy"></a></div></div></footer>
<script>${PICK_JS}</script>
</body></html>`;
}

const ago = (iso: string, now: Date, lang: Lang) =>
	COPY[lang].ago(Math.floor((now.getTime() - Date.parse(iso)) / 86_400_000));

const avatar = (handle: string) =>
	handle === "anon"
		? '<span class="av" aria-hidden="true"></span>'
		: `<img src="https://avatars.githubusercontent.com/${esc(handle)}?s=48" alt="" width="22" height="22" loading="lazy">`;

/**
 * A card's cover, drawn from the space's own title: nothing to fetch and no iframe to run, and no two pages look
 * alike. The colour comes from the address, so a page keeps it. Hidden from screen readers: the title follows.
 */
function cover(s: Space): string {
	let hue = 0;
	for (const c of spacePath(s))
		hue = (hue * 31 + (c.codePointAt(0) ?? 0)) % 360;
	return `<div class="view cover" style="--h:${hue}" aria-hidden="true"><i dir="auto">${esc(s.title)}</i></div>`;
}

// A space's title and description are its publisher's words and are shown as written, in every language.
function cards(
	base: string,
	spaces: Space[],
	now: Date,
	lang: Lang,
	withHandle = true,
): string {
	if (!spaces.length) return `<p class="empty">${esc(COPY[lang].noSpaces)}</p>`;
	const root = rootOf(base);
	return `<ul class="grid">${spaces
		.map(
			(s) =>
				`<li><a class="card" href="${root}/${spacePath(s)}">${cover(s)}<div class="meta"><b>${esc(s.title)}</b>${s.description ? `<span>${esc(s.description)}</span>` : ""}<small class="who">${withHandle ? `${avatar(s.handle)}<strong>@${esc(s.handle)}</strong> · ` : ""}v${s.versions} · ${esc(ago(s.updated, now, lang))}</small></div></a></li>`,
		)
		.join("")}</ul>`;
}

/** The one-minute demo on the home page: video hosted as a release asset, poster and captions in static/. */
export const DEMO = {
	video: "https://github.com/flisk-sh/pages/releases/download/v1.2.4/demo.mp4",
	poster: "demo.jpg",
	captions: "demo.vtt",
} as const;

// Commands and what the terminal prints stay as they are in every language: they are what the reader types.
const INSTALL = `<span class="c"># in your terminal</span>
<span class="p">$ </span>claude plugin marketplace add ${SITE.repoSlug}
<span class="p">$ </span>claude plugin install pages@flisk-pages

<span class="c"># then ask Claude Code</span>
<span class="p">› </span>publish ./my-page to pages`;

/**
 * The pages shown as pictures on the home page: public spaces of the site's owner. Each has a screenshot of the
 * real page in static/ (taken at 1280 px, so the home page loads three small images and no frames). The first is
 * the big picture at the top. A page that is not in the build is left out, so a fork or a test build still works.
 */
export const SHOTS = [
	{
		handle: "odykyi",
		slug: "devex-radar",
		file: "shot-devex-radar.jpg",
		small: "shot-devex-radar-720.jpg",
	},
	{
		handle: "odykyi",
		slug: "flisk-up",
		file: "shot-flisk-up.jpg",
		small: "shot-flisk-up.jpg",
	},
	{
		handle: "odykyi",
		slug: "laptop-resources",
		file: "shot-laptop-resources.jpg",
		small: "shot-laptop-resources.jpg",
	},
] as const;

/** Every file name in static/ that the home page serves as a picture. */
export const SHOT_FILES: string[] = [
	...new Set(SHOTS.flatMap((x) => [x.file, x.small])),
];

/** How many spaces the home page lists under the pictures. The rest are one click away in spaces.json and on each handle's page. */
export const SHOWCASE_MAX = 9;

/**
 * The shelf on the home page: the newest spaces people published under their own GitHub handle. One-click anonymous
 * spaces (a visitor's CV, a note) are not a showcase and stay off it; they are still reachable by their link.
 */
export function showcase(spaces: Space[]): Space[] {
	return spaces.filter((s) => s.handle !== "anon").slice(0, SHOWCASE_MAX);
}

export function homePage(
	base: string,
	spaces: Space[],
	now = new Date(),
	lang: Lang = DEFAULT_LANG,
): string {
	const t = COPY[lang];
	const root = rootOf(base);
	const host = esc(new URL(base).host);
	const shown = SHOTS.flatMap((x) => {
		const space = spaces.find(
			(s) => s.handle === x.handle && s.slug === x.slug,
		);
		return space ? [{ ...x, space }] : [];
	});
	const [top, ...more] = shown;
	const heroSlug = top?.slug ?? "my-page";
	const heroPath = top ? `@${esc(top.handle)}/${esc(top.slug)}` : "@you/name";
	const command = `publish ./${heroSlug} to pages`;
	const who = (s: Space) =>
		`@${esc(s.handle)} · v${s.versions} · ${esc(ago(s.updated, now, lang))}`;
	// The big picture: the command, then the page it makes. Plain CSS plays it once; with Reduce motion it is the final state.
	const pic = top
		? `<img src="${root}/${top.file}" srcset="${root}/${top.small} 720w, ${root}/${top.file} 1440w" sizes="(max-width:1100px) 100vw, 1060px" width="1440" height="900" alt="">`
		: `<img src="${root}/${DEMO.poster}" width="1280" height="800" alt="">`;
	const dots = '<span class="dots"><i></i><i></i><i></i></span>';
	const winInner = `<div class="tb">${dots}<span class="url">${host}/<b>${heroPath}/</b></span></div><div class="shotimg">${pic}</div>`;
	const win = top
		? `<a class="win mac" href="${root}/${spacePath(top.space)}" aria-label="${esc(t.openLabel(top.space.title))}">${winInner}</a>`
		: `<div class="win mac">${winInner}</div>`;
	const owned = new Set(shown.map((x) => x.space));
	const newest = showcase(spaces).filter((s) => !owned.has(s));
	return layout(
		base,
		{
			lang,
			path: langPath(lang, ""),
			alt: altOf(""),
			title: `Flisk ${SITE.name}: ${t.tagline}`,
			description: t.description,
		},
		`<div class="hero"><div class="wrap">
<h1>${t.heroHtml}</h1>
<p class="lede">${t.ledeHtml(host)}</p>
<div class="ctas"><a class="btn primary" href="#install">${esc(t.ctaInstall)}</a><a class="btn" href="#spaces">${esc(t.ctaSpaces)}</a></div>
<div class="stage">
<div class="cmd mac dark mono" role="img" aria-label="${esc(t.termLabel)}"><div class="tb" aria-hidden="true">${dots}<span class="ttl">zsh</span></div><div class="body"><p aria-hidden="true"><span class="p">›</span> <span class="type" style="--n:${command.length}">${esc(command)}</span></p>
<p class="l2" aria-hidden="true"><span class="ok">✓</span> ${esc(t.termChecked)} <span class="dim">${esc(t.termDim)}</span></p>
<p class="l3" aria-hidden="true"><span class="ok">✓</span> ${esc(t.termLive)} <u>${host}/${heroPath}</u></p></div></div>
${win}
</div>
</div></div>
<div class="wrap">
<ul class="proof"><li>${esc(t.proofCount(spaces.length))}</li><li>${esc(t.proofOpen)}</li><li>${esc(t.proofPrivacy)}</li></ul>
<section id="spaces"><div class="head"><div><h2>${esc(t.showTitle)}</h2><p class="sub">${esc(t.showSub)}</p></div><a class="btn" href="${root}/spaces.json">${esc(t.showJson)}</a></div>
${
	more.length
		? `<div class="tiles">${more
				.map(
					(x) =>
						`<a class="tile" href="${root}/${spacePath(x.space)}" aria-label="${esc(t.openLabel(x.space.title))}"><span><b dir="auto">${esc(x.space.title)}</b><small>${who(x.space)}</small></span><span class="mac" aria-hidden="true"><span class="tb">${dots}<span class="ttl">${host}/${esc(x.handle)}/${esc(x.slug)}</span></span><span class="shotimg"><img src="${root}/${x.file}" width="1000" height="625" loading="lazy" alt=""></span></span></a>`,
				)
				.join("")}</div>`
		: ""
}
${
	newest.length || !more.length
		? `<h3>${esc(t.showNewest)}</h3>${
				newest.length
					? `<ul class="rows">${newest
							.map(
								(s) =>
									`<li><a href="${root}/${spacePath(s)}"><b dir="auto">${esc(s.title)}</b><small>${who(s)}</small>${s.description ? `<span dir="auto">${esc(s.description)}</span>` : ""}</a></li>`,
							)
							.join("")}</ul>`
					: `<p class="empty">${esc(t.noSpaces)}</p>`
			}`
		: ""
}</section>
<section id="how"><div class="how"><div><h2>${esc(t.howTitle)}</h2><p class="sub">${esc(t.howSub)}</p>
<ol class="steps">
${t.steps.map(([b, rest]) => `<li><b>${esc(b)}</b>${rest(host)}</li>`).join("\n")}
</ol></div>
<figure class="demo"><div class="v"><video controls playsinline preload="none" poster="${root}/${DEMO.poster}" aria-label="${esc(t.videoLabel(host))}"><source src="${DEMO.video.startsWith("https://") ? DEMO.video : `${root}/${DEMO.video}`}" type="video/mp4"><track kind="captions" src="${root}/${DEMO.captions}" srclang="en" label="${esc(t.videoTrackLabel)}" default></video></div><figcaption>${esc(t.watchSub)}</figcaption></figure></div></section>
<section><h2>${esc(t.whyTitle)}</h2><p class="sub">${esc(t.whySub)}</p>
<div class="why">
${t.why.map(([b, rest]) => `<div><b>${esc(b)}</b><span>${esc(rest)}</span></div>`).join("\n")}
</div></section>
<section class="install" id="install"><div><h2>${esc(t.installTitle)}</h2><p>${t.installHtml(SITE.repo)}</p></div>
<div class="mac dark mono"><div class="tb" aria-hidden="true">${dots}<span class="ttl">zsh</span></div><pre>${INSTALL}</pre></div></section>
</div>`,
	);
}

export function handlePage(
	base: string,
	handle: string,
	spaces: Space[],
	now = new Date(),
	lang: Lang = DEFAULT_LANG,
): string {
	const t = COPY[lang];
	const rel = `@${handle}/`;
	return layout(
		base,
		{
			lang,
			path: langPath(lang, rel),
			alt: altOf(rel),
			title: t.handleTitle(handle),
			description: t.handleDescription(spaces.length, handle, SITE.name),
			crumbs: [{ name: `@${handle}`, path: langPath(lang, rel) }],
		},
		`<div class="wrap"><section style="padding-top:56px"><p class="who" style="font-size:15px">${avatar(handle)}<strong>@${esc(handle)}</strong></p><h1>@${esc(handle)}</h1>
<p class="lede">${esc(t.handleCount(spaces.length))}${handle === "anon" ? "" : ` <a href="https://github.com/${esc(handle)}">github.com/${esc(handle)}</a>`}</p>
${cards(base, spaces, now, lang, false)}</section></div>`,
	);
}

export function aboutPage(base: string, lang: Lang = DEFAULT_LANG): string {
	const t = COPY[lang];
	return layout(
		base,
		{
			lang,
			path: langPath(lang, "about"),
			alt: altOf("about"),
			title: t.aboutTitle,
			description: t.aboutDescription(SITE.name),
			jsonLd: [faqJsonLd(lang)],
			crumbs: [{ name: t.aboutEyebrow, path: langPath(lang, "about") }],
		},
		`<div class="wrap page"><p class="eyebrow">${esc(t.aboutEyebrow)}</p><h1>${esc(t.aboutH1(SITE.name))}</h1>
<p class="lede">${esc(t.description)}</p>
<h2>${esc(t.aboutQuestions)}</h2>
<dl>${t.faq.map((f) => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`).join("")}</dl>
<h2>${esc(t.aboutRules)}</h2>
<p>${esc(t.rulesContent)}</p>
<p>${t.rulesHtml(
			LIMITS.files,
			LIMITS.totalBytes / 1048576,
			SCRIPT_HOSTS.map(esc).join(", "),
			FRAME_HOSTS.map(esc).join(", "),
			`<a href="${SITE.repo}/blob/main/services/app/web/src/check.mjs">${esc(t.rulesCheck)}</a>`,
		)}</p></div>`,
	);
}

// The share page runs one same-origin script and nothing else. It is the only page that allows scripts.
const sharePolicyFor = (lang: Lang) =>
	`default-src 'none'; script-src 'self' ${lang === DEFAULT_LANG ? `${DETECT_HASH} ` : ""}https://flisk.si https://flisk.sh ${PICK_HASH}; connect-src https://analytics.flisk.si https://flisk.si; style-src 'unsafe-inline' https://flisk.si; font-src https://raw.githubusercontent.com; img-src 'self' https://devhunt.org https://flisk.si; base-uri 'none'; form-action 'none'`;

export function sharePage(
	base: string,
	integrity: string,
	scriptPath: string,
	lang: Lang = DEFAULT_LANG,
): string {
	const t = COPY[lang];
	return layout(
		base,
		{
			lang,
			path: langPath(lang, "share"),
			alt: altOf("share"),
			title: t.shareTitle,
			description: t.shareDescription,
			jsonLd: [],
			crumbs: [{ name: "Share", path: langPath(lang, "share") }],
		},
		`<style>
#f label{display:block;margin:16px 0 0;font-size:1rem}
#f input,#f textarea{display:block;width:100%;box-sizing:border-box;min-height:44px;margin-top:8px;padding:10px;font:inherit;border:1px solid var(--line2);border-radius:8px;background:var(--card);color:var(--fg)}
#f textarea{min-height:110px}
#f button,.card a.btn{display:block;width:100%;box-sizing:border-box;min-height:48px;margin-top:16px;padding:12px;font:inherit;font-weight:600;border:0;border-radius:10px;background:var(--fg);color:var(--bg);text-align:center;text-decoration:none;cursor:pointer}
.card{border:1px solid var(--line);border-radius:12px;padding:16px;margin:16px 0;background:var(--card)}
.card .pass{font:600 1.25rem ui-monospace,monospace;letter-spacing:.06em;overflow-wrap:anywhere}
.card label{display:flex;gap:10px;align-items:flex-start;margin:12px 0;font-size:.95rem}
.card label input{width:22px;height:22px;min-height:0;margin:2px 0 0;flex:none}
.card a.btn[aria-disabled="true"]{opacity:.45;pointer-events:none}
.card button{display:block;width:100%;min-height:48px;margin-top:10px;border-radius:10px;border:1px solid var(--line2);background:var(--card);color:var(--fg);font:inherit;font-weight:600}
</style>
<div class="wrap page"><p class="eyebrow">${esc(t.shareEyebrow)}</p><h1>${esc(t.shareH1)}</h1>
<p class="lede">${esc(t.shareLede)}</p>
<form id="f" ${Object.entries(t.shareJs)
			.map(([k, v]) => `data-${k}="${esc(v)}"`)
			.join(
				" ",
			)}><label>${esc(t.sharePage)} <input id="page" type="file" accept=".html,text/html"></label>
<label>${esc(t.sharePaste)} <textarea id="paste" rows="6" spellcheck="false" autocapitalize="off"></textarea></label>
<label>${esc(t.shareNames)} <textarea id="names" rows="3" placeholder="${esc(t.shareNamesExample)}"></textarea></label>
<button type="submit">${esc(t.shareSubmit)}</button></form>
<p id="m" role="status"></p><div id="out"></div>
<p class="muted">${t.shareWarnHtml(`${SITE.repo}/blob/main/bin/seal.js`)}</p>
<script type="module" src="${rootOf(base)}${scriptPath}" integrity="${integrity}" crossorigin="anonymous"></script></div>`,
		sharePolicyFor(lang),
	);
}

// Not found is one file (GitHub Pages serves 404.html for every missing address), so it is English only.
export function notFoundPage(base: string): string {
	const root = rootOf(base);
	return layout(
		base,
		{
			path: "404",
			title: "Page not found",
			description: `This address is not a space on ${SITE.name}. A space lives at /@<github login>/<name>/, for as long as its branch does.`,
			noindex: true,
		},
		`<div class="wrap page"><h1>Page not found</h1><p class="lede">A space lives at <code>/@&lt;github login&gt;/&lt;name&gt;/</code>. It may have been removed by its publisher. <a href="${root}/">See the newest spaces</a>.</p></div>`,
	);
}

/** The public index of every space, for agents and scripts: /spaces.json. */
export function spacesJson(base: string, spaces: Space[]): string {
	return JSON.stringify(
		spaces.map((s) => ({
			url: `${base}/${spacePath(s)}`,
			handle: s.handle,
			slug: s.slug,
			title: s.title,
			description: s.description,
			kind: s.kind,
			versions: s.versions,
			updated: s.updated,
			...links(s),
		})),
		null,
		2,
	);
}
