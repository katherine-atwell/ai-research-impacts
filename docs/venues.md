# How venues are counted

Accepted papers per venue and year come from the DBLP XML dump, using the rules in `config/venues.json`. Main track only; Findings, workshops, demos, extended abstracts and position papers are excluded or kept as separate series.

## How each venue is identified

| Venue | Rule |
|---|---|
| NeurIPS | DBLP label "NeurIPS", minus Datasets and Benchmarks papers (identified by their proceedings URLs) |
| ICML, ICLR, CHI, UIST | DBLP label of the same name (CHI excludes Extended Abstracts) |
| ACL, EMNLP, NAACL | ACL Anthology IDs in each record's links: `acl-long`, `acl-short`, `acl-main` and the EMNLP and NAACL equivalents |
| ACL, EMNLP, NAACL Findings | Anthology IDs `findings-acl`, `findings-emnlp`, `findings-naacl`; a separate series |
| AAAI | DBLP label "AAAI", dropping records under 4 pages |
| IJCAI | DBLP labels "IJCAI", "IJCAI/ECAI", "IJCAI-PRICAI" |
| CSCW | not yet counted: from 2025 DBLP names the journal issue by number only, so the CSCW issue must be confirmed against ACM |

## Check against csconfstats (December 17, 2026)

Compared each venue-year with the accepted counts on [csconfstats](https://csconfstats.xoveexu.com/), which records main-track figures from official sources.

| Venue | Agreement, 2020–2026 |
|---|---|
| NeurIPS, ICML, ICLR, EMNLP, NAACL, CHI | within 1% every year |
| UIST | within 1% except 2020 (+4%) |
| ACL | exact from 2021; 2020 is +36% because we count long and short papers, as every other year, while csconfstats appears to count long papers only |
| AAAI | DBLP 5–14% higher: DBLP's volumes include special tracks |
| IJCAI | DBLP 23–36% higher: DBLP's volumes include survey and other tracks |

Because of this, AAAI and IJCAI accepted counts and acceptance rates on the site come from official figures in `data/venue_stats.csv`. DBLP is used for their author statistics only, with that caveat shown.

## Author statistics

Author names are DBLP's disambiguated names (for example "Wei Wang 0001"), so different people with the same name are mostly kept apart. "Prolific" means 5 or more papers at the same venue in the same year.
