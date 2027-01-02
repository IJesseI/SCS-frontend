/* SCS Shared — совместная работа в реальном времени (WebSocket) и окно соавторов */
(function (global) {
  const IDLE_DELAY = 700;
  const SEND_DEBOUNCE = 300;
  const RECONNECT_MAX = 8000;

  const state = {
    workId: null,
    ws: null,
    active: false,
    closedByUser: false,
    connected: false,
    initReceived: false,
    applying: false,
    suppressUntil: 0,
    rev: 0,
    baseRev: 0,
    baseSnapshotJson: null,
    ackPending: false,
    lastSentJson: null,
    lastSentClientId: null,
    sentIds: new Set(),
    pendingApply: null,
    applyTimer: null,
    sendTimer: null,
    lastLocalChangeAt: 0,
    getSnapshot: null,
    applySnapshot: null,
    onForbidden: null,
    onDeleted: null,
    onRevoked: null,
    onError: null,
    clients: [],
    you: null,
    accessRole: null,
    reconnectTimer: null,
    reconnectDelay: 1000,
    heartbeatTimer: null
  };

  const presenceListeners = new Set();

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function getInitials(name) {
    const parts = String(name || "П").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "П";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  let toastTimer = null;
  function showToast(msg) {
    let el = document.getElementById("scs-collab-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "scs-collab-toast";
      el.className = "scs-collab-toast";
      document.body.appendChild(el);
    }
    el.textContent = String(msg || "");
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
  }

  function wsBase() {
    let raw = (global.SCS_CONFIG && global.SCS_CONFIG.API_URL) || "/api";
    if (/^https?:\/\//i.test(raw)) {
      return raw.replace(/\/$/, "").replace(/^http/i, "ws");
    }
    if (!raw.startsWith("/")) raw = "/" + raw;
    const proto = global.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${global.location.host}${raw.replace(/\/$/, "")}`;
  }

  function currentJson() {
    try {
      return JSON.stringify(state.getSnapshot ? state.getSnapshot() : null);
    } catch {
      return null;
    }
  }

  function clearPendingApply() {
    clearTimeout(state.applyTimer);
    state.applyTimer = null;
    state.pendingApply = null;
  }

  function emitPresence() {
    const payload = {
      workId: state.workId,
      clients: state.clients.slice(),
      connected: state.connected,
      status: getStatus()
    };
    presenceListeners.forEach(fn => {
      try { fn(payload); } catch {}
    });
  }

  function getStatus() {
    if (!state.active) return "offline";
    if (!state.connected) return state.ws ? "connecting" : "offline";
    return "online";
  }

  function startHeartbeat() {
    clearInterval(state.heartbeatTimer);
    state.heartbeatTimer = setInterval(() => {
      if (state.ws && state.ws.readyState === 1) {
        try { state.ws.send(JSON.stringify({ type: "ping" })); } catch {}
      }
    }, 25000);
  }

  function closeSocket() {
    clearIntervalHeartbeat();
    if (state.ws) {
      const ws = state.ws;
      state.ws = null;
      ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
      try { ws.close(); } catch {}
    }
    state.connected = false;
    state.initReceived = false;
  }

  function clearIntervalHeartbeat() {
    clearInterval(state.heartbeatTimer);
    state.heartbeatTimer = null;
  }

  function openSocket() {
    if (!state.active || state.closedByUser) return;
    const token = global.SCSApi && global.SCSApi.getToken && global.SCSApi.getToken();
    if (!token) {
      state.active = false;
      emitPresence();
      return;
    }
    clearTimeout(state.reconnectTimer);
    state.reconnectTimer = null;
    closeSocket();

    let ws;
    try {
      ws = new WebSocket(`${wsBase()}/ws/works/${encodeURIComponent(state.workId)}?token=${encodeURIComponent(token)}`);
    } catch {
      scheduleReconnect();
      return;
    }
    state.ws = ws;
    emitPresence();

    ws.onopen = () => {
      if (state.ws !== ws) return;
      state.connected = true;
      emitPresence();
    };

    ws.onmessage = (event) => {
      if (state.ws !== ws) return;
      let msg = null;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (!msg || typeof msg !== "object") return;
      handleMessage(msg);
    };

    ws.onclose = (event) => {
      if (state.ws !== ws) return;
      state.ws = null;
      state.connected = false;
      state.initReceived = false;
      state.ackPending = false;
      state.lastSentJson = null;
      state.lastSentClientId = null;
      state.sentIds.clear();
      clearIntervalHeartbeat();
      if (!state.active || state.closedByUser) {
        emitPresence();
        return;
      }
      if (event && event.code === 4401) {
        state.active = false;
        state.closedByUser = true;
        if (global.SCSApi) global.SCSApi.logout();
        showToast("Сессия истекла — войдите снова");
        setTimeout(() => {
          const next = encodeURIComponent(global.location.pathname.split("/").pop() + global.location.search);
          global.location.href = "index.html?next=" + next;
        }, 900);
        emitPresence();
        return;
      }
      if (event && event.code === 4403) {
        state.active = false;
        state.closedByUser = true;
        showToast("Нет доступа к совместному редактированию этой работы");
        if (state.onForbidden) { try { state.onForbidden(); } catch {} }
        emitPresence();
        return;
      }
      emitPresence();
      scheduleReconnect();
    };

    ws.onerror = () => {};
  }

  function scheduleReconnect() {
    if (!state.active || state.closedByUser) return;
    clearTimeout(state.reconnectTimer);
    const delay = state.reconnectDelay;
    state.reconnectDelay = Math.min(RECONNECT_MAX, Math.round(state.reconnectDelay * 1.7));
    state.reconnectTimer = setTimeout(() => {
      if (state.active && !state.closedByUser) openSocket();
    }, delay);
  }

  function sendJson(obj) {
    if (!state.ws || state.ws.readyState !== 1) return false;
    try {
      state.ws.send(JSON.stringify(obj));
      return true;
    } catch {
      return false;
    }
  }

  function sendSnapshotNow() {
    clearTimeout(state.sendTimer);
    state.sendTimer = null;
    if (!state.active || !state.ws || state.ws.readyState !== 1) return;
    const snap = state.getSnapshot ? state.getSnapshot() : null;
    if (!snap) return;
    const json = JSON.stringify(snap);
    if (json === state.baseSnapshotJson) return;
    if (state.ackPending && json === state.lastSentJson) return;

    clearPendingApply();
    const clientId = "c_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    state.sentIds.add(clientId);
    state.ackPending = true;
    state.lastSentJson = json;
    state.lastSentClientId = clientId;
    sendJson({ type: "update", baseRev: state.baseRev, snapshot: snap, clientId });
  }

  function notifyLocalChange(immediate) {
    if (!state.active || state.applying) return;
    if (Date.now() < state.suppressUntil) return;
    state.lastLocalChangeAt = Date.now();
    if (!state.ws || state.ws.readyState !== 1) return;
    if (immediate) {
      sendSnapshotNow();
      return;
    }
    clearTimeout(state.sendTimer);
    state.sendTimer = setTimeout(sendSnapshotNow, SEND_DEBOUNCE);
  }

  function queueApply(msg, expectedJson) {
    if (!msg || typeof msg.rev !== "number") return;
    if (state.pendingApply && state.pendingApply._msg.rev >= msg.rev) return;
    state.pendingApply = { _msg: msg, expected: expectedJson };
    clearTimeout(state.applyTimer);
    const wait = Math.max(0, IDLE_DELAY - (Date.now() - state.lastLocalChangeAt));
    state.applyTimer = setTimeout(applyPending, wait);
  }

  function applyPending() {
    const pending = state.pendingApply;
    state.applyTimer = null;
    state.pendingApply = null;
    if (!pending) return;
    const msg = pending._msg;
    const nowJson = currentJson();
    if (pending.expected != null && nowJson !== pending.expected) {
      // Пользователь успел изменить документ — отправляем свои правки на слияние
      sendSnapshotNow();
      return;
    }

    state.applying = true;
    try {
      state.applySnapshot(msg.snapshot);
    } catch (err) {
      console.error("[SCSCollab] applySnapshot error", err);
    }
    state.applying = false;
    state.suppressUntil = Date.now() + 60;
    state.baseSnapshotJson = currentJson();
    state.baseRev = msg.rev;
    state.rev = Math.max(state.rev, msg.rev);
    state.ackPending = false;
    state.lastSentJson = null;
    state.lastSentClientId = null;
  }

  function handleMessage(msg) {
    if (msg.type === "init") {
      state.reconnectDelay = 1000;
      state.reconnectTimer = null;
      state.you = msg.you || null;
      state.clients = Array.isArray(msg.clients) ? msg.clients : [];
      state.accessRole = msg.accessRole || null;
      state.rev = typeof msg.rev === "number" ? msg.rev : 1;
      state.initReceived = true;

      const serverJson = JSON.stringify(msg.snapshot);
      const curJson = currentJson();
      const hasBase = state.baseSnapshotJson !== null;
      const dirty = hasBase && curJson !== state.baseSnapshotJson;

      if (!hasBase || (!dirty && curJson !== serverJson)) {
        state.applying = true;
        try { state.applySnapshot(msg.snapshot); } catch (err) { console.error("[SCSCollab] init apply error", err); }
        state.applying = false;
        state.suppressUntil = Date.now() + 60;
        state.baseSnapshotJson = currentJson();
        state.baseRev = state.rev;
        state.ackPending = false;
        state.lastSentJson = null;
      } else if (dirty) {
        // Локальные несинхронизированные правки (например, после переподключения)
        sendSnapshotNow();
      } else {
        state.baseSnapshotJson = curJson;
        state.baseRev = state.rev;
      }
      emitPresence();
      startHeartbeat();
      return;
    }

    if (msg.type === "presence") {
      state.clients = Array.isArray(msg.clients) ? msg.clients : [];
      emitPresence();
      return;
    }

    if (msg.type === "error") {
      if (msg.message) showToast(msg.message);
      if (state.onError) { try { state.onError(msg); } catch {} }
      return;
    }

    if (msg.type === "deleted") {
      state.active = false;
      state.closedByUser = true;
      closeSocket();
      showToast("Работа была удалена владельцем");
      if (state.onDeleted) { try { state.onDeleted(); } catch {} }
      emitPresence();
      return;
    }

    if (msg.type === "access-revoked") {
      state.active = false;
      state.closedByUser = true;
      closeSocket();
      showToast("Доступ к работе отозван владельцем");
      if (state.onRevoked) { try { state.onRevoked(); } catch {} }
      emitPresence();
      return;
    }

    if (msg.type === "update") {
      handleUpdate(msg);
      return;
    }
  }

  function handleUpdate(msg) {
    if (typeof msg.rev !== "number") return;
    state.rev = Math.max(state.rev, msg.rev);

    const snapJson = JSON.stringify(msg.snapshot);
    const curJson = currentJson();
    const isOwnAck = Boolean(msg.clientId && state.sentIds.has(msg.clientId));
    if (isOwnAck) state.sentIds.delete(msg.clientId);

    // Состояние DOM уже совпадает с серверным снимком
    if (snapJson === curJson) {
      state.baseSnapshotJson = curJson;
      state.baseRev = msg.rev;
      state.ackPending = false;
      state.lastSentJson = null;
      state.lastSentClientId = null;
      clearPendingApply();
      return;
    }

    if (isOwnAck) {
      const sentJson = state.lastSentJson;
      state.ackPending = false;
      state.lastSentJson = null;
      state.lastSentClientId = null;
      if (sentJson !== null && curJson === sentJson) {
        // После отправки пользователь ничего не менял — применяем объединённый сервером снимок
        queueApply(msg, sentJson);
      } else {
        // Пользователь успел изменить документ — отправляем новые правки на слияние
        sendSnapshotNow();
      }
      return;
    }

    const awaitingOwn = state.ackPending && state.lastSentJson === curJson;
    if (awaitingOwn) {
      // Наш снимок ещё в пути: запомним чужое обновление, применим после подтверждения
      queueApply(msg, curJson);
      return;
    }

    const dirty = state.baseSnapshotJson !== null && curJson !== state.baseSnapshotJson;
    if (!dirty) {
      queueApply(msg, curJson);
    } else {
      // Есть локальные правки — не перетираем DOM, отправляем их на слияние
      clearPendingApply();
      sendSnapshotNow();
    }
  }

  /* === Публичный API === */
  function connect(opts) {
    disconnect(true);
    state.workId = opts.workId;
    state.getSnapshot = opts.getSnapshot;
    state.applySnapshot = opts.applySnapshot;
    state.onForbidden = opts.onForbidden || null;
    state.onDeleted = opts.onDeleted || null;
    state.onRevoked = opts.onRevoked || null;
    state.onError = opts.onError || null;
    state.active = Boolean(opts.workId && opts.getSnapshot && opts.applySnapshot);
    state.closedByUser = false;
    state.connected = false;
    state.initReceived = false;
    state.applying = false;
    state.rev = 0;
    state.baseRev = 0;
    state.baseSnapshotJson = null;
    state.ackPending = false;
    state.lastSentJson = null;
    state.lastSentClientId = null;
    state.sentIds.clear();
    state.pendingApply = null;
    state.applyTimer = null;
    state.sendTimer = null;
    state.lastLocalChangeAt = 0;
    state.clients = [];
    state.you = null;
    state.accessRole = null;
    state.reconnectDelay = 1000;
    clearTimeout(state.reconnectTimer);
    clearInterval(state.heartbeatTimer);
    emitPresence();
    if (state.active) openSocket();
  }

  function disconnect(silent) {
    state.closedByUser = true;
    state.active = false;
    clearTimeout(state.sendTimer);
    clearTimeout(state.applyTimer);
    clearTimeout(state.reconnectTimer);
    state.sendTimer = null;
    state.applyTimer = null;
    state.reconnectTimer = null;
    state.pendingApply = null;
    state.ackPending = false;
    state.lastSentJson = null;
    state.sentIds.clear();
    closeSocket();
    if (!silent) {
      state.workId = null;
      state.clients = [];
      emitPresence();
    }
  }

  function isActive() { return Boolean(state.active); }
  function isConnected() { return Boolean(state.active && state.connected && state.ws && state.ws.readyState === 1); }
  function getWorkId() { return state.workId; }
  function getClients() { return state.clients.slice(); }
  function getYou() { return state.you; }
  function getAccessRole() { return state.accessRole; }

  function onPresenceChange(fn) {
    if (typeof fn !== "function") return () => {};
    presenceListeners.add(fn);
    return () => presenceListeners.delete(fn);
  }

  function setupShareButton(workId, buttonId, onlineId) {
    const btn = document.getElementById(buttonId);
    if (!btn) return;
    btn.onclick = () => {
      if (!workId) {
        showToast("Сначала сохраните работу в облако — потом можно приглашать соавторов");
        return;
      }
      openShareModal(workId);
    };
    const onlineEl = onlineId ? document.getElementById(onlineId) : null;
    const update = (payload) => {
      const onlineCount = payload && payload.workId === workId ? payload.clients.length : 0;
      if (onlineEl) onlineEl.textContent = onlineCount > 1 ? String(onlineCount) : "";
    };
    onPresenceChange(update);
    update(null);
  }

  /* === Окно «Соавторы» === */
  function closeShareModal() {
    document.getElementById("scs-collab-backdrop")?.remove();
  }

  function ensureBackdrop() {
    let bd = document.getElementById("scs-collab-backdrop");
    if (bd) bd.remove();
    bd = document.createElement("div");
    bd.id = "scs-collab-backdrop";
    bd.className = "scs-collab-backdrop";
    bd.innerHTML = `<div class="scs-collab-modal" id="scs-collab-modal"></div>`;
    bd.addEventListener("mousedown", (e) => { if (e.target === bd) closeShareModal(); });
    document.body.appendChild(bd);
    return bd.querySelector("#scs-collab-modal");
  }

  function renderShareModal(workId, data, notice) {
    const modal = document.getElementById("scs-collab-modal");
    if (!modal) return;
    const me = (global.SCSApi && global.SCSApi.getCachedUser && global.SCSApi.getCachedUser()) || {};
    const isOwner = data.accessRole === "owner";
    const onlineIds = new Set(state.workId === workId ? state.clients.map(c => c.id) : []);
    const owner = data.owner || {};
    const collabs = Array.isArray(data.collaborators) ? data.collaborators : [];
    const invites = Array.isArray(data.invites) ? data.invites : [];

    const personRow = (p, meta, rightHtml) => `
      <div class="scs-collab-row">
        <div class="scs-collab-avatar">${esc(getInitials(p.name))}</div>
        <div class="scs-collab-row-main">
          <div class="scs-collab-row-name">${esc(p.name || "Пользователь")}</div>
          <div class="scs-collab-row-meta">
            ${onlineIds.has(p.id) ? '<span class="scs-collab-online"></span>' : ""}
            ${p.username ? "@" + esc(p.username) + " · " : ""}${esc(meta)}
          </div>
        </div>
        ${rightHtml || ""}
      </div>
    `;

    modal.innerHTML = `
      <div class="scs-collab-head">
        <div>
          <h2 class="scs-collab-title">Соавторы</h2>
          <div class="scs-collab-subtitle">
            Пригласите пользователя по email. Приняв приглашение, он сможет редактировать работу вместе с вами в реальном времени.
            Работа должна быть сохранена как черновик в облаке — если она ещё не сохранена, она сохранится автоматически при первом открытии этого окна.
          </div>
        </div>
        <button type="button" class="scs-collab-close" id="scs-collab-close" aria-label="Закрыть">&times;</button>
      </div>

      <div class="scs-collab-section-title">Владелец</div>
      <div class="scs-collab-list">
        ${personRow(owner, "владелец", '<span class="scs-collab-badge">Владелец</span>')}
      </div>

      <div class="scs-collab-section-title">Соавторы (${collabs.length})</div>
      <div class="scs-collab-list scs-collab-list">
        ${collabs.length ? collabs.map(c => personRow(c, "редактирует", (isOwner || c.id === me.id)
          ? `<button type="button" class="scs-collab-btn danger" data-remove-collab="${esc(c.id)}">${c.id === me.id ? "Покинуть" : "Убрать"}</button>`
          : "")).join("") : '<div class="scs-collab-empty">Пока никого. Пригласите первого соавтора.</div>'}
      </div>

      ${isOwner ? `
        <div class="scs-collab-section-title">Пригласить</div>
        <form class="scs-collab-form" id="scs-collab-invite-form" novalidate>
          <input type="email" class="scs-collab-input" id="scs-collab-invite-input" maxlength="160"
                 placeholder="Email пользователя" autocomplete="off" />
          <button type="submit" class="scs-collab-btn primary" id="scs-collab-invite-submit">Пригласить</button>
        </form>
        <div class="scs-collab-hint">Пользователь увидит приглашение в разделе «Совместная работа» на главной странице.</div>
        ${invites.length ? `
          <div class="scs-collab-section-title">Ожидают ответа (${invites.length})</div>
          <div class="scs-collab-list">
            ${invites.map(inv => personRow(inv.to || {}, "приглашён", '<span class="scs-collab-badge pending">Ожидает</span>')).join("")}
          </div>
        ` : ""}
      ` : ""}

      <div class="scs-collab-message ${notice && notice.type ? notice.type : ""}" id="scs-collab-message">${notice ? esc(notice.text) : ""}</div>
    `;

    modal.querySelector("#scs-collab-close")?.addEventListener("click", closeShareModal);

    modal.querySelectorAll("[data-remove-collab]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const uid = btn.dataset.removeCollab;
        const leaving = uid === me.id;
        if (!confirm(leaving ? "Покинуть совместную работу?" : "Убрать соавтора из работы?")) return;
        btn.disabled = true;
        try {
          await global.SCSApi.removeCollaborator(workId, uid);
          if (leaving) {
            closeShareModal();
            showToast("Вы покинули работу");
            const leaveUrl = /\/presentations\/|\/simulations\//.test(global.location.pathname)
              ? "../index.html#shared"
              : "index.html#shared";
            global.location.href = leaveUrl;
            return;
          }
          await refreshShareModal(workId, { text: "Соавтор удалён", type: "ok" });
        } catch (err) {
          renderShareModal(workId, data, { text: (err && err.message) || "Не удалось удалить соавтора", type: "error" });
        }
      });
    });

    const form = modal.querySelector("#scs-collab-invite-form");
    if (form) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const input = modal.querySelector("#scs-collab-invite-input");
        const btn = modal.querySelector("#scs-collab-invite-submit");
        const query = (input?.value || "").trim();
        const msgEl = modal.querySelector("#scs-collab-message");
        const setMsg = (text, type) => {
          if (!msgEl) return;
          msgEl.textContent = text;
          msgEl.className = "scs-collab-message " + (type || "");
        };
        if (!query || query.indexOf("@") < 1) { setMsg("Введите email пользователя", "error"); return; }
        btn.disabled = true;
        setMsg("Отправляем приглашение...", "");
        try {
          const inv = await global.SCSApi.inviteToWork(workId, query, "editor");
          await refreshShareModal(workId, {
            text: `Приглашение отправлено: ${(inv && inv.to && (inv.to.name || inv.to.username)) || query}`,
            type: "ok"
          });
        } catch (err) {
          btn.disabled = false;
          setMsg((err && err.message) || "Не удалось отправить приглашение", "error");
        }
      });
    }
  }

  async function refreshShareModal(workId, notice) {
    try {
      const data = await global.SCSApi.listCollaborators(workId);
      renderShareModal(workId, data, notice);
    } catch (err) {
      showToast((err && err.message) || "Не удалось загрузить список соавторов");
    }
  }

  async function openShareModal(workId, opts) {
    if (!workId) {
      showToast("Сначала сохраните работу в облако");
      return;
    }
    if (!global.SCSApi || !global.SCSApi.isLoggedIn()) {
      showToast("Войдите в аккаунт");
      return;
    }
    ensureBackdrop();
    const modal = document.getElementById("scs-collab-modal");
    if (modal) {
      modal.innerHTML = `<div class="scs-collab-head"><h2 class="scs-collab-title">Соавторы</h2>
        <button type="button" class="scs-collab-close" id="scs-collab-close">&times;</button></div>
        <div class="scs-collab-empty">Загрузка...</div>`;
      modal.querySelector("#scs-collab-close")?.addEventListener("click", closeShareModal);
    }
    try {
      const data = await global.SCSApi.listCollaborators(workId);
      renderShareModal(workId, data, null);
      const onKey = (e) => {
        if (e.key === "Escape") {
          closeShareModal();
          document.removeEventListener("keydown", onKey);
        }
      };
      document.addEventListener("keydown", onKey);
      if (opts && typeof opts.onLoaded === "function") opts.onLoaded(data);
    } catch (err) {
      closeShareModal();
      showToast((err && err.message) || "Не удалось открыть окно соавторов");
    }
  }

  global.SCSCollab = {
    connect,
    disconnect,
    notifyLocalChange,
    isActive,
    isConnected,
    getWorkId,
    getClients,
    getYou,
    getAccessRole,
    getStatus,
    onPresenceChange,
    setupShareButton,
    openShareModal,
    closeShareModal,
    showToast
  };
})(window);
