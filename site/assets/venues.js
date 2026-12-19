import {loadAll, buildVenueSeries} from "./data.js";
import {renderChrome, el, COLORS, tableFrom} from "./common.js";
import {grapher, selectControl, switchControl, urlState} from "./grapher.js";

renderChrome();

const GROUP_ORDER = ["AI", "NLP", "NLP (Findings)", "HCI"];
// key: field on a series point (data.js) or a DBLP statistic (venues_dblp.json)
const METRICS = {
  accepted: {label: "Accepted papers", format: ",", source: "dblp",
    note: "Main-track papers in DBLP. These match official figures within about 1%, except AAAI and IJCAI (see their notes)."},
  submissions: {label: "Submissions", format: ",", source: "official",
    note: "The venues' own published figures. Venues define submissions differently; hover a bar for how. Missing years: the venue didn't publish a figure."},
  rate: {label: "Acceptance rate", format: ".1%", source: "official",
    note: "Official accepted ÷ official submissions, only where the venue published both."},
  deskRejected: {label: "Desk rejections", format: ",", source: "official",
    note: "Only where the venue published a count; see the Peer review page."},
  unique_authors: {label: "Unique authors", format: ",", source: "dblp",
    note: "Distinct authors of the year's main-track papers, using DBLP's disambiguated names."},
  mean_papers_per_author: {label: "Papers per author", format: ".2f", source: "dblp",
    note: "Average number of the venue's papers per author that year."},
  share_papers_with_prolific_author: {label: "Papers with a prolific author", format: ".0%", source: "dblp",
    note: "Share of papers with at least one author who has 5 or more papers at the same venue that year."},
};

const data = await loadAll();
const venues = buildVenueSeries(data);
const url = urlState({metric: "accepted", axis: "own", venues: "", time: ""});
const fromUrl = url.state.venues.split("~").filter((v) => venues.some((s) => s.id === v));
const state = {
  metric: METRICS[url.state.metric] ? url.state.metric : "accepted",
  sharedAxis: url.state.axis === "shared",
  venues: new Set(fromUrl.length ? fromUrl : venues.map((s) => s.id)),
};
const allYears = d3.range(2020, d3.max(venues, (s) => d3.max(s.points, (p) => p.year)) + 1);

const g = grapher(document.getElementById("grapher"), {
  title: "Venues, year by year",
  subtitle: "Papers, submissions, acceptance rates and authors at each conference since 2020, one small chart per venue.",
  source: "DBLP; the venues' published figures (compiled by Katherine Atwell)",
  sidebar: {title: "Select venues", valueLabel: "Latest value"},
  onChange: render,
});
g.filename = "venues";
const [t0, t1] = url.state.time.split("..").map(Number);
g.setTimeline(allYears, [allYears.includes(t0) ? t0 : allYears[0], allYears.includes(t1) ? t1 : allYears.at(-1)]);

function value(series, point, metric) {
  if (metric in point) return point[metric]; // accepted (from DBLP), submissions, rate, deskRejected
  return data.dblp.venues[series.id]?.years?.[point.year]?.[metric] ?? null;
}

const CAVEATS = {
  AAAI: "DBLP's AAAI volumes include papers from other tracks, so counts run about 5–14% above the main track. AAAI rarely publishes official totals.",
  IJCAI: "DBLP's IJCAI volumes include papers from other tracks, so counts run about 23–36% above the main track. IJCAI rarely publishes official totals.",
};

