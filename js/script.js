import {
  ADMIN_EMAIL, isFirebaseConfigured, auth, db,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
  onAuthStateChanged, updateProfile, collection, doc, addDoc, getDocs,
  setDoc, updateDoc, deleteDoc, query, where, serverTimestamp
} from "./firebase.js";

const STATUS = {
  playing: { label: "Играю", className: "playing" },
  completed: { label: "Прошёл", className: "completed" },
  wishlist: { label: "Хочу пройти", className: "wishlist" }
};
const DEMO_KEY = "playlog-demo-games-v1";
const USER_KEY = "playlog-demo-user-v1";
const $ = (selector) => document.querySelector(selector);

let currentUser = null;
let games = [];
let currentFilter = "all";
let authMode = "login";
let toastTimer;

const gameDialog = $("#gameDialog");
const authDialog = $("#authDialog");
const gameForm = $("#gameForm");
const authForm = $("#authForm");

// Демо-данные используются только до подключения собственного проекта Firebase.
function demoSeed() {
  const saved = localStorage.getItem(DEMO_KEY);
  if (saved) return JSON.parse(saved);
  const initial = [
    { id: "demo-1", title: "Hollow Knight", genre: "Metroidvania", status: "playing", rating: 9, description: "Исследую Халлоунест и открываю новые маршруты.", imageUrl: "", ownerUid: "demo-user", ownerEmail: "demo@playlog.local", updatedAt: Date.now(), createdAt: Date.now() },
    { id: "demo-2", title: "Celeste", genre: "Платформер", status: "completed", rating: 10, description: "Небольшая история о большой горе.", imageUrl: "", ownerUid: "demo-user", ownerEmail: "demo@playlog.local", updatedAt: Date.now() - 1000, createdAt: Date.now() - 1000 },
    { id: "demo-3", title: "Silksong", genre: "Metroidvania", status: "wishlist", rating: null, description: "В списке ожидания.", imageUrl: "", ownerUid: "demo-user", ownerEmail: "demo@playlog.local", updatedAt: Date.now() - 2000, createdAt: Date.now() - 2000 },
    { id: "demo-4", title: "Disco Elysium", genre: "RPG", status: "completed", rating: 9, description: "Вернуться к заметкам и перечитать финал.", imageUrl: "", ownerUid: "demo-user", ownerEmail: "demo@playlog.local", updatedAt: Date.now() - 3000, createdAt: Date.now() - 3000 }
  ];
  localStorage.setItem(DEMO_KEY, JSON.stringify(initial));
  return initial;
}

function saveDemoGames() {
  localStorage.setItem(DEMO_KEY, JSON.stringify(games));
}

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

