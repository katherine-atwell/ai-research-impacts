import {loadAll, buildVenueSeries} from "./data.js";
import {renderChrome, el, COLORS, seriesColor, tableFrom} from "./common.js";
import {grapher, switchControl, urlState} from "./grapher.js";

renderChrome();

// Outcome order is the stacking order, bottom to top; each keeps a fixed color slot.
const OUTCOMES = [["accepted", "Accepted", 0], ["rejected", "Rejected", 1], ["withdrawn", "Withdrawn", 2], ["desk_rejected", "Desk-rejected", 6]];
const url = urlState({outcomes: "count", desk: ""});
const state = {mode: url.state.outcomes === "share" ? "share" : "count", desk: null};

const data = await loadAll();
const [outcomes, integrity, studies] = await Promise.all([
  d3.json("data/openreview_outcomes.json"), d3.csv("data/integrity_checks.csv"), d3.csv("data/studies.csv"),
]);
const save = () => url.save({outcomes: state.mode, desk: state.desk.size === deskVenues.length ? "" : [...state.desk].join("~")});

// --- ICLR outcomes -------------------------------------------------------------------------------

const iclrYears = Object.keys(outcomes.venues.ICLR).map(Number).sort();
const go = grapher(document.getElementById("grapher-outcomes"), {
  title: "What happened to ICLR submissions",
  subtitle: "Every paper submitted to ICLR each year, by final outcome: accepted, rejected, withdrawn by its authors, or desk-rejected without review.",
  source: "OpenReview (counts by final status, compiled by Katherine Atwell)",
  note: "ICLR is the one venue that makes every submission public on OpenReview, including rejected, withdrawn and desk-rejected papers.",
  onChange: renderOutcomes,
});
go.filename = "iclr-outcomes";
go.setTimeline(iclrYears);

// --- Desk rejections -----------------------------------------------------------------------------

const deskRows = buildVenueSeries(data).flatMap((s) => s.points
  .filter((p) => p.deskRejected != null && p.submissions)
  .map((p) => ({venue: s.id, year: p.year, desk: p.deskRejected, submissions: p.submissions,
                rate: p.deskRejected / p.submissions, basis: p.basis})));
const deskVenues = [...new Set(deskRows.map((r) => r.venue))];
const colorOf = new Map(deskVenues.map((n, i) => [n, seriesColor(i)]));
const fromUrl = url.state.desk.split("~").filter((v) => deskVenues.includes(v));
state.desk = new Set(fromUrl.length ? fromUrl : deskVenues);
const deskYears = d3.range(d3.min(deskRows, (r) => r.year), d3.max(deskRows, (r) => r.year) + 1);

const gd = grapher(document.getElementById("grapher-desk"), {
  title: "Desk rejections as a share of submissions",
  subtitle: "Papers rejected before peer review, for every venue-year where the venue published a count.",
  source: "The venues' published figures (compiled by Katherine Atwell)",
  note: "Venues count submissions differently (hover for details), and some report desk rejections for only part of their process, so compare venues with care. Venues not listed don't publish desk-rejection counts.",
  sidebar: {title: "Select venues", valueLabel: "Latest rate"},
  onChange: renderDesk,
});
gd.filename = "desk-rejections";
gd.setTimeline(deskYears);

renderOutcomes();
renderDesk();
renderIntegrity();
renderStudies();

function renderOutcomes() {
  go.controls.replaceChildren(switchControl("Number", "Share of submissions", state.mode === "share",
    (on) => { state.mode = on ? "share" : "count"; renderOutcomes(); }));
  save();
  const rows = Object.entries(outcomes.venues.ICLR).filter(([y]) => +y >= go.range[0] && +y <= go.range[1])
    .flatMap(([year, o]) => OUTCOMES.map(([key, label, slot]) => ({
      year: +year, outcome: label, color: seriesColor(slot), count: o[key] ?? 0, total: o.total,
      value: state.mode === "share" ? (o[key] ?? 0) / o.total : o[key] ?? 0,
    })));
  go.caption.innerHTML = state.mode === "share" ? "<strong>Share of submissions</strong> by outcome" : "<strong>Submissions</strong> by outcome";
  go.legend.replaceChildren(...OUTCOMES.map(([, label, slot]) =>
    el("span", {}, `<span class="swatch" style="background:${seriesColor(slot)};border-color:transparent"></span>${label}`)));
  go.csv = () => rows.map((r) => ({year: r.year, outcome: r.outcome, count: r.count, total: r.total}));
  if (go.tab === "table") {
    const wide = d3.groups(rows, (r) => r.year).map(([year, list]) => Object.fromEntries([["year", year], ["total", list[0].total], ...list.map((r) => [r.outcome, r.count])]));
    go.table.replaceChildren(tableFrom([{key: "year", label: "Year"}, {key: "total", label: "Submissions", format: d3.format(",")},
      ...OUTCOMES.map(([, label]) => ({key: label, label, format: d3.format(",")}))], wide));
    return;
  }
  const width = go.width();
  go.chart.replaceChildren(Plot.plot({
    width, height: Math.min(420, Math.max(280, width * 0.5)), marginLeft: 52,
    style: {background: "transparent", fontSize: "12px", color: COLORS.axis},
    x: {type: "band", label: null, padding: 0.25, tickFormat: "d"},
    y: {label: null, grid: true, tickFormat: state.mode === "share" ? ".0%" : "~s"},
    color: {type: "identity"},
    marks: [
      // a 2px paper-colored stroke separates stacked segments
      Plot.barY(rows, {x: "year", y: "value", fill: "color", stroke: COLORS.paper, strokeWidth: 2,
        order: OUTCOMES.map(([, label]) => label), z: "outcome",
        title: (r) => `ICLR ${r.year}: ${r.outcome}\n${d3.format(",")(r.count)} of ${d3.format(",")(r.total)} (${d3.format(".1%")(r.count / r.total)})`}),
      Plot.ruleY([0], {stroke: COLORS.line}),
    ],
  }));
}

