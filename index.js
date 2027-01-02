/* SCS Platform — главная страница: авторизация, профиль, работы (облачный архив через SCSApi) */
const API_URL = (window.SCS_CONFIG && window.SCS_CONFIG.API_URL) || "/api";

let currentUser = null;
let authMode = "login";
let authBusy = false;
let currentView = "recent"; // "recent" | "archive" | "profile" | "shared"
let profileFilter = "all";  // "all" | "public" | "private"
let searchQuery = "";
let archiveTagFilter = "";
let archiveSort = "newest";
let editingProfile = false;
let myWorks = [];
let sharedWorks = [];
let publicWorks = [];
let invites = [];
let friendsData = { friends: [], incoming: [], outgoing: [] };
let captchaId = "";
let invitesTimer = null;

function esc(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function htmlToPlainText(html) {
  const tmp = document.createElement("div");
  tmp.innerHTML = String(html || "");
  tmp.querySelectorAll(".doc-table-tools, script, style").forEach(el => el.remove());
  return (tmp.textContent || "").replace(/\s+/g, " ").trim();
}

function getInitials(name) {
  const parts = String(name || "П").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "П";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function formatDate(ts) {
  if (!ts) return "Недавно";
  try {
    return new Date(ts).toLocaleString("ru-RU", {
      day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
    });
  } catch {
    return "Недавно";
  }
}

let toastTimer;
function showToast(msg) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}

function getSafeNext() {
  let next = "";
  try { next = new URLSearchParams(window.location.search).get("next") || ""; } catch {}
  if (!next) return "";
  if (/^[a-z][a-z0-9+.-]*:/i.test(next) || next.startsWith("//") || next.startsWith("\\")) return "";
  return next;
}

/* === Авторизация === */
function clearAuthError() {
  const box = document.getElementById("auth-error");
  if (!box) return;
  box.textContent = "";
  box.classList.add("hidden");
}

function showAuthError(msg) {
  const box = document.getElementById("auth-error");
  if (!box) return;
  box.textContent = String(msg || "");
  box.classList.toggle("hidden", !msg);
}

async function loadCaptcha() {
  const img = document.getElementById("auth-captcha-img");
  const input = document.getElementById("auth-captcha");
  if (!img) return;
  if (!window.SCSApi) return;
  try {
    const data = await window.SCSApi.getCaptcha();
    captchaId = data.id || "";
    img.innerHTML = data.svg || "";
    if (input) input.value = "";
  } catch (err) {
    captchaId = "";
    img.textContent = "Нет кода";
    showAuthError((err && err.message) || "Не удалось загрузить код с картинки");
  }
}

function setAuthMode(mode) {
  authMode = mode === "register" ? "register" : "login";
  const isRegister = authMode === "register";

  const tabLogin = document.getElementById("auth-tab-login");
  const tabRegister = document.getElementById("auth-tab-register");
  if (tabLogin) { tabLogin.classList.toggle("active", !isRegister); tabLogin.setAttribute("aria-selected", String(!isRegister)); }
  if (tabRegister) { tabRegister.classList.toggle("active", isRegister); tabRegister.setAttribute("aria-selected", String(isRegister)); }

  const title = document.getElementById("auth-title");
  const subtitle = document.getElementById("auth-subtitle");
  const submit = document.getElementById("auth-submit");
  const hint = document.getElementById("auth-hint");
  const password = document.getElementById("auth-password");
  const loginInput = document.getElementById("auth-email");
  const loginLabel = document.getElementById("auth-email-label");

  if (title) title.textContent = isRegister ? "Регистрация" : "Вход в аккаунт";
  if (subtitle) subtitle.textContent = isRegister
    ? "Создайте аккаунт, чтобы хранить работы в облаке, открывать их с любого устройства и работать вместе с соавторами"
    : "Документы, презентации и облачный архив в одном месте";
  if (submit) submit.textContent = isRegister ? "Зарегистрироваться" : "Войти";
  if (password) {
    password.autocomplete = isRegister ? "new-password" : "current-password";
    password.placeholder = isRegister ? "Придумайте пароль (минимум 6 символов)" : "Ваш пароль";
  }
  if (loginLabel) loginLabel.textContent = isRegister ? "Email" : "Email или ник";
  if (loginInput) {
    loginInput.autocomplete = isRegister ? "email" : "username";
    loginInput.placeholder = isRegister ? "you@example.com" : "Email или ник";
  }
  if (hint) {
    hint.innerHTML = isRegister
      ? `Уже есть аккаунт? <button type="button" class="auth-link" onclick="setAuthMode('login')">Войти</button>`
      : `Нет аккаунта? <button type="button" class="auth-link" onclick="setAuthMode('register')">Зарегистрироваться</button>`;
  }

  document.getElementById("auth-name-field")?.classList.toggle("hidden", !isRegister);
  document.getElementById("auth-username-field")?.classList.toggle("hidden", !isRegister);
  document.getElementById("auth-role-field")?.classList.toggle("hidden", !isRegister);
  clearAuthError();

  const authScreen = document.getElementById("auth-screen");
  if (authScreen && !authScreen.classList.contains("hidden")) {
    const focusEl = isRegister ? document.getElementById("auth-name") : document.getElementById("auth-email");
    if (focusEl) setTimeout(() => focusEl.focus(), 0);
  }
}

function showAuthScreen(message) {
  document.getElementById("app-sidebar")?.classList.add("hidden");
  document.getElementById("app-main")?.classList.add("hidden");
  document.getElementById("auth-screen")?.classList.remove("hidden");
  document.getElementById("logout-btn")?.classList.add("hidden");
  const settingsUser = document.getElementById("settings-user");
  if (settingsUser) settingsUser.textContent = "";
  stopInvitesPolling();
  setAuthMode(authMode);
  if (message) showAuthError(message);
  captchaId = "";
  loadCaptcha();
}

function hideAuthScreen() {
  document.getElementById("auth-screen")?.classList.add("hidden");
  document.getElementById("app-sidebar")?.classList.remove("hidden");
  document.getElementById("app-main")?.classList.remove("hidden");
  document.getElementById("logout-btn")?.classList.remove("hidden");
}

function forceLogout(message) {
  try { window.SCSApi && window.SCSApi.logout(); } catch {}
  stopInvitesPolling();
  currentUser = null;
  myWorks = [];
  sharedWorks = [];
  publicWorks = [];
  invites = [];
  friendsData = { friends: [], incoming: [], outgoing: [] };
  editingProfile = false;
  showAuthScreen(message || "");
}

function logout() {
  if (!confirm("Выйти из аккаунта?")) return;
  try { window.SCSApi && window.SCSApi.logout(); } catch {}
  stopInvitesPolling();
  currentUser = null;
  myWorks = [];
  sharedWorks = [];
  publicWorks = [];
  invites = [];
  friendsData = { friends: [], incoming: [], outgoing: [] };
  editingProfile = false;
  authMode = "login";
  showAuthScreen();
  try { history.replaceState(null, "", window.location.pathname); } catch {}
}

async function submitAuth(e) {
  if (e) e.preventDefault();
  if (authBusy) return;

  const loginValue = (document.getElementById("auth-email")?.value || "").trim();
  const password = document.getElementById("auth-password")?.value || "";
  const name = (document.getElementById("auth-name")?.value || "").trim();
  const username = (document.getElementById("auth-username")?.value || "").trim();
  const role = (document.getElementById("auth-role")?.value || "").trim();
  const captchaAnswer = (document.getElementById("auth-captcha")?.value || "").trim();
  const remember = Boolean(document.getElementById("auth-remember")?.checked);
  const isRegister = authMode === "register";

  if (!loginValue) { showAuthError(isRegister ? "Введите email" : "Введите email или ник"); return; }
  if (isRegister && loginValue.indexOf("@") < 1) { showAuthError("Введите корректный email"); return; }
  if (isRegister && !name) { showAuthError("Введите имя"); return; }
  if (isRegister && !/^[A-Za-zА-Яа-яЁё0-9_-]{3,32}$/.test(username)) {
    showAuthError("Ник: от 3 до 32 символов, только буквы, цифры, _ и -");
    return;
  }
  if (password.length < 6) { showAuthError("Пароль должен быть не короче 6 символов"); return; }
  if (!captchaAnswer) { showAuthError("Введите код с картинки"); return; }
  if (!captchaId) { showAuthError("Код с картинки устарел — обновите его"); loadCaptcha(); return; }
  if (!window.SCSApi) { showAuthError("Клиент API не загружен. Обновите страницу."); return; }

  const submit = document.getElementById("auth-submit");
  authBusy = true;
  if (submit) {
    submit.disabled = true;
    submit.textContent = isRegister ? "Создаём аккаунт..." : "Входим...";
  }
  clearAuthError();

  try {
    const user = isRegister
      ? await window.SCSApi.register({
          email: loginValue.toLowerCase(),
          password,
          name,
          username,
          role: role || undefined,
          captchaId,
          captchaAnswer,
          remember
        })
      : await window.SCSApi.login({
          login: loginValue,
          password,
          captchaId,
          captchaAnswer,
          remember
        });
    currentUser = user;

    const next = getSafeNext();
    if (next) {
      window.location.href = next;
      return;
    }
    await enterApp();
  } catch (err) {
    showAuthError((err && err.message) || "Не удалось выполнить вход. Попробуйте ещё раз.");
    captchaId = "";
    loadCaptcha();
  } finally {
    authBusy = false;
    if (submit) {
      submit.disabled = false;
      submit.textContent = authMode === "register" ? "Зарегистрироваться" : "Войти";
    }
  }
}

function handleApiError(err, fallback) {
  if (err && err.status === 401) {
    forceLogout("Сессия истекла. Войдите снова.");
    return;
  }
  showToast((err && err.message) || fallback || "Ошибка запроса к серверу");
}

async function enterApp() {
  currentUser = currentUser || (window.SCSApi && window.SCSApi.getCachedUser());
  hideAuthScreen();

  const settingsUser = document.getElementById("settings-user");
  if (settingsUser && currentUser) {
    const uname = currentUser.username ? ` (@${currentUser.username})` : "";
    settingsUser.textContent = `${currentUser.name || "Пользователь"}${uname}${currentUser.email ? " · " + currentUser.email : ""}`;
  }
  editingProfile = false;

  try {
    await refreshWorks();
  } catch (err) {
    if (err && err.status === 401) {
      forceLogout("Сессия истекла. Войдите снова.");
      return;
    }
    showToast((err && err.message) || "Не удалось загрузить работы");
  }

  startInvitesPolling();
  syncViewFromHash();
  checkBackend();
}

async function refreshInvitesOnly(options = {}) {
  if (!currentUser || !window.SCSApi || !window.SCSApi.isLoggedIn()) return;
  try {
    const next = await window.SCSApi.listInvites();
    const changed = JSON.stringify(next) !== JSON.stringify(invites);
    if (!changed) return;
    const hadNew = next.length > invites.length;
    invites = next;
    updateSidebar();
    if (currentView === "shared") renderCurrentView();
    if (hadNew && !options.silent) showToast("Новое приглашение к совместной работе");
  } catch {}
}

function isFriendsInteractionActive() {
  const el = document.activeElement;
  return Boolean(el && el.closest && el.closest(".friends-panel"));
}

function startInvitesPolling() {
  stopInvitesPolling();
  invitesTimer = setInterval(async () => {
    refreshInvitesOnly();
    const friendsChanged = await refreshFriendsOnly();
    if (friendsChanged && currentView === "profile" && !editingProfile && !isFriendsInteractionActive()) {
      renderCurrentView();
    }
  }, 20000);
}

function stopInvitesPolling() {
  if (invitesTimer) {
    clearInterval(invitesTimer);
    invitesTimer = null;
  }
}

/* === Профиль === */
function getProfileFromUser() {
  const u = currentUser || {};
  return {
    name: String(u.name || "Исследователь").trim() || "Исследователь",
    username: String(u.username || "").trim(),
    role: String(u.role || "Личный кабинет · SCS Platform").trim() || "Личный кабинет · SCS Platform",
    bio: String(u.bio || "").trim(),
    email: String(u.email || "").trim()
  };
}

function updateSidebar() {
  const profile = getProfileFromUser();

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  setText("sidebar-avatar", getInitials(profile.name));
  setText("sidebar-profile-name", profile.name);
  setText("sidebar-profile-role", profile.role || "Личный кабинет");
  setText("sidebar-profile-count", `Работ: ${myWorks.length}`);
  setText("nav-count-profile", String(myWorks.length));
  setText("nav-count-recent", String(Math.min(publicWorks.length, 10)));
  setText("nav-count-archive", String(publicWorks.length));
  setText("nav-count-shared", String(sharedWorks.length + invites.length));

  document.getElementById("sidebar-profile-card")?.classList.toggle("active", currentView === "profile");
  document.getElementById("nav-profile")?.classList.toggle("active", currentView === "profile");
  document.getElementById("nav-recent")?.classList.toggle("active", currentView === "recent");
  document.getElementById("nav-archive")?.classList.toggle("active", currentView === "archive");
  document.getElementById("nav-shared")?.classList.toggle("active", currentView === "shared");
}

function toggleEditProfile(force) {
  editingProfile = typeof force === "boolean" ? force : !editingProfile;
  renderCurrentView();
}

async function submitProfileEdit(e) {
  e.preventDefault();
  if (!window.SCSApi) return;
  const name = (document.getElementById("edit-profile-name")?.value || "").trim() || "Исследователь";
  const username = (document.getElementById("edit-profile-username")?.value || "").trim();
  const role = (document.getElementById("edit-profile-role")?.value || "").trim();
  const bio = (document.getElementById("edit-profile-bio")?.value || "").trim();
  if (!/^[A-Za-zА-Яа-яЁё0-9_-]{3,32}$/.test(username)) {
    showToast("Ник: от 3 до 32 символов, только буквы, цифры, _ и -");
    return;
  }
  const btn = e.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    currentUser = await window.SCSApi.updateProfile(name, role, bio, username);
    editingProfile = false;
    renderCurrentView();
    showToast("Профиль обновлён");
  } catch (err) {
    handleApiError(err, "Не удалось сохранить профиль");
    if (btn) btn.disabled = false;
  }
}

