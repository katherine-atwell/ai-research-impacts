// Shared page chrome: the header window with navigation, and the footer.
// Each page has <header id="site-header"> and <footer id="site-footer"> placeholders.

const PAGES = [
  ["index.html", "Overview"],
  ["venues.html", "By Venue"],
  ["authors.html", "Authors"],
  ["peer-review.html", "Peer review"],
  ["policies.html", "Policies"],
  ["publications.html", "Publications"],
  ["data-sources.html", "Data Sources"],
];

export function renderChrome() {
  const here = location.pathname.split("/").pop() || "index.html";
  const header = document.getElementById("site-header");
  header.className = "window site-header";
  header.innerHTML = `
    <div>
      <p class="site-title"><a href="index.html">Generative AI and the Research Flood</a></p>
    </div>
    <nav class="nav" aria-label="Pages">
      ${PAGES.map(([href, label]) =>
        `<a class="button" href="${href}"${href === here ? ' aria-current="page"' : ""}>${label}</a>`).join("")}
    </nav>`;
  const footer = document.getElementById("site-footer");
  footer.className = "footer";
  footer.innerHTML = `Data: DBLP, arXiv, OpenReview, OpenAlex, and the venues' own published figures. Charts show timing, not cause.
    By <a href="https://katherine-atwell.github.io/">Katherine Atwell</a> ·
    code and data on <a href="https://github.com/katherine-atwell/ai-research-impacts">GitHub</a> ·
    <a href="data-sources.html">data sources</a>.`;
}

export function el(tag, attrs = {}, html = "") {
  const node = document.createElement(tag);
  Object.assign(node, attrs);
  if (html) node.innerHTML = html;
  return node;
}

// A row of radio chips; calls onChange(value) when the choice changes.
export function radioGroup(host, name, options, current, onChange) {
  host.replaceChildren(...options.map(([value, label]) => {
    const chip = el("label", {className: "chip"}, `<input type="radio" name="${name}" value="${value}"> ${label}`);
    const input = chip.querySelector("input");
    input.checked = value === current;
    input.addEventListener("change", () => onChange(value));
    return chip;
  }));
}

export function checkboxGroup(host, options, isChecked, onToggle) {
  host.replaceChildren(...options.map(([value, label]) => {
    const chip = el("label", {className: "chip"}, `<input type="checkbox"> ${label}`);
    const input = chip.querySelector("input");
    input.checked = isChecked(value);
    input.addEventListener("change", () => onToggle(value, input.checked));
    return chip;
  }));
}

export const COLORS = {
  paper: "#f9eeff", grid: "#bfb4f2", axis: "#52496a", line: "#9a86c8", bar: "#9085c0", text: "#222222",
};

export function seriesColor(slot) {
  return getComputedStyle(document.documentElement).getPropertyValue(`--series-${slot + 1}`).trim();
}

export function tableFrom(columns, rows) {
  const table = el("table", {className: "data"});
  table.innerHTML = `<thead><tr>${columns.map((c) => `<th scope="col">${c.label}</th>`).join("")}</tr></thead>`;
  const body = el("tbody");
  for (const r of rows) {
    body.append(el("tr", {}, columns.map((c) => `<td>${c.format ? c.format(r[c.key], r) : (r[c.key] ?? "")}</td>`).join("")));
  }
  table.append(body);
  return table;
}

// Anchor of a conference-year's entry on the Data Sources page.
export const dataSourceId = (venue, year) => `ds-${venue}-${year}`;
