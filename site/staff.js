const byId = id => document.getElementById(id);
const form = byId("staff-login");
const school = byId("school-code");
const password = byId("staff-password");
const submit = byId("login-submit");
const view = byId("staff-view");
const nav = byId("staff-nav");
const batch = byId("batch-print");
let session;
let printing = false;
let loginAttempt = 0;
const levelLabels = { "10": "دهم", "11": "یازدهم", "12": "دوازدهم" };
const trackLabels = { humanities: "انسانی", science: "تجربی", math: "ریاضی" };

function showLoginError(message = "") {
  const field = byId("login-error");
  field.textContent = message;
  field.hidden = !message;
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (submit.disabled) return;
  showLoginError();
  const code = asciiDigits(school.value.trim());
  if (!/^\d{8}$/.test(code)) {
    showLoginError("کد مدرسه را به‌صورت ۸ رقم وارد کنید.");
    school.focus();
    return;
  }
  if (!password.value) {
    showLoginError("گذرواژه را وارد کنید.");
    password.focus();
    return;
  }
  if (!globalThis.crypto?.subtle) {
    showLoginError("پنل را با آدرس امن سایت یا از همین فایل در مرورگر Chrome باز کنید.");
    return;
  }
  const attempt = ++loginAttempt;
  submit.disabled = true;
  submit.textContent = "در حال باز کردن پنل…";
  try {
    const data = await unlockStaff(await loadStaffEnvelope(), code, password.value);
    if (attempt !== loginAttempt) return;
    session = data.classes;
    form.reset();
    history.replaceState(null, "", "#classes");
    renderRoute();
  } catch (error) {
    if (attempt !== loginAttempt) return;
    showLoginError(error.name === "OperationError" ? "کد مدرسه یا گذرواژه درست نیست."
      : "بارگیری کارنامه‌ها ممکن نشد. دوباره تلاش کنید.");
    password.focus();
    password.select();
  } finally {
    submit.disabled = false;
    submit.textContent = "ورود به پنل";
  }
});

function routeLink(label, route, className) {
  const link = textElement("a", label, className);
  link.href = `#${route}`;
  return link;
}

function viewHeading(title, detail) {
  const header = textElement("header", "", "view-heading");
  const name = textElement("h1", title);
  name.tabIndex = -1;
  header.append(name, textElement("p", detail));
  return header;
}

function analysisLink(label, path, animated) {
  const link = routeLink(label, path, animated ? "analysis-link analysis-link-animated" : "analysis-link");
  link.append(textElement("small", "برای مدیران و مسئولان"));
  return link;
}

function renderClasses() {
  const studentCount = session.reduce((total, classroom) => total + classroom.students.length, 0);
  const heading = viewHeading("داشبورد مدیران",
    `${integerFormat.format(session.length)} کلاس · ${integerFormat.format(studentCount)} دانش‌آموز`);
  heading.classList.add("dashboard-heading");
  heading.append(routeLink("فرمول‌ها و محاسبات", "calculations", "dashboard-formulas"));
  view.append(heading);
  const levels = new Map();
  for (const classroom of session) {
    const [level, track] = classroom.id.split("-");
    if (!levels.has(level)) levels.set(level, new Map());
    const tracks = levels.get(level);
    if (!tracks.has(track)) tracks.set(track, []);
    tracks.get(track).push(classroom);
  }
  for (const [level, tracks] of levels) {
    const section = textElement("section", "", "class-group");
    const trackGrid = textElement("div", "", "dashboard-tracks");
    const heading = textElement("header", "", "class-scope-heading");
    heading.append(textElement("h2", `پایهٔ ${levelLabels[level]}`),
      analysisLink(`تحلیل کل پایهٔ ${levelLabels[level]}`, `analysis/${level}`, false));
    section.append(heading, trackGrid);
    for (const [track, label] of Object.entries(trackLabels)) {
      const classes = tracks.get(track);
      if (!classes) continue;
      const group = textElement("section", "", "track-group");
      const grid = textElement("div", "", "class-grid track-classes");
      const trackHeading = textElement("header", "", "class-scope-heading");
      trackHeading.append(textElement("h3", label),
        analysisLink(`تحلیل کل پایهٔ ${levelLabels[level]} ${label}`, `analysis/${level}/${track}`, true));
      group.append(trackHeading, grid);
      for (const classroom of classes) {
        const link = routeLink(classroom.label, `class/${classroom.id}`, "class-tile");
        link.append(textElement("span", `${integerFormat.format(classroom.students.length)} دانش‌آموز`, "tile-detail"));
        grid.append(link);
      }
      trackGrid.append(group);
    }
    view.append(section);
  }
}

function renderAnalysisRoute(level, track) {
  const classes = session.filter(classroom => {
    const [grade, field] = classroom.id.split("-");
    return grade === level && (!track || field === track);
  });
  if (!classes.length) return false;
  const label = `${levelLabels[level]}${track ? ` ${trackLabels[track]}` : ""}`;
  nav.hidden = false;
  const heading = viewHeading(`تحلیل کل پایهٔ ${label}`, "برای مدیران و مسئولان");
  heading.classList.add("analysis-page-heading");
  const print = textElement("button", "چاپ گزارش / PDF", "primary analysis-print");
  print.type = "button";
  print.addEventListener("click", () => window.print());
  heading.append(print);
  view.append(heading, renderGradeAnalysis(classes, track ? "track" : "level"));
  return true;
}

