/* SCS Shared — Клиент авторизации, общих профилей, приглашений и облачного архива (/api/auth, /api/users, /api/works) */
(function (global) {
  const TOKEN_KEY = "scs-auth-token-v1";
  const USER_KEY = "scs-auth-user-v1";

  function apiUrl() {
    return (global.SCS_CONFIG && global.SCS_CONFIG.API_URL) || "/api";
  }

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; }
  }

  function isRemembered() {
    try { return Boolean(localStorage.getItem(TOKEN_KEY)); } catch { return true; }
  }

  function getCachedUser() {
    try {
      const raw = localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY) || "null";
      return JSON.parse(raw);
    } catch { return null; }
  }

  function setSession(token, user, remember = true) {
    try {
      if (!token) {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(USER_KEY);
        return;
      }
      const primary = remember ? localStorage : sessionStorage;
      const other = remember ? sessionStorage : localStorage;
      primary.setItem(TOKEN_KEY, token);
      if (user) primary.setItem(USER_KEY, JSON.stringify(user));
      else primary.removeItem(USER_KEY);
      other.removeItem(TOKEN_KEY);
      other.removeItem(USER_KEY);
    } catch {}
  }

  function updateSessionUser(user) {
    if (!user) return;
    setSession(getToken(), user, isRemembered());
  }

  function logout() {
    setSession("", null);
  }

  async function request(path, opts = {}) {
    const headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;

    let res;
    try {
      res = await fetch(`${apiUrl()}${path}`, {
        ...opts,
        headers
      });
    } catch (cause) {
      const err = new Error("Не удалось подключиться к серверу. Проверьте соединение и попробуйте ещё раз.");
      err.isNetworkError = true;
      err.cause = cause;
      throw err;
    }

    const raw = await res.text();
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; } catch {}

    if (!res.ok) {
      const detail = data && data.detail;
      let message = detail || `Ошибка сервера (${res.status})`;
      let code = "";
      if (res.status === 404 && (!detail || detail === "Not Found")) {
        message = "На сервере установлен старый бэкенд: нужный метод API не найден. Обновите и перезапустите бэкенд SCS.";
        code = "ENDPOINT_NOT_FOUND";
      }
      const err = new Error(message);
      err.status = res.status;
      if (code) err.code = code;
      throw err;
    }
    return data;
  }

  async function getCaptcha() {
    return request("/auth/captcha");
  }

  async function register(payload) {
    const { remember = true, ...body } = payload || {};
    const data = await request("/auth/register", {
      method: "POST",
      body: JSON.stringify(body)
    });
    setSession(data.token, data.user, remember);
    return data.user;
  }

  async function login(payload) {
    const { remember = true, ...body } = payload || {};
    const data = await request("/auth/login", {
      method: "POST",
      body: JSON.stringify(body)
    });
    setSession(data.token, data.user, remember);
    return data.user;
  }

  async function fetchMe() {
    if (!getToken()) return null;
    try {
      const data = await request("/auth/me");
      updateSessionUser(data.user);
      return data.user;
    } catch (e) {
      if (e.status === 401) {
        setSession("", null);
        return null;
      }
      throw e;
    }
  }

  /* Преобразует локальную запись работы в тело запроса POST /works */
  function toApiWork(record, overrides = {}) {
    const src = Object.assign({}, record || {}, overrides || {});
    const reserved = new Set([
      "id", "authorId", "author", "authorRole", "type",
      "title", "tag", "excerpt", "isPrivate", "createdAt", "updatedAt",
      "accessRole", "isShared", "pagesCount", "simsCount"
    ]);
    const payload = {};
    Object.keys(src).forEach(key => {
      if (!reserved.has(key) && src[key] !== undefined) payload[key] = src[key];
    });
    return {
      id: src.id ? String(src.id) : null,
      type: src.type || "document",
      title: String(src.title || "").trim() || "Без названия",
      tag: String(src.tag || "").trim(),
      excerpt: String(src.excerpt || "").slice(0, 250),
      payload,
      isPrivate: Boolean(src.isPrivate)
    };
  }

  async function updateProfile(name, role, bio, username) {
    const body = { name, role, bio };
    if (username !== undefined && username !== null) body.username = username;
    const data = await request("/profile", {
      method: "PUT",
      body: JSON.stringify(body)
    });
    updateSessionUser(data.user);
    return data.user;
  }

  async function listUsers() {
    const data = await request("/users");
    return data.users || [];
  }

  async function getUserProfile(userId) {
    return request(`/users/${encodeURIComponent(userId)}`);
  }

  async function listWorks({ scope = "archive", tag = "", q = "", sort = "newest" } = {}) {
    const params = new URLSearchParams({ scope, sort });
    if (tag) params.set("tag", tag);
    if (q) params.set("q", q);
    const data = await request(`/works?${params.toString()}`);
    return data.works || [];
  }

  async function getWork(workId) {
    const data = await request(`/works/${encodeURIComponent(workId)}`);
    return data.work;
  }

  async function saveWork(record) {
    const data = await request("/works", {
      method: "POST",
      body: JSON.stringify(record)
    });
    return data.work;
  }

  async function setWorkPrivacy(workId, isPrivate) {
    return request(`/works/${encodeURIComponent(workId)}/privacy`, {
      method: "PATCH",
      body: JSON.stringify({ isPrivate: Boolean(isPrivate) })
    });
  }

  async function deleteWork(workId) {
    return request(`/works/${encodeURIComponent(workId)}`, {
      method: "DELETE"
    });
  }

  /* === Приглашения и соавторы === */
  async function listInvites() {
    const data = await request("/invites");
    return data.invites || [];
  }

  async function acceptInvite(inviteId) {
    return request(`/invites/${encodeURIComponent(inviteId)}/accept`, { method: "POST" });
  }

  async function declineInvite(inviteId) {
    return request(`/invites/${encodeURIComponent(inviteId)}/decline`, { method: "POST" });
  }

  async function listCollaborators(workId) {
    return request(`/works/${encodeURIComponent(workId)}/collaborators`);
  }

  async function inviteToWork(workId, query, role = "editor") {
    const data = await request(`/works/${encodeURIComponent(workId)}/invite`, {
      method: "POST",
      body: JSON.stringify({ query, role })
    });
    return data.invite;
  }

  async function removeCollaborator(workId, userId) {
    return request(`/works/${encodeURIComponent(workId)}/collaborators/${encodeURIComponent(userId)}`, {
      method: "DELETE"
    });
  }

  /* === Друзья (по email) === */
  async function listFriends() {
    return request("/friends");
  }

  async function requestFriend(email) {
    return request("/friends/request", {
      method: "POST",
      body: JSON.stringify({ email })
    });
  }

  async function acceptFriendRequest(requestId) {
    return request(`/friends/requests/${encodeURIComponent(requestId)}/accept`, { method: "POST" });
  }

  async function declineFriendRequest(requestId) {
    return request(`/friends/requests/${encodeURIComponent(requestId)}/decline`, { method: "POST" });
  }

  async function cancelFriendRequest(requestId) {
    return request(`/friends/requests/${encodeURIComponent(requestId)}`, { method: "DELETE" });
  }

  async function removeFriend(userId) {
    return request(`/friends/${encodeURIComponent(userId)}`, { method: "DELETE" });
  }

  /* === Экспорты работ в архив (Яндекс.Диск / БД) === */
  async function uploadWorkExport(workId, filename, blob, contentType) {
    const token = getToken();
    if (!workId || !token) return null;
    const ctype = contentType || (blob && blob.type) || "application/octet-stream";
    const params = new URLSearchParams({ filename: String(filename || "export"), contentType: ctype });
    let res;
    try {
      res = await fetch(`${apiUrl()}/works/${encodeURIComponent(workId)}/exports?${params.toString()}`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": ctype
        },
        body: blob
      });
    } catch (cause) {
      const err = new Error("Не удалось подключиться к серверу для отправки экспорта в архив");
      err.isNetworkError = true;
      err.cause = cause;
      throw err;
    }
    const raw = await res.text();
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; } catch {}
    if (!res.ok) {
      const detail = data && data.detail;
      let message = detail || `Ошибка сервера (${res.status})`;
      let code = "";
      if (res.status === 404 && (!detail || detail === "Not Found")) {
        message = "На сервере установлен старый бэкенд: нужный метод API не найден. Обновите и перезапустите бэкенд SCS.";
        code = "ENDPOINT_NOT_FOUND";
      }
      const err = new Error(message);
      err.status = res.status;
      if (code) err.code = code;
      throw err;
    }
    return data && data.export ? data.export : data;
  }

  async function listWorkExports(workId) {
    const data = await request(`/works/${encodeURIComponent(workId)}/exports`);
    return data.exports || [];
  }

  function exportDownloadUrl(exportId) {
    return `${apiUrl()}/exports/${encodeURIComponent(exportId)}?token=${encodeURIComponent(getToken())}`;
  }

  global.SCSApi = {
    getToken,
    getCachedUser,
    isLoggedIn: () => Boolean(getToken()),
    isRemembered,
    getCaptcha,
    register,
    login,
    logout,
    fetchMe,
    toApiWork,
    updateProfile,
    listUsers,
    getUserProfile,
    listWorks,
    getWork,
    saveWork,
    setWorkPrivacy,
    deleteWork,
    listInvites,
    acceptInvite,
    declineInvite,
    listCollaborators,
    inviteToWork,
    removeCollaborator,
    listFriends,
    requestFriend,
    acceptFriendRequest,
    declineFriendRequest,
    cancelFriendRequest,
    removeFriend,
    uploadWorkExport,
    listWorkExports,
    exportDownloadUrl
  };
})(window);
