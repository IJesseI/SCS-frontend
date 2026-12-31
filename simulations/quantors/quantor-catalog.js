/* SCS Platform — Каталог математических кванторов и логических операций (8 подкатегорий, 75 операторов) */
(function (global) {
  "use strict";

  const SUBCATEGORIES = [
    { id: "logic", label: "Логика", color: "#e11d48", desc: "Следствие (P ⇒ y = 7), правила вывода и булевы связки" },
    { id: "fol", label: "Классические", color: "#db2777", desc: "Кванторы логики 1-го порядка, дескрипции и чередование" },
    { id: "cardinal", label: "Кардинальные", color: "#9333ea", desc: "Обобщённые кванторы численности (Мостовский–Линдстрём–Хэртиг)" },
    { id: "sets", label: "Множества", color: "#2563eb", desc: "Произвольные множества {x | P(x)}, ℝ/ℤ/ℕ/ℚ, интервалы и операции" },
    { id: "prob", label: "Вероятность", color: "#0891b2", desc: "Мера, вероятностные кванторы, моменты и энтропия" },
    { id: "opt", label: "Оптимизация", color: "#059669", desc: "Экстремумы, Парето, неподвижные точки, порядок и интеграл" },
    { id: "temporal", label: "Темпоральные", color: "#d97706", desc: "Линейная темпоральная логика (LTL) и асимптотические фильтры" },
    { id: "spatial", label: "Пространство", color: "#4f46e5", desc: "Метрические окрестности, шары, диаметр, градиент и лапласиан" }
  ];

  const COLORS = Object.fromEntries(SUBCATEGORIES.map(s => [s.id, s.color]));

  function def(subcat, symbol, title, desc, example, parts, defaults, toPython, extra = null) {
    return {
      cat: "quantors",
      subcat,
      color: COLORS[subcat] || "#e11d48",
      symbol,
      title,
      desc,
      example,
      parts,
      defaults,
      toPython,
      ...(extra || {})
    };
  }

  /* =====================================================================
     МАТЕМАТИЧЕСКИЕ КВАНТОРЫ, МНОЖЕСТВА, СЛЕДСТВИЯ И ЛОГИЧЕСКИЕ ОПЕРАЦИИ
     ===================================================================== */
  const BLOCKS = {
    /* ---------- 1. ЛОГИЧЕСКИЕ ОПЕРАЦИИ И СЛЕДСТВИЯ (21) ---------- */
    q_deduce: def(
      "logic", "⇒", "Следствие (Если P ⇒ y = значение)",
      "Правило вывода: если логическое условие P истинно (True), переменной y присваивается заданное значение (иначе None).",
      "all_ok ⇒ y = 7  (при True: y = 7)",
      [{ f: "cond", w: 96 }, "⇒", { f: "res", w: 46 }, "=", { f: "val", w: 88 }],
      { cond: "all_ok", res: "y", val: "7" },
      (f, pad) => `${pad}${f.res || "y"} = Q.deduce(${f.cond || "all_ok"}, ${f.val || "7"})`
    ),
    q_ite: def(
      "logic", "⇒|", "Ветвление следствия (P ⇒ a иначе b)",
      "Условное выражение: если P истинно — переменная получает значение a, если ложно — значение b.",
      "all_ok ⇒ 7 иначе 0 → y",
      [{ f: "cond", w: 84 }, "⇒", { f: "tVal", w: 62 }, "иначе", { f: "eVal", w: 62 }, "→", { f: "res", w: 46 }],
      { cond: "all_ok", tVal: "7", eVal: "0", res: "y" },
      (f, pad) => `${pad}${f.res || "y"} = Q.ite(${f.cond || "all_ok"}, ${f.tVal || "7"}, ${f.eVal || "0"})`
    ),
    q_implies_do: def(
      "logic", "⇒{}", "Блок следствия (Из P следует { ... })",
      "Контейнер вывода: если P истинно (True), выполняются все вложенные внутрь блоки (присваивания, вывод, графики).",
      "Из all_ok ⇒ { y = 7; show('y', y) }",
      ["Из", { f: "cond", w: 120 }, "⇒ выполнить:"],
      { cond: "all_ok" },
      (f, pad, _q, blk, indent, customDefs, recurse) => {
        const out = [`${pad}if ${f.cond || "all_ok"}:`];
        if (blk?.children?.length) {
          blk.children.forEach(ch => out.push(...recurse(ch, indent + 4, customDefs)));
        } else {
          out.push(`${pad}    pass`);
        }
        return out;
      },
      { isContainer: true }
    ),
    q_cases: def(
      "logic", "Cases", "Система правил (P₁ ⇒ v₁ | P₂ ⇒ v₂ | иначе v₀)",
      "Кусочное логическое правило: проверяет по очереди P₁ и P₂ и возвращает соответствующее значение (или v₀ по умолчанию).",
      "x>5 ⇒ 10 | x>0 ⇒ 5 | иначе 0 → y",
      ["Если", { f: "c1", w: 66 }, "⇒", { f: "v1", w: 46 }, ";", { f: "c2", w: 66 }, "⇒", { f: "v2", w: 46 }, "; иначе", { f: "fb", w: 46 }, "→", { f: "res", w: 44 }],
      { c1: "all_ok", v1: "7", c2: "found", v2: "3", fb: "0", res: "y" },
      (f, pad) => `${pad}${f.res || "y"} = Q.cases(${f.c1 || "False"}, ${f.v1 || "1"}, ${f.c2 || "False"}, ${f.v2 || "0"}, ${f.fb || "0"})`
    ),
    q_modus_ponens: def(
      "logic", "⊢", "Modus Ponens (P и P→Q ⊢ значение)",
      "Классическое правило вывода: если посылка P истинна и импликация P → Q истинна, выводит заданное значение.",
      "P=True, (P→Q)=True ⊢ y = 7",
      [{ f: "p", w: 66 }, "и", { f: "pq", w: 66 }, "⊢", { f: "res", w: 46 }, "=", { f: "val", w: 68 }],
      { p: "all_ok", pq: "True", res: "y", val: "7" },
      (f, pad) => `${pad}${f.res || "y"} = Q.modus_ponens(${f.p || "p"}, ${f.pq || "pq"}, ${f.val || "7"})`
    ),
    q_modus_tollens: def(
      "logic", "⊢¬", "Modus Tollens (¬Q и P→Q ⊢ ¬P)",
      "Правило отрицания следствия: если Q ложно (¬Q = True) и верно P → Q, то логически следует ¬P.",
      "¬Q=True, (P→Q)=True ⊢ ¬P = True",
      ["¬Q:", { f: "notQ", w: 66 }, "и P→Q:", { f: "pq", w: 66 }, "⊢ ¬P →", { f: "res", w: 50 }],
      { notQ: "not_q", pq: "pq", res: "not_p" },
      (f, pad) => `${pad}${f.res || "not_p"} = Q.modus_tollens(${f.notQ || "False"}, ${f.pq || "True"})`
    ),
    q_assert_rule: def(
      "logic", "⊢!", "Проверка аксиомы / утверждения",
      "Проверяет истинность формулы P и сразу выводит в результат карточку и лог «Выполнено» или «Нарушено».",
      "⊢! (all_ok, 'Аксиома') ⇒ Выполнено",
      ["Аксиома", { f: "label", w: 92 }, ":", { f: "cond", w: 96 }, "→", { f: "res", w: 48 }],
      { label: "Условие", cond: "all_ok", res: "ok" },
      (f, pad, q) => `${pad}${f.res || "ok"} = Q.assert_rule(${f.cond || "all_ok"}, ${q(f.label || "Условие")})`
    ),
    q_compare: def(
      "logic", "⋚", "Предикат сравнения (a op b → p)",
      "Сравнивает два значения и сохраняет булев результат (True / False) для последующей логики и следствий.",
      "x ≥ π → p  (при x=4: p = True)",
      [{ f: "a", w: 68 }, { f: "op", w: 52, kind: "select", opts: [
        { v: ">=", l: "≥" }, { v: "<=", l: "≤" }, { v: ">", l: ">" },
        { v: "<", l: "<" }, { v: "==", l: "=" }, { v: "!=", l: "≠" }
      ] }, { f: "b", w: 68 }, "→", { f: "res", w: 48 }],
      { a: "x", op: ">=", b: "0", res: "p" },
      (f, pad) => `${pad}${f.res || "p"} = ${f.a || "x"} ${f.op || ">="} ${f.b || "0"}`
    ),
    q_bool_const: def(
      "logic", "⊤/⊥", "Логическая константа (Истина / Ложь)",
      "Задаёт булеву переменную со значением ⊤ (True) или ⊥ (False).",
      "p = ⊤ (True)",
      ["Задать", { f: "res", w: 54 }, "=", { f: "val", w: 88, kind: "select", opts: [
        { v: "True", l: "⊤ Истина (True)" },
        { v: "False", l: "⊥ Ложь (False)" }
      ] }],
      { res: "p", val: "True" },
      (f, pad) => `${pad}${f.res || "p"} = ${String(f.val) === "False" ? "False" : "True"}`
    ),
    q_neg: def(
      "logic", "¬", "Отрицание (НЕ)",
      "Логическое отрицание ¬P: истинно тогда и только тогда, когда высказывание P ложно.",
      "¬(3 > 5)  ⇒  True",
      ["¬(", { f: "p", w: 120 }, ") →", { f: "res", w: 50 }],
      { p: "a", res: "r" },
      (f, pad) => `${pad}${f.res || "r"} = Q.neg(${f.p || "a"})`
    ),
    q_conj: def(
      "logic", "∧", "Конъюнкция (И)",
      "Логическое И (P ∧ Q): истинно тогда и только тогда, когда оба высказывания истинны.",
      "(3 > 1) ∧ (4 > 2)  ⇒  True",
      [{ f: "p", w: 80 }, "∧", { f: "q", w: 80 }, "→", { f: "res", w: 50 }],
      { p: "a", q: "b", res: "r" },
      (f, pad) => `${pad}${f.res || "r"} = Q.conj(${f.p || "a"}, ${f.q || "b"})`
    ),
    q_disj: def(
      "logic", "∨", "Дизъюнкция (ИЛИ)",
      "Логическое ИЛИ (P ∨ Q): истинно, если истинно хотя бы одно из высказываний P или Q.",
      "(1 > 5) ∨ (2 == 2)  ⇒  True",
      [{ f: "p", w: 80 }, "∨", { f: "q", w: 80 }, "→", { f: "res", w: 50 }],
      { p: "a", q: "b", res: "r" },
      (f, pad) => `${pad}${f.res || "r"} = Q.disj(${f.p || "a"}, ${f.q || "b"})`
    ),
    q_impl: def(
      "logic", "→", "Импликация (Если… то)",
      "Материальная импликация P → Q (эквивалентна ¬P ∨ Q): ложна только при P = True и Q = False.",
      "(x > 5) → (x > 0)  ⇒  True",
      [{ f: "p", w: 80 }, "→", { f: "q", w: 80 }, "⇒", { f: "res", w: 50 }],
      { p: "a", q: "b", res: "r" },
      (f, pad) => `${pad}${f.res || "r"} = Q.impl(${f.p || "a"}, ${f.q || "b"})`
    ),
    q_equiv: def(
      "logic", "↔", "Эквиваленция (Тогда и только тогда)",
      "Биимпликация P ↔ Q: истинна, когда P и Q имеют одинаковое истинностное значение.",
      "(2 + 2 == 4) ↔ (3 < 5)  ⇒  True",
      [{ f: "p", w: 80 }, "↔", { f: "q", w: 80 }, "→", { f: "res", w: 50 }],
      { p: "a", q: "b", res: "r" },
      (f, pad) => `${pad}${f.res || "r"} = Q.equiv(${f.p || "a"}, ${f.q || "b"})`
    ),
    q_xor: def(
      "logic", "⊕", "Исключающее ИЛИ (XOR)",
      "Сложение по модулю 2 (P ⊕ Q): истинно тогда и только тогда, когда истинно ровно одно из P, Q.",
      "True ⊕ False  ⇒  True",
      [{ f: "p", w: 80 }, "⊕", { f: "q", w: 80 }, "→", { f: "res", w: 50 }],
      { p: "a", q: "b", res: "r" },
      (f, pad) => `${pad}${f.res || "r"} = Q.xor(${f.p || "a"}, ${f.q || "b"})`
    ),
    q_nand: def(
      "logic", "↑", "Штрих Шеффера (И-НЕ / NAND)",
      "Антиконъюнкция ¬(P ∧ Q): функционально полная связка; ложна только если оба операнда истинны.",
      "True ↑ True  ⇒  False",
      [{ f: "p", w: 80 }, "↑", { f: "q", w: 80 }, "→", { f: "res", w: 50 }],
      { p: "a", q: "b", res: "r" },
      (f, pad) => `${pad}${f.res || "r"} = Q.nand(${f.p || "a"}, ${f.q || "b"})`
    ),
    q_nor: def(
      "logic", "↓", "Стрелка Пирса (ИЛИ-НЕ / NOR)",
      "Антидизъюнкция ¬(P ∨ Q): функционально полная связка; истинна только если оба операнда ложны.",
      "False ↓ False  ⇒  True",
      [{ f: "p", w: 80 }, "↓", { f: "q", w: 80 }, "→", { f: "res", w: 50 }],
      { p: "a", q: "b", res: "r" },
      (f, pad) => `${pad}${f.res || "r"} = Q.nor(${f.p || "a"}, ${f.q || "b"})`
    ),
    q_nimpl: def(
      "logic", "↛", "Коимпликация / Абъюнкция (P ∧ ¬Q)",
      "Отрицание импликации ¬(P → Q): истинно только если P истинно, а Q ложно.",
      "True ↛ False  ⇒  True",
      [{ f: "p", w: 80 }, "↛", { f: "q", w: 80 }, "→", { f: "res", w: 50 }],
      { p: "a", q: "b", res: "r" },
      (f, pad) => `${pad}${f.res || "r"} = Q.nimpl(${f.p || "a"}, ${f.q || "b"})`
    ),
    q_conv_impl: def(
      "logic", "←", "Обратная импликация (Q → P)",
      "Обратная импликация P ← Q (P является необходимым условием для Q): P ∨ ¬Q.",
      "False ← True  ⇒  False",
      [{ f: "p", w: 80 }, "←", { f: "q", w: 80 }, "→", { f: "res", w: 50 }],
      { p: "a", q: "b", res: "r" },
      (f, pad) => `${pad}${f.res || "r"} = Q.conv_impl(${f.p || "a"}, ${f.q || "b"})`
    ),
    q_big_and: def(
      "logic", "⋀", "Большая конъюнкция (И по списку)",
      "Обобщённая конъюнкция ⋀ᵢ Pᵢ: истинна, если все булевы элементы списка истинны.",
      "⋀ [True, 2 > 1, 5 > 0]  ⇒  True",
      ["⋀", { f: "vals", w: 120 }, "→", { f: "res", w: 50 }],
      { vals: "checks", res: "all_true" },
      (f, pad) => `${pad}${f.res || "all_true"} = Q.big_and(${f.vals || "checks"})`
    ),
    q_big_or: def(
      "logic", "⋁", "Большая дизъюнкция (ИЛИ по списку)",
      "Обобщённая дизъюнкция ⋁ᵢ Pᵢ: истинна, если хотя бы один элемент списка истинен.",
      "⋁ [False, 3 == 3]  ⇒  True",
      ["⋁", { f: "vals", w: 120 }, "→", { f: "res", w: 50 }],
      { vals: "checks", res: "any_true" },
      (f, pad) => `${pad}${f.res || "any_true"} = Q.big_or(${f.vals || "checks"})`
    ),

    /* ---------- 2. КЛАССИЧЕСКИЕ КВАНТОРЫ (ЛОГИКА 1-ГО ПОРЯДКА) (11) ---------- */
    q_forall: def(
      "fol", "∀", "Квантор всеобщности (Для всех)",
      "∀x ∈ D: P(x) — истинно, если предикат P(x) выполняется для каждого элемента области D.",
      "∀x ∈ [2, 4, 6]: x % 2 == 0  ⇒  True",
      ["∀", { f: "x", w: 34 }, "∈", { f: "domain", w: 68 }, ":", { f: "cond", w: 112 }, "→", { f: "res", w: 52 }],
      { x: "x", domain: "items", cond: "x >= 0", res: "all_ok" },
      (f, pad) => `${pad}${f.res || "all_ok"} = Q.forall(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.cond || "True"})`
    ),
    q_exists: def(
      "fol", "∃", "Квантор существования (Существует)",
      "∃x ∈ D: P(x) — истинно, если в области D найдётся хотя бы один элемент с P(x).",
      "∃x ∈ [1, 3, 4]: x % 2 == 0  ⇒  True",
      ["∃", { f: "x", w: 34 }, "∈", { f: "domain", w: 68 }, ":", { f: "cond", w: 112 }, "→", { f: "res", w: 52 }],
      { x: "x", domain: "items", cond: "x > 5", res: "found" },
      (f, pad) => `${pad}${f.res || "found"} = Q.exists(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.cond || "False"})`
    ),
    q_not_exists: def(
      "fol", "∄", "Квантор несуществования (Нет ни одного)",
      "∄x ∈ D: P(x) (¬∃x P(x)) — истинно, если ни один элемент области D не удовлетворяет P(x).",
      "∄x ∈ [1, 2, 3]: x < 0  ⇒  True",
      ["∄", { f: "x", w: 34 }, "∈", { f: "domain", w: 68 }, ":", { f: "cond", w: 112 }, "→", { f: "res", w: 52 }],
      { x: "x", domain: "items", cond: "x < 0", res: "none_bad" },
      (f, pad) => `${pad}${f.res || "none_bad"} = Q.not_exists(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.cond || "False"})`
    ),
    q_exists_unique: def(
      "fol", "∃!", "Квантор единственности (Ровно один)",
      "∃!x ∈ D: P(x) — истинно, если существует один и только один элемент со свойством P(x).",
      "∃!x ∈ [1, 2, 3]: x == 2  ⇒  True",
      ["∃!", { f: "x", w: 34 }, "∈", { f: "domain", w: 68 }, ":", { f: "cond", w: 112 }, "→", { f: "res", w: 52 }],
      { x: "x", domain: "items", cond: "x == 5", res: "uniq" },
      (f, pad) => `${pad}${f.res || "uniq"} = Q.exists_unique(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.cond || "False"})`
    ),
    q_at_most_one: def(
      "fol", "∃≤1", "Не более одного (Аффинная уникальность)",
      "∃≤1 x ∈ D: P(x) — истинно, если свойству P(x) удовлетворяют 0 или 1 элемент (уникальность без существования).",
      "∃≤1 x ∈ [1, 2]: x > 5  ⇒  True",
      ["∃≤1", { f: "x", w: 34 }, "∈", { f: "domain", w: 66 }, ":", { f: "cond", w: 108 }, "→", { f: "res", w: 50 }],
      { x: "x", domain: "items", cond: "x > 5", res: "amo" },
      (f, pad) => `${pad}${f.res || "amo"} = Q.at_most_one(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.cond || "False"})`
    ),
    q_forall_impl: def(
      "fol", "∀→", "Ограниченная всеобщность (Все A суть B)",
      "∀x ∈ D: A(x) → B(x) — универсальный силлогистический квантор: каждый элемент с A(x) обладает и B(x).",
      "∀x∈[1..6]: (x%4==0)→(x%2==0)  ⇒  True",
      ["∀", { f: "x", w: 30 }, "∈", { f: "domain", w: 58 }, ":", { f: "a", w: 72 }, "→", { f: "b", w: 72 }, "⇒", { f: "res", w: 46 }],
      { x: "x", domain: "items", a: "x > 2", b: "x > 0", res: "ok" },
      (f, pad) => `${pad}${f.res || "ok"} = Q.forall_impl(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.a || "True"}, lambda ${f.x || "x"}: ${f.b || "True"})`
    ),
    q_exists_and: def(
      "fol", "∃∧", "Ограниченное существование (Некоторые A суть B)",
      "∃x ∈ D: A(x) ∧ B(x) — существует элемент области D, одновременно удовлетворяющий A и B.",
      "∃x∈[1..6]: (x>3)∧(x%2==0)  ⇒  True",
      ["∃", { f: "x", w: 30 }, "∈", { f: "domain", w: 58 }, ":", { f: "a", w: 72 }, "∧", { f: "b", w: 72 }, "⇒", { f: "res", w: 46 }],
      { x: "x", domain: "items", a: "x > 2", b: "x < 10", res: "ok" },
      (f, pad) => `${pad}${f.res || "ok"} = Q.exists_and(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.a || "True"}, lambda ${f.x || "x"}: ${f.b || "True"})`
    ),
    q_iota: def(
      "fol", "ι", "Определённая дескрипция Рассела (ιx. P)",
      "Йота-оператор Пеано–Рассела: возвращает единственный элемент x ∈ D с P(x), либо None если их 0 или ≥2.",
      "ιx ∈ [1, 2, 3]: x**2 == 4  ⇒  2",
      ["ι", { f: "x", w: 34 }, "∈", { f: "domain", w: 68 }, ":", { f: "cond", w: 112 }, "→", { f: "res", w: 52 }],
      { x: "x", domain: "items", cond: "x == 2", res: "the_x" },
      (f, pad) => `${pad}${f.res || "the_x"} = Q.iota(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.cond || "True"})`
    ),
    q_hilbert_eps: def(
      "fol", "ε", "Эпсилон-квантор Гильберта (εx. P)",
      "Эпсилон-квантор (оператор выбора) Гильберта: возвращает свидетель x ∈ D с P(x), а если такого нет — произвольный элемент из D. Доступен как Q.hilbert_eps, Q.epsilon, Q.eps и Q.hilbert_epsilon.",
      "εx ∈ [1, 4, 6]: x > 3  ⇒  4",
      ["ε", { f: "x", w: 34 }, "∈", { f: "domain", w: 68 }, ":", { f: "cond", w: 112 }, "→", { f: "res", w: 52 }],
      { x: "x", domain: "items", cond: "x > 3", res: "wit" },
      (f, pad) => `${pad}${f.res || "wit"} = Q.hilbert_eps(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.cond || "True"})`
    ),
    q_forall2: def(
      "fol", "∀∀", "Бинарная всеобщность (∀x∈A ∀y∈B)",
      "Двойной квантор всеобщности: бинарное отношение R(x, y) истинно для всех пар (x, y) ∈ A × B.",
      "∀x∈[1,2] ∀y∈[3,4]: x < y  ⇒  True",
      ["∀", { f: "x", w: 28 }, "∈", { f: "domA", w: 54 }, "∀", { f: "y", w: 28 }, "∈", { f: "domB", w: 54 }, ":", { f: "rel", w: 80 }, "→", { f: "res", w: 46 }],
      { x: "x", domA: "A", y: "y", domB: "B", rel: "x <= y", res: "ok" },
      (f, pad) => `${pad}${f.res || "ok"} = Q.forall2(${f.domA || "A"}, ${f.domB || "B"}, lambda ${f.x || "x"}, ${f.y || "y"}: ${f.rel || "True"})`
    ),
    q_forall_exists: def(
      "fol", "∀∃", "Кванторная альтернация (∀x∈A ∃y∈B)",
      "Чередование кванторов: для каждого x ∈ A найдётся y ∈ B, такой что R(x, y) (как в ε-δ определении предела).",
      "∀x∈[1,2] ∃y∈[2,3]: y > x  ⇒  True",
      ["∀", { f: "x", w: 28 }, "∈", { f: "domA", w: 54 }, "∃", { f: "y", w: 28 }, "∈", { f: "domB", w: 54 }, ":", { f: "rel", w: 80 }, "→", { f: "res", w: 46 }],
      { x: "x", domA: "A", y: "y", domB: "B", rel: "y > x", res: "ok" },
      (f, pad) => `${pad}${f.res || "ok"} = Q.forall_exists(${f.domA || "A"}, ${f.domB || "B"}, lambda ${f.x || "x"}, ${f.y || "y"}: ${f.rel || "True"})`
    ),

    /* ---------- 3. КАРДИНАЛЬНЫЕ И ОБОБЩЁННЫЕ КВАНТОРЫ (10) ---------- */
    q_count_where: def(
      "cardinal", "#", "Счётный квантор (Мощность |{x : P}|)",
      "Число элементов области D, удовлетворяющих предикату P(x).",
      "#{x ∈ [1, 2, 3, 4] | x > 2}  ⇒  2",
      ["#{", { f: "x", w: 32 }, "∈", { f: "domain", w: 66 }, "|", { f: "cond", w: 105 }, "} →", { f: "res", w: 50 }],
      { x: "x", domain: "items", cond: "x > 0", res: "cnt" },
      (f, pad) => `${pad}${f.res || "cnt"} = Q.count_where(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.cond || "True"})`
    ),
    q_at_least: def(
      "cardinal", "∃≥k", "Квантор «не менее k» (At least k)",
      "Кардинальный квантор ∃≥k x ∈ D: P(x) — истинно, если |{x : P(x)}| ≥ k.",
      "∃≥2 x ∈ [1, 3, 5]: x > 1  ⇒  True",
      ["∃≥", { f: "k", w: 36 }, { f: "x", w: 30 }, "∈", { f: "domain", w: 62 }, ":", { f: "cond", w: 96 }, "→", { f: "res", w: 48 }],
      { k: "2", x: "x", domain: "items", cond: "x > 0", res: "ok" },
      (f, pad) => `${pad}${f.res || "ok"} = Q.at_least(${f.domain || "items"}, ${f.k || "2"}, lambda ${f.x || "x"}: ${f.cond || "True"})`
    ),
    q_at_most: def(
      "cardinal", "∃≤k", "Квантор «не более k» (At most k)",
      "Кардинальный квантор ∃≤k x ∈ D: P(x) — истинно, если |{x : P(x)}| ≤ k.",
      "∃≤1 x ∈ [1, 2, 3]: x > 2  ⇒  True",
      ["∃≤", { f: "k", w: 36 }, { f: "x", w: 30 }, "∈", { f: "domain", w: 62 }, ":", { f: "cond", w: 96 }, "→", { f: "res", w: 48 }],
      { k: "2", x: "x", domain: "items", cond: "x < 0", res: "ok" },
      (f, pad) => `${pad}${f.res || "ok"} = Q.at_most(${f.domain || "items"}, ${f.k || "2"}, lambda ${f.x || "x"}: ${f.cond || "False"})`
    ),
    q_exactly: def(
      "cardinal", "∃=k", "Квантор «ровно k» (Exactly k)",
      "Точный численный квантор ∃=k x ∈ D: P(x) — истинно, если |{x : P(x)}| = k.",
      "∃=2 x ∈ [1, 2, 3, 4]: x % 2 == 0  ⇒  True",
      ["∃=", { f: "k", w: 36 }, { f: "x", w: 30 }, "∈", { f: "domain", w: 62 }, ":", { f: "cond", w: 96 }, "→", { f: "res", w: 48 }],
      { k: "2", x: "x", domain: "items", cond: "x > 0", res: "ok" },
      (f, pad) => `${pad}${f.res || "ok"} = Q.exactly(${f.domain || "items"}, ${f.k || "2"}, lambda ${f.x || "x"}: ${f.cond || "True"})`
    ),
    q_between_count: def(
      "cardinal", "∃[a,b]", "Интервальный счётный квантор",
      "Истинно, если число элементов с P(x) лежит в отрезке [a, b]: a ≤ |{x : P(x)}| ≤ b.",
      "∃[1,2] x ∈ [1, 2, 3]: x > 1  ⇒  True",
      ["∃[", { f: "a", w: 32 }, ",", { f: "b", w: 32 }, "]", { f: "x", w: 28 }, "∈", { f: "domain", w: 56 }, ":", { f: "cond", w: 86 }, "→", { f: "res", w: 46 }],
      { a: "1", b: "3", x: "x", domain: "items", cond: "x > 0", res: "ok" },
      (f, pad) => `${pad}${f.res || "ok"} = Q.between_count(${f.domain || "items"}, ${f.a || "1"}, ${f.b || "3"}, lambda ${f.x || "x"}: ${f.cond || "True"})`
    ),
    q_most: def(
      "cardinal", "Most", "Пропорциональный квантор (Доля ≥ p)",
      "Обобщённый квантор Мостовского–Решера: доля элементов с P(x) не меньше порога thr.",
      "Most(≥0.5) x ∈ [1, 2, 3]: x > 1  ⇒  True",
      ["Most", { f: "x", w: 32 }, "∈", { f: "domain", w: 62 }, "≥", { f: "thr", w: 42 }, ":", { f: "cond", w: 98 }, "→", { f: "res", w: 48 }],
      { x: "x", domain: "items", thr: "0.5", cond: "x > 0", res: "maj" },
      (f, pad) => `${pad}${f.res || "maj"} = Q.most(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.cond || "True"}, ${f.thr || "0.5"})`
    ),
    q_majority: def(
      "cardinal", "Q_M", "Квантор Решера (Строгое большинство)",
      "Классический квантор большинства Решера: |{x : P(x)}| > |{x : ¬P(x)}| (строго более половины).",
      "Q_M x ∈ [1, 2, 3]: x > 1  ⇒  True",
      ["Q_M", { f: "x", w: 32 }, "∈", { f: "domain", w: 66 }, ":", { f: "cond", w: 108 }, "→", { f: "res", w: 50 }],
      { x: "x", domain: "items", cond: "x > 0", res: "maj" },
      (f, pad) => `${pad}${f.res || "maj"} = Q.majority(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.cond || "True"})`
    ),
    q_parity_mod: def(
      "cardinal", "mod", "Модульный квантор счёта (≡ r mod m)",
      "Квантор чётности и модульного счёта из теории конечных моделей: |{x : P(x)}| ≡ r (mod m).",
      "#{x∈[1,2,3,4]|x>0} ≡ 0 (mod 2)  ⇒  True",
      ["#", { f: "x", w: 28 }, "∈", { f: "domain", w: 56 }, ":", { f: "cond", w: 80 }, "≡", { f: "r", w: 30 }, "mod", { f: "m", w: 30 }, "→", { f: "res", w: 46 }],
      { x: "x", domain: "items", cond: "x > 0", r: "0", m: "2", res: "even" },
      (f, pad) => `${pad}${f.res || "even"} = Q.parity_mod(${f.domain || "items"}, ${f.m || "2"}, ${f.r || "0"}, lambda ${f.x || "x"}: ${f.cond || "True"})`
    ),
    q_hartig: def(
      "cardinal", "Q_H", "Квантор Хэртига (Равномощность |A|=|B|)",
      "Квантор Хэртига (1962): истинно, если число элементов со свойством A равно числу элементов со свойством B.",
      "Q_H x∈[1..4]: (x%2==0) ∼ (x>2)  ⇒  True",
      ["Q_H", { f: "x", w: 28 }, "∈", { f: "domain", w: 56 }, ":", { f: "a", w: 74 }, "∼", { f: "b", w: 74 }, "→", { f: "res", w: 46 }],
      { x: "x", domain: "items", a: "x > 0", b: "x < 0", res: "eq_card" },
      (f, pad) => `${pad}${f.res || "eq_card"} = Q.hartig(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.a || "True"}, lambda ${f.x || "x"}: ${f.b || "True"})`
    ),
    q_more_than: def(
      "cardinal", "|A|>|B|", "Сравнительный квантор Решера (|A| > |B|)",
      "Истинно, если элементов со свойством A строго больше, чем элементов со свойством B.",
      "|{x>1}| > |{x<2}| в [1,2,3]  ⇒  True",
      ["|", { f: "a", w: 72 }, "| > |", { f: "b", w: 72 }, "| (", { f: "x", w: 28 }, "∈", { f: "domain", w: 56 }, ") →", { f: "res", w: 46 }],
      { a: "x > 0", b: "x < 0", x: "x", domain: "items", res: "more" },
      (f, pad) => `${pad}${f.res || "more"} = Q.more_than(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.a || "True"}, lambda ${f.x || "x"}: ${f.b || "False"})`
    ),

    /* ---------- 4. МНОЖЕСТВА И АГРЕГАЦИЯ (22) ---------- */
    q_set_notation: def(
      "sets", "{x|P}", "Задать любое множество (мат. запись)",
      "Задаёт произвольное множество в математической записи: {x | x >= π}, {x ∈ ℤ | x**2 < 20}, интервал [π, ∞) или {1, 2, 3}.",
      "A = {x | x >= π}:  4 ∈ A ⇒ True,  3 ∈ A ⇒ False",
      ["Множество", { f: "spec", w: 155 }, "→", { f: "res", w: 48 }],
      { spec: "{x | x >= π}", res: "A" },
      (f, pad, q) => `${pad}${f.res || "A"} = Q.math_set(${q(f.spec || "{x | x >= π}")})`
    ),
    q_set_builder: def(
      "sets", "{x∈U|P}", "Схема выделения {x ∈ U | P(x)}",
      "Создаёт подмножество любого универсума (ℝ, ℤ, ℕ, ℚ, интервала или другого множества) по произвольному предикату P(x).",
      "{x ∈ ℝ | x >= π}:  π ∈ A ⇒ True,  3.14 ∈ A ⇒ False",
      ["{", { f: "x", w: 30 }, "∈", { f: "universe", w: 54 }, "|", { f: "cond", w: 112 }, "} →", { f: "res", w: 48 }],
      { x: "x", universe: "ℝ", cond: "x >= π", res: "A" },
      (f, pad, q) => `${pad}${f.res || "A"} = Q.set_builder(${f.universe || "ℝ"}, lambda ${f.x || "x"}: ${f.cond || "True"}, cond=${q(f.cond || "True")})`
    ),
    q_num_set: def(
      "sets", "ℝ/ℤ/ℕ", "Числовое множество (ℝ, ℝ⁺, ℤ, ℕ, ℚ, ∅)",
      "Стандартные числовые универсумы математики: действительные ℝ, положительные ℝ⁺, целые ℤ, натуральные ℕ/ℕ₀, рациональные ℚ и пустое ∅.",
      "π ∈ ℝ ⇒ True,  π ∈ ℤ ⇒ False",
      ["Универсум", { f: "code", w: 138, kind: "select", opts: [
        { v: "R", l: "ℝ (действительные)" },
        { v: "R+", l: "ℝ⁺ (положительные)" },
        { v: "Z", l: "ℤ (целые)" },
        { v: "N", l: "ℕ (натуральные ≥1)" },
        { v: "N0", l: "ℕ₀ (целые ≥0)" },
        { v: "Q", l: "ℚ (рациональные)" },
        { v: "empty", l: "∅ (пустое)" }
      ] }, "→", { f: "res", w: 48 }],
      { code: "R", res: "U" },
      (f, pad, q) => `${pad}${f.res || "U"} = Q.universe(${q(f.code || "R")})`
    ),
    q_math_interval: def(
      "sets", "[a,b)", "Интервал / Луч на ℝ ([a, b], [π, ∞))",
      "Замкнутый отрезок, открытый интервал, полуинтервал или бесконечный луч с точным учётом открытых/замкнутых границ и ±∞.",
      "[π, ∞):  π ∈ I ⇒ True,  3 ∈ I ⇒ False",
      [
        { f: "lb", w: 38, kind: "select", opts: [{ v: "True", l: "[" }, { v: "False", l: "(" }] },
        { f: "lo", w: 48 }, ",", { f: "hi", w: 48 },
        { f: "rb", w: 38, kind: "select", opts: [{ v: "True", l: "]" }, { v: "False", l: ")" }] },
        "→", { f: "res", w: 48 }
      ],
      { lb: "True", lo: "π", hi: "∞", rb: "False", res: "I" },
      (f, pad) => `${pad}${f.res || "I"} = Q.math_interval(${f.lo || "0"}, ${f.hi || "∞"}, ${String(f.lb) !== "False" ? "True" : "False"}, ${String(f.rb) === "True" ? "True" : "False"})`
    ),
    q_in_set: def(
      "sets", "∈", "Принадлежность множеству (x ∈ A)",
      "Точно проверяет принадлежность элемента x множеству A (работает для конечных списков, интервалов и бесконечных множеств вроде {x | x >= π}).",
      "4 ∈ {x | x >= π}  ⇒  True",
      [{ f: "x", w: 68 }, "∈", { f: "domain", w: 72 }, "→", { f: "res", w: 48 }],
      { x: "4", domain: "A", res: "ok" },
      (f, pad) => `${pad}${f.res || "ok"} = Q.is_in(${f.x || "x"}, ${f.domain || "A"})`
    ),
    q_not_in_set: def(
      "sets", "∉", "Непринадлежность множеству (x ∉ A)",
      "Истинно тогда и только тогда, когда элемент x не входит в множество A.",
      "3 ∉ {x | x >= π}  ⇒  True",
      [{ f: "x", w: 68 }, "∉", { f: "domain", w: 72 }, "→", { f: "res", w: 48 }],
      { x: "3", domain: "A", res: "ok" },
      (f, pad) => `${pad}${f.res || "ok"} = Q.not_in(${f.x || "x"}, ${f.domain || "A"})`
    ),
    q_is_subset: def(
      "sets", "A⊆B", "Подмножество (A ⊆ B)",
      "Проверяет включение множеств A ⊆ B: каждый элемент A принадлежит множеству B.",
      "{x | x >= π} ⊆ {x | x >= 3}  ⇒  True",
      [{ f: "a", w: 72 }, "⊆", { f: "b", w: 72 }, "→", { f: "res", w: 48 }],
      { a: "A", b: "B", res: "sub" },
      (f, pad) => `${pad}${f.res || "sub"} = Q.is_subset(${f.a || "A"}, ${f.b || "B"})`
    ),
    q_set_eq: def(
      "sets", "A=B", "Равенство множеств (A = B)",
      "Аксиома объёмности: два множества равны, если A ⊆ B и B ⊆ A (порядок и повторы не важны).",
      "{1, 2, 2} = {2, 1}  ⇒  True",
      [{ f: "a", w: 72 }, "=", { f: "b", w: 72 }, "→", { f: "res", w: 48 }],
      { a: "A", b: "B", res: "eq" },
      (f, pad) => `${pad}${f.res || "eq"} = Q.set_eq(${f.a || "A"}, ${f.b || "B"})`
    ),
    q_set_comp: def(
      "sets", "Aᶜ", "Дополнение множества (U \\ A)",
      "Дополнение множества A до универсума U: {x ∈ U | x ∉ A}.",
      "({x | x >= π})ᶜ в ℝ  ⇒  (-∞, π)",
      [{ f: "a", w: 66 }, "ᶜ в", { f: "u", w: 62 }, "→", { f: "res", w: 50 }],
      { a: "A", u: "ℝ", res: "Ac" },
      (f, pad) => `${pad}${f.res || "Ac"} = Q.set_complement(${f.a || "A"}, ${f.u || "ℝ"})`
    ),
    q_set_symdiff: def(
      "sets", "△", "Симметрическая разность (A △ B)",
      "Элементы, принадлежащие ровно одному из множеств A или B: (A \\ B) ∪ (B \\ A).",
      "{1, 2} △ {2, 3}  ⇒  {1, 3}",
      [{ f: "a", w: 72 }, "△", { f: "b", w: 72 }, "→", { f: "res", w: 50 }],
      { a: "A", b: "B", res: "sd" },
      (f, pad) => `${pad}${f.res || "sd"} = Q.set_symdiff(${f.a || "A"}, ${f.b || "B"})`
    ),
    q_cartesian: def(
      "sets", "×", "Декартово произведение (A × B)",
      "Множество всех упорядоченных пар (a, b), где a ∈ A и b ∈ B.",
      "{1, 2} × {3, 4}  ⇒  [(1,3), (1,4), (2,3), (2,4)]",
      [{ f: "a", w: 72 }, "×", { f: "b", w: 72 }, "→", { f: "res", w: 50 }],
      { a: "A", b: "B", res: "prod_ab" },
      (f, pad) => `${pad}${f.res || "prod_ab"} = Q.cartesian(${f.a || "A"}, ${f.b || "B"})`
    ),
    q_powerset: def(
      "sets", "𝒫(A)", "Булеан (2^A — все подмножества)",
      "Множество всех подмножеств конечного множества A (мощность 2^{|A|}, ограничено |A| ≤ 12).",
      "𝒫({1, 2})  ⇒  [[], [1], [2], [1, 2]]",
      ["𝒫(", { f: "a", w: 76 }, ") →", { f: "res", w: 50 }],
      { a: "A", res: "ps" },
      (f, pad) => `${pad}${f.res || "ps"} = Q.powerset(${f.a || "A"})`
    ),
    q_cardinality: def(
      "sets", "|A|", "Мощность множества (|A|)",
      "Число уникальных элементов конечного множества либо кардинал бесконечного (ℵ₀ для счётных, 𝔠 для континуума).",
      "|{4, 5}| ⇒ 2;  |{x | x >= π}| ⇒ 𝔠",
      ["|", { f: "a", w: 76 }, "| →", { f: "res", w: 50 }],
      { a: "A", res: "card" },
      (f, pad) => `${pad}${f.res || "card"} = Q.cardinality(${f.a || "A"})`
    ),
    q_filter: def(
      "sets", "{x|P}", "Квантор выделения Цермело ({x ∈ D | P})",
      "Построение подмножества всех элементов x ∈ D, удовлетворяющих условию P(x).",
      "{x ∈ [1, 2, 3, 4] | x > 2}  ⇒  [3, 4]",
      ["{", { f: "x", w: 32 }, "∈", { f: "domain", w: 66 }, "|", { f: "cond", w: 105 }, "} →", { f: "res", w: 54 }],
      { x: "x", domain: "items", cond: "x > 0", res: "filtered" },
      (f, pad) => `${pad}${f.res || "filtered"} = Q.filter(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.cond || "True"})`
    ),
    q_sum: def(
      "sets", "∑", "Квантор суммирования (Сигма ∑ f(x))",
      "Оператор большого суммирования ∑_{x∈D} f(x) по области D.",
      "∑_{x ∈ [1, 2, 3]} x**2  ⇒  14",
      ["∑", { f: "x", w: 32 }, "∈", { f: "domain", w: 66 }, "f=", { f: "expr", w: 105 }, "→", { f: "res", w: 52 }],
      { x: "x", domain: "items", expr: "x", res: "total" },
      (f, pad) => `${pad}${f.res || "total"} = Q.sum(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.expr || "x"})`
    ),
    q_prod: def(
      "sets", "∏", "Квантор произведения (Пи ∏ f(x))",
      "Оператор большого произведения ∏_{x∈D} f(x) по области D (пустое произведение равно 1).",
      "∏_{x ∈ [1, 2, 3, 4]} x  ⇒  24",
      ["∏", { f: "x", w: 32 }, "∈", { f: "domain", w: 66 }, "f=", { f: "expr", w: 105 }, "→", { f: "res", w: 52 }],
      { x: "x", domain: "items", expr: "x", res: "product" },
      (f, pad) => `${pad}${f.res || "product"} = Q.prod(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.expr || "x"})`
    ),
    q_subset_pred: def(
      "sets", "⊆", "Включение предикатов ({A} ⊆ {B})",
      "Проверяет, что подмножество {x ∈ D | A(x)} содержится в {x ∈ D | B(x)}.",
      "{x > 4} ⊆ {x > 0} на [1..5]  ⇒  True",
      ["{", { f: "a", w: 72 }, "} ⊆ {", { f: "b", w: 72 }, "} (", { f: "x", w: 28 }, "∈", { f: "domain", w: 56 }, ") →", { f: "res", w: 46 }],
      { a: "x > 5", b: "x > 0", x: "x", domain: "items", res: "sub" },
      (f, pad) => `${pad}${f.res || "sub"} = Q.subset_pred(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.a || "True"}, lambda ${f.x || "x"}: ${f.b || "True"})`
    ),
    q_disjoint_pred: def(
      "sets", "∩=∅", "Непересекаемость ({A} ∩ {B} = ∅)",
      "Истинно, если классы {x : A(x)} и {x : B(x)} не имеют общих элементов.",
      "{x < 0} ∩ {x > 0} = ∅  ⇒  True",
      ["{", { f: "a", w: 72 }, "} ∩ {", { f: "b", w: 72 }, "} = ∅ (", { f: "x", w: 28 }, "∈", { f: "domain", w: 54 }, ") →", { f: "res", w: 46 }],
      { a: "x < 0", b: "x > 0", x: "x", domain: "items", res: "disj" },
      (f, pad) => `${pad}${f.res || "disj"} = Q.disjoint_pred(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.a || "False"}, lambda ${f.x || "x"}: ${f.b || "False"})`
    ),
    q_map_set: def(
      "sets", "Img", "Образ множества ({f(x) : x ∈ D})",
      "Аксиома подстановки / образ отображения: вычисляет список значений f(x) для каждого x ∈ D.",
      "{2 * x | x ∈ [1, 2, 3]}  ⇒  [2, 4, 6]",
      ["{", { f: "expr", w: 96 }, "|", { f: "x", w: 30 }, "∈", { f: "domain", w: 66 }, "} →", { f: "res", w: 52 }],
      { expr: "x * 2", x: "x", domain: "items", res: "mapped" },
      (f, pad) => `${pad}${f.res || "mapped"} = Q.map_set(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.expr || "x"})`
    ),
    q_set_union: def(
      "sets", "∪", "Объединение множеств (A ∪ B)",
      "Теоретико-множественное объединение A ∪ B: все уникальные элементы из A или B.",
      "[1, 2] ∪ [2, 3]  ⇒  [1, 2, 3]",
      [{ f: "a", w: 76 }, "∪", { f: "b", w: 76 }, "→", { f: "res", w: 52 }],
      { a: "A", b: "B", res: "u_set" },
      (f, pad) => `${pad}${f.res || "u_set"} = Q.set_union(${f.a || "A"}, ${f.b || "B"})`
    ),
    q_set_inter: def(
      "sets", "∩", "Пересечение множеств (A ∩ B)",
      "Теоретико-множественное пересечение A ∩ B: элементы, входящие одновременно в A и B.",
      "[1, 2, 3] ∩ [2, 3, 4]  ⇒  [2, 3]",
      [{ f: "a", w: 76 }, "∩", { f: "b", w: 76 }, "→", { f: "res", w: 52 }],
      { a: "A", b: "B", res: "i_set" },
      (f, pad) => `${pad}${f.res || "i_set"} = Q.set_inter(${f.a || "A"}, ${f.b || "B"})`
    ),
    q_set_diff: def(
      "sets", "\\", "Разность множеств (A \\ B)",
      "Относительное дополнение A \\ B: элементы A, не принадлежащие B.",
      "[1, 2, 3] \\ [2]  ⇒  [1, 3]",
      [{ f: "a", w: 76 }, "\\", { f: "b", w: 76 }, "→", { f: "res", w: 52 }],
      { a: "A", b: "B", res: "d_set" },
      (f, pad) => `${pad}${f.res || "d_set"} = Q.set_diff(${f.a || "A"}, ${f.b || "B"})`
    ),

    /* ---------- 5. ВЕРОЯТНОСТЬ, МЕРА И СТАТИСТИКА (9) ---------- */
    q_prob: def(
      "prob", "ℙ", "Вероятностный квантор ℙ(P(x))",
      "Эмпирическая вероятность (мера): доля элементов выборки, удовлетворяющих событию P(x).",
      "ℙ(x > 2) на [1, 2, 3, 4]  ⇒  0.5",
      ["ℙ(", { f: "x", w: 32 }, "∈", { f: "domain", w: 66 }, ":", { f: "cond", w: 105 }, ") →", { f: "res", w: 48 }],
      { x: "x", domain: "items", cond: "x > 0", res: "p_ok" },
      (f, pad) => `${pad}${f.res || "p_ok"} = Q.prob(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.cond || "True"})`
    ),
    q_cond_prob: def(
      "prob", "ℙ(|)", "Условная вероятность ℙ(A | B)",
      "Мера события A при условии B: ℙ(A ∧ B) / ℙ(B) (0, если событие B не наблюдалось).",
      "ℙ(x > 3 | x > 1) на [1..4]  ⇒  0.333",
      ["ℙ(", { f: "a", w: 72 }, "|", { f: "b", w: 72 }, ";", { f: "x", w: 28 }, "∈", { f: "domain", w: 56 }, ") →", { f: "res", w: 48 }],
      { a: "x > 3", b: "x > 1", x: "x", domain: "items", res: "p_ab" },
      (f, pad) => `${pad}${f.res || "p_ab"} = Q.cond_prob(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.a || "True"}, lambda ${f.x || "x"}: ${f.b || "True"})`
    ),
    q_almost_all: def(
      "prob", "∀a.e.", "Почти всюду / Почти наверное (1 − ε)",
      "Квантор теории меры (almost everywhere): свойство выполняется на доле не меньше 1 − ε.",
      "∀a.e.(ε=0.1) x > 0 на 10 эл.  ⇒  True",
      ["∀a.e. ε=", { f: "eps", w: 42 }, { f: "x", w: 30 }, "∈", { f: "domain", w: 60 }, ":", { f: "cond", w: 94 }, "→", { f: "res", w: 48 }],
      { eps: "0.05", x: "x", domain: "items", cond: "x >= 0", res: "ae_ok" },
      (f, pad) => `${pad}${f.res || "ae_ok"} = Q.almost_all(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.cond || "True"}, ${f.eps || "0.05"})`
    ),
    q_expect: def(
      "prob", "𝔼", "Математическое ожидание 𝔼[f(x)]",
      "Среднее значение (интеграл по эмпирической мере) функции f(x) на области D.",
      "𝔼[x] на [2, 4, 6]  ⇒  4.0",
      ["𝔼[", { f: "expr", w: 86 }, "]", { f: "x", w: 32 }, "∈", { f: "domain", w: 68 }, "→", { f: "res", w: 52 }],
      { expr: "x", x: "x", domain: "items", res: "mu" },
      (f, pad) => `${pad}${f.res || "mu"} = Q.expect(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.expr || "x"})`
    ),
    q_variance: def(
      "prob", "Var", "Дисперсия Var[f(x)]",
      "Второй центральный момент: 𝔼[(f(x) − 𝔼[f(x)])²] — мера разброса значений.",
      "Var[x] на [1, 3]  ⇒  1.0",
      ["Var[", { f: "expr", w: 82 }, "]", { f: "x", w: 32 }, "∈", { f: "domain", w: 68 }, "→", { f: "res", w: 52 }],
      { expr: "x", x: "x", domain: "items", res: "v_var" },
      (f, pad) => `${pad}${f.res || "v_var"} = Q.variance(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.expr || "x"})`
    ),
    q_stddev: def(
      "prob", "σ", "Стандартное отклонение σ[f(x)]",
      "Среднеквадратическое отклонение √Var[f(x)] в тех же единицах, что и сама величина.",
      "σ[x] на [1, 3]  ⇒  1.0",
      ["σ[", { f: "expr", w: 84 }, "]", { f: "x", w: 32 }, "∈", { f: "domain", w: 68 }, "→", { f: "res", w: 52 }],
      { expr: "x", x: "x", domain: "items", res: "sigma" },
      (f, pad) => `${pad}${f.res || "sigma"} = Q.stddev(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.expr || "x"})`
    ),
    q_quantile: def(
      "prob", "Qα", "Квантиль уровня α (Медиана при α=0.5)",
      "Порог, не превышаемый долей α наблюдений (α = 0.5 — медиана, α = 0.95 — 95-й перцентиль).",
      "Q_0.5([10, 20, 30])  ⇒  20",
      ["Q_α α=", { f: "alpha", w: 42 }, "по", { f: "domain", w: 68 }, "→", { f: "res", w: 52 }],
      { alpha: "0.95", domain: "items", res: "q95" },
      (f, pad) => `${pad}${f.res || "q95"} = Q.quantile(${f.domain || "items"}, ${f.alpha || "0.95"})`
    ),
    q_entropy: def(
      "prob", "H", "Энтропия Шеннона H(X)",
      "Информационная энтропия распределения −∑ pᵢ log₂ pᵢ (в битах): 0 при детерминированности, максимум при равномерности.",
      "H([0, 1, 0, 1])  ⇒  1.0 бит",
      ["H(", { f: "domain", w: 86 }, ") →", { f: "res", w: 52 }],
      { domain: "items", res: "ent" },
      (f, pad) => `${pad}${f.res || "ent"} = Q.entropy(${f.domain || "items"})`
    ),
    q_sample: def(
      "prob", "x~D", "Случайная выборка (x ~ Uniform(D))",
      "Выбирает один случайный элемент из области D с учётом текущего seed песочницы.",
      "Sample([10, 20, 30])  ⇒  20",
      ["Sample(", { f: "domain", w: 86 }, ") →", { f: "res", w: 52 }],
      { domain: "items", res: "pick" },
      (f, pad) => `${pad}${f.res || "pick"} = Q.sample(${f.domain || "items"})`
    ),

    /* ---------- 6. ОПТИМИЗАЦИЯ, ПОРЯДОК И НЕПОДВИЖНЫЕ ТОЧКИ (10) ---------- */
    q_interval: def(
      "opt", "[a,b]", "Непрерывный интервал [a, b]",
      "Задаёт 1D-отрезок [a, b] с числом шагов сетки для непрерывной оптимизации (argmax, argmin, sup, inf).",
      "interval(0, 10, 64)",
      ["Интервал [", { f: "lo", w: 44 }, ",", { f: "hi", w: 44 }, "] шагов", { f: "steps", w: 44 }, "→", { f: "res", w: 52 }],
      { lo: "0", hi: "10", steps: "64", res: "dom" },
      (f, pad) => `${pad}${f.res || "dom"} = interval(${f.lo || "0"}, ${f.hi || "10"}, ${f.steps || "64"})`
    ),
    q_argmax: def(
      "opt", "argmax", "Аргумент максимума (arg max f(x))",
      "Находит точку x* ∈ D (из списка или интервала), в которой целевая функция f(x) максимальна.",
      "argmax_{x∈[0,10]} -(x - 3)**2  ⇒  3.0",
      ["argmax", { f: "x", w: 32 }, "∈", { f: "domain", w: 66 }, "f=", { f: "expr", w: 118 }, "→", { f: "res", w: 52 }],
      { x: "x", domain: "dom", expr: "-(x - 5)**2", res: "x_opt" },
      (f, pad) => `${pad}${f.res || "x_opt"} = Q.argmax(${f.domain || "dom"}, lambda ${f.x || "x"}: ${f.expr || "x"})`
    ),
    q_argmin: def(
      "opt", "argmin", "Аргумент минимума (arg min f(x))",
      "Находит точку x* ∈ D (из списка или интервала), в которой целевая функция f(x) минимальна.",
      "argmin_{x∈[0,10]} (x - 4)**2  ⇒  4.0",
      ["argmin", { f: "x", w: 32 }, "∈", { f: "domain", w: 66 }, "f=", { f: "expr", w: 118 }, "→", { f: "res", w: 52 }],
      { x: "x", domain: "dom", expr: "(x - 3)**2", res: "x_min" },
      (f, pad) => `${pad}${f.res || "x_min"} = Q.argmin(${f.domain || "dom"}, lambda ${f.x || "x"}: ${f.expr || "x"})`
    ),
    q_max_of: def(
      "opt", "sup", "Супремум / Максимум значения (sup f(x))",
      "Вычисляет наибольшее значение sup_{x∈D} f(x) на списке или непрерывном интервале.",
      "sup_{x ∈ [1, 2, 3]} 2*x  ⇒  6",
      ["sup", { f: "x", w: 32 }, "∈", { f: "domain", w: 66 }, "f=", { f: "expr", w: 115 }, "→", { f: "res", w: 52 }],
      { x: "x", domain: "dom", expr: "-(x - 5)**2 + 10", res: "f_max" },
      (f, pad) => `${pad}${f.res || "f_max"} = Q.max_of(${f.domain || "dom"}, lambda ${f.x || "x"}: ${f.expr || "x"})`
    ),
    q_min_of: def(
      "opt", "inf", "Инфимум / Минимум значения (inf f(x))",
      "Вычисляет наименьшее значение inf_{x∈D} f(x) на списке или непрерывном интервале.",
      "inf_{x ∈ [1, 2, 3]} x**2  ⇒  1",
      ["inf", { f: "x", w: 32 }, "∈", { f: "domain", w: 66 }, "f=", { f: "expr", w: 115 }, "→", { f: "res", w: 52 }],
      { x: "x", domain: "dom", expr: "(x - 3)**2 + 2", res: "f_min" },
      (f, pad) => `${pad}${f.res || "f_min"} = Q.min_of(${f.domain || "dom"}, lambda ${f.x || "x"}: ${f.expr || "x"})`
    ),
    q_best_response: def(
      "opt", "BR", "Наилучший ответ (Best Response)",
      "Теоретико-игровой оператор BR(s₋ᵢ) = argmax_{s∈S} u(s, s₋ᵢ): оптимальная стратегия против действий соперника.",
      "BR([0..4], -(s - opp)**2, 3)  ⇒  3",
      ["BR", { f: "s", w: 28 }, "∈", { f: "domain", w: 56 }, "u(", { f: "s2", w: 0 }, { f: "opp", w: 34 }, ")=", { f: "payoff", w: 96 }, "при", { f: "otherVal", w: 42 }, "→", { f: "res", w: 46 }].filter(p => typeof p === "string" || p.w > 0),
      { s: "s", domain: "dom", opp: "o", payoff: "-(s - o)**2", otherVal: "3", res: "br" },
      (f, pad) => `${pad}${f.res || "br"} = Q.best_response(${f.domain || "dom"}, lambda ${f.s || "s"}, ${f.opp || "o"}: ${f.payoff || "s"}, ${f.otherVal || "0"})`
    ),
    q_fix: def(
      "opt", "Fix", "Неподвижная точка (Оператор Банаха / μ)",
      "Итеративный поиск неподвижной точки x* = T(x*) с демпфированием (теорема Банаха / μ-исчисление).",
      "Fix(1.0, x ↦ 0.5*(x + 2/x))  ⇒  1.4142",
      ["Fix(старт", { f: "init", w: 44 }, ",", { f: "x", w: 32 }, "↦", { f: "op", w: 120 }, ") →", { f: "res", w: 52 }],
      { init: "1.0", x: "x", op: "0.5 * (x + 2 / x)", res: "fp" },
      (f, pad) => `${pad}${f.res || "fp"} = Q.fix(${f.init || "1.0"}, lambda ${f.x || "x"}: ${f.op || "x"})["state"]`
    ),
    q_pareto: def(
      "opt", "Pareto", "Фронт Парето (Недоминируемые оптимумы)",
      "Выбирает все элементы x ∈ D, не доминируемые ни одним другим по паре критериев (f₁(x), f₂(x)).",
      "Pareto([1,2,3], x, -x)  ⇒  [1, 2, 3]",
      ["Pareto", { f: "x", w: 28 }, "∈", { f: "domain", w: 58 }, "f₁=", { f: "f1", w: 68 }, "f₂=", { f: "f2", w: 68 }, "→", { f: "res", w: 48 }],
      { x: "x", domain: "items", f1: "x", f2: "10 - x", res: "front" },
      (f, pad) => `${pad}${f.res || "front"} = Q.pareto(${f.domain || "items"}, lambda ${f.x || "x"}: ${f.f1 || "x"}, lambda ${f.x || "x"}: ${f.f2 || "-x"})`
    ),
    q_is_monotone: def(
      "opt", "↗", "Монотонность последовательности",
      "Порядковый квантор ∀i: xᵢ ≤ xᵢ₊₁ (неубывание) или xᵢ ≥ xᵢ₊₁ (невозрастание).",
      "↗([1, 2, 2, 5])  ⇒  True",
      ["Монотонна", { f: "domain", w: 72 }, { f: "dir", w: 102, kind: "select", opts: [
        { v: "inc", l: "Неубыв. (≤)" },
        { v: "strict_inc", l: "Строго возр. (<)" },
        { v: "dec", l: "Невозр. (≥)" },
        { v: "strict_dec", l: "Строго убыв. (>)" }
      ] }, "→", { f: "res", w: 48 }],
      { domain: "history", dir: "inc", res: "mono" },
      (f, pad, q) => `${pad}${f.res || "mono"} = Q.is_monotone(${f.domain || "history"}, ${q(f.dir || "inc")})`
    ),
    q_integrate: def(
      "opt", "∫", "Определённый интеграл (∫_a^b f(x) dx)",
      "Численное интегрирование методом трапеций на отрезке [a, b] с заданным числом разбиений.",
      "∫_0^1 x**2 dx  ⇒  0.3333",
      ["∫[", { f: "lo", w: 36 }, ",", { f: "hi", w: 36 }, "] n=", { f: "steps", w: 40 }, { f: "x", w: 28 }, "↦", { f: "expr", w: 96 }, "→", { f: "res", w: 48 }],
      { lo: "0", hi: "1", steps: "100", x: "x", expr: "x**2", res: "area" },
      (f, pad) => `${pad}${f.res || "area"} = Q.integrate(${f.lo || "0"}, ${f.hi || "1"}, ${f.steps || "100"}, lambda ${f.x || "x"}: ${f.expr || "x"})`
    ),

    /* ---------- 7. ТЕМПОРАЛЬНЫЕ И АСИМПТОТИЧЕСКИЕ КВАНТОРЫ (LTL) (8) ---------- */
    q_globally: def(
      "temporal", "G (□)", "Всегда на траектории (Globally)",
      "Темпоральный квантор □P: инвариант P(v) выполняется на каждом шаге траектории.",
      "G([1, 2, 3], v > 0)  ⇒  True",
      ["G (", { f: "x", w: 32 }, "∈", { f: "traj", w: 66 }, ":", { f: "cond", w: 105 }, ") →", { f: "res", w: 50 }],
      { x: "v", traj: "history", cond: "v >= 0", res: "inv_ok" },
      (f, pad) => `${pad}${f.res || "inv_ok"} = Q.globally(${f.traj || "history"}, lambda ${f.x || "v"}: ${f.cond || "True"})`
    ),
    q_finally: def(
      "temporal", "F (◇)", "В итоге достигается (Finally / Eventually)",
      "Темпоральный квантор ◇P: целевое состояние P(v) достигается хотя бы на одном шаге траектории.",
      "F([1, 5, 12], v > 10)  ⇒  True",
      ["F (", { f: "x", w: 32 }, "∈", { f: "traj", w: 66 }, ":", { f: "cond", w: 105 }, ") →", { f: "res", w: 52 }],
      { x: "v", traj: "history", cond: "v > 10", res: "reached" },
      (f, pad) => `${pad}${f.res || "reached"} = Q.eventually(${f.traj || "history"}, lambda ${f.x || "v"}: ${f.cond || "True"})`
    ),
    q_next: def(
      "temporal", "X (○)", "На следующем шаге (Next)",
      "Темпоральный оператор ○P: свойство P выполняется в момент t + 1 траектории.",
      "X([1, 5, 2], t=0, v == 5)  ⇒  True",
      ["X (", { f: "traj", w: 60 }, "t=", { f: "t", w: 34 }, ",", { f: "x", w: 28 }, ":", { f: "cond", w: 88 }, ") →", { f: "res", w: 48 }],
      { traj: "history", t: "0", x: "v", cond: "v > 0", res: "nxt_ok" },
      (f, pad) => `${pad}${f.res || "nxt_ok"} = Q.next(${f.traj || "history"}, ${f.t || "0"}, lambda ${f.x || "v"}: ${f.cond || "True"})`
    ),
    q_until: def(
      "temporal", "U", "Пока не (Strong Until: P U Q)",
      "Сильное «пока не»: P(v) держится на всех шагах до тех пор, пока в какой-то момент не сбудется Q(v).",
      "(v < 5) U (v >= 5) на [1, 3, 6]  ⇒  True",
      ["(", { f: "p", w: 68 }, ") U (", { f: "q", w: 68 }, ")", { f: "x", w: 28 }, "∈", { f: "traj", w: 56 }, "→", { f: "res", w: 46 }],
      { p: "v < 15", q: "v >= 15", x: "v", traj: "history", res: "u_ok" },
      (f, pad) => `${pad}${f.res || "u_ok"} = Q.until(${f.traj || "history"}, lambda ${f.x || "v"}: ${f.p || "True"}, lambda ${f.x || "v"}: ${f.q || "False"})`
    ),
    q_weak_until: def(
      "temporal", "W", "Слабое «пока не» (Weak Until: P W Q)",
      "P W Q ≡ (P U Q) ∨ □P: P держится до наступления Q, либо выполняется вечно, если Q так и не наступит.",
      "(v > 0) W (v > 9) на [1, 2, 3]  ⇒  True",
      ["(", { f: "p", w: 68 }, ") W (", { f: "q", w: 68 }, ")", { f: "x", w: 28 }, "∈", { f: "traj", w: 56 }, "→", { f: "res", w: 46 }],
      { p: "v >= 0", q: "v > 20", x: "v", traj: "history", res: "w_ok" },
      (f, pad) => `${pad}${f.res || "w_ok"} = Q.weak_until(${f.traj || "history"}, lambda ${f.x || "v"}: ${f.p || "True"}, lambda ${f.x || "v"}: ${f.q || "False"})`
    ),
    q_release: def(
      "temporal", "R", "Освобождение (Release: P R Q)",
      "Дуальный к Until оператор LTL: условие Q остаётся верным всегда либо до шага (включительно), где сработает P.",
      "(v > 5) R (v > 0) на [1, 2, 6, -1]  ⇒  True",
      ["(", { f: "p", w: 68 }, ") R (", { f: "q", w: 68 }, ")", { f: "x", w: 28 }, "∈", { f: "traj", w: 56 }, "→", { f: "res", w: 46 }],
      { p: "v > 15", q: "v >= 0", x: "v", traj: "history", res: "r_ok" },
      (f, pad) => `${pad}${f.res || "r_ok"} = Q.release(${f.traj || "history"}, lambda ${f.x || "v"}: ${f.p || "False"}, lambda ${f.x || "v"}: ${f.q || "True"})`
    ),
    q_eventually_always: def(
      "temporal", "FG", "В конце концов всегда (◇□ / Фильтр Фреше)",
      "Асимптотический квантор стабилизации ∀^∞ t: начиная с некоторого шага (хвост ≥ k) условие держится до конца.",
      "FG([-1, 2, 3, 4], v > 0)  ⇒  True",
      ["FG (", { f: "x", w: 30 }, "∈", { f: "traj", w: 62 }, ":", { f: "cond", w: 94 }, ") хвост≥", { f: "tail", w: 34 }, "→", { f: "res", w: 48 }],
      { x: "v", traj: "history", cond: "v > 10", tail: "3", res: "stable" },
      (f, pad) => `${pad}${f.res || "stable"} = Q.eventually_always(${f.traj || "history"}, lambda ${f.x || "v"}: ${f.cond || "True"}, ${f.tail || "3"})`
    ),
    q_always_eventually: def(
      "temporal", "GF", "Рекуррентно / Бесконечно часто (□◇)",
      "Квантор повторяемости ∃^∞ t: свойство сбывается многократно (≥ k раз) и вновь достигается во второй половине траектории.",
      "GF([1, 5, 1, 6], v >= 5)  ⇒  True",
      ["GF (", { f: "x", w: 30 }, "∈", { f: "traj", w: 62 }, ":", { f: "cond", w: 94 }, ") раз≥", { f: "hits", w: 34 }, "→", { f: "res", w: 48 }],
      { x: "v", traj: "history", cond: "v > 10", hits: "2", res: "recurs" },
      (f, pad) => `${pad}${f.res || "recurs"} = Q.always_eventually(${f.traj || "history"}, lambda ${f.x || "v"}: ${f.cond || "True"}, ${f.hits || "2"})`
    ),

    /* ---------- 8. ПРОСТРАНСТВЕННЫЕ И ДИФФЕРЕНЦИАЛЬНЫЕ КВАНТОРЫ (6) ---------- */
    q_neighbors: def(
      "spatial", "N(x,y)", "Окрестность в сетке (Мур / фон Нейман)",
      "Возвращает список значений соседних клеток вокруг (x, y): 8 соседей по Муру или 4 по фон Нейману.",
      "N(grid, 5, 5, 'moore')  ⇒  [8 знач.]",
      ["N(", { f: "grid", w: 50 }, ",", { f: "x", w: 34 }, ",", { f: "y", w: 34 }, ")", { f: "mode", w: 86, kind: "select", opts: [
        { v: "moore", l: "Мур (8)" },
        { v: "von_neumann", l: "Нейман (4)" }
      ] }, "→", { f: "res", w: 48 }],
      { grid: "grid", x: "5", y: "5", mode: "moore", res: "nb" },
      (f, pad, q) => `${pad}${f.res || "nb"} = Q.neighbors(${f.grid || "grid"}, ${f.x || "5"}, ${f.y || "5"}, mode=${q(f.mode || "moore")})`
    ),
    q_nearest: def(
      "spatial", "Nearest", "Ближайший элемент (arg min d(p, x))",
      "Метрический квантор близости: находит ближайший к точке p элемент из множества кандидатов.",
      "Nearest(5.2, [1, 4, 6, 9])  ⇒  6",
      ["Nearest к", { f: "point", w: 48 }, "в", { f: "candidates", w: 72 }, "→", { f: "res", w: 52 }],
      { point: "5.2", candidates: "items", res: "near" },
      (f, pad) => `${pad}${f.res || "near"} = Q.nearest(${f.point || "5.2"}, ${f.candidates || "items"})`
    ),
    q_ball: def(
      "spatial", "B_r(p)", "Метрический шар радиуса r",
      "Замкнутый шар B_r(p) = {x ∈ S | |x − p| ≤ r}: все элементы множества не дальше r от точки p.",
      "B_1.5(5, [1, 4, 6, 9])  ⇒  [4, 6]",
      ["B_r p=", { f: "point", w: 42 }, "r=", { f: "r", w: 40 }, "в", { f: "candidates", w: 66 }, "→", { f: "res", w: 48 }],
      { point: "5", r: "1.5", candidates: "items", res: "ball_pts" },
      (f, pad) => `${pad}${f.res || "ball_pts"} = Q.ball(${f.point || "5"}, ${f.r || "1.5"}, ${f.candidates || "items"})`
    ),
    q_grad: def(
      "spatial", "∇", "Дискретный градиент ∇f(x, y)",
      "Центрально-разностный градиент скалярного поля сетки в точке (x, y): словарь {gx, gy, norm}.",
      "∇(grid, 5, 5)['norm']  ⇒  0.25",
      ["∇(", { f: "grid", w: 54 }, ",", { f: "x", w: 36 }, ",", { f: "y", w: 36 }, ") →", { f: "res", w: 52 }],
      { grid: "grid", x: "5", y: "5", res: "g_vec" },
      (f, pad) => `${pad}${f.res || "g_vec"} = Q.grad(${f.grid || "grid"}, ${f.x || "5"}, ${f.y || "5"})`
    ),
    q_laplacian: def(
      "spatial", "Δ", "Дискретный лапласиан Δf(x, y)",
      "Оператор Лапласа (u + d + l + r) − 4c: мера локальной кривизны и скорости диффузии поля в сетке.",
      "Δ(grid, 5, 5)  ⇒  -0.4",
      ["Δ(", { f: "grid", w: 54 }, ",", { f: "x", w: 36 }, ",", { f: "y", w: 36 }, ") →", { f: "res", w: 52 }],
      { grid: "grid", x: "5", y: "5", res: "lap" },
      (f, pad) => `${pad}${f.res || "lap"} = Q.laplacian(${f.grid || "grid"}, ${f.x || "5"}, ${f.y || "5"})`
    ),
    q_diameter: def(
      "spatial", "diam", "Диаметр множества (sup d(x, y))",
      "Максимальное расстояние между двумя точками множества D: sup_{x,y∈D} |x − y|.",
      "diam([2, 5, 9])  ⇒  7",
      ["diam(", { f: "domain", w: 86 }, ") →", { f: "res", w: 52 }],
      { domain: "items", res: "diam_d" },
      (f, pad) => `${pad}${f.res || "diam_d"} = Q.diameter(${f.domain || "items"})`
    )
  };

  /* =====================================================================
     ОБРАТНЫЙ РАЗБОР PYTHON AST → БЛОК КВАНТОРА (для всех 75 операторов)
     ===================================================================== */
  function stripQPrefix(callee) {
    if (callee.startsWith("Q.")) return callee.slice(2);
    if (callee.startsWith("quantors.")) return callee.slice(9);
    return callee;
  }

  function fromAst(v, varName, h) {
    const { exprToSource, strVal, getKwOrArg, createBlock } = h;
    const lam1 = (node) => node?.type === "Lambda" ? { x: node.params?.[0]?.name || "x", body: exprToSource(node.body) } : null;
    const lam2 = (node) => node?.type === "Lambda" ? { x: node.params?.[0]?.name || "x", y: node.params?.[1]?.name || "y", body: exprToSource(node.body) } : null;

    // Q.fix(...)["state"]
    if (v.type === "Index" && v.obj?.type === "Call" && v.index?.type === "Literal" && v.index.value === "state") {
      const qInner = stripQPrefix(exprToSource(v.obj.callee));
      const l = lam1(v.obj.args[1]);
      if (qInner === "fix" && l) {
        return createBlock("q_fix", { res: varName, init: exprToSource(v.obj.args[0]) || "1.0", x: l.x, op: l.body });
      }
    }

    if (v.type !== "Call") return null;
    const qn = stripQPrefix(exprToSource(v.callee));
    const a = v.args || [];

    // 1. Логика и следствия
    if (qn === "deduce") return createBlock("q_deduce", { res: varName, cond: exprToSource(a[0]) || "all_ok", val: exprToSource(a[1]) || "7" });
    if (qn === "ite") return createBlock("q_ite", { res: varName, cond: exprToSource(a[0]) || "all_ok", tVal: exprToSource(a[1]) || "7", eVal: exprToSource(a[2]) || "0" });
    if (qn === "cases") return createBlock("q_cases", { res: varName, c1: exprToSource(a[0]) || "False", v1: exprToSource(a[1]) || "1", c2: exprToSource(a[2]) || "False", v2: exprToSource(a[3]) || "0", fb: exprToSource(a[4]) || "0" });
    if (qn === "modus_ponens") return createBlock("q_modus_ponens", { res: varName, p: exprToSource(a[0]) || "p", pq: exprToSource(a[1]) || "pq", val: exprToSource(a[2]) || "7" });
    if (qn === "modus_tollens") return createBlock("q_modus_tollens", { res: varName, notQ: exprToSource(a[0]) || "False", pq: exprToSource(a[1]) || "True" });
    if (qn === "assert_rule") return createBlock("q_assert_rule", { res: varName, cond: exprToSource(a[0]) || "all_ok", label: strVal(a[1], "Условие") });
    if (qn === "neg") return createBlock("q_neg", { res: varName, p: exprToSource(a[0]) || "a" });
    if (["conj", "disj", "impl", "equiv", "xor", "nand", "nor", "nimpl", "conv_impl"].includes(qn)) {
      return createBlock(`q_${qn}`, { res: varName, p: exprToSource(a[0]) || "a", q: exprToSource(a[1]) || "b" });
    }
    if (qn === "big_and") return createBlock("q_big_and", { res: varName, vals: exprToSource(a[0]) || "checks" });
    if (qn === "big_or") return createBlock("q_big_or", { res: varName, vals: exprToSource(a[0]) || "checks" });

    // 2. Классические (1-го порядка)
    if (["forall", "exists", "not_exists", "exists_unique", "at_most_one", "iota", "hilbert_eps", "hilbert_epsilon", "epsilon", "eps", "ε"].includes(qn) && lam1(a[1])) {
      const l = lam1(a[1]);
      const qKey = ["hilbert_eps", "hilbert_epsilon", "epsilon", "eps", "ε"].includes(qn) ? "hilbert_eps" : qn;
      return createBlock(`q_${qKey}`, { res: varName, domain: exprToSource(a[0]) || "items", x: l.x, cond: l.body });
    }
    if ((qn === "forall_impl" || qn === "exists_and") && lam1(a[1]) && lam1(a[2])) {
      const l1 = lam1(a[1]), l2 = lam1(a[2]);
      return createBlock(`q_${qn}`, { res: varName, domain: exprToSource(a[0]) || "items", x: l1.x, a: l1.body, b: l2.body });
    }
    if ((qn === "forall2" || qn === "forall_exists") && lam2(a[2])) {
      const l = lam2(a[2]);
      return createBlock(`q_${qn}`, { res: varName, domA: exprToSource(a[0]) || "A", domB: exprToSource(a[1]) || "B", x: l.x, y: l.y, rel: l.body });
    }

    // 3. Кардинальные
    if ((qn === "count_where" || qn === "majority") && lam1(a[1])) {
      const l = lam1(a[1]);
      return createBlock(`q_${qn}`, { res: varName, domain: exprToSource(a[0]) || "items", x: l.x, cond: l.body });
    }
    if ((qn === "at_least" || qn === "at_most" || qn === "exactly") && lam1(a[2])) {
      const l = lam1(a[2]);
      return createBlock(`q_${qn}`, { res: varName, domain: exprToSource(a[0]) || "items", k: exprToSource(a[1]) || "2", x: l.x, cond: l.body });
    }
    if (qn === "between_count" && lam1(a[3])) {
      const l = lam1(a[3]);
      return createBlock("q_between_count", { res: varName, domain: exprToSource(a[0]) || "items", a: exprToSource(a[1]) || "1", b: exprToSource(a[2]) || "3", x: l.x, cond: l.body });
    }
    if (qn === "most" && lam1(a[1])) {
      const l = lam1(a[1]);
      return createBlock("q_most", { res: varName, domain: exprToSource(a[0]) || "items", x: l.x, cond: l.body, thr: exprToSource(getKwOrArg(v, 2, "threshold")) || "0.5" });
    }
    if (qn === "parity_mod" && lam1(a[3])) {
      const l = lam1(a[3]);
      return createBlock("q_parity_mod", { res: varName, domain: exprToSource(a[0]) || "items", m: exprToSource(a[1]) || "2", r: exprToSource(a[2]) || "0", x: l.x, cond: l.body });
    }
    if ((qn === "hartig" || qn === "more_than") && lam1(a[1]) && lam1(a[2])) {
      const l1 = lam1(a[1]), l2 = lam1(a[2]);
      return createBlock(`q_${qn}`, { res: varName, domain: exprToSource(a[0]) || "items", x: l1.x, a: l1.body, b: l2.body });
    }

    // 4. Множества и агрегация
    if (qn === "math_set" || qn === "set") {
      return createBlock("q_set_notation", { res: varName, spec: strVal(a[0], "{x | x >= π}") });
    }
    if (qn === "set_builder" && lam1(a[1])) {
      const l = lam1(a[1]);
      return createBlock("q_set_builder", { res: varName, universe: exprToSource(a[0]) || "ℝ", x: l.x, cond: l.body });
    }
    if (qn === "universe") {
      return createBlock("q_num_set", { res: varName, code: strVal(a[0], "R") });
    }
    if (qn === "math_interval") {
      const lc = getKwOrArg(v, 2, "lo_closed");
      const rc = getKwOrArg(v, 3, "hi_closed");
      const lbVal = lc && ((lc.type === "Literal" && lc.value === false) || exprToSource(lc) === "False") ? "False" : "True";
      const rbVal = rc && ((rc.type === "Literal" && rc.value === false) || exprToSource(rc) === "False") ? "False" : "True";
      return createBlock("q_math_interval", {
        res: varName,
        lo: exprToSource(a[0]) || "π",
        hi: exprToSource(a[1]) || "∞",
        lb: lbVal,
        rb: rbVal
      });
    }
    if (qn === "is_in") return createBlock("q_in_set", { res: varName, x: exprToSource(a[0]) || "x", domain: exprToSource(a[1]) || "A" });
    if (qn === "not_in") return createBlock("q_not_in_set", { res: varName, x: exprToSource(a[0]) || "x", domain: exprToSource(a[1]) || "A" });
    if (qn === "is_subset") return createBlock("q_is_subset", { res: varName, a: exprToSource(a[0]) || "A", b: exprToSource(a[1]) || "B" });
    if (qn === "set_eq") return createBlock("q_set_eq", { res: varName, a: exprToSource(a[0]) || "A", b: exprToSource(a[1]) || "B" });
    if (qn === "set_complement") return createBlock("q_set_comp", { res: varName, a: exprToSource(a[0]) || "A", u: exprToSource(a[1]) || "ℝ" });
    if (qn === "set_symdiff") return createBlock("q_set_symdiff", { res: varName, a: exprToSource(a[0]) || "A", b: exprToSource(a[1]) || "B" });
    if (qn === "cartesian") return createBlock("q_cartesian", { res: varName, a: exprToSource(a[0]) || "A", b: exprToSource(a[1]) || "B" });
    if (qn === "powerset") return createBlock("q_powerset", { res: varName, a: exprToSource(a[0]) || "A" });
    if (qn === "cardinality") return createBlock("q_cardinality", { res: varName, a: exprToSource(a[0]) || "A" });
    if (qn === "filter" && lam1(a[1])) {
      const l = lam1(a[1]);
      return createBlock("q_filter", { res: varName, domain: exprToSource(a[0]) || "items", x: l.x, cond: l.body });
    }
    if ((qn === "sum" || qn === "prod" || qn === "map_set") && lam1(a[1])) {
      const l = lam1(a[1]);
      return createBlock(`q_${qn}`, { res: varName, domain: exprToSource(a[0]) || "items", x: l.x, expr: l.body });
    }
    if ((qn === "subset_pred" || qn === "disjoint_pred") && lam1(a[1]) && lam1(a[2])) {
      const l1 = lam1(a[1]), l2 = lam1(a[2]);
      return createBlock(`q_${qn}`, { res: varName, domain: exprToSource(a[0]) || "items", x: l1.x, a: l1.body, b: l2.body });
    }
    if (qn === "set_union" || qn === "set_inter" || qn === "set_diff") {
      return createBlock(`q_${qn}`, { res: varName, a: exprToSource(a[0]) || "A", b: exprToSource(a[1]) || "B" });
    }

    // 5. Вероятность и статистика
    if (qn === "prob" && lam1(a[1])) {
      const l = lam1(a[1]);
      return createBlock("q_prob", { res: varName, domain: exprToSource(a[0]) || "items", x: l.x, cond: l.body });
    }
    if (qn === "cond_prob" && lam1(a[1]) && lam1(a[2])) {
      const l1 = lam1(a[1]), l2 = lam1(a[2]);
      return createBlock("q_cond_prob", { res: varName, domain: exprToSource(a[0]) || "items", x: l1.x, a: l1.body, b: l2.body });
    }
    if (qn === "almost_all" && lam1(a[1])) {
      const l = lam1(a[1]);
      return createBlock("q_almost_all", { res: varName, domain: exprToSource(a[0]) || "items", x: l.x, cond: l.body, eps: exprToSource(getKwOrArg(v, 2, "eps")) || "0.05" });
    }
    if ((qn === "expect" || qn === "variance" || qn === "stddev") && lam1(a[1])) {
      const l = lam1(a[1]);
      return createBlock(`q_${qn}`, { res: varName, domain: exprToSource(a[0]) || "items", x: l.x, expr: l.body });
    }
    if (qn === "quantile") {
      return createBlock("q_quantile", { res: varName, domain: exprToSource(a[0]) || "items", alpha: exprToSource(getKwOrArg(v, 1, "alpha")) || "0.95" });
    }
    if (qn === "entropy" || qn === "sample") {
      return createBlock(`q_${qn}`, { res: varName, domain: exprToSource(a[0]) || "items" });
    }

    // 6. Оптимизация и порядок
    if (qn === "interval") {
      return createBlock("q_interval", {
        res: varName,
        lo: exprToSource(getKwOrArg(v, 0, "lo")) || "0",
        hi: exprToSource(getKwOrArg(v, 1, "hi")) || "10",
        steps: exprToSource(getKwOrArg(v, 2, "steps")) || "64"
      });
    }
    if (["argmax", "argmin", "max_of", "min_of"].includes(qn) && lam1(a[1])) {
      const l = lam1(a[1]);
      return createBlock(`q_${qn}`, { res: varName, domain: exprToSource(a[0]) || "dom", x: l.x, expr: l.body });
    }
    if (qn === "best_response" && lam2(a[1])) {
      const l = lam2(a[1]);
      return createBlock("q_best_response", { res: varName, domain: exprToSource(a[0]) || "dom", s: l.x, opp: l.y, payoff: l.body, otherVal: exprToSource(a[2]) || "0" });
    }
    if (qn === "pareto" && lam1(a[1]) && lam1(a[2])) {
      const l1 = lam1(a[1]), l2 = lam1(a[2]);
      return createBlock("q_pareto", { res: varName, domain: exprToSource(a[0]) || "items", x: l1.x, f1: l1.body, f2: l2.body });
    }
    if (qn === "is_monotone") {
      return createBlock("q_is_monotone", { res: varName, domain: exprToSource(a[0]) || "history", dir: strVal(getKwOrArg(v, 1, "dir"), "inc") });
    }
    if (qn === "integrate" && lam1(a[3])) {
      const l = lam1(a[3]);
      return createBlock("q_integrate", { res: varName, lo: exprToSource(a[0]) || "0", hi: exprToSource(a[1]) || "1", steps: exprToSource(a[2]) || "100", x: l.x, expr: l.body });
    }

    // 7. Темпоральные (LTL)
    if (qn === "globally" && lam1(a[1])) {
      const l = lam1(a[1]);
      return createBlock("q_globally", { res: varName, traj: exprToSource(a[0]) || "history", x: l.x, cond: l.body });
    }
    if ((qn === "eventually" || qn === "finally") && lam1(a[1])) {
      const l = lam1(a[1]);
      return createBlock("q_finally", { res: varName, traj: exprToSource(a[0]) || "history", x: l.x, cond: l.body });
    }
    if (qn === "next" && lam1(a[2])) {
      const l = lam1(a[2]);
      return createBlock("q_next", { res: varName, traj: exprToSource(a[0]) || "history", t: exprToSource(a[1]) || "0", x: l.x, cond: l.body });
    }
    if ((qn === "until" || qn === "weak_until" || qn === "release") && lam1(a[1]) && lam1(a[2])) {
      const l1 = lam1(a[1]), l2 = lam1(a[2]);
      return createBlock(`q_${qn}`, { res: varName, traj: exprToSource(a[0]) || "history", x: l1.x, p: l1.body, q: l2.body });
    }
    if (qn === "eventually_always" && lam1(a[1])) {
      const l = lam1(a[1]);
      return createBlock("q_eventually_always", { res: varName, traj: exprToSource(a[0]) || "history", x: l.x, cond: l.body, tail: exprToSource(getKwOrArg(v, 2, "min_tail")) || "3" });
    }
    if (qn === "always_eventually" && lam1(a[1])) {
      const l = lam1(a[1]);
      return createBlock("q_always_eventually", { res: varName, traj: exprToSource(a[0]) || "history", x: l.x, cond: l.body, hits: exprToSource(getKwOrArg(v, 2, "min_hits")) || "2" });
    }

    // 8. Пространственные
    if (qn === "neighbors") {
      return createBlock("q_neighbors", {
        res: varName,
        grid: exprToSource(a[0]) || "grid",
        x: exprToSource(a[1]) || "5",
        y: exprToSource(a[2]) || "5",
        mode: strVal(getKwOrArg(v, 3, "mode"), "moore")
      });
    }
    if (qn === "nearest") {
      return createBlock("q_nearest", { res: varName, point: exprToSource(a[0]) || "5.2", candidates: exprToSource(a[1]) || "items" });
    }
    if (qn === "ball") {
      return createBlock("q_ball", { res: varName, point: exprToSource(a[0]) || "5", r: exprToSource(a[1]) || "1.5", candidates: exprToSource(a[2]) || "items" });
    }
    if (qn === "grad" || qn === "laplacian") {
      return createBlock(`q_${qn}`, { res: varName, grid: exprToSource(a[0]) || "grid", x: exprToSource(a[1]) || "5", y: exprToSource(a[2]) || "5" });
    }
    if (qn === "diameter") {
      return createBlock("q_diameter", { res: varName, domain: exprToSource(a[0]) || "items" });
    }

    return null;
  }

  global.SCSQuantorCatalog = {
    SUBCATEGORIES,
    BLOCKS,
    fromAst
  };
})(window);
