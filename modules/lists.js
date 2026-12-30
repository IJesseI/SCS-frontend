/* Модуль списков как в Word — автонумерация, маркеры, подпункты (Tab / Shift+Tab), защита первой строки и Enter */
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
  if (!sel || sel.rangeCount === 0) return { page, li: null, list: null, sel: null };
  let node = sel.anchorNode;
  if (node && node.nodeType === 3) node = node.parentElement;
  const li = node?.closest?.("li");
  const list = node?.closest?.("ul, ol");
  if (list && page.contains(list)) {
    return { page, li, list, sel };
  }
  return { page, li: null, list: null, sel };
}

function clearListStyleClasses(listEl) {
  if (!listEl) return;
  Object.values(window.SCS_LIST_STYLES).forEach(st => listEl.classList.remove(st.cls));
}

function getSelectedListItems(list, sel) {
  if (!list || !sel || sel.rangeCount === 0) return [];
  const range = sel.getRangeAt(0);
  const allItems = Array.from(list.children).filter(el => el.tagName === "LI");
  if (sel.isCollapsed) {
    let node = sel.anchorNode;
    if (node && node.nodeType === 3) node = node.parentElement;
    const currentLi = node?.closest?.("li");
    return currentLi && currentLi.parentElement === list ? [currentLi] : [];
  }
  return allItems.filter(li => range.intersectsNode(li));
}

window.applyWordList = function (styleKey) {
  const cfg = window.SCS_LIST_STYLES[styleKey];
  if (!cfg) return;

  const page = getActivePage();
  page.focus();

  const info = getClosestListInfo();
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;

  // 1. Если мы НЕ внутри списка — создаём новый список вручную (не ломает первую строку!)
  if (!info?.list) {
    const range = sel.getRangeAt(0);
    const listEl = document.createElement(cfg.type);
    listEl.className = cfg.cls;

    if (!sel.isCollapsed) {
      const li = document.createElement("li");
      li.appendChild(range.extractContents());
      listEl.appendChild(li);
      range.insertNode(listEl);

      const newRange = document.createRange();
      newRange.selectNodeContents(li);
      newRange.collapse(false);
      sel.removeAllRanges();
      sel.addRange(newRange);
    } else {
      const li = document.createElement("li");
      const zwsp = document.createTextNode("\u200B");
      li.appendChild(zwsp);
      listEl.appendChild(li);
      range.insertNode(listEl);

      const newRange = document.createRange();
      newRange.setStart(zwsp, 1);
      newRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(newRange);
    }

    if (typeof updateFormatToolbarState === "function") updateFormatToolbarState();
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
    return;
  }

  // 2. Если мы уже ВНУТРИ списка — меняем только выделенные пункты (или текущий), не трогая остальные
  const list = info.list;
  const allItems = Array.from(list.children).filter(el => el.tagName === "LI");
  const targetItems = getSelectedListItems(list, sel);

  if (targetItems.length === 0 || targetItems.length === allItems.length) {
    // Если в списке один пункт или выделено всё — меняем сам тег списка при необходимости
    if (list.tagName.toLowerCase() !== cfg.type) {
      const newList = document.createElement(cfg.type);
      newList.className = cfg.cls;
      while (list.firstChild) newList.appendChild(list.firstChild);
      list.replaceWith(newList);

      const focusLi = newList.querySelector("li");
      if (focusLi) {
        const r = document.createRange();
        r.selectNodeContents(focusLi);
        r.collapse(false);
        sel.removeAllRanges();
        sel.addRange(r);
      }
    } else {
      clearListStyleClasses(list);
      list.classList.add(cfg.cls);
    }
  } else {
    // Разбиваем список на части: «до», «новый стиль» и «после»
    const firstIdx = allItems.indexOf(targetItems[0]);
    const lastIdx = allItems.indexOf(targetItems[targetItems.length - 1]);

    const newList = document.createElement(cfg.type);
    newList.className = cfg.cls;
    targetItems.forEach(li => newList.appendChild(li));

    if (lastIdx < allItems.length - 1) {
      const afterList = document.createElement(list.tagName.toLowerCase());
      afterList.className = list.className;
      for (let i = lastIdx + 1; i < allItems.length; i++) {
        afterList.appendChild(allItems[i]);
      }
      list.after(afterList);
    }

    if (firstIdx === 0) {
      list.before(newList);
      if (list.children.length === 0) list.remove();
    } else {
      list.after(newList);
    }

    const focusLi = newList.querySelector("li");
    if (focusLi) {
      const r = document.createRange();
      r.selectNodeContents(focusLi);
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
    }
  }

  if (typeof updateFormatToolbarState === "function") updateFormatToolbarState();
  if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
};

