# 0002. Anonymous spaces open by their link and stay out of the lists

Date: 2026-12-25. Status: accepted by the owner on 2026-12-25. For [#417](https://github.com/flisk-sh/pages/issues/417).

## Context

Anyone can publish a page without signing in, at `/@anon/<id>/`. On 2026-12-25 the repository had 239 space branches, 143 of them
anonymous. A student who looked for an example found near-identical adverts for a chat widget, and so does an AI that reads `llms.txt`.

The home page already leaves anonymous spaces out of its showcase. `spaces.json`, `llms.txt`, the sitemap and the page of `@anon`
still list them, so an advert gets links from our site for free. Pages is not for advertising (#411).

## Decision

1. An anonymous space is in none of these: `spaces.json`, `llms.txt`, the sitemap, or a page that lists all of `@anon`.
2. It still opens by its link and can still be reported. Nothing is deleted.
3. To be listed, a publisher signs in with GitHub.
4. A test says so for each list.

## Considered options

- **Judge each page and hide only the adverts.** Rejected: a person or a model would have to read every page, and be right.
- **Stop anonymous publishing.** Rejected: a page without an account is why many people try Pages.
- **Mark them `noindex` too.** Not decided here. Leaving the lists comes first.

## Consequences

- An honest anonymous page is also harder to find. Its address works as before.
- A tool that looks for an anonymous space in `spaces.json` does not find it. `pages publish --wait` did that for an update, so it now
  reads the version from the page itself. Until that version is on npm, the installed command waits five minutes and then says the
  page is not live yet, although it is.