function formatDate(value) {
  if (!value) return "";
  const date = typeof value === "number" ? new Date(value) : value.toDate?.() || new Date(value);
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function safeImageUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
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

// Загрузка личной коллекции из Firestore либо локального демо-хранилища.
async function loadGames() {
  if (!isFirebaseConfigured) {
    const all = demoSeed();
    games = currentUser
      ? all.filter((game) => game.ownerUid === currentUser.uid || isAdminUser(currentUser))
      : all;
    renderGames();
    return;
  }
  if (!currentUser) {
    games = [];
    renderGames();
    return;
  }
  try {
    const base = collection(db, "games");
    const gameQuery = isAdminUser(currentUser)
      ? query(base)
      : query(base, where("ownerUid", "==", currentUser.uid));
    const snapshot = await getDocs(gameQuery);
    games = snapshot.docs
      .map((item) => ({ id: item.id, ...item.data() }))
      .sort((a, b) => getUpdatedAtValue(b.updatedAt) - getUpdatedAtValue(a.updatedAt));
    renderGames();
  } catch (error) {
    console.error("Не удалось загрузить коллекцию:", error);
    showToast("Не удалось загрузить данные. Проверьте настройки Firebase.", "error");
  }
}

function renderGames() {
  const search = $("#searchInput").value.trim().toLocaleLowerCase("ru");
  const filtered = games.filter((game) => {
    const matchesStatus = currentFilter === "all" || game.status === currentFilter;
    const matchesSearch = `${game.title} ${game.genre || ""}`.toLocaleLowerCase("ru").includes(search);
    return matchesStatus && matchesSearch;
  });
  $("#gameGrid").innerHTML = filtered.map((game, index) => {
    const status = STATUS[game.status] || STATUS.wishlist;
    const colorClass = ["cover-sand", "cover-ink", "cover-red", "cover-blue"][index % 4];
    const fallbackCover = `<div class="cover-art ${colorClass}"><span class="cover-kicker">PLAYLOG / ${String(index + 1).padStart(2, "0")}</span><strong>${escapeHTML(game.title.split(/\s+/).slice(0, 2).join(" ").toUpperCase())}</strong><i>✳</i><small>${escapeHTML(game.genre || "GAME COLLECTION")}</small></div>`;
    const imageUrl = safeImageUrl(game.imageUrl);
    const cover = imageUrl
      ? `${fallbackCover}<img class="game-cover-image" src="${escapeHTML(imageUrl)}" alt="Обложка игры ${escapeHTML(game.title)}" loading="lazy">`
      : fallbackCover;
    const rating = Number.isInteger(Number(game.rating)) && Number(game.rating) >= 1 && Number(game.rating) <= 10
      ? `<span class="game-rating" aria-label="Оценка ${Number(game.rating)} из 10">★ ${Number(game.rating)}/10</span>`
      : `<span class="game-rating game-rating-empty">Без оценки</span>`;
    const ownerActions = currentUser && (currentUser.uid === game.ownerUid || isAdminUser(currentUser))
      ? `<div class="card-actions"><button class="card-action" data-action="edit" data-id="${escapeHTML(game.id)}" aria-label="Редактировать ${escapeHTML(game.title)}">Изменить</button><button class="card-action card-action-delete" data-action="delete" data-id="${escapeHTML(game.id)}" aria-label="Удалить ${escapeHTML(game.title)}">Удалить</button></div>` : "";
    return `<article class="game-card"><div class="game-cover">${cover}<span class="status-pill status-${status.className}"><i></i>${status.label}</span></div><div class="game-card-body"><div class="game-card-top"><span class="game-genre">${escapeHTML(game.genre || "Без жанра")}</span><span class="game-date">${formatDate(game.updatedAt)}</span></div><h3>${escapeHTML(game.title)}</h3><div class="game-card-rating">${rating}</div><p class="game-description">${escapeHTML(game.description || "Заметок пока нет.")}</p>${ownerActions}</div></article>`;
  }).join("");
  document.querySelectorAll(".game-cover-image").forEach((image) => {
    image.addEventListener("error", () => image.remove(), { once: true });
  });
  $("#emptyState").hidden = filtered.length !== 0;
  $("#gameGrid").hidden = filtered.length === 0;
  const counts = {
    all: games.length,
    playing: games.filter((game) => game.status === "playing").length,
    completed: games.filter((game) => game.status === "completed").length,
    wishlist: games.filter((game) => game.status === "wishlist").length
  };
  $("#totalCount").textContent = counts.all;
  $("#playingCount").textContent = counts.playing;
  $("#completedCount").textContent = counts.completed;
  $("#wishlistCount").textContent = counts.wishlist;
  $("#allTabCount").textContent = counts.all;
}

function setAccountUI() {
  const button = $("#authButton");
  button.textContent = currentUser ? "Выйти" : "Войти";
  button.dataset.action = currentUser ? "logout" : "login";
  const label = $("#connectionLabel");
  label.classList.toggle("demo-connection", !isFirebaseConfigured);
  label.innerHTML = isFirebaseConfigured ? "<i></i> Firebase подключён" : "<i></i> Демо-режим";
  $("#addGameButton").disabled = !currentUser;
  $("#addGameButton").title = currentUser ? "Добавить игру" : "Войдите, чтобы добавлять игры";
  const adminLink = $("#adminNavLink");
  if (adminLink) adminLink.hidden = !isAdminUser(currentUser);
}

async function persistGame(payload, id) {
  if (!currentUser) throw new Error("Для сохранения необходимо войти в аккаунт.");
  if (!isFirebaseConfigured) {
    if (id) {
      games = games.map((game) => game.id === id ? { ...game, ...payload, updatedAt: Date.now() } : game);
    } else {
      games.unshift({ ...payload, id: crypto.randomUUID(), ownerUid: currentUser.uid, ownerEmail: currentUser.email, createdAt: Date.now(), updatedAt: Date.now() });
    }
    saveDemoGames();
    return;
  }
  const record = { ...payload, ownerUid: currentUser.uid, ownerEmail: currentUser.email, updatedAt: serverTimestamp() };
  if (id) await updateDoc(doc(db, "games", id), record);
  else await addDoc(collection(db, "games"), { ...record, createdAt: serverTimestamp() });
}

function openGameDialog(game = null) {
  if (!currentUser) {
    showToast("Сначала войдите в аккаунт.", "error");
    authDialog.showModal();
    return;
  }
  gameForm.reset();
  $("#gameId").value = game?.id || "";
  $("#gameTitle").value = game?.title || "";
  $("#gameGenre").value = game?.genre || "";
  $("#gameStatus").value = game?.status || "playing";
  $("#gameRating").value = Number.isInteger(Number(game?.rating)) && Number(game?.rating) >= 1 && Number(game?.rating) <= 10 ? game.rating : "";
  $("#gameImageUrl").value = game?.imageUrl || "";
  $("#gameDescription").value = game?.description || "";
  $("#gameDialogTitle").textContent = game ? "Изменить игру" : "Новая игра";
  $("#saveGameButton").textContent = game ? "Сохранить изменения" : "Сохранить игру";
  $("#gameFormNote").textContent = isFirebaseConfigured ? "Игровые записи и ссылки на обложки сохраняются в Cloud Firestore." : "Демо-режим хранит записи в браузере. Для облачной синхронизации подключите Firebase.";
  gameDialog.showModal();
}

function setAuthMode(mode) {
  authMode = mode;
  document.querySelectorAll(".auth-mode").forEach((button) => button.classList.toggle("active", button.dataset.mode === mode));
  const isRegister = mode === "register";
  $("#authDialogTitle").textContent = isRegister ? "Создать аккаунт" : "Войти в Playlog";
  $("#authName").hidden = !isRegister;
  $("#authNameLabel").hidden = !isRegister;
  $("#authName").required = isRegister;
  $("#authSubmit").textContent = isRegister ? "Зарегистрироваться" : "Войти";
  $("#authNote").textContent = isFirebaseConfigured ? "Данные аккаунта обрабатываются Firebase Authentication." : "Это локальный демонстрационный вход. Он не заменяет Firebase Authentication.";
}

async function handleAuth(event) {
  event.preventDefault();
  const email = $("#authEmail").value.trim().toLowerCase();
  const password = $("#authPassword").value;
  const name = $("#authName").value.trim();
  try {
    if (isFirebaseConfigured) {
      if (authMode === "register") {
        if (email === ADMIN_EMAIL) {
          throw new Error("Учетная запись администратора создается владельцем проекта через Firebase Console.");
        }
        const credential = await createUserWithEmailAndPassword(auth, email, password);
        if (name) await updateProfile(credential.user, { displayName: name });
        await setDoc(doc(db, "users", credential.user.uid), { email, displayName: name, createdAt: serverTimestamp() });
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } else {
      if (authMode === "register" && password.length < 6) throw new Error("Пароль должен содержать не менее 6 символов.");
      const demoUid = email === "demo@playlog.local" ? "demo-user" : `demo-${email}`;
      const demoUser = { uid: demoUid, email, displayName: name || email.split("@")[0] };
      localStorage.setItem(USER_KEY, JSON.stringify(demoUser));
      currentUser = demoUser;
      await loadGames();
      setAccountUI();
    }
    authDialog.close();
    authForm.reset();
    showToast(authMode === "register" ? "Аккаунт создан." : "Вы вошли в аккаунт.");
  } catch (error) {
    console.error("Ошибка аутентификации:", error);
    showToast(error.message || "Не удалось выполнить вход.", "error");
  }
}

// Обработчики интерфейса, форм и операций над записями.
$("#authButton").addEventListener("click", async () => {
  if (currentUser) {
    if (isFirebaseConfigured) await signOut(auth);
    else { currentUser = null; localStorage.removeItem(USER_KEY); }
    await loadGames();
    setAccountUI();
    showToast("Вы вышли из аккаунта.");
  } else {
    setAuthMode("login");
    authDialog.showModal();
  }
});
$("#addGameButton").addEventListener("click", () => openGameDialog());
$("#emptyAddButton").addEventListener("click", () => openGameDialog());
$("#searchInput").addEventListener("input", renderGames);
$(".filter-tabs").addEventListener("click", (event) => {
  const button = event.target.closest("[data-filter]");
  if (!button) return;
  currentFilter = button.dataset.filter;
  document.querySelectorAll(".filter-tab").forEach((tab) => tab.classList.toggle("active", tab === button));
  renderGames();
});
$("#gameGrid").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const game = games.find((item) => item.id === button.dataset.id);
  if (!game) return;
  if (button.dataset.action === "edit") openGameDialog(game);
  if (button.dataset.action === "delete") {
    if (!confirm(`Удалить игру "${game.title}" из коллекции?`)) return;
    try {
      if (isFirebaseConfigured) await deleteDoc(doc(db, "games", game.id));
      else { games = games.filter((item) => item.id !== game.id); saveDemoGames(); }
      await loadGames();
      showToast("Запись удалена.");
    } catch (error) {
      console.error("Ошибка удаления:", error);
      showToast("Не удалось удалить запись.", "error");
    }
  }
});
gameForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const id = $("#gameId").value;
  const button = $("#saveGameButton");
  button.disabled = true;
  button.textContent = "Сохранение...";
  try {
    const payload = {
      title: $("#gameTitle").value.trim(),
      genre: $("#gameGenre").value.trim(),
      status: $("#gameStatus").value,
      rating: $("#gameRating").value === "" ? null : Number($("#gameRating").value),
      imageUrl: $("#gameImageUrl").value.trim(),
      description: $("#gameDescription").value.trim()
    };
    if (!payload.title) throw new Error("Укажите название игры.");
    if (payload.rating !== null && (!Number.isInteger(payload.rating) || payload.rating < 1 || payload.rating > 10)) {
      throw new Error("Оценка должна быть целым числом от 1 до 10.");
    }
    if (payload.imageUrl && !safeImageUrl(payload.imageUrl)) {
      throw new Error("Укажите корректную ссылку на изображение, начинающуюся с http:// или https://.");
    }
    await persistGame(payload, id || null);
    await loadGames();
    gameDialog.close();
    showToast(id ? "Изменения сохранены." : "Игра добавлена в коллекцию.");
  } catch (error) {
    console.error("Ошибка сохранения игры:", error);
    showToast(error.message || "Не удалось сохранить игру.", "error");
  } finally {
    button.disabled = false;
    button.textContent = id ? "Сохранить изменения" : "Сохранить игру";
  }
});
authForm.addEventListener("submit", handleAuth);
document.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", () => $("#" + button.dataset.close).close()));
document.querySelectorAll(".auth-mode").forEach((button) => button.addEventListener("click", () => setAuthMode(button.dataset.mode)));
document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault(); $("#searchInput").focus();
  }
});

if (isFirebaseConfigured) {
  onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    setAccountUI();
    await loadGames();
  });
} else {
  currentUser = JSON.parse(localStorage.getItem(USER_KEY) || "null");
  setAccountUI();
  loadGames();
}
