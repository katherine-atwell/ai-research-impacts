import {loadAll} from "./data.js";
import {renderChrome, el, COLORS, seriesColor, tableFrom} from "./common.js";
import {grapher, urlState} from "./grapher.js";

renderChrome();

const data = await loadAll();
// Card anchors (p-<row index>) match the Overview chart's policy links.
const policies = data.policies.map((p, i) => ({...p, anchor: `p-${i}`}));
const categories = [...new Set(policies.map((p) => p.category))];
const colorOf = new Map(categories.map((c, i) => [c, seriesColor(i)]));
const url = urlState({cats: "", time: ""});
const fromUrl = url.state.cats.split("~").filter((c) => categories.includes(c));
const state = {cats: new Set(fromUrl.length ? fromUrl : categories)};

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

  document.getElementById("cards").replaceChildren(...[...shown].sort((a, b) => a.date - b.date).map((p) => el("article",
    {className: "card", id: p.anchor},
    `<h3>${p.venue} · ${p.effective} <span class="tag">${p.category}</span></h3>
     <p>${p.policy}</p>
     ${p.metric ? `<p><strong>Measured:</strong> ${p.metric}${p.metric_source ? ` (${p.metric_source})` : ""}</p>` : ""}
     <p class="note"><a href="${p.source_url}">Source</a> · ${p.status}</p>`)));

  if (g.tab === "table") {
    g.table.replaceChildren(tableFrom([
      {key: "venue", label: "Venue"}, {key: "effective", label: "From"}, {key: "category", label: "Type"},
      {key: "policy", label: "Policy"}, {key: "source_url", label: "Source", format: (v) => `<a href="${v}">source</a>`},
    ], shown));
    return;
  }
  const venues = [...new Set(policies.map((p) => p.venue))];
  const width = g.width();
  g.chart.replaceChildren(shown.length ? Plot.plot({
    width, height: 40 + venues.length * 30, marginLeft: 120,
    style: {background: "transparent", fontSize: "12px", color: COLORS.axis},
    x: {type: "time", label: null, grid: true, ticks: Math.max(3, Math.floor(width / 110)),
        domain: [new Date(g.range[0], 0, 1), new Date(g.range[1], 11, 31)]},
    y: {domain: venues, label: null},
    marks: [
      Plot.dot(shown, {x: "plotDate", y: "venue", r: 7,
        fill: (p) => colorOf.get(p.category), stroke: COLORS.paper, strokeWidth: 2,
        href: (p) => `#${p.anchor}`, title: (p) => `${p.venue} ${p.effective} · ${p.category}\n${p.policy}`}),
    ],
  }) : el("p", {className: "note"}, "No policies of the selected types in these years."));

}