/* === Работы === */
async function refreshWorks() {
  if (!window.SCSApi) throw new Error("Клиент API не загружен");
  const results = await Promise.allSettled([
    window.SCSApi.listWorks({ scope: "mine" }),
    window.SCSApi.listWorks({ scope: "shared", sort: "newest" }),
    window.SCSApi.listWorks({ scope: "archive", sort: "newest" }),
    window.SCSApi.listInvites(),
    window.SCSApi.listFriends()
  ]);
  let missingEndpoint = null;
  const take = (res, fallback) => {
    if (res.status === "fulfilled") return Array.isArray(res.value) ? res.value : fallback;
    const reason = res.reason;
    if (reason && reason.code === "ENDPOINT_NOT_FOUND") missingEndpoint = missingEndpoint || reason;
    else if (reason && reason.status === 401) throw reason;
    return fallback;
  };
  myWorks = take(results[0], myWorks);
  sharedWorks = take(results[1], sharedWorks);
  publicWorks = take(results[2], publicWorks);
  invites = take(results[3], invites);
  const fr = results[4];
  if (fr.status === "fulfilled" && fr.value) {
    friendsData = {
      friends: Array.isArray(fr.value.friends) ? fr.value.friends : [],
      incoming: Array.isArray(fr.value.incoming) ? fr.value.incoming : [],
      outgoing: Array.isArray(fr.value.outgoing) ? fr.value.outgoing : []
    };
  } else if (fr.status === "rejected" && fr.reason && fr.reason.code === "ENDPOINT_NOT_FOUND") {
    missingEndpoint = missingEndpoint || fr.reason;
  }
  if (missingEndpoint) throw missingEndpoint;
}

