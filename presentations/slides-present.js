/* SCS Presentations — Полноэкранный режим показа (без заметок, с поддержкой произвольных размеров слайдов) */
(function (global) {
  const Core = global.SCSSlidesCore;
  const Canvas = global.SCSSlidesCanvas;

  let active = false;
  let slideIdx = 0;
  let blackout = false;
  let laserOn = false;
  let gridOpen = false;
  let startTime = 0;
  let timerInterval = null;
  let enteredFullscreen = false;

  function pad2(n) { return String(Math.floor(n)).padStart(2, "0"); }

  function updateTimerDisplay() {
    const elapsedSec = Math.max(0, Math.floor((Date.now() - startTime) / 1000));
    const el = document.getElementById("present-timer");
    if (el) el.textContent = `${pad2(elapsedSec / 60)}:${pad2(elapsedSec % 60)}`;
  }

  function scaleCurrentPresentedSlide() {
    const { deck } = Core.getState();
    const wrap = document.getElementById("present-stage-wrap");
    const slot = document.getElementById("present-slide-slot");
    const surface = slot?.querySelector(".slide-surface");
    if (!deck || !wrap || !slot || !surface) return;

    const slide = deck.slides[slideIdx];
    const sz = Core.getSlideSize(slide, deck);
    const availW = Math.max(300, wrap.clientWidth - 24);
    const availH = Math.max(180, wrap.clientHeight - 24);
    const scale = Math.min(availW / sz.width, availH / sz.height);
    slot.style.width = `${Math.round(sz.width * scale)}px`;
    slot.style.height = `${Math.round(sz.height * scale)}px`;
    surface.style.transform = `scale(${scale})`;
    if (Canvas.syncEmbedOverlays) {
      Canvas.syncEmbedOverlays(slot, slide, scale, { alwaysInteractive: true });
    }
  }

  function renderCurrentSlide(animate = true) {
    const { deck, theme } = Core.getState();
    if (!deck || !deck.slides.length) return;
    slideIdx = Math.max(0, Math.min(deck.slides.length - 1, slideIdx));
    const slide = deck.slides[slideIdx];
    const sz = Core.getSlideSize(slide, deck);

    const slot = document.getElementById("present-slide-slot");
    if (slot) {
      slot.className = "present-slide-slot";
      slot.innerHTML = "";
      slot.appendChild(Canvas.renderSlideToDom(slide, theme, { interactive: false, size: sz, graphDpr: 2, externalEmbeds: true }));
      if (animate && slide.transition && slide.transition !== "none") {
        void slot.offsetWidth;
        slot.classList.add(`anim-${slide.transition}`);
      }
      scaleCurrentPresentedSlide();
    }

    const counter = document.getElementById("present-counter");
    if (counter) counter.textContent = `${slideIdx + 1} / ${deck.slides.length}`;

    const prevBtn = document.getElementById("present-prev-btn");
    const nextBtn = document.getElementById("present-next-btn");
    if (prevBtn) prevBtn.disabled = slideIdx === 0;
    if (nextBtn) nextBtn.disabled = slideIdx >= deck.slides.length - 1;
  }

  function renderGridOverview() {
    const overlay = document.getElementById("present-grid-overlay");
    const { deck, theme } = Core.getState();
    if (!overlay || !deck) return;

    overlay.innerHTML = "";
    deck.slides.forEach((s, i) => {
      const sz = Core.getSlideSize(s, deck);
      const scale = 192 / sz.width;
      const h = Math.max(60, Math.min(200, Math.round(sz.height * scale)));
      const item = document.createElement("div");
      item.className = "present-grid-item" + (i === slideIdx ? " active" : "");
      item.innerHTML = `<div style="font-size:11px;color:#94a3b8;font-weight:600;">Слайд ${i + 1} (${sz.width}×${sz.height})</div>
        <div style="width:192px;height:${h}px;overflow:hidden;border:1px solid rgba(148,163,184,0.25);pointer-events:none;">
          <div style="width:${sz.width}px;height:${sz.height}px;transform:scale(${scale});transform-origin:top left;"></div>
        </div>`;
      item.querySelector("div > div").appendChild(Canvas.renderSlideToDom(s, theme, { interactive: false, size: sz, graphDpr: 1, thumb: true }));
      item.addEventListener("click", () => {
        gridOpen = false;
        overlay.classList.add("hidden");
        document.getElementById("present-grid-btn")?.classList.remove("is-active");
        goTo(i);
      });
      overlay.appendChild(item);
    });
  }

  function goTo(index) {
    const { deck } = Core.getState();
    if (!deck) return;
    const clamped = Math.max(0, Math.min(deck.slides.length - 1, index));
    if (clamped === slideIdx && active) { renderCurrentSlide(false); return; }
    slideIdx = clamped;
    renderCurrentSlide(true);
  }

  function next() {
    const { deck } = Core.getState();
    if (deck && slideIdx < deck.slides.length - 1) goTo(slideIdx + 1);
  }

  function prev() {
    if (slideIdx > 0) goTo(slideIdx - 1);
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
    } else if (e.key === "Home") { e.preventDefault(); goTo(0); }
    else if (e.key === "End") {
      e.preventDefault();
      const { deck } = Core.getState();
      if (deck) goTo(deck.slides.length - 1);
    } else if (e.key.toLowerCase() === "b") toggleBlackout();
    else if (e.key.toLowerCase() === "l") toggleLaser();
    else if (e.key.toLowerCase() === "g") toggleGrid();
  }

  function onLaserMove(e) {
    if (!active || !laserOn) return;
    const dot = document.getElementById("present-laser-dot");
    if (dot) { dot.style.left = `${e.clientX}px`; dot.style.top = `${e.clientY}px`; }
  }

  function onFullscreenChange() {
    if (document.fullscreenElement) enteredFullscreen = true;
    else if (enteredFullscreen && active) stop();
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
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("present-prev-btn")?.addEventListener("click", prev);
    document.getElementById("present-next-btn")?.addEventListener("click", next);
    document.getElementById("present-black-btn")?.addEventListener("click", () => toggleBlackout());
    document.getElementById("present-laser-btn")?.addEventListener("click", () => toggleLaser());
    document.getElementById("present-grid-btn")?.addEventListener("click", () => toggleGrid());
    document.getElementById("present-exit-btn")?.addEventListener("click", stop);

    document.getElementById("present-blackout")?.addEventListener("click", () => toggleBlackout(false));
    document.getElementById("present-slide-slot")?.addEventListener("click", (e) => {
      if (e.target.closest("iframe")) return;
      if (!gridOpen && !blackout) next();
    });
  });

  global.SCSSlidesPresent = { start, stop, goTo, next, prev, toggleBlackout, toggleLaser, toggleGrid };
})(window);
