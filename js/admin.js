import {
  ADMIN_EMAIL, isFirebaseConfigured, auth, db, onAuthStateChanged,
  collection, getDocs, deleteDoc, doc
} from "./firebase.js";

const $ = (selector) => document.querySelector(selector);
let adminGames = [];
let activeUser = null;
let toastTimer;

function showToast(message, type = "success") {
  const toast = $("#toast");
  toast.textContent = message;
  toast.className = `toast visible ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.className = "toast", 2800);
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

function statusName(status) {
  return ({ playing: "Играю", completed: "Прошёл", wishlist: "Хочу пройти" })[status] || "Не задан";
}

function isAdminUser(user) {
  return Boolean(user?.email && ADMIN_EMAIL && user.email.trim().toLowerCase() === ADMIN_EMAIL.trim().toLowerCase());
}

function getUpdatedAtValue(value) {
  if (typeof value === "number") return value;
  if (typeof value?.toMillis === "function") return value.toMillis();
  if (typeof value?.toDate === "function") return value.toDate().getTime();
  const parsed = new Date(value || 0).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function setConnection() {
  $("#connectionLabel").classList.toggle("demo-connection", !isFirebaseConfigured);
  $("#connectionLabel").innerHTML = isFirebaseConfigured ? "<i></i> Firebase подключён" : "<i></i> Демо-режим";
}

// Проверка роли администратора до отображения административной панели.
async function checkAccess(user) {
  activeUser = user;
  if (!isAdminUser(user)) {
    window.location.replace("index.html");
    return;
  }
  $("#adminShell").hidden = false;
  $("#adminNavLink").hidden = false;
  $("#adminMain").hidden = false;
  $("#adminContent").hidden = false;
  await loadAdminGames();
}

async function loadAdminGames() {
  if (!isFirebaseConfigured) {
    const stored = JSON.parse(localStorage.getItem("playlog-demo-games-v1") || "[]");
    adminGames = isAdminUser(activeUser) ? stored : [];
    renderTable();
    return;
  }
  try {
    const snapshot = await getDocs(collection(db, "games"));
    adminGames = snapshot.docs
      .map((item) => ({ id: item.id, ...item.data() }))
      .sort((a, b) => getUpdatedAtValue(b.updatedAt) - getUpdatedAtValue(a.updatedAt));
    renderTable();
  } catch (error) {
    console.error("Ошибка загрузки административного списка:", error);
    showToast("Не удалось получить список игр. Проверьте правила Firestore.", "error");
  }
}

function renderTable() {
  const term = $("#adminSearch").value.trim().toLocaleLowerCase("ru");
  const visible = adminGames.filter((game) => `${game.title || ""} ${game.genre || ""}`.toLocaleLowerCase("ru").includes(term));
  $("#adminCount").textContent = adminGames.length;
  $("#adminTableBody").innerHTML = visible.map((game) => {
    const rating = Number.isInteger(Number(game.rating)) && Number(game.rating) >= 1 && Number(game.rating) <= 10
      ? `${Number(game.rating)}/10`
      : "-";
    return `<tr><td class="admin-game-title">${escapeHTML(game.title)}</td><td>${escapeHTML(game.genre || "-")}</td><td><span class="table-status status-${escapeHTML(game.status)}">${statusName(game.status)}</span></td><td>${rating}</td><td>${escapeHTML(game.ownerEmail || game.ownerUid || "-")}</td><td><button class="table-delete" data-delete="${escapeHTML(game.id)}" type="button">Удалить</button></td></tr>`;
  }).join("");
  $("#adminEmpty").hidden = visible.length > 0;
}

$("#adminSearch").addEventListener("input", renderTable);
$("#adminTableBody").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;
  const game = adminGames.find((item) => item.id === button.dataset.delete);
  if (!game || !confirm(`Удалить "${game.title}"?`)) return;
  try {
    if (isFirebaseConfigured) await deleteDoc(doc(db, "games", game.id));
    else {
      adminGames = adminGames.filter((item) => item.id !== game.id);
      localStorage.setItem("playlog-demo-games-v1", JSON.stringify(adminGames));
    }
    await loadAdminGames();
    showToast("Запись удалена.");
  } catch (error) {
    console.error("Ошибка удаления записи:", error);
    showToast("Операция запрещена или не выполнена.", "error");
  }
});

setConnection();
if (isFirebaseConfigured) {
  onAuthStateChanged(auth, (user) => checkAccess(user));
} else {
  const demoUser = JSON.parse(localStorage.getItem("playlog-demo-user-v1") || "null");
  checkAccess(demoUser);
}
