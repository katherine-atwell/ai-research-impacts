import {loadAll, buildVenueSeries, buildArxivSeries, indexed} from "./data.js";
import {renderChrome, el, tableFrom, dataSourceId} from "./common.js";
import {grapher, sliderControl, switchControl, selectControl, settingsControl, urlState, lineHover} from "./grapher.js";

renderChrome();

const SLOTS = 8;
const GROUP_ORDER = ["AI", "NLP", "NLP (Findings)", "HCI", "arXiv"];
const DEFAULT_PICKS = {conferences: ["ICLR", "NeurIPS", "ACL", "EMNLP", "CHI"], arxiv: ["arxiv:cs", "arxiv:cs.AI", "arxiv:cs.LG", "arxiv:cs.CL", "arxiv:cs.HC"]};
const METRICS = {
  submissions: {label: "Submissions", axis: "Submissions"},
  accepted: {label: "Accepted papers", axis: "Accepted papers"},
  rate: {label: "Acceptance rate", axis: "Acceptance rate"},
};


// A waving flag on a pole, drawn within a symbol's box: the pole stands on the mark's center line, the cloth runs right.
const FLAG = {draw(context, size) {
  const h = Math.sqrt(size) * 0.8, w = h * 1.5, p = 1.75; // p: half the pole's width
  context.moveTo(-p, h); context.lineTo(-p, -h);
  context.bezierCurveTo(w * 0.3, -h * 1.25, w * 0.6, -h * 0.55, w, -h * 0.8);
  context.lineTo(w, h * 0.2);
  context.bezierCurveTo(w * 0.6, h * 0.45, w * 0.3, -h * 0.25, p, 0);
  context.lineTo(p, h);
  context.closePath();
}};

const css = getComputedStyle(document.documentElement);
const slotColor = (slot) => css.getPropertyValue(`--series-${slot + 1}`).trim();

// Everything a viewer can change lives in the URL, so a link reproduces the view.
const url = urlState({
  metric: "submissions", scale: "index", source: "conferences", venues: DEFAULT_PICKS.conferences.join("~"),
  time: "", policies: "1", focus: "", share: "0", smooth: "none",
});
const venueIds = url.state.venues.split("~");
const state = {
  // old links listed conferences and arXiv together; a list with only arXiv series opens the arXiv view
  source: url.state.source === "arxiv" || (venueIds.length && venueIds.every((id) => id.startsWith("arxiv:"))) ? "arxiv" : "conferences",
  metric: METRICS[url.state.metric] ? url.state.metric : "submissions",
  scale: url.state.scale === "actual" ? "actual" : "index",
  showPolicies: url.state.policies !== "0",
  share: url.state.share === "1", // arXiv view: each category as a share of all CS papers
  smooth: ["3", "12"].includes(url.state.smooth) ? url.state.smooth : "none", // arXiv view: months averaged
  pin: null, // {id, time}: a data point whose tooltip stays open
  focus: url.state.focus || null, // series id whose policies are listed below the chart
  slots: new Map(), // series id -> color slot; a series keeps its color while selected
};
if (state.metric === "rate") state.scale = "actual";
if (state.source === "arxiv") state.metric = "submissions"; // arXiv has no acceptance figures
if (state.source !== "arxiv") { state.share = false; state.smooth = "none"; }
// Values shown as plain percentages, never as change since a base year: acceptance rates and arXiv shares
const isPct = () => state.metric === "rate" || (state.source === "arxiv" && state.share);
if (isPct()) state.scale = "actual";

const data = await loadAll();
const allSeries = [...buildVenueSeries(data), ...buildArxivSeries(data)].filter((s) => s.headline);
const seriesById = new Map(allSeries.map((s) => [s.id, s]));
const policies = data.policies.map((p, i) => ({...p, anchor: `p-${i}`}));
const years = d3.range(2020, d3.max(allSeries, (s) => d3.max(s.points, (p) => p.year)) + 1);

