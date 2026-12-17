import {renderChrome, el, tableFrom} from "./common.js";

renderChrome();

// The reading list is published only after each description has been checked.
// It lives in data/publications.csv (topic, citation, url, venue, peer_reviewed, covers); until
// that file exists, the page says so.
const host = document.getElementById("pubs");
let pubs = null;
try {
  pubs = await d3.csv("data/publications.csv");
} catch {
  pubs = null;
}

if (!pubs || !pubs.length) {
  host.replaceChildren(el("p", {}, `A curated list of research on AI in research and peer review is being checked
    and will appear here. In the meantime, the <a href="peer-review.html">Peer review</a> page lists studies of peer review
    and of how researchers use AI tools.`));
} else {
  const peer = pubs.filter((p) => p.peer_reviewed === "yes");
  const rest = pubs.filter((p) => p.peer_reviewed !== "yes");
  host.replaceChildren(
    el("p", {className: "note"}, "Charts on this site use only peer-reviewed numbers. Preprints and surveys by publishers are listed but not charted."),
    ...section("Peer-reviewed", peer), ...section("Preprints, editorials and publisher surveys", rest));
}

function section(title, list) {
  if (!list.length) return [];
  return [el("h2", {className: "panel-group"}, title), ...d3.groups(list, (p) => p.topic).flatMap(([topic, items]) => [
    el("h3", {className: "panel-group"}, topic),
    tableFrom([
      {key: "citation", label: "Paper", format: (v, r) => `<a href="${r.url}">${v}</a>`},
      {key: "venue", label: "Venue"}, {key: "covers", label: "What it covers"},
    ], items),
  ])];
}
