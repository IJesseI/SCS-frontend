/* SCS Presentations — Текст → Презентация: выделенный текст превращается в блоки слайдов */
(function () {
  "use strict";

  const STATE_KEY = "scs-text-to-slides-v1";
  const PRESETS_KEY = "scs-editor-presets-v1";
  const PRESET_FOLDERS_KEY = "scs-preset-folders-v1";

  let slides = [];
  let savedText = "";
  let aiHistory = [];
  let aiBusy = false;
  let splitWidthPx = null;
  let toastTimer = null;

  const EXAMPLE_FORMULAS = [
    { latex: "\\frac{a}{b}" },
    { latex: "\\sqrt{x}" },
    { latex: "x^{2} + y^{2} = z^{2}" },
    { latex: "\\int_{a}^{b} f(x)\\,dx" },
    { latex: "\\sum_{i=1}^{n} x_i" },
    { latex: "e^{i\\pi} + 1 = 0" }
  ];

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function showToast(msg) {
    const el = $("tts-toast");
    if (!el) return;
    el.textContent = String(msg || "");
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function loadState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STATE_KEY) || "null");
      if (raw && typeof raw === "object") {
        savedText = typeof raw.text === "string" ? raw.text : "";
        slides = Array.isArray(raw.slides)
          ? raw.slides.filter(s => s && typeof s === "object" && typeof s.text === "string")
              .map(s => ({ id: s.id || makeSlideId(), text: s.text }))
          : [];
      }
    } catch {}
  }

  function saveState() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({ text: ($("tts-text") && $("tts-text").value) || "", slides, savedAt: Date.now() }));
    } catch {}
  }

  function makeSlideId() {
    return "slide_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function updateStats() {
    const ta = $("tts-text");
    const text = ta ? ta.value : "";
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const stats = $("tts-text-stats");
    if (stats) stats.textContent = `Слов: ${words} · Символов: ${text.length}`;
    const count = $("tts-slide-count");
    if (count) count.textContent = `Слайдов: ${slides.length}`;
  }

  function updateSelectionHint() {
    const ta = $("tts-text");
    const hint = $("tts-hint");
    if (!ta || !hint) return;
    const len = Math.max(0, (ta.selectionEnd || 0) - (ta.selectionStart || 0));
    if (len > 0) {
      hint.textContent = `Выделено символов: ${len} — нажмите «Из текста в презентацию» или Ctrl+Enter`;
    } else {
      hint.textContent = "Выделите текст слева и нажмите «Из текста в презентацию»";
    }
  }

  function getSelectedText() {
    const ta = $("tts-text");
    if (!ta) return "";
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    return ta.value.slice(start, end).trim();
  }

  /* === Слайды === */
  function renderSlides() {
    const canvas = $("tts-slides-canvas");
    if (!canvas) return;
    updateStats();

    if (!slides.length) {
      canvas.innerHTML = `
        <div class="tts-slides-empty">
          <b>Презентация пока пуста</b>
          Выделите фрагмент текста в поле слева и нажмите «Из текста в презентацию» — на этом месте появится блок (слайд) с выделенным текстом.
        </div>`;
      return;
    }

    canvas.innerHTML = slides.map((s, i) => `
      <article class="tts-slide-card" data-slide-id="${esc(s.id)}">
        <div class="tts-slide-deco"></div>
        <div class="tts-slide-top">
          <span class="tts-slide-num">Слайд ${i + 1}</span>
          <button type="button" class="tts-slide-del" data-del-slide="${esc(s.id)}" title="Удалить слайд" aria-label="Удалить слайд">&times;</button>
        </div>
        <div class="tts-slide-text" contenteditable="true" spellcheck="false" data-slide-text="${esc(s.id)}">${esc(s.text)}</div>
      </article>
    `).join("");

    canvas.querySelectorAll("[data-del-slide]").forEach(btn => {
      btn.addEventListener("click", () => removeSlide(btn.dataset.delSlide));
    });
    canvas.querySelectorAll("[data-slide-text]").forEach(el => {
      el.addEventListener("input", () => {
        const slide = slides.find(s => s.id === el.dataset.slideText);
        if (slide) {
          slide.text = el.innerText.replace(/\u00a0/g, " ");
          saveState();
        }
      });
      el.addEventListener("blur", () => {
        const slide = slides.find(s => s.id === el.dataset.slideText);
        if (slide) {
          slide.text = el.innerText.trim();
          saveState();
        }
      });
    });
  }

  function removeSlide(id) {
    slides = slides.filter(s => s.id !== id);
    saveState();
    renderSlides();
    showToast("Слайд удалён");
  }

  function convertSelectedTextToSlide(customText) {
    const ta = $("tts-text");
    let text = "";
    if (typeof customText === "string") {
      text = customText.trim();
    } else if (ta) {
      text = getSelectedText();
    }

    if (!text) {
      showToast("Сначала выделите текст в поле слева");
      if (ta) ta.focus();
      return;
    }

    slides.push({ id: makeSlideId(), text });
    saveState();
    renderSlides();

    const mode = $("tts-workspace")?.dataset.mode || "split";
    showToast(mode === "text"
      ? "Блок добавлен в презентацию — откройте «Только презентация», чтобы увидеть его"
      : "Блок с выделенным текстом добавлен в презентацию");

    requestAnimationFrame(() => {
      const canvas = $("tts-slides-canvas");
      if (canvas) canvas.scrollTop = canvas.scrollHeight;
    });
  }

  /* === Режимы работы === */
  function setConverterMode(mode) {
    const allowed = ["split", "text", "slides"];
    if (!allowed.includes(mode)) mode = "split";
    const workspace = $("tts-workspace");
    if (!workspace) return;
    workspace.dataset.mode = mode;
    document.querySelectorAll(".view-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.mode === mode);
    });
    const textPane = $("tts-text-pane");
    if (textPane) {
      if (mode === "split" && splitWidthPx) {
        textPane.style.flex = `0 0 ${splitWidthPx}px`;
      } else if (mode !== "split") {
        textPane.style.flex = "";
      }
    }
    if (mode === "text") {
      const ta = $("tts-text");
      if (ta) setTimeout(() => ta.focus(), 0);
    }
    saveState();
  }

  /* === Изменение ширины панелей === */
  function initMainResizer() {
    const resizer = $("tts-main-resizer");
    const workspace = $("tts-workspace");
    const textPane = $("tts-text-pane");
    if (!resizer || !workspace || !textPane) return;

    resizer.addEventListener("pointerdown", (e) => {
      if (workspace.dataset.mode !== "split") return;
      e.preventDefault();
      const rect = workspace.getBoundingClientRect();
      resizer.setPointerCapture?.(e.pointerId);
      const move = (ev) => {
        const min = 240;
        const max = Math.max(min, rect.width - 320);
        const width = Math.max(min, Math.min(max, ev.clientX - rect.left));
        splitWidthPx = Math.round(width);
        textPane.style.flex = `0 0 ${splitWidthPx}px`;
      };
      const up = (ev) => {
        resizer.removeEventListener("pointermove", move);
        resizer.removeEventListener("pointerup", up);
        try { resizer.releasePointerCapture?.(ev.pointerId); } catch {}
      };
      resizer.addEventListener("pointermove", move);
      resizer.addEventListener("pointerup", up);
    });
  }

  /* === Плавающие окна === */
  const FLOAT_IDS = { ai: "tts-float-ai", presets: "tts-float-presets" };
  const FLOAT_BUTTONS = { ai: "tts-toggle-ai", presets: "tts-toggle-presets" };

  function clampWindow(win) {
    if (!win) return;
    const rect = win.getBoundingClientRect();
    const maxLeft = Math.max(0, window.innerWidth - Math.min(rect.width, window.innerWidth) + 4);
    const maxTop = Math.max(0, window.innerHeight - 42);
    let left = parseFloat(win.style.left);
    let top = parseFloat(win.style.top);
    if (!Number.isFinite(left)) left = Math.max(8, window.innerWidth - rect.width - 24);
    if (!Number.isFinite(top)) top = 110;
    win.style.left = Math.max(0, Math.min(maxLeft, left)) + "px";
    win.style.top = Math.max(0, Math.min(maxTop, top)) + "px";
  }

  function positionWindowInitially(name, win) {
    if (win.style.left && win.style.top) return;
    if (name === "ai") {
      win.style.left = Math.max(8, window.innerWidth - 392) + "px";
      win.style.top = "110px";
    } else {
      win.style.left = "24px";
      win.style.top = "120px";
    }
  }

  function toggleFloatWindow(name) {
    const win = $(FLOAT_IDS[name]);
    const btn = $(FLOAT_BUTTONS[name]);
    if (!win) return;
    const opening = win.classList.contains("hidden");
    if (opening) {
      positionWindowInitially(name, win);
      win.classList.remove("hidden");
      clampWindow(win);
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
            const left = Math.max(0, Math.min(maxLeft, startLeft + (ev.clientX - startX)));
            const top = Math.max(0, Math.min(maxTop, startTop + (ev.clientY - startY)));
            win.style.left = left + "px";
            win.style.top = top + "px";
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
            const maxW = Math.max(270, window.innerWidth - rect.left - 8);
            const maxH = Math.max(220, window.innerHeight - rect.top - 8);
            const width = Math.max(270, Math.min(maxW, startW + (ev.clientX - startX)));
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
        return `<div class="tts-ai-msg user">${esc(m.text)}</div>`;
      }
      return `
        <div class="tts-ai-msg" data-ai-msg="${idx}">${esc(m.text)}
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
        if (msg && msg.text) convertSelectedTextToSlide(msg.text);
      });
    });
    box.scrollTop = box.scrollHeight;
  }

  function getAiContext() {
    const ta = $("tts-text");
    const selected = getSelectedText();
    if (selected) return selected;
    const parts = [];
    if (ta && ta.value.trim()) parts.push(ta.value.trim());
    if (slides.length) parts.push("Слайды презентации:\n" + slides.map((s, i) => `Слайд ${i + 1}:\n${s.text}`).join("\n\n"));
    return parts.join("\n\n");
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
      heading = `<div class="tts-preset-empty" style="margin-bottom:10px;">Свои пресеты из редактора документов появятся здесь. Пока доступны примеры — клик вставит формулу в текст.</div>`;
    } else {
      heading = `<div class="tts-preset-empty" style="margin-bottom:10px;">Клик по формуле вставит её в текст (в позицию курсора или вместо выделенного текста).</div>`;
    }
    body.innerHTML = heading + groups.map(g => `
      <div class="tts-preset-group">
        <div class="tts-preset-name">${esc(g.name)}</div>
        ${g.formulas.map(f => `<button type="button" class="tts-preset-formula" data-latex="${esc(f.latex)}">${esc(f.latex)}</button>`).join("")}
      </div>
    `).join("");

    body.querySelectorAll("[data-latex]").forEach(btn => {
      btn.addEventListener("click", () => insertFormulaIntoText(btn.dataset.latex));
    });
  }

  function insertFormulaIntoText(latex) {
    const ta = $("tts-text");
    if (!ta) return;
    const formula = "$" + String(latex || "").trim() + "$";
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? start;
    ta.setRangeText(formula, start, end, "end");
    ta.focus();
    saveState();
    updateStats();
    showToast("Формула вставлена в текст");
  }

  /* === Запуск === */
  function init() {
    try { document.body.classList.toggle("light", localStorage.getItem("scs-theme") === "light"); } catch {}

    loadState();
    const ta = $("tts-text");
    if (ta) ta.value = savedText;

    updateStats();
    updateSelectionHint();
    renderSlides();
    renderAiMessages();

    if (ta) {
      ta.addEventListener("input", () => {
        savedText = ta.value;
        saveState();
        updateStats();
        updateSelectionHint();
      });
      ["select", "keyup", "mouseup", "click", "focus"].forEach(evt => {
        ta.addEventListener(evt, updateSelectionHint);
      });
      ta.addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          convertSelectedTextToSlide();
        }
      });
    }

    initMainResizer();
    initFloatWindowInteractions();
    initAi();

    window.addEventListener("resize", () => {
      document.querySelectorAll(".tts-float-window:not(.hidden)").forEach(clampWindow);
    });

    renderPresets();
  }

  if (!(window.SCSApi && window.SCSApi.isLoggedIn())) {
    const next = encodeURIComponent("presentations/text-to-slides.html" + (window.location.search || ""));
    window.location.replace("../index.html?next=" + next);
    return;
  }

  window.setConverterMode = setConverterMode;
  window.convertSelectedTextToSlide = convertSelectedTextToSlide;
  window.toggleFloatWindow = toggleFloatWindow;

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
