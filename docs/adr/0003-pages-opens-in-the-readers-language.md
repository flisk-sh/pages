# 0003. Pages opens in the reader's language

Date: 2026-12-27. Status: accepted. The owner asked for the language work on the remaining sites (flisk-sh/.github ADR 0016 and 0017).

## Context

All flisk.si sites take the language in one order: the address, the choice made in a menu on any site (`flisk_lang` cookie), the
browser, English. Pages kept its own choice in `localStorage` and never looked at the browser. The other sites change the page in
place. Pages is static files, so nothing on a server can do that.

## Decision

1. A short script on the English pages opens the Hindi page for a reader who chose Hindi, on any English page that has one.
2. **The browser's language counts on the home page only.** Any other address stays what it is, so a shared link does not jump for
   someone who chose nothing. Learn does the same.
3. Only a click in the picker writes the cookie. `?lang=en` and `?lang=hi` count for that one page.
4. A Hindi page never moves the reader. Every page keeps its own address, `canonical` and `hreflang`, so search engines find both.
5. The site now says "no tracking cookies" instead of "no cookies", because the choice is a cookie.

## Considered options

- **A Worker in front of the site.** Rejected: a server for one header, and the site stops when its limit is reached.
- **The browser's language on every page.** Rejected: a link to an English page would open another address.

## Consequences

- A Hindi reader on the home page sees the English one for a moment before the move.
- A choice kept in `localStorage` (`pages-lang`) is no longer read. That reader picks once more.
