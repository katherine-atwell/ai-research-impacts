import {loadAll, buildArxivSeries} from "./data.js";
import {renderChrome, radioGroup, checkboxGroup, el, COLORS, seriesColor, tableFrom} from "./common.js";

renderChrome();

// Each category keeps a fixed color slot.
const CATEGORIES = [["cs", "All CS", 0], ["cs.AI", "cs.AI", 1], ["cs.LG", "cs.LG", 2], ["cs.CL", "cs.CL", 3], ["cs.HC", "cs.HC", 4]];
const state = {scale: "actual", smooth: "none", cats: new Set(["cs", "cs.AI", "cs.LG", "cs.CL", "cs.HC"])};

const data = await loadAll();
const series = new Map(buildArxivSeries(data).map((s) => [s.id.replace("arxiv:", ""), s]));

render();

function rolling(points, window) {
  return points.map((p, i) => {
    const slice = points.slice(Math.max(0, i - window + 1), i + 1);
    return slice.length < window ? null : {...p, submissions: d3.mean(slice, (q) => q.submissions)};
  }).filter(Boolean);
}

function render() {
  radioGroup(document.getElementById("scale"), "scale", [["actual", "Papers per month"], ["index", "Relative to 2020 (= 100)"]],
    state.scale, (v) => { state.scale = v; render(); });
  radioGroup(document.getElementById("smooth"), "smooth", [["none", "None"], ["3", "3-month average"], ["12", "12-month average"]],
    state.smooth, (v) => { state.smooth = v; render(); });
  checkboxGroup(document.getElementById("cats"), CATEGORIES.map(([k, label]) => [k, label]),
    (k) => state.cats.has(k), (k, on) => { on ? state.cats.add(k) : state.cats.delete(k); render(); });

  const shown = CATEGORIES.filter(([k]) => state.cats.has(k));
  const rows = shown.flatMap(([k, label, slot]) => {
    let pts = series.get(k).points;
    if (state.smooth !== "none") pts = rolling(pts, +state.smooth);
    const base = d3.mean(series.get(k).points.filter((p) => p.year === 2020), (p) => p.submissions);
    return pts.map((p) => ({cat: label, date: p.date, month: p.month, color: seriesColor(slot),
      value: state.scale === "index" ? (p.submissions / base) * 100 : p.submissions}));
  });

  legend("legend", shown);
  const chart = document.getElementById("chart");
  chart.replaceChildren(rows.length ? Plot.plot({
    width: Math.max(chart.clientWidth, 640), height: 400, marginLeft: 56, marginRight: 70,
    style: {background: "transparent", fontSize: "12px", color: COLORS.axis},
    x: {type: "time", label: null},
    y: {label: state.scale === "index" ? "Relative to 2020 average (= 100)" : "New papers per month", grid: true, tickFormat: "~s"},
    marks: [
      Plot.line(rows, {x: "date", y: "value", z: "cat", stroke: "color", strokeWidth: 2}),
      shown.length <= 4 ? Plot.text(rows, Plot.selectLast({x: "date", y: "value", z: "cat", text: "cat", dx: 6, textAnchor: "start", fill: COLORS.text})) : null,
      Plot.tip(rows, Plot.pointer({x: "date", y: "value",
        title: (r) => `${r.cat}, ${r.month}\n${state.scale === "index" ? d3.format(".0f")(r.value) : d3.format(",.0f")(r.value)}`})),
    ].filter(Boolean),
  }) : el("p", {className: "note"}, "Select a category."));

  renderShare();
}

function renderShare() {
  const total = new Map(series.get("cs").points.map((p) => [p.month, p.submissions]));
  const cats = CATEGORIES.filter(([k]) => k !== "cs");
  const rows = cats.flatMap(([k, label, slot]) => {
    const share = series.get(k).points.map((p) => ({...p, submissions: p.submissions / total.get(p.month)}));
    return rolling(share, 12).map((p) => ({cat: label, date: p.date, month: p.month, value: p.submissions, color: seriesColor(slot)}));
  });
  legend("legend-share", cats);
  const chart = document.getElementById("chart-share");
  chart.replaceChildren(Plot.plot({
    width: Math.max(chart.clientWidth, 640), height: 320, marginLeft: 56, marginRight: 70,
    style: {background: "transparent", fontSize: "12px", color: COLORS.axis},
    x: {type: "time", label: null},
    y: {label: "Share of all cs.* papers", grid: true, tickFormat: ".0%", zero: true},
    marks: [
      Plot.line(rows, {x: "date", y: "value", z: "cat", stroke: "color", strokeWidth: 2}),
      Plot.text(rows, Plot.selectLast({x: "date", y: "value", z: "cat", text: "cat", dx: 6, textAnchor: "start", fill: COLORS.text})),
      Plot.tip(rows, Plot.pointer({x: "date", y: "value", title: (r) => `${r.cat}, ${r.month}\n${d3.format(".1%")(r.value)} of CS`})),
    ],
  }));

  const tableRows = series.get("cs").points.map((p) => {
    const row = {month: p.month};
    for (const [k] of CATEGORIES) row[k] = series.get(k).points.find((q) => q.month === p.month)?.submissions;
    return row;
  });
  document.getElementById("table").replaceChildren(tableFrom(
    [{key: "month", label: "Month"}, ...CATEGORIES.map(([k, label]) => ({key: k, label, format: (v) => d3.format(",")(v)}))],
    tableRows));
}

function legend(id, cats) {
  document.getElementById(id).replaceChildren(...cats.map(([, label, slot]) =>
    el("span", {}, `<span class="swatch" style="background:${seriesColor(slot)};border-color:transparent"></span>${label}`)));
}
