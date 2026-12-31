/* SCS Platform — Quantors Solvers: оптимизация, порядок, Парето, интеграл, Fix и темпоральная логика LTL */
(function (global) {
  "use strict";

  const Q = (global.SCSQuantors = global.SCSQuantors || {});

  /* === 1. Кванторы оптимизации (дискретная область или 1D-интервал [lo, hi]) === */
  function isInterval(domain) {
    return domain && !Array.isArray(domain) && typeof domain.lo === "number" && typeof domain.hi === "number";
  }

  function optimize1D(lo, hi, fn, isMax, steps = 64) {
    let bestX = lo;
    let bestVal = fn(lo);
    const n = Math.max(8, Math.min(500, Math.round(steps)));
    for (let i = 1; i <= n; i++) {
      const x = lo + ((hi - lo) * i) / n;
      const v = fn(x);
      if (isMax ? v > bestVal : v < bestVal) {
        bestVal = v;
        bestX = x;
      }
    }
    // Локальное уточнение вокруг найденной точки (тернарный поиск)
    const dx = (hi - lo) / n;
    let l = Math.max(lo, bestX - dx);
    let r = Math.min(hi, bestX + dx);
    for (let k = 0; k < 20; k++) {
      const m1 = l + (r - l) / 3;
      const m2 = r - (r - l) / 3;
      const v1 = fn(m1);
      const v2 = fn(m2);
      if (isMax ? v1 < v2 : v1 > v2) l = m1;
      else r = m2;
    }
    const xOpt = (l + r) / 2;
    return { x: xOpt, value: fn(xOpt) };
  }

  function toList(domain) {
    if (Array.isArray(domain)) return domain;
    if (domain && domain.__scsType === "MathSet" && typeof domain.toArray === "function") return domain.toArray();
    return Array.from(domain || []);
  }

  function optimizeOver(domain, fn, isMax) {
    if (isInterval(domain)) {
      return optimize1D(domain.lo, domain.hi, fn, isMax, domain.steps || 64);
    }
    const isContSet = Boolean(domain && domain.__scsType === "MathSet" && domain.isContinuous);
    const arr = toList(domain);
    if (!arr.length) throw new Error("Квантор оптимизации получил пустую область определения.");
    let bestIdx = 0;
    let bestX = arr[0];
    let bestVal = Number(fn(arr[0], 0));
    for (let i = 1; i < arr.length; i++) {
      const v = Number(fn(arr[i], i));
      if (isMax ? v > bestVal : v < bestVal) {
        bestVal = v;
        bestX = arr[i];
        bestIdx = i;
      }
    }
    // Локальное уточнение для непрерывного MathSet (с проверкой принадлежности domain.has)
    if (isContSet && typeof bestX === "number" && arr.length >= 2) {
      let l = bestIdx > 0 ? arr[bestIdx - 1] : bestX;
      let r = bestIdx + 1 < arr.length ? arr[bestIdx + 1] : bestX;
      if (r > l) {
        for (let k = 0; k < 24; k++) {
          const m1 = l + (r - l) / 3;
          const m2 = r - (r - l) / 3;
          const ok1 = domain.has(m1);
          const ok2 = domain.has(m2);
          if (!ok1 && !ok2) break;
          if (!ok1) { l = m1; continue; }
          if (!ok2) { r = m2; continue; }
          const v1 = Number(fn(m1));
          const v2 = Number(fn(m2));
          if (isMax ? v1 < v2 : v1 > v2) l = m1;
          else r = m2;
        }
        const cand = 0.5 * (l + r);
        if (domain.has(cand)) {
          const cv = Number(fn(cand));
          if (isMax ? cv >= bestVal : cv <= bestVal) {
            bestX = cand;
            bestVal = cv;
          }
        }
      }
    }
    return { x: bestX, value: bestVal };
  }

  Q.argmax = (domain, fn) => optimizeOver(domain, fn, true).x;
  Q.argmin = (domain, fn) => optimizeOver(domain, fn, false).x;
  Q.max_of = (domain, fn) => optimizeOver(domain, fn, true).value;
  Q.min_of = (domain, fn) => optimizeOver(domain, fn, false).value;

  // Наилучший ответ (Best Response) игрока при фиксированных действиях остальных
  Q.best_response = function (strategyDomain, payoffFn, othersStrategies) {
    return Q.argmax(strategyDomain, (si) => payoffFn(si, othersStrategies));
  };

  // Фронт Парето по двум критериям f1, f2 (максимизация)
  Q.pareto = function (domain, fn1, fn2) {
    const arr = toList(domain);
    const pts = arr.map((x, i) => ({ x, v1: Number(fn1(x, i)), v2: Number(fn2(x, i)) }));
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      let dominated = false;
      for (let j = 0; j < pts.length; j++) {
        if (i === j) continue;
        if (pts[j].v1 >= pts[i].v1 && pts[j].v2 >= pts[i].v2 && (pts[j].v1 > pts[i].v1 || pts[j].v2 > pts[i].v2)) {
          dominated = true;
          break;
        }
      }
      if (!dominated) out.push(pts[i].x);
    }
    return out;
  };

  // Монотонность последовательности (порядок)
  Q.is_monotone = function (domain, dir = "inc") {
    const arr = toList(domain);
    for (let i = 0; i + 1 < arr.length; i++) {
      const a = Number(arr[i]), b = Number(arr[i + 1]);
      if (dir === "dec" && a < b) return false;
      if (dir === "strict_inc" && a >= b) return false;
      if (dir === "strict_dec" && a <= b) return false;
      if ((dir === "inc" || !dir) && a > b) return false;
    }
    return true;
  };

  // Определённый интеграл (метод трапеций)
  Q.integrate = function (lo, hi, steps, fn) {
    const a = Number(lo), b = Number(hi);
    const n = Math.max(1, Math.min(2000, Math.round(Number(steps) || 100)));
    const h = (b - a) / n;
    let sum = 0.5 * (Number(fn(a)) + Number(fn(b)));
    for (let i = 1; i < n; i++) {
      sum += Number(fn(a + i * h));
    }
    return sum * h;
  };

  /* === 2. Квантор неподвижной точки: Fix(T) === */
  Q.fix = function (initialState, operator, opts = {}) {
    const maxIter = Math.max(1, Math.min(2000, Number(opts.maxIter ?? 80)));
    const tol = Math.max(1e-12, Number(opts.tol ?? 1e-4));
    const damping = Math.max(0.05, Math.min(1, Number(opts.damping ?? 0.7)));

    const dist = (a, b) => {
      if (typeof a === "number" && typeof b === "number") return Math.abs(a - b);
      if (Array.isArray(a) && Array.isArray(b)) {
        let m = 0;
        for (let i = 0; i < Math.min(a.length, b.length); i++) m = Math.max(m, dist(a[i], b[i]));
        return m;
      }
      return JSON.stringify(a) === JSON.stringify(b) ? 0 : Infinity;
    };

    const blend = (a, b) => {
      if (typeof a === "number" && typeof b === "number") return a * (1 - damping) + b * damping;
      if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => blend(v, b[i]));
      return b;
    };

    let state = initialState;
    for (let it = 1; it <= maxIter; it++) {
      const target = operator(state, it);
      const next = blend(state, target);
      const err = dist(state, next);
      state = next;
      if (err <= tol) {
        return { state, converged: true, iterations: it, error: err };
      }
    }
    return { state, converged: false, iterations: maxIter, error: null };
  };

  /* === 3. Темпоральные и асимптотические кванторы (LTL по траектории состояний) === */
  Q.globally = function (trajectory, pred) {
    return Q.forall(trajectory, pred);
  };

  Q.finally = function (trajectory, pred) {
    return Q.exists(trajectory, pred);
  };

  Q.next = function (trajectory, t, pred) {
    if (!Array.isArray(trajectory) || t + 1 >= trajectory.length) return false;
    return Boolean(pred(trajectory[t + 1], t + 1));
  };

  Q.until = function (trajectory, predP, predQ) {
    const arr = Array.isArray(trajectory) ? trajectory : [];
    for (let i = 0; i < arr.length; i++) {
      if (predQ(arr[i], i)) return true;
      if (!predP(arr[i], i)) return false;
    }
    return false;
  };

  // Weak Until: P W Q  <=>  (P U Q) v G(P)
  Q.weak_until = function (trajectory, predP, predQ) {
    const arr = Array.isArray(trajectory) ? trajectory : [];
    for (let i = 0; i < arr.length; i++) {
      if (predQ(arr[i], i)) return true;
      if (!predP(arr[i], i)) return false;
    }
    return true;
  };

  // Release: P R Q  (Q держится, пока P его не освободит, либо всегда)
  Q.release = function (trajectory, predP, predQ) {
    const arr = Array.isArray(trajectory) ? trajectory : [];
    for (let i = 0; i < arr.length; i++) {
      if (!predQ(arr[i], i)) return false;
      if (predP(arr[i], i)) return true;
    }
    return true;
  };

  // FG (◇□ / кофинитный квантор Фреше): начиная с некоторого шага и до конца (хвост >= minTail) выполняется всегда
  Q.eventually_always = function (trajectory, pred, minTail = 2) {
    const arr = Array.isArray(trajectory) ? trajectory : [];
    if (!arr.length) return false;
    const req = Math.max(1, Math.min(arr.length, Math.trunc(Number(minTail) || 2)));
    let tailOk = 0;
    for (let i = arr.length - 1; i >= 0; i--) {
      if (pred(arr[i], i)) tailOk++;
      else break;
    }
    return tailOk >= req;
  };

  // GF (□◇ / рекуррентность): выполняется неоднократно (>= minHits) и вновь достигается во второй половине траектории
  Q.always_eventually = function (trajectory, pred, minHits = 2) {
    const arr = Array.isArray(trajectory) ? trajectory : [];
    if (!arr.length) return false;
    const req = Math.max(1, Math.min(arr.length, Math.trunc(Number(minHits) || 2)));
    const halfStart = Math.floor(arr.length / 2);
    let hits = 0;
    let tailHit = false;
    for (let i = 0; i < arr.length; i++) {
      if (pred(arr[i], i)) {
        hits++;
        if (i >= halfStart) tailHit = true;
      }
    }
    return hits >= req && tailHit;
  };
})(window);
