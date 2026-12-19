import {loadAll, buildVenueSeries, buildArxivSeries, indexed} from "./data.js";
import {renderChrome, el, tableFrom} from "./common.js";
import {grapher, selectControl, switchControl, settingsControl, urlState, lineHover} from "./grapher.js";

renderChrome();

const SLOTS = 8;
const GROUP_ORDER = ["AI", "NLP", "NLP (Findings)", "HCI", "arXiv"];
const METRICS = {
  submissions: {label: "Submissions", axis: "Submissions"},
  accepted: {label: "Accepted papers", axis: "Accepted papers"},
  rate: {label: "Acceptance rate", axis: "Acceptance rate"},
};

// Release labels: boxes in rows above the chart (see layoutReleaseLabels)
const ROW_PITCH = 28, BOX_HEIGHT = 20, BOX_GAP = 6;
const measure = document.createElement("canvas").getContext("2d");
measure.font = "11px Lexend, sans-serif";

const css = getComputedStyle(document.documentElement);
const slotColor = (slot) => css.getPropertyValue(`--series-${slot + 1}`).trim();

// Everything a viewer can change lives in the URL, so a link reproduces the view.
const url = urlState({
  metric: "submissions", scale: "index", venues: "ICLR~NeurIPS~ACL~EMNLP~CHI~arxiv:cs",
  time: "", releases: "1", policies: "1",
});
const state = {
  metric: METRICS[url.state.metric] ? url.state.metric : "submissions",
  scale: url.state.scale === "actual" ? "actual" : "index",
  showEvents: url.state.releases !== "0",
  showPolicies: url.state.policies !== "0",
  slots: new Map(), // series id -> color slot; a series keeps its color while selected
};
if (state.metric === "rate") state.scale = "actual";

const data = await loadAll();
const allSeries = [...buildVenueSeries(data), ...buildArxivSeries(data)].filter((s) => s.headline);
const seriesById = new Map(allSeries.map((s) => [s.id, s]));
const events = data.events.map((e) => ({...e, date: new Date(e.date + "T00:00:00")})).sort((a, b) => a.date - b.date);
const policies = data.policies.map((p, i) => ({...p, anchor: `p-${i}`}));
const years = d3.range(2020, d3.max(allSeries, (s) => d3.max(s.points, (p) => p.year)) + 1);

for (const id of url.state.venues.split("~")) if (seriesById.has(id)) select(id);

const g = grapher(document.getElementById("grapher"), {
  title: "Research output in AI, NLP and HCI since 2020",
  subtitle: "Papers submitted to and accepted at major conferences, and new arXiv papers, with the release of "
    + "major AI models and tools and the policies venues adopted in response.",
  source: "DBLP; arXiv API; the venues' published figures (compiled by Katherine Atwell)",
  sidebar: {title: "Select venues", valueLabel: "Latest value"},
  onChange: render,
});
g.filename = "ai-research-output";
const [t0, t1] = url.state.time.split("..").map(Number);
g.setTimeline(years, [years.includes(t0) ? t0 : years[0], years.includes(t1) ? t1 : years.at(-1)]);

renderControls();
render();

function select(id) {
  if (state.slots.has(id) || state.slots.size >= SLOTS) return;
  const used = new Set(state.slots.values());
  state.slots.set(id, [...Array(SLOTS).keys()].find((s) => !used.has(s)));
}

function hasMetric(series, metric) {
  return series.points.some((p) => p[metric] != null);
}

function renderControls() {
  g.controls.replaceChildren(
    selectControl("Show", Object.entries(METRICS).map(([k, m]) => [k, m.label]), state.metric, (v) => {
      state.metric = v;
      if (v === "rate") state.scale = "actual";
      renderControls();
      render();
    }),
    switchControl("Actual numbers", "Percent change", state.scale === "index", (on) => {
      state.scale = on ? "index" : "actual";
      render();
    }, {disabled: state.metric === "rate", title: state.metric === "rate" ? "Acceptance rates are shown as they are" : ""}),
    settingsControl([["showEvents", "Model and tool releases"], ["showPolicies", "Venue policies"]],
      (k) => state[k], (k, on) => { state[k] = on; render(); }),
  );
}

function inRange(p) {
  return p.year >= g.range[0] && p.year <= g.range[1];
}

// A series' points in the selected years. In the relative view, the base (= 100) is the first
// year in the selected range that has data, so dragging the start of the timeline rebases the chart.
function seriesPoints(series) {
  const key = state.metric;
  const inWindow = {...series, points: series.points.filter(inRange)};
  if (state.scale === "index" && key !== "rate") {
    // indexed() puts the base year at 100; show it as the change from that base (0 = no change)
    const {baseYear, points} = indexed(inWindow, key);
    return {baseYear, points: points.map((p) => ({...p, value: p.value / 100 - 1}))};
  }
  return {baseYear: null, points: inWindow.points.filter((p) => p[key] != null).map((p) => ({...p, value: p[key]}))};
}

