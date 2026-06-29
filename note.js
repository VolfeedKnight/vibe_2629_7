const NOTE_STORAGE_KEY = "darkPastelGreenClassNotes";

let classNotes = loadClassNotes();
let editingNoteId = null;

const noteForm = document.querySelector("#noteForm");
const noteDate = document.querySelector("#noteDate");
const noteTitle = document.querySelector("#noteTitle");
const noteContent = document.querySelector("#noteContent");
const noteTableBody = document.querySelector("#noteTableBody");
const noteSummaryText = document.querySelector("#noteSummaryText");

initNotes();

function initNotes() {
  if (!noteForm) return;

  noteDate.value = getTodayKeyForNote();

  noteForm.addEventListener("submit", event => {
    event.preventDefault();

    const note = {
      id: editingNoteId || createNoteId(),
      date: noteDate.value,
      title: noteTitle.value.trim(),
      content: noteContent.value.trim(),
      updatedAt: new Date().toISOString()
    };

    if (!note.date || !note.title || !note.content) {
      alert("수업일, 과목/수업명, 필기 내용을 모두 입력해 주세요.");
      return;
    }

    if (editingNoteId) {
      classNotes = classNotes.map(item => item.id === editingNoteId ? note : item);
      editingNoteId = null;
      noteForm.querySelector("button[type='submit']").textContent = "필기 저장";
    } else {
      classNotes.push(note);
    }

    saveClassNotes();
    resetNoteForm();
    renderClassNotes();
  });

  renderClassNotes();
}

function renderClassNotes() {
  if (!noteTableBody) return;

  const sortedNotes = [...classNotes].sort((a, b) => {
    if (a.date === b.date) return b.updatedAt.localeCompare(a.updatedAt);
    return b.date.localeCompare(a.date);
  });

  noteSummaryText.textContent = `총 ${sortedNotes.length}개의 필기`;

  if (!sortedNotes.length) {
    noteTableBody.innerHTML = `<tr><td colspan="4">저장된 수업 필기가 없습니다.</td></tr>`;
    return;
  }

  noteTableBody.innerHTML = "";

  sortedNotes.forEach(note => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeNoteHtml(note.date)}</td>
      <td>${escapeNoteHtml(note.title)}</td>
      <td>${escapeNoteHtml(note.content)}</td>
      <td>
        <button type="button" data-edit-note="${note.id}">수정</button>
        <button type="button" class="delete-btn" data-delete-note="${note.id}">삭제</button>
      </td>
    `;

    tr.querySelector("[data-edit-note]").addEventListener("click", () => editClassNote(note.id));
    tr.querySelector("[data-delete-note]").addEventListener("click", () => deleteClassNote(note.id));

    noteTableBody.appendChild(tr);
  });
}

function editClassNote(id) {
  const note = classNotes.find(item => item.id === id);
  if (!note) return;

  editingNoteId = id;
  noteDate.value = note.date;
  noteTitle.value = note.title;
  noteContent.value = note.content;
  noteForm.querySelector("button[type='submit']").textContent = "필기 수정 완료";
  noteTitle.focus();
}

function deleteClassNote(id) {
  if (!confirm("이 수업 필기를 삭제할까요?")) return;

  classNotes = classNotes.filter(note => note.id !== id);

  if (editingNoteId === id) {
    editingNoteId = null;
    resetNoteForm();
  }

  saveClassNotes();
  renderClassNotes();
}

function resetNoteForm() {
  noteDate.value = getTodayKeyForNote();
  noteTitle.value = "";
  noteContent.value = "";
  noteForm.querySelector("button[type='submit']").textContent = "필기 저장";
}

function loadClassNotes() {
  try {
    return JSON.parse(localStorage.getItem(NOTE_STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveClassNotes() {
  localStorage.setItem(NOTE_STORAGE_KEY, JSON.stringify(classNotes));
}

function createNoteId() {
  return crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random());
}

function getTodayKeyForNote() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function escapeNoteHtml(text) {
  return String(text).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[char]));
}
