/* SCS Presentations — вкладка «Текст → Презентация»: полный editor.html слева и slides.html справа без панелей AI и пресетов */
(function () {
  "use strict";

  let currentView = "split";
  let textFrameReady = false;
  let slidesFrameReady = false;
  let pendingSlidesText = null;
  let pendingFromSplit = false;
  let lastTextSelection = "";
  let toastTimer = null;

  const DEFAULT_HINT = "Слева — полный текстовый редактор, справа — полный редактор презентаций (без панелей AI и пресетов). Выделите текст слева и нажмите «Из текста в презентацию» или Ctrl+Enter.";

  function $(id) { return document.getElementById(id); }

  function showToast(msg) {
    const el = $("tts-toast");
    if (!el) return;
    el.textContent = String(msg || "");
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3000);
  }

  function updateHint() {
    const hint = $("tts-hint");
    if (!hint) return;
    if (lastTextSelection && lastTextSelection.trim()) {
      hint.textContent = `Выделено символов: ${lastTextSelection.trim().length} — нажмите «Из текста в презентацию» или Ctrl+Enter`;
    } else {
      hint.textContent = DEFAULT_HINT;
    }
  }

  /* === Скрытие/показ панелей AI и пресетов внутри встроенных редакторов === */
  function getEmbedStyle(doc, cssText) {
    let style = doc.getElementById("tts-embed-panels-style");
    if (!style) {
      style = doc.createElement("style");
      style.id = "tts-embed-panels-style";
      style.textContent = cssText;
      doc.head.appendChild(style);
    }
    return style;
  }

  function configureTextFramePanels(hide) {
    const frame = $("tts-text-frame");
    let doc;
    try { doc = frame && frame.contentDocument; } catch { return; }
    if (!doc || !doc.head) return;
    try {
      const style = getEmbedStyle(doc, "#ai-sidebar, #presets-sidebar, #toggle-ai-eye-btn, #toggle-presets-eye-btn { display: none !important; }");
      style.disabled = !hide;

      const layout = doc.getElementById("editor-layout");
      if (layout) {
        layout.classList.toggle("hide-ai", hide);
        layout.classList.toggle("hide-presets", hide);
      }
      const ai = doc.getElementById("ai-sidebar");
      const pr = doc.getElementById("presets-sidebar");
      if (ai) ai.classList.toggle("hidden", hide);
      if (pr) pr.classList.toggle("hidden", hide);
    } catch {}
  }

  function configureSlidesFramePanels(hide) {
    const frame = $("tts-slides-frame");
    let doc;
    try { doc = frame && frame.contentDocument; } catch { return; }
    if (!doc || !doc.head) return;
    try {
      const style = getEmbedStyle(doc, "#ai-sidebar, #presets-sidebar, #toggle-ai-btn, #toggle-presets-btn { display: none !important; }");
      style.disabled = !hide;
      if (hide) {
        doc.getElementById("ai-sidebar")?.classList.add("hidden");
        doc.getElementById("presets-sidebar")?.classList.add("hidden");
      }
    } catch {}
  }

  function applyPanelVisibility() {
    const hide = currentView === "split";
    configureTextFramePanels(hide);
    configureSlidesFramePanels(hide);
  }

  /* === Выделение текста в редакторе слева === */
  function bindTextFrameSelection() {
    const frame = $("tts-text-frame");
    if (!frame) return;
    let win;
    try { win = frame.contentWindow; } catch { return; }
    if (!win || !win.document) return;
    const update = () => {
      try {
        const sel = win.getSelection();
        const text = sel ? sel.toString() : "";
        if (text && text.trim()) {
          lastTextSelection = text;
        } else {
          // Выделение могло сброситься после клика по кнопке — сохраняем последнее непустое до использования
        }
        updateHint();
      } catch {}
    };
    try {
      win.document.addEventListener("selectionchange", update);
      win.document.addEventListener("mouseup", update);
      win.document.addEventListener("keyup", update);
    } catch {}
  }

  function getSelectedTextFromTextFrame() {
    let text = "";
    try {
      const win = $("tts-text-frame")?.contentWindow;
      const sel = win ? win.getSelection() : null;
      if (sel) text = sel.toString();
    } catch {}
    if (!text || !text.trim()) text = lastTextSelection || "";
    return text.trim();
  }

  /* === Передача текста в редактор презентаций === */
  function deliverToSlidesFrame(text) {
    const frame = $("tts-slides-frame");
    if (!slidesFrameReady || !frame || !frame.contentWindow) {
      pendingSlidesText = text;
      pendingFromSplit = true;
      showToast("Редактор презентаций ещё загружается — текст добавится автоматически");
      return;
    }
    pendingSlidesText = null;
    pendingFromSplit = false;
    try {
      frame.contentWindow.postMessage({ type: "scs-tts-add-slide", text: String(text || "") }, window.location.origin);
      showToast("Выделенный текст добавлен новым блоком на слайд");
    } catch {
      showToast("Не удалось передать текст в презентацию");
    }
  }

  function ensurePendingDelivered() {
    if (!pendingSlidesText || !slidesFrameReady) return;
    const text = pendingSlidesText;
    const fromSplit = pendingFromSplit;
    pendingSlidesText = null;
    pendingFromSplit = false;
    setTimeout(() => {
      if (!fromSplit) setConverterView("slides");
      try {
        $("tts-slides-frame")?.contentWindow?.postMessage({ type: "scs-tts-add-slide", text: String(text || "") }, window.location.origin);
        showToast("Выделенный текст добавлен новым блоком на слайд");
      } catch {
        showToast("Не удалось передать текст в презентацию");
      }
    }, 450);
  }

  /* === Кнопки конвертации === */
  function convertSelectedTextToSlidesSplit() {
    const text = getSelectedTextFromTextFrame();
    if (!text) {
      showToast("Выделите текст в документе слева и нажмите «Из текста в презентацию»");
      return;
    }
    lastTextSelection = "";
    updateHint();
    pendingFromSplit = true;
    deliverToSlidesFrame(text);
  }

  function sendSelectedTextToPresentation() {
    const text = getSelectedTextFromTextFrame();
    if (!text) {
      showToast("Выделите текст в редакторе (в документе) и нажмите «→ В презентацию»");
      return;
    }
    lastTextSelection = "";
    updateHint();
    pendingFromSplit = false;
    pendingSlidesText = text;
    setConverterView("slides");
    ensurePendingDelivered();
  }

  /* === Виды: разделённое окно / только текст / только презентация === */
  function setConverterView(view) {
    const allowed = ["split", "text", "slides"];
    if (!allowed.includes(view)) view = "split";
    currentView = view;
    const split = $("tts-split");
    if (split) split.dataset.view = view;

    $("tts-split-toolbar")?.classList.toggle("hidden", view !== "split");
    $("tts-start-text")?.classList.toggle("active", view === "text");
    $("tts-start-slides")?.classList.toggle("active", view === "slides");
    $("tts-send-to-slides")?.classList.toggle("hidden", view !== "text");
    $("tts-back-to-split")?.classList.toggle("hidden", view === "split");

    applyPanelVisibility();

    if (view === "text") {
      setTimeout(() => {
        try { $("tts-text-frame")?.contentWindow?.focus(); } catch {}
      }, 80);
    }
  }

  /* === Загрузка встроенных редакторов === */
  function loadIframes() {
    const textFrame = $("tts-text-frame");
    const slidesFrame = $("tts-slides-frame");

    if (textFrame) {
      textFrame.addEventListener("load", () => {
        if (textFrame.contentWindow && textFrame.contentWindow.location.href.indexOf("editor.html") >= 0) {
          textFrameReady = true;
          bindTextFrameSelection();
          applyPanelVisibility();
          setTimeout(bindTextFrameSelection, 500);
          setTimeout(applyPanelVisibility, 500);
        }
      });
      textFrame.src = "../editor.html";
    }

    if (slidesFrame) {
      slidesFrame.addEventListener("load", () => {
        if (slidesFrame.contentWindow && slidesFrame.contentWindow.location.href.indexOf("slides.html") >= 0) {
          slidesFrameReady = true;
          applyPanelVisibility();
          setTimeout(applyPanelVisibility, 600);
          ensurePendingDelivered();
        }
      });
      slidesFrame.src = "slides.html";
    }
  }

  /* === Изменение ширины панелей в разделённом окне === */
  function initSplitDivider() {
    const divider = $("tts-divider");
    const split = $("tts-split");
    const textPane = $("tts-pane-text");
    if (!divider || !split || !textPane) return;

    divider.addEventListener("pointerdown", (e) => {
      if (split.dataset.view !== "split") return;
      e.preventDefault();
      const rect = split.getBoundingClientRect();
      try { divider.setPointerCapture?.(e.pointerId); } catch {}
      const move = (ev) => {
        const min = 280;
        const max = Math.max(min, rect.width - 320);
        const width = Math.max(min, Math.min(max, ev.clientX - rect.left));
        split.style.setProperty("--tts-split-left", Math.round(width) + "px");
      };
      const up = (ev) => {
        divider.removeEventListener("pointermove", move);
        divider.removeEventListener("pointerup", up);
        try { divider.releasePointerCapture?.(ev.pointerId); } catch {}
      };
      divider.addEventListener("pointermove", move);
      divider.addEventListener("pointerup", up);
    });
  }

  /* === Плавающие окна: AI и пресеты формул === */
  const FLOAT_IDS = { ai: "tts-float-ai", presets: "tts-float-presets" };
  const FLOAT_BUTTONS = { ai: "tts-toggle-ai", presets: "tts-toggle-presets" };
  const PRESETS_KEY = "scs-editor-presets-v1";
  const EXAMPLE_FORMULAS = [
    { latex: "\\frac{a}{b}" },
    { latex: "\\sqrt{x}" },
    { latex: "x^{2} + y^{2} = z^{2}" },
    { latex: "\\int_{a}^{b} f(x)\\,dx" },
    { latex: "\\sum_{i=1}^{n} x_i" },
    { latex: "e^{i\\pi} + 1 = 0" }
  ];
  let aiHistory = [];
  let aiBusy = false;

  function escHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function clampFloatWindow(win) {
    if (!win) return;
    const rect = win.getBoundingClientRect();
    const maxLeft = Math.max(0, window.innerWidth - 60);
    const maxTop = Math.max(0, window.innerHeight - 42);
    let left = parseFloat(win.style.left);
    let top = parseFloat(win.style.top);
    if (!Number.isFinite(left)) left = Math.max(8, window.innerWidth - rect.width - 24);
    if (!Number.isFinite(top)) top = 110;
    win.style.left = Math.max(0, Math.min(maxLeft, left)) + "px";
    win.style.top = Math.max(0, Math.min(maxTop, top)) + "px";
  }

  function positionFloatWindow(name, win) {
    if (win.style.left && win.style.top) return;
    if (name === "ai") {
      win.style.left = Math.max(8, window.innerWidth - 400) + "px";
      win.style.top = "120px";
    } else {
      win.style.left = "24px";
      win.style.top = "130px";
    }
  }

  function toggleFloatWindow(name) {
    const win = $(FLOAT_IDS[name]);
    const btn = $(FLOAT_BUTTONS[name]);
    if (!win) return;
    const opening = win.classList.contains("hidden");
    if (opening) {
      positionFloatWindow(name, win);
      win.classList.remove("hidden");
      clampFloatWindow(win);
      if (name === "presets") renderPresets();
      if (name === "ai") setTimeout(() => $("tts-ai-input")?.focus(), 0);
    } else {
      win.classList.add("hidden");
    }
    if (btn) btn.classList.toggle("active", opening);
  }

  function initFloatWindowInteractions() {
    document.querySelectorAll(".tts-float-window").forEach(win => {
      const handle = win.querySelector("[data-drag-handle]");
      if (handle) {
        handle.addEventListener("pointerdown", (e) => {
          if (e.target.closest("button")) return;
          e.preventDefault();
          const rect = win.getBoundingClientRect();
          const startX = e.clientX, startY = e.clientY;
          const startLeft = rect.left, startTop = rect.top;
          try { handle.setPointerCapture?.(e.pointerId); } catch {}
          const move = (ev) => {
            const maxLeft = Math.max(0, window.innerWidth - 60);
            const maxTop = Math.max(0, window.innerHeight - 42);
            win.style.left = Math.max(0, Math.min(maxLeft, startLeft + (ev.clientX - startX))) + "px";
            win.style.top = Math.max(0, Math.min(maxTop, startTop + (ev.clientY - startY))) + "px";
          };
          const up = (ev) => {
            handle.removeEventListener("pointermove", move);
            handle.removeEventListener("pointerup", up);
            try { handle.releasePointerCapture?.(ev.pointerId); } catch {}
          };
          handle.addEventListener("pointermove", move);
          handle.addEventListener("pointerup", up);
        });
      }
      const resize = win.querySelector("[data-resize-handle]");
      if (resize) {
        resize.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const rect = win.getBoundingClientRect();
          const startX = e.clientX, startY = e.clientY;
          const startW = rect.width, startH = rect.height;
          try { resize.setPointerCapture?.(e.pointerId); } catch {}
          const move = (ev) => {
            const maxW = Math.max(280, window.innerWidth - rect.left - 8);
            const maxH = Math.max(220, window.innerHeight - rect.top - 8);
            const width = Math.max(280, Math.min(maxW, startW + (ev.clientX - startX)));
            const height = Math.max(220, Math.min(maxH, startH + (ev.clientY - startY)));
            win.style.width = Math.round(width) + "px";
            win.style.height = Math.round(height) + "px";
          };
          const up = (ev) => {
            resize.removeEventListener("pointermove", move);
            resize.removeEventListener("pointerup", up);
            try { resize.releasePointerCapture?.(ev.pointerId); } catch {}
          };
          resize.addEventListener("pointermove", move);
          resize.addEventListener("pointerup", up);
        });
      }
    });
  }

  /* === Отправка сообщений во встроенные редакторы с ожиданием загрузки === */
  function postToFrameWhenReady(kind, message) {
    const frame = kind === "text" ? $("tts-text-frame") : $("tts-slides-frame");
    const isReady = () => (kind === "text" ? textFrameReady : slidesFrameReady);
    const trySend = () => {
      if (!frame || !frame.contentWindow || !isReady()) return false;
      try {
        frame.contentWindow.postMessage(message, window.location.origin);
        return true;
      } catch {
        return false;
      }
    };
    if (trySend()) return Promise.resolve(true);
    return new Promise(resolve => {
      let attempts = 0;
      const timer = setInterval(() => {
        attempts++;
        if (trySend()) {
          clearInterval(timer);
          resolve(true);
        } else if (attempts >= 60) {
          clearInterval(timer);
          resolve(false);
        }
      }, 250);
    });
  }

  /* === AI-ассистент === */
  function renderAiMessages() {
    const box = $("tts-ai-messages");
    if (!box) return;
    if (!aiHistory.length) {
      box.innerHTML = `<div class="tts-ai-empty">Спросите AI: «Сократи этот текст», «Придумай заголовок», «Разбей на тезисы» и т.п.</div>`;
      return;
    }
    box.innerHTML = aiHistory.map((m, idx) => {
      if (m.role === "user") {
        return `<div class="tts-ai-msg user">${escHtml(m.text)}</div>`;
      }
      return `
        <div class="tts-ai-msg" data-ai-msg="${idx}">${escHtml(m.text)}
          <div class="tts-ai-msg-actions">
            <button type="button" data-ai-copy="${idx}">Копировать</button>
            <button type="button" data-ai-to-slide="${idx}">→ На слайд</button>
          </div>
        </div>`;
    }).join("");

    box.querySelectorAll("[data-ai-copy]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const msg = aiHistory[Number(btn.dataset.aiCopy)];
        if (!msg) return;
        try { await navigator.clipboard.writeText(msg.text); showToast("Ответ AI скопирован"); }
        catch { showToast("Не удалось скопировать"); }
      });
    });
    box.querySelectorAll("[data-ai-to-slide]").forEach(btn => {
      btn.addEventListener("click", () => {
        const msg = aiHistory[Number(btn.dataset.aiToSlide)];
        if (!msg || !msg.text) return;
        pendingFromSplit = true;
        deliverToSlidesFrame(msg.text);
      });
    });
    box.scrollTop = box.scrollHeight;
  }

  function getAiContext() {
    const parts = [];
    try {
      const win = $("tts-text-frame")?.contentWindow;
      const doc = $("tts-text-frame")?.contentDocument;
      const selected = win ? (win.getSelection()?.toString() || "").trim() : "";
      if (selected) parts.push("Выделенный фрагмент текста:\n" + selected);
      if (doc) {
        const text = Array.from(doc.querySelectorAll(".word-sheet")).map(p => p.innerText || "").join("\n").trim();
        if (text) parts.push("Текстовый документ:\n" + text);
      }
    } catch {}
    try {
      const swin = $("tts-slides-frame")?.contentWindow;
      const st = swin && swin.SCSSlidesCore && swin.SCSSlidesCore.getState ? swin.SCSSlidesCore.getState() : null;
      if (st && st.deck && Array.isArray(st.deck.slides)) {
        const slidesText = st.deck.slides.map((sl, i) => {
          const texts = (sl.elements || []).filter(e => e.type === "text").map(e => (e.data && e.data.text) || "").filter(Boolean);
          return `Слайд ${i + 1}: ${texts.join(" ")}`;
        }).filter(Boolean).join("\n");
        if (slidesText.trim()) parts.push("Презентация:\n" + slidesText);
      }
    } catch {}
    return parts.join("\n\n").slice(0, 18000);
  }

  function initAi() {
    const form = $("tts-ai-form");
    const input = $("tts-ai-input");
    if (!form || !input) return;

    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        form.requestSubmit();
      }
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const message = input.value.trim();
      if (!message || aiBusy) return;
      if (!window.SCSAiChat || typeof window.SCSAiChat.ask !== "function") {
        showToast("Модуль AI-чата не подключён");
        return;
      }
      aiBusy = true;
      const sendBtn = $("tts-ai-send");
      if (sendBtn) sendBtn.disabled = true;
      const historyForRequest = aiHistory.map(m => ({ role: m.role === "assistant" ? "assistant" : "user", text: m.text }));
      aiHistory.push({ role: "user", text: message });
      input.value = "";
      renderAiMessages();
      try {
        const reply = await window.SCSAiChat.ask({ message, context: getAiContext(), history: historyForRequest });
        aiHistory.push({ role: "assistant", text: String(reply || "").trim() || "(пустой ответ)" });
        renderAiMessages();
      } catch (err) {
        const box = $("tts-ai-messages");
        if (box) {
          const errEl = document.createElement("div");
          errEl.className = "tts-ai-msg error";
          errEl.textContent = (err && err.message) || "Не удалось получить ответ AI";
          box.appendChild(errEl);
          box.scrollTop = box.scrollHeight;
        }
      } finally {
        aiBusy = false;
        if (sendBtn) sendBtn.disabled = false;
      }
    });
  }

  /* === Пресеты формул === */
  function loadPresetGroups() {
    let presets = [];
    try {
      const raw = JSON.parse(localStorage.getItem(PRESETS_KEY) || "[]");
      if (Array.isArray(raw)) presets = raw;
    } catch {}
    const groups = [];
    presets.forEach(p => {
      if (!p || typeof p !== "object") return;
      const formulas = Array.isArray(p.formulas)
        ? p.formulas.map(f => (f && typeof f.latex === "string" ? f.latex.trim() : "")).filter(Boolean)
        : [];
      if (formulas.length) groups.push({ name: p.name || "Пресет", formulas: formulas.map(latex => ({ latex })) });
    });
    return groups;
  }

  function renderPresets() {
    const body = $("tts-presets-body");
    if (!body) return;
    let groups = loadPresetGroups();
    let heading = "";
    if (!groups.length) {
      groups = [{ name: "Примеры формул", formulas: EXAMPLE_FORMULAS }];
      heading = `<div class="tts-preset-empty">Свои пресеты из редактора документов появятся здесь. Пока доступны примеры — выберите, куда вставить формулу.</div>`;
    } else {
      heading = `<div class="tts-preset-empty">Выберите, куда вставить формулу: в текстовый документ, в презентацию или и туда, и туда.</div>`;
    }
    body.innerHTML = heading + groups.map(g => `
      <div class="tts-preset-group">
        <div class="tts-preset-name">${escHtml(g.name)}</div>
        ${g.formulas.map(f => {
          const preview = window.SCSLatex && typeof window.SCSLatex.renderToString === "function"
            ? window.SCSLatex.renderToString(f.latex, false, false)
            : escHtml(f.latex);
          return `
            <div class="tts-preset-item">
              <div class="tts-preset-preview">${preview}</div>
              <code class="tts-preset-code">${escHtml(f.latex)}</code>
              <div class="tts-preset-actions">
                <button type="button" data-preset-latex="${escHtml(f.latex)}" data-preset-target="text" title="Вставить формулу в текстовый документ слева">В текст</button>
                <button type="button" data-preset-latex="${escHtml(f.latex)}" data-preset-target="slides" title="Добавить формулу на текущий слайд справа">На слайд</button>
                <button type="button" class="primary" data-preset-latex="${escHtml(f.latex)}" data-preset-target="both" title="Вставить формулу и в текст, и на слайд">И туда, и туда</button>
              </div>
            </div>`;
        }).join("")}
      </div>
    `).join("");

    body.querySelectorAll("[data-preset-latex]").forEach(btn => {
      btn.addEventListener("click", () => {
        insertPresetFormula(btn.dataset.presetLatex, btn.dataset.presetTarget);
      });
    });
  }

  function insertPresetFormula(latex, target) {
    const value = String(latex || "").trim();
    if (!value) return;
    const tasks = [];
    const msg = { type: "scs-tts-insert-latex", latex: value };
    if (target === "text" || target === "both") tasks.push(postToFrameWhenReady("text", msg));
    if (target === "slides" || target === "both") tasks.push(postToFrameWhenReady("slides", msg));
    Promise.all(tasks).then(results => {
      if (!results.length || !results.every(Boolean)) {
        showToast("Не удалось вставить формулу: редактор ещё загружается");
        return;
      }
      showToast(
        target === "both" ? "Формула вставлена в текст и добавлена на слайд"
          : (target === "text" ? "Формула вставлена в текстовый документ" : "Формула добавлена на слайд")
      );
    });
  }

  window.toggleFloatWindow = toggleFloatWindow;
  window.convertSelectedTextToSlidesSplit = convertSelectedTextToSlidesSplit;
  window.sendSelectedTextToPresentation = sendSelectedTextToPresentation;
  window.setConverterView = setConverterView;

  function init() {
    try { document.body.classList.toggle("light", localStorage.getItem("scs-theme") === "light"); } catch {}
    initSplitDivider();
    initFloatWindowInteractions();
    initAi();
    renderPresets();
    setConverterView("split");
    updateHint();
    loadIframes();

    window.addEventListener("resize", () => {
      document.querySelectorAll(".tts-float-window:not(.hidden)").forEach(clampFloatWindow);
    });

    // Ctrl+Enter в родительском окне (когда фокус на кнопке/вкладке) — добавить выделенный текст блоком на слайд
    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        if (e.target && e.target.closest && e.target.closest(".tts-topbar")) {
          e.preventDefault();
          if (currentView === "split") convertSelectedTextToSlidesSplit();
          else if (currentView === "text") sendSelectedTextToPresentation();
        }
      }
    });

    // На будущее: если редактор презентаций сообщает, что слайд добавлен
    window.addEventListener("message", (e) => {
      if (e.origin !== window.location.origin) return;
      if (e.data && e.data.type === "scs-tts-slide-added" && e.data.ok === false) {
        showToast("Не удалось добавить блок с текстом на слайд");
      }
    });
  }

  if (!(window.SCSApi && window.SCSApi.isLoggedIn())) {
    const next = encodeURIComponent("presentations/text-to-slides.html" + (window.location.search || ""));
    window.location.replace("../index.html?next=" + next);
    return;
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
