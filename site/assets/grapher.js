// A chart frame laid out like Our World in Data's grapher: title and subtitle, Chart/Table tabs with
// controls on the right, the chart, a time-range slider, a footer with source, notes and download/share
// buttons, and an optional searchable sidebar for choosing what to show.
//
// The page owns its data and drawing: it creates a grapher, adds controls to `g.controls`, and draws into
// `g.chart` / `g.table` whenever `onChange` fires (any control, tab, timeline or selection change, or resize).

import {el} from "./common.js";

export function grapher(host, {title, subtitle = "", source = "", note = "", sidebar = null, onChange}) {
  host.classList.add("window", "grapher");
  const inline = !!sidebar?.inline; // inline: the venue list opens from a button beside the legend, not as a sidebar
  if (sidebar && !inline) host.classList.add("grapher--with-sidebar");
  const entities = sidebar ? `
    <aside class="entities${inline ? " picker__panel" : ""}" aria-label="${sidebar.title}"${inline ? " hidden" : ""}>
      <p class="entities__title">${sidebar.title}</p>
      <label class="entities__search">${icon("search")}<input type="search" placeholder="Search"></label>
      <div class="entities__sort">
        <label>${icon("sort")} Sort by
          <select>
            <option value="name">Name</option>
            <option value="value">${sidebar.valueLabel ?? "Latest value"}</option>
          </select>
        </label>
      </div>
      <div class="entities__list"></div>
    </aside>` : "";
  host.innerHTML = `
    <div class="grapher__main">
      <header class="grapher__header">
        <h1 class="grapher__title">${title}</h1>
        ${subtitle ? `<p class="grapher__subtitle">${subtitle}</p>` : ""}
      </header>
      <div class="grapher__toolbar">
        <div class="tabs" role="tablist">
          <button type="button" role="tab" data-tab="chart" aria-selected="true">${icon("chart")} Chart</button>
          <button type="button" role="tab" data-tab="table" aria-selected="false">${icon("table")} Table</button>
        </div>
        ${inline ? '<div class="grapher__scope"></div>' : ""}
        <div class="grapher__controls"></div>
      </div>
      ${inline ? `<div class="grapher__toolbar grapher__toolbar--second"><div class="picker"><button type="button" class="picker__button" aria-expanded="false" aria-haspopup="true">${sidebar.buttonLabel ?? "Choose"} ▾</button>${entities}</div><div class="grapher__metrics"></div></div>` : ""}
      <p class="grapher__caption"></p>
      ${inline ? "" : '<div class="legend-row"><div class="legend" aria-live="polite"></div></div>'}
      <div class="grapher__view${inline ? " grapher__view--keyed" : ""}">
        ${inline ? '<div class="legend legend--side" aria-live="polite"></div>' : ""}
        <div class="chart"></div>
        <div class="table-wrap" hidden></div>
      </div>
      <div class="timeline" hidden>
        <button type="button" class="timeline__play" aria-label="Play">${icon("play")}</button>
        <span class="timeline__label timeline__label--start"></span>
        <div class="timeline__track">
          <div class="timeline__fill"></div>
          <input type="range" class="timeline__lo" aria-label="Start">
          <input type="range" class="timeline__hi" aria-label="End">
        </div>
        <span class="timeline__label timeline__label--end"></span>
      </div>
      <footer class="grapher__footer">
        <div class="grapher__sources">
          <p><strong>Data source:</strong> ${source} – <a href="data-sources.html">Learn more about this data</a></p>
          <p class="grapher__note">${note ? `<strong>Note:</strong> ${note}` : ""}</p>
        </div>
        <div class="grapher__actions">
          <button type="button" class="icon-button" data-action="csv" title="Download the data (CSV)" aria-label="Download the data as CSV">${icon("download")}</button>
          <button type="button" class="icon-button" data-action="png" title="Download the chart (PNG)" aria-label="Download the chart as an image">${icon("camera")}</button>
          <button type="button" class="icon-button" data-action="share" title="Copy a link to this view" aria-label="Copy a link to this view">${icon("share")}</button>
          <button type="button" class="icon-button" data-action="fullscreen" title="Full screen" aria-label="Full screen">${icon("expand")}</button>
        </div>
      </footer>
    </div>
${inline ? "" : entities}`;

  const $ = (sel) => host.querySelector(sel);
  const g = {
    host,
    tab: "chart",
    controls: $(".grapher__controls"),
    caption: $(".grapher__caption"),
    legend: $(".legend"),
    scope: $(".grapher__scope"), // beside the Chart/Table tabs
    metrics: $(".grapher__metrics"), // first item of the second row, before the venue dropdown
    pickerButton: $(".picker__button"),
    chart: $(".chart"),
    table: $(".table-wrap"),
    note: $(".grapher__note"),
    csv: () => [],
    filename: "chart",
    range: null,
  };
  const fire = () => onChange?.();

  // Tabs
  for (const b of host.querySelectorAll("[role=tab]")) {
    b.addEventListener("click", () => {
      g.tab = b.dataset.tab;
      for (const o of host.querySelectorAll("[role=tab]")) o.setAttribute("aria-selected", o === b);
      g.chart.hidden = g.tab !== "chart";
      g.legend.hidden = g.tab !== "chart";
      g.table.hidden = g.tab !== "table";
      fire();
    });
  }

  // Timeline: two range inputs over the indexes of `values`, plus play.
  const tl = {values: [], format: String, timer: null};
  const lo = $(".timeline__lo"), hi = $(".timeline__hi");
  function paintTimeline() {
    const n = tl.values.length - 1 || 1;
    const [a, b] = [+lo.value, +hi.value];
    $(".timeline__fill").style.left = `${(a / n) * 100}%`;
    $(".timeline__fill").style.width = `${((b - a) / n) * 100}%`;
    $(".timeline__label--start").textContent = tl.format(tl.values[a]);
    $(".timeline__label--end").textContent = tl.format(tl.values[b]);
    g.range = [tl.values[a], tl.values[b]];
  }
  function onSlide(which) {
    if (+lo.value > +hi.value) (which === lo ? hi : lo).value = which.value;
    paintTimeline();
    fire();
  }
  lo.addEventListener("input", () => onSlide(lo));
  hi.addEventListener("input", () => onSlide(hi));
  $(".timeline__play").addEventListener("click", () => {
    const btn = $(".timeline__play");
    if (tl.timer) { stop(); return; }
    if (+hi.value >= tl.values.length - 1) hi.value = lo.value;
    btn.innerHTML = icon("pause");
    btn.setAttribute("aria-label", "Pause");
    const step = Math.max(1, Math.round(tl.values.length / 24)); // about 24 frames, whatever the granularity
    tl.timer = setInterval(() => {
      hi.value = Math.min(+hi.value + step, tl.values.length - 1);
      paintTimeline();
      fire();
      if (+hi.value >= tl.values.length - 1) stop();
    }, 350);
  });
  function stop() {
    clearInterval(tl.timer);
    tl.timer = null;
    $(".timeline__play").innerHTML = icon("play");
    $(".timeline__play").setAttribute("aria-label", "Play");
  }

  g.setTimeline = (values, [start, end] = [values[0], values.at(-1)], format = String) => {
    tl.values = values;
    tl.format = format;
    for (const input of [lo, hi]) { input.min = 0; input.max = values.length - 1; input.step = 1; }
    lo.value = Math.max(0, values.indexOf(start));
    hi.value = values.indexOf(end) < 0 ? values.length - 1 : values.indexOf(end);
    paintTimeline();
  };

  // Inline picker: the button opens the list; a click elsewhere or Escape closes it.
  if (inline) {
    const button = $(".picker__button"), panel = $(".picker__panel");
    const setOpen = (open) => {
      panel.hidden = !open;
      button.setAttribute("aria-expanded", open);
      if (!open) return;
      // keep the panel inside the card: nudge it left if it would run past the right edge
      panel.style.transform = "";
      const over = panel.getBoundingClientRect().right - host.getBoundingClientRect().right + 12;
      if (over > 0) panel.style.transform = `translateX(${-over}px)`;
    };
    button.addEventListener("click", () => setOpen(panel.hidden));
    document.addEventListener("click", (ev) => { if (!panel.hidden && !$(".picker").contains(ev.target)) setOpen(false); });
    host.addEventListener("keydown", (ev) => { if (ev.key === "Escape") setOpen(false); });
  }

  // Sidebar
  if (sidebar) {
    const search = $(".entities__search input");
    const sort = $(".entities__sort select");
    search.addEventListener("input", () => g.renderEntities());
    sort.addEventListener("change", () => g.renderEntities());
    g.entities = {items: [], isSelected: () => false, onToggle: () => {}, colorOf: () => null, format: String, groups: null, max: Infinity};
    g.setEntities = (opts) => { Object.assign(g.entities, opts); g.renderEntities(); };
    g.renderEntities = () => {
      const {items, isSelected, colorOf, format, groups, max, unavailable} = g.entities;
      const q = search.value.trim().toLowerCase();
      const matches = items.filter((i) => i.label.toLowerCase().includes(q));
      const selectedCount = items.filter((i) => isSelected(i.id)).length;
      const top = d3.max(items, (i) => Math.abs(i.value ?? 0)) || 1;
      const byValue = (a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity);
      const ordered = (list) => (sort.value === "value" ? [...list].sort(byValue) : list);
      const row = (i) => {
        const on = isSelected(i.id);
        const off = i.available === false && !on;
        const full = !on && selectedCount >= max;
        const r = el("label", {className: "entity"});
        r.dataset.disabled = off || full;
        if (off) r.title = unavailable ?? "No data for this view";
        else if (full) r.title = `Up to ${max} at a time; deselect one first`;
        const color = on ? colorOf(i.id) : null;
        r.innerHTML = `
          <span class="entity__bar" style="width:${i.value == null ? 0 : (Math.abs(i.value) / top) * 100}%"></span>
          <input type="checkbox"${on ? " checked" : ""}${off || full ? " disabled" : ""}>
          <span class="entity__swatch"${color ? ` style="background:${color};border-color:transparent"` : ""}></span>
          <span class="entity__name">${i.label}</span>
          <span class="entity__value">${i.value == null ? "–" : format(i.value, i)}</span>`;
        r.querySelector("input").addEventListener("change", (e) => { g.entities.onToggle(i.id, e.target.checked); });
        return r;
      };
      const out = [];
      const selected = matches.filter((i) => isSelected(i.id));
      if (selected.length && !q) out.push(el("p", {className: "entities__group"}, "Selected"), ...ordered(selected).map(row));
      const rest = q ? matches : matches.filter((i) => !isSelected(i.id));
      if (groups && sort.value === "name") {
        for (const [group, list] of d3.groups(rest, (i) => i.group).sort((a, b) => groups.indexOf(a[0]) - groups.indexOf(b[0]))) {
          out.push(el("p", {className: "entities__group"}, group), ...list.map(row));
        }
      } else {
        if (rest.length) out.push(el("p", {className: "entities__group"}, q ? "Matches" : "All"), ...ordered(rest).map(row));
      }
      if (!matches.length) out.push(el("p", {className: "note"}, "No matches."));
      $(".entities__list").replaceChildren(...out);
    };
  }

  // Footer actions
  host.querySelector("[data-action=csv]").addEventListener("click", () => {
    download(`${g.filename}.csv`, new Blob([d3.csvFormat(g.csv())], {type: "text/csv"}));
  });
  host.querySelector("[data-action=png]").addEventListener("click", () => downloadPng(g));
  host.querySelector("[data-action=share]").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    try { await navigator.clipboard.writeText(location.href); btn.title = "Link copied"; } catch { prompt("Copy this link:", location.href); }
    btn.classList.add("is-done");
    setTimeout(() => { btn.classList.remove("is-done"); btn.title = "Copy a link to this view"; }, 1500);
  });
  host.querySelector("[data-action=fullscreen]").addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen(); else host.requestFullscreen?.();
  });
  document.addEventListener("fullscreenchange", () => requestAnimationFrame(fire));
  let lastWidth = 0;
  addEventListener("resize", () => { if (g.chart.clientWidth !== lastWidth) { lastWidth = g.chart.clientWidth; fire(); } });

  // Width to draw at: the chart area, never narrower than a phone screen allows.
  g.width = () => Math.max(g.chart.clientWidth || host.clientWidth, 300);

  return g;
}

