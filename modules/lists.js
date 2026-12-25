/* Модуль списков как в Word — автонумерация, маркеры и многоуровневые подпункты (Tab / Shift+Tab) */
window.SCSModules = window.SCSModules || {};

window.SCS_LIST_STYLES = {
  // Маркированные
  "ul-disc": { type: "ul", cls: "scs-list-disc", label: "• Точки" },
  "ul-circle": { type: "ul", cls: "scs-list-circle", label: "○ Кружки" },
  "ul-square": { type: "ul", cls: "scs-list-square", label: "▪ Квадраты" },
  "ul-dash": { type: "ul", cls: "scs-list-dash", label: "— Тире" },
  "ul-check": { type: "ul", cls: "scs-list-check", label: "✓ Галочки" },
  // Нумерованные
  "ol-dec": { type: "ol", cls: "scs-list-dec", label: "1. 2. 3. (Числа)" },
  "ol-paren": { type: "ol", cls: "scs-list-paren", label: "1) 2) 3) (Со скобкой)" },
  "ol-multi": { type: "ol", cls: "scs-list-multi", label: "1.1. 1.2. (Многоуровневый)" },
  "ol-roman": { type: "ol", cls: "scs-list-roman", label: "I. II. III. (Римские)" },
  "ol-alpha": { type: "ol", cls: "scs-list-alpha", label: "a) b) c) (Латиница)" },
  "ol-rus": { type: "ol", cls: "scs-list-rus", label: "а) б) в) (Кириллица)" }
};

function getClosestListInfo() {
  const page = typeof getActivePage === "function" ? getActivePage() : null;
  if (!page) return null;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  let node = sel.anchorNode;
  if (node && node.nodeType === 3) node = node.parentElement;
  const li = node?.closest?.("li");
  const list = node?.closest?.("ul, ol");
  if (list && page.contains(list)) {
    return { page, li, list };
  }
  return { page, li: null, list: null };
}

function clearListStyleClasses(listEl) {
  if (!listEl) return;
  Object.values(window.SCS_LIST_STYLES).forEach(st => listEl.classList.remove(st.cls));
}

window.applyWordList = function (styleKey) {
  const cfg = window.SCS_LIST_STYLES[styleKey];
  if (!cfg) return;

  const page = getActivePage();
  page.focus();

  const info = getClosestListInfo();
  const cmd = cfg.type === "ol" ? "insertOrderedList" : "insertUnorderedList";

  // Если уже находимся в списке нужного типа — просто меняем стиль маркера/нумерации
  if (info?.list && info.list.tagName.toLowerCase() === cfg.type) {
    clearListStyleClasses(info.list);
    info.list.classList.add(cfg.cls);
  } else {
    document.execCommand(cmd, false, null);
    const updated = getClosestListInfo();
    if (updated?.list) {
      clearListStyleClasses(updated.list);
      updated.list.classList.add(cfg.cls);
    }
  }

  if (typeof updateFormatToolbarState === "function") updateFormatToolbarState();
  if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
};

window.toggleDefaultBulletList = function () {
  const info = getClosestListInfo();
  if (info?.list && info.list.tagName === "UL") {
    document.execCommand("insertUnorderedList", false, null);
  } else {
    window.applyWordList("ul-disc");
  }
};

window.toggleDefaultNumberList = function () {
  const info = getClosestListInfo();
  if (info?.list && info.list.tagName === "OL") {
    document.execCommand("insertOrderedList", false, null);
  } else {
    window.applyWordList("ol-dec");
  }
};

window.indentListItem = function () {
  const page = getActivePage();
  page.focus();
  const info = getClosestListInfo();
  if (!info?.list) return;

  const parentStyleClass = Array.from(info.list.classList).find(c => c.startsWith("scs-list-"));
  document.execCommand("indent", false, null);

  // Сохраняем стиль нумерации/маркеров на созданном вложенном подсписке
  const after = getClosestListInfo();
  if (after?.list && parentStyleClass) {
    after.list.classList.add(parentStyleClass);
  }
  if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
};

window.outdentListItem = function () {
  const page = getActivePage();
  page.focus();
  const info = getClosestListInfo();
  if (!info?.list) return;
  document.execCommand("outdent", false, null);
  if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
};

/* Поддержка Tab / Shift+Tab внутри списков для создания и подъёма подпунктов */
document.addEventListener("keydown", (e) => {
  if (e.key !== "Tab") return;
  const target = e.target;
  if (!target || !target.closest || !target.closest(".word-sheet")) return;
  // Не перехватываем Tab внутри таблиц
  if (target.closest(".doc-table")) return;

  const info = getClosestListInfo();
  if (info?.li) {
    e.preventDefault();
    if (e.shiftKey) window.outdentListItem();
    else window.indentListItem();
  }
}, true);
