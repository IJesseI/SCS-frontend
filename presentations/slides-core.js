/* SCS Presentations — Модель данных, индивидуальные и общие размеры слайдов, слои, Undo/Redo, общие пресеты и профиль */
(function (global) {
  const T = global.SCSSlidesThemes;

  const STORAGE_DRAFT_KEY = "scs-slides-draft-v1";
  const STORAGE_TABS_KEY = "scs-slides-tabs-v1";
  const STORAGE_WORKS_KEY = "scs-profile-works-v1";
  const STORAGE_USER_PROFILE_KEY = "scs-user-profile-v1";
  const STORAGE_PRESETS_KEY = "scs-editor-presets-v1";
  const STORAGE_PRESET_FOLDERS_KEY = "scs-preset-folders-v1";
  const MAX_HISTORY = 60;
  const ALLOWED_TYPES = new Set(["text", "formula", "graph", "chart", "embed", "axis", "image", "shape", "table", "code"]);

  const listeners = new Map();
  let deck = null;
  let openTabs = [];
  let activeView = { kind: "deck", deckId: null };
  let selectedIds = [];
  let activeWorkId = null;
  let activeWorkPrivate = false;
  let undoStack = [];
  let redoStack = [];
  let lastCoalesceKey = null;
  let lastCoalesceTime = 0;
  let clipboard = [];
  let draftSaveTimer = null;

  function makeId(prefix = "id") {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function clamp(v, min, max) {
    const n = Number(v);
    if (!Number.isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
  }

  function on(event, handler) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(handler);
  }

  function off(event, handler) {
    listeners.get(event)?.delete(handler);
  }

  function emit(event, payload) {
    const set = listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      try { fn(payload); } catch (err) { console.error("[SCSSlidesCore]", event, err); }
    }
  }

  function sanitizeImageUrl(src) {
    const s = String(src || "").trim();
    if (!s) return "";
    if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(s)) return s;
    if (/^https?:\/\//i.test(s)) return s;
    return "";
  }

  function sanitizeEmbedUrl(raw) {
    const s = String(raw || "").trim();
    if (!/^https?:\/\//i.test(s)) return "";
    try {
      const u = new URL(s);
      if (u.hostname.includes("geogebra.org") && u.pathname.startsWith("/m/")) {
        const id = u.pathname.split("/m/")[1]?.split("/")[0];
        if (id) return `https://www.geogebra.org/material/iframe/id/${id}`;
      }
      return u.toString();
    } catch {
      return "";
    }
  }

  function getSlideSize(slide, targetDeck = deck) {
    const baseW = clamp(targetDeck?.width || T.SLIDE_WIDTH, 320, 3840);
    const baseH = clamp(targetDeck?.height || T.SLIDE_HEIGHT, 240, 2160);
    const sw = slide && Number.isFinite(Number(slide.width)) && Number(slide.width) >= 320 ? clamp(slide.width, 320, 3840) : baseW;
    const sh = slide && Number.isFinite(Number(slide.height)) && Number(slide.height) >= 240 ? clamp(slide.height, 240, 2160) : baseH;
    return {
      width: Math.round(sw),
      height: Math.round(sh),
      isCustom: Boolean(slide && (slide.width || slide.height))
    };
  }

  function normalizeElement(raw, theme, fallbackZ, slideSize) {
    if (!raw || typeof raw !== "object") return null;
    const type = ALLOWED_TYPES.has(raw.type) ? raw.type : "text";
    const def = T.createDefaultElement(type, theme, () => raw.id || makeId("el"));
    const maxW = Math.max(T.SLIDE_WIDTH, slideSize?.width || T.SLIDE_WIDTH);
    const maxH = Math.max(T.SLIDE_HEIGHT, slideSize?.height || T.SLIDE_HEIGHT);
    const el = {
      id: typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : makeId("el"),
      morphKey: typeof raw.morphKey === "string" && raw.morphKey.trim() ? raw.morphKey.trim() : (typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : null),
      type,
      x: clamp(raw.x !== undefined ? raw.x : def.x, -600, maxW + 400),
      y: clamp(raw.y !== undefined ? raw.y : def.y, -400, maxH + 300),
      w: clamp(raw.w !== undefined ? raw.w : def.w, 24, maxW * 1.5),
      h: clamp(raw.h !== undefined ? raw.h : def.h, 4, maxH * 1.5),
      zIndex: Number.isFinite(Number(raw.zIndex)) ? Number(raw.zIndex) : fallbackZ,
      rotation: clamp(raw.rotation || 0, -360, 360),
      opacity: clamp(raw.opacity !== undefined ? raw.opacity : 1, 0.05, 1),
      locked: Boolean(raw.locked),
      style: { ...def.style, ...(raw.style && typeof raw.style === "object" ? raw.style : {}) },
      data: { ...def.data, ...(raw.data && typeof raw.data === "object" ? raw.data : {}) }
    };

    const rawAnim = raw.animation && typeof raw.animation === "object" ? raw.animation : null;
    el.animation = {
      type: rawAnim && T.isValidElementAnimation?.(rawAnim.type) ? rawAnim.type : "none",
      trigger: rawAnim && ["click", "with-prev", "after-prev"].includes(rawAnim.trigger) ? rawAnim.trigger : "click",
      order: rawAnim ? Math.max(1, Math.min(99, Math.round(Number(rawAnim.order) || 1))) : 1,
      duration: rawAnim ? clamp(rawAnim.duration ?? 0.45, 0.1, 3.0) : 0.45,
      delay: rawAnim ? clamp(rawAnim.delay ?? 0, 0, 5.0) : 0
    };

    if (type === "image") el.data.src = sanitizeImageUrl(el.data.src);
    if (type === "embed") el.data.url = sanitizeEmbedUrl(el.data.url) || "https://www.geogebra.org/classic";
    if (type === "table") {
      if (!Array.isArray(el.data.cells) || !el.data.cells.length) {
        el.data.cells = def.data.cells;
      } else {
        const cols = Math.max(1, ...el.data.cells.map(r => (Array.isArray(r) ? r.length : 0)));
        el.data.cells = el.data.cells.map(r => {
          const row = Array.isArray(r) ? r.map(c => String(c ?? "")) : [];
          while (row.length < cols) row.push("");
          return row;
        });
      }
    }
    return el;
  }

  function normalizeSlide(raw, theme, deckSize) {
    const id = raw && typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : makeId("slide");
    const customW = raw && Number.isFinite(Number(raw.width)) && Number(raw.width) >= 320 ? Math.round(clamp(raw.width, 320, 3840)) : null;
    const customH = raw && Number.isFinite(Number(raw.height)) && Number(raw.height) >= 240 ? Math.round(clamp(raw.height, 240, 2160)) : null;
    const slideSize = { width: customW || deckSize.width, height: customH || deckSize.height };
    const rawEls = raw && Array.isArray(raw.elements) ? raw.elements : [];
    const elements = rawEls
      .map((el, idx) => normalizeElement(el, theme, idx + 1, slideSize))
      .filter(Boolean);

    return {
      id,
      layout: raw && typeof raw.layout === "string" ? raw.layout : "blank",
      width: customW,
      height: customH,
      background: raw && typeof raw.background === "string" && raw.background.trim() ? raw.background.trim() : null,
      transition: raw && T.isValidSlideTransition?.(raw.transition) ? T.normalizeSlideTransition(raw.transition) : "fade",
      transitionDuration: raw && Number.isFinite(Number(raw.transitionDuration)) ? clamp(raw.transitionDuration, 0.15, 2.0) : 0.45,
      elements
    };
  }

  function normalizeDeck(raw) {
    const themeId = raw && typeof raw.themeId === "string" ? T.getTheme(raw.themeId).id : T.THEMES[0].id;
    const theme = T.getTheme(themeId);
    const deckW = raw && Number.isFinite(Number(raw.width)) && Number(raw.width) >= 320 ? Math.round(clamp(raw.width, 320, 3840)) : T.SLIDE_WIDTH;
    const deckH = raw && Number.isFinite(Number(raw.height)) && Number(raw.height) >= 240 ? Math.round(clamp(raw.height, 240, 2160)) : T.SLIDE_HEIGHT;
    const deckSize = { width: deckW, height: deckH };

    const slides = raw && Array.isArray(raw.slides) && raw.slides.length
      ? raw.slides.map(s => normalizeSlide(s, theme, deckSize))
      : [createSlideObject("title", theme, deckSize)];

    const activeSlideId = raw && slides.some(s => s.id === raw.activeSlideId)
      ? raw.activeSlideId
      : slides[0].id;

    return {
      version: 1,
      id: raw && typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : makeId("pres"),
      title: raw && typeof raw.title === "string" ? raw.title : "Новая презентация",
      tag: raw && typeof raw.tag === "string" ? raw.tag : "",
      themeId,
      width: deckW,
      height: deckH,
      activeSlideId,
      slides
    };
  }

  function createSlideObject(layoutId, themeInput, size) {
    const theme = typeof themeInput === "string" ? T.getTheme(themeInput) : (themeInput || T.getTheme(deck?.themeId));
    const slideSize = size || { width: deck?.width || T.SLIDE_WIDTH, height: deck?.height || T.SLIDE_HEIGHT };
    return {
      id: makeId("slide"),
      layout: layoutId || "title-body",
      width: null,
      height: null,
      background: null,
      transition: deck?.defaultTransition || "fade",
      transitionDuration: deck?.defaultTransitionDuration || 0.45,
      elements: T.createElementsForLayout(layoutId || "title-body", theme, makeId, slideSize)
    };
  }

  // Стартовая презентация: ровно один чистый титульный слайд без лишних страниц
  function buildStarterDeck(themeId = "scs-dark") {
    const theme = T.getTheme(themeId);
    const s1 = createSlideObject("title", theme, { width: T.SLIDE_WIDTH, height: T.SLIDE_HEIGHT });
    return {
      version: 1,
      id: makeId("pres"),
      title: "Новая презентация",
      tag: "",
      themeId: theme.id,
      width: T.SLIDE_WIDTH,
      height: T.SLIDE_HEIGHT,
      activeSlideId: s1.id,
      slides: [s1]
    };
  }

  function pushHistory(coalesceKey = null) {
    if (!deck) return;
    const now = Date.now();
    if (coalesceKey && coalesceKey === lastCoalesceKey && now - lastCoalesceTime < 700 && undoStack.length > 0) {
      lastCoalesceTime = now;
      return;
    }
    undoStack.push({ deck: clone(deck), selectedIds: [...selectedIds] });
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack = [];
    lastCoalesceKey = coalesceKey;
    lastCoalesceTime = now;
    emit("history", { canUndo: undoStack.length > 0, canRedo: false });
  }

  function undo() {
    if (!undoStack.length) return false;
    redoStack.push({ deck: clone(deck), selectedIds: [...selectedIds] });
    const prev = undoStack.pop();
    deck = prev.deck;
    selectedIds = prev.selectedIds;
    lastCoalesceKey = null;
    scheduleDraftSave();
    emit("change", { reason: "undo" });
    emit("history", { canUndo: undoStack.length > 0, canRedo: redoStack.length > 0 });
    return true;
  }

  function redo() {
    if (!redoStack.length) return false;
    undoStack.push({ deck: clone(deck), selectedIds: [...selectedIds] });
    const next = redoStack.pop();
    deck = next.deck;
    selectedIds = next.selectedIds;
    lastCoalesceKey = null;
    scheduleDraftSave();
    emit("change", { reason: "redo" });
    emit("history", { canUndo: undoStack.length > 0, canRedo: redoStack.length > 0 });
    return true;
  }

  function getActiveSlide() {
    if (!deck || !deck.slides.length) return null;
    return deck.slides.find(s => s.id === deck.activeSlideId) || deck.slides[0];
  }

  function getState() {
    const activeSlide = getActiveSlide();
    return {
      deck,
      theme: T.getTheme(deck?.themeId),
      activeSlide,
      slideSize: getSlideSize(activeSlide, deck),
      selectedIds: [...selectedIds],
      activeWorkId,
      activeWorkPrivate
    };
  }

  function getActiveSlideIndex() {
    if (!deck || !deck.slides.length) return 0;
    const idx = deck.slides.findIndex(s => s.id === deck.activeSlideId);
    return idx >= 0 ? idx : 0;
  }

  function getSlideById(id) {
    return deck?.slides.find(s => s.id === id) || null;
  }

  function getElementById(id, slide = getActiveSlide()) {
    return slide?.elements.find(e => e.id === id) || null;
  }

  function getSelectedElements() {
    const slide = getActiveSlide();
    if (!slide) return [];
    const set = new Set(selectedIds);
    return slide.elements.filter(e => set.has(e.id));
  }

  function getPrimarySelected() {
    const slide = getActiveSlide();
    if (!slide || !selectedIds.length) return null;
    return slide.elements.find(e => e.id === selectedIds[selectedIds.length - 1]) || null;
  }

  function nextZIndex(slide) {
    if (!slide || !slide.elements.length) return 1;
    return Math.max(...slide.elements.map(e => Number(e.zIndex) || 0)) + 1;
  }

  function setTitle(title) {
    if (!deck) return;
    deck.title = String(title ?? "");
    scheduleDraftSave();
    emit("meta", { title: deck.title, tag: deck.tag });
  }

  function setTag(tag) {
    if (!deck) return;
    deck.tag = String(tag ?? "");
    scheduleDraftSave();
    emit("meta", { title: deck.title, tag: deck.tag });
  }

  function setTheme(themeId) {
    if (!deck) return;
    const nextTheme = T.getTheme(themeId);
    if (deck.themeId === nextTheme.id) return;
    pushHistory("theme");
    deck.themeId = nextTheme.id;
    for (const slide of deck.slides) {
      for (const el of slide.elements) {
        if (el.type === "text" && el.data?.role === "title") el.style.fontFamily = nextTheme.headingFont;
        else if (el.type === "text" && (el.data?.role === "body" || el.data?.role === "subtitle")) el.style.fontFamily = nextTheme.bodyFont;
      }
    }
    scheduleDraftSave();
    emit("change", { reason: "theme" });
  }

  // Индивидуальный размер одного слайда (передача null сбрасывает к общему размеру)
  function setSlideSize(slideId, width, height) {
    const slide = getSlideById(slideId || deck?.activeSlideId);
    if (!slide) return;
    pushHistory();
    if (width === null && height === null) {
      slide.width = null;
      slide.height = null;
    } else {
      slide.width = Math.round(clamp(width, 320, 3840));
      slide.height = Math.round(clamp(height, 240, 2160));
    }
    scheduleDraftSave();
    emit("change", { reason: "slide-size" });
  }

  // Общий размер для всех слайдов сразу
  function setAllSlidesSize(width, height) {
    if (!deck) return;
    pushHistory();
    deck.width = Math.round(clamp(width, 320, 3840));
    deck.height = Math.round(clamp(height, 240, 2160));
    deck.slides.forEach(s => {
      s.width = null;
      s.height = null;
    });
    scheduleDraftSave();
    emit("change", { reason: "deck-size" });
  }

  function selectSlide(slideId) {
    if (!deck) return;
    if (!deck.slides.some(s => s.id === slideId)) return;
    if (deck.activeSlideId === slideId) return;
    deck.activeSlideId = slideId;
    selectedIds = [];
    scheduleDraftSave();
    emit("change", { reason: "slide-select" });
  }

  function addSlide(layoutId = "title-body", insertAfterIdx = null) {
    if (!deck) return null;
    pushHistory();
    const slide = createSlideObject(layoutId, deck.themeId, { width: deck.width, height: deck.height });
    const idx = insertAfterIdx !== null ? insertAfterIdx : getActiveSlideIndex();
    deck.slides.splice(idx + 1, 0, slide);
    deck.activeSlideId = slide.id;
    selectedIds = [];
    scheduleDraftSave();
    emit("change", { reason: "slide-add" });
    return slide;
  }

  function duplicateSlide(slideId = deck?.activeSlideId) {
    if (!deck) return null;
    const idx = deck.slides.findIndex(s => s.id === slideId);
    if (idx < 0) return null;
    pushHistory();
    const copy = clone(deck.slides[idx]);
    copy.id = makeId("slide");
    copy.elements = copy.elements.map(e => ({
      ...e,
      morphKey: e.morphKey || e.id,
      id: makeId("el")
    }));
    deck.slides.splice(idx + 1, 0, copy);
    deck.activeSlideId = copy.id;
    selectedIds = [];
    scheduleDraftSave();
    emit("change", { reason: "slide-duplicate" });
    return copy;
  }

  function deleteSlide(slideId = deck?.activeSlideId) {
    if (!deck || deck.slides.length <= 1) return false;
    const idx = deck.slides.findIndex(s => s.id === slideId);
    if (idx < 0) return false;
    pushHistory();
    deck.slides.splice(idx, 1);
    const nextIdx = Math.min(idx, deck.slides.length - 1);
    deck.activeSlideId = deck.slides[nextIdx].id;
    selectedIds = [];
    scheduleDraftSave();
    emit("change", { reason: "slide-delete" });
    return true;
  }

  function moveSlide(fromIdx, toIdx) {
    if (!deck) return false;
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= deck.slides.length || toIdx >= deck.slides.length) {
      return false;
    }
    pushHistory();
    const [moved] = deck.slides.splice(fromIdx, 1);
    deck.slides.splice(toIdx, 0, moved);
    scheduleDraftSave();
    emit("change", { reason: "slide-reorder" });
    return true;
  }

  function applyLayoutToActiveSlide(layoutId) {
    const slide = getActiveSlide();
    if (!slide) return;
    pushHistory();
    slide.layout = layoutId;
    slide.elements = T.createElementsForLayout(layoutId, deck.themeId, makeId, getSlideSize(slide, deck));
    selectedIds = [];
    scheduleDraftSave();
    emit("change", { reason: "slide-layout" });
  }

  function updateSlideProps(slideId, patch, coalesceKey = null) {
    const slide = getSlideById(slideId || deck?.activeSlideId);
    if (!slide) return;
    pushHistory(coalesceKey);
    if (patch.background !== undefined) slide.background = patch.background || null;
    if (patch.transition !== undefined) slide.transition = T.normalizeSlideTransition ? T.normalizeSlideTransition(patch.transition) : patch.transition;
    if (patch.transitionDuration !== undefined) slide.transitionDuration = clamp(patch.transitionDuration, 0.15, 2.0);
    scheduleDraftSave();
    emit("change", { reason: "slide-props" });
  }

  function applyTransitionToAllSlides(transition, duration) {
    if (!deck) return;
    pushHistory();
    const tr = T.normalizeSlideTransition ? T.normalizeSlideTransition(transition) : (transition || "fade");
    const dur = clamp(duration ?? 0.45, 0.15, 2.0);
    deck.defaultTransition = tr;
    deck.defaultTransitionDuration = dur;
    deck.slides.forEach(s => {
      s.transition = tr;
      s.transitionDuration = dur;
    });
    scheduleDraftSave();
    emit("change", { reason: "slide-props" });
  }

  function getNextAnimationOrder(slideInput = null) {
    const slide = slideInput || getActiveSlide();
    if (!slide) return 1;
    let maxOrd = 0;
    for (const e of slide.elements || []) {
      if (e.animation && e.animation.type && e.animation.type !== "none") {
        maxOrd = Math.max(maxOrd, Number(e.animation.order) || 1);
      }
    }
    return maxOrd + 1;
  }

  function selectElements(ids) {
    const slide = getActiveSlide();
    if (!slide) {
      selectedIds = [];
    } else {
      const valid = new Set(slide.elements.map(e => e.id));
      selectedIds = (ids || []).filter(id => valid.has(id));
    }
    emit("selection", { selectedIds: [...selectedIds] });
  }

  function toggleSelectElement(id) {
    if (selectedIds.includes(id)) selectElements(selectedIds.filter(x => x !== id));
    else selectElements([...selectedIds, id]);
  }

  function clearSelection() {
    if (!selectedIds.length) return;
    selectedIds = [];
    emit("selection", { selectedIds: [] });
  }

  function selectAllOnSlide() {
    const slide = getActiveSlide();
    if (!slide) return;
    selectElements(slide.elements.filter(e => !e.locked).map(e => e.id));
  }

  function addElement(type, overrides = {}) {
    const slide = getActiveSlide();
    if (!slide) return null;
    pushHistory();
    const { width: sw, height: sh } = getSlideSize(slide, deck);
    const el = T.createDefaultElement(type, deck.themeId, makeId, {
      ...overrides,
      zIndex: nextZIndex(slide)
    });
    if (!el.morphKey) el.morphKey = el.id;
    // Если координаты не заданы явно — центрируем в пределах фактического размера слайда
    if (overrides.x === undefined) el.x = Math.max(20, Math.round((sw - Math.min(el.w, sw - 40)) / 2));
    if (overrides.y === undefined) el.y = Math.max(20, Math.round((sh - Math.min(el.h, sh - 40)) / 2));
    if (overrides.w === undefined && el.w > sw - 40) el.w = Math.max(120, sw - 80);
    if (overrides.h === undefined && el.h > sh - 40) el.h = Math.max(80, sh - 80);

    slide.elements.push(el);
    selectedIds = [el.id];
    scheduleDraftSave();
    emit("change", { reason: "el-add", elementId: el.id });
    return el;
  }

  function updateElement(id, patch, opts = {}) {
    const slide = getActiveSlide();
    const el = getElementById(id, slide);
    if (!el) return null;
    if (!opts.skipHistory) pushHistory(opts.coalesceKey || null);

    for (const key of ["x", "y", "w", "h", "zIndex", "rotation", "opacity", "locked"]) {
      if (patch[key] !== undefined) el[key] = patch[key];
    }
    if (patch.style) el.style = { ...el.style, ...patch.style };
    if (patch.data) el.data = { ...el.data, ...patch.data };
    if (patch.animation) {
      el.animation = {
        ...(el.animation || { type: "none", trigger: "click", order: 1, duration: 0.45, delay: 0 }),
        ...patch.animation
      };
    }

    scheduleDraftSave();
    if (!opts.silent) emit("change", { reason: opts.reason || "el-update", elementId: el.id });
    return el;
  }

  function updateElementsBatch(updates, opts = {}) {
    const slide = getActiveSlide();
    if (!slide || !updates.length) return;
    if (!opts.skipHistory) pushHistory(opts.coalesceKey || null);
    for (const u of updates) {
      const el = getElementById(u.id, slide);
      if (!el) continue;
      for (const key of ["x", "y", "w", "h", "zIndex", "rotation", "opacity", "locked"]) {
        if (u.patch[key] !== undefined) el[key] = u.patch[key];
      }
      if (u.patch.style) el.style = { ...el.style, ...u.patch.style };
      if (u.patch.data) el.data = { ...el.data, ...u.patch.data };
    }
    scheduleDraftSave();
    if (!opts.silent) emit("change", { reason: opts.reason || "el-batch" });
  }

  function deleteSelectedElements() {
    const slide = getActiveSlide();
    if (!slide || !selectedIds.length) return 0;
    const toDelete = new Set(slide.elements.filter(e => selectedIds.includes(e.id) && !e.locked).map(e => e.id));
    if (!toDelete.size) return 0;
    pushHistory();
    slide.elements = slide.elements.filter(e => !toDelete.has(e.id));
    selectedIds = selectedIds.filter(id => !toDelete.has(id));
    scheduleDraftSave();
    emit("change", { reason: "el-delete" });
    return toDelete.size;
  }

  function duplicateSelectedElements() {
    const slide = getActiveSlide();
    const sel = getSelectedElements();
    if (!slide || !sel.length) return [];
    pushHistory();
    const { width: sw, height: sh } = getSlideSize(slide, deck);
    let z = nextZIndex(slide);
    const created = [];
    for (const src of sel) {
      const copy = clone(src);
      copy.id = makeId("el");
      copy.x = Math.min(sw - 40, Math.round(copy.x + 28));
      copy.y = Math.min(sh - 30, Math.round(copy.y + 28));
      copy.zIndex = z++;
      copy.locked = false;
      slide.elements.push(copy);
      created.push(copy);
    }
    selectedIds = created.map(e => e.id);
    scheduleDraftSave();
    emit("change", { reason: "el-duplicate" });
    return created;
  }

  function copySelected() {
    const sel = getSelectedElements();
    if (!sel.length) return 0;
    clipboard = clone(sel);
    return clipboard.length;
  }

  function pasteClipboard() {
    const slide = getActiveSlide();
    if (!slide || !clipboard.length) return [];
    pushHistory();
    const { width: sw, height: sh } = getSlideSize(slide, deck);
    let z = nextZIndex(slide);
    const created = [];
    for (const src of clipboard) {
      const copy = clone(src);
      copy.id = makeId("el");
      copy.x = Math.min(sw - 40, Math.round(copy.x + 24));
      copy.y = Math.min(sh - 30, Math.round(copy.y + 24));
      copy.zIndex = z++;
      copy.locked = false;
      slide.elements.push(copy);
      created.push(copy);
    }
    selectedIds = created.map(e => e.id);
    scheduleDraftSave();
    emit("change", { reason: "el-paste" });
    return created;
  }

  function normalizeZOrder(slide) {
    const sorted = [...slide.elements].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
    sorted.forEach((el, i) => { el.zIndex = i + 1; });
  }

  function bringToFront(id) {
    const slide = getActiveSlide();
    const el = getElementById(id, slide);
    if (!el) return;
    pushHistory();
    el.zIndex = nextZIndex(slide);
    normalizeZOrder(slide);
    scheduleDraftSave();
    emit("change", { reason: "z-order" });
  }

  function sendToBack(id) {
    const slide = getActiveSlide();
    const el = getElementById(id, slide);
    if (!el) return;
    pushHistory();
    el.zIndex = 0;
    normalizeZOrder(slide);
    scheduleDraftSave();
    emit("change", { reason: "z-order" });
  }

  function stepLayer(id, delta) {
    const slide = getActiveSlide();
    if (!slide) return;
    const sorted = [...slide.elements].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
    const idx = sorted.findIndex(e => e.id === id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= sorted.length) return;
    pushHistory();
    const [item] = sorted.splice(idx, 1);
    sorted.splice(target, 0, item);
    sorted.forEach((el, i) => { el.zIndex = i + 1; });
    scheduleDraftSave();
    emit("change", { reason: "z-order" });
  }

  function alignSelected(mode) {
    const slide = getActiveSlide();
    const sel = getSelectedElements().filter(e => !e.locked);
    if (!slide || !sel.length) return;
    const { width: sw, height: sh } = getSlideSize(slide, deck);
    pushHistory();
    for (const el of sel) {
      if (mode === "left") el.x = 60;
      else if (mode === "center") el.x = Math.round((sw - el.w) / 2);
      else if (mode === "right") el.x = Math.round(sw - el.w - 60);
      else if (mode === "top") el.y = 48;
      else if (mode === "middle") el.y = Math.round((sh - el.h) / 2);
      else if (mode === "bottom") el.y = Math.round(sh - el.h - 48);
    }
    scheduleDraftSave();
    emit("change", { reason: "align" });
  }

  function getDeckPlainText() {
    if (!deck) return "";
    const chunks = [];
    deck.slides.forEach((s, idx) => {
      const texts = s.elements
        .map(el => {
          if (el.type === "text") return el.data?.text || "";
          if (el.type === "formula") return `Формула: $${el.data?.latex || ""}$`;
          if (el.type === "graph") return `График: ${el.data?.title || el.data?.expr || ""}`;
          if (el.type === "embed") return `GeoGebra: ${el.data?.title || el.data?.url || ""}`;
          if (el.type === "shape" && el.data?.label) return el.data.label;
          if (el.type === "table" && Array.isArray(el.data?.cells)) return el.data.cells.map(r => r.join(" | ")).join("; ");
          return "";
        })
        .filter(Boolean);
      if (texts.length) chunks.push(`Слайд ${idx + 1}: ${texts.join(" · ")}`);
    });
    return chunks.join("\n");
  }

  function loadUserProfileName() {
    try {
      const p = JSON.parse(localStorage.getItem(STORAGE_USER_PROFILE_KEY) || "null");
      if (p && p.name) return String(p.name).trim();
    } catch {}
    return "Пользователь";
  }

  function loadProfileWorksList() {
    try {
      const arr = JSON.parse(localStorage.getItem(STORAGE_WORKS_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }

  function saveProfileWorksList(list) {
    localStorage.setItem(STORAGE_WORKS_KEY, JSON.stringify(list));
  }

  // Общие пресеты и папки с editor.html
  function loadSharedPresets() {
    try {
      const arr = JSON.parse(localStorage.getItem(STORAGE_PRESETS_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }

  function saveSharedPresets(arr) {
    try {
      localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(arr));
      emit("presets", { presets: arr });
      return true;
    } catch {
      emit("error", { message: "Не удалось сохранить пресеты (переполнена память localStorage)" });
      return false;
    }
  }

  function loadSharedPresetFolders() {
    try {
      const arr = JSON.parse(localStorage.getItem(STORAGE_PRESET_FOLDERS_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }

  function saveSharedPresetFolders(arr) {
    try {
      localStorage.setItem(STORAGE_PRESET_FOLDERS_KEY, JSON.stringify(arr));
      emit("presets", { folders: arr });
      return true;
    } catch { return false; }
  }

  function saveDraft(silent = false) {
    if (!deck) return;
    try {
      const payload = { deck, activeWorkId, activeWorkPrivate, savedAt: Date.now() };
      localStorage.setItem(STORAGE_DRAFT_KEY, JSON.stringify(payload));
      syncCurrentDeckIntoTabs();
      try {
        localStorage.setItem(STORAGE_TABS_KEY, JSON.stringify({
          activeDeckId: deck.id,
          tabs: openTabs.map(t => ({
            id: t.id,
            deck: t.deck,
            activeWorkId: t.activeWorkId || null,
            activeWorkPrivate: Boolean(t.activeWorkPrivate)
          }))
        }));
      } catch {}
      emit("saved", { mode: silent ? "auto" : "draft", at: payload.savedAt });
    } catch {
      emit("error", { message: "Локальное хранилище переполнено — скачайте резервную копию JSON." });
    }
  }

  function syncCurrentDeckIntoTabs() {
    if (!deck) return;
    const idx = openTabs.findIndex(t => t.id === deck.id);
    const entry = {
      id: deck.id,
      deck: clone(deck),
      activeWorkId: activeWorkId || null,
      activeWorkPrivate: Boolean(activeWorkPrivate)
    };
    if (idx >= 0) openTabs[idx] = entry;
    else openTabs.push(entry);
  }

  function getOpenTabs() {
    if (deck) syncCurrentDeckIntoTabs();
    return openTabs.map(t => ({
      id: t.id,
      title: (t.deck?.title || "").trim() || "Без названия",
      slidesCount: t.deck?.slides?.length || 1
    }));
  }

  function getActiveView() {
    return { ...activeView };
  }

  function createDeckTab(themeId = "scs-dark") {
    if (deck) syncCurrentDeckIntoTabs();
    const newDeck = normalizeDeck(buildStarterDeck(themeId));
    const n = openTabs.length + 1;
    if (n > 1) newDeck.title = `Презентация ${n}`;
    openTabs.push({ id: newDeck.id, deck: clone(newDeck), activeWorkId: null, activeWorkPrivate: false });
    activeWorkId = null;
    activeWorkPrivate = false;
    undoStack = [];
    redoStack = [];
    lastCoalesceKey = null;
    deck = newDeck;
    selectedIds = [];
    activeView = { kind: "deck", deckId: deck.id };
    saveDraft(true);
    emit("view", activeView);
    emit("tabs", { activeDeckId: deck.id, tabs: getOpenTabs() });
    emit("change", { reason: "tab-create" });
    emit("meta", { title: deck.title, tag: deck.tag });
    emit("history", { canUndo: false, canRedo: false });
    emit("privacy", { isPrivate: false, hasWork: false });
    return deck;
  }

  function switchDeckTab(deckId) {
    if (!deckId) return false;
    if (deck) syncCurrentDeckIntoTabs();
    const found = openTabs.find(t => t.id === deckId);
    if (!found) return false;
    if (deck && deck.id === deckId && activeView.kind === "deck") return true;
    deck = normalizeDeck(found.deck);
    activeWorkId = found.activeWorkId || null;
    activeWorkPrivate = Boolean(found.activeWorkPrivate);
    undoStack = [];
    redoStack = [];
    lastCoalesceKey = null;
    selectedIds = [];
    activeView = { kind: "deck", deckId: deck.id };
    saveDraft(true);
    emit("view", activeView);
    emit("tabs", { activeDeckId: deck.id, tabs: getOpenTabs() });
    emit("change", { reason: "tab-switch" });
    emit("meta", { title: deck.title, tag: deck.tag });
    emit("history", { canUndo: false, canRedo: false });
    emit("privacy", { isPrivate: activeWorkPrivate, hasWork: Boolean(activeWorkId) });
    return true;
  }

  function closeDeckTab(deckId) {
    if (openTabs.length <= 1) return false;
    const idx = openTabs.findIndex(t => t.id === deckId);
    if (idx < 0) return false;
    const wasActive = deck && deck.id === deckId;
    openTabs.splice(idx, 1);
    if (wasActive) {
      const next = openTabs[Math.max(0, idx - 1)];
      deck = normalizeDeck(next.deck);
      activeWorkId = next.activeWorkId || null;
      activeWorkPrivate = Boolean(next.activeWorkPrivate);
      undoStack = [];
      redoStack = [];
      selectedIds = [];
      activeView = { kind: "deck", deckId: deck.id };
      saveDraft(true);
      emit("view", activeView);
      emit("tabs", { activeDeckId: deck.id, tabs: getOpenTabs() });
      emit("change", { reason: "tab-close" });
      emit("meta", { title: deck.title, tag: deck.tag });
      emit("privacy", { isPrivate: activeWorkPrivate, hasWork: Boolean(activeWorkId) });
    } else {
      saveDraft(true);
      emit("tabs", { activeDeckId: deck?.id, tabs: getOpenTabs() });
    }
    return true;
  }

  function openPresetTab(presetId) {
    if (!presetId) return;
    activeView = { kind: "preset", presetId };
    emit("view", activeView);
    emit("tabs", { activeDeckId: deck?.id, tabs: getOpenTabs() });
  }

  function closePresetTab() {
    if (!deck) return;
    activeView = { kind: "deck", deckId: deck.id };
    emit("view", activeView);
    emit("tabs", { activeDeckId: deck.id, tabs: getOpenTabs() });
  }

  function openChartTab(chartTabId) {
    if (!chartTabId) return;
    activeView = { kind: "chart", chartTabId };
    emit("view", activeView);
    emit("tabs", { activeDeckId: deck?.id, tabs: getOpenTabs() });
  }

  function closeChartTab() {
    if (!deck) return;
    activeView = { kind: "deck", deckId: deck.id };
    emit("view", activeView);
    emit("tabs", { activeDeckId: deck.id, tabs: getOpenTabs() });
  }

  function scheduleDraftSave() {
    clearTimeout(draftSaveTimer);
    draftSaveTimer = setTimeout(() => {
      saveDraft(true);
      if (activeWorkId) saveToProfile(activeWorkPrivate, false, true);
    }, 650);
  }

  function saveToProfile(forcePrivate = null, createNew = false, silent = false) {
    if (!deck) return null;
    try {
      const works = loadProfileWorksList();
      const idx = !createNew && activeWorkId ? works.findIndex(w => w.id === activeWorkId) : -1;
      const existing = idx >= 0 ? works[idx] : null;
      const now = Date.now();
      const isPrivate = typeof forcePrivate === "boolean"
        ? forcePrivate
        : (existing ? Boolean(existing.isPrivate) : Boolean(activeWorkPrivate));

      const excerpt = getDeckPlainText().replace(/\s+/g, " ").trim().slice(0, 220) || "Презентация SCS";
      const record = {
        id: existing ? existing.id : ("pres_" + now.toString(36) + Math.random().toString(36).slice(2, 5)),
        type: "presentation",
        title: (deck.title || "").trim() || "Без названия",
        tag: (deck.tag || "").trim(),
        author: loadUserProfileName(),
        excerpt,
        slidesCount: deck.slides.length,
        themeId: deck.themeId,
        deck: clone(deck),
        isPrivate,
        createdAt: existing ? (existing.createdAt || now) : now,
        updatedAt: now
      };

      if (idx >= 0) works[idx] = record;
      else works.unshift(record);

      saveProfileWorksList(works);
      activeWorkId = record.id;
      activeWorkPrivate = Boolean(record.isPrivate);
      saveDraft(true);

      if (!silent) emit("saved", { mode: "profile", record, at: now });
      return record;
    } catch {
      if (!silent) emit("error", { message: "Не удалось сохранить презентацию в профиль (переполнена память localStorage)." });
      return null;
    }
  }

  function togglePrivacy() {
    activeWorkPrivate = !activeWorkPrivate;
    if (activeWorkId) saveToProfile(activeWorkPrivate, false, true);
    else saveDraft(true);
    emit("privacy", { isPrivate: activeWorkPrivate, hasWork: Boolean(activeWorkId) });
    return activeWorkPrivate;
  }

  function loadDeck(rawDeck, opts = {}) {
    const normalized = normalizeDeck(rawDeck);
    if (!opts.resetHistory && deck) pushHistory();
    if (opts.resetHistory) {
      undoStack = [];
      redoStack = [];
      lastCoalesceKey = null;
    }
    deck = normalized;
    selectedIds = [];
    activeView = { kind: "deck", deckId: deck.id };
    if (opts.workId !== undefined) activeWorkId = opts.workId;
    if (opts.isPrivate !== undefined) activeWorkPrivate = Boolean(opts.isPrivate);
    syncCurrentDeckIntoTabs();
    saveDraft(true);
    emit("view", activeView);
    emit("tabs", { activeDeckId: deck.id, tabs: getOpenTabs() });
    emit("change", { reason: "load" });
    emit("history", { canUndo: undoStack.length > 0, canRedo: redoStack.length > 0 });
    emit("privacy", { isPrivate: activeWorkPrivate, hasWork: Boolean(activeWorkId) });
    return deck;
  }

  function createNewDeck(themeId = "scs-dark") {
    activeWorkId = null;
    activeWorkPrivate = false;
    return loadDeck(buildStarterDeck(themeId), { resetHistory: true, workId: null, isPrivate: false });
  }

  function initFromStorageOrUrl() {
    const params = new URLSearchParams(window.location.search);
    const workParam = params.get("work");
    const isNew = params.get("new") === "1";

    if (workParam) {
      const works = loadProfileWorksList();
      const found = works.find(w => w.id === workParam && (w.type === "presentation" || w.deck));
      if (found && found.deck) {
        return loadDeck(found.deck, {
          resetHistory: true,
          workId: found.id,
          isPrivate: Boolean(found.isPrivate)
        });
      }
    }

    if (isNew) {
      openTabs = [];
      return createNewDeck();
    }

    try {
      const tabsRaw = localStorage.getItem(STORAGE_TABS_KEY);
      if (tabsRaw) {
        const parsedTabs = JSON.parse(tabsRaw);
        if (parsedTabs && Array.isArray(parsedTabs.tabs) && parsedTabs.tabs.length) {
          openTabs = parsedTabs.tabs
            .filter(t => t && t.deck)
            .map(t => {
              const norm = normalizeDeck(t.deck);
              return {
                id: norm.id,
                deck: norm,
                activeWorkId: t.activeWorkId || null,
                activeWorkPrivate: Boolean(t.activeWorkPrivate)
              };
            });
          if (openTabs.length) {
            const target = openTabs.find(t => t.id === parsedTabs.activeDeckId) || openTabs[0];
            return loadDeck(target.deck, {
              resetHistory: true,
              workId: target.activeWorkId,
              isPrivate: target.activeWorkPrivate
            });
          }
        }
      }
    } catch {}

    try {
      const draftRaw = localStorage.getItem(STORAGE_DRAFT_KEY);
      if (draftRaw) {
        const parsed = JSON.parse(draftRaw);
        if (parsed && parsed.deck) {
          return loadDeck(parsed.deck, {
            resetHistory: true,
            workId: parsed.activeWorkId || null,
            isPrivate: Boolean(parsed.activeWorkPrivate)
          });
        }
      }
    } catch {}

    return createNewDeck();
  }

  function exportDeckJSON() {
    return clone(deck);
  }

  global.SCSSlidesCore = {
    STORAGE_DRAFT_KEY,
    STORAGE_TABS_KEY,
    STORAGE_WORKS_KEY,
    STORAGE_PRESETS_KEY,
    STORAGE_PRESET_FOLDERS_KEY,
    makeId,
    sanitizeEmbedUrl,
    getSlideSize,
    getOpenTabs,
    getActiveView,
    createDeckTab,
    switchDeckTab,
    closeDeckTab,
    openPresetTab,
    closePresetTab,
    openChartTab,
    closeChartTab,
    on,
    off,
    emit,
    initFromStorageOrUrl,
    createNewDeck,
    loadDeck,
    exportDeckJSON,
    getState,
    getActiveSlide,
    getActiveSlideIndex,
    getSlideById,
    getElementById,
    getSelectedElements,
    getPrimarySelected,
    setTitle,
    setTag,
    setTheme,
    setSlideSize,
    setAllSlidesSize,
    selectSlide,
    addSlide,
    duplicateSlide,
    deleteSlide,
    moveSlide,
    applyLayoutToActiveSlide,
    updateSlideProps,
    applyTransitionToAllSlides,
    getNextAnimationOrder,
    selectElements,
    toggleSelectElement,
    clearSelection,
    selectAllOnSlide,
    addElement,
    updateElement,
    updateElementsBatch,
    deleteSelectedElements,
    duplicateSelectedElements,
    copySelected,
    pasteClipboard,
    bringToFront,
    sendToBack,
    stepForward: (id) => stepLayer(id, 1),
    stepBackward: (id) => stepLayer(id, -1),
    alignSelected,
    pushHistory,
    undo,
    redo,
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    saveDraft,
    saveToProfile,
    togglePrivacy,
    loadSharedPresets,
    saveSharedPresets,
    loadSharedPresetFolders,
    saveSharedPresetFolders,
    getDeckPlainText
  };
})(window);
