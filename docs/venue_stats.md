# `data/venue_stats.csv`

Hand-entered submission and acceptance figures for venue-years where the venue published them. One row per venue-year, main track only.

| Column | Meaning |
|---|---|
| `venue` | short name used across the site, e.g. `CHI`, `NeurIPS` |
| `year` | conference year |
| `submissions` | main-track submissions as the venue reported them; blank if not published |
| `accepted` | main-track accepted papers as the venue reported them; blank if not published |
| `desk_rejected` | desk rejections, if reported; blank otherwise |
| `submissions_basis` | `reviewed` (desk rejections excluded), `received` (all submissions), `arr_denominator` (ACL Rolling Review era: ARR submissions that chose or could go to this venue, as defined by the venue's chairs), or `unclear` |
| `deadline` | main submission deadline, `YYYY-MM-DD`, or `YYYY-MM` for an ARR cycle; blank if not in the source |
| `source_url` | the official source: chairs' report, proceedings preface, or the venue's own page |
| `source_note` | where in the source the figure appears, and anything unusual |
| `checked_on` | date the row was checked against the source (YYYY-MM-DD) |

Rules:

- Use the venue's own figures. Never estimate or fill a gap.
- Community compilations such as csconfstats help find sources but are never the `source_url`.
- The acceptance rate shown on the site is `accepted / submissions`, labelled with `submissions_basis`.
