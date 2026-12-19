"""Share of author slots by institution type, per venue and year, from OpenAlex.

Usage: python scripts/fetch_affiliations.py [VENUE ...]

Needs OPENALEX_API_KEY (in the environment or in .env at the repo root). Output goes to
data/author_sectors.json. Works are taken from each venue's OpenAlex proceedings source, so counts
are checked against the DBLP counts in data/venues_dblp.json and the ratio is stored with each year.

One author slot is one author on one paper. A slot with several affiliations is split evenly
between them; a slot with none counts as "unknown".
"""

import datetime as dt
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "author_sectors.json"
DBLP = ROOT / "data" / "venues_dblp.json"
FIRST_YEAR, LAST_YEAR = 2020, 2026

# OpenAlex proceedings sources (looked up by name; see data-sources.html for the caveats).
SOURCES = {
    "NeurIPS": "S4363606243",
    "ICML": "S4306419644",
    "ICLR": "S4306419637",
    "ACL": "S4393915740",
    "EMNLP": "S4363608991",
    "NAACL": "S4363608774",
    "CHI": "S4363607743",
    "UIST": "S7407087746",
}

# OpenAlex institution type -> the sector shown on the chart
SECTORS = {"education": "academia", "government": "government", "company": "industry"}
ORDER = ["academia", "government", "industry", "other", "unknown"]


def load_key():
    key = os.environ.get("OPENALEX_API_KEY")
    env = ROOT / ".env"
    if not key and env.exists():
        for line in env.read_text().splitlines():
            if line.startswith("OPENALEX_API_KEY="):
                key = line.split("=", 1)[1].strip().strip("\"'")
    if not key:
        sys.exit("OPENALEX_API_KEY not set (environment or .env)")
    return key


def get(url, key, tries=5):
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, headers={"Authorization": f"Bearer {key}"})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 429 or e.code >= 500:
                time.sleep(2 ** attempt)
                continue
            raise
        except (urllib.error.URLError, TimeoutError):
            time.sleep(2 ** attempt)
    raise RuntimeError(f"gave up on {url}")


def works(source, year, key):
    cursor = "*"
    while cursor:
        query = urllib.parse.urlencode({
            "filter": f"primary_location.source.id:{source},publication_year:{year},type:conference-paper",
            "select": "id,authorships", "per-page": 200, "cursor": cursor,
        })
        page = get(f"https://api.openalex.org/works?{query}", key)
        yield from page["results"]
        cursor = page["meta"].get("next_cursor")
        if not page["results"]:
            break


def tally(papers):
    slots = dict.fromkeys(ORDER, 0.0)
    n_papers = 0
    for paper in papers:
        if not paper["authorships"]:
            continue
        n_papers += 1
        for a in paper["authorships"]:
            types = [i.get("type") for i in a.get("institutions", [])]
            if not types:
                slots["unknown"] += 1
                continue
            for t in types:
                slots[SECTORS.get(t, "other")] += 1 / len(types)
    return n_papers, slots


def prune(out, low=0.8, high=1.3):
    """Drop venue-years whose OpenAlex paper count doesn't match DBLP (or has no DBLP count), so a
    source that mixes in posters, demos or other tracks doesn't distort the shares."""
    dropped = []
    for venue, years in list(out["venues"].items()):
        for year, row in list(years.items()):
            ratio = row["papers"] / row["dblp_papers"] if row.get("dblp_papers") else None
            if ratio is None or not low <= ratio <= high:
                dropped.append(f"{venue} {year}")
                del years[year]
        if not years:
            del out["venues"][venue]
    out["dropped_venue_years"] = dropped
    return out


def main():
    key = load_key()
    venues = sys.argv[1:] or list(SOURCES)
    dblp = json.loads(DBLP.read_text())["venues"]
    out = json.loads(OUT.read_text()) if OUT.exists() else {"venues": {}}
    for venue in venues:
        for year in range(FIRST_YEAR, LAST_YEAR + 1):
            n_papers, slots = tally(works(SOURCES[venue], year, key))
            total = sum(slots.values())
            if not total:
                continue
            expected = dblp.get(venue, {}).get("years", {}).get(str(year), {}).get("papers")
            out["venues"].setdefault(venue, {})[str(year)] = {
                "papers": n_papers, "dblp_papers": expected,
                "author_slots": round(total),
                "shares": {k: round(slots[k] / total, 4) for k in ORDER},
            }
            print(venue, year, n_papers, expected, {k: round(slots[k] / total, 3) for k in ORDER}, flush=True)
            out["source"] = "OpenAlex (api.openalex.org), institution types of each author's affiliations"
            out["built_at"] = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
            OUT.write_text(json.dumps(out, indent=1) + "\n")
    OUT.write_text(json.dumps(prune(out), indent=1) + "\n")


if __name__ == "__main__":
    if sys.argv[1:] == ["--prune"]:
        OUT.write_text(json.dumps(prune(json.loads(OUT.read_text())), indent=1) + "\n")
    else:
        main()