function renderClass(classroom, route) {
  view.append(viewHeading(classroom.label, `${integerFormat.format(classroom.students.length)} دانش‌آموز`));
  if (hasSharedHumanitiesAverage(classroom)) view.append(textElement("p", sharedHumanitiesNote, "class-notice"));
  const actions = textElement("div", "", "class-grid");
  actions.append(routeLink("نمایش دانش‌آموزان", `${route}/students`, "class-tile"));
  const print = textElement("button", "چاپ کارنامهٔ کل کلاس", "class-tile");
  print.type = "button";
  print.disabled = !classroom.students.length;
  print.append(textElement("span", "یک PDF با کارنامه‌ها به‌ترتیب ردیف", "tile-detail"));
  const status = textElement("p", "", "print-status");
  status.setAttribute("role", "status");
  print.addEventListener("click", () => printClass(classroom, print, status));
  actions.append(print);
  const manager = routeLink("گزارش برای مدیران", `${route}/management`, "class-tile");
  manager.append(textElement("span", "رتبه‌ها، ترازها و مقایسهٔ کلاس", "tile-detail"));
  actions.append(manager);
  view.append(actions, status);
}

function renderStudents(classroom, route) {
  view.append(viewHeading("دانش‌آموزان کلاس", classroom.label));
  if (hasSharedHumanitiesAverage(classroom)) view.append(textElement("p", sharedHumanitiesNote, "class-notice"));
  const list = textElement("ul", "", "student-list");
  for (const student of classroom.students) {
    const item = document.createElement("li");
    const link = routeLink(student.student, `${route}/students/${student.row}`, "student-link");
    link.prepend(textElement("span", integerFormat.format(student.row), "student-row"));
    link.append(textElement("span", "مشاهدهٔ کارنامه", "student-action"));
    item.append(link);
    list.append(item);
  }
  view.append(list);
}

function renderRoute() {
  byId("login").hidden = Boolean(session);
  byId("staff-panel").hidden = !session;
  byId("sign-out").hidden = !session;
  nav.replaceChildren();
  view.replaceChildren();
  if (!session) return;
  const [page, id, section, row] = location.hash.slice(1).split("/");
  const classroom = session.find(entry => entry.id === id);
  nav.append(routeLink("همهٔ کلاس‌ها", "classes", "secondary"));
  if (page !== "calculations") nav.append(routeLink("فرمول‌ها و محاسبات", "calculations", "secondary"));
  const showingOverview = page === "calculations" || (page === "analysis" && renderAnalysisRoute(id, section));
  if (page === "calculations") {
    nav.hidden = false;
    view.append(viewHeading("فرمول‌ها و محاسبات", "روش محاسبهٔ نمره‌ها در کارنامه و گزارش مدیران"),
      byId("calculations-template").content.cloneNode(true));
  } else if (!showingOverview && !classroom) {
    nav.hidden = true;
    renderClasses();
  } else if (!showingOverview) {
    nav.hidden = false;
    const route = `class/${classroom.id}`;
    if (section === "management") {
      nav.append(routeLink(classroom.label, route, "secondary"));
      view.append(viewHeading("گزارش برای مدیران", classroom.label));
      view.append(renderManagementReport(classroom, session, route));
    } else if (section === "students") {
      nav.append(routeLink(classroom.label, route, "secondary"));
      const student = classroom.students.find(entry => String(entry.row) === row);
      if (student) {
        nav.append(routeLink("فهرست دانش‌آموزان", `${route}/students`, "secondary"));
        view.append(createReport(student, classroom, () => window.print()));
      } else {
        renderStudents(classroom, route);
      }
    } else {
      renderClass(classroom, route);
    }
  }
  view.querySelector("h1")?.focus();
  window.scrollTo(0, 0);
}

function clearBatch() {
  document.body.classList.remove("batch-mode");
  batch.replaceChildren();
  printing = false;
}

async function printClass(classroom, button, status) {
  if (printing) return;
  printing = true;
  button.disabled = true;
  status.textContent = "در حال آماده‌سازی کارنامه‌های کلاس…";
  const owner = session;
  try {
    const sharedAverage = hasSharedHumanitiesAverage(classroom);
    batch.replaceChildren(...classroom.students.map(student => createReport(student, classroom, null, sharedAverage)));
    await Promise.all(Array.from(batch.querySelectorAll("img"), image => image.decode().catch(() => {})));
    await document.fonts.ready;
    if (session !== owner || !button.isConnected) return;
    document.body.classList.add("batch-mode");
    status.textContent = "برای ساخت یک PDF، در پنجرهٔ چاپ گزینهٔ Save as PDF را انتخاب کنید.";
    window.print();
  } catch {
    clearBatch();
    status.textContent = "آماده‌سازی چاپ ممکن نشد. دوباره تلاش کنید.";
  } finally {
    if (!document.body.classList.contains("batch-mode")) clearBatch();
    button.disabled = false;
  }
}

function signOut() {
  loginAttempt++;
  session = undefined;
  clearBatch();
  form.reset();
  showLoginError();
  history.replaceState(null, "", location.pathname + location.search);
  renderRoute();
  school.focus();
}

byId("sign-out").addEventListener("click", signOut);
window.addEventListener("hashchange", renderRoute);
let openedForPrint = [];
window.addEventListener("beforeprint", () => {
  openedForPrint = [...view.querySelectorAll(".grade-analysis details:not([open])")];
  for (const detail of openedForPrint) detail.open = true;
});
window.addEventListener("afterprint", () => {
  for (const detail of openedForPrint) detail.open = false;
  openedForPrint = [];
  clearBatch();
});
window.addEventListener("pageshow", event => { if (event.persisted) signOut(); });
renderRoute();