async function refreshFriendsOnly() {
  if (!currentUser || !window.SCSApi || !window.SCSApi.isLoggedIn()) return false;
  const prev = JSON.stringify(friendsData);
  try {
    const data = await window.SCSApi.listFriends();
    friendsData = {
      friends: Array.isArray(data && data.friends) ? data.friends : [],
      incoming: Array.isArray(data && data.incoming) ? data.incoming : [],
      outgoing: Array.isArray(data && data.outgoing) ? data.outgoing : []
    };
    return JSON.stringify(friendsData) !== prev;
  } catch {
    return false;
  }
}

function findCachedWork(id) {
  return myWorks.find(w => w.id === id) || sharedWorks.find(w => w.id === id) || publicWorks.find(w => w.id === id) || null;
}

function isPresentationWork(work) {
  return Boolean(work && (work.type === "presentation" || work.deck));
}

function isSimulationWork(work) {
  return Boolean(work && (work.type === "simulation" || work.sims));
}

function openWorkInEditor(id) {
  const work = findCachedWork(id);
  if (isPresentationWork(work)) {
    window.location.href = `presentations/slides.html?work=${encodeURIComponent(id)}`;
  } else if (isSimulationWork(work)) {
    window.location.href = `simulations/simulations.html?work=${encodeURIComponent(id)}`;
  } else {
    window.location.href = `editor.html?work=${encodeURIComponent(id)}`;
  }
}

function openWorkShare(id) {
  if (window.SCSCollab) window.SCSCollab.openShareModal(id);
}

async function acceptInvite(inviteId) {
  if (!window.SCSApi) return;
  try {
    await window.SCSApi.acceptInvite(inviteId);
    showToast("Приглашение принято — работа добавлена в раздел «Совместная работа»");
    await refreshWorks();
    renderCurrentView();
  } catch (err) {
    handleApiError(err, "Не удалось принять приглашение");
  }
}