function fmtValue(v) {
  if (state.metric === "rate") return d3.format(".1%")(v);
  return state.scale === "index" ? d3.format("+.0%")(v) : d3.format(",")(Math.round(v));
}

// The value beside each venue in the sidebar: change over the range (relative view), otherwise
// the latest value. arXiv is monthly, so its latest value is the last year's monthly average.
function sidebarValue(series) {
  if (!hasMetric(series, state.metric)) return null;
  const {points} = seriesPoints(series);
  if (!points.length) return null;
  const lastYear = points.at(-1).year;
  if (state.scale === "index" && state.metric !== "rate" && lastYear === points[0].year) return null;
  const last = series.kind === "arxiv" ? d3.mean(points.filter((p) => p.year === lastYear), (p) => p.value) : points.at(-1).value;
  return last;
}

function sidebarFormat(v, item) {
  if (state.metric === "rate") return d3.format(".0%")(v);
  if (state.scale === "index") return (v > 0 ? "+" : "") + d3.format(".0%")(v);
  return d3.format(",.0f")(v) + (item.kind === "arxiv" ? "/mo" : "");
}

function render() {
  url.save({
    metric: state.metric, scale: state.scale, venues: [...state.slots.keys()].join("~"),
    time: g.range[0] === years[0] && g.range[1] === years.at(-1) ? "" : g.range.join(".."),
    releases: state.showEvents ? "1" : "0", policies: state.showPolicies ? "1" : "0",
  });

  const shown = [...state.slots.keys()].map((id) => seriesById.get(id)).filter((s) => s && hasMetric(s, state.metric));
  const rows = [];
  const bases = new Map();
  for (const s of shown) {
    const {baseYear, points} = seriesPoints(s);
    bases.set(s.id, baseYear);
    const color = slotColor(state.slots.get(s.id));
    for (const p of points) rows.push({...p, id: s.id, label: s.label, kind: s.kind, color});
  }

  g.setEntities({
    items: allSeries.map((s) => ({id: s.id, label: s.label, group: s.group, kind: s.kind,
      available: hasMetric(s, state.metric), value: sidebarValue(s)})),
    groups: GROUP_ORDER,
    max: SLOTS,
    isSelected: (id) => state.slots.has(id),
    colorOf: (id) => slotColor(state.slots.get(id)),
    format: sidebarFormat,
    unavailable: `No ${METRICS[state.metric].label.toLowerCase()} figures`,
    onToggle: (id, on) => { if (on) select(id); else state.slots.delete(id); render(); },
  });

  g.caption.innerHTML = `<strong>${METRICS[state.metric].axis}</strong>`
    + (state.metric === "rate" ? " (accepted ÷ submitted, as published by each venue)"
      : state.scale === "index" ? ` (percent change since ${g.range[0]}; arXiv: since its ${g.range[0]} monthly average)`
      : state.metric === "submissions" ? " (conferences: per year; arXiv: new papers per month)" : " (main track, per year)");
  g.note.innerHTML = "<strong>Note:</strong> " + [
    "Conferences are plotted at each year's main submission deadline; hollow dots mark approximate deadlines.",
    state.metric === "rate" ? "Venues define submissions differently (hover for how)." : "",
    state.metric === "accepted" ? "Accepted papers are main-track counts from DBLP, which match official figures within about 1%." : "",
    "AAAI and IJCAI are on the Venues page only: their counts include other tracks.",
  ].filter(Boolean).join(" ");

  renderLegend(shown, bases);
  renderPolicies(shown);
  g.csv = () => rows.map((r) => ({series: r.label, period: r.kind === "arxiv" ? r.month : r.year,
    [state.metric]: r[state.metric], ...(state.scale === "index" && state.metric !== "rate" ? {percent_change: +(r.value * 100).toFixed(1)} : {})}));

  if (g.tab === "table") { renderTable(rows); return; }
  if (!rows.length) {
    g.chart.replaceChildren(el("p", {className: "note"}, shown.length ? "No data in the selected years." : "Select a venue in the list to see its data."));
    return;
  }

  const width = g.width();
  const conf = rows.filter((r) => r.kind === "conference");
  const ends = shown.length <= 4 ? d3.rollups(rows, (v) => v.at(-1), (r) => r.id).map(([, r]) => r) : [];
  const tipText = (r) => [
    `${r.label} ${r.kind === "arxiv" ? r.month : r.year}`,
    `${METRICS[state.metric].label}: ${fmtValue(r.value)}`
      + (state.scale === "index" && state.metric !== "rate" ? ` (actual ${d3.format(",")(r[state.metric])})` : ""),
    r.kind === "conference" ? `Deadline: ${d3.timeFormat("%b %-d, %Y")(r.date)}${r.approximate ? " (approximate)" : ""}` : "",
    r.basis ? `Submissions counted as: ${r.basis.replace("_", " ")}` : "",
  ].filter(Boolean).join("\n");

  const [xMin, xMax] = d3.extent(rows, (r) => r.date);
  const shownEvents = state.showEvents ? events.filter((e) => e.date >= xMin && e.date <= xMax) : [];
  const marks = [
    Plot.gridY({stroke: "#bfb4f2", strokeOpacity: 1}),
    state.metric === "rate" ? Plot.ruleY([0], {stroke: "#9a86c8"}) : null,
    state.scale === "index" && state.metric !== "rate" ? Plot.ruleY([0], {stroke: "#9a86c8"}) : null,
    // arXiv is monthly and noisy: straight, thinner lines so it reads as background to the conference lines
    Plot.line(rows.filter((r) => r.kind === "arxiv"), {x: "date", y: "value", z: "id", stroke: "color", strokeWidth: 1.5, strokeOpacity: 0.85}),
    Plot.line(conf, {x: "date", y: "value", z: "id", stroke: "color", strokeWidth: 2, curve: "monotone-x"}),
    Plot.dot(conf, {x: "date", y: "value", fill: (r) => (r.approximate ? "#f9eeff" : r.color), stroke: (r) => (r.approximate ? r.color : "#f9eeff"), strokeWidth: 2, r: 4.5}),
    state.showPolicies ? Plot.dot(policyPoints(rows), {
      x: "date", y: "value", symbol: "diamond", r: 7, fill: "#ffffff", stroke: "color", strokeWidth: 2,
      href: (d) => `policies.html#${d.anchor}`, title: (d) => `${d.venue} policy (${d.effective}): ${d.policy}`,
    }) : null,
    ends.length ? Plot.text(ends, {x: "date", y: "value", text: "label", dx: 8, textAnchor: "start", fontSize: 12, fill: "#222222"}) : null,
  ].filter(Boolean);

  const marginLeft = 52, marginRight = ends.length ? 110 : 24, marginBottom = 30;
  const xScale = d3.scaleTime([xMin, xMax], [marginLeft, width - marginRight]);
  const labels = layoutReleaseLabels(shownEvents, xScale, width);
  const marginTop = labels.rows ? labels.rows * ROW_PITCH + 14 : 30;
  const height = Math.min(480, Math.max(300, width * 0.55)) + (marginTop - 30);

  const plot = Plot.plot({
    width,
    height,
    marginTop,
    marginLeft,
    marginRight,
    marginBottom,
    style: {background: "transparent", fontSize: "12px", color: "#52496a"},
    x: {type: "time", label: null, nice: false, domain: [xMin, xMax], ticks: Math.max(3, Math.floor(width / 110))},
    y: {
      label: null, grid: false, zero: state.metric === "rate",
      tickFormat: state.metric === "rate" ? ".0%" : state.scale === "index" ? (v) => (v === 0 ? "0%" : d3.format("+.0%")(v)) : "~s",
    },
    marks,
  });
  drawReleaseLabels(plot, labels, marginTop, height - marginBottom);
  g.chart.replaceChildren(plot);
  lineHover(plot, g.chart, d3.groups(rows, (r) => r.id).map(([id, points]) => ({id, color: points[0].color, points})), {tip: tipText});
}