// --- Controls for the toolbar ----------------------------------------------------------------------

export function selectControl(label, options, value, onChange) {
  const wrap = el("label", {className: "control-select"}, `<span>${label}</span><select></select>`);
  const select = wrap.querySelector("select");
  select.append(...options.map(([v, l]) => el("option", {value: v, textContent: l})));
  select.value = value;
  select.addEventListener("change", () => onChange(select.value));
  return wrap;
}

// A slider with one stop per option: the thumb slides to the chosen label (click a label, or use the arrow keys).
export function sliderControl(options, value, onChange) {
  const n = options.length, index = Math.max(0, options.findIndex(([v]) => v === value));
  const wrap = el("div", {className: "slider", role: "radiogroup"});
  wrap.style.setProperty("--stops", n);
  wrap.style.setProperty("--at", index);
  wrap.append(el("span", {className: "slider__thumb", ariaHidden: "true"}));
  options.forEach(([v, label], i) => {
    const b = el("button", {type: "button", role: "radio", textContent: label});
    b.setAttribute("aria-checked", i === index);
    b.tabIndex = i === index ? 0 : -1;
    b.addEventListener("click", () => { if (i !== index) onChange(v); });
    b.addEventListener("keydown", (ev) => {
      const step = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[ev.key];
      if (step) { ev.preventDefault(); onChange(options[(i + step + n) % n][0]); }
    });
    wrap.append(b);
  });
  return wrap;
}

