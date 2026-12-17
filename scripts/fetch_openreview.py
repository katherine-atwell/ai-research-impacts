"""Submission outcomes per venue-year from OpenReview. Run locally, not in CI.

OpenReview requires a logged-in account even for public data, and allows
one account per person, so this uses your own login. The password is read
from macOS Keychain (service "openreview"); store it once in your own
Terminal with:

    security add-generic-password -a "you@example.com" -s openreview -w

Usage: python scripts/fetch_openreview.py you@example.com

Writes data/openreview_outcomes.json. OpenReview metadata is CC0; reviews
and comments are CC BY 4.0. Requests run one at a time, and the client
waits whenever OpenReview asks it to slow down.
"""

import collections
import datetime as dt
import json
import subprocess
import sys
from pathlib import Path

import openreview

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "openreview_outcomes.json"

# Venues whose submissions, including rejected ones, are public on OpenReview.
# NeurIPS and ICML publish rejected papers only when authors opt in, so their
# totals come from the venues' own reports instead (data/venue_stats.csv).
VENUE_GROUPS = {"ICLR": [f"ICLR.cc/{year}/Conference" for year in range(2020, 2027)]}


def password_from_keychain(username):
    result = subprocess.run(
        ["security", "find-generic-password", "-a", username, "-s", "openreview", "-w"],
        capture_output=True, text=True, check=False)
    if result.returncode != 0:
        sys.exit("No OpenReview password in Keychain for this login; see the docstring for how to add it.")
    return result.stdout.strip()


def outcome(venueid, group):
    labels = {
        group.content.get("withdrawn_venue_id", {}).get("value"): "withdrawn",
        group.content.get("desk_rejected_venue_id", {}).get("value"): "desk_rejected",
        group.content.get("rejected_venue_id", {}).get("value"): "rejected",
    }
    if venueid in labels:
        return labels[venueid]
    return "accepted" if venueid == group.id else f"other:{venueid}"


def main():
    username = sys.argv[1]
    client = openreview.api.OpenReviewClient(baseurl="https://api2.openreview.net", username=username,
                                             password=password_from_keychain(username))
    results = {}
    for venue, group_ids in VENUE_GROUPS.items():
        for group_id in group_ids:
            year = group_id.split("/")[1]
            group = client.get_group(group_id)
            submission_invitation = (group.content or {}).get("submission_id", {}).get("value")
            if not submission_invitation:
                print(f"{group_id}: not on the current API, skipped")
                continue
            notes = client.get_all_notes(invitation=submission_invitation)
            counts = collections.Counter(outcome(n.content.get("venueid", {}).get("value"), group) for n in notes)
            results.setdefault(venue, {})[year] = dict(counts, total=len(notes))
            print(venue, year, results[venue][year])

    OUT.write_text(json.dumps({
        "source": "OpenReview API v2 (api2.openreview.net); metadata CC0",
        "definition": "Public submissions by final status. 'total' includes withdrawn and desk-rejected papers.",
        "fetched_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "venues": results,
    }, indent=1) + "\n")


if __name__ == "__main__":
    main()
