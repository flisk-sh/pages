# 0004. The bar says how many more pages a person has

Date: 2026-12-27. Status: accepted. From flisk-sh/analytics ADR 0021 (five points less bounce on ten sites), whose scores the owner approved.

## Context

Of 47 visits to pages.flisk.si in the 30 days to 2026-12-27 14:20 UTC, 85% ended after one page. Many people land on somebody's page from
GitHub, read it and leave. The bar in the corner of every page has a link to everything that person published, but it only says
`@name`, so it looks like a signature and not like a way to more.

## Decision

1. When the person has other listed pages, the link says how many: `3 more by @name`. With none it stays `@name`.
2. Only listed pages count, so an anonymous, private or hidden page is never hinted at (ADR 0002).
3. A private page keeps `@name`: its reader was invited to one page.
4. The number is made when the site is built, like the rest of the bar.

## Considered options

- **Show the other pages under the page.** Rejected: the page belongs to its publisher, and we add nothing to it but the bar.
- **A second link next to `@name`.** Rejected: the bar already has nine, and on a phone it takes several lines.

## Consequences

- The bar gets a few characters wider for people with more pages.
- Goal: 80% or less. 47 visits a month prove nothing alone, so this site counts in the sum of the ten. Look on the 14th and 30th day after
  this is live and write the result here.
