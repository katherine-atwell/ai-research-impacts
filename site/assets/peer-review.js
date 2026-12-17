import {loadAll, buildVenueSeries} from "./data.js";
import {renderChrome, radioGroup, el, COLORS, seriesColor, tableFrom} from "./common.js";

renderChrome();

// Outcome order is the stacking order, bottom to top; each keeps a fixed color slot.
const OUTCOMES = [["accepted", "Accepted", 0], ["rejected", "Rejected", 1], ["withdrawn", "Withdrawn", 2], ["desk_rejected", "Desk-rejected", 6]];
const state = {mode: "count"};

const data = await loadAll();
const [outcomes, integrity, studies] = await Promise.all([
  d3.json("data/openreview_outcomes.json"), d3.csv("data/integrity_checks.csv"), d3.csv("data/studies.csv"),
]);

renderOutcomes();
renderDesk();
renderIntegrity();
renderStudies();

function renderOutcomes() {
  radioGroup(document.getElementById("outcome-mode"), "mode", [["count", "Number of submissions"], ["share", "Share of submissions"]],
    state.mode, (v) => { state.mode = v; renderOutcomes(); });
  const iclr = outcomes.venues.ICLR;
  const rows = Object.entries(iclr).flatMap(([year, o]) => OUTCOMES.map(([key, label, slot]) => ({
    year: +year, outcome: label, color: seriesColor(slot), count: o[key] ?? 0, total: o.total,
    value: state.mode === "share" ? (o[key] ?? 0) / o.total : o[key] ?? 0,
  })));
  document.getElementById("legend-outcomes").replaceChildren(...OUTCOMES.map(([, label, slot]) =>
    el("span", {}, `<span class="swatch" style="background:${seriesColor(slot)};border-color:transparent"></span>${label}`)));
  const chart = document.getElementById("chart-outcomes");
  chart.replaceChildren(Plot.plot({
    width: Math.max(chart.clientWidth, 640), height: 380, marginLeft: 56,
    style: {background: "transparent", fontSize: "12px", color: COLORS.axis},
    x: {type: "band", label: "ICLR conference year", padding: 0.25, tickFormat: "d"},
    y: {label: state.mode === "share" ? "Share of submissions" : "Submissions", grid: true,
        tickFormat: state.mode === "share" ? ".0%" : "~s"},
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
  const venues = buildVenueSeries(data);
  const rows = venues.flatMap((s) => s.points
    .filter((p) => p.deskRejected != null && p.submissions)
    .map((p) => ({venue: s.id, year: p.year, desk: p.deskRejected, submissions: p.submissions,
                  rate: p.deskRejected / p.submissions, basis: p.basis, note: p.note})));
  // Lines join only consecutive years, so a gap in published figures stays visible.
  for (const [, list] of d3.groups(rows, (r) => r.venue)) {
    let run = 0;
    list.forEach((r, i) => { if (i && r.year !== list[i - 1].year + 1) run++; r.run = `${r.venue}-${run}`; });
  }
  const names = [...new Set(rows.map((r) => r.venue))];
  const colorOf = new Map(names.map((n, i) => [n, seriesColor(i)]));
  document.getElementById("legend-desk").replaceChildren(...names.map((n) =>
    el("span", {}, `<span class="swatch" style="background:${colorOf.get(n)};border-color:transparent"></span>${n}`)));
  const chart = document.getElementById("chart-desk");
  chart.replaceChildren(Plot.plot({
    width: Math.max(chart.clientWidth, 640), height: 340, marginLeft: 56, marginRight: 60,
    style: {background: "transparent", fontSize: "12px", color: COLORS.axis},
    x: {label: "Conference year", tickFormat: "d", ticks: 7},
    y: {label: "Desk-rejected share of submissions", grid: true, tickFormat: ".0%", zero: true},
    marks: [
      Plot.line(rows, {x: "year", y: "rate", z: "run", stroke: (r) => colorOf.get(r.venue), strokeWidth: 1.5, strokeOpacity: 0.6}),
      Plot.dot(rows, {x: "year", y: "rate", fill: (r) => colorOf.get(r.venue), stroke: COLORS.paper, strokeWidth: 2, r: 5,
        title: (r) => `${r.venue} ${r.year}: ${d3.format(",")(r.desk)} desk-rejected of ${d3.format(",")(r.submissions)} (${d3.format(".1%")(r.rate)})\nSubmissions counted as: ${(r.basis || "").replace("_", " ")}`}),
      Plot.text(rows, Plot.selectLast({x: "year", y: "rate", z: "venue", text: "venue", dx: 8, textAnchor: "start", fill: COLORS.text})),
    ],
  }));
  document.getElementById("table-desk").replaceChildren(tableFrom([
    {key: "venue", label: "Venue"}, {key: "year", label: "Year"},
    {key: "desk", label: "Desk-rejected", format: d3.format(",")},
    {key: "submissions", label: "Submissions", format: d3.format(",")},
    {key: "rate", label: "Share", format: d3.format(".1%")},
    {key: "basis", label: "Submissions basis", format: (v) => (v || "").replace("_", " ")},
  ], rows));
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
