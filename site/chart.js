const chartSvgNamespace = "http://www.w3.org/2000/svg";

function plotElement(tag, attributes) {
  const element = document.createElementNS(chartSvgNamespace, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

function drawScoreChart(container, grades, averagePairs, numberFormat, sharedAverage = false) {
  const entries = grades.map(([label, grade], index) => ({
    label, grade, classroom: averagePairs[index][0], track: averagePairs[index][1],
  }));
  const whole = createScorePlot(entries, numberFormat, sharedAverage);
  whole.classList.add("score-plot-wide");
  const compact = document.createElement("div");
  compact.className = "score-plot-compact";
  const groupSize = Math.ceil(entries.length / Math.ceil(entries.length / 6));
  for (let i = 0; i < entries.length; i += groupSize) {
    compact.append(createScorePlot(entries.slice(i, i + groupSize), numberFormat, sharedAverage));
  }
  container.replaceChildren(whole, compact);
}

function createScorePlot(entries, numberFormat, sharedAverage) {
  const slot = 54;
  const width = entries.length * slot;
  const height = 200;
  const top = 8;
  const bottom = 192;
  const y = value => bottom - value * (bottom - top) / 20;
  const x = index => width - slot * (index + .5);
  const panel = document.createElement("div");
  panel.className = "score-plot";
  panel.style.setProperty("--subjects", entries.length);
  const ticks = document.createElement("div");
  ticks.className = "plot-ticks";
  const svg = plotElement("svg", { viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: "none" });
  for (const value of [20, 15, 10, 5, 0]) {
    svg.append(plotElement("line", { x1: 0, x2: width, y1: y(value), y2: y(value), class: value === 0 ? "plot-baseline" : "plot-grid" }));
    const tick = document.createElement("span");
    tick.textContent = numberFormat.format(value);
    tick.style.top = `${y(value) / height * 100}%`;
    ticks.append(tick);
  }
  const labels = document.createElement("ol");
  labels.className = "plot-labels";
  entries.forEach(({ label, grade }, index) => {
    const normalized = typeof grade === "number" ? grade : grade === "غ" ? 0 : null;
    if (normalized !== null) {
      svg.append(plotElement("rect", {
        x: x(index) - 13, y: normalized === 0 ? bottom - 2 : y(normalized),
        width: 26, height: normalized === 0 ? 2 : bottom - y(normalized), class: "plot-bar",
      }));
    }
    const item = document.createElement("li");
    const value = document.createElement("strong");
    value.textContent = typeof grade === "number" ? numberFormat.format(grade)
      : grade === "غ" ? "غایب" : "—";
    const subject = document.createElement("span");
    subject.textContent = label;
    item.append(value, subject);
    labels.append(item);
  });

  for (const series of sharedAverage ? ["classroom"] : ["classroom", "track"]) {
    let path = "";
    let connected = false;
    const markers = [];
    entries.forEach((entry, index) => {
      const value = entry[series];
      if (value === null) {
        connected = false;
        return;
      }
      const cx = x(index);
      const cy = y(value);
      path += `${connected ? " L" : " M"} ${cx} ${cy}`;
      connected = true;
      markers.push(series === "classroom"
        ? plotElement("circle", { cx, cy, r: 3.8, class: "plot-circle" })
        : plotElement("polygon", { points: `${cx},${cy - 4} ${cx + 4},${cy} ${cx},${cy + 4} ${cx - 4},${cy}`, class: "plot-diamond" }));
    });
    svg.append(plotElement("path", { d: path, class: `plot-line plot-line-${series}` }), ...markers);
  }
  panel.append(ticks, svg, labels);
  return panel;
}