async function declineInvite(inviteId) {
  if (!window.SCSApi) return;
  try {
    await window.SCSApi.declineInvite(inviteId);
    await refreshWorks();
    renderCurrentView();
    showToast("Приглашение отклонено");
  } catch (err) {
    handleApiError(err, "Не удалось отклонить приглашение");
  }
}

async function toggleWorkPrivacy(id) {
  const item = myWorks.find(w => w.id === id);
  if (!item || !window.SCSApi) return;
  const next = !item.isPrivate;
  try {
    await window.SCSApi.setWorkPrivacy(id, next);
  } catch (err) {
    handleApiError(err, "Не удалось изменить видимость работы");
    return;
  }
  try {
    await refreshWorks();
  } catch {
    item.isPrivate = next;
    if (next) publicWorks = publicWorks.filter(w => w.id !== id);
    else if (!publicWorks.some(w => w.id === id)) publicWorks.unshift({ ...item, isPrivate: false });
  }
  renderCurrentView();
  showToast(
    next
      ? `«${item.title}» теперь приватная — скрыта из недавних и архива`
      : `«${item.title}» теперь публичная — отображается в недавних и архиве`
  );
}

async function duplicateWork(id) {
  if (!window.SCSApi) return;
  try {
    const full = await window.SCSApi.getWork(id);
    const copy = await window.SCSApi.saveWork(window.SCSApi.toApiWork(full, {
      id: null,
      title: `${(full && full.title) || "Без названия"} (копия)`,
      isPrivate: Boolean(full && full.isPrivate)
    }));
    await refreshWorks();
    renderCurrentView();
    showToast(`Создана копия «${(copy && copy.title) || ((full && full.title) || "Без названия") + " (копия)"}»`);
  } catch (err) {
    handleApiError(err, "Не удалось создать копию работы");
  }
}

async function deleteWork(id) {
  const target = findCachedWork(id);
  if (!target || !window.SCSApi) return;
  if (!confirm(`Удалить работу «${target.title || "Без названия"}» из профиля?`)) return;
  try {
    await window.SCSApi.deleteWork(id);
  } catch (err) {
    handleApiError(err, "Не удалось удалить работу");
    return;
  }
  try { await refreshWorks(); } catch { myWorks = myWorks.filter(w => w.id !== id); publicWorks = publicWorks.filter(w => w.id !== id); }
  renderCurrentView();
  showToast(`Работа «${target.title || "Без названия"}» удалена`);
}

function setProfileFilter(mode) {
  profileFilter = mode;
  renderCurrentView();
}

function onSearchInput(val) {
  searchQuery = String(val || "");
  renderWorksListOnly();
}

function onArchiveTagChange(val) {
  archiveTagFilter = String(val || "");
  renderWorksListOnly();
}

function onArchiveSortChange(val) {
  archiveSort = String(val || "newest");
  renderWorksListOnly();
}

