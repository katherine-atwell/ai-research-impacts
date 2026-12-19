import {loadAll, buildArxivSeries} from "./data.js";
import {renderChrome, el, COLORS, seriesColor, tableFrom} from "./common.js";
import {grapher, selectControl, switchControl, urlState, lineHover} from "./grapher.js";

renderChrome();

// Each category keeps a fixed color slot.
const CATEGORIES = [["cs", "All CS", 0], ["cs.AI", "cs.AI", 1], ["cs.LG", "cs.LG", 2], ["cs.CL", "cs.CL", 3], ["cs.HC", "cs.HC", 4]];
const VIEWS = {count: "Papers per month", share: "Share of all CS"};
const url = urlState({view: "count", scale: "actual", smooth: "none", cats: "cs~cs.AI~cs.LG~cs.CL~cs.HC", time: ""});
const state = {
  view: VIEWS[url.state.view] ? url.state.view : "count",
  scale: url.state.scale === "index" ? "index" : "actual",
  smooth: ["none", "3", "12"].includes(url.state.smooth) ? url.state.smooth : "none",
  cats: new Set(url.state.cats.split("~").filter((k) => CATEGORIES.some(([c]) => c === k))),
};

const data = await loadAll();
const series = new Map(buildArxivSeries(data).map((s) => [s.id.replace("arxiv:", ""), s]));
const months = series.get("cs").points.map((p) => p.month);
const fmtMonth = (m) => d3.timeFormat("%b %Y")(new Date(m + "-15T00:00:00"));

const g = grapher(document.getElementById("grapher"), {
  title: "New arXiv papers in computer science",
  subtitle: "Papers submitted to arXiv each month in all of computer science and in AI, machine learning, "
    + "computation and language (NLP), and human-computer interaction.",
  source: "arXiv API (counts by first-version submission date)",
  note: "A paper counts toward a category if it is listed there as its primary category or as a cross-list. "
    + "\"All CS\" means any cs.* category. Papers can be cross-listed, so shares can add up to more than 100%.",
  sidebar: {title: "Select categories", valueLabel: "Latest value"},
  onChange: render,
});
g.filename = "arxiv-cs-papers";
const [t0, t1] = url.state.time.split("..");
g.setTimeline(months, [months.includes(t0) ? t0 : months[0], months.includes(t1) ? t1 : months.at(-1)], fmtMonth);

renderControls();
render();

function renderControls() {
  g.controls.replaceChildren(
    selectControl("Show", Object.entries(VIEWS), state.view, (v) => { state.view = v; renderControls(); render(); }),
    switchControl("Actual numbers", "Percent change", state.scale === "index", (on) => { state.scale = on ? "index" : "actual"; render(); },
      {disabled: state.view === "share", title: state.view === "share" ? "Shares are shown as they are" : ""}),
    selectControl("Smoothing", [["none", "None"], ["3", "3-month average"], ["12", "12-month average"]], state.smooth,
      (v) => { state.smooth = v; render(); }),
  );
}

function rolling(points, window) {
  return points.map((p, i) => {
    const slice = points.slice(Math.max(0, i - window + 1), i + 1);
    return slice.length < window ? null : {...p, submissions: d3.mean(slice, (q) => q.submissions)};
  }).filter(Boolean);
}

// One category's values for the current view, smoothing and time range. Smoothing runs on the full
// series first, so the first months of a narrowed range still get a full average.
function valuesFor(k) {
  const total = new Map(series.get("cs").points.map((p) => [p.month, p.submissions]));
  let pts = series.get(k).points;
  if (state.view === "share") pts = pts.map((p) => ({...p, submissions: p.submissions / total.get(p.month)}));
  if (state.smooth !== "none") pts = rolling(pts, +state.smooth);
  pts = pts.filter((p) => p.month >= g.range[0] && p.month <= g.range[1]);
  if (state.view === "count" && state.scale === "index" && pts.length) {
    const firstYear = pts[0].year;
    const base = d3.mean(pts.filter((p) => p.year === firstYear), (p) => p.submissions);
    return pts.map((p) => ({...p, raw: p.submissions, value: p.submissions / base - 1}));
  }
  return pts.map((p) => ({...p, raw: p.submissions, value: p.submissions}));
}

function fmt(v) {
  if (state.view === "share") return d3.format(".1%")(v);
  return state.scale === "index" ? d3.format("+.0%")(v) : d3.format(",.0f")(v);
}

