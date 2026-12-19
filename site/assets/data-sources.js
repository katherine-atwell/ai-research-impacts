import {loadAll, buildVenueSeries} from "./data.js";
import {renderChrome, tableFrom, dataSourceId} from "./common.js";

renderChrome();

const data = await loadAll();
const fmt = d3.format(",");
const rows = buildVenueSeries(data).flatMap((s) => s.points.map((p) => ({venue: s.label, ...p})))
  .filter((r) => r.submissions != null || r.accepted != null)
  .sort((a, b) => d3.ascending(a.venue, b.venue) || a.year - b.year);

const table = tableFrom([
  {key: "year", label: "Venue and year", format: (v, r) => `<span id="${dataSourceId(r.venue, v)}">${r.venue} ${v}</span>`},
  {key: "submissions", label: "Submissions", format: (v, r) => (v == null ? "n/a" : fmt(v) + (r.basis ? ` (${r.basis.replace("_", " ")})` : ""))},
  {key: "accepted", label: "Accepted (DBLP)", format: (v) => (v == null ? "n/a" : fmt(v))},
  {key: "note", label: "Where it came from", format: (v, r) => (v || "DBLP main-track count") + (r.source ? ` <a href="${r.source}">source</a>` : "")},
], rows);
document.getElementById("entries-list").replaceChildren(table);
if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