const inSource = (s) => (state.source === "arxiv") === (s.kind === "arxiv");
const saved = {conferences: new Map(), arxiv: new Map()}; // selections of the view that isn't showing
for (const id of venueIds) if (seriesById.has(id) && inSource(seriesById.get(id))) select(id);

const g = grapher(document.getElementById("grapher"), {
  title: "Research output: CS",
  subtitle: "Papers submitted to and accepted at major conferences, with the policies venues adopted in response. "
    + "Switch to arXiv for monthly counts and shares of new computer science papers by category.",
  source: "DBLP; arXiv API; the venues' published figures (compiled by Katherine Atwell)",
  sidebar: {title: "Select venues", valueLabel: "Latest value", inline: true, buttonLabel: "Venues"},
  onChange: render,
});
g.filename = "ai-research-output";
g.range = [years[0], years.at(-1)];

renderControls();
render();

function select(id) {
  if (state.slots.has(id) || state.slots.size >= SLOTS) return;
  const used = new Set(state.slots.values());
  state.slots.set(id, [...Array(SLOTS).keys()].find((s) => !used.has(s)));
}

// Conferences and arXiv are separate views, each remembering its own selection.
function switchSource(source) {
  saved[state.source] = state.slots;
  state.source = source;
  state.slots = new Map();
  const picks = saved[source].size ? [...saved[source].keys()] : DEFAULT_PICKS[source];
  for (const id of picks) if (seriesById.has(id)) select(id);
  if (source === "arxiv") state.metric = "submissions";
  state.focus = state.pin = null;
  renderControls();
  render();
}

function hasMetric(series, metric) {
  if (series.id === "arxiv:cs" && state.source === "arxiv" && state.share) return false; // all CS is 100% of itself
  return series.points.some((p) => p[metric] != null);
}

function renderControls() {
  g.scope.replaceChildren(switchControl("Conferences", "arXiv", state.source === "arxiv", (on) => switchSource(on ? "arxiv" : "conferences")));
  g.metrics.replaceChildren(...(state.source === "arxiv" ? [] : [sliderControl(Object.entries(METRICS).map(([k, m]) => [k, m.label]), state.metric, (v) => {
    state.metric = v;
    if (v === "rate") state.scale = "actual";
    renderControls();
    render();
  })]));
  g.controls.replaceChildren(
    switchControl("Actual numbers", "Percent change", state.scale === "index", (on) => {
      state.scale = on ? "index" : "actual";
      render();
    }, {disabled: isPct(), title: isPct() ? (state.metric === "rate" ? "Acceptance rates are shown as they are" : "Shares are shown as they are") : ""}),
    ...(state.source === "arxiv" ? [
      switchControl("Papers per month", "Share of all CS", state.share, (on) => {
        state.share = on;
        if (on) state.scale = "actual";
        renderControls();
        render();
      }),
      selectControl("Smoothing", [["none", "None"], ["3", "3-month average"], ["12", "12-month average"]], state.smooth,
        (v) => { state.smooth = v; render(); }),
    ] : []),
    settingsControl([["showPolicies", "Venue policies"]],
      (k) => state[k], (k, on) => { state[k] = on; render(); }),
  );
}

function inRange(p) {
  return p.year >= g.range[0] && p.year <= g.range[1];
}

// A series' points in the selected years. In the relative view, the base (= 100) is the first
// year in the selected range that has data, so the base year is the first year with data.
function arxivPoints(series) {
  let pts = series.points;
  if (state.share) {
    const total = new Map(seriesById.get("arxiv:cs").points.map((p) => [p.month, p.submissions]));
    pts = pts.map((p) => ({...p, submissions: p.submissions / total.get(p.month)}));
  }
  const w = state.smooth === "none" ? 0 : +state.smooth;
  if (w) {
    // averaged over the full series first, so the first months of a narrowed range still get a full average
    pts = pts.map((p, i) => {
      const slice = pts.slice(Math.max(0, i - w + 1), i + 1);
      return slice.length < w ? null : {...p, submissions: d3.mean(slice, (q) => q.submissions)};
    }).filter(Boolean);
  }
  return pts;
}

