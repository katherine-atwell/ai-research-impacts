import {loadAll} from "./data.js";
import {renderChrome, el, COLORS, seriesColor, tableFrom} from "./common.js";
import {grapher, urlState, placeTip} from "./grapher.js";

renderChrome();

const data = await loadAll();
// Card anchors (p-<row index>) match the Overview chart's policy links.
const policies = data.policies.map((p, i) => ({...p, anchor: `p-${i}`}));
const categories = [...new Set(policies.map((p) => p.category))];
const colorOf = new Map(categories.map((c, i) => [c, seriesColor(i)]));
const url = urlState({cats: "", time: ""});
const fromUrl = url.state.cats.split("~").filter((c) => categories.includes(c));
const state = {cats: new Set(fromUrl.length ? fromUrl : categories), pin: null}; // pin: anchor of the policy whose box stays open

// Place each policy at the deadline of the first conference it applied to.
const deadlines = new Map(data.stats.filter((r) => r.deadline).map((r) => [`${r.venue}|${r.year}`, r.deadline]));
for (const p of policies) {
  let when;
  if (p.effective.length > 4) when = p.effective.length === 7 ? p.effective + "-15" : p.effective;
  else when = deadlines.get(`${p.venue}|${p.effective}`) ?? `${+p.effective - 1}-10-01`;
  p.date = new Date((when.length === 7 ? when + "-15" : when) + "T00:00:00");
}

// Policies of one venue on the same date sit side by side, 25 days apart, so none hides another.
for (const group of d3.groups(policies, (p) => `${p.venue}|${+p.date}`).map(([, g]) => g)) {
  group.forEach((p, i) => { p.plotDate = new Date(+p.date + (i - (group.length - 1) / 2) * 25 * 864e5); });
}

const years = d3.range(d3.min(policies, (p) => p.date.getFullYear()), d3.max(policies, (p) => p.date.getFullYear()) + 1);
const g = grapher(document.getElementById("grapher"), {
  title: "What venues have done about the flood of submissions",
  subtitle: "Policies AI, NLP and HCI venues and arXiv have adopted since 2020, by venue and type. Click a mark to read the policy.",
  source: "The venues' calls for papers, policy pages and announcements (compiled by Katherine Atwell)",
  note: "Each policy is placed at the submission deadline of the first conference it applied to (arXiv's at its announcement date). Venues outside our conference data are placed at October 1 of the previous year, an estimate.",
  sidebar: {title: "Select policy types", valueLabel: "Number of policies"},
  onChange: render,
});
g.filename = "venue-policies";
const [t0, t1] = url.state.time.split("..").map(Number);
g.setTimeline(years, [years.includes(t0) ? t0 : years[0], years.includes(t1) ? t1 : years.at(-1)]);

render();
if (location.hash) document.querySelector(location.hash)?.scrollIntoView();

function render() {
  url.save({cats: state.cats.size === categories.length ? "" : [...state.cats].join("~"),
    time: g.range[0] === years[0] && g.range[1] === years.at(-1) ? "" : g.range.join("..")});
  const inRange = policies.filter((p) => p.date.getFullYear() >= g.range[0] && p.date.getFullYear() <= g.range[1]);
  const shown = inRange.filter((p) => state.cats.has(p.category));

  g.setEntities({
    items: categories.map((c) => ({id: c, label: c[0].toUpperCase() + c.slice(1), value: inRange.filter((p) => p.category === c).length || null})),
    isSelected: (c) => state.cats.has(c),
    colorOf: (c) => colorOf.get(c),
    format: (v) => String(v),
    onToggle: (c, on) => { on ? state.cats.add(c) : state.cats.delete(c); render(); },
  });
  g.caption.innerHTML = "<strong>Policies by venue</strong>, placed at the first deadline they applied to";
  g.legend.replaceChildren(...categories.filter((c) => state.cats.has(c)).map((c) =>
    el("span", {}, `<span class="swatch" style="background:${colorOf.get(c)};border-color:transparent"></span>${c}`)));
  g.csv = () => shown.map(({venue, effective, category, policy, metric, source_url}) => ({venue, effective, category, policy, measured: metric, source_url}));

  const byYear = d3.groups([...shown].sort((a, b) => a.date - b.date), (p) => p.date.getFullYear());
  const monthYear = d3.timeFormat("%b %Y");
  const timeline = el("div", {className: "htl", tabIndex: 0});
  for (const [year, list] of byYear) {
    const col = el("section", {className: "htl__year"}, `<h3 class="htl__label">${year}</h3>`);
    for (const p of list) col.append(el("article", {className: "card", id: p.anchor},
      `<p class="htl__date">${monthYear(p.date)}</p>
       <h3>${p.venue} · ${p.effective} <span class="tag">${p.category}</span></h3>
       <p>${p.summary}</p>
       ${p.metric ? `<p><strong>Measured:</strong> ${p.metric}${p.metric_source ? ` (${p.metric_source})` : ""}</p>` : ""}
       <p class="note"><a href="${p.source_url}">Source</a> · ${p.status}</p>`));
    timeline.append(col);
  }
  document.getElementById("cards").replaceChildren(timeline);

  if (g.tab === "table") {
    g.table.replaceChildren(tableFrom([
      {key: "venue", label: "Venue"}, {key: "effective", label: "From"}, {key: "category", label: "Type"},
      {key: "policy", label: "Policy"}, {key: "source_url", label: "Source", format: (v) => `<a href="${v}">source</a>`},
    ], shown));
    return;
  }
  const venues = [...new Set(policies.map((p) => p.venue))];
  const width = g.width();
  if (!shown.length) {
    g.chart.replaceChildren(el("p", {className: "note"}, "No policies of the selected types in these years."));
    return;
  }
  const plot = Plot.plot({
    width, height: 40 + venues.length * 30, marginLeft: 120,
    style: {background: "transparent", fontSize: "12px", color: COLORS.axis},
    x: {type: "time", label: null, grid: true, ticks: Math.max(3, Math.floor(width / 110)),
        domain: [new Date(g.range[0], 0, 1), new Date(g.range[1], 11, 31)]},
    y: {domain: venues, label: null},
    marks: [
      Plot.dot(shown, {x: "plotDate", y: "venue", r: 7, fill: (p) => colorOf.get(p.category), stroke: COLORS.paper, strokeWidth: 2}),
    ],
  });
  g.chart.replaceChildren(plot);
  dotHover(plot, g.chart, shown);
}