function render() {
  url.save({view: state.view, scale: state.scale, smooth: state.smooth, cats: [...state.cats].join("~"),
    time: g.range[0] === months[0] && g.range[1] === months.at(-1) ? "" : g.range.join("..")});

  const available = (k) => !(state.view === "share" && k === "cs");
  const shown = CATEGORIES.filter(([k]) => state.cats.has(k) && available(k));
  const rows = shown.flatMap(([k, label, slot]) => valuesFor(k).map((p) => ({cat: label, month: p.month, date: p.date,
    value: p.value, raw: p.raw, color: seriesColor(slot)})));

  g.setEntities({
    items: CATEGORIES.map(([k, label]) => {
      const last = available(k) ? valuesFor(k).at(-1) : null;
      const value = last == null ? null : state.view === "count" && state.scale === "index" ? last.value : last.value;
      return {id: k, label, available: available(k), value};
    }),
    isSelected: (k) => state.cats.has(k) && available(k),
    colorOf: (k) => seriesColor(CATEGORIES.find(([c]) => c === k)[2]),
    format: (v) => (state.view === "share" ? d3.format(".0%")(v)
      : state.scale === "index" ? (v > 0 ? "+" : "") + d3.format(".0%")(v) : d3.format(",.0f")(v)),
    unavailable: "All CS is 100% of itself",
    onToggle: (k, on) => { on ? state.cats.add(k) : state.cats.delete(k); render(); },
  });

  const smooth = state.smooth === "none" ? "" : `, ${state.smooth}-month average`;
  g.caption.innerHTML = state.view === "share"
    ? `<strong>Share of all cs.* papers</strong> (each month${smooth})`
    : state.scale === "index"
      ? `<strong>New papers per month</strong> (percent change since the ${g.range[0].slice(0, 4)} monthly average${smooth})`
      : `<strong>New papers per month</strong>${smooth ? ` (${smooth.slice(2)})` : ""}`;
  g.legend.replaceChildren(...shown.map(([, label, slot]) =>
    el("span", {}, `<span class="swatch" style="background:${seriesColor(slot)};border-color:transparent"></span>${label}`)));
  g.csv = () => rows.map((r) => ({category: r.cat, month: r.month, value: r.value}));

  if (g.tab === "table") {
    const byMonth = d3.groups(rows, (r) => r.month).map(([month, list]) => Object.fromEntries([["month", month], ...list.map((r) => [r.cat, r.value])]));
    g.table.replaceChildren(rows.length ? tableFrom([{key: "month", label: "Month"},
      ...shown.map(([, label]) => ({key: label, label, format: (v) => (v == null ? "–" : fmt(v))}))], byMonth)
      : el("p", {className: "note"}, "Select a category."));
    return;
  }
  const width = g.width();
  const plot = rows.length ? Plot.plot({
    width, height: Math.min(460, Math.max(300, width * 0.52)), marginLeft: 52, marginRight: 70,
    style: {background: "transparent", fontSize: "12px", color: COLORS.axis},
    x: {type: "time", label: null, ticks: Math.max(3, Math.floor(width / 110))},
    y: {label: null, grid: true, zero: state.view === "share", tickFormat: state.view === "share" ? ".0%" : state.scale === "index" ? (v) => (v === 0 ? "0%" : d3.format("+.0%")(v)) : "~s"},
    marks: [
      state.view === "count" && state.scale === "index" ? Plot.ruleY([0], {stroke: COLORS.line}) : null,
      Plot.line(rows, {x: "date", y: "value", z: "cat", stroke: "color", strokeWidth: 2}),
      shown.length <= 4 ? Plot.text(rows, Plot.selectLast({x: "date", y: "value", z: "cat", text: "cat", dx: 6, textAnchor: "start", fill: COLORS.text})) : null,
    ].filter(Boolean),
  }) : null;
  g.chart.replaceChildren(plot ?? el("p", {className: "note"}, "Select a category in the list."));
  if (plot) {
    lineHover(plot, g.chart, d3.groups(rows, (r) => r.cat).map(([cat, points]) => ({id: cat, color: points[0].color, points})), {
      tip: (r) => `${r.cat}, ${fmtMonth(r.month)}\n${fmt(r.value)}${state.view === "count" && state.scale === "index" ? ` (actual ${d3.format(",.0f")(r.raw)})` : ""}`,
    });
  }
}