function seriesPoints(series) {
  const key = state.metric;
  const base = series.kind === "arxiv" ? {...series, points: arxivPoints(series)} : series;
  const inWindow = {...base, points: base.points.filter(inRange)};
  if (state.scale === "index" && !isPct()) {
    // indexed() puts the base year at 100; show it as the change from that base (0 = no change)
    const {baseYear, points} = indexed(inWindow, key);
    return {baseYear, points: points.map((p) => ({...p, value: p.value / 100 - 1}))};
  }
  return {baseYear: null, points: inWindow.points.filter((p) => p[key] != null).map((p) => ({...p, value: p[key]}))};
}

function fmtValue(v) {
  if (state.metric === "rate" || isPct()) return d3.format(".1%")(v);
  return state.scale === "index" ? d3.format("+.0%")(v) : d3.format(",")(Math.round(v));
}

// The value beside each venue in the sidebar: change over the range (relative view), otherwise
// the latest value. arXiv is monthly, so its latest value is the last year's monthly average.
function sidebarValue(series) {
  if (!hasMetric(series, state.metric)) return null;
  const {points} = seriesPoints(series);
  if (!points.length) return null;
  const lastYear = points.at(-1).year;
  if (state.scale === "index" && !isPct() && lastYear === points[0].year) return null;
  const last = series.kind === "arxiv" ? d3.mean(points.filter((p) => p.year === lastYear), (p) => p.value) : points.at(-1).value;
  return last;
}

function sidebarFormat(v, item) {
  if (isPct()) return d3.format(state.metric === "rate" ? ".0%" : ".1%")(v);
  if (state.scale === "index") return (v > 0 ? "+" : "") + d3.format(".0%")(v);
  return d3.format(",.0f")(v) + (item.kind === "arxiv" ? "/mo" : "");
}

