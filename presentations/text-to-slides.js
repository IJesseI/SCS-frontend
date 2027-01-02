/* SCS Presentations — Текст → Презентация: текст с LaTeX и инструментами, слайды из выделенного текста */
(function () {
  "use strict";

  const STATE_KEY = "scs-text-to-slides-v1";
  const PRESETS_KEY = "scs-editor-presets-v1";

  let slides = [];
  let savedTextHtml = "";
  let savedPlainText = "";
  let editingSlideId = null;
  let selectedSlideId = null;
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

  function makeId(prefix) {
    return (prefix || "slide") + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function renderRich(raw) {
    const text = String(raw == null ? "" : raw);
    if (window.SCSLatex && typeof window.SCSLatex.renderRichText === "function") {
      return window.SCSLatex.renderRichText(text);
    }
    return esc(text).replace(/\n/g, "<br>");
  }

  function normalizeSlide(s) {
    return {
      id: (s && s.id) || makeId("slide"),
      text: s && typeof s.text === "string" ? s.text : "",
      fontSize: Math.max(12, Math.min(56, Number(s && s.fontSize) || 20)),
      align: ["left", "center", "right"].includes(s && s.align) ? s.align : "left"
    };
  }

  function loadState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STATE_KEY) || "null");
      if (raw && typeof raw === "object") {
        savedTextHtml = typeof raw.textHtml === "string" ? raw.textHtml : "";
        savedPlainText = typeof raw.text === "string" ? raw.text : "";
        slides = Array.isArray(raw.slides) ? raw.slides.filter(s => s && typeof s === "object").map(normalizeSlide) : [];
      }
    } catch {}
  }

  function saveState() {
    try {
      const editor = $("tts-text");
      const html = editor ? editor.innerHTML : savedTextHtml;
      const text = editor ? (editor.innerText || "") : savedPlainText;
      savedTextHtml = html;
      savedPlainText = text;
      localStorage.setItem(STATE_KEY, JSON.stringify({ textHtml: html, text, slides, savedAt: Date.now() }));
    } catch {}
  }

  function updateStats() {
    const editor = $("tts-text");
    const text = editor ? (editor.innerText || "") : "";
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const stats = $("tts-text-stats");
    if (stats) stats.textContent = `Слов: ${words} · Символов: ${text.length}`;
    const count = $("tts-slide-count");
    if (count) count.textContent = `Слайдов: ${slides.length}`;
  }

  function updateSelectionHint() {
    const hint = $("tts-hint");
    if (!hint) return;
    const raw = getSelectedRawText();
    if (raw) {
      hint.textContent = `Выделено символов: ${raw.length} — нажмите «Из текста в презентацию» или Ctrl+Enter`;
    } else {
      hint.textContent = "Выделите текст слева и нажмите «Из текста в презентацию»";
    }
  }

  /* === LaTeX в редакторе текста === */
  function buildMathEl(latex, display) {
    const wrap = document.createElement("span");
    if (window.SCSLatex && typeof window.SCSLatex.renderToString === "function") {
      wrap.innerHTML = window.SCSLatex.renderToString(latex, Boolean(display), false);
    } else {
      wrap.textContent = "$" + latex + "$";
    }
    let el = wrap.firstElementChild;
    if (!el) {
      el = wrap;
      el.textContent = latex;
    }
    el.setAttribute("data-latex", latex);
    if (display) el.setAttribute("data-display", "1");
    el.setAttribute("contenteditable", "false");
    return el;
  }

  function renderRawFormulasInEditor() {
    const editor = $("tts-text");
    if (!editor || !window.SCSLatex) return;
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const val = node.nodeValue || "";
        if (!val.includes("$") && !val.includes("\\(") && !val.includes("\\[")) return NodeFilter.FILTER_REJECT;
        if (node.parentElement && node.parentElement.closest('[contenteditable="false"]')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    const re = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\$([^$\n]+?)\$|\\\(([^)\n]+?)\\\)/g;
    nodes.forEach(node => {
      if (!node.isConnected) return;
      const text = node.nodeValue || "";
      re.lastIndex = 0;
      if (!re.test(text)) return;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0, m;
      while ((m = re.exec(text))) {
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        const display = Boolean(m[1] || m[2]);
        const latex = String(m[1] || m[2] || m[3] || m[4] || "").trim();
        if (latex) frag.appendChild(buildMathEl(latex, display));
        else frag.appendChild(document.createTextNode(m[0]));
        last = m.index + m[0].length;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      node.parentNode.replaceChild(frag, node);
    });
  }

  function tryRenderFormulaBeforeCaret() {
    const editor = $("tts-text");
    const sel = window.getSelection();
    if (!editor || !sel || !sel.rangeCount || !sel.isCollapsed) return false;
    const range = sel.getRangeAt(0);
    const node = range.startContainer;
    if (node.nodeType !== 3 || !editor.contains(node)) return false;
    const before = node.nodeValue.slice(0, range.startOffset);
    const m = before.match(/\$([^$\n]+?)\$$/);
    if (!m) return false;
    const latex = m[1].trim();
    if (!latex) return false;
    const startIdx = range.startOffset - m[0].length;
    const afterNode = node.splitText(range.startOffset);
    const midNode = node.splitText(startIdx);
    const parent = midNode.parentNode;
    const mathEl = buildMathEl(latex, false);
    const space = document.createTextNode(" ");
    parent.insertBefore(mathEl, midNode);
    parent.insertBefore(space, midNode);
    midNode.remove();
    const r = document.createRange();
    r.setStart(space, 1);
    r.collapse(true);
    sel.removeAllRanges();
    sel.addRange(r);
    return true;
  }

  /* === Преобразование DOM-выделения в «сырой» текст (markdown + $LaTeX$) === */
  function domToRaw(node) {
    if (!node) return "";
    if (node.nodeType === 3) return String(node.nodeValue || "").replace(/\u00a0/g, " ");
    if (node.nodeType !== 1) return "";
    const el = node;
    const latex = el.getAttribute && el.getAttribute("data-latex");
    if (latex) {
      const display = el.getAttribute("data-display") === "1";
      return display ? `$$${latex}$$` : `$${latex}$`;
    }
    const tag = el.tagName;
    if (tag === "BR") return "\n";
    const inner = () => Array.from(el.childNodes).map(domToRaw).join("");
    if (tag === "STRONG" || tag === "B") { const t = inner().trim(); return t ? `**${t}**` : ""; }
    if (tag === "EM" || tag === "I") { const t = inner().trim(); return t ? `*${t}*` : ""; }
    if (tag === "CODE") return "`" + inner() + "`";
    if (tag === "H1") return "\n# " + inner().trim() + "\n";
    if (tag === "H2") return "\n## " + inner().trim() + "\n";
    if (tag === "H3") return "\n### " + inner().trim() + "\n";
    if (tag === "LI") return "\n- " + inner().trim();
    if (tag === "UL" || tag === "OL") return "\n" + inner() + "\n";
    if (tag === "DIV" || tag === "P" || tag === "SECTION") return "\n" + inner() + "\n";
    return inner();
  }

  function getSelectedRawText() {
    const editor = $("tts-text");
    if (!editor) return "";
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return "";
    const range = sel.getRangeAt(0);
    if (range.collapsed) return "";
    if (!editor.contains(range.commonAncestorContainer)) return "";
    const wrap = document.createElement("div");
    wrap.appendChild(range.cloneContents());
    return domToRaw(wrap)
      .replace(/\u00a0/g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  /* === Слайды === */
  function updateSlideToolbarState() {
    const hasSel = Boolean(selectedSlideId && slides.some(s => s.id === selectedSlideId));
    ["tts-del-slide-btn", "tts-font-minus", "tts-font-plus", "tts-slide-align-left", "tts-slide-align-center", "tts-slide-align-right"].forEach(id => {
      const btn = $(id);
      if (btn) btn.disabled = !hasSel;
    });
    const slide = slides.find(s => s.id === selectedSlideId);
    const info = $("tts-slide-toolbar-info");
    if (info) {
      if (slide) {
        const idx = slides.indexOf(slide) + 1;
        info.textContent = `Выбран слайд ${idx} из ${slides.length} · шрифт ${slide.fontSize}px · выравнивание: ${slide.align === "center" ? "по центру" : slide.align === "right" ? "по правому краю" : "по левому краю"}`;
      } else {
        info.textContent = "Кликните по слайду справа, чтобы выбрать его для форматирования. Формулы LaTeX в тексте слайда отображаются автоматически.";
      }
    }
    if (slide) {
      $("tts-slide-align-left")?.classList.toggle("active", slide.align === "left");
      $("tts-slide-align-center")?.classList.toggle("active", slide.align === "center");
      $("tts-slide-align-right")?.classList.toggle("active", slide.align === "right");
    }
  }

  function renderSlides() {
    const canvas = $("tts-slides-canvas");
    if (!canvas) return;
    updateStats();

    if (!slides.length) {
      canvas.innerHTML = `
        <div class="tts-slides-empty">
          <b>Презентация пока пуста</b>
          Выделите фрагмент текста в поле слева и нажмите «Из текста в презентацию» — на этом месте появится блок (слайд) с выделенным текстом. Формулы LaTeX отображаются автоматически.
        </div>`;
      updateSlideToolbarState();
      return;
    }

    canvas.innerHTML = slides.map((s, i) => {
      const selected = s.id === selectedSlideId;
      const editing = s.id === editingSlideId;
      const content = editing
        ? `<textarea class="tts-slide-editor" data-slide-editor="${esc(s.id)}" spellcheck="false">${esc(s.text)}</textarea>
           <div class="tts-slide-editor-hint">Редактирование текста слайда. LaTeX: $...$ или $$...$$. Ctrl+Enter или клик вне поля — применить.</div>`
        : `<div class="tts-slide-text" data-slide-text="${esc(s.id)}" style="font-size:${s.fontSize}px;text-align:${s.align}">${renderRich(s.text)}</div>`;
      return `
        <article class="tts-slide-card ${selected ? "selected" : ""}" data-slide-id="${esc(s.id)}">
          <div class="tts-slide-deco"></div>
          <div class="tts-slide-top">
            <span class="tts-slide-num">Слайд ${i + 1}</span>
            <div class="tts-slide-actions">
              <button type="button" class="tts-slide-edit-btn" data-edit-slide="${esc(s.id)}" title="Редактировать текст слайда">✎ Текст</button>
              <button type="button" class="tts-slide-del" data-del-slide="${esc(s.id)}" title="Удалить слайд" aria-label="Удалить слайд">&times;</button>
            </div>
          </div>
          ${content}
        </article>
      `;
    }).join("");

    canvas.querySelectorAll(".tts-slide-card").forEach(card => {
      card.addEventListener("click", (e) => {
        if (e.target.closest("button, textarea")) return;
        if (editingSlideId === card.dataset.slideId) return;
        selectedSlideId = card.dataset.slideId;
        renderSlides();
      });
    });
    canvas.querySelectorAll("[data-edit-slide]").forEach(btn => {
      btn.addEventListener("click", () => startSlideEdit(btn.dataset.editSlide));
    });
    canvas.querySelectorAll("[data-del-slide]").forEach(btn => {
      btn.addEventListener("click", () => removeSlide(btn.dataset.delSlide));
    });
    canvas.querySelectorAll("[data-slide-text]").forEach(el => {
      el.addEventListener("dblclick", () => startSlideEdit(el.dataset.slideText));
    });
    canvas.querySelectorAll("[data-slide-editor]").forEach(ta => {
      ta.addEventListener("blur", () => commitSlideEdit(ta.dataset.slideEditor));
      ta.addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          commitSlideEdit(ta.dataset.slideEditor);
        } else if (e.key === "Escape") {
          editingSlideId = null;
          renderSlides();
        }
      });
    });

    updateSlideToolbarState();
  }

  function startSlideEdit(id) {
    if (!slides.some(s => s.id === id)) return;
    selectedSlideId = id;
    editingSlideId = id;
    renderSlides();
    requestAnimationFrame(() => {
      const ta = document.querySelector(`[data-slide-editor="${id}"]`);
      if (ta) {
        ta.focus();
        ta.setSelectionRange(ta.value.length, ta.value.length);
      }
    });
  }

  function commitSlideEdit(id) {
    if (editingSlideId !== id) return;
    const ta = document.querySelector(`[data-slide-editor="${id}"]`);
    if (ta) {
      const slide = slides.find(s => s.id === id);
      if (slide) slide.text = ta.value;
    }
    editingSlideId = null;
    saveState();
    renderSlides();
  }

  function removeSlide(id) {
    slides = slides.filter(s => s.id !== id);
    if (selectedSlideId === id) selectedSlideId = null;
    if (editingSlideId === id) editingSlideId = null;
    saveState();
    renderSlides();
    showToast("Слайд удалён");
  }

  function addEmptySlide() {
    const slide = normalizeSlide({ id: makeId("slide"), text: "Новый слайд", fontSize: 20, align: "left" });
    slides.push(slide);
    selectedSlideId = slide.id;
    editingSlideId = slide.id;
    saveState();
    renderSlides();
    requestAnimationFrame(() => {
      const canvas = $("tts-slides-canvas");
      if (canvas) canvas.scrollTop = canvas.scrollHeight;
      const ta = document.querySelector(`[data-slide-editor="${slide.id}"]`);
      if (ta) { ta.focus(); ta.select(); }
    });
    showToast("Добавлен новый слайд");
  }

  function deleteSelectedSlide() {
    if (!selectedSlideId || !slides.some(s => s.id === selectedSlideId)) {
      showToast("Сначала кликните по слайду, который нужно удалить");
      return;
    }
    removeSlide(selectedSlideId);
  }

  function changeSelectedSlideFont(delta) {
    const slide = slides.find(s => s.id === selectedSlideId);
    if (!slide) { showToast("Сначала выберите слайд"); return; }
    if (editingSlideId === slide.id) commitSlideEdit(slide.id);
    const current = slides.find(s => s.id === selectedSlideId) || slide;
    current.fontSize = Math.max(12, Math.min(56, (Number(current.fontSize) || 20) + Number(delta || 0)));
    saveState();
    renderSlides();
  }

  function setSelectedSlideAlign(align) {
    const slide = slides.find(s => s.id === selectedSlideId);
    if (!slide) { showToast("Сначала выберите слайд"); return; }
    if (editingSlideId === slide.id) commitSlideEdit(slide.id);
    const current = slides.find(s => s.id === selectedSlideId) || slide;
    current.align = ["left", "center", "right"].includes(align) ? align : "left";
    saveState();
    renderSlides();
  }

  function convertSelectedTextToSlide(customText) {
    let text = "";
    if (typeof customText === "string") {
      text = customText.trim();
    } else {
      renderRawFormulasInEditor();
      text = getSelectedRawText();
    }

    if (!text) {
      showToast("Сначала выделите текст в поле слева");
      const editor = $("tts-text");
      if (editor) editor.focus();
      return;
    }

    const slide = normalizeSlide({ id: makeId("slide"), text, fontSize: 20, align: "left" });
    slides.push(slide);
    selectedSlideId = slide.id;
    editingSlideId = null;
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

  /* === Инструменты текста === */
  function execTextCmd(cmd) {
    const editor = $("tts-text");
    if (!editor) return;
    editor.focus();
    try { document.execCommand(cmd, false, null); } catch {}
    saveState();
    updateStats();
    updateSelectionHint();
  }

  function execTextBlock(tag) {
    if (!tag) return;
    const editor = $("tts-text");
    if (!editor) return;
    editor.focus();
    try { document.execCommand("formatBlock", false, tag); } catch {}
    saveState();
  }

  function openFormulaForText() {
    const win = $("tts-float-presets");
    if (win && win.classList.contains("hidden")) toggleFloatWindow("presets");
    else renderPresets();
    showToast("Выберите формулу в окне пресетов — она вставится в текст");
  }

  /* === Режимы работы и панели инструментов === */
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
      if (mode === "split" && splitWidthPx) textPane.style.flex = `0 0 ${splitWidthPx}px`;
      else if (mode !== "split") textPane.style.flex = "";
    }
    $("tts-text-toolbar")?.classList.toggle("hidden", mode !== "text");
    $("tts-slides-toolbar")?.classList.toggle("hidden", mode !== "slides");
    if (mode === "text") {
      setTimeout(() => $("tts-text")?.focus(), 0);
    } else if (mode === "slides") {
      updateSlideToolbarState();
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
      try { resizer.setPointerCapture?.(e.pointerId); } catch {}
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
      win.style.top = "150px";
    } else {
      win.style.left = "24px";
      win.style.top = "160px";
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
      if (m.role === "user") return `<div class="tts-ai-msg user">${esc(m.text)}</div>`;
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
    const editor = $("tts-text");
    const selected = getSelectedRawText();
    if (selected) return selected;
    const parts = [];
    const plain = editor ? (editor.innerText || "").trim() : "";
    if (plain) parts.push(plain);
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
      heading = `<div class="tts-preset-empty" style="margin-bottom:10px;">Свои пресеты из редактора документов появятся здесь. Пока доступны примеры — клик вставит отрендеренную формулу в текст.</div>`;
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
    const editor = $("tts-text");
    if (!editor) return;
    const mathEl = buildMathEl(String(latex || "").trim(), false);
    editor.focus();
    const sel = window.getSelection();
    let range = null;
    if (sel && sel.rangeCount && editor.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      range = sel.getRangeAt(0);
    }
    if (!range) {
      range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
    }
    range.deleteContents();
    range.insertNode(mathEl);
    const space = document.createTextNode(" ");
    mathEl.parentNode.insertBefore(space, mathEl.nextSibling);
    const r = document.createRange();
    r.setStart(space, 1);
    r.collapse(true);
    if (sel) { sel.removeAllRanges(); sel.addRange(r); }
    saveState();
    updateStats();
    updateSelectionHint();
    showToast("Формула вставлена в текст");
  }

  /* === Полные модули текста и презентаций (по отдельным кнопкам) === */
  let currentView = "split";
  let textFrameLoaded = false;
  let slidesFrameLoaded = false;
  let pendingSlideText = null;
  let lastTextFrameSelection = "";

  function updateConverterHeaderButtons() {
    $("tts-start-text")?.classList.toggle("active", currentView === "text");
    $("tts-start-slides")?.classList.toggle("active", currentView === "slides");
    $("tts-send-to-slides")?.classList.toggle("hidden", currentView !== "text");
    $("tts-back-to-split")?.classList.toggle("hidden", currentView === "split");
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
        if (text && text.trim()) lastTextFrameSelection = text;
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
    lastTextFrameSelection = "";
    const frame = $("tts-text-frame");
    if (!frame) return;
    frame.addEventListener("load", () => {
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
      if (pendingSlideText) {
        const text = pendingSlideText;
        pendingSlideText = null;
        setTimeout(() => deliverTextToSlides(text), 500);
      }
    });
    frame.src = "slides.html";
  }

  function getSelectedTextFromTextFrame() {
    let text = "";
    try {
      const win = $("tts-text-frame")?.contentWindow;
      const sel = win ? win.getSelection() : null;
      if (sel) text = sel.toString();
    } catch {}
    if (!text || !text.trim()) text = lastTextFrameSelection || "";
    return text.trim();
  }

  function sendSelectedTextToPresentation() {
    const text = getSelectedTextFromTextFrame();
    if (!text) {
      showToast("Выделите текст в полном редакторе (в документе) и нажмите «→ В презентацию»");
      return;
    }
    lastTextFrameSelection = "";
    if (!slidesFrameLoaded) {
      pendingSlideText = text;
      setConverterView("slides");
      showToast("Открываю презентацию и добавляю выделенный текст...");
      return;
    }
    setConverterView("slides");
    deliverTextToSlides(text);
  }

  function setConverterView(view) {
    const allowed = ["split", "text", "slides"];
    if (!allowed.includes(view)) view = "split";
    currentView = view;
    document.body.classList.toggle("tts-full-mode", view !== "split");
    document.querySelector(".tts-toolbar")?.classList.toggle("hidden", view !== "split");
    $("tts-workspace")?.classList.toggle("hidden", view !== "split");
    $("tts-full-text")?.classList.toggle("hidden", view !== "text");
    $("tts-full-slides")?.classList.toggle("hidden", view !== "slides");
    updateConverterHeaderButtons();

    if (view === "text") {
      loadTextFrame();
      setTimeout(() => {
        try { $("tts-text-frame")?.contentWindow?.focus(); } catch {}
      }, 150);
    } else if (view === "slides") {
      loadSlidesFrame();
    }
  }

  /* === Запуск === */
  function init() {
    try { document.body.classList.toggle("light", localStorage.getItem("scs-theme") === "light"); } catch {}

    setConverterView("split");
    loadState();
    const editor = $("tts-text");
    if (editor) {
      if (savedTextHtml) editor.innerHTML = savedTextHtml;
      else if (savedPlainText) editor.innerHTML = renderRich(savedPlainText);
    }

    updateStats();
    updateSelectionHint();
    renderSlides();
    renderAiMessages();
    updateSlideToolbarState();

    if (editor) {
      editor.addEventListener("input", () => {
        saveState();
        updateStats();
        updateSelectionHint();
      });
      editor.addEventListener("keydown", (e) => {
        if (e.key === " " && !e.ctrlKey && !e.metaKey) {
          if (tryRenderFormulaBeforeCaret()) {
            e.preventDefault();
            saveState();
            updateStats();
          }
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          convertSelectedTextToSlide();
        }
      });
      editor.addEventListener("blur", () => {
        renderRawFormulasInEditor();
        saveState();
        updateStats();
      });
      editor.addEventListener("paste", (e) => {
        const text = (e.clipboardData || window.clipboardData)?.getData("text/plain");
        if (text == null) return;
        e.preventDefault();
        try { document.execCommand("insertText", false, text); } catch {}
        saveState();
        updateStats();
      });
      ["keyup", "mouseup", "click", "focus"].forEach(evt => {
        editor.addEventListener(evt, updateSelectionHint);
      });
      document.addEventListener("selectionchange", () => {
        if (document.activeElement === editor) updateSelectionHint();
      });
    }

    initMainResizer();
    initFloatWindowInteractions();
    initAi();
    renderPresets();

    window.addEventListener("resize", () => {
      document.querySelectorAll(".tts-float-window:not(.hidden)").forEach(clampWindow);
    });
  }

  window.setConverterMode = setConverterMode;
  window.setConverterView = setConverterView;
  window.sendSelectedTextToPresentation = sendSelectedTextToPresentation;
  window.convertSelectedTextToSlide = convertSelectedTextToSlide;
  window.toggleFloatWindow = toggleFloatWindow;
  window.execTextCmd = execTextCmd;
  window.execTextBlock = execTextBlock;
  window.openFormulaForText = openFormulaForText;
  window.addEmptySlide = addEmptySlide;
  window.deleteSelectedSlide = deleteSelectedSlide;
  window.changeSelectedSlideFont = changeSelectedSlideFont;
  window.setSelectedSlideAlign = setSelectedSlideAlign;

  if (!(window.SCSApi && window.SCSApi.isLoggedIn())) {
    const next = encodeURIComponent("presentations/text-to-slides.html" + (window.location.search || ""));
    window.location.replace("../index.html?next=" + next);
    return;
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
