/* === SCS Ribbon UX: раскрывающиеся группы подменю и подробные всплывающие подсказки при наведении === */
(function (global) {
  /* 1. Раскрывающиеся группы в ленте инструментов */
  let openGroupEl = null;

  function closeAllRibbonGroups() {
    document.querySelectorAll(".ribbon-group-wrap.is-open").forEach(w => {
      w.classList.remove("is-open");
      const btn = w.querySelector(":scope > .ribbon-group-btn");
      if (btn) btn.setAttribute("aria-expanded", "false");
    });
    openGroupEl = null;
  }

  function positionPopover(wrap) {
    const pop = wrap.querySelector(":scope > .ribbon-subgroup-popover");
    const btn = wrap.querySelector(":scope > .ribbon-group-btn");
    if (!pop || !btn) return;

    const br = btn.getBoundingClientRect();
    pop.style.top = `${Math.round(br.bottom + 6)}px`;
    pop.style.left = `${Math.round(br.left)}px`;

    // После показа проверяем, не выходит ли подгруппа за правый или нижний край окна
    requestAnimationFrame(() => {
      const pr = pop.getBoundingClientRect();
      let left = br.left;
      if (pr.right > window.innerWidth - 12) {
        left = Math.max(12, window.innerWidth - pr.width - 12);
      }
      let top = br.bottom + 6;
      if (pr.bottom > window.innerHeight - 12) {
        top = Math.max(12, br.top - pr.height - 6);
      }
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;
    });
  }

  global.toggleRibbonGroup = function (btnEl, event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    const wrap = btnEl?.closest?.(".ribbon-group-wrap");
    if (!wrap) return;
    const wasOpen = wrap.classList.contains("is-open");
    closeAllRibbonGroups();
    if (!wasOpen) {
      wrap.classList.add("is-open");
      btnEl.setAttribute("aria-expanded", "true");
      openGroupEl = wrap;
      positionPopover(wrap);
      hideRichTooltip();
    }
  };

  global.closeAllRibbonGroups = closeAllRibbonGroups;

  document.addEventListener("mousedown", (e) => {
    if (!openGroupEl) return;
    if (e.target?.closest?.(".ribbon-group-wrap") === openGroupEl) return;
    closeAllRibbonGroups();
  });

  // Автозакрытие подгруппы при нажатии на кнопку, открывающую модалку или с атрибутом data-close-group
  document.addEventListener("click", (e) => {
    const btn = e.target?.closest?.(".ribbon-subgroup-popover button[data-close-group]");
    if (btn) {
      setTimeout(closeAllRibbonGroups, 0);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeAllRibbonGroups();
      hideRichTooltip();
    }
  });

  window.addEventListener("resize", () => {
    if (openGroupEl) positionPopover(openGroupEl);
    hideRichTooltip();
  }, { passive: true });

  /* 2. Подробные всплывающие подсказки при наведении (Rich Tooltips) */
  let tipTimer = null;
  let activeTipTarget = null;

  function ensureTooltipEl() {
    let el = document.getElementById("scs-rich-tooltip");
    if (el) return el;
    el = document.createElement("div");
    el.id = "scs-rich-tooltip";
    el.className = "scs-rich-tooltip hidden";
    el.setAttribute("role", "tooltip");
    document.body.appendChild(el);
    return el;
  }

  function hideRichTooltip() {
    clearTimeout(tipTimer);
    tipTimer = null;
    activeTipTarget = null;
    document.getElementById("scs-rich-tooltip")?.classList.add("hidden");
  }

  function findTooltipTarget(node) {
    if (!node || !node.closest) return null;
    return node.closest("[data-tip-title], [data-tip-desc], .ribbon-content [title], .topbar [title], .zoom-controls [title], .ruler-corner[title], .ruler-handle[title], .ruler-indent-handle[title]");
  }

  function showRichTooltipFor(target) {
    if (!target || !document.body.contains(target)) return;

    // Если есть нативный title — переносим в data-tip-native, чтобы браузер не рисовал двойную подсказку
    if (target.hasAttribute("title") && !target.dataset.tipDesc) {
      const native = target.getAttribute("title") || "";
      if (native.trim()) {
        target.dataset.tipDesc = native.trim();
        target.removeAttribute("title");
      }
    } else if (target.hasAttribute("title")) {
      target.removeAttribute("title");
    }

    const title = (target.dataset.tipTitle || "").trim();
    const desc = (target.dataset.tipDesc || "").trim();
    const key = (target.dataset.tipKey || "").trim();
    if (!title && !desc) return;

    const tip = ensureTooltipEl();
    const esc = (s) => String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    const headHtml = title
      ? `<div class="rt-head"><span class="rt-title">${esc(title)}</span>${key ? `<kbd class="rt-key">${esc(key)}</kbd>` : ""}</div>`
      : (key ? `<div class="rt-head"><kbd class="rt-key">${esc(key)}</kbd></div>` : "");
    const bodyHtml = desc ? `<div class="rt-desc">${esc(desc)}</div>` : "";
    tip.innerHTML = `${headHtml}${bodyHtml}`;
    tip.classList.remove("hidden");

    const tr = target.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();

    let top = tr.bottom + 8;
    if (top + tipRect.height > window.innerHeight - 10) {
      top = Math.max(10, tr.top - tipRect.height - 8);
    }
    let left = tr.left + tr.width / 2 - tipRect.width / 2;
    left = Math.max(10, Math.min(window.innerWidth - tipRect.width - 10, left));

    tip.style.top = `${Math.round(top)}px`;
    tip.style.left = `${Math.round(left)}px`;
  }

  document.addEventListener("pointerover", (e) => {
    const target = findTooltipTarget(e.target);
    if (!target) return;
    if (target === activeTipTarget) return;
    hideRichTooltip();
    activeTipTarget = target;
    // Показываем подсказку быстро и плавно (220 мс)
    tipTimer = setTimeout(() => showRichTooltipFor(target), 220);
  });

  document.addEventListener("pointerout", (e) => {
    if (!activeTipTarget) return;
    const related = e.relatedTarget;
    if (related && activeTipTarget.contains(related)) return;
    hideRichTooltip();
  });

  document.addEventListener("pointerdown", hideRichTooltip, true);
  document.addEventListener("scroll", hideRichTooltip, true);
})(window);
