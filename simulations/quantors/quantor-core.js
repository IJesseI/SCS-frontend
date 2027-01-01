/* SCS Platform — Quantors Core: логические связки, классические, кардинальные, множественные и вероятностные кванторы */
(function (global) {
  "use strict";

  const Q = (global.SCSQuantors = global.SCSQuantors || {});

  /* === 0. Символьные константы и символьная арифметика === */
  function isSym(v) { return Boolean(v && v.__scsType === "Sym"); }
  function makeSym(expr, prec = 5) {
    return {
      __scsType: "Sym", __scsSym: true,
      expr: String(expr), prec,
      toString() { return this.expr; },
      valueOf() { return NaN; }
    };
  }
  function symNum(n) {
    const x = Number(n);
    if (!Number.isFinite(x)) return String(n);
    return Number.isInteger(x) ? String(x) : String(Number(x.toPrecision(12)));
  }
  function symExpr(v, parentPrec = 0, strict = false) {
    if (isSym(v)) {
      const p = v.prec ?? 5;
      return (p < parentPrec || (strict && p === parentPrec)) ? `(${v.expr})` : v.expr;
    }
    return symNum(v);
  }
  function symAdd(a, b) {
    if (!isSym(a) && !isSym(b)) return Number(a) + Number(b);
    return makeSym(`${symExpr(a, 1)} + ${symExpr(b, 1)}`, 1);
  }
  function symSub(a, b) {
    if (!isSym(a) && !isSym(b)) return Number(a) - Number(b);
    return makeSym(`${symExpr(a, 1)} - ${symExpr(b, 1, true)}`, 1);
  }
  function symMul(a, b) {
    if (!isSym(a) && !isSym(b)) return Number(a) * Number(b);
    if ((!isSym(a) && Number(a) === 0) || (!isSym(b) && Number(b) === 0)) return 0;
    return makeSym(`${symExpr(a, 2)} * ${symExpr(b, 2)}`, 2);
  }
  function symDiv(a, b) {
    if (!isSym(a) && !isSym(b)) return Number(a) / Number(b);
    return makeSym(`${symExpr(a, 2)} / ${symExpr(b, 2, true)}`, 2);
  }
  function symNeg(a) {
    if (!isSym(a)) return -Number(a);
    return makeSym(`-${symExpr(a, 4, true)}`, 4);
  }
  function symIsZero(v) {
    if (isSym(v)) return v.expr.trim() === "0";
    return Math.abs(Number(v)) < 1e-12;
  }
  Q.symbol = function (name) { return makeSym(name, 5); };

  function toArray(domain) {
    if (Array.isArray(domain)) return domain;
    if (domain && domain.__scsType === "MathSet" && typeof domain.toArray === "function") return domain.toArray();
    if (domain && typeof domain[Symbol.iterator] === "function") return Array.from(domain);
    throw new Error("Квантор ожидает итерируемую область определения (список / множество).");
  }

  function itemKey(v) {
    if (v === null) return "null";
    const t = typeof v;
    if (t === "number" || t === "string" || t === "boolean") return `${t}:${v}`;
    try { return `obj:${JSON.stringify(v)}`; } catch { return `ref:${String(v)}`; }
  }

  /* === 1. Логические операции (пропозициональная логика / булевы связки) === */
  Q.neg = (p) => !Boolean(p);
  Q.conj = (p, q) => Boolean(p) && Boolean(q);
  Q.disj = (p, q) => Boolean(p) || Boolean(q);
  Q.impl = (p, q) => !Boolean(p) || Boolean(q);
  Q.equiv = (p, q) => Boolean(p) === Boolean(q);
  Q.xor = (p, q) => Boolean(p) !== Boolean(q);
  Q.nand = (p, q) => !(Boolean(p) && Boolean(q));
  Q.nor = (p, q) => !(Boolean(p) || Boolean(q));
  Q.nimpl = (p, q) => Boolean(p) && !Boolean(q);
  Q.conv_impl = (p, q) => Boolean(p) || !Boolean(q);

  Q.big_and = function (vals) {
    const arr = toArray(vals);
    for (let i = 0; i < arr.length; i++) if (!arr[i]) return false;
    return true;
  };

  Q.big_or = function (vals) {
    const arr = toArray(vals);
    for (let i = 0; i < arr.length; i++) if (arr[i]) return true;
    return false;
  };

  /* === 1b. Правила вывода и следствия (из True → значение / вывод) === */
  Q.deduce = (cond, val, fallback = null) => (Boolean(cond) ? val : fallback);
  Q.ite = (cond, thenVal, elseVal) => (Boolean(cond) ? thenVal : elseVal);
  Q.cases = (c1, v1, c2, v2, fallback = null) => (Boolean(c1) ? v1 : (Boolean(c2) ? v2 : fallback));
  Q.modus_ponens = (p, implPQ, val = true, fallback = null) => (Boolean(p) && Boolean(implPQ) ? val : fallback);
  Q.modus_tollens = (notQ, implPQ) => Boolean(notQ) && Boolean(implPQ);

  /* === 2. Классические логические кванторы (логика 1-го порядка) === */
  Q.forall = function (domain, pred) {
    const arr = toArray(domain);
    for (let i = 0; i < arr.length; i++) {
      if (!pred(arr[i], i)) return false;
    }
    return true;
  };

  Q.exists = function (domain, pred) {
    const arr = toArray(domain);
    for (let i = 0; i < arr.length; i++) {
      if (pred(arr[i], i)) return true;
    }
    return false;
  };

  Q.not_exists = function (domain, pred) {
    return !Q.exists(domain, pred);
  };

  Q.exists_unique = function (domain, pred) {
    const arr = toArray(domain);
    let count = 0;
    for (let i = 0; i < arr.length; i++) {
      if (pred(arr[i], i)) {
        count++;
        if (count > 1) return false;
      }
    }
    return count === 1;
  };

  Q.at_most_one = function (domain, pred) {
    const arr = toArray(domain);
    let count = 0;
    for (let i = 0; i < arr.length; i++) {
      if (pred(arr[i], i)) {
        count++;
        if (count > 1) return false;
      }
    }
    return true;
  };

  // Ограниченный квантор всеобщности: ∀x ∈ D: A(x) → B(x)
  Q.forall_impl = function (domain, predA, predB) {
    const arr = toArray(domain);
    for (let i = 0; i < arr.length; i++) {
      if (predA(arr[i], i) && !predB(arr[i], i)) return false;
    }
    return true;
  };

  // Ограниченный квантор существования: ∃x ∈ D: A(x) ∧ B(x)
  Q.exists_and = function (domain, predA, predB) {
    const arr = toArray(domain);
    for (let i = 0; i < arr.length; i++) {
      if (predA(arr[i], i) && predB(arr[i], i)) return true;
    }
    return false;
  };

  // Оператор определённой дескрипции Пеано–Рассела: ιx. P(x)
  Q.iota = function (domain, pred) {
    const arr = toArray(domain);
    let found = null;
    let count = 0;
    for (let i = 0; i < arr.length; i++) {
      if (pred(arr[i], i)) {
        count++;
        if (count > 1) return null;
        found = arr[i];
      }
    }
    return count === 1 ? found : null;
  };

  // Эпсилон-квантор (оператор выбора) Гильберта: εx. P(x)
  // Возвращает некоторый свидетель x ∈ D с P(x); если такого нет — произвольный элемент D.
  Q.hilbert_eps = function (domain, pred) {
    const arr = toArray(domain);
    if (!arr.length) return null;
    if (typeof pred !== "function") return arr[0];
    for (let i = 0; i < arr.length; i++) {
      if (pred(arr[i], i)) return arr[i];
    }
    return arr[0];
  };
  Q.epsilon = Q.hilbert_eps;
  Q.eps = Q.hilbert_eps;
  Q.hilbert_epsilon = Q.hilbert_eps;

  // Бинарный квантор: ∀x ∈ A ∀y ∈ B: R(x, y)
  Q.forall2 = function (domA, domB, rel) {
    const a = toArray(domA);
    const b = toArray(domB);
    for (let i = 0; i < a.length; i++) {
      for (let j = 0; j < b.length; j++) {
        if (!rel(a[i], b[j])) return false;
      }
    }
    return true;
  };

  // Кванторная альтернация: ∀x ∈ A ∃y ∈ B: R(x, y)
  Q.forall_exists = function (domA, domB, rel) {
    const a = toArray(domA);
    const b = toArray(domB);
    for (let i = 0; i < a.length; i++) {
      let ok = false;
      for (let j = 0; j < b.length; j++) {
        if (rel(a[i], b[j])) { ok = true; break; }
      }
      if (!ok) return false;
    }
    return true;
  };

  /* === 3. Кардинальные и обобщённые кванторы (Мостовский–Линдстрём–Решер–Хэртиг) === */
  Q.count_where = function (domain, pred) {
    const arr = toArray(domain);
    let count = 0;
    for (let i = 0; i < arr.length; i++) {
      if (pred(arr[i], i)) count++;
    }
    return count;
  };

  Q.at_least = function (domain, k, pred) {
    const arr = toArray(domain);
    const need = Math.max(0, Number(k) || 0);
    let count = 0;
    for (let i = 0; i < arr.length; i++) {
      if (pred(arr[i], i)) {
        count++;
        if (count >= need) return true;
      }
    }
    return count >= need;
  };

  Q.at_most = function (domain, k, pred) {
    const arr = toArray(domain);
    const limit = Math.max(0, Number(k) || 0);
    let count = 0;
    for (let i = 0; i < arr.length; i++) {
      if (pred(arr[i], i)) {
        count++;
        if (count > limit) return false;
      }
    }
    return true;
  };

  Q.exactly = function (domain, k, pred) {
    const arr = toArray(domain);
    const need = Math.max(0, Number(k) || 0);
    let count = 0;
    for (let i = 0; i < arr.length; i++) {
      if (pred(arr[i], i)) {
        count++;
        if (count > need) return false;
      }
    }
    return count === need;
  };

  Q.between_count = function (domain, a, b, pred) {
    const c = Q.count_where(domain, pred);
    return c >= Number(a) && c <= Number(b);
  };

  Q.most = function (domain, pred, threshold = 0.5) {
    const arr = toArray(domain);
    if (!arr.length) return false;
    return Q.count_where(arr, pred) / arr.length >= Number(threshold);
  };

  // Квантор Решера (строгое большинство: |P| > |¬P|)
  Q.majority = function (domain, pred) {
    const arr = toArray(domain);
    if (!arr.length) return false;
    return Q.count_where(arr, pred) * 2 > arr.length;
  };

  // Модульный квантор счёта: |{x : P(x)}| ≡ r (mod m)
  Q.parity_mod = function (domain, m, r, pred) {
    const mod = Math.max(1, Math.trunc(Number(m) || 2));
    const rem = ((Math.trunc(Number(r) || 0) % mod) + mod) % mod;
    return Q.count_where(domain, pred) % mod === rem;
  };

  // Квантор равномощности Хэртига (1962): |{x: A(x)}| == |{x: B(x)}|
  Q.hartig = function (domain, predA, predB) {
    const arr = toArray(domain);
    return Q.count_where(arr, predA) === Q.count_where(arr, predB);
  };

  // Сравнительный квантор Решера: |{x: A(x)}| > |{x: B(x)}|
  Q.more_than = function (domain, predA, predB) {
    const arr = toArray(domain);
    return Q.count_where(arr, predA) > Q.count_where(arr, predB);
  };

  /* === 4. Теоретико-множественные и алгебраические кванторы === */
  Q.filter = function (domain, pred) {
    const arr = toArray(domain);
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      if (pred(arr[i], i)) out.push(arr[i]);
    }
    return out;
  };

  Q.sum = function (domain, fn, weightFn = null) {
    const arr = toArray(domain);
    let total = 0;
    for (let i = 0; i < arr.length; i++) {
      const w = weightFn ? Number(weightFn(arr[i], i)) : 1;
      const v = fn ? Number(fn(arr[i], i)) : Number(arr[i]);
      total += w * v;
    }
    return total;
  };

  Q.prod = function (domain, fn = null) {
    const arr = toArray(domain);
    let acc = 1;
    for (let i = 0; i < arr.length; i++) {
      acc *= fn ? Number(fn(arr[i], i)) : Number(arr[i]);
    }
    return acc;
  };

  Q.subset_pred = function (domain, predA, predB) {
    return Q.forall_impl(domain, predA, predB);
  };

  Q.disjoint_pred = function (domain, predA, predB) {
    return !Q.exists_and(domain, predA, predB);
  };

  Q.map_set = function (domain, fn) {
    const arr = toArray(domain);
    return arr.map((x, i) => fn(x, i));
  };

  Q.set_union = function (domA, domB) {
    const seen = new Set();
    const out = [];
    for (const x of [...toArray(domA), ...toArray(domB)]) {
      const k = itemKey(x);
      if (!seen.has(k)) { seen.add(k); out.push(x); }
    }
    return out;
  };

  Q.set_inter = function (domA, domB) {
    const bKeys = new Set(toArray(domB).map(itemKey));
    const seen = new Set();
    const out = [];
    for (const x of toArray(domA)) {
      const k = itemKey(x);
      if (bKeys.has(k) && !seen.has(k)) { seen.add(k); out.push(x); }
    }
    return out;
  };

  Q.set_diff = function (domA, domB) {
    const bKeys = new Set(toArray(domB).map(itemKey));
    const seen = new Set();
    const out = [];
    for (const x of toArray(domA)) {
      const k = itemKey(x);
      if (!bKeys.has(k) && !seen.has(k)) { seen.add(k); out.push(x); }
    }
    return out;
  };

  /* === 5. Вероятностные, статистические и теоретико-информационные кванторы === */
  Q.expect = function (domain, fn, weightFn = null) {
    const arr = toArray(domain);
    if (!arr.length) return 0;
    let wSum = 0;
    let vSum = 0;
    for (let i = 0; i < arr.length; i++) {
      const w = weightFn ? Number(weightFn(arr[i], i)) : 1;
      const v = fn ? Number(fn(arr[i], i)) : Number(arr[i]);
      wSum += w;
      vSum += w * v;
    }
    return wSum > 0 ? vSum / wSum : 0;
  };

  Q.variance = function (domain, fn, weightFn = null) {
    const arr = toArray(domain);
    if (arr.length < 2) return 0;
    const mu = Q.expect(arr, fn, weightFn);
    let wSum = 0;
    let acc = 0;
    for (let i = 0; i < arr.length; i++) {
      const w = weightFn ? Number(weightFn(arr[i], i)) : 1;
      const v = fn ? Number(fn(arr[i], i)) : Number(arr[i]);
      wSum += w;
      acc += w * (v - mu) * (v - mu);
    }
    return wSum > 0 ? acc / wSum : 0;
  };

  Q.stddev = function (domain, fn, weightFn = null) {
    return Math.sqrt(Math.max(0, Q.variance(domain, fn, weightFn)));
  };

  Q.quantile = function (domain, alpha = 0.5, fn = null) {
    const arr = toArray(domain);
    if (!arr.length) return 0;
    const vals = arr.map((x, i) => (fn ? Number(fn(x, i)) : Number(x))).sort((a, b) => a - b);
    const p = Math.max(0, Math.min(1, Number(alpha)));
    const pos = p * (vals.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    if (lo === hi) return vals[lo];
    return vals[lo] + (vals[hi] - vals[lo]) * (pos - lo);
  };

  Q.prob = function (samples, pred) {
    const arr = toArray(samples);
    if (!arr.length) return 0;
    return Q.count_where(arr, pred) / arr.length;
  };

  Q.cond_prob = function (samples, predA, predB) {
    const arr = toArray(samples);
    let bCount = 0;
    let abCount = 0;
    for (let i = 0; i < arr.length; i++) {
      if (predB(arr[i], i)) {
        bCount++;
        if (predA(arr[i], i)) abCount++;
      }
    }
    return bCount > 0 ? abCount / bCount : 0;
  };

  Q.entropy = function (samples) {
    const arr = toArray(samples);
    if (!arr.length) return 0;
    const freq = new Map();
    for (const x of arr) {
      const k = itemKey(x);
      freq.set(k, (freq.get(k) || 0) + 1);
    }
    let h = 0;
    for (const c of freq.values()) {
      const p = c / arr.length;
      if (p > 0) h -= p * Math.log2(p);
    }
    return h;
  };

  Q.sample = function (domain, rng = Math.random) {
    const arr = toArray(domain);
    if (!arr.length) throw new Error("sample(): пустая область определения.");
    return arr[Math.floor(rng() * arr.length)];
  };

  Q.almost_all = function (samples, pred, eps = 0.05) {
    return Q.prob(samples, pred) >= 1 - Math.max(0, Math.min(1, Number(eps)));
  };

  /* === 5. Готовые математические операции: производная, предел, матрицы, системы === */
  Q.derivative = function (fn, x, order = 1) {
    const n = Math.max(1, Math.min(6, Math.round(Number(order) || 1)));
    const x0 = Number(x);
    const deriv = (f, xv, k) => {
      if (k <= 0) return Number(f(xv));
      const h = 1e-4 * Math.max(1, Math.abs(xv));
      return (deriv(f, xv + h, k - 1) - deriv(f, xv - h, k - 1)) / (2 * h);
    };
    return deriv(fn, x0, n);
  };

  Q.limit = function (fn, x, side = "both") {
    const x0 = Number(x);
    const eps = 1e-5 * Math.max(1, Math.abs(x0));
    if (side === "left" || side === "<") return Number(fn(x0 - eps));
    if (side === "right" || side === ">" ) return Number(fn(x0 + eps));
    return (Number(fn(x0 - eps)) + Number(fn(x0 + eps))) / 2;
  };

  function matrixEntries(A) {
    return Array.isArray(A) ? A.map(row => Array.isArray(row) ? row.slice() : [row]) : [];
  }
  function matrixHasSym(m) { return m.some(row => row.some(isSym)); }

  Q.matrix_transpose = function (A) {
    const m = matrixEntries(A);
    if (!m.length) return [];
    const cols = Math.max(...m.map(r => r.length));
    const out = [];
    for (let j = 0; j < cols; j++) {
      const row = [];
      for (let i = 0; i < m.length; i++) row.push(m[i][j] ?? 0);
      out.push(row);
    }
    return out;
  };

  Q.matrix_mul = function (A, B) {
    const a = matrixEntries(A);
    const b = matrixEntries(B);
    if (!a.length || !b.length) return [];
    const sym = matrixHasSym(a) || matrixHasSym(b);
    const n = a.length, m = Math.max(...a.map(r => r.length)), p = Math.max(...b.map(r => r.length));
    const out = [];
    for (let i = 0; i < n; i++) {
      const row = [];
      for (let j = 0; j < p; j++) {
        let s = 0;
        for (let k = 0; k < m; k++) {
          const term = sym
            ? symMul(a[i][k] ?? 0, (b[k] || [])[j] ?? 0)
            : Number(a[i][k] || 0) * Number((b[k] || [])[j] || 0);
          s = sym ? symAdd(s, term) : s + term;
        }
        row.push(s);
      }
      out.push(row);
    }
    return out;
  };

  Q.matrix_det = function (A) {
    const m = matrixEntries(A);
    const n = m.length;
    if (!n) return 0;
    if (m.some(r => r.length !== n)) throw new Error("Определитель требует квадратную матрицу.");
    if (matrixHasSym(m)) {
      if (n > 6) throw new Error("Символьный определитель поддержан для матриц размером до 6.");
      const detRec = (mat) => {
        const k = mat.length;
        if (k === 1) return mat[0][0];
        if (k === 2) return symSub(symMul(mat[0][0], mat[1][1]), symMul(mat[0][1], mat[1][0]));
        let sum = 0;
        for (let c = 0; c < k; c++) {
          if (symIsZero(mat[0][c])) continue;
          const minor = [];
          for (let r = 1; r < k; r++) minor.push(mat[r].filter((_, j) => j !== c));
          const term = symMul(mat[0][c], detRec(minor));
          sum = (c % 2 === 0) ? symAdd(sum, term) : symSub(sum, term);
        }
        return sum;
      };
      return detRec(m);
    }
    const a = m.map(r => r.map(Number));
    let det = 1;
    for (let col = 0; col < n; col++) {
      let pivot = col;
      for (let r = col + 1; r < n; r++) if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
      if (Math.abs(a[pivot][col]) < 1e-12) return 0;
      if (pivot !== col) { [a[pivot], a[col]] = [a[col], a[pivot]]; det = -det; }
      det *= a[col][col];
      const pv = a[col][col];
      for (let r = col + 1; r < n; r++) {
        const f = a[r][col] / pv;
        for (let c = col; c < n; c++) a[r][c] -= f * a[col][c];
      }
    }
    return det;
  };

  function matrixEliminate(A, b) {
    const sym = matrixHasSym(A) || (Array.isArray(b) && b.some(isSym));
    const m = matrixEntries(A).map(r => r.slice());
    const n = m.length;
    const rhs = Array.isArray(b) ? b.slice() : [b];
    if (!n || m.some(r => r.length !== n)) throw new Error("Требуется квадратная матрица коэффициентов.");
    if (rhs.length !== n) throw new Error("Размер вектора правой части не совпадает с числом уравнений.");
    const aug = m.map((row, i) => [...row, rhs[i]]);
    for (let col = 0; col < n; col++) {
      let pivot = col;
      if (!sym) {
        for (let r = col + 1; r < n; r++) if (Math.abs(aug[r][col]) > Math.abs(aug[pivot][col])) pivot = r;
        if (Math.abs(aug[pivot][col]) < 1e-12) throw new Error("Система вырождена или не имеет единственного решения.");
      } else {
        pivot = -1;
        for (let r = col; r < n; r++) if (!symIsZero(aug[r][col])) { pivot = r; break; }
        if (pivot < 0) throw new Error("Система вырождена или не имеет единственного решения.");
      }
      if (pivot !== col) [aug[pivot], aug[col]] = [aug[col], aug[pivot]];
      const pv = aug[col][col];
      for (let c = col; c <= n; c++) aug[col][c] = sym ? symDiv(aug[col][c], pv) : aug[col][c] / pv;
      for (let r = 0; r < n; r++) {
        if (r === col) continue;
        const f = aug[r][col];
        if (sym ? symIsZero(f) : f === 0) continue;
        for (let c = col; c <= n; c++) {
          const sub = sym ? symMul(f, aug[col][c]) : f * aug[col][c];
          aug[r][c] = sym ? symSub(aug[r][c], sub) : aug[r][c] - sub;
        }
      }
    }
    return { aug, sym, n };
  }

  Q.matrix_inverse = function (A) {
    const m = matrixEntries(A);
    const n = m.length;
    if (!n || m.some(r => r.length !== n)) throw new Error("Обратная матрица требует квадратную матрицу.");
    const sym = matrixHasSym(m);
    if (!sym) {
      const aug = m.map((row, i) => [...row.map(Number), ...Array.from({ length: n }, (_, j) => i === j ? 1 : 0)]);
      for (let col = 0; col < n; col++) {
        let pivot = col;
        for (let r = col + 1; r < n; r++) if (Math.abs(aug[r][col]) > Math.abs(aug[pivot][col])) pivot = r;
        if (Math.abs(aug[pivot][col]) < 1e-12) throw new Error("Матрица вырождена, обратной не существует.");
        if (pivot !== col) [aug[pivot], aug[col]] = [aug[col], aug[pivot]];
        const pv = aug[col][col];
        for (let c = 0; c < 2 * n; c++) aug[col][c] /= pv;
        for (let r = 0; r < n; r++) {
          if (r === col) continue;
          const f = aug[r][col];
          if (f === 0) continue;
          for (let c = 0; c < 2 * n; c++) aug[r][c] -= f * aug[col][c];
        }
      }
      return aug.map(r => r.slice(n));
    }
    const aug = m.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => i === j ? 1 : 0)]);
    for (let col = 0; col < n; col++) {
      let pivot = -1;
      for (let r = col; r < n; r++) if (!symIsZero(aug[r][col])) { pivot = r; break; }
      if (pivot < 0) throw new Error("Матрица вырождена, обратной не существует.");
      if (pivot !== col) [aug[pivot], aug[col]] = [aug[col], aug[pivot]];
      const pv = aug[col][col];
      for (let c = 0; c < 2 * n; c++) aug[col][c] = symDiv(aug[col][c], pv);
      for (let r = 0; r < n; r++) {
        if (r === col) continue;
        const f = aug[r][col];
        if (symIsZero(f)) continue;
        for (let c = 0; c < 2 * n; c++) aug[r][c] = symSub(aug[r][c], symMul(f, aug[col][c]));
      }
    }
    return aug.map(r => r.slice(n));
  };

  Q.matrix_rank = function (A) {
    const m = matrixEntries(A);
    if (!m.length) return 0;
    const rows = m.length, cols = Math.max(...m.map(r => r.length));
    const a = m.map(r => Array.from({ length: cols }, (_, j) => Number(r[j] || 0)));
    let rank = 0;
    for (let col = 0; col < cols && rank < rows; col++) {
      let pivot = rank;
      for (let r = rank + 1; r < rows; r++) if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
      if (Math.abs(a[pivot][col]) < 1e-12) continue;
      [a[pivot], a[rank]] = [a[rank], a[pivot]];
      const pv = a[rank][col];
      for (let r = 0; r < rows; r++) {
        if (r === rank) continue;
        const f = a[r][col] / pv;
        for (let c = col; c < cols; c++) a[r][c] -= f * a[rank][c];
      }
      rank++;
    }
    return rank;
  };

  Q.matrix_trace = function (A) {
    const m = matrixEntries(A);
    const sym = matrixHasSym(m);
    let s = 0;
    for (let i = 0; i < m.length; i++) {
      const v = (m[i] || [])[i] ?? 0;
      s = sym ? symAdd(s, v) : s + Number(v);
    }
    return s;
  };

  Q.solve_linear = function (A, b) {
    const { aug, n } = matrixEliminate(A, b);
    return aug.map(r => r[n]);
  };
})(window);
