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

  window.convertSelectedTextToSlidesSplit = convertSelectedTextToSlidesSplit;
  window.sendSelectedTextToPresentation = sendSelectedTextToPresentation;
  window.setConverterView = setConverterView;

  function init() {
    try { document.body.classList.toggle("light", localStorage.getItem("scs-theme") === "light"); } catch {}
    initSplitDivider();
    setConverterView("split");
    updateHint();
    loadIframes();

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
