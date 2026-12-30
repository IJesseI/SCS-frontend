/* SCS Presentations — Полноэкранный режим показа (10 переходов слайдов + пошаговые анимации объектов по клику, без заметок) */
(function (global) {
  const Core = global.SCSSlidesCore;
  const Canvas = global.SCSSlidesCanvas;
  const T = global.SCSSlidesThemes;

  let active = false;
  let slideIdx = 0;
  let blackout = false;
  let laserOn = false;
  let gridOpen = false;
  let startTime = 0;
  let timerInterval = null;
  let enteredFullscreen = false;

  // Пошаговые группы анимаций текущего слайда
  let animStepGroups = []; // [ [ { el, kind, type, trigger, duration, delay } ], ... ]
  let animStepCursor = 0;  // сколько групп уже проиграно (0 .. animStepGroups.length)
  let autoTimers = [];

  function pad2(n) { return String(Math.floor(n)).padStart(2, "0"); }

  function clearAutoTimers() {
    autoTimers.forEach(t => clearTimeout(t));
    autoTimers = [];
  }

  function updateTimerDisplay() {
    const elapsedSec = Math.max(0, Math.floor((Date.now() - startTime) / 1000));
    const el = document.getElementById("present-timer");
    if (el) el.textContent = `${pad2(elapsedSec / 60)}:${pad2(elapsedSec % 60)}`;
  }

  function buildAnimationStepGroups(slide) {
    const animated = (slide?.elements || [])
      .filter(e => e.animation && e.animation.type && e.animation.type !== "none")
      .sort((a, b) => (a.animation.order || 1) - (b.animation.order || 1) || (a.zIndex || 0) - (b.zIndex || 0));

    const groups = [];
    for (const el of animated) {
      const meta = T?.getElementAnimationMeta?.(el.animation.type) || { kind: "entrance" };
      const item = {
        el,
        kind: meta.kind || "entrance",
        type: el.animation.type,
        trigger: el.animation.trigger || "click",
        duration: Number(el.animation.duration ?? 0.45),
        delay: Number(el.animation.delay ?? 0)
      };
      if (groups.length === 0) {
        groups.push({ auto: item.trigger !== "click", items: [item] });
      } else if (item.trigger === "with-prev" || item.trigger === "after-prev") {
        groups[groups.length - 1].items.push(item);
      } else {
        groups.push({ auto: false, items: [item] });
      }
    }
    return groups;
  }

  function setEmbedOverlayVisible(elId, visible) {
    const slot = document.getElementById("present-slide-slot");
    const fr = slot?.querySelector(`.stage-embed-layer iframe[data-embed-id="${elId}"]`);
    if (fr) fr.style.visibility = visible ? "visible" : "hidden";
  }

  function applyInitialAnimationStates(revealAll = false) {
    const slot = document.getElementById("present-slide-slot");
    if (!slot) return;
    const allAnimClasses = (T?.ELEMENT_ANIMATIONS || []).map(a => `el-anim-${a.id}`);

    for (const group of animStepGroups) {
      for (const item of group.items) {
        const node = slot.querySelector(`.slide-el[data-el-id="${item.el.id}"]`);
        if (!node) continue;
        node.classList.remove("el-anim-waiting", "el-anim-exited", ...allAnimClasses);
        if (item.kind === "entrance") {
          if (!revealAll) {
            node.classList.add("el-anim-waiting");
            if (item.el.type === "embed") setEmbedOverlayVisible(item.el.id, false);
          } else if (item.el.type === "embed") {
            setEmbedOverlayVisible(item.el.id, true);
          }
        } else if (item.kind === "exit" && revealAll) {
          node.classList.add("el-anim-exited");
          if (item.el.type === "embed") setEmbedOverlayVisible(item.el.id, false);
        }
      }
    }
    animStepCursor = revealAll ? animStepGroups.length : 0;
  }

  function playAnimationGroup(group) {
    const slot = document.getElementById("present-slide-slot");
    if (!slot || !group) return;
    const allAnimClasses = (T?.ELEMENT_ANIMATIONS || []).map(a => `el-anim-${a.id}`);

    let chainDelaySec = 0;
    group.items.forEach((item, idx) => {
      const node = slot.querySelector(`.slide-el[data-el-id="${item.el.id}"]`);
      if (!node) return;

      let startDelay = item.delay;
      if (idx > 0 && item.trigger === "after-prev") {
        startDelay = chainDelaySec + item.delay;
      }

      node.classList.remove("el-anim-waiting", "el-anim-exited", ...allAnimClasses);
      node.style.setProperty("--anim-dur", `${item.duration}s`);
      node.style.setProperty("--anim-delay", `${startDelay}s`);
      void node.offsetWidth;
      node.classList.add(`el-anim-${item.type}`);

      if (item.el.type === "embed") {
        const tm = setTimeout(() => {
          setEmbedOverlayVisible(item.el.id, item.kind !== "exit");
        }, Math.round((item.kind === "exit" ? (startDelay + item.duration) : startDelay) * 1000));
        autoTimers.push(tm);
      }

      if (item.kind === "exit") {
        const tm = setTimeout(() => {
          node.classList.remove(`el-anim-${item.type}`);
          node.classList.add("el-anim-exited");
        }, Math.round((startDelay + item.duration) * 1000) + 40);
        autoTimers.push(tm);
      }

      chainDelaySec = Math.max(chainDelaySec, startDelay + item.duration);
    });
  }

  function revertAnimationGroup(group) {
    const slot = document.getElementById("present-slide-slot");
    if (!slot || !group) return;
    const allAnimClasses = (T?.ELEMENT_ANIMATIONS || []).map(a => `el-anim-${a.id}`);

    for (const item of group.items) {
      const node = slot.querySelector(`.slide-el[data-el-id="${item.el.id}"]`);
      if (!node) continue;
      node.classList.remove(...allAnimClasses, "el-anim-exited", "el-anim-waiting");
      if (item.kind === "entrance") {
        node.classList.add("el-anim-waiting");
        if (item.el.type === "embed") setEmbedOverlayVisible(item.el.id, false);
      } else if (item.kind === "exit") {
        if (item.el.type === "embed") setEmbedOverlayVisible(item.el.id, true);
      }
    }
  }

  function updatePresentHud() {
    const { deck } = Core.getState();
    if (!deck) return;
    const counter = document.getElementById("present-counter");
    if (counter) {
      const stepInfo = animStepGroups.length > 0 ? ` · шаг ${animStepCursor}/${animStepGroups.length}` : "";
      counter.textContent = `${slideIdx + 1} / ${deck.slides.length}${stepInfo}`;
    }
    const prevBtn = document.getElementById("present-prev-btn");
    const nextBtn = document.getElementById("present-next-btn");
    if (prevBtn) prevBtn.disabled = slideIdx === 0 && animStepCursor === 0;
    if (nextBtn) nextBtn.disabled = slideIdx >= deck.slides.length - 1 && animStepCursor >= animStepGroups.length;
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

  function renderCurrentSlide(animate = true, revealAll = false, prevSlideObj = null) {
    clearAutoTimers();
    const { deck, theme } = Core.getState();
    if (!deck || !deck.slides.length) return;
    slideIdx = Math.max(0, Math.min(deck.slides.length - 1, slideIdx));
    const slide = deck.slides[slideIdx];
    const sz = Core.getSlideSize(slide, deck);
    const tr = T?.normalizeSlideTransition ? T.normalizeSlideTransition(slide.transition) : (slide.transition || "fade");
    const trDur = Number(slide.transitionDuration ?? (tr === "morph" ? 0.75 : 0.45));

    animStepGroups = buildAnimationStepGroups(slide);

    const slot = document.getElementById("present-slide-slot");
    if (slot) {
      slot.className = "present-slide-slot";
      slot.style.setProperty("--tr-dur", `${trDur}s`);
      slot.innerHTML = "";
      const surface = Canvas.renderSlideToDom(slide, theme, { interactive: false, size: sz, graphDpr: 2, externalEmbeds: true });
      slot.appendChild(surface);
      scaleCurrentPresentedSlide();
      applyInitialAnimationStates(revealAll);

      if (animate && tr === "morph" && prevSlideObj && Canvas.runMorphTransition) {
        Canvas.runMorphTransition(surface, prevSlideObj, slide, theme, Math.max(0.55, trDur));
      } else if (animate && tr && tr !== "none") {
        void slot.offsetWidth;
        slot.classList.add(`anim-${tr}`);
      }

      // Если первая группа анимаций настроена на автозапуск (с предыдущей / после предыдущей), запускаем её сразу
      if (!revealAll && animStepGroups.length > 0 && animStepGroups[0].auto) {
        const delayMs = animate && tr !== "none" ? Math.round(trDur * 1000 * 0.7) : 60;
        const tm = setTimeout(() => {
          if (!active) return;
          playAnimationGroup(animStepGroups[0]);
          animStepCursor = 1;
          updatePresentHud();
        }, delayMs);
        autoTimers.push(tm);
      }
    }

    updatePresentHud();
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

  function goTo(index, revealAll = false) {
    const { deck } = Core.getState();
    if (!deck) return;
    const clamped = Math.max(0, Math.min(deck.slides.length - 1, index));
    if (clamped === slideIdx && active) { renderCurrentSlide(false, revealAll, null); return; }
    const prevSlideObj = deck.slides[slideIdx] || null;
    slideIdx = clamped;
    renderCurrentSlide(true, revealAll, prevSlideObj);
  }

  function next() {
    if (animStepCursor < animStepGroups.length) {
      playAnimationGroup(animStepGroups[animStepCursor]);
      animStepCursor++;
      updatePresentHud();
      return;
    }
    const { deck } = Core.getState();
    if (deck && slideIdx < deck.slides.length - 1) goTo(slideIdx + 1, false);
  }

  function prev() {
    if (animStepCursor > 0) {
      clearAutoTimers();
      animStepCursor--;
      revertAnimationGroup(animStepGroups[animStepCursor]);
      updatePresentHud();
      return;
    }
    if (slideIdx > 0) goTo(slideIdx - 1, true);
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
    } else if (e.key === "Home") { e.preventDefault(); goTo(0, false); }
    else if (e.key === "End") {
      e.preventDefault();
      const { deck } = Core.getState();
      if (deck) goTo(deck.slides.length - 1, false);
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

    renderCurrentSlide(false, false);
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
    clearAutoTimers();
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
    document.getElementById("present-stage-wrap")?.addEventListener("click", (e) => {
      if (e.target.closest("iframe") || e.target.closest("#present-grid-overlay") || e.target.closest("#present-blackout")) return;
      if (!gridOpen && !blackout) next();
    });
  });

  global.SCSSlidesPresent = { start, stop, goTo, next, prev, toggleBlackout, toggleLaser, toggleGrid };
})(window);
