const STORAGE_KEY = "darkPastelGreenTodos";
const weekNames = ["일", "월", "화", "수", "목", "금", "토"];

let todos = loadTodos();
let currentView = "week";
let currentMode = "calendar";
let baseDate = stripTime(new Date());

const todoForm = document.querySelector("#todoForm");
const todoDate = document.querySelector("#todoDate");
const todoText = document.querySelector("#todoText");
const baseDateInput = document.querySelector("#baseDate");
const calendarView = document.querySelector("#calendarView");
const tableView = document.querySelector("#tableView");
const todoTableBody = document.querySelector("#todoTableBody");
const periodTitle = document.querySelector("#periodTitle");
const summaryText = document.querySelector("#summaryText");
const exportStart = document.querySelector("#exportStart");
const exportEnd = document.querySelector("#exportEnd");

init();

function init() {
  const todayKey = dateToKey(new Date());
  todoDate.value = todayKey;
  baseDateInput.value = todayKey;
  exportStart.value = todayKey;
  exportEnd.value = todayKey;

  todoForm.addEventListener("submit", addTodo);
  baseDateInput.addEventListener("change", () => {
    baseDate = parseDate(baseDateInput.value);
    render();
  });

  document.querySelector("#prevBtn").addEventListener("click", () => movePeriod(-1));
  document.querySelector("#nextBtn").addEventListener("click", () => movePeriod(1));
  document.querySelector("#todayBtn").addEventListener("click", () => {
    baseDate = stripTime(new Date());
    baseDateInput.value = dateToKey(baseDate);
    render();
  });

  document.querySelectorAll(".view-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      currentView = btn.dataset.view;
      document.querySelectorAll(".view-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      render();
    });
  });

  document.querySelectorAll(".mode-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      currentMode = btn.dataset.mode;
      document.querySelectorAll(".mode-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      render();
    });
  });

  document.querySelector("#downloadExcelBtn").addEventListener("click", downloadExcel);
  document.querySelector("#excelUpload").addEventListener("change", uploadExcel);

  setupCanvas();
  render();
}

function addTodo(event) {
  event.preventDefault();

  todos.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    date: todoDate.value,
    text: todoText.value.trim(),
    done: false
  });

  todoText.value = "";
  saveTodos();
  render();
}

function render() {
  const range = getCurrentRange();
  const dates = range.dates;

  calendarView.classList.toggle("hidden", currentMode !== "calendar");
  tableView.classList.toggle("hidden", currentMode !== "table");

  periodTitle.textContent = `${formatKoreanDate(range.start)} ~ ${formatKoreanDate(range.end)}`;
  const visibleTodos = todos.filter(todo => isInRange(parseDate(todo.date), range.start, range.end));
  const doneCount = visibleTodos.filter(todo => todo.done).length;
  summaryText.textContent = `총 ${visibleTodos.length}개 · 완료 ${doneCount}개 · 미완료 ${visibleTodos.length - doneCount}개`;

  renderCalendar(dates);
  renderTable(visibleTodos);
}

function renderCalendar(dates) {
  calendarView.innerHTML = "";

  dates.forEach(date => {
    const key = dateToKey(date);
    const dayTodos = todos.filter(todo => todo.date === key);
    const card = document.createElement("article");
    card.className = "day-card";
    if (key === dateToKey(new Date())) card.classList.add("today");
    if (currentView === "month" && date.getMonth() !== baseDate.getMonth()) card.classList.add("outside-month");

    card.innerHTML = `
      <div class="day-head">
        <div>
          <div class="day-date">${date.getDate()}일</div>
          <div class="day-week">${weekNames[date.getDay()]}요일</div>
        </div>
        <button type="button" data-add-date="${key}">+ 추가</button>
      </div>
      <ul class="todo-list"></ul>
      ${dayTodos.length ? "" : '<p class="empty">등록된 Todo가 없습니다.</p>'}
    `;

    card.querySelector("[data-add-date]").addEventListener("click", () => {
      todoDate.value = key;
      todoText.focus();
    });

    const list = card.querySelector(".todo-list");
    dayTodos.forEach(todo => list.appendChild(createTodoElement(todo)));

    calendarView.appendChild(card);
  });
}

