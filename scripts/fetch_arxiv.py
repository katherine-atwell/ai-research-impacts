"""Monthly arXiv submission counts per category, from the arXiv API.

A paper counts toward a category if it is listed there as its primary
category or as a cross-list, and toward a month by the date its first
version was submitted (the API's submittedDate). Counts by announcement
month, as on arxiv.org/list pages, differ slightly.

Only months missing from data/arxiv_monthly.json are fetched, plus the
most recent months, which can still change as late submissions appear.
"""

import calendar
import datetime as dt
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "arxiv_monthly.json"

CATEGORIES = {
    "cs": "cs.*",
    "cs.AI": "cs.AI",
    "cs.LG": "cs.LG",
    "cs.CL": "cs.CL",
    "cs.HC": "cs.HC",
}
FIRST_MONTH = (2020, 1)  # extend back later if needed
REFRESH_RECENT_MONTHS = 2
API = "https://export.arxiv.org/api/query"
DELAY_SECONDS = 5  # arXiv asks for at least 3 seconds between requests; 5 avoids 429s
TOTAL_RE = re.compile(r"<opensearch:totalResults[^>]*>(\d+)</opensearch:totalResults>")


def months(start, end):
    year, month = start
    while (year, month) <= end:
        yield year, month
        year, month = (year + 1, 1) if month == 12 else (year, month + 1)


def last_complete_month(today):
    first = today.replace(day=1)
    previous = first - dt.timedelta(days=1)
    return previous.year, previous.month


def count(query, year, month, attempts=8):
    last_day = calendar.monthrange(year, month)[1]
    search = f"cat:{query} AND submittedDate:[{year}{month:02d}010000 TO {year}{month:02d}{last_day}2359]"
    url = f"{API}?{urllib.parse.urlencode({'search_query': search, 'max_results': 1})}"
    for attempt in range(attempts):
        problem = ""
        try:
            with urllib.request.urlopen(url, timeout=60) as response:
                body = response.read().decode("utf-8")
            match = TOTAL_RE.search(body)
            if match:
                return int(match.group(1))
            problem = "no count in response: " + " ".join(body.split())[:200]
        except (urllib.error.URLError, TimeoutError) as error:
            problem = str(error)
        print(f"  retry {attempt + 1} for {query} {year}-{month:02d}: {problem}", file=sys.stderr)
        # arXiv sometimes answers under load with an empty feed; back off up to about two minutes
        time.sleep(min(DELAY_SECONDS * 2 ** (attempt + 1), 120))
    raise RuntimeError(f"no count for {query} {year}-{month:02d}")


def save(data):
    data.update({
        "source": "arXiv API (export.arxiv.org/api/query)",
        "definition": "Papers whose first version was submitted in the month and that are listed in the "
                      "category as primary or cross-list. 'cs' means any cs.* category.",
        "fetched_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
    })
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(data, indent=1, sort_keys=True) + "\n")


def main():
    data = json.loads(OUT.read_text()) if OUT.exists() else {"counts": {}}
    counts = data["counts"]
    end = last_complete_month(dt.date.today())
    recent = list(months(FIRST_MONTH, end))[-REFRESH_RECENT_MONTHS:]

    first_key = f"{FIRST_MONTH[0]}-{FIRST_MONTH[1]:02d}"
    for name, query in CATEGORIES.items():
        series = counts.setdefault(name, {})
        for key in [k for k in series if k < first_key]:
            del series[key]
        for year, month in months(FIRST_MONTH, end):
            key = f"{year}-{month:02d}"
            if key in series and (year, month) not in recent:
                continue
            series[key] = count(query, year, month)
            print(f"{name} {key}: {series[key]}", flush=True)
            save(data)  # so an interrupted run resumes where it stopped
            time.sleep(DELAY_SECONDS)

    save(data)


if __name__ == "__main__":
    main()
