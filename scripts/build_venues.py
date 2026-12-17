"""Yearly paper and author counts per venue, from the DBLP XML dump.

Usage: python scripts/build_venues.py path/to/dblp.xml.gz

The DTD (dblp.dtd) must sit next to the dump. Venue rules live in
config/venues.json; output goes to data/venues_dblp.json.
"""

import collections
import datetime as dt
import gzip
import json
import os
import re
import sys
from pathlib import Path

from lxml import etree

ROOT = Path(__file__).resolve().parent.parent
CONFIG = json.loads((ROOT / "config" / "venues.json").read_text())
OUT = ROOT / "data" / "venues_dblp.json"
PROLIFIC_MIN_PAPERS = 5
PAGES_RE = re.compile(r"^(\d+)\s*-\s*(\d+)$")


def compile_rules(venues):
    rules = []
    for name, venue in venues.items():
        rules.append({
            "name": name,
            "key_prefix": venue["key_prefix"],
            "booktitles": set(venue.get("booktitles", [])),
            "ee_include": [re.compile(p) for p in venue.get("ee_include", [])],
            "ee_exclude": [re.compile(p) for p in venue.get("ee_exclude", [])],
            "min_pages": venue.get("min_pages"),
        })
    return rules


def page_count(pages):
    match = PAGES_RE.match(pages or "")
    return int(match.group(2)) - int(match.group(1)) + 1 if match else None


def matches(rule, key, booktitle, links, pages):
    if not key.startswith(rule["key_prefix"]):
        return False
    if rule["booktitles"] and booktitle not in rule["booktitles"]:
        return False
    if rule["ee_include"] and not any(p.search(link) for p in rule["ee_include"] for link in links):
        return False
    if any(p.search(link) for p in rule["ee_exclude"] for link in links):
        return False
    if rule["min_pages"]:
        count = page_count(pages)
        if count is not None and count < rule["min_pages"]:
            return False
    return True


def collect(dump_path, rules, first_year):
    """Return {(venue, year): [author lists]}."""
    papers = collections.defaultdict(list)
    prefixes = tuple({rule["key_prefix"] for rule in rules})
    # lxml resolves the dump's relative DTD reference against the working directory
    os.chdir(Path(dump_path).resolve().parent)
    with gzip.open(Path(dump_path).name, "rb") as f:
        for _, el in etree.iterparse(f, events=("end",), tag=("inproceedings",), load_dtd=True,
                                     resolve_entities=True, huge_tree=True):
            key = el.get("key", "")
            year = el.findtext("year")
            if key.startswith(prefixes) and year and int(year) >= first_year:
                booktitle = el.findtext("booktitle")
                links = [e.text or "" for e in el.findall("ee")]
                pages = el.findtext("pages")
                authors = [a.text for a in el.findall("author") if a.text]
                for rule in rules:
                    if authors and matches(rule, key, booktitle, links, pages):
                        papers[(rule["name"], int(year))].append(authors)
            el.clear()
            while el.getprevious() is not None:
                del el.getparent()[0]
    return papers


def summarize(author_lists):
    per_author = collections.Counter(a for authors in author_lists for a in authors)
    prolific = {a for a, n in per_author.items() if n >= PROLIFIC_MIN_PAPERS}
    n_papers = len(author_lists)
    return {
        "papers": n_papers,
        "unique_authors": len(per_author),
        "mean_authors_per_paper": round(sum(map(len, author_lists)) / n_papers, 2),
        "mean_papers_per_author": round(sum(per_author.values()) / len(per_author), 3),
        "share_papers_with_prolific_author": round(
            sum(any(a in prolific for a in authors) for authors in author_lists) / n_papers, 4),
    }


def main():
    dump = sys.argv[1]
    rules = compile_rules(CONFIG["venues"])
    papers = collect(dump, rules, CONFIG["first_year"])
    venues = {}
    for (name, year), author_lists in sorted(papers.items()):
        venues.setdefault(name, {"group": CONFIG["venues"][name]["group"], "years": {}})
        venues[name]["years"][str(year)] = summarize(author_lists)
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps({
        "source": "DBLP XML dump (dblp.org/xml/dblp.xml.gz)",
        "definitions": {
            "papers": "main-track papers in DBLP, per config/venues.json",
            "share_papers_with_prolific_author":
                f"share of papers with at least one author who has {PROLIFIC_MIN_PAPERS}+ papers "
                "at the same venue that year (DBLP's disambiguated author names)",
        },
        "built_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "venues": venues,
    }, indent=1) + "\n")
    for name, venue in venues.items():
        print(name, {y: v["papers"] for y, v in venue["years"].items()})


if __name__ == "__main__":
    main()
