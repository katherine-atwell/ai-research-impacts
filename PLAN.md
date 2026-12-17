# AI Research Impacts: build plan

Draft, December 17, 2026. A dashboard at https://katherine-atwell.github.io/ai-research-impacts/ tracking how research output in AI, NLP and HCI has changed since generative AI, and what venues have done about it.

## 1. Questions the dashboard answers

1. How has the number of papers changed, per venue and per arXiv category, before and after late 2022?
2. Is growth coming from more authors, or from the same authors writing more papers?
3. Where venues publish submission and review data, how have submissions, acceptance rates and reviews changed?
4. What policies have venues and arXiv adopted in response, and what evidence is there that they work?

Data starts in 2020 for now (arXiv from January 2020, conferences from their 2020 editions); it can be extended back later.

The dashboard describes trends. It does not claim that AI caused them; the Methods page says why (see section 6).

## 2. Scope of version 1

| Group | Sources | Granularity |
|---|---|---|
| AI conferences | NeurIPS, ICML, ICLR, AAAI, IJCAI | per year: submissions, accepted papers, acceptance rate |
| NLP conferences | ACL, EMNLP, NAACL | per year: submissions, accepted papers, acceptance rate |
| HCI conferences | CHI, UIST, CSCW | per year: submissions, accepted papers, acceptance rate |
| arXiv | cs.AI, cs.LG, cs.CL, cs.HC, and all of cs as a baseline | new submissions per month |

Submissions and acceptance rates appear only for venue-years where the venue published them (or where they can be counted on OpenReview). Missing years are left blank, never estimated, and the chart marks the gap. Accepted-paper counts come from DBLP for every venue.

Other CS areas (vision, systems, security, theory and the rest) come later, using the same pipeline.

## 3. Data

### Sources

