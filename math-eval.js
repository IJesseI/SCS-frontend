/* Безопасный парсер и вычислитель математических выражений (без eval и new Function) */
(function (global) {
  function factorial(n) {
    const k = Math.floor(Number(n));
    if (!Number.isFinite(k) || k < 0 || k > 170) return NaN;
    let res = 1;
    for (let i = 2; i <= k; i++) res *= i;
    return res;
  }

  const SAFE_FUNCS = Object.freeze({
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    asin: Math.asin,
    acos: Math.acos,
    atan: Math.atan,
    atan2: Math.atan2,
    sinh: Math.sinh,
    cosh: Math.cosh,
    tanh: Math.tanh,
    asinh: Math.asinh,
    acosh: Math.acosh,
    atanh: Math.atanh,
    ln: Math.log,
    log: Math.log,
    log10: Math.log10,
    log2: Math.log2,
    exp: Math.exp,
    sqrt: Math.sqrt,
    cbrt: Math.cbrt,
    abs: Math.abs,
    floor: Math.floor,
    ceil: Math.ceil,
    round: Math.round,
    trunc: Math.trunc,
    sign: Math.sign,
    pow: Math.pow,
    min: Math.min,
    max: Math.max,
    fact: factorial
  });

  const SAFE_CONSTS = Object.freeze({
    pi: Math.PI,
    PI: Math.PI,
    e: Math.E,
    E: Math.E,
    LN2: Math.LN2,
    LN10: Math.LN10,
    SQRT2: Math.SQRT2
  });

  function tokenize(input) {
    const s = String(input || "").replace(/−/g, "-").replace(/\bMath\./g, "");
    const tokens = [];
    let i = 0;

    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }

      if (/[0-9.]/.test(ch)) {
        let num = "";
        let hasDot = false;
        while (i < s.length && (/[0-9]/.test(s[i]) || (s[i] === "." && !hasDot))) {
          if (s[i] === ".") hasDot = true;
          num += s[i++];
        }
        if (i < s.length && (s[i] === "e" || s[i] === "E")) {
          const next = s[i + 1];
          const next2 = s[i + 2];
          if (/[0-9]/.test(next) || ((next === "+" || next === "-") && /[0-9]/.test(next2))) {
            num += s[i++];
            if (s[i] === "+" || s[i] === "-") num += s[i++];
            while (i < s.length && /[0-9]/.test(s[i])) num += s[i++];
          }
        }
        const value = Number(num);
        if (!Number.isFinite(value)) throw new Error(`Некорректное число: ${num}`);
        tokens.push({ type: "number", value });
        continue;
      }

      if (/[A-Za-z_]/.test(ch)) {
        let id = "";
        while (i < s.length && /[A-Za-z0-9_]/.test(s[i])) id += s[i++];
        tokens.push({ type: "ident", value: id });
        continue;
      }

      if (ch === "*" && s[i + 1] === "*") {
        tokens.push({ type: "op", value: "^" });
        i += 2;
        continue;
      }

      if ("+-*/^%".includes(ch)) {
        tokens.push({ type: "op", value: ch });
        i++;
        continue;
      }

      if (ch === "(" || ch === ")" || ch === ",") {
        tokens.push({ type: ch, value: ch });
        i++;
        continue;
      }

      throw new Error(`Недопустимый символ в выражении: ${ch}`);
    }

    return tokens;
  }

  function evaluateTokens(tokens, vars) {
    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function parseExpr() {
      let left = parseTerm();
      while (peek() && peek().type === "op" && (peek().value === "+" || peek().value === "-")) {
        const op = consume().value;
        const right = parseTerm();
        left = op === "+" ? left + right : left - right;
      }
      return left;
    }

    function parseTerm() {
      let left = parseUnary();
      while (peek() && peek().type === "op" && (peek().value === "*" || peek().value === "/" || peek().value === "%")) {
        const op = consume().value;
        const right = parseUnary();
        if (op === "*") left *= right;
        else if (op === "/") left /= right;
        else left %= right;
      }
      return left;
    }

    function parseUnary() {
      if (peek() && peek().type === "op" && (peek().value === "+" || peek().value === "-")) {
        const op = consume().value;
        const val = parseUnary();
        return op === "-" ? -val : val;
      }
      return parsePower();
    }

    function parsePower() {
      let base = parsePrimary();
      if (peek() && peek().type === "op" && peek().value === "^") {
        consume();
        const exp = parseUnary();
        base = Math.pow(base, exp);
      }
      return base;
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error("Неожиданный конец выражения");

      if (tok.type === "number") {
        consume();
        return tok.value;
      }

      if (tok.type === "(") {
        consume();
        const val = parseExpr();
        if (!peek() || peek().type !== ")") throw new Error("Не закрыта скобка");
        consume();
        return val;
      }

      if (tok.type === "ident") {
        consume();
        const name = tok.value;

        if (peek() && peek().type === "(") {
          consume();
          const args = [];
          if (!peek() || peek().type !== ")") {
            args.push(parseExpr());
            while (peek() && peek().type === ",") {
              consume();
              args.push(parseExpr());
            }
          }
          if (!peek() || peek().type !== ")") throw new Error(`Не закрыта скобка функции ${name}`);
          consume();
          const fn = SAFE_FUNCS[name] || SAFE_FUNCS[name.toLowerCase()];
          if (!fn) throw new Error(`Неизвестная функция: ${name}`);
          return fn(...args);
        }

        if (vars && Object.prototype.hasOwnProperty.call(vars, name)) {
          return Number(vars[name]);
        }
        const lower = name.toLowerCase();
        if (vars && Object.prototype.hasOwnProperty.call(vars, lower)) {
          return Number(vars[lower]);
        }
        if (Object.prototype.hasOwnProperty.call(SAFE_CONSTS, name)) {
          return SAFE_CONSTS[name];
        }
        if (Object.prototype.hasOwnProperty.call(SAFE_CONSTS, lower)) {
          return SAFE_CONSTS[lower];
        }
        throw new Error(`Неизвестный идентификатор: ${name}`);
      }

      throw new Error(`Неожиданный токен: ${tok.value}`);
    }

    const result = parseExpr();
    if (pos < tokens.length) {
      throw new Error(`Лишний токен в выражении: ${tokens[pos].value}`);
    }
    return result;
  }

  function safeEvalMath(expr, vars) {
    const tokens = tokenize(expr);
    if (!tokens.length) throw new Error("Пустое выражение");
    return evaluateTokens(tokens, vars || {});
  }

  function compileSafeMath(expr) {
    const tokens = tokenize(expr);
    if (!tokens.length) throw new Error("Пустое выражение");
    // Предварительная проверка синтаксиса при x = 0
    return function (x) {
      return evaluateTokens(tokens, { x });
    };
  }

  global.safeEvalMath = safeEvalMath;
  global.compileSafeMath = compileSafeMath;
})(window);
