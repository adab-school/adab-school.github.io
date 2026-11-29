const get = id => document.getElementById(id);
const lookup = get("lookup-form");
const nameForm = get("name-form");
const classes = get("class-select");
const schoolCode = get("school-code");
const studentId = get("student-id");
const givenName = get("given-name");
const lookupButton = get("lookup-submit");
const nameButton = get("name-submit");
const data = new URL("./data/", document.baseURI);
const offline = location.protocol === "file:";
const format = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 20, useGrouping: false });
const averageFormat = new Intl.NumberFormat("fa-IR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
const gradeFormat = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2, useGrouping: false });
let selected;
let demo = false;

function showError(id, message = "") {
  const output = get(id);
  output.textContent = message;
  output.hidden = !message;
}

function showNameStep(open) {
  if (open) {
    get("lookup-step").removeAttribute("aria-current");
    get("name-step").setAttribute("aria-current", "step");
  } else {
    get("name-step").removeAttribute("aria-current");
    get("lookup-step").setAttribute("aria-current", "step");
    selected = undefined;
    givenName.value = "";
    showError("name-error");
  }
  get("step-title").textContent = open ? "نام کوچک خودت را بنویس" : "مشاهدهٔ کارنامه";
  get("step-description").textContent = open
    ? "نامت را بدون نام خانوادگی وارد کن."
    : "کلاس، کد مدرسه و شمارهٔ ردیف خودت را وارد کن.";
  lookup.hidden = open;
  nameForm.hidden = !open;
}

async function getJSON(path) {
  if (offline) {
    if (!globalThis.adabOffline) {
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = new URL("offline.js", data);
        script.onload = resolve;
        script.onerror = () => {
          script.remove();
          reject(new Error("Offline data unavailable"));
        };
        document.head.append(script);
      });
    }
    return globalThis.adabOffline?.[path] ?? null;
  }
  const response = await fetch(new URL(path, data), { cache: "no-cache" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Data request failed");
  return response.json();
}

async function loadClasses() {
  lookupButton.disabled = true;
  try {
    if (!globalThis.crypto?.subtle) {
      showError("lookup-error", "صفحه را از آدرس امن سایت یا از پیش‌نمایش محلی باز کن.");
      return;
    }
    const catalogue = await getJSON("classes.json");
    if (!catalogue?.classes?.length) {
      showError("lookup-error", "کارنامه‌ها در حال حاضر در دسترس نیستند.");
      lookupButton.textContent = "بررسی دوباره";
      return;
    }
    for (const entry of catalogue.classes) classes.add(new Option(entry.label, entry.id));
    demo = Boolean(catalogue.demo);
    if (demo) {
      get("demo").textContent = "نسخهٔ آزمایشی با اطلاعات ساختگی";
      get("demo").hidden = false;
    }
    lookupButton.textContent = "ادامه";
  } catch {
    showError("lookup-error", offline
      ? "دادهٔ نمونه در این پوشه پیدا نشد. نسخهٔ آنلاین را از پیوند پایین صفحه باز کن."
      : "بارگیری فهرست کلاس‌ها ممکن نشد. دوباره تلاش کن.");
    lookupButton.textContent = "تلاش دوباره";
  } finally {
    lookupButton.disabled = !globalThis.crypto?.subtle;
  }
}

lookup.addEventListener("submit", async event => {
  event.preventDefault();
  if (lookupButton.disabled) return;
  showError("lookup-error");
  if (classes.options.length === 1) {
    await loadClasses();
    return;
  }
  if (!classes.value) {
    showError("lookup-error", "کلاس خودت را از فهرست انتخاب کن.");
    classes.focus();
    return;
  }
  const school = asciiDigits(schoolCode.value.trim());
  const row = parseStudentId(studentId.value);
  if (!school) {
    showError("lookup-error", "کد مدرسه را وارد کن.");
    schoolCode.focus();
    return;
  }
  if (!/^\d{8}$/.test(school)) {
    showError("lookup-error", "کد مدرسه را به‌صورت ۸ رقم وارد کن.");
    schoolCode.focus();
    return;
  }
  if (!studentId.value.trim()) {
    showError("lookup-error", "شناسهٔ دانش‌آموزی را وارد کن.");
    studentId.focus();
    return;
  }
  if (row === null) {
    showError("lookup-error", "شناسه را به‌شکل adab و شمارهٔ ردیف بنویس. نمونه: adab23");
    studentId.focus();
    return;
  }
  lookupButton.disabled = true;
  lookupButton.textContent = "در حال بررسی…";
  try {
    const id = await recordId(school, classes.value, row);
    const record = await getJSON(`records/${id}.json`);
    if (!record) {
      showError("lookup-error", "کارنامه‌ای با این اطلاعات پیدا نشد. کلاس، کد مدرسه و ردیف را دوباره بررسی کن.");
      return;
    }
    selected = { id, record, classLabel: classes.selectedOptions[0].textContent };
    get("selected-class").textContent = selected.classLabel;
    get("selected-id").textContent = `adab${row}`;
    get("name-hint").textContent = `حرف اول نام تو «${record.hint}» است.`;
    showNameStep(true);
    givenName.focus();
  } catch {
    showError("lookup-error", "در دریافت کارنامه مشکلی پیش آمد. دوباره تلاش کن.");
  } finally {
    lookupButton.disabled = false;
    lookupButton.textContent = "ادامه";
  }
});

nameForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!selected || nameButton.disabled) return;
  showError("name-error");
  if (!normalizeName(givenName.value)) {
    showError("name-error", "نام کوچک را کامل وارد کن.");
    givenName.focus();
    return;
  }
  const current = selected;
  nameButton.disabled = true;
  get("back").disabled = true;
  nameButton.textContent = "در حال آماده‌سازی…";
  try {
    const report = await openRecord(current.record, current.id, givenName.value);
    renderReport(report, current.classLabel);
  } catch (error) {
    showError("name-error", error.name === "OperationError"
      ? "نام واردشده درست نیست. فقط نام کوچک خودت را بنویس."
      : "نمایش کارنامه ممکن نشد. دوباره تلاش کن.");
    givenName.focus();
    givenName.select();
  } finally {
    nameButton.disabled = false;
    get("back").disabled = false;
    nameButton.textContent = "نمایش کارنامه";
  }
});