| Source | What we take | How | Status |
|---|---|---|---|
| DBLP | papers per venue per year, author lists | monthly full XML dump (`dblp.xml.gz`); the search API blocked a quick test with a bot check | to build |
| arXiv | monthly submission counts per category | arXiv API query counts per category and date range (`totalResults`); tested on cs.CL | to build |
| OpenReview | submissions, decisions and reviews for ICLR, NeurIPS, ICML in the years they used it | official `openreview-py` client; a plain request hit a bot check, so this needs testing | version 1 for submission counts; reviews in milestone 5 |
| Venue reports | submission counts and acceptance rates where not on OpenReview | entered by hand into `data/venue_stats.csv` from chairs' reports, proceedings front matter or the venue's site, one source link per row | version 1 |
| ARR peer-review data (ACL venues) | reviews and meta-reviews from ACL Rolling Review, released with author and reviewer consent: ARR-2024 (1,063 reviews, 480 meta-reviews, 1,807 papers), ARR-2025 (first release including non-accepted submissions), ARR-2026. Listed at [arr-data.aclweb.org/resources](https://arr-data.aclweb.org/resources/), hosted on TUdatalib | download by hand; the TUdatalib record pages refused an automated fetch, so formats and license still need checking in a browser. A sample of consenting papers, not every submission, so it suits review-quality analysis rather than submission counts | milestone 5 |
| csconfstats ([site](https://csconfstats.xoveexu.com/), [repo](https://github.com/Xovee/cs-conf-stats)) | main-track submissions and acceptances for 101 CS conferences, 3,000+ editions; e.g. CHI 1982–2026 | finds candidate numbers and the official sources behind them. Its [collection policy](https://github.com/Xovee/cs-conf-stats/blob/main/docs/data-collection-policy.md) prefers official evidence, counts main track only and excludes desk rejects. Its data file (`data/conf.json`) has no per-year source links, and recent sources are kept in [Need-Check.md](https://github.com/Xovee/cs-conf-stats/blob/main/Need-Check.md). The repo has no license, so we don't copy its data; we cross-check against it and cite the official source | version 1 |
| Community compilations | other acceptance-rate tables kept on GitHub and similar | used only to find official sources, never cited as the source | as needed |

### Measures

- Papers per venue per year, and year-on-year change.
- Submissions and acceptance rate per venue per year, where published. Acceptance rate is accepted ÷ submitted for the main track, using the venue's own figures so it matches what the venue reported.
- Desk rejections are recorded separately where a venue reports them, since venues differ on whether they count in "submissions". For example, CHI 2025 received 5,020 submissions, 9.3% were desk-rejected, and csconfstats records 4,668 as the review pool. The rate shown says which definition it uses. Rising desk rejections are themselves a sign of the influx.
- Unique authors per venue per year, papers per author, and the share of papers from authors with many papers that year (from DBLP author lists).
- arXiv new submissions per month per category, with cs as the baseline.
- From OpenReview, later: reviews per paper, review length.

Every data file records when it was fetched and from where.

### Pipeline

- A GitHub Action runs monthly (and on demand). Python scripts download the data, compute the measures, and commit small JSON files to `data/`.
- The dashboard only reads those files; it makes no API calls in the browser.
- Raw downloads are not committed; only derived counts are.

## 4. Site

Plain static HTML, CSS and JavaScript served by GitHub Pages, styled like katherine-atwell.github.io (plum background, lavender-framed windows, Lexend). Charts with one small library loaded from a CDN (Observable Plot or Chart.js; decide in milestone 2).

| Page | Contents |
|---|---|
| Overview | headline charts: venue growth and arXiv growth, with policy dates marked on the timeline |
| Venues | per-venue papers, authors and papers-per-author, filterable by group |
| arXiv | monthly submissions per category |
| Policies | one card per policy (section 5) |
| Publications | the reading list, filterable by topic and by peer-reviewed or not |
| Methods | sources, definitions, update schedule and caveats |

The website's Side Projects card links here once the site is live.

### Headline chart (Overview page)

- **One time-series chart** with a venue picker: any mix of conferences and arXiv categories, grouped as AI, NLP, HCI and arXiv. AAAI and IJCAI are left out of this chart (decided December 17, 2026): their DBLP counts include other tracks and they rarely publish official totals, so they appear only on the Venues page with that caveat.
- **Metric toggle:** submission volume or acceptance rate. arXiv has no acceptance rate, so arXiv series are greyed out in that view.
- **Comparable scales:** a "relative to 2020" option (2020 = 100) so a venue with 30,000 submissions and one with 3,000 can share an axis. arXiv is monthly and conferences yearly; both appear, with conferences drawn as points.
- **Timed by submission deadline:** each conference-year is placed at its main submission deadline, not the conference date, so it lines up correctly with events. This needs a `deadline` column in `venue_stats.csv`.
- **Event markers:** vertical lines for notable releases, kept in `data/events.csv` (date, label, source link) so they can be edited without touching code. Candidates, each to be checked against the company's own announcement before publishing: ChatGPT (Nov 30, 2022), GPT-4 (Mar 2023), Claude 3 (Mar 2024), Claude Code research preview (Feb 2025), OpenAI's Codex coding agent (2025; distinct from the 2021 Codex model), and other major model releases. Markers show timing, not cause.
- **Policy markers:** policies from `data/policies.csv` also appear on the timeline, styled differently from release markers (for example, a small flag on the venue's line rather than a full-height line). Only policies of the venues currently selected are shown, so picking ICLR shows ICLR's submission cap and LLM rules at the deadlines where they took effect. Clicking a marker opens its policy card. Both marker types can be switched on and off.

### Peer review section

A separate page, not the headline: average review score, score spread, review length, reviews per paper, and reviewer load, per venue and year. Only for venues whose reviews are public. ICLR publishes reviews for all submissions; most other venues only for accepted papers, which would bias averages, so those are marked or left out. Scores are never averaged across venues, because scales differ (and some changed over time); each chart states its venue's scale. This page also holds the integrity-check table and the researcher surveys on peer review.

**Desk rejections** get their own chart here, not in the headline toggle. ICLR is a full yearly series from OpenReview (2020–2026). CHI, CVPR, AAAI, ACL and possibly IJCAI appear as labelled points for the years their chairs published numbers. Each point says what the venue counted (for example, ACL 2026's cases were caught at camera-ready, after acceptance), and venues that don't publish desk rejections are listed as such.

## 5. Policies and their effectiveness

Each policy gets a card: what it is, venue, date, stated reason, source link, the evidence about whether it works, and what the dashboard itself can measure. Evidence is labelled by strength: **peer-reviewed study**, **venue's own report**, or **our descriptive data**. Before-and-after charts on a card are descriptive, not proof that the policy worked.

### Starting list (confirm each against the venue's own pages before publishing)

| Policy | Venue and date | What we could measure | Evidence so far |
|---|---|---|---|
| Review articles and position papers must be peer reviewed before posting in CS | arXiv, announced Oct 31, 2025 ([arXiv blog](https://blog.arxiv.org/2025/10/31/attention-authors-updated-practice-for-review-articles-and-position-papers-in-arxiv-cs-category/)) | monthly cs submissions whose titles or abstracts identify them as surveys or position papers, before and after | none found yet |
| Cap on submissions per author | CVPR 25 per author ([CVPR 2027 guidelines](https://cvpr.thecvf.com/Conferences/2027/AuthorGuidelines)); AAAI-26 10 per author ([AAAI-26](https://aaai.org/conference/aaai/aaai-26/submission-instructions/)); ICLR 2026 20 per author ([ICLR 2027 policies](https://blog.iclr.cc/?p=1150)) | papers-per-author distribution before and after; desk rejections where reported | a 2025 study of ICLR desk rejections ([arXiv 2506.20141](https://arxiv.org/abs/2506.20141)), preprint |
| Reciprocal reviewing tied to submissions | ICML 2027 ([ICML](https://icml.cc/Conferences/2027/ReciprocalReviewingAndSubmissionQuotas)) | reviewer pool size, reviews per reviewer (OpenReview) | none found yet |
| Penalties for irresponsible or late reviewers (desk rejection of their own papers) | CVPR 2025 onward ([CVPR 2025 changes](https://cvpr.thecvf.com/Conferences/2025/CVPRChanges)); ICCV 2025 ([ICCV](https://iccv.thecvf.com/Conferences/2025/Changes)); NeurIPS 2025 withholds reviews from late reviewers ([NeurIPS blog](https://blog.neurips.cc/2025/05/02/responsible-reviewing-initiative-for-neurips-2025/)) | late or missing reviews, review length (OpenReview) | CVPR 2025 desk-rejected 19 papers under the rule (venue report); a position paper argues sanctions should be graduated ([arXiv 2608.14571](https://arxiv.org/abs/2608.14571)) |
| LLM disclosure, and desk rejection for hallucinated references | ICLR 2026 ([ICLR blog](https://blog.iclr.cc/2025/11/19/iclr-2026-response-to-llm-generated-papers-and-reviews/)); ICML 2026 reviewer LLM policy ([ICML](https://icml.cc/Conferences/2026/LLM-Policy)) | desk-rejection counts the venues report | ICLR's retrospective reports desk-rejecting papers with confirmed hallucinated references ([ICLR retrospective](https://blog.iclr.cc/2026/03/31/a-retrospective-on-the)), venue report |
| AI feedback to reviewers | ICLR 2025 | from the study only | randomized study, Thakkar et al. 2026, *Nature Machine Intelligence* (peer-reviewed; in the reading list) |
| AI reviews alongside human reviews | AAAI-26 pilot | from the study only | Biswas et al. 2026 (preprint; in the reading list) |
| LLM-use policies tested by experiment | ICML 2026 | from the study only | Kim et al. 2026 (preprint; in the reading list) |

Still to research: ACL Rolling Review and CHI policies, NeurIPS submission limits, and policies outside CS for comparison.

### Integrity checks: how venues catch invented references and AI-written reviews

A table on the Policies page: what each venue checks, how (tool or method), whether a person confirms before acting, what happened, and the source. Found by web search on December 17, 2026; confirm each against the venue's own page.

| Venue | What they check | How | Outcome | Source |
|---|---|---|---|---|
| ACL 2026 | citations to non-existent work, at camera-ready | an automated system flags; program and senior area chairs confirm each one by hand | over 100 papers flagged; after review by the ACL executive, affected papers go back through resubmission instead of being desk-rejected | [ACL statement](https://2026.aclweb.org/acl_statement/) |
| ICLR 2026 | hallucinated references in papers; likely LLM-written reviews | detectors used only for triage; references checked against real papers; appeal channel | papers with confirmed invented references desk-rejected | [ICLR retrospective](https://blog.iclr.cc/2026/03/31/a-retrospective-on-the); Fortune reports ICLR hired GPTZero to check later submissions ([Fortune](https://fortune.com/2026/01/21/neurips-ai-conferences-research-papers-hallucinations/)) |
| NeurIPS 2025 | no venue check found | an outside audit by GPTZero, a company that sells detection tools, of all 4,841 accepted papers, with each flag checked by a person | about 100 invented citations in 51–53 accepted papers (about 1%); NeurIPS said this doesn't necessarily invalidate the papers | [GPTZero](https://gptzero.me/news/neurips/), [The Register](https://www.theregister.com/2026/01/22/neurips_papers_contaiminated_ai_hallucinations/), [arXiv 2602.05930](https://arxiv.org/abs/2602.05930) |
| ICCV 2025, CVPR 2025– | irresponsible reviews, including LLM-generated ones (ICCV lists these as examples) | area chairs flag reviews; chairs decide | the reviewer's own papers can be desk-rejected | [ICCV 2025](https://iccv.thecvf.com/Conferences/2025/Changes), [CVPR 2025](https://cvpr.thecvf.com/Conferences/2025/CVPRChanges) |
| ACSAC 2025 (security) | invented citations | the program chair built an open-source checker after spotting them | example from outside AI/NLP/HCI | [BU news](https://www.bu.edu/eng/2026/06/17/fictional-bibliographies/) |

Tools and methods to describe, with what each checks against and its known error rates:

- **CheckIfExist**, open-source, checks references against Crossref, Semantic Scholar and OpenAlex ([arXiv 2602.15871](https://arxiv.org/abs/2602.15871)).
- **HalluCiteChecker**, a lightweight toolkit, AACL-IJCNLP 2026 demo ([PDF](https://aclanthology.org/2026.aacl-demo.5.pdf)).
- **CiteAudit**, a benchmark and detector; reported to catch all 2,500 forgeries but wrongly flag 167 real citations ([The Decoder](https://the-decoder.com/hallucinated-references-are-passing-peer-review-at-top-ai-conferences-and-a-new-open-tool-wants-to-fix-that/)).
- **GPTZero Hallucination Check**, commercial.
- **Fuzzy title matching plus manual checks**, used in a study of NAACL, ACL and EMNLP 2024–2025 papers, which argues detections alone shouldn't lead to penalties ([arXiv 2601.18724](https://arxiv.org/abs/2601.18724)).

Still to look for: what ARR, NeurIPS 2026, ICML and CHI use, and any published accuracy figures from the venues themselves.

### Researchers' use of agentic tools (reading-list topic)

Found by web search on December 17, 2026; not read in full. Much of the survey evidence comes from AI companies, which should be labelled.

| Study | What it covers |
|---|---|
| Anthropic, "Coding agents in the social sciences" ([overview](https://www.anthropic.com/research/coding-agents-social-sciences), [working paper](https://www.anthropic.com/research/working-papers/2026-03/coding-agents-in-the-social-sciences.pdf), [trial](https://www.anthropic.com/research/social-science-rct)) | survey of social scientists (sample sizes differ between sources) and a randomized trial giving 400 non-users Claude Code; company research |
| OpenAI, "Research acceleration: the jagged frontier" ([post](https://openai.com/index/research-acceleration-jagged-frontier/)) | survey of 101 OpenAI research staff; company research |
| "Integrating AI Coding Agents Into Scientific Research" ([arXiv 2611.23334](https://arxiv.org/abs/2611.23334)) | physical sciences; bottleneck shifts from writing code to checking it |
| Argonne National Laboratory, CHI 2025 ([arXiv 2501.16577](https://arxiv.org/abs/2501.16577)) | surveys, interviews and usage logs of an internal generative AI tool |
| Atlas ([arXiv 2610.30548](https://arxiv.org/abs/2610.30548)) | interviews with 12 researchers about long-running agent tasks |
| "Shared Understanding in Human-AI Teams" ([arXiv 2611.27746](https://arxiv.org/abs/2611.27746)) | one team's move to an agent workflow |
| O'Brien 2025 (CHI), already in the reading list | how scientists use and check AI-written code |

### Researcher views on peer review

A topic for the Publications page, and possibly a chart where results can be compared: how CS researchers feel about peer review, not just how they use AI. Found by web search on December 17, 2026; none read in full yet, and peer-review status needs checking.

| Study | Who | What it covers |
|---|---|---|
| Rao, Payan, McCallum and Shah 2025, "ML Researchers Support Openness in Peer Review But Are Concerned About Resubmission Bias" ([arXiv 2511.23439](https://arxiv.org/abs/2511.23439)) | 2,385 ML reviewers and authors | open reviewing; most think it deters "AI slop" submissions (71.9%); split on venues generating official AI reviews (56% opposed) |
| ACL Findings 2026 study of preprints and fairness ([PDF](https://aclanthology.org/2026.findings-acl.222.pdf)) | survey of 75 NLP researchers, 14 interviews, 1.9k reviews | whether knowing the authors sways reviewers; finds anonymity periods largely ineffective |
| Jakobsen and Rogers 2022, paper-reviewer matching ([arXiv 2205.01005](https://arxiv.org/abs/2205.01005)) | 180 NLP authors, reviewers and area chairs | what researchers want reviewer assignment to rely on |
| CHI 2023 post-conference survey ([SIGCHI on Medium](https://medium.com/sigchi/chi-23-overview-of-the-post-conference-survey-9d356a3a04cc)) | CHI 2023 attendees | preference for revise-and-resubmit over rebuttals; a venue report |
| CHI 2026 "Insights into the paper track reviewing" ([CHI 2026](https://chi2026.acm.org/2026/04/14/insights-into-the-paper-track-reviewing/)) | CHI 2026 paper track | reviewing load: 7,177 people reviewed while 16,465 authors didn't; a venue report, not a survey |
| Software engineering community survey 2017 ([arXiv 1706.07196](https://arxiv.org/abs/1706.07196)) | authors and reviewers at a leading SE venue | perceptions of and attitudes towards peer review; older baseline |
| Shah, survey of peer review research, updated 2025 ([PDF](https://www.cs.cmu.edu/~nihars/preprints/SurveyPeerReview.pdf)) | literature review | wider evidence, incl. reviewer disagreement in the NeurIPS 2021 experiment |

Still to look for: NeurIPS or ICML author and reviewer surveys, and ACL's own community surveys.

## 6. Methods and caveats

- Growth started before generative AI, so compare against the pre-2022 trend, not against zero.
- DBLP and venues change over time (new tracks, merged proceedings, workshops). Count main tracks only and log every change. Treny Ortega 2026, "Five measurement traps that can manufacture an AI era in bibliometric data" (in the reading list), is the checklist for this.
- Policies often arrive together, so a before-and-after change can't be credited to one policy.
- Following the reading list's rule, charts use only peer-reviewed numbers or our own counts. Preprints and publisher surveys are listed but not charted.

## 7. Milestones

1. **Pipeline:** DBLP and arXiv scripts, monthly Action, JSON in `data/`; `venue_stats.csv` filled in with sourced submission counts and acceptance rates.
2. **Site skeleton:** pages, shared style, Overview and Venues charts. Turn on GitHub Pages.
3. **Publications page** from the reading list, after you check the "(not read in full)" descriptions.
4. **Policies page** with the cards above, each source confirmed.
5. **Review data:** OpenReview reviews for ICLR, NeurIPS and ICML, and the ARR releases for ACL venues (submission counts arrive in milestone 1).
6. **Link from the website** Side Projects card, then add other CS areas.

## 7b. Later additions (after the initial site)

- **Paper-quality signals:** venue-reported counts of invented references and desk rejections (tables); outside audits such as GPTZero's NeurIPS 2025 scan, labelled as such; peer-reviewed estimates of AI-written text over time, charted as estimates; retractions and corrections from Crossref (which now includes the Retraction Watch database). Possibly our own yearly check of ACL Anthology references against Crossref, OpenAlex and Semantic Scholar, with every hit confirmed by hand and results shown as estimates.
- **Detector false positives:** run AI-text detectors (open-source and commercial, where terms allow) on papers written before late 2022, which serve as a mostly human-written baseline, to estimate each detector's false-positive rate by venue, field and year. Caveats to state: some pre-2022 text was edited with grammar or translation tools, or written with early models (GPT-2, GPT-3), so the baseline is "mostly", not "entirely", human; and detectors may have been trained on these same papers, which would make them look better than they are. Non-native English writing is a known source of false positives, so results should be broken down where possible. This also tells readers how much to trust detector-based estimates elsewhere on the site.
- **Citations:** median citations per paper by venue and year, from OpenAlex or Semantic Scholar. Google Scholar has no data API and its terms prohibit automated collection, so it isn't used.
- **Institutions:** for each venue-year, the share of authors with no institution listed, academic, big tech, and other companies, from OpenAlex affiliations (typed via ROR). "Big tech" needs our own published list of organizations; startups can't be identified reliably, so they fall under "other companies". Missing affiliations partly reflect OpenAlex's coverage, which the chart will say.

## 8. Open decisions

- Chart library: Observable Plot or Chart.js.
- Which AAAI and IJCAI tracks count as main track.
- Whether to show papers-per-author by name or only in aggregate (aggregate is safer).
- Whether OpenReview data needs an account or permission for review text.