// Hovering a dot shows its policy in a box beside it; clicking keeps the box open (and its links usable)
// until the next click elsewhere.
function dotHover(plot, chart, list) {
  const x = plot.scale("x"), y = plot.scale("y");
  const dots = list.map((p) => ({p, x: x.apply(p.plotDate), y: y.apply(p.venue)}));
  const ring = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  ring.setAttribute("r", 10);
  ring.setAttribute("fill", "none");
  ring.setAttribute("stroke", COLORS.axis);
  ring.setAttribute("stroke-width", 2);
  ring.style.pointerEvents = "none";
  ring.style.display = "none";
  plot.append(ring);
  const box = el("div", {className: "chart-tip"});
  box.hidden = true;
  chart.append(box);

  let hovered = null;
  const show = (d, open) => {
    const p = d.p;
    box.replaceChildren(el("strong", {className: "chart-tip__title", textContent: `${p.venue} · ${p.effective}`}),
      el("div", {}, `<span class="tag">${p.category}</span>`),
      el("div", {textContent: p.summary}),
      ...(p.metric ? [el("div", {}, `<strong>Measured:</strong> ${p.metric}`)] : []),
      el("div", {}, open ? `<a href="${p.source_url}" target="_blank" rel="noopener">Source</a> · <a href="#${p.anchor}">See in timeline</a>`
        : "<em>Click to keep open</em>"));
    box.style.pointerEvents = open ? "auto" : "";
    ring.setAttribute("cx", d.x);
    ring.setAttribute("cy", d.y);
    ring.style.display = "";
    box.hidden = false;
    const chartRect = chart.getBoundingClientRect(), plotRect = plot.getBoundingClientRect();
    placeTip(box, chart, plotRect.left - chartRect.left + chart.scrollLeft + d.x, plotRect.top - chartRect.top + chart.scrollTop + d.y);
  };
  const hide = () => { ring.style.display = "none"; box.hidden = true; };
  const pinned = () => dots.find((d) => d.p.anchor === state.pin);
  const toPlot = (ev) => {
    const rect = plot.getBoundingClientRect(), vb = plot.viewBox.baseVal;
    return {x: (ev.clientX - rect.left) * (vb.width / rect.width), y: (ev.clientY - rect.top) * (vb.height / rect.height)};
  };

  plot.addEventListener("pointermove", (ev) => {
    const m = toPlot(ev);
    hovered = d3.least(dots.filter((d) => Math.hypot(d.x - m.x, d.y - m.y) < 12), (d) => Math.hypot(d.x - m.x, d.y - m.y)) ?? null;
    plot.style.cursor = hovered ? "pointer" : "";
    if (state.pin) return;
    if (hovered) show(hovered, false); else hide();
  });
  plot.addEventListener("pointerleave", () => { hovered = null; if (!state.pin) hide(); });
  plot.addEventListener("click", () => {
    state.pin = hovered && hovered.p.anchor !== state.pin ? hovered.p.anchor : null;
    const d = pinned();
    if (d) show(d, true); else if (hovered) show(hovered, false); else hide();
  });
  // a click anywhere else on the page closes a kept-open box
  document.addEventListener("click", (ev) => {
    if (!state.pin || plot.contains(ev.target) || box.contains(ev.target) || !plot.isConnected) return;
    state.pin = null;
    hide();
  });
  const d = pinned();
  if (d) show(d, true); else state.pin = null;
}
