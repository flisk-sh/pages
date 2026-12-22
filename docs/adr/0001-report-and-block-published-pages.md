# 0001. Anyone can report a published page; a person decides; a block leaves a record

Date: 2026-12-22. Status: accepted. An engineering reading of the law, not legal advice: a lawyer has not reviewed it, Flisk has
not registered a DMCA agent, and nothing here claims compliance. Follows [flisk-sh/gel ADR 0020](https://github.com/flisk-sh/gel/pull/506), rule 8.

## Context

pages.flisk.si publishes other people's pages at `/@<github login>/<name>`. The site is static files on GitHub Pages, built from
one git branch per page. Before this change a page carried a Report link to a **public GitHub issue**, and a maintainer could
delete the branch with the `remove` label. That left four gaps against rule 8 (a way to report, a contact a person reads, a record
of what was done):

- A copyright or personal-data report needed an email or private details, and a public issue is the wrong place for them.
- Deleting a branch kept no record of the reason or the date, and told the publisher nothing.
- Nothing could stop a publisher, only one page.
- `/privacy` and `/terms` did not exist.

The sources are DSA Article 16 (notice and action), Article 17 (statement of reasons) and US DMCA section 512(c)(3) (what a notice holds).

## Decision

1. **A report form at `https://pages.flisk.si/report`.** A plain HTML form: page address, reason (copyright, illegal, personal
   data, other), an explanation, name and email (both required for copyright, with the two section 512(c)(3) statements ticked).
   No account, no JavaScript, no third-party request; the page sets `default-src 'none'`. A hidden field catches bots.
2. **The form posts to `publish.flisk.si/v1/report`** (the existing publish Worker). It limits each address to 3 reports an hour and
   10 a day, and all addresses to 60 an hour, on counters of its own, so reports cannot use up the publishing budget. The counters
   are in Cloudflare's cache, which the free plan includes, and expire in a day.
3. **The channel is a GitHub issue, with the private part locked.** The Worker locks the explanation, name and email with the
   operator's public key (RSA-OAEP wrapping an AES-GCM key) and sends a `repository_dispatch`. `report.yml` opens an issue labelled
   `report` that holds the address, the reason, a reference and the date, plus the locked text as an invisible comment. The
   operator reads it with `bun scripts/reports.ts show <issue>` and the private key, which lives in the operator's home folder and
   in no repository. So the email is never in a public issue, an event payload, a workflow log or a Worker log, and the people who
   already watch the repository get the notification.
4. **A report never removes a page.** A person reads it and decides. To block, they run
   `bun scripts/block.ts block <handle|handle/slug> --reason … --note "…" [--report <ref>]` and open a pull request. The entry in
   `services/app/web/src/blocked.json` holds the target, the reason (copyright, illegal, personal-data, abuse, other), the date and a
   note written for the publisher with no reporter details. The file is public and git history keeps what was later removed, so it
   is the record and the statement of reasons. `unblock` removes the entry.
5. **A blocked address shows a neutral page.** The build skips the page's files, so nothing of it is served, and writes at its
   address a page that says 451, the date and the reason, and links the Appeal issue template. A blocked publisher's profile and
   every page of theirs get the same. `publish-pr.ts` refuses a new pull request for a blocked page or publisher and says why.
6. **The report link comes from the corner bar the site already adds to every page**, so the publisher's HTML is not changed, and
   from the footer of the listing. Both point at the fixed address `/report`, with the page's address in `?space=`.
7. **`/privacy`** lists what Pages stores, read from the code, links the shared terms at `https://flisk.si/terms/`, and gives end
   dates. The locked text of a report is erased 180 days after the issue is closed, and from an open one after a year, by a weekly
   workflow (`report-expire.yml`). The issue stays as the record of the address, reason and date.

## Considered options

- **Cloudflare Email Workers (`send_email`) or a mail API.** The most direct channel for a person, but it needs Email Routing set up
  and a verified destination in the Cloudflare account, which only the owner can do, and a mail provider key. Rejected for now;
  it can replace the issue later without changing the form.
- **A private repository or private issues for reports.** The Worker's token is limited to flisk-sh/pages, and a second repository
  needs a second grant. Rejected. GitHub private vulnerability reports are for security holes and would mix the two.
- **Cloudflare KV or D1 for report text.** Private and with a built-in expiry, but it needs a new namespace created by the owner,
  and an authenticated reader. Locked text inside the issue needs neither.
- **Keeping the public issue form as the only route.** Rejected: it publishes the email and the complaint.
- **A `mailto:` link.** The address would be scraped, there would be no record and no limit. Rejected.
- **Hiding a reported page at once.** Rejected by the task and by DSA's idea of notice and action: a stranger could take down anyone's
  page with a report. Only a person's decision blocks.
- **A Cloudflare Worker in front of pages.flisk.si so that a block answers 451, and so that the Report link can be injected at the
  edge.** Rejected: every page view would be a Worker request against the 100,000 a day the free plan gives all Flisk sites.
  GitHub Pages cannot send 451 or 410, so the neutral page is a file served with 200, marked `noindex`, and says 451 in words.
  This is a known gap; a crawler may keep a stale copy until it refetches.
- **Injecting the link into each page's own HTML or asking publishers to add it.** Rejected: the bar is already added at build time
  to every page, so one change covers all 177.
- **Deleting the branch (the `remove` label) as the way to act on a report.** Kept for a publisher's own removal. Not used for
  reports because it leaves no reason, no date and no notice to the publisher.
- **Asking the reporter for ID, or a signature on paper.** Rejected: more data than needed. For copyright we ask for a name, an
  email and two ticked statements, which are the section 512(c)(3) elements that matter for acting, and tell the reporter we
  keep it for 180 days.

## Consequences

- The owner must put the **private key** somewhere safe. It was made on the operator's machine at
  `~/.config/flisk-pages/report-private.jwk`. If it is lost, locked text cannot be read, so back it up outside the repository.
- A report reaches a person only if someone reads the `report` issues. GitHub notifications for the repository do this today;
  a mail channel (above) would be better and is the next step.
- Rule 8 also asks for a copyright agent. Pages has none registered, and the report page says so. Registering one is the
  owner's decision (and the shared terms on flisk.si are another session's work).
- A blocked publisher can publish under another login. A person who sees that blocks the new one; there is no automation.
- Anonymous one-click pages (`/@anon/<id>/`) are blocked by `anon/<id>`; the publisher has no account to tell, so the neutral page is the notice.
- The privacy page names two outside images (publisher pictures from GitHub, a badge from devhunt.org). ADR 0020 rule 4 says to serve
  them ourselves; that is left to the GEL session's fonts and assets work.
- Messages are in English only; the home page has a Hindi version, the legal pages do not.
