import {loadAll} from "./data.js";
import {renderChrome, checkboxGroup, el, COLORS, seriesColor} from "./common.js";

renderChrome();

const data = await loadAll();
// Card anchors (p-<row index>) match the Overview chart's policy links.
const policies = data.policies.map((p, i) => ({...p, anchor: `p-${i}`}));
const categories = [...new Set(policies.map((p) => p.category))];
const colorOf = new Map(categories.map((c, i) => [c, seriesColor(i)]));
const state = {cats: new Set(categories)};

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

render();

function render() {
  checkboxGroup(document.getElementById("cats"), categories.map((c) => [c, c]),
    (c) => state.cats.has(c), (c, on) => { on ? state.cats.add(c) : state.cats.delete(c); render(); });
  const shown = policies.filter((p) => state.cats.has(p.category));

  document.getElementById("legend").replaceChildren(...categories.filter((c) => state.cats.has(c)).map((c) =>
    el("span", {}, `<span class="swatch" style="background:${colorOf.get(c)};border-color:transparent"></span>${c}`)));

  const chart = document.getElementById("chart");
  const venues = [...new Set(policies.map((p) => p.venue))];
  chart.replaceChildren(shown.length ? Plot.plot({
    width: Math.max(chart.clientWidth, 640), height: 40 + venues.length * 30, marginLeft: 140,
    style: {background: "transparent", fontSize: "12px", color: COLORS.axis},
    x: {type: "time", label: null, grid: true},
    y: {domain: venues, label: null},
    marks: [
      Plot.dot(shown, {x: "plotDate", y: "venue", r: 7,
        fill: (p) => colorOf.get(p.category), stroke: COLORS.paper, strokeWidth: 2,
        href: (p) => `#${p.anchor}`, title: (p) => `${p.venue} ${p.effective} · ${p.category}\n${p.policy}`}),
    ],
  }) : el("p", {className: "note"}, "Select a category."));

  document.getElementById("cards").replaceChildren(...[...shown].sort((a, b) => a.date - b.date).map((p) => el("article",
    {className: "card", id: p.anchor},
    `<h3>${p.venue} · ${p.effective} <span class="tag">${p.category}</span></h3>
     <p>${p.policy}</p>
     ${p.metric ? `<p><strong>Measured:</strong> ${p.metric}${p.metric_source ? ` (${p.metric_source})` : ""}</p>` : ""}
     <p class="note"><a href="${p.source_url}">Source</a> · ${p.status}</p>`)));

  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
}
