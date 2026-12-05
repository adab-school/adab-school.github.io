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

function gradePie(students, totalCount) {
  const figure = textElement("figure", "", "grade-distribution");
  figure.append(textElement("figcaption", "توزیع معدل‌ها"));
  if (!students.length) {
    figure.append(textElement("p", "معدلی برای رسم نمودار ثبت نشده است."));
    return figure;
  }
  const bands = [
    { minimum: 19, range: "۱۹ تا ۲۰", color: "#226456", count: 0 },
    { minimum: 18, range: "۱۸ تا کمتر از ۱۹", color: "#3c80a5", count: 0 },
    { minimum: 17, range: "۱۷ تا کمتر از ۱۸", color: "#cda348", count: 0 },
    { minimum: 16, range: "۱۶ تا کمتر از ۱۷", color: "#b9694b", count: 0 },
    { minimum: 0, range: "کمتر از ۱۶", color: "#785c81", count: 0 },
  ];
  for (const student of students) bands.find(band => student.statistics.average >= band.minimum).count++;
  let start = 0;
  const stops = [];
  const printSegments = [];
  const numericPercent = new Intl.NumberFormat("fa-IR", { style: "percent", maximumFractionDigits: 1 });
  const legend = textElement("ul", "", "grade-pie-legend");
  for (const [index, { color, count, minimum, range }] of bands.entries()) {
    const percent = count / students.length;
    const end = start + count;
    if (count) {
      const from = start / students.length * 100;
      const to = end / students.length * 100;
      stops.push([color, from + '%', to + '%'].join(' '));
      const segment = textElement("span", "", "grade-print-segment");
      segment.dataset.band = index;
      segment.style.maskImage = 'conic-gradient(transparent 0 '+from+'%, black '+from+'% '+to+'%, transparent '+to+'% 100%)';
      printSegments.push(segment);
    }
    start = end;
    const item = document.createElement("li");
    const key = textElement("span", "", "grade-pie-key");
    key.dataset.band = index;
    key.style.setProperty("--band-color", color);
    key.setAttribute("aria-hidden", "true");
    const label = textElement("span", performanceLabel(minimum));
    label.append(textElement("small", range));
    item.append(key, label, textElement("strong", `${integerFormat.format(count)} نفر`),
      textElement("span", numericPercent.format(percent), "grade-pie-percent"));
    legend.append(item);
  }
  const disc = textElement("div", "", "grade-pie");
  disc.style.background = `conic-gradient(${stops.join(", ")})`;
  disc.setAttribute("aria-hidden", "true");
  const total = textElement("div", "", "grade-pie-center");
  total.append(textElement("strong", integerFormat.format(students.length)), textElement("span", "معدل ثبت‌شده"));
  disc.append(...printSegments, total);
  if (students.length !== totalCount) {
    figure.append(textElement("p", `${integerFormat.format(totalCount - students.length)} دانش‌آموز معدل ثبت‌شده ندارند.`, "manager-summary"));
  }
  const layout = textElement("div", "", "grade-pie-layout");
  layout.append(disc, legend);
  figure.append(layout);
  return figure;
}

function gradeLeaders(title, students, scope) {
  const section = textElement("section", "", "manager-panel grade-leaders");
  section.append(textElement("h3", title));
  if (!students.length) {
    section.append(textElement("p", "رتبه‌ای برای این پایه ثبت نشده است."));
    return section;
  }
  const list = textElement("ol", "", "grade-leader-list");
  for (const { classroom, student, row, statistics } of students) {
    const item = document.createElement("li");
    const rank = textElement("span", integerFormat.format(statistics.groups[scope].rank), "grade-rank");
    rank.setAttribute("aria-label", `رتبهٔ ${rank.textContent} در ${scope === "track" ? "پایه و رشته" : "پایه"}`);
    const info = document.createElement("div");
    info.append(routeLink(student, `class/${classroom.id}/students/${row}`, "manager-student"),
      textElement("small", classroom.label));
    const metric = textElement("div", "", "grade-leader-metric");
    const score = displayMetric(statistics.average, averageFormat);
    const bar = textElement("span", "", "grade-leader-bar");
    bar.style.setProperty("--grade-width", `${statistics.average * 5}%`);
    bar.setAttribute("aria-hidden", "true");
    metric.append(textElement("strong", score), bar);
    item.append(rank, info, metric);
    list.append(item);
  }
  section.append(list);
  return section;
}