function displayedAverage(value) {
  return value === null ? "—" : averageFormat.format(value);
}

function renderComparisons(statistics) {
  const enabled = Boolean(statistics);
  for (const id of ["comparison-summary", "score-chart", "calculation-note"]) get(id).hidden = !enabled;
  for (const header of document.querySelectorAll(".report-table thead .peer-value")) {
    header.hidden = !enabled;
  }
  if (!enabled) return;
  const { class: classroom, track, level } = statistics.groups;
  const cards = [
    { label: "معدل تو", average: statistics.average, provisional: statistics.provisional },
    { label: "کلاس تو", ...classroom },
    { label: statistics.trackLabel, ...track },
    { label: `کل پایهٔ ${statistics.levelLabel}`, ...level },
  ];
  const nodes = cards.map(({ label, average, provisional, rank, count }) => {
    const card = document.createElement("div");
    const title = document.createElement("dt");
    const value = document.createElement("dd");
    title.textContent = label;
    card.className = "scorecard";
    value.textContent = displayedAverage(average);
    if (provisional) {
      const asterisk = document.createElement("sup");
      asterisk.textContent = "*";
      asterisk.setAttribute("aria-label", "موقت");
      value.append(asterisk);
    }
    card.append(title, value);
    if (count !== undefined) {
      const position = document.createElement("dd");
      position.className = "rank";
      position.textContent = rank === null ? "رتبه ثبت نشده" : `رتبهٔ ${format.format(rank)} از ${format.format(count)}`;
      card.append(position);
    }
    return card;
  });
  get("scorecards").replaceChildren(...nodes);
  get("provisional-note").hidden = !cards.some(card => card.provisional);
}

function renderReport(report, classLabel) {
  get("report-title").textContent = report.student;
  get("report-class").textContent = classLabel;
  get("report-kind").textContent = demo ? "کارنامهٔ نمونه · مدرسهٔ ادب" : "کارنامهٔ کلاسی مدرسهٔ ادب";
  get("print-kind").textContent = demo ? "کارنامهٔ نمونه" : "کارنامهٔ کلاسی";
  const statistics = report.statistics;
  renderComparisons(statistics);
  if (statistics) drawScoreChart(get("chart-plots"), report.grades, statistics.lessons, gradeFormat);
  const rows = report.grades.map(([lesson, grade], index) => {
    const row = document.createElement("tr");
    const title = document.createElement("th");
    const value = document.createElement("td");
    title.scope = "row";
    title.textContent = lesson;
    value.textContent = typeof grade === "number" ? gradeFormat.format(grade)
      : grade === "غ" ? "غایب" : grade === null ? "—" : grade;
    if (typeof grade === "number" && format.format(grade) !== value.textContent) value.title = format.format(grade);
    if (typeof grade !== "number") value.classList.add("status");
    if (grade === null) value.setAttribute("aria-label", "نمره ثبت نشده");
    row.append(title, value);
    if (statistics) {
      const peers = statistics.lessons[index];
      for (const average of peers) {
        const cell = document.createElement("td");
        cell.className = "peer-value";
        cell.textContent = displayedAverage(average);
        row.append(cell);
      }
    }
    return row;
  });
  get("grades").replaceChildren(...rows);
  lookup.reset();
  showNameStep(false);
  get("login").hidden = true;
  get("report").hidden = false;
  get("report-title").focus();
  window.scrollTo(0, 0);
}

function reset() {
  get("report").hidden = true;
  get("report-title").textContent = "";
  get("report-class").textContent = "";
  get("grades").replaceChildren();
  get("scorecards").replaceChildren();
  get("chart-plots").replaceChildren();
  get("login").hidden = false;
  showNameStep(false);
}

get("back").addEventListener("click", () => {
  showNameStep(false);
  studentId.focus();
});
get("reset").addEventListener("click", () => {
  reset();
  classes.focus();
});
get("print").addEventListener("click", () => window.print());
get("online-link").hidden = !offline;
window.addEventListener("pageshow", event => {
  if (event.persisted) {
    lookup.reset();
    reset();
  }
});
void loadClasses();