// A two-way switch, e.g. "Actual ⟷ Relative". `value` is true for the right-hand option.
export function switchControl(left, right, value, onChange, {disabled = false, title = ""} = {}) {
  const wrap = el("label", {className: "control-switch"},
    `<span class="control-switch__left">${left}</span><input type="checkbox" role="switch"><span class="control-switch__right">${right}</span>`);
  const input = wrap.querySelector("input");
  input.checked = value;
  input.disabled = disabled;
  wrap.dataset.disabled = disabled;
  if (title) wrap.title = title;
  input.addEventListener("change", () => onChange(input.checked));
  return wrap;
}

// A settings menu (gear button) holding checkboxes.
export function settingsControl(options, isChecked, onToggle) {
  const d = el("details", {className: "control-settings"}, `<summary>${icon("gear")} Settings</summary><div class="control-settings__menu"></div>`);
  d.querySelector(".control-settings__menu").append(...options.map(([key, label]) => {
    const row = el("label", {}, `<input type="checkbox"> ${label}`);
    const input = row.querySelector("input");
    input.checked = isChecked(key);
    input.addEventListener("change", () => onToggle(key, input.checked));
    return row;
  }));
  return d;
}

// --- Hover for line charts ---------------------------------------------------------------------------

// Hover follows the nearest *line* (distance to its drawn path), not the nearest data point, so a
// sparse yearly series still gets a tooltip next to dense monthly ones. The tooltip sits on the
// spot of the line under the pointer; the ring marks the data point it describes (the closer end of
// the segment under the pointer), so the two never jump away from the cursor along a steep line.
// groups: [{id, color, points: [{date, value, ...}]}]; call after the plot is in `chart`.
// Put a tooltip box beside the point (x, y), in the chart's coordinates, at its natural width and never
// outside the chart: above the point (over the release labels if need be), or below it when the box is
// too tall to fit above; to the right of the point, or the left when there is more room there.
export function placeTip(box, chart, x, y) {
  const room = chart.clientWidth - 8;
  box.style.maxWidth = `${Math.min(300, room)}px`;
  box.style.width = "max-content";
  box.style.transform = "none";
  const w = box.offsetWidth, h = box.offsetHeight, gap = 14;
  const right = x + gap + w <= chart.clientWidth - 4;
  const left = Math.max(4, Math.min(right ? x + gap : x - gap - w, chart.clientWidth - w - 4));
  let top = y - h - 10;
  if (top < 4) top = 4 + h <= y - 8 ? 4 : y + 16; // overlay the top of the chart, else drop below the point
  box.style.left = `${left}px`;
  box.style.top = `${top}px`;
}

