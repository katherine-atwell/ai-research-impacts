"""Print the passages about submissions and acceptances from ACL Anthology front matter.

A helper for filling data/venue_stats.csv by hand: the program chairs'
message in each volume's front matter (volume ID ending ".0") usually
gives submission and acceptance counts. Read the printed passages and
enter the figures with the PDF as the source.

Usage: python scripts/frontmatter_stats.py 2024.acl-long [2025.emnlp-main ...]
"""

import re
import sys
import urllib.request
from pathlib import Path

from pypdf import PdfReader

CACHE = Path(__file__).resolve().parent.parent / "raw" / "frontmatter"
KEYWORDS = re.compile(r"submi|accept|desk|reject|withdr|denominator", re.I)


def fetch(volume):
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / f"{volume}.0.pdf"
    if not path.exists():
        urllib.request.urlretrieve(f"https://aclanthology.org/{volume}.0.pdf", path)
    return path


def passages(path, max_pages=40):
    reader = PdfReader(path)
    text = " ".join((page.extract_text() or "") for page in reader.pages[:max_pages])
    sentences = re.split(r"(?<=[.!?])\s+", " ".join(text.split()))
    for i, sentence in enumerate(sentences):
        if KEYWORDS.search(sentence) and re.search(r"\d{2,}", sentence):
            yield " ".join(sentences[max(i - 1, 0):i + 2])[:600]


def main():
    for volume in sys.argv[1:]:
        print(f"\n=== {volume}: https://aclanthology.org/{volume}.0.pdf")
        try:
            seen = set()
            for passage in passages(fetch(volume)):
                if passage not in seen:
                    seen.add(passage)
                    print("-", passage)
        except Exception as error:  # report and move on to the next volume
            print("  could not read:", error)


if __name__ == "__main__":
    main()