function renderTable(visibleTodos) {
  const sortedTodos = [...visibleTodos].sort((a, b) => a.date.localeCompare(b.date));
  todoTableBody.innerHTML = "";

  if (!sortedTodos.length) {
    todoTableBody.innerHTML = `<tr><td colspan="5">해당 기간에 등록된 Todo가 없습니다.</td></tr>`;
    return;
  }

  sortedTodos.forEach(todo => {
    const date = parseDate(todo.date);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${todo.date}</td>
      <td>${weekNames[date.getDay()]}요일</td>
      <td class="${todo.done ? "status-done" : ""}">${escapeHtml(todo.text)}</td>
      <td>${todo.done ? "완료" : "미완료"}</td>
      <td>
        <button type="button" data-toggle="${todo.id}">${todo.done ? "미완료로" : "완료로"}</button>
        <button type="button" class="delete-btn" data-delete="${todo.id}">삭제</button>
      </td>
    `;

    tr.querySelector("[data-toggle]").addEventListener("click", () => toggleTodo(todo.id));
    tr.querySelector("[data-delete]").addEventListener("click", () => deleteTodo(todo.id));
    todoTableBody.appendChild(tr);
  });
}

function createTodoElement(todo) {
  const template = document.querySelector("#todoItemTemplate");
  const item = template.content.firstElementChild.cloneNode(true);
  const checkbox = item.querySelector("input");
  const text = item.querySelector("span");
  const deleteBtn = item.querySelector(".delete-btn");

  item.classList.toggle("done", todo.done);
  checkbox.checked = todo.done;
  text.textContent = todo.text;

  checkbox.addEventListener("change", () => toggleTodo(todo.id));
  deleteBtn.addEventListener("click", () => deleteTodo(todo.id));

  return item;
}

function toggleTodo(id) {
  todos = todos.map(todo => todo.id === id ? { ...todo, done: !todo.done } : todo);
  saveTodos();
  render();
}

function deleteTodo(id) {
  todos = todos.filter(todo => todo.id !== id);
  saveTodos();
  render();
}

function getCurrentRange() {
  if (currentView === "week") {
    const start = startOfWeek(baseDate);
    const dates = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    return { start: dates[0], end: dates[6], dates };
  }

  const first = new Date(baseDate.getFullYear(), baseDate.getMonth(), 1);
  const last = new Date(baseDate.getFullYear(), baseDate.getMonth() + 1, 0);
  const gridStart = startOfWeek(first);
  const gridEnd = endOfWeek(last);
  const dates = [];
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) dates.push(d);
  return { start: first, end: last, dates };
}

function movePeriod(direction) {
  baseDate = currentView === "week"
    ? addDays(baseDate, direction * 7)
    : new Date(baseDate.getFullYear(), baseDate.getMonth() + direction, 1);

  baseDateInput.value = dateToKey(baseDate);
  render();
}

function downloadExcel() {
  const start = parseDate(exportStart.value);
  const end = parseDate(exportEnd.value);

  if (!start || !end || start > end) {
    alert("올바른 기간을 선택해 주세요.");
    return;
  }

  const rows = todos
    .filter(todo => isInRange(parseDate(todo.date), start, end))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(todo => ({
      날짜: todo.date,
      할일: todo.text,
      완료: todo.done ? "TRUE" : "FALSE"
    }));

  const worksheet = XLSX.utils.json_to_sheet(rows.length ? rows : [{ 날짜: "", 할일: "", 완료: "" }]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Todos");
  XLSX.writeFile(workbook, `todos_${exportStart.value}_${exportEnd.value}.xlsx`);
}

function uploadExcel(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = e => {
    const data = new Uint8Array(e.target.result);
    const workbook = XLSX.read(data, { type: "array" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

    const imported = rows
      .map(row => {
        const date = normalizeExcelDate(row["날짜"] || row["date"] || row["Date"]);
        const text = String(row["할일"] || row["todo"] || row["Todo"] || row["TODO"] || "").trim();
        const doneValue = row["완료"] ?? row["done"] ?? row["Done"] ?? false;

        if (!date || !text) return null;

        return {
          id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
          date,
          text,
          done: String(doneValue).toLowerCase() === "true" || doneValue === "완료" || doneValue === true
        };
      })
      .filter(Boolean);

    todos = imported;
    saveTodos();
    render();
    alert(`${imported.length}개의 Todo로 갱신했습니다.`);
    event.target.value = "";
  };

  reader.readAsArrayBuffer(file);
}

function normalizeExcelDate(value) {
  if (!value) return "";

  if (typeof value === "number") {
    const date = XLSX.SSF.parse_date_code(value);
    if (!date) return "";
    return `${date.y}-${String(date.m).padStart(2, "0")}-${String(date.d).padStart(2, "0")}`;
  }

  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) return dateToKey(parsed);

  const text = String(value).trim().replace(/[./]/g, "-");
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : "";
}

function loadTodos() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveTodos() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
}

function stripTime(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function parseDate(value) {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function dateToKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function addDays(date, amount) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return stripTime(next);
}

function startOfWeek(date) {
  return addDays(stripTime(date), -date.getDay());
}

function endOfWeek(date) {
  return addDays(startOfWeek(date), 6);
}

function isInRange(date, start, end) {
  return date >= stripTime(start) && date <= stripTime(end);
}

function formatKoreanDate(date) {
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`;
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[char]));
}

function setupCanvas() {
  const canvas = document.querySelector("#winterCanvas");
  const ctx = canvas.getContext("2d");
  const flakes = Array.from({ length: 80 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: Math.random() * 2.4 + 0.8,
    s: Math.random() * 0.45 + 0.15,
    drift: Math.random() * 0.4 - 0.2
  }));

  function resize() {
    canvas.width = canvas.offsetWidth * devicePixelRatio;
    canvas.height = canvas.offsetHeight * devicePixelRatio;
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  }

  function draw() {
    const width = canvas.offsetWidth;
    const height = canvas.offsetHeight;
    ctx.clearRect(0, 0, width, height);

    ctx.fillStyle = "rgba(215, 243, 221, 0.72)";
    flakes.forEach(flake => {
      flake.y += flake.s / height;
      flake.x += flake.drift / width;

      if (flake.y > 1) flake.y = -0.03;
      if (flake.x > 1) flake.x = 0;
      if (flake.x < 0) flake.x = 1;

      ctx.beginPath();
      ctx.arc(flake.x * width, flake.y * height, flake.r, 0, Math.PI * 2);
      ctx.fill();
    });

    requestAnimationFrame(draw);
  }

  resize();
  window.addEventListener("resize", resize);
  draw();
}
