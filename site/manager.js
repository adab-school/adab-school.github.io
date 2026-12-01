function managerCard(label, value, detail) {
  const card = textElement("div", "", "scorecard");
  card.append(textElement("dt", label), textElement("dd", value));
  if (detail) card.append(textElement("dd", detail, "rank"));
  return card;
}

function managerBar(label, value, maximum, formatted, selected = false) {
  const item = textElement("li", "", "manager-bar");
  const heading = textElement("div", "", "manager-bar-label");
  heading.append(textElement("span", label), textElement("strong", formatted));
  const track = textElement("div", "", "manager-bar-track");
  track.setAttribute("aria-hidden", "true");
  const fill = textElement("div", "", "manager-bar-fill");
  fill.style.inlineSize = `${value / maximum * 100}%`;
  track.append(fill);
  item.append(heading, track);
  if (selected) item.classList.add("current");
  return item;
}

function managerComparison(peers, classroom, current, reference) {
  const section = textElement("section", "", "manager-panel");
  section.append(textElement("h2", "مقایسهٔ معدل کلاس‌ها از ۲۰"));
  if (current == null || !peers.length) {
    section.append(textElement("p", "برای مقایسه، معدل ثبت‌شده در دسترس نیست."));
    return section;
  }
  let summary;
  if (peers.length === 1) {
    summary = "برای این پایه و رشته فقط همین کلاس معدل ثبت‌شده دارد.";
  } else {
    const rank = 1 + peers.filter(peer => peer.average > current).length;
    const tied = peers.filter(peer => peer.average === current).length > 1;
    const delta = current - reference;
    const comparison = reference == null ? "" : Math.abs(delta) < .005
      ? "در دقت دو رقم اعشار با میانگین پایه و رشته برابر است."
      : `${averageFormat.format(Math.abs(delta))} نمره ${delta > 0 ? "بالاتر" : "پایین‌تر"} از میانگین پایه و رشته است.`;
    summary = `رتبهٔ ${tied ? "مشترک " : ""}${integerFormat.format(rank)} از ${integerFormat.format(peers.length)} کلاس.`;
    if (comparison) summary += ` ${comparison}`;
  }
  const chart = textElement("ul", "", "manager-bars");
  chart.setAttribute("aria-label", "معدل هر کلاس از ۲۰");
  for (const { id, label, average } of peers) {
    const currentClass = id === classroom.id;
    chart.append(managerBar(currentClass ? `${label} (این کلاس)` : label, average, 20,
      averageFormat.format(average), currentClass));
  }
  section.append(textElement("p", summary, "manager-summary"), chart);
  return section;
}

function managerDistribution(scores, rosterCount) {
  const section = textElement("section", "", "manager-panel");
  section.append(textElement("h2", "پراکندگی تراز کل"));
  if (!scores.length) {
    section.append(textElement("p", "تراز قابل محاسبه برای این کلاس ثبت نشده است."));
    return section;
  }
  const bands = [
    ["کمتر از ۴۰۰۰", number => number < 4000],
    ["۴۰۰۰ تا کمتر از ۵۰۰۰", number => number >= 4000 && number < 5000],
    ["۵۰۰۰ تا کمتر از ۶۰۰۰", number => number >= 5000 && number < 6000],
    ["۶۰۰۰ و بالاتر", number => number >= 6000],
  ];
  const tally = textElement("ul", "", "manager-bars");
  tally.setAttribute("aria-label", "تعداد دانش‌آموزان در هر بازهٔ تراز");
  for (const [label, inBand] of bands) {
    const count = scores.filter(score => inBand(Math.round(score))).length;
    tally.append(managerBar(label, count, scores.length, `${integerFormat.format(count)} نفر`));
  }
  section.append(textElement("p",
    `تراز ${integerFormat.format(scores.length)} از ${integerFormat.format(rosterCount)} دانش‌آموز قابل محاسبه است.`, "manager-summary"), tally);
  return section;
}