export function lineHover(plot, chart, groups, {tip, tipLink, onSelect, pinned = null, threshold = 22} = {}) {
  let hovered = null, hoveredPoint = null; // line under the pointer and, if the pointer is on one, its data point (for clicks)
  let pin = null; // the data point whose tooltip stays open
  const x = plot.scale("x"), y = plot.scale("y");
  const lines = groups.map((grp) => {
    const pts = grp.points.map((p) => ({p, x: x.apply(p.date), y: y.apply(p.value)}))
      .filter((q) => Number.isFinite(q.x) && Number.isFinite(q.y)).sort((a, b) => a.x - b.x);
    return {...grp, pts, path: drawnPath(plot, grp.color) ?? pts};
  });
  const ring = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  ring.setAttribute("r", 6.5);
  ring.setAttribute("fill", "#f9eeff");
  ring.setAttribute("stroke-width", 2.5);
  ring.style.pointerEvents = "none";
  ring.style.display = "none";
  // a small dot on the line right under the pointer, so feedback stays with the cursor
  const spot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  spot.setAttribute("r", 3.5);
  spot.style.pointerEvents = "none";
  spot.style.display = "none";
  plot.append(ring, spot);
  const box = el("div", {className: "chart-tip"});
  box.hidden = true;
  chart.append(box);

  // The line as drawn (smooth curves bow away from the chords between data points), sampled every ~3px.
  function drawnPath(svg, color) {
    const path = [...svg.querySelectorAll('g[aria-label="line"] path')].find((p) => p.getAttribute("stroke") === color);
    if (!path) return null;
    const length = path.getTotalLength(), m = path.getCTM();
    const out = [];
    for (let at = 0; at <= length; at += 3) {
      const q = path.getPointAtLength(at);
      out.push({x: m.a * q.x + m.c * q.y + m.e, y: m.b * q.x + m.d * q.y + m.f});
    }
    const end = path.getPointAtLength(length);
    out.push({x: m.a * end.x + m.c * end.y + m.e, y: m.b * end.x + m.d * end.y + m.f});
    return out;
  }
  const hide = () => {
    hovered = hoveredPoint = null; plot.style.cursor = "";
    if (pin) return;
    ring.style.display = "none"; spot.style.display = "none"; box.hidden = true;
  };
  // Closest point on segment a-b to (px, py): its distance and how far along it is (0 to 1).
  const onSegment = (px, py, a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len)) : 0;
    const cx = a.x + t * dx, cy = a.y + t * dy;
    return {d: Math.hypot(px - cx, py - cy), t, cx, cy};
  };
  // Pointer position in the plot's own coordinates, from the svg's bounding box and viewBox
  // (the way Observable Plot does it); getScreenCTM is avoided because browsers disagree on it
  // when the page is scrolled or the svg sits in a scrolling container.
  const toPlot = (ev) => {
    const rect = plot.getBoundingClientRect(), box = plot.viewBox.baseVal;
    return {
      x: (ev.clientX - rect.left - plot.clientLeft) * (box.width / rect.width),
      y: (ev.clientY - rect.top - plot.clientTop) * (box.height / rect.height),
    };
  };

  // Ring, spot and tooltip for one spot on a line; the tooltip is anchored to the spot.
  function show(best) {
    ring.setAttribute("cx", best.q.x);
    ring.setAttribute("cy", best.q.y);
    ring.setAttribute("stroke", best.l.color);
    ring.style.display = "";
    spot.setAttribute("cx", best.cx);
    spot.setAttribute("cy", best.cy);
    spot.setAttribute("fill", best.l.color);
    spot.style.display = "";
    const t = tip(best.q.p, best.l, !!pin);
    if (typeof t === "string") {
      const [first, ...rest] = t.split("\n");
      box.replaceChildren(el("strong", {textContent: first}), ...rest.map((line) => el("div", {textContent: line})));
    } else {
      const labeled = ([label, text, href], cls = "") => {
        const row = el("div", {className: cls});
        row.append(el("strong", {textContent: label + ": "}), document.createTextNode(text));
        if (href) row.append(" ", el("a", {href, textContent: "Source", target: "_blank", rel: "noopener"}));
        return row;
      };
      box.replaceChildren(el("strong", {className: "chart-tip__title", textContent: t.title}),
        ...t.rows.map((r) => labeled(r)), ...(t.notes ?? []).map((n) => labeled(n, "chart-tip__policy")));
    }
    const link = tipLink?.(best.q.p);
    if (link) box.append(el("div", {}, `<a href="${link}">Data source</a>`));
    box.style.pointerEvents = pin ? "auto" : ""; // the link works once the box is kept open
    box.hidden = false;
    // anchor the tooltip to the spot on the line under the pointer, from where the spot is laid out
    const chartRect = chart.getBoundingClientRect(), spotRect = spot.getBoundingClientRect();
    placeTip(box, chart, spotRect.left + spotRect.width / 2 - chartRect.left + chart.scrollLeft,
      spotRect.top + spotRect.height / 2 - chartRect.top + chart.scrollTop);
  }
  if (pinned) {
    for (const l of lines) {
      const q = l.pts.find((r) => r.p.id === pinned.id && +r.p.date === pinned.time);
      if (q) { pin = q.p; show({l, q, cx: q.x, cy: q.y}); }
    }
  }
  plot.addEventListener("pointerleave", hide);
  if (onSelect) plot.addEventListener("click", () => onSelect(hovered, hoveredPoint));
  plot.addEventListener("pointermove", (ev) => {
    const {x: mx, y: my} = toPlot(ev);
    let best = null;
    for (const l of lines) {
      if (l.path.length === 1) {
        const d = Math.hypot(mx - l.path[0].x, my - l.path[0].y);
        if (d < (best?.d ?? threshold)) best = {l, d, cx: l.path[0].x, cy: l.path[0].y};
        continue;
      }
      for (let i = 1; i < l.path.length; i++) {
        const seg = onSegment(mx, my, l.path[i - 1], l.path[i]);
        if (seg.d < (best?.d ?? threshold)) best = {l, d: seg.d, cx: seg.cx, cy: seg.cy};
      }
    }
    if (!best) return hide();
    hovered = best.l.id;
    if (onSelect) plot.style.cursor = "pointer";
    // the data point nearest, along the line, to the spot under the pointer
    best.q = best.l.pts.reduce((a, b) => (Math.abs(b.x - best.cx) < Math.abs(a.x - best.cx) ? b : a));
    hoveredPoint = Math.hypot(mx - best.q.x, my - best.q.y) < 20 ? best.q.p : null;
    if (pin) return;
    show(best);
  });
}

