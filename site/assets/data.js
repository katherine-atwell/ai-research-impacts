// Loads the dashboard's data files and turns them into chart-ready series.
// Conference values are placed at each year's main submission deadline;
// arXiv values at the middle of each month.

const DATA = "data/";
const FRESH = {cache: "no-cache"}; // revalidate, so a page never pairs new code with an old data file

export async function loadAll() {
  const [config, dblp, stats, arxiv, policies] = await Promise.all([
    d3.json("config/venues.json", FRESH),
    d3.json(DATA + "venues_dblp.json", FRESH),
    d3.csv(DATA + "venue_stats.csv", FRESH),
    d3.json(DATA + "arxiv_monthly.json", FRESH),
    d3.csv(DATA + "policies.csv", FRESH),
  ]);
  // a policy without a one-sentence summary shows its full text
  for (const p of policies) p.summary ||= p.policy;
  return {config, dblp, stats, arxiv, policies};
}

const num = (s) => (s === "" || s == null ? null : +s);

// "2024-02" (an ARR cycle) becomes the 15th of that month.
function parseDeadline(s) {
  if (!s) return null;
  return s.length === 7 ? new Date(s + "-15T00:00:00") : new Date(s + "T00:00:00");
}

// A conference-year without a known deadline is placed at the venue's
// usual deadline (same month and day as its nearest known year), flagged approximate.
function deadlineFor(year, known) {
  if (known.has(year)) return {date: known.get(year), approximate: false};
  if (!known.size) return {date: new Date(`${year - 1}-09-01T00:00:00`), approximate: true};
  const nearest = [...known.keys()].sort((a, b) => Math.abs(a - year) - Math.abs(b - year))[0];
  const ref = known.get(nearest);
  const date = new Date(ref);
  date.setFullYear(ref.getFullYear() + (year - nearest));
  return {date, approximate: true};
}

export function buildVenueSeries({config, dblp, stats}) {
  const byVenue = d3.group(stats, (d) => d.venue);
  const series = [];
  for (const [name, venue] of Object.entries(config.venues)) {
    const rows = byVenue.get(name) ?? [];
    const known = new Map(rows.filter((r) => r.deadline).map((r) => [+r.year, parseDeadline(r.deadline)]));
    const official = new Map(rows.map((r) => [+r.year, r]));
    const years = Object.keys(dblp.venues[name]?.years ?? {}).map(Number);
    for (const r of rows) if (!years.includes(+r.year)) years.push(+r.year);
    const points = years.sort().map((year) => {
      const o = official.get(year);
      const d = dblp.venues[name]?.years?.[year];
      const submissions = num(o?.submissions);
      const acceptedOfficial = num(o?.accepted);
      const {date, approximate} = deadlineFor(year, known);
      return {
        year, date, approximate,
        submissions,
        accepted: d?.papers ?? null,
        rate: submissions && acceptedOfficial ? acceptedOfficial / submissions : null,
        basis: o?.submissions_basis || null,
        source: o?.source_url || null,
        note: o?.source_note || null,
        deskRejected: num(o?.desk_rejected),
      };
    });
    series.push({
      id: name, label: name, group: venue.group, kind: "conference",
      headline: venue.headline !== false, caveat: venue.caveat ?? null, points,
    });
  }
  return series;
}

export function buildArxivSeries({arxiv}) {
  const labels = {cs: "arXiv: all CS", "cs.AI": "arXiv: cs.AI", "cs.LG": "arXiv: cs.LG",
                  "cs.CL": "arXiv: cs.CL", "cs.HC": "arXiv: cs.HC"};
  return Object.entries(arxiv.counts).map(([cat, months]) => ({
    id: "arxiv:" + cat, label: labels[cat] ?? "arXiv: " + cat, group: "arXiv", kind: "arxiv", headline: true,
    points: Object.entries(months).sort().map(([ym, n]) => ({
      year: +ym.slice(0, 4), month: ym, date: new Date(ym + "-15T00:00:00"), approximate: false,
      submissions: n, accepted: null, rate: null,
    })),
  }));
}

// Index a series to its first year with data (2020 = 100 when available).
// For arXiv, the base is that year's monthly average.
export function indexed(series, key) {
  const pts = series.points.filter((p) => p[key] != null);
  if (!pts.length) return {baseYear: null, points: []};
  const baseYear = pts[0].year;
  const basePts = pts.filter((p) => p.year === baseYear);
  const base = d3.mean(basePts, (p) => p[key]);
  return {baseYear, points: pts.map((p) => ({...p, value: (p[key] / base) * 100}))};
}
