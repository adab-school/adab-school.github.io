const integerFormat = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0, useGrouping: false });
const averageFormat = new Intl.NumberFormat("fa-IR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
const gradeFormat = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2, useGrouping: false });

function textElement(tag, content, className) {
  const element = document.createElement(tag);
  element.textContent = content;
  if (className) element.className = className;
  return element;
}

function displayMetric(value, formatter) {
  return value == null ? "—" : formatter.format(value);
}

function performanceLabel(average) {
  if (average == null) return "معدل ثبت نشده";
  if (average >= 19) return "عالی";
  if (average >= 18) return "بسیار خوب";
  if (average >= 17) return "خوب";
  if (average >= 16) return "نیاز به پیگیری و تلاش بیشتر";
  return "عملکرد پایین‌تر از انتظار";
}

const sharedHumanitiesNote = "پایهٔ دهم انسانی در داده‌های مدرسه یک کلاس دارد. میانگین کلاس و میانگین پایه و رشته برابرند و در نمودار با یک خط مشترک نمایش داده می‌شوند.";

function hasSharedHumanitiesAverage(classroom) {
  return classroom.id === "10-humanities" && classroom.students.length > 0 &&
    classroom.students.every(({ statistics }) => statistics.groups.class.count === statistics.groups.track.count &&
      statistics.lessons.every(([classAverage, trackAverage]) => classAverage === trackAverage));
}

function createReport(student, classroom, onPrint, sharedAverage = hasSharedHumanitiesAverage(classroom)) {
  const element = document.getElementById("report-template").content.firstElementChild.cloneNode(true);
  const part = name => element.querySelector(`[data-report="${name}"]`);
  part("name").textContent = student.student;
  part("class").textContent = classroom.label;
  const conductNote = part("conduct-note");
  if (conductNote) conductNote.hidden = !classroom.conductExcludedFromAverage;
  const actions = part("actions");
  actions.hidden = !onPrint;
  if (onPrint) actions.querySelector("button").addEventListener("click", onPrint);

  const statistics = student.statistics;
  const { class: classMetrics, track, level } = statistics.groups;
  const weighted = Boolean(classroom.courseUnits);
  part("analysis").hidden = !weighted;
  part("units").hidden = !weighted;
  if (weighted) {
    part("analysis-result").textContent = performanceLabel(statistics.average);
    part("scale-note").textContent = "معدل بر اساس واحد درس‌هاست. غیبت صفر و خانهٔ خالی حذف می‌شود. تراز کل نسبت به همان پایه و تراز درس نسبت به همان پایه و رشته است.";
  }
  const cards = [
    { label: weighted ? "معدل کل" : "معدل", average: statistics.average, provisional: statistics.provisional },
    { label: "تراز کل", average: statistics.standardScore, provisional: (weighted ? level : track).provisional, scaled: true,
      detail: weighted ? `بالاترین تراز پایه ${displayMetric(statistics.levelMaximumStandardScore, integerFormat)}` : null },
    { label: "میانگین کلاس", ...classMetrics },
    { label: `میانگین ${statistics.trackLabel}`, ...track },
    { label: `میانگین کل پایهٔ ${statistics.levelLabel}`, ...level },
  ];
  for (const { label, average, provisional, rank, count, scaled, detail } of cards) {
    const card = textElement("div", "", "scorecard");
    const value = textElement("dd", displayMetric(average, scaled ? integerFormat : averageFormat));
    if (provisional) {
      const asterisk = textElement("sup", "*");
      asterisk.setAttribute("aria-label", "موقت");
      value.append(asterisk);
    }
    card.append(textElement("dt", label), value);
    if (detail) card.append(textElement("dd", detail, "rank"));
    if (count !== undefined) {
      card.append(textElement("dd", rank == null ? "رتبه ثبت نشده" :
        `رتبهٔ ${integerFormat.format(rank)} از ${integerFormat.format(count)}`, "rank"));
    }
    part("scorecards").append(card);
  }
  part("provisional").hidden = !cards.some(card => card.provisional);

  if (sharedAverage) {
    part("shared-note").hidden = false;
    part("shared-note").textContent = sharedHumanitiesNote;
    part("class-legend").textContent = "میانگین کلاس و رشته";
    part("track-legend").hidden = true;
    part("chart-caption").textContent = "هر ستون نمرهٔ دانش‌آموز است. خط، میانگین همان درس را نشان می‌دهد.";
  }
  drawScoreChart(part("plots"), student.grades, statistics.lessons, gradeFormat, sharedAverage);
  for (const [index, [lesson, grade]] of student.grades.entries()) {
    const row = document.createElement("tr");
    const name = textElement("th", lesson);
    name.scope = "row";
    const value = typeof grade === "number" ? gradeFormat.format(grade)
      : grade === "غ" ? "غایب" : grade == null ? "—" : grade;
    row.append(name, textElement("td", value, typeof grade === "number" ? "" : "status"));
    if (weighted) row.append(textElement("td", displayMetric(classroom.courseUnits[lesson], gradeFormat), "unit-value"));
    for (const average of statistics.lessons[index]) {
      row.append(textElement("td", displayMetric(average, averageFormat), "peer-value"));
    }
    row.append(textElement("td", displayMetric(statistics.lessonStandardScores[index], integerFormat), "peer-value lesson-standard"));
    part("grades").append(row);
  }
  return element;
}