// --- Shareable state in the URL --------------------------------------------------------------------

// Reads `defaults`' keys from the query string; `save` writes back only the values that differ.
export function urlState(defaults) {
  const params = new URLSearchParams(location.search);
  const state = {...defaults};
  for (const k of Object.keys(defaults)) if (params.has(k)) state[k] = params.get(k);
  return {
    state,
    save(values) {
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries(values)) if (String(v) !== String(defaults[k])) p.set(k, v);
      const qs = p.toString();
      history.replaceState(null, "", qs ? `?${qs}${location.hash}` : location.pathname + location.hash);
    },
  };
}

// --- Downloads ------------------------------------------------------------------------------------

function download(name, blob) {
  const a = el("a", {href: URL.createObjectURL(blob), download: name});
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Draws the header, legend and chart onto a canvas, then saves it as a PNG.
async function downloadPng(g) {
  const svg = g.chart.querySelector("svg");
  if (!svg) return;
  const scale = 2, pad = 24, width = svg.clientWidth || +svg.getAttribute("width");
  const height = svg.clientHeight || +svg.getAttribute("height");
  const title = g.host.querySelector(".grapher__title").textContent;
  const caption = g.caption.textContent;
  const legend = [...g.legend.children].map((n) => ({text: (n.dataset.label ?? n.textContent).trim(), color: n.querySelector(".swatch")?.style.background}));
  const top = pad + 34 + (caption ? 22 : 0) + (legend.length ? 22 : 0);
  const canvas = el("canvas", {width: (width + pad * 2) * scale, height: (height + top + pad + 20) * scale});
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  const css = getComputedStyle(document.documentElement);
  ctx.fillStyle = css.getPropertyValue("--paper").trim() || "#ffffff";
  ctx.fillRect(0, 0, width + pad * 2, height + top + pad + 20);
  ctx.fillStyle = css.getPropertyValue("--heading").trim();
  ctx.font = "600 20px Lexend, sans-serif";
  ctx.fillText(title, pad, pad + 20);
  let y = pad + 34;
  ctx.font = "12px Lexend, sans-serif";
  ctx.fillStyle = css.getPropertyValue("--text-secondary").trim();
  if (caption) { ctx.fillText(caption, pad, y + 12); y += 22; }
  if (legend.length) {
    let x = pad;
    for (const item of legend) {
      if (item.color) { ctx.fillStyle = item.color; ctx.beginPath(); ctx.arc(x + 5, y + 8, 5, 0, 2 * Math.PI); ctx.fill(); x += 14; }
      ctx.fillStyle = css.getPropertyValue("--text").trim();
      ctx.fillText(item.text, x, y + 12);
      x += ctx.measureText(item.text).width + 16;
    }
    y += 22;
  }
  const clone = svg.cloneNode(true);
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", width);
  clone.setAttribute("height", height);
  clone.style.fontFamily = "Lexend, sans-serif";
  const img = new Image();
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], {type: "image/svg+xml"}));
  await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url; });
  ctx.drawImage(img, pad, top, width, height);
  URL.revokeObjectURL(url);
  ctx.font = "11px Lexend, sans-serif";
  ctx.fillStyle = css.getPropertyValue("--text-secondary").trim();
  ctx.fillText(`Generative AI and the Research Flood · ${location.host}${location.pathname}`, pad, top + height + 16);
  canvas.toBlob((blob) => download(`${g.filename}.png`, blob));
}

