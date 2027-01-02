/* SCS Presentations — вкладка «Текст → Презентация»: встроенные полные модули редактора текста и презентаций */
(function () {
  "use strict";

  let currentView = "home";
  let textFrameLoaded = false;
  let slidesFrameLoaded = false;
  let pendingSlideText = null;
  let lastTextSelection = "";
  let toastTimer = null;

  function $(id) { return document.getElementById(id); }

  function showToast(msg) {
    const el = $("tts-toast");
    if (!el) return;
    el.textContent = String(msg || "");
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3000);
  }

  function updateHeaderButtons() {
    $("tts-start-text")?.classList.toggle("active", currentView === "text");
    $("tts-start-slides")?.classList.toggle("active", currentView === "slides");
    $("tts-send-to-slides")?.classList.toggle("hidden", currentView !== "text");
  }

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
        if (text && text.trim()) lastTextSelection = text;
      } catch {}
    };
    try {
      win.document.addEventListener("selectionchange", update);
      win.document.addEventListener("mouseup", update);
      win.document.addEventListener("keyup", update);
    } catch {}
  }

  function loadTextFrame() {
    if (textFrameLoaded) return;
    textFrameLoaded = true;
    lastTextSelection = "";
    const frame = $("tts-text-frame");
    if (!frame) return;
    frame.addEventListener("load", () => {
      // Ждём инициализацию редактора и подписываемся на выделение текста
      setTimeout(bindTextFrameSelection, 250);
      setTimeout(bindTextFrameSelection, 1200);
    });
    frame.src = "../editor.html";
  }

  function deliverTextToSlides(text) {
    const frame = $("tts-slides-frame");
    if (!frame || !frame.contentWindow) {
      pendingSlideText = text;
      return;
    }
    try {
      frame.contentWindow.postMessage({ type: "scs-tts-add-slide", text: String(text || "") }, window.location.origin);
      showToast("Выделенный текст добавлен в презентацию новым слайдом");
    } catch {
      showToast("Не удалось передать текст в презентацию");
    }
  }

  function loadSlidesFrame() {
    if (slidesFrameLoaded) return;
    slidesFrameLoaded = true;
    const frame = $("tts-slides-frame");
    if (!frame) return;
    frame.addEventListener("load", () => {
      // Ждём, пока редактор презентаций восстановит/создаст колоду
      if (pendingSlideText) {
        const text = pendingSlideText;
        pendingSlideText = null;
        setTimeout(() => deliverTextToSlides(text), 500);
      }
    });
    frame.src = "slides.html";
  }

  function setConverterView(view) {
    const allowed = ["home", "text", "slides"];
    if (!allowed.includes(view)) view = "home";
    currentView = view;
    updateHeaderButtons();

    $("tts-home")?.classList.toggle("hidden", view !== "home");
    $("tts-text-wrap")?.classList.toggle("hidden", view !== "text");
    $("tts-slides-wrap")?.classList.toggle("hidden", view !== "slides");

    if (view === "text") {
      loadTextFrame();
      setTimeout(() => {
        try { $("tts-text-frame")?.contentWindow?.focus(); } catch {}
      }, 150);
    } else if (view === "slides") {
      loadSlidesFrame();
    }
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

  function sendSelectedTextToPresentation() {
    const text = getSelectedTextFromTextFrame();
    if (!text) {
      showToast("Выделите текст в редакторе (в документе) и нажмите «→ В презентацию»");
      return;
    }
    lastTextSelection = "";
    if (!slidesFrameLoaded) {
      pendingSlideText = text;
      setConverterView("slides");
      showToast("Открываю презентацию и добавляю выделенный текст...");
      return;
    }
    setConverterView("slides");
    deliverTextToSlides(text);
  }

  window.setConverterView = setConverterView;
  window.sendSelectedTextToPresentation = sendSelectedTextToPresentation;

  function init() {
    try { document.body.classList.toggle("light", localStorage.getItem("scs-theme") === "light"); } catch {}
    updateHeaderButtons();
    setConverterView("home");
  }

  if (!(window.SCSApi && window.SCSApi.isLoggedIn())) {
    const next = encodeURIComponent("presentations/text-to-slides.html" + (window.location.search || ""));
    window.location.replace("../index.html?next=" + next);
    return;
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
