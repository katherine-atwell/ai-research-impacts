import {loadAll, buildVenueSeries, buildArxivSeries, indexed} from "./data.js";
import {renderChrome} from "./common.js";

renderChrome();

const SLOTS = 8;
const DEFAULT_SELECTION = ["ICLR", "NeurIPS", "ACL", "EMNLP", "CHI", "arxiv:cs"];
const GROUP_ORDER = ["AI", "NLP", "NLP (Findings)", "HCI", "arXiv"];
const METRICS = {
  submissions: {label: "Submissions", axis: "Submissions"},
  accepted: {label: "Accepted papers", axis: "Accepted papers"},
  rate: {label: "Acceptance rate", axis: "Acceptance rate"},
};
// Releases within this many days share one numbered marker so markers don't overlap.
const EVENT_MERGE_DAYS = 35;

const css = getComputedStyle(document.documentElement);
const slotColor = (slot) => css.getPropertyValue(`--series-${slot + 1}`).trim();

const state = {
  metric: "submissions",
  scale: "index",
  showEvents: true,
  showPolicies: true,
  slots: new Map(), // series id -> color slot; a series keeps its color while selected
};

const data = await loadAll();
const allSeries = [...buildVenueSeries(data), ...buildArxivSeries(data)].filter((s) => s.headline);
const seriesById = new Map(allSeries.map((s) => [s.id, s]));
const events = mergeEvents(data.events.map((e) => ({...e, date: new Date(e.date + "T00:00:00")})));
const policies = data.policies.map((p, i) => ({...p, anchor: `p-${i}`}));

for (const id of DEFAULT_SELECTION) select(id);
renderControls();
render();

function select(id) {
  if (state.slots.has(id) || state.slots.size >= SLOTS) return;
  const used = new Set(state.slots.values());
  const free = [...Array(SLOTS).keys()].find((s) => !used.has(s));
  state.slots.set(id, free);
}

function hasMetric(series, metric) {
  return series.points.some((p) => p[metric] != null);
}

function radioGroup(el, name, options, current, onChange) {
  el.replaceChildren(...options.map(([value, label]) => {
    const chip = document.createElement("label");
    chip.className = "chip";
    chip.innerHTML = `<input type="radio" name="${name}" value="${value}"> ${label}`;
    const input = chip.querySelector("input");
    input.checked = value === current;
    input.addEventListener("change", () => onChange(value));
    return chip;
  }));
}

function renderControls() {
  radioGroup(document.getElementById("metric"), "metric",
    Object.entries(METRICS).map(([k, m]) => [k, m.label]), state.metric,
    (v) => { state.metric = v; if (v === "rate") state.scale = "actual"; renderControls(); render(); });

  radioGroup(document.getElementById("scale"), "scale",
    [["index", "Relative to first year (= 100)"], ["actual", "Actual numbers"]], state.scale,
    (v) => { state.scale = v; render(); });
  for (const input of document.querySelectorAll('#scale input')) {
    input.disabled = state.metric === "rate" && input.value === "index";
    input.closest(".chip").dataset.disabled = input.disabled;
  }

  const markers = document.getElementById("markers");
  markers.replaceChildren(...[["showEvents", "Model and tool releases"], ["showPolicies", "Venue policies"]].map(([key, label]) => {
    const chip = document.createElement("label");
    chip.className = "chip";
    chip.innerHTML = `<input type="checkbox"> ${label}`;
    const input = chip.querySelector("input");
    input.checked = state[key];
    input.addEventListener("change", () => { state[key] = input.checked; render(); });
    return chip;
  }));

  const venues = document.getElementById("venues");
  const groups = d3.group(allSeries, (s) => s.group);
  venues.replaceChildren(...GROUP_ORDER.filter((g) => groups.has(g)).map((group) => {
    const fs = document.createElement("fieldset");
    fs.className = "control-group";
    fs.innerHTML = `<legend>${group}</legend><div class="choices"></div>`;
    fs.querySelector(".choices").append(...groups.get(group).map(venueChip));
    return fs;
  }));
}