function lessonKey(name) {
  return name.normalize("NFKC").replace(/[\s\u200c]/gu, "");
}

function lessonOverview(students) {
  const lessons = new Map();
  for (const { grades } of students) {
    for (const [name, grade] of grades) {
      const key = lessonKey(name);
      if (key === "انضباط" || (typeof grade !== "number" && grade !== "غ")) continue;
      if (!lessons.has(key)) lessons.set(key, { name, sum: 0, count: 0, highest: null, highestCount: 0 });
      const lesson = lessons.get(key);
      lesson.count++;
      lesson.sum += grade === "غ" ? 0 : grade;
      if (typeof grade === "number") {
        if (lesson.highest === null || grade > lesson.highest) {
          lesson.highest = grade;
          lesson.highestCount = 1;
        } else if (grade === lesson.highest) {
          lesson.highestCount++;
        }
      }
    }
  }
  const section = textElement("section", "", "manager-panel lesson-overview");
  section.append(textElement("h2", "جمع‌بندی درس‌های پایه"),
    textElement("p", "مبنای مقایسه، میانگین نمره‌های هر درس است. غیبت با صفر حساب شده و انضباط در این مقایسه نیست.", "manager-summary"));
  const results = [...lessons.values()].map(lesson => ({ ...lesson, average: lesson.sum / lesson.count }))
    .sort((a, b) => a.average - b.average || a.name.localeCompare(b.name, "fa"));
  if (!results.length) {
    section.append(textElement("p", "نمره‌ای برای تحلیل درس‌ها ثبت نشده است."));
    return section;
  }

  const listCard = (title, entries, style) => {
    const card = textElement("div", "", `lesson-overview-card ${style}`);
    const list = textElement("ul", "", "lesson-overview-list");
    for (const { name, average, count } of entries) {
      const item = document.createElement("li");
      const subject = textElement("span", name);
      subject.append(textElement("small", `${integerFormat.format(count)} نمره`));
      item.append(subject, textElement("strong", averageFormat.format(average)));
      list.append(item);
    }
    card.append(textElement("h3", title), list);
    return card;
  };
  const top = results.at(-1).average;
  const weakCutoff = results[Math.min(2, results.length - 1)].average;
  const grid = textElement("div", "", "lesson-overview-grid");
  grid.append(listCard("بالاترین میانگین", results.filter(lesson => Math.abs(lesson.average - top) < 1e-9), "strong-lessons"),
    listCard("پایین‌ترین میانگین‌ها", results.filter(lesson => lesson.average - weakCutoff < 1e-9), "weak-lessons"));
  section.append(grid);

  const recorded = results.filter(lesson => lesson.highest !== null);
  if (recorded.length) {
    const highest = Math.max(...recorded.map(lesson => lesson.highest));
    const topLessons = recorded.filter(lesson => lesson.highest === highest);
    const detail = textElement("details", "", "lesson-detail lesson-maximum");
    detail.append(textElement("summary",
      `بالاترین نمرهٔ ثبت‌شده ${gradeFormat.format(highest)} از ۲۰، در ${integerFormat.format(topLessons.length)} درس`));
    const list = textElement("ul", "", "lesson-overview-list");
    for (const lesson of topLessons.sort((a, b) => a.name.localeCompare(b.name, "fa"))) {
      const item = document.createElement("li");
      item.append(textElement("span", lesson.name), textElement("strong", `${integerFormat.format(lesson.highestCount)} بار`));
      list.append(item);
    }
    detail.append(list);
    section.append(detail);
  }
  return section;
}