function render() {
  if (!state.slots.has(state.focus)) state.focus = null;
  if (state.pin && !state.slots.has(state.pin.id)) state.pin = null;
  url.save({
    metric: state.metric, scale: state.scale, source: state.source, venues: [...state.slots.keys()].join("~"),
    policies: state.showPolicies ? "1" : "0", share: state.share ? "1" : "0", smooth: state.smooth,
    focus: state.focus ?? "",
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
    items: allSeries.filter(inSource).map((s) => ({id: s.id, label: s.label, group: s.group, kind: s.kind,
      available: hasMetric(s, state.metric), value: sidebarValue(s)})),
    groups: GROUP_ORDER,
    max: SLOTS,
    isSelected: (id) => state.slots.has(id),
    colorOf: (id) => slotColor(state.slots.get(id)),
    format: sidebarFormat,
    unavailable: `No ${METRICS[state.metric].label.toLowerCase()} figures`,
    onToggle: (id, on) => { if (on) select(id); else state.slots.delete(id); render(); },
  });

  g.note.innerHTML = "<strong>Note:</strong> " + [
    state.source === "arxiv" ? "arXiv counts new papers per month, in each category, as primary or cross-listed."
      : "Conferences are plotted at each year's main submission deadline; hollow dots mark approximate deadlines.",
    state.metric === "rate" ? "Venues define submissions differently (hover for how)." : "",
    state.metric === "accepted" ? "Accepted papers are main-track counts from DBLP, which match official figures within about 1%." : "",
    state.source === "arxiv" ? "" : "AAAI and IJCAI are on the Venues page only: their counts include other tracks.",
  ].filter(Boolean).join(" ");

  renderLegend(shown, bases);
  renderPolicies(shown);
  g.csv = () => rows.map((r) => ({series: r.label, period: r.kind === "arxiv" ? r.month : r.year,
    [state.metric]: r[state.metric], ...(state.scale === "index" && !isPct() ? {percent_change: +(r.value * 100).toFixed(1)} : {})}));

  if (g.tab === "table") { renderTable(rows); return; }
  if (!rows.length) {
    g.chart.replaceChildren(el("p", {className: "note"}, shown.length ? "No data in the selected years." : `Choose ${state.source === "arxiv" ? "a category" : "a venue"} from the dropdown to see its data.`));
    return;
  }

  const width = g.width();
  const conf = rows.filter((r) => r.kind === "conference");
  const ends = shown.length <= 4 ? d3.rollups(rows, (v) => v.at(-1), (r) => r.id).map(([, r]) => r) : [];
  const policyAt = d3.group(state.showPolicies ? policyPoints(rows) : [], (p) => p.id, (p) => +p.date);
  // Hover box: title, labeled rows, and (once the point is kept open) the policies flagged there.
  const tipText = (r, line, open) => {
    const flagged = policyAt.get(r.id)?.get(+r.date) ?? [];
    return {
      title: `${r.label} ${r.kind === "arxiv" ? r.month : r.year}`,
      rows: [
        [state.share && r.kind === "arxiv" ? "Share of all CS" : METRICS[state.metric].label, fmtValue(r.value)
          + (state.scale === "index" && !isPct() ? ` (actual ${d3.format(",.0f")(r[state.metric])})` : "")],
        r.kind === "conference" ? ["Deadline", d3.timeFormat("%b %-d, %Y")(r.date) + (r.approximate ? " (approximate)" : "")] : null,
        flagged.length && !open ? ["Policies", `${flagged.length} (click to read)`] : null,
      ].filter(Boolean),
      notes: open ? flagged.map((p) => [`${p.effective} · ${p.category}`, p.summary, p.source_url]) : [],
    };
  };

  const [xMin, xMax] = d3.extent(rows, (r) => r.date);
  const marks = [
    Plot.gridY({stroke: "#bfb4f2", strokeOpacity: 1}),
    isPct() ? Plot.ruleY([0], {stroke: "#9a86c8"}) : null,
    state.scale === "index" && !isPct() ? Plot.ruleY([0], {stroke: "#9a86c8"}) : null,
    // arXiv is monthly and noisy: straight, thinner lines so it reads as background to the conference lines
    Plot.line(rows.filter((r) => r.kind === "arxiv"), {x: "date", y: "value", z: "id", stroke: "color", strokeWidth: (r) => (r.id === state.focus ? 3 : 1.5), strokeOpacity: (r) => dim(r.id, 0.85)}),
    Plot.line(conf, {x: "date", y: "value", z: "id", stroke: "color", strokeWidth: (r) => (r.id === state.focus ? 4 : 2), strokeOpacity: (r) => dim(r.id, 1), curve: "monotone-x"}),
    Plot.dot(conf, {x: "date", y: "value", fill: (r) => (r.approximate ? "#f9eeff" : r.color), stroke: (r) => (r.approximate ? r.color : "#f9eeff"), strokeWidth: 2, r: 4.5}),
    // one flag beside each data point that has policies, in the series' color
    state.showPolicies ? Plot.dot(flagPoints(policyPoints(rows)), {
      x: "date", y: "value", symbol: FLAG, r: 8, dx: 1, dy: -11, fill: "color", stroke: "#f9eeff", strokeWidth: 1,
    }) : null,
    ends.length ? Plot.text(ends, {x: "date", y: "value", text: "label", dx: 8, textAnchor: "start", fontSize: 12, fill: "#222222"}) : null,
  ].filter(Boolean);

  const marginLeft = 52, marginRight = ends.length ? 110 : 24, marginTop = 30, marginBottom = 30;
  const height = Math.min(480, Math.max(300, width * 0.55));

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
      label: null, grid: false, zero: isPct(),
      tickFormat: isPct() ? ".0%" : state.scale === "index" ? (v) => (v === 0 ? "0%" : d3.format("+.0%")(v)) : "~s",
    },
    marks,
  });
  g.chart.replaceChildren(plot);
  lineHover(plot, g.chart, d3.groups(rows, (r) => r.id).map(([id, points]) => ({id, color: points[0].color, points})), {
    tip: tipText,
    tipLink: (r) => `data-sources.html#${r.kind === "arxiv" ? "ds-arxiv" : dataSourceId(r.id, r.year)}`,
    pinned: state.pin,
    onSelect: (id, point) => {
      if (point) { // a data point: keep its tooltip open (click it again to close)
        const same = state.pin?.id === id && state.pin.time === +point.date;
        state.pin = same ? null : {id, time: +point.date};
        state.focus = id;
      } else { // elsewhere on a line selects it; on empty chart clears the selection
        state.pin = null;
        state.focus = id && id !== state.focus ? id : null;
      }
      render();
    },
  });
}

