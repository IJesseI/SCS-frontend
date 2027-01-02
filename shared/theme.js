/* SCS Shared — кастомная тема, режим чтения и сохранение настроек внешнего вида */
(function (global) {
  const STORAGE_KEY = "scs-theme-settings-v1";

  const COLOR_KEYS = ["bg", "surface", "surface2", "text", "muted", "accent"];
  const DEFAULT_DARK = {
    bg: "#1d222c", surface: "#262c38", surface2: "#2d3442",
    text: "#f3f5f9", muted: "#a6b0c0", accent: "#6366f1"
  };
  const DEFAULT_LIGHT = {
    bg: "#f1f5f9", surface: "#ffffff", surface2: "#f8fafc",
    text: "#0f172a", muted: "#64748b", accent: "#4f46e5"
  };

  const OVERRIDE_VARS = [
    "--bg", "--surface", "--surface-2", "--surface-hover", "--paper",
    "--border", "--border-strong", "--text", "--text-muted", "--excerpt",
    "--accent", "--accent-hover", "--accent-soft", "--accent-text",
    "--stage-bg", "--canvas-bg", "--dot-color", "--stage-dot"
  ];

  const READING_DARK = {
    bg: "#2a2622", surface: "#35302a", surface2: "#3f3932", hover: "#4a433a",
    paper: "#3a342d", text: "#eadfce", muted: "#b9ad9a",
    accent: "#c98352", accentHover: "#b87444", accentSoft: "rgba(201, 131, 82, 0.16)", accentText: "#e9b48a",
    border: "rgba(234, 223, 206, 0.20)", borderStrong: "rgba(234, 223, 206, 0.34)",
    excerpt: "#d7cbb8", stage: "#24201c"
  };
  const READING_LIGHT = {
    bg: "#f2e9d7", surface: "#fbf4e5", surface2: "#f5ebd8", hover: "#ebdfc8",
    paper: "#fffaf0", text: "#3b3329", muted: "#7a6e5c",
    accent: "#b4612b", accentHover: "#9c5122", accentSoft: "rgba(180, 97, 43, 0.12)", accentText: "#8f4a1f",
    border: "rgba(59, 51, 41, 0.18)", borderStrong: "rgba(59, 51, 41, 0.30)",
    excerpt: "#4b4135", stage: "#e8ddc7"
  };

  function defaultSettings() {
    return { reading: false, custom: { enabled: false, colors: {} } };
  }

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!raw || typeof raw !== "object") return defaultSettings();
      const def = defaultSettings();
      const colors = raw.custom && raw.custom.colors && typeof raw.custom.colors === "object" ? raw.custom.colors : {};
      return {
        reading: Boolean(raw.reading),
        custom: { enabled: Boolean(raw.custom && raw.custom.enabled), colors: { ...colors } }
      };
    } catch {
      return defaultSettings();
    }
  }

  function save(settings) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch {}
    apply();
  }

  function isLightTheme() {
    try {
      return document.body.classList.contains("light") || document.documentElement.classList.contains("theme-light");
    } catch { return false; }
  }

  function hexToRgb(hex) {
    let h = String(hex || "").trim().replace("#", "");
    if (h.length === 3) h = h.split("").map(c => c + c).join("");
    if (!/^[0-9a-f]{6}$/i.test(h)) return null;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  }

  function rgbToHex(r, g, b) {
    const to = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
    return "#" + to(r) + to(g) + to(b);
  }

  function normalizeHex(value, fallback) {
    const rgb = hexToRgb(value);
    return rgb ? rgbToHex(rgb.r, rgb.g, rgb.b) : fallback;
  }

  function cssToHex(value, fallback) {
    const raw = String(value || "").trim();
    if (!raw) return fallback;
    if (raw.startsWith("#")) {
      const rgb = hexToRgb(raw);
      return rgb ? rgbToHex(rgb.r, rgb.g, rgb.b) : fallback;
    }
    const m = raw.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
    if (m) return rgbToHex(Number(m[1]), Number(m[2]), Number(m[3]));
    return fallback;
  }

  function mix(hexA, hexB, t) {
    const a = hexToRgb(hexA), b = hexToRgb(hexB);
    if (!a || !b) return hexA;
    return rgbToHex(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t);
  }

  function rgba(hex, alpha) {
    const c = hexToRgb(hex);
    if (!c) return `rgba(148, 163, 184, ${alpha})`;
    return `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha})`;
  }

  function luminance(hex) {
    const c = hexToRgb(hex);
    if (!c) return 0.1;
    return (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;
  }

  function captureCurrentColors() {
    const fallback = isLightTheme() ? DEFAULT_LIGHT : DEFAULT_DARK;
    const result = { ...fallback };
    try {
      const cs = getComputedStyle(document.body);
      result.bg = cssToHex(cs.getPropertyValue("--bg"), fallback.bg);
      result.surface = cssToHex(cs.getPropertyValue("--surface"), fallback.surface);
      result.surface2 = cssToHex(cs.getPropertyValue("--surface-2"), fallback.surface2);
      result.text = cssToHex(cs.getPropertyValue("--text"), fallback.text);
      result.muted = cssToHex(cs.getPropertyValue("--text-muted"), fallback.muted);
      result.accent = cssToHex(cs.getPropertyValue("--accent"), fallback.accent);
    } catch {}
    return result;
  }

  function defaultColorsForCurrentTheme() {
    return { ...(isLightTheme() ? DEFAULT_LIGHT : DEFAULT_DARK) };
  }

  function buildCustomPalette(colors) {
    const base = defaultColorsForCurrentTheme();
    const bg = normalizeHex(colors.bg, base.bg);
    const surface = normalizeHex(colors.surface, base.surface);
    const surface2 = normalizeHex(colors.surface2, base.surface2);
    const text = normalizeHex(colors.text, base.text);
    const muted = normalizeHex(colors.muted, base.muted);
    const accent = normalizeHex(colors.accent, base.accent);
    const darkBg = luminance(bg) < 0.5;
    return {
      "--bg": bg,
      "--surface": surface,
      "--surface-2": surface2,
      "--surface-hover": mix(surface2, text, darkBg ? 0.12 : 0.08),
      "--paper": mix(surface, surface2, 0.5),
      "--border": rgba(text, darkBg ? 0.20 : 0.16),
      "--border-strong": rgba(text, darkBg ? 0.34 : 0.28),
      "--text": text,
      "--text-muted": muted,
      "--excerpt": mix(text, muted, 0.35),
      "--accent": accent,
      "--accent-hover": darkBg ? mix(accent, "#000000", 0.12) : mix(accent, "#000000", 0.12),
      "--accent-soft": rgba(accent, darkBg ? 0.18 : 0.12),
      "--accent-text": darkBg ? mix(accent, "#ffffff", 0.38) : mix(accent, "#000000", 0.18),
      "--stage-bg": darkBg ? mix(bg, "#000000", 0.12) : mix(bg, "#000000", 0.06),
      "--canvas-bg": darkBg ? mix(bg, "#000000", 0.12) : mix(bg, "#000000", 0.06),
      "--dot-color": rgba(text, 0.16),
      "--stage-dot": rgba(text, 0.14)
    };
  }

  function buildReadingPalette(light) {
    const p = light ? READING_LIGHT : READING_DARK;
    const vars = {
      "--bg": p.bg,
      "--surface": p.surface,
      "--surface-2": p.surface2,
      "--surface-hover": p.hover,
      "--paper": p.paper,
      "--border": p.border,
      "--border-strong": p.borderStrong,
      "--text": p.text,
      "--text-muted": p.muted,
      "--excerpt": p.excerpt,
      "--accent": p.accent,
      "--accent-hover": p.accentHover,
      "--accent-soft": p.accentSoft,
      "--accent-text": p.accentText,
      "--stage-bg": p.stage,
      "--canvas-bg": p.stage,
      "--dot-color": p.border,
      "--stage-dot": p.border
    };
    return vars;
  }

  function clearVars() {
    [document.documentElement, document.body].forEach(el => {
      if (!el) return;
      OVERRIDE_VARS.forEach(v => el.style.removeProperty(v));
    });
  }

  function setVars(vars) {
    [document.documentElement, document.body].forEach(el => {
      if (!el) return;
      Object.keys(vars).forEach(k => el.style.setProperty(k, vars[k]));
    });
  }

  function apply() {
    if (typeof document === "undefined") return;
    const settings = load();
    clearVars();
    const light = isLightTheme();
    let vars = null;
    if (settings.reading) {
      vars = buildReadingPalette(light);
    } else if (settings.custom && settings.custom.enabled) {
      const colors = Object.keys(settings.custom.colors || {}).length ? settings.custom.colors : defaultColorsForCurrentTheme();
      vars = buildCustomPalette(colors);
    }
    if (vars) setVars(vars);
    try {
      document.documentElement.classList.toggle("scs-reading-mode", Boolean(settings.reading));
      if (document.body) document.body.classList.toggle("scs-reading-mode", Boolean(settings.reading));
    } catch {}
  }

  function getSettings() { return load(); }

  function setReading(on) {
    const s = load(); s.reading = Boolean(on); save(s);
  }

  function setCustomEnabled(on) {
    const s = load();
    s.custom.enabled = Boolean(on);
    if (s.custom.enabled && Object.keys(s.custom.colors || {}).length === 0) {
      s.custom.colors = captureCurrentColors();
    }
    save(s);
  }

  function setColor(key, value) {
    if (!COLOR_KEYS.includes(key)) return;
    const s = load();
    if (Object.keys(s.custom.colors || {}).length === 0) s.custom.colors = captureCurrentColors();
    s.custom.colors[key] = normalizeHex(value, s.custom.colors[key] || defaultColorsForCurrentTheme()[key]);
    save(s);
  }

  function resetCustomColors() {
    const s = load();
    s.custom.colors = defaultColorsForCurrentTheme();
    save(s);
  }

  function init() {
    apply();
    try {
      const obs = new MutationObserver(() => apply());
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      if (document.body) obs.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    } catch {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  global.SCSTheme = {
    COLOR_KEYS,
    DEFAULT_DARK,
    DEFAULT_LIGHT,
    getSettings,
    save,
    apply,
    setReading,
    setCustomEnabled,
    setColor,
    resetCustomColors,
    captureCurrentColors,
    defaultColorsForCurrentTheme
  };
})(window);