function getWorkPagesCount(work) {
  if (Array.isArray(work.pages) && work.pages.length) return work.pages.length;
  const n = Number(work.pagesCount);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function getWorkSlidesCount(work) {
  if (Array.isArray(work.deck?.slides) && work.deck.slides.length) return work.deck.slides.length;
  const n = Number(work.slidesCount);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function getWorkSimsCount(work) {
  if (Array.isArray(work.sims) && work.sims.length) return work.sims.length;
  const n = Number(work.simsCount);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function buildWorkCardHtml(work, inProfile) {
  const isPres = isPresentationWork(work);
  const isSim = isSimulationWork(work);
  const countLabel = isPres
    ? `Слайдов: ${getWorkSlidesCount(work)}`
    : (isSim ? `Симуляций: ${getWorkSimsCount(work)}` : `Листов: ${getWorkPagesCount(work)}`);
  const excerpt = work.excerpt || (isPres
    ? "Презентация SCS"
    : (isSim ? "Симуляция SCS" : htmlToPlainText((work.pages && work.pages[0]) || "").slice(0, 220) || "Документ SCS"));
  const typeBadge = isPres
    ? `<span class="post-tag">Презентация</span>`
    : (isSim ? `<span class="post-tag">Симуляция</span>` : "");
  const visBadge = work.isPrivate
    ? `<span class="vis-badge private">Приватная</span>`
    : `<span class="vis-badge public">Публичная</span>`;
  const tagBadge = work.tag ? `<span class="post-tag">${esc(work.tag)}</span>` : "";
  const sharedBadge = work.isShared ? `<span class="post-tag">Соавтор</span>` : "";
  const idArg = esc(work.id);
  const isOwner = Boolean(currentUser && work.authorId === currentUser.id);

  const ownerActions = isOwner
    ? `
      ${inProfile ? `<button type="button" class="btn sm ${work.isPrivate ? "subtle-accent" : "warn"}" onclick="toggleWorkPrivacy('${idArg}')">
        ${work.isPrivate ? "Сделать публичной" : "Сделать приватной"}
      </button>` : ""}
      <button type="button" class="btn sm subtle-accent" onclick="openWorkShare('${idArg}')">Соавторы</button>
      <button type="button" class="btn sm" onclick="duplicateWork('${idArg}')">Копия</button>
      <button type="button" class="btn sm danger" onclick="deleteWork('${idArg}')">Удалить</button>
    `
    : (work.isShared
      ? `<button type="button" class="btn sm" onclick="duplicateWork('${idArg}')">Копия</button>`
      : "");

  const openLabel = isPres ? "Открыть слайды" : (isSim ? "Открыть симуляцию" : "Открыть в редакторе");

  const footerHtml = inProfile
    ? `
      <div class="post-footer">
        <span class="post-visibility-note">
          ${work.isPrivate ? "Видна только в профиле" : "Отображается в недавних работах и в архиве"}
        </span>
        <div class="post-actions">
          <button type="button" class="btn sm primary" onclick="openWorkInEditor('${idArg}')">Открыть</button>
          ${ownerActions}
        </div>
      </div>
    `
    : `
      <div class="post-footer">
        <span class="post-visibility-note">${countLabel}${work.isShared ? " · общая работа" : ""}</span>
        <div class="post-actions">
          <button type="button" class="btn sm subtle-accent" onclick="openWorkInEditor('${idArg}')">${openLabel}</button>
          ${ownerActions}
        </div>
      </div>
    `;

  return `
    <article class="post-card ${work.isPrivate ? "is-private" : ""}">
      <div class="post-meta">
        <span>${esc(work.author || "Автор")} · ${formatDate(work.updatedAt)} · ${countLabel}</span>
        <span class="meta-badges">
          ${typeBadge}
          ${sharedBadge}
          ${tagBadge}
          ${inProfile ? visBadge : ""}
        </span>
      </div>
      <h2 class="post-title" onclick="openWorkInEditor('${idArg}')">${esc(work.title || "Без названия")}</h2>
      <p class="post-excerpt">${esc(excerpt)}</p>
      ${footerHtml}
    </article>
  `;
}

function buildInviteCardHtml(inv) {
  const from = inv.from || {};
  const typeLabel = inv.workType === "presentation" ? "Презентация" : (inv.workType === "simulation" ? "Симуляция" : "Документ");
  return `
    <article class="post-card invite-card">
      <div class="post-meta">
        <span>Приглашение от ${esc(from.name || "пользователя")}${from.username ? " (@" + esc(from.username) + ")" : ""} · ${formatDate(inv.createdAt)}</span>
        <span class="meta-badges"><span class="post-tag">${typeLabel}</span></span>
      </div>
      <h2 class="post-title" style="cursor:default;">${esc(inv.workTitle || "Без названия")}</h2>
      <p class="post-excerpt">Вас приглашают работать над этой работой вместе в реальном времени.</p>
      <div class="post-footer">
        <span class="post-visibility-note">Роль: соавтор (редактирование)</span>
        <div class="post-actions">
          <button type="button" class="btn sm primary" onclick="acceptInvite('${esc(inv.id)}')">Принять</button>
          <button type="button" class="btn sm danger" onclick="declineInvite('${esc(inv.id)}')">Отклонить</button>
        </div>
      </div>
    </article>
  `;
}

function buildTextToSlidesPanelHtml() {
  return `
    <section class="tts-launch-panel">
      <div class="tts-launch-info">
        <div class="tts-launch-badge">Новое</div>
        <h2 class="tts-launch-title">Текст → Презентация</h2>
        <p class="tts-launch-desc">Вставьте текст, выделяйте фрагменты и превращайте их в блоки слайдов. С AI-ассистентом, пресетами формул и режимами «только текст» / «только презентация».</p>
      </div>
      <a class="btn primary tts-launch-btn" href="presentations/text-to-slides.html">Открыть преобразователь →</a>
    </section>
  `;
}

function buildFriendRowHtml(person, meta, actionsHtml) {
  const p = person || {};
  const uname = p.username ? `@${p.username}` : "";
  return `
    <div class="friend-row">
      <div class="friend-row-main">
        <div class="friend-row-name">${esc(p.name || "Пользователь")}</div>
        <div class="friend-row-meta">${uname ? esc(uname) + " · " : ""}${esc(meta || "")}</div>
      </div>
      <div class="friend-row-actions">${actionsHtml || ""}</div>
    </div>
  `;
}

function buildFriendsSectionHtml() {
  const friends = friendsData.friends || [];
  const incoming = friendsData.incoming || [];
  const outgoing = friendsData.outgoing || [];

  const incomingHtml = incoming.length
    ? incoming.map(r => buildFriendRowHtml(
        r.from,
        "хочет добавить вас в друзья",
        `<button type="button" class="btn sm primary" onclick="respondFriendRequest('${esc(r.id)}', true)">Принять</button>
         <button type="button" class="btn sm danger" onclick="respondFriendRequest('${esc(r.id)}', false)">Отклонить</button>`
      )).join("")
    : `<div class="friends-empty">Входящих заявок нет</div>`;

  const outgoingHtml = outgoing.length
    ? outgoing.map(r => buildFriendRowHtml(
        r.to,
        "заявка отправлена, ожидает ответа",
        `<button type="button" class="btn sm" onclick="cancelFriendRequestUi('${esc(r.id)}')">Отменить</button>`
      )).join("")
    : `<div class="friends-empty">Исходящих заявок нет</div>`;

  const friendsHtml = friends.length
    ? friends.map(f => buildFriendRowHtml(
        f,
        "в друзьях",
        `<button type="button" class="btn sm danger" onclick="removeFriendUi('${esc(f.id)}')">Удалить</button>`
      )).join("")
    : `<div class="friends-empty">Пока нет друзей. Добавьте пользователя по email.</div>`;

  return `
    <section class="profile-hero friends-panel">
      <div class="friends-title">Друзья</div>
      <div class="friends-subtitle">Добавляйте пользователей в друзья по email. Заявка появится у них в разделе «Друзья» в профиле.</div>
      <form class="friends-add-form" onsubmit="submitFriendRequest(event)" novalidate>
        <input type="email" id="friend-email-input" class="text-input" placeholder="Email пользователя" maxlength="160" autocomplete="off" required />
        <button type="submit" class="btn primary">Добавить в друзья</button>
      </form>
      <div class="friends-grid">
        <div>
          <div class="friends-col-title">Входящие заявки (${incoming.length})</div>
          ${incomingHtml}
        </div>
        <div>
          <div class="friends-col-title">Исходящие заявки (${outgoing.length})</div>
          ${outgoingHtml}
        </div>
        <div style="grid-column:1 / -1;">
          <div class="friends-col-title">Мои друзья (${friends.length})</div>
          ${friendsHtml}
        </div>
      </div>
    </section>
  `;
}

async function submitFriendRequest(e) {
  if (e) e.preventDefault();
  if (!window.SCSApi) return;
  const input = document.getElementById("friend-email-input");
  const email = (input?.value || "").trim().toLowerCase();
  if (!email || email.indexOf("@") < 1) {
    showToast("Введите корректный email пользователя");
    return;
  }
  try {
    const res = await window.SCSApi.requestFriend(email);
    showToast(res && res.status === "accepted" ? "Теперь вы друзья" : "Заявка в друзья отправлена");
    await refreshFriendsOnly();
    renderCurrentView();
  } catch (err) {
    handleApiError(err, "Не удалось отправить заявку в друзья");
  }
}

async function respondFriendRequest(requestId, accept) {
  if (!window.SCSApi) return;
  try {
    if (accept) await window.SCSApi.acceptFriendRequest(requestId);
    else await window.SCSApi.declineFriendRequest(requestId);
    await refreshFriendsOnly();
    renderCurrentView();
    showToast(accept ? "Заявка принята — теперь вы друзья" : "Заявка отклонена");
  } catch (err) {
    handleApiError(err, "Не удалось обработать заявку в друзья");
  }
}

async function cancelFriendRequestUi(requestId) {
  if (!window.SCSApi) return;
  try {
    await window.SCSApi.cancelFriendRequest(requestId);
    await refreshFriendsOnly();
    renderCurrentView();
    showToast("Заявка отменена");
  } catch (err) {
    handleApiError(err, "Не удалось отменить заявку");
  }
}

async function removeFriendUi(friendId) {
  if (!window.SCSApi) return;
  if (!confirm("Удалить пользователя из друзей?")) return;
  try {
    await window.SCSApi.removeFriend(friendId);
    await refreshFriendsOnly();
    renderCurrentView();
    showToast("Пользователь удалён из друзей");
  } catch (err) {
    handleApiError(err, "Не удалось удалить пользователя из друзей");
  }
}

function getFilteredWorksForView() {
  const source = currentView === "profile" ? myWorks : (currentView === "shared" ? sharedWorks : publicWorks);
  const q = searchQuery.trim().toLowerCase();
  let list = source.slice();

  if (currentView === "profile") {
    if (profileFilter === "public") list = list.filter(w => !w.isPrivate);
    else if (profileFilter === "private") list = list.filter(w => w.isPrivate);
  }

  if (currentView === "archive" && archiveTagFilter) {
    list = list.filter(w => (w.tag || "").trim() === archiveTagFilter);
  }

  if (q) {
    list = list.filter(w =>
      String(w.title || "").toLowerCase().includes(q) ||
      String(w.tag || "").toLowerCase().includes(q) ||
      String(w.excerpt || "").toLowerCase().includes(q) ||
      String(w.author || "").toLowerCase().includes(q)
    );
  }

  if (currentView === "archive") {
    if (archiveSort === "oldest") list.sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
    else if (archiveSort === "title") list.sort((a, b) => String(a.title || "").localeCompare(String(b.title || ""), "ru"));
    else list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  if (currentView === "recent") {
    list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    list = list.slice(0, 10);
  }

  return list;
}

function renderWorksListOnly() {
  const listEl = document.getElementById("works-list");
  if (!listEl) return;
  const items = getFilteredWorksForView();
  const inProfile = currentView === "profile";

  if (!items.length) {
    let title = "Публичных работ пока нет";
    let desc = "Создайте документ в редакторе и сохраните его в профиль как публичную работу — она сразу появится в недавних и в архиве.";
    if (searchQuery.trim() || (currentView === "archive" && archiveTagFilter)) {
      title = "Ничего не найдено";
      desc = "Попробуйте изменить поисковый запрос или сбросить фильтр по тегу.";
    } else if (currentView === "shared") {
      title = "Общих работ пока нет";
      desc = "Чтобы работать вместе, сначала сохраните работу как черновик в облаке: откройте документ, презентацию или симуляцию и нажмите «Совместная работа» в верхней панели редактора — работа сохранится как черновик, после чего можно пригласить соавтора по email. Входящие приглашения появятся здесь.";
    } else if (inProfile && profileFilter === "private") {
      title = "Приватных работ пока нет";
      desc = "Вы можете скрыть любую работу кнопкой «Сделать приватной» или сразу сохранить её приватно в редакторе.";
    } else if (inProfile && profileFilter === "public") {
      title = "Публичных работ пока нет";
      desc = "Переключите любую работу на «Публичная», чтобы она отображалась в недавних работах и в архиве.";
    } else if (inProfile) {
      title = "В профиле пока нет сохранённых работ";
      desc = "Создайте новую работу в текстовом редакторе и нажмите «Сохранить в профиль».";
    }
    listEl.innerHTML = `
      <div class="empty-box">
        <div class="empty-title">${title}</div>
        <div class="empty-desc">${desc}</div>
        <div class="header-actions" style="justify-content:center;">
          <a class="btn primary" href="editor.html?new=1">+ Новая работа</a>
          <a class="btn subtle-accent" href="presentations/slides.html?new=1">+ Новая презентация</a>
          <a class="btn" href="simulations/simulations.html">Симуляции</a>
        </div>
      </div>
    `;
    return;
  }

  listEl.innerHTML = items.map(w => buildWorkCardHtml(w, inProfile)).join("");
}

function renderCurrentView() {
  updateSidebar();
  const container = document.getElementById("main-content");
  if (!container) return;
  const all = myWorks;
  const publicOwn = all.filter(w => !w.isPrivate);
  const privateWorks = all.filter(w => w.isPrivate);

  if (currentView === "profile") {
    const profile = getProfileFromUser();
    const editFormHtml = editingProfile
      ? `
        <form class="profile-edit-form" onsubmit="submitProfileEdit(event)">
          <label class="field-group">
            <span>Имя / Автор</span>
            <input type="text" id="edit-profile-name" class="text-input" value="${esc(profile.name)}" required />
          </label>
          <label class="field-group">
            <span>Ник (уникальный, 3–32 символа)</span>
            <input type="text" id="edit-profile-username" class="text-input" value="${esc(profile.username)}" maxlength="32" required />
          </label>
          <label class="field-group">
            <span>Статус / Группа / Кафедра</span>
            <input type="text" id="edit-profile-role" class="text-input" value="${esc(profile.role)}" />
          </label>
          <label class="field-group full">
            <span>О себе</span>
            <textarea id="edit-profile-bio" class="textarea-input" rows="2" placeholder="Научные интересы, специализация...">${esc(profile.bio)}</textarea>
          </label>
          <div class="profile-edit-actions">
            <button type="button" class="btn sm" onclick="toggleEditProfile(false)">Отмена</button>
            <button type="submit" class="btn sm primary">Сохранить профиль</button>
          </div>
        </form>
      `
      : "";

    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1>Профиль</h1>
          <div class="view-subtitle">Управление личными и публичными работами</div>
        </div>
        <div class="header-actions">
          <a class="btn" href="simulations/simulations.html">Симуляции</a>
          <a class="btn subtle-accent" href="presentations/slides.html?new=1">+ Презентация</a>
          <a class="btn primary" href="editor.html?new=1">+ Новая работа</a>
        </div>
      </div>

      <section class="profile-hero">
        <div class="profile-hero-top">
          <div class="profile-identity">
            <div class="profile-hero-avatar">${esc(getInitials(profile.name))}</div>
            <div>
              <div class="profile-hero-name">${esc(profile.name)}${profile.username ? ` <span style="font-size:13px;color:var(--text-muted);font-weight:500;">@${esc(profile.username)}</span>` : ""}</div>
              <div class="profile-hero-role">${esc(profile.role || "Личный кабинет")}${profile.email ? ` · ${esc(profile.email)}` : ""}</div>
              ${profile.bio ? `<div class="profile-hero-bio">${esc(profile.bio)}</div>` : ""}
            </div>
          </div>
          <div class="header-actions">
            <button type="button" class="btn sm" onclick="toggleEditProfile()">${editingProfile ? "Скрыть форму" : "Редактировать профиль"}</button>
            <button type="button" class="btn sm danger" onclick="logout()">Выйти</button>
          </div>
        </div>
        <div class="profile-stats-grid">
          <div class="stat-box"><div class="stat-val">${all.length}</div><div class="stat-lbl">Всего работ</div></div>
          <div class="stat-box"><div class="stat-val">${publicOwn.length}</div><div class="stat-lbl">Публичных (в недавних и архиве)</div></div>
          <div class="stat-box"><div class="stat-val">${privateWorks.length}</div><div class="stat-lbl">Приватных (только в профиле)</div></div>
        </div>
        ${editFormHtml}
      </section>

      ${buildFriendsSectionHtml()}

      <div class="filter-bar">
        <div class="filter-tabs">
          <button type="button" class="filter-tab ${profileFilter === "all" ? "active" : ""}" onclick="setProfileFilter('all')">Все (${all.length})</button>
          <button type="button" class="filter-tab ${profileFilter === "public" ? "active" : ""}" onclick="setProfileFilter('public')">Публичные (${publicOwn.length})</button>
          <button type="button" class="filter-tab ${profileFilter === "private" ? "active" : ""}" onclick="setProfileFilter('private')">Приватные (${privateWorks.length})</button>
        </div>
        <div class="search-controls">
          <input type="search" class="text-input search-input" placeholder="Поиск в профиле..." value="${esc(searchQuery)}" oninput="onSearchInput(this.value)" />
        </div>
      </div>

      <div class="feed" id="works-list"></div>
    `;
  } else if (currentView === "shared") {
    const invitesHtml = invites.length
      ? `<h2 style="font-size:15px;font-weight:700;margin:0 0 10px;">Приглашения (${invites.length})</h2>
         <div class="feed" style="margin-bottom:22px;">${invites.map(buildInviteCardHtml).join("")}</div>`
      : "";
    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1>Совместная работа</h1>
          <div class="view-subtitle">Приглашения и работы, к которым у вас есть доступ соавтора</div>
        </div>
        <div class="header-actions">
          <button type="button" class="btn" onclick="switchView('profile')">Мои работы</button>
          <a class="btn primary" href="editor.html?new=1">+ Новая работа</a>
        </div>
      </div>
      ${invitesHtml}
      ${sharedWorks.length ? `<h2 style="font-size:15px;font-weight:700;margin:0 0 10px;">Общие работы (${sharedWorks.length})</h2>` : ""}
      <div class="feed" id="works-list"></div>
    `;
  } else if (currentView === "archive") {
    const tags = Array.from(new Set(publicWorks.map(w => (w.tag || "").trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, "ru"));
    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1>Архив работ</h1>
          <div class="view-subtitle">Все публичные работы (${publicWorks.length})</div>
        </div>
        <div class="header-actions">
          <button type="button" class="btn" onclick="switchView('recent')">К недавним</button>
          <a class="btn subtle-accent" href="presentations/slides.html?new=1">+ Презентация</a>
          <a class="btn primary" href="editor.html?new=1">+ Новая работа</a>
        </div>
      </div>

      ${buildTextToSlidesPanelHtml()}

      <div class="filter-bar">
        <div class="search-controls" style="justify-content:flex-start;max-width:none;">
          <input type="search" class="text-input search-input" placeholder="Поиск по названию, тегу или тексту..." value="${esc(searchQuery)}" oninput="onSearchInput(this.value)" />
          <select class="select-input" onchange="onArchiveTagChange(this.value)">
            <option value="">Все теги</option>
            ${tags.map(t => `<option value="${esc(t)}" ${archiveTagFilter === t ? "selected" : ""}>${esc(t)}</option>`).join("")}
          </select>
          <select class="select-input" onchange="onArchiveSortChange(this.value)">
            <option value="newest" ${archiveSort === "newest" ? "selected" : ""}>Сначала новые</option>
            <option value="oldest" ${archiveSort === "oldest" ? "selected" : ""}>Сначала старые</option>
            <option value="title" ${archiveSort === "title" ? "selected" : ""}>По названию</option>
          </select>
        </div>
      </div>

      <div class="feed" id="works-list"></div>
    `;
  } else {
    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1>Недавние работы</h1>
          <div class="view-subtitle">Последние публичные работы сообщества</div>
        </div>
        <div class="header-actions">
          <button type="button" class="btn" onclick="switchView('archive')">Архив всех работ</button>
          <a class="btn" href="simulations/simulations.html">Симуляции</a>
          <a class="btn subtle-accent" href="presentations/slides.html?new=1">+ Презентация</a>
          <a class="btn primary" href="editor.html?new=1">+ Новая работа</a>
        </div>
      </div>
      ${buildTextToSlidesPanelHtml()}
      <div class="feed" id="works-list"></div>
    `;
  }

  renderWorksListOnly();
}

function switchView(view, skipHash = false) {
  if (!["recent", "archive", "profile", "shared"].includes(view)) view = "recent";
  currentView = view;
  searchQuery = "";
  if (!skipHash) {
    try { history.replaceState(null, "", `#${view}`); } catch {}
  }
  renderCurrentView();
}

function syncViewFromHash() {
  const h = (window.location.hash || "").replace(/^#/, "").toLowerCase();
  if (h === "profile" || h === "archive" || h === "recent" || h === "shared") {
    switchView(h, true);
  } else {
    switchView("recent", true);
  }
}

window.addEventListener("hashchange", syncViewFromHash);
window.addEventListener("focus", async () => {
  refreshInvitesOnly();
  const friendsChanged = await refreshFriendsOnly();
  if (friendsChanged && currentView === "profile" && !editingProfile && !isFriendsInteractionActive()) {
    renderCurrentView();
  }
});

/* === Настройки и тема === */
function toggleSettings(e) {
  e.stopPropagation();
  document.getElementById("settings-menu").classList.toggle("open");
}

document.addEventListener("click", (e) => {
  const menu = document.getElementById("settings-menu");
  const wrap = document.querySelector(".settings-wrap");
  if (!menu || !wrap || !wrap.contains(e.target)) menu?.classList.remove("open");
});

function applyTheme(isLight) {
  document.body.classList.toggle("light", isLight);
  const label = document.getElementById("theme-label");
  if (label) label.textContent = isLight ? "Светлая" : "Тёмная";
  if (window.SCSTheme) window.SCSTheme.apply();
  renderSettingsUI();
}

function toggleTheme() {
  const isLight = !document.body.classList.contains("light");
  localStorage.setItem("scs-theme", isLight ? "light" : "dark");
  applyTheme(isLight);
}

/* === Настройки оформления === */
function renderSettingsUI() {
  const themeLabel = document.getElementById("theme-label");
  if (themeLabel) themeLabel.textContent = document.body.classList.contains("light") ? "Светлая" : "Тёмная";
  if (!window.SCSTheme) return;
  const settings = window.SCSTheme.getSettings();
  const reading = Boolean(settings.reading);
  const customOn = Boolean(settings.custom && settings.custom.enabled);

  const setBadge = (id, on, onText, offText) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = on ? onText : offText;
    el.classList.toggle("off", !on);
  };
  setBadge("reading-mode-label", reading, "Вкл", "Выкл");
  setBadge("custom-theme-label", customOn, "Вкл", "Выкл");
  document.getElementById("custom-theme-panel")?.classList.toggle("hidden", !customOn);

  if (customOn) {
    const defaults = window.SCSTheme.defaultColorsForCurrentTheme();
    const colors = Object.assign({}, defaults, settings.custom.colors || {});
    ["bg", "surface", "surface2", "text", "muted", "accent"].forEach(key => {
      const input = document.getElementById("theme-color-" + key);
      if (input && /^#[0-9a-f]{6}$/i.test(colors[key] || "")) input.value = colors[key];
    });
  }
}

function toggleReadingMode() {
  if (!window.SCSTheme) return;
  const s = window.SCSTheme.getSettings();
  window.SCSTheme.setReading(!s.reading);
  renderSettingsUI();
}

function toggleCustomTheme() {
  if (!window.SCSTheme) return;
  const s = window.SCSTheme.getSettings();
  const next = !(s.custom && s.custom.enabled);
  if (next && s.reading) window.SCSTheme.setReading(false);
  window.SCSTheme.setCustomEnabled(next);
  renderSettingsUI();
}

function onCustomColor(key, value) {
  if (!window.SCSTheme) return;
  window.SCSTheme.setColor(key, value);
}

function resetCustomColors() {
  if (!window.SCSTheme) return;
  window.SCSTheme.resetCustomColors();
  renderSettingsUI();
}

async function checkBackend() {
  const dot = document.getElementById("db-dot");
  const text = document.getElementById("db-text");
  if (!dot || !text) return;
  try {
    const res = await fetch(`${API_URL}/db-check`);
    const data = await res.json();
    if (res.ok && data.db === "connected") {
      dot.className = "dot ok";
      text.textContent = "Бэкенд и БД подключены";
    } else {
      dot.className = "dot err";
      text.textContent = "Ошибка БД";
    }
  } catch {
    dot.className = "dot err";
    text.textContent = "Бэкенд недоступен";
  }
}

/* === Запуск === */
async function init() {
  applyTheme(localStorage.getItem("scs-theme") === "light");
  renderSettingsUI();
  document.getElementById("auth-captcha-img")?.addEventListener("click", loadCaptcha);

  if (!window.SCSApi) {
    showAuthScreen("Не удалось загрузить модуль авторизации (shared/api-auth.js). Обновите страницу.");
    return;
  }

  if (window.SCSApi.isLoggedIn()) {
    try {
      const user = await window.SCSApi.fetchMe();
      if (user) {
        currentUser = user;
        await enterApp();
        return;
      }
    } catch (err) {
      if (err && err.status !== 401) {
        showAuthScreen((err && err.message) || "Не удалось подключиться к серверу");
        return;
      }
    }
  }

  showAuthScreen();
}

init();