function renderDesk() {
  save();
  const inRange = deskRows.filter((r) => r.year >= gd.range[0] && r.year <= gd.range[1]);
  const rows = inRange.filter((r) => state.desk.has(r.venue));
  // Lines join only consecutive years, so a gap in published figures stays visible.
  for (const [, list] of d3.groups(rows, (r) => r.venue)) {
    let run = 0;
    list.forEach((r, i) => { if (i && r.year !== list[i - 1].year + 1) run++; r.run = `${r.venue}-${run}`; });
  }
  gd.setEntities({
    items: deskVenues.map((v) => ({id: v, label: v, value: inRange.filter((r) => r.venue === v).at(-1)?.rate ?? null})),
    isSelected: (v) => state.desk.has(v),
    colorOf: (v) => colorOf.get(v),
    format: d3.format(".1%"),
    onToggle: (v, on) => { on ? state.desk.add(v) : state.desk.delete(v); renderDesk(); },
  });
  gd.caption.innerHTML = "<strong>Desk-rejected share of submissions</strong>";
  gd.legend.replaceChildren(...deskVenues.filter((v) => state.desk.has(v)).map((v) =>
    el("span", {}, `<span class="swatch" style="background:${colorOf.get(v)};border-color:transparent"></span>${v}`)));
  gd.csv = () => rows.map(({venue, year, desk, submissions, rate, basis}) => ({venue, year, desk_rejected: desk, submissions, rate: +rate.toFixed(4), submissions_basis: basis}));
  if (gd.tab === "table") {
    gd.table.replaceChildren(tableFrom([
      {key: "venue", label: "Venue"}, {key: "year", label: "Year"},
      {key: "desk", label: "Desk-rejected", format: d3.format(",")},
      {key: "submissions", label: "Submissions", format: d3.format(",")},
      {key: "rate", label: "Share", format: d3.format(".1%")},
      {key: "basis", label: "Submissions basis", format: (v) => (v || "").replace("_", " ")},
    ], rows));
    return;
  }
  const width = gd.width();
  gd.chart.replaceChildren(rows.length ? Plot.plot({
    width, height: Math.min(380, Math.max(260, width * 0.45)), marginLeft: 52, marginRight: 70,
    style: {background: "transparent", fontSize: "12px", color: COLORS.axis},
    x: {label: null, tickFormat: "d", ticks: Math.min(deskYears.length, Math.floor(width / 70))},
    y: {label: null, grid: true, tickFormat: ".0%", zero: true},
    marks: [
      Plot.line(rows, {x: "year", y: "rate", z: "run", stroke: (r) => colorOf.get(r.venue), strokeWidth: 1.5, strokeOpacity: 0.6}),
      Plot.dot(rows, {x: "year", y: "rate", fill: (r) => colorOf.get(r.venue), stroke: COLORS.paper, strokeWidth: 2, r: 5,
        title: (r) => `${r.venue} ${r.year}: ${d3.format(",")(r.desk)} desk-rejected of ${d3.format(",")(r.submissions)} (${d3.format(".1%")(r.rate)})\nSubmissions counted as: ${(r.basis || "").replace("_", " ")}`}),
      Plot.text(rows, Plot.selectLast({x: "year", y: "rate", z: "venue", text: "venue", dx: 8, textAnchor: "start", fill: COLORS.text})),
    ],
  }) : el("p", {className: "note"}, "Select a venue in the list."));
}

function renderIntegrity() {
  document.getElementById("integrity").replaceChildren(tableFrom([
    {key: "venue", label: "Venue", format: (v, r) => `${v} ${r.year}`},
    {key: "checks", label: "What they check"}, {key: "method", label: "How"},
    {key: "human_confirmation", label: "Person confirms?"}, {key: "outcome", label: "Outcome"},
    {key: "source_label", label: "Source", format: (v, r) => `<a href="${r.source_url}">${v}</a>`},
  ], integrity));
}

function renderStudies() {
  const host = document.getElementById("studies");
  host.replaceChildren(...d3.groups(studies, (s) => s.topic).flatMap(([topic, list]) => [
    el("h3", {className: "panel-group"}, topic),
    tableFrom([
      {key: "citation", label: "Study", format: (v, r) => `<a href="${r.url}">${v}</a>`},
      {key: "who", label: "Who"}, {key: "covers", label: "What it covers"}, {key: "status", label: "Status"},
    ], list),
  ]));
}