function venueChip(series) {
  const chip = document.createElement("label");
  chip.className = "chip";
  const available = hasMetric(series, state.metric);
  const selected = state.slots.has(series.id);
  const full = state.slots.size >= SLOTS && !selected;
  chip.innerHTML = `<input type="checkbox"> <span class="swatch"></span> ${series.label}`;
  const input = chip.querySelector("input");
  input.checked = selected;
  input.disabled = !available || full;
  chip.dataset.disabled = input.disabled;
  if (!available) chip.title = `No ${METRICS[state.metric].label.toLowerCase()} data for ${series.label}`;
  else if (full) chip.title = `Up to ${SLOTS} series at a time; deselect one first`;
  if (selected) {
    const sw = chip.querySelector(".swatch");
    sw.style.background = slotColor(state.slots.get(series.id));
    sw.style.borderColor = "transparent";
  }
  input.addEventListener("change", () => {
    if (input.checked) select(series.id); else state.slots.delete(series.id);
    renderControls();
    render();
  });
  return chip;
}

function mergeEvents(list) {
  const sorted = [...list].sort((a, b) => a.date - b.date);
  const merged = [];
  for (const e of sorted) {
    const last = merged.at(-1);
    if (last && (e.date - last.items.at(-1).date) / 864e5 <= EVENT_MERGE_DAYS) last.items.push(e);
    else merged.push({date: e.date, items: [e]});
  }
  return merged.map((m, i) => ({...m, n: String(i + 1)}));
}

function visibleSeries() {
  return [...state.slots.keys()]
    .map((id) => seriesById.get(id))
    .filter((s) => s && hasMetric(s, state.metric));
}

function seriesPoints(series) {
  const key = state.metric;
  if (state.scale === "index" && key !== "rate") {
    const {baseYear, points} = indexed(series, key);
    return {baseYear, points};
  }
  return {baseYear: null, points: series.points.filter((p) => p[key] != null).map((p) => ({...p, value: p[key]}))};
}

function fmtValue(v) {
  if (state.metric === "rate") return d3.format(".1%")(v);
  return state.scale === "index" ? d3.format(".0f")(v) : d3.format(",")(Math.round(v));
}

