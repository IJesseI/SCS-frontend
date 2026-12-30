/* SCS Presentations — Режим показа (Fullscreen, переходы, заметки докладчика, лазерная указка, сетка слайдов) */
(function (global) {
  const T = global.SCSSlidesThemes;
  const Core = global.SCSSlidesCore;
  const Canvas = global.SCSSlidesCanvas;

  let active = false;
  let slideIdx = 0;
  let blackout = false;
  let showNotes = false;
  let laserOn = false;
  let gridOpen = false;
  let startTime = 0;
  let timerInterval = null;
  let presenterWin = null;
  let enteredFullscreen = false;

  function pad2(n) {
    return String(Math.floor(n)).padStart(2, "0");
  }

  function updateTimerDisplay() {
    const elapsedSec = Math.max(0, Math.floor((Date.now() - startTime) / 1000));
    const str = `${pad2(elapsedSec / 60)}:${pad2(elapsedSec % 60)}`;
    const el = document.getElementById("present-timer");
    if (el) el.textContent = str;
    syncPresenterWindow(str);
  }

  function scaleCurrentPresentedSlide() {
    const wrap = document.getElementById("present-stage-wrap");
    const slot = document.getElementById("present-slide-slot");
    const surface = slot?.querySelector(".slide-surface");
    if (!wrap || !slot || !surface) return;

    const availW = Math.max(300, wrap.clientWidth - 24);
    const availH = Math.max(180, wrap.clientHeight - 24);
    const scale = Math.min(availW / T.SLIDE_WIDTH, availH / T.SLIDE_HEIGHT);
    slot.style.width = `${Math.round(T.SLIDE_WIDTH * scale)}px`;
    slot.style.height = `${Math.round(T.SLIDE_HEIGHT * scale)}px`;
    surface.style.transform = `scale(${scale})`;
  }

  function renderCurrentSlide(animate = true) {
    const { deck, theme } = Core.getState();
    if (!deck || !deck.slides.length) return;
    slideIdx = Math.max(0, Math.min(deck.slides.length - 1, slideIdx));
    const slide = deck.slides[slideIdx];

    const slot = document.getElementById("present-slide-slot");
    if (slot) {
      slot.className = "present-slide-slot";
      slot.innerHTML = "";
      const dom = Canvas.renderSlideToDom(slide, theme, { interactive: false, graphDpr: 2 });
      slot.appendChild(dom);
      if (animate && slide.transition && slide.transition !== "none") {
        void slot.offsetWidth;
        slot.classList.add(`anim-${slide.transition}`);
      }
      scaleCurrentPresentedSlide();
    }

    const counter = document.getElementById("present-counter");
    if (counter) counter.textContent = `${slideIdx + 1} / ${deck.slides.length}`;

    const notesEl = document.getElementById("present-notes-text");
    if (notesEl) {
      notesEl.textContent = slide.notes && slide.notes.trim()
        ? slide.notes
        : "Для этого слайда заметок докладчика пока нет.";
    }

    const prevBtn = document.getElementById("present-prev-btn");
    const nextBtn = document.getElementById("present-next-btn");
    if (prevBtn) prevBtn.disabled = slideIdx === 0;
    if (nextBtn) nextBtn.disabled = slideIdx >= deck.slides.length - 1;

    syncPresenterWindow();
  }

  function renderGridOverview() {
    const overlay = document.getElementById("present-grid-overlay");
    const { deck, theme } = Core.getState();
    if (!overlay || !deck) return;

    overlay.innerHTML = "";
    deck.slides.forEach((s, i) => {
      const item = document.createElement("div");
      item.className = "present-grid-item" + (i === slideIdx ? " active" : "");
      item.innerHTML = `<div style="font-size:11px;color:#94a3b8;font-weight:600;">Слайд ${i + 1}</div>
        <div style="width:192px;height:108px;overflow:hidden;border:1px solid rgba(148,163,184,0.25);pointer-events:none;">
          <div style="width:1280px;height:720px;transform:scale(0.15);transform-origin:top left;"></div>
        </div>`;
      item.querySelector("div > div").appendChild(Canvas.renderSlideToDom(s, theme, { interactive: false, graphDpr: 1 }));
      item.addEventListener("click", () => {
        gridOpen = false;
        overlay.classList.add("hidden");
        document.getElementById("present-grid-btn")?.classList.remove("is-active");
        goTo(i);
      });
      overlay.appendChild(item);
    });
  }

  function syncPresenterWindow(timerText) {
    if (!presenterWin || presenterWin.closed) return;
    const { deck } = Core.getState();
    if (!deck) return;
    const cur = deck.slides[slideIdx];
    const next = deck.slides[slideIdx + 1];
    try {
      const doc = presenterWin.document;
      const counter = doc.getElementById("pw-counter");
      const notes = doc.getElementById("pw-notes");
      const nextPreview = doc.getElementById("pw-next");
      const timer = doc.getElementById("pw-timer");
      if (counter) counter.textContent = `Слайд ${slideIdx + 1} из ${deck.slides.length}`;
      if (timer && timerText) timer.textContent = timerText;
      if (notes) notes.textContent = cur?.notes?.trim() || "Нет заметок к текущему слайду.";
      if (nextPreview) {
        if (!next) {
          nextPreview.textContent = "Конец презентации";
        } else {
          const titleEl = next.elements.find(e => e.type === "text" && e.data?.text);
          nextPreview.textContent = `Следующий (#${slideIdx + 2}): ${titleEl ? titleEl.data.text.split("\n")[0].slice(0, 90) : next.layout}`;
        }
      }
    } catch {}
  }

  function openPresenterWindow() {
    const win = window.open("", "scs_presenter_notes", "width=540,height=480");
    if (!win) {
      Canvas?.showToast?.("Браузер заблокировал всплывающее окно — используйте встроенную панель «Заметки (N)»");
      toggleNotes(true);
      return;
    }
    presenterWin = win;
    win.document.open();
    win.document.write(`<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>Окно докладчика — SCS</title>
      <style>
        body { margin:0; padding:18px; background:#0b0f19; color:#f1f5f9; font-family:Inter,system-ui,sans-serif; display:flex; flex-direction:column; gap:14px; height:100vh; box-sizing:border-box; }
        .top { display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(148,163,184,0.2); padding-bottom:10px; }
        .timer { font-size:20px; font-weight:700; color:#a5b4fc; font-variant-numeric:tabular-nums; }
        .notes { flex:1; overflow:auto; background:#111827; border:1px solid rgba(148,163,184,0.2); padding:14px; font-size:16px; line-height:1.6; white-space:pre-wrap; }
        .next { background:#172033; border:1px solid rgba(148,163,184,0.2); padding:10px 12px; font-size:13px; color:#94a3b8; }
        .btns { display:flex; gap:8px; }
        button { flex:1; padding:10px; background:#6366f1; color:#fff; border:none; font-size:14px; font-weight:600; cursor:pointer; }
        button.sec { background:#1e293b; border:1px solid rgba(148,163,184,0.3); }
      </style></head><body>
      <div class="top"><strong id="pw-counter">Слайд 1</strong><span class="timer" id="pw-timer">00:00</span></div>
      <div class="notes" id="pw-notes"></div>
      <div class="next" id="pw-next"></div>
      <div class="btns"><button class="sec" id="pw-prev">← Назад</button><button id="pw-next-btn">Вперёд →</button></div>
      </body></html>`);
    win.document.close();
    win.document.getElementById("pw-prev")?.addEventListener("click", prev);
    win.document.getElementById("pw-next-btn")?.addEventListener("click", next);
    syncPresenterWindow();
  }

  function goTo(index) {
    const { deck } = Core.getState();
    if (!deck) return;
    const clamped = Math.max(0, Math.min(deck.slides.length - 1, index));
    if (clamped === slideIdx && active) {
      renderCurrentSlide(false);
      return;
    }
    slideIdx = clamped;
    renderCurrentSlide(true);
  }

  function next() {
    const { deck } = Core.getState();
    if (!deck) return;
    if (slideIdx < deck.slides.length - 1) goTo(slideIdx + 1);
  }

  function prev() {
    if (slideIdx > 0) goTo(slideIdx - 1);
  }

  function toggleNotes(force) {
    showNotes = typeof force === "boolean" ? force : !showNotes;
    document.getElementById("present-notes-drawer")?.classList.toggle("hidden", !showNotes);
    document.getElementById("present-notes-btn")?.classList.toggle("is-active", showNotes);
    setTimeout(scaleCurrentPresentedSlide, 0);
  }

  function toggleBlackout(force) {
    blackout = typeof force === "boolean" ? force : !blackout;
    document.getElementById("present-blackout")?.classList.toggle("hidden", !blackout);
    document.getElementById("present-black-btn")?.classList.toggle("is-active", blackout);
  }

  function toggleLaser(force) {
    laserOn = typeof force === "boolean" ? force : !laserOn;
    document.getElementById("present-laser-dot")?.classList.toggle("hidden", !laserOn);
    document.getElementById("present-laser-btn")?.classList.toggle("is-active", laserOn);
  }

  function toggleGrid(force) {
    gridOpen = typeof force === "boolean" ? force : !gridOpen;
    const el = document.getElementById("present-grid-overlay");
    if (gridOpen) renderGridOverview();
    el?.classList.toggle("hidden", !gridOpen);
    document.getElementById("present-grid-btn")?.classList.toggle("is-active", gridOpen);
  }

  function onPresentKeyDown(e) {
    if (!active) return;
    if (e.key === "Escape") {
      e.preventDefault();
      if (gridOpen) toggleGrid(false);
      else if (blackout) toggleBlackout(false);
      else stop();
    } else if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(e.key)) {
      e.preventDefault();
      if (blackout) toggleBlackout(false);
      else if (!gridOpen) next();
    } else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) {
      e.preventDefault();
      if (!gridOpen) prev();
    } else if (e.key === "Home") {
      e.preventDefault();
      goTo(0);
    } else if (e.key === "End") {
      e.preventDefault();
      const { deck } = Core.getState();
      if (deck) goTo(deck.slides.length - 1);
    } else if (e.key.toLowerCase() === "n") {
      toggleNotes();
    } else if (e.key.toLowerCase() === "b") {
      toggleBlackout();
    } else if (e.key.toLowerCase() === "l") {
      toggleLaser();
    } else if (e.key.toLowerCase() === "g") {
      toggleGrid();
    }
  }

  function onLaserMove(e) {
    if (!active || !laserOn) return;
    const dot = document.getElementById("present-laser-dot");
    if (!dot) return;
    dot.style.left = `${e.clientX}px`;
    dot.style.top = `${e.clientY}px`;
  }

  function onFullscreenChange() {
    if (document.fullscreenElement) {
      enteredFullscreen = true;
    } else if (enteredFullscreen && active) {
      stop();
    }
  }

  function start(fromIndex = 0) {
    const { deck } = Core.getState();
    if (!deck || !deck.slides.length) return;

    active = true;
    enteredFullscreen = false;
    slideIdx = Math.max(0, Math.min(deck.slides.length - 1, fromIndex));
    blackout = false;
    gridOpen = false;
    laserOn = false;
    startTime = Date.now();

    const overlay = document.getElementById("present-overlay");
    overlay?.classList.remove("hidden");
    toggleBlackout(false);
    toggleGrid(false);
    toggleLaser(false);

    renderCurrentSlide(false);
    updateTimerDisplay();
    clearInterval(timerInterval);
    timerInterval = setInterval(updateTimerDisplay, 1000);

    window.addEventListener("keydown", onPresentKeyDown);
    window.addEventListener("resize", scaleCurrentPresentedSlide);
    window.addEventListener("pointermove", onLaserMove);
    document.addEventListener("fullscreenchange", onFullscreenChange);

    try {
      if (overlay && overlay.requestFullscreen) {
        const p = overlay.requestFullscreen();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
    } catch {}
  }

  function stop() {
    if (!active) return;
    active = false;
    enteredFullscreen = false;
    clearInterval(timerInterval);
    timerInterval = null;
    window.removeEventListener("keydown", onPresentKeyDown);
    window.removeEventListener("resize", scaleCurrentPresentedSlide);
    window.removeEventListener("pointermove", onLaserMove);
    document.removeEventListener("fullscreenchange", onFullscreenChange);

    document.getElementById("present-overlay")?.classList.add("hidden");
    document.getElementById("present-laser-dot")?.classList.add("hidden");

    if (document.fullscreenElement && document.exitFullscreen) {
      try { document.exitFullscreen().catch(() => {}); } catch {}
    }
    if (presenterWin && !presenterWin.closed) {
      try { presenterWin.close(); } catch {}
    }
    presenterWin = null;
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("present-prev-btn")?.addEventListener("click", prev);
    document.getElementById("present-next-btn")?.addEventListener("click", next);
    document.getElementById("present-notes-btn")?.addEventListener("click", () => toggleNotes());
    document.getElementById("present-black-btn")?.addEventListener("click", () => toggleBlackout());
    document.getElementById("present-laser-btn")?.addEventListener("click", () => toggleLaser());
    document.getElementById("present-grid-btn")?.addEventListener("click", () => toggleGrid());
    document.getElementById("present-window-btn")?.addEventListener("click", openPresenterWindow);
    document.getElementById("present-exit-btn")?.addEventListener("click", stop);

    document.getElementById("present-blackout")?.addEventListener("click", () => toggleBlackout(false));
    document.getElementById("present-slide-slot")?.addEventListener("click", () => {
      if (!gridOpen && !blackout) next();
    });
  });

  global.SCSSlidesPresent = {
    start,
    stop,
    goTo,
    next,
    prev,
    toggleNotes,
    toggleBlackout,
    toggleLaser,
    toggleGrid,
    openPresenterWindow
  };
})(window);