function managerLeaderboard(students, route) {
  const section = textElement("section", "", "manager-panel");
  section.append(textElement("h2", "رتبه‌بندی دانش‌آموزان"));
  const ranked = students.filter(student => student.statistics.groups.class.rank != null);
  if (ranked.length) {
    const first = ranked[0].statistics.groups.class.rank;
    const last = ranked.at(-1).statistics.groups.class.rank;
    if (first === last && ranked.length > 1) {
      section.append(textElement("p", `${integerFormat.format(ranked.length)} دانش‌آموز دارای معدل، رتبهٔ ${integerFormat.format(first)} مشترک دارند.`, "manager-summary"));
    } else {
      const namesAt = rank => ranked.filter(student => student.statistics.groups.class.rank === rank)
        .map(student => student.student).join("، ");
      const limits = textElement("dl", "", "manager-rank-highlights");
      for (const [label, rank] of first === last ? [["رتبهٔ اول", first]] :
        [["رتبهٔ اول", first], [`آخرین رتبه (${integerFormat.format(last)})`, last]]) {
        const highlight = document.createElement("div");
        highlight.append(textElement("dt", label), textElement("dd", namesAt(rank)));
        limits.append(highlight);
      }
      section.append(limits);
    }
  }
  const table = document.createElement("table");
  table.setAttribute("aria-label", "رتبهٔ کلاسی بر اساس معدل");
  const heading = table.createTHead().insertRow();
  for (const label of ["رتبه", "دانش‌آموز", "معدل", "تراز کل"]) {
    const cell = textElement("th", label);
    cell.scope = "col";
    heading.append(cell);
  }
  const body = table.createTBody();
  for (const { student, row, statistics } of students) {
    const entry = body.insertRow();
    if (statistics.groups.class.rank === 1) entry.classList.add("manager-first");
    const name = document.createElement("th");
    name.scope = "row";
    name.append(routeLink(student, `${route}/students/${row}`, "manager-student"));
    entry.append(
      textElement("td", displayMetric(statistics.groups.class.rank, integerFormat)), name,
      textElement("td", displayMetric(statistics.average, averageFormat)),
      textElement("td", displayMetric(statistics.standardScore, integerFormat)),
    );
  }
  section.append(table);
  return section;
}

function renderManagementReport(classroom, classes, route) {
  const panel = textElement("div", "", "manager-report");
  const students = [...classroom.students].sort((a, b) =>
    (a.statistics.groups.class.rank ?? Infinity) - (b.statistics.groups.class.rank ?? Infinity) || a.row - b.row);
  const base = students[0]?.statistics;
  const scores = students.map(student => student.statistics.standardScore).filter(Number.isFinite);
  const highest = scores.length ? Math.max(...scores) : null;
  const lowest = scores.length ? Math.min(...scores) : null;
  const namesForScore = value => value === null ? "" : students.filter(student => student.statistics.standardScore === value)
    .map(student => student.student).join("، ");
  const classAverage = base?.groups.class.average ?? null;
  const peers = classes.filter(peer => base && peer.students[0]?.statistics.trackLabel === base.trackLabel)
    .map(peer => ({ id: peer.id, label: peer.label, average: peer.students[0].statistics.groups.class.average }))
    .filter(peer => peer.average != null)
    .sort((a, b) => b.average - a.average);
  const cards = textElement("dl", "", "scorecards manager-cards");
  cards.append(
    managerCard("میانگین کلاس", displayMetric(classAverage, averageFormat), base && `${integerFormat.format(base.groups.class.count)} معدل ثبت‌شده`),
    managerCard("میانگین تراز کل", displayMetric(scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null, integerFormat)),
    managerCard("بیشترین تراز کل", displayMetric(highest, integerFormat), namesForScore(highest)),
    managerCard("کمترین تراز کل", displayMetric(lowest, integerFormat), namesForScore(lowest)),
  );
  const charts = textElement("div", "", "manager-charts");
  charts.append(managerComparison(peers, classroom, classAverage, base?.groups.track.average),
    managerDistribution(scores, students.length));
  panel.append(cards);
  if (base?.groups.track.provisional || base?.groups.class.provisional) {
    panel.append(textElement("p", "معدل‌ها، رتبه‌ها و ترازهای وابسته به نمره‌های نیازمند بررسی موقت‌اند.", "provisional-note"));
  }
  panel.append(charts, managerLeaderboard(students, route));
  return panel;
}