function render() {
  const shown = visibleSeries();
  const rows = [];
  const bases = new Map();
  for (const s of shown) {
    const {baseYear, points} = seriesPoints(s);
    bases.set(s.id, baseYear);
    const color = slotColor(state.slots.get(s.id));
    for (const p of points) rows.push({...p, id: s.id, label: s.label, kind: s.kind, color});
  }

  renderLegend(shown, bases);
  renderEventKey();
  renderTable(shown, rows);
  renderPolicies(shown);

  const chart = document.getElementById("chart");
  if (!rows.length) {
    chart.replaceChildren(Object.assign(document.createElement("p"), {className: "note", textContent: "Select a venue to see its data."}));
    return;
  }

  const width = Math.max(chart.clientWidth, 640);
  const conf = rows.filter((r) => r.kind === "conference");
  const ends = shown.length <= 4 ? d3.rollups(rows, (v) => v.at(-1), (r) => r.id).map(([, r]) => r) : [];
  const tipText = (r) => [
    `${r.label} ${r.kind === "arxiv" ? r.month : r.year}`,
    `${METRICS[state.metric].label}: ${fmtValue(r.value)}`
      + (state.scale === "index" && state.metric !== "rate" ? ` (actual ${d3.format(",")(r[state.metric])})` : ""),
    r.kind === "conference" ? `Deadline: ${d3.timeFormat("%b %-d, %Y")(r.date)}${r.approximate ? " (approximate)" : ""}` : "",
    r.basis ? `Submissions counted as: ${r.basis.replace("_", " ")}` : "",
  ].filter(Boolean).join("\n");

  const policyMarks = state.showPolicies ? policyPoints(rows) : [];
  const marks = [
    Plot.gridY({stroke: "#bfb4f2", strokeOpacity: 1}),
    state.metric === "rate" ? Plot.ruleY([0], {stroke: "#9a86c8"}) : null,
    state.showEvents ? Plot.ruleX(events, {x: "date", stroke: "#9a86c8", strokeWidth: 1.5, strokeDasharray: "4,4"}) : null,
    state.showEvents ? Plot.dot(events, {x: "date", frameAnchor: "top", dy: 2, r: 8, fill: "#9085c0", stroke: "#f9eeff", strokeWidth: 2,
      title: (e) => e.items.map((i) => `${i.label} (${d3.timeFormat("%b %-d, %Y")(i.date)})`).join("\n")}) : null,
    state.showEvents ? Plot.text(events, {x: "date", frameAnchor: "top", dy: 2, text: "n", fill: "#ffffff", fontSize: 10, fontWeight: 600}) : null,
    // arXiv is monthly and noisy: straight, thinner lines so it reads as background to the conference lines
    Plot.line(rows.filter((r) => r.kind === "arxiv"), {x: "date", y: "value", z: "id", stroke: "color", strokeWidth: 1.5, strokeOpacity: 0.85}),
    Plot.line(conf, {x: "date", y: "value", z: "id", stroke: "color", strokeWidth: 2, curve: "monotone-x"}),
    Plot.dot(conf, {x: "date", y: "value", fill: (r) => (r.approximate ? "#f9eeff" : r.color), stroke: (r) => (r.approximate ? r.color : "#f9eeff"), strokeWidth: 2, r: 4.5}),
    Plot.dot(policyMarks, {
      x: "date", y: "value", symbol: "diamond", r: 7, fill: "#ffffff", stroke: "color", strokeWidth: 2,
      href: (d) => `policies.html#${d.anchor}`, title: (d) => `${d.venue} policy (${d.effective}): ${d.policy}`,
    }),
    ends.length ? Plot.text(ends, {x: "date", y: "value", text: "label", dx: 8, textAnchor: "start", fontSize: 12, fill: "#222222"}) : null,
    Plot.tip(rows, Plot.pointer({x: "date", y: "value", title: tipText, fontSize: 12})),
  ].filter(Boolean);

  const plot = Plot.plot({
    width,
    height: 460,
    marginTop: 24,
    marginLeft: 56,
    marginRight: ends.length ? 110 : 24,
    style: {background: "transparent", fontSize: "12px", color: "#52496a"},
    x: {type: "time", label: null, nice: false},
    y: {
      label: state.metric === "rate" ? METRICS.rate.axis
        : state.scale === "index" ? `${METRICS[state.metric].axis}, relative to first year (= 100)` : METRICS[state.metric].axis,
      grid: false, zero: state.metric === "rate",
      tickFormat: state.metric === "rate" ? ".0%" : state.scale === "index" ? "d" : "~s",
    },
    marks,
  });
  chart.replaceChildren(plot);

  document.getElementById("chart-note").textContent = [
    "Conferences are plotted at each year's main submission deadline; hollow dots mark approximate deadlines.",
    state.metric === "rate" ? "Acceptance rates use each venue's own figures; venues define submissions differently (hover for how)." : "",
    state.metric === "submissions" ? "Submissions are the venues' published figures (arXiv: new papers per month)." : "",
    state.metric === "accepted" ? "Accepted papers are main-track counts from DBLP, which match official figures within about 1%." : "",
    "AAAI and IJCAI are on the Venues page only: their counts include other tracks.",
  ].filter(Boolean).join(" ");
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
      point = series.reduce((a, b) => (Math.abs(b.date - when) < Math.abs(a.date - when) ? b : a));
    } else {
      point = series.find((r) => r.year === +p.effective);
    }
    if (point) out.push({...p, date: point.date, value: point.value, color: point.color});
  }
  return out;
}