// --- Icons (inline SVG, 16px, currentColor) ---------------------------------------------------------

const ICONS = {
  chart: '<path d="M2 13.5h12M4 11l3-4 3 2 4-5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  table: '<rect x="2" y="3" width="12" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2 6.5h12M2 9.8h12M6.5 3v10" stroke="currentColor" stroke-width="1.2"/>',
  play: '<path d="M5 3.5v9l7.5-4.5z" fill="currentColor"/>',
  pause: '<path d="M4.5 3.5h2.5v9H4.5zM9 3.5h2.5v9H9z" fill="currentColor"/>',
  download: '<path d="M8 2.5v7.5M4.8 7l3.2 3.2L11.2 7M3 13h10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  camera: '<path d="M2.5 5.5h2.3l1.2-1.8h4l1.2 1.8h2.3v7H2.5z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><circle cx="8" cy="9" r="2.1" fill="none" stroke="currentColor" stroke-width="1.4"/>',
  share: '<circle cx="4" cy="8" r="1.8" fill="currentColor"/><circle cx="12" cy="4" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><path d="M5.6 7.2l4.8-2.4M5.6 8.8l4.8 2.4" stroke="currentColor" stroke-width="1.4"/>',
  expand: '<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  search: '<circle cx="7" cy="7" r="4.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10.2 10.2l3.3 3.3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  sort: '<path d="M5 2.5v11M2.5 11l2.5 2.5L7.5 11M11 13.5v-11M8.5 5L11 2.5 13.5 5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
  gear: '<circle cx="8" cy="8" r="2.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6l1.4 1.4M11 11l1.4 1.4M3.6 12.4L5 11M11 5l1.4-1.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
};

export function icon(name) {
  return `<svg class="icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">${ICONS[name]}</svg>`;
}
