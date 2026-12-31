/* SCS Platform — Quantors Sets: произвольные математические множества (конечные, числовые ℝ/ℤ/ℕ/ℚ/∅, интервалы, {∀x ∈ U | P(x)}, операции) */
(function (global) {
  "use strict";

  const Q = (global.SCSQuantors = global.SCSQuantors || {});

  function itemKey(v) {
    if (v === null) return "null";
    const t = typeof v;
    if (t === "number") {
      if (Object.is(v, -0)) return "number:0";
      return `number:${Number(v.toFixed(10))}`;
    }
    if (t === "string" || t === "boolean") return `${t}:${v}`;
    try { return `obj:${JSON.stringify(v)}`; } catch { return `ref:${String(v)}`; }
  }

  function isMathSet(v) {
    return Boolean(v && typeof v === "object" && v.__scsType === "MathSet");
  }

  function isIntVal(x) {
    return typeof x === "number" && Number.isFinite(x) && Math.abs(x - Math.round(x)) < 1e-11;
  }

  function extractHintNumbers(text) {
    const out = [0, 1, -1, 2, -2, Math.PI, -Math.PI, Math.E];
    const str = String(text || "");
    if (/pi|π/i.test(str)) out.push(Math.PI, -Math.PI, 2 * Math.PI, Math.PI / 2);
    const matches = str.match(/-?\d+(?:\.\d+)?/g) || [];
    for (const m of matches) {
      const n = Number(m);
      if (Number.isFinite(n)) out.push(n);
    }
    return out;
  }

  function uniqueSortedNumbers(arr) {
    const nums = arr.filter(x => typeof x === "number" && Number.isFinite(x)).sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < nums.length; i++) {
      if (!out.length || Math.abs(nums[i] - out[out.length - 1]) > 1e-9) {
        out.push(nums[i]);
      }
    }
    return out;
  }

  function uniqueItems(arr) {
    const seen = new Set();
    const out = [];
    for (const x of arr) {
      const k = itemKey(x);
      if (!seen.has(k)) { seen.add(k); out.push(x); }
    }
    return out;
  }

  function fmtNum(n) {
    if (n === Infinity) return "+∞";
    if (n === -Infinity) return "-∞";
    if (Math.abs(n - Math.PI) < 1e-9) return "π";
    if (Math.abs(n + Math.PI) < 1e-9) return "-π";
    if (Math.abs(n - Math.E) < 1e-9) return "e";
    return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(4)));
  }

  function toMathSet(domain) {
    if (isMathSet(domain)) return domain;
    if (domain && !Array.isArray(domain) && typeof domain.lo === "number" && typeof domain.hi === "number") {
      return Q.math_interval(domain.lo, domain.hi, true, true, domain.steps || 64);
    }
    if (domain && domain.__scsDict && domain.map && typeof domain.map.lo === "number" && typeof domain.map.hi === "number") {
      return Q.math_interval(domain.map.lo, domain.map.hi, true, true, domain.map.steps || 64);
    }
    if (Array.isArray(domain)) return Q.finite_set(domain);
    if (domain && typeof domain[Symbol.iterator] === "function") return Q.finite_set(Array.from(domain));
    throw new Error("Ожидалось множество, интервал или список.");
  }

  // Строим богатую опорную сетку для непрерывной области с уточнением границ предикатов методом деления пополам
  function buildContinuousProbes(lo, hi, hints = []) {
    const loFinite = Number.isFinite(lo) ? lo : -1000;
    const hiFinite = Number.isFinite(hi) ? hi : 1000;
    const pts = [];

    if (Number.isFinite(lo) && Number.isFinite(hi)) {
      const n = 96;
      for (let i = 0; i <= n; i++) pts.push(lo + ((hi - lo) * i) / n);
    } else {
      const a = Number.isFinite(lo) ? lo : -20;
      const b = Number.isFinite(hi) ? hi : 20;
      const spanLo = Math.min(a, b);
      const spanHi = Math.max(a, b);
      const denseLo = Number.isFinite(lo) ? lo : Math.max(-25, spanLo);
      const denseHi = Number.isFinite(hi) ? hi : Math.min(25, Math.max(denseLo + 25, spanHi));
      for (let i = 0; i <= 80; i++) pts.push(denseLo + ((denseHi - denseLo) * i) / 80);

      const scales = [30, 50, 100, 250, 1000, 10000];
      for (const s of scales) {
        if (!Number.isFinite(hi)) pts.push((Number.isFinite(lo) ? lo : 0) + s);
        if (!Number.isFinite(lo)) pts.push((Number.isFinite(hi) ? hi : 0) - s);
      }
    }

    for (const h of hints) {
      if (h >= lo && h <= hi) {
        pts.push(h);
        for (const d of [-10, -5, -2, -1, -0.5, -0.1, 0.1, 0.5, 1, 2, 5, 10]) {
          const v = h + d;
          if (v >= lo && v <= hi) pts.push(v);
        }
      }
    }

    return uniqueSortedNumbers(pts.filter(v => v >= loFinite - 1e9 && v <= hiFinite + 1e9));
  }

  function refinePredicateSamples(baseSet, pred, hints = []) {
    const lo = typeof baseSet.boundLo === "number" ? baseSet.boundLo : -Infinity;
    const hi = typeof baseSet.boundHi === "number" ? baseSet.boundHi : Infinity;
    const probes = buildContinuousProbes(lo, hi, hints);
    const flags = probes.map(x => {
      try { return Boolean(baseSet.has(x) && pred(x)); } catch { return false; }
    });

    const accepted = [];
    const boundaries = [];
    for (let i = 0; i < probes.length; i++) {
      if (flags[i]) accepted.push(probes[i]);
      if (i + 1 < probes.length && flags[i] !== flags[i + 1]) {
        let l = probes[i], r = probes[i + 1];
        const leftOk = flags[i];
        for (let iter = 0; iter < 30; iter++) {
          const mid = 0.5 * (l + r);
          let mOk = false;
          try { mOk = Boolean(baseSet.has(mid) && pred(mid)); } catch { mOk = false; }
          if (mOk === leftOk) l = mid;
          else r = mid;
        }
        const b = leftOk ? l : r;
        boundaries.push(b);
        try {
          if (baseSet.has(b) && pred(b)) accepted.push(b);
        } catch {}
        // Добавляем плотные точки рядом с найденной границей (например, сразу справа от π)
        const dir = leftOk ? -1 : 1;
        for (const step of [1e-5, 0.01, 0.1, 0.25, 0.5, 1, 2, 4, 8, 16]) {
          const c = b + dir * step;
          if (c >= lo && c <= hi) {
            try { if (baseSet.has(c) && pred(c)) accepted.push(c); } catch {}
          }
        }
      }
    }

    // Если найдены 2 границы (ограниченный сегмент), добавляем плотную сетку между ними
    if (boundaries.length >= 2) {
      const bMin = Math.min(...boundaries), bMax = Math.max(...boundaries);
      if (bMax > bMin) {
        for (let i = 1; i < 48; i++) {
          const c = bMin + ((bMax - bMin) * i) / 48;
          try { if (baseSet.has(c) && pred(c)) accepted.push(c); } catch {}
        }
      }
    }

    return uniqueSortedNumbers(accepted);
  }

  function buildDiscreteCandidates(kind, hints = []) {
    const start = kind === "N" ? 1 : (kind === "N0" ? 0 : -100);
    const end = kind === "Z" ? 100 : 200;
    const set = new Set();
    for (let i = start; i <= end; i++) set.add(i);
    for (const h of hints) {
      const c = Math.round(h);
      for (let d = -25; d <= 25; d++) {
        const v = c + d;
        if (kind === "N" && v < 1) continue;
        if (kind === "N0" && v < 0) continue;
        set.add(v);
      }
    }
    return Array.from(set).sort((a, b) => a - b);
  }

  function makeMathSetObj(spec) {
    const obj = Object.create(null);
    obj.__scsType = "MathSet";
    obj.kind = spec.kind;
    obj.label = spec.label || "Set";
    obj.isFinite = Boolean(spec.isFinite);
    obj.isContinuous = Boolean(spec.isContinuous);
    obj.isDiscrete = Boolean(spec.isDiscrete);
    obj.boundLo = spec.boundLo ?? -Infinity;
    obj.boundHi = spec.boundHi ?? Infinity;
    obj.cardinalityLabel = spec.cardinalityLabel || null;
    obj.hints = spec.hints || [];
    obj._has = spec.has;
    obj._toArray = spec.toArray;
    obj.has = (x) => Boolean(obj._has(x));
    obj.contains = (x) => Boolean(obj._has(x));
    obj.toArray = () => obj._toArray();
    obj.toString = () => obj.label;
    obj.sample = () => {
      const arr = obj.toArray();
      if (!arr.length) throw new Error(`Множество ${obj.label} пусто.`);
      return arr[Math.floor(Math.random() * arr.length)];
    };
    obj.elements = () => obj.toArray();
    return obj;
  }

  /* === 1. Конечное множество === */
  Q.finite_set = function (items, label = null) {
    const uniq = uniqueItems(Array.isArray(items) ? items : Array.from(items || []));
    const keySet = new Set(uniq.map(itemKey));
    const nums = uniq.filter(x => typeof x === "number" && Number.isFinite(x));
    const lbl = label || (uniq.length === 0
      ? "∅"
      : `{${uniq.slice(0, 12).map(x => typeof x === "number" ? fmtNum(x) : String(x)).join(", ")}${uniq.length > 12 ? ", ..." : ""}}`);
    return makeMathSetObj({
      kind: uniq.length === 0 ? "empty" : "finite",
      label: lbl,
      isFinite: true,
      isContinuous: false,
      isDiscrete: true,
      boundLo: nums.length ? Math.min(...nums) : Infinity,
      boundHi: nums.length ? Math.max(...nums) : -Infinity,
      cardinalityLabel: uniq.length,
      has: (x) => keySet.has(itemKey(x)),
      toArray: () => uniq.slice()
    });
  };

  /* === 2. Стандартные числовые универсумы (ℝ, ℝ⁺, ℤ, ℕ, ℕ₀, ℚ, ∅) === */
  Q.universe = function (code = "R") {
    const c = String(code || "R").trim();
    if (c === "empty" || c === "∅" || c === "{}") {
      return Q.finite_set([], "∅");
    }
    if (c === "N" || c === "ℕ") {
      return makeMathSetObj({
        kind: "universe_N",
        label: "ℕ",
        isFinite: false,
        isContinuous: false,
        isDiscrete: true,
        boundLo: 1,
        boundHi: Infinity,
        cardinalityLabel: "ℵ₀ (счётное)",
        has: (x) => isIntVal(x) && Math.round(x) >= 1,
        toArray: () => buildDiscreteCandidates("N")
      });
    }
    if (c === "N0" || c === "ℕ0" || c === "ℕ₀") {
      return makeMathSetObj({
        kind: "universe_N0",
        label: "ℕ₀",
        isFinite: false,
        isContinuous: false,
        isDiscrete: true,
        boundLo: 0,
        boundHi: Infinity,
        cardinalityLabel: "ℵ₀ (счётное)",
        has: (x) => isIntVal(x) && Math.round(x) >= 0,
        toArray: () => buildDiscreteCandidates("N0")
      });
    }
    if (c === "Z" || c === "ℤ") {
      return makeMathSetObj({
        kind: "universe_Z",
        label: "ℤ",
        isFinite: false,
        isContinuous: false,
        isDiscrete: true,
        boundLo: -Infinity,
        boundHi: Infinity,
        cardinalityLabel: "ℵ₀ (счётное)",
        has: (x) => isIntVal(x),
        toArray: () => buildDiscreteCandidates("Z")
      });
    }
    if (c === "Q" || c === "ℚ") {
      return makeMathSetObj({
        kind: "universe_Q",
        label: "ℚ",
        isFinite: false,
        isContinuous: true,
        isDiscrete: false,
        boundLo: -Infinity,
        boundHi: Infinity,
        cardinalityLabel: "ℵ₀ (счётное)",
        has: (x) => typeof x === "number" && Number.isFinite(x),
        toArray: () => buildContinuousProbes(-20, 20, [0, 0.5, -0.5, 1, -1, 1.5, 2.5])
      });
    }
    if (c === "R+" || c === "R_pos" || c === "ℝ+" || c === "ℝ⁺") {
      return Q.math_interval(0, Infinity, false, false, 64, "ℝ⁺");
    }
    // По умолчанию ℝ
    return makeMathSetObj({
      kind: "universe_R",
      label: "ℝ",
      isFinite: false,
      isContinuous: true,
      isDiscrete: false,
      boundLo: -Infinity,
      boundHi: Infinity,
      cardinalityLabel: "𝔠 (континуум)",
      has: (x) => typeof x === "number" && Number.isFinite(x),
      toArray: () => buildContinuousProbes(-Infinity, Infinity, [0, 1, -1, Math.PI, Math.E])
    });
  };

  /* === 3. Математический интервал / луч: [a, b], (a, b], [π, +∞), (-∞, 0) === */
  Q.math_interval = function (lo, hi, loClosed = true, hiClosed = true, steps = 64, customLabel = null) {
    const a = Number(lo);
    const b = Number(hi);
    const lc = Boolean(loClosed) && Number.isFinite(a);
    const rc = Boolean(hiClosed) && Number.isFinite(b);
    const n = Math.max(8, Math.min(500, Math.round(Number(steps) || 64)));

    if (a > b || (a === b && (!lc || !rc))) {
      return Q.finite_set([], "∅");
    }
    if (a === b && lc && rc) {
      return Q.finite_set([a], `{${fmtNum(a)}}`);
    }

    const lbl = customLabel || `${lc ? "[" : "("}${fmtNum(a)}, ${fmtNum(b)}${rc ? "]" : ")"}`;
    const hasFn = (x) => {
      if (typeof x !== "number" || !Number.isFinite(x)) return false;
      const okL = lc ? x >= a - 1e-12 : x > a;
      const okR = rc ? x <= b + 1e-12 : x < b;
      return okL && okR;
    };

    const toArrFn = () => {
      if (Number.isFinite(a) && Number.isFinite(b)) {
        const eps = Math.max(1e-9, (b - a) * 1e-6);
        const start = lc ? a : a + eps;
        const stop = rc ? b : b - eps;
        if (start > stop) return [];
        const pts = [];
        for (let i = 0; i <= n; i++) pts.push(start + ((stop - start) * i) / n);
        return pts;
      }
      if (Number.isFinite(a) && !Number.isFinite(b)) {
        const start = lc ? a : a + 1e-6;
        const pts = [];
        for (let i = 0; i <= n; i++) pts.push(start + (20 * i) / n);
        for (const extra of [25, 50, 100, 250, 1000, 10000]) pts.push(start + extra);
        return uniqueSortedNumbers(pts);
      }
      if (!Number.isFinite(a) && Number.isFinite(b)) {
        const stop = rc ? b : b - 1e-6;
        const pts = [];
        for (const extra of [10000, 1000, 250, 100, 50, 25]) pts.push(stop - extra);
        for (let i = n; i >= 0; i--) pts.push(stop - (20 * i) / n);
        return uniqueSortedNumbers(pts);
      }
      return buildContinuousProbes(-Infinity, Infinity);
    };

    return makeMathSetObj({
      kind: "interval",
      label: lbl,
      isFinite: false,
      isContinuous: true,
      isDiscrete: false,
      boundLo: a,
      boundHi: b,
      cardinalityLabel: "𝔠 (континуум)",
      has: hasFn,
      toArray: toArrFn
    });
  };

  /* === 4. Произвольное множество через схему выделения: A = {∀x ∈ U | P(x)} === */
  Q.set_builder = function (baseDomain, pred, opts = {}) {
    const base = toMathSet(baseDomain);
    const varName = opts.varName || "x";
    const condText = opts.condText || "P(" + varName + ")";
    const hints = extractHintNumbers(condText);
    const label = opts.label || `{∀${varName} ∈ ${base.label} | ${condText}}`;

    // Если базовое множество конечно — сразу вычисляем точное конечное подмножество!
    if (base.isFinite) {
      const filtered = base.toArray().filter((x, i) => Boolean(pred(x, i)));
      return Q.finite_set(filtered, label);
    }

    const hasFn = (x) => {
      if (!base.has(x)) return false;
      try { return Boolean(pred(x)); } catch { return false; }
    };

    let cachedSamples = null;
    const toArrFn = () => {
      if (cachedSamples) return cachedSamples.slice();
      if (base.isDiscrete) {
        const kind = base.kind === "universe_N" ? "N" : (base.kind === "universe_N0" ? "N0" : "Z");
        const cands = base.kind.startsWith("universe_") ? buildDiscreteCandidates(kind, hints) : base.toArray();
        cachedSamples = cands.filter(x => hasFn(x));
      } else {
        cachedSamples = refinePredicateSamples(base, pred, [...(base.hints || []), ...hints]);
      }
      return cachedSamples.slice();
    };

    // Определяем, является ли результат конечным (например, {x ∈ ℤ | 0 < x < 5}) или бесконечным ({∀x ∈ ℝ | x >= π})
    let inferredFinite = false;
    let inferredCard = base.cardinalityLabel || "∞";
    if (base.isDiscrete) {
      const farPos = hasFn(100000) || hasFn(100001);
      const farNeg = base.boundLo < 0 && (hasFn(-100000) || hasFn(-100001));
      if (!farPos && !farNeg) {
        const arr = toArrFn();
        inferredFinite = true;
        inferredCard = arr.length;
      } else {
        inferredCard = "ℵ₀ (счётное)";
      }
    } else {
      const sampleArr = toArrFn();
      if (sampleArr.length === 0) {
        inferredFinite = true;
        inferredCard = 0;
      } else if (sampleArr.length === 1) {
        const x0 = sampleArr[0];
        if (!hasFn(x0 + 1e-4) && !hasFn(x0 - 1e-4)) {
          inferredFinite = true;
          inferredCard = 1;
        }
      }
    }

    return makeMathSetObj({
      kind: "predicate",
      label,
      isFinite: inferredFinite,
      isContinuous: base.isContinuous && !inferredFinite,
      isDiscrete: base.isDiscrete,
      boundLo: base.boundLo,
      boundHi: base.boundHi,
      cardinalityLabel: inferredCard,
      hints: [...(base.hints || []), ...hints],
      has: hasFn,
      toArray: toArrFn
    });
  };

  /* === 5. Теоретико-множественные операции для конечных И бесконечных MathSet === */
  Q.is_in = function (x, domain) {
    if (isMathSet(domain)) return domain.has(x);
    if (Array.isArray(domain)) return domain.some(el => itemKey(el) === itemKey(x));
    if (typeof domain === "string") return domain.includes(String(x));
    return false;
  };

  Q.not_in = function (x, domain) {
    return !Q.is_in(x, domain);
  };

  const origUnion = Q.set_union;
  Q.set_union = function (domA, domB) {
    if (!isMathSet(domA) && !isMathSet(domB) && origUnion) return origUnion(domA, domB);
    const A = toMathSet(domA), B = toMathSet(domB);
    if (A.isFinite && B.isFinite) {
      return Q.finite_set([...A.toArray(), ...B.toArray()], `(${A.label} ∪ ${B.label})`);
    }
    const hints = [...(A.hints || []), ...(B.hints || [])];
    return makeMathSetObj({
      kind: "union",
      label: `(${A.label} ∪ ${B.label})`,
      isFinite: false,
      isContinuous: A.isContinuous || B.isContinuous,
      isDiscrete: A.isDiscrete && B.isDiscrete,
      boundLo: Math.min(A.boundLo, B.boundLo),
      boundHi: Math.max(A.boundHi, B.boundHi),
      cardinalityLabel: (A.isContinuous || B.isContinuous) ? "𝔠 (континуум)" : "ℵ₀ (счётное)",
      hints,
      has: (x) => A.has(x) || B.has(x),
      toArray: () => uniqueItems([...A.toArray(), ...B.toArray()])
    });
  };

  const origInter = Q.set_inter;
  Q.set_inter = function (domA, domB) {
    if (!isMathSet(domA) && !isMathSet(domB) && origInter) return origInter(domA, domB);
    const A = toMathSet(domA), B = toMathSet(domB);
    if (A.isFinite) {
      return Q.finite_set(A.toArray().filter(x => B.has(x)), `(${A.label} ∩ ${B.label})`);
    }
    if (B.isFinite) {
      return Q.finite_set(B.toArray().filter(x => A.has(x)), `(${A.label} ∩ ${B.label})`);
    }
    const lo = Math.max(A.boundLo, B.boundLo);
    const hi = Math.min(A.boundHi, B.boundHi);
    const hints = [...(A.hints || []), ...(B.hints || [])];
    const hasFn = (x) => A.has(x) && B.has(x);
    let cached = null;
    const toArrFn = () => {
      if (cached) return cached.slice();
      if (A.isDiscrete || B.isDiscrete) {
        const disc = A.isDiscrete ? A : B;
        cached = disc.toArray().filter(x => hasFn(x));
      } else {
        const box = makeMathSetObj({
          kind: "box", label: "box", isFinite: false, isContinuous: true, isDiscrete: false,
          boundLo: lo, boundHi: hi, has: (x) => typeof x === "number" && x >= lo && x <= hi, toArray: () => []
        });
        cached = refinePredicateSamples(box, hasFn, hints);
      }
      return cached.slice();
    };
    const isEmpty = lo > hi || toArrFn().length === 0;
    return makeMathSetObj({
      kind: isEmpty ? "empty" : "inter",
      label: `(${A.label} ∩ ${B.label})`,
      isFinite: isEmpty || (A.isDiscrete && B.isDiscrete && Number.isFinite(lo) && Number.isFinite(hi)),
      isContinuous: !isEmpty && A.isContinuous && B.isContinuous,
      isDiscrete: A.isDiscrete || B.isDiscrete,
      boundLo: lo,
      boundHi: hi,
      cardinalityLabel: isEmpty ? 0 : ((A.isDiscrete || B.isDiscrete) ? (Number.isFinite(lo) && Number.isFinite(hi) ? toArrFn().length : "ℵ₀ (счётное)") : "𝔠 (континуум)"),
      hints,
      has: hasFn,
      toArray: toArrFn
    });
  };

  const origDiff = Q.set_diff;
  Q.set_diff = function (domA, domB) {
    if (!isMathSet(domA) && !isMathSet(domB) && origDiff) return origDiff(domA, domB);
    const A = toMathSet(domA), B = toMathSet(domB);
    if (A.isFinite) {
      return Q.finite_set(A.toArray().filter(x => !B.has(x)), `(${A.label} \\ ${B.label})`);
    }
    const hints = [...(A.hints || []), ...(B.hints || [])];
    const hasFn = (x) => A.has(x) && !B.has(x);
    let cached = null;
    const toArrFn = () => {
      if (cached) return cached.slice();
      if (A.isDiscrete) cached = A.toArray().filter(x => hasFn(x));
      else cached = refinePredicateSamples(A, (x) => !B.has(x), hints);
      return cached.slice();
    };
    return makeMathSetObj({
      kind: "diff",
      label: `(${A.label} \\ ${B.label})`,
      isFinite: false,
      isContinuous: A.isContinuous,
      isDiscrete: A.isDiscrete,
      boundLo: A.boundLo,
      boundHi: A.boundHi,
      cardinalityLabel: A.cardinalityLabel,
      hints,
      has: hasFn,
      toArray: toArrFn
    });
  };

  Q.set_complement = function (domA, universeDom = null) {
    const U = universeDom ? toMathSet(universeDom) : Q.universe("R");
    const A = toMathSet(domA);
    const diff = Q.set_diff(U, A);
    diff.label = `${A.label}ᶜ`;
    return diff;
  };

  Q.set_symdiff = function (domA, domB) {
    if (!isMathSet(domA) && !isMathSet(domB)) {
      const a = Array.isArray(domA) ? domA : Array.from(domA || []);
      const b = Array.isArray(domB) ? domB : Array.from(domB || []);
      const aK = new Set(a.map(itemKey)), bK = new Set(b.map(itemKey));
      return uniqueItems([...a.filter(x => !bK.has(itemKey(x))), ...b.filter(x => !aK.has(itemKey(x)))]);
    }
    const A = toMathSet(domA), B = toMathSet(domB);
    if (A.isFinite && B.isFinite) {
      const res = uniqueItems([...A.toArray().filter(x => !B.has(x)), ...B.toArray().filter(x => !A.has(x))]);
      return Q.finite_set(res, `(${A.label} △ ${B.label})`);
    }
    const hasFn = (x) => A.has(x) !== B.has(x);
    return makeMathSetObj({
      kind: "symdiff",
      label: `(${A.label} △ ${B.label})`,
      isFinite: false,
      isContinuous: A.isContinuous || B.isContinuous,
      isDiscrete: A.isDiscrete && B.isDiscrete,
      boundLo: Math.min(A.boundLo, B.boundLo),
      boundHi: Math.max(A.boundHi, B.boundHi),
      cardinalityLabel: (A.isContinuous || B.isContinuous) ? "𝔠 (континуум)" : "ℵ₀ (счётное)",
      has: hasFn,
      toArray: () => uniqueItems([...A.toArray().filter(x => !B.has(x)), ...B.toArray().filter(x => !A.has(x))])
    });
  };

  Q.is_subset = function (domA, domB) {
    const A = toMathSet(domA), B = toMathSet(domB);
    const pts = A.toArray();
    for (let i = 0; i < pts.length; i++) {
      if (!B.has(pts[i])) return false;
    }
    return true;
  };

  Q.set_eq = function (domA, domB) {
    return Q.is_subset(domA, domB) && Q.is_subset(domB, domA);
  };

  Q.cartesian = function (domA, domB) {
    const A = toMathSet(domA), B = toMathSet(domB);
    const arrA = A.toArray().slice(0, 60);
    const arrB = B.toArray().slice(0, 60);
    const pairs = [];
    for (let i = 0; i < arrA.length; i++) {
      for (let j = 0; j < arrB.length; j++) {
        pairs.push([arrA[i], arrB[j]]);
        if (pairs.length >= 2500) break;
      }
      if (pairs.length >= 2500) break;
    }
    if (!isMathSet(domA) && !isMathSet(domB)) return pairs;
    return makeMathSetObj({
      kind: "cartesian",
      label: `(${A.label} × ${B.label})`,
      isFinite: A.isFinite && B.isFinite,
      isContinuous: A.isContinuous || B.isContinuous,
      isDiscrete: A.isDiscrete && B.isDiscrete,
      cardinalityLabel: (A.isFinite && B.isFinite) ? (A.toArray().length * B.toArray().length) : "∞",
      has: (pair) => Array.isArray(pair) && pair.length === 2 && A.has(pair[0]) && B.has(pair[1]),
      toArray: () => pairs.slice()
    });
  };

  Q.powerset = function (domA) {
    const A = toMathSet(domA);
    if (!A.isFinite) throw new Error(`Булеан 𝒫(${A.label}) определён в песочнице только для конечных множеств (|A| ≤ 12).`);
    const arr = A.toArray();
    if (arr.length > 12) throw new Error(`Булеан 𝒫(A) ограничен |A| ≤ 12 (получено ${arr.length}).`);
    const out = [[]];
    for (const el of arr) {
      const len = out.length;
      for (let i = 0; i < len; i++) out.push([...out[i], el]);
    }
    return out;
  };

  Q.cardinality = function (domain) {
    if (isMathSet(domain)) {
      if (domain.isFinite) return domain.toArray().length;
      return domain.cardinalityLabel || "∞";
    }
    if (Array.isArray(domain)) return uniqueItems(domain).length;
    if (typeof domain === "string") return domain.length;
    return 0;
  };

  Q.isMathSet = isMathSet;
  Q.toMathSet = toMathSet;
})(window);