function renderLegend(shown, bases) {
  const legend = document.getElementById("legend");
  const items = shown.map((s) => {
    const span = document.createElement("span");
    const base = bases.get(s.id);
    span.innerHTML = `<span class="swatch" style="background:${slotColor(state.slots.get(s.id))};border-color:transparent"></span>${s.label}`
      + (base && base !== 2020 ? ` <small>(base ${base})</small>` : "");
    return span;
  });
  if (state.showEvents) items.push(Object.assign(document.createElement("span"), {innerHTML: '<span class="event-n">1</span> Release (key below the chart)'}));
  if (state.showPolicies) items.push(Object.assign(document.createElement("span"), {innerHTML: "<span>◇</span> Policy (click for details)"}));
  legend.replaceChildren(...items);
}

function renderEventKey() {
  const host = document.getElementById("events-key");
  if (!state.showEvents) { host.replaceChildren(); return; }
  const fmt = d3.timeFormat("%b %-d, %Y");
  host.replaceChildren(...events.map((e) => {
    const li = document.createElement("li");
    li.innerHTML = `<span class="event-n">${e.n}</span> `
      + e.items.map((i) => `<a href="${i.source_url}">${i.label}</a> (${fmt(i.date)})`).join("; ");
    return li;
  }));
}

function renderTable(shown, rows) {
  const host = document.getElementById("table");
  if (!rows.length) { host.replaceChildren(); return; }
  const table = document.createElement("table");
  table.className = "data";
  table.innerHTML = `<thead><tr><th scope="col">Series</th><th scope="col">Period</th><th scope="col">${METRICS[state.metric].label}</th>`
    + (state.scale === "index" && state.metric !== "rate" ? `<th scope="col">Relative (= 100)</th>` : "")
    + `<th scope="col">Source</th></tr></thead>`;
  const body = document.createElement("tbody");
  for (const r of rows) {
    const tr = document.createElement("tr");
    const period = r.kind === "arxiv" ? r.month : r.year;
    const actual = state.metric === "rate" ? d3.format(".1%")(r.value) : d3.format(",")(r[state.metric]);
    tr.innerHTML = `<td>${r.label}</td><td>${period}</td><td>${actual}</td>`
      + (state.scale === "index" && state.metric !== "rate" ? `<td>${d3.format(".0f")(r.value)}</td>` : "")
      + `<td>${r.source ? `<a href="${r.source}">source</a>` : r.kind === "arxiv" ? "arXiv API" : state.metric === "accepted" ? "DBLP" : ""}</td>`;
    body.append(tr);
  }
  table.append(body);
  host.replaceChildren(table);
}

function renderPolicies(shown) {
  const ids = new Set(shown.map((s) => s.id));
  const relevant = policies.filter((p) => ids.has(p.venue === "arXiv (CS)" ? "arxiv:cs" : p.venue));
  const host = document.getElementById("policies");
  if (!relevant.length) {
    host.replaceChildren(Object.assign(document.createElement("p"), {className: "note", textContent: "No policies recorded for the selected venues."}));
    return;
  }
  host.replaceChildren(...relevant.sort((a, b) => a.effective.localeCompare(b.effective)).map((p) => {
    const card = document.createElement("article");
    card.className = "card";
    card.id = p.anchor;
    card.innerHTML = `<h3>${p.venue} · ${p.effective} <span class="tag">${p.category}</span></h3>
      <p>${p.policy}</p>
      ${p.metric ? `<p><strong>Measured:</strong> ${p.metric}${p.metric_source ? ` (${p.metric_source})` : ""}</p>` : ""}
      <p class="note"><a href="${p.source_url}">Source</a> · ${p.status}</p>`;
    return card;
  }));
}

addEventListener("resize", () => render());
