import {renderChrome, el, COLORS, seriesColor, tableFrom} from "./common.js";
import {grapher, selectControl, switchControl, urlState} from "./grapher.js";

renderChrome();

// Sector order is the stacking order, bottom to top; each keeps a fixed color slot.
const SECTORS = [["academia", "Academia", 0], ["government", "Government", 1], ["industry", "Industry", 2],
                 ["other", "Other", 6], ["unknown", "No affiliation listed", 5]];
const ALL = "All";
// The line charts leave out "no affiliation listed".
const LINE_SECTORS = SECTORS.filter(([k]) => k !== "unknown");
const url = urlState({venue: ALL, view: "lines"});

const data = await d3.json("data/author_sectors.json", {cache: "no-store"});
const venues = Object.keys(data.venues);
const state = {venue: venues.includes(url.state.venue) ? url.state.venue : ALL, view: url.state.view === "bars" ? "bars" : "lines"};
const years = [...new Set(venues.flatMap((v) => Object.keys(data.venues[v]).map(Number)))].sort();

// All venues together: each venue-year weighted by its number of author slots.
function yearRows(venue) {
  return years.map((year) => {
    const parts = (venue === ALL ? venues : [venue]).map((v) => data.venues[v][year]).filter(Boolean);
    const slots = d3.sum(parts, (p) => p.author_slots);
    if (!slots) return null;
    return {year, slots, papers: d3.sum(parts, (p) => p.papers),
            ...Object.fromEntries(SECTORS.map(([k]) => [k, d3.sum(parts, (p) => p.shares[k] * p.author_slots) / slots]))};
  }).filter(Boolean);
}

const g = grapher(document.getElementById("grapher"), {
  title: "Where authors work: academia, government and industry",
  subtitle: "Share of author slots (one author on one paper) at each conference, by the type of institution the author lists.",
  source: "OpenAlex (author affiliations); paper counts checked against DBLP (compiled by Katherine Atwell)",
  note: "Institution types come from OpenAlex: education is academia, company is industry. Authors with several "
    + "affiliations are split evenly between them. \"Other\" includes nonprofits, hospitals and research facilities. "
    + "Recent years have more authors with no affiliation listed because OpenAlex fills them in later "
    + "(the line charts leave that group out, so the lines don't add to 100%).",
  onChange: render,
});
g.filename = "authors-by-sector";
g.setTimeline(years);
renderControls();
render();

function renderControls() {
  g.controls.replaceChildren(
    switchControl("Lines by venue", "Stacked bars", state.view === "bars", (on) => { state.view = on ? "bars" : "lines"; renderControls(); render(); }),
    ...(state.view === "bars" ? [selectControl("Venue", [[ALL, "All venues"], ...venues.map((v) => [v, v])], state.venue,
      (v) => { state.venue = v; render(); })] : []));
}

// Years in which some venues have no figures (and so are missing from the combined bar).
function missingNote() {
  const gaps = years.map((y) => [y, venues.filter((v) => !data.venues[v][y])]).filter(([, m]) => m.length);
  return gaps.length ? "Not every venue has every year, so the combined bars mix different venues: "
    + gaps.map(([y, m]) => `${y} is missing ${m.join(", ")}`).join("; ") + "." : "";
}

// One small chart per venue, a line per sector, all on the same 0 to 100% scale.
function renderLines() {
  const grid = el("div", {className: "small-multiples"});
  grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px 16px";
  const w = Math.max(280, Math.floor((g.width() - 16 * 2) / Math.max(1, Math.min(3, Math.floor(g.width() / 316)))));
  for (const venue of venues) {
    const rows = yearRows(venue).filter((r) => r.year >= g.range[0] && r.year <= g.range[1])
      .flatMap((r) => LINE_SECTORS.map(([key, label, slot]) => ({year: r.year, sector: label, color: seriesColor(slot), value: r[key]})));
    const panel = el("div", {}, `<div class="note" style="font-weight:600;margin:0 0 2px">${venue}</div>`);
    panel.append(Plot.plot({
      width: w, height: 190, marginLeft: 40, marginRight: 14, marginTop: 8,
      style: {background: "transparent", fontSize: "11px", color: COLORS.axis},
      x: {label: null, tickFormat: "d", ticks: 4},
      y: {label: null, grid: true, domain: [0, 1], tickFormat: ".0%", ticks: 4},
      color: {type: "identity"},
      marks: [
        Plot.line(rows, {x: "year", y: "value", z: "sector", stroke: "color", strokeWidth: 2}),
        Plot.dot(rows, {x: "year", y: "value", fill: "color", r: 2.5,
          title: (r) => `${venue} ${r.year}: ${r.sector}\n${d3.format(".1%")(r.value)}`}),
      ],
    }));
    grid.append(panel);
  }
  g.chart.replaceChildren(grid);
}

function render() {
  url.save({venue: state.venue, view: state.view});
  const rows = yearRows(state.view === "lines" ? ALL : state.venue).filter((r) => r.year >= g.range[0] && r.year <= g.range[1])
    .flatMap((r) => SECTORS.map(([key, label, slot]) => ({year: r.year, sector: label, color: seriesColor(slot), value: r[key], slots: r.slots, papers: r.papers})));
  const name = state.venue === ALL ? "all venues" : state.venue;
  g.caption.innerHTML = state.view === "lines" ? "<strong>Share of authors by sector</strong>, each venue over time"
    : `<strong>Share of authors by sector</strong>, ${name}` + (state.venue === ALL && missingNote() ? ` <small>${missingNote()}</small>` : "");
  g.legend.replaceChildren(...(state.view === "lines" ? LINE_SECTORS : SECTORS).map(([, label, slot]) =>
    el("span", {}, `<span class="swatch" style="background:${seriesColor(slot)};border-color:transparent"></span>${label}`)));
  g.csv = () => rows.map((r) => ({venue: state.venue, year: r.year, sector: r.sector, share: +r.value.toFixed(4), author_slots: Math.round(r.slots)}));
  if (g.tab === "table") {
    const wide = d3.groups(rows, (r) => r.year).map(([year, list]) =>
      Object.fromEntries([["year", year], ["slots", list[0].slots], ...list.map((r) => [r.sector, r.value])]));
    g.table.replaceChildren(tableFrom([{key: "year", label: "Year"}, {key: "slots", label: "Author slots", format: d3.format(",.0f")},
      ...SECTORS.map(([, label]) => ({key: label, label, format: d3.format(".1%")}))], wide));
    return;
  }
  if (state.view === "lines") { renderLines(); return; }
  const width = g.width();
  g.chart.replaceChildren(Plot.plot({
    width, height: Math.min(420, Math.max(280, width * 0.5)), marginLeft: 52,
    style: {background: "transparent", fontSize: "12px", color: COLORS.axis},
    x: {type: "band", label: null, padding: 0.25, tickFormat: "d"},
    y: {label: null, grid: true, domain: [0, 1], tickFormat: ".0%"},
    color: {type: "identity"},
    marks: [
      Plot.barY(rows, {x: "year", y: "value", fill: "color", stroke: COLORS.paper, strokeWidth: 2,
        order: SECTORS.map(([, label]) => label), z: "sector",
        title: (r) => `${name} ${r.year}: ${r.sector}\n${d3.format(".1%")(r.value)} of ${d3.format(",.0f")(r.slots)} author slots`}),
      Plot.ruleY([0], {stroke: COLORS.line}),
    ],
  }));
}
