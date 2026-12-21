# North star: Pages

Serves the org North Star: [docs/NORTH_STAR.md](https://github.com/flisk-sh/.github/blob/main/docs/NORTH_STAR.md).
Pages is how an agent's finished page becomes a link a person can open, so the number a visitor feels is the wait
between "publish" and "the link works".

- **Metric:** median seconds from a one-click publish request to the page being live on pages.flisk.si.
- **How it is measured:** `node docs/bench/north-star.mjs` reads the public GitHub Actions API of this repository (no login).
  A one-click publish starts the `Publish (anonymous)` workflow, which checks the page, commits the space and deploys
  the site in one run, so that run's wall-clock time (`run_started_at` to `updated_at`, successful runs only) is the wait.
  `gel north-star --measure` runs it and writes `docs/bench/north-star.json`.
- **Value:** the median of the newest 30 successful runs.
- **Baseline:** the median of the oldest 30 successful runs of the same workflow (the first publishes, from 2026-10-28),
  measured the same way. It is a recorded prior run, not an estimate.
- **Target:** ratio 1.5, lower is better: publish and deploy in two thirds of the time of the first publishes, about 21 s.
  On the first measurement the publish was *slower* than the baseline (see `docs/bench/north-star.json`), so the target is not met:
  the run spends its time installing dependencies and building the whole site, which a cache and a smaller build could cut.
- **The brief:** `docs/gel.json` "brief" answers what, who, why, how, where and when, and `node docs/bench/brief.mjs` writes the six
  numbers to `docs/brief.json`, each with the URL it was read from (the GitHub refs API, the npm download API,
  `https://pages.flisk.si/spaces.json`, and this north star). Nothing is typed by hand.

**Limits:**
- Run time is the product's own part of the wait. The page opens a moment after the deploy step ends, and a CDN may serve a
  cached copy for up to ten minutes (`cache-control: max-age=600`), which this does not time.
- Publishes made with a GitHub login go through a pull request and are not in this number.
- A failed run is not in the median. It is counted in the brief as the share of runs that succeed, which also holds
  publishes the page checks refused on purpose, so 100% is not the goal.
- "Publishers" counts the anonymous publisher once, however many people use it. The product has no visitor counter this
  repository can read, so no visitor number is claimed.
