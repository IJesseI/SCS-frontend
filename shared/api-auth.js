/* SCS Shared — Клиент авторизации, общих профилей и облачного архива (/api/auth, /api/users, /api/works) */
(function (global) {
  const TOKEN_KEY = "scs-auth-token-v1";
  const USER_KEY = "scs-auth-user-v1";

  function apiUrl() {
    return (global.SCS_CONFIG && global.SCS_CONFIG.API_URL) || "/api";
  }

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; }
  }

  function getCachedUser() {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch { return null; }
  }

  function setSession(token, user) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
      if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
      else localStorage.removeItem(USER_KEY);
    } catch {}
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
      const err = new Error((data && data.detail) || `Ошибка сервера (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function register(email, password, name, role = "Исследователь · SCS Platform") {
    const data = await request("/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, name, role })
    });
    setSession(data.token, data.user);
    return data.user;
  }

  async function login(email, password) {
    const data = await request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    });
    setSession(data.token, data.user);
    return data.user;
  }

  async function fetchMe() {
    if (!getToken()) return null;
    try {
      const data = await request("/auth/me");
      setSession(getToken(), data.user);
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
      "title", "tag", "excerpt", "isPrivate", "createdAt", "updatedAt"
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

  async function updateProfile(name, role, bio) {
    const data = await request("/profile", {
      method: "PUT",
      body: JSON.stringify({ name, role, bio })
    });
    setSession(getToken(), data.user);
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

  global.SCSApi = {
    getToken,
    getCachedUser,
    isLoggedIn: () => Boolean(getToken()),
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
    deleteWork
  };
})(window);