// Release labels: small boxes in staggered rows above the chart, each joined to its date by a
// dashed line, so labels never overlap however close the releases are.
function layoutReleaseLabels(list, xScale, width) {
  const rowEnds = []; // per row, the boxes already placed
  const boxes = list.map((e) => {
    const w = Math.ceil(measure.measureText(e.label).width) + 16;
    const x = xScale(e.date);
    const left = Math.max(4, Math.min(x - w / 2, width - w - 4));
    let row = rowEnds.findIndex((placed) => placed.every((b) => left >= b.right + BOX_GAP || left + w + BOX_GAP <= b.left));
    if (row < 0) row = rowEnds.length;
    (rowEnds[row] ??= []).push({left, right: left + w});
    return {...e, x, left, w, row};
  });
  return {boxes, rows: rowEnds.length};
}

function drawReleaseLabels(plot, {boxes, rows}, top, bottom) {
  if (!rows) return;
  const svg = d3.select(plot);
  const fmt = d3.timeFormat("%b %-d, %Y");
  const rowTop = (row) => top - 10 - (row + 1) * ROW_PITCH + (ROW_PITCH - BOX_HEIGHT);
  // lines go first so the data is drawn over them
  const lines = svg.insert("g", ":first-child").attr("aria-hidden", "true");
  const layer = svg.append("g").attr("font-family", "Lexend, sans-serif").attr("font-size", 11);
  for (const b of boxes) {
    const boxBottom = rowTop(b.row) + BOX_HEIGHT;
    lines.append("line").attr("x1", b.x).attr("x2", b.x).attr("y1", boxBottom + 4).attr("y2", bottom)
      .attr("stroke", "#9a86c8").attr("stroke-width", 1.5).attr("stroke-dasharray", "4,4");
    const a = layer.append("a").attr("href", b.source_url).attr("target", "_blank").attr("rel", "noopener").style("cursor", "pointer");
    a.append("title").text(`${b.label} (${fmt(b.date)})`);
    a.append("rect").attr("x", b.left).attr("y", rowTop(b.row)).attr("width", b.w).attr("height", BOX_HEIGHT)
      .attr("rx", 5).attr("fill", "#f9eeff").attr("stroke", "#9a86c8").attr("stroke-width", 1.5);
    // pointer toward the dashed line
    a.append("path").attr("d", `M${b.x - 4},${boxBottom} L${b.x + 4},${boxBottom} L${b.x},${boxBottom + 5} Z`)
      .attr("fill", "#9a86c8");
    a.append("text").attr("x", b.left + b.w / 2).attr("y", rowTop(b.row) + BOX_HEIGHT / 2).attr("dy", "0.34em")
      .attr("text-anchor", "middle").attr("fill", "#2b1430").text(b.label);
  }
}