window.toggleDefaultBulletList = function () {
  const info = getClosestListInfo();
  if (info?.list && info.list.tagName === "UL") {
    document.execCommand("insertUnorderedList", false, null);
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
  } else {
    window.applyWordList("ul-disc");
  }
};

window.toggleDefaultNumberList = function () {
  const info = getClosestListInfo();
  if (info?.list && info.list.tagName === "OL") {
    document.execCommand("insertOrderedList", false, null);
    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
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

/* Поддержка Tab / Shift+Tab и защита Enter (чтобы список не ломался без пробела) */
document.addEventListener("keydown", (e) => {
  const target = e.target;
  if (!target || !target.closest || !target.closest(".word-sheet")) return;
  if (target.closest(".doc-table")) return;

  const info = getClosestListInfo();
  if (!info?.li) return;

  if (e.key === "Tab") {
    e.preventDefault();
    if (e.shiftKey) window.outdentListItem();
    else window.indentListItem();
    return;
  }

  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    const isEmpty =
      (info.li.textContent || "").replace(/\u200B/g, "").trim() === "" &&
      !info.li.querySelector("img, table, .doc-math");

    if (isEmpty) {
      const p = document.createElement("p");
      p.innerHTML = "<br>";

      // Если после пустого пункта остались следующие пункты — аккуратно разрываем список
      const nextSiblings = [];
      let sib = info.li.nextElementSibling;
      while (sib) {
        const next = sib.nextElementSibling;
        if (sib.tagName === "LI") nextSiblings.push(sib);
        sib = next;
      }

      info.li.remove();
      info.list.after(p);

      if (nextSiblings.length) {
        const tailList = document.createElement(info.list.tagName.toLowerCase());
        tailList.className = info.list.className;
        nextSiblings.forEach(item => tailList.appendChild(item));
        p.after(tailList);
      }
      if (!info.list.querySelector("li")) info.list.remove();

      const range = document.createRange();
      range.setStart(p, 0);
      range.collapse(true);
      info.sel.removeAllRanges();
      info.sel.addRange(range);
    } else {
      const selRange = info.sel.getRangeAt(0);
      if (!selRange.collapsed) selRange.deleteContents();

      const tailRange = document.createRange();
      tailRange.setStart(selRange.endContainer, selRange.endOffset);
      tailRange.setEnd(info.li, info.li.childNodes.length);
      const tailFrag = tailRange.extractContents();

      // Убираем хвостовой <br> в старом пункте, если в нём остался текст
      if (!(info.li.textContent || "").replace(/\u200B/g, "").trim() && !info.li.querySelector("br, img, .doc-math")) {
        info.li.appendChild(document.createTextNode("\u200B"));
      }

      const newLi = document.createElement("li");
      newLi.appendChild(tailFrag);
      const hasTailContent =
        (newLi.textContent || "").replace(/\u200B/g, "").trim().length > 0 ||
        Boolean(newLi.querySelector("img, table, .doc-math"));
      let caretNode = null;
      if (!hasTailContent) {
        newLi.innerHTML = "";
        caretNode = document.createTextNode("\u200B");
        newLi.appendChild(caretNode);
      }
      info.li.after(newLi);

      const range = document.createRange();
      if (caretNode) {
        range.setStart(caretNode, 1);
      } else {
        range.setStart(newLi, 0);
      }
      range.collapse(true);
      info.sel.removeAllRanges();
      info.sel.addRange(range);
    }

    if (typeof saveDocumentDraft === "function") saveDocumentDraft(true);
  }
}, true);