function render() {
  g.controls.replaceChildren(
    selectControl("Show", Object.entries(METRICS).map(([k, m]) => [k, m.label]), state.metric, (v) => { state.metric = v; render(); }),
    switchControl("Each its own scale", "Same scale", state.sharedAxis, (on) => { state.sharedAxis = on; render(); }),
  );
  const m = METRICS[state.metric];
  url.save({metric: state.metric, axis: state.sharedAxis ? "shared" : "own",
    venues: state.venues.size === venues.length ? "" : [...state.venues].join("~"),
    time: g.range[0] === allYears[0] && g.range[1] === allYears.at(-1) ? "" : g.range.join("..")});
  g.note.innerHTML = `<strong>Note:</strong> ${m.note}`;
  g.caption.innerHTML = `<strong>${m.label}</strong> by conference year`;

  const years = d3.range(g.range[0], g.range[1] + 1);
  const rows = venues.flatMap((s) => s.points.filter((p) => p.year >= g.range[0] && p.year <= g.range[1])
    .map((p) => ({venue: s.id, group: s.group, year: p.year,
      value: value(s, p, state.metric), basis: p.basis, note: p.note, source: p.source})));
  const selected = venues.filter((s) => state.venues.has(s.id));
  const shown = rows.filter((r) => r.value != null && state.venues.has(r.venue));
  const yMax = state.sharedAxis ? d3.max(shown, (r) => r.value) : null;

  g.setEntities({
    items: venues.map((s) => ({id: s.id, label: s.label, group: s.group,
      value: rows.filter((r) => r.venue === s.id && r.value != null).at(-1)?.value ?? null})),
    groups: GROUP_ORDER,
    isSelected: (id) => state.venues.has(id),
    colorOf: () => COLORS.bar,
    format: (v) => d3.format(m.format === "," ? ",.0f" : m.format)(v),
    onToggle: (id, on) => { on ? state.venues.add(id) : state.venues.delete(id); render(); },
  });
  g.csv = () => rows.filter((r) => state.venues.has(r.venue)).map((r) => ({venue: r.venue, year: r.year, [state.metric]: r.value}));

  if (g.tab === "table") {
    g.table.replaceChildren(tableFrom([
      {key: "venue", label: "Venue"}, {key: "year", label: "Year"},
      {key: "value", label: m.label, format: (v) => (v == null ? "–" : d3.format(m.format)(v))},
      {key: "source", label: "Source", format: (v) => (v ? `<a href="${v}">source</a>` : m.source === "dblp" ? "DBLP" : "")},
    ], rows.filter((r) => state.venues.has(r.venue))));
    return;
  }
  if (!selected.length) { g.chart.replaceChildren(el("p", {className: "note"}, "Select a venue in the list.")); return; }
  const out = [];
  for (const group of GROUP_ORDER) {
    const groupVenues = selected.filter((s) => s.group === group);
    if (!groupVenues.length) continue;
    out.push(el("h2", {className: "panel-group"}, group));
    const grid = el("div", {className: "panel-grid"});
    for (const s of groupVenues) grid.append(panel(s, rows.filter((r) => r.venue === s.id), years, yMax, m));
    out.push(grid);
  }
  g.chart.replaceChildren(...out);
}

function panel(series, rows, years, yMax, m) {
  const box = el("figure", {className: "panel"});
  box.append(el("figcaption", {}, `<strong>${series.label}</strong>`));
  const present = rows.filter((r) => r.value != null);
  if (!present.length) {
    box.append(el("p", {className: "note"}, `No ${m.label.toLowerCase()} published.`));
  } else {
    box.append(Plot.plot({
      width: 300, height: 170, marginLeft: 48, marginTop: 12, marginBottom: 26,
      style: {background: "transparent", fontSize: "11px", color: COLORS.axis},
      x: {type: "band", domain: years, label: null, tickFormat: (y) => `'${String(y).slice(2)}`},
      y: {label: null, grid: true, domain: yMax ? [0, yMax] : undefined, nice: true,
          tickFormat: m.format === ".1%" || m.format === ".0%" ? ".0%" : "~s", ticks: 4},
      marks: [
        Plot.barY(present, {x: "year", y: "value", fill: COLORS.bar, inset: 2, rx: 2,
          title: (r) => [`${series.label} ${r.year}: ${d3.format(m.format)(r.value)}`,
                         r.basis ? `Submissions counted as: ${r.basis.replace("_", " ")}` : ""].filter(Boolean).join("\n")}),
        Plot.ruleY([0], {stroke: COLORS.line}),
      ],
    }));
    const missing = years.filter((y) => !present.some((r) => r.year === y) && rows.some((r) => r.year === y));
    if (missing.length && m.source === "official") {
      box.append(el("p", {className: "note"}, `Not published: ${missing.join(", ")}`));
    }
  }
  if (CAVEATS[series.id]) box.append(el("p", {className: "note caveat"}, `${CAVEATS[series.id]} <a href="data-sources.html">Data Sources</a>`));
  return box;
}

render();