function policyPoints(rows) {
  const out = [];
  for (const p of policies) {
    const id = p.venue === "arXiv (CS)" ? "arxiv:cs" : p.venue;
    const series = rows.filter((r) => r.id === id);
    if (!series.length) continue;
    let point;
    if (p.effective.length > 4) {
      const when = new Date(p.effective.length === 7 ? p.effective + "-15" : p.effective);
      if (when < series[0].date || when > series.at(-1).date) continue;
      point = series.reduce((a, b) => (Math.abs(b.date - when) < Math.abs(a.date - when) ? b : a));
    } else {
      point = series.find((r) => r.year === +p.effective);
    }
    if (point) out.push({...p, date: point.date, value: point.value, color: point.color});
  }
  return out;
}

function renderLegend(shown, bases) {
  const items = shown.map((s) => {
    const base = bases.get(s.id);
    return el("span", {}, `<span class="swatch" style="background:${slotColor(state.slots.get(s.id))};border-color:transparent"></span>${s.label}`
      + (base && base !== g.range[0] ? ` <small>(base ${base})</small>` : ""));
  });
  if (state.showPolicies) items.push(el("span", {}, "<span>◇</span> Policy (click for details)"));
  g.legend.replaceChildren(...items);
}

function renderTable(rows) {
  if (!rows.length) { g.table.replaceChildren(el("p", {className: "note"}, "Select a venue to see its data.")); return; }
  const relative = state.scale === "index" && state.metric !== "rate";
  g.table.replaceChildren(tableFrom([
    {key: "label", label: "Series"},
    {key: "year", label: "Period", format: (v, r) => (r.kind === "arxiv" ? r.month : v)},
    {key: state.metric, label: METRICS[state.metric].label, format: (v) => (state.metric === "rate" ? d3.format(".1%")(v) : d3.format(",")(v))},
    ...(relative ? [{key: "value", label: `Change since ${g.range[0]}`, format: d3.format("+.0%")}] : []),
    {key: "source", label: "Source", format: (v, r) => (v ? `<a href="${v}">source</a>` : r.kind === "arxiv" ? "arXiv API" : state.metric === "accepted" ? "DBLP" : "")},
  ], rows));
}

function renderPolicies(shown) {
  const ids = new Set(shown.map((s) => s.id));
  const relevant = policies.filter((p) => ids.has(p.venue === "arXiv (CS)" ? "arxiv:cs" : p.venue));
  const host = document.getElementById("policies");
  if (!relevant.length) {
    host.replaceChildren(el("p", {className: "note"}, "No policies recorded for the selected venues."));
    return;
  }
  host.replaceChildren(...relevant.sort((a, b) => a.effective.localeCompare(b.effective)).map((p) => el("article",
    {className: "card", id: p.anchor},
    `<h3>${p.venue} · ${p.effective} <span class="tag">${p.category}</span></h3>
     <p>${p.policy}</p>
     ${p.metric ? `<p><strong>Measured:</strong> ${p.metric}${p.metric_source ? ` (${p.metric_source})` : ""}</p>` : ""}
     <p class="note"><a href="${p.source_url}">Source</a> · ${p.status}</p>`)));
}