function compareLessons(classes) {
  const lessons = new Map();
  for (const classroom of classes) {
    const reference = classroom.students[0];
    if (!reference) continue;
    for (const [index, [name]] of reference.grades.entries()) {
      const average = reference.statistics.lessons[index][0];
      if (average == null) continue;
      const key = lessonKey(name);
      if (!lessons.has(key)) lessons.set(key, { name, results: [] });
      lessons.get(key).results.push({ label: classroom.label, average });
    }
  }
  const section = textElement("section", "", "manager-panel lesson-analysis");
  section.append(textElement("h2", "مقایسهٔ کلاس‌ها به تفکیک درس"),
    textElement("p", "روی نام هر درس بزنید تا میانگین کلاس‌ها را از ۲۰ ببینید.", "manager-summary"));
  if (!lessons.size) section.append(textElement("p", "نمرهٔ قابل مقایسه‌ای ثبت نشده است."));
  const items = [...lessons.values()].sort((a, b) => a.name.localeCompare(b.name, "fa"));
  for (const { name, results } of items) {
    const detail = textElement("details", "", "lesson-detail");
    const summary = textElement("summary", name);
    summary.append(textElement("small", `${integerFormat.format(results.length)} کلاس`, "lesson-class-count"));
    const chart = textElement("ul", "", "manager-bars");
    chart.setAttribute("aria-label", `میانگین کلاس‌ها در درس ${name}`);
    for (const { label, average } of results.sort((a, b) => b.average - a.average)) {
      chart.append(managerBar(label, average, 20, averageFormat.format(average)));
    }
    detail.append(summary, chart);
    section.append(detail);
  }
  return section;
}

function renderGradeAnalysis(classes, scope) {
  const all = classes.flatMap(classroom => classroom.students.map(student => ({ ...student, classroom })));
  const ranked = all.filter(student => student.statistics.groups[scope].rank != null && student.statistics.average != null)
    .sort((a, b) => a.statistics.groups[scope].rank - b.statistics.groups[scope].rank ||
      a.classroom.id.localeCompare(b.classroom.id) || a.row - b.row);
  const metrics = ranked[0]?.statistics.groups[scope];
  const mean = metrics?.average;
  const scopeLabel = scope === "track" ? "پایه و رشته" : "پایه";
  const section = textElement("section", "", "grade-analysis");
  const intro = textElement("header", "", "manager-panel grade-analysis-heading");
  intro.append(textElement("h2", "خلاصهٔ عملکرد"));
  if (mean != null) {
    intro.append(textElement("p",
      `میانگین معدل وزنی ${scopeLabel} ${averageFormat.format(mean)} است. ${integerFormat.format(ranked.length)} دانش‌آموز در ${integerFormat.format(classes.length)} کلاس معدل ثبت‌شده دارند.`,
      "manager-summary"));
    if (metrics.provisional) intro.append(textElement("p", "نتایج این گروه موقت‌اند.", "provisional-note"));
  }
  const leaders = textElement("div", "", "manager-charts");
  leaders.append(gradeLeaders(`۱۰ نفر برتر ${scopeLabel}`, ranked.slice(0, 10), scope),
    gradeLeaders(`۱۰ نفر آخر ${scopeLabel}`, ranked.slice(-10).reverse(), scope));
  section.append(intro, gradePie(ranked, all.length));
  if (scope === "level") section.append(lessonOverview(all));
  section.append(compareLessons(classes), leaders);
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
    managerCard("بیشترین تراز کل در کلاس", displayMetric(highest, integerFormat), namesForScore(highest)),
    managerCard("کمترین تراز کل در کلاس", displayMetric(lowest, integerFormat), namesForScore(lowest)),
  );
  const charts = textElement("div", "", "manager-charts");
  charts.append(managerComparison(peers, classroom, classAverage, base?.groups.track.average),
    managerDistribution(scores, students.length));
  panel.append(cards);
  if (base?.groups.track.provisional || base?.groups.class.provisional ||
    (classroom.courseUnits && base?.groups.level.provisional)) {
    panel.append(textElement("p", "معدل‌ها، رتبه‌ها و ترازهای وابسته به نمره‌های نیازمند بررسی موقت‌اند.", "provisional-note"));
  }
  panel.append(charts, managerLeaderboard(students, route));
  return panel;
}
