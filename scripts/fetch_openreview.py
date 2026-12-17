"""Submission outcomes per venue-year from OpenReview. Run locally, not in CI.

OpenReview requires a logged-in account even for public data, and allows
one account per person, so this uses your own login. The username and
password are read from 1Password at run time with its CLI (`op`), which
asks you to approve each run; nothing is stored in the repo. Setup: install
the CLI (`brew install 1password-cli`) and turn on Settings > Developer >
"Integrate with 1Password CLI" in the 1Password app.

Usage: python scripts/fetch_openreview.py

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


# 1Password item holding the OpenReview login (vault "Personal", item "openreview.net")
OP_ITEM = "op://Personal/openreview.net"


def from_1password(field):
    result = subprocess.run(["op", "read", f"{OP_ITEM}/{field}"], capture_output=True, text=True, check=False)
    if result.returncode != 0:
        sys.exit(f"Couldn't read {field} from 1Password: {result.stderr.strip()}")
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


def outcomes_v1(client, group_id):
    """Outcome counts for venues still on OpenReview's original API (ICLR before 2024).

    Withdrawn and desk-rejected papers are separate from the blind submissions.
    Accepted papers carry the conference in their `venue` field; for years
    where that field is empty (ICLR 2020) the decision notes are read instead.
    """
    blind = client.get_all_notes(invitation=f"{group_id}/-/Blind_Submission", details="directReplies")
    withdrawn = client.get_all_notes(invitation=f"{group_id}/-/Withdrawn_Submission")
    desk_rejected = client.get_all_notes(invitation=f"{group_id}/-/Desk_Rejected_Submission")
    venues = [n.content.get("venue") for n in blind]
    if any(venues):
        accepted = sum(1 for v in venues if v and "submitted" not in v.lower())
    else:
        # decisions are replies to each submission; the API only takes prefix patterns, so read them here
        decisions = [reply["content"].get("decision", "") for note in blind
                     for reply in (note.details or {}).get("directReplies", [])
                     if reply.get("invitation", "").endswith("/-/Decision")]
        accepted = sum(1 for d in decisions if d.startswith("Accept"))
    return {"accepted": accepted, "rejected": len(blind) - accepted, "withdrawn": len(withdrawn),
            "desk_rejected": len(desk_rejected), "total": len(blind) + len(withdrawn) + len(desk_rejected)}


def main():
    username, password = from_1password("username"), from_1password("password")
    client = openreview.api.OpenReviewClient(baseurl="https://api2.openreview.net",
                                             username=username, password=password)
    # OpenReview allows only a few logins per minute, so the original-API client reuses this session's token
    client_v1 = openreview.Client(baseurl="https://api.openreview.net", token=client.token)
    results = {}
    for venue, group_ids in VENUE_GROUPS.items():
        for group_id in group_ids:
            year = group_id.split("/")[1]
            group = client.get_group(group_id)
            submission_invitation = (group.content or {}).get("submission_id", {}).get("value")
            if submission_invitation:
                notes = client.get_all_notes(invitation=submission_invitation)
                counts = collections.Counter(outcome(n.content.get("venueid", {}).get("value"), group)
                                             for n in notes)
                results.setdefault(venue, {})[year] = dict(counts, total=len(notes))
            else:
                results.setdefault(venue, {})[year] = outcomes_v1(client_v1, group_id)
            print(venue, year, results[venue][year])

    OUT.write_text(json.dumps({
        "source": "OpenReview API v2 (api2.openreview.net); metadata CC0",
        "definition": "Public submissions by final status. 'total' includes withdrawn and desk-rejected papers.",
        "fetched_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "venues": results,
    }, indent=1) + "\n")


if __name__ == "__main__":
    main()