// Lines fade while another one is selected.
function dim(id, opacity) { return state.focus && id !== state.focus ? 0.3 : opacity; }

// One flag per data point, however many policies it carries.
function flagPoints(points) {
  return [...d3.group(points, (p) => `${p.id}|${+p.date}`).values()].map((g) => g[0]);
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
    if (point) out.push({...p, id, date: point.date, value: point.value, color: point.color});
  }
  return out;
}

// A small key beside the chart: the color of each plotted venue. Venues are chosen from the dropdown above.
function renderLegend(shown, bases) {
  const items = shown.map((s) => {
    const base = bases.get(s.id);
    const item = el("span", {},
      `<span class="swatch" style="background:${slotColor(state.slots.get(s.id))};border-color:transparent"></span>${s.label}`
      + (base && base !== g.range[0] ? ` <small>(base ${base})</small>` : ""));
    item.dataset.label = s.label;
    return item;
  });
  if (!items.length) items.push(el("span", {className: "note"}, "No venues selected"));
  g.legend.replaceChildren(...items);
  const noun = state.source === "arxiv" ? "Categories" : "Venues";
  g.pickerButton.textContent = `${noun} (${state.slots.size}) ▾`;
  g.host.querySelector(".entities__title").textContent = `Select ${noun.toLowerCase()}`;
}

function renderTable(rows) {
  if (!rows.length) { g.table.replaceChildren(el("p", {className: "note"}, "Select a venue to see its data.")); return; }
  const relative = state.scale === "index" && !isPct();
  g.table.replaceChildren(tableFrom([
    {key: "label", label: "Series"},
    {key: "year", label: "Period", format: (v, r) => (r.kind === "arxiv" ? r.month : v)},
    {key: state.metric, label: METRICS[state.metric].label, format: (v) => (isPct() ? d3.format(".1%")(v) : d3.format(",")(v))},
    ...(relative ? [{key: "value", label: `Change since ${g.range[0]}`, format: d3.format("+.0%")}] : []),
    {key: "source", label: "Source", format: (v, r) => (v ? `<a href="${v}">source</a>` : r.kind === "arxiv" ? "arXiv API" : state.metric === "accepted" ? "DBLP" : "")},
  ], rows));
}

function renderPolicies() {
  const host = document.getElementById("policies");
  const title = document.getElementById("policies-title");
  const s = seriesById.get(state.focus);
  if (!s) {
    title.textContent = "Policies";
    host.replaceChildren(el("p", {className: "note"}, "Click a line on the chart to list that venue's policies here."));
    return;
  }
  title.textContent = `Policies at ${s.label}`;
  const relevant = policies.filter((p) => (p.venue === "arXiv (CS)" ? "arxiv:cs" : p.venue) === s.id);
  if (!relevant.length) {
    host.replaceChildren(el("p", {className: "note"}, `No policies recorded for ${s.label}.`));
    return;
  }
  host.replaceChildren(...relevant.sort((a, b) => a.effective.localeCompare(b.effective)).map((p) => el("article",
    {className: "card", id: p.anchor},
    `<h3>${p.effective} <span class="tag">${p.category}</span></h3>
     <p>${p.summary} <a href="${p.source_url}">Source</a></p>`)));
}
