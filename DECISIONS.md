# Decisions to review

Choices made while building milestone 2 without Kate on December 17, 2026. Each can be changed; none is published (GitHub Pages is off).

## Site structure

1. **Seven pages:** Overview, Venues, arXiv, Peer review, Policies, Publications, Methods, with the same header and navigation (`site/assets/common.js`). The header also links back to katherine-atwell.github.io in the footer rather than as a nav button.
2. **Plain HTML, CSS and JavaScript, no build tool.** Observable Plot 0.6.16 and d3 7.9.0 load from jsDelivr. `scripts/build_site.sh` copies `site/`, `data/` and `config/` into `_site/`.
3. **Deploy workflow written but inactive** (`.github/workflows/pages.yml`). It deploys `main` once Pages is turned on, and again after each monthly data update.

## Overview (headline chart)

4. **Default selection:** ICLR, NeurIPS, ACL, EMNLP, CHI and arXiv (all CS). At most 8 series at once; each keeps its color while selected.
5. **Default view is "relative to first year (= 100)".** The base is each series' first year with data (2020 where available, otherwise noted, e.g. "base 2022" for NeurIPS submissions). Acceptance rate has no relative view.
6. **Three metrics, not two:** submissions, accepted papers and acceptance rate. Accepted papers was added because it's the only complete series (DBLP covers every year), while official submission counts have gaps.
7. **Accepted papers come from DBLP; submissions and rates from official figures.** Mixing sources within one series was avoided.
8. **Release milestones removed (December 19)**; the code is in git history and `data/events.csv` is kept. Earlier design: 8. **Each release has its own label**: a small box in a row above the chart, joined to its dashed line by a pointer (December 19; this replaced numbered markers and a key). Boxes stack in rows so close releases never overlap, and each links to its source.
9. **arXiv lines are straight and thinner** than conference lines, so monthly noise reads as background.

## Venues page

10. **Small multiples, one bar chart per venue**, each on its own y-axis by default with a "same scale for all" option. This avoids needing more than 8 colors.
11. **Includes AAAI, IJCAI and the Findings series**, with plain-language caveats for AAAI and IJCAI.
12. **Seven metrics:** accepted papers, submissions, acceptance rate, desk rejections, unique authors, papers per author, and share of papers with a prolific author (5+ papers at the venue that year).

## arXiv page

13. **Default view: papers per month, unsmoothed, all five categories**, with 3- and 12-month averages and a relative view.
14. **A second chart shows each category's share of all CS** (12-month average). Shares overlap because of cross-listing; the note says so.

## Peer review page

15. **ICLR outcomes as stacked bars** (accepted, rejected, withdrawn, desk-rejected), as counts or shares.
16. **Desk-rejection rates as dots for every published venue-year**, with lines only between consecutive years so gaps stay visible. Different submission bases are noted on hover; venues are compared with a caution.
17. **Integrity checks and the reading list on peer review and agentic tools are shown, labelled "Draft"**, from `data/integrity_checks.csv` and `data/studies.csv`. They come from web searches and the PLAN, not yet read in full.
18. **Review scores section is a placeholder** describing what's planned.

## Policies page

19. **Timeline of policies by venue, colored by category**, linking to cards. Policies are placed at the deadline of the first conference they applied to. **CVPR, ICCV and other venues not in our venue data are placed at October 1 of the previous year**, an estimate.
20. **Category names** (submission limit, reviewer obligation, LLM use and integrity, AI-assisted review, preprint moderation, submission requirement) were chosen by me.

## Publications page

21. **Kept empty on purpose.** Your reading list (`ai-research-publications.md`) stays private until you've checked the descriptions; the page shows a placeholder. To publish, fill `data/publications.csv` (columns: topic, citation, url, venue, peer_reviewed, covers).

## Methods page

22. **Written from the docs and plan**: sources, definitions, checks, known limits and update schedule.

## Grapher layout (December 19, after "make it look more like Our World in Data")

23. **Every chart sits in one frame** (`site/assets/grapher.js`): title and subtitle, Chart/Table tabs, controls on the right, the chart, a time-range slider with play, then source, note and four buttons (CSV, PNG, copy link, full screen). The plum/lavender theme stays.
24. **A searchable selection sidebar** replaces the venue chips, with "Selected" at the top, groups below, sort by name or value, and a light bar behind each row showing its value. On phones it moves under the chart.
25. **The relative view now rebases to the start of the timeline** (dragging the start year changes the base), as OWID's relative mode does. Before, the base was always each series' first year.
26. **Each view is saved in the URL** (metric, scale, selection, years), so the share button copies a link to exactly what's on screen.
27. **The arXiv page's two charts became one**, switched with "Show: Papers per month / Share of all CS".
28. **"Settings" menu** holds the policy marker toggle.
29. **"What you should know about this data" sections** (Overview, arXiv) answer common questions in plain language.

30. **Comparison view is "percent change since the start year"** (0% baseline, "+300%"), replacing "relative to first year (= 100)". It's the same math, now matching the sidebar's percentages. Applies to Overview and arXiv.
31. **Hover follows the nearest line, as drawn.** The tooltip and a small dot sit on the spot of the line under the pointer; a ring marks the data point the tooltip describes (the nearest one along that line). Matching uses the drawn curve, not straight chords between points, and the pointer's position is converted with plain bounding-box math (as Observable Plot does), not getScreenCTM, which browsers disagree on when the page is scrolled. Nothing shows more than about 22px from a line; where two lines overlap, the closer one wins. Earlier versions picked the nearest data point, which jumped far from the cursor on steep lines. (A later report of a vertical offset turned out to be an artifact of the automated Playwright window, not the page; it works in a normal browser.)

32. **Scripts and styles carry a content hash in their URLs** (`?v=...`, added by `scripts/build_site.sh`), so a browser can't pair a cached old script with a newer one. Cause: with no cache headers, a stale `grapher.js` plus a new `overview.js` broke the whole page (dead buttons, old hover). The local preview (`python3 scripts/serve.py`) also sends `no-store`.

## Not done yet

- Dark mode: the site uses your website's fixed light-window theme, so there is no dark mode.
- Mobile layout is responsive but only lightly checked.
- Later milestones: OpenReview review scores, CSCW, citations, institutions, quality signals, detector false positives, career stage.

29. **Overview splits conferences and arXiv (December 19).** A "Conferences | arXiv" switch picks the view; each keeps its own venue selection, and the arXiv view shows only submissions (arXiv has no acceptance figures). The `source` URL parameter records the view. The planned timeline overlay on the Policies page was dropped for now.
